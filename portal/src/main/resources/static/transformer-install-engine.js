/* Transformer installation steps, one procedure for each connection. No page code here, so the tests and every app use the same file.
   Device sizes and wire currents come from transformerProtection in offline-calculators.js. Nothing is sized a second time here.
   Sources, and what still needs a licensed Code book, are in docs/TRANSFORMER_INSTALLATION.md. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports, calc = node ? require('./offline-calculators.js') : root.EWBOfflineCalculators;
  const ROOT3 = Math.sqrt(3), n = (v, d = 1) => Number(v).toLocaleString('en-CA', { maximumFractionDigits: d }), volts = v => n(v, 0) + ' V', amps = v => n(v, v < 100 ? 1 : 0) + ' A';

  /* supply and load: which bushings each side lands on. neutral: the bushing that starts the new neutral, or null.
     float: a wye point on the supply side that must stay unconnected. start: the example the page opens with. */
  const CONFIGS = [
    { id: 'step-down', name: 'Step-down, delta to wye', group: 'Three-phase', phases: 3, way: 'down', supply: ['H1', 'H2', 'H3'], load: ['X1', 'X2', 'X3'], neutral: 'X0', start: [75, 600, 208], about: 'The usual building transformer, such as 600 V to 120/208 V.' },
    { id: 'step-up', name: 'Step-up, delta to wye', group: 'Three-phase', phases: 3, way: 'up', supply: ['X1', 'X2', 'X3'], load: ['H1', 'H2', 'H3'], neutral: 'H0', start: [15, 208, 600], about: 'Built as a step-up: delta on the low side, and a wye with its own neutral on the high side.' },
    { id: 'reverse', name: 'Step-down unit fed backwards', group: 'Three-phase', phases: 3, way: 'up', supply: ['X1', 'X2', 'X3'], load: ['H1', 'H2', 'H3'], neutral: null, float: 'X0', start: [15, 208, 600], about: 'A delta–wye step-down unit used to step up. The output is a delta with no neutral.' },
    { id: 'delta-delta', name: 'Delta to delta', group: 'Three-phase', phases: 3, way: 'any', supply: ['H1', 'H2', 'H3'], load: ['X1', 'X2', 'X3'], neutral: null, start: [45, 600, 240], about: 'Three-wire load with no neutral.' },
    { id: 'single-3w', name: '120/240 V, three-wire', group: 'Single-phase', phases: 1, way: 'down', supply: ['H1', 'H2'], load: ['X1', 'X4'], neutral: 'X2–X3', join: 'series', start: [25, 600, 240], about: 'Secondary coils in series, with the neutral at the middle.' },
    { id: 'single-2w', name: '120 V, two-wire', group: 'Single-phase', phases: 1, way: 'down', supply: ['H1', 'H2'], load: ['X1–X3'], neutral: 'X2–X4', join: 'parallel', start: [5, 600, 120], about: 'Secondary coils in parallel.' },
    { id: 'bank-wye', name: 'Three units, delta to wye', group: 'Bank of three single-phase units', phases: 3, way: 'any', bank: true, supply: ['H1', 'H2'], load: ['X1'], neutral: 'X2', start: [75, 600, 208], about: 'Three matching units. The three X2 bushings join to make the neutral.' },
    { id: 'bank-delta', name: 'Three units, delta to delta', group: 'Bank of three single-phase units', phases: 3, way: 'any', bank: true, corner: true, supply: ['H1', 'H2'], load: ['X1', 'X2'], neutral: null, start: [75, 600, 240], about: 'Three matching units with a closed delta on both sides.' }
  ];
  const find = id => CONFIGS.find(c => c.id === id) || null;

  function need(v, name) { if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Error('Enter ' + name + '.'); return v; }
  function check(input) {
    const c = find(input.config); if (!c) throw new Error('Choose the connection.');
    const kva = need(input.kva, 'the transformer kVA'), pv = need(input.pv, 'the supply voltage'), sv = need(input.sv, 'the load voltage');
    if (kva > 3000) throw new Error('Check the kVA. These steps are for building transformers.');
    if (pv > 750 || sv > 750) throw new Error('These steps stop at 750 V. High voltage work needs its own procedure.');
    if (c.way === 'down' && pv <= sv) throw new Error('This connection steps down, so the supply voltage must be the higher one.');
    if (c.way === 'up' && pv >= sv) throw new Error('This connection steps up, so the load voltage must be the higher one.');
    if (c.id === 'single-2w' && sv > 150) throw new Error('This connection is for a two-wire load at about 120 V, with one side grounded.');
    if (c.id === 'single-3w' && sv > 300) throw new Error('Enter the line-to-line load voltage, usually 240 V.');
    return { c, kva, pv, sv };
  }
  /** Which bushings the supply lands on. A delta–delta or bank unit can step either way, and H is always the high side. */
  const sides = (c, pv, sv) => c.way === 'any' && pv < sv ? { supply: c.supply.map(x => x.replace('H', 'X')), load: c.load.map(x => x.replace('X', 'H')), neutral: c.neutral && c.neutral.replace(/X/g, 'H'), turned: true } : { supply: c.supply, load: c.load, neutral: c.neutral, turned: false };

  // System names round 346 V up to 347 V.
  const neutralVolts = sv => Math.round(sv) === 600 ? 347 : sv / ROOT3;

  /** What a meter should show at no load. to: 'phase' compares with the nameplate, 'zero' should be close to nothing. */
  function readings(c, sv) {
    const out = [], add = (id, name, want, kind) => out.push({ id, name, want, kind });
    if (c.phases === 3) {
      [['ab', 'A to B'], ['bc', 'B to C'], ['ca', 'C to A']].forEach(([id, s]) => add(id, s, sv, 'line'));
      if (c.neutral) { ['a', 'b', 'c'].forEach(p => add(p + 'n', p.toUpperCase() + ' to neutral', sv / ROOT3, 'neutral')); ['a', 'b', 'c'].forEach(p => add(p + 'g', p.toUpperCase() + ' to ground', sv / ROOT3, 'ground')); }
    } else if (c.join === 'series') { add('ab', 'Line 1 to line 2', sv, 'line'); add('an', 'Line 1 to neutral', sv / 2, 'neutral'); add('bn', 'Line 2 to neutral', sv / 2, 'neutral'); add('ag', 'Line 1 to ground', sv / 2, 'ground'); add('bg', 'Line 2 to ground', sv / 2, 'ground'); }
    else { add('an', 'Line to neutral', sv, 'line'); add('ag', 'Line to ground', sv, 'ground'); }
    if (c.neutral) add('ng', 'Neutral to ground', 0, 'zero');
    return out;
  }
  /** Reads the entered measurements. Within 5% is a planning mark, not a Code limit. */
  function judge(list, measured) {
    const rows = list.map(r => { const v = measured[r.id]; if (v === null || v === undefined || !Number.isFinite(v)) return { ...r, got: null }; const off = r.kind === 'zero' ? null : (v - r.want) / r.want * 100; return { ...r, got: v, off, ok: r.kind === 'zero' ? Math.abs(v) <= 2 : Math.abs(off) <= 5 + 1e-6 }; });
    const done = rows.filter(r => r.got !== null), bad = kind => done.some(r => r.kind === kind && !r.ok), notes = [];
    if (done.some(r => !r.ok)) {
      const wrong = done.filter(r => r.kind === 'line'), same = wrong.length && wrong.every(r => !r.ok && Math.sign(r.off) === Math.sign(wrong[0].off)) && Math.max(...wrong.map(r => r.off)) - Math.min(...wrong.map(r => r.off)) < 3;
      if (bad('line') && same && wrong.every(r => Math.abs(r.off) < 15)) notes.push('All lines are off by about the same amount. Measure the supply, then look at the taps.');
      else if (bad('line')) notes.push('A line voltage is wrong. Turn it off and lock it out. Check the connections against the nameplate drawing.');
      else if (bad('neutral')) notes.push('The lines are right but the neutral is not. Turn it off and lock it out. Check the neutral bushing and its joint.');
      else if (bad('ground') || bad('zero')) notes.push('The neutral is not tied to ground the way it should be. Turn it off and lock it out. Check the system bonding jumper.');
    }
    return { rows, notes, complete: done.length === rows.length, ok: done.length === rows.length && done.every(r => r.ok) };
  }

  /** Sizes, straight from the existing calculator. */
  function sizing({ c, kva, pv, sv }, both, device) {
    const r = calc.transformerProtection({ kva, primaryVoltage: pv, secondaryVoltage: sv, phases: c.phases, type: 'dry', device, secondaryProtected: both });
    const pick = r.recommendedA, use = pick ?? r.maximumA, wire = pick === null ? r.wireWithMaximum : r.wireWithRecommended;
    return { rule: r.rule, primaryA: r.primaryCurrentA, secondaryA: r.secondaryCurrentA, pick, most: r.maximumA, use, second: r.secondaryMaximumA, wireP: wire && wire.primaryA, wireS: wire && wire.secondaryA, throughA: use === null ? null : use * pv / sv, inrushA: r.inrushAtTenthSecondA };
  }

  /** The whole procedure. bond: 'unit' or 'panel'. path: 'electrode' or 'supply'. protect: 'both' or 'primary'. device: 'breaker' or 'fuse'. */
  function plan(input) {
    const got = check(input), { c, kva, pv, sv } = got, both = input.protect !== 'primary', device = input.device === 'fuse' ? 'fuse' : 'breaker', z = sizing(got, both, device), at = sides(c, pv, sv), up = sv > pv, atUnit = input.bond !== 'panel', electrode = input.path !== 'supply';
    const list = a => a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a.at(-1), ph = c.phases === 3 ? 'three phase wires' : 'two supply wires', loadVolts = c.id === 'single-3w' ? n(sv / 2, 0) + '/' + volts(sv) : c.neutral && c.phases === 3 ? n(neutralVolts(sv), 0) + '/' + volts(sv) : volts(sv), each = c.bank ? kva / 3 : kva;
    const stages = [], stage = (id, title, steps) => stages.push({ id, title, steps: steps.filter(Boolean).map((s, i) => ({ id: id + '-' + (s.key || i + 1), ...s })) });
    const S = (key, text, more) => ({ key, text, ...(more || {}) });

    stage('plan', 'Before you start', [
      S('permit', 'File the notification of work with ESA, or get the permit your area needs.'),
      S('plate', c.bank ? `Read all three nameplates. They must match: ${n(each, 1)} kVA, same voltages, same impedance, same polarity.` : `Read the nameplate. It must say ${n(kva)} kVA, ${c.phases === 3 ? 'three' : 'single'}-phase, ${volts(pv)} and ${loadVolts}.`, { why: 'The drawing on the nameplate decides the connections. If it differs from this page, follow the nameplate.' }),
      c.id === 'step-up' && S('built', 'Confirm the nameplate shows a delta on the supply side and a wye with H0 on the load side.', { stop: true, why: 'If the wye is on the supply side, this is a step-down unit fed backwards. Choose that connection instead.' }),
      c.id === 'reverse' && S('allowed', 'Get the maker’s written word that this unit may be fed backwards.', { stop: true, why: 'The maker sets the terms. Expect more inrush than normal, and a lower output voltage under load.' }),
      c.id === 'reverse' && S('noneutral', 'Confirm that nothing on the load side needs a neutral.', { stop: true, why: 'The output is a delta. It cannot supply line-to-neutral loads.' }),
      at.turned && S('allowed', 'Confirm the maker allows the low side to be the supply.', { stop: true, why: 'Feeding the low side can raise the inrush.' }),
      S('load', 'Check that the load fits the kVA.', { link: ['/transformer-loads.html', 'Add up the loads'] }),
      S('ratings', `Check that panels, breakers and wire are rated for their side: ${volts(pv)} on the supply, ${loadVolts} on the load.`),
      S('book', 'Have the maker’s instructions on site.', { why: 'They give the wall clearance, lifting points, shipping bolts, cable entry area, taps and torque.' })
    ]);
    stage('place', 'Set it in place', [
      S('damage', 'Look for damage, and for water or dust inside.', { why: 'A damp unit must be dried and tested before power.' }),
      S('air', 'Leave the wall clearance on the nameplate. Plan on at least 150 mm around vented sides, and 300 mm from anything that burns.', { why: 'Use the larger of the nameplate distance and Rule 26-246. A few inches is often not enough.', ref: 'Rule 26-246' }),
      S('panels', 'Keep it out of the 1 m working space in front of panels and disconnects. It cannot sit under them.', { ref: 'Rule 2-308, ESA Bulletin 2-9' }),
      each > 50 && S('access', 'Leave 1 m on each side you open to reach the terminals.', { why: 'This applies above 50 kVA.', ref: 'Rule 2-312' }),
      S('lift', 'Lift only at the maker’s points. Use a stand, wall or hanger rated for the weight.'),
      S('floor', 'On a floor that burns, check for an open bottom or a warning label. It may need a steel plate underneath.', { ref: 'Rule 26-004' }),
      S('pads', 'Set it on vibration pads. Leave the anchors loose until the conduit lines up.', { why: 'Pads are not a Code item. They cut the hum.' }),
      S('shipping', 'Take out the shipping braces and loosen the shipping bolts as the maker says.', { why: 'The core has to float on its own rubber pads. Tight shipping bolts make it loud.' })
    ]);
    stage('lock', 'Lock out', [
      S('off', 'Turn off and lock out the supply, and tag it.', { stop: true }),
      S('back', 'Lock out anything on the load side that could feed back, such as a generator, solar or a second source.', { stop: true, why: up ? `Voltage on the ${volts(sv)} side comes back out at ${volts(pv)}, and the other way around.` : `${volts(sv)} on the load side puts about ${volts(pv)} on the supply side.` }),
      S('zero', 'Prove the tester, test both sides dead, then prove the tester again.', { stop: true })
    ]);
    const supplyDevice = z.use === null ? 'a device sized from Rule 26-254' : z.pick === null ? `no more than ${amps(z.most)}` : `${amps(z.pick)}`;
    stage('wire', 'Breakers, conduit and wire', [
      S('disconnect', 'Put a disconnect on the supply side that can be reached and locked. Mark the transformer with where it is.', { ref: 'Rule 26-248', why: 'The breaker feeding it can be the disconnect.' }),
      S('supply-device', `Supply ${device}: ${supplyDevice}.`, { why: (z.pick !== null && z.most > z.pick ? `The rule allows up to ${amps(z.most)}, but then the wire must be larger too. ` : '') + `It must ride through inrush of about ${amps(z.inrushA)} for 0.1 s${c.id === 'reverse' || at.turned ? ', and likely more when fed from this side' : ''}.`, ref: 'Rule ' + z.rule, link: ['/fuse-selector.html', 'Pick the type'] }),
      both ? S('load-device', z.second === null ? 'Load side: choose a device from Rule 26-254. The size is below the smallest one listed here.' : `Load side ${device}: no more than ${amps(z.second)}.`, { ref: 'Rule 26-254' })
        : S('load-device', `Ask the inspector if the supply ${device} may also protect the load wire and panel.`, { stop: true, why: (z.throughA === null ? '' : `Through the transformer it acts like ${amps(z.throughA)} on the load side. `) + (c.neutral && c.phases === 3 ? 'It sees a line-to-neutral fault at only 58% of that ratio. ' : '') + 'A main breaker in the first panel is the simple answer.', ref: 'Rules 14-606 and 26-254' }),
      S('supply-wire', z.wireP === null ? 'Supply wire: at least 125% of full load.' : `Supply wire: at least ${amps(z.wireP)} after corrections.`, { ref: 'Rule 26-256', link: ['/circuit-sizing.html', 'Size the wire'] }),
      S('load-wire', z.wireS === null ? 'Load wire: at least 125% of full load.' : `Load wire: at least ${amps(z.wireS)} after corrections. Check that the panel lugs take that size.`, { ref: 'Rule 26-256', why: both ? 'It must be protected by the load-side device.' : 'With no load-side device, the wire must also suit the supply device seen through the transformer.' }),
      S('entry', 'Bring conduit in low, in the area the maker shows. Do not cover vents or enter above the coils.', { why: 'Heat collects at the top.' }),
      S('chips', 'Cover the coils before you punch or drill. Clean out every chip.'),
      S('flex', 'Finish with a short piece of flexible conduit on each side.', { why: 'It stops vibration from reaching the building.' }),
      S('pull-supply', `Supply side: pull the ${ph} and a bonding wire. Do not bring a neutral.`, { why: c.neutral ? 'The transformer makes a new neutral. The two must not be joined.' : 'Nothing on this transformer connects to the supply neutral.' }),
      S('pull-load', `Load side: pull the ${c.phases === 3 ? 'three phase wires' : c.join === 'series' ? 'two line wires' : 'line wire'}${c.neutral ? ', the neutral' : ''} and a bonding wire.`),
      S('colour', c.phases === 3 ? 'Mark both ends: A red, B black, C blue' + (c.neutral ? ', neutral white or grey' : '') + ', bond green. Label the voltage.' : 'Mark both ends: lines ' + (c.join === 'series' ? 'red and black' : 'black') + ', neutral white or grey, bond green. Label the voltage.', { why: 'Brown, orange and yellow are American colours. Videos and older drawings may show them.' }),
      S('anchor', 'Line everything up, then tighten the anchors.', { why: 'Snug on the pads, not crushed.' })
    ]);
    // Delta–wye follows utility-math.js, so the load side lags the supply by 30 degrees. The tests compare the two.
    const tail = c.corner ? 'BCA' : 'CAB', [s1, s2] = at.supply, [l1, l2] = [at.load[0], at.load[1] || at.neutral];
    const bankLand = () => [
      S('supply', 'Supply delta: ' + [0, 1, 2].map(i => `unit ${i + 1}, ${s1} to ${'ABC'[i]} and ${s2} to ${tail[i]}`).join('; ') + '.', { link: ['/transformer-connections.html', 'See the bank'] }),
      c.corner ? S('load', `Load delta: join unit 1 ${l2} to unit 2 ${l1}, and unit 2 ${l2} to unit 3 ${l1}. Leave unit 3 ${l2} and unit 1 ${l1} apart for now.`, { stop: true, why: 'This is the open corner. It is measured before it is closed. The three load lines come off the three joints.' })
        : S('load', `Load wye: join the three ${l2} bushings. That joint is the neutral. ${l1} of units 1, 2 and 3 are lines A, B and C.`)
    ];
    stage('connect', 'Connect the wires', [
      ...(c.bank ? bankLand() : [
        S('supply', c.phases === 3 ? `Supply: A to ${at.supply[0]}, B to ${at.supply[1]}, C to ${at.supply[2]}.` : `Supply: the two lines to ${list(at.supply)}.`, { why: c.phases === 1 ? 'Units with four high-side leads need their links set for the supply voltage. Use the nameplate drawing.' : '' }),
        c.join === 'series' && S('join', 'Join X2 to X3. That joint is the neutral.', { link: ['/transformer-connections.html', 'See the joints'] }),
        c.join === 'parallel' && S('join', 'Join X1 to X3, and join X2 to X4.', { stop: true, why: 'Joined the wrong way, this is a short circuit. If the marks are missing, stop and prove polarity first.', link: ['/transformer-connections.html', 'See the joints'] }),
        S('load', c.phases === 3 ? `Load: A to ${at.load[0]}, B to ${at.load[1]}, C to ${at.load[2]}${at.neutral ? `, neutral to ${at.neutral}` : ''}.` : c.join === 'series' ? 'Load: line 1 to X1, line 2 to X4, neutral to X2–X3.' : 'Load: line to X1–X3, neutral to X2–X4.')
      ]),
      c.id === 'reverse' && S('float', 'Leave X0 empty. Do not connect it to the supply neutral, the case or ground. Take off any factory strap from X0 to the case.', { stop: true, why: 'The supply neutral is already grounded at its own source. Tying X0 in as well lets current circulate in the windings.' }),
      S('taps', `Set all taps the same, for the supply voltage you measured.`, { why: c.id === 'reverse' || at.turned ? 'The taps are now on the load side, so they work the other way around. Ask the maker.' : 'An easy step to miss. The shipped setting may not suit your supply.', link: ['/transformer-taps.html', 'Pick the tap'] }),
      S('clear', 'Keep every wire off the core and coils, with the clearance the maker gives.'),
      S('torque', 'Clean the contact faces. Tighten with a torque wrench to the maker’s value, using a second wrench to hold the bar. Mark each bolt.', { link: ['/termination-torque.html', 'Torque values'] })
    ].filter(Boolean));
    stage('ground', c.neutral ? 'Ground and bond' : 'Bond, with no neutral', [
      S('case', 'Bond the case: land both bonding wires on the ground bar. Scrape paint under the bar and lugs.', { link: ['/grounding-bonding.html?task=transformer', 'Size the bond'], ref: 'Rule 10-616' }),
      S('core', 'Check that the flexible strap from the core to the case is in place.'),
      ...(c.neutral ? [
        S('jumper', atUnit ? `Install the system bonding jumper from ${at.neutral} to the ground bar, inside the transformer.` : 'Install the system bonding jumper from the neutral bar to the case of the first disconnect or panel.', { stop: true, ref: 'Rule 10-212', link: ['/grounding-bonding.html?task=transformer', 'Size the jumper'] }),
        S('one', atUnit ? 'Take out the bonding screw or strap in the first panel. The neutral is bonded only at the transformer.' : `Leave ${at.neutral} clear of the case. The neutral is bonded only at the first disconnect or panel.`, { stop: true, why: 'Two bonds put neutral current on conduit and metal parts.' }),
        S('electrode', electrode ? `Run a grounding conductor from the same point to the building’s grounding electrode: at least No. 6 copper or No. 4 aluminum.` : 'Use the bonding conductor in the supply as the ground path, joined at the same point as the jumper.', { ref: electrode ? 'Rules 10-114 and 10-212' : 'Rule 10-212', why: electrode ? 'It lands where the system bonding jumper lands.' : 'Rule 10-212 allows this at 750 V or less. Ask the inspector before you rely on it.' })
      ] : [
        S('nojumper', 'Do not bond any phase to the case. This delta has no neutral.', { stop: true, why: 'Grounding one corner is a different design. It needs an engineer and parts rated for it.' }),
        S('detector', 'Install a ground detector, and have the design accepted for an ungrounded system.', { stop: true, why: 'The first ground fault will not trip anything. Without a detector nobody knows it is there.', ref: 'Section 10, ungrounded systems' })
      ]),
      S('bushings', 'Fit bonding bushings or locknuts where the conduit needs them, and jumper them to the ground bar.', { why: 'Vibration loosens plain locknuts.' })
    ]);
    stage('check', 'Check before power', [
      S('tools', 'Take out tools, scrap wire and packing. Vacuum the dust.'),
      S('phase', 'Compare every connection with the nameplate drawing. Have a second person do it.', { stop: true }),
      S('megger', c.neutral ? 'Test insulation. Lift the system bonding jumper first and unplug electronics, then put the jumper back.' : 'Test insulation. Unplug the ground detector and other electronics first, then connect them again.', { stop: true, why: 'Use the maker’s test voltage and lowest value. One maker asks for at least 1 MΩ. Another says readings on dry units can mislead.' }),
      S('continuity', c.neutral ? `Check continuity from the neutral to the case, then to the ${electrode ? 'grounding electrode' : 'supply bond'}.` : 'Check that no phase has continuity to the case.', { stop: true }),
      S('label', 'Label the transformer with what feeds it and what it feeds. Label the load panel with its voltage and source.'),
      S('covers', c.corner ? 'Put all covers on, with the two open-corner leads brought out to a safe test point.' : 'Put all covers on.', { stop: true, why: 'The readings can be taken at the first load-side disconnect, so nobody needs to reach into a live transformer.' })
    ]);
    if (c.corner) stage('corner', 'Measure the open corner', [
      S('meter', `Turn on the supply with no load. Measure from unit 3 ${at.load[1]} to unit 1 ${at.load[0]}. It must be close to 0 V.`, { stop: true, why: `About ${volts(2 * sv)} means one unit is reversed. Closing it would be a short circuit.` }),
      S('close', 'Turn off, lock out and test dead. Then close the corner and put the covers back.', { stop: true })
    ]);
    stage('power', 'Turn on and test', [
      S('open', 'Leave the load-side main and all load breakers off.', { stop: true }),
      S('on', 'Clear people away, stand to the side, and turn on the supply once.', { why: 'A trip at the first moment is often inrush. Find the reason before you try again.' }),
      S('listen', 'Listen. A steady hum is normal. Turn it off at once for arcing, buzzing or a burning smell.'),
      S('read', 'Take the readings listed below, at the first load-side disconnect.', { stop: true, readings: true }),
      !c.neutral && S('detect', 'Check that the ground detector shows all phases healthy.'),
      c.phases === 3 && S('rotation', 'Check phase rotation before you start a motor.'),
      S('loads', 'Turn loads on one at a time. Measure each line and balance them.'),
      S('record', 'Write down the tap, voltages, currents and torque, and leave a copy at the panel.'),
      S('inspect', 'Get the inspection before the work is covered or put into use.')
    ]);
    return { config: c, name: c.name, title: `${n(kva)} kVA, ${volts(pv)} to ${loadVolts}`, sides: at, sizing: z, loadVolts, stages, readings: readings(c, sv), count: stages.reduce((a, s) => a + s.steps.length, 0), key: [c.id, kva, pv, sv, both ? 'both' : 'primary', device, c.neutral ? (atUnit ? 'unit' : 'panel') + (electrode ? '-electrode' : '-supply') : ''].join('|') };
  }

  /** The connection that fits a size from another calculator. The person can change it. */
  function guess({ phases, pv, sv }) { return phases === 3 ? (pv > sv ? 'step-down' : 'step-up') : sv <= 150 ? 'single-2w' : 'single-3w'; }
  const LINKED = ['kva', 'pv', 'sv'];
  function fromLink(text) {
    const q = new URLSearchParams(text), out = {}; for (const k of LINKED) { const v = Number(q.get(k)); if (!(v > 0 && v < 1e6)) return null; out[k] = v; }
    const id = q.get('config'); out.config = find(id) ? id : guess({ phases: Number(q.get('ph')) === 1 ? 1 : 3, ...out }); return out;
  }
  const link = o => '/transformer-install.html#' + new URLSearchParams(Object.entries(o).map(([k, v]) => [k, String(typeof v === 'number' ? Math.round(v * 100) / 100 : v)]));

  const api = { CONFIGS, find, plan, readings, judge, guess, fromLink, link };
  if (node) module.exports = api; else root.EWBTransformerInstall = api;
})(typeof window === 'object' ? window : globalThis);
