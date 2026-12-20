// Pruebas del servidor del brunch con dependencias falsas (sin AWS). Corren con `npm test` en aws/brunch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
import { crearHandler, leerDispositivos } from '../src/handler.mjs';
import { validarPedido, validarSolicitud, enHorario, horaCali, codigoHabitacion } from '../src/pedido.mjs';
import { textoSeguro } from '../src/pdf.mjs';

// PNG real pequeño (rayas) para la firma.
function png(w = 120, h = 40) {
  const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const trozo = (tipo, datos) => { const t = Buffer.from(tipo); const l = Buffer.alloc(4); l.writeUInt32BE(datos.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, datos]))); return Buffer.concat([l, t, datos, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const filas = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * (w * 4 + 1) + 1 + x * 4; filas[i + 3] = (x + y) % 7 === 0 ? 255 : 0; }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), trozo('IHDR', ihdr), trozo('IDAT', deflateSync(filas)), trozo('IEND', Buffer.alloc(0))]);
}
const firma = 'data:image/png;base64,' + png().toString('base64');
const CLAVE = 'clave-de-prueba-larga-1234567890';
const SECRETO = 'secreto-de-habitaciones-de-prueba-0123456789';
const MANANA = new Date('2026-12-20T14:30:00Z'); // 9:30 a. m. en Cali

const pedidoBase = () => ({
  nombre: 'Ana Pérez', habitacion: '305', mesa: '4',
  personas: [{ huevos: 'Perico', carbohidrato: 'Arepa', bebida: 'Café' }, { huevos: 'Omelet', carbohidrato: 'Waffle bono', bebida: 'Fruta picada' }],
  adiciones: 'Extra queso', observaciones: 'Sin sal 🙂', acepta: true, firma, gps: { lat: 3.44971234, lon: -76.5427, precision: 18 },
});

function montar({ ahora: inicio = MANANA, falloCorreo = false } = {}) {
  let ahora = inicio;
  const tabla = new Map(); const pdfs = new Map(); const correos = [];
  let folio = 0;
  const datos = {
    siguienteFolio: async () => ++folio,
    contar: async (pk, max) => { const n = tabla.get(pk) || 0; if (n >= max) return false; tabla.set(pk, n + 1); return true; },
    guardarPedido: async item => tabla.set(item.pk, item),
    marcarCorreo: async (pk, estado) => { tabla.get(pk).correo = estado; },
    abrirHabitacion: async (hab, id, vence, ahoraSeg) => {
      const c = tabla.get(`abierta#${hab}`);
      if (c && c.vence >= ahoraSeg) return false;
      tabla.set(`abierta#${hab}`, { solicitud: id, vence }); return true;
    },
    liberarHabitacion: async (hab, id) => { if (tabla.get(`abierta#${hab}`)?.solicitud === id) tabla.delete(`abierta#${hab}`); },
    guardarSolicitud: async item => tabla.set(item.pk, structuredClone(item)),
    leerSolicitud: async pk => structuredClone(tabla.get(pk) ?? null),
    listarAbiertas: async () => [...tabla.values()].filter(i => i.cola === 'abiertas').map(i => structuredClone(i)),
    marcarSolicitud: async (pk, estado) => { tabla.get(pk).estado = estado; },
    cerrarSolicitud: async (pk, estado, extra) => { const i = tabla.get(pk); if (!i.cola) throw new Error('ya cerrada'); Object.assign(i, { estado, ...extra }); delete i.cola; },
  };
  const handler = crearHandler({
    config: { STAGE: 'dev', ROOM_SECRET: SECRETO, DEVICE_KEYS: `Barra Ghost:${CLAVE}`, MAIL_FROM: 'brunch@ghostcoffee.com.co', MAIL_TO: 'a@example.com, b@example.com' },
    datos, archivos: { guardar: async (k, b) => pdfs.set(k, b) },
    correo: { enviar: async raw => { if (falloCorreo) throw new Error('SES caído'); correos.push(raw.toString()); } },
    ahora: () => ahora, registro: { error() {} },
  });
  const llamar = (ruta, cuerpo, clave = CLAVE) => handler({
    rawPath: ruta, requestContext: { http: { method: 'POST', sourceIp: '181.50.1.2' } },
    headers: { Authorization: clave ? `Bearer ${clave}` : undefined, 'User-Agent': 'Tablet de prueba' }, body: JSON.stringify(cuerpo ?? {}),
  }).then(r => ({ ...r, json: JSON.parse(r.body) }));
  return { llamar, tabla, pdfs, correos, avanzar: minutos => { ahora = new Date(ahora.getTime() + minutos * 60_000); } };
}

