/* ==========================================================================
   PYLON PICTURES: VISIT COUNTER (numbers.js)
   Adds to daily totals for the private Pylon numbers app. It sets no cookie,
   stores nothing on the visitor's device and sends no ID. It stays off for
   anyone whose browser asks not to be tracked.
   ========================================================================== */
(() => {
  'use strict';
  const ENDPOINT = 'https://pylon-numbers.jackson-1eb.workers.dev/hit';
  if (!/(^|\.)pylonpictures\.com$/.test(location.hostname)) return;
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;

  const send = (event) => {
    const body = JSON.stringify(event);
    try { if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, body)) return; } catch (_) {}
    try { fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', keepalive: true, body }).catch(() => {}); } catch (_) {}
  };

  // Only the site a visitor came from is sent, never the full address of the page
  let from = '';
  try { from = document.referrer ? new URL(document.referrer).origin : ''; } catch (_) {}
  const query = new URLSearchParams(location.search);
  send({ e: 'view', p: location.pathname, r: from, t: query.get('from') || query.get('utm_campaign') || query.get('utm_source') || '' });

  function label(link) {
    let url;
    try { url = new URL(link.href, location.href); } catch (_) { return ''; }
    const inside = url.hostname === location.hostname;
    if (inside && url.hash === '#contact') return 'Book us';
    if (inside && url.pathname.includes('/roster/')) return 'Crew ' + url.pathname.split('/').pop().replace('.html', '').replace(/-/g, ' ');
    if (inside) return location.pathname.startsWith('/links') && url.pathname === '/' ? 'See our work' : '';
    if (/youtu\.be$|youtube\.com$/.test(url.hostname)) {
      if (url.pathname.includes('QEt7gIo5ziw') || url.search.includes('QEt7gIo5ziw')) return 'Watch the film';
      return url.pathname.startsWith('/@') ? 'YouTube channel' : 'Selected work';
    }
    if (/instagram\.com$/.test(url.hostname)) return 'Instagram';
    return url.hostname.replace(/^www\./, '');
  }
  document.addEventListener('click', (e) => {
    const link = e.target.closest && e.target.closest('a[href]');
    const k = link && label(link);
    if (k) send({ e: 'tap', k });
  }, { passive: true });

  // Inquiry form: how far people get, once per step and page view. Nothing they type is read.
  const form = document.getElementById('inquiryForm');
  if (!form) return;
  const seen = new Set();
  const reach = (k) => { if (!seen.has(k)) { seen.add(k); send({ e: 'form', k }); } };
  form.addEventListener('input', () => reach('1'), { passive: true });
  const look = () => {
    const step = form.querySelector('.inq-step.is-active');
    if (step && step.dataset.step !== '1' && !step.hidden) reach(step.dataset.step);
    const done = document.getElementById('inqDone');
    if (done && !done.hidden) reach('sent');
  };
  new MutationObserver(look).observe(form.parentElement || form, { subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
})();
