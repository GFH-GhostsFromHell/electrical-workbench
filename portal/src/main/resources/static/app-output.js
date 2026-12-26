/*
 * Makes a worksheet's own Save, Export and Print buttons work inside the Android, iPhone and JavaFX apps.
 * Their page views ignore file downloads and window.print(), so those buttons did nothing.
 * Each app adds this file to its packaged pages. The website does not load it, and it never sends anything over a network.
 * The app side is EWBFiles.save(name, type, base64) and EWBFiles.print(title), or the ewbFiles and ewbPrint handlers on iPhone.
 *
 * Links to other websites: EWBFiles.open(address), or the ewbLink handler on iPhone, opens the device's browser. The store editions
 * open only SITES, and each app checks its own copy of that list. Any other address is shown with a Copy button.
 *
 * Links to pages the app does not hold: a store edition sets EWBPages, the worksheets it packages, before this file runs. Links to
 * any other page are hidden, because a tap on them did nothing. HOME links stay: the app closes the worksheet and shows its tool list.
 */
(function (root) {
  'use strict';
  if (root.EWBAppOutput) return;
  const KINDS = ['xlsx', 'xml', 'csv', 'json', 'svg', 'png', 'txt', 'pdf'];
  // The reference sites the worksheets link to. app-output.test.cjs keeps this, the app lists and the links the same.
  const SITES = ['data.kleintools.com', 'el-sales.ca.abb.com', 'esasafe.com', 'handbook.ashrae.org', 'literature.rockwellautomation.com', 'ontariodigauthority.ca', 'productinfo.se.com', 'www.ccohs.ca', 'www.greenlee.com', 'www.manualslib.com', 'www.nexans.ca', 'www.ontario.ca', 'weather.gc.ca', 's2maps.eu', 'www.openstreetmap.org', 'creativecommons.org'];
  const HOME = ['/start.html', '/calculator-center.html', '/portal.html'];
  const ios = () => (root.webkit && root.webkit.messageHandlers) || {};
  const canSave = () => !!(root.EWBFiles || ios().ewbFiles);
  const canPrint = () => !!(root.EWBFiles || ios().ewbPrint);
  const blobs = new Map();

  function send(name, blob) {
    const reader = new root.FileReader();
    reader.onload = () => {
      const data = String(reader.result).split(',')[1] || '', mime = blob.type || 'application/octet-stream';
      if (root.EWBFiles) root.EWBFiles.save(name, mime, data); else ios().ewbFiles.postMessage({ name, mime, data });
    };
    reader.onerror = () => root.alert('The file could not be made.');
    reader.readAsDataURL(blob);
  }

  /** True when this link is a file the page made, so the app deals with it instead of the page view. */
  function take(link) {
    // JavaFX does not know the download attribute, so there a script's a.download = name is only a plain property.
    const given = link.getAttribute('download') || link.download;
    if (!(given || link.hasAttribute('download')) || !canSave()) return false;
    const blob = blobs.get(link.href);
    if (!blob) return false;
    const name = given || 'worksheet.txt', dot = name.lastIndexOf('.');
    if (dot < 1 || !KINDS.includes(name.slice(dot + 1).toLowerCase())) root.alert('This kind of file cannot be saved from the app.');
    else send(name, blob);
    return true;
  }

  const make = root.URL.createObjectURL, drop = root.URL.revokeObjectURL, click = root.HTMLAnchorElement.prototype.click;
  root.URL.createObjectURL = function (thing) { const url = make.call(root.URL, thing); if (thing instanceof root.Blob) blobs.set(url, thing); return url; };
  root.URL.revokeObjectURL = function (url) { blobs.delete(url); drop.call(root.URL, url); };
  // Worksheets press a link they made, often without adding it to the page, so no click reaches the document.
  root.HTMLAnchorElement.prototype.click = function () { if (!take(this)) click.call(this); };
  root.document.addEventListener('click', e => { const link = e.target.closest && e.target.closest('a[download]'); if (link && take(link)) e.preventDefault(); }, true);

  const print = root.print;
  root.print = function () {
    if (!canPrint()) { if (print) print.call(root); return; }
    const title = root.document.title || 'Electrical Workbench';
    if (root.EWBFiles) root.EWBFiles.print(title); else ios().ewbPrint.postMessage(title);
  };

  /** The address when this link leaves the worksheets for another website, or ''. */
  function outside(link) {
    const at = typeof link.href === 'string' ? link.href : '';
    if (!/^https?:\/\//i.test(at) || link.hasAttribute('download')) return '';
    return link.host === root.location.host ? '' : at;
  }

  /** True when the app opens this address in the device's browser. */
  function browse(address) {
    if (root.EWBFiles) return !!(root.EWBFiles.open && root.EWBFiles.open(address));
    const site = new root.URL(address), handler = ios().ewbLink;
    if (!handler || site.protocol !== 'https:' || site.port || site.username || site.password || !SITES.includes(site.hostname)) return false;
    handler.postMessage(address);
    return true;
  }

  function copy(field) {
    field.focus(); field.select(); field.setSelectionRange(0, field.value.length);
    try { return root.document.execCommand('copy'); } catch (e) { return false; }
  }

  /** Shows an address the app does not open itself. The shadow root keeps every worksheet's own styles out. */
  function show(address, from) {
    const doc = root.document, dialog = doc.createElement('dialog');
    if (!dialog.showModal || !dialog.attachShadow) { root.alert('This page is on the internet. Open it in your browser:\n' + address); return; }
    dialog.className = 'no-print'; dialog.setAttribute('aria-label', 'Website link');
    dialog.style.cssText = 'all:revert;box-sizing:border-box;width:min(440px,calc(100vw - 24px));max-width:none;padding:0;border:2px solid #67d5e8;border-radius:14px;background:#10283b;color:#fff;overflow:auto';
    const box = doc.createElement('div'), page = box.attachShadow({ mode: 'open' });
    page.innerHTML = '<style>:host{all:initial;display:block;font:16px/1.45 system-ui,sans-serif;color:#fff}div{padding:18px}h2{font-size:19px;margin:0 0 8px}p{margin:0 0 12px}'
      + 'textarea{box-sizing:border-box;display:block;width:100%;padding:10px;border:1px solid #8fb3c7;border-radius:8px;background:#fff;color:#111;font:16px/1.4 system-ui,sans-serif;resize:none;word-break:break-all}'
      + 'button{min-height:48px;padding:10px 18px;border:1px solid #67d5e8;border-radius:10px;background:#10283b;color:#fff;font:700 16px system-ui,sans-serif}button.main{background:#67d5e8;color:#06202c}'
      + 'button:focus-visible,textarea:focus-visible{outline:3px solid #ffd45c;outline-offset:2px}.row{display:flex;flex-wrap:wrap;gap:10px;padding:0}#said{min-height:1.45em;margin:12px 0}</style>'
      + '<div><h2>This page is on the internet</h2><p>This app does not open this website. Copy the address and paste it into your browser.</p>'
      + '<textarea readonly aria-label="Website address"></textarea><p id="said" role="status"></p><div class="row"><button class="main" type="button">Copy address</button><button type="button">Close</button></div></div>';
    const field = page.querySelector('textarea'), said = page.querySelector('#said'), [take, close] = page.querySelectorAll('button');
    field.value = address;
    take.addEventListener('click', () => { const ok = copy(field); said.textContent = ok ? 'Copied.' : 'Press and hold the address to copy it.'; if (ok) take.focus(); });
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { dialog.remove(); if (from.isConnected) from.focus(); });
    dialog.appendChild(box); doc.body.appendChild(dialog); dialog.showModal();
    field.style.height = field.scrollHeight + 2 + 'px'; take.focus();
  }

  root.document.addEventListener('click', e => {
    const link = e.target.closest && e.target.closest('a[href]'), address = link ? outside(link) : '';
    if (!address) return;
    e.preventDefault();
    if (!browse(address)) show(address, link);
  }, true);

  // Hides links to pages this edition does not hold. A style rule, so links a worksheet draws later are covered too.
  function hideMissing() {
    if (!Array.isArray(root.EWBPages)) return;
    const style = root.document.createElement('style'), kept = HOME.concat(root.EWBPages).map(p => p.slice(1)).filter(p => /^[a-z0-9-]+\.html$/.test(p));
    style.textContent = 'a[href*=".html"]:not([href*="://"])' + kept.map(p => ':not([href^="' + p + '"]):not([href^="/' + p + '"])').join('') + '{display:none!important}';
    root.document.head.appendChild(style);
  }

  // Making an offline copy only helps in a browser. The app already holds the page.
  // The iPhone app does not ask to use the camera, and iOS closes an app that opens it without asking. Its photo pickers offer the camera.
  const hidePhotos = () => { if (ios().ewbFiles) root.document.querySelectorAll('input[type=file][accept^="image/"]').forEach(x => { x.disabled = true; (x.closest('.field') || x.parentElement).hidden = true; }); };
  const hide = () => { hideMissing(); hidePhotos(); root.document.querySelectorAll('[data-browser-only]').forEach(x => { x.hidden = true; }); };
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', hide); else hide();
  root.EWBAppOutput = { take };
})(window);
