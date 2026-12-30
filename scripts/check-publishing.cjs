// Chromium receives the editor exactly as served. All network requests are mocked.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');

const html = readFileSync(join(__dirname, '../write.html'));
const site = 'https://seventianyu.github.io/write.html';
const repo = '/repos/SevenTianyu/SevenTianyu.github.io';
const path = repo + '/contents/content/notes.md';
const owner = { login: 'SevenTianyu', id: 26671966 };
const key = 'github_pat_' + 'A'.repeat(82);
const sha = 'a'.repeat(40);
const commit = 'b'.repeat(40);
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const preview = {
  description: 'Notes from the hill: “Why?” #1',
  image: '/assets/social/same-text-different-roles.png',
  image_alt: 'A view of the "山坡" & the road'
};
const previewHeader = Object.entries(preview).map(([key, value]) => key + ': ' + JSON.stringify(value)).join('\n');

async function check(browser, scenario) {
  const context = await browser.newContext({
    offline: true, serviceWorkers: 'block', timezoneId: 'America/Los_Angeles', viewport: { width: 320, height: 720 }
  });
  const page = await context.newPage();
  const url = scenario === 'offline' ? 'https://example.test/write.html' : site + '?token';
  const errors = [];
  const writes = [];
  const api = [];
  page.setDefaultTimeout(30000);
  page.on('pageerror', error => errors.push(error));
  await context.route('**/*', async route => {
    const req = route.request();
    if (req.url() === url) return route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
    try {
      const { origin, pathname, searchParams } = new URL(req.url());
      assert.equal(origin, 'https://api.github.com');
      assert(!req.url().includes(key));
      const json = (data, status = 200) => route.fulfill({
        status, json: data, headers: { 'Access-Control-Allow-Origin': '*' }
      });
      const headers = await req.allHeaders();
      if (pathname === repo + '/actions/runs') {
        assert(!headers.authorization);
        assert.equal(searchParams.get('head_sha'), commit);
        return json({ workflow_runs: [{
          head_sha: commit, status: 'completed', path: 'dynamic/pages/pages-build-deployment', conclusion: 'success'
        }] });
      }
      assert.equal(headers.authorization, 'Bearer ' + key);
      api.push(pathname);
      if (pathname === '/user') return json(scenario === 'visitor' ? { ...owner, id: 1 } : owner);
      if (pathname === repo) return json({ id: 644436886, owner, default_branch: 'main', permissions: { push: true } });
      assert.equal(pathname, path);
      if (req.method() === 'GET') {
        assert.equal(searchParams.get('ref'), 'main');
        if (scenario === 'taken' || writes.length) return json({ type: 'file', sha });
        return json({}, 404);
      }
      assert.equal(req.method(), 'PUT');
      const post = req.postDataJSON();
      assert.equal(post.branch, 'main');
      assert.equal(post.sha, writes.length ? sha : undefined);
      const text = Buffer.from(post.content, 'base64').toString();
      assert(!text.includes(key));
      writes.push(text);
      if (scenario === 'expired') return json({}, 401);
      return json({ content: { sha }, commit: { sha: commit } }, post.sha ? 200 : 201);
    } catch (error) {
      errors.push(error);
      await route.abort();
    }
  });
  const field = selector => page.locator(selector);
  try {
    // 28 February in Los Angeles, already leap day on the site's calendar.
    await page.clock.install({ time: new Date('2024-02-28T16:00:00Z') });
    await page.goto(url);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await field('#date').inputValue(), '2024-02-29');
    if (scenario === 'offline') {
      assert(await field('#publish').isHidden() && await field('#connect').isHidden());
      await field('#date').fill('2016-02-29');
      await field('#title').fill('Hello,   GitHub! 你好');
      assert.equal(await field('#slug').inputValue(), 'Hello_GitHub_你好');
      await field('#slug').fill('My_File.md');
      await field('#title').fill('New title!');
      assert.equal(await field('#slug').inputValue(), 'My_File');
      await field('#reset-name').click();
      assert.equal(await field('#slug').inputValue(), 'New_title');
      const long = '中文'.repeat(60);
      await field('#title').fill(long);
      assert.equal(await field('#slug').inputValue(), long.slice(0, 83));
      assert.equal(await field('#title').inputValue(), long);
      await field('#title').fill('AI 与 Writing，' + 'X'.repeat(96));
      await field('#body').fill('A draft.');
      await field('#sharing summary').click();
      await field('#image').fill('data:image/png;base64,QUJD');
      await field('#sharing summary').click();
      await field('[type=submit]').first().click();
      assert(await field('#image').isVisible());
      assert(await field('#image').evaluate(input => !input.validity.valid));
      for (const [key, value] of Object.entries(preview)) await field('#' + key).fill(value);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const download = page.waitForEvent('download');
      await field('[type=submit]').first().click();
      const file = await download;
      assert.equal(file.suggestedFilename(), 'AI_与_Writing_' + 'X'.repeat(96) + '.md');
      const saved = readFileSync(await file.path());
      assert(saved.toString().includes(previewHeader));
      assert.match(saved.toString(), /\norder: \d{13}\ndate: "2016-02-29"\ndescription:/);
      await page.reload();
      await field('#source').setInputFiles({ name: 'local.md', mimeType: 'text/markdown', buffer: saved });
      await page.waitForFunction(() => document.querySelector('#body').value === 'A draft.');
      assert.equal(await field('#date').inputValue(), '2016-02-29');
      for (const [key, value] of Object.entries(preview)) assert.equal(await field('#' + key).inputValue(), value);
      await field('#new-post').click();
      for (const key of Object.keys(preview)) assert.equal(await field('#' + key).inputValue(), '');
      assert.equal(await field('#date').inputValue(), '2024-02-29');
      const order = Date.parse('2021-12-31T16:00:00Z');
      for (const [meta, expected] of [
        ['order: 1', '2001-04-18'],
        ['order: ' + order, '2022-01-01'],
        ['order: ' + order + '\ndate: 1984-06-14', '1984-06-14']
      ]) {
        await field('#source').setInputFiles({ name: '2001-04-18-notes.md', mimeType: 'text/markdown',
          buffer: Buffer.from('---\n' + meta + '\n---\n\n# Title\n\nImported.') });
        await page.waitForFunction(day => document.querySelector('#date').value === day, expected);
      }
      await field('#source').setInputFiles({ name: 'bad.md', mimeType: 'text/markdown',
        buffer: Buffer.from('---\ndate: 2023-02-29\n---\n\n# Invalid') });
      await field('#file-status').filter({ hasText: 'YYYY-MM-DD' }).waitFor();
      assert.equal(await field('#date').inputValue(), '1984-06-14');
      return;
    }
    await field('#title').fill('Notes 月');
    await field('#body').fill('A café on the hill.');
    await field('#slug').fill('notes');
    await field('#picker').setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await field('#previews img').waitFor();
    await field('#draft').check();
    assert(await field('#publish').isDisabled());
    await field('#draft').uncheck();
    await field('#publish').click();
    assert.equal(api.length, 0);
    await field('#token').fill(key);
    await field('#authorize').click();
    if (scenario === 'visitor') {
      await page.getByText('Only SevenTianyu can publish to this site.').waitFor();
      assert.deepEqual(api, ['/user']);
    } else if (scenario === 'expired' || scenario === 'taken') {
      await field('#status.error').waitFor();
      assert.equal(writes.length, scenario === 'taken' ? 0 : 1);
      if (scenario === 'expired') assert(await field('#connect').isVisible());
      assert((await field('#body').inputValue()).includes('café'));
    } else {
      await field('#result a').first().waitFor();
      assert.equal(writes.length, 1);
      assert.match(writes[0], /Notes 月/);
      assert.match(writes[0], /\ndate: "2024-02-29"\n/);
      assert.match(writes[0], /published: true/);
      assert.match(writes[0], /\[image-1\]: data:image\/png;base64,/);
      await page.clock.fastForward(13000);
      const link = page.getByRole('link', { name: 'View post' });
      assert.equal(await link.getAttribute('href'), 'https://seventianyu.github.io/content/notes.html');
      page.once('dialog', dialog => dialog.accept());
      await field('#source').setInputFiles({ name: 'dated.md', mimeType: 'text/markdown',
        buffer: Buffer.from("---\ndate: '1996-02-29'\norder: 7\n---\n\n# Imported\n\nA second version.") });
      await page.waitForFunction(() => document.querySelector('#date').value === '1996-02-29');
      await field('#publish').click();
      await page.waitForFunction(() => !document.querySelector('#publish').disabled);
      assert.equal(writes.length, 2);
      assert(writes[1].includes('A second version.'));
      assert.match(writes[1], /\ndate: "1996-02-29"\n/);
      assert.equal(writes[1].match(/^order: \d+/m)[0], writes[0].match(/^order: \d+/m)[0]);
      await field('#disconnect').click();
      assert(await field('#connect').isVisible());
    }
    assert.equal(await field('#token').inputValue(), '');
    assert(!JSON.stringify(await page.evaluate(() => [localStorage, sessionStorage, document.cookie])).includes(key));
  } finally {
    await context.close();
    assert.deepEqual(errors, []);
  }
}

