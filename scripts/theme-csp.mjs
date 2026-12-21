import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

// Article pages allow only the exact theme script embedded by the layout.
const script = readFileSync(new URL('../_includes/theme.js', import.meta.url), 'utf8');
const hash = createHash('sha256').update(script.replace(/\r\n?/g, '\n')).digest('base64');
const file = new URL('../_layouts/default.html', import.meta.url);
const layout = readFileSync(file, 'utf8');
const rule = /script-src 'sha256-[^']+';/;
if (!rule.test(layout)) throw new Error('Missing article theme script policy.');
const updated = layout.replace(rule, "script-src 'sha256-" + hash + "';");
if (layout !== updated) {
  if (process.argv.includes('--check')) throw new Error('Run npm run theme:csp after changing the theme script.');
  writeFileSync(file, updated);
}
