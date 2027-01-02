/*
 * One-line drawing files: spreadsheets in and out, and one place that opens every kind of file.
 *
 * ETAP drawings travel as ETAP's own XML, in one-line-etap.js. The workbook here is for reading and editing in Excel:
 * one worksheet per kind of equipment, joined by bus ID. ETAP 19 only opens the old .xls format, so it does not import this workbook.
 */
(function (root) {
'use strict';
const engine = typeof module === 'object' && module.exports ? require('./one-line-engine.js') : root.EWBOneLine;
const studies = typeof module === 'object' && module.exports ? require('./one-line-studies.js') : root.EWBStudies;
const model = typeof module === 'object' && module.exports ? require('./one-line-model.js') : root.EWBElectricalModel;
const etap = typeof module === 'object' && module.exports ? require('./one-line-etap.js') : root.EWBEtap;
const { TYPES, FT, pos, num } = engine, split = t => t === 'transformer' || t === 'line';

// ---- spreadsheet container ------------------------------------------------------------------------------------
const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = bytes => { let c = 0xFFFFFFFF; for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const enc = new TextEncoder();
function zip(files) {
  const parts = [], central = []; let at = 0;
  const head = (sig, list) => { const b = new Uint8Array(list.reduce((s, [n]) => s + n, 4)), v = new DataView(b.buffer); v.setUint32(0, sig, true); let o = 4; for (const [n, x] of list) { n === 2 ? v.setUint16(o, x, true) : v.setUint32(o, x, true); o += n; } return b; };
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), data = enc.encode(text), c = crc(data), common = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x5A21], [4, c], [4, data.length], [4, data.length], [2, n.length], [2, 0]];
    const local = head(0x04034b50, common); parts.push(local, n, data);
    central.push(head(0x02014b50, [[2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n); at += local.length + n.length + data.length;
  }
  const size = central.reduce((s, b) => s + b.length, 0), count = Object.keys(files).length;
  const all = [...parts, ...central, head(0x06054b50, [[2, 0], [2, 0], [2, count], [2, count], [4, size], [4, at], [2, 0]])], out = new Uint8Array(all.reduce((s, b) => s + b.length, 0)); let o = 0; for (const b of all) { out.set(b, o); o += b.length; } return out;
}
async function inflate(bytes, size) {
  if (typeof DecompressionStream !== 'function') throw Error('This device cannot open Excel files. Save the sheet as CSV and import that.');
  // Fed directly, because the iPhone cannot read a Blob back in a page opened from the app's own files.
  const z = new DecompressionStream('deflate-raw'), w = z.writable.getWriter(), reader = z.readable.getReader(), parts = []; w.write(bytes).catch(() => {}); w.close().catch(() => {}); let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > 60e6) throw Error('The workbook is too large.'); parts.push(value); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
async function unzip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = {}; let end = bytes.length - 22; while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw Error('This is not an Excel workbook (.xlsx).');
  let at = v.getUint32(end + 16, true); const dec = new TextDecoder(), count = v.getUint16(end + 10, true); if (count > 500) throw Error('The workbook has too many parts.');
  for (let k = 0; k < count; k++) {
    if (at + 46 > bytes.length || v.getUint32(at, true) !== 0x02014b50) throw Error('The workbook is damaged.');
    const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), n = v.getUint16(at + 28, true), name = dec.decode(bytes.subarray(at + 46, at + 46 + n)), local = v.getUint32(at + 42, true);
    at += 46 + n + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    if (!/^xl\/(workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(name)) continue;
    const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), data = bytes.subarray(from, from + size);
    out[name] = dec.decode(method === 0 ? data : method === 8 ? await inflate(data) : (() => { throw Error('The workbook uses a compression this app cannot read.'); })());
  }
  return out;
}
const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unxml = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(Number(d)) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[n] ?? m);
const col = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
function workbook(sheets) {
  const names = Object.keys(sheets), ns = 'http://schemas.openxmlformats.org/', head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', files = {};
  files['[Content_Types].xml'] = head + '<Types xmlns="' + ns + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + names.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>';
  files['_rels/.rels'] = head + '<Relationships xmlns="' + ns + 'package/2006/relationships"><Relationship Id="rId1" Type="' + ns + 'officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  files['xl/workbook.xml'] = head + '<workbook xmlns="' + ns + 'spreadsheetml/2006/main" xmlns:r="' + ns + 'officeDocument/2006/relationships"><sheets>' + names.map((n, i) => '<sheet name="' + xml(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>';
  files['xl/_rels/workbook.xml.rels'] = head + '<Relationships xmlns="' + ns + 'package/2006/relationships">' + names.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + ns + 'officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (names.length + 1) + '" Type="' + ns + 'officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  files['xl/styles.xml'] = head + '<styleSheet xmlns="' + ns + 'spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" xfId="0"/><xf fontId="1" xfId="0" applyFont="1"/></cellXfs></styleSheet>';
  names.forEach((n, i) => { const rows = sheets[n], wide = Math.max(1, ...rows.map(r => r.length));
    files['xl/worksheets/sheet' + (i + 1) + '.xml'] = head + '<worksheet xmlns="' + ns + 'spreadsheetml/2006/main"><cols><col min="1" max="' + wide + '" width="18" customWidth="1"/></cols><sheetData>' + rows.map((r, y) => '<row r="' + (y + 1) + '">' + r.map((c, x) => c === null || c === undefined || c === '' ? '' : typeof c === 'number' && Number.isFinite(c) ? '<c r="' + col(x) + (y + 1) + '"><v>' + c + '</v></c>' : '<c r="' + col(x) + (y + 1) + '" t="inlineStr"' + (y ? '' : ' s="1"') + '><is><t xml:space="preserve">' + xml(c) + '</t></is></c>').join('') + '</row>').join('') + '</sheetData></worksheet>'; });
  return zip(files);
}
async function readWorkbook(bytes) {
  if (bytes.length > 15e6) throw Error('The workbook is too large (15 MB at most).');
  const files = await unzip(bytes), attr = (s, n) => { const m = new RegExp('(?:^|\\s)(?:\\w+:)?' + n + '="([^"]*)"').exec(s); return m ? unxml(m[1]) : null; };
  if (!files['xl/workbook.xml']) throw Error('This is not an Excel workbook (.xlsx).');
  const words = s => [...s.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m => unxml(m[1])).join('');
  const shared = [...(files['xl/sharedStrings.xml'] || '').matchAll(/<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m => words(m[1].replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, '')));
  const target = {}; for (const m of (files['xl/_rels/workbook.xml.rels'] || '').matchAll(/<(?:\w+:)?Relationship\s([^>]*)>/g)) target[attr(m[1], 'Id')] = attr(m[1], 'Target').replace(/^\/?(xl\/)?/, 'xl/');
  const out = {};
  for (const m of files['xl/workbook.xml'].matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)) {
    const id = /\w+:id="([^"]*)"/.exec(m[1]), body = files[target[id && id[1]]]; if (!body) continue; const rows = [];
    for (const r of body.matchAll(/<(?:\w+:)?row(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?row>/g)) { const row = [];
      for (const c of r[1].matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) { const ref = attr(c[1] || '', 'r'), type = attr(c[1] || '', 't'); let x = row.length; if (ref) { x = 0; for (const ch of ref.replace(/\d/g, '')) x = x * 26 + ch.charCodeAt(0) - 64; x--; } if (x > 400) continue;
        const val = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c[2] || ''); row[x] = type === 'inlineStr' ? words(c[2] || '') : !val ? null : type === 's' ? shared[Number(val[1])] : type === 'str' || type === 'b' || type === 'e' ? unxml(val[1]) : Number(val[1]); }
      rows.push(Array.from(row, v => v ?? null)); if (rows.length > 20000) throw Error('A sheet has too many rows.'); }
    out[attr(m[1], 'name')] = rows;
  }
  return out;
}
function readCsv(text) {
  const rows = [[]]; let cell = '', quoted = false, was = false; const sep = (text.split('\n')[0].match(/\t/g) || []).length ? '\t' : (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const push = () => { const s = cell.trim(); rows[rows.length - 1].push(s === '' ? null : !was && /^-?[\d.]+(e[+-]?\d+)?$/i.test(s) && Number.isFinite(Number(s)) ? Number(s) : s); cell = ''; was = false; };
  for (let i = text.charCodeAt(0) === 0xFEFF ? 1 : 0; i < text.length; i++) { const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') { quoted = true; was = true; } else if (c === sep) push(); else if (c === '\n') { push(); rows.push([]); } else if (c !== '\r') cell += c; }
  push(); rows.comma = sep === ';'; return rows; // a semicolon separates columns where the comma is the decimal sign
}

// ---- drawing to buses and branches ------------------------------------------------------------------------------
/** Everything joined without a cable length or transformer is one bus. */
function network(d) {
  const up = new Map(d.items.map(i => [i.id, i.id])), find = x => { while (up.get(x) !== x) x = up.get(x); return x; }, items = new Map(d.items.map(i => [i.id, i])), r = engine.calculate(d);
  // A transformer or line has two sides: ":h" is its supply side, its own id is the load side.
  for (const i of d.items) if (split(i.type)) up.set(i.id + ':h', i.id + ':h');
  const feeds = new Map(), closed = engine.trace({ ...d, items: d.items.map(i => ({ ...i, open: false })) }), loop = closed.looped; for (const n of closed.order) if (n.wire) feeds.set(n.wire.id, n.item.id);
  const end = (w, id) => split(items.get(id).type) && (feeds.has(w.id) && !loop ? feeds.get(w.id) === id : w.to === id) ? id + ':h' : id;
  const cables = [], open = new Set();
  for (const w of d.wires) { const a = end(w, w.from), b = end(w, w.to);
    // An open device separates its two sides, so its load-side wire is written as an open tie instead of joining them.
    const off = [items.get(w.from), items.get(w.to)].find(i => i.open === true && TYPES[i.type].device && feeds.get(w.id) !== i.id) || (engine.blocked(d, items.get(w.to), w) && items.get(w.to));
    if (off) open.add([w, a, b, off]); else if (pos(w.lenM)) cables.push([w, a, b]); else up.set(find(a), find(b)); }
  const groups = new Map(); for (const id of up.keys()) { const g = find(id); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(id); }
  const name = new Map(), used = new Set(); let n = 1;
  const unique = s => { s = s.replace(/[^\w .\-/]/g, '').trim().slice(0, 25) || 'Bus'; let k = s, i = 2; while (used.has(k.toUpperCase())) k = s.slice(0, 21) + '-' + i++; used.add(k.toUpperCase()); return k; };
  const bars = g => groups.get(g).map(x => items.get(x)).filter(i => i && TYPES[i.type].bar);
  for (const g of groups.keys()) if (bars(g).length) name.set(g, unique(bars(g)[0].tag || 'Bus'));
  for (const g of groups.keys()) if (!name.has(g)) { while (used.has('BUS-' + n)) n++; name.set(g, unique('BUS-' + n)); }
  const bus = id => name.get(find(id)), volts = {};
  for (const [g, list] of groups) for (const id of list) { const base = id.replace(/:h$/, ''), x = r.items[base]; if (x && x.live) { volts[name.get(g)] = [id.endsWith(':h') ? x.vp : x.outV ?? x.v, id.endsWith(':h') ? x.pp : x.outP ?? x.p, id.endsWith(':h') ? x.voltsNow : x.outV ? x.outV * (1 - (x.outDrop || 0) / 100) : x.voltsNow, bars(g)[0]]; if (!TYPES[items.get(base).type].bar) continue; break; } }
  return { r, groups, name, bus, cables, open, volts, items, find };
}
/** Study results as extra sheets. They are for reading only: opening the file works everything out again. */
function reports(d) {
  const x = studies.apply(d), F = x.flow, S = {}, q = (v, n = 3) => v === null || v === undefined || !Number.isFinite(v) ? null : +v.toFixed(n); if (!F.ok || !F.branches.length) return S; const live = F.buses.filter(b => b.live), B = i => F.buses[i].name;
  S['Report Load Flow'] = [['Bus', 'kV', '% Mag', 'Angle', 'Gen MW', 'Gen Mvar', 'Load MW', 'Load Mvar', 'To', 'MW', 'Mvar', 'Amp', '%PF', '% Tap'], ...live.flatMap(b => (b.flows.length ? b.flows : [null]).map((f, n) => [...(n ? Array(8).fill(null) : [b.name, b.kv, q(b.mag), q(b.ang, 1), q(b.gen[0]), q(b.gen[1]), q(b.load[0]), q(b.load[1])]), ...(f ? [B(f.to), q(f.s[0]), q(f.s[1]), q(f.amps, 1), q(Math.abs(f.s[0]) / (Math.hypot(...f.s) || 1) * 100, 1), f.b.kind === 'transformer' && f.b.f === b.n ? num(f.b.item.tap) || null : null] : [])]))];
  if (x.short.buses.some(b => b.three)) S['Report Short Circuit'] = [['Bus', 'kV', '3-Phase kA', 'Line-Line kA', 'Line-Ground kA', 'Line-Line-Ground kA', 'X/R'], ...x.short.buses.map(b => [b.name, b.kv, q(b.three), q(b.ll), q(b.lg), q(b.llg), q(b.xr, 1)])];
  return S;
}
const NOTE = [['Electrical Workbench one-line drawing'], ['This workbook is for Excel. To move the drawing into ETAP, use File > Export for ETAP in the app, which writes the XML file that ETAP imports.'],
  ['Change values here and open the workbook in the app again to update the drawing.'],
  ['Values marked Estimated were chosen by this app because the drawing left them blank. Check all of them.']];
const CIRCUIT = [['Panel ID'], ['Circuit', 'name'], ['Circuit Kind', 'kind'], ['Space', 'slot'], ['Poles', 'poles'], ['Quantity', 'qty'], ['Each', 'each'], ['Load Unit', 'unit'], ['Continuous', 'cont'], ['Demand %', 'demand'], ['Breaker A', 'breaker'], ['Wire Size', 'size'], ['Metal', 'material'], ['Length m', 'lenM'], ['Correction Factor', 'factor'], ['Circuit ID', 'id'], ['Breaker Type', 'type'], ['Half Space', 'half'], ['Shared Neutral', 'group'], ['Handles', 'tie'], ['Locked', 'locked'], ['Power Factor', 'pf'], ['3rd Harmonic %', 'third'], ['Breaker kA', 'kaic'], ['Breaker Volts', 'volts'], ['Breaker Maker', 'maker'], ['Breaker Model', 'model'], ['Trip', 'trip'], ['Trip Setting A', 'trim'], ['Largest Terminal Wire', 'lug'], ['Feeder Breaker', 'feeder'], ['Board X', 'x'], ['Board Y', 'y']];
const POINT = [['Panel ID'], ['Device ID', 'id'], ['Device', 'type'], ['Device Name', 'name'], ['Wired From', 'from'], ['Circuit IDs', 'on'], ['Length m', 'lenM'], ['How Many', 'qty'], ['Load Each', 'each'], ['Load Unit', 'unit'], ['Power Factor', 'pf'], ['Continuous', 'cont'], ['3rd Harmonic %', 'third'], ['Wire Size', 'size'], ['Switched By', 'sw'], ['Unconnected', 'draft'], ['Board X', 'x'], ['Board Y', 'y']];
const TEXT = ['name', 'kind', 'unit', 'material', 'id', 'type', 'half', 'group', 'tie', 'volts', 'maker', 'model', 'trip', 'from', 'on', 'feeder', 'sw'], YES = ['cont', 'locked', 'draft'], SIZE = ['size', 'lug'];
function toSheets(d) {
  const n = network(d), { r, bus } = n, k = v => v === null || v === undefined ? null : Math.round(v * 1e4) / 1e4, S = {}, at = i => [k(i.x), k(i.y)];
  S['Bus'] = [['Bus ID', 'Nominal kV', 'Phase', 'Rated Amps', 'Estimated kV', 'Fault kA (estimated)', 'X', 'Y'], ...[...n.name].map(([g, name]) => { const v = n.volts[name] || [], b = v[3]; return [name, v[0] ? k(v[0] / 1000) : null, v[1] === 1 ? '1-Phase' : '3-Phase', b ? pos(b.rating) : null, v[2] ? k(v[2] / 1000) : null, b && r.items[b.id].faultKA ? k(r.items[b.id].faultKA) : null, ...(b ? at(b) : [])]; })];
  S['Cable'] = [['Cable ID', 'From Bus', 'To Bus', 'Length', 'Length Unit', 'Size', 'No. of Conductors/Phase', 'Conductor Type', 'Rated kV', 'Ampacity', 'Load Amps', 'Size Source'], ...n.cables.map(([w, a, b]) => { const x = r.wires[w.id], m = d.unit === 'm'; return [w.tag ? 'Cable ' + w.tag : 'Cable-' + (d.wires.indexOf(w) + 1), bus(a), bus(b), k(m ? w.lenM : w.lenM / FT), m ? 'm' : 'ft', w.size || x.size || null, x.sets || pos(w.sets) || 1, w.material === 'aluminum' ? 'AL' : 'CU', x.v ? k(x.v / 1000) : null, x.ampacity ? k(x.ampacity) : null, x.live ? k(x.amps) : null, w.size ? 'Entered' : 'Estimated']; })];
  const of = t => d.items.filter(i => i.type === t), joined = i => bus(i.id), nameOf = i => i.tag || i.id;
  S['2-Winding Transformer'] = [['Transformer ID', 'Primary Bus', 'Secondary Bus', 'Prim kV', 'Sec kV', 'kVA', '%Z', 'X/R', 'Phase', 'Phase Pair', 'kVA Source', '%Tap Prim', '%Tap Sec', 'Winding Connection', 'X', 'Y'], ...of('transformer').map(i => { const x = r.items[i.id]; return [nameOf(i), bus(i.id + ':h'), joined(i), x.vp ? k(x.vp / 1000) : null, k(i.volts / 1000), pos(i.kva) || x.rating || null, pos(i.z), pos(i.xr), Number(i.phase) === 1 ? '1-Phase' : '3-Phase', x.outPair && x.outP === 1 ? x.outPair : null, pos(i.kva) ? 'Entered' : 'Estimated', num(i.tap) || 0, num(i.tapS) || 0, i.conn, ...at(i)]; })];
  S['Transmission Line'] = [['Line ID', 'From Bus', 'To Bus', 'Length', 'Length Unit', 'R (ohm)', 'X (ohm)', 'R0 (ohm)', 'X0 (ohm)', 'Impedance Unit', 'X', 'Y'], ...of('line').map(i => [nameOf(i), bus(i.id + ':h'), joined(i), pos(i.len), i.per === 'mile' ? 'mile' : 'km', num(i.r), num(i.xl), num(i.r0), num(i.x0), i.per === 'total' ? 'ohms' : 'ohms per ' + i.per, ...at(i)])];
  S['Induction Motor'] = [['Motor ID', 'Bus', 'HP', 'kV', 'FLA', '%PF', '%Eff', 'Phase', 'Conductor Factor', 'OCPD Factor', 'Continuous', 'X', 'Y'], ...of('motor').map(i => { const x = r.items[i.id]; return [nameOf(i), joined(i), pos(i.hp), x.v ? k(x.v / 1000) : null, pos(i.fla) || (x.live ? k(x.amps) : null), k((pos(i.pf) || .85) * 100), k((pos(i.eff) || .9) * 100), x.p === 1 ? '1-Phase' : '3-Phase', pos(i.duty), pos(i.ocf), i.continuous === false ? 'No' : 'Yes', ...at(i)]; })];
  const loadRows = list => list.map(i => { const x = r.items[i.id], own = i.circuits?.length && x.v ? engine.panelLoad(i, x.v, x.p) : null, pf = own ? own.pf : pos(i.pf) || .9, w = x.p === 3 ? Math.sqrt(3) : 1, kva = own ? own.va / 1000 : pos(i.amps) && x.v ? w * x.v * pos(i.amps) / 1000 : pos(i.kva) || (pos(i.kw) ? pos(i.kw) / pf : null); return [i.type === 'panel' ? nameOf(i) + ' load' : nameOf(i), joined(i), k(kva), x.v ? k(x.v / 1000) : null, x.v && kva ? k(kva * 1000 / w / x.v) : null, k(pf * 100), i.type === 'load' ? num(i.cp) ?? 100 : 100, x.p === 1 ? '1-Phase' : '3-Phase', ...at(i)]; }), loadHead = ['Load ID', 'Bus', 'kVA', 'kV', 'Amps', '%PF', '% Constant kVA', 'Phase', 'X', 'Y'], still = i => i.type === 'load' && num(i.cp) === 0 && !pos(i.amps);
  S['Lumped Load'] = [loadHead, ...loadRows(d.items.filter(i => (i.type === 'load' && !still(i)) || (i.type === 'panel' && (pos(i.amps) || i.circuits?.length))))];
  S['Static Load'] = [loadHead, ...loadRows(d.items.filter(still))];
  S['Capacitor'] = [['Capacitor ID', 'Bus', 'kvar', 'X', 'Y'], ...of('capacitor').map(i => [nameOf(i), joined(i), pos(i.kvar), ...at(i)])];
  S['Power Grid'] = [['Grid ID', 'Bus', 'kV', 'Phase', 'Isc kA', 'X/R', 'X', 'Y'], ...of('utility').map(i => [nameOf(i), joined(i), k(i.volts / 1000), Number(i.phase) === 1 ? '1-Phase' : '3-Phase', pos(i.faultKA), pos(i.xr), ...at(i)])];
  S['Generator'] = [['Generator ID', 'Bus', 'kV', 'kVA', "Xd'' %", 'Phase', 'X', 'Y'], ...of('generator').map(i => [nameOf(i), joined(i), k(i.volts / 1000), pos(i.kva), pos(i.xd), Number(i.phase) === 1 ? '1-Phase' : '3-Phase', ...at(i)])];
  // Protection is listed with what is on each side, so it can be put back in the right wire.
  const label = id => { const i = n.items.get(id); return i ? nameOf(i) : null; }, t = engine.trace({ ...d, items: d.items.map(i => ({ ...i, open: false })) });
  S['Protection'] = [['Device ID', 'Type', 'Rated Amps', 'Interrupting kA', 'Status', 'Supply Side', 'Load Side', 'Starting Size (estimated)', 'X', 'Y'], ...d.items.filter(i => TYPES[i.type].device).map(i => { const x = r.items[i.id], node = t.node.get(i.id), others = d.wires.filter(w => (w.from === i.id || w.to === i.id) && !(node && node.wire === w)).map(w => w.from === i.id ? w.to : w.from); return [nameOf(i), TYPES[i.type].name, pos(i.rating), pos(i.kaic), i.open ? 'Open' : 'Closed', node && node.parent ? label(node.parent.item.id) : null, others.map(label).join('; ') || null, x.suggested || null, ...at(i)]; })];
  // The exact joins as drawn. ETAP ignores this sheet; this app uses it to restore the drawing.
  S['Drawing'] = [['Wire', 'From Item', 'To Item', 'Length', 'Length Unit', 'Size', 'Sets', 'Material', 'Your Ampacity', 'Correction Factor', 'Raceway', 'Neutral', 'Bond Size', 'Tap Protection', 'Wire Area', 'Coldest C', 'Warmest C', 'Joint Travel'], ...d.wires.map(w => [w.tag, label(w.from), label(w.to), w.lenM ? k(d.unit === 'm' ? w.lenM : w.lenM / FT) : null, d.unit, w.size, pos(w.sets), w.material, pos(w.ampacity), pos(w.factor), w.raceway || null, w.neutral ? 'Yes' : null, w.bond || null, engine.RUNS[w.run] || null, pos(w.wireArea), w.tMin ?? null, w.tMax ?? null, pos(w.jointMm)])];
  S['Panels'] = [['Panel ID', 'Kind', 'Rated Amps', 'Load Amps', '%PF', 'Fault Rating kA', 'X', 'Y'], ...d.items.filter(i => TYPES[i.type].bar).map(i => [nameOf(i), i.type, pos(i.rating), pos(i.amps), i.pf ? k(i.pf * 100) : null, pos(i.kaic), ...at(i)])];
  S['Circuits'] = [CIRCUIT.map(c => c[0]), ...d.items.filter(i => i.circuits?.length).flatMap(i => i.circuits.map(c => [nameOf(i), ...CIRCUIT.slice(1).map(([, q]) => q === 'cont' ? (c.cont ? 'Yes' : 'No') : q === 'locked' ? (c.locked ? 'Yes' : null) : q === 'feeder' ? (c.feeder ? nameOf(d.items.find(z => z.id === c.feeder) || { id: c.feeder }) : null) : c[q] ?? null)]))];
  if (d.items.some(i => i.points?.length)) S['Branch Equipment'] = [POINT.map(c => c[0]), ...d.items.filter(i => i.points?.length).flatMap(i => i.points.map(p => [nameOf(i), ...POINT.slice(1).map(([, q]) => q === 'cont' ? (p.cont ? 'Yes' : 'No') : q === 'on' ? p.on.join(' ') : q === 'draft' ? (p.draft ? 'Yes' : null) : q === 'sw' ? (p.sw ? p.sw.join(' ') || 'none' : null) : p[q] === '' ? null : p[q] ?? null)]))];
  // Values ETAP's import has no column for: machine details, relay settings and study limits.
  const extra = { utility: ['faultLG', 'vset'], generator: ['x2', 'x0', 'mode', 'mw', 'mvar', 'vset', 'ground', 'kw', 'startKva', 'spare', 'mark'], transformer: ['vp', 'ocf', 'spare'], panel: ['method', 'area', 'spaces', 'maker', 'model', 'hz', 'wires', 'mainType', 'mainA', 'sccr', 'neutralA', 'enclosure', 'feedThru', 'maxCircuits', 'tandem', 'accepts', 'busOrder', 'place', 'view', 'serial', 'feedPoles', 'shed'], line: ['b'], breaker: [...Object.keys(engine.RELAY), 'shed'], fuse: ['shed'], starter: ['shed'], recloser: Object.keys(engine.RELAY), ats: ['position', 'auto', 'neut', 'wcr', 'serviceA', 'life'], motor: ['lrc', 'start', 'sf', 'ambient', 'wireTemp', 'shed'], load: ['shed', 'amps', 'kva', 'kw', 'kind', 'rated', 'cycle', 'continuous'] };
  S['Settings'] = [['Item ID', 'Setting', 'Value'], ...d.items.flatMap(i => (extra[i.type] || []).filter(q => i[q] !== null && i[q] !== undefined && i[q] !== '' && i[q] !== TYPES[i.type].props[q]).map(q => [nameOf(i), q, i[q] === true ? 'Yes' : i[q]])), ...Object.entries(d.study || {}).filter(([, v]) => typeof v === 'number').map(([q, v]) => ['Study', q, v])];
  Object.assign(S, reports(d));
  S['Read me'] = NOTE;
  for (const key of Object.keys(S)) if (S[key].length === 1 && key !== 'Read me') delete S[key];
  return S;
}
const toWorkbook = d => { const names = d.items.map(i => (i.tag || i.id).toUpperCase()), twice = names.find((n, k) => names.indexOf(n) !== k); if (twice) throw Error('Two items are both named ' + twice + '. Each one needs a different name.'); return workbook(toSheets(d)); };

// ---- buses and branches to a drawing ------------------------------------------------------------------------------
const CONN = ['D-YG', 'D-D', 'YG-YG', 'YG-D', 'Y-YG', 'D-Y'];
const key = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9%]/g, '');
const KINDS = [
  ['drawing', /^drawing$/], ['protection', /protect|^breaker|^lvcb|^hvcb|^fuse|^switch|^cb$/], ['panels', /^panels$/], ['transformer', /xfmr|transf|2w/], ['settings', /^settings$/], ['line', /transmission|overhead|xline|^lines?$/], ['cable', /cable|feeder/], ['motor', /motor|indm|induction|^mtr/], ['load', /load|lump/],
  ['capacitor', /capac/], ['utility', /grid|utility|^source/], ['generator', /generator|^gen|syngen/], ['bus', /bus/]];