test('activar acepta la clave correcta y rechaza la incorrecta', async () => {
  const { llamar } = montar();
  assert.equal((await llamar('/activar')).json.dispositivo, 'Barra Ghost');
  assert.equal((await llamar('/activar', {}, 'otra-clave')).statusCode, 401);
  assert.equal((await llamar('/activar', {}, null)).statusCode, 401);
});

test('un pedido válido queda con folio, PDF guardado, registro y correo con adjunto', async () => {
  const { llamar, tabla, pdfs, correos } = montar();
  const r = await llamar('/pedidos', pedidoBase());
  assert.equal(r.statusCode, 201, r.body);
  assert.equal(r.json.folio, 'PRUEBA-000001');
  assert.equal(r.json.correo, 'enviado');
  assert.match(r.json.sello.huella, /^[0-9a-f]{64}$/);
  assert.equal(r.json.sello.ip, '181.50.1.2');
  assert.match(r.json.sello.ubicacion, /^3\.44971, -76\.5427/);
  const pdf = Buffer.from(r.json.pdf, 'base64');
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdfs.has('pedidos/2026-12-20/PRUEBA-000001.pdf'));
  const doc = await PDFDocument.load(pdf);
  assert.equal(doc.getPageCount(), 1);
  const item = tabla.get('pedido#PRUEBA-000001');
  assert.equal(item.correo, 'enviado');
  assert.equal(item.habitacion, '305');
  assert.equal(item.tarifa, 2500);
  assert.equal(item.firma, undefined, 'la firma va en el PDF, no en la tabla');
  assert.equal(correos.length, 1);
  assert.match(correos[0], /To: a@example\.com, b@example\.com/);
  assert.match(correos[0], /Content-Type: application\/pdf; name="brunch-PRUEBA-000001-hab-305\.pdf"/);
});

test('si SES falla, el pedido queda guardado y avisa que el correo está pendiente', async () => {
  const { llamar, tabla } = montar({ falloCorreo: true });
  const r = await llamar('/pedidos', pedidoBase());
  assert.equal(r.statusCode, 201);
  assert.equal(r.json.correo, 'error');
  assert.equal(tabla.get('pedido#PRUEBA-000001').correo, 'error');
});

test('fuera del horario del brunch no se aceptan pedidos', async () => {
  const { llamar } = montar({ ahora: new Date('2026-12-20T19:30:00Z') }); // 2:30 p. m. en Cali
  assert.equal((await llamar('/pedidos', pedidoBase())).statusCode, 409);
  assert.equal(enHorario(new Date('2026-12-20T11:00:00Z')), true); // 6:00 a. m.
  assert.equal(enHorario(new Date('2026-12-20T10:59:00Z')), false); // 5:59 a. m.
  assert.equal(horaCali(MANANA).fecha, '2026-12-20');
});

test('sin clave no se puede pedir', async () => {
  const { llamar } = montar();
  assert.equal((await llamar('/pedidos', pedidoBase(), null)).statusCode, 401);
});

test('una habitación no puede hacer más de 4 pedidos en la misma hora', async () => {
  const { llamar } = montar();
  for (let i = 0; i < 4; i++) assert.equal((await llamar('/pedidos', pedidoBase())).statusCode, 201);
  assert.equal((await llamar('/pedidos', pedidoBase())).statusCode, 429);
  assert.equal((await llamar('/pedidos', { ...pedidoBase(), habitacion: '306' })).statusCode, 201);
});

