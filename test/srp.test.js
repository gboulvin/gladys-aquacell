import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  SRP_GROUP,
  cognitoTimestamp,
  createSrp,
  modPow,
  padHex,
  srpHelpers,
} from '../src/aquacell/srp.js';

const { N, G, K } = SRP_GROUP;
const { hexHash, hexToBigInt, sha256 } = srpHelpers;

test('the Cognito group is the 3072-bit prime', () => {
  assert.equal(N.toString(2).length, 3072);
  assert.equal(modPow(2n, N - 1n, N), 1n, 'Fermat check');
});

test('padHex follows the Cognito rules', () => {
  assert.equal(padHex(0xfn), '0f');
  assert.equal(padHex(0xffn), '00ff');
  assert.equal(padHex(0x7fn), '7f');
  assert.equal(padHex('abc'), '0abc');
});

test('cognitoTimestamp has no zero-padded day', () => {
  assert.equal(
    cognitoTimestamp(new Date(Date.UTC(2026, 11, 3, 7, 8, 9))),
    'Thu Dec 3 07:08:09 UTC 2026',
  );
});

test('the client proof matches what an SRP server computes from the verifier', () => {
  const poolId = 'eu-west-1_TestPool1';
  const poolName = 'TestPool1';
  const userId = 'user-uuid';
  const password = 'Pa55word!';
  const salt = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
  const secretBlock = Buffer.from('secret-block-bytes').toString('base64');

  // What the server stores: v = g^x.
  const identityHash = sha256(Buffer.from(`${poolName}${userId}:${password}`)).toString('hex');
  const x = hexToBigInt(hexHash(padHex(salt) + identityHash));
  const verifier = modPow(G, x, N);

  const srp = createSrp({ poolId, username: 'me@example.com', password, smallA: 123456789n });
  const bigA = hexToBigInt(srp.authParameters.SRP_A);

  // Server side: B = k v + g^b, S = (A v^u)^b.
  const b = 987654321n;
  const bigB = (K * verifier + modPow(G, b, N)) % N;
  const u = hexToBigInt(hexHash(padHex(bigA) + padHex(bigB)));
  const serverS = modPow(bigA * modPow(verifier, u, N), b, N);
  const prk = createHmac('sha256', Buffer.from(padHex(u), 'hex'))
    .update(Buffer.from(padHex(serverS), 'hex'))
    .digest();
  const key = createHmac('sha256', prk)
    .update(Buffer.concat([Buffer.from('Caldera Derived Key'), Buffer.from([1])]))
    .digest()
    .subarray(0, 16);

  const now = new Date(Date.UTC(2026, 11, 10, 17, 18, 44));
  const response = srp.respond(
    { USER_ID_FOR_SRP: userId, SALT: salt, SRP_B: bigB.toString(16), SECRET_BLOCK: secretBlock },
    now,
  );
  const expected = createHmac('sha256', key)
    .update(
      Buffer.concat([
        Buffer.from(poolName),
        Buffer.from(userId),
        Buffer.from(secretBlock, 'base64'),
        Buffer.from(response.TIMESTAMP),
      ]),
    )
    .digest('base64');
  assert.equal(response.PASSWORD_CLAIM_SIGNATURE, expected);
  assert.equal(response.TIMESTAMP, 'Thu Dec 10 17:18:44 UTC 2026');
  assert.equal(response.USERNAME, 'me@example.com');
});

test('a wrong password does not give the server proof', () => {
  const good = createSrp({ poolId: 'eu-west-1_P', username: 'u', password: 'a', smallA: 5n });
  const bad = createSrp({ poolId: 'eu-west-1_P', username: 'u', password: 'b', smallA: 5n });
  const challenge = {
    USER_ID_FOR_SRP: 'u',
    SALT: 'abcdef12',
    SRP_B: modPow(G, 77n, N).toString(16),
    SECRET_BLOCK: 'AAAA',
  };
  const now = new Date(0);
  assert.notEqual(
    good.respond(challenge, now).PASSWORD_CLAIM_SIGNATURE,
    bad.respond(challenge, now).PASSWORD_CLAIM_SIGNATURE,
  );
});
