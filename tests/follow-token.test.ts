import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { tokenVerifier, verifierFromEnv } from '@/lib/follow/id-token';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const PROJECT = 'antojo-test';
const google = generateKeyPairSync('rsa', { modulusLength: 2048 });
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const claims = {
  aud: PROJECT,
  iss: `https://securetoken.google.com/${PROJECT}`,
  sub: 'user-1',
  iat: NOW / 1000 - 60,
  auth_time: NOW / 1000 - 60,
  exp: NOW / 1000 + 3000,
  email: 'Ana@Example.com',
  email_verified: true,
};

function token(changes: object = {}, header: object = { alg: 'RS256', kid: 'k1' }, key: KeyObject = google.privateKey): string {
  const body = `${encode(header)}.${encode({ ...claims, ...changes })}`;
  return `${body}.${sign('RSA-SHA256', Buffer.from(body), key).toString('base64url')}`;
}

const keySet = (until = NOW + 1000) => ({ keys: new Map([['k1', google.publicKey]]), until });
const verify = tokenVerifier({ loadKeys: async () => keySet(), now: () => NOW, project: PROJECT });

describe('a Firebase session', () => {
  it('says who it is, with the address in lower case', async () => {
    expect(await verify(token())).toEqual({ uid: 'user-1', email: 'ana@example.com' });
  });

  it('gives no address that was not proved', async () => {
    expect(await verify(token({ email_verified: false }))).toEqual({ uid: 'user-1', email: null });
    expect(await verify(token({ email_verified: 'true' }))).toEqual({ uid: 'user-1', email: null });
  });

  it.each([
    ['another project', { aud: 'other' }],
    ['another issuer', { iss: 'https://securetoken.google.com/other' }],
    ['no user', { sub: '' }],
    ['an expired one', { exp: NOW / 1000 - 61 }],
    ['one from the future', { iat: NOW / 1000 + 3600 }],
    ['no expiry', { exp: undefined }],
  ])('refuses %s', async (_, changes) => {
    expect(await verify(token(changes))).toBeNull();
  });

  it("refuses a signature that is not Google's, whatever the header says", async () => {
    expect(await verify(token({}, undefined, stranger.privateKey))).toBeNull();
    expect(await verify(token({}, { alg: 'none', kid: 'k1' }))).toBeNull();
    expect(await verify(token({}, { alg: 'HS256', kid: 'k1' }))).toBeNull();
    expect(await verify(token({}, { alg: 'RS256', kid: 'k2' }))).toBeNull();
    const [header, , signature] = token().split('.');
    expect(await verify(`${header}.${encode({ ...claims, sub: 'user-2' })}.${signature}`)).toBeNull();
    for (const text of ['', 'a.b', 'a.b.c', 'x'.repeat(9000)]) expect(await verify(text)).toBeNull();
  });

  it('reads the keys again when they expire, and after a failure', async () => {
    let now = NOW;
    const loadKeys = vi.fn(async () => keySet(now + 1000));
    const check = tokenVerifier({ loadKeys, now: () => now, project: PROJECT });
    await Promise.all([check(token()), check(token())]);
    expect(loadKeys).toHaveBeenCalledTimes(1);
    now += 2000;
    expect(await check(token())).not.toBeNull();
    expect(loadKeys).toHaveBeenCalledTimes(2);

    const flaky = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(keySet());
    const retry = tokenVerifier({ loadKeys: flaky, now: () => NOW, project: PROJECT });
    await expect(retry(token())).rejects.toThrow('down');
    expect(await retry(token())).not.toBeNull();
  });

  it('takes the unsigned sessions of the emulator in development only', async () => {
    const project = 'cambiouruguay-d69e9';
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${encode({ alg: 'none' })}.${encode({ ...claims, aud: project, iss: `https://securetoken.google.com/${project}`, iat: now, auth_time: now, exp: now + 600 })}.`;
    expect(await verifierFromEnv({ NODE_ENV: 'development', NEXT_PUBLIC_FIREBASE_EMULATORS: 'localhost' })(unsigned)).toMatchObject({ uid: 'user-1' });
    expect(await verifierFromEnv({ NODE_ENV: 'production', NEXT_PUBLIC_FIREBASE_EMULATORS: 'localhost' })(unsigned)).toBeNull();
    expect(await verifierFromEnv({ NODE_ENV: 'development' })(unsigned)).toBeNull();
  });
});
