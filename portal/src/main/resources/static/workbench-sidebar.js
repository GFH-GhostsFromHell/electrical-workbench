/* The website's menu, on every signed-in page. It never goes away: it is made smaller (icons) or bigger, and stays that way.
   The Windows app has its own menu, and the phone apps have their own tabs, so nothing is drawn inside an app or a frame.
   Below 1001 px the dashboard keeps its strip of links and other pages keep their own header.
   It is drawn in a shadow root, so no page's own styles reach it. Keep PLACES the same as the menu in portal.html. */
(function (w) {
 'use strict';
 const d = w.document, html = d.documentElement, ua = w.navigator.userAgent, path = w.location.pathname;
 const SIZE = 'ewb.sidebar.v1', WHO = 'ewb.sidebar.who.v1', portal = path === '/portal.html';
 const inApp = w.self !== w.top || w.EWBPages || html.dataset.app || (w.chrome && w.chrome.webview) || /ElectricalWorkbenchApp|; wv\)/.test(ua) || (/AppleWebKit/.test(ua) && !/Safari\//.test(ua));
 if (w.EWBSidebar || inApp || !/^https?:$/.test(w.location.protocol) || /\.androidplatform\.net$/.test(w.location.hostname) || ['/', '/index.html', '/account.html'].includes(path)) return;
 // Open to visitors, so these ask the server nothing: the menu shows only when this tab already knows who is signed in.
 const open = /^\/(account-deletion|privacy|support|terms|downloads|testers|move-work)(\.html)?$|^\/(tools|blog)(\/|$)/.test(path);
 const I = {
  home: 'M3 11L12 3L21 11M5.5 9.5V20.5H18.5V9.5M10 20.5V14H14V20.5', search: 'M10.5 4A6.5 6.5 0 1 1 10.5 17A6.5 6.5 0 1 1 10.5 4M15.3 15.3L21 21',
  shield: 'M12 2.5L20 5.5V11.5C20 16.5 16.8 20 12 21.5C7.2 20 4 16.5 4 11.5V5.5ZM8.5 12L11 14.5L15.5 9.5', check: 'M5 3.5H19V21.5H5ZM9 2H15V5.5H9ZM8.5 13L11 15.5L15.5 10.5',
  folder: 'M2.5 5H9.5L11.5 7.5H21.5V19.5H2.5ZM2.5 11H21.5', meter: 'M5 2.5H19V21.5H5ZM8 5.5H16V10H8ZM12 12.5A3 3 0 1 1 12 18.5A3 3 0 1 1 12 12.5M12 15.5L13.8 13.7',
  news: 'M3 4.5H17.5V19.5H5A2 2 0 0 1 3 17.5ZM17.5 9H21V17.5A2 2 0 0 1 17.5 18.5M6.5 8.5H14M6.5 12H14M6.5 15.5H11',
  settings: 'M3 6.5H12M17 6.5H21M14.5 4A2.5 2.5 0 1 1 14.5 9A2.5 2.5 0 1 1 14.5 4M3 17.5H7M12 17.5H21M9.5 15A2.5 2.5 0 1 1 9.5 20A2.5 2.5 0 1 1 9.5 15',
  clock: 'M12 2.5A9.5 9.5 0 1 1 12 21.5A9.5 9.5 0 1 1 12 2.5M12 6.5V12L16 14.5', people: 'M8.5 4.5A3.5 3.5 0 1 1 8.5 11.5A3.5 3.5 0 1 1 8.5 4.5M2 20C2 16 4.8 14 8.5 14S15 16 15 20M16 5A3.3 3.3 0 0 1 16 11.2M17.5 14.4C20.3 15 22 17 22 20',
  help: 'M12 2.5A9.5 9.5 0 1 1 12 21.5A9.5 9.5 0 1 1 12 2.5M9.3 9.3A2.8 2.8 0 1 1 12 12.6V14.2M12 17.2V17.4', out: 'M14 3.5H4.5V20.5H14M10 12H21M17 8L21 12L17 16',
  smaller: 'M3.5 4H20.5V20H3.5ZM9 4V20M16 9L13 12L16 15', bigger: 'M3.5 4H20.5V20H3.5ZM9 4V20M13 9L16 12L13 15'
 };
 // key, words, picture, address, and the account that sees it. `view` is a part of the dashboard, not a page of its own.
 const PLACES = [
  ['home', 'Home', 'home', '/portal.html', '', 'dashboard'], ['tools', 'Find a Tool', 'search', '/start.html'], ['safety', 'Health & Safety', 'shield', '/health-safety.html'],
  ['testing', 'Testing & Commissioning', 'check', '/start.html?category=testing'], ['projects', 'Projects & Saved Work', 'folder', '/field-suite.html#projects'],
  ['fault', 'Equipment Troubleshooting', 'meter', '/troubleshooting-kb.html'], ['news', 'Code Updates', 'news', '/news.html'], ['profile', 'Profile & Settings', 'settings', '/portal.html#profile', '', 'profile'],
  ['workers', 'Manage workers', 'clock', '/account-management.html?scope=enterprise', 'team'], ['team', 'Business Team', 'people', '/portal.html#enterprise', 'team', 'enterprise'],
  ['admin', 'Administration', 'settings', '/portal.html#admin', 'admin', 'admin']
 ];
 const read = (store, key) => { try { return w[store].getItem(key); } catch (e) { return null; } }, write = (store, key, v) => { try { v === null ? w[store].removeItem(key) : w[store].setItem(key, v); } catch (e) { /* it lasts until the page closes */ } };
 let person = null, chosen = read('localStorage', SIZE), root, host;
 try { person = JSON.parse(read('sessionStorage', WHO)); } catch (e) { person = null; }
 if (!person || typeof person.who !== 'string') person = null;
 // Until someone chooses, a smaller window starts with icons, so the worksheet keeps its room.
 const small = () => (chosen === 'small' || chosen === 'full' ? chosen === 'small' : w.innerWidth < 1280);
 function place() {
  if (path === '/start.html') return new URLSearchParams(w.location.search).get('category') === 'testing' ? 'testing' : 'tools';
  if (path === '/account-management.html') return person && person.admin ? 'admin' : 'workers';
  return { '/portal.html': 'home', '/health-safety.html': 'safety', '/field-suite.html': 'projects', '/account-records.html': 'projects', '/project-calculations.html': 'projects', '/troubleshooting-kb.html': 'fault', '/news.html': 'news', '/trade-credentials.html': 'profile', '/support.html': 'help' }[path] || (open ? '' : 'tools');
 }
 const oldButton = view => d.querySelector('.sidebar .nav [data-view="' + view + '"]');
 const CSS = `:host{all:initial;position:fixed;z-index:30;inset:0 auto 0 0;width:var(--ewb-side);display:none}@media screen and (min-width:1001px){:host{display:block}}
*{box-sizing:border-box}.bar{height:100%;display:flex;flex-direction:column;padding:14px 12px 12px;color:var(--ewb-nav-text,#fff);background-color:var(--ewb-nav,#132a3c);font:500 14.5px/1.35 Inter,"Segoe UI",system-ui,-apple-system,Roboto,sans-serif;border-right:1px solid #ffffff26;overflow:hidden}
/* The same line of towers at night, low in the menu, in the menu's own colour. High Contrast has none. */
.scene{background-image:linear-gradient(var(--ewb-nav,#132a3c) 50%,transparent 96%),linear-gradient(var(--ewb-nav,#132a3c),var(--ewb-nav,#132a3c)),url("/sign-in-scene-midnight.webp");background-size:auto,auto,auto min(560px,54vh);background-position:0 0,0 0,88% 100%;background-repeat:no-repeat;background-blend-mode:normal,color,normal}
:host-context(html[data-ewb-theme=contrast]) .scene{background-image:none}.small .bar{background-image:none}
.top{display:flex;align-items:center;gap:10px;padding:0 0 12px 8px;margin-bottom:10px;border-bottom:1px solid #ffffff26}.top img{width:30px;height:30px;flex:none}.brand{flex:1;min-width:0;font-weight:650;font-size:15.5px;line-height:1.2;color:inherit;text-decoration:none}.brand small{display:block;font-weight:400;font-size:12px;margin-top:3px}
button,a.row{font:inherit;color:inherit;background:none;border:1px solid transparent;border-radius:9px;cursor:pointer;text-decoration:none;text-align:left}
.size{flex:none;width:44px;height:44px;display:grid;place-items:center}
svg{width:21px;height:21px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
nav{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;gap:2px;scrollbar-width:thin;scrollbar-color:#ffffff55 transparent}
.row{position:relative;display:flex;align-items:center;gap:13px;width:100%;min-height:44px;padding:7px 11px;flex:none}.row:hover,.size:hover{background:#ffffff1a}
.row[aria-current]{background:#ffffff24;font-weight:600}.row[aria-current]::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:3px;border-radius:2px;background:#fa0}
:host-context(html[data-ewb-theme=contrast]) .row[aria-current]{border-color:#fff}
:focus-visible{outline:3px solid #ffd27a;outline-offset:-3px}
.foot{padding-top:10px;margin-top:10px;border-top:1px solid #ffffff33}.who{font-size:12.5px;font-weight:400;padding:0 11px 8px;overflow-wrap:anywhere}
.small .bar{padding-inline:9px}.small .top{flex-direction:column;padding-left:0}.small :is(.brand,.who,.row span){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.small .row{justify-content:center;padding:7px 0}
@media(max-height:620px){.row{min-height:38px;padding-block:4px}}`;
 const PAGE = `@media screen and (min-width:1001px){html.ewb-side{padding-left:var(--ewb-side)!important}html.ewb-side::before{content:"";position:fixed;z-index:-1;inset:0 auto 0 0;width:var(--ewb-side);background:var(--ewb-nav,#132a3c)}
html.ewb-side .shell:has(>.sidebar){grid-template-columns:minmax(0,1fr)!important}html.ewb-side .shell>.sidebar{display:none!important}html.ewb-side .pd{left:var(--ewb-side)}}@media print{html.ewb-side{padding-left:0!important}}`;
 const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + I[name] + '"/></svg>';
 function el(tag, cls, words, picture) { const e = d.createElement(tag); if (cls) e.className = cls; if (picture) e.innerHTML = icon(picture); if (words) { const s = d.createElement('span'); s.textContent = words; e.append(s); } return e; }
 function resize() {
  const tight = small(); html.style.setProperty('--ewb-side', tight ? '64px' : '248px'); if (!root) return;
  root.querySelector('.frame').className = 'frame' + (tight ? ' small' : ''); const b = root.querySelector('.size'), words = tight ? 'Make the menu bigger' : 'Make the menu smaller';
  b.innerHTML = icon(tight ? 'bigger' : 'smaller'); b.title = words; b.setAttribute('aria-label', words); b.setAttribute('aria-expanded', String(!tight));
  root.querySelectorAll('.row').forEach(r => { if (tight) r.title = r.textContent; else r.removeAttribute('title'); });
 }
 function choose(size) { chosen = size; write('localStorage', SIZE, size); resize(); w.dispatchEvent(new Event('resize')); } // drawings fit themselves to the new width
 async function signOut() { write('sessionStorage', WHO, null); try { await w.fetch('/logout', { method: 'POST' }); } finally { w.location.href = '/'; } }
 function rows() {
  const nav = root.querySelector('nav'), focused = root.activeElement && root.activeElement.dataset.key, view = portal && d.querySelector('.sidebar .nav [aria-current=page]');
  const now = view ? (PLACES.find(p => p[5] === view.dataset.view) || [])[0] : place(); nav.replaceChildren();
  for (const [key, words, picture, href, needs, part] of PLACES) {
   if (needs && !person[needs]) continue;
   const a = el('a', 'row', words, picture); a.href = href; a.dataset.key = key; if (key === now) a.setAttribute('aria-current', 'page');
   if (portal && part) a.addEventListener('click', e => { const b = oldButton(part); if (!b || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); b.click(); w.history.replaceState(null, '', href); });
   nav.append(a);
  }
  root.querySelector('.who').textContent = person.who; const help = root.querySelector('.help'); if (now === 'help') help.setAttribute('aria-current', 'page');
  if (focused) nav.querySelector('[data-key="' + focused + '"]')?.focus(); resize();
 }
 function draw() {
  if (!d.body || !person) return; html.classList.add('ewb-side'); if (root) return rows();
  const style = d.createElement('style'); style.textContent = PAGE; d.head.append(style);
  host = d.createElement('div'); host.id = 'ewb-sidebar'; host.className = 'no-print'; root = host.attachShadow({ mode: 'open' });
  const css = d.createElement('style'); css.textContent = CSS; const frame = el('div', 'frame'), bar = el('aside', 'bar scene'), top = el('div', 'top'), brand = el('a', 'brand'), size = el('button', 'size'), nav = el('nav'), foot = el('div', 'foot'), help = el('a', 'row help', 'Help & support', 'help'), out = el('button', 'row', 'Sign out', 'out'), logo = d.createElement('img'), sub = d.createElement('small');
  frame.style.height = '100%'; bar.setAttribute('aria-label', 'Electrical Workbench menu'); nav.setAttribute('aria-label', 'Main navigation'); logo.src = '/favicon.svg'; logo.alt = ''; brand.href = '/portal.html'; sub.textContent = 'CEC 2024, Canada'; brand.append('Electrical Workbench', sub);
  size.type = out.type = 'button'; size.addEventListener('click', () => choose(small() ? 'full' : 'small')); help.href = '/support.html'; out.addEventListener('click', signOut);
  top.append(logo, brand, size); foot.append(el('div', 'who'), help, out); bar.append(top, nav, foot); frame.append(bar); root.append(css, frame); d.body.prepend(host); rows();
 }
 function know(next) { person = next; write('sessionStorage', WHO, next && JSON.stringify(next)); if (next) draw(); else html.classList.remove('ewb-side'); }
 // The dashboard already asks who is signed in and what they may open. Its own menu is the record of that; this one follows it.
 function follow() {
  const menu = d.querySelector('.sidebar'), look = () => {
   const who = d.getElementById('sideWho'), admin = d.getElementById('adminNav'), workers = d.getElementById('enterpriseAccountsNav'); if (!who || /^Loading/.test(who.textContent)) return;
   know({ who: who.textContent, team: !!workers && !workers.hidden, admin: !!admin && admin.style.display === 'flex' });
   const part = w.location.hash.slice(1); if (['profile', 'admin'].includes(part) && !follow[part] && (part !== 'admin' || person.admin)) { follow[part] = true; oldButton(part).click(); }
  };
  new MutationObserver(look).observe(menu, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'style', 'aria-current'] }); look();
 }
 async function start() {
  draw(); if (portal) return follow(); if (person || open) return;
  try {
   const r = await w.fetch('/api/profile', { credentials: 'same-origin', headers: { Accept: 'application/json' } }); if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) return;
   const p = await r.json(), tier = p.subscriptionTier || 'TIER_1'; if (p.username) know({ who: (p.displayName || p.username) + ' · ' + (tier === 'ADMIN' ? 'Administrator' : tier.replace('_', ' ')), team: tier === 'TIER_4', admin: tier === 'ADMIN' });
  } catch (e) { /* no connection: the page keeps its own links */ }
 }
 w.EWBSidebar = { choose, isSmall: small }; if (person) html.classList.add('ewb-side'); resize();
 w.addEventListener('resize', () => { if (chosen !== 'small' && chosen !== 'full') resize(); });
 w.addEventListener('storage', e => { if (e.key === SIZE) { chosen = e.newValue; resize(); } });
 if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})(window);
