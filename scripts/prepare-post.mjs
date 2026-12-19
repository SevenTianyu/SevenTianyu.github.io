// Build a local Markdown + cover pair. Publishing is a separate, path-limited Git operation.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { fitStem, postDate, titleStem, validPostDate, validPostName, validPostText } from '../writer/lib/post-files.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const format = (key, value) => key + ': ' + JSON.stringify(value);
const utf8 = path => new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path));
// Browser textareas normalize line endings and the writer exports one terminal LF.
const comparable = text => text.replace(/\r\n?/g, '\n').replace(/\n*$/, '\n');

function check(ok, message) {
  if (!ok) throw new Error(message);
}

// Exercise the same editor that runs on Vercel, without sending the manuscript
// anywhere or depending on a browser login. Refuse to silently rewrite body text.
async function checkWriter(name, text, date) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block' });
    page.setDefaultTimeout(10000);
    const url = 'https://offline.test/write.html';
    await page.route('**/*', route => route.request().url() === url
      ? route.fulfill({ path: join(root, 'write.html'), contentType: 'text/html; charset=utf-8' })
      : route.abort());
    await page.goto(url);
    await page.locator('#source').setInputFiles({ name, mimeType: 'text/markdown', buffer: Buffer.from(text) });
    await page.waitForFunction(() => document.querySelector('#title').value || document.querySelector('#file-status').textContent);
    check(!await page.locator('#file-status').textContent(), 'Writer could not open the article.');
    const day = await page.locator('#date').inputValue();
    check(day === (date ?? postDate()), 'Writer did not show the expected date.');
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.locator('main form button[type=submit]').click()
    ]);
    // A local import gets today's date. An undated legacy post on the site stays undated.
    const exported = utf8(await download.path());
    const checked = date ? exported : exported.replace('\n' + format('date', day) + '\n', '\n');
    check(comparable(checked) === comparable(text),
      'Writer round trip changed the Markdown. Check the image references and front matter.');
  } finally {
    await browser.close();
  }
}

