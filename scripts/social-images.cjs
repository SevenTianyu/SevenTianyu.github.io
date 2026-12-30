// The PNGs ship with the site. Only the optional design step needs a browser.
const { chromium } = require('playwright');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { dirname, join } = require('node:path');

const assets = join(__dirname, '../assets');
const logo = readFileSync(join(__dirname, '../_includes/logo.svg'), 'utf8');
const mountain = readFileSync(join(__dirname, '../_includes/mountain.svg'), 'utf8');
const output = join(assets, 'social');

function font(style) {
  const file = require.resolve('@fontsource/libre-baskerville/files/libre-baskerville-latin-400-' + style + '.woff2');
  return `@font-face {
    font-family: Baskerville;
    font-style: ${style};
    src: url(data:font/woff2;base64,${readFileSync(file).toString('base64')}) format("woff2");
  }`;
}

const layout = `
<style>
  ${font('normal')}
  ${font('italic')}
  body { margin: 0; background: #fcfbf6; color: #202c3c; font-family: Baskerville; }
  .logo { position: absolute; left: 68px; top: 50px; width: 85px; }
  .hill { position: absolute; left: 578px; top: 82px; width: 600px; }
  h1 { margin: 0; position: absolute; left: 71px; top: 165px;
       font: 79px/1.13 Baskerville; letter-spacing: -.037em; }
  i { color: #2f537b; }
  .signature { position: absolute; right: 74px; bottom: 96px;
               font-size: 36px; letter-spacing: -.028em; }
  .score { position: absolute; left: 74px; top: 397px; display: flex; align-items: center;
           gap: 20px; font-size: 52px; line-height: 1; letter-spacing: -.03em; }
  .caption { position: absolute; left: 75px; top: 465px; color: #2f537b;
             font: 31px/1 "Liberation Sans", Arial, sans-serif; letter-spacing: .012em; }
  h1.brand { font-size: 94px; top: 168px; }
</style>
<div class="logo">${logo}</div>
<div class="hill">${mountain}</div>`;

const arrow = `<svg width="61" height="30" viewBox="0 0 61 30">
  <path d="M2 15 H57 M44 2 L57 15 L44 28" stroke="#cf4a27" stroke-width="3.3"
        fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const covers = {
  'same-text-different-roles': `
    <h1>Same text.<br><i>Different roles.</i></h1>
    <div class="score">47/64
      ${arrow}
      64/64
    </div>
    <div class="caption">8 tasks · 64 paired runs</div>
    <i class="signature">treeyeert</i>`,
  default: `
    <h1 class="brand">Hello, I’m<br><i>treeyeert</i></h1>
    <div class="caption">Essays · Books · Tech</div>`
};

// node scripts/social-images.cjs --custom cover.json path/to/new-cover.png
function customOptions(args) {
  if (!args.length) return null;
  const [mode, input, path] = args;
  if (mode !== '--custom' || args.length !== 3 || !/\.png$/i.test(path)) {
    throw new Error('Usage: node scripts/social-images.cjs --custom cover.json new-cover.png');
  }
  const data = JSON.parse(readFileSync(input, 'utf8'));
  const keys = ['line1', 'line2', 'score', 'caption'];
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.keys(data).some(key => !keys.includes(key))) {
    throw new Error('Expected a JSON object with line1, line2 and optional score, caption');
  }
  for (const key of keys) {
    if (!(key in data) && (key === 'score' || key === 'caption')) continue;
    const value = data[key];
    if (typeof value !== 'string' || !value.trim() || value.length > 128 ||
        /[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/u.test(value)) {
      throw new Error(`${key} must be a short, nonempty line of plain text`);
    }
    data[key] = value.trim();
  }
  return { data, path };
}

async function renderCustom(page, { data, path }) {
  await page.setContent(layout + `
    <style>
      h1, .score, .caption { width: max-content; white-space: nowrap; }
      h1, .score { font-family: Baskerville, "Songti SC", "Noto Serif CJK SC", SimSun, serif; }
    </style>
    <h1><span></span><br><i></i></h1>
    <div class="score">${arrow}</div>
    <div class="caption"></div>
    <i class="signature">treeyeert</i>`);

  // Only the fixed layout is HTML. All article strings become text nodes.
  await page.evaluate(async ({ line1, line2, score = '', caption = '' }) => {
    document.documentElement.lang = 'zh-CN';
    const heading = document.querySelector('h1');
    heading.querySelector('span').textContent = line1;
    heading.querySelector('i').textContent = line2;
    const metric = document.querySelector('.score');
    const pair = score.match(/^(.+?)\s*→\s*(.+)$/u);
    if (pair) {
      metric.prepend(pair[1]);
      metric.append(pair[2]);
    } else {
      metric.textContent = score;
    }
    const note = document.querySelector('.caption');
    note.textContent = caption;
    await document.fonts.ready;

    // Keep both title lines at the same size, clear of the trail and signature.
    function fit(element, width, minimum, field) {
      let size = parseFloat(getComputedStyle(element).fontSize);
      while (element.getBoundingClientRect().width > width) {
        if (size <= minimum) throw new Error(`Shorten ${field} to fit the cover`);
        element.style.fontSize = `${--size}px`;
      }
    }
    fit(heading, 496, 42, 'line1 or line2');
    fit(metric, 488, 32, 'score');
    fit(note, 860, 22, 'caption');
  }, data);
  const png = await page.screenshot({ type: 'png' });
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, png, { flag: 'wx' });
}

async function render() {
  const custom = customOptions(process.argv.slice(2));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 1200, height: 600 } });
    if (custom) return await renderCustom(page, custom);
    mkdirSync(output, { recursive: true });
    for (const [name, design] of Object.entries(covers)) {
      await page.setContent(layout + design);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(output, name + '.png') });
    }
  } finally {
    await browser.close();
  }
}

render().catch(error => { console.error(error); process.exitCode = 1; });
