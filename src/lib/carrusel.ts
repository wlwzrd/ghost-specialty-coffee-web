// Carrusel de "Café para llevar": flechas, contador y teclado sobre una fila con scroll-snap.
export function initCarrusel(): void {
  document.querySelectorAll<HTMLElement>('[data-carrusel]').forEach(raiz => {
    const pista = raiz.querySelector<HTMLElement>('[data-carrusel-pista]');
    const controles = raiz.querySelector<HTMLElement>('[data-carrusel-controles]');
    const anterior = raiz.querySelector<HTMLButtonElement>('[data-carrusel-anterior]');
    const siguiente = raiz.querySelector<HTMLButtonElement>('[data-carrusel-siguiente]');
    const contador = raiz.querySelector<HTMLElement>('[data-carrusel-contador]');
    const items = [...raiz.querySelectorAll<HTMLElement>('[data-carrusel-item]')];
    if (!pista || !controles || !anterior || !siguiente || !contador || !items.length) return;
    controles.hidden = false;
    const suave = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

    const actual = () => {
      const inicio = pista.getBoundingClientRect().left + parseFloat(getComputedStyle(pista).paddingLeft);
      let mejor = 0, dist = Infinity;
      items.forEach((it, i) => { const d = Math.abs(it.getBoundingClientRect().left - inicio); if (d < dist) { dist = d; mejor = i; } });
      return mejor;
    };
    const ir = (i: number) => {
      const it = items[Math.max(0, Math.min(items.length - 1, i))];
      pista.scrollTo({ left: it.offsetLeft - items[0].offsetLeft, behavior: suave as ScrollBehavior });
    };
    const actualizar = () => {
      const caja = pista.getBoundingClientRect();
      const visibles = items.map((it, i) => ({ r: it.getBoundingClientRect(), i }))
        .filter(({ r }) => r.left >= caja.left - 2 && r.right <= caja.right + 2).map(v => v.i + 1);
      const a = visibles[0] ?? actual() + 1, b = visibles[visibles.length - 1] ?? a;
      contador.textContent = a === b ? `${a} / ${items.length}` : `${a}–${b} / ${items.length}`;
      anterior.disabled = pista.scrollLeft <= 4;
      siguiente.disabled = pista.scrollLeft + pista.clientWidth >= pista.scrollWidth - 4;
    };
    anterior.addEventListener('click', () => ir(actual() - 1));
    siguiente.addEventListener('click', () => ir(actual() + 1));
    pista.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); ir(actual() + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); ir(actual() - 1); }
    });
    let pendiente = false;
    pista.addEventListener('scroll', () => {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(() => { pendiente = false; actualizar(); });
    }, { passive: true });
    addEventListener('resize', actualizar);
    actualizar();
  });
}