test('la validación rechaza datos incompletos o inventados', () => {
  const mal = cambio => assert.throws(() => validarPedido({ ...pedidoBase(), ...cambio }));
  mal({ nombre: ' ' });
  mal({ habitacion: '205' });
  mal({ habitacion: '1011' });
  mal({ personas: [] });
  mal({ personas: [{ huevos: 'Pochados', carbohidrato: 'Arepa', bebida: 'Café' }] });
  mal({ personas: [{ huevos: 'Perico', carbohidrato: 'Arepa' }] });
  mal({ acepta: false });
  mal({ firma: 'data:image/png;base64,AAAA' });
  mal({ firma: 'data:image/jpeg;base64,' + png().toString('base64') });
  mal({ observaciones: 'x'.repeat(2001) });
  const ok = validarPedido({ ...pedidoBase(), nombre: '  Ana\u0000  Pérez ', gps: { lat: 'x' } });
  assert.equal(ok.nombre, 'Ana Pérez');
  assert.equal(ok.gps, null);
});

test('el PDF no se rompe con emojis ni textos largos y pasa de página', async () => {
  assert.equal(textoSeguro('Sin sal 🙂 ñandú 漢'), 'Sin sal ñandú ?');
  const { llamar } = montar();
  const largo = { ...pedidoBase(), personas: Array.from({ length: 20 }, () => ({ huevos: 'Con tocineta', carbohidrato: 'Croissant de chocolate', bebida: 'Jugo natural' })), observaciones: 'Palabra '.repeat(240), adiciones: 'x'.repeat(900) };
  const r = await llamar('/pedidos', largo);
  assert.equal(r.statusCode, 201, r.body);
  assert.ok((await PDFDocument.load(Buffer.from(r.json.pdf, 'base64'))).getPageCount() >= 2);
});

test('DEVICE_KEYS exige claves largas', () => {
  assert.throws(() => leerDispositivos('Barra:corta'));
  assert.equal(leerDispositivos(`Barra: ${CLAVE} , Tablet 2:${CLAVE}x`).length, 2);
});

const solicitudBase = (hab = '305') => ({
  h: hab, c: codigoHabitacion(SECRETO, hab), nombre: 'Luis Gómez', entrega: 'habitacion',
  personas: [{ huevos: 'Fritos', carbohidrato: 'Croissant de mantequilla', bebida: 'Cacao' }], adiciones: '', observaciones: 'Piso 3, al fondo',
});

test('el huésped pide desde la habitación con el código de su QR, sin clave ni firma', async () => {
  const { llamar } = montar();
  const r = await llamar('/solicitudes', solicitudBase(), null);
  assert.equal(r.statusCode, 201, r.body);
  assert.equal(r.json.estado, 'pendiente');
  assert.equal(r.json.habitacion, '305');
  assert.equal(r.json.ip, undefined, 'no devuelve la IP');
  const estado = await llamar('/solicitudes/estado', { h: '305', c: codigoHabitacion(SECRETO, '305'), id: r.json.id }, null);
  assert.equal(estado.json.estado, 'pendiente');
  // Con el código de otra habitación no puede ver ni pedir.
  assert.equal((await llamar('/solicitudes/estado', { h: '306', c: codigoHabitacion(SECRETO, '306'), id: r.json.id }, null)).statusCode, 404);
  assert.equal((await llamar('/solicitudes', { ...solicitudBase(), c: codigoHabitacion(SECRETO, '306') }, null)).statusCode, 403);
  assert.equal((await llamar('/solicitudes', { ...solicitudBase(), c: undefined }, null)).statusCode, 403);
});

test('una habitación solo tiene una solicitud abierta a la vez', async () => {
  const { llamar } = montar();
  const primera = await llamar('/solicitudes', solicitudBase(), null);
  assert.equal(primera.statusCode, 201);
  assert.equal((await llamar('/solicitudes', solicitudBase(), null)).statusCode, 409);
  assert.equal((await llamar('/solicitudes', solicitudBase('306'), null)).statusCode, 201);
  // Al anularla, la habitación puede pedir otra.
  assert.equal((await llamar('/barra/solicitud', { id: primera.json.id, accion: 'anular' })).statusCode, 200);
  assert.equal((await llamar('/solicitudes', solicitudBase(), null)).statusCode, 201);
});

