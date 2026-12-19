import test from 'node:test';
import assert from 'node:assert/strict';
import { publish } from '../lib/publish.mjs';
import { titleStem, fitStem, postDate, validPostDate, validPostName } from '../lib/post-files.mjs';

const token = 'mock-session-credential';
const sha = 'a'.repeat(40);
const fresh = { content: { sha: 'b'.repeat(40) }, commit: { sha: 'c'.repeat(40) } };
const current = { type: 'file', sha };
const missing = [404, { message: 'Not Found' }];
const saved = [201, { ...fresh, url: 'ignored' }];
const header = '---\ntitle: "山坡 🌿"\ncategory: Books\norder: 1\npublished: true\n---\n\n';
const body = '照片\n\n![View][image-1]\n\n[image-1]: data:image/png;base64,QUJD\n';
const encode = value => Buffer.from(value).toString('base64');
const input = {
  name: 'a-hill.md', upload: 'f'.repeat(32), index: 0, total: 1, content: encode(header + body)
};
const url = 'https://api.github.com/repos/SevenTianyu/SevenTianyu.github.io/contents/content/a-hill.md';

function setup(...responses) {
  const calls = [], data = new Map();
  const store = {
    async set(key, value) { data.set(key, value); },
    async get(key) { return data.get(key) ?? null; },
    async remove(key) { data.delete(key); }
  };
  async function fetcher(url, options) {
    calls.push({ url, ...options });
    const response = responses.shift();
    if (!response) throw new Error(token);
    return Response.json(response[1], { status: response[0] });
  }
  const send = (fields = {}, options = {}) => publish({ ...input, intent: fields.sha ? 'update' : 'create', ...fields }, {
    token, store, sessionId: 'one', fetcher, ...options
  });
  return { send, calls, data };
}

const rejected = (operation, status) => assert.rejects(operation, error =>
  error.status === status && !error.message.includes(token));

test('create commits one UTF-8 Markdown post to the fixed branch, with no extra response fields', async () => {
  const { send, calls } = setup(missing, saved);
  assert.deepEqual(await send({ branch: 'ignored', path: '/other' }), fresh);
  assert.deepEqual(calls.map(r => [r.url, r.method]), [[url + '?ref=main', 'GET'], [url, 'PUT']]);
  for (const request of calls) {
    assert.equal(request.headers.Authorization, 'Bearer ' + token);
    assert.equal(request.redirect, 'error');
  }
  const payload = JSON.parse(calls[1].body);
  assert.equal(payload.branch, 'main');
  assert.equal(Object.hasOwn(payload, 'sha'), false);
  assert.equal(payload.content, input.content);
  assert(!calls[1].body.includes(token));
});

test('post dates use the Shanghai calendar and reject nonexistent days', () => {
  const midnight = Date.parse('2024-02-28T16:00:00Z');
  assert.equal(postDate(midnight - 1), '2024-02-28');
  assert.equal(postDate(String(midnight)), '2024-02-29');
  assert.equal(postDate(Date.parse('2024-12-31T16:00:00Z')), '2025-01-01');
  for (const value of ['0001-01-01', '1856-02-29', '2000-02-29', '9999-12-31']) {
    assert.equal(validPostDate(value), true);
  }
  for (const value of [undefined, null, 20010101, '', '0000-01-01', '1900-02-29', '2025-02-29',
    '2001-04-31', '2025-13-01', '2025-01-00', '1-1-1', '2025-1-1', '2024-02-29T00:00:00Z']) {
    assert.equal(validPostDate(value), false);
  }
});

test('backdating and later edits preserve date, order and preview fields', async () => {
  const content = encode(header.replace('published:', 'date: "1996-02-29"\ndescription: "A note"\npublished:') + body);
  const { send, calls } = setup(missing, saved, [200, current], [200, fresh]);
  await send({ content });
  await send({ content, sha });
  assert.equal(JSON.parse(calls[1].body).content, content);
  assert.equal(JSON.parse(calls[3].body).content, content);
  for (const value of ['"2025-02-29"', '"2000-12-32"', 'false', '"2024-02-29"\ndate: "2024-03-01"']) {
    await rejected(send({ content: encode(header.replace('published:', 'date: ' + value + '\npublished:') + body) }), 400);
  }
  assert.equal(calls.length, 4);
});

