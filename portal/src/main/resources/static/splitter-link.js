/* The splitter supply, tap and disconnect for the load on this page. Motor, compressor, welder, heater, lighting and transformer pages all show it in place.
   A page with several loads has a tap length on every row, and this shows the splitter, its feeder and each tap together.
   Sizing is in splitter-planner.js. Several loads on one splitter are put together in the one-line drawing, so each page can send its load there. */
(function () {
  'use strict';
  const INBOX = 'ewb.oneLine.add.v1', KEEP = 'ewb.tapPanel.v2', P = window.EWBSplitter, $ = id => document.getElementById(id), val = id => String($(id)?.value ?? '').trim(), ok = v => Number(v) > 0, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const DUTY = { 1: 100, .95: 90, .89: 80, .84: 70, .78: 60, .71: 50, .63: 40, .55: 30, .45: 20 };
  const protect = s => /non-time/i.test(s) ? 'fast' : /breaker/i.test(s) ? 'breaker' : 'fuse', way = s => /^Metal/.test(s) ? 'metal' : /^Plastic/.test(s) ? 'plastic' : /^Protected/.test(s) ? 'guarded' : 'open', round = v => String(Math.round(v * 100) / 100), length = (pick, custom) => /^Custom/.test(pick) ? custom : String(parseFloat(pick)), kept = (metal, mech) => $(metal)?.checked ? 'metal' : $(mech)?.checked ? 'guarded' : 'open';
  const none = why => ({ taps: [], why }), motorTap = o => ({ type: 'motor', name: 'Motor', duty: '1.25', protect: 'fuse', ...o });
  const wireDuty = p => String(val(p + '_duty') === 'Continuous' ? 1.25 : window.motorDutyFactor(val(p + '_duty'), val(p + '_rating')));
  const ONLY_DC = 'Use a disconnect and fuses rated for DC at this voltage. The one-line drawing is AC only.';
  /** Rows of a group that have a current, each with its own tap. */
  const rows = (p, end, last = 6, first = 1) => Array.from({ length: last - first + 1 }, (_, k) => p + (k + first)).filter(k => val(k + end)).map(k => ({ k, metres: val(k + '_len'), run: way(val(k + '_run')) }));
  /** The page's own choice of protection, with the factor its answer uses. */
  function dcMotor() {
    const device = val('dc_device'), amps = val('dc_flc'); if (!ok(amps)) return none(); if (/^Instantaneous/.test(device)) return none('An instant-trip breaker follows Rule 28-210, so its tap and disconnect are not sized here. Pick a fuse or inverse-time breaker to see them.');
    return { dc: true, note: ONLY_DC, taps: [motorTap({ amps, duty: wireDuty('dc'), protect: protect(device), ocf: window.motorOcpdFactor(val('dc_type'), device, Number(amps), null, Number(val('dc_hp')), true), fails: $('dc_fail')?.checked === true })] };
  }
  /** A compressor is a motor whose device comes from its locked-rotor current, or from the label when the label gives one. */
  function compressor(rla, lra, fails, mca, mocp, extra) {
    const locked = lra > 0 ? lra : rla * 6, share = fails ? .65 : .5, device = mocp > 0 ? mocp : Math.max(15, P.below(locked * share) || 15);
    return motorTap({ name: 'Compressor', amps: String(rla), duty: String(mca > 0 ? mca / rla : 1.25), ocf: device * (1 + 1e-12) / rla, why: mocp > 0 ? 'the MOCP on the label' : `${share * 100}% of ${P.fmt(locked)} A locked-rotor current, size at or below`, ...extra });
  }
  function oneCompressor() {
    const rla = Number(val('rn_rla')), mca = Number(val('rn_mca')), mocp = Number(val('rn_mocp')); if (!ok(rla) || [mca, mocp, Number(val('rn_lra'))].some(Number.isNaN)) return none();
    return { note: mca > 0 || mocp > 0 ? 'The label comes first. If it says fuses only, use fuses.' : '', taps: [compressor(rla, Number(val('rn_lra')), $('rn_fail').checked, mca, mocp)] };
  }
  function motorGroup() {
    const at = rows('mm', '_flc'), list = window.collectMotorGroup(), dc = list.filter(m => m.motorType === 'DC motor').length; if (dc && dc < list.length) return none('AC and DC motors cannot share a splitter. Size them in two groups.');
    return { dc: dc > 0, note: dc ? ONLY_DC : '', metal: /^Al/.test(val('mm_mat')) ? 'aluminum' : 'copper', taps: list.map((m, i) => motorTap({ name: 'Motor ' + at[i].k.slice(2), amps: String(m.flc), duty: String(m.continuous ? 1.25 : m.dutyFactor), protect: { NON_TIME_DELAY_FUSE: 'fast', INVERSE_TIME_BREAKER: 'breaker' }[m.deviceType] || 'fuse', ocf: m.branchOcpdFactor, metres: at[i].metres, run: at[i].run })) };
  }
  function compressorGroup() {
    if (ok(val('rg_mca')) || ok(val('rg_mocp'))) return none('A packaged unit with a marked MCA or MOCP has one supply. Size its tap on the Compressor tab.');
    const at = rows('rg', '_rla'), list = window.collectRefrigerationGroup();
    return { other: Number(val('rg_other')) || 0, metal: /^Al/.test(val('rg_mat')) ? 'aluminum' : 'copper', taps: list.map((c, i) => compressor(c.rla, c.lra, c.failsToStart, 0, 0, { name: 'Compressor ' + at[i].k.slice(2), metres: at[i].metres, run: at[i].run })) };
  }
  function acMotor() {
    const device = val('ac_device'), type = val('ac_type'), amps = val('ac_flc'); if (!ok(amps)) return none(); if (/^Instantaneous/.test(device)) return none('An instant-trip breaker follows Rule 28-210, so its tap and disconnect are not sized here. Pick a fuse or inverse-time breaker to see them.');
    return { phases: /^Single/.test(type) ? 1 : 3, taps: [motorTap({ amps, duty: wireDuty('ac'), protect: protect(device), ocf: window.motorOcpdFactor?.(type, device, Number(amps), null, Number(val('ac_hp')), false), fails: $('ac_fail')?.checked === true, discFactor: /125%/.test(val('ac_disc')) ? 1.25 : 1.15 })] };
  }
  function heater() { const w = Number(val('h_w')), v = Number(val('h_v')), p = Number(val('h_ph')), cf = Number(val('h_cf')); return ok(w) && ok(v) ? { volts: v, phases: p, note: cf === 1 || cf === 1.25 ? '' : 'The tap and disconnect use 125% for a continuous load.', taps: [{ type: 'load', kind: 'heat', name: 'Heater', amps: round(w / (p === 3 ? Math.sqrt(3) * v : v)), continuous: cf !== 1 }] } : none(); }
  function lights() { const r = window.lightingLoad(); return { volts: r.volts, phases: r.phases, taps: [{ type: 'load', kind: 'light', name: 'Lighting', amps: round(r.amps), pf: val('l_pf'), continuous: true }] }; }
  function welder() { const t = val('w_type'), mg = /^Motor/.test(t), cycle = val('w_duty').replace('%', ''); if (mg) return none('A motor-generator welder is protected like a motor. Use the motor page for its tap and disconnect.'); if (/hour/.test(cycle)) return none('Pick a duty cycle in percent to see the tap and disconnect.'); const amps = Number(val('w_kva')) * 1000 / Number(val('w_v')); return ok(amps) && Number.isFinite(amps) ? { volts: Number(val('w_v')), taps: [{ type: 'welder', name: 'Welder', amps: round(amps), kind: /^Resistance/.test(t) ? 'resistance' : 'arc', dutyCycle: cycle }] } : none(); }
  // device: this page's own answer does not name a fuse or breaker, so the one sized here is drawn under the panel.
  // at: a field on the page. host: where the panel goes. ask: what the page does not already hold. many: a group, so it only goes to the drawing.
  const FEED = ['main', 'metres', 'run'], PAGES = [
    { at: 'ac_flc', host: '.pane', ask: FEED, read: acMotor },
    { at: 'dc_flc', host: '.pane', ask: FEED, read: dcMotor },
    { at: 'mm_extra', host: '.pane', many: 'motors', read: motorGroup },
    { at: 'rn_rla', host: '.pane', ask: [...FEED, 'protect'], read: oneCompressor },
    { at: 'rg_other', host: '.pane', many: 'compressors', read: compressorGroup },
    { at: 'w_kva', host: '.pane', ask: [...FEED, 'disc'], read: welder },
    { at: 'wg_i0', device: true, host: '.pane', many: 'welders', read: () => { const at = rows('wg_i', '', 4, 0).map(r => r.k.slice(4)).filter(k => ok(val('wg_i' + k))), list = at.map(k => ({ type: 'welder', name: 'Welder ' + (Number(k) + 1), amps: val('wg_i' + k), kind: 'arc', dutyCycle: String(DUTY[Number(val('wg_d' + k))]), metres: val(`wg${k}_len`), run: way(val(`wg${k}_run`)) })); return list.some(t => t.dutyCycle === 'undefined') ? none('Use duty factors from Table 42A to size these.') : { taps: list }; } },
    { at: 'tap_src', device: true, host: '.pane', top: true, title: 'Size the splitter supply, tap and disconnect', ask: ['name', 'amps', 'continuous', ...FEED, 'disc'], read: () => ({ example: !typedLoad, taps: [{ type: 'load' }] }) },
    { at: 'm_flc', device: true, host: 'section', ask: ['protect'], read: () => ok(val('m_flc')) ? { feedAmpacity: val('m_feed'), metal: /^Al/.test(val('m_mat')) ? 'aluminum' : 'copper', taps: [motorTap({ amps: val('m_flc'), metres: length(val('m_len'), val('m_custom')), run: kept('m_metal', 'm_mech') })] } : none() },
    { at: 'x_kva', host: 'section', not: 'x_unit', ask: [...FEED, 'disc'], read: () => !/^Single/.test(val('x_bank')) ? none('Enter the bank as one transformer of its total kVA to see its tap and disconnect.') : ok(val('x_kva')) ? { volts: Number(val('x_pv')), phases: Number(val('x_ph').charAt(0)), taps: [{ type: 'transformer', name: 'Transformer', kva: val('x_kva'), secondary: val('x_sv'), phases: val('x_ph').charAt(0) }] } : none() },
    { at: 'fla', device: true, host: 'form', ask: [...FEED, 'protect'], read: () => !ok(val('fla')) ? none() : val('supply') === 'dc' ? { dc: true, note: ONLY_DC, taps: [motorTap({ amps: val('fla'), ocf: 1.5 })] } : { volts: Number(val('volts')), taps: [motorTap({ amps: val('fla') })] } },
    { at: 'three', device: true, host: '.card', ask: [...FEED, 'disc'], read: () => { const kva = /^([\d.]+) kVA/.exec($('answer')?.innerText || ''); return kva ? { volts: Number(val('pv')), phases: Number(val('three')) || 3, taps: [{ type: 'transformer', name: 'Transformer', kva: kva[1], secondary: val('sv'), phases: val('three') }] } : none(); } },
    { at: 'h_w', device: true, host: '.card', ask: [...FEED, 'disc'], read: heater },
    { at: 'l_n', device: true, host: '.card', ask: [...FEED, 'disc'], read: lights }
  ];
  const state = { main: '', metres: '2', run: 'metal', feeder: '', feedAmps: '', metal: 'copper', disc: 'fused', protect: 'fuse', name: 'Load', amps: '40', continuous: false };
  try { const old = JSON.parse(localStorage.getItem(KEEP) || 'null') || { ...JSON.parse(localStorage.getItem('ewb.tapPanel.v1') || 'null'), main: '' }; for (const k of ['main', 'metres', 'run', 'feeder', 'feedAmps', 'metal', 'disc', 'protect']) if (typeof old?.[k] === 'string') state[k] = old[k]; } catch (e) { /* the usual values are used */ }
  let typedLoad = false; // the tap page opens with an example load
  const RUNS = [['metal', 'Metal conduit or armoured cable'], ['plastic', 'Plastic conduit'], ['guarded', 'Protected some other way'], ['open', 'Not protected']], SIZES = () => [['', 'Work it out'], ['amps', 'Enter what it carries'], ...window.EWBOfflineCalculators.tables[state.metal].map(r => [r[0], r[0]])];
  const ASK = { main: ['Supply fuse or breaker (A)'], metres: ['Splitter to disconnect (m)'], run: ['That wire is in', () => RUNS], name: ['Name', null, 'text'], amps: ['Load (A)'], continuous: ['Continuous load (125%)', 'check'], disc: ['Disconnect', () => [['fused', 'Fused switch'], ['breaker', 'Breaker']]], protect: ['Protected by', () => [['fuse', 'Time-delay fuses'], ['breaker', 'Breaker'], ['fast', 'Fast fuses']]], metal: ['Wire metal', () => [['copper', 'Copper'], ['aluminum', 'Aluminum']]], feeder: ['Supply wire', SIZES], feedAmps: ['Supply wire carries (A)'] };
  const STYLE = `.tap-panel{border:1px solid var(--ewb-border,#aabfd0);background:var(--ewb-surface,transparent);border-radius:12px;padding:10px 12px;margin:14px 0 0;grid-column:1/-1;text-align:left}.tap-panel h3{margin:0 0 6px;font-size:17px}.tap-panel .tp-main{font-size:20px;font-weight:750;line-height:1.25}.tap-panel svg{display:block;width:100%;max-width:440px;height:auto;margin:6px 0}.tap-panel svg text{fill:currentColor;font:600 12px system-ui,sans-serif}.tap-panel svg .n{font-weight:750;font-size:13px}.tap-panel svg .s{opacity:.8}.tap-panel svg .b{fill:none;stroke:currentColor;stroke-width:1.6}.tap-panel svg .w{stroke:var(--ewb-accent,#145a7f);stroke-width:3;fill:none}
.tap-panel ul{list-style:none;margin:6px 0;padding:0;display:grid;gap:5px;font-size:14px;line-height:1.4}.tap-panel li.bad,.tap-panel li.warn{border-left:3px solid var(--ewb-warn,#854400);padding-left:8px}.tap-panel li.bad{border-color:var(--ewb-bad,#ab271c)}.tap-panel .tp-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px}.tap-panel label{display:grid;gap:3px;align-content:end;font-size:13px;font-weight:600;margin:0;min-width:0}.tap-panel label.tp-check{display:flex;align-items:center;gap:9px;min-height:44px}.tap-panel :is(input:not([type=checkbox]),select){width:100%;min-width:0;min-height:44px;box-sizing:border-box;font:inherit;font-size:16px;padding:7px 9px;border:1px solid var(--ewb-border,#aabfd0);border-radius:8px}.tap-panel input[type=checkbox]{width:22px;height:22px;min-height:0;flex:none;margin:0}
.tap-panel .tp-wide{grid-column:span 2}@media(min-width:620px){.tap-panel .tp-wide{grid-column:auto}}.tap-panel details,.tap-panel summary{background:transparent!important;border:0!important;padding:0!important;margin:0}.tap-panel summary::before{content:'+';width:18px;font-size:18px}.tap-panel details[open]>summary::before{content:'\\2212'}.tap-panel summary::marker{content:''}.tap-panel summary{list-style:none;box-sizing:border-box;min-height:44px!important;display:flex;align-items:center;font-weight:650;cursor:pointer}.tap-panel .tp-go{display:block;width:100%;min-height:46px;margin-top:10px;font:inherit;font-weight:700;border-radius:9px;border:1px solid var(--ewb-border,#aabfd0);padding:8px 12px;cursor:pointer}.tap-panel p{margin:6px 0;font-size:13px}.tap-panel .tp-sub{font-size:15px;font-weight:600}.tap-panel li small{display:block;font-size:13px}.tap-panel.tp-top{margin:0 0 14px}.ewb-visual-col>.tap-panel{margin:0 0 14px}@media(min-width:620px){.tap-panel .tp-fields{grid-template-columns:repeat(3,minmax(0,1fr))}.ewb-visual-col .tp-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.ewb-visual-col .tp-wide{grid-column:span 2!important}}@media print{.tap-panel .tp-go{display:none}}`;
  const field = (n, k) => { const [text, kind, mode] = ASK[k]; return kind === 'check' ? `<label class="tp-check"><input type="checkbox" data-tap="${k}"${state[k] ? ' checked' : ''}>${text}</label>` : kind ? `<label${k === 'run' ? ' class="tp-wide"' : ''}>${text}<select data-tap="${k}">${kind().map(([v, t]) => `<option value="${esc(v)}"${v === state[k] ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>` : `<label>${text}<input data-tap="${k}" type="text" inputmode="${mode || 'decimal'}"${k === 'main' ? ' placeholder="Work it out"' : ''} autocomplete="off" maxlength="40" value="${esc(state[k])}"></label>`; };
  const num = v => v === '' || v === null || v === undefined ? NaN : Number(String(v).replace(/^(\d{1,3}),(?=\d{3}$)/, '$1')), f = P?.fmt;

  /** The page's load with this panel's answers added, or the reason there is nothing to show. */
  function gather(p) {
    let r; try { r = window.quietly ? window.quietly(p.read) : p.read(); } catch (e) { r = none(e.message); } if (!r.taps.length) return r;
    const add = {}; for (const k of p.ask || []) if (!['main', 'feeder', 'feedAmps', 'metal'].includes(k)) add[k] = state[k]; if (p.ask?.includes('amps') && !ok(state.amps)) return none('Enter the load in amps to size its disconnect.');
    return { ...r, taps: r.taps.map(t => ({ ...t, ...add })) };
  }
  function picture(r) {
    const x = r.type, y = 46, name = r.name.length > 14 ? r.name.slice(0, 13) + '…' : r.name, icon = x === 'motor' ? `<circle cx="318" cy="${y}" r="17" class="b"/><text x="318" y="${y + 5}" text-anchor="middle" class="n">M</text>` : x === 'transformer' ? `<circle cx="311" cy="${y}" r="11" class="b"/><circle cx="325" cy="${y}" r="11" class="b"/>` : `<rect x="302" y="${y - 16}" width="32" height="32" rx="4" class="b"/><path d="M${x === 'welder' ? `321 ${y - 11}l-9 13h7l-3 9l9-13h-7z` : `309 ${y - 6}h18M309 ${y}h18M309 ${y + 6}h18`}" class="b"/>`, size = w => w.size.replace(' AWG', '').replace(' kcmil', ' k');
    return `<svg viewBox="0 0 360 100" role="img" aria-label="${esc(`${f(r.main)} amp supply, ${f(r.tap.metres)} metre ${r.tap.wire.size} tap, ${P.disc(r)}, ${r.wire.size} to the ${r.name}.`)}"><path d="M22 8V84" class="w" stroke-width="6"/><text x="32" y="17" class="s">Supply ${r.feeder.size ? esc(r.feeder.size) : f(r.feeder.ampacity) + ' A'}</text><path d="M22 ${y}H128M186 ${y}H${x === 'load' || x === 'welder' ? 302 : 300}" class="w"/><rect x="128" y="${y - 19}" width="58" height="38" rx="4" class="b"/><text x="157" y="${y + 5}" text-anchor="middle" class="n">${r.device} A</text><text x="75" y="${y - 9}" text-anchor="middle" class="n">${size(r.tap.wire)}</text><text x="75" y="${y + 20}" text-anchor="middle" class="s">${f(r.tap.metres)} m tap</text><text x="243" y="${y - 9}" text-anchor="middle" class="n">${size(r.wire)}</text>${icon}<text x="12" y="98" class="s">Splitter</text><text x="157" y="88" text-anchor="middle" class="s">Disconnect</text><text x="318" y="88" text-anchor="middle" class="s">${esc(name)}</text></svg>`;
  }
  const words = { bad: 'Fix', warn: 'Check' };
  /** The fuse or breaker sized here, for the shared picture panel. a: one sized tap. t: what was entered for it. */
  function devices(r, a, t) {
    if (r.dc) return { devices: [], note: 'The fuse and breaker pictures are for AC. A DC circuit needs a device with a DC voltage mark.' };
    const motor = a.type === 'motor', list = [{ title: a.type === 'transformer' ? 'Primary' : a.name || 'Load', job: motor ? 'motor' : a.type === 'transformer' ? 'transformer' : t.kind === 'heat' ? 'heat' : 'general', amps: a.device, volts: r.volts, phases: r.phases || (a.type === 'welder' ? 1 : 3), ...(motor ? { sized: t.protect === 'breaker' ? 'inverse' : t.protect === 'fast' ? 'fast' : 'td' } : { only: a.breaker ? 'breaker' : 'fuse' }) }];
    if (a.secondaryMax) list.push({ title: 'Secondary', job: 'transformer', amps: a.secondaryMax, volts: num(t.secondary), phases: Number(t.phases) || 3 }); return { devices: list.filter(d => !(d.volts > 600)), note: list.some(d => d.volts > 600) ? 'These pictures cover devices up to 600 V.' : '' };
  }
  /** Several loads on one splitter: the splitter, its main and feeder, then the tap and disconnect for each load. */
  function group(p, r, out, box) {
    let a; try { a = P.calculate({ volts: r.volts || 600, phases: r.phases || 3, metal: r.metal || 'copper', factor: 100, layout: 'splitter', main: null, feeder: '', other: r.other || 0, taps: r.taps.map(t => ({ disc: 'fused', ...t, amps: num(t.amps), duty: num(t.duty), metres: num(t.metres) })) }); } catch (e) { out.innerHTML = `<p role="status">${esc(e.message)}</p>`; return; }
    box.viewer?.show({ devices: a.taps.flatMap((t, i) => devices(r, t, r.taps[i]).devices), note: '' });
    const alerts = a.checks.filter(c => c.level !== 'do'), size = w => esc(w.size);
    out.innerHTML = `<p class="tp-sub">Supply conductors: ${size(a.feeder)} ${a.metal}, for ${f(a.supply)} A</p><div class="tp-main">${f(a.rating)} A splitter, ${a.main} A main</div><ul>${alerts.map(c => `<li class="${c.level}"><b>${words[c.level]}:</b> ${esc(c.text)}</li>`).join('')}${a.taps.map(t => `<li><b>${esc(t.name)}:</b> ${esc(P.disc(t))}<small>${f(t.tap.metres)} m tap in ${size(t.tap.wire)}, then ${size(t.wire)} to the ${p.many.slice(0, -1)}. ${esc(t.tap.rule)}: ${esc(t.tap.why)}.</small>${t.notes.map(([l, s]) => `<small><b>${words[l]}:</b> ${esc(s)}</small>`).join('')}</li>`).join('')}${r.note ? `<li>${esc(r.note)}</li>` : ''}</ul>`;
  }
  /** The supply first, then the tap from it. With no supply entered it is worked out for this load alone; the one-line works it out for everything on the splitter. */
  function solve(r, t) {
    const base = { volts: r.volts || 600, phases: r.phases || 3, metal: r.metal || state.metal }, tap = { disc: 'fused', ...t, amps: num(t.amps), duty: num(t.duty), kva: num(t.kva), secondary: num(t.secondary), metres: num(t.metres) };
    if (r.feedAmpacity !== undefined) return P.one({ ...base, main: r.main === undefined ? undefined : num(r.main), feedAmpacity: num(r.feedAmpacity), feeder: '', tap });
    if (state.feeder === 'amps') return P.one({ ...base, main: state.main ? num(state.main) : undefined, feedAmpacity: num(state.feedAmps), feeder: '', tap });
    if (state.main) return P.one({ ...base, main: num(state.main), feeder: state.feeder, tap });
    const g = P.calculate({ ...base, factor: 100, layout: 'splitter', main: null, feeder: state.feeder, taps: [tap] }), x = g.taps[0];
    return { ...x, main: g.main, feeder: g.feeder, metal: base.metal, supply: g.supply, alone: !state.feeder, notes: [...g.checks.filter(c => c.level === 'bad').map(c => ['bad', c.text]), ...x.notes, ...(x.type === 'motor' && x.tap.id === 'short' ? [] : [['warn', 'This tap can need to be larger once other loads share the splitter.' + (r.dc ? '' : ' Add it to the one-line drawing to work out the supply and taps together.')]])] };
  }
  const supplied = a => a.supply ? `${esc(a.feeder.size)} ${a.metal}, for ${f(a.supply)} A. ${a.main} A main${a.alone ? ', this load alone' : ''}` : a.feeder.size ? `${esc(a.feeder.size)} ${a.metal}, ${f(a.feeder.ampacity)} A, on the ${f(a.main)} A you entered` : `${f(a.feeder.ampacity)} A, as entered`;
  function draw(p, box) {
    box.viewer?.clear();
    const out = box.querySelector('.tp-out'), go = box.querySelector('.tp-go'), r = gather(p); go.disabled = !r.taps.length; go.hidden = !!r.dc; const more = box.querySelector('.tp-more'); if (more) more.hidden = !!r.dc; box.sent = r;
    if (!r.taps.length) { out.innerHTML = `<p>${esc(r.why || 'Fill in the ' + (p.many || 'load above') + ' first.')}</p>`; return; }
    if (p.many) { group(p, r, out, box); return; }
    const t = r.taps[0], typed = r.feedAmpacity === undefined && state.feeder === 'amps', hold = box.querySelector('[data-tap=feedAmps]')?.closest('label'); if (hold) hold.hidden = !typed; let a;
    try { a = solve(r, t); } catch (e) { out.innerHTML = `<p role="status">${esc(e.message)}</p>`; return; }
    box.viewer?.show(devices(r, a, t)); const why = out.querySelector('.tp-why')?.open; // stays as the person left it while the numbers change
    out.innerHTML = `${r.example ? '<p>Example load. Type your own.</p>' : ''}<p class="tp-sub">Supply conductors: ${supplied(a)}</p><div class="tp-main">${esc(P.disc(a))}</div>${picture(a)}${a.notes.length || r.note ? `<ul>${a.notes.map(([l, s]) => `<li class="${l}"><b>${words[l]}:</b> ${esc(s)}</li>`).join('')}${r.note ? `<li>${esc(r.note)}</li>` : ''}</ul>` : ''}<details class="tp-why" data-print-open${why ? ' open' : ''}><summary>How it was sized</summary><ul><li><b>Tap wire:</b> ${esc(a.tap.wire.size)} ${a.metal}, for ${f(a.tap.amps)} A. ${esc(a.tap.rule)}: ${esc(a.tap.why)}.</li><li><b>Wire after the disconnect:</b> ${esc(a.wire.size)} ${a.metal}.</li>${a.why ? `<li><b>Fuse or breaker:</b> ${esc(a.why)}.</li>` : ''}${a.secondaryMax ? `<li><b>Secondary:</b> ${f(a.secondaryNeed)} A wire or more, protection up to ${a.secondaryMax} A.</li>` : ''}</ul></details>`;
  }
  /** Next to the picture once that is on the page, so the tap is beside the load it belongs to. */
  const beside = (box, host, tries = 20) => { const col = host.querySelector('.workspace>.ewb-visual-col'); if (col) { col.insertBefore(box, col.querySelector(':scope>.result')); if (box.kit) box.after(box.kit); } else if (tries && host.querySelector('.workspace')) setTimeout(() => beside(box, host, tries - 1), 25); };
  window.EWBGroupTaps = (p, end) => rows(p, end).map(r => r.metres); // the picture shows each tap length
  function place() {
    if (!P || !window.EWBOfflineCalculators) return; const live = [];
    for (const p of PAGES) {
      const at = $(p.at), host = at?.closest(p.host); if (!host || (p.not && $(p.not)) || host.querySelector(':scope > .tap-panel')) continue;
      const box = document.createElement('section'); box.className = 'tap-panel'; box.setAttribute('aria-label', 'Splitter and disconnect');
      const more = p.ask?.includes('main') ? ['feeder', 'feedAmps', 'metal', ...p.ask.filter(k => k === 'disc' || k === 'protect')] : [], first = (p.ask || []).filter(k => !more.includes(k)), draws = p.many ? 'Draw these on the one-line' : 'Add to the one-line drawing';
      const inputs = () => `${first.length ? `<div class="tp-fields">${first.map(k => field(p.at, k)).join('')}</div>` : ''}${more.length ? `<details><summary>Disconnect type and supply wire</summary><div class="tp-fields">${more.map(k => field(p.at, k)).join('')}</div></details>` : ''}`;
      box.innerHTML = `<h3>${p.title || (p.many ? 'Splitter and disconnects' : 'Splitter and disconnect')}</h3><div class="tp-out" aria-live="polite"></div><div class="tp-in">${p.many ? '' : inputs()}</div><button type="button" class="tp-go">${draws}</button>${p.many ? '' : '<p class="tp-more">More loads on this splitter? Add each one to the drawing. It works out the supply conductors again for all of them.</p>'}`;
      if (p.top) { box.classList.add('tp-top'); host.prepend(box); } else { host.append(box); beside(box, host); } live.push([p, box]);
      if (p.device && window.EWBDeviceViewer) { box.kit = document.createElement('section'); box.after(box.kit); box.viewer = window.EWBDeviceViewer.mount(box.kit); if (p.top) box.kit.style.margin = '0 0 14px'; }
      const change = e => { const k = e.target.dataset?.tap; if (!k) return; e.stopPropagation(); if (k === 'amps') typedLoad = true; state[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value.trim(); if (k === 'metal') { state.feeder = ''; const s = box.querySelector('[data-tap=feeder]'); if (s) s.innerHTML = SIZES().map(([v, t]) => `<option value="${v}">${t}</option>`).join(''); } try { localStorage.setItem(KEEP, JSON.stringify({ ...state, name: undefined, amps: undefined, continuous: undefined })); } catch (x) { /* the answer still shows */ } draw(p, box); };
      box.addEventListener('input', change); box.addEventListener('change', change); box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.tap) e.preventDefault(); });
      box.querySelector('.tp-go').addEventListener('click', e => { e.stopPropagation(); const r = gather(p); if (!r.taps.length) return; const send = { taps: [...r.taps.map(({ fails, discFactor, code, why, ...t }) => t), ...(r.other > 0 ? [{ type: 'load', name: 'Other load', amps: String(r.other), metres: '2', run: 'metal' }] : [])], metal: r.metal || (p.ask?.includes('main') ? state.metal : 'copper'), ...(r.volts ? { volts: r.volts } : {}), ...(r.phases ? { phases: r.phases } : {}) }; try { localStorage.setItem(INBOX, JSON.stringify(send)); location.href = '/one-line.html'; } catch (x) { box.querySelector('.tp-out').insertAdjacentHTML('beforeend', '<p role="status">This device could not pass the load to the drawing.</p>'); } });
    }
    if (!live.length) return; const css = document.createElement('style'); css.textContent = STYLE; document.head.append(css); let timer; const all = () => { clearTimeout(timer); timer = setTimeout(() => live.forEach(([p, box]) => draw(p, box)), 30); };
    for (const k of ['input', 'change', 'click']) document.addEventListener(k, all); live.forEach(([p, box]) => draw(p, box));
    // The connected-loads page works its size out by itself, so follow its answer rather than only the fields.
    if ($('answer') && live.some(([p]) => p.at === 'three')) new MutationObserver(all).observe($('answer'), { childList: true, subtree: true, characterData: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place); else place();
})();
