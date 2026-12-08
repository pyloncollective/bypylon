/* ==========================================================================
   PYLON PICTURES — Individual Artist Portfolio Engine
   Drives: Opening Loop, Credit Hover Cue & Plate Changeover, Film Theatre,
           Information Overlay, and In-Site Contact Form.
   ========================================================================== */

(() => {
  const DATA = window.PYLON_PORTFOLIO;
  if (!DATA) return;

  const SLUG_TO_KEY = {
    'jackson-mcmurdo': 'jackson',
    'mason-cline': 'mason',
    'dario-butera': 'dario',
    'jessica-binns': 'jess',
    'declan-mckenna': 'declan',
    'maya-chariandy': 'maya',
    'jordan-wong': 'jordan',
    'dickson-ntiamoah': 'dickson',
    'daniel-fusco': 'daniel',
    'misan-edema': 'misan',
    'justin-tan': 'justin'
  };

  function slugifyTitle(str) {
    return String(str || 'project')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'project';
  }

  function parsePortalWatchUrl(raw = '') {
    const clean = String(raw || '').trim();
    if (!clean) return null;
    const yt =
      clean.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/) ||
      (/^[A-Za-z0-9_-]{11}$/.test(clean) ? [null, clean] : null);
    if (yt) return { youtube: yt[1] };
    const vm = clean.match(/vimeo\.com\/(?:video\/)?(\d{6,12})/);
    if (vm) return { vimeo: vm[1] };
    const gd = clean.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{18,})/);
    if (gd) return { driveId: gd[1] };
    if (/\.(mp4|webm|mov)(\?|$)/i.test(clean) || clean.startsWith('../')) return { videoUrl: clean };
    if (/instagram\.com\//i.test(clean)) return { instagramUrl: clean };
    if (/^https?:\/\//i.test(clean)) return { externalUrl: clean };
    return null;
  }

  function mergePortalDraftIntoData(draft, mediaLookup = new Map()) {
    if (!draft || typeof draft !== 'object') return false;
    const resolveImg = (u, fallback = '') => {
      const s = String(u || '').trim();
      if (!s) return fallback;
      if (mediaLookup.has(s)) return mediaLookup.get(s);
      if (s.startsWith('idb://') || s.includes('drive.google.com/uc?id=pm_')) return fallback;
      return s;
    };

    if (draft.displayName && draft.displayName.trim()) DATA.name = draft.displayName.trim();
    if (draft.headline && draft.headline.trim()) DATA.roleLine = draft.headline.trim();
    if (draft.basedIn && draft.basedIn.trim()) DATA.location = draft.basedIn.trim();
    if (draft.contactScopes && String(draft.contactScopes).trim()) {
      DATA.contactScopes = String(draft.contactScopes).split(',').map((x) => x.trim()).filter(Boolean);
    }
    if (DATA.landing && draft.heroPosterUrl) {
      DATA.landing.still = resolveImg(draft.heroPosterUrl, DATA.landing.still);
    }
    if (DATA.info) {
      if (draft.infoSubtitle && draft.infoSubtitle.trim()) DATA.info.subtitle = draft.infoSubtitle.trim();
      if (draft.bio && draft.bio.trim()) {
        DATA.info.paragraphs = draft.bio
          .split(/\n\s*\n/)
          .map((p) => p.trim())
          .filter(Boolean);
      }
    }

    const staticBySlug = new Map((DATA.projects || []).map((sp) => [sp.slug, sp]));
    const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    const staticByTitle = new Map((DATA.projects || []).map((sp) => [norm(sp.title), sp]));

    if (Array.isArray(draft.projects)) {
      const activeRows = draft.projects.filter((p) => p && p.featured !== false && p.title && p.title.trim());
      if (activeRows.length) {
        DATA.projects = activeRows.map((p) => {
          const slug = slugifyTitle(p.title);
          const base = staticBySlug.get(slug) || staticByTitle.get(norm(p.title)) || {};
          const kindParts = [p.category, p.clientOrArtist && p.clientOrArtist.trim()].filter(Boolean);
          const entry = {
            ...base,
            slug: base.slug || slug,
            title: p.title.trim(),
            kind: kindParts.join(' · ') || base.kind || 'Film',
            roles: (p.role && p.role.trim()) || base.roles || DATA.roleLine,
            year: (p.year && p.year.trim()) || base.year || '2026',
            still: resolveImg(p.stillPreviewUrl, base.still || ''),
            focus: base.focus !== undefined ? base.focus : 0.44,
            shade: base.shade || [0.54, 0.66]
          };

          const galRaw = Array.isArray(p.gallery) ? p.gallery : [];
          if (galRaw.length) {
            const baseGal = Array.isArray(base.gallery) ? base.gallery : [];
            const resolvedGal = galRaw
              .map((g, gi) => resolveImg(g, baseGal[gi] || ''))
              .filter(Boolean);
            if (resolvedGal.length) {
              entry.gallery = resolvedGal;
              delete entry.youtube;
              delete entry.vimeo;
              delete entry.driveId;
              delete entry.videoUrl;
            }
          } else {
            const watchParsed = parsePortalWatchUrl(p.watchUrl);
            if (watchParsed) {
              delete entry.youtube;
              delete entry.vimeo;
              delete entry.driveId;
              delete entry.videoUrl;
              delete entry.instagramUrl;
              delete entry.externalUrl;
              Object.assign(entry, watchParsed);
            }
          }
          return entry;
        });
      }
    }
    return true;
  }

  function readLocalMediaMap(draft) {
    return new Promise((resolve) => {
      const map = new Map();
      if (!draft || typeof indexedDB === 'undefined') return resolve(map);
      const keys = new Set();
      const checkKey = (v) => {
        const s = String(v || '').trim();
        if (s.startsWith('idb://') || s.includes('drive.google.com/uc?id=pm_')) keys.add(s);
      };
      checkKey(draft.heroPosterUrl);
      (draft.projects || []).forEach((p) => {
        if (!p) return;
        checkKey(p.stillPreviewUrl);
        (p.gallery || []).forEach(checkKey);
      });
      if (!keys.size) return resolve(map);
      try {
        const req = indexedDB.open('pylon_portal_media_v1', 1);
        req.onerror = () => resolve(map);
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('images')) return resolve(map);
          let pending = keys.size;
          keys.forEach((k) => {
            try {
              const tx = db.transaction('images', 'readonly');
              const g = tx.objectStore('images').get(k);
              g.onsuccess = () => {
                if (g.result) map.set(k, g.result);
                if (--pending === 0) resolve(map);
              };
              g.onerror = () => {
                if (--pending === 0) resolve(map);
              };
            } catch (_) {
              if (--pending === 0) resolve(map);
            }
          });
        };
      } catch (_) {
        resolve(map);
      }
    });
  }

  async function fetchCloudMediaMap(draft, existingMap = new Map()) {
    const endpoint = window.PYLON_ANALYTICS_CONFIG && window.PYLON_ANALYTICS_CONFIG.CLOUD_ENDPOINT;
    if (!endpoint || !draft) return existingMap;
    const pmUrls = new Set();
    const collect = (v) => {
      const s = String(v || '').trim();
      if (s.includes('drive.google.com/uc?id=pm_') && !existingMap.has(s)) pmUrls.add(s);
    };
    collect(draft.heroPosterUrl);
    (draft.projects || []).forEach((p) => {
      if (!p) return;
      collect(p.stillPreviewUrl);
      (p.gallery || []).forEach(collect);
    });
    if (!pmUrls.size) return existingMap;
    await Promise.all(
      Array.from(pmUrls).map(async (u) => {
        const m = u.match(/[?&]id=(pm_[A-Za-z0-9_:-]+)/);
        if (!m) return;
        try {
          const r = await fetch(`${endpoint}?action=media_blob&id=${encodeURIComponent(m[1])}`);
          if (!r.ok) return;
          const j = await r.json();
          if (j && j.ok && j.dataUrl) existingMap.set(u, j.dataUrl);
        } catch (_) {}
      })
    );
    return existingMap;
  }

  async function bootWithOptionalLivePortalDraft() {
    const memberKey = SLUG_TO_KEY[DATA.slug];
    const isLiveParam = /[?&]live=1\b/.test(location.search);
    let appliedLocal = false;
    if (memberKey) {
      try {
        const raw = localStorage.getItem('pylon_portal_v1_' + memberKey);
        if (raw) {
          const localDraft = JSON.parse(raw);
          const stamp = localDraft.publishedAt || (isLiveParam ? localDraft.updatedAt : '');
          if (stamp && (!DATA.syncedAt || stamp > DATA.syncedAt)) {
            const mediaMap = await readLocalMediaMap(localDraft);
            mergePortalDraftIntoData(localDraft, mediaMap);
            appliedLocal = true;
          }
        }
      } catch (_) {}

      // If opened with ?live=1 on another device (no local draft), hydrate directly from Cloud Sheet
      if (!appliedLocal && isLiveParam) {
        try {
          const endpoint = window.PYLON_ANALYTICS_CONFIG && window.PYLON_ANALYTICS_CONFIG.CLOUD_ENDPOINT;
          if (endpoint) {
            const res = await fetch(`${endpoint}?username=${encodeURIComponent(memberKey)}`);
            if (res.ok) {
              const json = await res.json();
              const cloudDraft = json && json.payload;
              const cStamp = cloudDraft && (cloudDraft.publishedAt || cloudDraft.updatedAt);
              if (cStamp && (!DATA.syncedAt || cStamp > DATA.syncedAt)) {
                const mediaMap = await fetchCloudMediaMap(cloudDraft);
                mergePortalDraftIntoData(cloudDraft, mediaMap);
              }
            }
          }
        } catch (_) {}
      }
    }
    startPortfolioApp();
  }

  bootWithOptionalLivePortalDraft();

  function startPortfolioApp() {

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fine) document.documentElement.classList.add('fine');

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const pad = (n) => String(n).padStart(2, '0');
  const now = () => performance.now();
  const esc = (s = '') =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const BASE_TITLE = document.title;
  const projects = DATA.projects || [];
  const N = projects.length;

  const DWELL_OPEN = 9500;
  const DWELL_ITEM = 11000;

  const state = {
    index: -1, // -1 = artist opening showreel loop, 0..N-1 = project index
    view: 'home', // 'home' | 'film' | 'information' | 'contact'
    opening: !reduce && !location.hash.replace(/^#\/?/, ''),
    lastInput: now(),
    overList: false,
    touch: false
  };

  /* DOM Elements */
  const screenEl = $('#screen');
  const platesEl = $('#plates');
  const veil = $('#veil');
  const shade = $('#shade');
  const pointerEl = $('#pointer');

  const listEl = $('#programmeList');
  const cueEl = $('#cue');
  const cueKind = $('#cueKind');
  const cueRoles = $('#cueRoles');
  const cueWatch = $('#cueWatch');
  const cueBar = $('#cueBar');

  const filmFrame = $('#filmFrame');
  const filmNo = $('#filmNo');
  const filmTitle = $('#filmTitle');
  const filmKind = $('#filmKind');
  const filmRoles = $('#filmRoles');
  const filmPrev = $('#filmPrev');
  const filmNext = $('#filmNext');

  const infoEl = $('#infoView');
  const indexListEl = $('#indexList');
  const contactEl = $('#contactView');

  /* ------------------------------------------------------------------------
     1. POPULATE MASTHEAD, PROGRAMME, INFORMATION & CONTACT
     ------------------------------------------------------------------------ */

  if ($('#artistNameWord') && DATA.name) $('#artistNameWord').textContent = DATA.name;
  if ($('#artistRoleTitle') && DATA.roleLine) $('#artistRoleTitle').textContent = DATA.roleLine;
  if ($('#artistRoleLoc') && DATA.location) $('#artistRoleLoc').textContent = DATA.location;

  // Auto-fit guard for long display names so col 1-7 never collides with .mast-role (col 8-10)
  const mastNameEl = $('.mast-name');
  const mastWordEl = $('#artistNameWord');
  const fitMastName = () => {
    if (!mastNameEl || !mastWordEl) return;
    mastNameEl.style.removeProperty('--name-fit');
    if (window.matchMedia('(max-width: 760px)').matches) return;
    const avail = mastNameEl.clientWidth;
    const need = mastWordEl.scrollWidth;
    if (avail > 0 && need > avail) {
      mastNameEl.style.setProperty('--name-fit', ((avail / need) * 0.96).toFixed(4));
    }
  };
  let fitMastRaf = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(fitMastRaf);
    fitMastRaf = requestAnimationFrame(fitMastName);
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitMastName);
  fitMastName();

  // Render Programme List (Single List or Multi-Column Discipline Matrix)
  const programmeEl = $('#programme');
  const hasColumns = Array.isArray(DATA.columns) && DATA.columns.length > 0;
  let cueTitleEl = null;
  let colEls = [];
  let tabEls = [];
  const projColMap = new Map(); // globalIdx -> { colIdx, localNo }

  if (hasColumns && programmeEl) {
    programmeEl.classList.add('programme--columns');
    cueEl.classList.add('cue--columns');
    listEl.hidden = true;

    cueTitleEl = document.createElement('p');
    cueTitleEl.className = 'cue__title';
    cueTitleEl.id = 'cueTitle';
    cueEl.insertBefore(cueTitleEl, cueKind);

    const colsWrap = document.createElement('div');
    colsWrap.className = 'programme-cols';
    colsWrap.id = 'programmeCols';

    const tabsWrap = document.createElement('div');
    tabsWrap.className = 'programme-tabs';
    tabsWrap.id = 'programmeTabs';

    DATA.columns.forEach((col, colIdx) => {
      const colProjects = projects
        .map((p, globalIdx) => ({ p, globalIdx }))
        .filter(({ p }) => p.column === col.key);

      colProjects.forEach(({ globalIdx }, localIdx) => {
        projColMap.set(globalIdx, { colIdx, localNo: localIdx + 1 });
      });

      const colNum = col.num || pad(colIdx + 1);
      const tabBtn = document.createElement('button');
      tabBtn.type = 'button';
      tabBtn.className = 'programme-tab' + (colIdx === 0 ? ' is-active' : '');
      tabBtn.dataset.colTab = String(colIdx);
      tabBtn.innerHTML = `<i>${esc(colNum)}</i>${esc(col.shortTitle || col.title)}`;
      tabBtn.addEventListener('click', () => {
        setActiveMobileCol(colIdx);
        if (colProjects.length) selectIndex(colProjects[0].globalIdx);
      });
      tabsWrap.appendChild(tabBtn);

      const colDiv = document.createElement('div');
      colDiv.className =
        'programme-col' +
        (colIdx === 0 ? ' programme-col--primary is-tab-active' : '');
      colDiv.dataset.col = String(colIdx);
      colDiv.innerHTML = `
        <p class="programme-col__head"><i>${esc(colNum)}</i><span>/ ${esc(col.title)}</span></p>
        <ol class="programme-col__list" aria-label="${esc(col.title)}">
          ${colProjects
            .map(
              ({ p, globalIdx }, localIdx) => `
              <li>
                <a class="programme-row" href="#/${esc(p.slug)}" data-index="${globalIdx}" style="transition-delay: ${state.opening ? (colIdx * 4 + localIdx) * 22 : 0}ms">
                  <i>${pad(localIdx + 1)}</i>
                  <span>${esc(p.title)}</span>
                </a>
              </li>`
            )
            .join('')}
        </ol>`;
      colsWrap.appendChild(colDiv);
    });

    programmeEl.insertBefore(colsWrap, cueEl);
    programmeEl.insertBefore(tabsWrap, cueEl);

    colEls = $$('.programme-col', colsWrap);
    tabEls = $$('.programme-tab', tabsWrap);

    colsWrap.addEventListener('pointerenter', () => { state.overList = true; });
    colsWrap.addEventListener('pointerleave', () => { state.overList = false; });
  } else {
    listEl.innerHTML = projects
      .map(
        (p, i) => `
        <li>
          <a class="programme-row" href="#/${esc(p.slug)}" data-index="${i}" style="transition-delay: ${state.opening ? i * 28 : 0}ms">
            <i>${pad(i + 1)}</i>
            <span>${esc(p.title)}</span>
          </a>
        </li>`
      )
      .join('');
  }

  function setActiveMobileCol(colIdx) {
    colEls.forEach((c, k) => c.classList.toggle('is-tab-active', k === colIdx));
    tabEls.forEach((t, k) => t.classList.toggle('is-active', k === colIdx));
  }

  const rowsByIdx = new Array(N);
  $$('.programme-row', programmeEl || document).forEach((r) => {
    const idx = Number(r.dataset.index);
    if (!Number.isNaN(idx)) rowsByIdx[idx] = r;
  });
  const rows = rowsByIdx;

  // Render Information Index Table
  const actionLabelFor = (p) => {
    if (p.cueLabel) return p.cueLabel;
    if (Array.isArray(p.gallery) && p.gallery.length) return 'View series';
    if (p.externalUrl) return p.externalCueLabel || 'View feature';
    if (!p.youtube && !p.vimeo && !p.driveId && !p.videoUrl && !p.instagramUrl) return 'View still';
    return 'Watch film';
  };

  if (indexListEl) {
    if (hasColumns) {
      indexListEl.innerHTML = DATA.columns
        .map((col, colIdx) => {
          const colNum = col.num || pad(colIdx + 1);
          const groupRows = projects
            .map((p, i) => ({ p, i }))
            .filter(({ p }) => p.column === col.key)
            .map(
              ({ p }, localIdx) => `
              <li>
                <a href="#/${esc(p.slug)}">
                  <span class="index-list__title"><i>${pad(localIdx + 1)}</i><span>${esc(p.title)}</span></span>
                  <span class="index-list__kind">${esc(p.kind)}${p.year ? ` (${esc(p.year)})` : ''}</span>
                  <span class="index-list__roles">${esc(p.roles)}</span>
                  <span class="index-list__watch">${esc(actionLabelFor(p))} &rarr;</span>
                </a>
              </li>`
            )
            .join('');
          return `<li class="index-group-head">${esc(colNum)} / ${esc(col.title)}</li>${groupRows}`;
        })
        .join('');
    } else {
      indexListEl.innerHTML = projects
        .map(
          (p, i) => `
          <li>
            <a href="#/${esc(p.slug)}">
              <span class="index-list__title"><i>${pad(i + 1)}</i><span>${esc(p.title)}</span></span>
              <span class="index-list__kind">${esc(p.kind)}${p.year ? ` (${esc(p.year)})` : ''}</span>
              <span class="index-list__roles">${esc(p.roles)}</span>
              <span class="index-list__watch">${esc(actionLabelFor(p))} &rarr;</span>
            </a>
          </li>`
        )
        .join('');
    }
  }

  // Render Biography & Facts if provided in DATA.info
  if (DATA.info) {
    if ($('#bioSub') && DATA.info.subtitle) $('#bioSub').textContent = DATA.info.subtitle;
    if ($('#bioBody') && Array.isArray(DATA.info.paragraphs)) {
      $('#bioBody').innerHTML = DATA.info.paragraphs.map((p) => `<p>${p}</p>`).join('');
    }
    if ($('#factsGrid') && Array.isArray(DATA.info.facts)) {
      const visibleFacts = DATA.info.facts.filter((col) => col && !col.hidden);
      const count = visibleFacts.length;
      const hasWide = visibleFacts.some((c) => c.wide);
      const defaultSpan = count === 1 ? 12 : count === 2 ? 6 : count === 3 ? (hasWide ? 3 : 4) : 3;
      $('#factsGrid').innerHTML = visibleFacts
        .map((col) => {
          const span = col.span || (col.wide ? 6 : defaultSpan);
          const wideCls = span >= 6 ? ' facts--wide' : '';
          return `
          <div class="facts${wideCls}" style="--facts-span: ${span}">
            <h2>${esc(col.heading)}</h2>
            <ul>
              ${(col.items || [])
                .map((it) =>
                  it.href
                    ? `<li><a href="${esc(it.href)}" ${it.external ? 'target="_blank" rel="noopener"' : ''}>${esc(it.label)}</a></li>`
                    : `<li>${esc(it.label)}</li>`
                )
                .join('')}
            </ul>
          </div>`;
        })
        .join('');
    }
  }

  // Render Brand Ambassadors & Sponsorships Band inside Information overlay (if configured)
  if (Array.isArray(DATA.sponsors) && DATA.sponsors.length > 0 && $('#factsGrid')) {
    const validSponsors = DATA.sponsors.filter((s) => s && (s.name || s.logoUrl));
    if (validSponsors.length > 0) {
      let sponsorsBand = $('#sponsorsBand');
      if (!sponsorsBand) {
        sponsorsBand = document.createElement('div');
        sponsorsBand.id = 'sponsorsBand';
        sponsorsBand.className = 'band band--sponsors';
        $('#factsGrid').insertAdjacentElement('afterend', sponsorsBand);
      }
      sponsorsBand.innerHTML = `
        <h2 class="band__label">Ambassadors &amp; Sponsors</h2>
        <div class="sponsors-grid">
          ${validSponsors
            .map((sp) => {
              const rawUrl = (sp.url || '').trim();
              const href = rawUrl ? (/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`) : '';
              const tagOpen = href
                ? `<a class="sponsor-card" href="${esc(href)}" target="_blank" rel="noopener">`
                : `<div class="sponsor-card">`;
              const tagClose = href ? '</a>' : '</div>';
              return `
                ${tagOpen}
                  ${
                    sp.logoUrl
                      ? `<div class="sponsor-card__logo-wrap"><img class="sponsor-card__logo" src="${esc(sp.logoUrl)}" alt="${esc(sp.name || 'Brand Partner')} logo"></div>`
                      : ''
                  }
                  <div class="sponsor-card__meta">
                    ${sp.relation ? `<span class="sponsor-card__rel">${esc(sp.relation)}</span>` : ''}
                    <span class="sponsor-card__name">
                      <span>${esc(sp.name || 'Brand Partner')}</span>
                      ${href ? '<span class="sponsor-card__arrow" aria-hidden="true">&#8599;</span>' : ''}
                    </span>
                    ${sp.note ? `<p class="sponsor-card__note">${esc(sp.note)}</p>` : ''}
                  </div>
                ${tagClose}`;
            })
            .join('')}
        </div>`;
    }
  }

  // Populate Contact Metadata & Scope Pills
  if ($('#contactArtistHeading') && DATA.name) {
    $('#contactArtistHeading').textContent = `Work with ${DATA.name.split(' ')[0]}`;
  }
  if ($('#copyEmailBtn') && DATA.email) {
    const btn = $('#copyEmailBtn');
    const labelSpan = $('#copyEmailLabel');
    labelSpan.textContent = DATA.email;
    btn.addEventListener('click', () => {
      navigator.clipboard?.writeText(DATA.email).then(() => {
        labelSpan.textContent = 'Copied to clipboard';
        setTimeout(() => {
          labelSpan.textContent = DATA.email;
        }, 2000);
      });
    });
  }

  const scopesContainer = $('#scopePills');
  const scopeInput = $('#contactScopesInput');
  if (scopesContainer && Array.isArray(DATA.contactScopes)) {
    const selected = new Set();
    scopesContainer.innerHTML = DATA.contactScopes
      .map((s) => `<button type="button" class="scope-pill" data-scope="${esc(s)}">${esc(s)}</button>`)
      .join('');

    scopesContainer.addEventListener('click', (e) => {
      const pill = e.target.closest('.scope-pill');
      if (!pill) return;
      const val = pill.dataset.scope;
      if (selected.has(val)) {
        selected.delete(val);
        pill.classList.remove('is-selected');
      } else {
        selected.add(val);
        pill.classList.add('is-selected');
      }
      if (scopeInput) scopeInput.value = Array.from(selected).join(', ');
    });
  }

  /* ------------------------------------------------------------------------
     2. PLATE ENGINE (OPENING REEL & HOVER PROJECT STILLS/EXCERPTS)
     ------------------------------------------------------------------------ */

  let currentPlate = null;
  let swapToken = 0;

  function setShade(pair) {
    const [top, bot] = pair || [0.54, 0.64];
    shade.style.setProperty('--shade-top', String(top));
    shade.style.setProperty('--shade-bot', String(bot));
  }

  function buildPlate(item, { isOpening = false } = {}) {
    const el = document.createElement('div');
    el.className = 'plate' + (isOpening && !reduce ? ' is-opening-zoom' : '');
    if (item.focus !== undefined) {
      el.style.setProperty('--fy', String(item.focus));
    }

    const plateStill =
      item.still ||
      (DATA.landing && DATA.landing.still) ||
      '../assets/images/pylon-hero-reel-poster.jpg';

    if (plateStill) {
      const soft = new Image();
      soft.className = 'plate__soft';
      soft.alt = '';
      soft.decoding = 'async';
      soft.src = plateStill;
      el.appendChild(soft);

      const still = new Image();
      still.className = 'plate__still';
      still.alt = '';
      still.decoding = 'async';
      still.onload = () => {
        requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-still')));
      };
      still.src = plateStill;
      el.appendChild(still);
    }

    let readyPromise = Promise.resolve();
    const useMobileReel = window.matchMedia('(max-width: 760px)').matches;
    const mp4Src = (useMobileReel && item.previewMobileMp4) ? item.previewMobileMp4 : item.previewMp4;
    if (mp4Src && !reduce) {
      const vid = document.createElement('video');
      vid.className = 'plate__video';
      vid.src = mp4Src;
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.autoplay = true;
      vid.preload = 'auto';
      vid.setAttribute('muted', '');
      vid.setAttribute('playsinline', '');
      if (plateStill) vid.poster = plateStill;

      readyPromise = new Promise((resolve) => {
        const onPlay = () => {
          el.classList.add('is-playing');
          resolve();
        };
        const tryPlay = () => vid.play().catch(() => resolve());
        vid.addEventListener('playing', onPlay, { once: true });
        vid.addEventListener('loadeddata', tryPlay, { once: true });
        vid.addEventListener('canplay', tryPlay, { once: true });
        vid.addEventListener('error', () => resolve(), { once: true });
        if (vid.readyState >= 2) tryPlay();
        setTimeout(resolve, 2000);
      });

      el.appendChild(vid);
    } else if ((item.previewYoutube || item.previewVimeo) && !reduce) {
      const wrap = document.createElement('div');
      wrap.className = 'plate__embed';
      const iframe = document.createElement('iframe');
      if (item.previewYoutube) {
        const id = encodeURIComponent(item.previewYoutube);
        iframe.src = `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&controls=0&loop=1&playlist=${id}&playsinline=1&modestbranding=1&rel=0&iv_load_policy=3&disablekb=1`;
      } else {
        const id = encodeURIComponent(item.previewVimeo);
        iframe.src = `https://player.vimeo.com/video/${id}?background=1&autoplay=1&muted=1&loop=1&dnt=1`;
      }
      iframe.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.setAttribute('tabindex', '-1');
      iframe.setAttribute('aria-hidden', 'true');
      wrap.appendChild(iframe);
      el.appendChild(wrap);
      readyPromise = new Promise((resolve) => {
        iframe.addEventListener('load', () => {
          el.classList.add('is-playing');
          resolve();
        }, { once: true });
        setTimeout(() => {
          el.classList.add('is-playing');
          resolve();
        }, 1400);
      });
    }

    platesEl.appendChild(el);
    return { el, item, mountedAt: now(), readyPromise };
  }

  function destroyPlate(p) {
    if (!p || !p.el) return;
    const v = p.el.querySelector('video');
    if (v) {
      v.pause();
      v.removeAttribute('src');
      v.load();
    }
    p.el.remove();
  }

  function paintProgramme() {
    const i = state.index;
    rows.forEach((r, idx) => {
      const active = idx === i;
      r.classList.toggle('is-on', active);
      if (active) r.setAttribute('aria-current', 'true');
      else r.removeAttribute('aria-current');
    });

    screenEl.classList.toggle('is-live', i >= 0);
    syncPointer();

    const wasOff = cueEl.classList.contains('is-off');
    cueEl.classList.toggle('is-off', i < 0);
    if (i < 0) return;

    const proj = projects[i];
    if (rows[i]) {
      rows[i].scrollIntoView({ block: 'nearest' });
    }

    if (hasColumns) {
      const meta = projColMap.get(i);
      colEls.forEach((c, k) => c.classList.toggle('is-col-active', Boolean(meta && meta.colIdx === k)));
      if (meta) setActiveMobileCol(meta.colIdx);
      if (cueTitleEl) {
        const dispNo = meta ? pad(meta.localNo) : pad(i + 1);
        cueTitleEl.innerHTML = `<i>${dispNo}</i><span>${esc(proj.title)}</span>`;
      }
    } else {
      if (wasOff) cueEl.classList.add('is-instant');
      cueEl.style.setProperty('--i', String(i));
      if (rows[i] && listEl) {
        cueEl.style.setProperty('--cue-y', `${rows[i].offsetTop - listEl.scrollTop}px`);
      }
      if (wasOff) {
        void cueEl.offsetHeight;
        cueEl.classList.remove('is-instant');
      }
    }

    const actLbl = actionLabelFor(proj);
    cueKind.textContent = proj.kind || '';
    cueRoles.textContent = proj.roles || '';
    cueWatch.textContent = actLbl;
    cueWatch.href = `#/${proj.slug}`;
    if (pointerEl) pointerEl.textContent = actLbl;
  }

  function selectIndex(i, { force = false, isOpening = false } = {}) {
    if (i === state.index && !force) return;
    state.index = i;
    state.lastInput = now();
    paintProgramme();

    const targetItem = i < 0 ? DATA.landing || {} : projects[i];
    // Preload neighbor stills quietly
    if (i >= 0 && N > 1) {
      [1, -1].forEach((dir) => {
        const nb = projects[(i + dir + N) % N];
        if (nb && nb.still) new Image().src = nb.still;
      });
    }

    const token = ++swapToken;
    const commitSwap = () => {
      if (token !== swapToken) return;
      const prev = currentPlate;
      const next = buildPlate(targetItem, { isOpening });
      currentPlate = next;
      requestAnimationFrame(() => next.el.classList.add('is-on'));
      setShade(targetItem.shade);
      if (prev) setTimeout(() => destroyPlate(prev), 80);

      if (!isOpening && state.view === 'home') {
        requestAnimationFrame(() => {
          veil.classList.remove('is-fast');
          veil.classList.add('is-open');
        });
      }
    };

    if (!currentPlate || isOpening || reduce) {
      commitSwap();
      if (reduce && state.view === 'home') veil.classList.add('is-open');
    } else {
      veil.classList.add('is-fast');
      veil.classList.remove('is-open');
      setTimeout(commitSwap, 165);
    }
  }

  const stepProject = (dir) => {
    if (!N) return;
    const next = state.index < 0 ? (dir > 0 ? 0 : N - 1) : (state.index + dir + N) % N;
    selectIndex(next);
  };

  /* ------------------------------------------------------------------------
     3. POINTER, HOVER INTENT, WHEEL & KEYBOARD CONTROLS
     ------------------------------------------------------------------------ */

  let pointerInside = false;
  function syncPointer() {
    if (!pointerEl || !fine) return;
    const show = pointerInside && state.view === 'home' && state.index >= 0 && !state.opening;
    pointerEl.classList.toggle('is-on', show);
  }

  if (fine && pointerEl) {
    screenEl.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      pointerInside = true;
      pointerEl.style.left = `${e.clientX}px`;
      pointerEl.style.top = `${e.clientY}px`;
      syncPointer();
    });
    screenEl.addEventListener('pointerleave', () => {
      pointerInside = false;
      syncPointer();
    });
  }

  const markTouch = () => {
    state.lastInput = now();
  };
  window.addEventListener('pointerdown', (e) => {
    state.touch = e.pointerType === 'touch';
    markTouch();
  }, true);
  window.addEventListener('pointermove', markTouch, { passive: true });

  // Hover intent on programme rows
  rows.forEach((row, i) => {
    let hoverTimer = 0;
    row.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch' || state.opening) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => selectIndex(i), 95);
    });
    row.addEventListener('pointerleave', () => clearTimeout(hoverTimer));
    row.addEventListener('focus', () => {
      if (!state.opening && row.matches(':focus-visible')) selectIndex(i);
    });
    // Touch devices: first tap previews still + cue bar, second tap opens film
    row.addEventListener('click', (e) => {
      if (state.touch && state.index !== i) {
        e.preventDefault();
        selectIndex(i);
      }
    });
  });

  listEl.addEventListener('pointerenter', () => { state.overList = true; });
  listEl.addEventListener('pointerleave', () => { state.overList = false; });
  listEl.addEventListener('scroll', () => {
    if (state.index >= 0 && rows[state.index]) {
      cueEl.classList.add('is-instant');
      cueEl.style.setProperty('--cue-y', `${rows[state.index].offsetTop - listEl.scrollTop}px`);
      requestAnimationFrame(() => cueEl.classList.remove('is-instant'));
    }
  }, { passive: true });

  // Click live cinema screen to watch active project (or step into 01)
  let downPt = null;
  screenEl.addEventListener('pointerdown', (e) => {
    downPt = { x: e.clientX, y: e.clientY };
  });
  screenEl.addEventListener('pointerup', (e) => {
    const d = downPt;
    downPt = null;
    if (!d || state.view !== 'home' || state.opening) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (e.pointerType === 'touch' && Math.abs(dy) > 44 && Math.abs(dy) > Math.abs(dx)) {
      stepProject(dy < 0 ? 1 : -1);
      return;
    }
    if (Math.abs(dx) + Math.abs(dy) > 10) return;
    if (state.index >= 0) {
      location.hash = `#/${projects[state.index].slug}`;
    } else {
      stepProject(1);
    }
  });

  // Wheel steps through credits on Home view
  let wheelAcc = 0;
  let lastWheel = 0;
  let lastStep = 0;
  window.addEventListener(
    'wheel',
    (e) => {
      markTouch();
      if (state.view !== 'home') return;
      const colScroll = e.target.closest('.programme-col__list');
      if (colScroll && colScroll.scrollHeight > colScroll.clientHeight + 2) {
        return;
      }
      e.preventDefault();
      if (state.opening) return;
      const t = now();
      if (t - lastWheel > 160) wheelAcc = 0;
      lastWheel = t;
      if (t - lastStep < 620) return;
      wheelAcc += e.deltaY;
      if (Math.abs(wheelAcc) >= 48) {
        stepProject(wheelAcc > 0 ? 1 : -1);
        wheelAcc = 0;
        lastStep = t;
      }
    },
    { passive: false }
  );

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    markTouch();
    if (e.target.closest('input, textarea, select')) {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    if (e.key === 'Escape' && state.view !== 'home') {
      location.hash = '#/';
      return;
    }
    if (state.view === 'film') {
      if (e.key === 'ArrowRight') location.hash = `#/${projects[(state.index + 1) % N].slug}`;
      if (e.key === 'ArrowLeft') location.hash = `#/${projects[(state.index - 1 + N) % N].slug}`;
      return;
    }
    if (state.view !== 'home' || state.opening || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      stepProject(1);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      stepProject(-1);
    } else if (e.key === 'Enter' && state.index >= 0 && (!document.activeElement || document.activeElement === document.body)) {
      location.hash = `#/${projects[state.index].slug}`;
    }
  });

  // Reset to opening loop if user clicks Artist Name or Work while already on Home
  $$('a[href="#/"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (state.view === 'home' && state.index >= 0) {
        e.preventDefault();
        selectIndex(-1);
      }
    });
  });

  /* ------------------------------------------------------------------------
     4. IDLE AUTO-ADVANCE & PROGRESS BAR
     ------------------------------------------------------------------------ */

  let barVal = 0;
  function tickProgress() {
    const t = now();
    let prog = 0;
    const armed =
      state.view === 'home' &&
      !state.opening &&
      !reduce &&
      !document.hidden &&
      !state.overList &&
      currentPlate &&
      N > 0;

    if (armed) {
      const openDwell = (DATA.landing && Number(DATA.landing.dwellMs) > 0) ? Number(DATA.landing.dwellMs) : DWELL_OPEN;
      const dwell = state.index < 0 ? openDwell : DWELL_ITEM;
      const from = Math.max(currentPlate.mountedAt, state.lastInput);
      prog = (t - from) / dwell;
      if (prog >= 1) {
        prog = 0;
        selectIndex((state.index + 1) % N);
      }
    }

    barVal = prog >= barVal ? prog : barVal + (prog - barVal) * 0.22;
    if (barVal < 0.001) barVal = 0;
    if (cueBar) cueBar.style.transform = `scaleX(${Math.min(1, barVal).toFixed(4)})`;
    requestAnimationFrame(tickProgress);
  }
  requestAnimationFrame(tickProgress);

  /* ------------------------------------------------------------------------
     5. FILM PLAYER, INFORMATION & CONTACT ROUTING
     ------------------------------------------------------------------------ */

  function mountFilm(proj, idx) {
    filmNo.textContent = pad(idx + 1);
    filmTitle.textContent = proj.title;
    filmKind.textContent = `${proj.kind || ''}${proj.year ? ` (${proj.year})` : ''}`;
    filmRoles.textContent = proj.roles || '';
    filmPrev.href = `#/${projects[(idx - 1 + N) % N].slug}`;
    filmNext.href = `#/${projects[(idx + 1) % N].slug}`;

    if (Array.isArray(proj.gallery) && proj.gallery.length > 0) {
      let gIdx = 0;
      const imgs = proj.gallery;
      filmFrame.innerHTML = `
        <div class="film__gallery">
          <div class="film__gallery-stage" id="galleryStage" title="Click for next frame">
            <img id="galleryActiveImg" src="${esc(imgs[0])}" alt="${esc(proj.title)}">
          </div>
          <div class="film__gallery-bar">
            <button type="button" id="galPrevBtn">&larr; Prev</button>
            <span id="galCounter">01 / ${pad(imgs.length)}</span>
            <div class="film__gallery-thumbs" id="galThumbs">
              ${imgs.map((src, k) => `<img class="film__gallery-thumb ${k === 0 ? 'is-active' : ''}" data-gidx="${k}" src="${esc(src)}" alt="">`).join('')}
            </div>
            <button type="button" id="galNextBtn">Next &rarr;</button>
          </div>
        </div>`;

      const activeImg = $('#galleryActiveImg', filmFrame);
      const counter = $('#galCounter', filmFrame);
      const thumbs = $$('.film__gallery-thumb', filmFrame);
      const setFrame = (next) => {
        gIdx = (next + imgs.length) % imgs.length;
        activeImg.src = imgs[gIdx];
        counter.textContent = `${pad(gIdx + 1)} / ${pad(imgs.length)}`;
        thumbs.forEach((t, k) => t.classList.toggle('is-active', k === gIdx));
      };

      $('#galleryStage', filmFrame).addEventListener('click', () => setFrame(gIdx + 1));
      $('#galPrevBtn', filmFrame).addEventListener('click', () => setFrame(gIdx - 1));
      $('#galNextBtn', filmFrame).addEventListener('click', () => setFrame(gIdx + 1));
      thumbs.forEach((t) => t.addEventListener('click', () => setFrame(Number(t.dataset.gidx))));
    } else if (proj.youtube) {
      const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(proj.youtube)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
      filmFrame.innerHTML = `<iframe src="${src}" title="${esc(proj.title)}" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe>`;
    } else if (proj.vimeo) {
      const src = `https://player.vimeo.com/video/${encodeURIComponent(proj.vimeo)}?autoplay=1&title=0&byline=0&portrait=0&dnt=1`;
      filmFrame.innerHTML = `<iframe src="${src}" title="${esc(proj.title)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`;
    } else if (proj.driveId) {
      const src = `https://drive.google.com/file/d/${encodeURIComponent(proj.driveId)}/preview`;
      filmFrame.innerHTML = `<iframe src="${src}" title="${esc(proj.title)}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
    } else if (proj.videoUrl) {
      filmFrame.innerHTML = `<video src="${esc(proj.videoUrl)}" ${proj.still ? `poster="${esc(proj.still)}"` : ''} controls autoplay playsinline></video>`;
    } else if (proj.instagramUrl) {
      const cleanIg = proj.instagramUrl.split('?')[0].replace(/\/?$/, '/');
      filmFrame.innerHTML = `
        <div class="film__placeholder" style="border-style:solid; border-color:rgba(244,243,239,0.18);">
          ${proj.still ? `<img src="${esc(proj.still)}" alt="" style="opacity:0.42;">` : ''}
          <div class="film__placeholder-copy">
            <strong>${esc(proj.title)}</strong>
            <span>${esc(proj.kind || 'Campaign Film')}</span>
            <a href="${esc(cleanIg)}" target="_blank" rel="noopener" style="margin-top:8px; display:inline-block; padding:10px 18px; background:var(--orange); color:var(--paper); font-weight:800; letter-spacing:0.08em;">Watch Campaign on Instagram &nearr;</a>
          </div>
        </div>`;
    } else if (proj.externalUrl) {
      filmFrame.innerHTML = `
        <div class="film__placeholder" style="border-style:solid; border-color:rgba(244,243,239,0.18);">
          ${proj.still ? `<img src="${esc(proj.still)}" alt="" style="opacity:0.42;">` : ''}
          <div class="film__placeholder-copy">
            <strong>${esc(proj.title)}</strong>
            <span>${esc(proj.kind || '')}${proj.roles ? ` &middot; ${esc(proj.roles)}` : ''}</span>
            <a href="${esc(proj.externalUrl)}" target="_blank" rel="noopener" style="margin-top:8px; display:inline-block; padding:10px 18px; background:var(--orange); color:var(--paper); font-weight:800; letter-spacing:0.08em;">${esc(proj.externalLabel || 'Open Feature')} &nearr;</a>
          </div>
        </div>`;
    } else {
      const phStill = proj.still || (DATA.landing && DATA.landing.still) || '../assets/images/pylon-hero-reel-poster.jpg';
      filmFrame.innerHTML = `
        <div class="film__placeholder">
          ${phStill ? `<img src="${esc(phStill)}" alt="">` : ''}
          <div class="film__placeholder-copy">
            <strong>${esc(proj.placeholderNote || 'Selected Reel & Project Cut — Coming Soon')}</strong>
            <span>${esc(DATA.name)} &middot; Pylon Pictures</span>
          </div>
        </div>`;
    }

    document.title = `${proj.title} — ${DATA.name} — PYLON PICTURES`;
  }

  let finishOpening = () => {};

  function showView(nextView, projIdx = -1) {
    const prevView = state.view;
    state.view = nextView;
    document.body.dataset.view = nextView;

    // Highlight active masthead tab
    const activeTab =
      nextView === 'information'
        ? 'information'
        : nextView === 'contact'
        ? 'contact'
        : 'work';

    $$('.mast-nav a[data-nav]').forEach((a) => {
      a.classList.toggle('is-on', a.dataset.nav === activeTab);
    });

    if (nextView !== 'film') {
      filmFrame.innerHTML = '';
    }

    syncPointer();

    if (nextView === 'home') {
      document.title = BASE_TITLE;
      if (!currentPlate) {
        selectIndex(state.index, { force: true, isOpening: state.opening });
      } else if (!state.opening) {
        veil.classList.remove('is-fast');
        veil.classList.add('is-open');
        const vid = currentPlate.el.querySelector('video');
        if (vid && vid.paused) vid.play().catch(() => {});
      }
      return;
    }

    // Leaving Home view: end opening animation immediately & pause background video if entering Film
    finishOpening();
    if (currentPlate) {
      const vid = currentPlate.el.querySelector('video');
      if (vid && nextView === 'film') vid.pause();
      else if (vid && vid.paused && !reduce) vid.play().catch(() => {});
    }

    if (nextView === 'film') {
      state.index = projIdx;
      paintProgramme();
      mountFilm(projects[projIdx], projIdx);
    } else if (nextView === 'information') {
      document.title = `Information — ${DATA.name} — PYLON PICTURES`;
      if (prevView !== 'information' && infoEl) infoEl.scrollTop = 0;
    } else if (nextView === 'contact') {
      document.title = `Contact — ${DATA.name} — PYLON PICTURES`;
      if (prevView !== 'contact' && contactEl) contactEl.scrollTop = 0;
    }
  }

  function route() {
    const hash = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    if (hash === 'information') return showView('information');
    if (hash === 'contact') return showView('contact');
    const idx = projects.findIndex((p) => p.slug === hash);
    if (idx >= 0) return showView('film', idx);
    return showView('home');
  }

  window.addEventListener('hashchange', route);

  const toTopBtn = $('#toTopBtn');
  if (toTopBtn && infoEl) {
    toTopBtn.addEventListener('click', () => {
      infoEl.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  /* ------------------------------------------------------------------------
     6. IN-SITE CONTACT FORM SUBMISSION
     ------------------------------------------------------------------------ */

  const contactForm = $('#portfolioContactForm');
  const contactStatus = $('#contactStatus');
  const contactSubmit = $('#contactSubmitBtn');

  if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!DATA.formEndpoint) return;

      const fd = new FormData(contactForm);
      if (fd.get('_gotcha')) return; // Honeypot caught bot

      fd.append('artist', DATA.name || '');
      fd.append('artist_email', DATA.email || '');
      fd.append('_subject', `[Pylon Portfolio — ${DATA.name}] Inquiry from ${fd.get('name') || 'Website'}`);

      contactSubmit.disabled = true;
      contactSubmit.textContent = 'Sending...';
      contactStatus.className = 'contact-status';
      contactStatus.textContent = '';

      try {
        const res = await fetch(DATA.formEndpoint, {
          method: 'POST',
          body: fd,
          headers: { Accept: 'application/json' }
        });

        if (res.ok) {
          contactForm.reset();
          $$('.scope-pill.is-selected').forEach((p) => p.classList.remove('is-selected'));
          if (scopeInput) scopeInput.value = '';
          contactStatus.className = 'contact-status is-success';
          contactStatus.textContent = `Message sent directly to ${DATA.name.split(' ')[0]}. Expect a reply shortly.`;
        } else {
          throw new Error('Submission failed');
        }
      } catch (err) {
        contactStatus.className = 'contact-status is-error';
        contactStatus.textContent = `Could not send right now — copy ${DATA.email} on the left to reach ${DATA.name.split(' ')[0]} directly.`;
      } finally {
        contactSubmit.disabled = false;
        contactSubmit.textContent = 'Send Inquiry';
      }
    });
  }

  /* ------------------------------------------------------------------------
     7. INITIAL BOOT & OPENING SEQUENCE
     ------------------------------------------------------------------------ */

  if (!state.opening) {
    document.body.classList.remove('is-opening');
  }

  route();

  if (state.opening) {
    let done = false;
    const timers = [];

    finishOpening = () => {
      if (done) return;
      done = true;
      state.opening = false;
      state.lastInput = now();
      timers.forEach(clearTimeout);
      veil.classList.remove('is-opening-fade');
      if (state.view === 'home') veil.classList.add('is-open');
      if (currentPlate) currentPlate.el.classList.remove('is-opening-zoom');
      document.body.classList.remove('is-opening');
      rows.forEach((r) => { r.style.transitionDelay = '0ms'; });
      syncPointer();
      // Quietly warm project stills in background cache
      projects.forEach((p) => { if (p.still) new Image().src = p.still; });
    };

    const readyFonts =
      document.fonts && document.fonts.ready
        ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))])
        : Promise.resolve();

    readyFonts.then(() => {
      if (done) return;
      const word = $('#artistNameWord');
      if (word) word.style.transform = 'translateY(0)';
    });

    const plateReady = currentPlate ? currentPlate.readyPromise : Promise.resolve();
    Promise.all([plateReady, new Promise((r) => setTimeout(r, 420))]).then(() => {
      if (done) return;
      veil.classList.add('is-opening-fade', 'is-open');
      if (currentPlate) currentPlate.el.classList.remove('is-opening-zoom');

      timers.push(setTimeout(() => document.body.classList.remove('is-opening'), 360));
      timers.push(setTimeout(finishOpening, 2100));
    });

    ['pointerdown', 'keydown', 'wheel'].forEach((evt) => {
      window.addEventListener(evt, finishOpening, { once: true, passive: true });
    });
  } else {
    projects.forEach((p) => { if (p.still) new Image().src = p.still; });
  }
  }
})();