test('link preview fields survive creates and edits, including partial and quoted values', async () => {
  for (const preview of [
    { description: '山坡 🌿 — “A: B” #1', image: '/assets/social/same-text-different-roles.png', image_alt: 'An "A" & a B' },
    { image: 'assets/social/Café.jpg' },
    { image: 'https://example.test/a.webp?width=1200&height=600' },
    { image: 'https://example.test/cover?format=png' },
    { description: 'A description without an image' },
    { image_alt: 'An alternative description' }
  ]) {
    const lines = Object.entries(preview).map(([key, value]) => key + ': ' + JSON.stringify(value));
    const content = encode(header.replace('published:', lines.join('\n') + '\npublished:') + body);
    const { send, calls } = setup(missing, saved, [200, current], [200, fresh]);
    await send({ content });
    await send({ content, sha });
    assert.equal(JSON.parse(calls[1].body).content, content);
    assert.equal(JSON.parse(calls[3].body).content, content);
  }
});

test('unsafe preview metadata fails before any GitHub request', async () => {
  const { send, calls } = setup();
  for (const field of [
    'description: "text"\nlayout: other', 'description: "x"\ndescription: "y"',
    'description: "\\npermalink: /"', 'description: "\\u0067hp_' + 'z'.repeat(36) + '"',
    'image_alt: ["a"]', 'image_alt: null', 'image: "data:image/png;base64,QUJD"',
    'image: "javascript:bad()"', 'image: "//example.test/a.png"', 'image: "https://user@example.test/a.png"',
    'image: "http://example.test/a.jpeg"', 'image: "https://example.test/cover.svg"'
  ]) {
    await rejected(send({ content: encode(header.replace('published:', field + '\npublished:') + body) }), 400);
  }
  assert.equal(calls.length, 0);
});

test('filenames retain case and Unicode while collapsing punctuation and whitespace', () => {
  for (const [title, expected] of [
    [' My Title:  AI + GitHub？ ', 'My_Title_AI_GitHub'],
    ['《Hello，世界》 — 文章 01！', 'Hello_世界_文章_01'],
    ['A/file: ../Intro&Review?#', 'A_file_Intro_Review'],
    ['Cafe\u0301 - 一天', 'Café_一天'],
    ['Index', 'Index_post'], ['🌱', 'Post'],
    ['a'.repeat(250), 'a'.repeat(250)],
    ['山'.repeat(100), '山'.repeat(83)],
    ['A'.repeat(249) + ' 山', 'A'.repeat(249)]
  ]) {
    const stem = fitStem(titleStem(title));
    assert.equal(stem, expected);
    assert.ok(validPostName(stem + '.md'));
  }
});

test('publish long Unicode filenames with a single URL-encoded path segment', async () => {
  const { send, calls } = setup(missing, saved);
  const name = 'AI_' + '月'.repeat(60) + '.md';
  await send({ name });
  const path = url.replace(input.name, encodeURIComponent(name));
  assert.deepEqual(calls.map(r => r.url), [path + '?ref=main', path]);
  assert.equal(JSON.parse(calls[1].body).message, 'Publish ' + name);
});

test('update requires the exact file version, including at the final write', async () => {
  const { send, calls } = setup([200, current], [200, fresh]);
  await send({ sha, content: encode(header.replace('order: 1\n', '') + body) });
  assert.equal(JSON.parse(calls[1].body).sha, sha);
  for (const [lookup, expected] of [
    [[200, current], undefined], [[200, current], 'd'.repeat(40)], [missing, sha],
    [[200, null], undefined], [[200, { type: 'dir', sha }], sha]
  ]) {
    const mock = setup(lookup);
    await rejected(mock.send({ sha: expected }), 409);
    assert.equal(mock.calls.length, 1);
  }
  await rejected(setup([200, current], [409, {}]).send({ sha }), 409);
  await rejected(setup(missing, [422, {}]).send(), 409);
});

test('no implied creation for an edit missing its version, or for legacy requests with no intent', async () => {
  const { send, calls, data } = setup(missing, saved);
  for (const fields of [
    { intent: 'update' }, { intent: 'update', sha: null }, { intent: undefined },
    { intent: 'create', sha }, { intent: 'rename', sha }
  ]) await rejected(send(fields), 400);
  assert.equal(calls.length + data.size, 0);
  await rejected(send({ intent: 'update', sha, name: 'renamed.md' }), 409);
  assert.deepEqual(calls.map(r => r.method), ['GET']);
});

