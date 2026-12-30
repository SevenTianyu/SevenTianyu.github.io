import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteEditions, editionLibrary, publishEditions } from '../lib/editions.mjs';
import { maxBytes } from '../lib/publish.mjs';

const name = '山路.md';
const paths = { en: 'content/' + name, zh: 'zh/content/' + name };
const en = '---\ntitle: "Mountain path"\ncategory: Essays\norder: 123\ndate: "2026-01-23"\n' +
  'description: "A walk"\nimage: "/assets/path.png"\nimage_alt: "Path"\npublished: true\n---\n\nWalk 🏔️\n';
const zh = '---\ntitle: "山路"\nsource_order: 123\ndescription: "散步"\nimage_alt: "小路"\n---\n\n山路。🌱\n';
const standalone = '---\ntitle: "山路"\ncategory: Essays\nstandalone: true\norder: 123\ndate: "2026-01-23"\n' +
  'description: "散步"\nimage: "/assets/path.png"\nimage_alt: "小路"\npublished: true\n---\n\n山路。🌱\n';
const none = { en: null, zh: null };
const both = { en: 'a'.repeat(40), zh: 'b'.repeat(40) };
const head = 'c'.repeat(40), tree = 'd'.repeat(40), nextTree = 'e'.repeat(40), nextHead = 'f'.repeat(40);
const ref = 'refs/heads/main';
const repo = 'https://api.github.com/repos/SevenTianyu/SevenTianyu.github.io/git/';
const token = 'private-owner-token';
const upload = (english, chinese, base = none) => ({
  name, intent: base.en || base.zh ? 'update' : 'create', base,
  upload: '1'.repeat(32), index: 0, total: 1,
  content: Buffer.from(english + chinese).toString('base64'), enBytes: Buffer.byteLength(english)
});
const deletion = (remove, base = both) => ({ name, base, remove, confirm: true });
const file = (path, sha, contents) => ({ path, sha, type: 'blob', mode: '100644', size: Buffer.byteLength(contents) });
const status = code => error => error.status === code && !error.message.includes(token);

function fixture(base = none, english = en, chinese = zh) {
  const calls = [], files = [], blobs = [], pending = new Map();
  if (base.en) files.push(file(paths.en, base.en, english));
  if (base.zh) files.push(file(paths.zh, base.zh, chinese));
  const replies = new Map([
    ['ref/heads/main', { ref, object: { type: 'commit', sha: head } }],
    ['commits/' + head, { sha: head, tree: { sha: tree } }],
    ['trees/' + tree + '?recursive=1', { sha: tree, truncated: false, tree: files }],
    ['trees/main?recursive=1', { sha: tree, truncated: false, tree: files }],
    ['blobs/' + base.en, new Response(english)],
    ['blobs/' + base.zh, new Response(chinese)],
    ['trees', { sha: nextTree }], ['commits', { sha: nextHead }],
    [ref, { ref, object: { type: 'commit', sha: nextHead } }]
  ]);
  const store = { set: (k, v) => pending.set(k, v), get: k => pending.get(k), remove: k => pending.delete(k) };
  async function fetcher(url, { method, headers, body, redirect }) {
    if (url === 'https://seventianyu.github.io/posts.json') {
      assert.equal(headers.Authorization, undefined);
      return Response.json([{ name, title: 'Mountain path' }, { name: 'missing.md', title: 'Hidden' }]);
    }
    const path = url.slice(repo.length);
    const data = body && JSON.parse(body);
    calls.push({ path, method, data });
    assert(url.startsWith(repo));
    assert.equal(headers.Authorization, 'Bearer ' + token);
    assert.equal(redirect, 'error');
    if (path.startsWith('blobs/')) assert.equal(headers.Accept, 'application/vnd.github.raw+json');
    if (path === 'blobs') {
      assert.equal(data.encoding, 'base64');
      blobs.push(Buffer.from(data.content, 'base64').toString());
      return Response.json({ sha: String(blobs.length).repeat(40) }, { status: 201 });
    }
    const result = replies.get(path);
    assert(result);
    return result instanceof Response ? result : Response.json(result, { status: method === 'POST' ? 201 : 200 });
  }
  return { calls, files, blobs, replies, pending, options: { token, sessionId: 'current', store, fetcher } };
}

