import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../write.html', import.meta.url);
const html = readFileSync(file, 'utf8');
const scripts = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)];
if (scripts.length !== 1 || !/script-src 'sha256-[^']+'/.test(html)) {
  throw new Error('Expected one inline editor script and a Content Security Policy hash.');
}
const source = scripts[0][1].replace(/\r\n?/g, '\n');
const hash = createHash('sha256').update(source).digest('base64');
const updated = html.replace(/script-src 'sha256-[^']+'/, "script-src 'sha256-" + hash + "'");
if (updated !== html) {
  if (process.argv.includes('--check')) throw new Error('Run npm run writer:csp after editing the writer script.');
  writeFileSync(file, updated);
}
