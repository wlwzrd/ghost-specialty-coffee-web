// Hoja de QR de las habitaciones (/hotel/qr). Los códigos los da el servidor a una tablet activada.
import qrcode from 'qrcode-generator';
import { brunch } from '../data/brunch';
import { $, llamarApi, mensajeRed } from './brunch-comun';
import { CLAVE_LOCAL } from './brunch';

const valida = new RegExp(brunch.habitacion.patron);

// "301-305, 410" → ['301','302','303','304','305','410']
export function leerHabitaciones(texto: string) {
  const lista: string[] = [];
  for (const parte of texto.split(/[,\s;]+/).filter(Boolean)) {
    const rango = /^(\d{3,4})-(\d{3,4})$/.exec(parte);
    if (rango) {
      const [a, b] = [Number(rango[1]), Number(rango[2])];
      if (b < a || b - a > 200) throw new Error(`Rango no válido: ${parte}`);
      for (let n = a; n <= b; n++) if (valida.test(String(n))) lista.push(String(n));
    } else if (valida.test(parte)) lista.push(parte);
    else throw new Error(`Habitación no válida: ${parte}`);
  }
  return [...new Set(lista)];
}

function dibujarQr(lienzo: HTMLCanvasElement, texto: string) {
  const qr = qrcode(0, 'M');
  qr.addData(texto); qr.make();
  const n = qr.getModuleCount(), margen = 4, lado = lienzo.width / (n + margen * 2);
  const ctx = lienzo.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.fillStyle = '#000000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) ctx.fillRect(Math.floor((x + margen) * lado), Math.floor((y + margen) * lado), Math.ceil(lado), Math.ceil(lado));
}

export function initQr() {
  const raiz = document.querySelector<HTMLElement>('[data-qr]');
  if (!raiz) return;
  const api = raiz.dataset.api || '';
  const form = $<HTMLFormElement>(raiz, '[data-form-qr]');
  const estado = $(raiz, '[data-estado-qr]');
  const hoja = $(raiz, '[data-hoja]');
  const plantilla = $<HTMLTemplateElement>(raiz, '[data-plantilla-qr]');
  const imprimir = $<HTMLButtonElement>(raiz, '[data-imprimir]');
  const clave = localStorage.getItem(CLAVE_LOCAL) || '';
  if (api && !clave) {
    estado.textContent = 'Primero activa este dispositivo en /hotel/breakfast.';
    estado.className = 'brunch-aviso brunch-aviso--alerta';
  }
  imprimir.addEventListener('click', () => window.print());
  form.addEventListener('submit', async e => {
    e.preventDefault();
    estado.textContent = ''; estado.className = 'brunch-aviso';
    try {
      const habitaciones = leerHabitaciones($<HTMLTextAreaElement>(form, '#habitaciones').value);
      if (!habitaciones.length) throw new Error('Escribe al menos una habitación.');
      let codigos: { habitacion: string; codigo: string }[];
      if (!api) codigos = habitaciones.map(habitacion => ({ habitacion, codigo: 'MODO-DE-PRUEBA' }));
      else {
        const r = await llamarApi<{ codigos: typeof codigos }>(api, '/barra/codigos', { habitaciones }, clave);
        if (!r.ok) throw new Error(r.json.error || 'No se pudieron generar los códigos.');
        codigos = r.json.codigos;
      }
      hoja.replaceChildren(...codigos.map(({ habitacion, codigo }) => {
        const nodo = plantilla.content.firstElementChild!.cloneNode(true) as HTMLElement;
        const url = new URL('/hotel/brunch', location.origin);
        url.searchParams.set('h', habitacion); url.searchParams.set('c', codigo);
        dibujarQr($<HTMLCanvasElement>(nodo, 'canvas'), url.href);
        $(nodo, '[data-hab]').textContent = `Habitación ${habitacion}`;
        return nodo;
      }));
      imprimir.hidden = false;
      estado.textContent = `${codigos.length} QR listos${api ? '' : ' (modo de prueba: estos QR no funcionan)'}.`;
    } catch (err) {
      estado.textContent = mensajeRed(err); estado.className = 'brunch-aviso brunch-aviso--error';
    }
  });
}
