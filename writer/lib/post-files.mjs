// GitHub Pages writes a .html file on a filesystem with 255-byte path components.
const nameBytes = new TextEncoder();
const maxStemBytes = 255 - '.html'.length;
const reservedName = /^(?:index|readme|about|writing)$/i;

export function validPostName(name) {
  if (typeof name !== 'string' || !name.endsWith('.md')) return false;
  const stem = name.slice(0, -3);
  return /^[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*$/u.test(stem) &&
    !reservedName.test(stem) && nameBytes.encode(stem).length <= maxStemBytes;
}

export function titleStem(title) {
  const words = title.normalize('NFC').match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu);
  if (!words) return title.trim() ? 'Post' : '';
  const stem = words.join('_');
  return reservedName.test(stem) ? stem + '_post' : stem;
}

export function fitStem(stem) {
  const bytes = nameBytes.encode(stem);
  if (bytes.length <= maxStemBytes) return stem;
  // Drop a partial UTF-8 character and any dangling word separator.
  return new TextDecoder().decode(bytes.subarray(0, maxStemBytes)).replace(/[_-]*\uFFFD?$/u, '');
}

// The public index supplies display titles and ordering only. GitHub controls
// which posts can appear, including new posts still waiting for a Pages build.
export async function withTitles(files, fetcher) {
  if (!files.length) return files;
  try {
    const response = await fetcher('https://seventianyu.github.io/posts.json', {
      method: 'GET', credentials: 'omit', cache: 'no-store', redirect: 'error',
      headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(2200)
    });
    if (!response.ok) return files;
    const index = await response.json();
    if (!Array.isArray(index)) return files;
    const pending = new Map(files.map(file => [file.name, file]));
    const published = [];
    for (const entry of index) {
      const file = pending.get(entry?.name);
      if (!file || typeof entry.title !== 'string' || !entry.title.trim()) continue;
      published.push({ ...file, title: entry.title.trim() });
      pending.delete(file.name);
    }
    return [...pending.values(), ...published];
  } catch {
    return files;
  }
}
