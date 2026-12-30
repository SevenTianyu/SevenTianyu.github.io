import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

test('GitHub Pages renders uploaded Markdown, images, and only published posts', async t => {
  const cwd = mkdtempSync(resolve('.test-site-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const name of ['_config.yml', '_layouts', '_includes', '_data', 'zh/index.html', 'zh/about.html', 'zh/writing.html', 'index.html', 'about.html', 'writing.html', 'write.html', 'posts.json', 'assets']) {
    cpSync(name, join(cwd, name), { recursive: true });
  }
  mkdirSync(join(cwd, 'content'));
  const upload = (name, data) => writeFileSync(join(cwd, 'content', name), data);
  mkdirSync(join(cwd, 'zh/content'));
  const translate = (name, data) => writeFileSync(join(cwd, 'zh/content', name), data);
  const read = name => readFileSync(join(cwd, 'dist', name), 'utf8');
  const build = () => execFileSync(process.execPath, [resolve('scripts/build.mjs')], { cwd, stdio: 'inherit' });
  build();
  assert.deepEqual(JSON.parse(read('posts.json')), []);
  assert.match(read('writing.html'), /No posts yet/);
  assert.match(read('zh/writing.html'), /暂无文章/);

  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  upload('dot.png', Buffer.from(png, 'base64'));
  upload('plain.md', `# Plain upload\n\n![File](dot.png)\n\n![Inline](data:image/png;base64,${png})\n`);
  for (const [rank, name] of ['one', 'two', 'three', 'four'].entries()) {
    upload(name + '.md', `---\ntitle: ${name}\ncategory: Tech\norder: ${rank + 1}\n---\nBody\n\n## Experiment appendix\n\nResults\n`);
  }
  upload('hidden.md', '---\ntitle: Hidden\npublished: false\norder: 99\n---\nPrivate draft\n');

  upload('draft.md', '---\ntitle: Not ready\ndraft: true\norder: 88\n---\nAnother private draft\n');
  const extra = [
    { name: 'note-1797678582321.md', title: 'An older note' },
    { name: 'a'.repeat(250) + '.md', title: '250 ASCII bytes' },
    { name: '树'.repeat(83) + '.md', title: '山坡与山顶，“慢慢走” & "words"！' },
    { name: 'two-thoughts.md', title: 'The path looked clear. The map & compass told another story.',
      fields: { description: 'A "walk" & a map', image: 'assets/social/same-text-different-roles.png', image_alt: 'A map & a trail' } },
    { name: 'long.md', title: 'What happened when I took a different route across the hill',
      fields: { image: 'https://cdn.example.org/card.png?w=1200&h=600' } },
    { name: 'name.md', title: 'I took a walk with Dr. Walker through a beautiful alpine valley.',
      fields: { description: '  ', image: 'http://example.org/unsafe.png' } },
    { name: 'Upper_Case.md', title: 'Case & punctuation: “one”, two…' }
  ];
  for (const [i, post] of extra.entries()) {
    const fields = Object.entries(post.fields ?? {}).map(([k, v]) => k + ': ' + JSON.stringify(v) + '\n').join('');
    upload(post.name, `---\ntitle: ${JSON.stringify(post.title)}\ncategory: Books\norder: ${i + 5}\n${fields}---\nA **walk** with [a map](https://example.org/).\n`);
  }
  upload('2024-01-02-walk.md', '# 山坡 & a book, "one" and an author’s note.\n\n' + 'Some text. '.repeat(30));
  // A later import may have an earlier original date. Retain order only as a tie-breaker.
  const dated = [
    { name: 'newer.md', title: 'Second on the same day', date: '"2025-03-04"', order: 12, day: '2025-03-04' },
    { name: 'older.md', title: 'First on the same day', date: '2025-03-04', order: 9, day: '2025-03-04' },
    { name: 'legacy.md', title: 'Legacy timestamp', order: Date.parse('2025-02-28T16:05:00Z'), day: '2025-03-01' },
    { name: '2026-03-04-reprint.md', title: 'Earlier publication', date: '"2024-02-29"', order: 1800000000000, day: '2024-02-29' },
    { name: 'long-ago.md', title: 'From the archive', date: '"1969-07-20"', order: 1900000000000, day: '1969-07-20' }
  ];
  for (const item of dated) {
    const date = item.date ? 'date: ' + item.date + '\n' : '';
    upload(item.name, `---\ntitle: ${item.title}\norder: ${item.order}\n${date}---\nText\n`);
  }

  translate('older.md', '---\ntitle: 同日首篇\nsource_order: 9\ndescription: 中文摘要\nimage_alt: 山坡\n---\n正文 {{ site.title }}\n\n## 实验附录\n\n结果\n');
  for (const slug of ['hidden', 'draft', 'deleted', 'newer']) {
    translate(slug + '.md', '---\ntitle: 不应展示\nsource_order: 13\n---\n隐藏的正文\n');
  }
  translate('one.md', '---\ntitle: 译稿草稿\ndraft: true\n---\n隐藏的正文\n');
  const solo = '---\ntitle: "山谷 & 溪水"\ncategory: Essays\nstandalone: true\norder: 10\ndate: "2025-03-04"\ndescription: "独立的中文文章"\npublished: true\n---\n沿溪而行。\n';
  translate('山谷_溪水.md', solo);
  translate('two.md', solo); // Same name as an unrelated English post.
  translate('bad-pair.md', solo.replace('order: 10', 'source_order: 10'));
  translate('not-published.md', solo.replace('published: true', ''));
  translate('solo-draft.md', solo.replace('published: true', 'published: true\ndraft: true'));
  build();

  const listings = page => [...read(page).matchAll(/<li data-category="([^"]+)">\s*<a href="([^"]+)"/g)]
    .map(([, category, href]) => [category, decodeURIComponent(href)]);
  const archive = [
    ...dated.slice(0, 4).map(post => ({ ...post, category: 'Essays' })),
    // Kramdown applies smart quotes to Markdown headings, but leaves YAML titles intact.
    { name: '2024-01-02-walk.md', title: '山坡 & a book, “one” and an author’s note.', category: 'Essays', day: '2024-01-02' },
    { ...dated[4], category: 'Essays' },
    ...extra.reverse().map(post => ({ ...post, category: 'Books' })),
    ...['four', 'three', 'two', 'one'].map(title => ({ name: title + '.md', title, category: 'Tech' })),
    { name: 'plain.md', title: 'Plain upload', category: 'Essays' }
  ];
  archive.splice(1, 0, { name: '山谷_溪水.md', title: '山谷 & 溪水', category: 'Essays', day: '2025-03-04', standalone: true });
  const links = archive.map(({ name, category, standalone }) =>
    [category, (standalone ? 'zh/' : '') + 'content/' + name.slice(0, -3) + '.html']);
  assert.deepEqual(listings('index.html'), links.slice(0, 4));
  assert.deepEqual(listings('writing.html'), links);
  const version = read('index.html').match(/href="assets\/style\.css\?v=(\d+)"/)?.[1];
  assert.ok(version, 'Version the stylesheet so a cached copy cannot outlive the markup');
  assert.ok(read('writing.html').includes(`href="assets/style.css?v=${version}"`));
  assert.ok(read('writing.html').includes(`src="assets/filter.js?v=${version}"`));
  assert.match(read('writing.html'), /role="radiogroup" aria-label="Sort by publication date" hidden/);
  assert.doesNotMatch(read('writing.html'), /<select\b/);
  const dates = page => [...read(page).matchAll(/<time datetime="([^"]+)">/g)].map(([, day]) => day);
  const days = archive.map(post => post.day).filter(Boolean);
  assert.deepEqual(dates('writing.html'), days);
  assert.deepEqual(dates('zh/writing.html'), days);
  const chineseLinks = links.map(([category, href]) =>
    [category, href === 'content/older.html' || href.startsWith('zh/') ? href.replace(/^zh\//, '') : '../' + href]);
  assert.deepEqual(listings('zh/writing.html'), chineseLinks);
  assert.deepEqual(listings('zh/index.html'), chineseLinks.slice(0, 4));
  assert.match(read('writing.html'), /<span lang="zh-CN">山谷 &amp; 溪水<\/span> <small lang="zh-CN">中文<\/small>/);
  assert.match(read('zh/writing.html'), /<span class="post-title">山谷 &amp; 溪水<\/span>/);
  assert.ok(read('zh/index.html').includes('同日首篇'));
  assert.ok(read('zh/writing.html').includes('（英文）'));
  assert.deepEqual(dates('index.html'), days.slice(0, 4));
  for (const { name, day, standalone } of archive.filter(item => item.day)) {
    const article = read((standalone ? 'zh/' : '') + 'content/' + name.slice(0, -3) + '.html');
    assert.ok(article.includes('<time class="publication-date" datetime="' + day + '">'));
  }
  assert.match(read('content/2026-03-04-reprint.html'), /datetime="2024-02-29">February 29, 2024<\/time>/);
  assert.doesNotMatch(read('content/plain.html'), /<time /);
  assert.doesNotMatch(read('about.html'), /<time /);
  for (const [, href] of links) assert.ok(existsSync(join(cwd, 'dist', href)), href);
  assert.deepEqual(JSON.parse(read('posts.json')), archive.map(({ name, title, standalone }) =>
    standalone ? { name, title, standalone } : { name, title }));
  const paired = read('content/two-thoughts.html');
  assert.ok(paired.includes('<h1 class="long-title"><span>The path looked clear.</span> <span>The map &amp; compass told another story.</span></h1>'));
  assert.ok(paired.includes('<title>The path looked clear. The map &amp; compass told another story. · treeyeert</title>'));
  for (const slug of ['long', 'name']) {
    assert.match(read('content/' + slug + '.html'), /<h1 class="long-title">[^<]+<\/h1>/);
  }
  assert.equal(existsSync(join(cwd, 'dist/content/hidden.html')), false);
  const plain = read('content/plain.html');
  const scripts = ['theme', 'views'].map(name =>
    readFileSync(join(cwd, '_includes', name + '.js'), 'utf8').replace(/\r\n?/g, '\n'));
  const digests = scripts.map(script => "'sha256-" + createHash('sha256').update(script).digest('base64') + "'");
  assert.deepEqual([...plain.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]), scripts);
  assert.ok(plain.includes('http-equiv="Content-Security-Policy" content="script-src ' + digests.join(' ')
    + '; object-src \'none\'; base-uri \'none\'; form-action \'none\'; frame-src \'none\'"'));
  assert.match(plain, /<span class="views" hidden><\/span>/);
  assert.equal((read('writing.html').match(/class="views" role="img" hidden/g) || []).length, archive.length);
  assert.doesNotMatch(read('about.html'), /events\.vercount\.one/);
  assert.match(plain, /media="\(prefers-color-scheme: dark\)"/);
  assert.match(read('assets/logo.svg'), /^<svg /);
  assert.match(plain, /<h1>\s*Plain upload\s*<\/h1>/);
  // Inspect the bot-visible source, without executing scripts.
  function socialTags(html) {
    const head = html.split('</head>')[0];
    const entries = [...head.matchAll(/<meta (?:name="(twitter:[^"]+)"|property="(og:[^"]+)") content="([^"]*)">/g)]
      .map(([, twitter, og, value]) => [twitter || og, value]);
    const tags = Object.fromEntries(entries);
    assert.equal(Object.keys(tags).length, entries.length, 'no duplicate tags');
    return tags;
  }
  const site = 'https://seventianyu.github.io';
  const image = site + '/assets/social/same-text-different-roles.png';
  const title = 'The path looked clear. The map &amp; compass told another story.';
  const summary = 'A &quot;walk&quot; &amp; a map';
  assert.deepEqual(socialTags(paired), {
    'twitter:card': 'summary_large_image', 'twitter:title': title, 'twitter:description': summary,
    'twitter:image': image, 'twitter:image:alt': 'A map &amp; a trail',
    'og:type': 'article', 'og:title': title, 'og:description': summary,
    'og:image': image, 'og:image:alt': 'A map &amp; a trail', 'og:image:width': '1200', 'og:image:height': '600',
    'og:url': site + '/content/two-thoughts.html', 'og:site_name': 'treeyeert'
  });
  const cdn = socialTags(read('content/long.html'));
  assert.equal(cdn['og:image'], 'https://cdn.example.org/card.png?w=1200&amp;h=600');
  assert.equal(cdn['twitter:image:alt'], cdn['og:title']);
  for (const html of [plain, read('content/name.html')]) {
    const tags = socialTags(html);
    assert.equal(tags['og:image'], site + '/assets/social/default.png');
    assert.equal(tags['twitter:description'], html === plain ? 'Plain upload' : 'A walk with a map.');
    assert.ok(tags['twitter:image:alt']);
  }
  assert.deepEqual(socialTags(read('index.html')), {});
  assert.deepEqual(socialTags(read('about.html')), {});
  const zh = read('zh/content/older.html');
  assert.match(zh, /<html lang="zh-CN">/);
  assert.ok(zh.includes('href="../../content/older.html"'));
  assert.ok(read('content/older.html').includes('href="../zh/content/older.html"'));
  assert.ok(zh.includes('hreflang="zh-CN" href="' + site + '/zh/content/older.html"'));
  assert.ok(zh.includes('2025年3月4日'));
  // GitHub Pages uses Jekyll 3, which expands Liquid in Markdown pages.
  assert.ok(zh.includes('<p>正文 treeyeert</p>'));
  assert.ok(zh.includes('<summary>实验附录</summary>'));
  assert.equal(socialTags(zh)['og:description'], '中文摘要');
  assert.equal(socialTags(zh)['og:url'], site + '/zh/content/older.html');
  assert.equal(socialTags(zh)['og:title'], '同日首篇');
  const standalone = read('zh/content/山谷_溪水.html');
  assert.match(standalone, /<html lang="zh-CN">/);
  assert.match(standalone, /<p>沿溪而行。<\/p>/);
  assert.match(standalone, /2025年3月4日/);
  assert.doesNotMatch(standalone, /noindex|hreflang=|class="language"/);
  assert.equal(socialTags(standalone)['og:url'], site + encodeURI('/zh/content/山谷_溪水.html'));
  assert.equal(socialTags(standalone)['twitter:description'], '独立的中文文章');
  assert.doesNotMatch(read('content/two.html'), /class="language"/);
  for (const name of ['scripts/check-post.mjs', 'writer/lib/post-files.mjs']) {
    cpSync(name, join(cwd, name));
  }
  execFileSync(process.execPath, ['scripts/check-post.mjs', '山谷_溪水.md', '--zh'], { cwd });
  for (const slug of ['hidden', 'draft', 'deleted', 'newer', 'one', 'two', 'bad-pair', 'not-published', 'solo-draft']) {
    const orphan = read('zh/content/' + slug + '.html');
    assert.match(orphan, /name="robots" content="noindex"/);
    assert.doesNotMatch(orphan, /不应展示|隐藏的正文|译稿草稿|og:title|hreflang=|<article>/);
  }
  assert.doesNotMatch(read('content/newer.html'), /class="language"/);
  const excerpt = socialTags(read('content/2024-01-02-walk.html'))['og:description'];
  assert.equal(excerpt, 'Some text. '.repeat(30).slice(0, 159) + '…');
  if (existsSync(join(cwd, 'dist/content/draft.html'))) assert.deepEqual(socialTags(read('content/draft.html')), {});
  for (const name of ['default', 'same-text-different-roles']) {
    const bytes = readFileSync(join(cwd, 'dist/assets/social', name + '.png'));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1200, 600]);
    assert.ok(bytes.length < 5 * 1024 * 1024);
  }
  assert.ok(plain.includes(`href="../assets/style.css?v=${version}"`));
  assert.match(plain, /href="\.\.\/writing\.html"/);
  assert.match(plain, /<img [^>]*src="dot\.png"/);
  assert.ok(plain.includes(`src="data:image/png;base64,${png}"`));
  assert.equal(readFileSync(join(cwd, 'dist/content/dot.png'), 'base64'), png);
  assert.match(read('content/four.html'), /<details class="appendix">\s*<summary>Experiment appendix<\/summary>\s*<p>Results<\/p>/);

  await t.test('Switch sort order, category and reading theme by keyboard and touch', {
    skip: !process.env.CHROMIUM_PATH
  }, async t => {
    const { chromium } = await import('playwright');
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({ offline: true, hasTouch: true, viewport: { width: 320, height: 700 } });
    await page.route('**/*', route => {
      const path = decodeURI(new URL(route.request().url()).pathname);
      return route.fulfill({ path: join(cwd, 'dist', path) });
    });
    await page.goto('https://site.test/writing.html#Essays');
    const checkUnderline = async animated => {
      const line = await page.locator('.filters').evaluate(async group => {
        const style = getComputedStyle(group, '::after');
        const duration = parseFloat(style.transitionDuration);
        await Promise.all(group.getAnimations({ subtree: true }).map(animation => animation.finished));
        const button = group.querySelector('[aria-pressed="true"]').getBoundingClientRect();
        const center = group.getBoundingClientRect().left + new DOMMatrix(style.transform).m41 + parseFloat(style.width) / 2;
        return { duration, offset: center - (button.left + button.width / 2) };
      });
      assert.equal(line.duration > 0, animated);
      assert.ok(Math.abs(line.offset) < 1, 'Underline is centered on the selected category');
    };
    await checkUnderline(false);
    const visible = page.locator('.post-list li:visible time');
    const order = () => visible.evaluateAll(nodes => nodes.map(node => node.dateTime));
    const newest = page.getByRole('radio', { name: 'Newest first' });
    assert.ok(await newest.isChecked());
    assert.deepEqual(await order(), days);
    await newest.press('ArrowRight');
    assert.ok(await page.getByRole('radio', { name: 'Oldest first' }).isChecked());
    const outline = () => page.locator('.sort-marker').evaluate(el => getComputedStyle(el).outlineStyle);
    assert.equal(await outline(), 'solid');
    assert.deepEqual(await order(), days.toReversed());
    assert.match(page.url(), /\?sort=oldest#Essays$/);
    await page.reload();
    assert.deepEqual(await order(), days.toReversed());
    assert.equal(await page.locator('.post-list li:visible .post-title').last().textContent(), 'Plain upload');
    await page.locator('label[for="newest"]').tap();
    assert.equal(await outline(), 'none');
    assert.deepEqual(await order(), days);
    assert.match(page.url(), /writing\.html#Essays$/);
    await page.locator('button[value="Tech"]').tap();
    await page.locator('button[value="Tech"][aria-pressed="true"]').waitFor();
    await checkUnderline(true);
    await page.locator('label[for="oldest"]').tap();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goBack();
    assert.ok(await newest.isChecked());
    await checkUnderline(false);
    assert.deepEqual(await order(), days);
    await page.goForward();
    assert.ok(await page.getByRole('radio', { name: 'Oldest first' }).isChecked());
    assert.equal(await page.locator('button[value="Tech"]').getAttribute('aria-pressed'), 'true');

    const checkTheme = async (theme, manual) => {
      await page.waitForFunction(mode => document.documentElement.dataset.theme === mode, theme);
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), theme);
      assert.equal(await page.locator('#theme-reset').isVisible(), manual);
      const next = theme === 'dark' ? 'light' : 'dark';
      assert.equal(await page.locator('#theme-toggle').getAttribute('aria-label'), 'Switch to ' + next + ' mode');
    };
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await checkTheme('dark', false);
    await page.locator('#theme-toggle').tap();
    await checkTheme('light', true);
    assert.match(page.url(), /\?sort=oldest#Tech$/);
    await page.goto('https://site.test/content/plain.html');
    await checkTheme('light', true);
    await page.locator('#theme-reset').tap();
    await checkTheme('dark', false);
    await page.emulateMedia({ colorScheme: 'light' });
    await checkTheme('light', false);
    await page.goto('https://site.test/writing.html?sort=oldest#Tech');
    const language = page.getByRole('link', { name: '切换到中文' });
    assert.equal(await language.locator('svg[aria-hidden="true"]').count(), 1);
    const icon = await language.boundingBox();
    const theme = await page.locator('#theme-toggle').boundingBox();
    assert.ok(icon.width >= 44 && icon.height >= 44 && icon.x + icon.width <= theme.x);
    await page.locator('.language').tap();
    await page.waitForURL('https://site.test/zh/writing.html?sort=oldest#Tech');
    assert.equal(await page.getByRole('link', { name: 'Switch to English' }).count(), 1);
    assert.equal(await page.locator('button[aria-pressed=true]').innerText(), '技术');
    assert.ok(await page.getByRole('radio', { name: '最早在前' }).isChecked());
    await page.locator('button[value="Essays"]').tap();
    await page.locator('label[for="newest"]').tap();
    assert.match(await page.locator('.language').getAttribute('href'), /writing\.html#Essays$/);
    await page.getByText('同日首篇').tap();
    await page.waitForURL('https://site.test/zh/content/older.html');
    await page.locator('#theme-toggle').tap();
    assert.equal(await page.locator('#theme-toggle').getAttribute('aria-label'), '切换到日间模式');
    await page.locator('.language').tap();
    await page.waitForURL('https://site.test/content/older.html');
    await checkTheme('dark', true);
    await page.goto('https://site.test/writing.html#Essays');
    await page.getByText('山谷 & 溪水', { exact: true }).tap();
    await page.waitForURL('https://site.test' + encodeURI('/zh/content/山谷_溪水.html'));
    assert.equal(await page.locator('.language').count(), 0);
    assert.equal(await page.locator('article h1').innerText(), '山谷 & 溪水');
    assert.equal(await page.locator('article time').innerText(), '2025年3月4日');
  });
});

test('The mountain has 15 closed contours with 19 Bézier segments each', () => {
  const svg = readFileSync('_includes/mountain.svg', 'utf8');
  const paths = [...svg.matchAll(/<path opacity="[^"]+" d="(M[^"]+ Z)"/g)];
  assert.equal(paths.length, 15);
  for (const path of paths) assert.equal(path[1].match(/C/g).length, 19);
  assert.equal(svg.match(/M10 242 C39 237/g).length, 2);
  assert.equal(svg.match(/<circle /g).length, 5);
});
