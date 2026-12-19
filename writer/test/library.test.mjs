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
