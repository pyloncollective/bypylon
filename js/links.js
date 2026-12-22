/* Links page intro: the website's logo flash, sped up, then the sweater logo. The sweater tears like the
   film's tape glitch, switches off like an old TV, and comes back as blue static that melts into the countdown.
   A tap skips it. If the sweater image is slow, the page opens without waiting for it. */
(() => {
  const TIMING = { firstHold: 320, flash: 70, finalHold: 380, sweaterHold: 1000, tear: 520, squash: 170, line: 130, black: 200, blue: 380, melt: 650 };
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

  /* ---- The film's glitch, drawn on a canvas ---- */
  function noise(tint) {
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = 240;
    const n = c.getContext('2d');
    const img = n.createImageData(240, 240);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.pow(Math.random(), 1.5);
      tint(v).forEach((value, k) => { img.data[i + k] = value; });
      img.data[i + 3] = 255;
    }
    n.putImageData(img, 0, 0);
    return c;
  }

  async function glitchOut() {
    const canvas = document.getElementById('glitch');
    const ctx = canvas.getContext('2d');
    const photo = sweater.querySelector('img');
    const box = sweater.getBoundingClientRect();
    const W = canvas.width = Math.round(Math.min(box.width, 900));
    const H = canvas.height = Math.round(W * box.height / box.width);

    // The sweater split into red and cyan, so the tears can drift apart in colour
    const layer = (colour) => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const x = c.getContext('2d');
      const k = Math.max(W / photo.naturalWidth, H / photo.naturalHeight);
      const w = photo.naturalWidth * k;
      const h = photo.naturalHeight * k;
      x.drawImage(photo, (W - w) / 2, (H - h) / 2, w, h);
      x.globalCompositeOperation = 'multiply';
      x.fillStyle = colour;
      x.fillRect(0, 0, W, H);
      return c;
    };
    const red = layer('#f00');
    const cyan = layer('#0ff');
    const grey = [0, 1, 2].map(() => noise((v) => [215 * v, 215 * v, 220 * v]));
    const blue = [0, 1, 2, 3].map(() => noise((v) => [14 + 120 * v, 40 + 160 * v, 130 + 125 * v])); // same as film.js

    let count = 0;
    const fill = (set, alpha) => {
      const size = Math.max(240, Math.min(W, H) * 0.6);
      ctx.globalAlpha = alpha;
      const tile = set[Math.floor(count / 3) % set.length];
      for (let y = 0; y < H; y += size) for (let x = 0; x < W; x += size) ctx.drawImage(tile, x, y, size + 1, size + 1);
      ctx.globalAlpha = 1;
    };
    const black = () => {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#050506';
      ctx.fillRect(0, 0, W, H);
    };

    function tear(p) {
      black();
      const power = p * p * (3 - 2 * p);
      const roll = p > 0.6 ? Math.round(H * 0.5 * Math.pow((p - 0.6) / 0.4, 2)) : 0;
      const bump = (y, at, width) => Math.exp(-Math.pow((y - at) / width, 2));
      const step = 3;
      ctx.globalCompositeOperation = 'lighter';
      for (let y = 0; y < H; y += step) {
        const v = y / H;
        const pull = bump(v, 0.18 + 0.5 * p, 0.05 + 0.07 * p) + 0.8 * bump(v, 0.92 - 0.45 * p, 0.04 + 0.09 * p);
        const shift = power * W * (0.34 * pull * Math.sin(v * 21 + p * 9) + 0.012 * Math.sin(v * 90 + p * 40));
        const split = power * W * (0.006 + 0.045 * pull);
        const from = Math.min((y + roll) % H, H - step);
        [[red, shift + split], [cyan, shift - split]].forEach(([img, dx]) => {
          const x = ((dx % W) + W) % W; // wraps round, so no gaps open at the edges
          ctx.drawImage(img, 0, from, W, step, x, y, W, step);
          if (x) ctx.drawImage(img, 0, from, W, step, x - W, y, W, step);
        });
      }
      ctx.globalCompositeOperation = 'source-over';
      if (p > 0.45) fill(grey, 0.55 * (p - 0.45) / 0.55);
    }

    let last = null;
    function squash(p) {
      if (!last) {
        last = document.createElement('canvas');
        last.width = W;
        last.height = H;
        last.getContext('2d').drawImage(canvas, 0, 0);
      }
      black();
      const e = 1 - Math.pow(1 - p, 3);
      const h = Math.max(3, H * (1 - e));
      ctx.drawImage(last, 0, (H - h) / 2, W, h);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * e})`;
      ctx.fillRect(0, (H - h) / 2, W, h);
    }

    function line(p) {
      black();
      const w = W * 0.94 * Math.pow(1 - p, 2);
      ctx.fillStyle = '#fff';
      ctx.fillRect((W - w) / 2, H / 2 - 1.5, w, 3);
    }

    const play = (ms, frame) => new Promise((resolve) => {
      const start = performance.now();
      (function tick(now) {
        const p = Math.min(1, Math.max(0, (now - start) / ms));
        count++;
        frame(p);
        if (p < 1 && !done) requestAnimationFrame(tick);
        else resolve();
      })(start);
    });

    tear(0);
    canvas.hidden = false;
    await play(TIMING.tear, tear);
    sweater.remove();
    await play(TIMING.squash, squash);
    await play(TIMING.line, line);
    await play(TIMING.black, black);
    await play(TIMING.blue, (p) => { black(); fill(blue, Math.min(1, p * 2)); }); // warms up, no hard flash
    intro.classList.add('is-melting');
    document.documentElement.classList.remove('is-intro');
    await play(TIMING.melt, () => fill(blue, 1));
  }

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
    if (done) return;
    await glitchOut();
    finish();
  })();
})();
