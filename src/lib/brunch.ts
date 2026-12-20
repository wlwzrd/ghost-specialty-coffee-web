// Lógica del formulario de brunch (/hotel/breakfast): pasos, firma, envío al servidor y comprobante.
// Todo el texto que escribe el huésped se pone con textContent (nunca como HTML).
import { brunch } from '../data/brunch';

const CLAVE_LOCAL = 'ghost-brunch-clave';

type Persona = Record<string, string>;
interface Pedido { nombre: string; habitacion: string; mesa: string; personas: Persona[]; adiciones: string; observaciones: string }
interface Sello { folio: string; registrado: string; texto: string; ip: string; navegador: string; dispositivo: string; ubicacion: string; huella: string }

const $ = <T extends Element = HTMLElement>(raiz: ParentNode, sel: string) => raiz.querySelector(sel) as T;
const el = (tag: string, texto?: string, clase?: string) => { const n = document.createElement(tag); if (texto != null) n.textContent = texto; if (clase) n.className = clase; return n; };

function horaCali(fecha = new Date()) {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: brunch.horario.zona, hour: 'numeric', hourCycle: 'h23' }).format(fecha));
}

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

// Resumen del pedido (paso 2 y comprobante).
function resumen(pedido: Pedido, tarifa: string) {
  const frag = document.createDocumentFragment();
  const datos = el('dl', undefined, 'brunch-datos');
  const fila = (k: string, v: string) => { const d = el('div'); d.append(el('dt', k), el('dd', v)); datos.append(d); };
  fila('Responsable', pedido.nombre);
  fila('Habitación', pedido.habitacion);
  if (pedido.mesa) fila('Mesa', pedido.mesa);
  fila('Personas', String(pedido.personas.length));
  frag.append(datos);

  const tabla = el('table', undefined, 'brunch-tabla');
  const cab = el('tr'); cab.append(el('th', 'Persona'), ...brunch.categorias.map(c => el('th', c.nombre)));
  const thead = el('thead'); thead.append(cab);
  const tbody = el('tbody');
  pedido.personas.forEach((p, i) => { const tr = el('tr'); tr.append(el('td', String(i + 1)), ...brunch.categorias.map(c => el('td', p[c.id]))); tbody.append(tr); });
  tabla.append(thead, tbody);
  const envoltura = el('div', undefined, 'brunch-tabla-envoltura'); envoltura.append(tabla);
  frag.append(envoltura, el('p', brunch.incluye, 'brunch-ayuda'));

  for (const [k, v] of [['Adiciones', pedido.adiciones], ['Observaciones y solicitudes especiales', pedido.observaciones]] as const) {
    if (!v) continue;
    frag.append(el('h3', k, 'brunch-etiqueta'), el('p', v, 'brunch-texto-libre'));
  }
  const total = el('p', undefined, 'brunch-total'); total.append(el('span', brunch.tarifaTexto), el('strong', tarifa));
  frag.append(total);
  return frag;
}

