/*
 * AI Assist: turns ordinary words into proposed calculator inputs. No page code, no network, no arithmetic beyond unit conversion.
 * It only proposes values the person wrote. The calculator does the calculating, and nothing changes until the person says so.
 *
 * A field is { id, label, kind: 'number' | 'choice' | 'check', unit, value, options: [{ value, text }], min, max, group }.
 */
(function (root) {
'use strict';
/* Unit: [what it measures, size in that measure's base unit]. */
const UNITS = { va: ['S', .001], kva: ['S', 1], mva: ['S', 1000], w: ['P', .001], kw: ['P', 1], mw: ['P', 1000], hp: ['H', 1], v: ['V', 1], kv: ['V', 1000], a: ['A', 1], ka: ['A', 1000], ma: ['A', .001], m: ['L', 1], mm: ['L', .001], cm: ['L', .01], km: ['L', 1000], ft: ['L', .3048], in: ['L', .0254], '%': ['%', 1], '°c': ['T', 1], '°': ['D', 1], hz: ['F', 1], h: ['t', 1], kg: ['M', 1], lb: ['M', .45359237], 'ω': ['R', 1], kvar: ['Q', 1], m2: ['Z', 1], ft2: ['Z', .09290304] };
const SAME = { volt: 'v', volts: 'v', kilovolt: 'kv', kilovolts: 'kv', amp: 'a', amps: 'a', ampere: 'a', amperes: 'a', watt: 'w', watts: 'w', kilowatt: 'kw', kilowatts: 'kw', horsepower: 'hp', metre: 'm', metres: 'm', meter: 'm', meters: 'm', foot: 'ft', feet: 'ft', "'": 'ft', inch: 'in', inches: 'in', '"': 'in', millimetre: 'mm', millimetres: 'mm', millimeter: 'mm', millimeters: 'mm', percent: '%', degrees: '°', degree: '°', hertz: 'hz', hours: 'h', hour: 'h', lbs: 'lb', pounds: 'lb', ohm: 'ω', ohms: 'ω', 'm²': 'm2', 'ft²': 'ft2', 'sq ft': 'ft2', 'square feet': 'ft2', 'square metres': 'm2', '°c': '°c', c: '°c', kcmil: 'kcmil', mcm: 'kcmil', awg: 'awg' };
const NAMES = Object.keys({ ...UNITS, ...SAME }).filter(k => k !== 'c').sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
const unit = s => { const k = String(s || '').toLowerCase().trim(); return SAME[k] || (UNITS[k] ? k : ''); };

/* Words that mean the same thing on a job. The first is the one used for matching. */
const ALIKE = [['primary', 'supply', 'supplied', 'source', 'incoming', 'input'], ['secondary', 'output', 'feeding'], ['length', 'distance', 'run', 'away', 'long', 'oneway', 'oneway'], ['current', 'load', 'fla', 'flc', 'mca', 'amperage'], ['voltage', 'volt', 'system'], ['aluminum', 'aluminium', 'al'], ['copper', 'cu'], ['conductor', 'wire', 'feeder', 'cable'], ['conduit', 'raceway', 'pipe'], ['rating', 'size', 'kva'], ['temperature', 'temp', 'ambient'], ['breaker', 'ocpd', 'overcurrent'], ['rise', 'offset'], ['three', '3ph'], ['one', 'single', '1ph']];
const CANON = new Map(ALIKE.flatMap(g => g.map(w => [w, g[0]])));
const STOP = new Set('a an the of for to from in on at by with and or is are be it its my me i we have has need want please help set change make put use using into as that this per each number no not than then so do does can will would should enter value select choose optional required each'.split(' '));
const clean = s => String(s ?? '').toLowerCase().replace(/−/g, '-').replace(/[’‘]/g, "'").replace(/[“”″]/g, '"').replace(/\bone[- ]way\b/g, 'oneway').replace(/\b(?:three|3)[\s-]*(?:phase|ph|φ|ø)\b|\b3ø|\b3φ/g, ' 3ph ').replace(/\b(?:single|one|1)[\s-]*(?:phase|ph|φ|ø)\b|\b1ø|\b1φ/g, ' 1ph ');
const stem = w => { const s = w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w; return CANON.get(w) || CANON.get(s) || s; };
const words = s => [...new Set((clean(s).match(/[a-z][a-z0-9²]*|\d+ph/g) || []).filter(w => !STOP.has(w)).map(stem))];
/* What a field is called, when every word in the name is an ordinary one, such as "Value". */
const called = s => { const w = words(s); return w.length ? w : (clean(s).match(/[a-z]+/g) || []).filter(x => !/^(a|an|the|of|to|is|please)$/.test(x)); };
const raw = s => new Set((clean(s).match(/[a-z][a-z0-9]*|\d+ph/g) || []));
const number = s => Number(String(s).replace(/,/g, ''));
const round = n => Number(n.toPrecision(8));

/** The unit a field takes, from its own unit or its label. */
function fieldUnit(f) {
  if (f.unit) return unit(f.unit); const s = clean(f.label), inside = [...s.matchAll(/[([]([^)\]]*)[)\]]/g)].map(m => m[1]);
  for (const t of [...inside, ...s.split(/[,·:—–]/).slice(1)]) { const m = new RegExp('^\\s*(' + NAMES + ')(?![a-z])').exec(t); if (m && unit(m[1])) return unit(m[1]); }
  if (/\b(multiple|multiplier|factor|ratio)\b/.test(s)) return ''; const end = new RegExp('(?:^|\\s)(kva|mva|kvar|kw|hp|kv|v|a|mm|cm|km|ft|m|%|°c|hz)\\s*\\*?$').exec(s); if (end) return end[1];
  if (/\bvoltage\b|\bvolts\b/.test(s)) return 'v'; if (/\bhorsepower\b/.test(s)) return 'hp'; if (/\b(current|amps|amperes|ampacity|fla|flc|mca)\b/.test(s)) return 'a'; if (/\b(percent|percentage)\b/.test(s)) return '%'; if (/\bkva\b/.test(s)) return 'kva'; return '';
}
/** Numbers with units, and wire sizes, in the order written. */
function quantities(text) {
  const s = clean(text), out = [], re = new RegExp('(#\\s*)?(?<![\\w.])(?:(\\d+)[\\s-]+(?=\\d+/\\d+\\s*(?:-\\s*)?(?:in\\b|inch|")))?([+-]?(?:\\d[\\d,]*(?:\\.\\d+)?|\\.\\d+))(?:\\s*/\\s*(\\d+(?:\\.\\d+)?))?\\s*-?\\s*(' + NAMES + ')?(?![a-z0-9²])', 'g'); let m;
  while ((m = re.exec(s))) {
    if (!m[0]) { re.lastIndex++; continue; } const [whole, hash, lead, a, b, u] = m, k = unit(u) || (SAME[u] ?? ''), q = { at: m.index, end: m.index + whole.length, text: whole.trim(), unit: k, value: number(a) };
    if (hash || k === 'awg' || (b === '0' && /^[1-4]$/.test(a))) { q.wire = b === '0' ? a + '/0' : a; q.unit = 'awg'; } else if (k === 'kcmil') q.wire = a;
    else if (b && k === 'in') { q.value = (lead ? number(lead) : 0) + number(a) / number(b); q.trade = (lead ? lead + '-' : '') + a + '/' + b; } else if (b && k === 'v') { q.value = Math.max(number(a), number(b)); q.other = Math.min(number(a), number(b)); q.pair = a + '/' + b; } else if (b) { q.value = number(a); }
    out.push(q);
  }
  return out;
}
/** The words that belong to one number: its own part of the sentence, up to the numbers beside it. */
function near(s, list, i) {
  const q = list[i], start = i ? list[i - 1].end : 0, stop = list[i + 1]?.at ?? s.length, cut = /[,;.]|\band\b|\bfeeding\b|\bto\b|\bfrom\b/g; let before = s.slice(start, q.at), after = s.slice(q.end, stop), m, from = 0;
  while ((m = cut.exec(before))) from = /^[,;.]|^and/.test(m[0]) ? m.index + m[0].length : m.index; before = before.slice(from);
  const end = cut.lastIndex = 0, hit = cut.exec(after); if (hit) after = after.slice(end, hit.index); const said = raw(before + ' ' + after), list2 = words(before.replace(/\bfrom\b/, 'primary').replace(/\bto\b/, 'secondary') + ' ' + after); list2.said = said; return list2;
}
const convert = (value, from, to) => { const a = UNITS[from], b = UNITS[to]; return a && b && a[0] === b[0] ? round(value * a[1] / b[1]) : null; };
/** The option a number names: "600 V", "#10 AWG", "3/4 in". */
function optionFor(f, q) {
  if (q.wire) { const n = q.wire.replace('/', '\\/'), re = new RegExp('(?:^|[^\\d/])#?' + n + '(?![\\d/])(?=\\s*(?:awg|kcmil|mcm|$|\\s|·|,|\\())', 'i'); const hits = f.options.filter(o => re.test(clean(o.text)) && (q.unit !== 'kcmil' || !/awg/.test(clean(o.text)))); return hits.length === 1 && /wire|conductor|size|awg|bond/.test(clean(f.label) + clean(hits[0].text)) ? hits[0] : null; }
  if (q.pair) { const hit = f.options.filter(o => clean(o.text).includes(q.pair) || clean(o.text).includes(q.pair.split('/').reverse().join('/'))); if (hit.length === 1) return hit[0]; }
  if (q.trade) { const hit = f.options.filter(o => new RegExp('(?:^|[^\\d/-])' + q.trade + '\\s*(?:-\\s*)?(?:in|"|\\)|$)').test(clean(o.text))); if (hit.length === 1) return hit[0]; }
  const own = fieldUnit(f), hits = f.options.filter(o => quantities(o.text).slice(0, 1).some(x => { const u = UNITS[x.unit] ? x.unit : own; const c = q.unit && u ? convert(q.value, q.unit, u) : q.unit ? null : q.value; return c !== null && Math.abs(c - x.value) < 1e-6; })); return hits.length === 1 ? hits[0] : null;
}
const optionWords = f => { const all = f.options.map(o => words(o.text)), count = new Map(); for (const list of all) for (const w of list) count.set(w, (count.get(w) || 0) + 1); return all.map(list => list.filter(w => count.get(w) < f.options.length && !UNITS[w])); };
/* The label counts fully, more for the very same word, and the heading above it a little. */
const score = (f, near) => { const label = words(f.label), head = words(f.group || ''); return near.reduce((n, w) => n + (label.includes(w) ? 1 : head.includes(w) ? .3 : 0), 0) + (near.said ? [...raw(f.label)].filter(w => w.length > 2 && !STOP.has(w) && near.said.has(w)).length * .6 : 0); };
const plain = q => q.said ? q.said : q.pair ? q.pair + ' V' : q.wire ? (q.unit === 'kcmil' ? q.wire + ' kcmil' : '#' + q.wire) : (q.trade || q.value.toLocaleString('en-CA', { maximumFractionDigits: 6 })) + (q.unit ? (/^[%°]$/.test(q.unit) ? '' : ' ') + show(q.unit) : '');
/** The one field a phrase names, or the several it could mean. */
function named(fields, phrase) {
  const want = called(phrase); if (!want.length) return []; const list = fields.map(f => { const own = called(f.label), hit = want.filter(w => own.includes(w) || words(f.group || '').includes(w)).length; return { f, n: hit / want.length + hit / Math.max(own.length, 1) / 10, hit }; }).filter(x => x.hit).sort((a, b) => b.n - a.n);
  return list.filter(x => list[0].n - x.n < 1e-9 || (list[0].n < 1 && list[0].n - x.n < .02)).map(x => x.f);
}

