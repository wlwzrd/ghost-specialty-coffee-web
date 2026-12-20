// 404 "Muele el 404": granos de café dibujados en un <canvas> que forman el número.
// - Al pasar el cursor o el dedo, los granos se apartan y vuelven a su sitio.
// - Al hacer clic en el lienzo o en "Moler los granos", caen al portafiltro y se muelen.
// - Con "reducir movimiento" los granos quedan quietos formando el 404 y moler no anima.
// Los granos se dibujan con código (sin fotos), así no dependen de imágenes con licencia.

type Estado = 'casa' | 'cae' | 'molido';
interface Grano {
  x: number; y: number; vx: number; vy: number;
  hx: number; hy: number; a: number; ha: number;
  s: number; sprite: number;
  estado: Estado; t0: number; dur: number; sx: number; sy: number; sa: number;
}
interface Polvo { x: number; y: number; vy: number; tx: number; ty: number; r: number; c: string }

const TONOS = [
  ['#6B3E26', '#3B2014'],
  ['#5A321E', '#2E180D'],
  ['#7A4A2E', '#43261A'],
  ['#4F2B19', '#26140B'],
];

// Dibuja un grano visto desde arriba (óvalo con la hendidura en S) en un canvas aparte.
function crearSprite(largo: number, [claro, oscuro]: string[], dpr: number): HTMLCanvasElement {
  const ancho = largo * 0.72;
  const c = document.createElement('canvas');
  c.width = Math.ceil(largo * dpr); c.height = Math.ceil(largo * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  g.translate(largo / 2, largo / 2);
  const grad = g.createRadialGradient(-ancho * 0.18, -largo * 0.2, largo * 0.05, 0, 0, largo * 0.55);
  grad.addColorStop(0, claro); grad.addColorStop(1, oscuro);
  g.fillStyle = grad;
  g.beginPath(); g.ellipse(0, 0, ancho / 2, largo / 2 * 0.96, 0, 0, Math.PI * 2); g.fill();
  // Hendidura central en S.
  g.strokeStyle = 'rgba(20,10,5,.85)';
  g.lineWidth = Math.max(1, largo * 0.07);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0, -largo * 0.4);
  g.bezierCurveTo(ancho * 0.22, -largo * 0.15, -ancho * 0.22, largo * 0.15, 0, largo * 0.4);
  g.stroke();
  // Brillo suave.
  g.fillStyle = 'rgba(255,240,220,.14)';
  g.beginPath(); g.ellipse(-ancho * 0.2, -largo * 0.18, ancho * 0.12, largo * 0.2, -0.3, 0, Math.PI * 2); g.fill();
  return c;
}

