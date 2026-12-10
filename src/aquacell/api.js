// -----------------------------------------------------------------------------
// AquaCell / Harvey cloud client (reverse-engineered from the official app, as
// the Home Assistant `aioaquacell` library does):
//   1. Cognito user pool, SRP login (email + password) -> id token;
//   2. Cognito identity pool: id token -> temporary AWS credentials;
//   3. the softeners endpoint, signed with AWS Signature V4 (execute-api).
// Only node:crypto and fetch are used. Tokens live in memory, nothing is
// written to disk, and the password is never logged.
// -----------------------------------------------------------------------------

import { createHash, createHmac } from 'node:crypto';
import { createSrp } from './srp.js';

export const REGION = 'eu-west-1';
export const API_HOST = 'y7xyrocicl.execute-api.eu-west-1.amazonaws.com';
export const SOFTENERS_PATH = '/prod/v1/softeners/all';

export const BRANDS = {
  aquacell: {
    clientId: '64kp67l1jo9toeesan7s1sdpae',
    poolId: `${REGION}_noZbcE2Av`,
    identityPoolId: `${REGION}:f44120d5-bd20-4461-b282-1ed637861951`,
  },
  harvey: {
    clientId: '67c9dtgnbjid8l9dh5juih2iq4',
    poolId: `${REGION}_gtX9aUXzh`,
    identityPoolId: `${REGION}:f8177510-75ef-4533-a317-9ac8d240fcef`,
  },
};

const REQUEST_TIMEOUT_MS = 20_000;
// Renew a token or a credential this long before it really expires.
const EXPIRY_MARGIN_MS = 60_000;

/** Wrong email or password. */
export class AuthenticationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AuthenticationError';
  }
}

const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();

/**
 * AWS Signature V4 headers of a body-less GET on the execute-api service.
 */
export function signGetRequest({ host, path, credentials, now = new Date(), region = REGION }) {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const headers = {
    host,
    'x-amz-date': amzDate,
    'x-amz-security-token': credentials.sessionToken,
  };
  const signedHeaders = Object.keys(headers).sort().join(';');
  const canonicalHeaders = Object.keys(headers)
    .sort()
    .map((name) => `${name}:${headers[name]}\n`)
    .join('');
  const canonicalRequest = ['GET', path, '', canonicalHeaders, signedHeaders, sha256Hex('')].join(
    '\n',
  );
  const scope = `${dateStamp}/${region}/execute-api/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signingKey = hmac(
    hmac(hmac(hmac(`AWS4${credentials.secretKey}`, dateStamp), region), 'execute-api'),
    'aws4_request',
  );
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');
  return {
    'x-amz-date': amzDate,
    'x-amz-security-token': credentials.sessionToken,
    Authorization:
      `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

// The `exp` claim of a JWT, in ms (0 when unreadable: the token is renewed).
function jwtExpiry(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return Number(payload.exp) * 1000 || 0;
  } catch {
    return 0;
  }
}

/**
 * Create a client. `fetchImpl` and `now` are injectable: the tests never touch
 * the network.
 */
