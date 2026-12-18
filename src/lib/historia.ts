// Convierte la sección [data-historia] en una escena fija cuyos videos avanzan con el scroll (GSAP ScrollTrigger)
// y suaviza el scroll de toda la página (Lenis). Con "reducir movimiento" o sin soporte de MP4 no hace nada:
// la sección se queda como lista de capítulos con fotos fijas.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

const ALTO_CAPITULO = 1.3; // pantallas de scroll por capítulo
const FUNDIDO = 0.18; // parte del capítulo anterior en la que entra el siguiente

export function initHistoria(): void {
  const seccion = document.querySelector<HTMLElement>('[data-historia]');
  const pista = seccion?.querySelector<HTMLElement>('[data-historia-pista]');
  if (!seccion || !pista) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!document.createElement('video').canPlayType('video/mp4')) return;

  gsap.registerPlugin(ScrollTrigger);
  const movil = matchMedia('(max-width: 760px)').matches;
  const capitulos = [...seccion.querySelectorAll<HTMLElement>('[data-capitulo]')];
  const pasos = [...seccion.querySelectorAll<HTMLElement>('[data-paso]')];

  // Un <video> por clip, sin descargar hasta que el capítulo esté cerca.
  const videos = capitulos.map(capitulo => [...capitulo.querySelectorAll<HTMLElement>('[data-clip]')].map(figura => {
    const nombre = figura.dataset.clip!;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'none';
    video.poster = `/motion/${nombre}-inicio.webp`;
    video.setAttribute('aria-hidden', 'true');
    video.dataset.src = `/motion/${nombre}${movil ? '-movil' : ''}.mp4`;
    figura.classList.add('con-video');
    figura.prepend(video);
    return video;
  }));

  const cargar = (i: number) => {
    for (const video of videos[i] ?? []) {
      if (!video.dataset.src) continue;
      video.src = video.dataset.src;
      delete video.dataset.src;
      video.preload = 'auto';
      video.load();
      // iOS no descarga cuadros hasta que el video se reproduce una vez.
      void video.play().then(() => video.pause()).catch(() => {});
    }
  };

  // Llevar cada video al cuadro que pide el scroll, como mucho una vez por cuadro de pantalla.
  const objetivo = new Map<HTMLVideoElement, number>();
  let pendiente = false;
  const buscar = () => {
    pendiente = false;
    for (const [video, avance] of objetivo) {
      if (video.readyState < 1 || !video.duration) continue;
      const t = Math.min(avance * video.duration, video.duration - 0.05);
      if (Math.abs(video.currentTime - t) > 0.02) video.currentTime = t;
    }
  };
  const mover = (video: HTMLVideoElement, avance: number) => {
    objetivo.set(video, avance);
    if (!pendiente) { pendiente = true; requestAnimationFrame(buscar); }
  };
  for (const lista of videos) for (const video of lista) video.addEventListener('loadedmetadata', buscar);

  seccion.classList.add('historia--motion');
  pista.style.height = `${(capitulos.length * ALTO_CAPITULO + 1) * 100}vh`;

  const portada = seccion.querySelector<HTMLElement>('[data-portada]');
  const textos = capitulos.map(c => c.querySelector<HTMLElement>('[data-capitulo-texto]'));
  const tl = gsap.timeline({ defaults: { ease: 'none' } });
  // La portada se va con el primer tramo del scroll y deja entrar el texto de la Siembra.
  if (portada) tl.to(portada, { autoAlpha: 0, y: -40, duration: 0.16, ease: 'power1.in' }, 0.04);
  const listaPasos = seccion.querySelector<HTMLElement>('.historia-pasos');
  if (listaPasos) tl.fromTo(listaPasos, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.12 }, 0.12);
  capitulos.forEach((capitulo, i) => {
    if (i > 0) tl.fromTo(capitulo, { autoAlpha: 0 }, { autoAlpha: 1, duration: FUNDIDO }, i - FUNDIDO);
    const avance = { t: 0 };
    tl.to(avance, { t: 1, duration: 1, onUpdate: () => videos[i].forEach(v => mover(v, avance.t)) }, i);
    const texto = textos[i];
    if (!texto) return;
    tl.fromTo(texto, { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.15, ease: 'power2.out' }, i === 0 ? 0.22 : i + 0.04);
    if (i < capitulos.length - 1) tl.to(texto, { autoAlpha: 0, y: -20, duration: 0.12, ease: 'power2.in' }, i + 1 - FUNDIDO - 0.1);
  });

  let actual = -1;
  ScrollTrigger.create({
    trigger: pista,
    start: 'top top',
    end: 'bottom bottom',
    animation: tl,
    scrub: 0.4,
    onUpdate: self => {
      const i = Math.min(capitulos.length - 1, Math.floor(self.progress * capitulos.length));
      if (i === actual) return;
      actual = i;
      cargar(i); cargar(i + 1); cargar(i + 2);
      pasos.forEach((paso, j) => paso.classList.toggle('activo', j === i));
    },
  });
  // Empieza a descargar los dos primeros capítulos cuando la sección se acerca.
  ScrollTrigger.create({ trigger: seccion, start: 'top bottom+=60%', once: true, onEnter: () => { cargar(0); cargar(1); } });
  pasos[0]?.classList.add('activo');

  const lenis = new Lenis({ anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(time => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}
