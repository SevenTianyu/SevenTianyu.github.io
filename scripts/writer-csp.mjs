import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../write.html', import.meta.url);
const html = readFileSync(file, 'utf8');
// Keep the downloadable editor self-contained and use the same filename rules
// on the server. Updating either the editor or the shared rules changes the CSP.
const rules = readFileSync(new URL('../writer/lib/post-files.mjs', import.meta.url), 'utf8')
  .trimEnd().replace(/^export /gm, '').split(/\r?\n/).map(line => line && '    ' + line).join('\n');
const marker = /    \/\/ BEGIN post-files\.mjs[\s\S]*?    \/\/ END post-files\.mjs/;
if (!marker.test(html)) throw new Error('Missing editor filename rules.');
const editor = html.replace(marker, () => '    // BEGIN post-files.mjs\n' + rules + '\n    // END post-files.mjs');
const scripts = [...editor.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)];
if (scripts.length !== 1 || !/script-src 'sha256-[^']+'/.test(html)) {
  throw new Error('Expected one inline editor script and a Content Security Policy hash.');
}
const source = scripts[0][1].replace(/\r\n?/g, '\n');
const hash = createHash('sha256').update(source).digest('base64');
const updated = editor.replace(/script-src 'sha256-[^']+'/, "script-src 'sha256-" + hash + "'");
if (updated !== html) {
  if (process.argv.includes('--check')) throw new Error('Run npm run writer:csp after editing the writer script.');
  writeFileSync(file, updated);
}
