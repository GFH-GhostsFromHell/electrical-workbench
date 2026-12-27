/* Receptacle configurations, special types and the rules that pick between them.
   Slot layouts were redrawn from the ANSI/NEMA WD 6 pattern as two manufacturers publish it. They identify a shape and are not to scale.
   Rule numbers come from published guidance, not the licensed Code. See docs/RECEPTACLE_SELECTOR.md. */
(function (root) {
  'use strict';
  // Slots, seen from the front with the ground up. Face radius 50. Straight blade: [terminal, shape, x, y, length, angle]. v and h are bars, s is a sloped bar.
  const G = ['G', 'u', 0, -31], v = (t, x, y, n) => [t, 'bar', x, y, n, 90], h = (t, x, y, n) => [t, 'bar', x, y, n, 0], s = (t, x, y, n, a) => [t, 'bar', x, y, n, a];
  // Locking: [terminal, 'arc', middle angle (0 is right, 90 is down), degrees covered, hook]. Hook: end (- or +) and side (i in, o out), or m for the middle.
  const a = (t, at, span, hook = '') => [t, 'arc', at, span, hook], pin = ['G', 'pin', 0, 0];
  const three = (x, y, g) => [a(x[0], -55, x[1]), a(y[0], 55, y[1]), a('G', 180, 62, g)], four = (x, y, z, w) => [a('X', -90, x), a('Y', 0, y), a('Z', 90, z), w], wye = w => a('W', 180, 58, w);
  const list = [], VOLTS = {
    '125': ['125 V', 120, 1, 2], '250': ['250 V', 240, 1, 2], '125/250': ['125/250 V', 240, 1, 3], '277': ['277 V', 277, 1, 2], '347': ['347 V', 347, 1, 2], '480': ['480 V', 480, 1, 2], '600': ['600 V', 600, 1, 2],
    '250-3': ['250 V, three-phase', 240, 3, 3], '480-3': ['480 V, three-phase', 480, 3, 3], '600-3': ['600 V, three-phase', 600, 3, 3], '120/208-3': ['120/208 V, three-phase', 208, 3, 4], '277/480-3': ['277/480 V, three-phase', 480, 3, 4], '347/600-3': ['347/600 V, three-phase', 600, 3, 4]
  };
  const add = (id, volts, slots, use, more) => { const amps = Number(id.split('-')[1]), lock = /^(L|SS)/.test(id); list.push({ id: id + 'R', plug: id + 'P', amps, volts, lock, slots, use, ground: slots.some(q => q[0] === 'G') || id === 'SS2-50', ...more }); };
  add('5-15', '125', [G, v('X', -21, 4, 24), v('W', 17, 2, 32)], 'The everyday outlet');
  add('5-20', '125', [G, v('X', -21, 4, 24), ['W', 'T', 14, 2, 32]], 'Kitchen counters, shops and offices on a 20 A circuit', { fits: '5-15P', t: 'h', alias: '5-20RA' });
  add('5-30', '125', [G, v('X', -22, 6, 30), ['W', 'L', 20, 8, 22, 'tr']], 'Single 120 V loads over 20 A');
  add('5-50', '125', [G, v('X', -21, 4, 26), v('W', 21, 2, 34)], 'Large 120 V loads. Rare');
  add('TT-30', '125', [['G', 'round', 0, -29], s('X', -21, 9, 27, 45), s('W', 21, 9, 27, -45)], 'Trailers and RVs with a 30 A cord. It is 120 V, not 240 V');
  add('6-15', '250', [G, h('X', -21, 4, 25), h('Y', 21, 4, 25)], 'Window air conditioners and small 240 V tools');
  add('6-20', '250', [G, h('X', -22, 4, 25), ['Y', 'T', 14, 4, 32]], 'Air conditioners, heaters and shop tools', { fits: '6-15P', t: 'v', alias: '6-20RA' });
  add('6-30', '250', [G, h('X', -23, 5, 28), h('Y', 21, 5, 25)], 'Larger air conditioners and heaters');
  add('6-50', '250', [G, v('X', -21, 3, 34), v('Y', 21, 3, 26)], 'Welders, and car chargers that need no neutral');
  add('14-20', '125/250', [G, v('Y', -22, -4, 24), v('X', 22, -4, 24), h('W', 0, 22, 26)], '120 and 240 V from one outlet, 20 A');
  add('14-30', '125/250', [G, v('Y', -22, -2, 26), v('X', 22, -2, 26), ['W', 'L', 0, 27, 18, 'tr']], 'Clothes dryers');
  add('14-50', '125/250', [G, v('Y', -22, -2, 25), v('X', 22, -2, 25), v('W', 0, 16, 27)], 'Ranges, RVs and car chargers');
  add('14-60', '125/250', [G, v('Y', -22, -4, 26), v('X', 22, -4, 26), h('W', 0, 22, 28)], 'Large 120/240 V equipment');
  add('7-15', '277', [G, s('X', -21, 9, 22, 45), s('W', 21, 9, 22, -45)], '277 V equipment');
  add('7-30', '277', [G, s('X', -22, 4, 24, 45), ['W', 'V', 22, 4, 15]], '277 V equipment, 30 A');
  add('7-50', '277', [G, s('X', -21, 6, 24, 45), s('W', 21, 6, 30, -45)], '277 V equipment, 50 A');
  add('15-20', '250-3', [G, v('Z', -22, -4, 24), h('X', 24, -6, 25), h('Y', 0, 21, 26)], 'Three-phase machines, 208 or 240 V');
  add('15-30', '250-3', [G, h('Z', -26, -6, 25), h('X', 26, -6, 25), h('Y', 0, 21, 26)], 'Three-phase machines, 208 or 240 V');
  add('15-50', '250-3', [G, h('Z', -26, -4, 25), v('X', 28, -2, 26), h('Y', 0, 21, 26)], 'Three-phase machines, 208 or 240 V');
  add('15-60', '250-3', [G, v('Z', -24, -4, 26), h('X', 24, -6, 27), h('Y', 0, 21, 28)], 'Three-phase machines, 208 or 240 V');
  add('L5-15', '125', [a('W', -40, 48), a('X', 85, 50), a('G', 195, 55, '-i')], 'Tools and lights where a cord must not pull out');
  add('L5-20', '125', three(['W', 28], ['X', 54], '+i'), 'Server racks, stages and shops');
  add('L5-30', '125', three(['W', 30], ['X', 50], '+i'), 'Server racks, small generators, 30 A shore power');
  add('L6-15', '250', [a('X', -40, 48), a('Y', 85, 50), a('G', 195, 55, '+o')], '240 V tools and equipment');
  add('L6-20', '250', three(['X', 48], ['Y', 36], '+i'), 'Server racks and 240 V equipment');
  add('L6-30', '250', three(['X', 46], ['Y', 36], '+i'), 'Server racks, UPS units and welders');
  add('L7-15', '277', [a('W', -40, 52), a('X', 85, 50), a('G', 195, 50, '+i')], '277 V lighting');
  add('L7-20', '277', three(['W', 52], ['X', 28], '+o'), '277 V lighting');
  add('L7-30', '277', three(['W', 52], ['X', 28], '+o'), '277 V lighting');
  add('L24-20', '347', [a('W', -130, 34), a('X', 130, 46), a('G', 0, 60, 'm')], '347 V lighting');
  add('L8-20', '480', three(['X', 28], ['Y', 50], '+o'), '480 V single-phase equipment');
  add('L8-30', '480', three(['X', 44], ['Y', 50], '+o'), '480 V single-phase equipment');
  add('L9-20', '600', three(['X', 28], ['Y', 50], '-o'), '600 V single-phase equipment');
  add('L9-30', '600', three(['X', 30], ['Y', 50], '-o'), '600 V single-phase equipment');
  const split = (w, hook) => [a('X', -90, 50), a('Y', 90, 50), a('W', 0, w), a('G', 180, 58, hook)], delta = (x, y, z, hook) => [a('X', -90, x), a('Y', 0, y), a('Z', 90, z), a('G', 180, 58, hook)];
  add('L14-20', '125/250', split(38, '+o'), 'Portable generators');
  add('L14-30', '125/250', split(38, '+i'), 'Portable generators and power inlets');
  add('SS2-50', '125/250', [a('X', 180, 40, '-i'), a('Y', -60, 40, '-i'), a('W', 60, 40)], '50 A shore power for boats. The metal shell is the ground', { name: 'Marine 50 A (SS2-50R)' });
  add('L15-20', '250-3', delta(36, 48, 52, '+o'), 'Three-phase machines, 208 or 240 V');
  add('L15-30', '250-3', delta(38, 48, 52, '+i'), 'Three-phase machines, 208 or 240 V');
  add('L16-20', '480-3', delta(48, 48, 32, '+o'), 'Three-phase machines, 480 V');
  add('L16-30', '480-3', delta(44, 48, 34, '+i'), 'Three-phase machines, 480 V');
  add('L17-30', '600-3', delta(52, 52, 52, '+o'), 'Three-phase machines, 600 V');
  add('L21-20', '120/208-3', [...four(50, 34, 50, wye('-o')), pin], 'Stages, server racks and kitchens');
  add('L21-30', '120/208-3', [...four(50, 36, 50, wye('-i')), pin], 'Stages, server racks and kitchens');
  add('L22-20', '277/480-3', [...four(34, 50, 50, wye('-o')), pin], '277/480 V equipment with a neutral');
  add('L22-30', '277/480-3', [...four(34, 50, 50, wye('-i')), pin], '277/480 V equipment with a neutral');
  add('L23-20', '347/600-3', [...four(50, 50, 32, wye('-o')), pin], '347/600 V equipment with a neutral');
  add('L23-30', '347/600-3', [...four(50, 50, 34, wye('-i')), pin], '347/600 V equipment with a neutral');
  // No ground slot: shown so an old outlet can be recognized.
  const old = { old: true };
  add('1-15', '125', [v('X', -18, 0, 28), v('W', 18, 0, 34)], 'Two-slot outlets in older buildings', old);
  add('10-20', '125/250', [v('W', 0, -25, 26), s('Y', -21, 10, 24, 45), s('X', 21, 10, 24, -45)], 'Older 120/240 V equipment', old);
  add('10-30', '125/250', [['W', 'L', 0, -24, 22, 'bl'], s('Y', -21, 10, 24, 45), s('X', 21, 10, 24, -45)], 'Older dryers', old);
  add('10-50', '125/250', [v('W', 0, -24, 29), s('Y', -21, 10, 26, 45), s('X', 21, 10, 26, -45)], 'Older ranges', old);
  for (const [n, x] of [[15, 26], [20, 40], [30, 34], [50, 34]]) add('11-' + n, '250-3', [h('X', 0, -26, x), s('Z', -18, 14, n > 20 ? 28 : 24, 60), s('Y', 18, 14, n > 20 ? 28 : 24, -60)], 'Older three-phase machines', old);
  add('18-20', '120/208-3', [v('W', 2, -26, 24), v('Z', -22, -3, 24), v('X', 22, -3, 24), h('Y', 0, 22, 26)], 'Older 120/208 V three-phase equipment', old);
  add('18-30', '120/208-3', [['W', 'L', 0, -28, 18, 'bl'], v('Z', -22, -3, 26), v('X', 24, -3, 26), v('Y', 2, 24, 26)], 'Older 120/208 V three-phase equipment', old);
  add('18-50', '120/208-3', [v('W', 2, -28, 26), h('Z', -27, -3, 26), v('X', 28, -3, 26), h('Y', 2, 21, 26)], 'Older 120/208 V three-phase equipment', old);
  add('18-60', '120/208-3', [v('W', 2, -28, 26), v('Z', -24, -3, 26), v('X', 28, -3, 26), h('Y', 2, 21, 26)], 'Older 120/208 V three-phase equipment', old);
  add('L10-20', '125/250', [a('X', -55, 48), a('Y', 55, 44), a('W', 180, 60, '-i')], 'Older 120/240 V equipment', old);
  add('L10-30', '125/250', [a('X', -65, 46), a('Y', 55, 48), a('W', 180, 52, '-i')], 'Older generators', old);
  for (const [n, x, y, z] of [['L18-20', 50, 32, 50], ['L18-30', 50, 50, 50], ['L19-20', 50, 50, 32], ['L19-30', 34, 50, 50], ['L20-20', 50, 50, 32], ['L20-30', 50, 50, 34]]) add(n, { L18: '120/208-3', L19: '277/480-3', L20: '347/600-3' }[n.slice(0, 3)], four(x, y, z, wye(n.endsWith('30') ? '-i' : '-o')), 'Older three-phase equipment with a neutral', old);
  const find = id => list.find(q => q.id === id);

  const SMALL = ['5-15R', '5-20R'], MID = [...SMALL, '6-15R', '6-20R'];
  // Special types: [name, what it is for, how to recognize it, which shapes it is commonly made in]
  const TYPES = {
    hg: ['Hospital grade', 'Holds plugs harder and takes more abuse', 'Green dot on the face', MID],
    ig: ['Isolated ground', 'Keeps electrical noise on the building ground away from sensitive equipment', 'Orange triangle on the face, often an all-orange device', [...MID, 'L5-15R', 'L5-20R', 'L5-30R', 'L6-15R', 'L6-20R', 'L6-30R', 'L14-20R', 'L14-30R', 'L21-20R', 'L21-30R']],
    tr: ['Tamper resistant', 'Shutters stop a child pushing something into one slot', 'TR on the face', SMALL],
    wr: ['Weather resistant', 'Made for sun, cold and moisture. It still needs a proper cover', 'WR on the face', MID],
    gfci: ['GFCI (Class A)', 'Trips on a small leak to ground to protect people', 'Test and Reset buttons', SMALL],
    afci: ['AFCI', 'Trips on arcing that can start a fire', 'Test and Reset buttons, marked AFCI', SMALL],
    red: ['Red: essential power', 'Shows staff which outlets stay on when normal power fails', 'Red device', MID],
    surge: ['Surge protective', 'Limits voltage spikes for electronics', 'Often blue, with a light or alarm', SMALL],
    usb: ['With USB charger', 'Charges phones without an adapter', 'USB ports beside the slots', SMALL],
    ctrl: ['Automatically controlled', 'Turned off by a timer or sensor to save energy', 'Power symbol on the face', SMALL]
  };
  const PLACES = { home: 'In a home', sink: 'Within 1.5 m of a sink, tub or shower', out: 'Outdoors', child: 'Child care, school or hotel room', patient: 'Patient care area', ess: 'On essential (emergency) power', reach: 'Out of reach: behind a fixed appliance or over 2 m up' };
  const JOBS = [
    ['Home', [
      ['general', 'General outlet', ['5-15R'], ['home']], ['kitchen', 'Kitchen counter', ['5-20R', '5-15R'], ['home', 'sink'], 'A counter outlet is a 5-20R, or a 5-15R wired split. A split receptacle is not made as a GFCI, so near a sink use the 5-20R or a GFCI breaker.'],
      ['bath', 'Bathroom', ['5-15R', '5-20R'], ['home', 'sink']], ['fridge', 'Fridge', ['5-15R'], ['home', 'reach']], ['laundry', 'Washing machine', ['5-15R'], ['home'], 'If it is within 1.5 m of the laundry sink, tick that below.'], ['dryer', 'Clothes dryer', ['14-30R'], ['home']], ['range', 'Range or oven', ['14-50R'], ['home'], 'A range often has a 50 A receptacle on a 40 A circuit. Size the circuit from the range nameplate.'],
      ['outdoor', 'Outdoor outlet', ['5-15R', '5-20R'], ['home', 'out']], ['ev', 'Car charger with a plug', ['14-50R', '6-50R'], ['home'], 'Charging is a continuous load: a 50 A circuit carries 40 A. Use a heavy-duty receptacle that the charger maker accepts, or wire the charger in.'], ['ac', 'Air conditioner, 240 V', ['6-15R', '6-20R', '6-30R'], ['home'], 'Match the plug on the unit.']]],
    ['Work and industry', [
      ['shop', 'Shop or garage tools', ['5-20R', '6-20R', 'L5-20R', 'L6-20R'], []], ['welder', 'Welder', ['6-50R', '14-50R', 'L6-30R'], [], 'Size the circuit from the welder nameplate and duty cycle.'], ['gen', 'Portable generator', ['L14-30R', 'L14-20R', 'L5-30R'], [], 'Never feed a building through a receptacle. Use a power inlet and a transfer switch.'], ['rack', 'Server rack or UPS', ['L6-30R', 'L6-20R', 'L5-30R', 'L5-20R', 'L21-30R', 'L21-20R'], []], ['quiet', 'Sensitive electronics', ['5-20R', '5-15R', 'L5-20R'], [], '', ['ig']], ['light347', '347 V lighting', ['L24-20R'], []], ['light277', '277 V lighting', ['L7-20R', 'L7-15R', '7-15R'], []], ['machine208', 'Three-phase machine, 208 or 240 V', ['L15-20R', 'L15-30R', '15-30R', '15-50R', '15-60R'], []], ['machine480', 'Three-phase machine, 480 V', ['L16-20R', 'L16-30R'], []], ['machine600', 'Three-phase machine, 600 V', ['L17-30R'], [], 'The locking type stops at 30 A. For more, use a pin-and-sleeve device.'], ['stage', 'Stage or event power', ['L21-30R', 'L21-20R', 'L5-20R', '14-50R'], []]]],
    ['Health care', [['patient', 'Patient care area', ['5-15R', '5-20R', '6-15R', '6-20R'], ['patient']], ['patientEss', 'Patient care, essential power', ['5-15R', '5-20R', '6-15R', '6-20R'], ['patient', 'ess']], ['patientChild', 'Patient care for children', ['5-15R', '5-20R'], ['patient', 'child']], ['patientWash', 'Washroom in a patient care area', ['5-15R', '5-20R'], ['patient', 'sink']]]],
    ['Public and special', [['school', 'School, child care or hotel room', ['5-15R', '5-20R'], ['child']], ['rv', 'RV or trailer site', ['14-50R', 'TT-30R', '5-20R'], ['out'], 'A 30 A trailer cord is 120 V. Wiring a TT-30R for 240 V destroys the trailer.'], ['boat', 'Boat shore power', ['L5-30R', 'SS2-50R'], ['out'], 'Use marine-rated devices that resist corrosion.'], ['old', 'Replace an old two-slot outlet', ['5-15R'], ['home'], 'Rule 26-702: bond the new ground terminal to ground. With no bond in the box, a three-slot receptacle needs Class A GFCI protection and must not feed other outlets.']]]
  ];
  const job = id => { for (const [, rows] of JOBS) for (const [k, name, ids, places, note, types] of rows) if (k === id) return { id: k, name, ids, places, note: note || '', types: types || [] }; return null; };

  /** Types the place calls for, and types it does not allow. Each has its rule. */
  function rules(c, places) {
    const at = k => places.includes(k), small = SMALL.includes(c.id), mid = MID.includes(c.id), need = {}, ban = {}, advise = {};
    if (small && at('patient') && at('sink')) need.gfci = 'Rule 24-108: washroom receptacles in patient care areas'; else if (small && at('sink')) need.gfci = 'Rule 26-704: within 1.5 m of a sink, tub or shower'; else if (small && at('out')) need.gfci = 'Rule 26-704: outdoors within 2.5 m of finished grade';
    if (small && !at('reach')) { if (at('patient') && at('child')) need.tr = 'Rule 24-108: areas mainly for the care of children'; else if (at('home') || at('child')) need.tr = 'Rule 26-706: ' + (at('home') ? 'homes' : 'child care, schools and hotel rooms'); }
    if (mid && at('patient') && !at('sink')) need.hg = 'Rule 24-108: patient care areas, except washrooms';
    if (mid && at('patient') && at('ess')) need.red = 'Rule 24-108: receptacles on the essential system are red';
    if (at('patient')) { ban.ig = 'Rule 24-108: isolated ground receptacles are not used in patient care areas'; if (!at('ess')) ban.red = 'In patient care areas red is kept for the essential system'; }
    if (mid && at('out')) advise.wr = 'It lasts longer outdoors';
    return { need, ban, advise };
  }
  /** Everything to say about one receptacle: what is missing, what clashes, what to remember. */
  function check(c, types, places) {
    const r = rules(c, places), at = k => places.includes(k), out = [], name = k => TYPES[k][0], made = k => TYPES[k][3].includes(c.id), say = (level, text) => out.push({ level, text });
    if (c.old) say('bad', 'This shape has no ground. It is here so you can recognize it. Do not choose it for new work.');
    for (const [k, why] of Object.entries(r.need)) if (!types.includes(k)) say('bad', `${name(k)} is needed. ${why}.` + (k === 'gfci' ? ' A GFCI breaker ahead of it also works.' : ''));
    for (const [k, why] of Object.entries(r.ban)) if (types.includes(k)) say('bad', `Take off “${name(k)}”. ${why}.`);
    for (const k of types) if (!made(k)) say('bad', `${name(k)} is not commonly made as a ${c.id}.`);
    for (const [k, why] of Object.entries(r.advise)) if (!types.includes(k)) say('warn', `${name(k)} is a good idea here. ${why}.`);
    if (types.includes('gfci') && types.some(k => ['ig', 'usb', 'surge', 'ctrl', 'red'].includes(k))) say('warn', 'Check that a maker sells this combination. A GFCI breaker can protect a plain one instead.');
    else if (types.length > 3) say('warn', 'Check that a maker sells this combination.');
    if (at('out')) say('do', `Use a wet-location cover${MID.includes(c.id) ? ', marked Extra Duty (Rule 26-708)' : ' (Rule 26-708)'}, that stays closed over the plug.`);
    if (at('home') && SMALL.includes(c.id)) say('do', 'Check arc-fault protection for the circuit (Rule 26-658).');
    if (types.includes('ig')) say('do', 'Run its own insulated bonding conductor for the isolated ground. The box and plate are still bonded the normal way.');
    if (at('patient')) say('do', 'Place it so it is not used by mistake for other equipment. Mark housekeeping outlets.');
    if (at('patient') && at('sink')) say('do', 'Keep it within 1.5 m of the sink and outside the tub or shower.');
    if (at('sink') && !at('patient') && SMALL.includes(c.id)) say('do', 'Do not place it on the counter in front of the sink. The wall behind the sink has a limit too (Rule 26-700).');
    if (c.lock && c.id !== 'SS2-50R') say('do', 'Read the number on the face. Some locking shapes look alike, such as the 20 A and the larger 30 A.');
    return out;
  }
  /** Shapes for a supply and a load, smallest rating that carries it. */
  function match({ volts, amps, continuous, style }) {
    if (!Object.hasOwn(VOLTS, volts)) throw Error('Pick the supply.'); if (!(Number.isFinite(amps) && amps > 0 && amps <= 1000)) throw Error('Enter the load in amps.');
    const need = continuous ? amps / .8 : amps, all = list.filter(c => !c.old && c.volts === volts && (!style || c.lock === (style === 'lock'))), big = all.filter(c => c.amps >= need - 1e-9), rating = big.length ? Math.min(...big.map(c => c.amps)) : null;
    return { need, rating, picks: big.filter(c => c.amps === rating), most: all.length ? Math.max(...all.map(c => c.amps)) : null };
  }
  const wires = c => { const three = c.volts.endsWith('-3'), hot = c.slots.map(q => q[0]).filter(t => 'XYZ'.includes(t)).sort(); return [...hot.map(t => [t, three ? 'Phase' : 'Hot', 'Brass screw']), ...(c.slots.some(q => q[0] === 'W') ? [['W', 'Neutral, white', 'Silver screw']] : []), ...(c.ground ? [['G', 'Bond, green or bare', 'Green screw']] : [])]; };
  const facts = c => { const q = VOLTS[c.volts], w = wires(c); return { volts: q[0], poles: w.filter(x => x[0] !== 'G').length, wires: w.length, phase: q[2], carry: c.amps * .8 }; };
  const spec = (c, types) => `CSA ${c.id} receptacle, ${c.amps} A, ${VOLTS[c.volts][0]}, ${facts(c).poles}-pole ${facts(c).wires}-wire${c.ground ? ' grounding' : ''}, ${c.lock ? 'locking' : 'straight blade'}${types.length ? '. ' + types.map(k => TYPES[k][0]).join(', ') : ''}. Matching plug: ${c.plug}.`;

  /* ---- pictures ---- */
  const INK = '#1c2126', pt = (r, d) => { const q = d * Math.PI / 180; return [r * Math.cos(q), r * Math.sin(q)].map(x => Math.round(x * 100) / 100).join(' '); };
  function shape(slot, plug, c) {
    const [t, kind, x, y, n, more] = slot, fill = plug ? `fill="${t === 'G' ? '#2d7a3e' : '#b98a2c'}" stroke="${INK}" stroke-width="1"` : `fill="${INK}"`, W = 6.4;
    const bar = (cx, cy, len, turn) => `<rect x="${cx - len / 2}" y="${cy - W / 2}" width="${len}" height="${W}" ${fill}${turn ? ` transform="rotate(${turn} ${cx} ${cy})"` : ''}/>`;
    if (kind === 'u') return `<path d="M-6 ${y - 6}H6V${y + 1}A6 6 0 0 1-6 ${y + 1}Z" ${fill}/>`; if (kind === 'round' || kind === 'pin') return `<circle cx="${x}" cy="${y}" r="6" ${fill}/>`;
    if (kind === 'bar') return bar(x, y, n, more); if (kind === 'T') return plug ? bar(c.t === 'h' ? x + 5 : x, y, 26, c.t === 'h' ? 0 : 90) : bar(x, y, n, 90) + bar(x + 8, y, 16, 0);
    if (kind === 'L') { const q = n / 2, d = more === 'tr' ? `M${x - q} ${y - q}H${x + q}V${y + q}H${x + q - W}V${y - q + W}H${x - q}Z` : `M${x - q} ${y - q}H${x - q + W}V${y + q - W}H${x + q}V${y + q}H${x - q}Z`; return `<path d="${d}" ${fill}/>`; }
    if (kind === 'V') return `<path d="M${x - n} ${y + n / 2}L${x} ${y - n / 2}L${x + n} ${y + n / 2}L${x + n - 4.6} ${y + n / 2 + 4.6}L${x} ${y - n / 2 + 9.2}L${x - n + 4.6} ${y + n / 2 + 4.6}Z" ${fill}/>`;
    const from = x - y / 2, to = x + y / 2, R1 = 24, R2 = 31, hook = n || '', at = hook[0] === '-' ? from : to, step = hook[0] === '-' ? 12 : -12, arc = (p, q, r1, r2) => `M${pt(r2, p)}A${r2} ${r2} 0 0 1 ${pt(r2, q)}L${pt(r1, q)}A${r1} ${r1} 0 0 0 ${pt(r1, p)}Z`, lo = Math.min(at, at + step), hi = Math.max(at, at + step);
    return `<path d="${arc(from, to, R1, R2)}${hook === 'm' ? arc(x - 8, x + 8, 18, R1 + .5) : hook ? hook[1] === 'i' ? arc(lo, hi, 18, R1 + .5) : arc(lo, hi, R2 - .5, 36) : ''}" ${fill}/>`;
  }
  /** One face, radius 50 around 0,0. Letters name the terminals. A plug is the mirror image. */
  function face(c, { plug = false, letters = false, fill = '#f5f1e6' } = {}) {
    const spot = q => { const [t, k, x, y] = q; if (k === 'u' || k === 'round') return [14, y + 4]; if (k === 'pin') return [13, 5]; if (k === 'arc') { const r = 41, d = x * Math.PI / 180; return [r * Math.cos(d), r * Math.sin(d) + 4]; } if (k === 'L') return q[5] === 'tr' ? [x - 5, y + 11] : [x + 8, y - 1]; if (k === 'V') return [x, y + 21]; if (k === 'bar' && q[5] === 0 && (y < 15)) return [x, y + 15]; const size = Math.hypot(x, y) || 1; if (Math.abs(x) < 5) return y > 0 ? [k === 'bar' && q[5] === 0 ? 0 : 13, k === 'bar' && q[5] === 0 ? y + 16 : y + 6] : [13, y + 3]; return [x / size * (k === 'T' ? 34 : 41), y / size * 41 + 4 + (k === 'T' ? 12 : 0)]; };
    const flip = plug ? ' transform="scale(-1 1)"' : ''; return `<circle r="50" fill="${fill}" stroke="${INK}" stroke-width="2"/><g${flip}>${c.slots.map(q => shape(q, plug, c)).join('')}</g>${letters ? c.slots.map(q => { const [x, y] = spot(q); return `<text x="${plug ? -x : x}" y="${y}" text-anchor="middle" style="fill:${q[0] === 'G' ? '#1d6a30' : INK};font:750 11px system-ui,sans-serif">${q[0]}</text>`; }).join('') : ''}`;
  }

  const api = { list, find, VOLTS, TYPES, PLACES, JOBS, job, rules, check, match, wires, facts, spec, face, SMALL, MID }; if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBReceptacles = api;
})(typeof window === 'object' ? window : globalThis);
