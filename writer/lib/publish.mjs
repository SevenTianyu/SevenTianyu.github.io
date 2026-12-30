import { isUtf8 } from 'node:buffer';
import { PublicError } from './github.mjs';
import { previewKeys, validPostDate, validPostName, validPostText, validPreviewImage } from './post-files.mjs';

const directory = 'https://api.github.com/repos/SevenTianyu/SevenTianyu.github.io/contents/content/';
const partSize = 3 * 1024 * 1024; // Base64 characters, always on a four-character boundary.
export const maxBytes = 25 * 1024 * 1024;
export const validSha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const conflict = 'The post changed on GitHub. Reopen the latest version before saving your changes.';

class PublishError extends PublicError {}
function fail(status, message) {
  throw new PublishError(status, message);
}

function validatePart({ intent, name, sha, content, index, total, enBytes }, editions) {
  // An edit without its base version must never fall through to a new commit.
  if (intent !== 'create' && intent !== 'update') {
    fail(400, 'Download your draft, then refresh the editor before publishing.');
  }
  if (!validPostName(name) || (!editions && (intent === 'update' ? !validSha(sha) : sha !== undefined))) {
    fail(400, 'Invalid post name or version.');
  }
  if (typeof content !== 'string' || !content.length || content.length > partSize ||
      (index < total - 1 && (content.length !== partSize || content.includes('=')))) {
    fail(400, 'Invalid upload part.');
  }
  // Buffer.from alone accepts truncated and non-standard encodings.
  const bytes = Buffer.from(content, 'base64');
  if (bytes.toString('base64') !== content) fail(400, 'Invalid base64.');
  const length = index * (partSize * 3 / 4) + bytes.length;
  if (length > maxBytes + (editions ? enBytes : 0)) {
    fail(413, 'Each edition and its images must fit within 25 MiB.');
  }
}

// Match only fields emitted by the editor. Arbitrary Jekyll fields could
// change the output path or override the site's rendering settings.
const optionalFields = ['date', ...previewKeys];
const primary = 'category: (?<category>Essays|Books|Tech)\\n';
const order = '(?:order: (?<order>\\d{1,15})\\n)?';
const postHeaders = {
  en: header(primary + order),
  standalone: header(primary + 'standalone: true\\n' + order),
  translation: header('(?:source_order: (?<source_order>\\d{1,15})\\n)?', true)
};

function header(fields, translation = false) {
  return new RegExp(
    '^---\\ntitle: (?<title>[^\\n]+)\\n' + fields +
    (translation ? previewKeys : optionalFields).map(key => '(?:' + key + ': (?<' + key + '>[^\\n]+)\\n)?').join('') +
    (translation ? '' : 'published: true\\n') + '---\\n'
  );
}

export function validatePost(bytes, token, kind = 'en') {
  if (bytes.length > maxBytes) fail(413, 'Each edition and its images must fit within 25 MiB.');
  if (!isUtf8(bytes)) fail(400, 'Expected a UTF-8 Markdown file.');
  const text = bytes.toString('utf8');
  // Existing translations may place source_order before title. Swap those
  // two lines for validation only, keeping the uploaded bytes unchanged.
  const normalized = kind === 'translation'
    ? text.replace(/^---\n(source_order: \d{1,15}\n)(title: [^\n]+\n)/, '---\n$2$1') : text;
  const header = normalized.match(postHeaders[kind]);
  if (!header || /[\x00-\x08\x0b-\x1f\x7f]/.test(text) || !text.slice(header[0].length).trim()) {
    fail(400, 'Check the post fields and body, and uncheck Save as draft.');
  }
  const meta = header.groups;
  const values = [text];
  for (const key of ['title', ...optionalFields]) {
    const raw = meta[key];
    if (raw === undefined) continue;
    let value;
    try { value = JSON.parse(raw); } catch { /* Reject below. */ }
    if (!validPostText(value) || !value.trim()) fail(400, 'Enter single-line text for ' + key + '.');
    if (key === 'date' && !validPostDate(value)) fail(400, 'Use a valid publication date in YYYY-MM-DD format.');
    if (key === 'image' && !validPreviewImage(value)) fail(400, 'Use a site image path or HTTPS image URL.');
    values.push(value);
    meta[key] = value;
  }
  const secret = /(?:github_pat_|gh[pousr]_)[a-zA-Z0-9_]{20,}|-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/;
  if (values.some(value => value.includes(token) || secret.test(value))) {
    fail(400, 'Remove the credential from this post before publishing.');
  }
  return { meta, body: text.slice(header[0].length) };
}

