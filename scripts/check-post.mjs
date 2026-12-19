import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { validPostName } from '../writer/lib/post-files.mjs';

const site = 'https://seventianyu.github.io';
const dist = new URL('../dist/', import.meta.url);
const args = process.argv.slice(2);
const live = args.includes('--live');
const name = args.find(arg => arg !== '--live');
assert(validPostName(name) && args.length === (live ? 2 : 1),
  'Usage: node scripts/check-post.mjs Name.md [--live]');
const article = 'content/' + encodeURIComponent(name.slice(0, -3)) + '.html';
const posts = JSON.parse(await readFile(new URL('posts.json', dist), 'utf8'));
const matches = posts.filter(post => post.name === name);
assert.equal(matches.length, 1, 'Expected one matching filename in dist/posts.json');
const title = matches[0].title;
assert(typeof title === 'string' && title.trim(), 'Article title is empty');

// Parse only the generated head, never executing scripts or loading embedded URLs.
const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };
function decode(value) {
  return value.replace(/&(amp|quot|apos|lt|gt|#\d+|#x[\da-fA-F]+);/g, (_, key) =>
    entities[key] ?? String.fromCodePoint(Number(key.slice(1).replace(/^x/, '0x'))));
}

function tags(html) {
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
  assert(head, 'Missing static HTML head');
  assert.equal(decode(head.match(/<title>([^<]+)<\/title>/i)?.[1] ?? ''), title + ' · treeyeert');
  const values = {};
  for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = Object.fromEntries([...tag.matchAll(/\b(name|property|content)="([^"]*)"/g)]
      .map(([, key, value]) => [key, decode(value)]));
    const key = attrs.property ?? attrs.name;
    if (!/^(og|twitter):/.test(key)) continue;
    assert.equal(key.startsWith('og:') ? attrs.property : attrs.name, key, 'Wrong attribute for ' + key);
    assert(!Object.hasOwn(values, key) && attrs.content?.trim(), 'Duplicate or empty ' + key);
    values[key] = attrs.content;
  }
  const expected = {
    'twitter:card': 'summary_large_image', 'og:site_name': 'treeyeert',
    'og:type': 'article', 'og:url': site + '/' + article,
    'og:image:width': '1200', 'og:image:height': '600'
  };
  for (const field of ['title', 'description', 'image', 'image:alt']) {
    const value = field === 'title' ? title : values['og:' + field];
    assert(value, 'Missing og:' + field);
    expected['og:' + field] = expected['twitter:' + field] = value;
  }
  assert.deepEqual(values, expected, 'Expected all 14 matching Open Graph and X tags');
  return values;
}

async function get(path, type) {
  const url = site + '/' + path;
  const response = await fetch(url, {
    method: 'GET', headers: { 'User-Agent': 'Twitterbot/1.0' }, redirect: 'error',
    credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(20000)
  });
  assert.equal(response.status, 200, url);
  assert.equal(response.headers.get('content-type')?.split(';')[0], type, url);
  return response;
}

const source = await readFile(new URL(article, dist), 'utf8');
const local = tags(source);
const image = new URL(local['og:image']);
const path = decodeURIComponent(image.pathname);
assert(/^\/assets\/social\/(?:[\p{L}\p{M}\p{N}_-]+\/)*[\p{L}\p{M}\p{N}_-]+\.png$/u.test(path),
  'Expected a site PNG under /assets/social/');
const cover = path.slice(1).split('/').map(encodeURIComponent).join('/');
assert.equal(local['og:image'], site + '/' + cover, 'Unexpected image origin or encoding');
const png = await readFile(new URL(cover, dist));
assert.equal(png.subarray(0, 16).toString('hex'), '89504e470d0a1a0a0000000d49484452', 'Invalid PNG header');
assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 600], 'Wrong PNG dimensions');
assert.equal(png.subarray(-12).toString('hex'), '0000000049454e44ae426082', 'Incomplete PNG');
console.log('Local checks passed for', name, '· 14 tags · 1200 × 600 PNG');

if (live) {
  http.setGlobalProxyFromEnv?.();
  const html = await (await get(article, 'text/html')).text();
  assert.deepEqual(tags(html), local, 'Public metadata differs from dist');
  const content = document => document.match(/<article>[\s\S]*<\/article>/)?.[0];
  assert(content(source) && content(html) === content(source), 'Public article differs from dist');
  const index = await (await get('posts.json', 'application/json')).json();
  assert.deepEqual(index.filter(post => post.name === name), matches, 'The live writer index is missing this version');
  const bytes = await (await get(cover, 'image/png')).arrayBuffer();
  assert(png.equals(Buffer.from(bytes)), 'Public PNG differs from dist');
  console.log('Twitterbot checks passed for', local['og:url']);
}
