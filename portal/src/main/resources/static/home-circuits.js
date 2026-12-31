/* EV charger and hot tub circuits for a house: breaker, wire for each run, voltage drop, room on the service, and placement checks.
   Rules come from ESA Bulletins 8-3-16, 68-7-16 and 86-1-7 and the published text of Rule 68-058. Wire values are the app's 75 °C planning values. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports, calc = node ? require('./offline-calculators.js') : root.EWBOfflineCalculators, burial = node ? require('./burial-depth-math.js') : root.EWBBurialDepth;
  const KOHM = { copper: 12.9, aluminum: 21.2 }, SMALL = { copper: { '14 AWG': 15, '12 AWG': 20, '10 AWG': 30 }, aluminum: { '12 AWG': 15, '10 AWG': 25 } }, FT = .3048, DROP = 3, SETTINGS = [80, 64, 48, 40, 32, 24, 16];
  const f = (x, d = 1) => x.toLocaleString('en-CA', { maximumFractionDigits: d }), next = a => calc.tables.ratings.find(x => x + 1e-9 >= a);
  const area = size => { if (/kcmil/.test(size)) return parseFloat(size) * 1000; const n = /^(\d)\/0/.exec(size), g = n ? 1 - Number(n[1]) : parseInt(size, 10); return (5 * 92 ** ((36 - g) / 39)) ** 2; };
  function need(v, name, min, max) { if (typeof v !== 'number' || !Number.isFinite(v)) throw Error('Enter ' + name + ' as one number.'); if (v < min || v > max) throw Error('Check ' + name + ': enter ' + min + ' to ' + max + '.'); return v; }
  const percent = (amps, volts, metres, size, metal) => 2 * KOHM[metal] * amps * (metres / FT) / area(size) / volts * 100;

  function wire(run, breaker, amps, volts, factor, terminal, share, where) {
    const table = calc.tables[run.metal], carries = row => row[1] * factor, held = row => !(SMALL[run.metal][row[0]] < breaker), fits = row => held(row) && carries(row) + 1e-9 >= breaker, small = row => percent(amps, volts, run.metres, row[0], run.metal) <= share + 1e-9;
    const name = ' ' + run.metal, out = { ...run, where };
    if (terminal === 60) {
      const row = table.find(r => r[0] === run.size); if (!row) throw Error('For 60 °C or unmarked terminals, pick the wire size ' + where + '.');
      out.size = row[0]; out.ampacity = need(run.own, 'the 60 °C ampacity ' + where, 1, 1000) * factor; out.fits = held(row) && out.ampacity + 1e-9 >= breaker;
    } else if (run.size) { const row = table.find(r => r[0] === run.size); if (!row) throw Error('That size is not in the' + name + ' list.'); out.size = row[0]; out.ampacity = carries(row); out.fits = fits(row); }
    else { const least = table.find(fits), row = table.find(r => fits(r) && small(r)); if (!row) throw Error('No listed' + name + ' size carries this ' + where + '. Shorten the run or design it separately.'); out.size = row[0]; out.ampacity = carries(row); out.fits = true; out.raised = row !== least ? least[0] : ''; }
    out.drop = percent(amps, volts, run.metres, out.size, run.metal); return out;
  }

  function service(s, kind, amps, volts) {
    if (s.method === 'none') return null;
    const limit = need(s.limit, 'the service limit', 1, 1200), kw = amps * volts / 1000, managed = kind === 'ev' ? s.ems : 'none', out = { method: s.method, limit, full: amps * volts / 240 };
    out.added = managed === 'monitor' ? 0 : managed === 'cap' ? need(s.cap, 'the load manager’s limit', 0, 200) * volts / 240 : out.full;
    if (s.method === 'history') { out.before = need(s.peak, 'the highest hourly kWh', .01, 500) * 1250 / 240; out.total = out.before + out.added; out.room = limit - out.before; }
    else {
      const n = (v, name, max) => need(v, name, 0, max), base = { groundArea: need(s.above, 'the floor area above ground', 1, 5000), upperArea: 0, basementArea: n(s.basement, 'the basement area', 5000), rangeKw: n(s.range, 'the range size', 60), roomHeatKw: n(s.heat, 'the electric heat', 200), centralHeatKw: 0, acKw: n(s.ac, 'the air conditioning', 60), interlocked: !!s.interlocked, otherOver1500Kw: n(s.other, 'the other large loads', 200), voltage: 240 };
      const already = n(s.already, 'the water heating, chargers and tubs already there', 200), before = calc.calculate('service/residential', { ...base, dedicated100Kw: already, evseKw: 0 }), after = calc.calculate('service/residential', { ...base, dedicated100Kw: already + (kind === 'tub' ? kw : 0), evseKw: kind === 'ev' ? out.added * 240 / 1000 : 0 });
      out.before = before.calculatedBeforeMinimumW / 240; out.total = Math.max(after.calculatedBeforeMinimumW, after.minimumRuleLoadW) / 240; out.minimum = after.minimumRuleLoadW > after.calculatedBeforeMinimumW; out.room = after.minimumRuleLoadW / 240 > limit + 1e-9 ? -1 : limit - out.before;
    }
    out.ok = out.total <= limit + 1e-9; out.fits = kind === 'ev' && !out.ok && out.room >= 0 ? SETTINGS.find(a => a < amps && a * volts / 240 <= out.room + 1e-9) || 0 : null; return out;
  }

  function calculate(i) {
    const ev = i.kind === 'ev', volts = need(i.volts, 'the voltage', 100, 347), amps = need(i.amps, ev ? 'the charging current' : 'the tub’s current', 1, ev ? 80 : 100), factor = need(i.factor, 'the wire correction', 10, 100) / 100, checks = [], add = (level, text) => checks.push({ level, text });
    let breaker, why;
    if (ev && i.plug) { breaker = 50; why = 'a 50 A receptacle needs a 50 A breaker'; if (amps > 40) add('bad', 'A 50 A receptacle suits up to 40 A of charging. Set the charger to 40 A or less, or wire it in directly.'); }
    else if (!ev && i.nameplate !== null && i.nameplate !== undefined) { breaker = need(i.nameplate, 'the breaker on the nameplate', 15, 125); why = 'from the tub’s nameplate'; if (!calc.tables.ratings.includes(breaker)) throw Error('Check the breaker on the nameplate: ' + breaker + ' A is not a standard size.'); if (amps > breaker) throw Error('The tub draws more than that breaker. Check the nameplate.'); if (amps > breaker * .8 + 1e-9) add('warn', `${f(amps)} A is over 80% of a ${breaker} A breaker. Check the maker’s instructions and Rule 8-104.`); }
    else { breaker = next(amps * 1.25); why = f(amps) + ' A × 1.25 for a long steady load'; if (!ev) add('warn', 'This breaker is an estimate. Use the size on the tub’s nameplate.'); }
    const runs = i.runs.filter((r, n) => !n || i.disconnect), total = runs.reduce((a, r) => a + need(r.metres, 'the run length', .1, 1000), 0), names = runs.length > 1 ? ['to the disconnect', 'from the disconnect'] : ['to the ' + (ev ? 'charger' : 'tub')];
    const wires = runs.map((r, n) => wire(r, breaker, amps, volts, factor, i.terminal, DROP * r.metres / total, names[n])), drop = wires.reduce((a, w) => a + w.drop, 0);
    for (const w of wires) if (!w.fits) add(i.terminal === 60 && w.ampacity >= amps ? 'warn' : 'bad', `${w.size} ${w.metal} ${w.where} is good for ${f(w.ampacity)} A, less than the ${breaker} A breaker.${i.terminal === 60 ? ' Check whether Rule 14-104 allows it.' : ''}`);
    if (drop > DROP + 1e-9) add('warn', `Voltage drop is ${f(drop)}%. Rule 8-102 normally limits one circuit to 3%.`);
    const room = service(i.service, i.kind, amps, volts);
    if (!room) add('warn', 'Service not checked. Pick a method below before you add this load.');
    else if (room.ok) add('ok', `The service has room: ${against(room)}.`);
    else add('bad', `The service is over its limit: ${against(room)}.` + (!ev ? ' A service upgrade or load control needs its own design.' : room.fits ? ` Setting the charger to ${room.fits} A would fit.` : room.room < 0 ? ' It is over before the charger is added.' : ' Load management may avoid an upgrade.'));

    if (ev) {
      const toGround = i.volts === 240 ? 120 : i.volts === 208 ? 120 : i.volts; // 120/240 V and 120/208 V systems
      if ((amps > 60 || toGround > 150) && !i.disconnect) add('bad', 'A charger over 60 A needs its own disconnect (Rule 86-304).');
      else if (!(amps > 60 || toGround > 150)) add('ok', 'No separate disconnect is required at 60 A or less (Rule 86-304).');
      add(i.guarded ? 'ok' : 'warn', i.guarded ? 'Charger is out of reach of vehicles.' : 'Protect the charger from vehicles: 1 m away, 1 m above grade, or behind a bollard (Rule 2-200).');
      add('do', i.service.ems === 'none' || i.service.method === 'none' ? 'Give the charger its own circuit (Rule 86-300).' : 'Use an approved energy management system and keep its instructions on site (Rules 8-106 and 8-500).');
      if (i.lowered) add('do', 'Label the charger with its set current, breaker and wire size, and lock the setting (ESA Bulletin 86-1-7).');
      if (i.plug) add('do', 'Use the receptacle and any GFCI the charger’s instructions call for.');
    } else {
      const d = need(i.distance, 'the distance from the tub', 0, 100), atDisconnect = i.gfci === 'disconnect' && i.disconnect;
      if (!i.disconnect) add('warn', 'No outdoor disconnect. Check the tub’s instructions.');
      else if (i.barrier) add('ok', 'The disconnect is behind a permanent barrier with no gaps.');
      else if (atDisconnect && d < 3) add('bad', `The GFCI is ${f(d, 2)} m from the tub. Keep it 3 m away or behind a permanent barrier (Rule 68-068).`);
      else if (d < 1) add('bad', `The disconnect is ${f(d, 2)} m from the tub. Keep controls at least 1 m away (Rule 68-404).`);
      else add('ok', atDisconnect ? `The GFCI is ${f(d, 2)} m from the tub (3 m or more).` : `The disconnect is ${f(d, 2)} m from the tub (1 m or more).`);
      add('do', 'Use a Class A GFCI (Rule 68-068).');
      add('do', 'Bond the tub’s metal parts with No. 6 copper or larger (Rule 68-058).');
      add('do', { ground: 'Bury a bare No. 6 copper ring 450 to 600 mm out from the tub and 100 to 150 mm deep, and bond it to the tub (Rule 68-058).', rebar: 'Bond the steel in the concrete around the tub. If you cannot, use a bare No. 6 copper ring (Rule 68-058).', deck: 'A raised wood or composite deck normally needs no ring. Bond any metal within reach, and confirm with ESA.', indoor: 'Indoors: bond metal and any reinforced floor within reach. Confirm the ring with ESA.' }[i.surface]);
      add('do', 'Keep receptacles at least 1.5 m from the tub, and GFCI receptacles 3 m unless guarded (Rules 68-064 and 68-068).');
    }
    let cover = null; if (i.buried !== 'none') { cover = burial.table53[i.buried][i.driveway ? 'vehicular' : 'ordinary'].low; add('do', `Bury it with at least ${cover} mm of cover${i.driveway ? ' under the driveway' : ''} (Table 53). Get locates before digging.`); }
    add('do', 'File a notification with ESA before the work, and follow the maker’s instructions.');
    return { ev, volts, amps, breaker, why, wires, drop, room, checks, cover, poles: 2, metres: total, kw: amps * volts / 1000, input: i };
  }
  /** Shows more digits when rounding would hide that the total is over the limit. */
  const against = s => { const d = !s.ok && f(s.total) === f(s.limit) ? 2 : 1; return `${f(s.total, d)} A of ${f(s.limit)} A`; };
  const label = r => (r.ev ? 'EV charger' : 'Hot tub') + ', ' + f(r.amps) + ' A at ' + r.volts + ' V';
  function report(r) {
    const s = r.room, t = [label(r), `Breaker: ${r.breaker} A, 2-pole${r.ev ? '' : ', Class A GFCI protection'} (${r.why})`];
    for (const w of r.wires) t.push(`Wire ${w.where}: ${w.size} ${w.metal}, ${f(w.metres)} m, ${f(w.ampacity)} A, ${f(w.drop, 2)}% drop${w.raised ? ' (raised from ' + w.raised + ' for voltage drop)' : ''}`);
    t.push(`Voltage drop: 2 × K × A × ft ÷ circular mils = ${f(r.drop, 2)}% in all`, `Wire values: ${r.input.terminal === 60 ? 'entered from your code book' : '75 °C planning values, for terminals marked 75 °C'}${r.input.factor < 100 ? ', corrected to ' + r.input.factor + '%' : ''}`);
    if (s) t.push('', s.method === 'history' ? `House peak: ${f(r.input.service.peak, 2)} kWh × 1.25 × 1000 ÷ 240 V = ${f(s.before, 2)} A (Rule 8-106 8))` : `House load without it: ${f(s.before)} A (Rule 8-200)`, `Added: ${f(s.added)} A${s.added < s.full ? ' with load management, instead of ' + f(s.full) + ' A' : ' at 100%'}`, `Total: ${against(s)}${s.minimum ? ' (the Rule 8-200 minimum)' : ''}`);
    const mark = { ok: 'OK', bad: 'FIX', warn: 'CHECK', do: 'TO DO' }; t.push('', ...r.checks.map(c => mark[c.level] + ': ' + c.text)); return t.join('\n');
  }
  const api = { calculate, report, area, percent, KOHM, SETTINGS }; if (node) { module.exports = api; return; }

  /* ---- the page ---- */
  const R = root.EWBSaved, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), DRAFT = 'ewb.homeCircuits.draft.v1', TOOL = 'home-circuits';
  const shared = { volts: '240', factor: '100', terminal: '75', size1: '', size2: '', own1: '', own2: '', buried: 'none', driveway: false, method: 'none', limit: '100', peak: '', above: '140', basement: '0', range: '12', heat: '0', ac: '4', interlocked: false, other: '9.5', already: '0', ems: 'none', cap: '16' };
  const start = { ev: { ...shared, amps: '32', connect: 'wired', lowered: false, guarded: false, disconnect: false, metres1: '15', metal1: 'copper', metres2: '2', metal2: 'copper' }, tub: { ...shared, amps: '40', nameplate: '50', disconnect: true, gfci: 'disconnect', distance: '3', barrier: false, surface: 'ground', metres1: '15', metal1: 'copper', metres2: '5', metal2: 'copper' } };
  let state = { kind: 'ev', ev: { ...start.ev }, tub: { ...start.tub } }, result = null;
  const take = d => { if (!d || !start[d.kind]) return; const own = k => ({ ...start[k], ...Object.fromEntries(Object.entries(d[k] || {}).filter(([n, v]) => n in start[k] && typeof v === typeof start[k][n])) }); state = { kind: d.kind, ev: own('ev'), tub: own('tub') }; };
  try { take(JSON.parse(root.localStorage.getItem(DRAFT))); } catch (e) { /* start from the example */ }
  const asked = new URLSearchParams(root.location.search).get('task'); if (start[asked]) state.kind = asked;
  const say = (s, bad) => { $('message').textContent = s; $('message').className = 'hint' + (bad ? ' badText' : ''); };

  const field = (k, text, wide) => `<label class="field${wide ? ' wide' : ''}"><span>${text}</span><input data-k="${k}" type="text" inputmode="decimal" autocomplete="off" value="${esc(state[state.kind][k])}"></label>`;
  const pick = (k, text, list, wide) => `<label class="field${wide ? ' wide' : ''}"><span>${text}</span><select data-k="${k}">${list.map(([v, t]) => `<option value="${esc(v)}"${String(state[state.kind][k]) === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const tick = (k, text) => `<label class="check"><input type="checkbox" data-k="${k}"${state[state.kind][k] ? ' checked' : ''}>${text}</label>`;
  const REDRAW = new Set(['connect', 'disconnect', 'metal1', 'metal2', 'terminal', 'buried', 'method', 'ems', 'gfci']);
  function inputs() {
    const s = state[state.kind], ev = state.kind === 'ev', metals = [['copper', 'Copper'], ['aluminum', 'Aluminum']], run = (n, text) => `<h3 class="wide">${text}</h3>` + field('metres' + n, 'Length, one way (m)') + pick('metal' + n, 'Metal', metals) + pick('size' + n, 'Wire size', [['', s.terminal === '60' ? 'Pick a size' : 'Smallest that fits'], ...calc.tables[s['metal' + n]].map(r => [r[0], r[0]])], s.terminal !== '60') + (s.terminal === '60' ? field('own' + n, 'Its 60 °C ampacity (A)') : '');
    $('inputs').innerHTML = `<div class="fields">${ev ? field('amps', 'Charging current (A)') + pick('connect', 'Connection', [['wired', 'Wired in'], ['plug', '50 A plug (14-50 or 6-50)']]) + pick('volts', 'Voltage', [['240', '240 V'], ['208', '208 V']], true) + tick('lowered', 'Charger is set below its maximum') + tick('guarded', '1 m from vehicles, 1 m above grade, or behind a bollard') + tick('disconnect', 'Separate disconnect at the charger') : field('amps', 'Nameplate current (A)') + field('nameplate', 'Nameplate breaker (A)') + tick('disconnect', 'Outdoor disconnect near the tub') + (s.disconnect ? pick('gfci', 'GFCI is in the', [['disconnect', 'Outdoor disconnect'], ['panel', 'House panel']]) + field('distance', 'Disconnect to tub (m)') + tick('barrier', 'Behind a wall or fence with no gaps') : '') + pick('surface', 'Around the tub', [['ground', 'Soil, grass, stone or plain concrete'], ['rebar', 'Concrete with steel in it'], ['deck', 'Raised wood or composite deck'], ['indoor', 'Indoors']], true)}</div>
      <h2>Wire</h2><div class="fields">${run(1, s.disconnect ? 'Panel to disconnect' : ev ? 'Panel to charger' : 'Panel to tub')}${s.disconnect ? run(2, ev ? 'Disconnect to charger' : 'Disconnect to tub') : ''}</div>
      <details data-part="more"><summary>Terminals, corrections and burial</summary><div class="fields">${pick('terminal', 'Terminals marked', [['75', '75 °C at both ends'], ['60', '60 °C or not marked']])}${field('factor', 'Wire correction (%)')}${pick('buried', 'Underground part', [['none', 'None'], ['raceway', 'In conduit'], ['armoured', 'Armoured cable'], ['unarmoured', 'Cable with no armour']], true)}${s.buried === 'none' ? '' : tick('driveway', 'Goes under a driveway')}<p class="hint">Use 100% unless heat, bundling or continuous insulation contact calls for less.</p></div></details>
      <h2>Room on the service</h2><div class="fields">${pick('method', 'How to check it', [['none', 'Not checked yet'], ['history', 'Utility’s highest hour (existing house)'], ['house', 'House size and appliances']], true)}${s.method === 'none' ? '' : field('limit', 'Service limit (A)', true) + '<p class="hint">Use the lower of the main breaker and what the service wires carry.</p>' + (s.method === 'history' ? field('peak', 'Highest hourly kWh in the last 12 months', true) : field('above', 'Floor area above ground (m²)') + field('basement', 'Basement area (m²)') + field('range', 'Electric range (kW)') + field('ac', 'Air conditioning (kW)') + field('heat', 'Electric heat (kW)') + field('other', 'Dryer, tank heater, others over 1.5 kW (kW)') + field('already', 'Tubs, chargers, tankless heaters already there (kW)', true) + tick('interlocked', 'Heat and air conditioning cannot run together')) + (ev ? pick('ems', 'Load management', [['none', 'None'], ['cap', 'Limits the charger to a set current'], ['monitor', 'Watches the whole service and cuts the charger']], true) + (s.ems === 'cap' ? field('cap', 'Most it allows the charger (A)', true) : '') : '')}</div>`;
    for (const d of $('inputs').querySelectorAll('details')) d.open = open.has(d.dataset.part);
    $('ev').setAttribute('aria-pressed', ev); $('tub').setAttribute('aria-pressed', !ev);
  }
  const open = new Set(), viewer = root.EWBDeviceViewer?.mount($('device'));
  function read() {
    const s = state[state.kind], n = v => { const x = R.number(v); return x === null ? NaN : x; }, run = k => ({ metres: n(s['metres' + k]), metal: s['metal' + k], size: s['size' + k], own: n(s['own' + k]) });
    return { kind: state.kind, amps: n(s.amps), volts: Number(s.volts), factor: n(s.factor), terminal: Number(s.terminal), plug: s.connect === 'plug', lowered: s.lowered, guarded: s.guarded, disconnect: s.disconnect, nameplate: s.nameplate === undefined || !s.nameplate.trim() ? null : n(s.nameplate), gfci: s.gfci, distance: s.disconnect ? n(s.distance) : 0, barrier: s.barrier, surface: s.surface, runs: [run(1), run(2)], buried: s.buried, driveway: s.driveway,
      service: { method: s.method, limit: n(s.limit), peak: n(s.peak), above: n(s.above), basement: n(s.basement), range: n(s.range), heat: n(s.heat), ac: n(s.ac), interlocked: s.interlocked, other: n(s.other), already: n(s.already), ems: s.ems, cap: n(s.cap) } };
  }
  function picture(r) {
    const i = r.input, mid = i.disconnect, end = 262, short = w => w.size.replace(' AWG', '') + (w.metal === 'aluminum' ? ' Al' : ' Cu'), lab = (w, x) => `<text x="${x}" y="72" text-anchor="middle" class="num">${short(w)}</text><text x="${x}" y="108" text-anchor="middle" class="soft">${f(w.metres)} m</text>`, gap = !r.ev && mid;
    const tub = `<path d="M${end},92h88v42a8,8 0 0 1 -8,8h-72a8,8 0 0 1 -8,-8z" class="body"/><path d="M${end + 8},102q9,-7 18,0t18,0t18,0t18,0" class="wire"/><path d="M${end + 24},84q-5,-8 0,-15M${end + 44},84q-5,-8 0,-15M${end + 64},84q-5,-8 0,-15" class="thin"/>`;
    const car = `<rect x="${end}" y="58" width="26" height="44" rx="5" class="body"/><circle cx="${end + 13}" cy="72" r="6" class="mark"/><path d="M${end + 13},102q2,34 22,26" class="line"/><path d="M${end + 32},136v-12l10,-3l8,-13h24l10,13l8,3v12z" class="body"/><circle cx="${end + 46}" cy="137" r="6" class="solid"/><circle cx="${end + 78}" cy="137" r="6" class="solid"/>`;
    return `<svg viewBox="0 0 360 178" role="img" aria-label="${esc(`${label(r)}. ${r.breaker} amp breaker, ${r.wires.map(w => w.size + ' ' + w.metal + ' ' + w.where).join(', ')}.`)}"><path d="M52,86H${mid ? 138 : end}${mid ? `M174,86H${r.ev ? end : end - 2}` : ''}${!r.ev ? `v14` : ''}" class="wire"/><rect x="8" y="44" width="44" height="86" rx="4" class="body"/><path d="M18,58h10M18,68h10M18,78h10M32,58h10M32,68h10M32,78h10" class="thin"/><rect x="17" y="90" width="26" height="24" rx="3" class="mark"/><text x="30" y="107" text-anchor="middle" class="onText">${r.breaker}</text><text x="30" y="36" text-anchor="middle">Panel</text>
      ${mid ? `<rect x="138" y="62" width="36" height="48" rx="4" class="body"/><path d="M156,72v10l8,10M156,94v8" class="line"/><text x="156" y="36" text-anchor="middle">${!r.ev && i.gfci === 'disconnect' ? 'GFCI' : 'Disconnect'}</text>` : ''}${mid ? lab(r.wires[0], 95) + lab(r.wires[1], 218) : lab(r.wires[0], 157)}${r.ev ? car : tub}<text x="${end + 44}" y="36" text-anchor="middle">${r.ev ? 'Charger' : 'Hot tub'}</text><path d="M4,146H356" class="line"/>${gap ? `<path d="M174,156H${end}M174,151v10M${end},151v10" class="thin"/><text x="218" y="173" text-anchor="middle" class="num">${f(i.distance, 2)} m apart</text>` : ''}</svg>`;
  }
  function render() {
    result = null; let error = ''; try { result = calculate(read()); } catch (e) { error = e.message; }
    const r = result, a = $('answer'), big = r && [...new Set(r.wires.map(w => w.size + ' ' + w.metal))]; a.className = 'answer' + (error ? ' error' : ''); a.innerHTML = error ? `<strong>${esc(error)}</strong>` : `<strong>${r.breaker} A breaker</strong><span>${big.length > 1 ? `${big[0]} to the disconnect, then ${big[1]}` : big[0]}</span>`;
    $('picture').innerHTML = r ? picture(r) : '';
    $('tiles').innerHTML = r ? [['Load', `${f(r.amps)} A, ${f(r.kw)} kW`, ''], ['Voltage drop', f(r.drop, 2) + '%', r.drop > DROP + 1e-9 ? 'warn' : 'ok'], ['Service', r.room ? against(r.room).replace(' A of', ' of') : 'Not checked', r.room ? r.room.ok ? 'ok' : 'bad' : 'warn'], ...(r.cover ? [['Burial cover', r.cover + ' mm', '']] : [])].map(([k, v, c]) => `<div class="${c}"><span>${k}</span><b>${v}</b></div>`).join('') : '';
    viewer?.show(r ? [{ title: 'Breaker', only: 'breaker', amps: r.breaker, volts: r.volts, phases: 1, ...(!r.ev && r.input.gfci === 'panel' ? { protect: 'gfci', notes: ['This one also needs Class A GFCI protection.'] } : { notes: [] }) }] : []);
    const words = { bad: 'Fix', warn: 'Check', ok: 'OK', do: 'To do' }, order = ['bad', 'warn', 'ok', 'do'], raised = r ? r.wires.filter(w => w.raised).map(w => ({ level: 'ok', text: `Wire ${w.where} went up from ${w.raised} to ${w.size} for voltage drop.` })) : [];
    $('alerts').innerHTML = r ? [...r.checks, ...raised].sort((x, y) => order.indexOf(x.level) - order.indexOf(y.level)).map(c => `<li class="${c.level === 'do' ? '' : c.level}"><b>${words[c.level]}:</b> ${esc(c.text)}</li>`).join('') : '';
    $('math').textContent = r ? report(r) : ''; $('save').disabled = $('copy').disabled = !r;
    try { root.localStorage.setItem(DRAFT, JSON.stringify(state)); } catch (e) { /* the answer still shows */ }
  }
  const draw = () => { inputs(); render(); };
  const shelf = R.open('designReports', saved, m => { $('where').textContent = m; });
  function saved() {
    const rows = shelf.list().filter(r => r.tool === TOOL).sort((a, b) => String(b.saved).localeCompare(String(a.saved)));
    $('designs').innerHTML = rows.length ? rows.map(r => { const id = esc(r._syncId || r.id); return `<details><summary>${esc(String(r.saved || '').slice(0, 10))} ${esc(r.title || 'Circuit')}</summary><pre>${esc(r.result || '')}</pre><div class="actions"><button type="button" data-open="${id}">Open</button><button type="button" data-delete="${id}">Delete</button></div></details>`; }).join('') : '<p class="hint">Nothing saved yet.</p>';
  }
  const act = fn => { try { fn(); saved(); } catch (e) { say(R.storageError(e), true); } }, tool = $('utility-tool');
  tool.addEventListener('toggle', e => { const p = e.target.dataset?.part; if (p) open[e.target.open ? 'add' : 'delete'](p); }, true);
  tool.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; const s = state[state.kind]; s[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; if (k === 'metal1' || k === 'metal2') s[k.replace('metal', 'size')] = ''; say(''); if (REDRAW.has(k)) { inputs(); document.querySelector(`[data-k="${k}"]`).focus(); } render(); });
  tool.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (b.id === 'ev' || b.id === 'tub') { state.kind = b.id; say(''); draw(); }
    else if (b.id === 'reset') { state[state.kind] = { ...start[state.kind] }; draw(); }
    else if (b.id === 'save') act(() => { shelf.add({ saved: R.stamp(), tool: TOOL, title: label(result), result: report(result), inputs: JSON.stringify(state) }); say('Saved. It can go in the calculation report.'); })
    else if (b.id === 'copy') { const done = ok => say(ok ? 'Copied.' : 'Copy is not available here. Open “How this was worked out” and select the text.'); if (root.navigator.clipboard) root.navigator.clipboard.writeText(report(result)).then(() => done(true), () => done(false)); else done(false); }
    else if (d.open) { const r = shelf.list().find(x => (x._syncId || x.id) === d.open); try { take(JSON.parse(r.inputs)); draw(); root.scrollTo(0, 0); } catch (x) { say('That one cannot be opened for editing. Its result is still shown.', true); } }
    else if (d.delete && root.confirm('Delete this saved circuit? If it is in your account, it is removed there too.')) act(() => shelf.remove(d.delete));
  });
  draw(); saved();
})(typeof window === 'object' ? window : globalThis);
