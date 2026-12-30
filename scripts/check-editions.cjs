// Run from check-publishing.cjs. No GitHub or Vercel request leaves this context.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

module.exports = async function checkEditions(browser) {
  const { validatePost } = await import('../writer/lib/publish.mjs');
  const writer = 'https://treeyeert-writer.vercel.app';
  const html = readFileSync(join(__dirname, '../write.html'));
  const context = await browser.newContext({
    offline: true, serviceWorkers: 'block', viewport: { width: 320, height: 720 }
  });
  const page = await context.newPage();
  const errors = [], writes = [], removals = [];
  page.on('pageerror', error => errors.push(error));
  const field = selector => page.locator(selector);
  const click = selector => field(selector).click();
  const fill = (selector, value) => field(selector).fill(value);
  const value = selector => field(selector).inputValue();
  const sha = n => n.toString(16).padStart(40, '0');
  const base = post => ({ en: post?.en ?? null, zh: post?.zh ?? null });
  let saved, conflict = false;
  await context.route('**/*', async route => {
    try {
      const request = route.request();
      const { origin, pathname } = new URL(request.url());
      assert.equal(origin, writer);
      if (pathname === '/') return route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
      const reply = json => route.fulfill({ json });
      if (pathname === '/api/session') return reply({ authenticated: true });
      assert.equal(request.method(), 'POST');
      const input = request.postDataJSON();
      if (pathname === '/api/deployments') {
        return reply({ runs: [{ id: 1, number: 1, sha: input.sha || sha(1), status: 'completed',
          conclusion: 'success', startedAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:30Z' }] });
      }
      if (pathname === '/api/edition-library') {
        if (!input.name) return reply({ files: [{ name: saved.name, ...base(saved) }] });
        assert.equal(input.name, saved.name);
        assert.equal(input.sha, saved[input.lang]);
        const body = saved.files[input.lang];
        return route.fulfill({ body, contentType: 'text/plain; charset=utf-8',
          headers: { 'X-Post-Bytes': String(Buffer.byteLength(body)) } });
      }
      assert.deepEqual(input.base, base(saved));
      if (saved) assert.equal(input.name, saved.name);
      if (pathname === '/api/edition-delete') {
        removals.push(input);
        return reply({ en: saved.en, zh: null, commit: { sha: sha(9) } });
      }
      assert.equal(pathname, '/api/editions');
      assert.equal(input.intent, saved ? 'update' : 'create');
      assert.equal(input.total, 1);
      const bytes = Buffer.from(input.content, 'base64');
      const en = bytes.subarray(0, input.enBytes), zh = bytes.subarray(input.enBytes);
      const english = en.length && validatePost(en, 'test-token');
      const chinese = validatePost(zh, 'test-token', english ? 'translation' : 'standalone');
      if (english) assert.equal(chinese.meta.source_order, english.meta.order);
      if (conflict) return route.fulfill({ status: 409, json: { error: 'Version conflict.' } });
      writes.push({ english, chinese });
      saved = { name: input.name, en: english ? sha(2 * writes.length) : null,
        zh: sha(2 * writes.length + 1), files: { en: en.toString(), zh: zh.toString() } };
      return reply({ ...base(saved), commit: { sha: sha(9 + writes.length) } });
    } catch (error) {
      errors.push(error);
      await route.abort();
    }
  });
  async function importFile(name, title, body) {
    await field('#source').setInputFiles({ name, mimeType: 'text/markdown',
      buffer: Buffer.from('# ' + title + '\n\n' + body) });
    await page.waitForFunction(text => document.querySelector('#title').value === text, title);
  }
  const englishLink = '#result a[href^="https://seventianyu.github.io/content/"]';
  const chineseLink = '#result a[href^="https://seventianyu.github.io/zh/content/"]';
  try {
    await page.goto(writer + '/');
    await page.getByRole('button', { name: 'Sign out' }).waitFor();
    await importFile('Trail.md', 'A trail', 'A long walk 🥾');
    await fill('#date', '2016-08-12');
    await field('input[value="Books"]').check();
    await click('#lang-zh');
    await importFile('步道.md', '步道', '漫长的徒步。');
    assert.equal(await value('#slug'), 'Trail');
    assert.equal(await value('#date'), '2016-08-12');
    assert(await field('input[value="Books"]').isChecked());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await click('#lang-en');
    assert.equal(await value('#body'), 'A long walk 🥾');
    page.once('dialog', dialog => dialog.accept());
    await click('#publish');
    await field(englishLink).waitFor();
    await field(chineseLink).waitFor();
    assert.equal(writes.length, 1);
    assert.equal(writes[0].english.meta.date, '2016-08-12');
    assert.equal(writes[0].english.meta.category, 'Books');
    assert.equal(writes[0].chinese.body.trim(), '漫长的徒步。');

    await click('#open-published');
    await click('#load-post');
    await field('#library').waitFor({ state: 'hidden' });
    await click('#lang-zh');
    await fill('#title', '山间步道');
    assert.equal(await value('#slug'), 'Trail');
    await click('#publish');
    await field(chineseLink).waitFor();
    assert.equal(writes.length, 2);
    assert.equal(writes[1].chinese.meta.title, '山间步道');
    assert.equal(writes[1].english.body, writes[0].english.body);

    await click('#open-published');
    await click('#delete-post');
    assert(await field('#confirm-delete').isDisabled());
    await field('#delete-editions input[value="zh"]').check();
    await click('#confirm-delete');
    await field('#delete-dialog').waitFor({ state: 'hidden' });
    assert.deepEqual(removals, [{ name: 'Trail.md', base: base(saved), remove: 'zh', confirm: true }]);
    await click('#cancel-library');
    assert(await field('#draft').isChecked());

    // Start another fixture with only Chinese, then attach English at the same URL.
    saved = null;
    page.once('dialog', dialog => dialog.accept());
    await click('#new-post');
    await click('#lang-zh');
    await fill('#title', '旧文');
    await fill('#body', '我的原文。');
    await click('#publish');
    await field(chineseLink).waitFor();
    assert.equal(await field(englishLink).count(), 0);
    const order = writes[2].chinese.meta.order;
    await click('#lang-en');
    await fill('#title', 'An old essay');
    await fill('#body', 'My original.');
    await click('#publish');
    await field(englishLink).waitFor();
    assert.equal(writes[3].english.meta.order, order);
    assert.equal(writes[3].chinese.body, writes[2].chinese.body);
    conflict = true;
    await fill('#body', 'Keep this edit.');
    await click('#publish');
    await field('#status.error').waitFor();
    assert.equal(await value('#body'), 'Keep this edit.');
    await click('#lang-zh');
    assert.equal(await value('#body'), '我的原文。');
    assert.equal(writes.length, 4);
  } finally {
    await context.close();
    assert.deepEqual(errors, []);
  }
};