export function createAquacellClient({
  email,
  password,
  brand = 'aquacell',
  fetchImpl = fetch,
  now = () => Date.now(),
}) {
  const credentialsOfBrand = BRANDS[brand] ?? BRANDS.aquacell;
  let idToken = null;
  let refreshToken = null;
  let awsCredentials = null;

  // Cognito speaks JSON-RPC over POST, selected by the X-Amz-Target header.
  async function awsJson(service, target, body) {
    const response = await fetchImpl(`https://${service}.${REGION}.amazonaws.com/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-amz-json-1.1',
        'X-Amz-Target': target,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await response.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      // Not JSON: reported below with the status.
    }
    if (!response.ok) {
      const type = String(data.__type ?? '');
      if (/NotAuthorized|UserNotFound|InvalidParameter/.test(type)) {
        throw new AuthenticationError(data.message ?? type);
      }
      throw new Error(`AquaCell cloud error ${response.status}: ${data.message ?? type ?? ''}`);
    }
    return data;
  }

  const idp = (action, body) =>
    awsJson('cognito-idp', `AWSCognitoIdentityProviderService.${action}`, body);
  const identity = (action, body) =>
    awsJson('cognito-identity', `AWSCognitoIdentityService.${action}`, body);

  async function login() {
    const srp = createSrp({
      poolId: credentialsOfBrand.poolId,
      username: email,
      password,
    });
    const initiated = await idp('InitiateAuth', {
      AuthFlow: 'USER_SRP_AUTH',
      ClientId: credentialsOfBrand.clientId,
      AuthParameters: srp.authParameters,
    });
    const result = await idp('RespondToAuthChallenge', {
      ClientId: credentialsOfBrand.clientId,
      ChallengeName: 'PASSWORD_VERIFIER',
      ChallengeResponses: srp.respond(initiated.ChallengeParameters),
    });
    idToken = result.AuthenticationResult.IdToken;
    refreshToken = result.AuthenticationResult.RefreshToken ?? refreshToken;
    awsCredentials = null;
  }

  async function renewIdToken() {
    if (refreshToken) {
      try {
        const result = await idp('InitiateAuth', {
          AuthFlow: 'REFRESH_TOKEN_AUTH',
          ClientId: credentialsOfBrand.clientId,
          AuthParameters: { REFRESH_TOKEN: refreshToken },
        });
        idToken = result.AuthenticationResult.IdToken;
        awsCredentials = null;
        return;
      } catch {
        // Expired refresh token: fall back to a full login below.
      }
    }
    await login();
  }

  async function ensureCredentials() {
    if (!idToken || jwtExpiry(idToken) - EXPIRY_MARGIN_MS < now()) {
      await renewIdToken();
    }
    if (awsCredentials && awsCredentials.expiresAt - EXPIRY_MARGIN_MS > now()) {
      return awsCredentials;
    }
    const logins = {
      [`cognito-idp.${REGION}.amazonaws.com/${credentialsOfBrand.poolId}`]: idToken,
    };
    const { IdentityId } = await identity('GetId', {
      IdentityPoolId: credentialsOfBrand.identityPoolId,
      Logins: logins,
    });
    const { Credentials } = await identity('GetCredentialsForIdentity', {
      IdentityId,
      Logins: logins,
    });
    awsCredentials = {
      accessKeyId: Credentials.AccessKeyId,
      secretKey: Credentials.SecretKey,
      sessionToken: Credentials.SessionToken,
      // Cognito answers an epoch in seconds.
      expiresAt: Number(Credentials.Expiration) * 1000,
    };
    return awsCredentials;
  }

  return {
    /** Check the email and password (throws AuthenticationError when refused). */
    async authenticate() {
      await login();
    },

    /** Every softener of the account, normalized by `parseSoftener`. */
    async fetchSofteners() {
      const credentials = await ensureCredentials();
      const headers = signGetRequest({
        host: API_HOST,
        path: SOFTENERS_PATH,
        credentials,
        now: new Date(now()),
      });
      const response = await fetchImpl(`https://${API_HOST}${SOFTENERS_PATH}`, {
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.status === 401 || response.status === 403) {
        // Credentials refused: drop them so the next cycle renews everything.
        idToken = null;
        awsCredentials = null;
        throw new Error(`AquaCell cloud refused the request (${response.status})`);
      }
      if (!response.ok) {
        throw new Error(`AquaCell cloud error ${response.status}`);
      }
      const list = await response.json();
      if (!Array.isArray(list)) {
        throw new Error('Unexpected AquaCell cloud answer');
      }
      return list.map(parseSoftener);
    },
  };
}

/** Normalize one softener of the cloud answer. */
export function parseSoftener(raw) {
  const salt = raw.salt ?? {};
  return {
    name: String(raw.name ?? raw.dsn),
    serial: String(raw.dsn),
    brand: raw.brand ?? null,
    saltLeftPercent: Number(salt.leftPercent ?? 0),
    saltRightPercent: Number(salt.rightPercent ?? 0),
    saltLeftDays: Number(salt.leftDays ?? 0),
    saltRightDays: Number(salt.rightDays ?? 0),
    daysLeft: Number(salt.daysLeft ?? 0),
    lidInPlace: Boolean(raw.lidInPlace),
    wifiLevel: String(raw.wifiLevel ?? '').toLowerCase(),
    battery: Number(raw.battery ?? 0),
    firmware: raw.fwVersion ?? null,
    // The cloud sends epoch milliseconds.
    lastUpdate: Number(raw.lastUpdate) || null,
  };
}
