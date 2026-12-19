import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

test('GitHub Pages renders uploaded Markdown, images, and only published posts', t => {
  const cwd = mkdtempSync(resolve('.test-site-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const name of ['_config.yml', '_layouts', '_includes', 'index.html', 'about.html', 'writing.html', 'write.html', 'assets']) {
    cpSync(name, join(cwd, name), { recursive: true });
  }
  mkdirSync(join(cwd, 'content'));
  const upload = (name, data) => writeFileSync(join(cwd, 'content', name), data);
  const read = name => readFileSync(join(cwd, 'dist', name), 'utf8');
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  upload('dot.png', Buffer.from(png, 'base64'));
  upload('plain.md', `# Plain upload\n\n![File](dot.png)\n\n![Inline](data:image/png;base64,${png})\n`);
  for (const [rank, name] of ['one', 'two', 'three', 'four'].entries()) {
    upload(name + '.md', `---\ntitle: ${name}\ncategory: Tech\norder: ${rank + 1}\n---\nBody\n\n## Experiment appendix\n\nResults\n`);
  }
  upload('hidden.md', '---\ntitle: Hidden\npublished: false\norder: 99\n---\nPrivate draft\n');

  execFileSync(process.execPath, [resolve('scripts/build.mjs')], { cwd, stdio: 'inherit' });

  const listings = page => [...read(page).matchAll(/<li data-category="([^"]+)">\s*<a href="([^"]+)"/g)]
    .map(([, category, href]) => [category, href]);
  const recent = ['four', 'three', 'two', 'one'].map(name => ['Tech', `content/${name}.html`]);
  assert.deepEqual(listings('index.html'), recent);
  assert.deepEqual(listings('writing.html'), [...recent, ['Essays', 'content/plain.html']]);
  assert.equal(existsSync(join(cwd, 'dist/content/hidden.html')), false);
  const plain = read('content/plain.html');
  assert.match(plain, /Content-Security-Policy" content="script-src 'none'/);
  assert.match(plain, /<h1>\s*Plain upload\s*<\/h1>/);
  assert.match(plain, /href="\.\.\/assets\/style\.css"/);
  assert.match(plain, /href="\.\.\/writing\.html"/);
  assert.match(plain, /<img [^>]*src="dot\.png"/);
  assert.ok(plain.includes(`src="data:image/png;base64,${png}"`));
  assert.equal(readFileSync(join(cwd, 'dist/content/dot.png'), 'base64'), png);
  assert.match(read('content/four.html'), /<details class="appendix">\s*<summary>Experiment appendix<\/summary>\s*<p>Results<\/p>/);
});

test('The mountain has 15 closed contours with 19 Bézier segments each', () => {
  const svg = readFileSync('assets/mountain.svg', 'utf8');
  const paths = [...svg.matchAll(/<path opacity="[^"]+" d="(M[^"]+ Z)"/g)];
  assert.equal(paths.length, 15);
  for (const path of paths) assert.equal(path[1].match(/C/g).length, 19);
  assert.equal(svg.match(/M10 242 C39 237/g).length, 2);
  assert.equal(svg.match(/<circle /g).length, 5);
});
