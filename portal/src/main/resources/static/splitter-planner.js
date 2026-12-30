/* Splitters, taps and disconnects: one feeder, any mix of motors, welders, transformers and panels tapped from it.
   Equipment, group and wire values come from offline-calculators.js. This file adds the mix, the tap paths and the disconnects.
   Tap paths follow Rule 14-100 (b) and (c) and Rule 28-110(2) as described in published guidance. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports, calc = node ? require('./offline-calculators.js') : root.EWBOfflineCalculators, T = calc.tables, RATINGS = T.ratings;
  const SWITCHES = [30, 60, 100, 200, 400, 600, 800, 1200, 1600, 2000], SPLITTERS = [60, 100, 125, 200, 225, 400, 600, 800, 1000, 1200, 1600, 2000], SMALL = { copper: { '14 AWG': 15, '12 AWG': 20, '10 AWG': 30 }, aluminum: { '12 AWG': 15, '10 AWG': 25 } };
  const MOTOR = { fuse: ['Time-delay fuses', 1.75, 'TIME_DELAY_FUSE'], breaker: ['Breaker', 2.5, 'INVERSE_TIME_BREAKER'], fast: ['Fast fuses', 3, 'NON_TIME_DELAY_FUSE'] };
  // The factors the welder worksheet uses (Tables 42A and 42C).
  const DUTY = { arc: { 100: 1, 90: .95, 80: .89, 70: .84, 60: .78, 50: .71, 40: .63, 30: .55, 20: .45 }, resistance: { 50: .71, 40: .63, 30: .55, 25: .5, 20: .45, 15: .39, 10: .32, 7.5: .27, 5: .22 } }, GROUP = [1, 1, .85, .7, .6];
  const KINDS = { motor: 'Motor', welder: 'Welder', transformer: 'Transformer', load: 'Panel or other load' };
  const f = (x, d = 1) => x.toLocaleString('en-CA', { maximumFractionDigits: d }), next = (a, list = RATINGS) => list.find(x => x + 1e-9 >= a), below = a => RATINGS.filter(x => x <= a + 1e-9).pop(), sum = list => list.reduce((a, b) => a + b, 0);
  function need(v, name, min, max) { if (typeof v !== 'number' || !Number.isFinite(v)) throw Error('Enter ' + name + ' as one number.'); if (v < min || v > max) throw Error('Check ' + name + ': enter ' + min + ' to ' + max + '.'); return v; }
  const pick = (table, key, name) => { if (!Object.hasOwn(table, key)) throw Error('Choose ' + name + '.'); return table[key]; };

  /** Smallest wire that carries the amps. Above 500 kcmil it goes to equal sets of 1/0 or larger. hold: the device this small wire must not exceed. */
  function wire(amps, metal, factor, name, chosen, hold = 0) {
    const table = T[metal], small = SMALL[metal], ok = r => !(small[r[0]] < hold);
    if (chosen) { const [, n, size] = /^(?:(\d+) × )?(.+)$/.exec(chosen), row = table.find(r => r[0] === size); if (!row) throw Error('Pick the wire ' + name + ' again.'); const sets = Number(n) || 1; return { size: chosen, sets, metal, ampacity: row[1] * factor * sets, fits: row[1] * factor * sets + 1e-9 >= amps && ok(row), own: true }; }
    for (let sets = 1; sets <= 8; sets++) for (const row of table) { if (parseInt(row[0], 10) > 500 && /kcmil/.test(row[0])) break; if (sets > 1 && !/\/0|kcmil/.test(row[0])) continue; if (row[1] * factor * sets + 1e-9 >= amps && ok(row)) return { size: (sets > 1 ? sets + ' × ' : '') + row[0], sets, metal, ampacity: row[1] * factor * sets, fits: true }; }
    throw Error('No listed wire carries ' + f(amps) + ' A ' + name + '.');
  }

  /** What one piece of equipment needs by itself, before any tap rule. */
  function equipment(t, i, s) {
    const name = String(t.name || '').trim() || KINDS[t.type] + ' ' + (i + 1), of = ' for ' + name, e = { name, type: t.type, notes: [] };
    if (t.type === 'motor') {
      const [, usual, plain] = pick(MOTOR, t.protect, 'the protection' + of), factor = t.ocf ? need(t.ocf, 'the overcurrent factor' + of, 1, 17) : usual, code = t.code || plain, a = need(t.amps, 'the current' + of, .1, 1500), duty = need(t.duty, 'the duty factor' + of, .5, 5), one = calc.calculate('motor', { flc: a, conductorFactor: duty, ocpdFactor: factor, ocpdDeviceType: code, motorFailsToStart: t.fails === true });
      Object.assign(e, { load: a, need: a * duty, max: one.branchOcpdStandardA, limit: Math.max(15, a * factor), why: t.why || `${Math.round(factor * 100)}% of ${f(a)} A, size at or below`, breaker: t.protect === 'breaker', least: a * (t.discFactor || 1.15), duty, factor });
    } else if (t.type === 'welder') {
      const a = need(t.amps, 'the current' + of, .1, 1500), table = pick(DUTY, t.kind, 'the welder type' + of), k = pick(table, String(t.dutyCycle), 'the duty cycle' + of), times = t.kind === 'arc' ? 2 : 3;
      Object.assign(e, { load: a * k, rated: a, need: a * k, breaker: t.disc === 'breaker', least: 0, times, arc: t.kind === 'arc' });
    } else if (t.type === 'transformer') {
      const kva = need(t.kva, 'the kVA' + of, .1, 3000), one = calc.calculate('transformer', { kva, primaryVoltage: s.volts, secondaryVoltage: need(t.secondary, 'the secondary voltage' + of, 1, 1000), phases: s.phases === 1 ? 1 : Number(t.phases) });
      if (!one.primaryOcpdStandardA) throw Error(name + ' is too small for the 125% method. Size its protection from Rule 26-254.');
      Object.assign(e, { load: one.primaryCurrentA, need: one.requiredPrimaryAmpacityA, max: one.primaryOcpdStandardA, why: '125% of ' + f(one.primaryCurrentA) + ' A, size at or below', breaker: t.disc === 'breaker', least: 0, secondary: one.secondaryCurrentA, secondaryNeed: one.requiredSecondaryAmpacityA, secondaryMax: one.secondaryOcpdStandardA });
    } else {
      const a = need(t.amps, 'the current' + of, .1, 2000); Object.assign(e, { load: a, need: t.continuous ? a * 1.25 : a, breaker: t.disc === 'breaker', least: 0, why: t.continuous ? f(a) + ' A × 1.25, next size up' : 'next size at or above the load' });
    }
    const own = t.device === null || t.device === undefined ? null : need(t.device, 'the fuse or breaker' + of, 1, 6000);
    if (own !== null && !RATINGS.includes(own)) throw Error('Check the fuse or breaker' + of + ': ' + own + ' A is not a standard size.');
    if (t.type === 'load') { e.device = own ?? next(e.need); e.wire = wire(Math.max(e.device, e.need), s.metal, s.factor, of.trim(), t.branch, e.device); if (e.device < e.need - 1e-9) e.notes.push(['bad', `${e.device} A is too small. It needs ${f(e.need)} A.`]); }
    else {
      e.wire = wire(e.need, s.metal, s.factor, of.trim(), t.branch);
      if (t.type === 'welder') { const w = calc.calculate('welder-worksheet', { kva: e.rated * s.volts / 1000, voltage: s.volts, dutyFactor: e.load / e.rated, type: e.arc ? 'TRANSFORMER_ARC' : 'RESISTANCE', selectedConductorAmpacity: e.wire.ampacity }); e.max = w.startingOutcomeA; e.limit = Math.min(e.rated * e.times, w.subrule2CommonA); e.why = `the lower of ${e.times * 100}% of the welder’s rated current and ${e.times * 100}% of its wire`; }
      if (t.type === 'welder' && e.max === null) {
        const message = `No fuse or breaker in this app’s list, which starts at 15 A, is within the ${f(e.limit)} A limit for ${name}. A smaller fuse may be needed. Check the welder’s manual and your Code book.`;
        if (!s.allowUnlistedProtection) throw Error(message);
        return { ...e, device: null, switch: null, unlistedProtection: true, why: message, notes: [['bad', message]] };
      }
      e.device = own ?? e.max; if (e.device > e.max) e.notes.push(['bad', `${e.device} A is over the usual limit of ${e.max} A.`]); if (e.device < e.load - 1e-9) e.notes.push(['bad', `${e.device} A is less than its ${f(e.load)} A load.`]);
    }
    if (!e.wire.fits) e.notes.push(['bad', `Its ${e.wire.size} wire is too small. It needs ${f(Math.max(e.need, e.type === 'load' ? e.device : 0))} A.`]);
    e.switch = e.breaker ? e.device : next(Math.max(e.device, e.least), SWITCHES); if (!e.switch) throw Error('No common disconnect is large enough' + of + '.');
    return e;
  }

  /** Which tap rule gives the smallest wire from the splitter to the disconnect. s: the main and the feeder ampacity. */
  function path(t, e, s) {
    const m = need(t.metres, 'the tap length for ' + e.name, 0, 1000), motor = e.type === 'motor', third = s.feedAmpacity / 3, base = Math.max(e.need, motor ? 0 : e.device), ends = motor ? 0 : e.switch, metal = t.run === 'metal', covered = metal || t.run === 'plastic' || t.run === 'guarded', paths = [];
    if (m <= 3 && (metal || (!motor && t.run === 'plastic'))) paths.push({ id: 'short', amps: Math.max(base, ends), rule: motor ? 'Rule 28-110(2)(a)' : 'Rule 14-100(b)', why: '3 m or less in ' + (metal ? 'metal' : 'conduit') });
    if (m <= 7.5 && covered) paths.push({ id: 'third', amps: Math.max(base, third), rule: motor ? 'Rule 28-110(2)(b)' : 'Rule 14-100(c)', why: '7.5 m or less, at least one-third of the feeder' });
    const full = { id: 'full', amps: Math.max(base, Math.min(s.main, s.feedAmpacity)), rule: 'Rule 14-100(a)', why: s.main <= base + 1e-9 || s.main < s.feedAmpacity ? 'the main already protects this wire' : 'full size, same as the feeder' }; paths.push(full); paths.sort((a, b) => a.amps - b.amps);
    return { ...paths[0], metres: m, longer: paths[0].id === 'full' && full.amps > Math.max(base, third) + 1e-9 };
  }
  /** The wire from the splitter to the disconnect. */
  function tapPath(t, e, s) {
    const p = path(t, e, s), m = p.metres, w = wire(p.amps, s.metal, s.factor, 'to the disconnect for ' + e.name, t.tap, e.type === 'motor' ? 0 : e.device), notes = [];
    if (!w.fits) notes.push(['bad', `The ${w.size} tap is too small. It needs ${f(p.amps)} A (${p.rule}).`]);
    if (p.longer) notes.push(['warn', m > 7.5 ? 'This tap is over 7.5 m, so it stays full size. A disconnect closer to the splitter allows smaller wire.' : t.run === 'open' ? 'This tap is not protected from damage, so it stays full size.' : 'This tap stays full size.']);
    return { id: p.id, amps: p.amps, rule: p.rule, why: p.why, metres: m, wire: w, notes };
  }

  /** One load on a feeder or splitter that is already there: its tap, its disconnect and the wire after it. */
  function one(i) {
    const s = { volts: need(i.volts, 'the voltage', 100, 750), phases: i.phases, metal: i.metal, factor: need(i.factor ?? 100, 'the wire correction', 10, 100) / 100 }; pick(T, i.metal, 'the wire metal');
    const e = equipment(i.tap, 0, s), known = i.feedAmpacity === null || i.feedAmpacity === undefined ? null : need(i.feedAmpacity, 'the feeder ampacity', 1, 10000), main = need(i.main ?? known, 'the feeder fuse or breaker', 15, 6000);
    const feeder = known !== null ? { size: null, ampacity: known, fits: true } : wire(main, i.metal, s.factor, 'for the feeder', i.feeder, main); s.main = main; s.feedAmpacity = feeder.ampacity;
    if (known === null && !RATINGS.includes(main)) throw Error('Check the feeder fuse or breaker: ' + main + ' A is not a standard size.');
    if (Math.min(main, feeder.ampacity) < e.need - 1e-9) e.notes.push(['bad', `The feeder is good for ${f(Math.min(main, feeder.ampacity))} A. This load alone needs ${f(e.need)} A.`]); else if (main < e.device) e.notes.push(['warn', `The ${f(main)} A feeder protection is smaller than this ${e.device} A device, so it may trip first.`]);
    if (!feeder.fits) e.notes.push(['warn', `Check that the ${main} A fuse or breaker can protect a ${feeder.size} feeder.`]);
    e.tap = tapPath(i.tap, e, s); e.notes.push(...e.tap.notes); return { ...s, feeder, taps: undefined, ...e, input: i, bad: e.notes.some(n => n[0] === 'bad') };
  }

  /** Lights shared over branch circuits, then over the phases as evenly as whole fixtures allow. poles: lines the panel has. */
  function lighting(i) {
    const n = need(i.count, 'how many lights', 1, 10000), watts = need(i.watts, 'the watts', .1, 5000), pf = need(i.pf, 'the power factor', .3, 1), volts = need(i.volts, 'the light voltage', 100, 750), breaker = need(i.breaker, 'the breaker', 15, 100), each = watts / pf / volts;
    if (n % 1) throw Error('Enter a whole number of lights.');
    const most = Math.floor(breaker * .8 / each + 1e-9); if (!most) throw Error('One light is more than 80% of that breaker. Use a larger circuit.');
    const circuits = Math.ceil(n / most), on = Array.from({ length: circuits }, (_, k) => Math.floor(n / circuits) + (k < n % circuits ? 1 : 0)), lines = Array(i.poles).fill(0); on.forEach((c, k) => { lines[k % i.poles] += c; });
    return { each, most, circuits, on, perCircuit: on[0] * each, lines: lines.map(c => c * each), amps: Math.max(...lines) * each, va: n * watts / pf, watts: n * watts };
  }

  function calculate(i) {
    const s = { volts: need(i.volts, 'the voltage', 100, 750), phases: i.phases, metal: i.metal, factor: need(i.factor, 'the wire correction', 10, 100) / 100, layout: i.layout }; pick(T, i.metal, 'the wire metal'); if (!i.taps.length) throw Error('Add at least one piece of equipment.'); if (i.taps.length > 24) throw Error('Use 24 taps or fewer.');
    const taps = i.taps.map((t, n) => ({ ...equipment(t, n, s), input: t })), of = k => taps.filter(t => t.type === k), motors = of('motor'), welders = of('welder'), arcs = welders.filter(w => w.arc).map(w => w.need).sort((a, b) => b - a), xfmrs = of('transformer').map(x => x.load), parts = [];
    let group = null;
    if (motors.length) { group = calc.calculate('multi-motor-detailed', { motors: motors.map(m => ({ flc: m.load, continuous: m.duty === 1.25, dutyFactor: m.duty, branchOcpdFactor: m.factor })) }); parts.push(['Motors', group.splitterSupplyAmpacityA, 'Rule 28-108: 125% of the largest continuous motor plus the rest']); }
    if (arcs.length) parts.push(['Arc welders', sum(arcs.map((a, n) => a * GROUP[Math.min(n, 4)])), 'Rule 42-006(2): 100, 100, 85, 70, then 60%']);
    const spot = welders.filter(w => !w.arc); if (spot.length) parts.push(['Resistance welders', sum(spot.map(w => w.need)), 'duty current, all at 100%']);
    if (xfmrs.length) parts.push(['Transformers', sum(xfmrs) + Math.max(...xfmrs) * .25, 'Rule 26-256: 125% of the largest plus the rest']);
    const loads = of('load'); if (loads.length) parts.push(['Panels and other loads', sum(loads.map(l => l.need)), 'load, with continuous loads at 125%']);
    const other = i.other ? need(i.other, 'the other load', 0, 10000) : 0; if (other) parts.push(['Other load', other, 'runs at the same time']); // on the feeder, but not tapped here
    const supply = sum(parts.map(p => p[1])), biggest = Math.max(...taps.map(t => t.device)), starters = [...motors, ...welders], checks = [], add = (level, text) => checks.push({ level, text });
    // The most the main may be when motors or welders are on it: the highest branch limit plus the running current of everything else.
    const most = starters.length ? Math.max(...starters.map(x => x.limit + sum(taps.filter(t => t !== x).map(t => t.type === 'load' ? t.need : t.load)) + other)) : null, ceiling = most === null ? null : below(most), own = i.main === null || i.main === undefined ? null : need(i.main, 'the main fuse or breaker', 15, 6000);
    if (own !== null && !RATINGS.includes(own)) throw Error('Check the main: ' + own + ' A is not a standard size.');
    let main = own ?? next(Math.max(supply, biggest)); if (!main) throw Error('This is larger than the listed fuses and breakers.'); if (own === null && ceiling && main > ceiling && ceiling >= supply) main = ceiling;
    const feedNeed = starters.length ? Math.max(supply, own === null ? 0 : Math.min(supply, own)) : Math.max(supply, main), feeder = wire(feedNeed, i.metal, s.factor, 'for the feeder', i.feeder, starters.length ? 0 : main), over = next(feeder.ampacity);
    if (!feeder.fits) add('bad', `The ${feeder.size} feeder is good for ${f(feeder.ampacity)} A. It needs ${f(feedNeed)} A.`);
    if (main < supply - 1e-9) add('bad', `The ${main} A main is less than the ${f(supply)} A these taps need.`);
    if (ceiling ? main > ceiling && main > over : main > over) add('bad', ceiling ? `The ${main} A main is over the ${ceiling} A limit for this group.` : `The ${main} A main is too large for a ${f(feeder.ampacity)} A feeder.`);
    if (main < biggest) add('warn', `The ${main} A main is smaller than the ${biggest} A device on one tap, so the main may trip first.`);
    const rating = i.layout === 'feeder' ? null : i.splitter ?? next(Math.max(main, supply), SPLITTERS); if (rating === undefined) throw Error('No common splitter is large enough. Use a switchboard or split the load.');
    if (rating !== null) { need(rating, 'the splitter rating', 15, 6000); if (rating < main) add('bad', `The ${f(rating)} A splitter is smaller than its ${main} A main.`); }
    Object.assign(s, { main, feedAmpacity: feeder.ampacity }); for (const t of taps) { t.tap = tapPath(t.input, t, s); t.notes.push(...t.tap.notes); }
    if (motors.length) add('do', 'Keep each motor’s disconnect in sight of the motor and its controller, or check Rule 28-604.');
    if (of('transformer').length) add('do', 'Protect each transformer’s secondary too. A tap run straight to a transformer with no disconnect uses Rule 14-100(f), which this tool does not check.');
    if (welders.length) add('do', 'A welder with no built-in switch needs its own disconnect, large enough for its fuse or breaker (Rule 42-010).');
    add('do', rating === null ? 'Make each tap in a box or fitting approved for the wire sizes.' : `Pick a splitter with room for ${taps.length} taps${feeder.sets > 1 ? ` and ${feeder.sets} feeder sets` : ''} on each bar, and lugs that take every size.`);
    add('do', 'Check that the ' + (rating === null ? '' : 'splitter, ') + 'disconnects and fuses can take the available fault current.');
    add('do', 'Check voltage drop on long runs, and label every disconnect.');
    return { ...s, taps, parts, supply, most, ceiling, feeder, feedNeed, rating, checks, bad: checks.concat(taps.flatMap(t => t.notes.map(([level]) => ({ level })))).some(c => c.level === 'bad'), input: i };
  }
  const disc = t => (t.breaker ? t.device + ' A breaker' : t.switch + ' A switch, ' + t.device + ' A fuses');
  function report(r) {
    const mark = { ok: 'OK', bad: 'FIX', warn: 'CHECK', do: 'TO DO' }, t = [`Supply: ${f(r.volts)} V, ${r.phases}-phase`, `Main: ${r.main} A`, `Feeder: ${r.feeder.size} ${r.metal}, ${f(r.feeder.ampacity)} A`, r.rating === null ? 'Taps along the feeder' : `Splitter: ${f(r.rating)} A or larger`, '', 'Feeder load', ...r.parts.map(p => `  ${p[0]}: ${f(p[1])} A (${p[2]})`), `  Total: ${f(r.supply)} A`]; if (r.ceiling) t.push(`Main, at most: ${f(r.most)} A, so ${r.ceiling} A (largest motor or welder device limit plus the other loads)`);
    for (const x of r.taps) { t.push('', x.name + ' (' + KINDS[x.type].toLowerCase() + ')', `  Load: ${f(x.load)} A${x.type === 'welder' ? ` after duty cycle, rated ${f(x.rated)} A` : ''}`, `  Tap: ${x.tap.wire.size}, ${f(x.tap.metres)} m, needs ${f(x.tap.amps)} A. ${x.tap.rule}: ${x.tap.why}`, `  Disconnect: ${disc(x)}${x.why ? ' (' + (x.input.device ? 'limit: ' + (x.max ?? next(x.need)) + ' A, ' : '') + x.why + ')' : ''}`, `  Wire to it: ${x.wire.size}, needs ${f(x.type === 'load' ? Math.max(x.device, x.need) : x.need)} A`); if (x.type === 'transformer') t.push(`  Secondary: ${f(x.secondary)} A. Wire ${f(x.secondaryNeed)} A or more${x.secondaryMax ? ', device up to ' + x.secondaryMax + ' A' : ''}`); for (const [l, n] of x.notes) t.push('  ' + mark[l] + ': ' + n); }
    t.push('', ...r.checks.map(c => mark[c.level] + ': ' + c.text), '', `Wire is ${r.metal}, 75 °C planning values${r.factor < 1 ? ', corrected to ' + f(r.factor * 100) + '%' : ''}. Short taps to anything but a motor are sized for the disconnect’s full rating.`); return t.join('\n');
  }
  const api = { below, calculate, one, lighting, equipment, path, report, disc, wire, next, fmt: f, DUTY, KINDS, MOTOR, SWITCHES, SPLITTERS }; if (node) { module.exports = api; return; }
  root.EWBSplitter = api; if (!root.document.getElementById('taps') || !root.document.getElementById('supply')) return; // the load pages and the one-line use the sizing only

  /* ---- the page ---- */
  const R = root.EWBSaved, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), DRAFT = 'ewb.splitterPlanner.draft.v1', INBOX = 'ewb.splitterPlanner.add.v1', TOOL = 'splitter-planner';
  const blank = { name: '', type: 'load', amps: '30', duty: '1.25', protect: 'fuse', kind: 'arc', dutyCycle: '60', kva: '45', secondary: '208', phases: '3', continuous: false, disc: 'fused', device: '', metres: '2', run: 'metal', tap: '', branch: '' }, tapOf = o => ({ ...blank, ...o });
  const example = () => ({ volts: '600', phases: '3', metal: 'copper', factor: '100', layout: 'splitter', main: '', splitter: '', feeder: '', taps: [tapOf({ type: 'motor', name: 'Pump', amps: '27' }), tapOf({ type: 'welder', name: 'Welder', amps: '40', metres: '3' }), tapOf({ type: 'transformer', name: 'Lighting transformer', kva: '45', metres: '5' }), tapOf({ name: 'Unit heater', amps: '30', continuous: true })] });
  const keep = (base, d) => Object.fromEntries(Object.entries(base).map(([k, v]) => [k, typeof d?.[k] === typeof v ? d[k] : v]));
  let state = example(), result = null, openRow = -1; const opened = new Set();
  const take = d => { if (!d || !Array.isArray(d.taps) || !d.taps.length || d.taps.length > 24) return; const top = { ...example() }; delete top.taps; state = { ...keep(top, d), taps: d.taps.map(t => keep(blank, t)) }; };
  const say = (s, bad) => { $('message').textContent = s; $('message').className = 'hint' + (bad ? ' badText' : ''); };
  let arrived = '';
  try { const saved = JSON.parse(root.localStorage.getItem(DRAFT)); take(saved); const box = JSON.parse(root.localStorage.getItem(INBOX)); root.localStorage.removeItem(INBOX);
    if (box && Array.isArray(box.taps) && box.taps.length) { const extra = box.taps.slice(0, 12).filter(t => Object.hasOwn(KINDS, t?.type)).map(t => keep(blank, t)); if (!saved) { state.taps = []; } if (state.taps.length + extra.length > 24) arrived = 'There is no room for more taps. Remove some first.'; else { if (typeof box.volts === 'string' && !state.taps.length) state.volts = box.volts; const other = typeof box.volts === 'string' && box.volts !== state.volts; state.taps.push(...extra); openRow = state.taps.length - extra.length; arrived = `Added ${extra.length === 1 ? extra[0].name || KINDS[extra[0].type].toLowerCase() : extra.length + ' items'}. Check the tap length.${other ? ` It was worked out at ${box.volts} V, but this splitter is ${state.volts} V.` : ''}`; } }
  } catch (e) { /* start from the example */ }

  const input = (at, k, text, v, wide, mode = 'decimal', hint = '') => `<label class="field${wide ? ' wide' : ''}"><span>${text}</span><input ${at} data-k="${k}" type="text" inputmode="${mode}" autocomplete="off" maxlength="60" placeholder="${esc(hint)}" value="${esc(v)}"></label>`;
  const choose = (at, k, text, list, v, wide) => `<label class="field${wide ? ' wide' : ''}"><span>${text}</span><select ${at} data-k="${k}">${list.map(([x, t]) => `<option value="${esc(x)}"${String(v) === x ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const sizes = (metal, sets) => [['', 'Smallest that fits'], ...T[metal].map(r => [r[0], r[0]]), ...(sets ? [2, 3, 4].flatMap(n => T[metal].filter(r => /\/0|[2-5]\d0 kcmil/.test(r[0]) && parseInt(r[0], 10) <= 500).map(r => [n + ' × ' + r[0], n + ' × ' + r[0]])) : [])], METALS = [['copper', 'Copper'], ['aluminum', 'Aluminum']];
  function supplyInputs() { const at = 'data-top="1"', s = state; $('supply').innerHTML = input(at, 'volts', 'Voltage (V)', s.volts) + choose(at, 'phases', 'Phases', [['3', 'Three'], ['1', 'Single']], s.phases) + choose(at, 'layout', 'Taps are made', [['splitter', 'In a splitter'], ['feeder', 'Along the feeder']], s.layout) + choose(at, 'metal', 'Wire metal', METALS, s.metal); $('more').innerHTML = input(at, 'main', 'Main fuse or breaker (A)', s.main, 0, 'decimal', 'Work it out') + (s.layout === 'splitter' ? input(at, 'splitter', 'Splitter rating (A)', s.splitter, 0, 'decimal', 'Work it out') : '') + choose(at, 'feeder', 'Feeder wire', sizes(s.metal, true), s.feeder) + input(at, 'factor', 'Wire correction (%)', s.factor); }
  const outline = (t, i) => { const x = result?.taps[i]; return `<b>${esc(t.name || KINDS[t.type])}</b> <span class="soft">${t.type === 'transformer' ? esc(t.kva || '?') + ' kVA' : esc(t.amps || '?') + ' A'}${x ? ', ' + esc(disc(x)) : ''}</span>`; };
  function tapInputs() {
    $('taps').innerHTML = state.taps.map((t, i) => { const at = `data-i="${i}"`, m = t.type === 'motor', w = t.type === 'welder', x = t.type === 'transformer';
      return `<details class="load" data-row="${i}" ${i === openRow ? 'open' : ''}><summary><span data-outline="${i}">${outline(t, i)}</span></summary><div class="fields">${input(at, 'name', 'Name', t.name, 0, 'text')}${choose(at, 'type', 'Type', Object.entries(KINDS), t.type)}
      ${x ? input(at, 'kva', 'Size (kVA)', t.kva) + input(at, 'secondary', 'Secondary voltage (V)', t.secondary) + (state.phases === '3' ? choose(at, 'phases', 'Phases', [['3', 'Three'], ['1', 'Single']], t.phases) : '') : input(at, 'amps', w ? 'Rated input (A)' : m ? 'Motor current (A)' : 'Load (A)', t.amps)}
      ${m ? choose(at, 'protect', 'Protected by', Object.entries(MOTOR).map(([k, v]) => [k, v[0]]), t.protect) + input(at, 'duty', 'Duty factor', t.duty) : choose(at, 'disc', 'Disconnect', [['fused', 'Fused switch'], ['breaker', 'Breaker']], t.disc)}${w ? choose(at, 'kind', 'Welder type', [['arc', 'Arc or inverter'], ['resistance', 'Resistance (spot)']], t.kind) + choose(at, 'dutyCycle', 'Duty cycle', Object.keys(DUTY[t.kind]).sort((a, b) => b - a).map(k => [k, k + '%']), t.dutyCycle) : ''}
      ${input(at, 'metres', 'Splitter to disconnect (m)', t.metres)}${choose(at, 'run', 'That run is in', [['metal', 'Metal conduit or armoured cable'], ['plastic', 'Plastic conduit'], ['guarded', 'Protected some other way'], ['open', 'Not protected']], t.run)}${t.type === 'load' ? `<label class="check"><input type="checkbox" ${at} data-k="continuous"${t.continuous ? ' checked' : ''}>Continuous load (125%)</label>` : ''}</div>
      ${m ? '<p class="hint">Use 1.25 for a motor that runs steadily. For others, use the factor from Table 27.</p>' : ''}<details data-part="own${i}"${opened.has('own' + i) ? ' open' : ''}><summary>Use what is already there</summary><div class="fields">${input(at, 'device', 'Fuse or breaker (A)', t.device, 0, 'decimal', 'Work it out')}${choose(at, 'tap', 'Tap wire', sizes(state.metal), t.tap)}${choose(at, 'branch', 'Wire after the disconnect', sizes(state.metal), t.branch, true)}</div></details>
      <div class="actions"><button type="button" data-copy="${i}">Duplicate</button><button type="button" data-drop="${i}">Remove</button></div></details>`; }).join('');
  }
  function picture(r) {
    const H = 66, top = 92, end = top + r.taps.length * H, sp = r.rating !== null, x = 28, short = w => w.size.replace(' AWG', '').replace(' kcmil', ' k'), cut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
    const icon = { motor: (a, b) => `<circle cx="${a}" cy="${b}" r="15" class="body"/><text x="${a}" y="${b + 5}" text-anchor="middle" class="num">M</text>`, welder: (a, b) => `<rect x="${a - 15}" y="${b - 15}" width="30" height="30" rx="4" class="body"/><path d="M${a + 3},${b - 10}l-9,12h7l-3,9l9,-12h-7z" class="solid"/>`, transformer: (a, b) => `<circle cx="${a - 6}" cy="${b}" r="10" class="line"/><circle cx="${a + 6}" cy="${b}" r="10" class="line"/>`, load: (a, b) => `<rect x="${a - 12}" y="${b - 16}" width="24" height="32" rx="3" class="body"/><path d="M${a - 6},${b - 8}h12M${a - 6},${b}h12M${a - 6},${b + 8}h12" class="thin"/>` };
    const rows = r.taps.map((t, i) => { const y = top + i * H + 30, bad = t.notes.some(n => n[0] === 'bad'); return `<path d="M${sp ? 44 : x},${y}H128M176,${y}H226" class="wire"/>${sp ? '' : `<circle cx="${x}" cy="${y}" r="4" class="solid"/>`}<text x="86" y="${y - 8}" text-anchor="middle" class="num">${short(t.tap.wire)}</text><text x="86" y="${y + 18}" text-anchor="middle" class="soft">${f(t.tap.metres)} m</text><rect x="128" y="${y - 18}" width="48" height="36" rx="4" class="${bad ? 'mark' : 'body'}"/><text x="152" y="${y + 5}" text-anchor="middle" class="${bad ? 'onText' : 'num'}">${t.device} A</text><text x="201" y="${y - 8}" text-anchor="middle" class="num">${short(t.wire)}</text>${icon[t.type](243, y)}<text x="264" y="${y - 1}">${esc(cut(t.name, 13))}</text><text x="264" y="${y + 15}" class="soft">${t.type === 'transformer' ? esc(t.input.kva) + ' kVA' : f(t.type === 'welder' ? t.rated : t.load) + ' A'}</text>`; }).join('');
    return `<svg viewBox="0 0 360 ${end + 10}" role="img" aria-label="${esc(`${r.main} amp main feeding ${sp ? 'a splitter with ' : ''}${r.taps.length} taps: ${r.taps.map(t => `${t.name}, ${t.tap.wire.size} to a ${disc(t)}, then ${t.wire.size}`).join('; ')}.`)}"><rect x="4" y="8" width="48" height="36" rx="4" class="body"/><text x="28" y="31" text-anchor="middle" class="num">${r.main} A</text><text x="62" y="24">Main</text><text x="62" y="41" class="num">${esc(r.feeder.size)} feeder, ${r.metal}</text>${sp ? `<path d="M${x},44V72" class="wire"/><rect x="12" y="72" width="32" height="${end - 72}" rx="5" class="body"/><path d="M20,82V${end - 10}M28,82V${end - 10}M36,82V${end - 10}" class="line"/><text x="62" y="60" class="soft">${f(r.rating)} A splitter</text>` : `<path d="M${x},44V${end - 20}" class="wire"/>`}<text x="152" y="84" text-anchor="middle" class="soft">Disconnect</text>${rows}</svg>`;
  }
  const num = v => { const x = R.number(v); return x === null ? NaN : x; }, maybe = v => v.trim() ? num(v) : null;
  function render() {
    result = null; let error = ''; const s = state;
    try { result = calculate({ volts: num(s.volts), phases: Number(s.phases), metal: s.metal, factor: num(s.factor), layout: s.layout, main: maybe(s.main), splitter: s.layout === 'splitter' ? maybe(s.splitter) : null, feeder: s.feeder, taps: s.taps.map(t => ({ ...t, amps: num(t.amps), duty: num(t.duty), kva: num(t.kva), secondary: num(t.secondary), metres: num(t.metres), device: maybe(t.device) })) }); } catch (e) { error = e.message; }
    const r = result, a = $('answer'); a.className = 'answer' + (error || r.bad ? ' error' : ''); a.innerHTML = error ? `<strong>${esc(error)}</strong>` : `<strong>${r.main} A main${r.rating === null ? '' : ', ' + f(r.rating) + ' A splitter'}</strong><span>${esc(r.feeder.size)} ${r.metal} feeder${r.bad ? '. Fix the marked items' : ''}</span>`;
    $('picture').innerHTML = r ? picture(r) : ''; $('tiles').innerHTML = r ? [['Feeder needs', f(r.feedNeed) + ' A'], ['Feeder wire carries', f(r.feeder.ampacity) + ' A'], ...(r.ceiling ? [['Main, at most', r.ceiling + ' A']] : []), ['One-third tap', f(r.feeder.ampacity / 3) + ' A']].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('') : '';
    const words = { bad: 'Fix', warn: 'Check', ok: 'OK', do: 'To do' }, order = ['bad', 'warn', 'ok', 'do'];
    $('rows').innerHTML = r ? `<table class="taps"><thead><tr><th>Equipment</th><th>Tap wire</th><th>Disconnect</th><th>Wire after it</th></tr></thead><tbody>${r.taps.map(t => `<tr><th>${esc(t.name)}</th><td data-h="Tap wire"><b>${esc(t.tap.wire.size)}</b><small>${t.tap.why}</small></td><td data-h="Disconnect"><b>${disc(t)}</b></td><td data-h="Wire after it"><b>${esc(t.wire.size)}</b></td></tr>`).join('')}</tbody></table>` : '';
    $('alerts').innerHTML = r ? [...r.taps.flatMap(t => t.notes.map(([level, text]) => ({ level, text: t.name + ': ' + text }))), ...r.checks].sort((p, q) => order.indexOf(p.level) - order.indexOf(q.level)).map(c => `<li class="${c.level === 'do' ? '' : c.level}"><b>${words[c.level]}:</b> ${esc(c.text)}</li>`).join('') : '';
    $('math').textContent = r ? report(r) : ''; $('save').disabled = $('copy').disabled = $('draw').disabled = !r; for (const o of document.querySelectorAll('[data-outline]')) o.innerHTML = outline(state.taps[o.dataset.outline], Number(o.dataset.outline));
    try { root.localStorage.setItem(DRAFT, JSON.stringify(state)); } catch (e) { /* the answer still shows */ }
  }
  const draw = () => { supplyInputs(); tapInputs(); render(); };
  const shelf = R.open('designReports', saved, m => { $('where').textContent = m; });
  function saved() { const rows = shelf.list().filter(r => r.tool === TOOL).sort((a, b) => String(b.saved).localeCompare(String(a.saved))); $('designs').innerHTML = rows.length ? rows.map(r => { const id = esc(r._syncId || r.id); return `<details><summary>${esc(String(r.saved || '').slice(0, 10))} ${esc(r.title || 'Splitter')}</summary><pre>${esc(r.result || '')}</pre><div class="actions"><button type="button" data-open="${id}">Open</button><button type="button" data-delete="${id}">Delete</button></div></details>`; }).join('') : '<p class="hint">Nothing saved yet.</p>'; }
  const act = fn => { try { fn(); saved(); } catch (e) { say(R.storageError(e), true); } }, tool = $('utility-tool');
  tool.addEventListener('toggle', e => { const d = e.target.dataset || {}; if (d.part) opened[e.target.open ? 'add' : 'delete'](d.part); else if (d.row !== undefined) { if (e.target.open) openRow = Number(d.row); else if (openRow === Number(d.row)) openRow = -1; } }, true);
  tool.addEventListener('input', e => {
    const d = e.target.dataset, k = d.k; if (!k) return; const t = d.top ? state : state.taps[d.i], v = e.target.type === 'checkbox' ? e.target.checked : e.target.value; t[k] = v; say('');
    if (d.top && k === 'metal') { state.feeder = ''; for (const x of state.taps) x.tap = x.branch = ''; } if (k === 'type') { t.device = t.tap = t.branch = ''; if (!t.name || Object.values(KINDS).includes(t.name)) t.name = KINDS[v]; } if (k === 'kind') t.dutyCycle = v === 'arc' ? '60' : '30';
    if (['type', 'kind'].includes(k) || (d.top && ['metal', 'phases', 'layout'].includes(k))) { const again = `[data-k="${k}"]${d.top ? '[data-top]' : `[data-i="${d.i}"]`}`; supplyInputs(); tapInputs(); document.querySelector(again).focus(); } render();
  });
  const words = n => n + (n === 1 ? ' tap' : ' taps');
  tool.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, room = () => state.taps.length < 24 || (say('24 taps is the most this tool draws.', true), false);
    if (d.add) { if (!room()) return; state.taps.push(tapOf({ type: d.add, name: KINDS[d.add] + ' ' + (state.taps.length + 1) })); openRow = state.taps.length - 1; draw(); document.querySelector(`[data-row="${openRow}"] input`).focus(); }
    else if (d.copy) { if (!room()) return; const i = Number(d.copy), t = state.taps[i]; state.taps.splice(i + 1, 0, { ...t, name: (t.name || KINDS[t.type]) + ' copy' }); openRow = i + 1; opened.clear(); draw(); }
    else if (d.drop) { if (state.taps.length === 1) return say('Keep at least one tap.', true); state.taps.splice(Number(d.drop), 1); openRow = -1; opened.clear(); draw(); }
    else if (b.id === 'reset') { state = example(); openRow = -1; opened.clear(); draw(); say('Started over with the example.'); }
    else if (b.id === 'draw') { try { root.localStorage.setItem('ewb.oneLine.add.v1', JSON.stringify({ ...state, fresh: true })); root.location.href = '/one-line.html'; } catch (x) { say(R.storageError(x), true); } }
    else if (b.id === 'save') act(() => { shelf.add({ saved: R.stamp(), tool: TOOL, title: `${state.layout === 'splitter' ? 'Splitter' : 'Feeder'}, ${result.main} A, ${words(result.taps.length)}`, result: report(result), inputs: JSON.stringify(state) }); say('Saved. It can go in the calculation report.'); })
    else if (b.id === 'copy') { const done = ok => say(ok ? 'Copied.' : 'Copy is not available here. Open “How this was worked out” and select the text.'); if (root.navigator.clipboard) root.navigator.clipboard.writeText(report(result)).then(() => done(true), () => done(false)); else done(false); }
    else if (d.open) { const r = shelf.list().find(x => (x._syncId || x.id) === d.open); try { take(JSON.parse(r.inputs)); openRow = -1; draw(); root.scrollTo(0, 0); } catch (x) { say('That one cannot be opened for editing. Its result is still shown.', true); } }
    else if (d.delete && root.confirm('Delete this saved splitter? If it is in your account, it is removed there too.')) act(() => shelf.remove(d.delete));
  });
  draw(); saved(); if (arrived) say(arrived);
})(typeof window === 'object' ? window : globalThis);