function assertCommit(f, result, expected) {
  const writes = f.calls.filter(call => call.method !== 'GET');
  assert.deepEqual(writes.map(c => c.path), [...f.blobs.map(() => 'blobs'), 'trees', 'commits', ref]);
  const [newTree, commit, update] = writes.slice(-3);
  assert.deepEqual(newTree.data, {
    base_tree: tree,
    tree: Object.entries(expected).map(([lang, sha]) => ({ path: paths[lang], type: 'blob', mode: '100644', sha }))
  });
  assert.equal(commit.data.tree, nextTree);
  assert.deepEqual(commit.data.parents, [head]);
  assert.equal(update.method, 'PATCH');
  assert.deepEqual(update.data, { sha: nextHead, force: false });
  assert.equal(result.commit.sha, nextHead);
  for (const [lang, sha] of Object.entries(expected)) assert.equal(result[lang], sha);
}

test('library groups both paths by the exact filename, including unpaired editions, and reads selected bytes', async () => {
  const f = fixture(both);
  const enOnly = { name: 'New.md', en: both.en, zh: null }, zhOnly = { name: '晚风.md', en: null, zh: both.zh };
  f.files.push(file('content/New.md', both.en, en), file('zh/content/晚风.md', both.zh, zh),
    file('README.md', both.en, en), file('content/tmp/x.md', both.en, en), file('zh/content/index.md', both.zh, zh),
    { ...file('content/link.md', both.en, en), mode: '120000' });
  assert.deepEqual(await editionLibrary({}, f.options), {
    files: [enOnly, zhOnly, { name, title: 'Mountain path', ...both }]
  });
  for (const [lang, source] of Object.entries({ en, zh })) {
    const { stream, size } = await editionLibrary({ name, lang, sha: both[lang] }, f.options);
    assert.equal(size, Buffer.byteLength(source));
    assert.equal(await new Response(stream).text(), source);
  }
  await assert.rejects(editionLibrary({ name, lang: 'zh', sha: both.en }, f.options), status(409));
  await assert.rejects(editionLibrary({ name, lang: '../', sha: both.zh }, f.options), status(400));
  assert.deepEqual(f.calls.filter(c => c.path.startsWith('blobs/')).map(c => c.path),
    ['blobs/' + both.en, 'blobs/' + both.zh]);
  assert(f.calls.every(c => c.method === 'GET'));
});

test('publishing both languages creates one tree and advances main once, including when adding a translation', async () => {
  for (const base of [none, { ...none, en: both.en }, { ...none, zh: both.zh }, both]) {
    const f = fixture(base, en, base.en ? zh : standalone);
    const result = await publishEditions(upload(en, zh, base), f.options);
    assert.deepEqual(f.blobs, [en, zh]);
    assertCommit(f, result, { en: '1'.repeat(40), zh: '2'.repeat(40) });
  }
});

test('single-language publishing and paired posts with no order retain their specific metadata formats', async () => {
  for (const [lang, text] of Object.entries({ en, zh: standalone })) {
    const f = fixture();
    const result = await publishEditions(upload(lang === 'en' ? text : '', lang === 'zh' ? text : ''), f.options);
    assert.deepEqual(f.blobs, [text]);
    assertCommit(f, result, { [lang]: '1'.repeat(40) });
    assert.equal(result[lang === 'en' ? 'zh' : 'en'], null);
  }
  const f = fixture();
  const input = upload(en.replace('order: 123\n', ''), zh.replace('source_order: 123\n', ''));
  assertCommit(f, await publishEditions(input, f.options), { en: '1'.repeat(40), zh: '2'.repeat(40) });
});

test('stale, missing, newly created or invalid counterparts stop the whole commit before any Git write', async () => {
  for (const base of [none, { ...both, en: null }, { ...both, zh: null }, { ...both, zh: tree }]) {
    const f = fixture(both);
    await assert.rejects(publishEditions(upload(en, zh, base), f.options), status(409));
    if (base.en || base.zh) await assert.rejects(deleteEditions(deletion('both', base), f.options), status(409));
    assert(f.calls.every(c => c.method === 'GET'));
  }
  const f = fixture(both);
  f.files[0].mode = '120000';
  await assert.rejects(publishEditions(upload(en, zh, both), f.options), status(409));
  f.replies.get('trees/' + tree + '?recursive=1').truncated = true;
  await assert.rejects(publishEditions(upload(en, zh), f.options), status(502));
  assert(f.calls.every(c => c.method === 'GET'));
});

