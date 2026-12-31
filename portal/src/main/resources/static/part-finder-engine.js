/*
 * Works out what a part is from its barcodes, the words on its label, a cable's printed legend, or measurements of a screw, nut or washer.
 * No page code and no network. It reports only what was read or measured: it never supplies a rating, part number or approval that was not there.
 * Notes and sources: docs/PART_FINDER.md
 */
(function (root) {
'use strict';
const clean = s => String(s ?? '').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\u201c\u201d\u2033]/g, '"').replace(/[\u2018\u2019\u2032]/g, "'").replace(/[\u00d7]/g, 'x').replace(/[^\S\n]+/g, ' ').trim();
const round = (v, n = 3) => String(Number(v.toFixed(n)));

/* ---------- Barcodes ---------- */
/** The last digit of a product number is worked out from the others, so a misread one is caught. */
function checkDigit(d) { const body = d.slice(0, -1); let sum = 0; for (let i = 0; i < body.length; i++) sum += Number(body[body.length - 1 - i]) * (i % 2 ? 1 : 3); return (10 - sum % 10) % 10 === Number(d.at(-1)); }
const isGtin = d => /^(\d{8}|\d{12,14})$/.test(d) && !/^0+$/.test(d) && checkDigit(d);
/** GS1 field numbers used on cartons and reels. length is fixed, or the field runs to a separator. */
const AI = { '00': [18, 'Shipping container'], '01': [14, 'Product number'], '02': [14, 'Product number inside'], '10': [0, 'Batch or lot'], '11': [6, 'Made'], '13': [6, 'Packed'], '15': [6, 'Best before'], '17': [6, 'Expires'], '20': [2, 'Variant'], '21': [0, 'Serial number'], '30': [0, 'Count'], '37': [0, 'Count inside'], '240': [0, 'Maker\u2019s item number'], '241': [0, 'Customer part number'], '250': [0, 'Second serial number'], '400': [0, 'Customer order'], '422': [3, 'Country of origin'] };
const PRIVATE = new Set(['00', '10', '21', '241', '250', '400']);
function gs1(text) {
  let s = String(text).replace(/^\](C1|d2|Q3|e0)/, ''), out = []; const marked = /^\(\d{2,4}\)/.test(s);
  if (marked) { for (const m of s.matchAll(/\((\d{2,4})\)([^(]*)/g)) out.push([m[1], m[2].trim()]); return out; }
  s = s.replace(/^\x1d/, '');
  while (s) {
    let k = [2, 3].map(n => s.slice(0, n)).find(a => AI[a]), len; if (k) len = AI[k][0]; else if (/^3[1-6]\d\d/.test(s)) { k = s.slice(0, 4); len = 6; } else return null;
    s = s.slice(k.length); if (len) { if (s.length < len || !/^\d+$/.test(s.slice(0, len))) return null; out.push([k, s.slice(0, len)]); s = s.slice(len).replace(/^\x1d/, ''); } else { const end = s.indexOf('\x1d'); out.push([k, end < 0 ? s : s.slice(0, end)]); s = end < 0 ? '' : s.slice(end + 1); }
  }
  return out;
}
const MEASURE = { 310: ['Net weight', 'kg'], 311: ['Length', 'm'], 312: ['Width', 'm'], 320: ['Net weight', 'lb'], 321: ['Length', 'in'], 322: ['Length', 'ft'], 323: ['Length', 'yd'], 330: ['Gross weight', 'kg'], 331: ['Length', 'm'] };
/** One decoded barcode: { gtin, part, url, facts, private, bad }. */
function readCode({ text, format = '' }) {
  const raw = String(text ?? '').trim(), out = { raw, format, gtin: null, part: null, url: null, facts: [], bad: false };
  if (!raw) return out; const digits = raw.replace(/[\s-]/g, '');
  if (/^https?:\/\//i.test(raw)) {
    try { const u = new URL(raw); if (u.username || u.password) return { ...out, bad: true }; out.url = u.href; const m = /\/01\/(\d{8,14})(?:\/|$)/.exec(u.pathname); if (m && isGtin(m[1])) out.gtin = m[1]; } catch (e) { out.bad = true; } return out;
  }
  if (/^\d+$/.test(digits)) { if (isGtin(digits)) { out.gtin = /^0\d{12}$/.test(digits) && !/^EAN8/i.test(format) ? digits.slice(1) : digits; return out; } if (/^(EAN|UPC|ITF)/i.test(format) || (/^\d{12,14}$/.test(digits) && !format)) out.bad = true; }
  const fields = /^(\]|\x1d|\(\d{2,4}\)|01\d{14})/.test(raw) || /GS1|DataMatrix|DataBar/i.test(format) ? gs1(raw) : null;
  if (fields?.length) {
    for (const [k, v] of fields) {
      if (k === '01' || k === '02') { if (isGtin(v)) out.gtin ||= v; else out.bad = true; } else if (k === '240') { out.part = v; } else if (/^3[1-3]\d\d$/.test(k) && MEASURE[k.slice(0, 3)]) { const [n, u] = MEASURE[k.slice(0, 3)]; out.facts.push([n, round(Number(v) / 10 ** Number(k[3])) + ' ' + u]); } else if (AI[k]) out.facts.push([AI[k][1], v, PRIVATE.has(k)]);
    }
    return out;
  }
  if (!/^\d+$/.test(digits) && /^[A-Z0-9][A-Z0-9 ./+-]{2,29}$/i.test(raw) && /\d/.test(raw) && !/^(S\/?N|LOT|PO|SO|1Z)/i.test(raw)) out.part = raw;
  return out;
}

