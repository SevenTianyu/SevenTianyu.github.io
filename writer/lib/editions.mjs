import { PublicError } from './github.mjs';
import { validPostName, withTitles, previewKeys } from './post-files.mjs';
import { maxBytes, receiveUpload, validSha, validatePost } from './publish.mjs';

const repo = 'https://api.github.com/repos/SevenTianyu/SevenTianyu.github.io/git/';
const languages = ['en', 'zh'];
const path = (name, lang) => (lang === 'en' ? 'content/' : 'zh/content/') + name;
const conflict = 'An edition changed on GitHub. Reopen the post before trying again.';
const unavailable = 'Could not verify the GitHub response. Check the repository before retrying.';
const regular = entry => entry?.type === 'blob' && ['100644', '100755'].includes(entry.mode) && validSha(entry.sha);

function fail(status, message) {
  throw new PublicError(status, message);
}

function exact(input, keys) {
  return input && typeof input === 'object' && !Array.isArray(input) &&
    Object.keys(input).length === keys.length && keys.every(key => Object.hasOwn(input, key));
}

function validBase(base) {
  return exact(base, languages) && languages.every(lang => base[lang] === null || validSha(base[lang]));
}

// Only relative Git data API paths constructed below ever receive the token.
function api({ token, fetcher = fetch }) {
  if (!token || typeof token !== 'string' || /\s/.test(token)) fail(401, 'Sign in to continue.');
  return async function request(endpoint, method = 'GET', data, raw = false) {
    try {
      const res = await fetcher(repo + endpoint, {
        method, redirect: 'error', cache: 'no-store', credentials: 'omit',
        headers: {
          Authorization: 'Bearer ' + token, 'User-Agent': 'treeyeert-writer',
          Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
          ...(data && { 'Content-Type': 'application/json' })
        },
        body: data && JSON.stringify(data),
        signal: AbortSignal.timeout(method === 'POST' ? 60000 : 25000)
      });
      if (res.status === 401) fail(401, 'Sign in to GitHub again.');
      if (res.status === 429 || (res.status === 403 &&
          (res.headers.get('x-ratelimit-remaining') === '0' || res.headers.has('retry-after')))) {
        fail(429, 'GitHub is limiting requests. Wait a few minutes and retry.');
      }
      if (res.status === 403 || res.status === 404) fail(403, 'Check the GitHub App’s access to this repository.');
      if ([409, 422].includes(res.status)) fail(409, conflict);
      if (res.status !== (method === 'POST' ? 201 : 200)) fail(502, unavailable);
      const result = raw ? res : await res.json();
      if (!result || typeof result !== 'object') fail(502, unavailable);
      return result;
    } catch (error) {
      if (error instanceof PublicError) throw error;
      fail(502, unavailable);
    }
  };
}

// A single tree snapshot distinguishes a genuinely absent counterpart from a
// failed request. Never treat a truncated tree as evidence that a file is new.
async function entries(request, tree = 'main') {
  const response = await request('trees/' + tree + '?recursive=1');
  if (!validSha(response.sha) || (tree !== 'main' && response.sha !== tree) ||
      response.truncated !== false || !Array.isArray(response.tree)) fail(502, unavailable);
  const files = new Map();
  for (const item of response.tree) {
    if (typeof item?.path !== 'string' || files.has(item.path)) fail(502, unavailable);
    if (['content', 'zh', 'zh/content'].includes(item.path) && item.type !== 'tree') fail(409, conflict);
    files.set(item.path, item);
  }
  return files;
}

async function readBlob(request, entry) {
  if (!Number.isSafeInteger(entry.size) || entry.size < 1 || entry.size > maxBytes) {
    fail(413, 'Each edition must be a nonempty Markdown file of up to 25 MiB.');
  }
  const raw = await request('blobs/' + entry.sha, 'GET', undefined, true);
  if (!raw.body) fail(502, unavailable);
  return raw;
}

export async function editionLibrary(input, options) {
  const request = api(options);
  const listing = exact(input, []);
  if (!listing && (!exact(input, ['name', 'lang', 'sha']) || !validPostName(input.name) ||
      !languages.includes(input.lang) || !validSha(input.sha))) fail(400, 'Invalid edition selection.');
  const files = await entries(request);
  if (!listing) {
    const file = files.get(path(input.name, input.lang));
    if (!regular(file) || file.sha !== input.sha) fail(409, conflict);
    return { stream: (await readBlob(request, file)).body, size: file.size };
  }
  const posts = new Map();
  for (const [key, file] of files) {
    const match = /^(zh\/)?content\/([^/]+)$/.exec(key);
    if (!match || !validPostName(match[2]) || !regular(file)) continue;
    const name = match[2];
    const record = posts.get(name) ?? { name, en: null, zh: null };
    record[match[1] ? 'zh' : 'en'] = file.sha;
    posts.set(name, record);
  }
  return { files: await withTitles([...posts.values()], options.fetcher ?? fetch) };
}

async function snapshot(request, name, base) {
  const ref = await request('ref/heads/main');
  if (ref.ref !== 'refs/heads/main' || ref.object?.type !== 'commit' || !validSha(ref.object.sha)) fail(502, unavailable);
  const head = ref.object.sha;
  const commit = await request('commits/' + head);
  const tree = commit.tree?.sha;
  if (commit.sha !== head || !validSha(tree)) fail(502, unavailable);
  const files = await entries(request, tree);
  const current = {};
  for (const lang of languages) {
    const entry = files.get(path(name, lang));
    if ((entry && !regular(entry)) || (entry?.sha ?? null) !== base[lang]) fail(409, conflict);
    current[lang] = entry;
  }
  return { head, tree, current };
}

