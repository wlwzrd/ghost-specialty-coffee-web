// Coverflow de "Café para llevar": la bolsa activa al centro, las vecinas detrás (circular).
// Flechas, teclado (← →), clic en una bolsa vecina y deslizar con el dedo o el mouse.
export function initCoverflow(): void {
  document.querySelectorAll<HTMLElement>('[data-coverflow]').forEach(raiz => {
    const pista = raiz.querySelector<HTMLElement>('[data-coverflow-pista]');
    const controles = raiz.querySelector<HTMLElement>('[data-coverflow-controles]');
    const anterior = raiz.querySelector<HTMLButtonElement>('[data-coverflow-anterior]');
    const siguiente = raiz.querySelector<HTMLButtonElement>('[data-coverflow-siguiente]');
    const contador = raiz.querySelector<HTMLElement>('[data-coverflow-contador]');
    const items = [...raiz.querySelectorAll<HTMLElement>('[data-coverflow-item]')];
    if (!pista || !controles || !anterior || !siguiente || !contador || items.length < 2) return;
    const n = items.length;
    let activo = 0;

    const pintar = () => {
      items.forEach((it, i) => {
        let pos = (i - activo + n) % n;
        if (pos > n / 2) pos -= n;
        it.dataset.pos = String(Math.max(-2, Math.min(2, pos)));
        it.setAttribute('aria-hidden', String(pos !== 0));
      });
      contador.textContent = `${activo + 1} / ${n}`;
    };
    const ir = (i: number) => { activo = (i + n) % n; pintar(); };

    raiz.classList.add('cafes--coverflow');
    controles.hidden = false;
    anterior.addEventListener('click', () => ir(activo - 1));
    siguiente.addEventListener('click', () => ir(activo + 1));
    pista.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); ir(activo + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); ir(activo - 1); }
    });
    items.forEach((it, i) => it.querySelector('.cafe-bolsa')?.addEventListener('click', () => { if (i !== activo) ir(i); }));

    let x0: number | null = null;
    let arrastre = false;
    pista.addEventListener('pointerdown', e => { x0 = e.clientX; arrastre = false; });
    pista.addEventListener('pointerup', e => {
      if (x0 === null) return;
      const dx = e.clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) { arrastre = true; ir(activo + (dx < 0 ? 1 : -1)); }
    });
    pista.addEventListener('pointercancel', () => { x0 = null; });
    // Un arrastre no cuenta como clic en la bolsa vecina.
    pista.addEventListener('click', e => { if (arrastre) { e.stopPropagation(); arrastre = false; } }, true);
    pintar();
  });
}
