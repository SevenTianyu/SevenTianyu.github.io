import { EncryptJWT, jwtDecrypt } from 'jose';
import { appPath, digest, owner, random, PublicError, origin } from './github.mjs';

export const lifetime = 30 * 24 * 3600;
const now = () => Math.floor(Date.now() / 1000);
const valid = value => typeof value === 'string' && /^[\w-]{43}$/.test(value);
const sessionPath = key => 'sessions/' + digest(key);

// The opaque, per-login browser cookie and the private server record are both
// required. Neither contains a plaintext GitHub token. There is no signing key.
async function save(store, key, fields, expiresAt, etag) {
  const record = await new EncryptJWT(fields)
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuer(origin).setSubject(String(owner)).setExpirationTime(expiresAt)
    .encrypt(Buffer.from(key, 'base64url'));
  await store.set(sessionPath(key), record, {
    create: !etag, etag, ttlDays: Math.max(1, Math.ceil((expiresAt - now()) / 86400))
  });
}

export async function createSession(store, fields) {
  const key = random();
  await save(store, key, fields, now() + lifetime);
  return key;
}

export async function logout(store, key) {
  if (valid(key)) await store.remove(sessionPath(key));
}

export async function session(store, key, gh) {
  if (!valid(key)) return null;
  const stored = await store.read(sessionPath(key));
  if (!stored) return null;
  let payload;
  try {
    ({ payload } = await jwtDecrypt(stored.value, Buffer.from(key, 'base64url'), {
      issuer: origin, subject: String(owner), requiredClaims: ['exp'],
      keyManagementAlgorithms: ['dir'], contentEncryptionAlgorithms: ['A256GCM']
    }));
  } catch { return null; }
  const sessionId = digest(key);
  if (!payload.expires || payload.expires > Date.now() + 120000) {
    return { token: payload.token, sessionId };
  }
  if (!payload.refresh) return null;
  const app = JSON.parse(await store.get(appPath));
  try {
    const fresh = await gh.refresh(app, payload.refresh);
    await gh.verify(fresh.token, app);
    await save(store, key, fresh, payload.exp, stored.etag);
    return { token: fresh.token, sessionId };
  } catch (error) {
    // Another tab may have finished rotating the token first.
    const current = await store.read(sessionPath(key));
    if (!current) return null;
    if (current.etag !== stored.etag) return session(store, key, gh);
    if (error instanceof PublicError && error.status === 401) return null;
    throw error;
  }
}
