// Tablet de la barra (/hotel/breakfast): pedidos desde las habitaciones, pasos, firma, envío y comprobante.
// Todo el texto que escribe el huésped se pone con textContent (nunca como HTML).
import { brunch } from '../data/brunch';
import { $, el, crearSelector, primerError, resumen, llamarApi, mensajeRed, enHorario, textoHorario, type Pedido, type Persona, type Entrega } from './brunch-comun';

export const CLAVE_LOCAL = 'ghost-brunch-clave';
const CADA_SOLICITUDES_MS = 20_000;

interface Sello { folio: string; registrado: string; texto: string; ip: string; navegador: string; dispositivo: string; ubicacion: string; huella: string }
interface Solicitud { id: string; habitacion: string; nombre: string; personas: Persona[]; adiciones: string; observaciones: string; entrega: Entrega; entregaTexto: string; hora: string; estado: 'pendiente' | 'preparando' }

// Recuadro de firma con dedo, lápiz o mouse. Al confirmar queda bloqueado para que no se dañe.
function crearFirma(lienzo: HTMLCanvasElement, alCambiar: () => void) {
  const ctx = lienzo.getContext('2d')!;
  let trazos = 0, bloqueada = false, activo: number | null = null, ultimo: { x: number; y: number } | null = null;
  const ajustar = () => {
    const r = lienzo.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const copia = trazos ? exportarCanvas() : null;
    lienzo.width = Math.round(r.width * dpr); lienzo.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 2.6; ctx.strokeStyle = '#111111';
    if (copia) ctx.drawImage(copia, 0, 0, r.width, r.height);
  };
  const punto = (e: PointerEvent) => { const r = lienzo.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  lienzo.addEventListener('pointerdown', e => {
    if (bloqueada || activo !== null || e.button > 0) return;
    e.preventDefault(); activo = e.pointerId; ultimo = punto(e); lienzo.setPointerCapture(activo);
    ctx.beginPath(); ctx.arc(ultimo.x, ultimo.y, ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fillStyle = '#111111'; ctx.fill();
  });
  lienzo.addEventListener('pointermove', e => {
    if (e.pointerId !== activo || !ultimo) return;
    const p = punto(e);
    ctx.beginPath(); ctx.moveTo(ultimo.x, ultimo.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    ultimo = p;
  });
  const soltar = (e: PointerEvent) => { if (e.pointerId !== activo) return; activo = null; ultimo = null; trazos++; alCambiar(); };
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);
  // Copia de tamaño fijo (600 × 220) para enviar al servidor y mostrar en el comprobante.
  function exportarCanvas() {
    const c = document.createElement('canvas'); c.width = 600; c.height = 220;
    c.getContext('2d')!.drawImage(lienzo, 0, 0, c.width, c.height);
    return c;
  }
  new ResizeObserver(ajustar).observe(lienzo);
  return {
    get vacia() { return trazos === 0; },
    get bloqueada() { return bloqueada; },
    bloquear() { bloqueada = true; lienzo.classList.add('brunch-lienzo--bloqueado'); alCambiar(); },
    borrar() { trazos = 0; bloqueada = false; lienzo.classList.remove('brunch-lienzo--bloqueado'); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, lienzo.width, lienzo.height); ctx.restore(); alCambiar(); },
    exportar: exportarCanvas,
  };
}

function ubicacion(): Promise<{ lat: number; lon: number; precision: number } | null> {
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  return new Promise(resolver => {
    const fin = setTimeout(() => resolver(null), 5000);
    navigator.geolocation.getCurrentPosition(
      p => { clearTimeout(fin); resolver({ lat: p.coords.latitude, lon: p.coords.longitude, precision: p.coords.accuracy }); },
      () => { clearTimeout(fin); resolver(null); },
      { enableHighAccuracy: false, timeout: 4500, maximumAge: 600_000 },
    );
  });
}

// Pitido corto cuando llega un pedido nuevo de una habitación (la tablet ya tuvo interacción, así que el navegador lo permite).
let audio: AudioContext | null = null;
function pitido() {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(0.0001, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.5);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.5);
  } catch { /* sin sonido */ }
}

