// Generate a static editor from the same checked-in file as GitHub Pages.
import { copyFileSync, mkdirSync } from 'node:fs';
const here = new URL('./', import.meta.url);
mkdirSync(new URL('public/', here), { recursive: true });
// Both supported writer paths must use the same checked HTML and CSP hash.
for (const name of ['index.html', 'write.html']) {
  copyFileSync(new URL('../write.html', here), new URL('public/' + name, here));
}
