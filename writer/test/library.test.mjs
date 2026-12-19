import test from 'node:test';
import assert from 'node:assert/strict';
import { library } from '../lib/library.mjs';

const token = 'mock-session-credential';
const repo = 'https://api.github.com/repos/SevenTianyu/SevenTianyu.github.io';
const post = { name: 'mountain.md', sha: 'a'.repeat(40) };
const metadata = { ...post, type: 'file', encoding: 'none', content: '', size: 5 * 1024 * 1024 };

test('large Markdown streams from the exact approved GitHub blob without buffering', async () => {
  const calls = [];
  const bytes = Buffer.alloc(metadata.size, 'a');
  bytes.write('# 山坡\n\n![Trail](data:image/webp;base64,');
  bytes.write(')\n', bytes.length - 2);
  const raw = new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.subarray(0, 3));
      controller.enqueue(bytes.subarray(3));
      controller.close();
    }
  }));
  const result = await library(post, { token, async fetcher(url, options) {
    calls.push({ url, ...options });
    return calls.length === 1 ? Response.json(metadata) : raw;
  } });
  assert.deepEqual(calls.map(r => [r.url, r.headers.Accept]), [
    [repo + '/contents/content/mountain.md?ref=main', 'application/vnd.github.object+json'],
    [repo + '/git/blobs/' + post.sha, 'application/vnd.github.raw+json']
  ]);
  for (const call of calls) {
    assert.equal(call.method, 'GET');
    assert.equal(call.headers.Authorization, 'Bearer ' + token);
    assert.equal(call.redirect, 'error');
  }
  assert.equal(result.size, bytes.length);
  assert.equal(result.stream, raw.body);
  assert.equal(raw.bodyUsed, false);
  assert.deepEqual(Buffer.from(await raw.arrayBuffer()), bytes);
});

test('large files require an approved name, version, type and size before any raw request', async () => {
  for (const [change, status] of [
    [{ name: 'elsewhere.md' }, 409], [{ sha: 'b'.repeat(40) }, 409],
    [{ type: 'dir' }, 409], [{ size: 25 * 1024 * 1024 + 1 }, 413]
  ]) {
    let calls = 0;
    await assert.rejects(library(post, { token, async fetcher() {
      calls++;
      return Response.json({ ...metadata, ...change });
    } }), { status });
    assert.equal(calls, 1);
  }
});

test('report GitHub rate limits on listings and raw reads separately from access denial', async () => {
  for (const [status, headers, expected] of [
    [429, {}, 429], [403, { 'X-RateLimit-Remaining': '0' }, 429],
    [403, { 'Retry-After': '60' }, 429], [403, { 'X-RateLimit-Remaining': '1' }, 403]
  ]) {
    for (const input of [{}, post]) {
      let calls = 0;
      await assert.rejects(library(input, { token, async fetcher() {
        calls++;
        if (input === post && calls === 1) return Response.json(metadata);
        return new Response(token, { status, headers });
      } }), error => error.status === expected && !error.message.includes(token));
      assert.equal(calls, input === post ? 2 : 1);
    }
  }
});

const file = { ...post, type: 'file', size: 120 };
const indexURL = 'https://seventianyu.github.io/posts.json';

test('one anonymous index request orders titles without adding or changing GitHub files', async () => {
  const first = { ...file, name: 'first.md' };
  const waiting = { ...file, name: 'just-saved.md' };
  const calls = [];
  const result = await library({}, { token, async fetcher(url, options) {
    calls.push({ url, ...options });
    if (calls.length === 1) return Response.json([first, file, waiting]);
    return Response.json([
      { name: 'removed.md', title: 'Gone' },
      { name: file.name, title: 'The summit', sha: 'ignored', size: 19 },
      { name: first.name, title: 'A start' },
      { name: file.name, title: 'Duplicate' }
    ]);
  } });
  assert.deepEqual(result.files, [waiting, { ...file, title: 'The summit' }, { ...first, title: 'A start' }]);
  assert.deepEqual(calls.map(c => c.url), [repo + '/contents/content?ref=main', indexURL]);
  const [, index] = calls;
  assert.equal(index.method, 'GET');
  assert.equal(index.credentials, 'omit');
  assert.equal(index.redirect, 'error');
  assert(index.signal instanceof AbortSignal);
  assert.equal(new Headers(index.headers).has('authorization'), false);
  assert.equal(new Headers(index.headers).has('cookie'), false);
  assert(!JSON.stringify(index).includes(token));
});

test('an unavailable, timed-out or malformed title index preserves the directory listing', async () => {
  for (const response of [
    null, new Response('missing', { status: 404 }), new Response('not JSON'),
    Response.json({}), Response.json([null, { name: file.name, title: 2 }, { name: file.name, title: '  ' }])
  ]) {
    const calls = [];
    const result = await library({}, { token, async fetcher(url) {
      calls.push(url);
      if (calls.length === 1) return Response.json([file]);
      if (!response) throw new DOMException('Timed out', 'TimeoutError');
      return response;
    } });
    assert.deepEqual(calls, [repo + '/contents/content?ref=main', indexURL]);
    assert.deepEqual(result, { files: [file] });
  }
});

test('detail requests encode a UTF-8 file name as one path segment and skip the title index', async () => {
  const selection = { ...post, name: 'Notes_山坡.md' };
  const calls = [];
  const result = await library(selection, { token, async fetcher(url) {
    calls.push(url);
    return Response.json({ ...selection, type: 'file', size: 3, encoding: 'base64', content: 'YWJj' });
  } });
  assert.deepEqual(calls, [repo + '/contents/content/Notes_%E5%B1%B1%E5%9D%A1.md?ref=main']);
  assert.equal(result.text, 'abc');
});