async function prepare() {
  const [bodyPath, detailsPath, flag, original, ...extra] = process.argv.slice(2);
  check(bodyPath && detailsPath && !extra.length && (!flag || (flag === '--update' && validPostName(original))),
    'Usage: node scripts/prepare-post.mjs body.md details.json [--update Original.md]');
  const details = JSON.parse(utf8(detailsPath));
  const { title, description, cover } = details;
  check([title, description].every(value => validPostText(value) && value.trim() && value === value.trim()),
    'Provide a title and a single-line description.');
  const name = original || fitStem(titleStem(title)) + '.md';
  check(validPostName(name), 'Invalid or reserved article filename.');
  const directory = join(root, 'content');
  const post = join(directory, name);
  const files = readdirSync(directory).filter(file => file.endsWith('.md'));
  check(!original || (files.includes(name) && lstatSync(post).isFile()), 'The original article is missing.');
  const normalize = s => s.normalize('NFC').toLowerCase();
  for (const file of files) {
    if (file === original) continue;
    check(normalize(file) !== normalize(name) && !utf8(join(directory, file)).startsWith('---\n' + format('title', title) + '\n'),
      'An article already exists at ' + file + '. Check the original before using --update.');
  }
  const before = original ? utf8(post) : '';
  const frontMatter = before.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  const header = frontMatter?.[1] ?? '';
  check(!/^(draft:\s*true|published:\s*false)\s*$/m.test(header), 'Check draft visibility before changing this article.');
  check(!header || header.split(/\r?\n/).every(line => !line.trim() || /^(title|category|order|date|description|image|image_alt|published):/.test(line)),
    'Preserve custom front matter manually for this article.');
  const order = original ? header.match(/^order:[ \t]*(\d{1,15})[ \t]*$/m)?.[1] : Date.now();
  check(!/^order:/m.test(header) || order, 'Invalid original order.');
  const dates = [...header.matchAll(/^date:(.*)$/gm)];
  check(dates.length <= 1, 'Duplicate date in the article.');
  let date;
  if (Object.hasOwn(details, 'date')) date = details.date;
  else if (dates.length) date = dates[0][1].trim().replace(/^(["'])(.*)\1$/, '$2');
  else if (!original || /^[1-9]\d{12}$/.test(order)) date = postDate(order);
  else if (validPostDate(name.slice(0, 10))) date = name.slice(0, 10);
  check(date === undefined || validPostDate(date), 'Use a valid publication date in YYYY-MM-DD format.');
  const category = details.category || header.match(/^category: (Tech|Essays|Books)$/m)?.[1] || 'Essays';
  check(['Tech', 'Essays', 'Books'].includes(category), 'Unsupported category.');
  let body = utf8(bodyPath).replace(/\r\n?/g, '\n');
  if (body.startsWith('# ' + title + '\n')) body = body.slice(title.length + 3).replace(/^\n+/, '');
  const previous = frontMatter && before.slice(frontMatter[0].length).replace(/^\r?\n/, '');
  if (previous && comparable(previous) === comparable(body)) body = previous;
  else if (!body.endsWith('\n')) body += '\n';
  check(body.trim() && !/^--- *\n[\s\S]*?\n--- *(?:\n|$)/.test(body), 'Supply just the article body, without front matter.');
  const alt = details.image_alt ?? [cover?.line1, cover?.line2, cover?.score, cover?.caption].filter(Boolean).join(' ');
  check(validPostText(alt) && alt.trim(), 'Provide a description of the cover.');
  check(!/(?:github_pat_|gh[pousr]_)[a-zA-Z0-9_]{20,}|-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/.test(body + '\n' + JSON.stringify(details)),
    'Remove the credential from the article or metadata.');

  const scratch = mkdtempSync(join(root, '.prepare-'));
  try {
    let image = details.image;
    let bytes;
    if (cover) {
      check(!image, 'Choose a new cover or an existing image.');
      const json = join(scratch, 'cover.json');
      const png = join(scratch, 'cover.png');
      writeFileSync(json, JSON.stringify(cover));
      execFileSync(process.execPath, [join(root, 'scripts/social-images.cjs'), '--custom', json, png], { stdio: 'inherit' });
      bytes = readFileSync(png);
      const id = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
      const stem = [...name.slice(0, -3)].slice(0, 40).join('');
      image = '/assets/social/' + stem + '-' + id + '.png';
    }
    check(typeof image === 'string' && /^\/assets\/social\/[\p{L}\p{N}\p{M}_-]+\.png$/u.test(image),
      'Supply cover text or an existing /assets/social/ PNG path.');
    const file = join(root, image);
    const png = bytes ?? readFileSync(file);
    check(png.length < 5 * 1024 * 1024 && png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
      png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 600, 'Use a 1200 × 600 PNG under 5 MiB.');
    const text = ['---', format('title', title), 'category: ' + category, ...(order ? ['order: ' + order] : []),
      ...(date ? [format('date', date)] : []),
      format('description', description), format('image', image), format('image_alt', alt),
      'published: true', '---', '', body].join('\n');
    check(Buffer.byteLength(text) <= 25 * 1024 * 1024 && !/[\x00-\x08\x0b-\x1f\x7f]/.test(text), 'Check post size and control characters.');
    await checkWriter(name, text, date);
    if (original) check(utf8(post) === before, 'The original changed while preparing the article.');
    if (existsSync(file)) check(lstatSync(file).isFile() && readFileSync(file).equals(png), 'Cover conflict.');
    else writeFileSync(file, bytes, { flag: 'wx' });
    writeFileSync(post, text, { flag: original ? 'w' : 'wx' });
    console.log(JSON.stringify({ article: 'content/' + name, cover: image.slice(1), writer: 'verified', published: false }));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

prepare().catch(error => { console.error(error.message); process.exitCode = 1; });
