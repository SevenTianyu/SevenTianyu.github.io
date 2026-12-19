import { PublicError } from './github.mjs';
import { validSha } from './publish.mjs';
import { validPostName, withTitles } from './post-files.mjs';

const repo = 'https://api.github.com/repos/SevenTianyu/SevenTianyu.github.io';
const directory = '/contents/content';
const changed = 'The post changed on GitHub. Reload the list to open the latest version.';
const unavailable = 'GitHub could not return your posts. Please try again.';

export async function library(input, { token, fetcher = fetch }) {
  if (!token) throw new PublicError(401, 'Sign in to open your posts.');
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new PublicError(400, 'Invalid post selection.');
  }
  const listing = Object.keys(input).length === 0;
  const { name, sha } = input;
  if (!listing && (!validPostName(name) || !validSha(sha))) {
    throw new PublicError(400, 'Invalid post name or version.');
  }

  async function read(path, media = 'application/vnd.github+json') {
    const response = await fetcher(repo + path, {
      method: 'GET', credentials: 'omit', cache: 'no-store', redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, Accept: media, 'User-Agent': 'treeyeert-writer' },
      signal: AbortSignal.timeout(25000)
    });
    if (response.status === 401) throw new PublicError(401, 'Your GitHub session expired. Sign in again.');
    if (response.status === 429 || (response.status === 403 &&
        (response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after')))) {
      throw new PublicError(429, 'GitHub is limiting requests. Wait a few minutes and retry.');
    }
    if (response.status === 403) throw new PublicError(403, 'Check the GitHub App’s access to SevenTianyu.github.io.');
    if (response.status === 404) {
      if (listing) throw new PublicError(404, 'Could not find the content folder on GitHub.');
      throw new PublicError(409, changed);
    }
    if (response.status !== 200) throw new PublicError(502, unavailable);
    return response;
  }

  try {
    if (listing) {
      const files = await (await read(directory + '?ref=main')).json();
      if (!Array.isArray(files)) throw new PublicError(502, unavailable);
      const posts = files
        .filter(file => file?.type === 'file' && validPostName(file.name) && validSha(file.sha))
        .map(({ type, name, sha, size }) => ({ type, name, sha, size }));
      return { files: await withTitles(posts, fetcher) };
    }

    // Authorize a file path, never an arbitrary blob ID supplied by the browser.
    const path = directory + '/' + encodeURIComponent(name) + '?ref=main';
    const info = await (await read(path, 'application/vnd.github.object+json')).json();
    if (info.type !== 'file' || info.name !== name || info.sha !== sha || info.submodule_git_url) {
      throw new PublicError(409, changed);
    }
    if (!Number.isSafeInteger(info.size) || info.size < 1 || info.size > 25 * 1024 * 1024) {
      throw new PublicError(413, 'Choose a nonempty Markdown file of up to 25 MiB.');
    }
    // The Contents API omits the body above 1 MiB. Read that exact revision
    // as a stream, so large embedded images do not hit the response-size limit.
    if (info.encoding === 'base64' && info.content) {
      const bytes = Buffer.from(info.content, 'base64');
      if (bytes.length !== info.size) throw new PublicError(502, unavailable);
      return { text: bytes.toString('utf8'), size: info.size };
    }
    const raw = await read('/git/blobs/' + info.sha, 'application/vnd.github.raw+json');
    return { stream: raw.body, size: info.size };
  } catch (error) {
    if (error instanceof PublicError) throw error;
    throw new PublicError(502, unavailable);
  }
}
