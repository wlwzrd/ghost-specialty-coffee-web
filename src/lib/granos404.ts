// 404 "Muele el 404": granos de café reales (fotos de Ghost, /images/granos/) que forman el número.
// - Al pasar el cursor o el dedo, los granos se apartan y vuelven a su sitio.
// - Al hacer clic en el lienzo o en "Moler los granos", los granos caen girando al centro y entra
//   el clip real de la molienda (public/motion/molida*.mp4), que termina en la taza con café molido.
// - Con "reducir movimiento" los granos quedan quietos y moler muestra directo la foto final.

type Estado = 'casa' | 'cae' | 'fuera';
interface Grano {
  x: number; y: number; vx: number; vy: number;
  hx: number; hy: number; a: number; ha: number;
  s: number; sprite: number;
  estado: Estado; t0: number; dur: number; sx: number; sy: number; sa: number;
}

const FOTOS = [1, 2, 3, 4, 5].map(i => `/images/granos/grano-${i}.webp`);
const INICIO_CLIP = 1.8; // segundos: el clip arranca con la taza vacía, justo antes de que caiga el molido.
const MENSAJE = 'Recién molido. Esta página no existía, pero el café sí. ¿Nos vemos en la barra?';

const facilitar = (t: number) => t * t * (3 - 2 * t);

// Azar con semilla fija: el 404 sale siempre igual, así coincide con el primer cuadro del video de la molienda.
let semilla = 404;
function azar(): number {
  semilla = (semilla + 0x6D2B79F5) | 0;
  let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function cargar(src: string): Promise<HTMLImageElement | null> {
  return new Promise(ok => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = src;
  });
}

