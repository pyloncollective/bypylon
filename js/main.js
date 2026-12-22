/* ==========================================================================
   PYLON — Intro loader & Hero controller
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
  const heroVideo = document.getElementById('heroVideo');
  const mobileReelMq = window.matchMedia('(max-width: 760px) and (orientation: portrait)');

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let navRaf = 0;
  function syncNavVisibility() {
    navRaf = 0;
    if (!navHeader || !heroSection) return;
    if (document.body.classList.contains('is-loading')) {
      navHeader.classList.remove('is-visible');
      return;
    }
    const pastReel = heroSection.getBoundingClientRect().bottom <= 8;
    navHeader.classList.toggle('is-visible', pastReel);
  }

  function scheduleNavSync() {
    if (!navRaf) navRaf = requestAnimationFrame(syncNavVisibility);
  }

  window.addEventListener('scroll', scheduleNavSync, { passive: true });
  window.addEventListener('resize', scheduleNavSync, { passive: true });

  function getWantedHeroMedia() {
    const isMobile = mobileReelMq.matches;
    return {
      wantPoster: isMobile ? heroVideo.dataset.mobilePoster : heroVideo.dataset.desktopPoster,
      wantSrc: isMobile ? heroVideo.dataset.mobileSrc : heroVideo.dataset.desktopSrc,
    };
  }

  function ensureHeroSourceLoaded(autoStart = false) {
    if (!heroVideo) return;
    const { wantPoster, wantSrc } = getWantedHeroMedia();
    if (wantPoster && heroVideo.getAttribute('poster') !== wantPoster) {
      heroVideo.setAttribute('poster', wantPoster);
    }
    if (!wantSrc) return;
    const cur = heroVideo.currentSrc || heroVideo.getAttribute('src') || '';
    if (!cur.endsWith(wantSrc)) {
      const savedTime = heroVideo.currentTime || 0;
      heroVideo.preload = 'auto';
      heroVideo.src = wantSrc;
      heroVideo.load();
      if (autoStart) {
        heroVideo.addEventListener('loadedmetadata', () => {
          try {
            if (savedTime > 0 && savedTime < heroVideo.duration) {
              heroVideo.currentTime = savedTime;
            }
          } catch (_) {}
          startHeroReel(false);
        }, { once: true });
      }
    } else if (autoStart) {
      startHeroReel(false);
    }
  }

  if (heroVideo) {
    const { wantPoster } = getWantedHeroMedia();
    if (wantPoster && heroVideo.getAttribute('poster') !== wantPoster) {
      heroVideo.setAttribute('poster', wantPoster);
    }
  }

  if (typeof mobileReelMq.addEventListener === 'function') {
    mobileReelMq.addEventListener('change', () => {
      const playing = !document.body.classList.contains('is-loading');
      ensureHeroSourceLoaded(playing);
    });
  }

  function startHeroReel(fromTop = false) {
    if (!heroVideo || typeof heroVideo.play !== 'function') return;
    if (reduced) return; // visitors who ask for less motion keep the still poster
    ensureHeroSourceLoaded(false);
    heroVideo.muted = true;
    heroVideo.defaultMuted = true;
    heroVideo.playsInline = true;
    if (fromTop && heroVideo.currentTime > 0.05) {
      try { heroVideo.currentTime = 0; } catch (_) {}
    }
    const p = heroVideo.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }

  // Pre-mount all intro logos once into stage (lazily, so ?skip/#roster makes 0 SVG requests)
  let stageLogos = null;
  function ensureStageLogos() {
    if (stageLogos) return stageLogos;
    stageLogos = Array.from(library.querySelectorAll('.logo')).map((node) => {
      const clone = node.cloneNode(true);
      stage.appendChild(clone);
      return clone;
    });
    return stageLogos;
  }

  let activeLogo = null;
  function showIndex(idx, fade = false) {
    const logos = ensureStageLogos();
    if (activeLogo) {
      activeLogo.classList.remove('is-shown', 'fade-in');
    }
    const next = logos[idx];
    if (!next) return;
    if (fade) next.classList.add('fade-in');
    next.classList.add('is-shown');
    activeLogo = next;
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let runId = 0;

  function reset() {
    stage.className = 'intro-stage';
    if (activeLogo) {
      activeLogo.classList.remove('is-shown', 'fade-in');
      activeLogo = null;
    }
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

    // 1. Original logo (start warming hero video paused in background once intro is underway)
    showIndex(0, true);
    setTimeout(() => {
      if (alive()) ensureHeroSourceLoaded(false);
    }, 220);
    await wait(TIMING.firstHold); if (!alive()) return;

    // 2. Rapid flash through mockups (locked to frame clock so cuts never bunch up)
    const logos = ensureStageLogos();
    for (let i = 1; i < logos.length - 1; i++) {
      showIndex(i, false);
      await wait(TIMING.flash); if (!alive()) return;
    }

    // 3. Land on final
    showIndex(logos.length - 1, false);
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

    // 6. Reveal site & play pre-buffered hero reel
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
    const target = location.hash && document.querySelector(location.hash);
    if (target) target.scrollIntoView();
    syncNavVisibility();
    requestAnimationFrame(syncNavVisibility);
  }

  const params = new URLSearchParams(location.search);
  const shouldSkip = params.has('skip') || params.has('role') || Boolean(location.hash) || reduced;

  // Decode mounted stage SVG images directly so bitmaps stay hot in compositor memory
  const preloadLogos = () => {
    if (shouldSkip) return Promise.resolve();
    const logos = ensureStageLogos();
    const jobs = logos.map((node) => {
      const im = node.querySelector('img');
      if (!im) return Promise.resolve();
      if (im.decode) return im.decode().catch(() => {});
      if (im.complete) return Promise.resolve();
      return new Promise((resolve) => {
        im.addEventListener('load', resolve, { once: true });
        im.addEventListener('error', resolve, { once: true });
      });
    });
    return Promise.race([Promise.all(jobs), wait(900)]);
  };

  const fontsReady = document.fonts
    ? Promise.race([document.fonts.ready, wait(600)])
    : Promise.resolve();

  if (shouldSkip) {
    skip();
  } else {
    Promise.all([fontsReady, preloadLogos()]).then(() => {
      if (intro.classList.contains('is-done')) return;
      play();
    });
  }

  if (replayBtn) replayBtn.addEventListener('click', play);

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
    if (heroSection) new IntersectionObserver(([en]) => {
      if (en.isIntersecting) navLinks.forEach((a) => a.classList.remove('is-active'));
    }, { rootMargin: '-45% 0px -50% 0px' }).observe(heroSection);
  }
})();
