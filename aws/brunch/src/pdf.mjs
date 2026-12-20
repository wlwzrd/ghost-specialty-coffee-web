// Comprobante PDF del brunch: logos, pedido, firma del huésped y sello de registro al pie.
// Helvetica es la fuente estándar del PDF con las mismas medidas que Arial (manual de marca: solo Arial).
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { readFileSync } from 'node:fs';
import { menu, pesos, ENTREGAS } from './pedido.mjs';

const logoGhost = readFileSync(new URL('../assets/ghost-firma.jpg', import.meta.url));
const TINTA = rgb(0.067, 0.067, 0.067);
const GRIS = rgb(0.33, 0.33, 0.33);
const REGLA = rgb(0.85, 0.84, 0.81);
const COBALTO = rgb(0x31 / 255, 0x55 / 255, 0xd9 / 255);
const ANCHO = 612, ALTO = 792, MARGEN = 50; // carta

// Las fuentes estándar solo traen WinAnsi: los emojis se quitan y cualquier otro carácter que no se pueda escribir queda como "?".
const winAnsiExtra = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
export function textoSeguro(t) {
  const sinEmojis = String(t).replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/ {2,}/g, ' ');
  return [...sinEmojis].map(c => (c.codePointAt(0) <= 0xff && c.codePointAt(0) >= 0x20) || c === '\n' || winAnsiExtra.has(c) ? c : '?').join('');
}

function partir(texto, fuente, tam, ancho) {
  const lineas = [];
  for (const parrafo of textoSeguro(texto).split('\n')) {
    let actual = '';
    for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (fuente.widthOfTextAtSize(prueba, tam) <= ancho) { actual = prueba; continue; }
      if (actual) lineas.push(actual);
      actual = palabra;
      while (fuente.widthOfTextAtSize(actual, tam) > ancho) { // palabra más larga que la línea
        let corte = actual.length - 1;
        while (corte > 1 && fuente.widthOfTextAtSize(actual.slice(0, corte), tam) > ancho) corte--;
        lineas.push(actual.slice(0, corte));
        actual = actual.slice(corte);
      }
    }
    lineas.push(actual);
  }
  return lineas;
}

