import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { validPostName } from '../writer/lib/post-files.mjs';

const site = 'https://seventianyu.github.io';
const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };
const dist = new URL('../dist/', import.meta.url);
const args = process.argv.slice(2);
const live = args.includes('--live');
const zh = args.includes('--zh');
const name = args.find(arg => !['--live', '--zh'].includes(arg));
assert(validPostName(name) && args.length === 1 + Number(live) + Number(zh),
  'Usage: node scripts/check-post.mjs Name.md [--zh] [--live]');
const english = 'content/' + encodeURIComponent(name.slice(0, -3)) + '.html';
const article = (zh ? 'zh/' : '') + english;
const source = await readFile(new URL(article, dist), 'utf8');
const posts = JSON.parse(await readFile(new URL('posts.json', dist), 'utf8'));
const matches = posts.filter(post => post.name === name);
assert.equal(matches.length, 1, 'Expected one matching filename in dist/posts.json');
const standalone = matches[0].standalone === true;
assert(zh || !standalone, 'Use --zh for a standalone Chinese article');
const title = zh ? decode(source.match(/<h1\b[^>]*>(.*?)<\/h1>/s)?.[1]?.replace(/<[^>]+>/g, '') ?? '') : matches[0].title;
assert(typeof title === 'string' && title.trim(), 'Article title is empty');
if (standalone) assert.equal(title, matches[0].title, 'Chinese article differs from dist/posts.json');
function checkChinese(cn, en) {
  assert.match(cn, /<html lang="zh-CN">/);
  if (standalone) {
    assert.match(cn, /<article>/);
    assert.doesNotMatch(cn, /name="robots" content="noindex"|rel="alternate" hreflang=|class="language"/);
    return;
  }
  for (const html of [en, cn]) {
    for (const [lang, path] of [['en', english], ['zh-CN', article]]) {
      assert.ok(html.includes('rel="alternate" hreflang="' + lang + '" href="' + site + '/' + path + '"'), 'Missing ' + lang + ' alternate');
    }
  }
  const date = html => html.match(/<time class="publication-date" datetime="([^"]+)"/)?.[1];
  assert.equal(date(cn), date(en), 'The translated article date differs from the original');
}

// Parse only the generated head, never executing scripts or loading embedded URLs.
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

if (zh) checkChinese(source, standalone ? null : await readFile(new URL(english, dist), 'utf8'));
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
console.log('Local checks passed for', zh ? 'zh/' + name : name, '· 14 tags · 1200 × 600 PNG');

if (live) {
  http.setGlobalProxyFromEnv?.();
  const html = await (await get(article, 'text/html')).text();
  if (zh) checkChinese(html, standalone ? null : await (await get(english, 'text/html')).text());
  assert.deepEqual(tags(html), local, 'Public metadata differs from dist');
  const content = document => document.match(/<article>[\s\S]*<\/article>/)?.[0];
  assert(content(source) && content(html) === content(source), 'Public article differs from dist');
  const index = await (await get('posts.json', 'application/json')).json();
  assert.deepEqual(index.filter(post => post.name === name), matches, 'The live writer index is missing this version');
  const bytes = await (await get(cover, 'image/png')).arrayBuffer();
  assert(png.equals(Buffer.from(bytes)), 'Public PNG differs from dist');
  console.log('Twitterbot checks passed for', local['og:url']);
}