// Puntos dentro del texto "404", muestreados en una rejilla con un poco de azar.
function puntosDelTexto(w: number, h: number, paso: number): { x: number; y: number }[] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  // "404" en Arial Bold mide cerca de 1,7 veces su tamaño de letra de ancho.
  const tam = Math.min(w / 1.85, h * 0.7);
  g.fillStyle = '#000';
  g.font = `bold ${tam}px Arial, Helvetica, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('404', w / 2, h * 0.42);
  const datos = g.getImageData(0, 0, c.width, c.height).data;
  const puntos: { x: number; y: number }[] = [];
  for (let y = paso / 2; y < h; y += paso) {
    const fila = Math.round(y / paso) % 2 ? paso / 2 : 0;
    for (let x = paso / 2 + fila; x < w; x += paso) {
      const i = (Math.floor(y) * c.width + Math.floor(x)) * 4 + 3;
      if (datos[i] > 128) puntos.push({ x: x + (Math.random() - 0.5) * paso * 0.3, y: y + (Math.random() - 0.5) * paso * 0.3 });
    }
  }
  return puntos;
}

const facilitar = (t: number) => t * t * (3 - 2 * t);

export function initGranos404(): void {
  const raiz = document.querySelector<HTMLElement>('[data-granos404]');
  const lienzo = raiz?.querySelector<HTMLCanvasElement>('canvas');
  const boton = document.querySelector<HTMLButtonElement>('[data-granos404-moler]');
  const aviso = document.querySelector<HTMLElement>('[data-granos404-aviso]');
  if (!raiz || !lienzo || !boton || !aviso) return;
  const g = lienzo.getContext('2d');
  if (!g) return;

  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)');
  let w = 0, h = 0, dpr = 1, largo = 12;
  let sprites: HTMLCanvasElement[] = [];
  let granos: Grano[] = [];
  let polvo: Polvo[] = [];
  let molido = false;
  let animando = false;
  const puntero = { x: -9999, y: -9999, activo: false };

  // Posición del portafiltro: abajo al centro.
  const porta = () => ({ x: w / 2, y: h * 0.86, r: Math.min(w * 0.16, 110) });

  function construir() {
    const caja = lienzo!.getBoundingClientRect();
    w = caja.width; h = caja.height;
    if (!w || !h) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    lienzo!.width = Math.round(w * dpr); lienzo!.height = Math.round(h * dpr);
    const paso = Math.max(7, Math.min(w, h * 1.6) / 52);
    largo = paso * 1.3;
    sprites = TONOS.map(t => crearSprite(largo, t, dpr));
    granos = puntosDelTexto(w, h, paso).map(p => {
      const ha = Math.random() * Math.PI * 2;
      return {
        x: p.x, y: p.y, vx: 0, vy: 0, hx: p.x, hy: p.y, a: ha, ha,
        s: 0.85 + Math.random() * 0.3, sprite: Math.floor(Math.random() * sprites.length),
        estado: 'casa', t0: 0, dur: 0, sx: 0, sy: 0, sa: 0,
      };
    });
    polvo = [];
    molido = false;
    boton!.textContent = 'Moler los granos';
    aviso!.textContent = '';
    dibujar();
  }

  function dibujarPortafiltro() {
    const { x, y, r } = porta();
    g!.save();
    // Mango.
    g!.fillStyle = '#111111';
    g!.beginPath(); g!.roundRect(x + r * 0.85, y - r * 0.12, r * 1.2, r * 0.24, r * 0.12); g!.fill();
    // Canasta metálica.
    const met = g!.createLinearGradient(x - r, 0, x + r, 0);
    met.addColorStop(0, '#8C8C8C'); met.addColorStop(0.5, '#D9D9D9'); met.addColorStop(1, '#7A7A7A');
    g!.fillStyle = met;
    g!.beginPath(); g!.ellipse(x, y, r, r * 0.32, 0, 0, Math.PI * 2); g!.fill();
    g!.fillStyle = '#2A2A2A';
    g!.beginPath(); g!.ellipse(x, y, r * 0.84, r * 0.25, 0, 0, Math.PI * 2); g!.fill();
    g!.restore();
  }

  function dibujar() {
    g!.setTransform(dpr, 0, 0, dpr, 0, 0);
    g!.clearRect(0, 0, w, h);
    const mostrarPorta = granos.some(b => b.estado !== 'casa') || polvo.length > 0;
    if (mostrarPorta) dibujarPortafiltro();
    for (const p of polvo) {
      g!.fillStyle = p.c;
      g!.beginPath(); g!.arc(p.x, p.y, p.r, 0, Math.PI * 2); g!.fill();
    }
    for (const b of granos) {
      if (b.estado === 'molido') continue;
      const sp = sprites[b.sprite];
      const l = largo * b.s;
      g!.save();
      g!.translate(b.x, b.y); g!.rotate(b.a);
      g!.drawImage(sp, -l / 2, -l / 2, l, l);
      g!.restore();
    }
  }

  // Al llegar al portafiltro, cada grano se vuelve un poco de molido que se apila en la canasta.
  function moler(b: Grano) {
    b.estado = 'molido';
    const { x, y, r } = porta();
    const n = quieto.matches ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * r * 0.78;
      const altura = Math.min(polvo.length / 260, 1) * r * 0.22;
      polvo.push({
        x: b.x, y: b.y, vy: 0,
        tx: x + Math.cos(ang) * dist, ty: y + Math.sin(ang) * dist * 0.28 - altura * (1 - dist / r),
        r: 0.8 + Math.random() * 1.4,
        c: TONOS[Math.floor(Math.random() * TONOS.length)][Math.random() < 0.5 ? 0 : 1],
      });
    }
  }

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
        const { x, y, r } = porta();
        const k = facilitar(Math.min(t, 1));
        const destX = x + (Math.random() - 0.5) * r * 0.1;
        // Curva: sube un poco y cae al centro de la canasta.
        const cx = (b.sx + x) / 2, cy = Math.min(b.sy, y) - h * 0.12;
        b.x = (1 - k) * (1 - k) * b.sx + 2 * (1 - k) * k * cx + k * k * destX;
        b.y = (1 - k) * (1 - k) * b.sy + 2 * (1 - k) * k * cy + k * k * (y - r * 0.05);
        b.a = b.sa + k * 6;
        if (t >= 1) moler(b);
      }
    }
    for (const p of polvo) {
      const dx = p.tx - p.x, dy = p.ty - p.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.3) { p.x += dx * 0.18; p.y += dy * 0.18; vivo = true; }
    }
    if (molido && !granos.some(b => b.estado === 'cae') && !aviso!.textContent) {
      aviso!.textContent = 'Molido. Esta página no existía, pero el café sí: ¿volvemos a la barra?';
      boton!.textContent = 'Otra vez';
      boton!.disabled = false;
    }
    dibujar();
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
    const ahora = performance.now();
    if (quieto.matches) {
      // Sin animación: los granos pasan directo a molido y se muestra el resultado.
      for (const b of granos) moler(b);
      for (const p of polvo) { p.x = p.tx; p.y = p.ty; }
      dibujar();
      aviso!.textContent = 'Molido. Esta página no existía, pero el café sí: ¿volvemos a la barra?';
      boton!.textContent = 'Otra vez';
      boton!.disabled = false;
      return;
    }
    // Caen por orden de cercanía al portafiltro, de a poco, como al vaciar el molino.
    const { x, y } = porta();
    const orden = [...granos].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    orden.forEach((b, i) => {
      b.estado = 'cae'; b.sx = b.x; b.sy = b.y; b.sa = b.a;
      b.t0 = ahora + i * (1400 / orden.length) + Math.random() * 120;
      b.dur = 650 + Math.random() * 350;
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

  // Solo se rearma si el lienzo cambia de verdad (girar el teléfono, cambiar la ventana),
  // no por pequeños saltos de alto como el que da el aviso al aparecer.
  let espera = 0;
  new ResizeObserver(() => {
    clearTimeout(espera);
    espera = window.setTimeout(() => {
      const caja = lienzo.getBoundingClientRect();
      if (Math.abs(caja.width - w) > 2 || Math.abs(caja.height - h) > 80) construir();
      else if (caja.height !== h) { h = caja.height; lienzo.height = Math.round(h * dpr); dibujar(); }
    }, 120);
  }).observe(lienzo);
  construir();
}