export async function crearPdf({ folio, pedido, sello }) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Comprobante de brunch ${folio}`);
  doc.setAuthor('Ghost Specialty Coffee');
  doc.setSubject(`${menu.hotel} · habitación ${pedido.habitacion}`);
  doc.setCreationDate(new Date(sello.registrado));
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedJpg(logoGhost);
  const firma = await doc.embedPng(pedido.firma);

  let pagina, y;
  const nueva = () => { pagina = doc.addPage([ANCHO, ALTO]); y = ALTO - MARGEN; };
  const espacio = alto => { if (y - alto < MARGEN + 70) nueva(); };
  const texto = (t, { x = MARGEN, tam = 10, fuente = normal, color = TINTA, ancho = ANCHO - 2 * MARGEN, interlinea = 1.35 } = {}) => {
    for (const linea of partir(t, fuente, tam, ancho)) {
      espacio(tam * interlinea);
      pagina.drawText(linea, { x, y: y - tam, size: tam, font: fuente, color });
      y -= tam * interlinea;
    }
  };
  const regla = () => { pagina.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: 0.7, color: REGLA }); };
  const campo = (etiqueta, valor, x, ancho) => {
    pagina.drawText(etiqueta.toUpperCase(), { x, y: y - 8, size: 7, font: negrita, color: GRIS });
    pagina.drawText(textoSeguro(valor || '-'), { x, y: y - 22, size: 11, font: negrita, color: TINTA, maxWidth: ancho });
  };

  nueva();
  // Encabezado: logo de Ghost (módulo completo, sin alterar) y nombre del hotel.
  const lado = 64;
  pagina.drawImage(logo, { x: MARGEN, y: y - lado, width: lado, height: lado });
  pagina.drawText(textoSeguro(menu.hotel), { x: ANCHO - MARGEN - negrita.widthOfTextAtSize(menu.hotel, 14), y: y - 28, size: 14, font: negrita, color: TINTA });
  pagina.drawText(menu.ciudad, { x: ANCHO - MARGEN - normal.widthOfTextAtSize(menu.ciudad, 9), y: y - 42, size: 9, font: normal, color: GRIS });
  y -= lado + 22;
  pagina.drawText('Comprobante de brunch', { x: MARGEN, y: y - 20, size: 20, font: negrita, color: TINTA });
  const fol = `Folio ${folio}`;
  pagina.drawText(fol, { x: ANCHO - MARGEN - negrita.widthOfTextAtSize(fol, 12), y: y - 18, size: 12, font: negrita, color: COBALTO });
  y -= 30;
  texto(`Preparado y servido por Ghost Specialty Coffee · ${sello.texto}`, { tam: 9, color: GRIS });
  y -= 10; regla(); y -= 10;

  const col = (ANCHO - 2 * MARGEN) / 4;
  campo('Responsable', pedido.nombre, MARGEN, col * 2 - 10);
  campo('Habitación', pedido.habitacion, MARGEN + col * 2, col - 10);
  campo('Personas', String(pedido.personas.length), MARGEN + col * 3, col - 10);
  y -= 34;
  if (pedido.mesa || pedido.entrega) {
    if (pedido.entrega) campo('Entrega', ENTREGAS[pedido.entrega], MARGEN, col * 2 - 10);
    if (pedido.mesa) campo('Mesa', pedido.mesa, pedido.entrega ? MARGEN + col * 2 : MARGEN, col * 2);
    y -= 34;
  }
  regla(); y -= 16;

  // Tabla de selecciones por persona.
  const xs = [MARGEN, MARGEN + 70, MARGEN + 70 + 140, MARGEN + 70 + 140 + 160];
  const encabezado = () => {
    ['Persona', ...menu.categorias.map(c => c.nombre)].forEach((t, i) => pagina.drawText(t.toUpperCase(), { x: xs[i], y: y - 8, size: 7, font: negrita, color: GRIS }));
    y -= 18;
  };
  encabezado();
  pedido.personas.forEach((p, i) => {
    if (y - 18 < MARGEN + 70) { nueva(); encabezado(); }
    pagina.drawText(String(i + 1), { x: xs[0], y: y - 10, size: 10, font: negrita, color: TINTA });
    menu.categorias.forEach((c, j) => pagina.drawText(textoSeguro(p[c.id]), { x: xs[j + 1], y: y - 10, size: 10, font: normal, color: TINTA }));
    y -= 18;
  });
  y -= 2;
  texto(menu.incluye, { tam: 9, color: GRIS });
  y -= 8;

  for (const [etiqueta, valor] of [['Adiciones', pedido.adiciones], ['Observaciones y solicitudes especiales', pedido.observaciones]]) {
    if (!valor) continue;
    espacio(40);
    pagina.drawText(etiqueta.toUpperCase(), { x: MARGEN, y: y - 8, size: 7, font: negrita, color: GRIS });
    y -= 14;
    texto(valor, { tam: 10 });
    y -= 8;
  }

  espacio(30); regla(); y -= 8;
  pagina.drawText(menu.tarifaTexto, { x: MARGEN, y: y - 12, size: 11, font: negrita, color: TINTA });
  const valor = pesos(menu.tarifaPedido);
  pagina.drawText(valor, { x: ANCHO - MARGEN - negrita.widthOfTextAtSize(valor, 11), y: y - 12, size: 11, font: negrita, color: TINTA });
  y -= 26;
  texto(`El huésped confirmó la solicitud y autorizó el tratamiento de datos: "${menu.tratamientoDatos}"`, { tam: 8, color: GRIS });
  y -= 10;

  // Firma.
  const ancho = 240, alto = Math.min(110, ancho * firma.height / firma.width);
  espacio(alto + 40);
  pagina.drawImage(firma, { x: MARGEN, y: y - alto, width: ancho, height: alto });
  y -= alto + 4;
  pagina.drawLine({ start: { x: MARGEN, y }, end: { x: MARGEN + ancho, y }, thickness: 0.8, color: TINTA });
  y -= 4;
  texto(`Firma del huésped · ${pedido.nombre}`, { tam: 9 });

  // Sello de registro al pie de cada página.
  const lineas = [
    `Registro electrónico ${folio} · ${sello.registrado} (UTC) · ${sello.texto} (Cali)`,
    `IP ${sello.ip} · Dispositivo: ${sello.dispositivo} · Ubicación: ${sello.ubicacion}`,
    `Navegador: ${sello.navegador}`,
    `Huella SHA-256: ${sello.huella}`,
  ];
  const paginas = doc.getPages();
  paginas.forEach((p, i) => {
    p.drawLine({ start: { x: MARGEN, y: MARGEN + 52 }, end: { x: ANCHO - MARGEN, y: MARGEN + 52 }, thickness: 0.5, color: REGLA });
    lineas.forEach((l, j) => p.drawText(textoSeguro(l).slice(0, 140), { x: MARGEN, y: MARGEN + 40 - j * 10, size: 6.5, font: normal, color: GRIS }));
    const num = `Página ${i + 1} de ${paginas.length}`;
    p.drawText(num, { x: ANCHO - MARGEN - normal.widthOfTextAtSize(num, 6.5), y: MARGEN - 2, size: 6.5, font: normal, color: GRIS });
  });
  return Buffer.from(await doc.save());
}
