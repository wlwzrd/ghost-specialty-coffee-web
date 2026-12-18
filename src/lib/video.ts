// El video no se descarga hasta que el visitante activa el enlace accesible "Reproducir".
// Marcado esperado: un contenedor [data-video-film] con un enlace [data-video-play] al .mp4.
export function initVideo(root: ParentNode = document): void {
  if (!document.createElement('video').canPlayType('video/mp4')) return;
  for (const film of root.querySelectorAll<HTMLElement>('[data-video-film]')) {
    const action = film.querySelector<HTMLAnchorElement>('[data-video-play]');
    if (!action) continue;
    action.addEventListener('click', event => {
      if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      const video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.muted = true;
      video.preload = 'none';
      if (film.dataset.poster) video.poster = film.dataset.poster;
      if (film.dataset.label) video.setAttribute('aria-label', film.dataset.label);
      video.src = action.href;
      video.addEventListener('error', () => {
        const fallback = action.cloneNode(true) as HTMLAnchorElement;
        fallback.removeAttribute('id');
        video.replaceWith(fallback);
      }, { once: true });
      video.tabIndex = 0;
      film.replaceChildren(video);
      video.focus();
      // Solo se reproduce como respuesta directa al clic o al teclado.
      void video.play().catch(() => {});
    });
  }
}