// Puntos dentro del texto "404", muestreados en una rejilla con un poco de azar.
function puntosDelTexto(w: number, h: number, paso: number): { x: number; y: number }[] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const tam = Math.min(w / 1.85, h * 0.78);
  g.fillStyle = '#000';
  g.font = `bold ${tam}px Arial, Helvetica, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('404', w / 2, h * 0.5);
  const datos = g.getImageData(0, 0, c.width, c.height).data;
  const puntos: { x: number; y: number }[] = [];
  for (let y = paso / 2; y < h; y += paso) {
    const fila = Math.round(y / paso) % 2 ? paso / 2 : 0;
    for (let x = paso / 2 + fila; x < w; x += paso) {
      const i = (Math.floor(y) * c.width + Math.floor(x)) * 4 + 3;
      if (datos[i] > 128) puntos.push({ x: x + (azar() - 0.5) * paso * 0.3, y: y + (azar() - 0.5) * paso * 0.3 });
    }
  }
  return puntos;
}

export function initGranos404(): void {
  const raiz = document.querySelector<HTMLElement>('[data-granos404]');
  const lienzo = raiz?.querySelector<HTMLCanvasElement>('canvas');
  const clip = raiz?.querySelector<HTMLElement>('[data-granos404-clip]');
  const video = clip?.querySelector<HTMLVideoElement>('video');
  const final = clip?.querySelector<HTMLImageElement>('img');
  const boton = document.querySelector<HTMLButtonElement>('[data-granos404-moler]');
  const aviso = document.querySelector<HTMLElement>('[data-granos404-aviso]');
  const pista = document.querySelector<HTMLElement>('.granos404-pista');
  if (!raiz || !lienzo || !clip || !video || !final || !boton || !aviso) return;
  const g = lienzo.getContext('2d');
  if (!g) return;

  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)');
  const movil = window.matchMedia('(max-width: 760px)');
  let w = 0, h = 0, dpr = 1, largo = 14;
  let fotos: HTMLImageElement[] = [];
  let granos: Grano[] = [];
  let molido = false;
  let animando = false;
  const puntero = { x: -9999, y: -9999, activo: false };

  function construir() {
    semilla = 404;
    const caja = lienzo!.getBoundingClientRect();
    w = caja.width; h = caja.height;
    if (!w || !h) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    lienzo!.width = Math.round(w * dpr); lienzo!.height = Math.round(h * dpr);
    const paso = Math.max(8, Math.min(w, h * 1.7) / 48);
    largo = paso * 1.35;
    granos = puntosDelTexto(w, h, paso).map(p => {
      const ha = azar() * Math.PI * 2;
      return {
        x: p.x, y: p.y, vx: 0, vy: 0, hx: p.x, hy: p.y, a: ha, ha,
        s: 0.85 + azar() * 0.3, sprite: Math.floor(azar() * Math.max(fotos.length, 1)),
        estado: 'casa', t0: 0, dur: 0, sx: 0, sy: 0, sa: 0,
      };
    });
    molido = false;
    clip!.classList.remove('visible', 'final');
    video!.pause();
    lienzo!.classList.remove('apagado');
    boton!.textContent = 'Moler los granos';
    boton!.disabled = false;
    aviso!.textContent = '';
    if (pista) pista.hidden = false;
    dibujar();
  }

  function dibujarGrano(b: Grano, escala = 1, alfa = 1) {
    const l = largo * b.s * escala;
    g!.save();
    g!.globalAlpha = alfa;
    g!.translate(b.x, b.y); g!.rotate(b.a);
    const f = fotos[b.sprite];
    if (f) {
      const k = l / Math.max(f.naturalWidth, f.naturalHeight);
      const fw = f.naturalWidth * k, fh = f.naturalHeight * k;
      g!.drawImage(f, -fw / 2, -fh / 2, fw, fh);
    } else {
      g!.fillStyle = '#4F2B19';
      g!.beginPath(); g!.ellipse(0, 0, l * 0.36, l * 0.48, 0, 0, Math.PI * 2); g!.fill();
    }
    g!.restore();
  }

  function dibujar(ahora = performance.now()) {
    g!.setTransform(dpr, 0, 0, dpr, 0, 0);
    g!.clearRect(0, 0, w, h);
    for (const b of granos) {
      if (b.estado === 'fuera') continue;
      if (b.estado === 'cae') {
        const t = Math.max(0, Math.min(1, (ahora - b.t0) / b.dur));
        dibujarGrano(b, 1 - t * 0.7, t > 0.75 ? (1 - t) / 0.25 : 1);
      } else dibujarGrano(b);
    }
  }

  function mostrarClip() {
    clip!.classList.add('visible');
    if (quieto.matches) { terminar(); return; }
    const src = movil.matches ? '/motion/molida-movil.mp4' : '/motion/molida.mp4';
    // Si el video no arranca (red lenta, formato no soportado), se muestra la foto final.
    const respaldo = window.setTimeout(terminar, 5000);
    video!.addEventListener('playing', () => clearTimeout(respaldo), { once: true });
    const arrancar = () => {
      video!.currentTime = INICIO_CLIP;
      video!.play().catch(() => { clearTimeout(respaldo); terminar(); });
    };
    if (video!.getAttribute('src') === src && video!.readyState >= 1) { arrancar(); return; }
    video!.preload = 'auto';
    video!.src = src;
    video!.addEventListener('loadedmetadata', arrancar, { once: true });
    video!.load();
  }

  function terminar() {
    if (!molido || aviso!.textContent) return;
    clip!.classList.add('final');
    aviso!.textContent = MENSAJE;
    boton!.textContent = 'Otra vez';
    boton!.disabled = false;
  }
  video.addEventListener('ended', terminar);
  video.addEventListener('error', terminar);

  function paso(ahora: number) {
    let vivo = false;
    for (const b of granos) {
      if (b.estado === 'casa') {
        let fx = (b.hx - b.x) * 0.05, fy = (b.hy - b.y) * 0.05;
        if (puntero.activo) {
          const dx = b.x - puntero.x, dy = b.y - puntero.y;
          const d2 = dx * dx + dy * dy, radio = Math.max(70, w * 0.07);
          if (d2 < radio * radio && d2 > 0.01) {
            const d = Math.sqrt(d2), f = (1 - d / radio) * 6;
            fx += dx / d * f; fy += dy / d * f;
          }
        }
        b.vx = (b.vx + fx) * 0.82; b.vy = (b.vy + fy) * 0.82;
        b.x += b.vx; b.y += b.vy;
        b.a += (b.ha - b.a) * 0.05 + b.vx * 0.02;
        if (Math.abs(b.vx) + Math.abs(b.vy) > 0.02 || Math.abs(b.x - b.hx) + Math.abs(b.y - b.hy) > 0.3) vivo = true;
      } else if (b.estado === 'cae') {
        vivo = true;
        const t = (ahora - b.t0) / b.dur;
        if (t < 0) continue;
        // Espiral hacia el centro, como el café que entra al molino.
        const k = facilitar(Math.min(t, 1));
        const ang0 = Math.atan2(b.sy - h / 2, b.sx - w / 2);
        const r0 = Math.hypot(b.sx - w / 2, b.sy - h / 2);
        const ang = ang0 + k * 2.2, r = r0 * (1 - k);
        b.x = w / 2 + Math.cos(ang) * r; b.y = h / 2 + Math.sin(ang) * r;
        b.a = b.sa + k * 8;
        if (t >= 1) b.estado = 'fuera';
      }
    }
    if (molido && !clip!.classList.contains('visible') && granos.filter(b => b.estado !== 'fuera').length < granos.length * 0.25) {
      lienzo!.classList.add('apagado');
      mostrarClip();
    }
    dibujar(ahora);
    if (vivo || puntero.activo) requestAnimationFrame(paso);
    else animando = false;
  }

  function animar() {
    if (animando) return;
    animando = true;
    requestAnimationFrame(paso);
  }

  function empezarMolienda() {
    if (molido) { construir(); return; }
    molido = true;
    boton!.disabled = true;
    puntero.activo = false;
    if (pista) pista.hidden = true;
    if (quieto.matches) {
      for (const b of granos) b.estado = 'fuera';
      dibujar();
      lienzo!.classList.add('apagado');
      mostrarClip();
      return;
    }
    // Primero los de afuera, que giran hacia el centro.
    const ahora = performance.now();
    const orden = [...granos].sort((a, b) => Math.hypot(b.x - w / 2, b.y - h / 2) - Math.hypot(a.x - w / 2, a.y - h / 2));
    orden.forEach((b, i) => {
      b.estado = 'cae'; b.sx = b.x; b.sy = b.y; b.sa = b.a;
      b.t0 = ahora + i * (900 / orden.length) + Math.random() * 100;
      b.dur = 700 + Math.random() * 300;
    });
    animar();
  }

  const mover = (e: PointerEvent) => {
    if (quieto.matches || molido) return;
    const caja = lienzo.getBoundingClientRect();
    puntero.x = e.clientX - caja.left; puntero.y = e.clientY - caja.top; puntero.activo = true;
    animar();
  };
  const salir = () => { puntero.activo = false; puntero.x = puntero.y = -9999; };

  lienzo.addEventListener('pointermove', mover);
  lienzo.addEventListener('pointerdown', mover);
  lienzo.addEventListener('pointerleave', salir);
  lienzo.addEventListener('pointercancel', salir);
  lienzo.addEventListener('click', () => { if (!molido) empezarMolienda(); });
  boton.addEventListener('click', empezarMolienda);
  boton.hidden = false;

  let espera = 0;
  new ResizeObserver(() => {
    clearTimeout(espera);
    espera = window.setTimeout(() => {
      if (molido) return;
      const caja = lienzo.getBoundingClientRect();
      if (Math.abs(caja.width - w) > 2 || Math.abs(caja.height - h) > 2) construir();
    }, 120);
  }).observe(lienzo);

  Promise.all(FOTOS.map(cargar)).then(lista => {
    fotos = lista.filter((f): f is HTMLImageElement => !!f);
    construir();
  });
}
