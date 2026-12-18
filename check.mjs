// Comprueba que todo archivo local enlazado desde las páginas exista. Sin dependencias: `node check.mjs`.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
const pages = readdirSync('public').filter(f => f.endsWith('.html'));
const css = readFileSync('public/cafe-assets/cafe.css', 'utf8');
let missing = 0;
for (const [name, text] of [...pages.map(p => [p, readFileSync(`public/${p}`, 'utf8')]), ['cafe.css', css]]) {
  for (const m of text.matchAll(/(?:src|href|poster)="(\/[^"#?]*)"|url\(["']?(\/[^"')]+)/g)) {
    const ref = m[1] || m[2];
    if (!ref || ref === '/') continue;
    if (!existsSync(`public${ref}`)) { console.error(`${name}: falta ${ref}`); missing++; }
  }
}
if (missing) process.exit(1);
console.log(`OK: ${pages.length} páginas, todos los archivos enlazados existen.`);
