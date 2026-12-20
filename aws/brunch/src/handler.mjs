// Servidor del brunch (AWS Lambda con Function URL).
// Del huésped (con el código del QR de su habitación, sin clave):
//   POST /solicitudes         → el huésped pide desde su celular. Queda pendiente hasta que la barra entregue y él firme.
//   POST /solicitudes/estado  → el huésped consulta cómo va su solicitud.
// De la barra (con la clave del dispositivo):
//   POST /activar             → comprueba la clave.
//   POST /barra/solicitudes   → solicitudes abiertas (las vencidas se cierran solas).
//   POST /barra/solicitud     → marcar "preparando" o anular una solicitud.
//   POST /barra/codigos       → códigos de los QR de las habitaciones, para imprimirlos.
//   POST /pedidos             → valida el pedido, le da folio, arma el PDF con firma y sello, lo guarda y lo envía por correo.
//                               Si viene de una solicitud, la cierra como entregada.
// Las dependencias (DynamoDB, S3, SES y la hora) llegan desde index.mjs; así las pruebas usan versiones falsas.
import { createHash, timingSafeEqual, randomUUID } from 'node:crypto';
import { validarPedido, validarSolicitud, validarHabitacion, codigoHabitacion, codigoValido, ENTREGAS, huella, horaCali, enHorario, ErrorPedido, menu, pesos } from './pedido.mjs';
import { crearPdf } from './pdf.mjs';
import { crearMime, listaCorreos } from './correo.mjs';

