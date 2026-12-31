/* Fire alarm, home alarm and security panel arithmetic. No page code. Sources and limits: docs/FIRE_ALARM_TOOL.md. */
(function (root) {
  'use strict';
  // Solid copper, ohms per km of one wire at 20 °C.
  const WIRE = { 18: 20.95, 16: 13.18, 14: 8.286, 12: 5.211 }, SIZES = [18, 16, 14, 12], BATTERIES = [4, 5, 7, 8, 12, 18, 26, 33, 40, 55, 65, 75, 100];
  const ohmsKm = (awg, c = 75) => { if (!WIRE[awg]) throw Error('Pick a wire size.'); return WIRE[awg] * (1 + .00393 * (c - 20)); };
  const EPS = 1e-9;
  function need(v, name, min, max, whole) {
    if (typeof v !== 'number' || !Number.isFinite(v)) throw Error('Enter ' + name + ' as one number.');
    if (v < min || v > max) throw Error('Check ' + name + ': enter ' + min + ' to ' + max.toLocaleString('en-CA') + '.');
    if (whole && !Number.isInteger(v)) throw Error('Enter ' + name + ' as a whole number.'); return v;
  }
  /** Volts at each device, fed from one end. Each length carries the current of every device past it. */
  function along(count, each, start, first, gap, r) { const out = []; let v = start; for (let k = 0; k < count; k++) { v -= (count - k) * each * 2 * r * (k ? gap : first) / 1000; out.push(v); } return out; }

  function nac(i) {
    const count = need(i.count, 'the number of devices', 1, 100, true), each = need(i.each, 'the current of each device', .1, 5000) / 1000, start = need(i.start, 'the panel voltage on battery', 1, 60), min = need(i.min, 'the lowest voltage a device works at', 1, 60), first = need(i.first, 'the length to the first device', 0, 5000), gap = need(i.gap, 'the length between devices', 0, 5000), limit = need(i.limit, 'the circuit current limit', .01, 50), dropLimit = i.dropLimit === null || i.dropLimit === undefined ? null : need(i.dropLimit, 'the panel’s wiring drop limit', .1, 60);
    if (min >= start) throw Error('The panel voltage must be higher than the device’s lowest voltage.');
    const back = i.classA ? need(i.back, 'the length back to the panel', 0, 5000) : null, total = count * each;
    const at = (n, awg) => {
      const r = ohmsKm(awg), out = along(n, each, start, first, gap, r); if (!i.classA) return { volts: out, end: out[n - 1], from: 'start' };
      // Class A: a break next to the panel feeds every device from the other end. Take the worse direction.
      const other = along(n, each, start, back, gap, r).reverse(); return other[0] < out[n - 1] ? { volts: other, end: other[0], from: 'return' } : { volts: out, end: out[n - 1], from: 'start' };
    };
    const good = end => end + EPS >= min && (dropLimit === null || start - end <= dropLimit + EPS), now = at(count, i.awg), length = first + gap * (count - 1);
    let most = 0; for (let n = 1; n <= Math.min(100, Math.floor(limit / each + EPS)); n++) { if (!good(at(n, i.awg).end)) break; most = n; }
    return { total, volts: now.volts, end: now.end, from: now.from, drop: start - now.end, voltsOk: now.end + EPS >= min, dropOk: dropLimit === null || start - now.end <= dropLimit + EPS, currentOk: total <= limit + EPS, smallest: SIZES.find(a => good(at(count, a).end)) || null, most, length: length + (back || 0), lump: start - total * 2 * ohmsKm(i.awg) * Math.max(length, i.classA ? back + gap * (count - 1) : 0) / 1000 };
  }

  const LOADS = { min5: 5, min30: 30, h1: 60, h2: 120 };
  function battery(i) {
    const minutes = LOADS[i.building]; if (!minutes) throw Error('Pick the building type.');
    const hours = need(i.hours, 'the standby hours', 1, 200), margin = need(i.margin, 'the spare capacity', 0, 200), max = i.max === null || i.max === undefined ? null : need(i.max, 'the largest battery the panel charges', 1, 1000), supply = need(i.supply, 'the panel’s total current limit', .1, 100);
    const ma = (v, name) => need(v, name, 0, 100000), n = need(i.detectors, 'the number of detectors', 0, 1000, true);
    const standby = (ma(i.panelStandby, 'the panel standby current') + n * ma(i.detectorEach, 'the current of each detector') + ma(i.otherStandby, 'the other standby current')) / 1000, alarm = (ma(i.panelAlarm, 'the panel alarm current') + n * i.detectorEach + ma(i.otherAlarm, 'the other alarm current')) / 1000 + need(i.horns, 'the horn and strobe current', 0, 100);
    if (!(standby > 0)) throw Error('Enter the standby current of the panel.');
    const base = standby * hours + alarm * minutes / 60, ah = base * (1 + margin / 100), size = BATTERIES.find(b => b + EPS >= ah) || null;
    return { standby, alarm, minutes, hours, base, ah, size, chargeOk: max === null ? null : size !== null && size <= max, supplyOk: alarm <= supply + EPS };
  }

  /** What an ohmmeter reading across a disconnected pair points to. Reading null means open (OL). */
  function meter(i) {
    const eol = need(i.eol, 'the end-of-line resistor', 500, 100000), run = need(i.run, 'the length of the circuit', 1, 5000), perKm = 2 * ohmsKm(i.awg, 20), loop = perKm * run / 1000, m = i.ohms;
    if (i.ground) return { kind: 'ground', loop };
    if (m === null) return { kind: 'open', loop };
    need(m, 'the meter reading', 0, 1e7);
    if (Math.abs(m - eol - loop) <= .1 * eol) return { kind: 'good', loop };
    if (m <= loop * 1.2 + 2) return { kind: 'short', loop, metres: Math.min(run, m / perKm * 1000) };
    if (m > eol + loop) return { kind: 'high', loop, extra: m - eol - loop };
    const across = 1 / (1 / m - 1 / (eol + loop)); return { kind: Math.abs(across - eol) <= .2 * eol ? 'double' : 'leak', loop, across };
  }

  /** A row of devices with one broken wire. Break n is just before device n; the last one is before the resistor or on the way back. */
  function broken(i) {
    const count = need(i.count, 'the number of devices', 1, 12, true), tee = i.tee ? Math.ceil(count / 2) : 0, at = i.at || 0; if (at > count + 1 && at !== 99) throw Error('Pick a wire to break.');
    if (at === 99 && !tee) return broken({ ...i, at: 0 });
    const lost = []; if (at === 99) lost.push(tee); else if (at && !i.classA) for (let k = at; k <= count; k++) lost.push(k);
    return { count, tee, at, lost, trouble: at > 0 && at !== 99, hidden: at === 99 };
  }

  /** Addressable loop: three groups, one faulted. With isolators a short is cut out between the two nearest ones. */
  function isolator(i) {
    const devices = need(i.devices, 'the devices in each group', 0, 159, true), bases = need(i.bases, 'the relay bases in each group', 0, 159, true); if (!(devices + bases)) throw Error('Enter at least one device in each group.');
    const at = [1, 2, 3].includes(i.at) ? i.at : 0, units = devices + 2.5 * bases, open = [], lost = []; let whole = false;
    if (at && i.fault === 'short') { if (!i.fitted) { lost.push(1, 2, 3); whole = true; } else { open.push(at); if (i.classA) { open.push(at + 1); lost.push(at); } else for (let k = at; k <= 3; k++) lost.push(k); } }
    else if (at && !i.classA) for (let k = at; k <= 3; k++) lost.push(k);
    return { at, units, groupOk: !i.fitted || units <= 25, open, lost, whole, each: devices + bases, fitted: i.fitted ? (i.classA ? 4 : 3) : 0 };
  }

  /** Four floors on addressable wiring. A place is a floor, 1 to 4, or the riser above floor 1 to 3, as 5 to 7.
      loop: up through every floor and back. oneway: the same, with no way back. panel: isolators at the panel and one run to each floor. */
  function floors(i) {
    const N = 4, fit = i.fit, classA = i.layout === 'loop', all = [1, 2, 3, 4]; if (!['loop', 'oneway', 'panel'].includes(i.layout) || !['two', 'one', 'none'].includes(fit)) throw Error('Pick the wiring.');
    const each = need(i.each, 'the devices on each floor', 1, 159, true);
    if (i.layout === 'panel') {
      const at = all.includes(i.at) ? i.at : 0, whole = !!at && i.fault === 'short' && fit === 'none', lost = whole ? all : at ? [at] : [];
      return { at, lost, open: at && i.fault === 'short' && !whole ? ['p' + at] : [], whole, fitted: fit === 'none' ? 0 : N, devices: lost.length * each };
    }
    const at = [1, 2, 3, 4, 5, 6, 7].includes(i.at) ? i.at : 0, row = [];
    for (const k of all) { if (fit !== 'none') row.push('a' + k); row.push(k); if (fit === 'two' && (classA || k < N)) row.push('b' + k); if (k < N) row.push(k + N); }
    if (fit === 'one' && classA) row.push('b' + N);
    const isIso = x => typeof x === 'string', floorsIn = a => a.filter(x => typeof x === 'number' && x <= N), fitted = row.filter(isIso).length; let lost = [], open = [], whole = false;
    if (at) {
      const s = row.indexOf(at);
      if (i.fault !== 'short') lost = classA ? [] : floorsIn(row.slice(s));
      else { const before = row.slice(0, s).findLastIndex(isIso), after = row.findIndex((x, k) => k > s && isIso(x)); if (before < 0) { lost = all; whole = true; } else { open = classA ? [row[before], row[after]] : [row[before]]; lost = floorsIn(row.slice(before, classA ? after : undefined)); } }
    }
    return { at, lost, open, whole, fitted, devices: lost.length * each };
  }

  /** Heights in metres from the finished floor, against limits the person typed in. ref: which part of the device the rule measures. */
  function mount(i) {
    const min = i.min ?? null, max = i.max ?? null; if (min === null && max === null) return { state: 'norule' };
    if (min !== null) need(min, 'the lowest height', 0, 10); if (max !== null) need(max, 'the highest height', 0, 10);
    if (min !== null && max !== null && min > max) throw Error('The lowest height is above the highest. Check the rule.');
    const h = need(i.height, 'the device height', .01, 3), floor = need(i.floor, 'the floor still to be added', 0, 1), up = { centre: 0, top: h / 2, bottom: -h / 2 }[i.ref]; if (up === undefined) throw Error('Pick what the rule measures to.');
    const inside = x => (min === null || x + EPS >= min) && (max === null || x <= max + EPS);
    if (i.check) {
      if ((i.measured ?? null) === null) return { state: 'nomeasure', min, max };
      const at = need(i.measured, 'the measured height', 0, 10) - floor; if (at < 0) throw Error('The measured height is below the finished floor.');
      return { state: 'checked', at, ok: inside(at), move: min !== null && at + EPS < min ? min - at : max !== null && at > max + EPS ? max - at : 0, min, max };
    }
    const target = (i.want ?? null) !== null ? need(i.want, 'the height you want', 0, 10) : min !== null && max !== null ? (min + max) / 2 : min ?? max, centre = target - up + floor;
    if (centre - h / 2 < floor - EPS) throw Error('The device would sit in the floor. Check the heights.');
    return { state: 'marked', target, ok: inside(target), centre, top: centre + h / 2, bottom: centre - h / 2, floor, min, max };
  }
  /** Ceiling device: measured distances against the least distances the person typed in. Null pairs are left out. */
  function ceiling(i) {
    const pairs = [['wall', i.wall, i.wallAt], ['vent', i.vent, i.ventAt]].flatMap(([name, least, at]) => (least ?? null) === null ? [] : [{ name, least: need(least, 'the least distance', 0, 100), at: (at ?? null) === null ? null : need(at, 'the measured distance', 0, 1000) }]);
    return { pairs: pairs.map(p => ({ ...p, ok: p.at === null ? null : p.at + EPS >= p.least })), state: !pairs.length ? 'norule' : pairs.some(p => p.at === null) ? 'nomeasure' : 'checked', ok: pairs.length > 0 && pairs.every(p => p.at !== null && p.at + EPS >= p.least) };
  }

  /** Ordinary two-wire circuit: a device that closes across the pair, and a cover switch in series that opens. */
  function tamper(i) {
    const eol = need(i.eol, 'the end-of-line resistor', 500, 100000), blocked = i.cut || (i.before && i.cover), heard = i.active && !blocked, openPath = i.cut || i.cover;
    return { eol, heard, missed: i.active && !heard, trouble: !heard && openPath, ohms: heard ? 0 : openPath ? null : eol };
  }

  /** Sprinkler flow switch with a delay, and a valve switch. Seconds. */
  function sprinkler(i) {
    const delay = need(i.delay, 'the flow switch delay', 0, 120), surge = need(i.surge, 'how long the surge lasts', 0, 600), e = i.event; if (!['normal', 'surge', 'fire', 'valve', 'both', 'cut'].includes(e)) throw Error('Pick what is happening.');
    const flows = e === 'fire' ? Infinity : e === 'surge' ? surge : 0, flow = flows > delay, valve = e === 'valve' || e === 'both';
    return { delay, flow, valve, trouble: e === 'cut', unclear: !!i.shared && (flow || valve), noWater: e === 'both', falseAlarm: e === 'surge' && flow };
  }

  /** Loop cable against the panel's own limits. Resistance follows the longest path. Capacitance counts every metre. */
  function loopCable(i) {
    const run = need(i.run, 'the longest path', .1, 20000), extra = need(i.extra, 'the cable on branches', 0, 20000), pf = need(i.pf, 'the cable capacitance', 1, 2000), add = need(i.add, 'the other resistance', 0, 1000), maxOhms = need(i.maxOhms, 'the panel’s resistance limit', .1, 5000), maxUf = need(i.maxUf, 'the panel’s capacitance limit', .001, 100);
    const perM = awg => 2 * ohmsKm(awg, 20) / 1000, ohms = run * perM(i.awg) + add, uf = (run + extra) * pf / 1e6, byOhms = Math.max(0, (maxOhms - add) / perM(i.awg)), byUf = Math.max(0, maxUf * 1e6 / pf - extra);
    return { ohms, uf, total: run + extra, ohmsOk: ohms <= maxOhms + EPS, ufOk: uf <= maxUf + EPS, longest: Math.min(byOhms, byUf), tight: byOhms <= byUf ? 'ohms' : 'uf', smallest: SIZES.find(a => run * perM(a) + add <= maxOhms + EPS) || null };
  }

  // Contact limits printed in the FRM-1 instructions I56-3502-004.
  const CONTACT = { dc: { amps: 3, volts: 30, name: 'Up to 30 V DC, no coil' }, dccoil: { amps: .46, volts: 30, name: 'Up to 30 V DC, coil or magnet' }, ac24: { amps: 2, volts: 25, name: 'Up to 25 V AC, coil' }, ac120: { amps: .3, volts: 125, name: 'Up to 125 V AC, coil or motor' } };
  function relay(i) {
    const c = CONTACT[i.load]; if (!c) throw Error('Pick the kind of load.');
    const amps = need(i.amps, 'the load current', .001, 100), opens = i.use === 'nc', alarm = i.state === 'alarm'; return { contact: c, amps, ok: amps <= c.amps + EPS, opens, closed: opens !== alarm, terminal: opens ? 'NC' : 'NO' };
  }
  /** Rotary switches on a module: the upper one counts tens up to 15, the lower one ones. */
  const dials = a => { need(a, 'the address', 1, 159, true); return { tens: Math.floor(a / 10), ones: a % 10, stop: a > 99 }; };
  function monitor(i) {
    const cut = i.state === 'cut', active = i.state === 'active' || i.state === 'both', broken = cut || i.state === 'both', heard = active && (!broken || i.classA);
    return { heard, trouble: broken, missed: active && !heard, ohms: i.state === 'active' ? 0 : broken ? null : i.classA ? 0 : 47000 };
  }
  function annunciator(i) {
    const count = need(i.count, 'the number of annunciators', 1, 32, true), amps = (count * need(i.each, 'the current of each annunciator', 1, 1000) + need(i.other, 'the other current on these wires', 0, 5000)) / 1000, run = need(i.run, 'the length to the last annunciator', .1, 10000), limit = need(i.limit, 'the allowed voltage loss', .1, 10), at = awg => amps * 2 * ohmsKm(awg) * run / 1000, drop = at(i.awg), far = run > 1829;
    return { count, amps, drop, dropOk: drop <= limit + EPS, far, tooMany: count > 8, longest: Math.min(1829, limit / (amps * 2 * ohmsKm(i.awg)) * 1000), smallest: far ? null : SIZES.find(a => at(a) <= limit + EPS) || null };
  }

  /** Booster supply: each horn output has its own limit, and all of them share one total. */
  function booster(i) {
    const each = need(i.each, 'the limit of each output', .1, 20), total = need(i.total, 'the total limit', .1, 100), loads = i.loads.map((a, k) => need(a, 'the load on output ' + (k + 1), 0, 100)), sum = loads.reduce((a, b) => a + b, 0) + need(i.aux, 'the auxiliary load', 0, 5000) / 1000;
    if (!(sum > 0)) throw Error('Enter the load on at least one output.');
    const over = loads.flatMap((a, k) => a > each + EPS ? [k + 1] : []); return { loads, each, total, sum, over, totalOk: sum <= total + EPS, spare: total - sum };
  }

  function panel(i) {
    const n = (v, name, max = 100) => need(v, name, 0, max, true), ma = (v, name) => need(v, name, 0, 5000), aux = n(i.keypads, 'the number of keypads') * ma(i.keypadEach, 'the current of each keypad') + n(i.motions, 'the number of motion detectors') * ma(i.motionEach, 'the current of each motion detector') + n(i.smokes, 'the number of smoke detectors') * ma(i.smokeEach, 'the current of each smoke detector') + ma(i.other, 'the other current'), limit = need(i.limit, 'the panel’s auxiliary limit', 1, 20000);
    const siren = ma(i.siren, 'the siren current'), hours = need(i.hours, 'the standby hours', 1, 200), board = ma(i.board, 'the board’s own current'), ah = ((aux + board) * hours + siren * need(i.minutes, 'the siren minutes', 0, 600) / 60) / 1000;
    const volts = need(i.volts, 'the transformer voltage', 5, 50), va = need(i.va, 'the transformer VA', 1, 500), run = need(i.run, 'the transformer wire length', 0, 500), amps = va / volts, drop = amps * 2 * ohmsKm(i.awg) * run / 1000;
    if (drop >= volts) throw Error('That transformer wire is too long to work at all.');
    return { aux, limit, spare: limit - aux, auxOk: aux <= limit + EPS, ah, size: BATTERIES.find(b => b + EPS >= ah) || null, amps, drop, percent: drop / volts * 100, atPanel: volts - drop };
  }

  /** Ohms a zone input sees. Contact: nc or no. Style: eol or deol (normally closed only). null means open. */
  function zone(i) {
    const R = need(i.eol, 'the resistor value', 100, 100000), deol = i.style === 'deol', atPanel = !deol && i.atPanel, nc = deol || i.contact === 'nc', s = i.state; let ohms;
    if (deol) ohms = { normal: R, active: 2 * R, cut: null, short: 0 }[s];
    else if (atPanel) ohms = nc ? { normal: R, active: null, cut: null, short: R }[s] : { normal: R, active: 0, cut: R, short: 0 }[s];
    else ohms = nc ? { normal: R, active: null, cut: null, short: 0 }[s] : { normal: R, active: 0, cut: null, short: 0 }[s];
    if (ohms === undefined) throw Error('Pick what is happening.');
    return { ohms, sees: ohms === null ? (deol ? 'tamper' : 'open') : ohms === 0 ? (deol ? 'fault' : 'open') : ohms > R ? 'open' : 'normal', missed: s !== 'normal' && ohms === R, nc, atPanel: !!atPanel };
  }

  function home(i) {
    const storeys = need(i.storeys, 'the number of storeys', 1, 6, true), areas = need(i.areas, 'the number of sleeping areas', 1, 12, true), sleeping = need(i.sleeping, 'the storeys with bedrooms', 1, 6, true), bedrooms = need(i.bedrooms, 'the number of bedrooms', 1, 20, true);
    if (sleeping > storeys) throw Error('Storeys with bedrooms cannot be more than all the storeys.');
    if (areas < sleeping) throw Error('Each storey with bedrooms has at least one sleeping area.');
    if (bedrooms < areas) throw Error('Each sleeping area has at least one bedroom.');
    const shared = storeys - sleeping + areas, inside = i.work === 'new' ? bedrooms : 0;
    return { storeys, sleeping, areas, bedrooms, shared, inside, smoke: shared + inside, co: i.fuel ? shared : 0, combo: i.fuel ? shared : 0 };
  }
  const api = { WIRE, SIZES, BATTERIES, ohmsKm, nac, battery, meter, broken, isolator, floors, mount, ceiling, tamper, sprinkler, loopCable, CONTACT, relay, dials, monitor, annunciator, booster, panel, zone, home };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBFireAlarmMath = api;
})(typeof window === 'object' ? window : globalThis);
