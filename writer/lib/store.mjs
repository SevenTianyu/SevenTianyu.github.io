import { del, get, put } from '@vercel/blob';

// Private storage in the editor project. Bypass the cache on every auth read.
async function read(key) {
  const response = await get(key, { access: 'private', useCache: false });
  if (!response) return null;
  if (response.statusCode !== 200) throw new Error('Storage unavailable');
  return { value: await new Response(response.stream).text(), etag: response.blob.etag };
}

export const store = {
  read,
  async get(key) { return (await read(key))?.value ?? null; },
  async set(key, value, { etag, ttlDays, create = false } = {}) {
    const ttl = key.startsWith('parts/') ? 1 : ttlDays;
    await put(key, value, {
      access: 'private', addRandomSuffix: false, allowOverwrite: !create,
      contentType: 'application/octet-stream',
      ...(ttl && { ttlDays: ttl }), ...(etag && { ifMatch: etag })
    });
  },
  async remove(key) { await del(key); }
};
