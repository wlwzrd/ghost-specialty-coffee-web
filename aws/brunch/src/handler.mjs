// Servidor del brunch (AWS Lambda con Function URL).
//   POST /activar  → comprueba la clave de un dispositivo de la barra.
//   POST /pedidos  → valida el pedido, le da folio, arma el PDF con firma y sello, lo guarda y lo envía por correo.
// Las dependencias (DynamoDB, S3, SES y la hora) llegan desde index.mjs; así las pruebas usan versiones falsas.
import { createHash, timingSafeEqual } from 'node:crypto';
import { validarPedido, huella, horaCali, enHorario, ErrorPedido, menu, pesos } from './pedido.mjs';
import { crearPdf } from './pdf.mjs';
import { crearMime, listaCorreos } from './correo.mjs';

const LIMITE_HABITACION_HORA = 4;
const LIMITE_DISPOSITIVO_HORA = 40;
const LIMITE_CLAVE_FALLIDA_HORA = 10;

// DEVICE_KEYS = "Barra Ghost:clave-larga,Tablet 2:otra-clave". Cada clave debe tener 24 caracteres o más.
export function leerDispositivos(texto) {
  return String(texto || '').split(',').map(s => s.trim()).filter(Boolean).map(par => {
    const i = par.lastIndexOf(':');
    const nombre = par.slice(0, i).trim(), clave = par.slice(i + 1).trim();
    if (i < 1 || clave.length < 24) throw new Error('DEVICE_KEYS mal configurado: usa "Nombre:clave" con claves de 24 caracteres o más.');
    return { nombre, huella: createHash('sha256').update(clave).digest() };
  });
}

function dispositivoDe(cabeceras, dispositivos) {
  const m = /^Bearer (.+)$/.exec(cabeceras.authorization || '');
  if (!m) return null;
  const h = createHash('sha256').update(m[1]).digest();
  return dispositivos.find(d => timingSafeEqual(d.huella, h)) || null;
}

const respuesta = (estado, cuerpo) => ({ statusCode: estado, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, body: JSON.stringify(cuerpo) });

