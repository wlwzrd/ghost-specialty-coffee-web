'use strict';
// The video has no network source until the visitor activates the accessible link.
const action = document.querySelector('#play-latte');
if (action && document.createElement('video').canPlayType('video/mp4')) {
  action.addEventListener('click', event => {
    if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.muted = true;
    video.preload = 'none';
    video.poster = '/cafe-assets/vertido.webp';
    video.setAttribute('aria-label', 'El vertido de leche sobre el espresso');
    video.src = action.href;
    video.addEventListener('error', () => {
      const fallback = action.cloneNode(true);
      fallback.removeAttribute('id');
      video.replaceWith(fallback);
    }, {once:true});
    video.tabIndex = 0;
    document.querySelector('#latte-film').replaceChildren(video);
    video.focus();
    // This play occurs only in direct response to the click or keyboard activation.
    void video.play().catch(() => {});
  });
}
