import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';

const script = readFileSync('_includes/views.js', 'utf8');
const site = 'https://seventianyu.github.io';
const endpoint = 'https://events.vercount.one/api/v2/log';
const article = '/content/%E5%B1%B1.html';

function tab() {
  const requests = [];
  const storage = new Map();
  let now = Date.now();
  async function visit(url, { list = false, hidden = false, views = 1 } = {}) {
    const location = new URL(url, site);
    const node = { hidden: true, setAttribute(k, v) { this[k] = v; }, querySelector: () => node };
    const link = { pathname: '/zh' + article, querySelector: () => node };
    const window = {};
    const document = {
      documentElement: { lang: location.pathname.startsWith('/zh/') ? 'zh-CN' : 'en' },
      visibilityState: hidden ? 'hidden' : 'visible',
      addEventListener(event, fn) { this[event] = fn; },
      removeEventListener(event) { delete this[event]; },
      querySelector: () => list ? null : node,
      querySelectorAll: () => [link]
    };
    runInNewContext(script, {
      window, document, location, AbortSignal, Date: { now: () => now },
      sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
      async fetch(input, init) {
        requests.push({ input, ...init });
        if (views === null) throw Error('Offline');
        return { ok: true, json: async () => ({ status: 'success', data: { page_pv: views } }) };
      }
    });
    await setImmediate();
    return { node, document };
  }
  return { visit, requests, storage, advance: minutes => { now += minutes * 60000; } };
}

test('Lists only read the paired count and hide failures without hiding zero', async () => {
  const { visit, requests, storage } = tab();
  const { node } = await visit('/zh/writing.html?sort=oldest#Tech', { list: true, views: 0 });
  assert.equal(node.hidden, false);
  assert.equal(node['aria-label'], '0 次阅读');
  assert.equal(requests[0].input, endpoint + '?url=' + encodeURIComponent(site + article));
  for (const views of [null, -1, '10', 0.5]) {
    assert.equal((await visit('/', { list: true, views })).node.hidden, true);
  }
  assert.ok(requests.every(request => !request.method && !request.body));
  assert.equal(storage.size, 0);
});

test('Only visible production articles count, sharing one 30-minute window across languages', async () => {
  const { visit, requests, advance } = tab();
  await visit('http://localhost:4000' + article);
  const { node, document } = await visit(article + '?private=yes#intro', { hidden: true });
  assert.equal(requests.length, 0);
  document.visibilityState = 'visible';
  document.visibilitychange();
  await setImmediate();
  assert.equal(node.textContent, '1 view');
  assert.equal(requests[0].input, endpoint);
  assert.deepEqual(JSON.parse(requests[0].body), { url: site + article, isNewUv: false });
  advance(29);
  const chinese = await visit('/zh' + article, { views: 1234 });
  assert.equal(chinese.node.textContent, '1,234 次阅读');
  assert.equal(requests[1].input, endpoint + '?url=' + encodeURIComponent(site + article));
  advance(1);
  await visit(article);
  assert.deepEqual(requests.map(r => r.method ?? 'GET'), ['POST', 'GET', 'POST']);
  assert.ok(requests.every(r => r.credentials === 'omit' && r.referrerPolicy === 'no-referrer'));
});
