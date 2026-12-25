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
const clean = s => String(s ?? '').toLowerCase().replace(/[’‘]/g, "'").replace(/[“”″]/g, '"').replace(/\bone[- ]way\b/g, 'oneway').replace(/\b(?:three|3)[\s-]*(?:phase|ph|φ|ø)\b|\b3ø|\b3φ/g, ' 3ph ').replace(/\b(?:single|one|1)[\s-]*(?:phase|ph|φ|ø)\b|\b1ø|\b1φ/g, ' 1ph ');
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
  const s = clean(text), out = [], re = new RegExp('(#\\s*)?(?<![\\w.])(?:(\\d+)[\\s-]+(?=\\d+/\\d+\\s*(?:-\\s*)?(?:in\\b|inch|")))?(\\d[\\d,]*(?:\\.\\d+)?|\\.\\d+)(?:\\s*/\\s*(\\d+(?:\\.\\d+)?))?\\s*-?\\s*(' + NAMES + ')?(?![a-z0-9²])', 'g'); let m;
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
  const change = (f, q, value) => { if (f.kind === 'choice') { const o = optionFor(f, q); return o && { field: f, value: o.value, shown: o.text, from: plain(q) }; } const to = fieldUnit(f), v = value ?? (q.unit && to ? convert(q.value, q.unit, to) : q.value); if (v === null || !Number.isFinite(v)) return null; return { field: f, value: String(v), shown: String(v) + (to ? ' ' + show(to) : '') + (value === undefined && q.unit && to && q.unit !== to ? ` (${plain(q)})` : ''), from: plain(q), note: limit(f, v) }; };
  const accept = (c, i) => { if (taken.has(c.field.id)) return; taken.add(c.field.id); if (i !== undefined) used.add(i); out.changes.push(c); };
  const ask = (text, options) => { const o = options.filter(Boolean); if (o.length === 1) return accept(o[0]); if (o.length) out.questions.push({ text, options: o.slice(0, 6) }); };

  // Plain commands first: "change the load to 40 A", "voltage = 600", "increase the length by 10%", "double the load".
  const command = /\b(?:(change|set|make|increase|decrease|raise|lower|reduce|double|halve)\s+(?:the\s+)?)?([a-z][a-z0-9 ()/-]*?)?\s*(?:\b(to|by)\b|=|\bis\b)\s*(?=(#?\s*\d|\.\d))/g; let m;
  while ((m = command.exec(s))) {
    if (!m[1] && m[3]) continue; const at = m.index + m[0].length, i = list.findIndex(q => q.at >= at - 1 && q.at <= at + 1); if (i < 0 || used.has(i)) continue; const q = list[i], fit = f => f.kind !== 'check' && (f.kind === 'choice' ? !!optionFor(f, q) : q.unit === 'awg' ? false : !q.unit || !fieldUnit(f) || convert(q.value, q.unit, fieldUnit(f)) !== null || (m[3] === 'by' && q.unit === '%'));
    const found = named(fields.filter(fit), m[2] || ''); if (!found.length) continue; const down = /decrease|lower|reduce/.test(m[1] || '');
    const made = found.map(f => { if (m[3] !== 'by') return change(f, q); if (f.kind !== 'number' || f.value === '' || !Number.isFinite(number(f.value))) return null; const now = number(f.value), step = q.unit === '%' && fieldUnit(f) !== '%' ? now * q.value / 100 : q.unit && fieldUnit(f) ? convert(q.value, q.unit, fieldUnit(f)) : q.value; return change(f, q, round(now + (down ? -step : step))); });
    used.add(i); found.length === 1 ? made[0] && accept(made[0], i) : ask(`Which one is ${plain(q)}?`, made);
  }
  for (const x of s.matchAll(/\b(double|halve)\s+(?:the\s+)?([a-z][a-z ]*)/g)) { const f = named(fields.filter(f => f.kind === 'number'), x[2]); if (f.length === 1 && Number.isFinite(number(f[0].value)) && f[0].value !== '') accept(change(f[0], { said: x[0].trim(), unit: '' }, round(number(f[0].value) * (x[1] === 'double' ? 2 : .5)))); }
  for (const x of s.matchAll(/\b(?:turn|switch)\s+(on|off)\s+(?:the\s+)?([a-z][a-z ]*)|\b(tick|untick|check|uncheck)\s+(?:the\s+)?([a-z][a-z ]*)/g)) { const on = x[1] ? x[1] === 'on' : !/^un/.test(x[3]), f = named(fields.filter(f => f.kind === 'check'), x[2] || x[4]); if (f.length === 1) accept({ field: f[0], value: on, shown: on ? 'On' : 'Off', from: x[0] }); }

  // Then numbers with units, best match first.
  const offers = []; list.forEach((q, i) => { if (used.has(i) || (!q.unit && !q.trade)) return; const around = near(s, list, i); for (const f of fields) { if (f.kind === 'check' || taken.has(f.id) || (f.kind === 'number' && (!fieldUnit(f) || !q.unit))) continue; const c = change(f, q); if (c) offers.push({ i, c, n: score(f, around) + (f.kind === 'choice' ? .1 : 0) }); } });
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
/** What an outside assistant is told. Only numbers, choices and what the page itself reported. */
function describe(context, question) {
  const line = f => `- ${f.group ? f.group + ', ' : ''}${f.label}: ${f.kind === 'choice' ? f.options.find(o => String(o.value) === String(f.value))?.text ?? 'not chosen' : f.kind === 'check' ? (f.value ? 'on' : 'off') : f.value === '' ? 'blank' : f.value}`;
  return ['Electrical Workbench calculator: ' + context.name, '', 'Inputs on screen:', ...context.fields.map(line), '', context.results.length ? 'What the calculator reported:' : 'The calculator has not reported a result yet.', ...context.results.map(r => '- ' + r), '',
    'Rules: the calculator\'s own numbers are the only calculated results. Do not work out or change a result yourself. Do not state a Code rule number unless it is shown above; say when something must be checked in the Code. This is planning help, not an approval.',
    'To suggest an input, write one line for each: SET: label = value', '', 'Question: ' + question].join('\n');
}
/** Suggested inputs in an outside assistant's answer, checked against the fields that exist. */
function suggested(answer, fields) {
  const out = []; for (const m of String(answer).matchAll(/^\W*SET:\s*(.+?)\s*=\s*(.+?)\s*$/gim)) { const f = fields.filter(f => f.label.toLowerCase() === m[1].toLowerCase()), one = f.length === 1 ? f[0] : null; if (!one || out.some(c => c.field === one)) continue; if (one.kind === 'choice') { const o = one.options.find(o => o.text.toLowerCase() === m[2].toLowerCase()); if (o) out.push({ field: one, value: o.value, shown: o.text, from: 'ChatGPT' }); } else if (one.kind === 'number') { const c = understand('set ' + one.label.replace(/[^\w ]/g, ' ') + ' to ' + m[2], [one]).changes[0]; if (c) out.push({ ...c, from: 'ChatGPT' }); } } return out;
}
const api = { understand, quantities, findTools, describe, suggested, fieldUnit, words, showUnit: show };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBAssist = api;
})(typeof globalThis === 'object' ? globalThis : this);
