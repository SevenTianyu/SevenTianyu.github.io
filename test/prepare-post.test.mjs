import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { postDate } from '../writer/lib/post-files.mjs';

function fixture(t) {
  const cwd = mkdtempSync(resolve('.test-prepare-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const file of ['write.html', 'writer/lib/post-files.mjs', 'scripts/prepare-post.mjs', 'scripts/new.mjs',
    'scripts/social-images.cjs', '_includes/logo.svg', '_includes/mountain.svg']) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    copyFileSync(file, join(cwd, file));
  }
  mkdirSync(join(cwd, 'content'));
  mkdirSync(join(cwd, 'assets/social'), { recursive: true });
  copyFileSync('assets/social/default.png', join(cwd, 'assets/social/default.png'));
  const read = file => readFileSync(join(cwd, file), 'utf8');
  const write = (file, text) => writeFileSync(join(cwd, file), text);
  const run = (details, ...args) => {
    write('input.json', JSON.stringify(details));
    return spawnSync(process.execPath, ['scripts/prepare-post.mjs', 'body.md', 'input.json', ...args], { cwd, encoding: 'utf8' });
  };
  return { cwd, read, write, run };
}

test('prepare with the offline writer, detect duplicates and keep the original name on edits', t => {
  const { cwd, read, run } = fixture(t);
  const body = 'A **walk** before sunrise.\n\n![A view][image-1]\n\n[image-1]: data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=\n';
  const fields = { title: 'A walk, 月光!', description: 'A "morning" walk & a view.', category: 'Essays',
    cover: { line1: 'One ridge.', line2: 'Two trails.', caption: 'A morning walk' } };
  writeFileSync(join(cwd, 'body.md'), '# ' + fields.title + '\n\n' + body);
  const created = run(fields);
  assert.equal(created.status, 0, created.stderr);
  const result = JSON.parse(created.stdout);
  assert.equal(result.article, 'content/A_walk_月光.md');
  assert.equal(result.published, false);
  const first = read(result.article);
  const day = postDate(first.match(/^order: (\d+)$/m)[1]);
  assert.ok(first.includes('date: "' + day + '"\ndescription:'));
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
  assert.ok(second.includes('date: "' + day + '"'));
  assert.ok(second.endsWith('\n\n' + body));
});

const fields = { title: 'Morning', description: 'A walk.', category: 'Books',
  image: '/assets/social/default.png', image_alt: 'Map.' };

test('backdating only changes the date, preserves trailing blank lines and rejects invalid dates', t => {
  const { write, read, run } = fixture(t);
  const file = 'content/Morning.md';
  write('body.md', 'A **walk**.\n\n\n');
  const created = run({ ...fields, date: '2024-02-29' });
  assert.equal(created.status, 0, created.stderr);
  const first = read(file);
  assert.match(first, /\norder: \d+\ndate: "2024-02-29"\ndescription:/);
  assert.ok(first.endsWith('A **walk**.\n\n\n'));
  write('body.md', 'A **walk**.\n');
  const update = details => run(details, '--update', 'Morning.md');
  const unchanged = update(fields);
  assert.equal(unchanged.status, 0, unchanged.stderr);
  assert.equal(read(file), first);
  for (const date of ['2023-02-29', '2025-04-31', '2024-2-5', null, 0]) {
    assert.match(update({ ...fields, date }).stderr, /valid publication date/);
    assert.equal(read(file), first);
  }
  const edited = update({ ...fields, date: '2018-01-01' });
  assert.equal(edited.status, 0, edited.stderr);
  assert.equal(read(file), first.replace('2024-02-29', '2018-01-01'));
});

test('legacy post dates prefer Shanghai timestamps, then filename dates, then no date', t => {
  const { write, read, run } = fixture(t);
  const order = Date.parse('2021-02-28T16:30:00Z');
  write('body.md', 'A walk.\n');
  for (const [name, rank, date] of [
    ['2020-01-01-original.md', order, '2021-03-01'],
    ['2020-02-29-original.md', undefined, '2020-02-29'],
    ['no-date.md', 5, undefined]
  ]) {
    const details = { ...fields, title: name.slice(0, -3) };
    const category = 'category: Books\n' + (rank ? 'order: ' + rank + '\n' : '');
    const file = 'content/' + name;
    write(file, '---\ntitle: "' + details.title + '"\n' + category + 'published: true\n---\n\nA walk.\n');
    const edited = run(details, '--update', name);
    assert.equal(edited.status, 0, edited.stderr);
    assert.ok(read(file).includes(category + (date ? 'date: "' + date + '"\n' : '') + 'description:'));
  }
});

test('new drafts support both title and custom filename syntax with an optional date', t => {
  const { cwd, read } = fixture(t);
  const draft = (...args) => spawnSync(process.execPath, ['scripts/new.mjs', ...args], { cwd, encoding: 'utf8' });
  assert.equal(draft('A walk').status, 0);
  const today = read('content/A_walk.md');
  assert.ok(today.includes('date: "' + postDate(today.match(/^order: (\d+)$/m)[1]) + '"\npublished: false'));
  assert.equal(draft('A second walk', '--date', '2024-02-29').status, 0);
  assert.match(read('content/A_second_walk.md'), /date: "2024-02-29"/);
  assert.equal(draft('--date', '2020-01-01', '旧文', 'A third walk', 'Tech').status, 0);
  assert.match(read('content/旧文.md'), /category: Tech\norder: \d+\ndate: "2020-01-01"/);
  assert.equal(draft('final', 'Last walk', 'Books').status, 0);
  for (const args of [[], ['2023-02-29'], ['2020-01-01', '--date', '2020-01-02']]) {
    assert.notEqual(draft('Invalid', '--date', ...args).status, 0);
  }
  assert.equal(readdirSync(join(cwd, 'content')).length, 4);
});
