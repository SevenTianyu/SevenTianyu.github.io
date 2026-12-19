// The PNGs ship with the site. Only the optional design step needs a browser.
const { chromium } = require('playwright');
const { readFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');

const assets = join(__dirname, '../assets');
const logo = readFileSync(join(assets, 'logo.svg'), 'utf8');
const mountain = readFileSync(join(assets, 'mountain.svg'), 'utf8');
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

const covers = {
  'same-text-different-roles': `
    <h1>Same text.<br><i>Different roles.</i></h1>
    <div class="score">47/64
      <svg width="61" height="30" viewBox="0 0 61 30">
        <path d="M2 15 H57 M44 2 L57 15 L44 28" stroke="#cf4a27" stroke-width="3.3"
              fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      64/64
    </div>
    <div class="caption">8 tasks · 64 paired runs</div>
    <i class="signature">treeyeert</i>`,
  default: `
    <h1 class="brand">Hello, I’m<br><i>treeyeert</i></h1>
    <div class="caption">Essays · Books · Tech</div>`
};

async function render() {
  mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 1200, height: 600 } });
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