/**
 * What a sentence says about these fields.
 * changes: [{ field, value, shown, from, note }], same: [changes the page already has], questions: [{ text, options: [change] }], unused: [text not placed].
 */
function understand(text, fields) {
  const s = clean(text), list = quantities(text), out = { changes: [], same: [], questions: [], unused: [] }, taken = new Set(), used = new Set();
  const limit = (f, v) => (f.min !== undefined && f.min !== null && v < f.min) || (f.max !== undefined && f.max !== null && v > f.max) ? `${f.label} takes ${f.min ?? 'any'} to ${f.max ?? 'any'}` : '';
  const change = (f, q, value) => { if (f.kind === 'choice') { const o = optionFor(f, q); return o && { field: f, value: o.value, shown: o.text, from: plain(q) }; } const to = fieldUnit(f); if (value === undefined && q.unit && !to) return null; const v = value ?? (q.unit && to ? convert(q.value, q.unit, to) : q.value); if (v === null || !Number.isFinite(v)) return null; return { field: f, value: String(v), shown: String(v) + (to ? ' ' + show(to) : '') + (value === undefined && q.unit && to && q.unit !== to ? ` (${plain(q)})` : ''), from: plain(q), note: limit(f, v) }; };
  const conflict = (f, values) => { taken.add(f.id); out.changes = out.changes.filter(c => c.field.id !== f.id); out.unused.push('Conflicting values for ' + f.label + ': ' + [...new Set(values)].join(' / ')); };
  const accept = (c, i) => { if (i !== undefined) used.add(i); if (taken.has(c.field.id)) { const prior = out.changes.find(x => x.field.id === c.field.id); if (prior && String(prior.value) !== String(c.value)) conflict(c.field,[prior.shown,c.shown]); return; } taken.add(c.field.id); out.changes.push(c); };
  const ask = (text, options) => { const o = options.filter(Boolean); if (o.length === 1) return accept(o[0]); if (o.length) out.questions.push({ text, options: o.slice(0, 6) }); };

  // Plain commands first: "change the load to 40 A", "voltage = 600", "increase the length by 10%", "double the load".
  const command = /\b(?:(change|set|make|increase|decrease|raise|lower|reduce|double|halve)\s+(?:the\s+)?)?([a-z][a-z0-9 ()/-]*?)?\s*(?:\b(to|by)\b|=|\bis\b)\s*(?=(#?\s*[+-]?\d|[+-]?\.\d))/g; let m;
  while ((m = command.exec(s))) {
    if (!m[1] && m[3]) continue; const at = m.index + m[0].length, i = list.findIndex(q => q.at >= at - 1 && q.at <= at + 1); if (i < 0 || used.has(i)) continue; const q = list[i], fit = f => f.kind !== 'check' && (f.kind === 'choice' ? !!optionFor(f, q) : q.unit === 'awg' ? false : !q.unit || convert(q.value, q.unit, fieldUnit(f)) !== null || (m[3] === 'by' && q.unit === '%'));
    const found = named(fields.filter(fit), m[2] || ''); if (!found.length) continue; const down = /decrease|lower|reduce/.test(m[1] || '');
    const made = found.map(f => { if (m[3] !== 'by') return change(f, q); if (f.kind !== 'number' || f.value === '' || !Number.isFinite(number(f.value))) return null; const now = number(f.value), step = q.unit === '%' && fieldUnit(f) !== '%' ? now * q.value / 100 : q.unit && fieldUnit(f) ? convert(q.value, q.unit, fieldUnit(f)) : q.value; return change(f, q, round(now + (down ? -step : step))); });
    used.add(i); found.length === 1 ? made[0] && accept(made[0], i) : ask(`Which one is ${plain(q)}?`, made);
  }
  for (const x of s.matchAll(/\b(double|halve)\s+(?:the\s+)?([a-z][a-z ]*)/g)) { const f = named(fields.filter(f => f.kind === 'number'), x[2]); if (f.length === 1 && Number.isFinite(number(f[0].value)) && f[0].value !== '') accept(change(f[0], { said: x[0].trim(), unit: '' }, round(number(f[0].value) * (x[1] === 'double' ? 2 : .5)))); }
  for (const x of s.matchAll(/\b(?:turn|switch)\s+(on|off)\s+(?:the\s+)?([a-z][a-z ]*)|\b(tick|untick|check|uncheck)\s+(?:the\s+)?([a-z][a-z ]*)/g)) { const on = x[1] ? x[1] === 'on' : !/^un/.test(x[3]), f = named(fields.filter(f => f.kind === 'check'), x[2] || x[4]); if (f.length === 1) accept({ field: f[0], value: on, shown: on ? 'On' : 'Off', from: x[0] }); }

  // Then numbers with units, best match first.
  let offers = []; list.forEach((q, i) => { if (used.has(i) || (!q.unit && !q.trade)) return; const around = near(s, list, i); for (const f of fields) { if (f.kind === 'check' || (f.kind === 'number' && (!fieldUnit(f) || !q.unit))) continue; const c = change(f, q); if (c) offers.push({ i, c, n: score(f, around) + (f.kind === 'choice' ? .1 : 0) }); } });
  const identified = new Map();
  for (const i of new Set(offers.map(o => o.i))) {
    const ranked = offers.filter(o => o.i === i).sort((a,b) => b.n-a.n);
    if (ranked.length === 1 || ranked[0].n > .5 && ranked[0].n-ranked[1].n > .5) {
      const top = ranked[0]; if (!identified.has(top.c.field.id)) identified.set(top.c.field.id, []);
      identified.get(top.c.field.id).push(top);
      offers = offers.filter(o => o.i !== i || o === top);
    }
  }
  for (const [id, entries] of identified) {
    const prior = out.changes.find(c => c.field.id === id);
    const values = [...entries.map(o => o.c), ...(prior ? [prior] : [])];
    if (new Set(values.map(c => String(c.value))).size > 1) {
      conflict(values[0].field,values.map(c => c.shown)); entries.forEach(o=>used.add(o.i));
    } else if (taken.has(id)) entries.forEach(o=>used.add(o.i));
    else entries.slice(1).forEach(o=>used.add(o.i));
  }
  for (;;) {
    let best = null; for (const i of new Set(offers.map(o => o.i))) { if (used.has(i)) continue; const left = offers.filter(o => o.i === i && !taken.has(o.c.field.id)).sort((a, b) => b.n - a.n); if (!left.length) continue; const gap = left.length === 1 ? 1 + left[0].n : left[0].n - left[1].n; if (gap > .5 && (!best || gap + left[0].n > best.gap)) best = { i, c: left[0].c, gap: gap + left[0].n }; }
    if (!best) break; accept(best.c, best.i);
  }
  list.forEach((q, i) => { if (used.has(i)) return; const all = offers.filter(o => o.i === i && !taken.has(o.c.field.id)), top = Math.max(0, ...all.map(o => o.n)), left = all.filter(o => top < 1 || o.n >= top * .7); if (left.length) { used.add(i); out.questions.push({ text: `Which one is ${plain(q)}?`, options: left.sort((a, b) => b.n - a.n).slice(0, 6).map(o => o.c) }); } else if (q.unit && !out.changes.some(c => c.from === plain(q))) out.unused.push(plain(q)); });

  // A number with no unit needs its field's name beside it: "specified torque 50", "42 breaker spaces".
  list.forEach((q, i) => { if (used.has(i) || q.unit || q.trade) return; const around = near(s, list, i), fit = fields.filter(f => f.kind !== 'check' && !taken.has(f.id)).map(f => { const own = called(f.label), n = own.filter(w => around.includes(w)).length; return { f, n, all: n === own.length }; }).filter(x => (x.n > 1 || (x.n && x.all)) && change(x.f, q)).sort((a, b) => b.n - a.n); if (fit.length && (fit.length === 1 || fit[0].n > fit[1].n)) accept(change(fit[0].f, q), i); });

  // Then words that name a choice: aluminum, three-phase, EMT.
  const said = new Set(words(text)), exact = raw(text), hits = []; for (const f of fields) { if (f.kind !== 'choice' || taken.has(f.id)) continue; const own = optionWords(f), marks = own.map(list => { const n = list.filter(w => said.has(w)).length; return list.length && n / list.length >= .5 ? n + n / list.length : 0; }), top = Math.max(0, ...marks); if (!top || marks.filter(x => x === top).length > 1) continue; const k = marks.indexOf(top); hits.push({ f, key: own[k].filter(w => said.has(w)).sort().join(' '), c: { field: f, value: f.options[k].value, shown: f.options[k].text, from: own[k].filter(w => said.has(w)).join(' ') } }); }
  // "Phases: 1 or 3" has no words to match, only the label.
  for (const [w, n] of [['3ph', '3'], ['1ph', '1']]) if (exact.has(w)) for (const f of fields) { if (taken.has(f.id) || !/phase/.test(String(f.label).toLowerCase()) || hits.some(h => h.f === f)) continue; const o = f.kind === 'choice' ? f.options.filter(o => new RegExp('^\\D*' + n + '\\b').test(o.text)) : []; if (o.length === 1) hits.push({ f, key: w, c: { field: f, value: o[0].value, shown: o[0].text, from: w === '3ph' ? 'three-phase' : 'single-phase' } }); }
  const spoken = new Set(out.changes.flatMap(c => words(c.field.label))), plainWord = /^(aluminum|copper|3ph|1ph|emt|pvc|rigid|flexible|cable|delta|wye|three|one)$/;
  for (const key of new Set(hits.map(h => h.key))) { if (key.split(' ').every(w => spoken.has(w) && !plainWord.test(w))) continue; const same = hits.filter(h => h.key === key); if (same.length === 1) { accept(same[0].c); continue; } const wanted = same.map(h => ({ h, n: [...said].filter(w => !key.split(' ').includes(w) && words(h.f.label + ' ' + (h.f.group || '')).includes(w)).length })).sort((a, b) => b.n - a.n); if (wanted[0].n > wanted[1].n) accept(wanted[0].h.c); else if (key.split(' ').some(w => plainWord.test(w))) out.questions.push({ text: `Which one is ${same[0].c.from.replace('3ph', 'three-phase').replace('1ph', 'single-phase')}?`, options: same.slice(0, 6).map(h => h.c) }); }
  const held = c => String(c.value) === String(c.field.value) || (c.field.kind === 'number' && c.field.value !== '' && Number(c.value) === Number(c.field.value)); out.same = out.changes.filter(held); out.changes = out.changes.filter(c => !held(c)); return out;
}
const show = u => ({ kva: 'kVA', mva: 'MVA', va: 'VA', v: 'V', kv: 'kV', a: 'A', ka: 'kA', ma: 'mA', w: 'W', kw: 'kW', mw: 'MW', hp: 'hp', '°c': '°C', hz: 'Hz', 'ω': 'Ω', m2: 'm²', ft2: 'ft²', '°': '°' })[u] || u;

/** Tools that fit the words, best first. tools: the shared directory, [{ id, name, description, keywords, category, path }]. */
function findTools(text, tools, not) {
  const said = words(text).filter(w => !UNITS[w] || w === 'kva'); if (!said.length) return []; const has = t => ({ name: words(t.name), rest: words([t.keywords, t.description, t.category].join(' ')) });
  const seen = new Map(tools.map(t => [t, has(t)])), rare = w => { let n = 0; for (const x of seen.values()) if (x.name.includes(w) || x.rest.includes(w)) n++; return n ? Math.log(1 + tools.length / n) : 0; }, weight = new Map(said.map(w => [w, rare(w)]));
  return tools.filter(t => t.id !== not).map(t => { const x = seen.get(t); return { tool: t, n: said.reduce((a, w) => a + weight.get(w) * (x.name.includes(w) ? 2 : x.rest.includes(w) ? 1 : 0), 0), named: said.some(w => x.name.includes(w)) }; }).filter(x => x.n > 3 && x.named).filter((x, i, all) => x.n >= Math.max(...all.map(y => y.n)) * .5).sort((a, b) => b.n - a.n).slice(0, 4).map(x => ({ ...x.tool, score: x.n }));
}
/** Snapshot only the visible calculator state, never DOM nodes or saved work.
 * A proposal, undo or external reply belongs to exactly this state. */
function snapshot(c) {
  return JSON.stringify([c.route || c.path, c.id, c.fields.map(f => [
    f.id, f.kind, f.label, f.group || '', f.value, fieldUnit(f), f.min ?? null,
    f.max ?? null, f.required === true, f.invalid === true,
    (f.options || []).map(o => [o.value, o.text])
  ]), c.results || [], c.warnings || []]);
}

/* Short field-oriented checklists, not Code rules or another sizing engine.
 * Only exact catalog IDs can link to a real tool; none runs a second calculation. */
const GUIDANCE = {
  circuit: {
    checks: ['Confirm actual versus calculated load, system voltage/phase and one-way run length.',
      'Verify conductor material, insulation, installation conditions, terminal ratings and applicable correction factors.',
      'Review both ampacity and voltage drop, and confirm the protective device and applicable Code requirements separately.'],
    next: [['calc-conduit-fill','Review the selected raceway and conductor dimensions.'],['full-path-voltage-drop','Check upstream and downstream drop together.']]
  },
  transformer: {
    checks: ['Confirm connected demand, kVA, primary and secondary voltages, phase and transformer connection/nameplate.',
      'Check the primary and secondary protective device types, conductor sizing and applicable installation conditions separately.',
      'Verify transformer type, impedance, inrush, termination ratings and the applicable protection limits; sizing arithmetic is not coordination.'],
    next: [['transformer-from-loads','Start with the actual connected loads if the transformer rating is unknown.'],['calc-voltage','Review each primary and secondary circuit independently.'],['calc-panel-load-balancing','Review the downstream panel and phase loading.']]
  },
  motor: {
    checks: ['Confirm nameplate voltage, phase, current, horsepower and starting method; distinguish table current from nameplate current.',
      'Review branch protection, overload protection, starting performance and conductor sizing as distinct decisions.',
      'For multiple motors, confirm the actual motor group, operating pattern and feeder protection method.'],
    next: [['calc-multi-motor','Review the feeder when several motors are supplied.'],['calc-drives','Review the proposed starter or drive.'],['calc-voltage','Review the circuit and its run length.']]
  },
  panel: {
    checks: ['Confirm supply voltage, phase, panel/bus ratings and the actual load schedule.',
      'Review continuous and noncontinuous loads, demand assumptions and phase assignments.',
      'Confirm feeder, neutral, grounding/bonding and protective device requirements independently.'],
    next: [['calc-panel-load-balancing','Review circuit assignments and phase balance.'],['calc-service','Review demand for the applicable occupancy.'],['calc-voltage','Review the feeder conductor and drop.']]
  },
  raceway: {
    checks: ['Confirm the actual raceway type and trade size, conductor/cable count and dimensions.',
      'Check the allowed fill basis, the pulling arrangement and physical installation constraints separately.',
      'Review bends, supports, entries and accessibility using the actual route and manufacturer information.'],
    next: [['pull-box','Review pulling geometry and entries.'],['conduit-marks','Plan bends using the actual bender and measurements.'],['calc-supports','Review support and strap spacing.']]
  },
  box: {
    checks: ['Confirm the box marked volume and each conductor group, device, fitting and allowance.',
      'Check the actual box configuration, conductor sizes, clamps, studs or hickeys and applicable fill method.',
      'Check physical fit and termination access separately from the volume calculation.'],
    next: [['wire-connector-selector','Review conductor and connector compatibility.'],['calc-conduit-fill','Review an associated raceway separately.']]
  },
  fire: {
    checks: ['Confirm the equipment listing, circuit class, device loads and actual circuit topology.',
      'Verify supply/battery capacity, cable resistance and length, and the manufacturer’s minimum operating voltage.',
      'Review applicable fire alarm, installation and testing requirements separately; this is not an acceptance test.'],
    next: [['calc-voltage','Review voltage drop using stated cable data and circuit length.'],['calc-class-circuits','Review the applicable circuit classification.']]
  },
  welder: {
    checks: ['Confirm the welder type, nameplate primary input rating, voltage, phase and duty cycle.',
      'Check whether the circuit serves one welder or a group; verify the actual operating pattern and demand basis.',
      'Review conductor ampacity and protective device selection separately using applicable requirements and equipment ratings.'],
    next: [['calc-voltage','Review the supply circuit.'],['calc-conduit-fill','Review the raceway after conductor sizes are confirmed.']]
  },
  capacitor: {
    checks: ['Confirm capacitor bank kVAR, rated voltage, phase and connection.',
      'Review manufacturer current, switching/inrush, expected harmonics and operating conditions.',
      'Verify conductor, fuse/breaker and discharge provisions separately; do not assume one protection multiplier applies to every device.'],
    next: [['calc-voltage','Review the supply circuit.']]
  },
  refrigeration: {
    checks: ['Confirm compressor and unit nameplate markings, including rated current, MCA and maximum protection where marked.',
      'Distinguish the compressor, multiple loads, relay/overload method and branch protective device.',
      'Verify nameplate instructions and applicable refrigeration protection and conductor requirements separately.'],
    next: [['calc-motors','Review related motor protection if applicable.'],['calc-voltage','Review the actual supply circuit.']]
  },
  tap: {
    checks: ['Confirm the supply feeder rating, tap conductor rating, measured length and actual termination.',
      'Review installation location, physical protection and the proposed downstream device.',
      'Verify the applicable tap provision and all its conditions; a current comparison alone cannot establish compliance.'],
    next: [['splitter-planner','Review the actual splitter and downstream arrangement.'],['calc-voltage','Review the feeder and tap circuit separately.']]
  },
  firepump: {
    checks: ['Confirm pump motor, controller, supply and equipment listing from the actual installation documentation.',
      'Review the intended supply arrangement, reliability, conductor routing and protective device method separately.',
      'Check the applicable fire pump and installation requirements with the qualified designer; arithmetic is not a system acceptance test.'],
    next: [['standby-generator','Review an alternate supply only if applicable.'],['calc-voltage','Review the circuit inputs without assuming ordinary motor protection rules apply.']]
  },
  industrial: {
    checks: ['Confirm the actual equipment rating, duty cycle, nameplate current and operating conditions.',
      'Check the selected protective device, conductor, equipment limitations and starting or switching behavior.',
      'Verify applicable installation requirements against the equipment and adopted Code, not an assumed default.'],
    next: [['calc-voltage','Review the supply circuit.']]
  },
  field: {
    checks: ['Confirm measured dimensions, datum, units and actual equipment or materials.',
      'Review obstructions, access, manufacturer instructions and support or installation constraints.',
      'Treat schematic quantities and dimensions as planning information until checked in the field.'],
    next: [['installation-route-planner','Review the proposed field route.'],['calc-supports','Review support requirements separately.']]
  }
};
const GROUPS = {
  circuit: ['calc-voltage','full-path-voltage-drop','calc-neutral','continuous-load-limit','termination-temperature'],
  transformer: ['calc-transformer','transformer-from-loads','transformer-connections','transformer-taps','transformer-install'],
  motor: ['calc-motors','calc-multi-motor','calc-drives'],
  panel: ['calc-panel-load-balancing','calc-service','calc-existing-service-capacity','ontario-service-capacity','mixed-suite-demand','splitter-planner'],
  raceway: ['calc-conduit-fill','pull-box','conduit-marks','calc-supports','conduit-bender','bender-calibrate','cable-tray-planner'],
  box: ['calc-box-fill','wire-connector-selector','receptacle-installation'],
  fire: ['calc-firealarm','calc-class-circuits'],
  welder: ['calc-welders'], capacitor: ['calc-capacitor'], refrigeration: ['calc-refrigeration'], tap: ['calc-tap'], firepump: ['calc-firepump'],
  industrial: ['calc-motors','complete-circuit','calc-heating','standby-generator','generator-install','home-circuits'],
  field: ['burial-depth','strut-rack','installation-route-planner','service-mast','overhead-line-layout']
};
function reviewContext(c, tools = []) {
  const missing = [], invalid = [];
  const label = f => f.label + (f.group ? ' · ' + f.group : '');
  for (const f of c.fields) {
    if (f.invalid || (f.kind === 'number' && f.value !== '' &&
      (!Number.isFinite(Number(f.value)) || (f.min != null && Number(f.value) < f.min) || (f.max != null && Number(f.value) > f.max)))) {
      invalid.push(label(f));
    } else if ((f.kind === 'number' && f.value === '' || f.kind === 'choice' &&
      (f.value === '' || !f.options?.some(o => String(o.value) === String(f.value)))) &&
      (f.required || !/optional|if known/i.test(f.label))) missing.push(label(f));
  }
  const key = Object.keys(GROUPS).find(k => GROUPS[k].includes(c.id));
  const guide = GUIDANCE[key] || {
    checks: ['Confirm entered and default values against the actual job, including units and equipment ratings.',
      'Review the displayed assumptions, limitations and applicable requirements before relying on the result.'],
    next: []
  };
  const next = guide.next.filter(([id]) => id !== c.id).map(([id, why]) => {
    const t = tools.find(t => t.id === id);
    return t ? { id, why, name: t.name, path: t.path } : null;
  }).filter(Boolean);
  return { missing, invalid, checks: [...guide.checks], next, resultCount: (c.results || []).length };
}

/** Lookup pointers only, not rule interpretations or an approval. Exact rule
 * numbers come from the existing CEC verification register/catalogue; other
 * families deliberately stay at section level until the audit is completed. */
const REFERENCE_GROUPS = {
  circuit: ['Section 4 — conductors','Section 8 — circuit loading','Section 14 — protection'],
  transformer: ['Section 26 — transformer equipment and protection','Section 10 — grounding and bonding','Section 14 — protection','Section 36 — high-voltage installations, if applicable'],
  motor: ['Section 28 — motors, overloads and motor feeder protection','Section 4 — conductors'],
  panel: ['Section 8 — circuit loading and demand','Section 14 — protection','Section 26 — electrical equipment','Section 4 — conductors'],
  raceway: ['Section 12 — wiring methods'],
  box: ['Section 12 — wiring methods'],
  fire: ['Section 32 — fire alarm systems, if applicable','Section 16 — Class 1 and Class 2 circuits, if applicable'],
  welder: ['Section 42 — electric welders'], capacitor: ['Section 26 — capacitors'],
  refrigeration: ['Section 28 — motors and refrigerant motor-compressors'],
  tap: ['Section 14 — tap conductor protection'], firepump: ['Section 32 — fire pumps'],
};
const REFERENCE_TOOLS = {
  'calc-voltage':['Rule 8-102 — voltage drop','Rule 8-104 — circuit loading','Rule 4-006 — termination temperature'],
  'full-path-voltage-drop':['Rule 8-102 — voltage drop'],
  'continuous-load-limit':['Rule 8-104 — circuit loading'],
  'termination-temperature':['Rule 4-006 — termination temperature'],
  'calc-busbar':['Rule 4-036 — bare busbars'],
  'bare-busbar-review':['Rule 4-036 — bare busbars'],
  'bonding-lookup-basis':['Rule 10-616 — bonding conductor sizing basis','Table 16 — bonding conductor lookup'],
  'calc-grounding':['Section 10 — grounding and bonding'],
  'substation-grounding':['Section 10 — grounding and bonding','Section 36 — high-voltage installations'],
  'calc-multi-motor':['Rule 28-204 — motor feeder overcurrent protection (verify applicability)'],
  'calc-tap':['Rule 14-100 — protection of conductors (verify applicable tap conditions)'],
  'pull-box':['Rule 12-3036 — pull boxes (verify applicability)'],
  'burial-depth':['Rule 12-012 — underground installations','Table 53 — minimum cover lookup','Section 36 — high voltage, if applicable'],
  'ontario-service-capacity':['Rules 8-106 and 8-500 — demand and energy management, where applicable'],
  'calc-existing-service-capacity':['Section 8 — demand and existing service capacity'],
  'calc-class-circuits':['Section 16 — Class 1 and Class 2 circuits'],
  'calc-firealarm':['Section 32 — fire alarm systems'],
  'calc-patient-care':['Section 24 — patient care areas'],
  'calc-heating':['Section 62 — electric heating'],
  'calc-lighting':['Section 30 — lighting equipment'],
  'receptacle-installation':['Section 26 — receptacles'],
  'complete-circuit':['Rule 8-102 — voltage drop','Section 28 — motors and generators, if it feeds a motor','Section 12 — conduit fill','Section 26 — transformers, if one is used'],
  'home-circuits':['Section 26 — electrical equipment','Section 86 — EV charging, if applicable','Section 68 — pools, tubs and spas, if applicable'],
  'generator-install':['Rule 14-612 — transfer equipment','Section 10 — grounding and bonding','Rules 28-900 to 28-914 — generators','Section 46 — emergency systems, if it feeds life safety loads'],
  'standby-generator':['Section 14 — protection','Section 26 — electrical equipment'],
};
const DRAWING_ITEMS = {
  circuit:['Source and load identification','Verified system voltage, phase, load current and protective device','Actual conductor material, size, parallel sets and measured run'],
  transformer:['Transformer kVA, primary and secondary voltage, phase and confirmed winding connection','Primary / secondary protection and actual impedance, if known','Source and downstream panel or load'],
  motor:['Motor nameplate HP or kW, voltage, phase and rated current','Starter, drive, disconnect and independently verified protection','Feeder and driven load identification'],
  panel:['Panel or service identifier, system voltage and phase','Calculated demand and independently verified main and bus ratings','Incoming feeder and downstream circuits, if known'],
  welder:['Welder nameplate ratings, duty cycle and supply voltage','Verified branch protection and conductor size'],
  capacitor:['Capacitor kvar, voltage and phase','Verified switching and overcurrent protection'],
  refrigeration:['Compressor nameplate ratings, supply and controller','Verified protection, overload and conductors'],
  tap:['Source feeder or splitter, tap length and conductor size','Verified tap protection and downstream equipment'],
  firepump:['Fire pump and controller nameplate ratings, dedicated supply','Verified feeder and protection details'],
};
function workflowExtras(c, tools = []) {
  const key = Object.keys(GROUPS).find(k => GROUPS[k].includes(c.id));
  const refs = [...(REFERENCE_TOOLS[c.id] || []), ...(REFERENCE_GROUPS[key] || [])];
  if (c.id === 'calc-service') {
    const f = c.fields.find(f => f.label === 'Building' && f.kind === 'choice');
    const occupancy = f?.options?.find(o => String(o.value) === String(f.value))?.text;
    const rule = {'Residential':'8-200','Apartment / multi-suite':'8-202','School':'8-204','Hospital':'8-206','Hotel / motel':'8-208','Industrial / other':'8-210'}[occupancy];
    if (rule) refs.unshift('Rule '+rule+' — '+occupancy+' demand (verify occupancy and all conditions)');
  }
  const diagram = tools.find(t => t.id === 'one-line' && t.path === '/one-line.html');
  // A thermal or voltage-drop worksheet can help document a circuit; a
  // standalone field measurement or mechanical planning tool is not a device.
  const drawing = diagram && DRAWING_ITEMS[key] ? {path:diagram.path,items:[...DRAWING_ITEMS[key]]} : null;
  const reference = tools.find(t => t.id === 'code-reference' && t.path === '/field-suite.html#code');
  return {refs:[...new Set(refs)],drawing,reference:reference?.path || null};
}

/** What an outside assistant is told. Only numbers, choices and what the page itself reported. */
function describe(context, question) {
  const line = f => `- ${f.group ? f.group + ', ' : ''}${f.label}: ${f.kind === 'choice' ? f.options.find(o => String(o.value) === String(f.value))?.text ?? 'not chosen' : f.kind === 'check' ? (f.value ? 'on' : 'off') : f.value === '' ? 'blank' : f.value}`;
  return ['Electrical Workbench calculator: ' + context.name, '', 'Inputs on screen:', ...context.fields.map(line), '', context.results.length ? 'What the calculator reported:' : 'The calculator has not reported a result yet.', ...context.results.map(r => '- ' + r), '',
    'Rules: the calculator\'s own numbers are the only calculated results. Do not work out or change a result yourself. Do not state a Code rule number unless it is shown above; say when something must be checked in the Code. This is planning help, not an approval.',
    'To suggest an input, write one line for each: SET: label = value', '', 'Question: ' + question].join('\n');
}
/** Suggested inputs in an outside assistant's answer, checked against the fields that exist. */
function suggested(answer, fields) {
  const byField = new Map(), blocked = new Set();
  for (const m of String(answer).matchAll(/^\W*SET:\s*(.+?)\s*=\s*(.+?)\s*$/gim)) {
    const f = fields.filter(f => f.label.toLowerCase() === m[1].toLowerCase()), one = f.length === 1 ? f[0] : null;
    if (!one || blocked.has(one)) continue;
    let suggestion;
    if (one.kind === 'choice') {
      const o = one.options.find(o => o.text.toLowerCase() === m[2].toLowerCase());
      if (o) suggestion = { field: one, value: o.value, shown: o.text, from: 'ChatGPT' };
    } else if (one.kind === 'number') {
      const r = understand('set ' + one.label.replace(/[^\w ]/g, ' ') + ' to ' + m[2], [one]);
      const c = r.changes[0] || r.same[0];
      if (c && !c.note && !r.questions.length && !r.unused.length) suggestion = { ...c, from: 'ChatGPT' };
    }
    const prior = byField.get(one);
    if (!suggestion || prior && String(prior.value) !== String(suggestion.value)) {
      byField.delete(one); blocked.add(one);
    } else byField.set(one,suggestion);
  }
  return [...byField.values()].filter(c=>String(c.value)!==String(c.field.value));
}

/** A narrowly scoped, versioned, short-lived local handoff. Fixed source and
 * destination, exact numeric units and no free text. A recommended rating is
 * planning data, never a verified nameplate or protection selection. */
const TRANSFORMER_HANDOFF = Object.freeze({
  key:'ewb.assist.transformer-handoff.v1', sourceId:'transformer-from-loads',
  sourceRoute:'/transformer-loads.html', targetId:'calc-transformer',
  targetRoute:'/guided-calculators.html?tool=xfmr', ttlMs:300000
});
const numericKeys = ['kva','primaryV','secondaryV','phases','requiredKva','mixedDemand','sourceRevision'];
const hasKeys = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k=>Object.prototype.hasOwnProperty.call(o,k));
function makeTransformerHandoff(data, now = Date.now()) {
  const pos=(n,max)=>Number.isFinite(n)&&n>0&&n<=max;
  if (!hasKeys(data,numericKeys) || !pos(data.kva,100000) ||
      !pos(data.primaryV,50000) || !pos(data.secondaryV,50000) ||
      ![1,3].includes(data.phases) || !pos(data.requiredKva,100000) || data.kva+1e-9<data.requiredKva ||
      typeof data.mixedDemand!=='boolean' || !Number.isSafeInteger(data.sourceRevision) || data.sourceRevision<1 ||
      !Number.isSafeInteger(now) || now<0 || now>Number.MAX_SAFE_INTEGER-TRANSFORMER_HANDOFF.ttlMs) return null;
  return {version:1,source:TRANSFORMER_HANDOFF.sourceId,target:TRANSFORMER_HANDOFF.targetId,
    targetRoute:TRANSFORMER_HANDOFF.targetRoute,verification:'planning-only',jurisdiction:'not-verified',
    createdAt:now,expiresAt:now+TRANSFORMER_HANDOFF.ttlMs,
    data:Object.fromEntries(numericKeys.map(k=>[k,data[k]]))};
}
function validTransformerHandoff(d, route, now = Date.now()) {
  if (!hasKeys(d,['version','source','target','targetRoute','verification','jurisdiction','createdAt','expiresAt','data']) ||
      route!==TRANSFORMER_HANDOFF.targetRoute || !Number.isSafeInteger(now)) return false;
  const expected=makeTransformerHandoff(d.data,d.createdAt);
  return !!expected && d.createdAt<=now && now<d.expiresAt &&
    ['version','source','target','targetRoute','verification','jurisdiction','createdAt','expiresAt'].every(k=>d[k]===expected[k]);
}
/** Connected-loads planning estimate -> one unconnected drawing symbol.
 * This is not the legacy splitter load import (which generates connections).
 * The same typed source projection is used, but bound to a distinct route. */
const ONE_LINE_TRANSFORMER_HANDOFF = Object.freeze({
  key:'ewb.assist.one-line-transformer.v1', sourceId:TRANSFORMER_HANDOFF.sourceId,
  sourceRoute:TRANSFORMER_HANDOFF.sourceRoute, targetId:'one-line',
  targetRoute:'/one-line.html', ttlMs:TRANSFORMER_HANDOFF.ttlMs
});
function makeOneLineTransformerHandoff(data,now=Date.now()) {
  const draft=makeTransformerHandoff(data,now);
  return draft?{...draft,target:ONE_LINE_TRANSFORMER_HANDOFF.targetId,targetRoute:ONE_LINE_TRANSFORMER_HANDOFF.targetRoute}:null;
}
function validOneLineTransformerHandoff(d,route,now=Date.now()) {
  if(!hasKeys(d,['version','source','target','targetRoute','verification','jurisdiction','createdAt','expiresAt','data'])||
    route!==ONE_LINE_TRANSFORMER_HANDOFF.targetRoute||!Number.isSafeInteger(now))return false;
  const expected=makeOneLineTransformerHandoff(d.data,d.createdAt);
  return !!expected&&d.createdAt<=now&&now<d.expiresAt&&
    ['version','source','target','targetRoute','verification','jurisdiction','createdAt','expiresAt'].every(k=>d[k]===expected[k]);
}
/** Only four planning values populate equipment. Unknown model parameters
 * stay blank, not verified defaults; the drawing's study engine may still
 * use estimates if the user later connects this equipment. */
function oneLineTransformerProps(d,route,now=Date.now()) {
  if(!validOneLineTransformerHandoff(d,route,now))return null;
  const v=d.data, note='AI Assist planning estimate from Transformer From Connected Loads; revision '+v.sourceRevision+
    '. Proposed '+v.kva+' kVA, '+v.primaryV+' / '+v.secondaryV+' V, '+v.phases+'-phase. '+
    'Not a verified nameplate. Check supply, windings, impedance, X/R, protection and actual conductors before connecting or using studies.'+
    (v.mixedDemand?' Source combines finished service demand and equipment loads; check for double counting.':'');
  return {kva:v.kva,vp:v.primaryV,volts:v.secondaryV,phase:v.phases,z:null,xr:null,ocf:null,conn:'',notes:note};
}
/** Transformer worksheet -> general circuit arithmetic. The voltage and
 * phase describe the selected winding circuit, not a branch or a verified
 * transformer rating. Actual current and measured one-way length must be
 * separately supplied. No FLA, device ratings or factors are transferred. */
const CIRCUIT_HANDOFF=Object.freeze({
  key:'ewb.assist.circuit-handoff.v1',sourceId:'calc-transformer',
  sourceRoute:TRANSFORMER_HANDOFF.targetRoute,targetId:'calc-voltage',
  targetRoute:'/circuit-sizing.html',ttlMs:300000
});
const circuitKeys=['side','voltage','phases','load','lengthM'];
const circuitPositive=(n,max)=>Number.isFinite(n)&&n>0&&n<=max;
function transformerCircuitBasis(values,side) {
  if(!['primary','secondary'].includes(side)||!values||!['1-phase','3-phase'].includes(values.x_ph))return null;
  const raw=values[side==='primary'?'x_pv':'x_sv'];
  // Refuse expressions, ambiguous units or unsupported circuit voltages.
  if(typeof raw!=='string'||!/^\s*[0-9]+(?:\.[0-9]+)?\s*$/.test(raw))return null;
  const voltage=Number(raw);
  return circuitPositive(voltage,1000)?{side,voltage,phases:values.x_ph==='3-phase'?3:1}:null;
}
function makeCircuitHandoff(data,now=Date.now()) {
  if(!hasKeys(data,circuitKeys)||!['primary','secondary'].includes(data.side)||
    !circuitPositive(data.voltage,1000)||![1,3].includes(data.phases)||
    !circuitPositive(data.load,10000)||!circuitPositive(data.lengthM,10000)||
    Number(data.lengthM.toFixed(6))!==data.lengthM||
    !Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-CIRCUIT_HANDOFF.ttlMs)return null;
  return {version:1,source:CIRCUIT_HANDOFF.sourceId,target:CIRCUIT_HANDOFF.targetId,targetRoute:CIRCUIT_HANDOFF.targetRoute,
    verification:'planning-only',jurisdiction:'not-verified',createdAt:now,expiresAt:now+CIRCUIT_HANDOFF.ttlMs,
    data:Object.fromEntries(circuitKeys.map(k=>[k,data[k]]))};
}
function validCircuitHandoff(d,route,now=Date.now()) {
  if(!hasKeys(d,['version','source','target','targetRoute','verification','jurisdiction','createdAt','expiresAt','data'])||
    route!==CIRCUIT_HANDOFF.targetRoute||!Number.isSafeInteger(now))return false;
  const expected=makeCircuitHandoff(d.data,d.createdAt);
  return !!expected&&d.createdAt<=now&&now<d.expiresAt&&
    ['version','source','target','targetRoute','verification','jurisdiction','createdAt','expiresAt'].every(k=>d[k]===expected[k]);
}
/** Only the implemented residential 120/240 V comparison can receive this
 * demand. Other occupancies, mixed-suite and three-phase services must use
 * a separately applicable panel/service design workflow. */
const SERVICE_PANEL_HANDOFF=Object.freeze({
  key:'ewb.assist.service-panel-handoff.v1',sourceId:'calc-service',
  sourceRoute:'/guided-calculators.html?tool=service',targetId:'calc-panel-load-balancing',
  targetRoute:'/panel-load-balancing.html',ttlMs:300000
});
const servicePanelKeys=['occupancy','voltage','phases','demandVA','serviceCurrentA','worksheetServiceA','sourceRevision'];
function makeServicePanelHandoff(data,now=Date.now()) {
  if(!hasKeys(data,servicePanelKeys)||data.occupancy!=='residential'||data.voltage!==240||data.phases!==1||
    !circuitPositive(data.demandVA,2400000)||!circuitPositive(data.serviceCurrentA,10000)||
    Math.abs(data.demandVA/240-data.serviceCurrentA)>0.006||
    !circuitPositive(data.worksheetServiceA,10000)||data.worksheetServiceA+0.01<data.serviceCurrentA||
    !Number.isSafeInteger(data.sourceRevision)||data.sourceRevision<1||
    !Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-SERVICE_PANEL_HANDOFF.ttlMs)return null;
  return {version:1,source:SERVICE_PANEL_HANDOFF.sourceId,target:SERVICE_PANEL_HANDOFF.targetId,targetRoute:SERVICE_PANEL_HANDOFF.targetRoute,
    verification:'planning-only',jurisdiction:'not-verified',createdAt:now,expiresAt:now+SERVICE_PANEL_HANDOFF.ttlMs,
    data:Object.fromEntries(servicePanelKeys.map(k=>[k,data[k]]))};
}
function projectServicePanelResult(result,revision) {
  if(result?.calculator!=='RESIDENTIAL')return null;
  const data={occupancy:'residential',voltage:result.voltage,phases:result.phases,
    demandVA:result.calculatedDemandW,serviceCurrentA:result.serviceCurrentA,
    worksheetServiceA:result.suggestedStandardServiceA,sourceRevision:revision};
  return makeServicePanelHandoff(data,0)?.data??null;
}
function validServicePanelHandoff(d,route,now=Date.now()) {
  if(!hasKeys(d,['version','source','target','targetRoute','verification','jurisdiction','createdAt','expiresAt','data'])||
    route!==SERVICE_PANEL_HANDOFF.targetRoute||!Number.isSafeInteger(now))return false;
  const expected=makeServicePanelHandoff(d.data,d.createdAt);
  return !!expected&&d.createdAt<=now&&now<d.expiresAt&&
    ['version','source','target','targetRoute','verification','jurisdiction','createdAt','expiresAt'].every(k=>d[k]===expected[k]);
}
/**
 * Panel designer requests in ordinary words. Returns what is being asked for, never a result: the panel engine makes the change on a copy,
 * checks it, and the person approves it. Null when it is not understood.
 */
const NUMBER = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const PANEL_KINDS = [['recept', /recept|outlet|plug/], ['light', /light|lumin/], ['range', /\brange|stove|oven/], ['dryer', /dryer/], ['water', /water heat|hot water|tank/], ['ev', /\bev\b|car charg|vehicle/], ['ac', /air cond|\ba\/?c\b|cooling/], ['heat', /heat|baseboard/], ['motor', /motor|pump|fan\b|compressor/], ['spare', /spare/]];
function panelRequest(text) {
  const t = clean(text).replace(/[?.!]+$/, '').trim(); if (!t) return null; const has = re => re.test(t);
  if (has(/^(why|explain|what|show|which|how|is|does|determine|check|tell)\b/) || has(/\bwhether\b/)) {
    if (has(/overload|too much load|big enough|enough capacity/)) return { do: 'loading' }; if (has(/neutral/)) return { do: 'explain', topic: 'neutral' }; if (has(/invalid|wrong|not allowed|warning|problem|error/)) return { do: 'checks' }; if (has(/rule|code|cec/)) return { do: 'rules' }; if (has(/spare|space|room/)) return { do: 'capacity' };
  }
  if (has(/balanc/)) return { do: 'balance' }; if (has(/overload|loading/)) return { do: 'loading' }; if (has(/material|take ?off|parts list/)) return { do: 'materials' }; if (has(/\b(size|select|pick)\b.*\bfeeder|\bfeeder\b.*\bsize/)) return { do: 'feeder' }; if (has(/\b(size|select|pick|choose)\b.*transformer|appropriate transformer/)) return { do: 'transformer' };
  if (has(/next (step|calc)|what next|recommend/)) return { do: 'next' }; if (has(/\brules?\b|\bcec\b/)) return { do: 'rules' }; if (has(/single[- ]line|one[- ]line/)) return { do: 'oneline' };
  const kind = PANEL_KINDS.find(k => k[1].test(t)); if (!kind) return null;
  const body = t.replace(/\b\d+(?:\.\d+)?\s*(?:\/\s*\d+\s*)?v(?:olts?)?\b/g, ' '), amps = /(\d+(?:\.\d+)?)[ -]?(?:a|amps?|amperes?)\b/.exec(body), rest = body.replace(amps ? amps[0] : '\u0000', ' '), poles = /\b(one|two|three|1|2|3)[ -]?pole/.exec(rest), said = rest.replace(poles ? poles[0] : '\u0000', ' ').match(/\b\d{1,6}\b|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve)\b/g) || [];
  const shared = has(/shar\w*[^.]*neutral|neutral[^.]*shar|multi[- ]?wire|common neutral/), n = said.length ? NUMBER[said[0]] || Number(said[0]) : shared ? 2 : 1; if (!(n >= 1 && n <= 42)) return null;
  return { do: 'add', kind: kind[0], count: n, breaker: amps ? Number(amps[1]) : null, poles: poles ? NUMBER[poles[1]] || Number(poles[1]) : null, shared, ambiguous: said.length > 1 };
}
/** What a question about a one-line drawing is after. It picks what to show and never answers with a number. Null when it is not understood. */
function drawingQuestion(text) {
  const t = clean(text), has = re => re.test(t); if (!t) return null;
  if (has(/\bnext\b|what (?:should|do) i|recommend|where (?:do|should) i start/)) return 'next'; if (has(/missing|blank|still need|need to enter|not entered/)) return 'missing'; if (has(/assum|taken as/)) return 'assumptions';
  if (has(/balanc|imbalance|uneven|busiest phase|\bphase [abc]\b/)) return 'balance'; if (has(/fault|short[- ]circuit|\bk ?a(?:ic)?\b|interrupting|sccr/)) return 'fault'; if (has(/voltage drop|\bdrop\b|\bdip\b|low voltage/)) return 'drop';
  if (has(/problem|wrong|error|unsafe|conflict|overload(?:ed)\b|check/)) return 'problems'; if (has(/transformer|\btx ?\d|\bkva\b/)) return 'transformers'; if (has(/motor|overload|service factor|\bm\d\b/)) return 'motors'; if (has(/wire|feeder|conductor|cable|conduit|raceway|ampacity|expansion/)) return 'wires'; return null;
}
/* ---- a whole circuit in words ---- */
/** Conduit names people use, and the engine's name for each. The first match wins. */
const CONDUITS = [[/non-?metallic liquid-?tight/, 'Non-metallic liquid-tight flexible conduit'], [/liquid-?tight|sealtight/, 'Metallic liquid-tight flexible conduit'], [/\bflex(?:ible)?\b(?: metal)?(?: conduit)?/, 'Flexible metal conduit'], [/\bemt\b|electrical metallic tubing/, 'EMT'], [/\bent\b|electrical non-?metallic tubing/, 'ENT'], [/\b(?:rigid )?pvc\b/, 'Rigid PVC conduit'], [/\b(?:rmc|rigid)\b(?: metal| steel)?(?: conduit)?/, 'Rigid metal conduit']];
/** Equipment with its own rules. The circuit jobs would size it wrongly, so they do not try. */
const OTHER_JOBS = [[/\bfire[- ]pumps?\b/, 'A fire pump has its own rules. Use the fire pump calculator.'], [/\bwelders?\b/, 'A welder is sized from its duty cycle. Use the welder calculator.'], [/\b(compressors?|air[- ]condition\w*|chillers?|heat pumps?|refrigerat\w*)\b/, 'Cooling equipment is sized from its own nameplate values. Use the refrigeration calculator.'], [/\bcapacitors?\b/, 'A capacitor bank has its own rules. Use the capacitor calculator.'], [/\bdc\b|direct current/, 'These jobs are for AC circuits. Use the DC motor worksheet for a DC motor.']];
/**
 * What a sentence says about one whole circuit: a load, a motor, or a motor with a new transformer.
 * Returns only what was written. mode is null when the words do not say. set holds inputs as text; amps is the load or motor current.
 * asks are amounts that could mean two things, refused is what was left out and why, stop means another calculator is the right one. Null when there is nothing for a circuit.
 */
