// Validación del pedido de brunch. Todo lo que llega del navegador se revisa aquí antes de guardarlo.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import menu from './menu.json' with { type: 'json' };

export { menu };

const LIMITES = { nombre: 120, mesa: 30, adiciones: 1000, observaciones: 2000 };
const FIRMA_MAX = 300_000; // bytes del PNG de la firma
const habitacionValida = new RegExp(menu.habitacion.patron);

export class ErrorPedido extends Error {
  constructor(mensaje, estado = 400) { super(mensaje); this.estado = estado; }
}

// Hora de Cali (sin horario de verano) a partir de un Date.
export function horaCali(fecha) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: menu.horario.zona, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(fecha).map(p => [p.type, p.value]));
  return {
    fecha: `${partes.year}-${partes.month}-${partes.day}`,
    hora: `${partes.hour}:${partes.minute}:${partes.second}`,
    h: Number(partes.hour),
    texto: new Intl.DateTimeFormat('es-CO', { timeZone: menu.horario.zona, dateStyle: 'long', timeStyle: 'short' }).format(fecha),
  };
}

export function enHorario(fecha) {
  const { h } = horaCali(fecha);
  return h >= menu.horario.desde && h < menu.horario.hasta;
}

// Quita caracteres de control y deja el texto en una sola forma Unicode.
function limpiar(valor, max, { lineas = false } = {}) {
  if (valor == null) return '';
  if (typeof valor !== 'string') throw new ErrorPedido('Hay un campo con un valor no válido.');
  let t = valor.normalize('NFC').replace(lineas ? /[^\P{Cc}\n]/gu : /\p{Cc}/gu, ' ').trim();
  if (!lineas) t = t.replace(/\s+/g, ' ');
  if (t.length > max) throw new ErrorPedido('Hay un texto demasiado largo.');
  return t;
}

export function leerFirma(dataUrl) {
  const prefijo = 'data:image/png;base64,';
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(prefijo)) throw new ErrorPedido('Falta la firma del huésped.');
  const png = Buffer.from(dataUrl.slice(prefijo.length), 'base64');
  const firmaPng = png.length > 8 && png.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (!firmaPng || png.length < 200 || png.length > FIRMA_MAX) throw new ErrorPedido('La firma no es válida. Bórrala y vuelve a firmar.');
  return png;
}

export const ENTREGAS = menu.entregas;

// Datos comunes a la solicitud del huésped y al pedido firmado: nombre, personas, opciones y textos.
function validarDatos(entrada) {
  if (!entrada || typeof entrada !== 'object') throw new ErrorPedido('El pedido llegó vacío.');
  const nombre = limpiar(entrada.nombre, LIMITES.nombre);
  if (nombre.length < 2) throw new ErrorPedido('Escribe el nombre del responsable.');
  if (!Array.isArray(entrada.personas)) throw new ErrorPedido('Faltan las opciones de cada persona.');
  const total = entrada.personas.length;
  if (total < 1 || total > menu.maxPersonas) throw new ErrorPedido(`El número de personas va de 1 a ${menu.maxPersonas}.`);
  const personas = entrada.personas.map((p, i) => {
    const eleccion = {};
    for (const cat of menu.categorias) {
      const valor = p?.[cat.id];
      if (!cat.opciones.includes(valor)) throw new ErrorPedido(`Falta escoger ${cat.nombre.toLowerCase()} para la persona ${i + 1}.`);
      eleccion[cat.id] = valor;
    }
    return eleccion;
  });
  const adiciones = limpiar(entrada.adiciones, LIMITES.adiciones, { lineas: true });
  const observaciones = limpiar(entrada.observaciones, LIMITES.observaciones, { lineas: true });
  const entrega = entrada.entrega == null || entrada.entrega === '' ? '' : String(entrada.entrega);
  if (entrega && !Object.hasOwn(ENTREGAS, entrega)) throw new ErrorPedido('Escoge dónde quieres el brunch.');
  return { nombre, personas, adiciones, observaciones, entrega };
}

export function validarHabitacion(valor) {
  const habitacion = limpiar(String(valor ?? ''), 4);
  if (!habitacionValida.test(habitacion)) throw new ErrorPedido(`La habitación no es válida (${menu.habitacion.ayuda}).`);
  return habitacion;
}

// Solicitud que hace el huésped desde su habitación: sin firma (se firma al entregar).
export function validarSolicitud(entrada) {
  const datos = validarDatos(entrada);
  if (!datos.entrega) throw new ErrorPedido('Escoge dónde quieres el brunch.');
  return datos;
}

// Pedido firmado en la tablet de la barra. Devuelve el pedido limpio, listo para el PDF.
export function validarPedido(entrada) {
  const { nombre, personas, adiciones, observaciones, entrega } = validarDatos(entrada);
  const habitacion = validarHabitacion(entrada.habitacion);
  const mesa = limpiar(entrada.mesa, LIMITES.mesa);
  if (entrada.acepta !== true) throw new ErrorPedido('El huésped debe confirmar la solicitud y autorizar el tratamiento de datos.');
  const firma = leerFirma(entrada.firma);
  let gps = null;
  const g = entrada.gps;
  if (g && Number.isFinite(g.lat) && Number.isFinite(g.lon) && Math.abs(g.lat) <= 90 && Math.abs(g.lon) <= 180) {
    gps = { lat: Math.round(g.lat * 1e5) / 1e5, lon: Math.round(g.lon * 1e5) / 1e5, precision: Number.isFinite(g.precision) ? Math.round(g.precision) : null };
  }
  return { nombre, habitacion, mesa, entrega, personas, adiciones, observaciones, firma, gps };
}

// Huella SHA-256 del pedido: datos, firma y sello. Si alguien cambia algo del comprobante, ya no coincide.
export function huella(pedido, sello) {
  const { firma, ...datos } = pedido;
  const h = createHash('sha256');
  h.update(JSON.stringify({ datos, sello }));
  h.update(firma);
  return h.digest('hex');
}

export function pesos(valor) {
  return '$' + new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(valor) + ' COP';
}

// Código del QR de cada habitación: HMAC de la habitación con ROOM_SECRET. No se guarda en ningún lado;
// para invalidar todos los QR basta con cambiar ROOM_SECRET y volver a imprimirlos.
export function codigoHabitacion(secreto, habitacion) {
  return createHmac('sha256', secreto).update(`habitacion:${habitacion}`).digest('base64url').slice(0, 16);
}

export function codigoValido(secreto, habitacion, codigo) {
  if (typeof codigo !== 'string' || codigo.length !== 16) return false;
  return timingSafeEqual(Buffer.from(codigoHabitacion(secreto, habitacion)), Buffer.from(codigo));
}
