/*
 * Makes a worksheet's own Save, Export and Print buttons work inside the Android, iPhone and JavaFX apps.
 * Their page views ignore file downloads and window.print(), so those buttons did nothing.
 * Each app adds this file to its packaged pages. The website does not load it, and it never sends anything over a network.
 * The app side is EWBFiles.save(name, type, base64) and EWBFiles.print(title), or the ewbFiles and ewbPrint handlers on iPhone.
 */
(function (root) {
  'use strict';
  if (root.EWBAppOutput) return;
  const KINDS = ['xlsx', 'xml', 'csv', 'json', 'svg', 'png', 'txt', 'pdf'];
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

  // Making an offline copy only helps in a browser. The app already holds the page.
  const hide = () => root.document.querySelectorAll('[data-browser-only]').forEach(x => { x.hidden = true; });
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', hide); else hide();
  root.EWBAppOutput = { take };
})(window);