test('reject missing credentials, invalid file names and unsafe chunk envelopes before storage or GitHub', async () => {
  const { send, calls, data } = setup();
  for (const options of [{ token: '' }, { sessionId: '../other' }, { sessionId: '' }]) {
    await rejected(send({}, options), 401);
  }
  for (const name of ['../p.md', 'a/../b.md', '_a.md', '-a.md', 'a.b.md', 'a.md?ref=x', 'a.html',
    'a'.repeat(251) + '.md', '山'.repeat(84) + '.md', 'InDeX.md', 'index.md', 'writing.md', 'about.md', 'readme.md']) {
    await rejected(send({ name }), 400);
  }
  for (const fields of [
    { sha: 'abc' }, { upload: '../path' }, { index: -1 }, { index: 1 }, { index: '0' },
    { total: 0 }, { total: 2.5 }, { total: 13 }, { total: 2 }, { content: input.content + '?' },
    { content: 'Zh==' }, { content: '' }, { content: encode([255]) }
  ]) await rejected(send(fields), 400);
  await rejected(send({ total: 12, index: 11, content: encode(Buffer.alloc(256 * 1024 + 1)) }), 413);
  assert.equal(calls.length + data.size, 0);
});

test('reject drafts, malformed metadata, empty bodies, unsafe Jekyll attributes and exposed secrets', async () => {
  const { send, calls } = setup();
  for (const text of [
    header, body, header.replace('true', 'false') + body, header.replace('Books', 'Other') + body,
    header.replace('order: 1', 'permalink: /') + body, header.replace('order: 1', 'layout: other') + body,
    header.replace('order: 1', 'published: true') + body, header.replace('"山坡 🌿"', 'null') + body,
    header.replace('"山坡 🌿"', '"   "') + body, header + '\0a', header + token,
    header + 'gho_' + 'z'.repeat(36), header + 'github_pat_' + 'z'.repeat(82),
    header + '-----BEGIN PRIVATE KEY-----'
  ]) await rejected(send({ content: encode(text) }), 400);
  assert.equal(calls.length, 0);
});

test('report safe upstream errors without relaying response bodies or raw network errors', async () => {
  for (const [status, expected] of [[401, 401], [403, 403], [429, 429], [302, 502], [500, 502]]) {
    await rejected(setup([status, { message: token }]).send(), expected);
  }
  await rejected(setup().send(), 502);
  await rejected(setup(missing, [200, { content: { sha } }]).send(), 502);
});

// Place the first byte of a multibyte character at the end of part zero.
const firstBytes = 9 * 1024 * 1024 / 4;
const encoded = encode(header + 'x'.repeat(firstBytes - Buffer.byteLength(header) - 1) + '山坡');
const first = { index: 0, total: 2, content: encoded.slice(0, 3 * 1024 * 1024) };
const final = { index: 1, total: 2, content: encoded.slice(3 * 1024 * 1024) };

test('stage per session, assemble before UTF-8 decoding and clear parts on success', async () => {
  const { send, calls, data } = setup(missing, saved);
  assert.deepEqual(await send(first), { pending: true });
  assert.equal(calls.length, 0);
  await rejected(send(final, { sessionId: 'other' }), 400);
  assert.deepEqual([...data.keys()], ['parts/one/' + input.upload + '/0']);
  assert.deepEqual(await send(final), fresh);
  assert(JSON.parse(calls[1].body).content === encoded);
  assert.equal(data.size, 0);
});

test('clear staged data on a missing, invalid, mismatched or failed final request', async () => {
  for (const fields of [
    { content: '?' }, { name: 'different.md' }, { sha }, { index: 2, total: 3 },
    { content: encode('ghp_' + 'A'.repeat(36)) }
  ]) {
    const { send, data, calls } = setup();
    await send(first);
    await rejected(send({ ...final, ...fields }), 400);
    assert.equal(data.size + calls.length, 0);
  }
  const { send, data } = setup([200, current]);
  await send(first);
  await rejected(send(final), 409);
  assert.equal(data.size, 0);
  const store = { set() { throw Object.assign(Error(token), { status: 400 }); } };
  await rejected(send(first, { store }), 503);
});
