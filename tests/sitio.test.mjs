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

test('la portada tiene canónica, descripción, el recorrido y las tarjetas a las páginas', () => {
  const html = leer(join(dist, 'index.html'));
  assert.match(html, /<link rel="canonical" href="https:\/\/www\.ghostcoffee\.com\.co\/">/);
  assert.match(html, /<meta name="description" content="[^"]+">/);
  assert.match(html, /id="historia"/);
  for (const pagina of ['cafe', 'reposteria', 'cocina', 'visitanos']) assert.match(html, new RegExp(`href="/${pagina}"`), `falta el enlace a /${pagina}`);
});

test('cada página interna existe, tiene su canónica, un solo h1 y la barra y el pie', () => {
  for (const pagina of ['cafe', 'reposteria', 'cocina', 'visitanos', 'carta']) {
    const html = leer(join(dist, `${pagina}.html`));
    assert.match(html, new RegExp(`<link rel="canonical" href="https://www\\.ghostcoffee\\.com\\.co/${pagina}">`), `${pagina}: canónica`);
    assert.equal(html.match(/<h1[\s>]/g)?.length, 1, `${pagina}: debe tener un h1`);
    assert.match(html, /class="mast-barra"/, `${pagina}: barra`);
    assert.match(html, /class="pie"/, `${pagina}: pie`);
    assert.match(html, new RegExp(`href="/${pagina}" aria-current="page"`), `${pagina}: enlace activo`);
  }
});

test('Amplify sirve cada página sin .html y la CSP permite el mapa', () => {
  const reglas = JSON.parse(readFileSync(new URL('../amplify-redirects.json', import.meta.url), 'utf8'));
  for (const pagina of ['cafe', 'reposteria', 'cocina', 'visitanos', 'carta']) {
    assert.ok(reglas.some(r => r.source === `/${pagina}` && r.target === `/${pagina}.html` && r.status === '200'), `falta la regla de /${pagina}`);
  }
  assert.match(leer(join(dist, 'visitanos.html')), /<iframe src="https:\/\/www\.openstreetmap\.org\/export\/embed\.html/);
  assert.match(readFileSync(new URL('../customHttp.yml', import.meta.url), 'utf8'), /frame-src https:\/\/www\.openstreetmap\.org/);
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

test('el formulario de brunch del hotel existe, no se indexa y tiene sus tres pasos', () => {
  const html = leer(join(dist, 'hotel', 'breakfast.html'));
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.doesNotMatch(html, /rel="canonical"/);
  for (const paso of ['activar', 'pedido', 'firma', 'comprobante']) assert.match(html, new RegExp(`data-paso="${paso}"`), `falta el paso ${paso}`);
  for (const opcion of ['Perico', 'Waffle bono', 'Fruta picada']) assert.ok(html.includes(opcion), `falta la opción ${opcion}`);
  assert.match(html, /\$2\.500 COP/);
  assert.match(readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8'), /Disallow: \/hotel\//);
  const reglas = JSON.parse(readFileSync(new URL('../amplify-redirects.json', import.meta.url), 'utf8'));
  assert.ok(reglas.some(r => r.source === '/hotel/breakfast' && r.target === '/hotel/breakfast.html' && r.status === '200'));
  assert.match(readFileSync(new URL('../customHttp.yml', import.meta.url), 'utf8'), /connect-src 'self' https:\/\/\*\.on\.aws/);
});

test('la página del huésped y la hoja de QR existen y no se indexan', () => {
  const reglas = JSON.parse(readFileSync(new URL('../amplify-redirects.json', import.meta.url), 'utf8'));
  for (const pagina of ['brunch', 'qr']) {
    const html = leer(join(dist, 'hotel', `${pagina}.html`));
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/, `${pagina}: noindex`);
    assert.ok(reglas.some(r => r.source === `/hotel/${pagina}` && r.target === `/hotel/${pagina}.html` && r.status === '200'), `falta la regla de /hotel/${pagina}`);
  }
  const huesped = leer(join(dist, 'hotel', 'brunch.html'));
  for (const texto of ['Llevar a la habitación', 'Comer en Ghost', 'Enviar pedido']) assert.ok(huesped.includes(texto), `falta "${texto}"`);
  assert.doesNotMatch(huesped, /data-lienzo/, 'el huésped no firma en su celular');
  assert.match(leer(join(dist, 'hotel', 'breakfast.html')), /data-solicitudes/);
});