export function crearHandler({ config, datos, archivos, correo, ahora = () => new Date(), registro = console }) {
  const dispositivos = leerDispositivos(config.DEVICE_KEYS);
  const destinatarios = listaCorreos(config.MAIL_TO);
  const prefijo = config.STAGE === 'prod' ? 'GH' : 'PRUEBA';

  async function limite(clave, max, fecha) {
    const hora = Math.floor(fecha.getTime() / 3_600_000);
    return datos.contar(`limite#${clave}#${hora}`, max, Math.floor(fecha.getTime() / 1000) + 7200);
  }

  async function pedir(evento, cabeceras, dispositivo) {
    const fecha = ahora();
    if (!enHorario(fecha)) throw new ErrorPedido(`El brunch se pide de ${menu.horario.desde}:00 a ${menu.horario.hasta}:00 (hora de Cali).`, 409);
    let entrada;
    try { entrada = JSON.parse(evento.isBase64Encoded ? Buffer.from(evento.body || '', 'base64').toString('utf8') : evento.body || ''); }
    catch { throw new ErrorPedido('El pedido llegó dañado. Inténtalo de nuevo.'); }
    const pedido = validarPedido(entrada);
    if (!await limite(`disp#${dispositivo.nombre}`, LIMITE_DISPOSITIVO_HORA, fecha)) throw new ErrorPedido('Demasiados pedidos desde este dispositivo en la última hora.', 429);
    if (!await limite(`hab#${pedido.habitacion}`, LIMITE_HABITACION_HORA, fecha)) throw new ErrorPedido(`La habitación ${pedido.habitacion} ya hizo ${LIMITE_HABITACION_HORA} pedidos en esta hora. Si es correcto, espera un momento o avisa al hotel.`, 429);

    const numero = await datos.siguienteFolio();
    const folio = `${prefijo}-${String(numero).padStart(6, '0')}`;
    const cali = horaCali(fecha);
    const sello = {
      folio,
      registrado: fecha.toISOString(),
      texto: cali.texto,
      ip: evento.requestContext?.http?.sourceIp || 'desconocida',
      navegador: String(cabeceras['user-agent'] || 'desconocido').slice(0, 200),
      dispositivo: dispositivo.nombre,
      ubicacion: pedido.gps
        ? `${pedido.gps.lat}, ${pedido.gps.lon}${pedido.gps.precision ? ` (±${pedido.gps.precision} m)` : ''} · dispositivo registrado en Ghost, ${menu.hotel}`
        : `dispositivo registrado en Ghost, ${menu.hotel} (sin GPS)`,
    };
    sello.huella = huella(pedido, sello);
    const pdf = await crearPdf({ folio, pedido, sello });
    const clavePdf = `pedidos/${cali.fecha}/${folio}.pdf`;
    await archivos.guardar(clavePdf, pdf, { folio, habitacion: pedido.habitacion });
    const huellaPdf = createHash('sha256').update(pdf).digest('hex');
    const { firma, ...resto } = pedido;
    await datos.guardarPedido({
      pk: `pedido#${folio}`, folio, fechaCali: cali.fecha, horaCali: cali.hora, ...resto,
      personas: resto.personas, tarifa: menu.tarifaPedido, sello, huellaPdf, pdf: clavePdf, correo: 'pendiente',
    });

    let estadoCorreo = 'enviado';
    try {
      await correo.enviar(crearMime({
        de: config.MAIL_FROM,
        para: destinatarios,
        titulo: `Brunch · Habitación ${pedido.habitacion} · ${folio}`,
        cuerpo: [
          `Nuevo brunch registrado en Ghost Specialty Coffee (${menu.hotel}).`,
          '',
          `Folio: ${folio}`,
          `Fecha: ${cali.texto}`,
          `Responsable: ${pedido.nombre}`,
          `Habitación: ${pedido.habitacion}${pedido.mesa ? ` · Mesa ${pedido.mesa}` : ''}`,
          `Personas: ${pedido.personas.length}`,
          `${menu.tarifaTexto}: ${pesos(menu.tarifaPedido)}`,
          '',
          'El comprobante firmado va adjunto en PDF.',
          `Huella SHA-256 del registro: ${sello.huella}`,
        ].join('\n'),
        adjunto: pdf,
        nombreAdjunto: `brunch-${folio}-hab-${pedido.habitacion}.pdf`,
      }));
    } catch (e) {
      estadoCorreo = 'error';
      registro.error('No se pudo enviar el correo', folio, e);
    }
    await datos.marcarCorreo(`pedido#${folio}`, estadoCorreo).catch(e => registro.error('No se pudo marcar el correo', folio, e));
    return respuesta(201, { folio, sello, correo: estadoCorreo, pdf: pdf.toString('base64') });
  }

  return async function handler(evento) {
    const metodo = evento.requestContext?.http?.method;
    const ruta = evento.rawPath || '/';
    const cabeceras = Object.fromEntries(Object.entries(evento.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    try {
      if (metodo !== 'POST' || !['/activar', '/pedidos'].includes(ruta)) return respuesta(404, { error: 'No existe.' });
      const fecha = ahora();
      const ip = evento.requestContext?.http?.sourceIp || 'desconocida';
      const dispositivo = dispositivoDe(cabeceras, dispositivos);
      if (!dispositivo) {
        // Las claves son largas y al azar; el límite solo evita que alguien martille el servidor.
        if (!await limite(`clave#${ip}`, LIMITE_CLAVE_FALLIDA_HORA, fecha)) return respuesta(429, { error: 'Demasiados intentos con clave incorrecta. Espera una hora.' });
        return respuesta(401, { error: 'Este dispositivo no está activado o la clave no es correcta.' });
      }
      if (ruta === '/activar') return respuesta(200, { dispositivo: dispositivo.nombre });
      return await pedir(evento, cabeceras, dispositivo);
    } catch (e) {
      if (e instanceof ErrorPedido) return respuesta(e.estado, { error: e.message });
      registro.error('Error del servidor', e);
      return respuesta(500, { error: 'No se pudo registrar el pedido. Inténtalo de nuevo o llénalo en papel.' });
    }
  };
}
