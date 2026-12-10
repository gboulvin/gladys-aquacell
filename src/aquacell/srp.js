// -----------------------------------------------------------------------------
// AWS Cognito SRP (USER_SRP_AUTH) with node:crypto only: the integration has a
// single runtime dependency, the SDK. Ported from the public pycognito /
// amazon-cognito-identity-js algorithm; test/srp.test.js checks it
// against a server-side SRP implementation.
// -----------------------------------------------------------------------------

import { createHash, createHmac, randomBytes } from 'node:crypto';

// RFC 3526 3072-bit group used by Cognito, generator g = 2.
const N_HEX = [
  'FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD1',
  '29024E088A67CC74020BBEA63B139B22514A08798E3404DD',
  'EF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245',
  'E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7ED',
  'EE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3D',
  'C2007CB8A163BF0598DA48361C55D39A69163FA8FD24CF5F',
  '83655D23DCA3AD961C62F356208552BB9ED529077096966D',
  '670C354E4ABC9804F1746C08CA18217C32905E462E36CE3B',
  'E39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9',
  'DE2BCBF6955817183995497CEA956AE515D2261898FA0510',
  '15728E5A8AAAC42DAD33170D04507A33A85521ABDF1CBA64',
  'ECFB850458DBEF0A8AEA71575D060C7DB3970F85A6E1E4C7',
  'ABF5AE8CDB0933D71E8C94E04A25619DCEE3D2261AD2EE6B',
  'F12FFA06D98A0864D87602733EC86A64521F2B18177B200C',
  'BBE117577A615D6C770988C0BAD946E208E24FA074E5AB31',
  '43DB5BFCE0FD108E4B82D120A93AD2CAFFFFFFFFFFFFFFFF',
].join('');
const N = BigInt(`0x${N_HEX}`);
const G = 2n;
const INFO_BITS = Buffer.from('Caldera Derived Key', 'utf8');
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const sha256 = (buffer) => createHash('sha256').update(buffer).digest();
const hexToBigInt = (hex) => BigInt(`0x${hex}`);

/** Modular exponentiation (square and multiply), base reduced into [0, mod). */
export function modPow(base, exponent, mod) {
  let result = 1n;
  let b = ((base % mod) + mod) % mod;
  let e = exponent;
  while (e > 0n) {
    if (e & 1n) {
      result = (result * b) % mod;
    }
    b = (b * b) % mod;
    e >>= 1n;
  }
  return result;
}

/** Hex without leading zeros, then padded like Cognito's `padHex`. */
export function padHex(value) {
  let hex = typeof value === 'bigint' ? value.toString(16) : value;
  if (hex.length % 2 === 1) {
    hex = `0${hex}`;
  } else if ('89abcdefABCDEF'.includes(hex[0])) {
    hex = `00${hex}`;
  }
  return hex;
}

const hexHash = (hex) => sha256(Buffer.from(hex, 'hex')).toString('hex');
const K = hexToBigInt(hexHash(`00${N_HEX}0${G.toString(16)}`));

/** Cognito's timestamp format: `Tue Dec 10 17:18:44 UTC 2026`. */
export function cognitoTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${WEEKDAYS[date.getUTCDay()]} ${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()} ` +
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} ` +
    `UTC ${date.getUTCFullYear()}`
  );
}

/**
 * Start an SRP exchange. `smallA` is injectable so the tests are deterministic.
 */
export function createSrp({ poolId, username, password, smallA }) {
  const poolName = poolId.split('_')[1];
  const a = smallA ?? hexToBigInt(randomBytes(128).toString('hex')) % N;
  const bigA = modPow(G, a, N);
  if (bigA % N === 0n) {
    throw new Error('SRP safety check failed');
  }

  return {
    // First step: the `AuthParameters` of InitiateAuth.
    authParameters: { USERNAME: username, SRP_A: bigA.toString(16) },

    // Second step: answer the PASSWORD_VERIFIER challenge.
    respond(challenge, now = new Date()) {
      const userId = challenge.USER_ID_FOR_SRP;
      const bigB = hexToBigInt(challenge.SRP_B);
      if (bigB % N === 0n) {
        throw new Error('SRP safety check failed');
      }
      const u = hexToBigInt(hexHash(padHex(bigA) + padHex(bigB)));
      if (u === 0n) {
        throw new Error('SRP safety check failed');
      }
      const identityHash = sha256(Buffer.from(`${poolName}${userId}:${password}`, 'utf8'));
      const x = hexToBigInt(hexHash(padHex(challenge.SALT) + identityHash.toString('hex')));
      const s = modPow(bigB - K * modPow(G, x, N), a + u * x, N);
      const prk = createHmac('sha256', Buffer.from(padHex(u), 'hex'))
        .update(Buffer.from(padHex(s), 'hex'))
        .digest();
      const key = createHmac('sha256', prk)
        .update(Buffer.concat([INFO_BITS, Buffer.from([1])]))
        .digest()
        .subarray(0, 16);

      const timestamp = cognitoTimestamp(now);
      const message = Buffer.concat([
        Buffer.from(poolName, 'utf8'),
        Buffer.from(userId, 'utf8'),
        Buffer.from(challenge.SECRET_BLOCK, 'base64'),
        Buffer.from(timestamp, 'utf8'),
      ]);
      return {
        TIMESTAMP: timestamp,
        USERNAME: challenge.USERNAME ?? username,
        PASSWORD_CLAIM_SECRET_BLOCK: challenge.SECRET_BLOCK,
        PASSWORD_CLAIM_SIGNATURE: createHmac('sha256', key).update(message).digest('base64'),
      };
    },
  };
}

// Exposed for the server-side check of the tests.
export const SRP_GROUP = { N, G, K, N_HEX };
export const srpHelpers = { hexHash, sha256, hexToBigInt };
