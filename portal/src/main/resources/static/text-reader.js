/*
 * Reads printed text in a picture, on this device. Nothing is sent anywhere.
 * The reader is Tesseract (text-reader-core.js, text-reader-english.js). This file runs it in a worker, or in the page itself where a worker cannot start.
 */
(function (root) {
'use strict';
let made = null;
const bytes = s => { const b = atob(s), out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };
/** Fed directly, because the iPhone cannot read a Blob back in a page opened from the app's own files. */
async function gunzip(data) { const z = new DecompressionStream('gzip'), w = z.writable.getWriter(), r = z.readable.getReader(), parts = []; let n = 0; w.write(data).catch(() => {}); w.close().catch(() => {}); for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); n += value.length; } const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; }
async function engine() {
  const mod = await root.TesseractCore({ print() {}, printErr() {} }); mod.FS.writeFile('/eng.traineddata', await gunzip(bytes(root.EWBTextData))); root.EWBTextData = null;
  const api = new mod.TessBaseAPI(); if (api.Init('/', 'eng', 1) === -1) throw Error('The text reader could not start.'); api.SetVariable('user_defined_dpi', '200'); return { mod, api };
}
/** Words of a grey picture, one byte for each pixel. mode 11 finds scattered text, 6 reads one block, 7 one line. */
async function run(g, W, H, mode = 11) {
  const { mod, api } = await (made ||= engine().catch(e => { made = null; throw e; }));
  const head = new TextEncoder().encode('P5\n' + W + ' ' + H + '\n255\n'), file = new Uint8Array(head.length + g.length); file.set(head); file.set(g, head.length);
  mod.FS.writeFile('/input', file); api.SetPageSegMode(mode); if (api.SetImageFile(1, 0) === 1) throw Error('The picture could not be read.'); api.Recognize(null); const tsv = api.GetTSVText(0); mod.FS.unlink('/input'); api.Clear?.();
  return tsv.split('\n').map(r => r.split('\t')).filter(r => r[0] === '5' && r[11] && r[11].trim()).map(r => ({ s: r[11].trim(), x: +r[6], y: +r[7], w: +r[8], h: +r[9], sure: +r[10] }));
}
if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) {
  root.importScripts('text-reader-core.js', 'text-reader-english.js');
  root.onmessage = async e => { const { id, g, W, H, mode } = e.data; try { root.postMessage({ id, words: await run(g, W, H, mode) }); } catch (x) { root.postMessage({ id, error: String(x?.message || x) }); } };
  return;
}
let worker = null, broken = false, n = 0; const waiting = new Map();
const src = typeof document !== 'undefined' && document.currentScript?.src || 'text-reader.js', near = f => src.replace(/text-reader\.js.*$/, f);
const script = f => new Promise((ok, no) => { const s = document.createElement('script'); s.src = near(f); s.onload = ok; s.onerror = () => no(Error('The text reader is missing from this copy of the app.')); document.head.append(s); });
function stop() { worker?.terminate(); worker = null; for (const w of waiting.values()) w.no(Object.assign(Error('Stopped.'), { stopped: true })); waiting.clear(); }
async function inPage(g, W, H, mode) { if (!root.TesseractCore) { await script('text-reader-core.js'); await script('text-reader-english.js'); } await new Promise(r => setTimeout(r, 30)); return run(g, W, H, mode); }
async function read(g, W, H, mode) {
  if (typeof WebAssembly !== 'object' || typeof DecompressionStream !== 'function') throw Error('This device is too old to read text in pictures. Update its browser or web view.');
  if (!broken && typeof Worker === 'function' && location.protocol !== 'file:') {
    try {
      if (!worker) { worker = new Worker(src); worker.onmessage = e => { const w = waiting.get(e.data.id); if (!w) return; waiting.delete(e.data.id); e.data.error ? w.no(Error(e.data.error)) : w.ok(e.data.words); }; worker.onerror = () => { broken = true; const all = [...waiting.values()]; waiting.clear(); worker = null; all.forEach(w => w.no(Object.assign(Error('worker'), { worker: true }))); }; }
      return await new Promise((ok, no) => { const id = ++n; waiting.set(id, { ok, no }); worker.postMessage({ id, g, W, H, mode }); });
    } catch (e) { if (!e.worker) throw e; }
  }
  return inPage(g, W, H, mode);
}
const api = { read, stop, run }; if (typeof module === 'object' && module.exports) module.exports = api; root.EWBText = api;
})(typeof self !== 'undefined' ? self : globalThis);
