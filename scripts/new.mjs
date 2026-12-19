import { writeFileSync } from 'node:fs';
const categories = ['Essays', 'Books', 'Tech'];
const validSlug = slug => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && !['index', 'readme'].includes(slug);

const [slug, title, category = 'Essays'] = process.argv.slice(2);
if (!slug || !validSlug(slug) || !title?.trim() || !categories.includes(category)) {
  console.error('npm run new -- an-afternoon "An Afternoon" Essays\nUse lowercase letters, digits and hyphens in the filename. Choose Essays, Books or Tech.');
  process.exit(1);
}
const path = `content/${slug}.md`;
try {
  writeFileSync(path, `---
title: ${JSON.stringify(title)}
category: ${category}
order: ${Date.now()}
published: false
---

`, { flag: 'wx' });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.error(`${path} already exists. Choose another filename.`);
  process.exit(1);
}
console.log(`Created ${path}. When ready, set published to true and commit the file.`);
