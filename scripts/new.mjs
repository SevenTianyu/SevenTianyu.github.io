import { writeFileSync } from 'node:fs';
import { fitStem, postDate, titleStem, validPostDate, validPostName } from '../writer/lib/post-files.mjs';
const categories = ['Essays', 'Books', 'Tech'];

const args = process.argv.slice(2);
const order = Date.now();
const dateOption = args.indexOf('--date');
const date = dateOption < 0 ? postDate(order) : args.splice(dateOption, 2)[1];
const [custom, title, category = 'Essays'] = args.length === 1 ? ['', args[0]] : args;
const slug = custom || fitStem(titleStem(title || ''));
if (!validPostDate(date) || args.includes('--date') || args.length > 3 ||
    !title?.trim() || !validPostName(slug + '.md') || !categories.includes(category)) {
  console.error('npm run new -- "An Afternoon" [--date YYYY-MM-DD]\nFor a custom file name and category, use npm run new -- My_Afternoon "An Afternoon" Essays [--date YYYY-MM-DD]');
  process.exit(1);
}
const path = `content/${slug}.md`;
try {
  writeFileSync(path, `---
title: ${JSON.stringify(title)}
category: ${category}
order: ${order}
date: ${JSON.stringify(date)}
published: false
---

`, { flag: 'wx' });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.error(`${path} already exists. Choose another filename.`);
  process.exit(1);
}
console.log(`Created ${path}. When ready, set published to true and commit the file.`);
