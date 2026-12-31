/* Find a Part: the page. What a part is comes from part-finder-engine.js. Barcodes and words are read on this device; a picture leaves it only when the person shares it. */
(function () {
  'use strict';
  const P = window.EWBPart, R = window.EWBSaved, $ = id => document.getElementById(id), TOOL = 'part-finder', base = (document.currentScript?.src || '/part-finder.js').replace(/part-finder\.js.*$/, '');
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), rest = () => new Promise(r => setTimeout(r, 20));
  // An iPhone app from before the camera was allowed closes when a page opens the camera, so an online page does not offer it there. The same rule as drawing-read.js.
  const camera = matchMedia('(pointer:coarse)').matches && !(location.protocol === 'https:' && /iPhone|iPad|iPod/.test(navigator.userAgent) && !/Safari\//.test(navigator.userAgent));
  const need = (f, there) => there() ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = base + f; s.onload = ok; s.onerror = () => no(Error('Part of this tool is missing from this copy of the app.')); document.head.append(s); });
  let mode = 'photo', turn = 0, seen = { text: '', codes: [] }, shots = [], part = null, mine = {}, asked = false, connected = null;
  const say = (s, bad) => { $('message').textContent = s; $('message').className = 'hint' + (bad ? ' badText' : ''); }, problem = s => { $('problem').textContent = s || ''; }, busy = s => { $('busy').hidden = !s; $('busy').firstElementChild.textContent = s || ''; };

  /* ---------- Reading a picture ---------- */
  let codes = null;
  async function readCodes(image) {
    if (typeof WebAssembly !== 'object') return [];
    codes ||= (async () => { await need('barcode-reader-core.js', () => window.ZXingWASM); const s = atob(window.EWBCodeData), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); window.EWBCodeData = null; await window.ZXingWASM.prepareZXingModule({ overrides: { wasmBinary: b.buffer }, fireImmediately: true }); })().catch(e => { codes = null; throw e; });
    await codes; const found = await window.ZXingWASM.readBarcodes(image, { tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true, maxNumberOfSymbols: 16 });
    return found.filter(c => c.isValid !== false && c.text).map(c => ({ text: c.text, format: String(c.format) }));
  }
  function canvasOf(img, most) { const w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, Math.sqrt(most / (w * h))), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); return c; }
  /** Grey and evened out, turned by quarter turns, light print on a dark jacket made dark on light. */
  function grey(c, turned) {
    const k = Math.min(3, Math.max(1, 1400 / Math.max(c.width, c.height))), quarter = Math.round(turned), side = quarter % 2, o = document.createElement('canvas'); o.width = Math.round((side ? c.height : c.width) * k); o.height = Math.round((side ? c.width : c.height) * k);
    const x = o.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.translate(o.width / 2, o.height / 2); x.fillStyle = '#888'; x.fillRect(-o.width, -o.height, o.width * 2, o.height * 2); x.rotate(turned * Math.PI / 2); x.scale(k, k); x.drawImage(c, -c.width / 2, -c.height / 2);
    const d = x.getImageData(0, 0, o.width, o.height).data, g = new Uint8Array(o.width * o.height), hist = new Uint32Array(256); for (let i = 0; i < g.length; i++) hist[g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8]++;
    const at = f => { let n = 0; for (let v = 0; v < 256; v++) { n += hist[v]; if (n >= g.length * f) return v; } return 255; }, lo = at(.01), hi = Math.max(lo + 1, at(.99)), flip = at(.5) < (lo + hi) / 2 - 15; for (let i = 0; i < g.length; i++) { const v = Math.max(0, Math.min(255, (g[i] - lo) * 255 / (hi - lo))); g[i] = flip ? 255 - v : v; } return { g, w: o.width, h: o.height };
  }
  /** How far the lettering leans, in degrees: the lean at which the rows of print stand most clearly apart. */
  function lean({ g, w, h }) {
    const k = Math.max(1, Math.floor(Math.max(w, h) / 700)), W = Math.floor(w / k), H = Math.floor(h / k), pts = []; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (Math.abs(g[y * k * w + x * k] - g[y * k * w + (x + 1) * k]) > 70) pts.push(x - W / 2, y - H / 2); if (pts.length < 200) return 0;
    const score = deg => { const a = deg * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), rows = new Float64Array(W + H); for (let i = 0; i < pts.length; i += 2) rows[Math.round(pts[i + 1] * c - pts[i] * s + (W + H) / 2)]++; let t = 0; for (let i = 1; i < rows.length; i++) t += (rows[i] - rows[i - 1]) ** 2; return t; };
    let best = 0, top = score(0) * 1.05; for (let d = -20; d <= 20; d++) { const v = score(d); if (v > top) { top = v; best = d; } } for (let d = best - .75; d <= best + .75; d += .25) { const v = score(d); if (v > top) { top = v; best = d; } } return best;
  }
  const lines = words => { let out = '', last = null; for (const w of words) { const mid = w.y + w.h / 2; out += last === null ? '' : Math.abs(mid - last) > w.h * .7 ? '\n' : ' '; out += w.s; last = mid; } return out; };
  async function readWords(c, live) {
    await need('text-reader.js', () => window.EWBText); let best = { score: -1, text: '' };
    for (const q of [0, 2, 1, 3]) {
      if (!live()) return ''; busy(q ? 'Trying another way up' : 'Reading the words'); let p = grey(c, q); const off = lean(p); if (Math.abs(off) > .4) p = grey(c, q - off / 90); const words = (await window.EWBText.read(p.g, p.w, p.h, 11)).filter(w => w.sure > 35 && /[a-z0-9]/i.test(w.s)), score = words.filter(w => w.sure > 65 && w.s.length > 2).reduce((n, w) => n + w.s.length, 0);
      if (score > best.score) best = { score, text: lines(words) }; if (score >= 16) break;
    }
    return best.text;
  }
  async function open(file) {
    const my = ++turn, live = () => my === turn; problem(''); say(''); busy('Opening the picture'); let url;
    try {
      if (file.size > 60e6) throw Error('This picture is larger than 60 MB. Take a smaller one.'); if (/hei[cf]/i.test(file.type + file.name)) throw Error('HEIC photos cannot be read here. Take the photo from this page, or save it as JPEG.');
      const img = new Image(); url = URL.createObjectURL(file); try { img.src = url; await img.decode(); } catch (e) { throw Error('This picture cannot be read. Use a JPEG, PNG or WebP picture.'); } if (!live()) return;
      const c = canvasOf(img, 8e6); busy('Looking for barcodes'); await rest(); const found = await readCodes(c.getContext('2d').getImageData(0, 0, c.width, c.height)); if (!live()) return;
      const small = canvasOf(img, 6e4).toDataURL('image/jpeg', .7); shots.push({ small, file }); $('shots').innerHTML = shots.map((s, i) => `<img src="${s.small}" alt="Picture ${i + 1}">`).join('');
      if (found.length) { add('', found); show(true); }
      let failed = null; const text = await readWords(canvasOf(img, 3e6), live).catch(e => { if (e.stopped) return ''; failed = e; return ''; }); if (!live()) return; add(text, []);
      const known = found.length || P.identify({ text }).title || P.partNumbers(text).length; if (known) show(true); else { if (part) show(true); throw failed || Error(shots.length > 1 ? 'Nothing new could be read from this picture.' : 'Nothing could be read. Get closer, fill the picture with the label, and avoid glare. For a loose screw, nut or washer, use Measure.'); }
    } catch (e) { if (live()) problem(e.message); } finally { if (url) URL.revokeObjectURL(url); if (live()) busy(''); }
  }
  function add(text, found) { if (text) seen.text += (seen.text ? '\n' : '') + text; for (const c of found) if (!seen.codes.some(o => o.text === c.text)) seen.codes.push(c); }

  /* ---------- Typing and measuring ---------- */
  function typed() {
    const t = $('words').value; seen = { text: '', codes: [] }; for (const row of t.split('\n')) { const r = row.trim(), d = r.replace(/[\s-]/g, ''); if (/^\d{8}$|^\d{12,14}$/.test(d) || /^\(\d{2,4}\)|^https?:\/\//i.test(r)) seen.codes.push({ text: r, format: '' }); else if (r) add(r, []); }
    show(false); if (part && !part.parts.length && !part.title && /^[A-Z0-9][A-Z0-9./+ -]{2,28}$/i.test(t.trim()) && !part.gtin) { $('part').value = t.trim().toUpperCase(); lookups(); }
  }
  const M = { type: 'machine', units: 'in', d: '', pitch: '', length: '', od: '', mark: '', drive: '' };
  function form() {
    const h = P.HARDWARE.find(x => x.id === M.type), mm = M.units === 'mm', u = mm ? 'mm' : 'in', box = (k, label, hint) => `<label class="field"><span>${label}</span><input data-k="${k}" inputmode="${mm ? 'decimal' : 'text'}" autocomplete="off" maxlength="10" placeholder="${hint}" value="${esc(M[k])}"></label>`, pick = (k, label, rows, wide) => `<label class="field${wide ? ' wide' : ''}"><span>${label}</span><select data-k="${k}">${rows.map(([v, n]) => `<option value="${v}"${v === M[k] ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
    $('measure').innerHTML = pick('type', 'What is it?', P.HARDWARE.map(x => [x.id, x.name]).sort((a, b) => a[1].localeCompare(b[1]))) + pick('units', 'Measured in', [['in', 'Inches'], ['mm', 'Millimetres']]) + (h.measure === 'hole' ? box('d', `Hole (${u})`, mm ? '8.4' : '7/16') + box('od', `Outside (${u})`, mm ? '16' : '1') : h.measure === 'flats' ? box('d', `Across the flats (${u})`, mm ? '13' : '9/16') : box('d', `Outside of thread (${u})`, mm ? '7.9' : '3/8 or .372') + (h.measure === 'thread' ? box('pitch', mm ? 'Thread pitch (mm)' : 'Threads in 1 inch', mm ? '1.25' : '16') : '') + box('length', `Length (${u})`, mm ? '30' : '1-1/2') + pick('drive', 'Drive', [['', 'Not sure'], ...Object.entries(P.DRIVES).filter(([k]) => k !== 'square')]) + (['bolt', 'machine', 'set', 'carriage'].includes(h.id) ? pick('mark', 'Marks on the head', [['', 'Not sure'], ...P.HEADS], true) : ''));
  }
  function measure() { problem(''); if (!String(M.d).trim()) { if (mode === 'measure') { part = null; $('found').hidden = true; } return; } try { part = { maker: '', parts: [], gtin: '', url: '', codes: [], ...P.measured(M) }; part.known = true; paint(false); } catch (e) { part = null; $('found').hidden = true; problem(e.message); } }

  /* ---------- The answer ---------- */
  const shelf = R.open('designReports', saved, m => { $('where').textContent = m; }), rows = () => shelf.list().filter(r => r.tool === TOOL).sort((x, y) => String(y.saved).localeCompare(String(x.saved))), data = r => { try { const d = JSON.parse(r.inputs); return d && typeof d === 'object' ? d : {}; } catch (e) { return {}; } }, pad = g => String(g || '').padStart(14, '0');
  /** The same product number, or the same maker and part number, saved earlier. */
  const before = p => rows().map(r => ({ r, d: data(r) })).find(({ d }) => p.gtin && d.gtin && pad(d.gtin) === pad(p.gtin) || p.parts.some(n => n.value === d.part && (!p.maker || !d.maker || p.maker === d.maker)));
  function show(jump) { part = P.identify(seen); if (!part.known) { part = null; $('found').hidden = true; return; } paint(jump); }
  function paint(jump) {
    const old = before(part), d = old?.d || {}; mine = old || {}; $('found').hidden = false; asked = false; $('reply').textContent = '';
    $('maker').value = d.maker || part.maker; $('part').value = d.part || part.parts[0]?.value || ''; $('name').value = d.name || ''; $('note').value = d.note || ''; $('manual').value = d.manual || ''; if (old) part = { ...part, title: part.title || d.title || '', use: part.use || d.use || '', facts: part.facts.length ? part.facts : d.facts || [] };
    draw(); if (jump) { const top = $('found').getBoundingClientRect().top; if (top > innerHeight * .7) $('found').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
  }
  function draw() {
    const p = part, exact = $('part').value.trim(), head = $('name').value.trim() || p.title || (exact ? 'Part ' + exact : p.gtin ? 'Product ' + p.gtin : p.url ? 'Web code' : 'Part not recognized'); $('answer').innerHTML = `<strong>${esc(head)}</strong>${p.what ? `<span>${esc(p.what)}</span>` : ''}`; $('use').innerHTML = p.use ? `<b>Usual use:</b> ${esc(p.use)}` : '';
    const list = [...(mine.r ? [['ok', 'You saved this part before.']] : []), ...(p.badCode ? [['bad', 'A barcode number does not add up. Read it again.']] : []), ...(p.missing.length && p.codes.length + p.facts.length ? [['', 'Not read: ' + p.missing.join(' and ') + '. Check the part.']] : []), ...(p.notes || []).map(n => ['ok', n]), ...(p.gtin && !exact && !p.title && !mine.r ? [['', 'A barcode holds only a number. Take a photo of the label too, or search the number below.']] : [])]; $('alerts').innerHTML = list.map(([c, t]) => `<li class="${c}">${esc(t)}</li>`).join('');
    const site = p.url ? (() => { try { return new URL(p.url).host; } catch (e) { return ''; } })() : ''; $('tiles').innerHTML = [...(p.gtin ? [['Barcode number', p.gtin]] : []), ...p.facts, ...(site ? [['Code opens', site]] : [])].map(([k, v]) => `<div${k === 'Barcode number' ? ' class="wide"' : ''}><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
    $('others').innerHTML = p.parts.filter(n => n.value !== exact.toUpperCase()).slice(0, 6).map(n => `<button type="button" data-part="${esc(n.value)}">${esc(n.value)}</button>`).join('');
    $('tools').innerHTML = p.tools.map(k => P.TOOL[k]).filter(Boolean).map(([n, at]) => `<a href="${at}">${esc(n)}</a>`).join(''); $('nextTools').hidden = !p.tools.length; lookups();
  }
  const now = () => ({ maker: $('maker').value.trim(), part: $('part').value.trim(), title: $('name').value.trim() || part.title, gtin: part.gtin, facts: part.facts });
  const safeLink = v => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch (e) { return ''; } };
  function lookups() {
    const n = now(), manual = safeLink($('manual').value.trim()), all = [...(manual ? [{ name: 'Open the saved manual', href: manual }] : []), ...P.links(n), ...(safeLink(part.url) ? [{ name: 'Open the web code', href: part.url }] : [])]; $('finds').innerHTML = all.map(l => `<a href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(l.name)}</a>`).join(''); $('findsNote').hidden = !all.length;
    if (!asked) $('question').value = P.question(n); question();
  }
  const last = () => mode === 'photo' ? shots.at(-1)?.file : null, sendable = () => { const f = last(); try { return !!(f && navigator.canShare?.({ files: [f], text: 'x' })); } catch (e) { return false; } };
  function question() { const q = $('question').value.trim(); $('openAsk').href = 'https://chatgpt.com/?q=' + encodeURIComponent(q.slice(0, 1800)); for (const b of ['send', 'copyAsk']) $(b).disabled = !q; $('share').hidden = !sendable(); $('send').hidden = !connected; }
  const call = async (at, body) => { const r = await fetch(at, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { headers: { Accept: 'application/json' }, cache: 'no-store' }), j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.detail || j.message || 'ChatGPT did not answer. Try again.'); return j; };
  /** True only on the website, when this person has connected a ChatGPT account that allows it. */
  async function link() { if (connected !== null) return; connected = false; try { const r = await fetch('/api/chatgpt/status', { headers: { Accept: 'application/json' }, cache: 'no-store' }); connected = r.ok && /json/.test(r.headers.get('content-type') || '') && !!(await r.json()).sharingEnabled; } catch (e) { /* not connected */ } question(); }
  async function send() { const q = $('question').value.trim(), was = part; $('send').disabled = true; $('reply').textContent = 'ChatGPT is reading the question…'; try { const model = (await call('/api/chatgpt/models')).models?.[0]?.slug; if (!model) throw Error('ChatGPT offered no model for this account.'); const a = String((await call('/api/chatgpt/respond', { model, messages: [{ role: 'user', text: q }] })).text || ''); if (was === part) $('reply').textContent = a || 'ChatGPT sent no answer.'; } catch (e) { if (was === part) $('reply').textContent = e.message; } finally { $('send').disabled = false; } }
  async function copy(text, done) { try { await navigator.clipboard.writeText(text); say(done); } catch (e) { const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { ok = false; } t.remove(); say(ok ? done : 'Copy is not available here.', !ok); } }
  const summary = () => { const n = now(); return [n.title || 'Part', ...[['Maker', n.maker], ['Part number', n.part], ['Barcode number', n.gtin]].filter(r => r[1]).map(r => r.join(': ')), ...part.facts.filter(f => !f[2]).map(f => f[0] + ': ' + f[1]), ...(part.use ? ['Usual use: ' + part.use] : []), ...($('manual').value.trim() ? ['Manual: ' + $('manual').value.trim()] : []), ...($('note').value.trim() ? ['Notes: ' + $('note').value.trim()] : [])].join('\n'); };

  /* ---------- Saved parts ---------- */
  function saved() {
    const all = rows(), q = $('search').value.trim().toLowerCase(), list = q ? all.filter(r => (r.title + ' ' + r.result).toLowerCase().includes(q)) : all; $('searchBox').hidden = all.length < 5;
    $('designs').innerHTML = list.length ? list.map(r => { const id = esc(r._syncId || r.id), m = safeLink(data(r).manual); return `<details><summary>${esc(r.title || 'Part')}</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(r.result || '')}</pre><div class="actions">${m ? `<a href="${esc(m)}" target="_blank" rel="noopener noreferrer">Manual</a>` : ''}<button type="button" data-open="${id}">Open</button><button type="button" data-delete="${id}">Delete</button></div></details>`; }).join('') : `<p class="hint">${q ? 'No saved part matches.' : 'Nothing saved yet. A saved part is recognized the next time you scan it.'}</p>`;
  }
  function keep() {
    const manual = $('manual').value.trim(); if (manual && !safeLink(manual)) { $('keep').open = true; $('manual').focus(); return say('The manual link must start with https://', true); }
    try { const n = now(), id = mine.r && (mine.r._syncId || mine.r.id), d = { title: part.title, name: $('name').value.trim(), maker: n.maker, part: n.part, gtin: n.gtin, kind: part.kind, use: part.use, tools: part.tools, facts: part.facts.filter(f => !f[2]).map(f => [f[0], f[1]]), note: $('note').value.trim(), manual }; shelf.add({ saved: R.stamp(), tool: TOOL, title: [n.maker, n.part, n.title].filter(Boolean).join(' ').slice(0, 120) || 'Product ' + n.gtin, result: summary(), inputs: JSON.stringify(d) }); if (id) shelf.remove(id); mine = before({ gtin: d.gtin, parts: d.part ? [{ value: d.part }] : [], maker: d.maker }) || {}; saved(); say('Saved.'); } catch (e) { say(R.storageError(e), true); }
  }
  function reopen(id) { const r = rows().find(x => (x._syncId || x.id) === id), d = r && data(r); if (!d) return; turn++; busy(''); shots = []; $('shots').innerHTML = ''; seen = { text: '', codes: [] }; const list = v => Array.isArray(v) ? v : []; part = { kind: d.kind || 'unknown', title: d.title || '', what: '', use: d.use || '', facts: list(d.facts).filter(Array.isArray), tools: list(d.tools), missing: [], notes: [], maker: d.maker || '', parts: d.part ? [{ value: d.part, from: 'saved' }] : [], gtin: d.gtin || '', url: '', codes: [], known: true }; mine = { r, d }; $('found').hidden = false; asked = false; $('reply').textContent = ''; $('maker').value = d.maker || ''; $('part').value = d.part || ''; $('name').value = d.name || ''; $('note').value = d.note || ''; $('manual').value = d.manual || ''; draw(); say(''); $('found').scrollIntoView({ block: 'start' }); }
  function restart() { turn++; window.EWBText?.stop(); busy(''); problem(''); say(''); seen = { text: '', codes: [] }; shots = []; part = null; mine = {}; $('shots').innerHTML = ''; $('words').value = ''; for (const k of ['d', 'pitch', 'length', 'od', 'mark', 'drive']) M[k] = ''; form(); $('found').hidden = true; }
  function setMode(m) { if (m !== mode) { restart(); mode = m; } for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === mode); for (const k of ['photo', 'type', 'measure']) $(k).hidden = k !== mode; if (mode === 'type') $('words').focus({ preventScroll: true }); }

  $('camera').hidden = !camera; $('file').classList.toggle('go', !camera); for (const k of ['camera', 'file']) { $(k).onclick = () => $(k + 'In').click(); $(k + 'In').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) open(f); }; }
  $('stop').onclick = () => { turn++; window.EWBText?.stop(); busy(''); }; $('words').oninput = typed; $('measure').onsubmit = e => e.preventDefault(); $('measure').addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; const units = k === 'units' && e.target.value !== M.units; M[k] = e.target.value; if (units) for (const x of ['d', 'pitch', 'length', 'od']) M[x] = ''; if (k === 'type' || units) { form(); $('measure').querySelector(`[data-k=${k}]`).focus(); } measure(); });
  for (const k of ['maker', 'part', 'manual']) $(k).oninput = () => part && (k === 'part' ? draw() : lookups()); $('name').oninput = () => part && draw(); $('question').oninput = () => { asked = true; question(); }; $('search').oninput = saved; $('ask').addEventListener('toggle', () => { if ($('ask').open) link(); });
  $('send').onclick = send; $('copyAsk').onclick = () => copy($('question').value, 'Copied. Paste it into ChatGPT and add the photo.'); $('share').onclick = () => navigator.share({ files: [last()], text: $('question').value }).catch(e => { if (e.name !== 'AbortError') say('Sharing did not work. Copy the question instead.', true); }); $('save').onclick = keep; $('copy').onclick = () => copy(summary(), 'Copied.'); $('again').onclick = () => { restart(); scrollTo(0, 0); };
  $('utility-tool').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.mode) setMode(d.mode); else if (d.part) { $('part').value = d.part; draw(); } else if (d.open) reopen(d.open); else if (d.delete && confirm('Delete this saved part? If it is in your account, it is removed there too.')) { try { shelf.remove(d.delete); mine = {}; saved(); } catch (x) { say(R.storageError(x), true); } } });
  document.addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(x => /^image\//.test(x.type)); if (f && mode === 'photo') open(f); });
  /** A worksheet can hand over a part it suggests. The words are shown as text and used in searches, never run. */
  function handed() {
    const q = new URLSearchParams(location.hash.slice(1)), one = (k, n) => (q.get(k) || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n), number = one('part', 40); if (!number) return;
    part = { kind: 'unknown', title: one('name', 80), what: '', use: '', facts: [['Size', one('size', 40)], ['Enclosure type', one('type', 40)]].filter(f => f[1]), tools: [], missing: [], notes: ['Suggested by ' + (one('from', 40) || 'a worksheet') + '. Check it before you buy.'], maker: one('maker', 60), parts: [{ value: number, from: 'worksheet' }], gtin: '', url: '', codes: [], known: true }; paint(false); $('found').scrollIntoView({ block: 'start' });
  }
  form(); setMode('photo'); saved(); handed();
})();
