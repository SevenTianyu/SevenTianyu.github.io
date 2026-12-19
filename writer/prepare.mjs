// Generate a static editor from the same checked-in file as GitHub Pages.
import { copyFileSync, mkdirSync } from 'node:fs';
const here = new URL('./', import.meta.url);
mkdirSync(new URL('public/', here), { recursive: true });
copyFileSync(new URL('../write.html', here), new URL('public/index.html', here));
