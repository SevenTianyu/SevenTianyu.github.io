import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';

test('prepare with the offline writer, detect duplicates and keep the original name on edits', t => {
  const cwd = mkdtempSync(resolve('.test-prepare-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const file of ['write.html', 'writer/lib/post-files.mjs', 'scripts/prepare-post.mjs',
    'scripts/social-images.cjs', 'assets/logo.svg', 'assets/mountain.svg']) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    copyFileSync(file, join(cwd, file));
  }
  mkdirSync(join(cwd, 'content'));
  mkdirSync(join(cwd, 'assets/social'));
  const body = 'A **walk** before sunrise.\n\n![A view][image-1]\n\n[image-1]: data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=\n';
  const fields = { title: 'A walk, 月光!', description: 'A "morning" walk & a view.', category: 'Essays',
    cover: { line1: 'One ridge.', line2: 'Two trails.', caption: 'A morning walk' } };
  const read = file => readFileSync(join(cwd, file), 'utf8');
  const run = (details, ...args) => {
    writeFileSync(join(cwd, 'input.json'), JSON.stringify(details));
    return spawnSync(process.execPath, ['scripts/prepare-post.mjs', 'body.md', 'input.json', ...args], { cwd, encoding: 'utf8' });
  };
  writeFileSync(join(cwd, 'body.md'), '# ' + fields.title + '\n\n' + body);
  const created = run(fields);
  assert.equal(created.status, 0, created.stderr);
  const result = JSON.parse(created.stdout);
  assert.equal(result.article, 'content/A_walk_月光.md');
  assert.equal(result.published, false);
  const first = read(result.article);
  assert.ok(first.endsWith('\n\n' + body));
  assert.ok(first.includes('image_alt: "One ridge. Two trails. A morning walk"'));
  const png = readFileSync(join(cwd, result.cover));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 600]);
  assert.match(run(fields).stderr, /already exists/);
  assert.match(run(fields, '--update', 'Other.md').stderr, /missing/);
  assert.match(run(fields, '--update', '../escape.md').stderr, /Usage/);
  assert.equal(read(result.article), first);

  writeFileSync(join(cwd, 'body.md'), body);
  const edited = run({ title: 'The revised title', description: fields.description, image: '/' + result.cover,
    image_alt: 'A trail climbing the ridge.' }, '--update', 'A_walk_月光.md');
  assert.equal(edited.status, 0, edited.stderr);
  assert.deepEqual(JSON.parse(edited.stdout), result);
  assert.deepEqual(readdirSync(join(cwd, 'content')), ['A_walk_月光.md']);
  const second = read(result.article);
  assert.ok(second.includes('title: "The revised title"'));
  assert.ok(second.includes(first.match(/^order: \d+$/m)[0]));
  assert.ok(second.endsWith('\n\n' + body));
});
