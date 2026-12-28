/* Records these worksheets save and read, in every app.
 * Windows keeps one linked account on the PC. The store apps keep a separate page store for each account.
 * The website shares one browser between accounts, so a signed-in person's records have their own key there.
 */
(function (root) {
  'use strict';
  const KEY = 'ewb.records.v1.', PROJECTS = 'ew.fieldSuite.projects.v1';
  // "1,500" is 1500 and anything unclear is null. The same rules as parseEntry in calculation-results.js; number-entry-cases.txt tests both.
  function number(text) {
    let t = String(text ?? '').trim().replace(/[\u00a0\u202f]/g, ' ').replace(/^\u2212/, '-');
    if (/^[+-]?[1-9]\d{0,2}(?:([ ,])\d{3})(?:\1\d{3})*(?:\.\d+)?$/.test(t)) t = t.replace(/[ ,]/g, ''); else if (/^[+-]?0?,\d+$/.test(t)) t = t.replace(',', '.');
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(t)) return null;
    const v = Number(t); return Number.isFinite(v) ? v : null;
  }
  /** What a packed worksheet may keep in the account. The Android and iPhone apps hold the same list and refuse anything else. */
  const APP_SYNC = new Set(['designReports', 'equipmentChecks', 'projects', 'benderProfiles']);
  const two = n => String(n).padStart(2, '0');
  // Local time. An ISO date would show tomorrow for work saved in the evening.
  const stamp = (x = new Date()) => `${x.getFullYear()}-${two(x.getMonth() + 1)}-${two(x.getDate())}T${two(x.getHours())}:${two(x.getMinutes())}:${two(x.getSeconds())}`;
  const idOf = r => r._syncId || r.id;
  /** One list from several places. The first copy of a record wins. */
  const merge = (...lists) => { const seen = new Set(); return lists.flat().filter(r => { if (!r || typeof r !== 'object') return false; const id = idOf(r); if (!id) return true; if (seen.has(id)) return false; seen.add(id); return true; }); };

  /* ---- what a saved record says, for the report ---- */
  const SKIP = new Set(['_syncId', 'syncId', 'id', 'saved', 'savedAt', 'date', 'created', 'createdAt', 'calculatedAt', 'title', 'name', 'project', 'projectId', 'projectName', 'createdBy', 'buildCommit', 'kind', 'schemaVersion', 'category', 'originalPayload', 'rows', 'photoData', 'photoPath', 'instant', 'page', 'route', 'result', 'rawResult', 'summary', 'records']);
  const words = k => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
  function lines(value, depth = 0) {
    return Object.entries(value).flatMap(([k, v]) => {
      if (SKIP.has(k) || v === '' || v === null || v === undefined || Array.isArray(v) || (typeof v === 'string' && /^data:/.test(v))) return [];
      if (typeof v === 'object') { if (typeof v.label === 'string' && 'value' in v) return [v.label + ': ' + (v.value === true ? 'Yes' : v.value === false ? 'No' : v.value)]; return depth < 1 ? lines(v, depth + 1) : []; }
      return [words(k) + ': ' + (v === true ? 'Yes' : v === false ? 'No' : v)];
    });
  }
  const text = v => typeof v === 'string' ? v.trim() : '';
  function describe(record, section) {
    const r = record || {}, named = ['title', 'name', 'equipment', 'location'].find(k => text(r[k])), title = named ? text(r[named]) : section, project = text(r.projectName) || text(r.project);
    return { title, project: title.includes(project) ? '' : project, when: String(r.saved || r.savedAt || r.date || r.created || r.createdAt || '').slice(0, 10), body: text(r.result) || text(r.rawResult) || text(r.summary) || lines({ ...r, [named]: '' }).slice(0, 60).join('\n'), notes: text(r.rawResult) || text(r.result) ? text(r.notes) : '' };
  }
  /** Projects made on the shared project page hold their own list of saved results. Others are one record each. */
  const projectRows = projects => projects.flatMap(p => Array.isArray(p.records) && p.records.length ? p.records.map(r => ({ ...r, project: text(p.name) })) : text(p.name) ? [p] : []);
  /** Records kept inside the phone app's own screens, given to the page by the app. */
  const device = bucket => { const rows = root.EWBDeviceRecords && root.EWBDeviceRecords[bucket]; return Array.isArray(rows) ? rows : []; };

  const api = { APP_SYNC, KEY, PROJECTS, number, stamp, merge, describe, projectRows, device };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  const ls = root.localStorage, host = root.location.hostname;
  const windowsApp = host === 'ewb-preview.invalid', packaged = root.location.protocol === 'file:' || /(^|\.)appassets\.androidplatform\.net$/.test(host);
  const uuid = () => 'w' + (root.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9-]/g, '');
  // Unreadable data is reported, never replaced.
  function read(key) { const t = ls.getItem(key); if (!t) return []; const v = JSON.parse(t); if (!Array.isArray(v)) throw new Error('Saved records are not readable. They were not changed.'); return v; }
  const quietly = key => { try { return read(key); } catch (e) { return []; } };
  /** The signed-in account's name on the website, or '' when signed out, offline or inside an app that keeps its own store. */
  async function account() {
    if (windowsApp || packaged) return '';
    try { const r = await root.fetch('/api/profile', { credentials: 'same-origin', cache: 'no-store' }); return r.ok && !r.redirected ? text((await r.json()).username) : ''; } catch (e) { return ''; }
  }
  const keyFor = (bucket, user) => KEY + bucket + (user ? '.' + encodeURIComponent(user) : '');
  /** A list this page can add to. `changed` runs when another device's records arrive. */
  function open(bucket, changed, status) {
    let user = ''; const key = () => keyFor(bucket, user), app = packaged && root.EWAccountSync && root.EWAccountSync.inApp, sync = () => { if (root.EWAccountSync && (!packaged || app)) root.EWAccountSync.run(); };
    const write = rows => { ls.setItem(key(), JSON.stringify(rows)); sync(); };
    (async () => {
      if ((packaged && !app) || !root.EWAccountSync) return; user = await account(); if (!user && !windowsApp && !app) return; // each account has its own page storage in the phone apps
      root.EWAccountSync.onStatus(m => status('Saved on this device. ' + m)); root.EWAccountSync.register(bucket, key(), changed); changed();
    })();
    return {
      list: () => quietly(key()), add: record => write(read(key()).concat({ ...record, _syncId: uuid() })), remove: id => write(read(key()).filter(r => idOf(r) !== id)),
      loose: () => user ? quietly(keyFor(bucket)).length : 0,
      adopt: () => { write(merge(read(key()), read(keyFor(bucket)))); ls.removeItem(keyFor(bucket)); }
    };
  }
  /** Everything saved under one heading: this device, the app's own screens and, when signed in, the account. Reads only. */
  async function all(bucket, user) {
    const local = merge(user ? quietly(keyFor(bucket, user)) : [], quietly(bucket === 'projects' ? PROJECTS : keyFor(bucket)), device(bucket)); let cloud = [];
    if (packaged && root.EWAccountSync && root.EWAccountSync.inApp && APP_SYNC.has(bucket)) try { cloud = (await root.EWAccountSync.list(bucket)).filter(x => !x.deleted && x.data).map(x => ({ ...x.data, _syncId: x.id })); } catch (e) { /* offline: what is on the phone is enough */ }
    if (user || windowsApp) try { const r = await root.fetch('/api/sync/' + encodeURIComponent(bucket), { credentials: 'same-origin', cache: 'no-store' }); if (r.ok && !r.redirected) cloud = (await r.json()).filter(x => !x.deleted && x.data).map(x => ({ ...x.data, _syncId: x.id })); } catch (e) { /* offline: what is on the device is enough */ }
    return merge(local, cloud);
  }
  const storageError = e => e && e.name === 'QuotaExceededError' ? 'This device is out of storage. Delete old records, then try again.' : e.message;
  root.EWBSaved = { ...api, windowsApp, packaged, account, open, all, storageError };
})(typeof window === 'object' ? window : globalThis);
