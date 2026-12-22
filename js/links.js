/* Links page intro: the website's logo flash, sped up, then the sweater logo opens like a cardigan.
   A tap skips it. If the sweater image is slow, the page opens without waiting for it. */
(() => {
  const TIMING = { firstHold: 320, flash: 70, finalHold: 380, sweaterHold: 1100, open: 750 };
  const LOGOS = [
    'arch-traffic-cone', 'sk-outline-block-glyph', 'sk-bold-totem-clean', 'sk-drybrush-totem', 'sk-cone-a-clean',
    'sk-cone-pylon-lockup', 'sk-word-sharp-caps', 'sk-word-heavy-slab', 'sk-word-stacked-box', 'sk-word-radial-burst',
    'sk-tower-orb-star', 'pdf-tower-wires-persp'
  ];

  // On a local preview, show icons that still need an address
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    document.querySelectorAll('[data-needs-link]').forEach((el) => { el.hidden = false; });
  }

  const intro = document.getElementById('intro');
  if (!intro || intro.hidden) return;
  const flash = document.getElementById('flash');
  const sweater = document.getElementById('sweater');
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const settle = (img) => (img.decode ? img.decode() : Promise.resolve()).then(() => true, () => false);

  let done = false;
  function finish() {
    if (done) return;
    done = true;
    intro.hidden = true;
    document.documentElement.classList.remove('is-intro');
    try { sessionStorage.setItem('pylon_links_intro', '1'); } catch (_) {}
  }
  intro.addEventListener('click', finish);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(); });

  const marks = [...LOGOS.map((name) => `intro/${name}.svg`), 'favicon.svg'].map((file) => {
    const img = new Image();
    img.alt = '';
    img.src = `../assets/images/${file}`;
    if (file.includes('sk-word')) img.className = 'is-wide';
    flash.appendChild(img);
    return img;
  });
  const show = (n) => marks.forEach((img, i) => img.classList.toggle('is-shown', i === n));

  (async () => {
    const sweaterReady = Promise.all([...sweater.querySelectorAll('img')].map(settle)).then((all) => all.every(Boolean));
    await Promise.race([Promise.all(marks.map(settle)), wait(900)]);
    for (let i = 0; i < marks.length && !done; i++) {
      show(i);
      await wait(i === 0 ? TIMING.firstHold : i === marks.length - 1 ? TIMING.finalHold : TIMING.flash);
    }
    const ready = await Promise.race([sweaterReady, wait(2000).then(() => false)]);
    if (done) return;
    if (!ready) return finish();
    flash.remove();
    await wait(TIMING.sweaterHold);
    intro.classList.add('is-opening');
    document.documentElement.classList.remove('is-intro');
    await wait(TIMING.open);
    finish();
  })();
})();
