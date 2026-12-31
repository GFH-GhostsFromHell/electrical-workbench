/* Lighting control panels: relay and dimming panels, their low-voltage switches, and what the panel draws. No page code.
   Used by lighting-control.html and by the one-line drawing. Every maker's number and its source: docs/LIGHTING_CONTROL_PANELS.md. */
(function (root) {
  'use strict';
  const calc = typeof module === 'object' && module.exports ? require('./offline-calculators.js') : root.EWBOfflineCalculators;
  const EPS = 1e-9, FT = .3048, MAX = 48, f = (x, d = 1) => Number(x).toLocaleString('en-CA', { maximumFractionDigits: d });
  const LOADS = { led: 'LED or electronic ballast', mag: 'Magnetic ballast, HID', tung: 'Incandescent, halogen', gen: 'Resistive, general' };
  // v is what a one-line shows for the supply. ln is what a single-pole relay switches.
  const SUPPLIES = { '208Y': { name: '120/208 V, 3-phase', v: 208, p: 3, ln: 120, np: 3 }, '600Y': { name: '347/600 V, 3-phase', v: 600, p: 3, ln: 347, np: 3 }, '480Y': { name: '277/480 V, 3-phase', v: 480, p: 3, ln: 277, np: 3 }, '240S': { name: '120/240 V, single-phase', v: 240, p: 1, ln: 120, np: 2 }, '120S': { name: '120 V, 2-wire', v: 120, p: 1, ln: 120, np: 1 }, '347S': { name: '347 V, 2-wire', v: 347, p: 1, ln: 347, np: 1 } };
  const any = (a, more) => ({ led: a, mag: a, tung: a, gen: a, ...more });
  /* amps: most one relay or dimmer may switch, by load. volts: line-to-neutral voltages on the maker's sheet.
     unlisted: combinations the sheet does not give, so the app asks for a check in place of a pass. */
  const SYSTEMS = {
    douglas2: { name: 'Douglas 2-wire (WR-6161 relays)', short: 'Douglas 2-wire', wires: 2, part: 'relay', sizes: [8, 12, 16, 24, 32, 48], volts: [120, 277, 347], amps: any(20, { led: 16 }), unlisted: (k, ln) => k === 'tung' && ln > 120, two: { volts: [208, 240], part: 'WR-6172' }, link: 'douglas' },
    douglasKO: { name: 'Douglas 2-wire, knockout relays (WR-6221)', short: 'Douglas 2-wire', wires: 2, part: 'relay', sizes: [4, 8, 12, 24], volts: [120, 277, 347], amps: any(16), unlisted: () => true, link: 'douglas' },
    ge3: { name: 'GE 3-wire (RR7, RR9 relays)', short: 'GE 3-wire', wires: 3, part: 'relay', sizes: [4, 8, 12, 24, 48], volts: [120, 277, 347], amps: any(20), unlisted: (k, ln) => k === 'led' || (k === 'tung' && ln > 125), link: 'ge' },
    lutronXP: { name: 'Lutron XP switching panel', short: 'Lutron XP', part: 'relay', sizes: [4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 42, 48], volts: [120, 277, 347], amps: any(16), unlisted: (k, ln) => k === 'led' && ln > 120, link: 'lutron' },
    lutronGP: { name: 'Lutron GP dimming panel', short: 'Lutron GP', part: 'dimmer', sizes: [3, 4, 8, 12, 16, 20, 24, 36, 48], volts: [120, 277], amps: any(16), unlisted: k => k === 'led', link: 'lutron' },
    lutronLP: { name: 'Lutron LP or LCP128 dimming panel', short: 'Lutron LP', part: 'dimmer', sizes: [4, 8, 12, 16, 24, 36], volts: [120], amps: any(16), unlisted: k => k === 'led', module: 4, link: 'lutron' },
    homeworks: { name: 'Lutron HomeWorks panel (HWI-PNL)', short: 'Lutron HomeWorks', part: 'output', sizes: [8, 20, 32], volts: [120], amps: any(16), unlisted: k => k === 'led', module: 4, link: 'qs' },
    driver: { name: 'Remote LED driver panel, DALI', short: 'LED driver panel', part: 'driver', sizes: [4, 6, 8, 10, 12, 14, 16, 20, 24, 32, 48], volts: [120, 277], amps: any(null), unlisted: () => false, driver: true, link: 'dali' },
    contactor: { name: 'Lighting contactor (Square D 8903 L)', short: 'Lighting contactor', part: 'pole', sizes: [2, 3, 4, 6, 8, 10, 12], volts: [120, 277, 347], amps: { led: 30, mag: 30, tung: 20, gen: 20 }, unlisted: (k, ln) => k === 'led' || (k === 'tung' && ln > 277), two: { volts: [208, 240, 480, 600], takes: 2 }, link: 'coil' },
    wattstopper: { name: 'Wattstopper LMCP relay panel', short: 'Wattstopper LMCP', part: 'relay', sizes: [8, 24, 48], volts: [120, 277, 347], amps: any(20), unlisted: (k, ln) => k === 'led' || (k === 'tung' && ln > 120), link: 'net' },
    greenmax: { name: 'Leviton GreenMAX relay panel', short: 'Leviton GreenMAX', part: 'relay', sizes: [8, 16, 32, 48], volts: [120, 277, 347], amps: any(20), unlisted: k => k === 'led', link: 'net' },
    nlight: { name: 'Acuity nLight ARP relay panel', short: 'nLight ARP', part: 'relay', sizes: [8, 16, 32, 48], volts: [120, 277, 347], amps: any(null), unlisted: () => false, link: 'net' },
    other: { name: 'Another relay or dimming panel', short: 'Lighting control', part: 'relay', sizes: [4, 8, 12, 16, 24, 32, 48], volts: [120, 277, 347], amps: any(null), unlisted: () => false, two: { volts: [208, 240, 480, 600] }, link: 'net' }
  };
  // Longest switch wire in feet, by relays pulsed together.
  const DOUGLAS_FT = { 1: 2000, 2: 1500, 3: 1000, 4: 500, 6: 300, 8: 160 };
  const GE_FT = { 20: [1600, 750, 450, 325, 240, 180, 140, 110], 18: [2550, 1200, 750, 500, 375, 300, 225, 175], 16: [4000, 1900, 1200, 825, 600, 450, 350, 275], 14: [6500, 3000, 1900, 1300, 950, 725, 650, 450] };
  const LUTRON_FT = { 12: 2000, 14: 1400, 16: 900, 18: 600 };
  const DOUGLAS = { pulse: 350, steadyMax: 1600, pulseMax: 3000, led: 4, scanner: 100, perSwitch: 4, perRocker: 8, perRelay: 6, masterFt: 2000, outputs: 24 };
  const QS_FT = { 12: 2000, 18: 500 };
  // Solid copper, ohms per km of one wire at 20 °C.
  const OHM = { 18: 20.95, 16: 13.18, 14: 8.286, 12: 5.211 };
  const DALI = { addresses: 64, each: 2, amps: .25, drop: 2, longest: 300 };
  /** Longest DALI bus: 300 m, or less when the wire loses 2 V at 250 mA. */
  const daliM = awg => Math.min(DALI.longest, DALI.drop / (DALI.amps * 2 * OHM[awg]) * 1000);
  // Mean Well HLG-100H-24A, as on its label. Another driver's label values are typed over these.
  const DRIVER = { volts: 24, watts: 96, amps: { 120: 1.2, 277: .5 }, perBreaker: 8 };
  const COIL = { hold: 35, inrush: 180 };
  const GAUGES = { douglas: [18], ge: [20, 18, 16, 14], lutron: [12, 14, 16, 18], qs: [12, 18], dali: [16, 14, 18], coil: [], net: [] };

  const kindOf = k => k === 'led' ? LOADS.led : LOADS[k].toLowerCase().replace('hid', 'HID');
  const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null, pos = v => { const n = num(v); return n !== null && n > 0 ? n : null; }, text = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').slice(0, n) : '';
  /** "1-4, 6" as relay numbers. Anything else in it is an error, never skipped. */
  function list(s) {
    const out = new Set(); for (const part of String(s ?? '').split(/[,;\s]+(?![-–])/).map(x => x.replace(/\s/g, '')).filter(Boolean)) { const m = /^(\d{1,2})(?:[-–](\d{1,2}))?$/.exec(part); if (!m) throw Error('Write relays like 1-4, 6.'); const a = +m[1], b = m[2] ? +m[2] : a; if (!a || b < a) throw Error('Write relays like 1-4, 6.'); for (let n = a; n <= b; n++) out.add(n); }
    return [...out].sort((a, b) => a - b);
  }
  const letter = n => (n > 25 ? String.fromCharCode(64 + Math.floor(n / 26)) : '') + String.fromCharCode(65 + n % 26);
  const blankRelay = n => ({ name: '', load: 'led', va: null, circuit: n, breaker: 15, phase: '', w: null, runM: null, awg: 16, poles: 1 });
  function blank(system = 'douglas2', supply = '208Y') { const s = SYSTEMS[system], size = s.sizes.includes(12) ? 12 : s.sizes[0]; return { v: 1, system, supply, feed: 'through', size, pf: .95, continuous: true, relayA: null, sccr: null, steady: 0, drvW: null, drvA: null, drvV: null, dali: 1, gauge: GAUGES[s.link][0] || null, linkM: null, relays: Array.from({ length: size }, (_, n) => blankRelay(n + 1)), switches: [] }; }
  /** A usable panel from saved or shared data. Unknown fields are dropped. Null when it is not one. */
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || !Object.hasOwn(SYSTEMS, raw.system) || !Object.hasOwn(SUPPLIES, raw.supply) || !Array.isArray(raw.relays)) return null;
    const s = SYSTEMS[raw.system], size = Math.min(MAX, Math.max(1, Math.round(pos(raw.size) || raw.relays.length || s.sizes[0]))), o = { ...blank(raw.system, raw.supply), size, feed: raw.feed === 'main' ? 'main' : 'through', pf: pos(raw.pf) ? Math.min(1, raw.pf) : .95, continuous: raw.continuous !== false, relayA: pos(raw.relayA), sccr: pos(raw.sccr), steady: Math.max(0, num(raw.steady) || 0), linkM: pos(raw.linkM), drvW: pos(raw.drvW), drvA: pos(raw.drvA), drvV: pos(raw.drvV), dali: Math.min(64, Math.round(pos(raw.dali) || 1)) || 1 };
    const src = raw.layoutSource;
    if (src && ['example','label','estimate'].includes(src.basis) && Number.isInteger(src.count) && src.count > 0 && src.count <= 800 && ['circuit','box'].includes(src.grouping)) {
      o.layoutSource = { basis: src.basis, count: src.count, grouping: src.grouping };
    }
    if (GAUGES[s.link].includes(raw.gauge)) o.gauge = raw.gauge;
    o.relays = Array.from({ length: size }, (_, n) => { const q = raw.relays[n]; if (!q || typeof q !== 'object') return blankRelay(n + 1); return { name: text(q.name, 40), load: Object.hasOwn(LOADS, q.load) ? q.load : 'led', va: pos(q.va), circuit: pos(q.circuit) ? Math.min(999, Math.round(q.circuit)) : null, breaker: pos(q.breaker), phase: ['A', 'B', 'C'].slice(0, SUPPLIES[o.supply].np).includes(q.phase) ? q.phase : '', w: pos(q.w), runM: pos(q.runM), awg: Object.hasOwn(OHM, q.awg) ? Number(q.awg) : 16, poles: q.poles === 2 && s.two && SUPPLIES[o.supply].np > 1 ? 2 : 1 }; });
    o.switches = (Array.isArray(raw.switches) ? raw.switches : []).slice(0, MAX).filter(q => q && typeof q === 'object').map((q, n) => ({ name: text(q.name, 30) || letter(n), relays: text(q.relays, 80), lenM: pos(q.lenM), rocker: q.rocker === true, master: q.master === true }));
    return o;
  }
  /** Same panel with another number of relays. Relays that no longer fit are dropped from the end. */
  const resize = (p, size) => clean({ ...p, size, relays: Array.from({ length: size }, (_, n) => p.relays[n] || blankRelay(n + 1)) });
  const relayAmps = (p, load) => pos(p.relayA) || SYSTEMS[p.system].amps[load];
  /** Phase of a circuit: two circuits a row, row by row down the panel it is fed from. */
  const phaseOf = (circuit, np) => (Math.ceil(circuit / 2) - 1) % np;

  function limitFt(p, count, sw) {
    const link = SYSTEMS[p.system].link;
    if (link === 'douglas') return sw.master ? DOUGLAS.masterFt : DOUGLAS_FT[[1, 2, 3, 4, 6, 8].find(n => n >= count)] ?? null;
    if (link === 'ge') return sw.master ? 1000 : GE_FT[p.gauge]?.[count - 1] ?? null;
    return null;
  }
  /** What a driver's label says, or the Mean Well values where nothing was typed. */
  const driverOf = p => ({ volts: p.drvV || DRIVER.volts, watts: p.drvW || DRIVER.watts, amps: p.drvA || DRIVER.amps[SUPPLIES[p.supply].ln] || null });

  function calculate(raw) {
    const p = clean(raw); if (!p) throw Error('This is not a lighting control panel.');
    const s = SYSTEMS[p.system], U = SUPPLIES[p.supply], drv = s.driver ? driverOf(p) : null, names = ['A', 'B', 'C'].slice(0, U.np), checks = [], add = (level, text, at) => checks.push({ level, text, ...at }), one = n => s.part[0].toUpperCase() + s.part.slice(1) + ' ' + n;
    if (!s.volts.includes(U.ln)) add('bad', `${s.short} panels are listed for ${s.volts.join(' and ')} V only, not ${U.ln} V.`);
    if (!s.sizes.includes(p.size)) add('warn', `${p.size} is not a listed size for this panel. Listed: ${s.sizes.join(', ')}.`);

    if (p.layoutSource) add('warn', 'Started from a lighting layout (' + p.layoutSource.basis + ' input, ' + p.layoutSource.count + ' fixtures). This is an editable planning copy, not synchronized. Circuit identifiers and phases are provisional; verify actual breaker assignments, LED/inrush rating, control wiring and emergency requirements. Do not count the same lighting loads again on the one-line.');
    
    // Relays, then the branch circuits that feed them.
    const circuits = new Map(), unlisted = new Set(), needs = new Set(), empty = [];
    const rows = p.relays.map((q, k) => {
      const n = k + 1; if (drv) q = { ...q, load: 'led', va: (q.w || q.name.trim()) && drv.amps ? drv.amps * U.ln : null };
      const V = q.poles === 2 ? U.v : U.ln, amps = q.va ? q.va / V : 0, limit = relayAmps(p, q.load), row = { n, ...q, volts: V, amps, limit, used: !!(q.va || q.w || q.name.trim()), over: false };
      if (!row.used) return row;
      if (drv) {
        if (!q.w) empty.push(n);
        else { row.out = q.w / drv.volts; if (q.w > drv.watts + EPS) { row.over = true; add('bad', `${one(n)} feeds ${f(q.w)} W of LED. It is rated ${f(drv.watts)} W.`, { relay: n }); }
          if (q.runM) { row.drop = row.out * 2 * OHM[q.awg] * q.runM / 1000; row.percent = row.drop / drv.volts * 100; if (row.percent > 5 + EPS) add('warn', `${one(n)} loses ${f(row.drop)} V (${f(row.percent)}%) in ${f(q.runM)} m of No. ${q.awg}. The far lights may be dim. Use larger wire or a shorter run.`, { relay: n }); } }
        if (!drv.amps) needs.add(n);
      }
      else if (!q.va) empty.push(n);
      else { if (!limit) needs.add(n); else if (amps > limit + EPS) { row.over = true; add('bad', `${one(n)} switches ${f(amps)} A. Its limit is ${f(limit)} A for ${kindOf(q.load)}.`, { relay: n }); } if (!p.relayA && s.unlisted(q.load, V)) unlisted.add(kindOf(q.load) + ' at ' + V + ' V');
        if (q.poles === 2) { if (!s.two.volts.includes(U.v)) add('bad', `${one(n)} is two-pole at ${U.v} V. ${s.two.part ? 'The CSA listing of the ' + s.two.part + ' stops at 347 V.' : 'That is not listed.'}`, { relay: n }); if (s.two.takes === 2 && (n === p.size || p.relays[k + 1].va || p.relays[k + 1].name.trim())) add('bad', n === p.size ? `Pole ${n} is the last one. A two-pole load needs the pole after it too.` : `Pole ${n + 1} is the other half of the two-pole load on pole ${n}. Leave it empty.`, { relay: n }); } }
      const key = q.circuit ? String(q.circuit) : 'r' + n, c = circuits.get(key) || { key, circuit: q.circuit, name: q.circuit ? 'Circuit ' + q.circuit : 'The circuit for ' + s.part + ' ' + n, relays: [], va: 0, breaker: null, phase: '', poles: q.poles };
      if (!q.circuit) add('warn', `${one(n)} has no circuit number. Its phase is a guess.`, { relay: n });
      if (q.poles !== c.poles) add('bad', `${c.name} feeds both one-pole and two-pole lights. Give them separate circuit numbers.`, { relay: n });
      if (q.breaker && c.breaker && q.breaker !== c.breaker) add('bad', `${c.name} is entered with both ${f(c.breaker)} A and ${f(q.breaker)} A breakers.`, { relay: n });
      if (q.phase && c.phase && q.phase !== c.phase) add('bad', `${c.name} is entered on both phase ${c.phase} and ${q.phase}.`, { relay: n });
      c.relays.push(n); c.va += q.va || 0; c.breaker = Math.min(c.breaker || Infinity, q.breaker || Infinity); if (!Number.isFinite(c.breaker)) c.breaker = null; c.phase = c.phase || q.phase; circuits.set(key, c); return row;
    });
    if (empty.length) add('warn', `${empty.length > 1 ? s.part[0].toUpperCase() + s.part.slice(1) + 's ' + empty.join(', ') + ' have' : one(empty[0]) + ' has'} no ${drv ? 'LED load entered, so the output is not checked' : 'load entered, so nothing is counted for ' + (empty.length > 1 ? 'them' : 'it')}.`, { relay: empty[0] });
    if (needs.size && drv) add('warn', 'Enter the input amps on the driver’s label. Without it the circuits are not checked.'); else if (needs.size) add('warn', `Enter the ${s.part} limit from the label. Without it, ${s.part} loading is not checked.`);
    if (unlisted.size) add('warn', `The maker’s sheet does not clearly list ${[...unlisted].join(' or ')} for this ${s.part}. Check the label and the inrush current.`);
    const legs = names.map(() => 0), share = p.continuous ? .8 : 1;
    for (const c of circuits.values()) {
      c.leg = c.phase ? names.indexOf(c.phase) : phaseOf(c.circuit || c.relays[0], U.np); c.amps = c.relays.reduce((a, n) => a + rows[n - 1].amps, 0); legs[c.leg] += c.amps; const other = (c.leg + 1) % U.np; if (c.poles === 2) legs[other] += c.amps; c.phase = names[c.leg] + (c.poles === 2 ? names[other] : '');
      if (!c.breaker) add('warn', `${c.name} has no breaker size, so it is not checked.`, { relay: c.relays[0] });
      else { c.percent = c.amps / c.breaker * 100;
        if (c.amps > c.breaker + EPS) add('bad', `${c.name} carries ${f(c.amps)} A on a ${f(c.breaker)} A breaker.`, { relay: c.relays[0] }); else if (c.amps > c.breaker * share + EPS) add('warn', `${c.name} carries ${f(c.amps)} A, over 80% of its ${f(c.breaker)} A breaker. Check Rule 8-104 and the breaker’s marking.`, { relay: c.relays[0] });
        const least = Math.min(...c.relays.map(n => rows[n - 1].limit || Infinity)); if (c.breaker > Math.max(20, least) + EPS) add('bad', `${c.name} has a ${f(c.breaker)} A breaker. That is more than a ${f(least)} A ${s.part} should sit behind.`, { relay: c.relays[0] }); }
    }

    if (s.module) for (let m = 0; m * s.module < p.size; m++) { const a = rows.slice(m * s.module, (m + 1) * s.module).reduce((t, q) => t + q.amps, 0); if (a > 16 + EPS) add('bad', `Module ${m + 1} (outputs ${m * s.module + 1} to ${Math.min(p.size, (m + 1) * s.module)}) carries ${f(a)} A. A module is limited to 16 A in all.`, { relay: m * s.module + 1 }); }
    if (drv) for (const c of circuits.values()) if (c.relays.length > DRIVER.perBreaker) add('warn', `${c.name} starts ${c.relays.length} drivers at once. Mean Well lists 8 on a 16 A C-curve breaker at 230 V. Check the inrush current.`, { relay: c.relays[0] });

    // Switches.
    const link = s.link, used = rows.filter(r => r.used).length, perRelay = new Map(), sw = p.switches.map((q, k) => {
      const out = { ...q, i: k, on: [], limitM: null, ok: true }, bad = (level, t) => { if (level === 'bad') out.ok = false; add(level, `Switch ${q.name}: ${t}`, { sw: k }); };
      if (s.link === 'coil') out.on = rows.map(r => r.n); else try { out.on = list(q.relays); } catch (e) { bad('bad', e.message); return out; }
      if (!out.on.length) { bad('warn', `pick the ${s.part}s it controls.`); return out; }
      const past = out.on.filter(n => n > p.size); if (past.length) { bad('bad', `there is no ${s.part} ${past.join(', ')} in a ${p.size}-${s.part} panel.`); out.on = out.on.filter(n => n <= p.size); }
      const n = out.on.length; if (!n) return out;
      if (!q.master) for (const r of out.on) perRelay.set(r, (perRelay.get(r) || 0) + 1);
      if (link === 'douglas') { const most = q.rocker ? DOUGLAS.perRocker : DOUGLAS.perSwitch; if (!q.master && n > most) bad('bad', `it pulses ${n} relays. The limit is ${most}${q.rocker ? '' : ', or 8 with a WR-8001 rocker'}. Use a relay scanner for more.`); }
      if (link === 'ge' && !q.master && n > 6) bad('bad', `it pulses ${n} relays. Over 6, GE calls for a master sequencer.`);
      const ft = limitFt(p, n, q); if (ft) { out.limitM = ft * FT; if (q.lenM && q.lenM > out.limitM + EPS) bad('bad', `${f(q.lenM / FT, 0)} ft (${f(q.lenM, 0)} m) of wire is too long${q.master ? ' for a master switch' : ` to pulse ${n} relay${n > 1 ? 's' : ''} on No. ${p.gauge}`}. The limit is ${f(ft, 0)} ft (${f(out.limitM, 0)} m).`); }
      return out;
    });
    let transformer = null;
    if (link === 'douglas') {
      for (const [r, n] of perRelay) if (n > DOUGLAS.perRelay) add('bad', `Relay ${r} has ${n} switches. Douglas allows 6 on one relay.`, { relay: r });
      const masters = sw.filter(q => q.master), scanners = masters.length ? Math.ceil(p.size / DOUGLAS.outputs) : 0, steady = p.steady + sw.filter(q => !q.rocker).length * DOUGLAS.led + scanners * DOUGLAS.scanner, together = Math.max(0, Math.floor((DOUGLAS.pulseMax - steady) / DOUGLAS.pulse + EPS)), most = Math.max(0, ...sw.filter(q => !q.master).map(q => q.on.length));
      transformer = { steady, together, scanners }; if (steady > DOUGLAS.steadyMax) add('bad', `The 24 V transformer feeds ${f(steady, 0)} mA all the time. A WR-4075 gives ${f(DOUGLAS.steadyMax, 0)} mA. Add a transformer and split the load.`);
      else if (most > together) add('bad', `One WR-4075 transformer can pulse ${together} relays at once with this load. A switch here pulses ${most}.`);
      if (masters.length) add('info', 'A master switch needs a relay scanner. It fires the relays one after another, so they do not pulse together.');
    }
    if (link === 'ge' && sw.some(q => q.master)) add('info', 'A master sequencer (RMS) drives up to 3 relays on each output. Separate the outputs so one relay’s own switch does not back-feed the others.');
    if (link === 'lutron' && p.linkM) { const ft = LUTRON_FT[p.gauge]; if (p.linkM > ft * FT + EPS) add('bad', `The control link is ${f(p.linkM / FT, 0)} ft (${f(p.linkM, 0)} m). With No. ${p.gauge} power wires the limit is ${f(ft, 0)} ft (${f(ft * FT, 0)} m).`); }
    if (link === 'qs' && p.linkM) { const ft = QS_FT[p.gauge]; if (p.linkM > ft * FT + EPS) add('bad', `The keypad link is ${f(p.linkM / FT, 0)} ft (${f(p.linkM, 0)} m). With No. ${p.gauge} power wires the limit is ${f(ft, 0)} ft (${f(ft * FT, 0)} m).`); }
    let dali = null; if (link === 'dali') {
      dali = { addresses: used * p.dali, mA: used * p.dali * DALI.each, limitM: daliM(p.gauge) }; if (dali.addresses > DALI.addresses) add('bad', `${dali.addresses} DALI addresses are too many. One DALI line takes 64. Split the drivers over two lines.`);
      if (p.linkM && p.linkM > dali.limitM + EPS) add('bad', `The DALI line is ${f(p.linkM, 0)} m. With No. ${p.gauge} wire the limit is ${f(dali.limitM, 0)} m.`);
      add('info', 'DALI polarity does not matter, but the line is not isolated from the mains. Keep it apart from the low-voltage LED wires.');
    }
    if (link === 'coil') add('info', `All poles move together. An electrically held contactor drops out when its coil loses power. An 8-pole coil takes about ${COIL.inrush} VA to pull in and ${COIL.hold} VA to hold.`);
    const alone = rows.filter(r => r.used && !sw.some(q => q.on.includes(r.n))); if (sw.length && alone.length && link !== 'coil') add('info', `No switch controls ${s.part} ${alone.map(r => r.n).join(', ')}.`);

    const phases = legs, top = Math.max(0, ...phases), va = [...circuits.values()].reduce((a, c) => a + c.va, 0), need = top * (p.continuous ? 1.25 : 1), main = va ? calc.tables.ratings.find(a => a + EPS >= need) ?? null : null, mean = legs.reduce((a, b) => a + b, 0) / U.np, used2 = s.two?.takes === 2 ? rows.filter(q => q.used && q.poles === 2).length : 0;
    if (U.np > 1 && circuits.size > 2 && mean && (top / mean - 1) > .2) add('info', `The busiest phase is ${f((top / mean - 1) * 100, 0)}% above average. Move a circuit to even it out.`);
    if (p.feed === 'through') add('info', 'Fed through: each circuit comes from its own breaker in a lighting panel. This panel has no main.');
    const order = { bad: 0, warn: 1, info: 2 }; checks.sort((a, b) => order[a.level] - order[b.level]);
    return { panel: p, system: s, supply: U, names, rows, circuits: [...circuits.values()].sort((a, b) => (a.circuit || 999) - (b.circuit || 999)), switches: sw, transformer, driver: drv, dali, phases, amps: top, va, kva: va / 1000, need, main, used: used + used2, spare: p.size - used - used2, checks, ok: !checks.some(c => c.level === 'bad') };
  }
  /** Relays on after a switch is pressed. `on` is a list of relay numbers. */
  const press = (on, relays, close) => { const s = new Set(on); for (const n of relays) close ? s.add(n) : s.delete(n); return [...s].sort((a, b) => a - b); };
  /** What the one-line keeps for this load. The busiest phase is used on every phase, so an uneven panel is never understated. */
  function load(raw) { const r = calculate(raw); return { amps: r.amps ? Math.round(r.amps * 1000) / 1000 : null, pf: r.panel.pf, continuous: r.panel.continuous, phase: r.supply.p === 1 ? 1 : '', volts: r.supply.v, phases: r.supply.p }; }
  const label = r => `${r.system.short}, ${r.used} of ${r.panel.size} ${r.system.part}s used`;
  function report(r) {
    const p = r.panel, t = [label(r), 'Supply: ' + r.supply.name + (p.feed === 'main' ? ', own main and breakers' : ', fed through from a lighting panel'), `Load: ${f(r.kva, 2)} kVA. Phase amps: ${r.phases.map((a, k) => (r.names.length > 1 ? r.names[k] + ' ' : '') + f(a)).join(', ')} A`];
    if (p.feed === 'main') t.push(`Feeder: ${f(r.amps)} A${p.continuous ? ' × 1.25 for continuous load' : ''} = ${f(r.need)} A. Next standard size ${r.main ? r.main + ' A' : 'not listed'}.`);
    t.push('', ...r.rows.filter(q => q.used).map(q => `${q.n}. ${q.name || 'No name'}: ${r.driver ? (q.w ? f(q.w) + ' W of LED, ' + f(q.out, 2) + ' A at ' + r.driver.volts + ' V' : 'no LED load entered') + (q.drop ? ', ' + f(q.drop, 2) + ' V lost in ' + f(q.runM) + ' m of No. ' + q.awg : '') : (q.va ? f(q.va, 0) + ' VA, ' + f(q.amps) + ' A' : 'no load entered') + ', ' + kindOf(q.load)}${q.poles === 2 ? ', two-pole at ' + r.supply.v + ' V' : ''}${q.circuit ? ', circuit ' + q.circuit : ''}`), '', ...r.circuits.map(c => `${c.name} (${r.names.length > 1 ? 'phase ' + c.phase + ', ' : ''}${r.system.part}s ${c.relays.join(', ')}): ${f(c.amps)} A${c.breaker ? ' on ' + f(c.breaker) + ' A' : ', no breaker size'}`));
    if (r.switches.length) t.push('', ...r.switches.map(q => `Switch ${q.name}${q.master ? ' (master)' : ''}: ${r.system.link === 'coil' ? 'all poles' : r.system.part + 's ' + (q.relays || 'none')}${q.lenM ? ', ' + f(q.lenM) + ' m of wire' : ''}`));
    if (r.transformer) t.push('', `24 V transformer (WR-4075): ${f(r.transformer.steady, 0)} mA steady. (${DOUGLAS.pulseMax} − ${f(r.transformer.steady, 0)}) ÷ ${DOUGLAS.pulse} = ${r.transformer.together} relays at once.`);
    if (r.driver) t.push('', `Each driver: ${f(r.driver.watts)} W out, ${r.driver.amps ? f(r.driver.amps, 2) + ' A in from its label' : 'input amps not entered'}. Circuits use the label amps, not the LED load.`, `DALI: ${r.dali.addresses} of 64 addresses, ${r.dali.mA} of 250 mA.`);
    const mark = { bad: 'FIX', warn: 'CHECK', info: 'NOTE' }; t.push('', 'Amps = VA ÷ ' + r.supply.ln + ' V.' + (r.circuits.some(c => c.poles === 2) ? ` Two-pole loads: VA ÷ ${r.supply.v} V, counted in full on both phases.` : ''), ...(p.sccr ? [`Short-circuit rating on the label: ${f(p.sccr)} kA.`] : []), ...r.checks.map(c => mark[c.level] + ': ' + c.text)); return t.join('\n');
  }
  // Identical fixed, non-dwelling AC LED luminaires. Separate from the relay
  // panel's VA/phase model; no assumption about conductor ampacity or inrush.
  const HIGH_BAY = Object.freeze({ name: 'RAB RH1S-LED100A60 (100 W setting)', watts: 100,
    amps: Object.freeze({120: .88, 208: .51, 240: .44, 277: .38, 347: .31}),
    source: 'https://rabdesign.ca/wp-content/uploads/2025/05/RAB_2025_01_Spec-Sheet_RH1S_EN_1.0.pdf#page=7' });
  // Rectangular, uniformly spaced fixture grid. A bank has a horizontal EMT
  // spine, independently fed from its left room edge; branches run perpendicular.
  // Every junction box is an indivisible group on ONE circuit. Multiple boxes may
  // share a circuit. The requested side count is a layout preference, not a Code limit.
  function backboneLayout(points, rows, columns, length, width, max, sideLimit, boxLimit, wiring) {
    const spacingX = length / columns, spacingY = width / rows;
    const groups = [], boxes = [], backbones = [], cableRuns = [];
    const rowsPerBank = Math.min(2 * sideLimit, max);
    const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    const point = p => ({ ...p, x: (p.col + .5) * spacingX, y: (p.row + .5) * spacingY });
    for (let first = 0; first < rows; first += rowsPerBank) {
      const end = Math.min(rows, first + rowsPerBank), near = Math.floor((end - first) / 2);
      const y = (first + near) * spacingY, bank = { n: backbones.length + 1, y, boxes: [], segments: [] };
      let active = null, boxCount = 0;
      for (let col = 0; col < columns; col++) {
        const x = (col + .5) * spacingX;
        const all = Array.from({length: end - first}, (_, i) => point(points[(first + i) * columns + col]));
        const sides = [all.slice(0, near).reverse(), all.slice(near)];
        if (!active || active.length + all.length > max || (boxLimit !== null && boxCount >= boxLimit)) {
          active = []; groups.push(active); boxCount = 0;
        }
        active.push(...all); boxCount++;
        const b = { n: boxes.length + 1, bank: bank.n, circuit: groups.length, x, y, sides: sides.map(side => side.map(p => p.n)), fixtures: all.map(p => p.n), cableRuns: [], cableM: 0 };
        for (const side of sides) {
          let from = { x, y, box: b.n };
          for (const p of side) {
            const to = { x: p.x, y: p.y, fixture: p.n };
            const run = { box: b.n, circuit: b.circuit, from, to, lengthM: distance(from, to) };
            b.cableRuns.push(run); cableRuns.push(run); b.cableM += run.lengthM;
            if (wiring === 'chain') from = to;
          }
        }
        boxes.push(b); bank.boxes.push(b);
      }
      let x = 0;
      for (let i = 0; i < bank.boxes.length; i++) {
        const b = bank.boxes[i];
        // Circuits with at least one load downstream of this segment.
        bank.segments.push({ from: { x, y }, to: { x: b.x, y }, lengthM: b.x - x,
          circuits: [...new Set(bank.boxes.slice(i).map(q => q.circuit))] });
        x = b.x;
      }
      backbones.push(bank);
    }
    const segments = backbones.flatMap(b => b.segments);
    return { groups, boxes, backbones, cableRuns, sideLimit, boxLimit, wiring, rowsPerBank, takeoff: {
      junctionBoxes: boxes.length, backbones: backbones.length,
      emtM: segments.reduce((sum, segment) => sum + segment.lengthM, 0),
      cableM: cableRuns.reduce((sum, run) => sum + run.lengthM, 0),
      cableRuns: cableRuns.length, cableEnds: cableRuns.length * 2,
      maxCircuitsInSegment: Math.max(...segments.map(segment => segment.circuits.length))
    } };
  }
  function branchPlan(raw = {}) {
    const errors = [], num = (value, name, low, high, whole = false) => {
      const n = value === '' || value === null || value === undefined ? NaN : Number(value);
      if (!Number.isFinite(n) || n < low || n > high || (whole && !Number.isInteger(n))) {
        errors.push(name + ': enter ' + (whole ? 'a whole number' : 'a number') + ' from ' + low + ' to ' + high + '.');
        return null;
      } return n;
    };
    const rows = num(raw.rows, 'Rows', 1, 20, true), columns = num(raw.columns, 'Lights per row', 1, 40, true);
    const length = num(raw.length, 'Room length', .5, 1000), width = num(raw.width, 'Room width', .5, 1000);
    const voltage = Number(raw.voltage), breaker = Number(raw.breaker);
    if (![120,208,240,277,347].includes(voltage)) errors.push('Choose a supported actual fixture supply voltage.');
    if (![15,20].includes(breaker)) errors.push('Choose a 15 A or 20 A branch breaker.');
    const mode = raw.mode; if (!['single','rows','auto','backbone'].includes(mode)) errors.push('Choose a circuit layout.');
    const preset = raw.fixture === 'rab', confirmed = preset || raw.amps !== '' && raw.amps !== null && raw.amps !== undefined;
    const watts = preset ? HIGH_BAY.watts : num(raw.watts, 'Fixture input watts', .1, 10000);
    const pf = !confirmed ? num(raw.pf, 'Power factor', .01, 1) : null;
    const amps = preset ? HIGH_BAY.amps[voltage] : confirmed ? num(raw.amps, 'Maximum input current', .001, 100) : watts / (voltage * pf);
    if (!preset && confirmed && watts !== null && amps !== null && Number.isFinite(voltage) && watts > voltage * amps + 1e-9) errors.push('Input watts exceed volts × label amps. Verify that both ratings apply to the selected voltage and fixture setting.');
    const driverLimit = raw.driverLimit === '' || raw.driverLimit === null || raw.driverLimit === undefined ? null : num(raw.driverLimit, 'Manufacturer breaker/driver count limit', 1, 800, true);
    const sideLimit = mode === 'backbone' ? num(raw.sideLimit, 'Fixtures per side of a junction box', 1, 10, true) : null;
    const boxLimit = mode !== 'backbone' || raw.boxLimit === '' || raw.boxLimit === null || raw.boxLimit === undefined ? null : num(raw.boxLimit, 'Maximum boxes per circuit', 1, 800, true);
    const wiring = raw.wiring;
    if (mode === 'backbone' && !['chain','home'].includes(wiring)) errors.push('Choose a fixture cable routing method.');
    if (errors.length) return { errors };
    const count = rows * columns, limit = breaker * .8, maxLoad = Math.floor((limit + 1e-9) / amps);
    const max = driverLimit === null ? maxLoad : Math.min(maxLoad, driverLimit);
    const points = Array.from({length: count}, (_, i) => ({ n: i + 1, row: Math.floor(i / columns), col: i % columns }));
    const ordered = Array.from({length: rows}, (_, row) => {
      const stripe = points.slice(row * columns, (row + 1) * columns);
      return row % 2 ? stripe.reverse() : stripe;
    }).flat();
    let groups, backbone = null;
    if (mode === 'backbone') {
      if (max < 1) return { errors: ['Even one fixture exceeds the entered breaker or driver limit. No backbone can be designed.'] };
      backbone = backboneLayout(points, rows, columns, length, width, max, sideLimit, boxLimit, wiring);
      groups = backbone.groups;
    }
    else if (mode === 'single') groups = [ordered];
    else if (mode === 'rows') groups = Array.from({length: rows}, (_, i) => points.slice(i * columns, (i + 1) * columns));
    else if (max > 0) {
      const min = Math.ceil(count / max); let cursor = 0;
      groups = Array.from({length: min}, (_, i) => { const size = Math.floor(count / min) + (i < count % min ? 1 : 0); const group = ordered.slice(cursor, cursor + size); cursor += size; return group; });
    } else groups = points.map(p => [p]); // every individual fixture exceeds the selected limit
    const circuits = groups.map((fixtures, i) => ({ n: i + 1, fixtures, amps: fixtures.length * amps, watts: fixtures.length * watts, breakerLoadPct: fixtures.length * amps / breaker * 100, over: fixtures.length > max }));
    if (backbone) {
      for (const b of backbone.boxes) { b.amps = b.fixtures.length * amps; b.watts = b.fixtures.length * watts; }
      for (const c of circuits) { c.boxes = backbone.boxes.filter(b => b.circuit === c.n).map(b => b.n); }
      // Do not duplicate the circuit groups in the public design payload.
      delete backbone.groups;
    }
    return { errors, rows, columns, length, width, count, voltage, breaker, watts, amps, confirmed, preset, mode, backbone,
      inputPf: confirmed ? Math.min(1, watts / (voltage * amps)) : pf,
      totalAmps: count * amps, totalWatts: count * watts, limit, maxLoad, max, driverLimit,
      minCircuits: max > 0 ? Math.ceil(count / max) : null, oneFits: max >= count, circuits,
      exceeds: circuits.some(c => c.over), poles: [208,240].includes(voltage) ? 2 : 1,
      spacingX: length / columns, spacingY: width / rows };
  }
  // The same fixture/circuit model supplies a separate control-zone schedule.
  // Do not turn an AC luminaire into a remote DC LED driver.
  const CONTROL_MODES = Object.freeze({
    local: 'Standard breaker panel / local switches and sensors',
    douglas2: SYSTEMS.douglas2.name,
    ge3: SYSTEMS.ge3.name,
    lutronXP: SYSTEMS.lutronXP.name,
    '0-10': '0–10 V dimming (AC fixtures)',
    dali: 'DALI digital control (AC fixtures)',
    remote: 'Remote DC LED driver panel (separate design)'
  });
  function controlLayout(raw, mode, grouping, supply) {
    const r = branchPlan(raw);
    const fail = message => ({ error: message, groups: [], panel: null });
    if (r.errors.length || r.exceeds) return fail('Fix the branch layout before planning controls.');
    if (!Object.hasOwn(CONTROL_MODES, mode) || !['circuit','box'].includes(grouping)) return fail('Select a control method and zone grouping.');
    if (grouping === 'box' && !r.backbone) return fail('Junction-box zones require the office backbone layout.');
    if (mode === 'remote') return fail('These fixtures have AC input. Use Design a panel → Remote LED driver panel for a separate DC load/driver design; no AC loads are converted.');
    const groups = grouping === 'box'
      ? r.backbone.boxes.map(j => ({ name: 'JB'+j.n, circuit: j.circuit, count: j.fixtures.length, amps: j.amps, fixtures: [...j.fixtures] }))
      : r.circuits.map(c => ({ name: 'C'+c.n, circuit: c.n, count: c.fixtures.length, amps: c.amps, fixtures: c.fixtures.map(f => f.n) }));
    const result = { groups, panel: null, error: null, circuits: r.circuits.length, count: r.count, basis: r.preset ? 'example' : r.confirmed ? 'label' : 'estimate' };
    if (!['douglas2','ge3','lutronXP'].includes(mode)) return result;
    const s = SYSTEMS[mode], U = Object.hasOwn(SUPPLIES, supply) ? SUPPLIES[supply] : null;
    if (r.poles !== 1 || !s.volts.includes(r.voltage)) return { ...result, error: 'Automatic relay-panel transfer supports compatible single-pole AC lighting only. The selected system and fixture voltage must match.' };
    if (!U || U.ln !== r.voltage) return { ...result, error: 'Select the actual upstream supply with the same line-to-neutral voltage as the fixtures.' };
    const size = s.sizes.find(n => n >= groups.length);
    if (!size) return { ...result, error: 'Too many independent zones for one listed panel size; divide the layout into separately designed panels.' };
    if (groups.some(g => g.amps > s.amps.led + EPS)) return { ...result, error: 'A zone exceeds the existing panel model’s LED load limit. Split the zone or select verified equipment.' };
    const p = resize(blank(mode, supply), size);
    if (r.inputPf < .05) return { ...result, error: 'Power factor below the supported panel input range; review actual fixture data.' };
    p.pf = r.inputPf;
    p.layoutSource = { basis: result.basis, count: r.count, grouping };
    groups.forEach((g, i) => {
      Object.assign(p.relays[i], { name: 'Plan '+g.name+' ('+g.count+' lights)', circuit: g.circuit, breaker: r.breaker, va: g.amps*r.voltage });
      p.switches.push({ name: 'Zone '+g.name, relays: String(i+1), lenM: null, rocker: false, master: false });
    });
    return { ...result, panel: clean(p) };
  }
  // Send entered values, not a trusted result or measured wire lengths. The panel
  // reruns this same engine before adding an ordinary line-to-neutral design.
  const LIGHT_PANEL_KEY = 'ewb.lighting.panel.v1', PANEL_TTL = 600000;
  const DRAFT_FIELDS = ['fixture','voltage','breaker','rows','columns','mode','watts','amps','pf','length','width','driverLimit','sideLimit','boxLimit','wiring'];
  function panelDraftResult(raw) {
    if (!raw || !['manual','rab'].includes(raw.fixture) || raw.mode !== 'backbone') return null;
    if (DRAFT_FIELDS.some(k => raw[k] != null && (typeof raw[k] !== 'string' && typeof raw[k] !== 'number' || String(raw[k]).length > 40))) return null;
    const r = branchPlan(raw);
    if (r.errors.length || r.exceeds || r.poles !== 1 || !Number.isFinite(r.inputPf) || r.inputPf < .05 || r.circuits.length > 84 || r.count + r.backbone.boxes.length > 400) return null;
    return r;
  }
  function lightingPanelDraft(raw, now = Date.now()) {
    const inputs = Object.fromEntries(DRAFT_FIELDS.map(k => [k, raw?.[k] ?? '']));
    if (!panelDraftResult(inputs)) return null;
    return { lightingPanelVersion: 1, made: now, inputs };
  }
  function validateLightingPanelDraft(q, now = Date.now()) {
    if (q?.lightingPanelVersion !== 1 || !Number.isFinite(q.made) || q.made > now || now-q.made >= PANEL_TTL) return null;
    return panelDraftResult(q.inputs);
  }
  const api = { CONTROL_MODES, controlLayout, LIGHT_PANEL_KEY, lightingPanelDraft, validateLightingPanelDraft, HIGH_BAY, branchPlan, LOADS, SUPPLIES, SYSTEMS, GAUGES, DOUGLAS_FT, GE_FT, LUTRON_FT, QS_FT, OHM, daliM, DRIVER, driverOf, DOUGLAS, MAX, FT, list, letter, blank, blankRelay, clean, resize, calculate, press, load, label, report, phaseOf, fmt: f };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBLightingControl = api;
})(typeof window === 'object' ? window : globalThis);
