import test from 'node:test';
import assert from 'node:assert/strict';
import { deletePost } from '../lib/delete-post.mjs';
import { PublicError } from '../lib/github.mjs';

const token = 'mock-access-token';
const name = 'Notes_山坡.md';
const sha = 'a'.repeat(40);
const confirmed = { name, sha, confirm: true };
const file = { type: 'file', name, path: 'content/' + name, sha };
const commit = { sha: 'b'.repeat(40) };
const url = 'https://api.github.com/repos/SevenTianyu/SevenTianyu.github.io/contents/content/Notes_%E5%B1%B1%E5%9D%A1.md';

function fixture(...responses) {
  const calls = [];
  async function fetcher(url, options) {
    calls.push({ url, ...options });
    if (!responses.length) throw Object.assign(Error(token), { status: 400 });
    const next = responses.shift();
    return next instanceof Response ? next : Response.json(next);
  }
  const remove = (input = confirmed, credential = token) =>
    deletePost(input, { token: credential, fetcher });
  return { calls, remove };
}

function rejected(operation, status) {
  return assert.rejects(operation, error =>
    error instanceof PublicError && error.status === status && !error.message.includes(token));
}

test('delete only the confirmed Unicode Markdown file at the exact revision on main', async () => {
  const f = fixture(file, { commit: { ...commit, message: token }, content: null, secret: token });
  assert.deepEqual(await f.remove(), { commit });
  assert.deepEqual(f.calls.map(c => [c.url, c.method]), [[url + '?ref=main', 'GET'], [url, 'DELETE']]);
  for (const call of f.calls) {
    assert.equal(call.redirect, 'error');
    assert.equal(call.cache, 'no-store');
    assert.equal(call.headers.Authorization, 'Bearer ' + token);
  }
  assert.equal(f.calls[0].body, undefined);
  assert.deepEqual(JSON.parse(f.calls[1].body), { message: 'Delete ' + name, branch: 'main', sha });
});

test('delete requires credentials, exactly three fields, confirmation and a safe file name', async () => {
  const f = fixture();
  for (const key of ['', ' ', null]) await rejected(f.remove(confirmed, key), 401);
  for (const input of [
    null, [], {}, { name, sha }, { name, confirm: true }, { sha, confirm: true },
    { ...confirmed, confirm: false }, { ...confirmed, confirm: 'true' }, { ...confirmed, confirm: 1 },
    { ...confirmed, sha: 'bad' }, { ...confirmed, branch: 'main' }, { ...confirmed, path: file.path }
  ]) await rejected(f.remove(input), 400);
  for (const invalid of [
    '../post.md', '..%2Fpost.md', 'nested/file.md', 'post.md?ref=else', 'logo.svg',
    'index.md', 'README.md', '.gitkeep', 'post.md\n', 'a'.repeat(251) + '.md'
  ]) await rejected(f.remove({ ...confirmed, name: invalid }), 400);
  assert.equal(f.calls.length, 0);
});

test('refuse missing, stale, renamed, linked and non-file metadata before DELETE', async () => {
  for (const info of [
    null, [], {}, new Response(token, { status: 404 }),
    ...[{ sha: 'c'.repeat(40) }, { name: 'other.md' }, { path: 'other/' + name },
      { type: 'dir' }, { type: 'symlink' }, { target: '../other.md' }, { mode: '120000' },
      { type: 'submodule' }, { submodule_git_url: 'other' }, { mode: '160000' }
    ].map(change => ({ ...file, ...change }))
  ]) {
    const f = fixture(info);
    await rejected(f.remove(), 409);
    assert.deepEqual(f.calls.map(c => c.method), ['GET']);
  }
});

test('GitHub deletion conflicts and ambiguous failures never trigger a retry or leak upstream data', async () => {
  for (const [status, expected] of [
    [404, 409], [409, 409], [422, 409], [401, 401], [403, 403], [429, 429], [500, 502]
  ]) {
    const f = fixture(file, new Response(token, { status }));
    await rejected(f.remove(), expected);
    assert.deepEqual(f.calls.map(c => c.method), ['GET', 'DELETE']);
  }
  for (const responses of [[], [file], [file, new Response(token)], [file, { commit: { sha: token } }]]) {
    await rejected(fixture(...responses).remove(), 502);
  }
});
