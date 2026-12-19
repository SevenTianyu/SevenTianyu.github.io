import { PublicError } from './github.mjs';
import { validPostName } from './post-files.mjs';
import { validSha } from './publish.mjs';

const directory = 'https://api.github.com/repos/SevenTianyu/SevenTianyu.github.io/contents/content/';
const conflict = 'The post changed or is no longer available. Refresh the list before deleting.';
const unavailable = 'Could not confirm deletion. Refresh the list before retrying.';

export async function deletePost(input, { token, fetcher = fetch }) {
  if (typeof token !== 'string' || !token || /\s/.test(token)) {
    throw new PublicError(401, 'Sign in to delete a post.');
  }
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).length !== 3 || !['name', 'sha', 'confirm'].every(k => Object.hasOwn(input, k)) ||
      !validPostName(input.name) || !validSha(input.sha) || input.confirm !== true) {
    throw new PublicError(400, 'Confirm the exact post and version to delete.');
  }
  const { name, sha } = input;
  const url = directory + encodeURIComponent(name);

  async function request(method) {
    const remove = method === 'DELETE';
    let response;
    try {
      response = await fetcher(remove ? url : url + '?ref=main', {
        method, credentials: 'omit', cache: 'no-store', redirect: 'error',
        headers: {
          Authorization: 'Bearer ' + token, 'User-Agent': 'treeyeert-writer',
          Accept: remove ? 'application/vnd.github+json' : 'application/vnd.github.object+json',
          ...(remove && { 'Content-Type': 'application/json' })
        },
        body: remove ? JSON.stringify({ message: 'Delete ' + name, branch: 'main', sha }) : undefined,
        signal: AbortSignal.timeout(25000)
      });
    } catch {
      throw new PublicError(502, unavailable);
    }
    const { status, headers } = response;
    if (status === 401) throw new PublicError(401, 'Sign in to GitHub again.');
    if (status === 429 || (status === 403 &&
        (headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after')))) {
      throw new PublicError(429, 'GitHub is limiting requests. Try again later.');
    }
    if (status === 403) throw new PublicError(403, 'GitHub denied access to this repository.');
    if ([404, 409, 422].includes(status)) throw new PublicError(409, conflict);
    if (status !== 200) throw new PublicError(502, unavailable);
    try { return await response.json(); }
    catch { throw new PublicError(502, unavailable); }
  }

  const info = await request('GET');
  if (info?.type !== 'file' || info.name !== name || info.path !== 'content/' + name || info.sha !== sha ||
      info.target != null || info.submodule_git_url != null ||
      (info.mode != null && !['100644', '100755'].includes(info.mode))) {
    throw new PublicError(409, conflict);
  }
  // Send the version confirmed by the owner so concurrent edits fail at GitHub.
  const result = await request('DELETE');
  if (!validSha(result?.commit?.sha)) throw new PublicError(502, unavailable);
  return { commit: { sha: result.commit.sha } };
}