test('la barra ve las abiertas, entrega y firma: la solicitud queda cerrada con el folio', async () => {
  const { llamar, tabla } = montar();
  const s = (await llamar('/solicitudes', solicitudBase(), null)).json;
  assert.equal((await llamar('/barra/solicitudes', {}, null)).statusCode, 401, 'la lista exige clave');
  let lista = (await llamar('/barra/solicitudes')).json.solicitudes;
  assert.deepEqual(lista.map(x => x.id), [s.id]);
  assert.equal(lista[0].entregaTexto, 'Llevar a la habitación');
  assert.equal((await llamar('/barra/solicitud', { id: s.id, accion: 'preparar' })).json.estado, 'preparando');
  const r = await llamar('/pedidos', { ...pedidoBase(), nombre: s.nombre, habitacion: '305', personas: s.personas, entrega: s.entrega, solicitud: s.id });
  assert.equal(r.statusCode, 201, r.body);
  assert.equal(tabla.get(`solicitud#${s.id}`).estado, 'entregada');
  assert.equal(tabla.get(`solicitud#${s.id}`).folio, r.json.folio);
  assert.equal(tabla.get(`pedido#${r.json.folio}`).solicitud, s.id);
  assert.equal(tabla.get(`pedido#${r.json.folio}`).entrega, 'habitacion');
  lista = (await llamar('/barra/solicitudes')).json.solicitudes;
  assert.equal(lista.length, 0);
  // No se puede firmar dos veces la misma solicitud.
  assert.equal((await llamar('/pedidos', { ...pedidoBase(), solicitud: s.id })).statusCode, 409);
  assert.equal((await llamar('/solicitudes', solicitudBase(), null)).statusCode, 201, 'la habitación quedó libre');
});

test('las solicitudes no entregadas caducan a las 3 horas', async () => {
  const { llamar, avanzar, tabla } = montar({ ahora: new Date('2026-12-20T11:30:00Z') }); // 6:30 a. m.
  const s = (await llamar('/solicitudes', solicitudBase(), null)).json;
  avanzar(181);
  assert.equal((await llamar('/barra/solicitudes')).json.solicitudes.length, 0);
  assert.equal(tabla.get(`solicitud#${s.id}`).estado, 'caducada');
  assert.equal((await llamar('/solicitudes', solicitudBase(), null)).statusCode, 201);
});

test('fuera de horario el huésped no puede pedir', async () => {
  const { llamar } = montar({ ahora: new Date('2026-12-20T20:00:00Z') });
  assert.equal((await llamar('/solicitudes', solicitudBase(), null)).statusCode, 409);
});

test('la solicitud exige dónde se entrega y no acepta opciones inventadas', () => {
  assert.throws(() => validarSolicitud({ ...solicitudBase(), entrega: '' }));
  assert.throws(() => validarSolicitud({ ...solicitudBase(), entrega: 'toString' }));
  assert.throws(() => validarSolicitud({ ...solicitudBase(), personas: [{ huevos: 'x', carbohidrato: 'Arepa', bebida: 'Café' }] }));
});

test('la barra obtiene los códigos de los QR de las habitaciones', async () => {
  const { llamar } = montar();
  const r = await llamar('/barra/codigos', { habitaciones: ['305', '306', '305'] });
  assert.deepEqual(r.json.codigos.map(c => c.habitacion), ['305', '306']);
  assert.equal(r.json.codigos[0].codigo, codigoHabitacion(SECRETO, '305'));
  assert.equal((await llamar('/barra/codigos', { habitaciones: ['205'] })).statusCode, 400);
  assert.equal((await llamar('/barra/codigos', { habitaciones: ['305'] }, null)).statusCode, 401);
});

test('una solicitud hecha antes del cierre se puede firmar después de las 14:00', async () => {
  const { llamar, avanzar } = montar({ ahora: new Date('2026-12-20T18:50:00Z') }); // 1:50 p. m.
  const s = (await llamar('/solicitudes', solicitudBase(), null)).json;
  avanzar(30); // 2:20 p. m.
  assert.equal((await llamar('/pedidos', { ...pedidoBase(), habitacion: '305', solicitud: s.id })).statusCode, 201);
  assert.equal((await llamar('/pedidos', pedidoBase())).statusCode, 409, 'sin solicitud, fuera de horario no');
});
