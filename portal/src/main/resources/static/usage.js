/* Usage analytics for the website, off until the visitor agrees. Google's script is not even requested before that.
   Sent: which page was opened. Never: the query or hash of an address, what is typed, or the account. docs/USAGE_ANALYTICS.md */
(function (w) {
  'use strict';
  const d = w.document, KEY = 'ewb.usage.v1';
  // Pages that ask. A question over a calculator would be in the way.
  const ASK = ['/', '/index.html', '/start.html', '/portal.html', '/downloads', '/downloads.html', '/support', '/support.html'];
  const read = () => { try { return w.localStorage.getItem(KEY); } catch (e) { return null; } };
  const write = v => { try { w.localStorage.setItem(KEY, v); } catch (e) { } };
  const agent = w.navigator.userAgent || '';
  // The apps have their own setting and report for themselves.
  const inApp = () => !!w.EWBPages || !!d.documentElement.dataset.app || /ElectricalWorkbenchApp|EWBWindows|; wv\)/.test(agent)
    || (/iPhone|iPad|iPod/.test(agent) && !/Safari\//.test(agent)) || (/Macintosh/.test(agent) && w.navigator.maxTouchPoints > 1 && !/Safari\//.test(agent));
  let id = '', started = false;

  function start() {
    if (started || !id || read() !== 'yes') return;
    started = true;
    w['ga-disable-' + id] = false;
    w.dataLayer = w.dataLayer || [];
    function gtag() { w.dataLayer.push(arguments); }
    const denied = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
    gtag('consent', 'default', Object.assign({ analytics_storage: 'granted' }, denied));
    gtag('js', new Date());
    let from = '';
    try { const r = new URL(d.referrer); if (r.origin !== w.location.origin) from = r.origin + '/'; } catch (e) { }
    gtag('config', id, {
      page_location: w.location.origin + w.location.pathname, page_title: w.location.pathname, page_referrer: from,
      allow_google_signals: false, allow_ad_personalization_signals: false
    });
    const s = d.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id; d.head.append(s);
  }
  function stop() {
    if (id) w['ga-disable-' + id] = true;
    d.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => /^_ga/.test(n)).forEach(n => {
      for (const domain of ['', '; domain=' + w.location.hostname, '; domain=.' + w.location.hostname]) d.cookie = n + '=; Max-Age=0; path=/' + domain;
    });
  }
  function choose(yes) { write(yes ? 'yes' : 'no'); d.getElementById('ewb-usage-ask')?.remove(); if (yes) { if (started) w['ga-disable-' + id] = false; else start(); } else stop(); show(); }

  function button(text, yes, main) {
    const b = d.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = () => choose(yes);
    b.style.cssText = 'min-height:44px;padding:8px 16px;border-radius:8px;font:600 14px system-ui,sans-serif;cursor:pointer;border:1px solid #86c8e4;' + (main ? 'background:#86c8e4;color:#08222e' : 'background:transparent;color:#f2f7ff');
    return b;
  }
  function ask() {
    const box = d.createElement('section'); box.id = 'ewb-usage-ask'; box.className = 'no-print'; box.setAttribute('aria-label', 'Usage statistics');
    box.style.cssText = 'position:fixed;z-index:9999;left:12px;right:12px;bottom:12px;max-width:640px;margin:auto;box-sizing:border-box;padding:14px 16px;border-radius:12px;background:#132a3c;color:#f2f7ff;border:1px solid #3a546b;box-shadow:0 10px 30px #0008;font:14px/1.5 system-ui,sans-serif;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center';
    const words = d.createElement('div'); words.style.cssText = 'flex:1 1 260px';
    words.append('May we count which pages are used, with Google Analytics? Your calculations and account are not sent. ');
    const more = d.createElement('a'); more.href = '/privacy.html#usage'; more.textContent = 'Details'; more.style.color = '#86c8e4'; words.append(more);
    box.append(words, button('No', false, false), button('Yes', true, false)); d.body.append(box);
  }
  // The privacy page holds the switch, so the choice can be changed at any time.
  function show() {
    const host = d.getElementById('usage-choice'); if (!host) return;
    host.textContent = '';
    if (!id) { host.textContent = 'Usage statistics are not in use on this website now.'; return; }
    const label = d.createElement('label'), box = d.createElement('input'); box.type = 'checkbox'; box.checked = read() === 'yes'; box.onchange = () => choose(box.checked);
    label.append(box, ' Share which pages I use, in this browser'); host.append(label);
  }
  async function begin() {
    if (w.self !== w.top || inApp()) return;
    try { const r = await w.fetch('/api/public/usage-config'); if (r.ok) id = (await r.json()).measurementId || ''; } catch (e) { return; }
    if (!/^G-[A-Z0-9]{6,14}$/.test(id)) id = '';
    show();
    if (!id) return;
    if (read() === 'yes') start();
    else if (read() !== 'no' && (ASK.includes(w.location.pathname) || /^\/tools(\/|$)/.test(w.location.pathname))) ask();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', begin); else begin();
})(window);