const LIMITE_HABITACION_HORA = 4;
const LIMITE_DISPOSITIVO_HORA = 40;
const LIMITE_CLAVE_FALLIDA_HORA = 10;
const LIMITE_SOLICITUDES_IP_HORA = 10;
const SOLICITUD_HORAS = menu.solicitudHoras; // una solicitud no entregada caduca a las 3 horas
const ID_SOLICITUD = /^[0-9a-f-]{36}$/;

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
  const secretoHabitaciones = String(config.ROOM_SECRET || '');
  if (secretoHabitaciones.length < 32) throw new Error('ROOM_SECRET debe tener 32 caracteres o más.');
  const segundos = fecha => Math.floor(fecha.getTime() / 1000);

  async function limite(clave, max, fecha) {
    const hora = Math.floor(fecha.getTime() / 3_600_000);
    return datos.contar(`limite#${clave}#${hora}`, max, Math.floor(fecha.getTime() / 1000) + 7200);
  }

  const fueraDeHorario = () => new ErrorPedido(`El brunch se pide de ${menu.horario.desde}:00 a ${menu.horario.hasta}:00 (hora de Cali).`, 409);
  function leerCuerpo(evento) {
    try { return JSON.parse(evento.isBase64Encoded ? Buffer.from(evento.body || '', 'base64').toString('utf8') : evento.body || '') ?? {}; }
    catch { throw new ErrorPedido('El pedido llegó dañado. Inténtalo de nuevo.'); }
  }
  async function cerrar(solicitud, estado, extra = {}) {
    await datos.cerrarSolicitud(solicitud.pk, estado, extra);
    await datos.liberarHabitacion(solicitud.habitacion, solicitud.id);
  }
  // Lo que ve el huésped y la barra de una solicitud (sin IP ni navegador).
  const publica = s => ({ id: s.id, habitacion: s.habitacion, nombre: s.nombre, personas: s.personas, adiciones: s.adiciones, observaciones: s.observaciones, entrega: s.entrega, entregaTexto: ENTREGAS[s.entrega], creada: s.creada, hora: s.hora, estado: s.estado, folio: s.folio });

  // ---- Huésped ----
  function habitacionDelQr(entrada) {
    const habitacion = validarHabitacion(entrada.h);
    if (!codigoValido(secretoHabitaciones, habitacion, entrada.c)) throw new ErrorPedido('Este enlace no es válido. Escanea de nuevo el QR de tu habitación.', 403);
    return habitacion;
  }

  async function solicitar(evento) {
    const fecha = ahora();
    const entrada = leerCuerpo(evento);
    const habitacion = habitacionDelQr(entrada);
    if (!enHorario(fecha)) throw fueraDeHorario();
    const datosSolicitud = validarSolicitud(entrada);
    const ip = evento.requestContext?.http?.sourceIp || 'desconocida';
    if (!await limite(`sol-ip#${ip}`, LIMITE_SOLICITUDES_IP_HORA, fecha)) throw new ErrorPedido('Demasiadas solicitudes desde esta conexión. Espera un momento.', 429);
    const id = randomUUID();
    const vence = segundos(fecha) + SOLICITUD_HORAS * 3600;
    if (!await datos.abrirHabitacion(habitacion, id, vence, segundos(fecha))) {
      throw new ErrorPedido('Tu habitación ya tiene una solicitud de brunch abierta. Cuando la entreguemos podrás pedir otra.', 409);
    }
    const cali = horaCali(fecha);
    const solicitud = {
      pk: `solicitud#${id}`, id, tipo: 'solicitud', cola: 'abiertas', estado: 'pendiente', habitacion, ...datosSolicitud,
      creada: fecha.toISOString(), fechaCali: cali.fecha, hora: cali.hora.slice(0, 5), venceSolicitud: vence,
      ip, navegador: String(evento.headers?.['user-agent'] || evento.headers?.['User-Agent'] || '').slice(0, 200),
    };
    await datos.guardarSolicitud(solicitud);
    return respuesta(201, publica(solicitud));
  }

  async function estadoSolicitud(evento) {
    const entrada = leerCuerpo(evento);
    const habitacion = habitacionDelQr(entrada);
    if (!ID_SOLICITUD.test(String(entrada.id))) throw new ErrorPedido('Solicitud no encontrada.', 404);
    const s = await datos.leerSolicitud(`solicitud#${entrada.id}`);
    if (!s || s.habitacion !== habitacion) throw new ErrorPedido('Solicitud no encontrada.', 404);
    if (s.estado === 'pendiente' || s.estado === 'preparando') {
      if (s.venceSolicitud < segundos(ahora())) s.estado = 'caducada';
    }
    return respuesta(200, publica(s));
  }

  // ---- Barra ----
  async function listar() {
    const ahoraSeg = segundos(ahora());
    const abiertas = [];
    for (const s of await datos.listarAbiertas()) {
      if (s.venceSolicitud < ahoraSeg) await cerrar(s, 'caducada');
      else abiertas.push(publica(s));
    }
    abiertas.sort((a, b) => a.creada.localeCompare(b.creada));
    return respuesta(200, { solicitudes: abiertas });
  }

  async function cambiarSolicitud(evento, dispositivo) {
    const { id, accion } = leerCuerpo(evento);
    if (!ID_SOLICITUD.test(String(id))) throw new ErrorPedido('Solicitud no encontrada.', 404);
    const s = await datos.leerSolicitud(`solicitud#${id}`);
    if (!s || !['pendiente', 'preparando'].includes(s.estado)) throw new ErrorPedido('Esta solicitud ya está cerrada.', 409);
    if (accion === 'preparar') await datos.marcarSolicitud(s.pk, 'preparando');
    else if (accion === 'anular') await cerrar(s, 'anulada', { cerradaPor: dispositivo.nombre, cerrada: ahora().toISOString() });
    else throw new ErrorPedido('Acción no válida.');
    return respuesta(200, { id, estado: accion === 'preparar' ? 'preparando' : 'anulada' });
  }

  function codigos(evento) {
    const { habitaciones } = leerCuerpo(evento);
    if (!Array.isArray(habitaciones) || habitaciones.length < 1 || habitaciones.length > 800) throw new ErrorPedido('Escribe las habitaciones.');
    const lista = [...new Set(habitaciones.map(h => validarHabitacion(h)))];
    return respuesta(200, { codigos: lista.map(h => ({ habitacion: h, codigo: codigoHabitacion(secretoHabitaciones, h) })) });
  }

  async function pedir(evento, cabeceras, dispositivo) {
    const fecha = ahora();
    const entrada = leerCuerpo(evento);
    const pedido = validarPedido(entrada);
    let solicitud = null;
    if (entrada.solicitud != null) {
      if (!ID_SOLICITUD.test(String(entrada.solicitud))) throw new ErrorPedido('Solicitud no encontrada.', 404);
      solicitud = await datos.leerSolicitud(`solicitud#${entrada.solicitud}`);
      if (!solicitud || !['pendiente', 'preparando'].includes(solicitud.estado) || solicitud.venceSolicitud < segundos(fecha)) {
        throw new ErrorPedido('Esa solicitud ya está cerrada o caducó. Actualiza la lista.', 409);
      }
    }
    // Una solicitud hecha dentro del horario se puede entregar y firmar aunque ya haya pasado la hora de cierre.
    if (!solicitud && !enHorario(fecha)) throw fueraDeHorario();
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
      ...(solicitud ? { solicitud: solicitud.id } : {}),
    });
    if (solicitud) await cerrar(solicitud, 'entregada', { folio, cerrada: fecha.toISOString(), cerradaPor: dispositivo.nombre });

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
          `Habitación: ${pedido.habitacion}${pedido.mesa ? ` · Mesa ${pedido.mesa}` : ''}${pedido.entrega ? ` · ${ENTREGAS[pedido.entrega]}` : ''}`,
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
      const rutasBarra = ['/activar', '/pedidos', '/barra/solicitudes', '/barra/solicitud', '/barra/codigos'];
      if (metodo !== 'POST') return respuesta(404, { error: 'No existe.' });
      if (ruta === '/solicitudes') return await solicitar(evento);
      if (ruta === '/solicitudes/estado') return await estadoSolicitud(evento);
      if (!rutasBarra.includes(ruta)) return respuesta(404, { error: 'No existe.' });
      const fecha = ahora();
      const ip = evento.requestContext?.http?.sourceIp || 'desconocida';
      const dispositivo = dispositivoDe(cabeceras, dispositivos);
      if (!dispositivo) {
        // Las claves son largas y al azar; el límite solo evita que alguien martille el servidor.
        if (!await limite(`clave#${ip}`, LIMITE_CLAVE_FALLIDA_HORA, fecha)) return respuesta(429, { error: 'Demasiados intentos con clave incorrecta. Espera una hora.' });
        return respuesta(401, { error: 'Este dispositivo no está activado o la clave no es correcta.' });
      }
      if (ruta === '/activar') return respuesta(200, { dispositivo: dispositivo.nombre });
      if (ruta === '/barra/solicitudes') return await listar();
      if (ruta === '/barra/solicitud') return await cambiarSolicitud(evento, dispositivo);
      if (ruta === '/barra/codigos') return codigos(evento);
      return await pedir(evento, cabeceras, dispositivo);
    } catch (e) {
      if (e instanceof ErrorPedido) return respuesta(e.estado, { error: e.message });
      registro.error('Error del servidor', e);
      return respuesta(500, { error: 'No se pudo registrar el pedido. Inténtalo de nuevo o llénalo en papel.' });
    }
  };
}
