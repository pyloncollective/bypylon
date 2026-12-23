/* Links page: once the film is out, the TV skips through silent clips of it (js/film.js says when).
   The still underneath stays up if the video can't play, or if the visitor prefers less motion. */
(() => {
  const film = document.getElementById('film');
  const video = document.getElementById('filmLoop');
  if (!film || !video) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let out = false;
  let visible = true;
  video.muted = true;
  video.addEventListener('playing', () => video.classList.add('is-playing'));

  const update = () => {
    if (!out) return;
    if (visible) video.play().catch(() => {}); // blocked, for example in Low Power Mode: the still stays
    else video.pause();
  };

  film.addEventListener('film:soon', () => { video.preload = 'auto'; }, { once: true });
  film.addEventListener('film:out', () => { out = true; update(); }, { once: true });
  // A tap anywhere is enough for a browser that blocked it
  document.addEventListener('touchend', () => { if (video.paused) update(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(video);
  }
})();