// Blobs, tree and commit are not on main until the final fast-forward. If
// another commit wins the race GitHub rejects this sibling instead of merging
// either edition on its own.
async function commitEditions(request, { name, base }, { head, tree, current }, changes, verb) {
  const versions = { ...base };
  const files = await Promise.all(Object.keys(changes).map(async lang => {
    let sha = null;
    if (changes[lang] !== null) {
      const result = await request('blobs', 'POST', {
        encoding: 'base64', content: changes[lang].toString('base64')
      });
      if (!validSha(result.sha)) fail(502, unavailable);
      sha = result.sha;
    }
    versions[lang] = sha;
    return { path: path(name, lang), type: 'blob', mode: current[lang]?.mode ?? '100644', sha };
  }));
  const next = await request('trees', 'POST', { base_tree: tree, tree: files });
  if (!validSha(next.sha)) fail(502, unavailable);
  if (next.sha === tree) fail(409, 'These editions are already saved. Reopen the post to check.');
  const commit = await request('commits', 'POST', {
    message: verb + ' ' + name, tree: next.sha, parents: [head]
  });
  if (!validSha(commit.sha)) fail(502, unavailable);
  const ref = await request('refs/heads/main', 'PATCH', { sha: commit.sha, force: false });
  if (ref.ref !== 'refs/heads/main' || ref.object?.sha !== commit.sha) fail(502, unavailable);
  return { ...versions, commit: { sha: commit.sha } };
}

function validatePair(en, zh, token) {
  const primary = en && validatePost(en, token);
  const chinese = zh && validatePost(zh, token, en ? 'translation' : 'standalone');
  if (primary && chinese && primary.meta.order !== chinese.meta.source_order) {
    fail(400, 'The Chinese translation must match the English post’s order.');
  }
  return { primary, chinese };
}

export async function publishEditions(input, options) {
  const request = api(options);
  const { base, intent, name, enBytes } = input ?? {};
  if (!exact(input, ['base', 'intent', 'name', 'enBytes', 'upload', 'index', 'total', 'content']) ||
      !validBase(base) || intent !== (base.en || base.zh ? 'update' : 'create') ||
      !Number.isSafeInteger(enBytes) || enBytes < 0) fail(400, 'Invalid edition upload.');
  if (enBytes > maxBytes) fail(413, 'Each edition and its images must fit within 25 MiB.');
  const content = await receiveUpload(input, options, true);
  if (!content) return { pending: true };
  // The byte offset is explicit because UTF-8 code points and file boundaries
  // need not align with the Base64 upload parts.
  const bytes = Buffer.from(content, 'base64');
  if (enBytes > bytes.length) fail(400, 'Incomplete English edition.');
  const changes = {};
  if (enBytes) changes.en = bytes.subarray(0, enBytes);
  if (bytes.length > enBytes) changes.zh = bytes.subarray(enBytes);
  if (languages.some(lang => base[lang] && !changes[lang])) {
    fail(400, 'To remove a published edition, use Delete instead.');
  }
  validatePair(changes.en, changes.zh, options.token);
  const state = await snapshot(request, name, base);
  return commitEditions(request, input, state, changes, intent === 'create' ? 'Publish' : 'Update');
}

async function promoteChinese(request, current, token) {
  // Keep the surviving translation visible with its original date, category
  // and effective cover. Only promote the two exact, validated base revisions.
  const [en, zh] = await Promise.all(languages.map(async lang => {
    const file = current[lang];
    const res = await readBlob(request, file);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length !== file.size) fail(502, unavailable);
    return bytes;
  }));
  const { primary: { meta }, chinese } = validatePair(en, zh, token);
  const preview = { ...chinese.meta, image: chinese.meta.image ?? meta.image };
  const result = Buffer.from([
    '---', 'title: ' + JSON.stringify(chinese.meta.title), 'category: ' + meta.category, 'standalone: true',
    ...(meta.order ? ['order: ' + meta.order] : []),
    ...(meta.date ? ['date: ' + JSON.stringify(meta.date)] : []),
    ...previewKeys.filter(key => preview[key]).map(key => key + ': ' + JSON.stringify(preview[key])),
    'published: true', '---', chinese.body
  ].join('\n'));
  validatePost(result, token, 'standalone');
  return result;
}

export async function deleteEditions(input, options) {
  const request = api(options);
  const { name, base, remove, confirm } = input ?? {};
  if (!exact(input, ['name', 'base', 'remove', 'confirm']) || !validPostName(name) ||
      !validBase(base) || (!base.en && !base.zh) || confirm !== true ||
      (remove !== 'both' && (!languages.includes(remove) || !base[remove]))) {
    fail(400, 'Confirm the exact post and editions to delete.');
  }
  const state = await snapshot(request, name, base);
  const changes = {};
  for (const lang of languages) {
    if (base[lang] && (remove === 'both' || remove === lang)) changes[lang] = null;
  }
  if (remove === 'en' && base.zh) changes.zh = await promoteChinese(request, state.current, options.token);
  const verb = remove === 'both' ? 'Delete' : 'Delete ' + (remove === 'zh' ? 'Chinese' : 'English') + ' edition of';
  return commitEditions(request, input, state, changes, verb);
}
