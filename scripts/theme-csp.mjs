import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

// Allow only the two exact inline scripts embedded by the article layout.
const hashes = ['theme', 'views'].map(name => {
  const script = readFileSync(new URL('../_includes/' + name + '.js', import.meta.url), 'utf8');
  const hash = createHash('sha256').update(script.replace(/\r\n?/g, '\n')).digest('base64');
  return "'sha256-" + hash + "'";
});
const file = new URL('../_layouts/default.html', import.meta.url);
const layout = readFileSync(file, 'utf8');
const rule = /script-src(?: 'sha256-[^']+')+;/;
if (!rule.test(layout)) throw new Error('Missing article theme script policy.');
const updated = layout.replace(rule, 'script-src ' + hashes.join(' ') + ';');
if (layout !== updated) {
  if (process.argv.includes('--check')) throw new Error('Run npm run theme:csp after changing the theme or views script.');
  writeFileSync(file, updated);
}
