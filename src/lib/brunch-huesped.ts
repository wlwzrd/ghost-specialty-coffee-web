// Página del huésped (/hotel/brunch?h=305&c=código): pide desde la habitación y sigue el estado del pedido.
import { brunch } from '../data/brunch';
import { $, crearSelector, primerError, resumen, llamarApi, mensajeRed, enHorario, textoHorario, type Pedido, type Persona, type Entrega } from './brunch-comun';

const CADA_ESTADO_MS = 30_000;
const ESTADOS: Record<string, string> = {
  pendiente: 'Recibido. Ghost ya tiene tu pedido.',
  preparando: 'En preparación.',
  entregada: 'Entregado. ¡Buen provecho!',
  anulada: 'Este pedido fue anulado. Si es un error, avísanos en la barra de Ghost.',
  caducada: 'Este pedido caducó sin entregarse. Puedes hacer uno nuevo.',
};
const ABIERTOS = new Set(['pendiente', 'preparando']);

interface Respuesta { id: string; habitacion: string; nombre: string; personas: Persona[]; adiciones: string; observaciones: string; entrega: Entrega; estado: string }

export function initHuesped() {
  const raiz = document.querySelector<HTMLElement>('[data-huesped]');
  if (!raiz) return;
  const api = raiz.dataset.api || '';
  const tarifa = raiz.dataset.tarifa || '';
  const demo = !api;
  const url = new URL(location.href);
  const h = url.searchParams.get('h') || '';
  const c = url.searchParams.get('c') || '';
  const llaveLocal = `ghost-brunch-solicitud-${h}`;
  const pasos = [...raiz.querySelectorAll<HTMLElement>('[data-paso]')];
  const ir = (nombre: string, foco?: HTMLElement) => { for (const p of pasos) p.hidden = p.dataset.paso !== nombre; window.scrollTo({ top: 0 }); foco?.focus(); };

  if (!new RegExp(brunch.habitacion.patron).test(h) || (!demo && !c)) return ir('sin-enlace');
  raiz.querySelectorAll('[data-etiqueta-hab]').forEach(n => { n.textContent = `Habitación ${h}`; });

  const form = $<HTMLFormElement>(raiz, '[data-paso="pedido"]');
  const selector = crearSelector(form);
  const error = $(form, '[data-error]');
  const horario = $(form, '[data-horario]');
  const enviar = $<HTMLButtonElement>(form, 'button[type="submit"]');
  const revisarHorario = () => {
    const abierto = enHorario();
    horario.textContent = demo ? 'Modo de prueba: el servidor aún no está conectado. No se envía nada.' : abierto ? '' : textoHorario;
    horario.className = demo || !abierto ? 'brunch-aviso brunch-aviso--alerta' : 'brunch-aviso';
  };

  const pasoEnviado = $(raiz, '[data-paso="enviado"]');
  const estado = $(pasoEnviado, '[data-estado]');
  const otro = $<HTMLButtonElement>(pasoEnviado, '[data-otro]');
  let temporizador = 0;

  const mostrar = (s: Respuesta) => {
    const pedido: Pedido = { nombre: s.nombre, habitacion: s.habitacion, mesa: '', entrega: s.entrega, personas: s.personas, adiciones: s.adiciones, observaciones: s.observaciones };
    $(pasoEnviado, '[data-resumen]').replaceChildren(resumen(pedido, tarifa));
    pintarEstado(s.estado);
  };
  const pintarEstado = (e: string) => {
    estado.textContent = ESTADOS[e] ?? '';
    estado.className = `brunch-estado brunch-estado--${e}`;
    $<HTMLButtonElement>(pasoEnviado, '[data-actualizar]').hidden = !ABIERTOS.has(e);
    otro.hidden = ABIERTOS.has(e);
    clearTimeout(temporizador);
    if (ABIERTOS.has(e) && !demo) temporizador = window.setTimeout(consultar, CADA_ESTADO_MS);
    if (!ABIERTOS.has(e)) localStorage.removeItem(llaveLocal);
  };

  async function consultar() {
    const id = localStorage.getItem(llaveLocal);
    if (!id || demo) return;
    try {
      const r = await llamarApi<Respuesta>(api, '/solicitudes/estado', { h, c, id });
      if (r.status === 404 || r.status === 403) { localStorage.removeItem(llaveLocal); return ir('pedido'); }
      if (!r.ok) throw new Error(r.json.error);
      if (pasoEnviado.hidden) { mostrar(r.json); ir('enviado'); } else pintarEstado(r.json.estado);
    } catch {
      clearTimeout(temporizador);
      temporizador = window.setTimeout(consultar, CADA_ESTADO_MS);
    }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    error.textContent = '';
    const falta = primerError(form);
    if (falta) { error.textContent = falta.mensaje; falta.campo.focus(); return; }
    const cuerpo = {
      h, c,
      nombre: $<HTMLInputElement>(form, '#nombre').value.trim().replace(/\s+/g, ' '),
      personas: selector.leer(),
      entrega: (form.querySelector<HTMLInputElement>('input[name="entrega"]:checked')?.value ?? '') as Entrega,
      adiciones: $<HTMLTextAreaElement>(form, '#adiciones').value.trim(),
      observaciones: $<HTMLTextAreaElement>(form, '#observaciones').value.trim(),
    };
    if (demo) {
      mostrar({ id: 'demo', habitacion: h, estado: 'pendiente', ...cuerpo });
      estado.textContent = 'Modo de prueba: así verá el huésped su pedido. No se envió nada.';
      return ir('enviado', $(raiz, '#t-enviado'));
    }
    enviar.disabled = true; enviar.textContent = 'Enviando…';
    try {
      const r = await llamarApi<Respuesta>(api, '/solicitudes', cuerpo);
      if (!r.ok) throw new Error(r.json.error || 'No se pudo enviar el pedido.');
      localStorage.setItem(llaveLocal, r.json.id);
      mostrar(r.json);
      ir('enviado', $(raiz, '#t-enviado'));
    } catch (err) {
      error.textContent = mensajeRed(err);
    } finally {
      enviar.disabled = false; enviar.textContent = 'Enviar pedido';
    }
  });

  $(pasoEnviado, '[data-actualizar]').addEventListener('click', consultar);
  otro.addEventListener('click', () => { form.reset(); selector.reiniciar(); revisarHorario(); ir('pedido', $(form, '#nombre')); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !pasoEnviado.hidden) consultar(); });

  revisarHorario();
  ir('pedido');
  consultar(); // si ya había un pedido abierto desde este celular, lo muestra
}
