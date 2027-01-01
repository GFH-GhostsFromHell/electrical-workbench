/* Standby generator planning and installation steps. No page code here, so the tests and every app use the same file.
   Running and starting load follow standby() in power-design.js. The tests compare the two.
   Sources, and what still needs a licensed Code book, are in docs/GENERATOR_INSTALLATION.md. */
(function (root) {
  'use strict';
  const ROOT3 = Math.sqrt(3), FT = 0.3048, n = (v, d = 1) => Number(v).toLocaleString('en-CA', { maximumFractionDigits: d }), amps = v => n(v, v < 100 ? 1 : 0) + ' A';
  const pos = v => typeof v === 'number' && Number.isFinite(v) && v > 0;

  const SYSTEMS = [
    { id: '120/240', name: '120/240 V, single-phase', phases: 1, line: 240, neutral: 120 },
    { id: '120/208', name: '120/208 V, three-phase', phases: 3, line: 208, neutral: 120 },
    { id: '347/600', name: '347/600 V, three-phase', phases: 3, line: 600, neutral: 347 },
    { id: '277/480', name: '277/480 V, three-phase', phases: 3, line: 480, neutral: 277 }
  ];
  const SCOPES = [
    { id: 'service', name: 'Whole building, new main', about: 'A service-rated transfer switch goes between the meter and the existing panel.' },
    { id: 'after', name: 'Whole panel, after the main', about: 'The existing main switch stays. The transfer switch goes between it and the panel.' },
    { id: 'selected', name: 'Chosen circuits only', about: 'A breaker in the main panel feeds the transfer switch, which feeds a small panel with the circuits you need.' }
  ];
  const NEUTRALS = [
    { id: 'solid', name: 'Not switched, joined' },
    { id: 'switched', name: 'Switched' },
    { id: 'none', name: 'No neutral loads' }
  ];
  const FUELS = [{ id: 'ng', name: 'Natural gas' }, { id: 'lp', name: 'Propane' }, { id: 'diesel', name: 'Diesel' }];
  const by = (list, id) => list.find(x => x.id === id) || null;
  /** How a load connects. Three-phase choices are offered only on a three-phase system. */
  const hookups = s => [...(s.phases === 3 ? [{ id: '3p', name: n(s.line, 0) + ' V, 3-phase', volts: s.line, k: ROOT3 }] : []), { id: 'll', name: n(s.line, 0) + ' V', volts: s.line, k: 1 }, { id: 'ln', name: n(s.neutral, 0) + ' V', volts: s.neutral, k: 1 }];
  const poles = (s, neutral) => (s.phases === 3 ? 3 : 2) + (neutral === 'switched' ? 1 : 0);

  /** Adds up the load list. A row with a missing entry stops the total: it is never counted as zero.
      Without a power factor, kW is taken as kVA, which is the larger answer. kVA is added straight, which is also the larger answer. */
  function load(system, rows, sparePercent) {
    const out = { rows: [], missing: [], kw: 0, kva: 0, startKva: null, startAmps: null, biggest: null, held: 0 };
    rows.forEach((r, i) => {
      const name = r.name || 'Load ' + (i + 1), h = by(hookups(system), r.hookup); if (!h) { out.missing.push(name + ': choose its voltage.'); return; }
      const qty = r.qty === null || r.qty === undefined ? 1 : r.qty; if (!Number.isInteger(qty) || qty < 1 || qty > 100) { out.missing.push(name + ': enter a whole number, 1 to 100.'); return; }
      if (!pos(r.amps)) { out.missing.push(name + ': enter the running amps from its nameplate.'); return; }
      const pf = r.pf === null || r.pf === undefined ? 1 : r.pf; if (!(pos(pf) && pf <= 1)) { out.missing.push(name + ': power factor is more than 0 and no more than 1.'); return; }
      if (r.motor && !(pos(r.lra) && r.lra >= r.amps)) { out.missing.push(name + ': enter its locked-rotor (LRA) or soft-start amps. It cannot be less than the running amps.'); return; }
      const each = h.volts * h.k * r.amps / 1000, kva = each * qty, row = { name, qty, kva, kw: kva * pf, held: !!r.held, each, startEach: r.motor ? h.volts * h.k * r.lra / 1000 : null, lra: r.motor ? r.lra : null, hookup: h };
      out.rows.push(row); if (row.held) { out.held++; return; } out.kva += row.kva; out.kw += row.kw;
    });
    if (!rows.length) out.missing.push('Add the loads the generator will carry.'); else if (out.rows.length && out.held === out.rows.length) out.missing.push('Every load is locked out. At least one has to run.');
    // The hardest moment: one motor starts while everything else is already running.
    for (const r of out.rows) if (!r.held && r.startEach !== null) { const total = out.kva - r.each + r.startEach; if (out.startKva === null || total > out.startKva) { out.startKva = total; out.biggest = r.name; } const a = r.startEach * 1000 / (system.line * (system.phases === 3 ? ROOT3 : 1)); if (out.startAmps === null || a > out.startAmps) out.startAmps = a; }
    if (!(typeof sparePercent === 'number' && sparePercent >= 0 && sparePercent <= 200)) out.missing.push('Enter spare capacity, 0 to 200%.');
    out.ok = !out.missing.length; out.amps = out.kva * 1000 / (system.line * (system.phases === 3 ? ROOT3 : 1));
    if (out.ok) { out.needKw = out.kw * (1 + sparePercent / 100); out.needKva = out.kva * (1 + sparePercent / 100); }
    return out;
  }

  /** One line for each thing that can be wrong. state: ok, fix, look (a person has to decide) or todo (not entered). */
  function checks(d, L) {
    const s = d.system, e = d.equip || {}, out = [], add = (id, name, state, text, ref) => out.push({ id, name, state, text, ref: ref || '' });
    const cmp = (id, name, have, need, unit, missing, ref) => pos(have) ? add(id, name, have + 1e-9 >= need ? 'ok' : 'fix', `${n(have)} ${unit}, needs ${n(need)} ${unit}.`, ref) : add(id, name, 'todo', missing, ref);
    if (d.lifeSafety) add('life', 'Life safety loads', 'fix', 'These steps do not cover emergency systems. They need a designer, Section 46, CSA C282, their own transfer switch and ESA plan review.', 'Section 46');
    if (L.ok) {
      cmp('kw', 'Running power', e.kw, L.needKw, 'kW', 'Enter the generator’s kW on this fuel, at this site.');
      const kva = e.kva === null || e.kva === undefined ? (s.phases === 1 ? e.kw : null) : e.kva;
      cmp('kva', 'Running kVA', kva, L.needKva, 'kVA', s.phases === 1 ? 'Enter the generator’s kW or kVA.' : 'Enter the generator’s kVA from its nameplate.');
      if (L.startKva === null) add('start', 'Motor starting', 'ok', 'No motor on the list.');
      else if (e.startAs === 'lra') cmp('start', 'Motor starting', e.start, L.startAmps, 'A locked rotor', 'Enter the largest locked-rotor amps the maker says it can start.');
      else cmp('start', 'Motor starting', e.start, L.startKva, 'kVA', 'Enter the maker’s starting kVA, at the voltage dip you can accept.');
    }
    if (!pos(e.breaker)) add('breaker', 'Generator breaker', 'todo', 'Enter the breaker size on the generator.', 'Rule 28-904');
    else if (L.ok) add('breaker', 'Generator breaker', L.amps > e.breaker ? 'fix' : L.amps > e.breaker * 0.8 ? 'look' : 'ok', `The loads draw ${amps(L.amps)} on a ${amps(e.breaker)} breaker.` + (L.amps > e.breaker * 0.8 && L.amps <= e.breaker ? ' That is over 80%. An outage lasts hours, so check the breaker’s continuous marking.' : ''), 'Rule 8-104');
    if (!pos(e.normal)) add('ats', 'Transfer switch amps', 'todo', d.scope.id === 'service' ? 'Enter the service size.' : 'Enter the breaker or fuse that feeds the switch.', 'Rule 14-612');
    else if (!pos(e.ats)) add('ats', 'Transfer switch amps', 'todo', 'Enter the transfer switch rating.', 'Rule 14-612');
    else { const need = Math.max(e.normal, pos(e.breaker) ? e.breaker : 0); add('ats', 'Transfer switch amps', e.ats >= need ? 'ok' : 'fix', `${amps(e.ats)}, needs ${amps(need)} to match what feeds it.`, 'Rule 14-612'); }
    if (pos(e.fault) && pos(e.wcr)) add('fault', 'Fault rating', e.wcr >= e.fault ? 'ok' : 'fix', `Switch ${n(e.wcr)} kA, available ${n(e.fault)} kA.${e.wcr >= e.fault ? ' The rating counts only with the breaker or fuse named on its label.' : ''}`);
    else add('fault', 'Fault rating', 'todo', 'Enter the available fault current and the switch’s withstand and closing rating.');
    const wantBond = d.neutral !== 'solid', mark = e.mark === 'bonded' ? true : e.mark === 'floating' ? false : null, wantText = wantBond ? 'NEUTRAL BONDED TO FRAME' : 'NEUTRAL FLOATING';
    add('neutral', 'Generator neutral', mark === null ? 'todo' : mark === wantBond ? 'ok' : 'fix', mark === null ? `Read the generator’s neutral label. This hookup needs ${wantText}.` : mark === wantBond ? `${wantText} is right for this transfer switch.` : wantBond ? `The label says floating. This hookup needs the neutral bonded at the generator or its first switch, and the label changed to match.` : 'The neutral is bonded at the generator and again at the service. Remove the bond at the generator the way its maker says, and change the label.', 'ESA Bulletin 10-10-10');
    if (pos(e.breaker)) { const at = s.phases === 3 ? 400 : 600; if (e.breaker >= at || (pos(e.normal) && e.normal >= at)) add('review', 'ESA plan review', 'look', `Plans go to ESA before work starts: ${at} A or more, ${s.phases === 3 ? 'three' : 'single'}-phase.`, 'Rule 2-010'); }
    if (d.fuel !== 'diesel') {
      const all = [e.gas, e.otherGas, e.meter]; if (all.every(v => typeof v === 'number' && Number.isFinite(v)) && e.gas > 0 && e.otherGas >= 0 && e.meter > 0) { const t = e.gas + e.otherGas; add('gas', 'Gas supply', t <= e.meter ? 'ok' : 'fix', `Everything together uses ${n(t, 0)} BTU/h. The ${d.fuel === 'lp' ? 'tank and regulator give' : 'meter gives'} ${n(e.meter, 0)} BTU/h.`); }
      else add('gas', 'Gas supply', 'todo', `Enter the generator’s full-load BTU/h, the other gas appliances, and what the ${d.fuel === 'lp' ? 'tank and regulator' : 'meter'} can give.`);
    }
    return out;
  }

  /** Clearances in metres. Maker figures are examples that the person replaces. source says where each came from. */
  function clearances(fuel) {
    return [
      { id: 'back', name: 'Back to the wall', need: 0.457, maker: true, source: 'Generac air-cooled, 18 in' },
      { id: 'sides', name: 'Front and ends, clear', need: 0.914, maker: true, source: 'Generac air-cooled, 3 ft' },
      { id: 'above', name: 'Clear above', need: 1.524, maker: true, source: 'Generac air-cooled, 5 ft' },
      { id: 'opening', name: 'Nearest window, door or vent', need: 1.524, maker: true, source: 'Generac, 5 ft. Local codes may ask for more' },
      { id: 'intake', name: 'Nearest fresh air or furnace intake', need: 3.048, maker: true, source: 'Kohler 12RES, 10 ft' },
      ...(fuel === 'diesel' ? [] : [{ id: 'relief', name: 'Gas regulator or relief vent', need: fuel === 'lp' ? 3 : 1, maker: false, source: fuel === 'lp' ? 'ESA, 3 m for propane' : 'ESA Bulletin 2-10-17, 1 m for natural gas' }])
    ];
  }
  /** need and got are in metres. A blank measurement is never a pass. */
  function site(fuel, needs, got) {
    return clearances(fuel).map(c => { const need = c.maker && pos(needs && needs[c.id]) ? needs[c.id] : c.need, v = got && got[c.id]; return { ...c, need, got: typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null, state: !(typeof v === 'number' && Number.isFinite(v) && v >= 0) ? 'todo' : v + 1e-6 >= need ? 'ok' : 'fix' }; });
  }

  /** What to read on the first run. kind: line, neutral, zero, hz, loadhz or gas. */
  function readings(d) {
    const s = d.system, out = [], add = (id, name, want, kind, unit) => out.push({ id, name, want, kind, unit }), gas = d.fuel !== 'diesel';
    if (gas) add('gs', 'Gas pressure, engine off', null, 'gas', 'in. w.c.');
    const lines = s.phases === 3 ? [['ab', 'A to B'], ['bc', 'B to C'], ['ca', 'C to A']] : [['ab', 'Line 1 to line 2']], legs = s.phases === 3 ? [['an', 'A'], ['bn', 'B'], ['cn', 'C']] : [['an', 'Line 1'], ['bn', 'Line 2']];
    lines.forEach(([id, t]) => add(id, t, s.line, 'line', 'V')); if (d.neutral !== 'none') legs.forEach(([id, t]) => add(id, t + ' to neutral', s.phases === 3 ? s.line / ROOT3 : s.line / 2, 'neutral', 'V'));
    add('hz', 'Frequency, no load', 60, 'hz', 'Hz');
    add('lv', 'Line voltage, full load', s.line, 'line', 'V'); add('lhz', 'Frequency, full load', 60, 'loadhz', 'Hz');
    if (gas) add('gl', 'Gas pressure, full load', null, 'gas', 'in. w.c.');
    return out;
  }
  /** Within 5% of nominal volts, 0.5 Hz with no load and 2 Hz loaded are planning marks. The maker's range comes first. gas: {min, max} from the data plate. */
  function judge(list, got, gas) {
    const limits = gas && pos(gas.min) && pos(gas.max) && gas.max > gas.min ? gas : null;
    const rows = list.map(r => { const v = got[r.id]; if (typeof v !== 'number' || !Number.isFinite(v)) return { ...r, got: null, ok: null }; const ok = r.kind === 'gas' ? (limits ? v >= limits.min && v <= limits.max : null) : r.kind === 'hz' ? Math.abs(v - 60) <= 0.5 + 1e-9 : r.kind === 'loadhz' ? Math.abs(v - 60) <= 2 + 1e-9 : Math.abs(v - r.want) / r.want <= 0.05 + 1e-9; return { ...r, got: v, ok }; });
    const bad = rows.filter(r => r.ok === false), has = (...k) => bad.some(r => k.includes(r.id)), notes = [];
    if (rows.some(r => r.kind === 'gas' && r.got !== null && r.ok === null)) notes.push('Enter the lowest and highest gas pressure from the data plate to judge the gas readings.');
    const open = rows.filter(r => r.kind === 'neutral' && r.got !== null), line = rows.find(r => r.id === 'ab');
    if (has('gl') && !has('gs')) notes.push('Gas pressure is fine at rest but not under load. Look at the pipe size, the regulator and the meter.'); else if (has('gs')) notes.push('The supply pressure is wrong before the engine starts. Have the gas fitter set it.');
    if (open.some(r => !r.ok) && line && line.ok) notes.push('Lines are right but a neutral reading is not. Stop the generator. Look for a loose or open neutral.'); else if (has('ab', 'bc', 'ca')) notes.push('No-load voltage is off. Do not transfer any load. Check the breaker, the connections and the maker’s voltage setting.');
    if (has('hz')) notes.push('Check the maker’s no-load frequency. Older governors are set higher, up to about 63 Hz.');
    if (has('lv', 'lhz') && !has('ab', 'hz')) notes.push('It sags under load. It is overloaded, or short of fuel. Take load off and read the gas pressure.');
    const complete = rows.every(r => r.got !== null);
    return { rows, bad, notes, complete, ok: complete && rows.every(r => r.ok === true) };
  }

  const WIRES = (s, neutral) => (s.phases === 3 ? 3 : 2) + (neutral === 'none' ? 0 : 1);
  /** Quantities from the entries. runM is one way. 10% is a planning allowance. */
  function materials(d) {
    const e = d.equip || {}, s = d.system, out = [], add = (what, qty) => out.push({ what, qty }), run = pos(d.runM) ? d.runM * 1.1 : null, m = run === null ? 'measure the run' : d.unit === 'ft' ? n(run / FT, 0) + ' ft' : n(run, 0) + ' m', by2 = k => run === null ? k + ' × the run' : d.unit === 'ft' ? n(k * run / FT, 0) + ' ft' : n(k * run, 0) + ' m', A = v => pos(v) ? amps(v) : 'size not entered';
    const wires = WIRES(s, d.neutral);
    add(`Generator, ${pos(e.kw) ? n(e.kw) + ' kW on ' + by(FUELS, d.fuel).name.toLowerCase() : 'size not entered'}, ${s.name}`, '1');
    add(`${d.auto ? 'Automatic' : 'Manual'} transfer switch, ${A(e.ats)}, ${poles(s, d.neutral)}-pole${d.scope.id === 'service' ? ', marked for service entrance' : ''}, with a Canadian approval mark`, '1');
    if (d.scope.id === 'selected') { add('Panel for the chosen circuits, with breakers', '1'); add(`Breaker in the main panel to feed the switch, ${A(e.normal)}`, '1'); }
    add(`Power wire, generator to switch, good for at least ${A(e.breaker)} after corrections`, `${wires} wires, ${by2(wires)} in all`); add('Bonding wire, generator to switch', m);
    if (d.auto) add('Control wire, sized from the maker’s length chart', m);
    add('Conduit or cable, fittings and supports', m); add('Warning tape over buried wire', 'if buried, ' + m);
    if (d.neutral !== 'solid') add('Grounding wire, electrode and clamp at the generator', '1 set');
    add('Base: compacted crushed stone with a slab or patio stones, or the maker’s pad', '1');
    if (d.fuel === 'diesel') add('Fuel tank, piping, vent and fill, by the fuel contractor', '1 set'); else add('Gas pipe, shut-off valve and the maker’s flexible connector, by the gas fitter', '1 set');
    add('Starting battery, the type the maker lists', '1'); add('Carbon monoxide alarms', 'one on each level'); add('Labels: two sources, neutral, generator location, shut-off', '1 set');
    return out;
  }

  /** The whole procedure for these choices. */
  function steps(d) {
    const e = d.equip || {}, s = d.system, three = s.phases === 3, gas = d.fuel !== 'diesel', stages = [], S = (key, text, more) => ({ key, text, ...(more || {}) }), stage = (id, title, list) => stages.push({ id, title, steps: list.filter(Boolean).map(x => ({ id: id + '-' + x.key, ...x })) });
    const scope = d.scope.id, solid = d.neutral === 'solid', none = d.neutral === 'none', p = poles(s, d.neutral), hot = three ? 'A, B and C' : 'both lines', big = three ? 400 : 600;
    stage('plan', 'Before you start', [
      d.lifeSafety && S('life', 'Stop. Have a designer plan the life safety supply.', { stop: true, why: 'It needs its own transfer switch, CSA C282 and ESA plan review. The steps below do not cover it.', ref: 'Section 46' }),
      S('permit', 'File the notification of work with ESA, or get the permit your area needs.', { why: 'A generator wired to a transfer switch needs one.' }),
      S('review', `Send plans to ESA first if the service or generator is ${big} A or more.`, { why: 'The same goes for life safety loads, and for more than 10 kW that runs in parallel with the utility.', ref: 'Rule 2-010' }),
      S('gasperson', gas ? 'Book a licensed gas fitter. Give them the full-load BTU/h and the pressure on the data plate.' : 'Book a licensed fuel contractor for the tank and piping.', { why: gas ? 'Ask the gas supplier if the meter and regulator are big enough. A larger meter can take weeks.' : 'Tank size, containment and distance have their own rules.' }),
      S('local', 'Ask the municipality about noise, setbacks and a building permit.'),
      S('utility', scope === 'service' ? 'Book the utility to disconnect and reconnect the service.' : 'Tell the utility if it asks for notice of standby generators.'),
      d.auto && scope !== 'selected' && S('everything', 'List every load that can run, or lock it out with load management.', { stop: true, why: 'An automatic switch moves the whole panel at once, with nobody there to turn loads off.' }),
      S('approved', `Check the transfer switch label: ${p}-pole, Canadian approval mark${scope === 'service' ? ', and marked for service entrance' : ''}.`, { stop: true, why: 'Some imported units are marked for the United States only. Interlocks that screw to a panel cover are not accepted in Ontario.', ref: 'Rules 2-024 and 14-612' }),
      S('book', 'Have both makers’ instructions on site.', { why: 'They decide clearances, wire lists, torque and start-up.' })
    ]);
    stage('place', 'Set the generator', [
      S('locate', 'Call to have buried services located before you dig.', { stop: true }),
      S('mark', 'Mark the spot and measure every clearance on the Site tab.', { stop: true, why: 'Exhaust has carbon monoxide. It must not reach a window, door, vent or air intake.' }),
      gas && S('relief', `Keep it ${d.fuel === 'lp' ? '3 m from propane' : '1 m from natural gas'} regulator and relief vents.`, { stop: true, why: 'ESA treats the generator as a source of sparks.', ref: 'Rule 2-328' }),
      S('water', 'Pick high ground, away from downspouts, sprinklers, sump discharge and drifting snow.'),
      S('base', 'Build the base the maker asks for, level and firm.', { why: 'If the maker is silent, TSSA accepts compacted crushed stone with a slab or patio stones, with the top at least 2 in. above the ground. That advisory covers small gas units, up to about 26 kW.' }),
      S('room', 'Leave working space at the access doors. Do not use a spot where things get parked or stored.', { ref: 'Rule 28-902' }),
      S('set', 'Lift it at the maker’s points, set it, and fasten it down if the maker says so.'),
      S('co', 'Put a carbon monoxide alarm on every level of the building.', { stop: true })
    ]);
    stage('lock', 'Lock out', [
      S('off', 'Put the generator control to OFF. Take out its control fuse and leave the battery disconnected.', { stop: true, why: 'With utility power off, a generator left in AUTO starts by itself.' }),
      S('utility', scope === 'service' ? 'Have the utility disconnect the service. Lock and tag it.' : 'Turn off and lock out the supply you will work on. Tag it.', { stop: true, why: scope === 'service' ? 'The line side of the main stays live until the utility opens it.' : 'The line side of the main switch stays live.' }),
      S('other', 'Lock out solar, batteries and any other source.', { stop: true }), S('zero', 'Prove the tester, test dead, then prove the tester again.', { stop: true })
    ]);
    stage('fuel', gas ? 'Gas (by the gas fitter)' : 'Fuel (by the fuel contractor)', gas ? [
      S('pipe', 'Size the pipe for the generator at full load with every other appliance running.', { link: ['#gas', 'See the gas check'] }), S('valve', 'Fit a shut-off valve near the unit, and the maker’s flexible connector.', { why: 'The flexible piece stops vibration from reaching the pipe. Do not bend or bury it.' }),
      S('leak', 'Test every joint for leaks.', { stop: true }), S('fueltype', `Confirm the engine is set for ${d.fuel === 'lp' ? 'propane' : 'natural gas'}.`, { why: 'Many units ship set for one fuel and are changed on site.' }), S('pressure', 'Read the gas pressure with the engine off and write it below.')
    ] : [S('tank', 'Set the tank, vents, fill and piping.'), S('leak', 'Test for leaks.', { stop: true }), S('pumps', 'Put fuel transfer pumps and air dampers on the generator’s own supply.', { stop: true, why: 'ESA describes a unit that overheated and ran out of fuel because these were left on utility power.' })]);
    stage('wire', 'Transfer switch and power wire', [
      S('mount', 'Mount the transfer switch where it can be reached.', { ref: 'Rule 2-308' }),
      scope === 'service' && S('line', `Land the service wires on the switch’s UTILITY terminals, and the existing panel on LOAD.`, { stop: true }),
      scope === 'after' && S('line', 'Run the load side of the main switch to UTILITY, and the panel to LOAD.', { stop: true }),
      scope === 'selected' && S('line', `Feed UTILITY from a ${pos(e.normal) ? amps(e.normal) : 'correctly sized'} breaker in the main panel. Feed the new panel from LOAD.`, { stop: true }),
      scope === 'selected' && S('move', 'Move each chosen circuit, with its own neutral and bonding wire, into the new panel.', { stop: true, why: 'A neutral left in the old panel trips GFCI and AFCI breakers and can overload the wire. Keep the two halves of a shared-neutral circuit together.' }),
      S('disconnect', 'Check that the generator has its own disconnect. If it does not, add one.', { ref: 'Rule 28-906' }),
      S('size', `Power wire from the generator breaker: at least ${pos(e.breaker) ? amps(e.breaker) : 'the breaker rating'} after corrections.`, { link: ['/circuit-sizing.html', 'Size the wire'], ref: 'Rule 28-904', why: 'With no factory breaker, the wire to the first breaker needs 115% of the nameplate current.' }),
      S('drop', 'Check voltage drop over the run.', { link: ['/power-design.html#drop', 'Check the drop'] }),
      S('trench', 'If it is buried, check the depth and lay warning tape above it.', { link: ['/burial-depth.html', 'Find the depth'], ref: 'Rule 12-012', why: gas ? 'In a shared trench, ESA’s advice is at least 300 mm sideways between gas and electrical.' : '' }),
      S('pull', `Pull ${hot}${none ? '' : ', the neutral'} and a bonding wire. Land them on the switch’s GENERATOR terminals.`, { stop: true, why: none ? 'The generator neutral does not go to the transfer switch.' : '' }),
      three && S('rotation', 'Match the phase order at the switch: A, B, C from both sources.', { stop: true, why: 'Reversed phases run motors backwards on generator power only.' }),
      S('seal', 'Seal the conduit where it enters the building.', { why: 'It keeps out water and exhaust.' }), S('torque', 'Tighten every lug with a torque wrench and mark it.', { link: ['/termination-torque.html', 'Torque values'] })
    ]);
    stage('ground', 'Ground and bond', [
      S('bond', 'Run the bonding wire the whole way: service, transfer switch, generator frame.', { link: ['/grounding-bonding.html', 'Size the bond'] }),
      solid && S('float', 'Leave the generator neutral off the frame. Take out the bonding jumper if there is one. Do not ground the neutral there.', { stop: true, why: 'The utility neutral is already grounded at the service. A second bond puts neutral current on the bonding wire.', ref: 'Rule 10-210, ESA Bulletin 10-10-10' }),
      solid && S('joined', 'Join the utility, generator and load neutrals on the switch’s neutral bar.', { stop: true }),
      solid && S('neutralsign', 'Put a sign at the neutral: do not disconnect while either source is on.', { why: 'It can carry current from either source.' }),
      !solid && S('jumper', 'Bond the generator neutral once, at the generator or at its first switch.', { stop: true, ref: 'Rules 10-212 and 10-214' }), !solid && S('electrode', 'Run a grounding wire from that same point to a grounding electrode.', { stop: true, ref: 'Rules 10-212 and 10-214', link: ['/grounding-bonding.html', 'Size it'] }),
      d.neutral === 'switched' && S('apart', `Keep the generator neutral and utility neutral apart. They meet only through the ${p}-pole switch.`, { stop: true }),
      none && S('noneutral', 'Confirm that no load on this switch uses a neutral.', { stop: true, why: 'With no generator neutral at the switch, line-to-neutral loads would have no safe return.' }),
      none && S('capneutral', 'Insulate the generator neutral from the utility neutral. Do not join them at the switch.', { stop: true }),
      scope === 'service' && S('service', 'Make the transfer switch the one place where the service neutral is bonded and grounded. Take the neutral bond out of the old panel and run a bonding wire between them.', { stop: true, why: 'ESA allows two other ways when the old service wire is reused. Read Bulletin 10-24-2 before you choose one.', ref: 'Rule 10-210, ESA Bulletin 10-24-2' }),
      scope === 'after' && S('service', 'Leave the neutral bond in the existing main switch. Do not bond the neutral in the transfer switch or the panel after it.', { stop: true, ref: 'Rule 10-210' }),
      scope === 'selected' && S('service', 'Take the bonding screw out of the new panel. Keep neutral and ground apart there and in the transfer switch.', { stop: true, ref: 'Rule 10-210' }),
      S('label', `Check the generator’s label: ${solid ? 'NEUTRAL FLOATING' : 'NEUTRAL BONDED TO FRAME'}.`, { stop: true, why: 'The label has to match what you built. If the bond is at the first switch instead, ask the maker and inspector how to mark it.' })
    ]);
    stage('control', d.auto ? 'Control wire and battery' : 'Battery', [
      d.auto && S('wires', 'Wire the start signal, utility sensing and charger terminals from the makers’ drawing.', { stop: true, why: 'Terminal names differ between makers. Some carry 240 V and some 12 V.' }),
      d.auto && S('separate', 'Keep control wire apart from power wire unless both makers and the insulation rating allow sharing.'), d.auto && S('length', 'Size control wire from the maker’s length chart.'),
      d.auto && S('shed', 'Wire the load management, then name the load on each module.', { why: 'Skip this if nothing is locked out.' }), S('charger', 'Connect the battery charger and any cold weather heater to a supply that stays on.'),
      S('battery', 'Connect the battery: positive first, then negative. Leave the control OFF.', { stop: true, why: 'Reversed leads can ruin the controller.' })
    ]);
    stage('check', 'Check before starting', [
      S('oil', gas ? 'Check the oil, and coolant if it has any. Open the gas valve.' : 'Check the oil, coolant and fuel.'), S('clear', 'Take out packing, tools and scrap. Clear the air openings.'),
      S('megger', 'Test the insulation of the power wire. Disconnect it from the generator and controls first.', { stop: true, why: 'Test voltage damages regulators and controllers.' }), !none && S('oneneutral', solid ? 'With the generator neutral lifted, confirm it has no path to the frame. Then reconnect it.' : 'Confirm the generator neutral reaches ground at one place only.', { stop: true }),
      S('labels', 'Label the service, the panels and the generator: two sources, and where each one shuts off.'), S('covers', 'Put the covers back on before power.', { stop: true })
    ]);
    stage('start', 'First start', [
      S('breaker', 'Open the generator breaker, then start it by hand.', { stop: true }), S('listen', 'Listen and look. Stop it for leaks, smoke, knocking or exhaust going toward the building.'),
      S('noload', 'Close the generator breaker. Read voltage and frequency at the switch’s GENERATOR terminals.', { stop: true, why: 'Do not go on until they are right.', readings: true }), three && S('phase', 'Check phase rotation on both sources. They must match.', { stop: true }),
      S('transfer', 'Stop it. With both sources off, work the switch by hand if the maker allows it.', { stop: true, why: 'Never work it by hand with power on.' }), S('load', 'Run it on load for 20 to 30 minutes. Add the loads in steps, up to the most it will carry.', { why: 'Read voltage, frequency and gas pressure at full load.' }), S('legs', `Measure the amps on ${three ? 'each phase' : 'both lines'} and balance them.`)
    ]);
    stage('outage', 'Prove it in a real outage', [
      d.auto ? S('auto', 'Put the control in AUTO. Open the utility main and time the start and transfer.', { stop: true, why: 'Test with utility power really off. That shows up pumps, dampers and controls that were left on the wrong supply.' }) : S('manual', 'Open the utility main. Start the generator, transfer, then turn on one load at a time.', { stop: true }),
      S('nofeed', 'With the generator carrying the load, prove the utility side of the switch is dead.', { stop: true, why: 'Power going back up the line can kill a line worker.', ref: 'Rule 14-612' }), S('motor', 'Start the largest motor with everything else on. Watch for lights that dim badly or contactors that drop out.'),
      d.auto && S('locked', 'Check that every locked-out load stays off until there is room for it.'), S('return', 'Turn the utility back on. Check the transfer back and the cool-down stop.'), S('inside', 'Check for carbon monoxide indoors while it runs.', { stop: true })
    ]);
    stage('handover', 'Hand over', [
      S('inspect', 'Get the electrical inspection and the gas approval.', { stop: true }), d.auto && S('exercise', 'Set the exercise day and time.'), S('teach', 'Show the owner how to stop it, where the shut-offs are, and what it will not run.'), S('record', 'Leave the readings, load list, drawings and manuals. Write the first service date on the unit.'), S('auto', d.auto ? 'Leave the control in AUTO and the breaker closed.' : 'Leave the transfer switch on UTILITY.', { stop: true })
    ]);
    return stages;
  }

  /** Everything at once. Ticks belong to the choices that change the steps, not to a load or a distance. */
  function plan(input) {
    const system = by(SYSTEMS, input.system), scope = by(SCOPES, input.scope), fuel = by(FUELS, input.fuel), nt = by(NEUTRALS, input.neutral);
    if (!system || !scope || !fuel || !nt) throw new Error('Choose the system, the hookup, the neutral and the fuel.');
    if (nt.id === 'none' && system.phases !== 3) throw new Error('A 120/240 V building has neutral loads. Choose another neutral setting.');
    if (nt.id === 'none' && (input.loads || []).some(r => r.hookup === 'ln')) throw new Error('A load on the list uses the neutral. Choose another neutral setting.');
    const d = { ...input, system, scope, fuel: fuel.id, neutral: nt.id, auto: input.auto !== false, lifeSafety: !!input.lifeSafety }, L = load(system, input.loads || [], input.spare), list = checks(d, L), place = site(d.fuel, input.needs, input.got), stages = steps(d);
    const count = state => list.concat(place).filter(c => c.state === state).length;
    return { ...d, load: L, checks: list, site: place, stages, materials: materials(d), readings: readings(d), poles: poles(system, nt.id), fix: count('fix'), look: count('look'), todo: count('todo') + L.missing.length, count: stages.reduce((a, s) => a + s.steps.length, 0), key: [system.id, scope.id, nt.id, fuel.id, d.auto ? 'auto' : 'manual', d.lifeSafety ? 'life' : ''].join('|') };
  }

  const api = { SYSTEMS, SCOPES, NEUTRALS, FUELS, FT, by, hookups, poles, load, checks, clearances, site, readings, judge, materials, steps, plan };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBGeneratorInstall = api;
})(typeof window === 'object' ? window : globalThis);