async function assemble(input, store, sessionId, editions) {
  const { upload, index, total, name, sha, content } = input;
  const key = i => 'parts/' + sessionId + (editions ? '/editions/' : '/') + upload + '/' + i;
  const last = index === total - 1;
  try {
    validatePart(input, editions);
    if (total === 1) return content;
    const versions = editions ? [input.base.en, input.base.zh, input.enBytes] : [sha ?? null];
    const prefix = JSON.stringify([input.intent, name, ...versions, total]) + '\n';
    if (!last) {
      await store.set(key(index), prefix + content);
      return null;
    }
    const parts = [];
    // Bounded parallel reads keep two large editions within the function timeout.
    for (let i = 0; i < index; i += 4) {
      const batch = Array.from({ length: Math.min(4, index - i) }, (_, j) => store.get(key(i + j)));
      for (const part of await Promise.all(batch)) {
        if (!part?.startsWith(prefix) || part.length !== prefix.length + partSize) {
          fail(400, 'Incomplete or mismatched upload. Please upload the post again.');
        }
        parts.push(part.slice(prefix.length));
      }
    }
    return parts.join('') + content;
  } finally {
    // Finish cleanup before the GitHub request, including on malformed final parts.
    if (last && index) await Promise.all(Array.from({ length: index }, async (_, i) => store.remove(key(i))));
  }
}

async function commit({ name, sha }, content, token, fetcher) {
  const url = directory + encodeURIComponent(name);
  async function request(method) {
    const write = method === 'PUT';
    let response;
    try {
      response = await fetcher(write ? url : url + '?ref=main', {
        method, redirect: 'error', cache: 'no-store',
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: write ? 'application/vnd.github+json' : 'application/vnd.github.object+json',
          'User-Agent': 'treeyeert-writer',
          'Content-Type': 'application/json'
        },
        body: write ? JSON.stringify({
          message: (sha ? 'Update ' : 'Publish ') + name, branch: 'main', content,
          ...(sha && { sha })
        }) : undefined,
        signal: AbortSignal.timeout(write ? 90000 : 30000)
      });
    } catch {
      fail(502, 'Could not reach GitHub. Check the published version before retrying.');
    }
    const { status } = response;
    if (!write && status === 404) return null;
    if (status === 401) fail(401, 'Your GitHub session expired. Sign in again.');
    if (status === 403 || status === 404) fail(403, 'GitHub denied access to this repository.');
    if (status === 409 || status === 422) fail(409, conflict);
    if (status === 429) fail(429, 'GitHub is rate limiting requests. Try again later.');
    if (status !== 200 && !(write && status === 201)) fail(502, 'GitHub could not process the request.');
    let result;
    try { result = await response.json(); }
    catch { fail(502, 'GitHub returned an invalid response.'); }
    if (!write && (result?.type !== 'file' || !validSha(result?.sha))) {
      fail(409, 'GitHub could not verify the existing file. Choose another name.');
    }
    return result;
  }

  const current = await request('GET');
  if (current !== null && !sha) fail(409, 'That file already exists. Use another name or open the published post.');
  if (sha && current?.sha !== sha) fail(409, conflict);
  // Always send the editor's original SHA. GitHub checks it again atomically.
  const result = await request('PUT');
  if (!validSha(result?.content?.sha) || !validSha(result?.commit?.sha)) {
    fail(502, 'Check the published version on GitHub before retrying.');
  }
  return { content: { sha: result.content.sha }, commit: { sha: result.commit.sha } };
}

export async function receiveUpload(input, { token, sessionId, store }, editions = false) {
  if (typeof token !== 'string' || !token || /\s/.test(token) ||
      typeof sessionId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(sessionId)) {
    fail(401, 'Sign in to publish.');
  }
  const { upload, index, total } = input ?? {};
  const maxParts = Math.ceil((editions ? 2 : 1) * maxBytes / (partSize * 3 / 4));
  if (typeof upload !== 'string' || !/^[a-f0-9]{32}$/.test(upload) ||
      !Number.isInteger(total) || total < 1 || total > maxParts ||
      !Number.isInteger(index) || index < 0 || index >= total) {
    fail(400, 'Invalid upload parameters.');
  }
  try { return await assemble(input, store, sessionId, editions); }
  catch (error) {
    if (error instanceof PublishError) throw error;
    fail(503, 'Temporary storage is unavailable. Please upload the post again.');
  }
}

export async function publish(input, options) {
  const { token, fetcher = fetch } = options;
  const content = await receiveUpload(input, options);
  if (!content) return { pending: true };
  validatePost(Buffer.from(content, 'base64'), token);
  return commit(input, content, token, fetcher);
}
