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

async function check(browser, scenario) {
  const context = await browser.newContext({
    offline: true, serviceWorkers: 'block', viewport: { width: 320, height: 720 }
  });
  const page = await context.newPage();
  const url = scenario === 'offline' ? 'https://example.test/write.html' : site;
  const errors = [];
  const writes = [];
  const api = [];
  page.setDefaultTimeout(4500);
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
    await page.clock.install();
    await page.goto(url);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (scenario === 'offline') {
      assert(await field('#publish').isHidden() && await field('#connect').isHidden());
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
      assert.match(writes[0], /published: true/);
      assert.match(writes[0], /\[image-1\]: data:image\/png;base64,/);
      await page.clock.fastForward(13000);
      const link = page.getByRole('link', { name: 'View post' });
      assert.equal(await link.getAttribute('href'), 'https://seventianyu.github.io/content/notes.html');
      await field('#body').fill('A second version.');
      await field('#publish').click();
      await page.waitForFunction(() => !document.querySelector('#publish').disabled);
      assert.equal(writes.length, 2);
      assert(writes[1].includes('A second version.'));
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

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const scenario of ['offline', 'visitor', 'expired', 'taken', 'owner']) {
      await check(browser, scenario);
      console.log('PASS', scenario);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