function circuitRequest(text) {
  const t = clean(text).replace(/\bk ?aic\b/g, 'ka rated').replace(/%\s*z\b/g, '% impedance').replace(/\bbreaker panel\b/g, 'panel'), has = re => re.test(t);
  if (has(/\b(increase|decrease|raise|reduce|double|halve)\b|\b(?:lower|change)\b.*\bby\b/)) return null; // A change to a value already there is read against that value.
  const stop = OTHER_JOBS.find(([re]) => re.test(t))?.[1] || null, motor = has(/\bmotors?\b|\bpumps?\b|\bhp\b|\bhorsepower\b|\bfl[ac]\b/), changer = has(/\b(?:transformer|xfmr)\b/), mode = changer && motor ? 'transformer' : motor ? 'motor' : has(/\b(load|heater|lighting|lights|receptacles?|appliance|equipment|charger|range|oven|dryer)\b/) ? 'load' : null;
  const set = {}, asks = [], refused = [], many = {}, put = (k, v) => { (many[k] ||= []).includes(v) || many[k].push(v); }, no = (q, why) => refused.push({ text: q, why }), tx = mode === 'transformer', shown = q => plain({ ...q, said: undefined });
  const service = /(?:service factor|\bsf)\s*(?:of\s*)?(1(?:\.\d+)?)/.exec(t), list = quantities(t.replace(/\b[13]ph\b/g, 'xxx').replace(/\b[34][- ]wire\b/g, x => ' '.repeat(x.length))) /* the phase is hidden, because reading it again would move every place after it */, group = /\bother motors?\b.*?(?=[,\s]+\d[\d.]*\s*a\w*\s+(?:motor|pump)\b|[;]|\.\s|$)/.exec(t); let feet = null; const metres = [];
  list.forEach((q, i) => {
    const before = t.slice(i ? list[i - 1].end : 0, q.at), after = t.slice(q.end, list[i + 1]?.at ?? t.length), left = before.split(/[,;.]|\band\b|\bwith\b/).pop(), right = after.split(/[,;.]|\band\b|\bfrom\b|\bto\b|\bwith\b|\bat\b|\bon\b/)[0], by = left + ' ' + right, near = re => re.test(by);
    if (service && q.at >= service.index && q.at < service.index + service[0].length) return;
    if (q.trade) return no(shown(q), 'The conduit size is worked out.'); if (q.wire) return no(shown(q), 'The wire size is worked out.');
    if (q.unit === 'a') {
      // "60 A breaker" and "breaker is 60 A" name the breaker. "60 A breaker, motor 27 A" does not make 27 A one.
      const names = word => !/^[\s-]*(?:load|motor)\b(?!\s+(?:breakers?|fuses?)\b)/.test(right) && (new RegExp('^[\\s-]*(?:[a-z-]+\\s+)?(?:' + word + ')\\b').test(right) || new RegExp('\\b(?:' + word + ')\\s*(?:is|of|at|rated|rating|size|sized|=|:)?\\s*$').test(left));
      if (names('panel|main|service|bus|splitter')) return no(shown(q), 'The panel or service rating is not used here.'); if (names('breakers?|fuses?|ocpd|overcurrent')) return no(shown(q), 'The fuse or breaker size is worked out.');
      if (group && q.at >= group.index && q.at < group.index + group[0].length) return tx ? (set.others ||= []).push(String(q.value)) : no(shown(q), 'Other motors only count with a new transformer and feeder.'); return put('amps', String(q.value));
    }
    if (q.unit === 'ka') return near(/rated|rating|interrupt/) ? put('ratedKA', String(q.value)) : near(/primary|utility|upstream|source/) ? put('sourceKA', String(q.value)) : tx ? asks.push({ key: 'ka', text: `Where is ${shown(q)}?`, value: String(q.value), options: [['sourceKA', 'Transformer primary'], ['ratedKA', 'Fuse or breaker rating']] }) : put('panelKA', String(q.value));
    if (q.unit === 'v' || q.unit === 'kv') { const v = String(round(q.unit === 'kv' ? q.value * 1000 : q.value)); if (tx && (near(/primary/) || /\bfrom\s*(?:a\s*)?$/.test(left) || /^\s*(?:to|-)\s*$/.test(after))) return put('primaryV', v); return put('volts', v); }
    if (UNITS[q.unit]?.[0] === 'L') { if (q.unit === 'in' || q.unit === 'mm') return no(shown(q), 'It is too short for a run, so it was not used.'); if (feet === null) feet = q.unit === 'ft'; metres.push([tx && (near(/\bfeeder\b/) || /\btransformer\b/.test(by)) ? 'feederM' : 'branchM', q]); return; }
    if (q.unit === '%') return near(/drop|\bvd\b/) ? put(near(/feeder/) && tx ? 'feederLimit' : 'branchLimit', String(q.value)) : near(/impedance/) ? put('zPct', String(q.value)) : near(/spare|growth/) ? put('sparePct', String(q.value)) : near(/correct|derat/) ? put('correction', String(q.value)) : no(shown(q), 'Say what the percentage is for, such as voltage drop.');
    if (q.unit === 'hp') return no(shown(q), 'Enter the full-load amps from the nameplate. Horsepower alone is not turned into amps here.'); if (q.unit === 'kva' || q.unit === 'va') return no(shown(q), tx ? 'The transformer size is worked out.' : 'Enter the load in amps.'); if (q.unit === 'kw' || q.unit === 'w') return no(shown(q), 'Enter the load in amps. Kilowatts need a power factor.'); if (q.unit === '°c') return no(shown(q), 'Enter the wire correction from your Code table.');
    if (q.unit) return no(shown(q), 'It is not used in this job.'); if (/\bmotors?\b/.test(right) && q.value > 1) return; no(shown(q), 'It has no unit, such as A, V or m.');
  });
  for (const [k, q] of metres) put(k, String(feet ? round(convert(q.value, q.unit, 'ft')) : round(convert(q.value, q.unit, 'm')))); if (metres.length) set.unit = feet ? 'ft' : 'm';
  const NAME = { amps: 'the current', volts: 'the voltage', primaryV: 'the primary voltage', branchM: 'the run', feederM: 'the feeder run' }, UNIT = { amps: ' A', volts: ' V', primaryV: ' V', branchM: ' ' + set.unit, feederM: ' ' + set.unit };
  for (const [k, v] of Object.entries(many)) if (v.length === 1) set[k] = v[0]; else asks.push({ key: k, text: `Which is ${NAME[k] || 'right'}?`, options: v.map(x => [x, x + (UNIT[k] || '')]) });
  if (set.others) set.others = set.others.join(', ');
  if (has(/\b3ph\b/) !== has(/\b1ph\b/)) set.phases = has(/\b3ph\b/) ? '3' : '1'; const al = has(/\balumin(?:i)?um\b|\bal\b/), cu = has(/\bcopper\b|\bcu\b/); if (al !== cu) set.metal = al ? 'aluminum' : 'copper';
  if (motor) { const b = has(/\bbreakers?\b/), fast = has(/\bnon-?time-?delay\b|\bfast(?:-acting)? fuses?\b/), fuse = has(/\bfuses?\b/); if (b !== fuse) set.device = b ? 'breaker' : fast ? 'fast' : 'fuse'; if (has(/\btrips? (?:when |while |on )?start|\b(?:won't|will not|does not|doesn't) start\b/)) set.failsToStart = 'yes'; if (service) set.overloadFactor = Number(service[1]) >= 1.15 ? '1.25' : '1.15'; }
  const off = has(/\bnon-?\s?continuous\b|\bnot continuous\b|\bintermittent\b/); if (off || has(/\bcontinuous(?:ly)?\b/)) { if (!motor) set.continuous = off ? 'no' : 'yes'; else if (off) no('non-continuous', 'Motors are sized for continuous duty here. Use the motor worksheet for other duty.'); }
  const cable = has(/\b(?:teck\w*|ac-?90|bx|nmd-?90|romex|loomex|cable tray|armou?red cable)\b/), pipe = CONDUITS.find(([re]) => re.test(t)); if (cable) set.raceway = 'none'; else if (has(/\b(?:no|not in|without) conduit\b/)) set.raceway = 'none'; else if (has(/\bhdpe\b/)) asks.push({ key: 'raceway', text: 'Which HDPE conduit?', options: [['HDPE Schedule 40', 'Schedule 40'], ['HDPE Schedule 80', 'Schedule 80']] }); else if (pipe) set.raceway = pipe[1]; else if (has(/\bconduit\b/)) asks.push({ key: 'raceway', text: 'Which conduit?', options: [['EMT', 'EMT'], ['Rigid PVC conduit', 'Rigid PVC'], ['Rigid metal conduit', 'Rigid metal'], ['none', 'Skip conduit']] });
  if (set.raceway !== 'none' && set.phases !== '1') { if (has(/\b(?:no|without(?: a)?) neutral\b/)) set.neutral = 'no'; else if (has(/\bneutral\b|\b4[- ]wire\b/)) set.neutral = 'yes'; }
  if (/\b(?:two|three|four|five|six|[2-9]|\d\d)(?!\s*-?\s*(?:a|v|hp|kw|ka|m|ft|amps?|volts?|feet|met(?:er|re)s?)\b)\s+(?:[\w.-]+\s+){0,3}motors\b/.test(t) && !group) return { mode, set: {}, asks: [], refused: [], stop: 'This works out one motor at a time. For several on one feeder, use the motor feeder calculator, or say one motor and then "other motors 12 A, 8 A" with a new transformer.' };
  return Object.keys(set).length || asks.length || stop && list.length ? { mode, set, asks, refused, stop } : null;
}
/** Whether the words describe a whole circuit well enough to offer that job from another calculator. */
const wholeCircuit = r => !!r && !r.stop && ['amps', 'volts', 'branchM'].every(k => k in r.set || r.asks.some(a => a.key === k));

const api = { circuitRequest, wholeCircuit, panelRequest, drawingQuestion, understand, quantities, findTools, describe, suggested, fieldUnit, words, showUnit: show, snapshot, reviewContext, workflowExtras,
  TRANSFORMER_HANDOFF, makeTransformerHandoff, validTransformerHandoff,
  ONE_LINE_TRANSFORMER_HANDOFF, makeOneLineTransformerHandoff, validOneLineTransformerHandoff, oneLineTransformerProps,
  CIRCUIT_HANDOFF, transformerCircuitBasis, makeCircuitHandoff, validCircuitHandoff,
  SERVICE_PANEL_HANDOFF, projectServicePanelResult, makeServicePanelHandoff, validServicePanelHandoff };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBAssist = api;
})(typeof globalThis === 'object' ? globalThis : this);