/* ---------- Makers ---------- */
/** Names printed on the label, and the maker's own website to search. Brands that now belong to another maker go to that maker. */
const MAKERS = [
  ['Eaton', 'eaton.com', 'eaton|cutler[- ]?hammer|bussmann|crouse[- ]?hinds|cooper wiring|b-line'], ['Schneider Electric', 'se.com', 'schneider( electric)?|square ?d|telemecanique|federal pioneer|modicon'],
  ['Siemens', 'siemens.com', 'siemens'], ['ABB', 'abb.com', 'abb|thomas ?& ?betts|t&b|iberville|marrette|carlon|steel city|sta-?kon|ty-?rap|color-?keyed|microlectric'],
  ['Hubbell', 'hubbell.com', 'hubbell|burndy|raco|bryant|killark|wiegmann|kellems|chance'], ['Leviton', 'leviton.com', 'leviton|decora'], ['Legrand', 'legrand.ca', 'legrand|pass ?& ?seymour|wiremold|cablofil'],
  ['Lutron', 'lutron.com', 'lutron'], ['Rockwell Automation (Allen-Bradley)', 'rockwellautomation.com', 'allen[- ]?bradley|rockwell automation'], ['Omron', 'omron.com', 'omron'],
  ['Southwire', 'southwire.com', 'southwire|romex|simpull|coleman cable'], ['Nexans', 'nexans.ca', 'nexans|canadex|corflex'], ['Prysmian (General Cable)', 'prysmian.com', 'prysmian|general cable|nual|stabiloy|airguard'], ['Northern Cables', 'northerncables.com', 'northern cables?|glo ?wrap'], ['Encore Wire', 'encorewire.com', 'encore wire'], ['Belden', 'belden.com', 'belden'],
  ['nVent', 'nvent.com', 'nvent|caddy|erico|hoffman'], ['Panduit', 'panduit.com', 'panduit'], ['ILSCO', 'ilsco.com', 'ilsco'], ['IDEAL', 'idealind.com', 'ideal industries|ideal|wire-?nut|wing-?nut'], ['3M', '3m.com', '3m|scotchlok|scotch 33'], ['WAGO', 'wago.com', 'wago'], ['Phoenix Contact', 'phoenixcontact.com', 'phoenix contact'],
  ['Chemelex', 'chemelex.com', 'chemelex|raychem|pyrotenax'], ['Littelfuse', 'littelfuse.com', 'littelfuse'], ['Mersen', 'mersen.com', 'mersen|ferraz|gould shawmut'], ['Arlington', 'aifittings.com', 'arlington'], ['Bridgeport Fittings', 'bptfittings.com', 'bridgeport'], ['IPEX', 'ipexna.com', 'ipex|scepter'], ['Atkore (Allied, Unistrut)', 'atkore.com', 'atkore|unistrut|allied tube'],
  ['Hammond Manufacturing', 'hammfg.com', 'hammond (?:mfg|manufacturing)'], ['Hilti', 'hilti.ca', 'hilti|kwik ?bolt'], ['DEWALT (Powers)', 'dewalt.com', 'dewalt|powers fasteners'], ['Simpson Strong-Tie', 'strongtie.com', 'simpson|strong-?tie|titen'], ['ITW (Tapcon, Red Head)', 'itwredhead.com', 'tapcon|red ?head'], ['GRK', 'grkfasteners.com', 'grk'], ['Fastenal', 'fastenal.com', 'fastenal'],
  ['Milwaukee Tool', 'milwaukeetool.ca', 'milwaukee'], ['Klein Tools', 'kleintools.com', 'klein tools?|klein'], ['Fluke', 'fluke.com', 'fluke'], ['Honeywell', 'honeywell.com', 'honeywell'], ['Lithonia (Acuity)', 'acuitybrands.com', 'lithonia|acuity'], ['Stelpro', 'stelpro.com', 'stelpro'], ['Ouellet', 'ouellet.com', 'ouellet'], ['WEG', 'weg.net', 'weg'], ['Baldor (ABB)', 'baldor.com', 'baldor'], ['Toshiba', 'toshiba.com', 'toshiba']
].map(([name, site, words]) => ({ name, site, re: new RegExp('(?:^|[^a-z0-9])(' + words + ')(?![a-z0-9])', 'i') }));
/** The first brand printed, with the maker behind it when that is a different name: "Iberville (ABB)". */
function makerOf(text) {
  const hit = MAKERS.map(m => ({ m, found: m.re.exec(text) })).filter(x => x.found).sort((a, b) => a.found.index - b.found.index)[0]; if (!hit) return null;
  const brand = hit.found[1].toLowerCase().replace(/(^|[ &-])([a-z])/g, (_, a, b) => a + b.toUpperCase()), base = hit.m.name.replace(/\s*\(.*\)/, ''); return { site: hit.m.site, name: base.toLowerCase().includes(brand.toLowerCase()) || brand.toLowerCase().includes(base.toLowerCase()) ? base : `${brand} (${base})` };
}

/* ---------- Kinds of part ---------- */
const TOOL = { fill: ['Conduit fill', '/conduit-fill.html'], circuit: ['Circuit sizing', '/circuit-sizing.html'], box: ['Box fill', '/box-fill.html'], receptacle: ['Pick a receptacle', '/receptacle-selector.html'], wire: ['Wire connector selector', '/wire-connector-selector.html'], strut: ['Strut rack builder', '/strut-rack-builder.html'], tray: ['Cable tray planner', '/cable-tray-planner.html'], motor: ['Starter and drive selector', '/motor-starter-selector.html'], torque: ['Terminal torque', '/termination-torque.html'], ground: ['Grounding and bonding', '/grounding-bonding.html'] };
/** id, name, words, general use, related tools. First match wins, so the exact kinds come before the broad ones. */
const KINDS = [
  ['gfci', 'GFCI receptacle', 'gfci|ground fault circuit', 'Receptacle that opens when current leaks to ground.', ['receptacle']], ['receptacle', 'Receptacle', 'receptacle|recept\\b|outlet|\\b(?:l?\\d{1,2}-\\d{2}[rp])\\b', 'Connection point for a plug of the matching shape, voltage and current.', ['receptacle', 'box']],
  ['fuse', 'Fuse', 'fuses?\\b|class (?:rk1|rk5|j|cc|t|l)\\b|\\bhrc', 'Opens once on overcurrent. Replace it with the same class, voltage, current and interrupting rating.', []], ['breaker', 'Circuit breaker', 'circuit breaker|breaker|disjoncteur|\\bmccb\\b', 'Switches and protects a circuit. It must be a type listed for the panel it goes in.', ['circuit', 'torque']],
  ['disconnect', 'Disconnect switch', 'disconnect|safety switch|fusible switch', 'Isolates equipment from its supply.', ['torque']], ['drive', 'Motor drive or soft starter', 'variable frequency|\\bvfd\\b|adjustable speed|inverter|soft ?start', 'Starts a motor and controls its speed or current.', ['motor']], ['contactor', 'Contactor or starter', 'contactor|motor starter|overload relay|definite purpose', 'Switches a motor or other load from a control circuit.', ['motor', 'torque']],
  ['transformer', 'Transformer', 'transformer|transformateur|\\bkva\\b', 'Changes the supply voltage for the load it feeds.', ['torque']], ['motor', 'Motor', '\\bmotor\\b|moteur|\\bfla\\b[^\\n]*\\brpm\\b|\\brpm\\b', 'Drives equipment. Use the nameplate for replacement, connection and protection.', ['motor']], ['panel', 'Panel or load centre', 'panelboard|load cent(?:er|re)|\\bpanel\\b', 'Distributes a supply through breakers.', ['torque']],
  ['dimmer', 'Dimmer or switch', 'dimmer|gradateur|\\bswitch\\b|interrupteur|occupancy|vacancy', 'Controls a load. Check it is made for the lamp or motor type and current.', ['box']], ['light', 'Luminaire', 'luminaire|\\bled\\b|lumens?\\b|troffer|downlight|high ?bay|ballast', 'Lighting. Check the location marking, voltage and control type.', ['box']],
  ['splice', 'Wire connector', 'wire connector|marrette|wire-?nut|twist-?on|lever.?nut|splic', 'Joins wires inside a box. Use only the wire combinations on its label.', ['wire', 'box']], ['lug', 'Lug or terminal', '\\blugs?\\b|cosse|ring terminal|fork terminal|compression connector', 'Ends a conductor on a stud, bus or device. Match the wire metal and size, the hole and the crimping die.', ['torque']],
  ['ground', 'Grounding part', 'ground(?:ing)? (?:rod|clamp|bar|plate|bushing)|bonding (?:jumper|bushing)', 'Connects or bonds to ground.', ['ground']], ['box', 'Box or enclosure', '\\boctagon|(?:device|outlet|junction|pull|utility|square|switch|gang) ?box|\\bbox\\b.*(?:cu\\.? ?in|gang|deep)|enclosure|boite', 'Holds wiring, devices and splices.', ['box']],
  ['fitting', 'Conduit or cable fitting', 'coupling|connector|locknut|bushing|conduit body|\\b(?:lb|ll|lr)\\b fitting|elbow|strap|clamp|gland|condulet|set ?screw (?:conn|coup)', 'Joins, ends or supports conduit or cable. It must be marked for the conduit or cable type and trade size.', ['fill']], ['conduit', 'Conduit', '\\bemt\\b|\\bpvc\\b|rigid|conduit|\\bent\\b|liquid-?tight|flex', 'Protects and carries wiring.', ['fill']],
  ['strut', 'Strut or channel', 'strut|channel', 'Frame for supporting equipment, conduit and tray.', ['strut']], ['tray', 'Cable tray', 'cable tray|ladder tray|basket tray', 'Supports cables along a run.', ['tray']], ['tool', 'Tool or meter', 'multimeter|clamp meter|tester|drill|crimper|pliers|bender', 'Tool. Check its measurement category or ratings before use.', []]
].map(([id, name, words, use, tools]) => ({ id, name, re: new RegExp(words, 'i'), use, tools }));