const COLS = {
  id: /^(id|name|tag|(bus|cable|transformer|xfmr|motor|load|grid|utility|generator|gen|device|panel|capacitor|breaker|fuse|switch|equipment|element|line|item)(id|name|tag))$/,
  from: /^(from|frombus|frombusid|frombusname|fromid|source|sourcebus|primarybus|primbus|primbusid|busprimary|frombusprimary|supplyside|fromelement|fromitem)$/, to: /^(to|tobus|tobusid|tobusname|toid|destination|loadbus|secondarybus|secbus|secbusid|bussecondary|tobussecondary|loadside|toelement|toitem)$/,
  bus: /^(bus|busid|busname|connectedbus|terminalbus|terminal|busconnection)$/, kv: /^(kv|nominalkv|nomlkv|ratedkv|basekv|nominalvoltagekv|voltagekv|nomkv)$/, v: /^(v|volts|voltage|nominalvoltage|ratedv|voltagev)$/,
  kvp: /^(primkv|primarykv|primaryvoltagekv|kvprimary|primkvrated)$/, kvs: /^(seckv|secondarykv|secondaryvoltagekv|kvsecondary)$/, kva: /^(kva|ratedkva|kvarated|capacitykva|basekva)$/, mva: /^(mva|ratedmva|mvarated|basemva)$/,
  z: /^(%z|z%|percentz|%impedance|impedance%|posz|%zpos|z)$/, xr: /^(xr|xoverr|xrratio)$/, hp: /^(hp|ratedhp|horsepower)$/, kw: /^(kw|ratedkw|loadkw)$/, amps: /^(amps|amp|fla|flaamps|ratedfla|loadamps|current|amperes|ratedamps|ratedamp|rating|ampererating)$/,
  pf: /^(%pf|pf%|pf|powerfactor|%powerfactor|ratedpf)$/, eff: /^(%eff|eff%|eff|efficiency|%efficiency)$/, len: /^(length|cablelength|lengthft|lengthm|len)$/, unit: /^(lengthunit|unit|units|lengthunits)$/, size: /^(size|cablesize|conductorsize|wiresize)$/,
  sets: /^(noofconductorsphase|conductorsphase|conductorphase|cablesphase|noconductorphase|cond\/phase|condphase|numberofconductorsphase|sets|parallel|parallelsets|#phase|noofcablesphase)$/, material: /^(conductortype|conductormaterial|material|cutype)$/, ampacity: /^(ampacity|yourampacity)$/,
  phase: /^(phase|phases|phasetype|noofphases)$/, ka: /^(isckA|iscka|faultka|3phisc|3phaseisc|shortcircuitka|ka|interruptingka|kaic)$/i, mvasc: /^(mvasc|3phmvasc|mvasc3p|scmva|faultmva)$/, xd: /^(xd%|xd|%xd)$/, kvar: /^(kvar|ratedkvar|mvar)$/, type: /^(type|devicetype|kind)$/, status: /^(status|state|configuration|position)$/, x: /^x$/, y: /^y$/,
  tap: /^(%tap|%tapprim|%tapprimary|primtap|%tappri|%primtap|pri)$/, taps: /^(%tapsec|%tapsecondary|sectap|%sectap|sec)$/, conn: /^(windingconnection|connection|conn)$/, r: /^(r|rohm|r1|posr|rpos)$/, xl: /^(xohm|x1|posx|xpos|reactance)$/, r0: /^(r0|r0ohm|zeror)$/, x0: /^(x0|x0ohm|zerox)$/, zunit: /^(impedanceunit|zunit)$/, cp: /^(%constantkva|%motorload|%motor)$/, rate: /^faultratingka$/, setting: /^setting$/, value: /^value$/,
  factor: /^correctionfactor$/, raceway: /^raceway$/, neutral: /^neutral$/, bond: /^bondsize$/, run: /^tapprotection$/, wirearea: /^wirearea$/, tmin: /^coldestc$/, tmax: /^warmestc$/, joint: /^jointtravel$/, duty: /^conductorfactor$/, ocf: /^ocpdfactor$/, continuous: /^continuous$/, loadamps: /^loadamps$/, wire: /^wire$/, source: /source$/, pair: /^phasepair$/
};
/** Turns a sheet with a heading row into objects with known names. Returns null when no heading row is recognised. */
function table(rows) {
  for (let h = 0; h < Math.min(rows.length, 25); h++) {
    const cols = {}, units = {}, heads = {}; (rows[h] || []).forEach((c, i) => { const k = key(c); if (!k) return; for (const [name, rx] of Object.entries(COLS)) if (!(name in cols) && rx.test(k)) { cols[name] = i; units[name] = k; heads[name] = str(c); if (name !== 'bus' && name !== 'id') break; } });
    if (Object.keys(cols).length < 2 || !('id' in cols || 'from' in cols || 'bus' in cols)) continue;
    return rows.slice(h + 1).filter(r => r.some(c => c !== null && c !== '')).map(r => { const o = {}; for (const [n, i] of Object.entries(cols)) o[n] = r[i] ?? null; o.units = units; o.heads = heads; return o; });
  }
  return null;
}
const str = v => v === null || v === undefined ? '' : String(v).trim();
const share = x => x ? +Math.min(1, x > 1.5 ? x / 100 : x).toFixed(5) : null;
/** The unit that may follow a number in each kind of column. Any other text is refused: 480 V under a kV heading is not 480 kV. */
const OHM = 'ohms?|\u03a9|\u2126', AMP = 'a|amps?|amperes', UNIT = { kv: 'kv', kvp: 'kv', kvs: 'kv', v: 'v|volts?', kva: 'kva', mva: 'mva', hp: 'hp', kw: 'kw', amps: AMP, ampacity: AMP, loadamps: AMP, breaker: AMP, ka: 'ka|kaic', rate: 'ka|kaic', mvasc: 'mva(?:sc)?', pf: '%', eff: '%', z: '%', xd: '%', tap: '%', taps: '%', cp: '%', demand: '%', r: OHM, xl: OHM, x: OHM, r0: OHM, x0: OHM, lenM: 'm' };
const METRES = { m: 1, km: 1000, ft: FT, mile: 1609.344 }, lengthUnit = v => { const u = str(v).toLowerCase().replace(/[^a-z']/g, ''); return /^m(et(er|re)s?)?$/.test(u) ? 'm' : /^(km|kilomet(er|re)s?)$/.test(u) ? 'km' : /^(ft|feet|foot|')$/.test(u) ? 'ft' : /^mi(les?)?$/.test(u) ? 'mile' : ''; };
function sizeOf(v) { const s = str(v).replace(/^(\d),(\d{3})(?!\d)/, '$1$2').replace(/^#|\s*(awg|kcmil|mcm)$/gi, '').replace(/\s/g, ''), m = Number(s); if (/^[1-4]\/0$/.test(s)) return s + ' AWG'; const hit = m >= 250 ? m + ' kcmil' : m ? m + ' AWG' : ''; return engine.sizes('copper').includes(hit) ? hit : ''; }

function fromSheets(sheets, name) {
  const circuits = new Map(), points = new Map(), d = engine.blank(name || 'Imported from Excel'), notes = [], data = {}, single = Object.keys(sheets).length === 1, bad = new Set(), comma = Object.values(sheets).some(rows => rows.comma); let ft = 0, m = 0, decimal = '';
  // Reads one cell. A cell with digits that is not clearly a number stops the import, because a blank would be filled with a usual value.
  const refuse = (r, c) => { bad.add([r.sheet && r.sheet + ' sheet', str(r.id) || [str(r.from), str(r.to)].filter(Boolean).join(' to ') || str(r.bus), (r.heads?.[c] || c) + ' "' + str(r[c]).slice(0, 30) + '"'].filter(Boolean).join(', ')); return null; };
  const read = (r, c, unit = UNIT[c]) => {
    const v = r[c]; if (typeof v !== 'string') return num(v); if (!/\d/.test(v)) return null; // "N/A", "TBD" and "-" are blanks
    const t = unit ? v.trim().replace(new RegExp('\\s*(?:' + unit + ')$', 'i'), '') : v.trim(), part = c === 'hp' && /^(?:(\d+)[ -])?(\d+)\/([1-9]\d*)$/.exec(t), x = part ? Number(part[1] || 0) + part[2] / part[3] : etap.amount(t, comma);
    if (x === null) return refuse(r, c); if (comma && t.includes(',') && !decimal) decimal = '"' + v.trim() + '" as ' + x; return x;
  }, n = (r, c, unit) => pos(read(r, c, unit));
  const done = () => { if (bad.size) { const list = [...bad]; throw Error((list.length === 1 ? 'A number' : list.length + ' numbers') + ' in this file cannot be read safely: ' + list.slice(0, 8).join('; ') + (list.length > 8 ? '; and ' + (list.length - 8) + ' more' : '') + '. Use plain numbers in the unit of the heading, such as 1500 or 12.5, then open the file again.'); } if (decimal) notes.push('This file separates columns with semicolons, so a comma was read as the decimal sign: ' + decimal + '.'); return { drawing: d, notes }; };
  const sized = (r, c = 'size') => { const s = sizeOf(r[c]); if (!s && /\d/.test(str(r[c]))) notes.push('Wire size "' + str(r[c]).slice(0, 30) + '" on ' + (str(r.id) || str(r.wire) || 'a wire') + ' is not one this app knows, so it was left blank. Enter the size.'); return s; };
  for (const [title, rows] of Object.entries(sheets)) {
    if (/^(read ?me$|report )/i.test(title)) continue;
    if (/^(circuits|branch equipment)$/i.test(title) && rows[0]) { const HEADS = /^c/i.test(title) ? CIRCUIT : POINT, into = HEADS === CIRCUIT ? circuits : points, at = HEADS.map(([h]) => rows[0].findIndex(c => key(c) === key(h))); for (const row of rows.slice(1)) { const c = {}; HEADS.forEach(([, q], n) => { if (q) c[q] = YES.includes(q) ? /^y/i.test(str(row[at[n]])) : SIZE.includes(q) ? sizeOf(row[at[n]]) : q === 'on' ? str(row[at[n]]).split(/\s+/).filter(Boolean) : q === 'sw' ? (str(row[at[n]]) ? str(row[at[n]]).split(/\s+/).filter(z => z && z !== 'none') : undefined) : TEXT.includes(q) ? (row[at[n]] === null || row[at[n]] === undefined ? null : typeof row[at[n]] === 'number' ? String(row[at[n]]) : row[at[n]]) : read({ id: str(row[at[0]]) + ' ' + str(row[at[1]]), sheet: title, heads: { [q]: HEADS[n][0] }, [q]: row[at[n]] }, q); }); const id = str(row[at[0]]).toUpperCase(); if (id) into.set(id, [...(into.get(id) || []), c]); } continue; }
    const list = table(rows); if (!list) { if (rows.some(r => r.some(c => c !== null))) notes.push('Sheet "' + title + '" was skipped: no heading row with an ID and a bus or from/to column.'); continue; }
    for (const q of list) q.sheet = title;
    let kind = (KINDS.find(([, rx]) => rx.test(key(title))) || [])[0]; const u = list[0] && list[0].units || {};
    if (kind !== 'settings' && kind !== 'line' && (!kind || single)) kind = 'kvp' in u || 'z' in u ? 'transformer' : 'len' in u || ('from' in u && 'to' in u) ? 'cable' : 'hp' in u || 'eff' in u ? 'motor' : kind || ('bus' in u && ('kva' in u || 'kw' in u || 'amps' in u) ? 'load' : 'bus');
    if (/static/i.test(title)) for (const q of list) q.still = true;
    (data[kind] = data[kind] || []).push(...list);
  }
  const all = Object.values(data).reduce((s, l) => s + l.length, 0); if (!all) throw Error('No equipment was found. Each sheet needs a heading row, such as Bus ID, From Bus, To Bus, kVA.'); if (all > 3000) throw Error('The file is too large (500 items at most).');
  const items = new Map(), get = (type, id, p, row) => { const i = engine.item(d, type, engine.num(row && row.x) || 0, engine.num(row && row.y) || 0, { ...p, tag: str(id).slice(0, 60) || engine.nextTag(d, type) }); const k = str(id).toUpperCase(); if (items.has(k) && type !== 'bus') { items.set(k + '|' + type, i); notes.push('Two items are named "' + str(id) + '".'); } else items.set(k, i); return i; };
  const has = (row, k) => row[k] !== null && row[k] !== undefined && row[k] !== '', put = (o, k, v) => { if (v !== null && v !== undefined && v !== '') o[k] = v; return o; };
  const volts = (row, a = 'kv', b = 'v') => n(row, a) ? n(row, a) * 1000 : n(row, b), ph = row => /1|single/i.test(str(row.phase)) && !/3/.test(str(row.phase)) ? 1 : 3;
  const busInfo = new Map((data.bus || []).filter(r => str(r.id ?? r.bus)).map(r => [str(r.id ?? r.bus).toUpperCase(), r])), exact = data.drawing && data.drawing.every(w => str(w.from) && str(w.to));
  const motorProps = r => { const v = volts(r), p = {}; put(p, 'hp', n(r, 'hp') || (n(r, 'kw') ? n(r, 'kw') / .746 : null)); put(p, 'fla', n(r, 'amps')); put(p, 'pf', share(n(r, 'pf'))); put(p, 'eff', share(n(r, 'eff'))); put(p, 'duty', n(r, 'duty')); put(p, 'ocf', n(r, 'ocf')); if (has(r, 'continuous')) p.continuous = !/^n/i.test(str(r.continuous)); return p; };
  const loadProps = r => { const p = {}, pf = share(n(r, 'pf')); put(p, 'pf', pf); put(p, 'kva', n(r, 'kva') || (n(r, 'mva') ? n(r, 'mva') * 1000 : null)); if (!p.kva) put(p, 'amps', n(r, 'amps')); if (!p.amps && !p.kva) put(p, 'kw', n(r, 'kw')); if (r.still) p.cp = 0; else if (read(r, 'cp') !== null) p.cp = Math.max(0, Math.min(100, read(r, 'cp'))); if (has(r, 'phase') && ph(r) === 1) p.phase = 1; return p; };
  const txProps = r => { const p = {}; put(p, 'volts', volts(r, 'kvs', '-')); const guess = r.source && /estimat/i.test(str(r.source)); if (!guess) put(p, 'kva', n(r, 'kva') || (n(r, 'mva') ? n(r, 'mva') * 1000 : null)); put(p, 'z', n(r, 'z')); put(p, 'xr', n(r, 'xr')); for (const [q, c] of [['tap', 'tap'], ['tapS', 'taps']]) if (read(r, c) !== null) p[q] = read(r, c); if (CONN.includes(str(r.conn))) p.conn = str(r.conn); p.phase = ph(r); if (/^(AB|BC|CA)$/.test(str(r.pair)) && !guess) p.pair = str(r.pair); return p; };
  const deviceType = r => /fuse/i.test(str(r.type)) ? 'fuse' : /recloser/i.test(str(r.type)) ? 'recloser' : /transfer|ats/i.test(str(r.type)) ? 'ats' : /starter|contactor/i.test(str(r.type)) ? 'starter' : /drive|vfd/i.test(str(r.type)) ? 'vfd' : /switch|disconnect/i.test(str(r.type)) ? 'switch' : 'breaker';
  const feet = r => {
    const own = typeof r.len === 'string' && /\d\s*([a-z']+)$/i.exec(r.len.trim()), said = lengthUnit(r.unit) || lengthUnit(r.units.len.replace(/^length/, '')), u = own ? lengthUnit(own[1]) : said || 'ft', v = own ? n(r, 'len', own[1]) : n(r, 'len');
    if (own && (!u || (said && said !== u))) return refuse(r, 'len'); if (!v) return null; u === 'm' || u === 'km' ? m++ : ft++; return v * METRES[u];
  };
  const wireProps = r => { const p = { lenM: feet(r), sets: n(r, 'sets') > 1 ? n(r, 'sets') : null, material: /^al/i.test(str(r.material)) ? 'aluminum' : 'copper', ampacity: null }; if (!/estimat/i.test(str(r.source))) p.size = sized(r); else p.sets = null; return p; };
  const common = () => {
    for (const r of data.utility || []) { const v = volts(r) || 600, p = { volts: v, phase: ph(r) }; put(p, 'faultKA', n(r, 'ka') || (n(r, 'mvasc') ? n(r, 'mvasc') * 1e3 / (Math.sqrt(3) * v) : null)); put(p, 'xr', n(r, 'xr')); r.item = get('utility', r.id, p, r); }
    for (const r of data.generator || []) { const p = { volts: volts(r) || 600, phase: ph(r) }; put(p, 'kva', n(r, 'kva') || (n(r, 'mva') ? n(r, 'mva') * 1000 : null)); put(p, 'xd', n(r, 'xd')); r.item = get('generator', r.id, p, r); }
    for (const r of data.motor || []) r.item = get('motor', r.id, motorProps(r), r);
    for (const r of data.capacitor || []) r.item = get('capacitor', r.id, put({}, 'kvar', r.units.kvar === 'mvar' ? n(r, 'kvar', 'mvar') * 1000 || null : n(r, 'kvar', 'kvar')), r);
    for (const r of data.transformer || []) r.item = get('transformer', r.id, txProps(r), r);
    for (const r of data.line || []) { const u = key(r.zunit), mile = /mi/.test(key(r.unit)) || /mi/.test(u), p = { len: n(r, 'len', mile ? 'mi|miles?' : 'km') || 1, per: /per|\//.test(str(r.zunit)) ? (mile ? 'mile' : 'km') : 'total' }; put(p, 'r', n(r, 'r')); put(p, 'xl', n(r, 'xl') || (r.units.x === 'x' && r.units.xl === undefined ? n(r, 'x') : null)); put(p, 'r0', n(r, 'r0')); put(p, 'x0', n(r, 'x0')); r.item = get('line', r.id, p, r.units.xl === undefined ? {} : r); }
    if (data.drawing) return; // relay settings and study limits are put back once every item exists
  };
  if (exact) {
    // Our own workbook: put every item and wire back as drawn.
    common(); const bars = new Set();
    for (const r of data.panels || []) { bars.add(str(r.id).toUpperCase()); const p = put({}, 'rating', n(r, 'amps')); if (str(r.type) === 'panel') { p.amps = n(r, 'loadamps'); put(p, 'pf', share(n(r, 'pf'))); } const kind = ['panel', 'switchgear', 'mcc', 'splitter'].includes(str(r.type)) ? str(r.type) : 'bus'; if ('kaic' in TYPES[kind].props) put(p, 'kaic', n(r, 'rate')); get(kind, r.id, p, r); }
    for (const r of data.load || []) if (!(/ load$/.test(str(r.id)) && bars.has(str(r.id).slice(0, -5).toUpperCase()))) get('load', r.id, loadProps(r), r);
    for (const r of data.protection || []) { const type = deviceType(r), p = put(put({}, 'rating', n(r, 'amps')), 'kaic', n(r, 'ka')); if ('open' in TYPES[type].props) p.open = /open/i.test(str(r.status)); if (!('kaic' in TYPES[type].props)) delete p.kaic; get(type, r.id, p, r); }
    for (const w of data.drawing) { const a = items.get(str(w.from).toUpperCase()), b = items.get(str(w.to).toUpperCase()); if (!a || !b) { notes.push('Wire ' + str(w.wire) + ' was skipped: ' + (a ? str(w.to) : str(w.from)) + ' is not in the file.'); continue; } engine.wire(d, a.id, b.id, { ...wireProps(w), tag: str(w.wire), ampacity: n(w, 'ampacity'), ...(n(w, 'factor') ? { factor: Math.min(1, n(w, 'factor')) } : {}), ...(str(w.raceway) ? { raceway: str(w.raceway) } : {}), ...(/^y/i.test(str(w.neutral)) ? { neutral: true } : {}), bond: sized(w, 'bond'), ...(Object.entries(engine.RUNS).filter(q => q[1] === str(w.run)).reduce((o, q) => ({ run: q[0] }), {})), ...(n(w, 'wirearea') > 0 ? { wireArea: n(w, 'wirearea') } : {}), ...(Number.isFinite(read(w, 'tmin')) ? { tMin: read(w, 'tmin') } : {}), ...(Number.isFinite(read(w, 'tmax')) ? { tMax: read(w, 'tmax') } : {}), ...(n(w, 'joint') > 0 ? { jointMm: n(w, 'joint') } : {}) }); }
    for (const q of data.settings || []) { const name = str(q.id), at = items.get(name.toUpperCase()), v = at?.type === 'panel' && typeof TYPES.panel.props[q.setting] === 'string' ? str(q.value) : typeof q.value === 'string' && /^[\d\s.,+\u2212-]+$/.test(q.value) ? read(q, 'value') : q.value; if (name === 'Study' && q.setting in d.study && n(q, 'value') !== null) d.study[q.setting] = n(q, 'value'); else if (at && Object.hasOwn(TYPES[at.type].props, str(q.setting)) && ['string', 'number'].includes(typeof v)) { at[q.setting] = typeof TYPES[at.type].props[q.setting] === 'boolean' ? /^y/i.test(String(v)) : v; if (at.type === 'load' && q.setting === 'amps') at.kva = null; if (at.type === 'load' && q.setting === 'kw') at.kva = null; } }
    for (const [id, list] of circuits) { const at = items.get(id); for (const c of list) if (c.feeder) c.feeder = items.get(str(c.feeder).toUpperCase())?.id || null; const good = engine.panels.clean(list); if (at?.type === 'panel' && good.length) { at.circuits = good; const drawn = engine.panels.branch.clean(points.get(id), good); if (drawn.length) at.points = drawn; } }
    d.unit = m > ft ? 'm' : 'ft'; if (!d.items.some(i => i.x || i.y)) engine.arrange(d); return done();
  }
  for (const [k, r] of busInfo) get('bus', r.id ?? r.bus, put({}, 'rating', n(r, 'amps')), r);
  const bus = id => { const k = str(id).toUpperCase(); if (!k) return null; const hit = items.get(k); if (hit && hit.type === 'bus') return hit; const made = engine.item(d, 'bus', 0, 0, { tag: str(id).slice(0, 60) }); items.set(k + (hit ? '|bus' : ''), made); if (!busInfo.size) return made; notes.push('Bus "' + str(id) + '" was not on the Bus sheet, so it was added.'); return made; };
  common(); for (const r of data.load || []) r.item = get('load', r.id, loadProps(r), r);
  const lost = r => notes.push('"' + str(r.id) + '" has no bus, so it is not connected.');
  for (const kind of ['utility', 'generator']) for (const r of data[kind] || []) { const b = bus(r.bus); b ? engine.wire(d, r.item.id, b.id, { tag: '' }) : lost(r); }
  for (const r of data.transformer || []) { const a = bus(r.from), b = bus(r.to); if (a) engine.wire(d, a.id, r.item.id, { tag: '' }); if (b) engine.wire(d, r.item.id, b.id, { tag: '' }); if (!a || !b) lost(r); if (!n(r, 'kvs') && b) { const v = volts(busInfo.get(str(r.to).toUpperCase()) || {}); if (v) r.item.volts = v; } }
  for (const r of data.line || []) { const a = bus(r.from), b = bus(r.to); if (a) engine.wire(d, a.id, r.item.id, { tag: '' }); if (b) engine.wire(d, r.item.id, b.id, { tag: '' }); if (!a || !b) lost(r); }
  for (const kind of ['motor', 'load', 'capacitor']) for (const r of data[kind] || []) { const b = bus(r.bus ?? r.from ?? r.to); b ? engine.wire(d, b.id, r.item.id, { tag: '' }) : lost(r); }
  for (const r of data.cable || []) { const end = v => { const hit = items.get(str(v).toUpperCase()); return hit || bus(v); }, a = end(r.from), b = end(r.to); if (!a || !b) { lost(r); continue; } if (!engine.wire(d, a.id, b.id, { ...wireProps(r), tag: str(r.id).replace(/^cable[ -]?/i, '').slice(0, 30), ampacity: n(r, 'ampacity') && !/estimat/i.test(str(r.source)) ? n(r, 'ampacity') : null })) notes.push('A second cable between the same two buses ("' + str(r.id) + '") was skipped. Enter it as parallel sets.'); }
  if ((data.protection || []).length) notes.push(data.protection.length + ' protective devices were not placed: the file does not say which wire each one is in.');
  if (!d.items.some(i => TYPES[i.type].source)) {
    // ETAP element sheets do not carry the supply. Start at the highest-voltage bus that nothing feeds.
    const fed = new Set(d.wires.map(w => w.to)), kv = i => volts(busInfo.get((i.tag || '').toUpperCase()) || {}) || 0, top = d.items.filter(i => i.type === 'bus').sort((a, b) => (fed.has(a.id) - fed.has(b.id)) || kv(b) - kv(a))[0];
    if (top) { const u = engine.item(d, 'utility', 0, 0, { tag: 'Supply (added)', volts: kv(top) || 600 }); engine.wire(d, u.id, top.id, { tag: '' }); notes.push('The file has no supply, so one was added at "' + top.tag + '" at ' + engine.fmt(u.volts) + ' V. Check it.'); }
  }
  if (d.items.length > 500) throw Error('The file is too large (500 items at most).');
  d.unit = m > ft ? 'm' : 'ft'; engine.arrange(d); return done();
}
/** Reads any supported file. Nothing is kept unless the whole file can be used. */
async function open(bytes, fileName) {
  const title = String(fileName || '').replace(/\.[^.]*$/, '').slice(0, 120) || 'Imported drawing';
  if (bytes[0] === 0x50 && bytes[1] === 0x4B) return fromSheets(await readWorkbook(bytes), title);
  if (bytes[0] === 0xD0 && bytes[1] === 0xCF) throw Error('This is an older Excel file (.xls) or an ETAP project file. In Excel, save it as .xlsx. In ETAP, use DataX, Export XML – One-Line, Flat Diagram, and open that file here.');
  if (/<\?xml|<PDE/.test(new TextDecoder().decode(bytes.subarray(0, 400)).replace(/\u0000/g, ''))) {
    if (bytes.length > 40e6) throw Error('The file is too large (40 MB at most).');
    const doc = new TextDecoder(bytes[0] === 0xFF && bytes[1] === 0xFE ? 'utf-16le' : 'utf-8').decode(bytes); if (!etap.isXml(doc)) throw Error('This XML file is not an ETAP one-line. In ETAP, use DataX, Export XML – One-Line, Flat Diagram.');
    return etap.fromXml(doc, title);
  }
  if (bytes.length > 5e6) throw Error('The file is too large (5 MB at most).');
  const text = new TextDecoder().decode(bytes).trim(); if (text.includes('\u0000')) throw Error('This kind of file cannot be opened. Use an ETAP .xml, .xlsx, .csv or a saved drawing.');
  if (text[0] === '{') { let raw; try { raw = JSON.parse(text); } catch { throw Error('The drawing file is damaged.'); } return { drawing: raw?.schema === model.SCHEMA ? model.read(raw) : engine.clean(raw), notes: [] }; }
  return fromSheets({ [title]: readCsv(text) }, title);
}
const api = { toSheets, toWorkbook, fromSheets, open, readCsv, readWorkbook };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBOneLineExchange = api;
})(typeof globalThis === 'object' ? globalThis : this);
