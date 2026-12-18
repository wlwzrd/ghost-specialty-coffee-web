// En la portada la barra va transparente mientras se ve el recorrido y se vuelve sólida después.
export function initNavbar(): void {
  const mast = document.querySelector<HTMLElement>('[data-mast]');
  const historia = document.querySelector<HTMLElement>('[data-historia]');
  if (!mast || !historia) return;
  const actualizar = () => {
    const fin = historia.getBoundingClientRect().bottom;
    mast.classList.toggle('mast-barra--solida', fin <= mast.offsetHeight);
  };
  addEventListener('scroll', actualizar, { passive: true });
  addEventListener('resize', actualizar);
  actualizar();
}