/* ---------- Cable legends ---------- */
/** Type letters printed on the jacket. Longest first, so ACWU90 is not read as AC90. Descriptions are of the construction, not permission to use it anywhere. */
const CABLES = [
  ['TECK ?90', 'TECK90', 'Armoured cable with a bonding wire, inner jacket, interlocking armour and outer jacket', 'Feeders, motors and industrial wiring'], ['ACWU ?90', 'ACWU90', 'Armoured cable with an outer jacket', 'Armoured wiring where a jacket is needed'], ['ACG ?90', 'ACG90', 'Armoured cable with a bonding wire', 'Armoured branch wiring'], ['AC ?90|\\bBX\\b', 'AC90', 'Armoured cable (BX), no outer jacket', 'Branch wiring in dry places'],
  ['NMD ?90', 'NMD90', 'Non-metallic sheathed cable for dry places', 'House and light-frame branch wiring'], ['NMWU', 'NMWU', 'Non-metallic sheathed cable for wet places and burial', 'Buried branch wiring'], ['NMW ?\\d*', 'NMW', 'Non-metallic sheathed cable for wet places', 'Branch wiring in damp or wet places'],
  ['RWU ?90', 'RWU90', 'Single conductor for wet places and burial', 'Underground and in conduit'], ['RWA ?90', 'RWA90', 'Single conductor with armour', 'Armoured single-conductor feeders'], ['RW ?90', 'RW90', 'Single conductor, thermoset insulation, for wet or dry places', 'Pulling into conduit'], ['RA ?90', 'RA90', 'Single conductor or cable with aluminum sheath', 'Feeders'],
  ['T ?90|TWN ?75', 'T90 Nylon / TWN75', 'Single conductor with a thin nylon jacket', 'Pulling into conduit'], ['TW ?U ?75|TWU', 'TWU', 'Single conductor for wet places and burial', 'Underground and in conduit'], ['TW ?75|\\bTW\\b', 'TW', 'Single conductor, thermoplastic insulation', 'Pulling into conduit'], ['TEW', 'TEW', 'Equipment wire', 'Wiring inside panels and equipment'],
  ['USE[IB] ?\\d*', 'USEI/USEB', 'Underground service cable', 'Underground service wiring'], ['ACIC', 'ACIC', 'Armoured control and instrument cable', 'Control and signal wiring'], ['\\bCIC\\b', 'CIC', 'Control and instrument cable', 'Control and signal wiring'], ['FAS ?\\d*', 'FAS', 'Fire alarm cable', 'Fire alarm circuits'], ['LVT|ELC', 'LVT/ELC', 'Low-voltage or extra-low-voltage cable', 'Thermostats, bells and similar low-voltage control'],
  ['CM[PRGXH]|\\bCM\\b', 'CM family', 'Communication cable', 'Data and telephone'], ['S[JO]*T?O{0,2}W', 'Flexible cord', 'Flexible cord', 'Cords and drop cables, not permanent building wiring'], ['XHHW(?:-2)?', 'XHHW', 'Single conductor, thermoset insulation (US type)', 'Pulling into conduit'], ['TH[HW]*N(?:-2)?(?:/THWN(?:-2)?)?', 'THHN/THWN', 'Single conductor with nylon jacket (US type)', 'Pulling into conduit'], ['MC(?=\\W|$)', 'MC', 'Metal-clad cable (US type)', 'Armoured branch and feeder wiring'], ['UF-B|NM-B', 'NM-B / UF-B', 'Non-metallic cable (US type)', 'House wiring']
].map(([re, id, what, use]) => ({ re: new RegExp('(?:^|[^A-Z0-9])(?:' + re + ')(?![A-Z0-9])', 'i'), id, what, use }));
const FLAME = { FT1: 'basic flame test', FT4: 'vertical tray flame test', FT6: 'plenum flame and smoke test' };
function cable(t) {
  const type = CABLES.find(c => c.re.test(t)); if (!type) return null; const facts = [['Cable type', type.id]], find = re => re.exec(t);
  const pair = find(/(?:^|[^\d/.-])(1[0-8]|[1-8])\s*[/-]\s*([2-9]|[1-3]\d)(?=\s*(?:C\b|CU|AL|ACM|AWG|W|G|NMD|NMW|AC|BX|TECK|\s|$|,))/i), aught = find(/(?:^|[^\d/])([1-4]\/0)(?!\d)/), kcmil = find(/(\d{3,4})\s*(?:KC?MIL|MCM)/i), size = find(/#\s*(1[0-8]|[1-8])\b(?!\/)/) || find(/(?:^|[^\d/.])(1[0-8]|[1-8])\s*AWG/i), cores = find(/(?:^|[^\d/])(\d{1,2})\s*(?:\/?\s*C(?:ON)?D(?:UCTORS?)?\b|\/\s*C\b|C(?=[\s#x\d,]|$))/i);
  const wire = kcmil ? kcmil[1] + ' kcmil' : aught ? aught[1] + ' AWG' : pair ? pair[1] + ' AWG' : size ? size[1] + ' AWG' : null, n = !kcmil && !aught && pair ? Number(pair[2]) : cores ? Number(cores[1]) : null;
  if (wire) facts.push(['Wire size', wire]); if (n) facts.push(['Conductors', String(n)]);
  const al = /\b(?:AL|ACM|ALUM\w*|NUAL|STABILOY)\b/i.test(t), cu = /\b(?:CU|COPPER|CUIVRE)\b/i.test(t); if (al !== cu) facts.push(['Metal', al ? 'Aluminum' : 'Copper']);
  const v = find(/(?:^|[^\d.])(\d{2,5})\s*(?:V|VOLTS?)(?![A-Z])/i) || find(/(?:^|[^\d.])(\d{1,2}(?:\.\d)?)\s*KV(?!A)/i); if (v) facts.push(['Voltage', /kv/i.test(v[0]) ? v[1] + ' kV' : v[1] + ' V']);
  const temp = find(/(\d{2,3})\s*\u00b0\s*C(?![A-Z])/i); if (temp) facts.push(['Printed temperature', temp[1] + ' \u00b0C']);
  const cold = find(/-\s?(25|40|50)\s*(?:\u00b0\s*)?C(?![A-Z])/i); if (cold) facts.push(['Cold rating', '-' + cold[1] + ' \u00b0C']);
  for (const k of Object.keys(FLAME)) if (new RegExp('\\b' + k + '\\b', 'i').test(t)) facts.push(['Flame mark', k + ' (' + FLAME[k] + ')']);
  if (/SUN(?:LIGHT)?\s*RES|\bSR\b/i.test(t)) facts.push(['Sunlight', 'Marked sunlight resistant']); if (/\bHL\b/.test(t)) facts.push(['Hazardous locations', 'HL mark']); if (/\bAG ?14\b/i.test(t)) facts.push(['Acid gas', 'AG14 mark']);
  const long = find(/(?:LENGTH|LONGUEUR|QTY|LG)\D{0,6}(\d{2,5})\s*(M|MET(?:RE|ER)S?|FT|FEET)\b/i) || find(/(?:^|\s)(\d{2,5})\s*(M|METRES?|METERS?|FT|FEET)(?=\s|$|[),.])/); if (long) facts.push(['Length on label', long[1] + (/^m/i.test(long[2]) ? ' m' : ' ft')]);
  const tools = n > 1 && !/^(RW|T9|TW|XH|TH)/.test(type.id) ? ['circuit', 'fill'] : ['fill', 'circuit'];
  return { kind: 'cable', title: [n && wire ? wire.replace(' AWG', '') + '/' + n : wire, type.id, al !== cu ? (al ? 'aluminum' : 'copper') : ''].filter(Boolean).join(' '), what: type.what + '.', use: type.use + '. The code book and the maker\u2019s sheet decide where it may go.', facts, tools, missing: [...(wire ? [] : ['wire size']), ...(v ? [] : ['voltage'])] };
}

