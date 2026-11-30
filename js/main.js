/* ==========================================================================
   PYLON — Intro loader
   Timing reverse-engineered from paragonproductions.co screen rec (60fps):
     first logo fades in + holds ~0.9s
     rapid hard-cut flash, ~1 logo every 80–120ms
     final mark holds ~0.5s
     background ramps black → grey → white (mark inverts)
     black curtain wipes up from bottom
     short black hold → site fades in
   ========================================================================== */

(() => {
  const TIMING = {
    preRoll: 200,       // black before first logo
    firstHold: 900,     // original logo hold (incl. fade)
    flash: 110,         // each mockup in the rapid sequence
    finalHold: 550,     // final mark hold on black
    rampStep: 90,       // each step of the bg ramp
    whiteHold: 260,     // final mark on white before curtain
    curtain: 520,       // curtain wipe duration (match CSS)
    blackHold: 550,     // black before site fades in
  };

  const intro = document.getElementById('intro');
  const stage = document.getElementById('introStage');
  const curtain = document.getElementById('introCurtain');
  const site = document.getElementById('site');
  const library = document.getElementById('logoLibrary').content;
  const replayBtn = document.getElementById('replayBtn');
  const navHeader = document.querySelector('.nav');
  const heroSection = document.getElementById('top');

  function syncNavVisibility() {
    if (!navHeader || !heroSection) return;
    if (document.body.classList.contains('is-loading')) {
      navHeader.classList.remove('is-visible');
      return;
    }
    const pastReel = heroSection.getBoundingClientRect().bottom <= 8;
    navHeader.classList.toggle('is-visible', pastReel);
  }

  window.addEventListener('scroll', syncNavVisibility, { passive: true });
  window.addEventListener('resize', syncNavVisibility, { passive: true });
  const heroVideo = document.getElementById('heroVideo');
  const mobileReelMq = window.matchMedia('(max-width: 760px) and (orientation: portrait)');

  function syncHeroReelVariant(forceReloadOnSwap = false) {
    if (!heroVideo) return;
    const isMobile = mobileReelMq.matches;
    const wantPoster = isMobile
      ? heroVideo.dataset.mobilePoster
      : heroVideo.dataset.desktopPoster;
    const wantSrc = isMobile
      ? heroVideo.dataset.mobileSrc
      : heroVideo.dataset.desktopSrc;

    if (wantPoster && heroVideo.getAttribute('poster') !== wantPoster) {
      heroVideo.setAttribute('poster', wantPoster);
    }
    if (forceReloadOnSwap && wantSrc) {
      const cur = heroVideo.currentSrc || heroVideo.getAttribute('src') || '';
      if (!cur.endsWith(wantSrc)) {
        const savedTime = heroVideo.currentTime || 0;
        heroVideo.src = wantSrc;
        heroVideo.load();
        heroVideo.addEventListener('loadedmetadata', () => {
          try {
            if (savedTime > 0 && savedTime < heroVideo.duration) {
              heroVideo.currentTime = savedTime;
            }
          } catch (_) {}
          startHeroReel(false);
        }, { once: true });
      }
    }
  }

  syncHeroReelVariant(false);
  if (typeof mobileReelMq.addEventListener === 'function') {
    mobileReelMq.addEventListener('change', () => syncHeroReelVariant(true));
  }

  function startHeroReel(fromTop = false) {
    if (!heroVideo || typeof heroVideo.play !== 'function') return;
    syncHeroReelVariant(false);
    heroVideo.muted = true;
    heroVideo.defaultMuted = true;
    heroVideo.playsInline = true;
    if (fromTop) {
      try { heroVideo.currentTime = 0; } catch (_) {}
    }
    const p = heroVideo.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }

  // Order = order in <template>. First = original, last = .is-final.
  const logos = Array.from(library.querySelectorAll('.logo'));

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let runId = 0;

  function show(node, fade = false) {
    const el = node.cloneNode(true);
    if (fade) el.classList.add('fade-in');
    stage.replaceChildren(el);
  }

  function reset() {
    stage.className = 'intro-stage';
    stage.replaceChildren();
    curtain.classList.remove('is-up');
    intro.classList.remove('is-done');
    site.classList.remove('is-in');
    document.body.classList.add('is-loading');
    window.scrollTo(0, 0);
    syncNavVisibility();
  }

  async function play() {
    const id = ++runId;
    const alive = () => id === runId;
    reset();

    await wait(TIMING.preRoll); if (!alive()) return;

    // 1. Original logo
    show(logos[0], true);
    await wait(TIMING.firstHold); if (!alive()) return;

    // 2. Rapid flash through mockups
    for (let i = 1; i < logos.length - 1; i++) {
      show(logos[i]);
      await wait(TIMING.flash); if (!alive()) return;
    }

    // 3. Land on final
    show(logos[logos.length - 1]);
    await wait(TIMING.finalHold); if (!alive()) return;

    // 4. Background ramp to white
    for (let s = 1; s <= 4; s++) {
      stage.classList.add(`ramp-${s}`);
      await wait(TIMING.rampStep); if (!alive()) return;
    }
    await wait(TIMING.whiteHold); if (!alive()) return;

    // 5. Curtain wipe up
    curtain.classList.add('is-up');
    await wait(TIMING.curtain + TIMING.blackHold); if (!alive()) return;

    // 6. Reveal site & start hero reel cleanly from frame 0
    startHeroReel(true);
    intro.classList.add('is-done');
    document.body.classList.remove('is-loading');
    syncNavVisibility();
    requestAnimationFrame(() => {
      site.classList.add('is-in');
      syncNavVisibility();
    });
  }

  function skip() {
    runId++;
    startHeroReel(false);
    intro.classList.add('is-done');
    document.body.classList.remove('is-loading');
    site.classList.add('is-in');
    // honour #section deep links (body was overflow:hidden during load)
    const target = location.hash && document.querySelector(location.hash);
    if (target) target.scrollIntoView();
    syncNavVisibility();
    requestAnimationFrame(syncNavVisibility);
  }

  const params = new URLSearchParams(location.search);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shouldSkip = params.has('skip') || params.has('role') || Boolean(location.hash) || reduced;

  // Preload & decode the SVG vector marks so every 110ms cut is instant.
  const preloadLogos = () => {
    if (shouldSkip) return Promise.resolve();
    const srcs = logos
      .map((node) => node.querySelector('img')?.getAttribute('src'))
      .filter(Boolean);
    const jobs = srcs.map((src) => new Promise((resolve) => {
      const im = new Image();
      im.onload = () => (im.decode ? im.decode().catch(() => {}).finally(resolve) : resolve());
      im.onerror = resolve;
      im.src = src;
    }));
    return Promise.race([Promise.all(jobs), wait(1200)]);
  };

  const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();

  Promise.all([fontsReady, preloadLogos()]).then(() => {
    if (intro.classList.contains('is-done')) return; // already tapped to skip
    if (shouldSkip) skip();
    else play();
  });

  if (replayBtn) replayBtn.addEventListener('click', play);

  // Tap / click anywhere during the intro to skip it. Uses 'click' (fires
  // after the full tap) on the intro overlay itself, so the tap can never
  // fall through and activate a link on the site underneath.
  intro.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!intro.classList.contains('is-done')) skip();
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select, button, label')) return;
    if (e.key === 'r' || e.key === 'R') play();
    if (e.key === 'Escape') skip();
  });

  // Nav: highlight the section currently in view
  const navLinks = Array.from(document.querySelectorAll('.nav [data-nav]'));
  const sections = navLinks
    .map((a) => document.getElementById(a.dataset.nav))
    .filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        navLinks.forEach((a) => a.classList.toggle('is-active', a.dataset.nav === en.target.id));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach((s) => io.observe(s));
    // clear highlight when back on the hero
    const hero = document.getElementById('top');
    if (hero) new IntersectionObserver(([en]) => {
      if (en.isIntersecting) navLinks.forEach((a) => a.classList.remove('is-active'));
    }, { rootMargin: '-45% 0px -50% 0px' }).observe(hero);
  }
})();
