/* Unit conversions, and line current from kVA or kW. One file for every app; it makes no network request. */
(function (root) {
  'use strict';
  // Size of one unit in the first unit of its group. Exact definitions: 1 in = 25.4 mm, 1 lb = 0.45359237 kg, standard gravity 9.80665 m/s².
  const FT = .3048, IN = .0254, LB = .45359237, LBF = LB * 9.80665, BTU = 1055.05585262;
  const GROUPS = {
    length: { name: 'Length', units: { m: 1, cm: .01, mm: .001, km: 1000, ft: FT, in: IN, yd: 3 * FT, mi: 5280 * FT }, start: ['ft', 'm', '10'] },
    area: { name: 'Wire area', units: { 'mm²': 1, kcmil: Math.PI / 4 * 25.4 ** 2 / 1000, 'in²': 25.4 ** 2 }, start: ['kcmil', 'mm²', '250'], note: '1 kcmil is the area of a circle 0.0316 in across. This converts area only. It does not match a wire to the nearest trade size.' },
    torque: { name: 'Torque', units: { 'N·m': 1, 'lb·ft': LBF * FT, 'lb·in': LBF * IN }, start: ['lb·in', 'N·m', '50'], note: 'Use the torque marked on the equipment. If the tool reads the marked unit, set it to that and do not convert.' },
    power: { name: 'Power', units: { kW: 1, W: .001, hp: .746, 'BTU/h': BTU / 3600 / 1000 }, start: ['hp', 'kW', '10'], note: '1 hp is 746 W, the electrical horsepower. For a motor this is shaft power, not the power it draws.' },
    temperature: { name: 'Temperature', units: { '°C': 1, '°F': 5 / 9, K: 1 }, zero: { '°F': 32, K: 273.15 }, lowest: -273.15, start: ['°C', '°F', '30'], note: 'This converts a temperature reading. A temperature rise of 1 °C is a rise of 1.8 °F, with no 32 added.' },
    weight: { name: 'Weight', units: { kg: 1, lb: LB }, start: ['lb', 'kg', '100'] },
    pressure: { name: 'Pressure', units: { kPa: 1, psi: LBF / IN ** 2 / 1000, bar: 100 }, start: ['psi', 'kPa', '100'] },
    light: { name: 'Light level', units: { lux: 1, 'foot-candle': 1 / FT ** 2 }, start: ['foot-candle', 'lux', '50'] }
  };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  /** Reads 1250, 1,250, 0.5, 3/4 and 1 1/2. Anything unclear is refused rather than guessed. */
  function readNumber(text, name) {
    const s = String(text).trim().replace(/−/g, '-'), what = name || 'a value';
    if (!s) throw new Error('Enter ' + what + '.');
    const f = /^(-?)(?:(\d+)[ -]+)?(\d+)\/(\d+)$/.exec(s);
    if (f) { if (!Number(f[4])) throw new Error('A fraction cannot be divided by zero.'); return (f[1] ? -1 : 1) * (Number(f[2] || 0) + Number(f[3]) / Number(f[4])); }
    const plain = /^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(s) ? s.replace(/,/g, '') : s;
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(plain)) throw new Error('Enter ' + what + ' as a number, such as 12.5 or 1 1/2.');
    return Number(plain);
  }
  function convert(group, value, from, to) {
    const g = own(GROUPS, group) && GROUPS[group];
    if (!g || !own(g.units, from) || !own(g.units, to)) throw new Error('Choose the units.');
    if (!Number.isFinite(value)) throw new Error('Enter a value.');
    if (Math.abs(value) > 1e9) throw new Error('Enter a value of 1,000,000,000 or less.');
    const zero = u => g.zero && g.zero[u] || 0, base = (value - zero(from)) * g.units[from];
    if (g.lowest !== undefined ? base < g.lowest - 1e-9 : value < 0) throw new Error(g.lowest !== undefined ? 'That is below absolute zero (−273.15 °C).' : g.name + ' cannot be negative.');
    return from === to ? value : base / g.units[to] + zero(to);
  }
  function lineCurrent(d) {
    if (d.phases !== 1 && d.phases !== 3) throw new Error('Choose single-phase or three-phase.');
    if (!(d.volts > 0) || !Number.isFinite(d.volts)) throw new Error('Voltage must be more than zero.');
    if (!(d.load > 0) || !Number.isFinite(d.load)) throw new Error('Load must be more than zero.');
    if (d.unit !== 'kVA' && d.unit !== 'kW') throw new Error('Choose kVA or kW.');
    if (d.unit === 'kW' && !(d.pf > 0 && d.pf <= 1)) throw new Error('Power factor must be more than 0 and no more than 1.');
    const kva = d.unit === 'kW' ? d.load / d.pf : d.load;
    return { kva, amps: kva * 1000 / (d.volts * (d.phases === 3 ? Math.sqrt(3) : 1)) };
  }
  const api = { GROUPS, readNumber, convert, lineCurrent };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  /* ---- page ---- */
  const host = document.getElementById('utility-tool'), title = host.querySelector('h1').textContent, KEY = 'ewb.units.v1';
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* Private mode: keep working without saved inputs. */ } } };
  const n = (v, d = 6) => {
    if (Math.abs(v) < 1e-12) return '0';
    if (Math.abs(v) < 1e-4) { const [m, e] = v.toExponential(Math.min(d, 4) - 1).split('e'); return Number(m) + ' × 10' + String(Number(e)).replace(/./g, c => c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]); }
    return v.toLocaleString('en-CA', { maximumSignificantDigits: Math.max(d, Math.min(15, Math.floor(Math.log10(Math.abs(v))) + 1)) }).replace('-', '−');
  };
  const short = v => Math.abs(v) >= 1e6 ? n(v / 1e6, 4) + 'M' : n(v, 4);
  const fresh = () => ({ mode: 'units', group: 'length', value: '10', from: 'ft', to: 'm', phases: '3', volts: '600', load: '75', unit: 'kVA', pf: '0.9' });
  const state = fresh(), saved = store.get();
  if (saved && typeof saved === 'object') for (const k of Object.keys(state)) if (typeof saved[k] === 'string') state[k] = saved[k];
  if (!['units', 'amps'].includes(state.mode)) state.mode = 'units';
  if (!own(GROUPS, state.group) || !own(GROUPS[state.group].units, state.from) || !own(GROUPS[state.group].units, state.to)) Object.assign(state, { group: 'length', from: 'ft', to: 'm', value: '10' });
  if (!['1', '3'].includes(state.phases)) state.phases = '3';
  if (!['kVA', 'kW'].includes(state.unit)) state.unit = 'kVA';

  const svg = (h, body, label) => `<svg viewBox="0 0 360 ${h}" role="img" aria-label="${esc(label)}">${body}</svg>`;
  const t = (x, y, s, c = '') => `<text x="${x}" y="${y}" text-anchor="middle" class="${c}">${esc(s)}</text>`;
  const step = span => { const p = 10 ** Math.floor(Math.log10(span)), m = span / p; return p * (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10); };
  /** One bar with both units marked along it, and a pointer at the value entered. */
  function scale(v, r) {
    const { group, from, to } = state, size = Math.abs(v) || 1, gap = step(size / 4), low = v < 0 ? -gap * 5 : 0, high = v < 0 ? 0 : gap * 5;
    const at = x => 40 + 280 * (x - low) / (high - low), mark = at(v), side = Math.max(70, Math.min(290, mark));
    const ends = [convertScale(low), convertScale(high)], gap2 = step((ends[1] - ends[0]) / 5);
    function convertScale(x) { const g = GROUPS[group], z = u => g.zero && g.zero[u] || 0; return (x - z(from)) * g.units[from] / g.units[to] + z(to); }
    const back = y => low + (y - ends[0]) / (ends[1] - ends[0]) * (high - low);
    let s = '<rect x="40" y="66" width="280" height="28" rx="4" class="body"/>';
    for (let i = 0; i <= 5; i++) { const x = low + gap * i, px = at(x); s += `<path d="M${px},58V72" class="line"/>` + (Math.abs(px - mark) < 27 ? '' : t(px, 51, short(x), 'soft')); }
    for (let i = Math.ceil(ends[0] / gap2 - 1e-9); i * gap2 <= ends[1] + gap2 * 1e-9; i++) { const px = at(back(i * gap2)); s += `<path d="M${px},88V102" class="line"/>` + (Math.abs(px - mark) < 27 ? '' : t(px, 117, short(i * gap2), 'soft')); }
    s += `<path d="M${mark},36V124" class="wire"/>` + t(side, 26, n(v) + ' ' + from, 'num') + t(side, 143, n(r) + ' ' + to, 'num');
    return svg(152, s, `Scale: ${n(v)} ${from} is the same as ${n(r)} ${to}`);
  }
  function circuit(d, r) {
    const three = d.phases === 3, ys = three ? [52, 74, 96] : [58, 90];
    return svg(152, '<rect x="14" y="36" width="84" height="76" rx="8" class="body"/><rect x="262" y="36" width="84" height="76" rx="8" class="body"/>' + ys.map(y => `<path d="M98,${y}H262" class="wire"/>`).join('')
      + t(56, 70, 'Supply') + t(56, 89, n(d.volts) + ' V', 'num') + t(304, 70, 'Load') + t(304, 89, n(d.load) + ' ' + d.unit, 'num') + t(180, 26, n(r.amps, 4) + ' A', 'num') + t(180, 134, three ? 'Same current in each of the 3 lines' : 'Same current in both wires', 'soft'), `${n(r.amps, 4)} amps from a ${n(d.volts)} volt supply to a ${n(d.load)} ${d.unit} load`);
  }
  function result() {
    if (state.mode === 'amps') {
      const three = state.phases === '3', d = { phases: Number(state.phases), volts: readNumber(state.volts, 'the voltage'), load: readNumber(state.load, 'the load'), unit: state.unit, pf: state.unit === 'kW' ? readNumber(state.pf, 'the power factor') : 1 }, r = lineCurrent(d);
      return { head: [n(r.amps, 4) + ' A', 'in each line'], pic: circuit(d, r), tiles: state.unit === 'kW' ? [['Apparent power', n(r.kva, 4) + ' kVA']] : [],
        notes: ['This is load current only. It does not size a wire or breaker. For a motor, use the nameplate or Code table current.'],
        math: [(three ? 'Amps = kVA × 1000 ÷ (1.732 × line-to-line volts)' : 'Amps = kVA × 1000 ÷ volts') + (state.unit === 'kW' ? ', where kVA = kW ÷ power factor' : ''), `${n(r.kva, 5)} × 1000 ÷ ${three ? '(1.732 × ' + n(d.volts) + ')' : n(d.volts)} = ${n(r.amps, 4)} A`] };
    }
    const g = GROUPS[state.group], v = readNumber(state.value), to = u => convert(state.group, v, state.from, u), r = to(state.to), shift = g.zero;
    return { head: [n(r) + ' ' + state.to, '= ' + n(v) + ' ' + state.from], pic: scale(v, r), tiles: Object.keys(g.units).filter(u => u !== state.from && u !== state.to).map(u => [u, n(to(u))]), notes: g.note ? [g.note] : [],
      math: [shift ? '°F = °C × 9 ÷ 5 + 32, and K = °C + 273.15' : `1 ${state.from} = ${n(convert(state.group, 1, state.from, state.to), 8)} ${state.to}`, 'Shown to 6 figures. The full value is used in the arithmetic.'] };
  }

  const select = (k, label, options, wide) => `<label class="field ${wide ? 'wide' : ''}"><span>${label}</span><select id="f-${k}" data-k="${k}">${options.map(([v, s]) => `<option value="${esc(v)}" ${state[k] === v ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>`;
  const input = (k, label, wide) => `<label class="field ${wide ? 'wide' : ''}"><span>${label}</span><input id="f-${k}" data-k="${k}" type="text" autocomplete="off" value="${esc(state[k])}"${k === 'value' ? '' : ' inputmode="decimal"'}></label>`;
  host.innerHTML = `<div class="unit-bar"><a href="/start.html?category=calculations">← Tools</a></div><h1>${esc(title)}</h1><div class="seg modes" role="group" aria-label="Type"><button type="button" data-mode="units">Convert units</button><button type="button" data-mode="amps">Amps from kVA or kW</button></div><div class="work"><section class="card" aria-label="Result"><div class="answer" id="answer" role="status" aria-live="polite"></div><div class="picture" id="picture"></div><div class="tiles" id="tiles"></div><div id="extra"></div><ul class="alerts" id="alerts"></ul></section><section class="card" aria-label="Inputs"><div class="fields" id="fields"></div><details><summary>How this is worked out</summary><div id="math"></div></details><div class="actions"><button type="button" id="swap">Swap units</button><button type="button" id="copy">Copy result</button><button type="button" id="reset">Reset</button></div></section></div>`;
  const $ = id => document.getElementById(id);
  let last = '';
  function fields() {
    const held = document.activeElement && document.activeElement.id, units = Object.keys(GROUPS[state.group].units).map(u => [u, u]);
    $('fields').innerHTML = state.mode === 'units'
      ? select('group', 'What to convert', Object.keys(GROUPS).map(k => [k, GROUPS[k].name])) + input('value', 'Value') + select('from', 'From', units) + select('to', 'To', units)
      : select('phases', 'Phase', [['3', 'Three-phase'], ['1', 'Single-phase']]) + input('volts', state.phases === '3' ? 'Line-to-line voltage (V)' : 'Voltage (V)') + input('load', 'Load') + select('unit', 'Load unit', [['kVA', 'kVA'], ['kW', 'kW']]) + (state.unit === 'kW' ? input('pf', 'Power factor (0 to 1)', true) : '');
    host.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
    $('swap').hidden = state.mode !== 'units';
    if (held && held.startsWith('f-') && $(held)) $(held).focus();
  }
  function render() {
    let r; try { r = result(); } catch (e) { r = { error: e.message }; }
    $('answer').className = 'answer' + (r.error ? ' error' : '');
    const head = r.error ? `<strong>${esc(r.error)}</strong>` : `<strong>${esc(r.head[0])}</strong><span>${esc(r.head[1])}</span>`;
    if ($('answer').innerHTML !== head) $('answer').innerHTML = head;
    $('picture').innerHTML = r.pic || '';
    $('tiles').innerHTML = (r.tiles || []).map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
    $('alerts').innerHTML = (r.notes || []).map(s => `<li>${esc(s)}</li>`).join('');
    $('math').innerHTML = (r.math || []).map(s => `<p>${esc(s)}</p>`).join('');
    $('copy').disabled = !!r.error;
    last = r.error ? '' : [title, r.head.join(' '), ...(r.tiles || []).map(x => x[0] + ': ' + x[1]), ...(r.notes || [])].join('\n');
    store.set(state);
  }
  // Browsers send both events for a list, so each kind of control listens to one.
  function edit(e) {
    const k = e.target.dataset && e.target.dataset.k; if (!k || (e.target.tagName === 'SELECT') !== (e.type === 'change')) return;
    const was = state[k]; state[k] = e.target.value;
    if (k === 'group') { const [from, to, value] = GROUPS[state.group].start; Object.assign(state, { from, to, value }); }
    else if (k === 'from' && state.from === state.to) state.to = was;
    else if (k === 'to' && state.from === state.to) state.from = was;
    if (e.type === 'change') fields();
    render();
  }
  host.addEventListener('input', edit); host.addEventListener('change', edit);
  host.addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) { state.mode = b.dataset.mode; fields(); render(); } });
  $('swap').addEventListener('click', () => { [state.from, state.to] = [state.to, state.from]; fields(); render(); });
  $('reset').addEventListener('click', () => { Object.assign(state, fresh(), { mode: state.mode }); fields(); render(); });
  $('copy').addEventListener('click', async () => { const b = $('copy'); try { await navigator.clipboard.writeText(last); b.textContent = 'Copied'; } catch (e) { const a = document.createElement('textarea'); a.value = last; document.body.append(a); a.select(); b.textContent = document.execCommand('copy') ? 'Copied' : 'Copy failed'; a.remove(); } setTimeout(() => { b.textContent = 'Copy result'; }, 1500); });
  fields(); render();
})(globalThis);