export function initBrunch() {
  const raiz = document.querySelector<HTMLElement>('[data-brunch]');
  if (!raiz) return;
  const api = raiz.dataset.api || '';
  const tarifa = raiz.dataset.tarifa || '';
  const demo = !api;
  const pasos = [...raiz.querySelectorAll<HTMLElement>('[data-paso]')];
  const ir = (nombre: string, foco?: HTMLElement) => {
    for (const p of pasos) p.hidden = p.dataset.paso !== nombre;
    window.scrollTo({ top: 0 });
    foco?.focus();
  };

  // ---- Activación ----
  const formActivar = $<HTMLFormElement>(raiz, '[data-form-activar]');
  const estadoActivar = $(raiz, '[data-estado-activar]');
  formActivar.addEventListener('submit', async e => {
    e.preventDefault();
    const clave = ($<HTMLInputElement>(formActivar, '#clave')).value.trim();
    const boton = $<HTMLButtonElement>(formActivar, 'button');
    boton.disabled = true; estadoActivar.textContent = 'Comprobando…'; estadoActivar.className = 'brunch-aviso';
    try {
      const r = await fetch(`${api}/activar`, { method: 'POST', headers: { authorization: `Bearer ${clave}` } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo activar.');
      localStorage.setItem(CLAVE_LOCAL, clave);
      formActivar.reset(); estadoActivar.textContent = '';
      ubicacion(); // pide el permiso de ubicación una vez, con el personal presente
      ir('pedido', $(raiz, '#nombre'));
    } catch (err) {
      estadoActivar.textContent = err instanceof TypeError ? 'Sin conexión con el servidor. Revisa el internet.' : (err as Error).message;
      estadoActivar.className = 'brunch-aviso brunch-aviso--error';
    } finally { boton.disabled = false; }
  });

  // ---- Paso 1: pedido ----
  const form = $<HTMLFormElement>(raiz, '[data-paso="pedido"]');
  const lista = $(raiz, '[data-lista-personas]');
  const plantilla = $<HTMLTemplateElement>(raiz, '[data-plantilla-persona]');
  const inputPersonas = $<HTMLInputElement>(form, '#personas');
  const errorPedido = $(form, '[data-error-pedido]');
  const avisoHorario = $(form, '[data-horario]');

  const pintarPersonas = () => {
    const n = Math.max(1, Math.min(brunch.maxPersonas, Math.floor(Number(inputPersonas.value)) || 1));
    while (lista.children.length < n) {
      const i = lista.children.length;
      const nodo = plantilla.content.firstElementChild!.cloneNode(true) as HTMLElement;
      $(nodo, '[data-titulo]').textContent = `Persona ${i + 1}`;
      nodo.querySelectorAll<HTMLElement>('[data-categoria]').forEach(cat => {
        cat.querySelectorAll<HTMLInputElement>('input').forEach(r => { r.name = `p${i}-${cat.dataset.categoria}`; });
      });
      lista.append(nodo);
    }
    while (lista.children.length > n) lista.lastElementChild!.remove();
  };
  const cambiarPersonas = (delta: number) => {
    inputPersonas.value = String(Math.max(1, Math.min(brunch.maxPersonas, (Number(inputPersonas.value) || 1) + delta)));
    pintarPersonas();
  };
  $(form, '[data-menos]').addEventListener('click', () => cambiarPersonas(-1));
  $(form, '[data-mas]').addEventListener('click', () => cambiarPersonas(1));
  inputPersonas.addEventListener('input', () => { if (inputPersonas.value !== '') pintarPersonas(); });
  inputPersonas.addEventListener('change', () => cambiarPersonas(0));

  const revisarHorario = () => {
    const h = horaCali();
    const abierto = h >= brunch.horario.desde && h < brunch.horario.hasta;
    avisoHorario.textContent = demo
      ? 'Modo de prueba: el servidor aún no está conectado. No se guarda ni se envía nada.'
      : abierto ? '' : `El brunch se pide de ${brunch.horario.desde}:00 a ${brunch.horario.hasta}:00 (hora de Cali).`;
    avisoHorario.className = demo || !abierto ? 'brunch-aviso brunch-aviso--alerta' : 'brunch-aviso';
  };

  const leerPedido = (): Pedido => {
    const v = (id: string) => ($<HTMLInputElement>(form, `#${id}`)).value.trim();
    const personas = [...lista.children].map((nodo, i) => Object.fromEntries(brunch.categorias.map(c => [c.id,
      (nodo.querySelector<HTMLInputElement>(`input[name="p${i}-${c.id}"]:checked`)?.value) ?? '']))) as Persona[];
    return { nombre: v('nombre').replace(/\s+/g, ' '), habitacion: v('habitacion'), mesa: v('mesa'), personas, adiciones: v('adiciones'), observaciones: v('observaciones') };
  };

  let pedido: Pedido | null = null;
  form.addEventListener('submit', e => {
    e.preventDefault();
    errorPedido.textContent = '';
    // Primer campo inválido: los de datos y luego cada persona.
    const invalido = [...form.querySelectorAll<HTMLInputElement>('input, textarea')].find(i => !i.checkValidity());
    if (invalido) {
      const persona = invalido.closest('.brunch-persona')?.querySelector('[data-titulo]')?.textContent;
      const cat = invalido.closest('[data-categoria]')?.querySelector('legend')?.textContent;
      errorPedido.textContent = persona && cat ? `Falta escoger ${cat.toLowerCase()} para la ${persona.toLowerCase()}.`
        : invalido.id === 'habitacion' ? `Revisa la habitación (${brunch.habitacion.ayuda}).`
        : `Revisa el campo "${form.querySelector(`label[for="${invalido.id}"]`)?.textContent?.replace(' *', '') ?? ''}".`;
      invalido.focus();
      return;
    }
    pedido = leerPedido();
    $(raiz, '[data-resumen]').replaceChildren(resumen(pedido, tarifa));
    firma.borrar(); errorFirma.textContent = '';
    ir('firma', $(raiz, '#t-firma'));
  });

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
  $(pasoFirma, '[data-volver]').addEventListener('click', () => ir('pedido', $(raiz, '#nombre')));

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
        const clave = localStorage.getItem(CLAVE_LOCAL) || '';
        const gps = await ubicacion();
        const r = await fetch(`${api}/pedidos`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${clave}` },
          body: JSON.stringify({ ...pedido, acepta: true, firma: imagen.toDataURL('image/png'), gps }),
        });
        const j = await r.json().catch(() => ({}));
        if (r.status === 401) { localStorage.removeItem(CLAVE_LOCAL); throw new Error('Este dispositivo ya no está activado. Pide la clave al administrador de Ghost.'); }
        if (!r.ok) throw new Error(j.error || 'No se pudo registrar el pedido.');
        sello = j.sello; correo = j.correo;
        pdf = new Blob([Uint8Array.from(atob(j.pdf), c => c.charCodeAt(0))], { type: 'application/pdf' });
      }
      folio = sello.folio;
      mostrarComprobante(pedido, sello, imagen, correo);
    } catch (err) {
      errorFirma.textContent = err instanceof TypeError ? 'Sin conexión con el servidor. Revisa el internet e inténtalo de nuevo.' : (err as Error).message;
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
    $(pasoDoc, '[data-resumen-final]').replaceChildren(resumen(p, tarifa), el('p', `El huésped confirmó la solicitud y autorizó el tratamiento de datos.`, 'brunch-ayuda'));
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
    form.reset(); inputPersonas.value = '1'; lista.replaceChildren(); pintarPersonas();
    pedido = null; pdf = null; folio = ''; firma.borrar();
    revisarHorario();
    ir('pedido', $(raiz, '#nombre'));
  });

  // ---- Inicio ----
  pintarPersonas();
  revisarHorario();
  if (!demo && !localStorage.getItem(CLAVE_LOCAL)) ir('activar', $(raiz, '#clave'));
  else ir('pedido');
}