export function initBrunch() {
  const raiz = document.querySelector<HTMLElement>('[data-brunch]');
  if (!raiz) return;
  const api = raiz.dataset.api || '';
  const tarifa = raiz.dataset.tarifa || '';
  const demo = !api;
  const clave = () => localStorage.getItem(CLAVE_LOCAL) || '';
  const pasos = [...raiz.querySelectorAll<HTMLElement>('[data-paso]')];
  let pasoActual = '';
  const ir = (nombre: string, foco?: HTMLElement) => {
    pasoActual = nombre;
    for (const p of pasos) p.hidden = p.dataset.paso !== nombre;
    window.scrollTo({ top: 0 });
    foco?.focus();
    if (nombre === 'pedido') cargarSolicitudes();
  };
  const desactivado = () => { localStorage.removeItem(CLAVE_LOCAL); ir('activar', $(raiz, '#clave')); };

  // ---- Activación ----
  const formActivar = $<HTMLFormElement>(raiz, '[data-form-activar]');
  const estadoActivar = $(raiz, '[data-estado-activar]');
  formActivar.addEventListener('submit', async e => {
    e.preventDefault();
    const valor = ($<HTMLInputElement>(formActivar, '#clave')).value.trim();
    const boton = $<HTMLButtonElement>(formActivar, 'button');
    boton.disabled = true; estadoActivar.textContent = 'Comprobando…'; estadoActivar.className = 'brunch-aviso';
    try {
      const r = await llamarApi(api, '/activar', {}, valor);
      if (!r.ok) throw new Error(r.json.error || 'No se pudo activar.');
      localStorage.setItem(CLAVE_LOCAL, valor);
      formActivar.reset(); estadoActivar.textContent = '';
      ubicacion(); // pide el permiso de ubicación una vez, con el personal presente
      ir('pedido', $(raiz, '#nombre'));
    } catch (err) {
      estadoActivar.textContent = mensajeRed(err);
      estadoActivar.className = 'brunch-aviso brunch-aviso--error';
    } finally { boton.disabled = false; }
  });

  // ---- Paso 1: pedido ----
  const form = $<HTMLFormElement>(raiz, '[data-paso="pedido"]');
  const selector = crearSelector(form);
  const errorPedido = $(form, '[data-error-pedido]');
  const avisoHorario = $(form, '[data-horario]');
  const avisoSolicitud = $(form, '[data-desde-solicitud]');
  let solicitudActual: Solicitud | null = null;

  const revisarHorario = () => {
    const abierto = enHorario();
    avisoHorario.textContent = demo ? 'Modo de prueba: el servidor aún no está conectado. No se guarda ni se envía nada.' : abierto ? '' : textoHorario;
    avisoHorario.className = demo || !abierto ? 'brunch-aviso brunch-aviso--alerta' : 'brunch-aviso';
  };
  const campo = (id: string) => $<HTMLInputElement>(form, `#${id}`);
  const leerPedido = (): Pedido => ({
    nombre: campo('nombre').value.trim().replace(/\s+/g, ' '), habitacion: campo('habitacion').value.trim(), mesa: campo('mesa').value.trim(),
    entrega: solicitudActual?.entrega ?? '', personas: selector.leer(), adiciones: campo('adiciones').value.trim(), observaciones: campo('observaciones').value.trim(),
  });
  const usarSolicitud = (s: Solicitud | null) => {
    solicitudActual = s;
    avisoSolicitud.hidden = !s;
    $(avisoSolicitud, '[data-desde-solicitud-texto]').textContent = s ? `Entregando el pedido de la habitación ${s.habitacion} (${s.entregaTexto.toLowerCase()}). Revisa con el huésped y pasa a la firma.` : '';
  };
  const limpiarFormulario = () => { form.reset(); selector.reiniciar(); usarSolicitud(null); errorPedido.textContent = ''; };
  $(form, '[data-quitar-solicitud]').addEventListener('click', () => { limpiarFormulario(); campo('nombre').focus(); });

  let pedido: Pedido | null = null;
  const revisar = () => {
    errorPedido.textContent = '';
    const error = primerError(form);
    if (error) { errorPedido.textContent = error.mensaje; error.campo.focus(); return; }
    pedido = leerPedido();
    $(raiz, '[data-resumen]').replaceChildren(resumen(pedido, tarifa));
    firma.borrar(); errorFirma.textContent = '';
    ir('firma', $(raiz, '#t-firma'));
  };
  form.addEventListener('submit', e => { e.preventDefault(); revisar(); });

  // ---- Pedidos desde las habitaciones ----
  const panel = $(form, '[data-solicitudes]');
  const listaSol = $(panel, '[data-lista-sol]');
  const estadoSol = $(panel, '[data-estado-sol]');
  const contadorSol = $(panel, '[data-contador-sol]');
  panel.hidden = demo;
  const vistas = new Set<string>();
  let primeraCarga = true, cargando = false, temporizador = 0;

  const tarjeta = (s: Solicitud) => {
    const li = el('li', undefined, `brunch-sol brunch-sol--${s.estado}`);
    const cab = el('div', undefined, 'brunch-sol-cabecera');
    cab.append(el('strong', `Habitación ${s.habitacion}`), el('span', `${s.hora} · ${s.entregaTexto}`), el('span', s.estado === 'preparando' ? 'En preparación' : 'Nuevo', 'brunch-sol-estado'));
    const detalle = el('p', `${s.nombre} · ${s.personas.length} ${s.personas.length === 1 ? 'persona' : 'personas'}`);
    const opciones = el('ol', undefined, 'brunch-sol-opciones');
    s.personas.forEach(p => opciones.append(el('li', brunch.categorias.map(c => p[c.id]).join(' · '))));
    li.append(cab, detalle, opciones);
    if (s.adiciones) li.append(el('p', `Adiciones: ${s.adiciones}`, 'brunch-texto-libre'));
    if (s.observaciones) li.append(el('p', `Observaciones: ${s.observaciones}`, 'brunch-texto-libre'));
    const acciones = el('div', undefined, 'brunch-acciones');
    const boton = (texto: string, clase: string, fn: (b: HTMLButtonElement) => void) => { const b = el('button', texto, clase) as HTMLButtonElement; b.type = 'button'; b.addEventListener('click', () => fn(b)); return b; };
    const anular = boton('Anular', 'brunch-boton brunch-boton--sec brunch-boton--chico', async b => {
      // Primer toque pide confirmar; el segundo anula.
      if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = 'Sí, anular sin cargo'; return; }
      await accion(s.id, 'anular', b);
    });
    if (s.estado === 'pendiente') acciones.append(boton('Preparando', 'brunch-boton brunch-boton--sec brunch-boton--chico', b => accion(s.id, 'preparar', b)));
    acciones.append(anular, boton('Entregar y firmar', 'brunch-boton brunch-boton--chico', () => {
      limpiarFormulario();
      campo('nombre').value = s.nombre; campo('habitacion').value = s.habitacion;
      campo('adiciones').value = s.adiciones; campo('observaciones').value = s.observaciones;
      selector.cargar(s.personas);
      usarSolicitud(s);
      revisar();
    }));
    li.append(acciones);
    return li;
  };

  async function accion(id: string, que: 'preparar' | 'anular', b: HTMLButtonElement) {
    b.disabled = true;
    try {
      const r = await llamarApi(api, '/barra/solicitud', { id, accion: que }, clave());
      if (r.status === 401) return desactivado();
      if (!r.ok) throw new Error(r.json.error);
      if (solicitudActual?.id === id && que === 'anular') limpiarFormulario();
    } catch (err) { estadoSol.textContent = mensajeRed(err); }
    await cargarSolicitudes();
  }

  async function cargarSolicitudes() {
    clearTimeout(temporizador);
    if (demo || pasoActual !== 'pedido' || !clave() || cargando) return;
    cargando = true;
    try {
      const r = await llamarApi<{ solicitudes: Solicitud[] }>(api, '/barra/solicitudes', {}, clave());
      if (r.status === 401) return desactivado();
      if (!r.ok) throw new Error(r.json.error);
      const lista = r.json.solicitudes;
      const nuevas = lista.filter(s => !vistas.has(s.id));
      nuevas.forEach(s => vistas.add(s.id));
      if (nuevas.length && !primeraCarga) pitido();
      primeraCarga = false;
      listaSol.replaceChildren(...lista.map(tarjeta));
      contadorSol.textContent = lista.length ? String(lista.length) : '';
      estadoSol.textContent = lista.length ? '' : 'No hay pedidos pendientes de las habitaciones.';
      estadoSol.className = 'brunch-aviso brunch-aviso--suave';
      document.title = `${lista.length ? `(${lista.length}) ` : ''}Brunch del hotel · Ghost Specialty Coffee`;
    } catch (err) {
      estadoSol.textContent = mensajeRed(err, 'No se pudieron cargar los pedidos de las habitaciones.');
      estadoSol.className = 'brunch-aviso brunch-aviso--error';
    } finally {
      cargando = false;
      temporizador = window.setTimeout(cargarSolicitudes, CADA_SOLICITUDES_MS);
    }
  }
  $(panel, '[data-actualizar-sol]').addEventListener('click', cargarSolicitudes);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) cargarSolicitudes(); });

  // ---- Paso 2: firma y autorización ----
  const pasoFirma = $(raiz, '[data-paso="firma"]');
  const confirmar = $<HTMLButtonElement>(pasoFirma, '[data-confirmar]');
  const acepta = $<HTMLInputElement>(pasoFirma, '[data-acepta]');
  const finalizar = $<HTMLButtonElement>(pasoFirma, '[data-finalizar]');
  const errorFirma = $(pasoFirma, '[data-error-firma]');
  const ayudaFirma = $(pasoFirma, '[data-ayuda-firma]');
  const sincronizar = () => {
    confirmar.disabled = firma.vacia || firma.bloqueada;
    confirmar.textContent = firma.bloqueada ? 'Firma confirmada' : 'Confirmar firma';
    acepta.disabled = !firma.bloqueada;
    if (!firma.bloqueada) acepta.checked = false;
    ayudaFirma.textContent = firma.bloqueada ? 'Firma confirmada. Para cambiarla, bórrala y vuelve a firmar.' : 'Firma con el dedo o con el mouse dentro del recuadro.';
    finalizar.disabled = !(firma.bloqueada && acepta.checked);
  };
  const firma = crearFirma($<HTMLCanvasElement>(pasoFirma, '[data-lienzo]'), sincronizar);
  $(pasoFirma, '[data-borrar]').addEventListener('click', () => firma.borrar());
  confirmar.addEventListener('click', () => { if (!firma.vacia) firma.bloquear(); });
  acepta.addEventListener('change', sincronizar);
  $(pasoFirma, '[data-volver]').addEventListener('click', () => ir('pedido', campo('nombre')));

  let pdf: Blob | null = null;
  let folio = '';
  finalizar.addEventListener('click', async () => {
    if (!pedido || !firma.bloqueada || !acepta.checked) return;
    const imagen = firma.exportar();
    finalizar.disabled = true; finalizar.textContent = 'Enviando…'; errorFirma.textContent = '';
    try {
      let sello: Sello, correo = 'demo';
      if (demo) {
        const ahora = new Date();
        sello = { folio: 'DEMO', registrado: ahora.toISOString(), texto: new Intl.DateTimeFormat('es-CO', { timeZone: brunch.horario.zona, dateStyle: 'long', timeStyle: 'short' }).format(ahora), ip: '(se registra en el servidor)', navegador: navigator.userAgent, dispositivo: 'Modo de prueba', ubicacion: '(se registra en el servidor)', huella: '(la calcula el servidor)' };
        pdf = null;
      } else {
        const gps = await ubicacion();
        const r = await llamarApi(api, '/pedidos', { ...pedido, acepta: true, firma: imagen.toDataURL('image/png'), gps, solicitud: solicitudActual?.id }, clave());
        if (r.status === 401) { localStorage.removeItem(CLAVE_LOCAL); throw new Error('Este dispositivo ya no está activado. Pide la clave al administrador de Ghost.'); }
        if (!r.ok) throw new Error(r.json.error || 'No se pudo registrar el pedido.');
        sello = r.json.sello; correo = r.json.correo;
        pdf = new Blob([Uint8Array.from(atob(r.json.pdf), c => c.charCodeAt(0))], { type: 'application/pdf' });
      }
      folio = sello.folio;
      mostrarComprobante(pedido, sello, imagen, correo);
    } catch (err) {
      errorFirma.textContent = mensajeRed(err);
    } finally {
      finalizar.textContent = 'Aceptar y finalizar';
      sincronizar();
    }
  });

  // ---- Paso 3: comprobante ----
  const pasoDoc = $(raiz, '[data-paso="comprobante"]');
  function mostrarComprobante(p: Pedido, sello: Sello, imagen: HTMLCanvasElement, correo: string) {
    $(pasoDoc, '[data-folio]').textContent = `Folio ${sello.folio}`;
    $(pasoDoc, '[data-fecha]').textContent = `Preparado y servido por Ghost Specialty Coffee · ${sello.texto}`;
    $(pasoDoc, '[data-resumen-final]').replaceChildren(resumen(p, tarifa), el('p', 'El huésped confirmó la solicitud y autorizó el tratamiento de datos.', 'brunch-ayuda'));
    const destino = $<HTMLCanvasElement>(pasoDoc, '[data-firma-final]');
    const ctx = destino.getContext('2d')!; ctx.clearRect(0, 0, destino.width, destino.height); ctx.drawImage(imagen, 0, 0);
    $(pasoDoc, '[data-firmante]').textContent = `Firma del huésped · ${p.nombre}`;
    $(pasoDoc, '[data-sello]').replaceChildren(...[
      `Registro electrónico ${sello.folio} · ${sello.registrado} (UTC)`,
      `IP ${sello.ip} · Dispositivo: ${sello.dispositivo}`,
      `Ubicación: ${sello.ubicacion}`,
      `Navegador: ${sello.navegador}`,
      `Huella SHA-256: ${sello.huella}`,
    ].map(t => el('p', t)));
    const estado = $(pasoDoc, '[data-estado-correo]');
    estado.textContent = correo === 'enviado' ? 'Pedido registrado. El comprobante en PDF se envió por correo.'
      : correo === 'error' ? 'Pedido registrado, pero el correo no salió. Descarga el PDF y avisa al administrador.'
      : 'Modo de prueba: así se verá el comprobante. No se guardó ni se envió.';
    estado.className = `brunch-aviso brunch-no-imprimir ${correo === 'enviado' ? 'brunch-aviso--ok' : 'brunch-aviso--alerta'}`;
    $<HTMLButtonElement>(pasoDoc, '[data-descargar]').hidden = !pdf;
    ir('comprobante', $(raiz, '#t-comprobante'));
  }
  $(pasoDoc, '[data-descargar]').addEventListener('click', () => {
    if (!pdf) return;
    const url = URL.createObjectURL(pdf);
    const a = document.createElement('a'); a.href = url; a.download = `brunch-${folio}.pdf`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  });
  $(pasoDoc, '[data-nuevo]').addEventListener('click', () => {
    limpiarFormulario();
    pedido = null; pdf = null; folio = ''; firma.borrar();
    revisarHorario();
    ir('pedido', campo('nombre'));
  });

  // ---- Inicio ----
  revisarHorario();
  if (!demo && !clave()) ir('activar', $(raiz, '#clave'));
  else ir('pedido');
}
