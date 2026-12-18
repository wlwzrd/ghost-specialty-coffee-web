// Pruebas sobre la web ya construida (dist/). Corren con `npm test`, que construye antes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, extname } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;
const archivos = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? archivos(join(dir, e.name)) : [join(dir, e.name)]);
const paginas = archivos(dist).filter(f => extname(f) === '.html');
const leer = f => readFileSync(f, 'utf8');

test('existen la portada y la página 404', () => {
  assert.ok(existsSync(join(dist, 'index.html')));
  assert.ok(existsSync(join(dist, '404.html')));
});

test('todo archivo local enlazado existe', () => {
  const css = archivos(dist).filter(f => extname(f) === '.css');
  const faltan = [];
  for (const f of [...paginas, ...css]) {
    for (const m of leer(f).matchAll(/(?:src|href|poster|data-poster)="(\/[^"#?]*)"|url\(["']?(\/[^"')]+)/g)) {
      const ref = m[1] || m[2];
      // /carta se sirve desde carta.html (regla de amplify-redirects.json).
      if (ref && ref !== '/' && !existsSync(join(dist, ref)) && !existsSync(join(dist, `${ref}.html`))) faltan.push(`${f.replace(dist, '')}: ${ref}`);
    }
  }
  assert.deepEqual(faltan, []);
});

test('no hay scripts ni estilos en línea (la CSP de customHttp.yml los bloquearía)', () => {
  for (const f of paginas) {
    const html = leer(f);
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, `${f}: <script> en línea`);
    assert.doesNotMatch(html, /<style[\s>]/, `${f}: <style> en línea`);
    assert.doesNotMatch(html, /\sstyle="/, `${f}: atributo style`);
    assert.doesNotMatch(html, /\son[a-z]+="/, `${f}: manejador on...= en línea`);
  }
});

test('la portada tiene canónica, descripción y las secciones', () => {
  const html = leer(join(dist, 'index.html'));
  assert.match(html, /<link rel="canonical" href="https:\/\/www\.ghostcoffee\.com\.co\/">/);
  assert.match(html, /<meta name="description" content="[^"]+">/);
  for (const id of ['historia', 'barra', 'cafe', 'reposteria', 'cocina', 'visitanos']) assert.match(html, new RegExp(`id="${id}"`), `falta #${id}`);
});

test('la 404 no se indexa como canónica', () => {
  assert.doesNotMatch(leer(join(dist, '404.html')), /rel="canonical"/);
});

test('el recorrido "Del grano a la taza" tiene sus clips en los dos cortes', () => {
  const html = leer(join(dist, 'index.html'));
  const clips = [...html.matchAll(/data-clip="([a-z]+)"/g)].map(m => m[1]);
  assert.deepEqual(clips, ['siembra', 'cosecha', 'seleccion', 'tueste', 'molida', 'filtrado', 'capuchino', 'adentro', 'afuera']);
  for (const clip of clips) {
    for (const archivo of [`${clip}.mp4`, `${clip}-movil.mp4`, `${clip}-inicio.webp`, `${clip}-fin.webp`]) {
      assert.ok(existsSync(join(dist, 'motion', archivo)), `falta motion/${archivo}`);
    }
  }
});

test('la carta tiene sus categorías y enlaza a QueRestó para pedir', () => {
  const html = leer(join(dist, 'carta.html'));
  for (const id of ['calientes', 'cafe-frio', 'frias', 'postres', 'panaderia']) assert.match(html, new RegExp(`id="${id}"`), `falta #${id}`);
  assert.match(html, /href="https:\/\/queresto\.com\/ghostspecialitycoffee\/"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/www\.ghostcoffee\.com\.co\/carta">/);
});