/* ---------- Screws, nuts, washers and anchors ---------- */
/** Unified threads: size, diameter (in), coarse and fine threads per inch, usual hex head across the flats (in). */
const INCH = [['#2', .086, 56, 64], ['#4', .112, 40, 48], ['#6', .138, 32, 40], ['#8', .164, 32, 36], ['#10', .19, 24, 32], ['#12', .216, 24, 28], ['1/4', .25, 20, 28, '7/16'], ['5/16', .3125, 18, 24, '1/2'], ['3/8', .375, 16, 24, '9/16'], ['7/16', .4375, 14, 20, '5/8'], ['1/2', .5, 13, 20, '3/4'], ['9/16', .5625, 12, 18, '13/16'], ['5/8', .625, 11, 18, '15/16'], ['3/4', .75, 10, 16, '1-1/8'], ['7/8', .875, 9, 14, '1-5/16'], ['1', 1, 8, 12, '1-1/2']].map(([name, d, unc, unf, hex]) => ({ name, d, unc, unf, hex }));
/** Metric: size, diameter (mm), coarse pitch, hex across the flats (ISO). */
const METRIC = [[2, .4, 4], [2.5, .45, 5], [3, .5, 5.5], [4, .7, 7], [5, .8, 8], [6, 1, 10], [8, 1.25, 13], [10, 1.5, 16], [12, 1.75, 18], [14, 2, 21], [16, 2, 24], [20, 2.5, 30], [24, 3, 36]].map(([d, p, hex]) => ({ name: 'M' + d, d, p, hex }));
const HEADS = [['none', 'No marks'], ['3', '3 lines'], ['6', '6 lines'], ['8.8', '8.8'], ['10.9', '10.9'], ['12.9', '12.9'], ['307', '307A'], ['A325', 'A325'], ['A490', 'A490'], ['A2', 'A2 or F593 (304)'], ['A4', 'A4 or F593 (316)']];
const GRADE = { none: 'No grade marked. Treat it as low strength', 3: 'SAE Grade 5', 6: 'SAE Grade 8', 8.8: 'Metric class 8.8', 10.9: 'Metric class 10.9', 12.9: 'Metric class 12.9', 307: 'ASTM A307 Grade A, low-carbon steel', A325: 'ASTM A325 structural bolt', A490: 'ASTM A490 structural bolt', A2: 'Stainless, 304 family', A4: 'Stainless, 316 family' };
/** id, name, words that name it, use, how it is measured: thread, wood (gauge and length), hole or flats. */
const HARDWARE = [
  ['strut-nut', 'Strut (spring) nut', '(?:strut|channel|spring|cone) ?nut', 'Threaded nut that locks into strut channel.', 'thread', ['strut']], ['coupling-nut', 'Rod coupling nut', 'rod coupl\\w*|coupling nut', 'Joins two pieces of threaded rod.', 'thread', ['strut']], ['rod', 'Threaded rod', 'threaded rod|all-?thread|tige filet', 'Hangs strut, tray, conduit and equipment. The rod, anchor and attachment each need the load rating.', 'thread', ['strut']],
  ['lock-washer', 'Lock washer', '(?:lock|spring|split|star|tooth|internal|external|belleville)[ -]*(?:lock)?[ -]*washer', 'Helps keep a joint tight. Toothed ones also bite through paint.', 'hole', []], ['fender-washer', 'Fender washer', 'fender', 'Wide washer that spreads the load on thin or soft material.', 'hole', []], ['washer', 'Flat washer', 'washers?|rondelle', 'Spreads the load under a head or nut.', 'hole', []],
  ['lock-nut', 'Nylon insert lock nut', 'nylock|nylon insert|(?:stop|lock) ?nut', 'Nut that resists shaking loose.', 'flats', []], ['nut', 'Hex nut', '\\b(?:hex|kep|flange|wing|acorn)? ?nuts?\\b|\\becrou', 'Fits a bolt or stud with the same thread. Match its grade to the bolt.', 'flats', []],
  ['wedge', 'Wedge anchor', 'wedge|kwik ?bolt|stud anchor', 'Expansion anchor for solid concrete. Hole size, depth, edge distance and torque come from the maker.', 'thread', ['strut']], ['drop-in', 'Drop-in anchor', 'drop-?in', 'Internally threaded anchor set flush in solid concrete, often for hanging rod.', 'thread', ['strut']], ['sleeve', 'Sleeve anchor', 'sleeve', 'Expansion anchor for concrete, block or brick, as its label allows.', 'thread', []], ['concrete-screw', 'Concrete screw', 'tapcon|concrete screw|masonry screw|titen', 'Screws into a drilled hole in concrete, block or brick. Use the bit size on its label.', 'wood', []], ['toggle', 'Toggle bolt', 'toggle', 'Holds in a hollow wall or ceiling.', 'thread', []], ['plug', 'Plastic wall anchor', 'wall (?:anchor|plug)|plastic anchor|drywall anchor', 'Light loads in drywall or masonry.', 'wood', []],
  ['tek', 'Self-drilling screw', 'self-?drill\\w*|\\btek\\w*', 'Drills and fastens into sheet metal or steel framing.', 'wood', []], ['lag', 'Lag screw', '\\blag\\b|tire-?fond', 'Heavy screw into wood framing. Needs a pilot hole.', 'wood', []], ['sheet', 'Sheet metal screw', 'sheet ?metal screw|self-?tapping', 'Fastens into sheet metal through a pilot hole.', 'wood', []], ['wood', 'Wood screw', 'wood ?screw|deck screw|construction screw|drywall screw|vis a bois', 'Fastens into wood.', 'wood', []],
  ['set', 'Set screw', 'set ?screw|grub', 'Headless screw that holds a part by its tip.', 'thread', []], ['carriage', 'Carriage bolt', 'carriage', 'Round head with a square neck that stops it turning in wood or a square hole.', 'thread', []], ['u-bolt', 'U-bolt', 'u-?bolt', 'Clamps pipe or conduit to a support.', 'thread', []], ['bond-screw', 'Green bonding screw', '(?:green|ground(?:ing)?|bond(?:ing)?) screw', 'Fastens the bonding wire to a metal box. It must be made for that use and fit the tapped hole.', 'thread', ['ground']],
  ['bolt', 'Hex bolt or cap screw', 'hex (?:head )?(?:cap )?(?:bolt|screw)|cap screw|\\bbolts?\\b|boulon|\\bhhcs\\b', 'General bolting. Match the nut and washer to its grade.', 'thread', []], ['machine', 'Machine screw', 'machine screw|\\bscrews?\\b|\\bvis\\b', 'Threads into a tapped hole or a nut.', 'thread', []]
].map(([id, name, words, use, measure, tools]) => ({ id, name, re: new RegExp(words, 'i'), use, measure, tools }));
const DRIVES = { robertson: 'Robertson (square)', square: 'Robertson (square)', phillips: 'Phillips', slotted: 'Slotted', torx: 'Torx (star)', hex: 'Hex' };
const FINISH = [[/hot.?dip|\bhdg\b|galv/i, 'Galvanized'], [/stainless|inox|18-8|\b304\b|\b316\b/i, 'Stainless'], [/zinc|\bzp\b/i, 'Zinc plated'], [/black oxide/i, 'Black oxide'], [/brass|laiton/i, 'Brass'], [/silicon bronze/i, 'Silicon bronze'], [/nylon/i, 'Nylon']];
/** Usual electrical jobs of the small sizes. */
const JOB = { '6-32': 'Usual size for screws that hold receptacles, switches and their plates.', '8-32': 'Usual size for screws on octagon and square box covers and light fittings.', '10-32': 'Usual size for the green bonding screw in a metal box.', '1/4-20': 'Common on cable tray, small strut fittings and equipment covers.', '3/8-16': 'Common for threaded rod, strut nuts and hangers.', '1/2-13': 'Common for strut, heavier rod and equipment anchors.' };
/** "1-1/4", "1 1/4", "3/8", ".25" or "12.5" as a number, or null. */
function inches(s) { const t = clean(s).replace(/["']|in(ch(es)?)?$/gi, '').trim(); let m; if ((m = /^(\d+)[\s-]+(\d+)\/(\d+)$/.exec(t)) && +m[3]) return +m[1] + m[2] / m[3]; if ((m = /^(\d+)\/(\d+)$/.exec(t)) && +m[2]) return m[1] / m[2]; return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null; }
const near = (list, v, slack) => { const b = list.map(x => ({ x, off: Math.abs(x.d - v) })).sort((a, c) => a.off - c.off)[0]; return b.off <= slack(b.x) ? b.x : null; };
const wood = d => Math.round((d - .06) / .013);
/** A fraction to the nearest 1/16, for lengths and holes. */
const frac = v => { const n = Math.round(v * 16), w = Math.floor(n / 16); let a = n % 16, b = 16; while (a && a % 2 === 0) { a /= 2; b /= 2; } return a ? (w ? w + '-' : '') + a + '/' + b : String(w); };
function threadFacts(size, tpi, metric) {
  if (metric) return [['Thread', `${size.name} x ${round(tpi)} (${Math.abs(tpi - size.p) < .01 ? 'coarse' : 'fine'})`], ['Outside diameter', round(size.d) + ' mm'], ['Drill for tapping', 'about ' + round(size.d - tpi, 1) + ' mm'], ...(size.hex ? [['Usual wrench', size.hex + ' mm']] : [])];
  return [['Thread', `${size.name.replace('#', '#')}-${tpi} ${tpi === size.unc ? 'UNC (coarse)' : tpi === size.unf ? 'UNF (fine)' : '(not a standard pair)'}`], ['Outside diameter', `${round(size.d)} in (${round(size.d * 25.4, 1)} mm)`], ['Drill for tapping', `about ${round(size.d - 1 / tpi)} in (${round((size.d - 1 / tpi) * 25.4, 1)} mm)`], ...(size.hex ? [['Usual wrench', size.hex + ' in']] : [])];
}
/** From measurements: { type, units, d, pitch, length, mark, drive }. d is the thread, gauge, hole or flats, as that type needs. */
function measured(q) {
  const h = HARDWARE.find(x => x.id === q.type); if (!h) throw Error('Choose what it is.'); const mm = q.units === 'mm', d = inches(q.d), facts = [], notes = []; let name = h.name, code = '';
  if (d === null || d <= 0) throw Error({ hole: 'Enter the size of the hole.', flats: 'Enter the width across the flats.' }[h.measure] || 'Enter the outside diameter of the thread.'); if (d > (mm ? 80 : 3)) throw Error(mm ? 'That is larger than this covers. Check the size is in millimetres.' : 'That is larger than this covers. Check the size is in inches.');
  if (h.measure === 'hole') {
    const fit = [...(mm ? METRIC : INCH)].reverse().find(x => x.d <= d - (mm ? .15 : .01)); if (!fit) throw Error('That hole is too small for a listed bolt.'); facts.push(['Hole', mm ? round(d) + ' mm' : frac(d) + ' in'], ['Fits bolts up to', fit.name + (mm ? '' : fit.name[0] === '#' ? '' : ' in')]); code = fit.name; const od = inches(q.od ?? ''); if (od) { if (od <= d) throw Error('The outside must be larger than the hole.'); facts.push(['Outside', mm ? round(od) + ' mm' : frac(od) + ' in']); }
  } else if (h.measure === 'flats') {
    const list = mm ? METRIC.map(x => ({ ...x, d: x.hex, of: x })) : INCH.filter(x => x.hex).map(x => ({ ...x, d: inches(x.hex), of: x })), fit = near(list, d, () => mm ? .4 : .02); facts.push(['Across the flats', mm ? round(d) + ' mm' : frac(d) + ' in']); if (fit) { facts.push(['Likely bolt size', fit.name + (mm ? '' : ' in')]); code = fit.name; } notes.push(fit ? 'Heavy and older nuts use other widths. Try it on a known bolt to confirm the thread.' : 'No standard nut has that width. Try it on a known bolt.');
  } else {
    const pitch = inches(q.pitch ?? ''), slack = x => Math.max(mm ? .25 : .006, x.d * .04), size = near(mm ? METRIC : INCH, d, slack); const long = inches(q.length ?? '');
    if (h.measure === 'wood') { if (mm) { facts.push(['Diameter', round(d) + ' mm']); code = round(d) + ' mm'; } else { const g = wood(d); if (g >= 2 && g <= 14 && Math.abs(.06 + .013 * g - d) < .0066 && ![.1875, .25].includes(d)) { code = '#' + g; facts.push(['Gauge', code]); } else { code = frac(d); facts.push(['Diameter', code + ' in']); } } }
    else {
      if (!size) throw Error('No standard thread has that diameter. Measure across the outside of the thread again, and check inches or millimetres.'); let tpi = pitch;
      if (!tpi) { facts.push(['Nearest size', size.name + (mm || size.name[0] === '#' ? '' : ' in')], ['Threads to look for', mm ? size.p + ' mm coarse' : `${size.unc} per inch coarse, ${size.unf} fine`]); code = size.name; notes.push('Count the threads to tell coarse from fine.'); }
      else { if (mm && tpi > 6 || !mm && (tpi < 4 || tpi > 80)) throw Error(mm ? 'Thread pitch is the distance between threads, such as 1.25 mm.' : 'Count the threads in one inch, such as 20.'); if (!mm) { const t = [size.unc, size.unf].find(x => Math.abs(x - tpi) <= .6); if (t) tpi = t; else notes.push(`${size.name}-${round(tpi)} is not a standard pair. Count again, or check for a metric thread.`); } facts.push(...threadFacts(size, tpi, mm)); code = mm ? `${size.name}x${round(tpi)}` : `${size.name}-${round(tpi)}`; }
    }
    if (long) { facts.push(['Length', mm ? round(long) + ' mm' : frac(long) + ' in']); code += ' x ' + (mm ? round(long) : frac(long)); }
  }
  if (q.mark && GRADE[q.mark] && ['bolt', 'machine', 'set', 'carriage'].includes(h.id)) facts.push(['Head marks', GRADE[q.mark]]); if (q.drive && DRIVES[q.drive] && !['hole', 'flats'].includes(h.measure)) { facts.push(['Drive', DRIVES[q.drive]]); }
  const job = JOB[code.replace('#', '').split(' x ')[0]]; if (job && h.measure === 'thread') notes.push(job);
  return { kind: 'fastener', title: [code + (h.measure !== 'thread' && !mm && /^\d/.test(code) && !/ x /.test(code) ? ' in' : ''), name].filter(Boolean).join(' '), what: '', use: h.use, facts, tools: h.tools, missing: [], notes };
}
function fastener(t) {
  const h = HARDWARE.find(x => x.re.test(t)); let m = /(?:^|[^\d/.])#?\s*(\d{1,2}|\d\/\d{1,2}|\d{1,2}\/\d{1,2})\s*(?:"|in\.?)?\s*-\s*(\d{1,2})(?!\d|\/|["\w]*-)(?:\s*UN[CF])?(?:\s*(?:x|by)\s*(\d+(?:[\s-]\d+\/\d+)?(?:\/\d+)?|\.\d+))?/i.exec(t), size = m && INCH.find(x => x.name.replace('#', '') === m[1] && (x.unc === +m[2] || x.unf === +m[2]));
  const metric = /\bM(\d{1,2}(?:\.5)?)\s*(?:[x-]\s*(\d(?:\.\d{1,2})?)(?!\d))?(?:\s*x\s*(\d{1,3}))?(?![\d.]|\w)/i.exec(t), ms = metric && METRIC.find(x => x.d === +metric[1]), gauge = /#\s*(\d{1,2})\s*x\s*(\d+(?:[\s-]\d+\/\d+)?(?:\/\d+)?)/i.exec(t), plain = /(?:^|[^\d/-])(\d\/\d{1,2})\s*(?:"|in\.?)?(?:\s*x\s*(\d+(?:[\s-]\d+\/\d+)?(?:\/\d+)?))?/i.exec(t);
  if (!h && !size && !(ms && metric[2])) return null; const facts = [], notes = []; let code = '';
  const kind = h || HARDWARE.find(x => x.id === (size?.d >= .25 || ms ? 'bolt' : 'machine'));
  if (size) { facts.push(...threadFacts(size, +m[2])); code = `${size.name}-${m[2]}`; if (m[3]) { facts.push(['Length', m[3].replace(' ', '-') + ' in']); code += ' x ' + m[3].replace(' ', '-'); } const j = JOB[size.name.replace('#', '') + '-' + m[2]]; if (j) notes.push(j); }
  else if (ms) { let pitch = metric[2] ? +metric[2] : null, long = metric[3]; if (pitch && pitch > 6) { long = metric[2]; pitch = null; } facts.push(...(pitch ? threadFacts(ms, pitch, true) : [['Size', ms.name], ['Coarse thread would be', ms.p + ' mm']])); code = ms.name + (pitch ? 'x' + pitch : ''); const l = /\bM\d{1,2}(?:\.5)?\s*(?:[x-]\s*\d\.\d{1,2}\s*)?x\s*(\d{2,3})\b/i.exec(t)?.[1] || long; if (l) { facts.push(['Length', l + ' mm']); code += ' x ' + l; } }
  else if (gauge) { facts.push(['Gauge', '#' + gauge[1]], ['Length', gauge[2].replace(' ', '-') + ' in']); code = `#${gauge[1]} x ${gauge[2].replace(' ', '-')}`; } else if (plain && inches(plain[1]) <= 1) { facts.push(['Size', plain[1] + ' in']); code = plain[1] + (plain[2] ? ' x ' + plain[2].replace(' ', '-') : ' in'); if (plain[2]) facts.push(['Length', plain[2].replace(' ', '-') + ' in']); }
  const g = /\b(?:GR(?:ADE)?\.?)\s*([258])\b/i.exec(t) || /\b(?:class|cl\.?)?\s*(8\.8|10\.9|12\.9)\b/i.exec(t) || /\b(A325|A490|A307)\b/i.exec(t); if (g) facts.push(['Grade on label', /^\d$/.test(g[1]) ? 'SAE Grade ' + g[1] : /\./.test(g[1]) ? 'Class ' + g[1] : g[1].toUpperCase()]);
  const drive = Object.keys(DRIVES).find(k => k !== 'hex' && new RegExp('\\b' + k + '\\b', 'i').test(t)); if (drive) facts.push(['Drive', DRIVES[drive]]); const fin = FINISH.find(f => f[0].test(t)); if (fin) facts.push(['Finish or metal', fin[1]]); const count = /(?:QTY|PKG|PACK|BOX|BTE)\s*(?:OF|DE)?\s*:?\s*(\d{1,5})\b/i.exec(t) || /\b(\d{1,5})\s*(?:PCS|PIECES|\/BOX|PER BOX)\b/i.exec(t); if (count) facts.push(['Count', count[1]]);
  return { kind: 'fastener', title: [code, kind.name].filter(Boolean).join(' '), what: '', use: kind.use, facts, tools: kind.tools, missing: code ? [] : ['size'], notes };
}

/* ---------- Labels ---------- */
const NOT_PART = /^(?:\d+(?:\.\d+)?(?:V|VAC|VDC|A|AMPS?|W|KW|HP|KVA|KA|KAIC|HZ|MM|CM|M|FT|IN|LBS?|KG|K|LM|C|F|AWG|KCMIL|MCM|PH|P|RPM|PCS)|\d+\/\d+V?|IP\d\d|TYPE\d+\w?|NEMA\w*|FT[146]|C22\.?2?|UL\d+|CSA\w*|AG14|E\d{5,6}|LR\d+|\d{1,2}-\d{2}[RP]|L\d{1,2}-\d{2}[RP]|M\d{1,2}(?:[X-].*)?|\d{4}-\d\d-\d\d|\d{1,2}-\d{1,2}|1PH|3PH|60HZ|ISO\d+|A325|A490|A307|F593\w?|GR\d|RK[15]|\d+X\d+(?:X\d+)?|\d+(?:\/\d+)?-\d+X.*)$/i;
const LABELLED = /(?:CAT(?:ALOG(?:UE)?)?\.?\s*(?:NO|NUM(?:BER)?|N[O\u00b0]|#)?|PART\s*(?:NO|NUM(?:BER)?|#)|P\/N|\bPN|MODEL(?:E)?\s*(?:NO|#)?|MPN|ITEM\s*(?:NO|#)?|\bREF|STYLE\s*(?:NO|#)?|NO\.?\s*DE\s*CAT)\s*[.:#]*\s*([A-Z0-9][A-Z0-9./+-]{2,28})/gi;
const HIDDEN = /(?:S\/N|SERIAL(?:\s*(?:NO|#))?|\bSER\.?|LOT(?:\s*(?:NO|#))?|BATCH|\bP\.?O\.?\s*(?:NO|#|:)|ORDER(?:\s*(?:NO|#))?|DATE(?:\s*CODE)?|SHIP\s*TO|SOLD\s*TO|CUSTOMER|TRACKING|TEL|PHONE|JOB\s*(?:NO|#|:))\s*[.:#]*\s*[^\n]*/gi;
/** Part numbers found, best first: [{ value, from }]. Serial, order and date lines are left out. */
function partNumbers(text, codes = []) {
  const t = clean(text).replace(HIDDEN, ' '), out = [], add = (value, from) => { const v = value.trim().replace(/[.,;:]+$/, '').toUpperCase(); if (v.length > 2 && /\d/.test(v) && !NOT_PART.test(v) && !out.some(o => o.value === v)) out.push({ value: v, from }); };
  for (const c of codes) if (c.part) add(c.part, 'barcode'); for (const m of t.matchAll(LABELLED)) add(m[1], 'label'); out.sort((a, b) => (a.from === 'label' ? 0 : 1) - (b.from === 'label' ? 0 : 1));
  for (const w of t.split(/[\s,;()|]+/)) if (/^(?=.*[A-Z])(?=.*\d)[A-Z0-9][A-Z0-9./+-]{3,22}$/i.test(w) && !CABLES.some(c => c.re.test(' ' + w + ' ')) && !/^https?|www\./i.test(w)) add(w, 'words'); else if (/^\d{2,5}-\d{3}$/.test(w)) add(w, 'words'); return out.slice(0, 8);
}
function ratings(t) {
  const out = [], one = (name, re, f) => { const m = re.exec(t); if (m) out.push([name, f(m)]); };
  one('Voltage', /(?:^|[^\d./])(\d{2,3}(?:\s*[/-]\s*\d{2,3}){0,3})\s*(?:V|VAC|VDC|VOLTS?)(?![A-Z])/i, m => m[1].replace(/\s/g, '') + ' V'); one('Current', /(?:^|[^\d./])(\d{1,4}(?:\.\d+)?)\s*(?:A|AMPS?|AMPERES?)(?![A-Z0-9])/i, m => m[1] + ' A'); one('Interrupting rating', /(\d{1,3})\s*KA(?:IC)?\b/i, m => m[1] + ' kA'); one('Poles', /\b([1-4])\s*-?\s*(?:P|POLES?)\b/i, m => m[1]); one('Phase', /\b([13])\s*(?:PH(?:ASE)?|\u00d8)\b/i, m => m[1]);
  one('Horsepower', /(\d+(?:\.\d+)?|\d\/\d)\s*HP\b/i, m => m[1] + ' HP'); one('Power', /(?:^|[^\d.])(\d+(?:\.\d+)?)\s*(KW|W|WATTS?)\b/i, m => m[1] + (/^k/i.test(m[2]) ? ' kW' : ' W')); one('Rating', /(\d+(?:\.\d+)?)\s*KVA\b/i, m => m[1] + ' kVA'); one('Speed', /(\d{3,4})\s*RPM\b/i, m => m[1] + ' rpm'); one('Frequency', /\b(50\/60|50|60)\s*HZ\b/i, m => m[1] + ' Hz');
  one('Enclosure type', /\b(?:NEMA|TYPE|ENCL(?:OSURE)?)\s*(?:TYPE)?\s*(1[23]?|2|3R|3S|3|4X|4|5|6P|6)\b/i, m => 'Type ' + m[1].toUpperCase()); one('Ingress rating', /\bIP\s?(\d\d)\b/i, m => 'IP' + m[1]); one('Receptacle shape', /\b(L?\d{1,2}-\d{2}[RP])\b/i, m => m[1].toUpperCase()); one('Volume', /(\d{1,3}(?:\.\d+)?)\s*(?:CU\.?\s*IN|IN\u00b3)/i, m => m[1] + ' cu in'); return out;
}
const MARKS = [[/\bCSA\b|C22\.2/i, 'CSA'], [/\bC?UL(?:US)?\b/, 'UL'], [/\bC?ETL(?:US)?\b|INTERTEK/i, 'ETL (Intertek)']];

/** Everything known about one part. text is what was read, codes are { text, format }. */
function identify({ text = '', codes = [] } = {}) {
  const t = clean(text), read = codes.map(readCode).filter(c => c.raw), first = k => read.map(c => c[k]).find(Boolean) || '', maker = makerOf(t), parts = partNumbers(t, read), open = t.replace(HIDDEN, ' ');
  const kind = KINDS.find(k => k.re.test(open)), wire = cable(open), screw = fastener(open), partFirst = kind && ['fitting', 'splice', 'lug', 'box', 'breaker', 'receptacle', 'gfci', 'fuse', 'ground', 'disconnect', 'panel', 'tool'].includes(kind.id);
  const named = HARDWARE.some(h => h.re.test(open)); let r;
  if (screw && named && !(kind && ['breaker', 'receptacle', 'gfci', 'fuse', 'lug', 'box', 'splice'].includes(kind.id)) && !(kind?.id === 'fitting' && /set ?screw (?:conn|coup)|locknut/i.test(open))) r = screw; else if (wire && !partFirst) r = wire;
  else if (kind) r = { kind: kind.id, title: kind.name, what: '', use: kind.use, facts: ratings(open), tools: kind.tools, missing: [] }; else if (screw) r = screw; else r = { kind: 'unknown', title: '', what: '', use: '', facts: t ? ratings(open) : [], tools: [], missing: [] };
  const gtin = first('gtin'), marks = MARKS.filter(m => m[0].test(t)).map(m => m[1]), facts = [...r.facts]; for (const c of read) for (const f of c.facts) if (!facts.some(g => g[0] === f[0])) facts.push(f); if (marks.length) facts.push(['Mark read on label', marks.join(', ')]);
  return { ...r, notes: r.notes || [], facts, maker: maker?.name || '', parts, gtin, url: first('url'), codes: read, badCode: read.some(c => c.bad), known: !!(t || read.length) };
}

/* ---------- Looking it up ---------- */
const siteOf = name => { const n = clean(name).toLowerCase(); return n ? (MAKERS.find(m => m.name.toLowerCase() === n) || MAKERS.find(m => m.re.test(n)))?.site || '' : ''; };
const href = 'https://www.google.com/search?q=', google = q => href + encodeURIComponent(q);
/** Searches for this exact part. They open only when pressed, and carry only the maker, part number, name and product number. */
function links({ maker = '', part = '', title = '', gtin = '' }) {
  const m = clean(maker).slice(0, 60), p = clean(part).slice(0, 40), what = clean(title).slice(0, 80), site = siteOf(m), exact = p ? '"' + p.replace(/"/g, '') + '"' : '', brand = m.replace(/\s*\(.*\)/, ''), out = [];
  const about = [brand, exact || what].filter(Boolean).join(' '); if (p && site) out.push(['maker', 'Maker\u2019s page', google(exact + ' site:' + site)]);
  if (p || what) out.push(['manual', p ? 'Manual or data sheet' : 'Data sheets like this', google(about + ' (manual OR datasheet OR "instruction sheet" OR "spec sheet") filetype:pdf')], ['web', 'Search the web', google([about, p ? what : ''].filter(Boolean).join(' '))]); if (gtin) out.push(['code', 'Search the barcode number', google('"' + gtin + '"')]); return out.map(([id, name, href]) => ({ id, name, href }));
}
/** The question for ChatGPT. Serial, lot and order numbers are never in it. */
function question({ maker = '', part = '', title = '', gtin = '', facts = [] }) {
  const rows = [['Maker', maker], ['Part number', part], ['Looks like', title], ['Barcode number', gtin], ...facts.filter(f => !f[2]).map(f => [f[0], f[1]])].filter(r => clean(r[1])); if (!rows.length) return '';
  return 'Identify this electrical or hardware part for an electrician in Canada.\n\n' + rows.map(([k, v]) => k + ': ' + clean(v)).join('\n') + '\n\nThis was read from a label, so a character may be wrong. Search the web and give:\n1. The exact part: maker, part number and description. If more than one fits, list them and say what to check.\n2. What the maker says it is made for, and any limits.\n3. Its main ratings and approvals (CSA, cUL).\n4. Links to the maker\u2019s page and to the manual or data sheet.\nGive the source for each answer. If you cannot find it, say so. Do not guess a rating or part number.';
}
const api = { clean, checkDigit, isGtin, gs1, readCode, MAKERS, makerOf, siteOf, KINDS, CABLES, cable, HARDWARE, HEADS, DRIVES, INCH, METRIC, inches, frac, measured, fastener, partNumbers, ratings, identify, links, question, TOOL };
if (typeof module === 'object' && module.exports) module.exports = api; root.EWBPart = api;
})(typeof self !== 'undefined' ? self : globalThis);
