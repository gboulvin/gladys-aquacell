import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AuthenticationError,
  createAquacellClient,
  parseSoftener,
  signGetRequest,
} from '../src/aquacell/api.js';
import { SRP_GROUP, modPow } from '../src/aquacell/srp.js';

const jwt = (exp) => `h.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.s`;
const json = (body, status = 200) => ({
  ok: status < 400,
  status,
  text: async () => JSON.stringify(body),
  json: async () => body,
});

const RAW = {
  name: 'Kitchen',
  dsn: 'AC000W1',
  brand: 'aquacell',
  lidInPlace: true,
  wifiLevel: 'high',
  battery: 80,
  fwVersion: '1.2',
  lastUpdate: 1_700_000_000_000,
  salt: {
    leftPercent: 50,
    rightPercent: 25,
    leftDays: 40,
    rightDays: 20,
    leftBlocks: 2,
    rightBlocks: 1,
    daysLeft: 20,
  },
};

// A fake cloud: records every call and answers like Cognito / the API.
function fakeCloud({ failLogin = false, softeners = [RAW] } = {}) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    const target = options.headers?.['X-Amz-Target'];
    calls.push({ url: String(url), target, headers: options.headers, body: options.body });
    if (target === 'AWSCognitoIdentityProviderService.InitiateAuth') {
      const body = JSON.parse(options.body);
      if (body.AuthFlow === 'USER_SRP_AUTH') {
        return json({
          ChallengeParameters: {
            USER_ID_FOR_SRP: 'uid',
            SALT: 'abcdef12',
            SRP_B: modPow(SRP_GROUP.G, 99n, SRP_GROUP.N).toString(16),
            SECRET_BLOCK: 'AAAA',
          },
        });
      }
      return json({ AuthenticationResult: { IdToken: jwt(4_000_000_000) } });
    }
    if (target === 'AWSCognitoIdentityProviderService.RespondToAuthChallenge') {
      return failLogin
        ? json(
            { __type: 'NotAuthorizedException', message: 'Incorrect username or password.' },
            400,
          )
        : json({ AuthenticationResult: { IdToken: jwt(4_000_000_000), RefreshToken: 'refresh' } });
    }
    if (target === 'AWSCognitoIdentityService.GetId') {
      return json({ IdentityId: 'eu-west-1:id' });
    }
    if (target === 'AWSCognitoIdentityService.GetCredentialsForIdentity') {
      return json({
        Credentials: {
          AccessKeyId: 'AK',
          SecretKey: 'SK',
          SessionToken: 'ST',
          Expiration: 4_000_000_000,
        },
      });
    }
    return json(softeners);
  };
  return { calls, fetchImpl };
}

test('login, credentials and signed softeners request', async () => {
  const cloud = fakeCloud();
  const client = createAquacellClient({
    email: 'a@b.fr',
    password: 'pw',
    fetchImpl: cloud.fetchImpl,
    now: () => 1_000,
  });
  const [softener] = await client.fetchSofteners();
  assert.equal(softener.serial, 'AC000W1');
  const last = cloud.calls.at(-1);
  assert.match(last.url, /execute-api\.eu-west-1\.amazonaws\.com\/prod\/v1\/softeners\/all$/);
  assert.match(
    last.headers.Authorization,
    /^AWS4-HMAC-SHA256 Credential=AK\/\d{8}\/eu-west-1\/execute-api\/aws4_request, SignedHeaders=host;x-amz-date;x-amz-security-token, Signature=[0-9a-f]{64}$/,
  );
  assert.equal(last.headers['x-amz-security-token'], 'ST');
  // The password never travels in clear.
  assert.ok(
    cloud.calls.every((c) => !String(c.body).includes('"pw"') && !String(c.body).includes(':pw')),
  );
});

test('a second read reuses the tokens and the credentials', async () => {
  const cloud = fakeCloud();
  const client = createAquacellClient({
    email: 'a@b.fr',
    password: 'pw',
    fetchImpl: cloud.fetchImpl,
    now: () => 1_000,
  });
  await client.fetchSofteners();
  const before = cloud.calls.length;
  await client.fetchSofteners();
  assert.equal(cloud.calls.length - before, 1, 'only the softeners request');
});

test('a refused password raises AuthenticationError', async () => {
  const client = createAquacellClient({
    email: 'a@b.fr',
    password: 'bad',
    fetchImpl: fakeCloud({ failLogin: true }).fetchImpl,
  });
  await assert.rejects(client.authenticate(), AuthenticationError);
});

test('an HTTP 403 on the softeners drops the credentials', async () => {
  const cloud = fakeCloud();
  let denied = true;
  const client = createAquacellClient({
    email: 'a@b.fr',
    password: 'pw',
    now: () => 1_000,
    fetchImpl: async (url, options) =>
      String(url).includes('execute-api') && denied ? json({}, 403) : cloud.fetchImpl(url, options),
  });
  await assert.rejects(client.fetchSofteners(), /refused/);
  denied = false;
  assert.equal((await client.fetchSofteners()).length, 1);
});

test('signGetRequest is deterministic', () => {
  const args = {
    host: 'h.example.com',
    path: '/p',
    credentials: { accessKeyId: 'AK', secretKey: 'SK', sessionToken: 'ST' },
    now: new Date(Date.UTC(2026, 0, 2, 3, 4, 5)),
  };
  const headers = signGetRequest(args);
  assert.equal(headers['x-amz-date'], '20260102T030405Z');
  assert.deepEqual(signGetRequest(args), headers);
});

test('parseSoftener normalizes the cloud payload', () => {
  const softener = parseSoftener(RAW);
  assert.deepEqual(
    [
      softener.saltLeftPercent,
      softener.saltRightPercent,
      softener.daysLeft,
      softener.lidInPlace,
      softener.wifiLevel,
    ],
    [50, 25, 20, true, 'high'],
  );
});
