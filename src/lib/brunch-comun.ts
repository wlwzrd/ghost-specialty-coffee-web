// Piezas que comparten la tablet de la barra (/hotel/breakfast) y la página del huésped (/hotel/brunch).
// Todo el texto que escribe el huésped se pone con textContent (nunca como HTML).
import { brunch } from '../data/brunch';

export type Persona = Record<string, string>;
export type Entrega = '' | keyof typeof brunch.entregas;
export interface Pedido { nombre: string; habitacion: string; mesa: string; entrega: Entrega; personas: Persona[]; adiciones: string; observaciones: string }

export const $ = <T extends Element = HTMLElement>(raiz: ParentNode, sel: string) => raiz.querySelector(sel) as T;
export const el = (tag: string, texto?: string, clase?: string) => { const n = document.createElement(tag); if (texto != null) n.textContent = texto; if (clase) n.className = clase; return n; };

export function enHorario(fecha = new Date()) {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: brunch.horario.zona, hour: 'numeric', hourCycle: 'h23' }).format(fecha));
  return h >= brunch.horario.desde && h < brunch.horario.hasta;
}
export const textoHorario = `El brunch se pide de ${brunch.horario.desde}:00 a ${brunch.horario.hasta}:00 (hora de Cali).`;

// Contador de personas + una tarjeta de opciones por persona (componentes BrunchContador y BrunchPersonas).
export function crearSelector(raiz: ParentNode) {
  const input = $<HTMLInputElement>(raiz, '#personas');
  const lista = $(raiz, '[data-lista-personas]');
  const plantilla = $<HTMLTemplateElement>(raiz, '[data-plantilla-persona]');
  const total = () => Math.max(1, Math.min(brunch.maxPersonas, Math.floor(Number(input.value)) || 1));
  const pintar = () => {
    const n = total();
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
  const cambiar = (delta: number) => { input.value = String(Math.max(1, Math.min(brunch.maxPersonas, (Number(input.value) || 1) + delta))); pintar(); };
  $(raiz, '[data-menos]').addEventListener('click', () => cambiar(-1));
  $(raiz, '[data-mas]').addEventListener('click', () => cambiar(1));
  input.addEventListener('input', () => { if (input.value !== '') pintar(); });
  input.addEventListener('change', () => cambiar(0));
  pintar();
  return {
    leer: (): Persona[] => [...lista.children].map((_, i) => Object.fromEntries(brunch.categorias.map(c => [c.id,
      lista.querySelector<HTMLInputElement>(`input[name="p${i}-${c.id}"]:checked`)?.value ?? '']))),
    cargar(personas: Persona[]) {
      input.value = String(personas.length); lista.replaceChildren(); pintar();
      personas.forEach((p, i) => brunch.categorias.forEach(c => {
        const r = lista.querySelector<HTMLInputElement>(`input[name="p${i}-${c.id}"][value="${CSS.escape(p[c.id] ?? '')}"]`);
        if (r) r.checked = true;
      }));
    },
    reiniciar() { input.value = '1'; lista.replaceChildren(); pintar(); },
  };
}

// Primer campo sin llenar del formulario, con un mensaje claro. null si todo está bien.
export function primerError(form: HTMLElement): { campo: HTMLElement; mensaje: string } | null {
  const invalido = [...form.querySelectorAll<HTMLInputElement>('input, textarea')].find(i => !i.checkValidity());
  if (!invalido) return null;
  const persona = invalido.closest('.brunch-persona')?.querySelector('[data-titulo]')?.textContent;
  const cat = invalido.closest('[data-categoria]')?.querySelector('legend')?.textContent;
  const etiqueta = invalido.id ? form.querySelector(`label[for="${invalido.id}"]`)?.textContent?.replace(' *', '') : '';
  const mensaje = persona && cat ? `Falta escoger ${cat.toLowerCase()} para la ${persona.toLowerCase()}.`
    : invalido.id === 'habitacion' ? `Revisa la habitación (${brunch.habitacion.ayuda}).`
    : invalido.name === 'entrega' ? 'Escoge dónde quieres el brunch.'
    : `Revisa el campo "${etiqueta ?? ''}".`;
  return { campo: invalido, mensaje };
}

// Resumen del pedido (firma, comprobante, solicitud del huésped).
export function resumen(pedido: Pedido, tarifa: string) {
  const frag = document.createDocumentFragment();
  const datos = el('dl', undefined, 'brunch-datos');
  const fila = (k: string, v: string) => { const d = el('div'); d.append(el('dt', k), el('dd', v)); datos.append(d); };
  fila('Responsable', pedido.nombre);
  fila('Habitación', pedido.habitacion);
  if (pedido.entrega) fila('Entrega', brunch.entregas[pedido.entrega]);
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

export async function llamarApi<T = any>(api: string, ruta: string, cuerpo: unknown, clave?: string): Promise<{ ok: boolean; status: number; json: T & { error?: string } }> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (clave) headers.authorization = `Bearer ${clave}`;
  const r = await fetch(`${api}${ruta}`, { method: 'POST', headers, body: JSON.stringify(cuerpo ?? {}) });
  const json = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, json };
}

export const mensajeRed = (err: unknown, otro = 'Algo salió mal. Inténtalo de nuevo.') =>
  err instanceof TypeError ? 'Sin conexión con el servidor. Revisa el internet e inténtalo de nuevo.' : (err as Error)?.message || otro;
