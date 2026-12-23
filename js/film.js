/* Featured film: a TV counts down to the release, then the thumbnail links to YouTube.
   The release moment is data-release on #filmPlayer, so it ends at the same instant everywhere.
   On a local preview only: ?film=live shows the released state, ?film=10 releases in 10 seconds. */
(() => {
  const film = document.getElementById('film');
  const player = document.getElementById('filmPlayer');
  const canvas = document.getElementById('filmStatic');
  if (!film || !player || !canvas) return;

  let release = Date.parse(player.dataset.release);
  let clockOffset = 0; // corrects visitors whose device clock is wrong

  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    const test = new URLSearchParams(location.search).get('film');
    if (test === 'live') release = 0;
    else if (Number(test) > 0) release = Date.now() + Number(test) * 1000;
    if (test) film.classList.add('is-waiting');
  }

  const remaining = () => release - (Date.now() + clockOffset);
  if (remaining() <= 0) {
    film.classList.remove('is-waiting');
    film.dispatchEvent(new Event('film:out'));
    return;
  }
  film.classList.add('is-waiting');

  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- Static: a few pre-made frames of blue noise, looped ---- */
  const NW = 214;
  const NH = 163;
  const frames = Array.from({ length: reduced ? 1 : 8 }, () => {
    const c = document.createElement('canvas');
    c.width = NW;
    c.height = NH;
    const n = c.getContext('2d');
    const img = n.createImageData(NW, NH);
    for (let y = 0; y < NH; y++) {
      const line = 0.82 + Math.random() * 0.18;
      for (let x = 0; x < NW; x++) {
        const v = Math.pow(Math.random(), 1.5) * line;
        const i = (y * NW + x) * 4;
        img.data[i] = 14 + 120 * v;
        img.data[i + 1] = 40 + 160 * v;
        img.data[i + 2] = 130 + 125 * v;
        img.data[i + 3] = 255;
      }
    }
    n.putImageData(img, 0, 0);
    return c;
  });

  /* ---- 5x7 pixel lettering, the same letterforms as the knitted title ---- */
  const GLYPHS = {
    0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110',
    2: '01110 10001 00001 00110 01000 10000 11111', 3: '11111 00010 00100 00010 00001 10001 01110',
    4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
    6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000',
    8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00010 01100',
    ':': '00000 00100 00100 00000 00100 00100 00000', A: '01110 10001 10001 11111 10001 10001 10001',
    C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110',
    E: '11111 10000 10000 11110 10000 10000 11111', G: '01110 10001 10000 10111 10001 10001 01110',
    I: '11111 00100 00100 00100 00100 00100 11111',
    M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001',
    O: '01110 10001 10001 10001 10001 10001 01110', R: '11110 10001 10001 11110 10100 10010 10001', S: '01111 10000 10000 01110 00001 00001 11110',
    T: '11111 00100 00100 00100 00100 00100 00100', W: '10001 10001 10001 10101 10101 11011 10001'
  };

  function write(text, y, size) {
    const left = Math.round((W - (text.length * 6 - 1) * size) / 2);
    const pass = (dx, dy, colour) => {
      ctx.fillStyle = colour;
      [...text].forEach((ch, n) => {
        const rows = (GLYPHS[ch] || '').split(' ');
        rows.forEach((row, r) => [...row].forEach((bit, c) => {
          if (bit === '1') ctx.fillRect(left + (n * 6 + c) * size + dx, y + r * size + dy, size, size);
        }));
      });
    };
    pass(size * 0.6, size * 0.6, 'rgba(4, 10, 48, 0.9)');
    pass(0, 0, '#fff');
  }

  const two = (n) => String(n).padStart(2, '0');
  let frame = 0;

  function draw(withText = true) {
    ctx.drawImage(frames[frame % frames.length], 0, 0, W, H);
    if (!reduced) {
      const bar = ((frame * 5) % (H + 120)) - 120; // slow rolling band
      ctx.fillStyle = 'rgba(190, 220, 255, 0.13)';
      ctx.fillRect(0, bar, W, 70);
    }
    frame++;
    if (!withText) return;
    ctx.fillStyle = 'rgba(6, 18, 84, 0.5)';
    ctx.fillRect(0, 84, W, 160);
    const s = Math.max(0, Math.ceil(remaining() / 1000));
    write('COMING TO TOWN', 98, 3);
    write(`${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`, 136, 7);
    write('DEC 24 9:00 AM', 206, 3);
  }

  let visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(player);
  }

  let done = false;
  let preloaded = false;
  const timer = setInterval(() => {
    const left = remaining();
    if (left <= 0) return reveal();
    if (left < 60000 && !preloaded) {
      preloaded = true;
      new Image().src = player.querySelector('.film-play img').src;
      film.dispatchEvent(new Event('film:soon'));
    }
    if (visible && !document.hidden) draw();
  }, reduced ? 500 : 70);
  draw();

  function reveal() {
    if (done) return;
    done = true;
    clearInterval(timer);
    film.classList.add('is-revealing');
    film.classList.remove('is-waiting');
    film.dispatchEvent(new Event('film:out'));
    let burst = 0;
    const id = setInterval(() => {
      draw(false);
      if (++burst > 18) {
        clearInterval(id);
        film.classList.remove('is-revealing');
      }
    }, 60);
  }

  // Check the device clock against the web server's, and correct it if it's off
  fetch(location.pathname, { method: 'HEAD', cache: 'no-store' })
    .then((res) => {
      const server = Date.parse(res.headers.get('date'));
      const off = server - Date.now();
      if (Number.isFinite(off) && Math.abs(off) > 5000) clockOffset = off;
    })
    .catch(() => {});
})();