test('an interrupted commit never advances main, a race is surfaced, and GitHub errors never leak tokens', async () => {
  for (const [endpoint, code, expected] of [['trees', 500, 502], ['commits', 403, 403], [ref, 422, 409]]) {
    const f = fixture();
    f.replies.set(endpoint, new Response(token, { status: code }));
    await assert.rejects(publishEditions(upload(en, zh), f.options), status(expected));
    assert.equal(f.calls.at(-1).path, endpoint);
    assert.equal(f.calls.filter(c => c.method === 'PATCH').length, endpoint === ref ? 1 : 0);
  }
});

test('unsafe input, mismatched editions, missing confirmations and implicit deletion fail locally', async () => {
  const f = fixture();
  const valid = upload(en, zh);
  for (const input of [
    { ...valid, name: '../fake.md' }, { ...valid, intent: 'update' }, { ...valid, base: { en: null } },
    { ...valid, branch: 'fork' }, { ...valid, enBytes: 1 }, { ...valid, enBytes: -1 }, { ...valid, enBytes: 10000 },
    upload(en, '', both), upload('', standalone, both), upload('', zh), upload(en, standalone),
    upload(en, zh.replace('123', '124')), upload(en, zh.replace('source_order: 123\n', '')),
    upload(en, zh.replace('source_order:', 'permalink: /test\nsource_order:')),
    upload(en, zh.replace('散步', token)), upload(en, zh.replace('山路。🌱', '')),
    upload(en, zh.replace('description: "散步"', 'image: "http://insecure.org/path.jpg"')),
    upload('', standalone.replace('2026-01-23', '2026-02-31')),
    { ...valid, content: Buffer.concat([Buffer.from(en + zh), Buffer.of(255)]).toString('base64') }
  ]) await assert.rejects(publishEditions(input, f.options), status(400));
  await assert.rejects(publishEditions({ ...valid, enBytes: maxBytes + 1 }, f.options), status(413));
  for (const input of [
    { ...deletion('en'), confirm: false }, { ...deletion('both'), name: '../test.md' },
    deletion('all'), deletion('en', { ...none, zh: both.zh }), deletion('both', none)
  ]) await assert.rejects(deleteEditions(input, f.options), status(400));
  assert.equal(f.calls.length, 0);
});

test('chunked uploads bind the language boundary and both versions to the session and clean up temporary parts', async () => {
  const f = fixture(both);
  const longEn = en + 'x'.repeat(2359296);
  const input = upload(longEn, zh, both);
  const chunk = 3 * 1024 * 1024;
  const first = { ...input, total: 2, content: input.content.slice(0, chunk) };
  const last = { ...input, index: 1, total: 2, content: input.content.slice(chunk) };
  for (const change of [{ enBytes: input.enBytes - 1 }, { base: { ...both, zh: null } }]) {
    assert.deepEqual(await publishEditions(first, f.options), { pending: true });
    assert.equal(f.pending.size, 1);
    await assert.rejects(publishEditions({ ...last, ...change }, f.options), status(400));
    assert.equal(f.pending.size, 0);
    assert.equal(f.calls.length, 0);
  }
  await publishEditions(first, f.options);
  await publishEditions(last, f.options);
  assert.deepEqual(f.blobs, [longEn, zh]);
  assert.equal(f.pending.size, 0);
});

test('deleting English alone promotes the exact Chinese text with shared metadata in that same commit', async () => {
  const legacy = zh.replace('title: "山路"\nsource_order: 123', 'source_order: 123\ntitle: "山路"');
  for (const source of [zh, legacy, zh.replace('image_alt:', 'image: "/custom.jpg"\nimage_alt:')]) {
    const f = fixture(both, en, source);
    const result = await deleteEditions(deletion('en'), f.options);
    assert.deepEqual(f.blobs, [source.includes('custom.jpg') ? standalone.replace('/assets/path.png', '/custom.jpg') : standalone]);
    assertCommit(f, result, { en: null, zh: '1'.repeat(40) });
  }
  const f = fixture(both, en, legacy);
  await publishEditions(upload(en, legacy, both), f.options);
  assert.equal(f.blobs[1], legacy);
});

test('explicit deletion leaves the other English file intact or removes the two selected files together', async () => {
  for (const remove of ['zh', 'both']) {
    const f = fixture(both);
    const result = await deleteEditions(deletion(remove), f.options);
    assert.deepEqual(f.blobs, []);
    assertCommit(f, result, remove === 'both' ? none : { zh: null });
    assert.equal(result.en, remove === 'both' ? null : both.en);
  }
});