async function checkLogin(browser) {
  const writer = 'https://treeyeert-writer.vercel.app';
  const context = await browser.newContext({
    offline: true, serviceWorkers: 'block', viewport: { width: 320, height: 720 }
  });
  context.setDefaultTimeout(30000);
  const errors = [];
  const parts = [];
  let listRequests = 0;
  let deletions = 0;
  let pendingChecks = 0;
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error));
  const field = selector => page.locator(selector);
  const signedIn = () => page.getByRole('button', { name: 'Sign out' }).waitFor();
  const signedOut = () => page.getByRole('button', { name: 'Sign in with GitHub' }).waitFor();
  let expired = false;
  await context.route('**/*', async route => {
    const req = route.request();
    const { origin, pathname } = new URL(req.url());
    try {
      const headers = await req.allHeaders();
      assert(!headers.authorization);
      if ([site, writer + '/', writer + '/write.html'].includes(req.url())) {
        return route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
      }
      assert.equal(origin, writer);
      const session = 'writer=mock; HttpOnly; Secure; SameSite=Lax; Path=/';
      if (pathname === '/api/login') {
        return route.fulfill({ headers: { 'Set-Cookie': session }, body: '<p>Signed in.</p>', contentType: 'text/html' });
      }
      if (pathname === '/api/session') {
        assert.equal(req.method(), 'GET');
        return route.fulfill({ json: { authenticated: !expired && headers.cookie === 'writer=mock' } });
      }
      assert.equal(headers.cookie, 'writer=mock');
      assert.equal(req.method(), 'POST');
      assert.equal(headers.origin, writer);
      assert.equal(headers['x-writer'], '1');
      assert.equal(headers['content-type'], 'application/json');
      const data = req.postDataJSON();
      if (pathname === '/api/logout') {
        assert.deepEqual(data, {});
        return route.fulfill({ headers: { 'Set-Cookie': session + '; Max-Age=0' }, json: { authenticated: false } });
      }
      if (pathname === '/api/deployments') {
        const run = { id: 81, number: 14, sha: commit, status: 'completed', conclusion: 'success',
          startedAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:43Z', stage: 'complete' };
        if (!data.sha) {
          assert.deepEqual(data, {});
          return route.fulfill({ json: { runs: [{ ...run, id: 80, number: 13, sha: 'c'.repeat(40) }] } });
        }
        assert.deepEqual(data, { sha: commit });
        if (++pendingChecks === 1) {
          return route.fulfill({ json: { runs: [{ ...run, stage: 'building', status: 'in_progress', conclusion: null }] } });
        }
        return route.fulfill({ json: { runs: [run] } });
      }
      if (pathname === '/api/edition-library') {
        if (expired) return route.fulfill({ status: 401, json: { error: 'Expired' } });
        if (!data.name) {
          assert.deepEqual(data, {});
          if (++listRequests === 1) return route.abort('failed');
          return route.fulfill({ json: { files: [
            { type: 'file', name: 'Other_文章.md', title: 'A second post', zh: null, en: 'd'.repeat(40) },
            { type: 'file', name: 'note-123.md', title: 'Published title', en: sha, zh: null }
          ] } });
        }
        const legacy = data.name === 'Other_文章.md';
        assert.deepEqual(data, legacy ? { lang: 'en', name: 'Other_文章.md', sha: 'd'.repeat(40) } : { lang: 'en', name: 'note-123.md', sha });
        const body = legacy ? '# A second post\n\nUndated.' : [
          '---', 'order: 1711111111111', 'date: "2000-02-29"', "description: '" + preview.description + "'",
          'image: ' + preview.image, 'image_alt: ' + JSON.stringify(preview.image_alt),
          '---', '', '# Published title', '', 'Original body.'
        ].join('\n');
        return route.fulfill({ body, contentType: 'text/plain; charset=utf-8',
          headers: { 'X-Post-Bytes': String(Buffer.byteLength(body)) } });
      }
      if (pathname === '/api/edition-delete') {
        assert.deepEqual(data, { name: 'note-123.md', base: { en: sha, zh: null }, remove: 'both', confirm: true });
        deletions++;
        return route.fulfill({ json: { en: null, zh: null, commit: { sha: commit } } });
      }
      assert.equal(pathname, '/api/editions');
      if (expired) return route.fulfill({ status: 401, json: { error: 'Expired' } });
      assert.equal(data.name, parts.length ? 'note-123.md' : 'Notes_月.md');
      assert.equal(data.intent, parts.length ? 'update' : 'create');
      assert.match(data.upload, /^[0-9a-f]{32}$/);
      assert.deepEqual(data.base, { en: parts.length ? sha : null, zh: null });
      if (data.total === 1) assert.equal(data.enBytes, Buffer.from(data.content, 'base64').length);
      parts.push(data);
      return route.fulfill({ json: data.index + 1 === data.total
        ? { en: sha, zh: null, commit: { sha: commit } } : { pending: true } });
    } catch (error) {
      errors.push(error);
      await route.abort();
    }
  });
  try {
    await page.goto(site);
    await page.waitForURL(writer + '/');
    await signedOut();
    assert.equal(await field('#token').count(), 0);
    assert.equal(await field('#token-option a').getAttribute('href'), site + '?token');
    await field('#title').fill('Notes 月');
    assert.equal(await field('#slug').inputValue(), 'Notes_月');
    await field('#date').fill('2019-01-31');
    await field('#body').fill('An unpublished café.');
    await field('#draft').check();
    assert(await field('#publish').isDisabled());
    await field('#draft').uncheck();
    const popup = context.waitForEvent('page');
    await field('#publish').click();
    const login = await popup;
    await login.waitForURL(writer + '/api/login?popup=1');
    assert(await login.evaluate(() => window.opener === null));
    await login.close();
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    await signedIn();
    await field('#deployment-summary').filter({ hasText: '#13' }).waitFor();
    assert.equal(parts.length, 0);
    assert.equal(await field('#body').inputValue(), 'An unpublished café.');
    await field('#publish').click();
    await field('#result a').first().waitFor();
    assert.equal(parts.length, 1);
    assert.equal(parts[0].index, 0);
    assert.equal(parts[0].total, 1);
    const firstPost = Buffer.from(parts[0].content, 'base64').toString();
    assert.match(firstPost, /Notes 月[\s\S]+An unpublished café/);
    assert.match(firstPost, /\ndate: "2019-01-31"\n/);
    assert.doesNotMatch(firstPost, /^(description|image|image_alt):/m);
    await field('#result').filter({ hasText: 'Building' }).waitFor();
    assert.equal(await page.getByRole('link', { name: 'View post' }).count(), 0);

    await page.goto(writer + '/write.html');
    await signedIn();
    await field('#deployment-summary').filter({ hasText: '#14' }).waitFor();
    assert.match(await field('#deployment-summary').textContent(), /Live.*43s/);
    assert.equal(await page.evaluate(() => document.cookie + localStorage.length + sessionStorage.length), '00');
    await field('#open-published').click();
    await field('#retry-library').click();
    await field('#post-list label').filter({ hasText: 'A second post' }).click();
    await field('#load-post').click();
    await field('#library').waitFor({ state: 'hidden' });
    assert.equal(await field('#date').inputValue(), '');
    const undated = page.waitForEvent('download');
    await field('main > form [type=submit]').click();
    assert.doesNotMatch(readFileSync(await (await undated).path(), 'utf8'), /^date:/m);
    await field('#open-published').click();
    await field('#post-list label').filter({ hasText: 'Published title' }).click();
    await field('#load-post').click();
    await field('#library').waitFor({ state: 'hidden' });
    assert.equal(listRequests, 3);
    assert.equal(await field('#publish').textContent(), 'Publish changes');
    assert.equal(await field('#body').inputValue(), 'Original body.');
    assert.equal(await field('#date').inputValue(), '2000-02-29');
    for (const [key, value] of Object.entries(preview)) assert.equal(await field('#' + key).inputValue(), value);
    assert.equal(await field('#open').textContent(), 'Import .md');
    page.once('dialog', dialog => dialog.accept());
    await field('#source').setInputFiles({ name: 'Different.md', mimeType: 'text/markdown',
      buffer: Buffer.from('# Imported title\n\nReplacement body.') });
    await page.waitForFunction(() => document.querySelector('#body').value === 'Replacement body.');
    assert.equal(await field('#title').inputValue(), 'Imported title');
    await field('#title').fill('A different title');
    assert.equal(await field('#date').inputValue(), '2000-02-29');
    assert.equal(await field('#slug').inputValue(), 'note-123');
    assert(!(await field('#slug').isEditable()));
    assert(await field('#reset-name').isHidden());
    // Even an autofill or scripted input event cannot turn an edit into a create.
    await field('#slug').evaluate(el => {
      el.value = 'Other_copy';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    assert.equal(await field('#slug').inputValue(), 'note-123');
    assert.equal(await field('#publish').textContent(), 'Publish changes');
    await field('#body').evaluate(el => {
      // Avoid laying out 2.4 MB of filler in a 320px viewport.
      el.hidden = true;
      el.value = 'Line. '.repeat(400000) + 'The end.';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await field('#publish').click();
    await page.getByRole('link', { name: 'View post' }).waitFor();
    assert.deepEqual(parts.slice(1).map(p => [p.index, p.total]), [[0, 2], [1, 2]]);
    assert.equal(parts[1].upload, parts[2].upload);
    assert.notEqual(parts[0].upload, parts[1].upload);
    assert.equal(parts[1].content.length, 3 * 1024 * 1024);
    const updatedPost = Buffer.from(parts[1].content + parts[2].content, 'base64').toString();
    assert.match(updatedPost, /\norder: 1711111111111\ndate: "2000-02-29"\n/);
    assert.match(updatedPost, /The end\.\n$/);
    assert(updatedPost.includes(previewHeader));

    await field('#body').evaluate(el => { el.hidden = false; });
    await field('#body').fill('Local changes to keep');
    await field('#open-published').click();
    await field('#post-list input[value="note-123.md"]').check();
    await field('#delete-post').click();
    assert.equal(await field('#delete-file').textContent(), 'note-123.md');
    assert.equal(await field('#delete-title').textContent(), 'A different title');
    await field('#cancel-delete').click();
    assert.equal(deletions, 0);
    await field('#delete-post').click();
    await field('#confirm-delete').click();
    await field('#library-status').filter({ hasText: 'Removed from the site' }).waitFor();
    assert.equal(await page.getByRole('link', { name: 'View post' }).count(), 0);
    assert.equal(deletions, 1);
    assert.equal(await field('#post-list input').count(), 1);
    assert(await field('#delete-post').isDisabled());
    await field('#cancel-library').click();
    assert.equal(await field('#body').inputValue(), 'Local changes to keep');
    assert(await field('#draft').isChecked());
    assert(await field('#publish').isDisabled());
    assert(await field('#slug').isEditable());
    assert.equal(parts.length, 3);

    page.once('dialog', dialog => dialog.accept());
    await field('#source').setInputFiles({ name: 'note-123.md', mimeType: 'text/markdown',
      buffer: Buffer.from('# Imported title\n\nLocal draft.') });
    await page.waitForFunction(() => document.querySelector('#body').value === 'Local draft.');
    assert.equal(await field('#publish').textContent(), 'Publish as new');
    page.once('dialog', dialog => dialog.dismiss());
    await field('#publish').click();
    assert.equal(parts.length, 3);
    await field('#new-post').click();
    assert.equal(await field('#body').inputValue(), '');
    assert.equal(await field('#publish').textContent(), 'Publish');

    await field('#disconnect').click();
    await signedOut();
    await page.reload();
    await signedOut();
    await field('#connect').click();
    await page.waitForURL(writer + '/api/login');
    await page.goto(writer + '/');
    await signedIn();
    expired = true;
    await field('#title').fill('Another post');
    await field('#body').fill('Keep this.');
    await field('#publish').click();
    await signedOut();
    await field('#status.error').waitFor();
    assert.equal(await field('#body').inputValue(), 'Keep this.');
  } finally {
    await context.close();
    assert.deepEqual(errors, []);
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const scenario of ['offline', 'visitor', 'expired', 'taken', 'owner']) {
      await check(browser, scenario);
      console.log('PASS', scenario);
    }
    await require('./check-editions.cjs')(browser);
    console.log('PASS', 'Bilingual publishing, editing, deletion, backfill and conflicts');
    await checkLogin(browser);
    console.log('PASS', 'GitHub sign-in, session, publishing, large edits, logout and expiry');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
