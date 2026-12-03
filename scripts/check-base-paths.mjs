// Scans a built site for root-absolute references that skip the base path (they would 404 on GitHub Pages).
// Usage: BQ_BASE=/Bug-Quest BQ_OUT_DIR=<dir> npm run build && node scripts/check-base-paths.mjs <dir> /Bug-Quest
import fs from 'node:fs';
import path from 'node:path';

const [root, base = ''] = process.argv.slice(2);
if (!root) {
  console.error('usage: node scripts/check-base-paths.mjs <built dir> [base, e.g. /Bug-Quest]');
  process.exit(2);
}
const patterns = [
  /(?:href|src|action|poster)=["'](\/[^"'/][^"']*|\/)["']/g,
  /url\(\s*["']?(\/[^/"')][^"')]*)/g,
  /["'`](\/(?:fx|rooms|_astro|favicon)[^"'`]*)["'`]/g,
  /(?:fetch|import)\(\s*["'`](\/[^/"'`][^"'`]*)/g,
];
const found = new Set();
let files = 0;
const scan = (file) => {
  files++;
  const text = fs.readFileSync(file, 'utf8');
  for (const re of patterns)
    for (const m of text.matchAll(re))
      if (!m[1].startsWith(base + '/') && m[1] !== base) found.add(`${path.relative(root, file)}  ${m[1].slice(0, 80)}`);
};
const walk = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (/\.(html|js|css)$/.test(name)) scan(p);
  }
};
walk(root);
console.log(`${files} files scanned, ${found.size} root-absolute references outside "${base}/"`);
for (const f of found) console.log('  ' + f);
process.exit(found.size ? 1 : 0);
