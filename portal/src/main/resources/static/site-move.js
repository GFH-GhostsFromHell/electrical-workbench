/* Carries work saved in one browser from the old address to electricalworkbench.ca.
 * Browsers keep saved work per address, so it does not follow the site by itself.
 * It copies, never deletes, and never replaces something already saved at the new address.
 * The website uses it through /move-work.html. The phone and Windows apps run the same merge themselves.
 */
(function (root) {
  'use strict';
  const NEW = 'https://electricalworkbench.ca', OLD = 'https://remote-javafx-portal.onrender.com', DONE = 'ewb.siteMove.done.v1', LIMIT = 12000000;
  const ONE_LINE = 'ewb.oneLine.v1', MIRROR = 'ewb.sync.v1.', 
    // Not carried: the clipboard and one-time hand-offs between two open pages, which would be acted on again.
    ours = key => /^(ewb?\.|electricalWorkbench)/.test(key) && !/^ewb\.(siteMove|assist\.request|planTakeoff\.handoff|[A-Za-z]+\.(add|clip)\.)/.test(key);
  const parse = text => { try { return JSON.parse(text); } catch (e) { return undefined; } };
  const plain = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const name = row => plain(row) ? row._syncId || row.id : undefined;
  /** Everything this app saved at the current address. */
  function collect(store) { const all = {}; for (let i = 0; i < store.length; i++) { const key = store.key(i); if (ours(key)) all[key] = store.getItem(key); } return all; }
  /** The value to save when both addresses have one, or null to leave the newer address as it is. */
  function join(key, mine, theirs) {
    if (mine === theirs) return null;
    const a = parse(mine), b = parse(theirs);
    if (key === ONE_LINE && plain(a) && plain(b) && plain(a.drawings) && plain(b.drawings)) {
      const extra = Object.entries(b.drawings).filter(([id]) => !Object.hasOwn(a.drawings, id));
      return extra.length ? JSON.stringify({ ...a, drawings: { ...a.drawings, ...Object.fromEntries(extra) } }) : null;
    }
    if (Array.isArray(a) && Array.isArray(b) && b.some(plain)) {
      const have = new Set(a.map(name).filter(Boolean)), same = new Set(a.map(v => JSON.stringify(v)));
      const extra = b.filter(row => name(row) ? !have.has(name(row)) : !same.has(JSON.stringify(row)));
      return extra.length ? JSON.stringify(a.concat(extra)) : null;
    }
    return null;
  }
  /** Adds `items` to `store`. A sync marker is written only after the records it describes are safely saved. */
  function merge(store, items) {
    const result = { added: 0, joined: 0, kept: 0, failed: 0 };
    if (!plain(items)) return result;
    const keys = Object.keys(items).filter(key => ours(key) && typeof items[key] === 'string').sort((a, b) => a.startsWith(MIRROR) - b.startsWith(MIRROR));
    for (const key of keys) {
      // Without its records, a sync marker would look like a deletion.
      if (key.startsWith(MIRROR) && result.failed) { result.failed++; continue; }
      try {
        const mine = store.getItem(key);
        if (mine === null) { store.setItem(key, items[key]); result.added++; continue; }
        const both = join(key, mine, items[key]);
        if (both === null) result.kept++; else { store.setItem(key, both); result.joined++; }
      } catch (e) { result.failed++; }
    }
    return result;
  }
  const api = { NEW, OLD, DONE, collect, merge };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.EWBSiteMove = api;
  if (!root.document) return;

  const page = root.location.pathname, size = items => Object.values(items).reduce((n, v) => n + v.length, 0);
  // The new address: accepts work only from the old address, only in the window the old address opened.
  if (root.location.origin === NEW && page === '/move-work.html' && root.opener) {
    const say = text => { root.document.getElementById('moveStatus').textContent = text; };
    let used = false;
    root.addEventListener('message', event => {
      if (event.origin !== OLD || event.source !== root.opener || used || !event.data || event.data.type !== 'ewb-move-items') return;
      used = true;
      const items = event.data.items;
      if (!plain(items) || size(items) > LIMIT) { say('This work could not be read. Nothing was changed.'); return; }
      const r = merge(root.localStorage, items), moved = r.added + r.joined;
      say(r.failed ? 'This browser ran out of room, so some work was not copied. It is still at the old address.' : moved ? 'Your saved work is here now. You can close the old page.' : 'Everything was already here. Nothing was changed.');
      root.document.getElementById('moveOpen').hidden = false;
      root.opener.postMessage({ type: 'ewb-move-result', ok: !r.failed }, OLD);
    });
    say('Copying your saved work…');
    root.opener.postMessage({ type: 'ewb-move-ready' }, OLD);
    return;
  }
  // The old address: offers the copy once there is something to copy. Apps do this themselves.
  const agent = root.navigator.userAgent;
  if (root.location.origin !== OLD || page === '/move-work.html' || page === '/site-move' || /; wv\)|JavaFX|ElectricalWorkbenchApp/.test(agent) || root.chrome?.webview || root.webkit?.messageHandlers) return;
  const start = () => {
    let items; try { if (root.localStorage.getItem(DONE)) return; items = collect(root.localStorage); } catch (e) { return; }
    if (!Object.keys(items).some(key => !/theme|touch|toolPrefs/i.test(key))) return;
    const bar = root.document.createElement('section'), text = root.document.createElement('p'), go = root.document.createElement('button');
    bar.setAttribute('aria-label', 'New web address'); bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;padding:12px 16px;background:var(--ewb-raised,#edf6fb);color:var(--ewb-text,#14283e);border-bottom:1px solid var(--ewb-border,#c7d3e0)';
    text.style.cssText = 'margin:0;flex:1 1 16rem'; text.setAttribute('role', 'status'); text.textContent = 'Electrical Workbench is now at electricalworkbench.ca. Drawings and drafts saved in this browser stay here until you copy them.';
    go.type = 'button'; go.textContent = 'Copy my work'; go.style.cssText = 'min-height:44px;padding:10px 16px;border:0;border-radius:8px;background:var(--ewb-accent,#145a7f);color:var(--ewb-accent-text,#fff);font:inherit;font-weight:700;cursor:pointer';
    let target = null;
    go.addEventListener('click', () => { target = root.open(NEW + '/move-work.html', 'ewb-move'); if (!target) text.textContent = 'Your browser blocked the new page. Allow pop-ups for this site, then try again.'; });
    root.addEventListener('message', event => {
      if (event.origin !== NEW || !target || event.source !== target || !event.data) return;
      if (event.data.type === 'ewb-move-ready') target.postMessage({ type: 'ewb-move-items', items: collect(root.localStorage) }, NEW);
      if (event.data.type === 'ewb-move-result' && event.data.ok) { try { root.localStorage.setItem(DONE, new Date().toISOString()); } catch (e) { /* asked again next time */ } text.textContent = 'Copied to electricalworkbench.ca. Use that address from now on.'; go.remove(); }
    });
    bar.append(text, go); root.document.body.prepend(bar);
  };
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start); else start();
})(typeof globalThis === 'object' ? globalThis : this);
