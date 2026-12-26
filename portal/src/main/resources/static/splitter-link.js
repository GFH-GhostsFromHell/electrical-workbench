/* Puts a link on the motor, welder and transformer pages that carries their numbers to the splitter tool. */
(function () {
  'use strict';
  const INBOX = 'ewb.splitterPlanner.add.v1', $ = id => document.getElementById(id), val = id => String($(id)?.value ?? '').trim(), ok = v => Number(v) > 0;
  const PROTECT = s => /non-time/i.test(s) ? 'fast' : /breaker/i.test(s) ? 'breaker' : 'fuse';
  const DUTY = { 1: 100, .95: 90, .89: 80, .84: 70, .78: 60, .71: 50, .63: 40, .55: 30, .45: 20 };
  const single = (type, o) => [{ type, ...o }];
  // host: where the link goes. read: the taps to send, or an empty list when the page has nothing usable.
  const PAGES = [
    { at: 'ac_flc', host: '.pane', read: () => ({ taps: ok(val('ac_flc')) ? single('motor', { name: 'Motor', amps: val('ac_flc'), protect: PROTECT(val('ac_device')) }) : [] }) },
    { at: 'mm_extra', host: '.pane', read: () => ({ taps: (window.collectMotorGroup?.() || []).map((m, i) => ({ type: 'motor', name: 'Motor ' + (i + 1), amps: String(m.flc), duty: String(m.continuous ? 1.25 : m.dutyFactor), protect: m.branchOcpdFactor >= 3 ? 'fast' : m.branchOcpdFactor >= 2.5 ? 'breaker' : 'fuse' })) }) },
    { at: 'mt_flc', host: '.pane', read: () => { const m = val('mt_len'); return { taps: ok(val('mt_flc')) ? single('motor', { name: 'Motor', amps: val('mt_flc'), metres: /^Custom/.test(m) ? val('mt_custom') : String(parseFloat(m)), run: $('mt_metal')?.checked ? 'metal' : $('mt_mech')?.checked ? 'guarded' : 'open' }) : [] }; } },
    { at: 'w_kva', host: '.pane', read: () => { const t = val('w_type'), mg = /^Motor/.test(t), cycle = val('w_duty').replace('%', ''), amps = mg ? val('w_rated') : Number(val('w_kva')) * 1000 / Number(val('w_v')); if (mg || !ok(amps) || /hour/.test(cycle)) return { taps: [], why: mg ? 'A motor-generator welder is protected like a motor. Add it to the splitter as a motor.' : 'Pick a duty cycle in percent first.' }; return { volts: val('w_v'), taps: single('welder', { name: 'Welder', amps: String(Math.round(amps * 100) / 100), kind: /^Resistance/.test(t) ? 'resistance' : 'arc', dutyCycle: cycle }) }; } },
    { at: 'wg_i0', host: '.pane', read: () => { const rows = [0, 1, 2, 3, 4].map(k => ({ amps: val('wg_i' + k), cycle: DUTY[Number(val('wg_d' + k))] })).filter(r => ok(r.amps)); return rows.some(r => !r.cycle) ? { taps: [], why: 'Use duty factors from Table 42A to carry these over.' } : { taps: rows.map((r, i) => ({ type: 'welder', name: 'Welder ' + (i + 1), amps: r.amps, kind: 'arc', dutyCycle: String(r.cycle) })) }; } },
    { at: 'tap_src', host: '.pane', plain: true },
    { at: 'm_flc', host: 'section', read: () => { const m = val('m_len'); return { taps: ok(val('m_flc')) ? single('motor', { name: 'Motor', amps: val('m_flc'), metres: /^Custom/.test(m) ? val('m_custom') : String(parseFloat(m)), run: $('m_metal')?.checked ? 'metal' : $('m_mech')?.checked ? 'guarded' : 'open' }) : [] }; } },
    { at: 'x_kva', host: 'section', read: () => /^Single/.test(val('x_bank')) ? { volts: val('x_pv'), taps: ok(val('x_kva')) ? single('transformer', { name: 'Transformer', kva: val('x_kva'), secondary: val('x_sv'), phases: val('x_ph').charAt(0) }) : [] } : { taps: [], why: 'Enter the bank in the splitter tool as one transformer of its total kVA.' } },
    { at: 'fla', host: 'form', read: () => ({ volts: val('volts'), taps: ok(val('fla')) && val('supply') !== 'dc' ? single('motor', { name: 'Motor', amps: val('fla') }) : [], why: val('supply') === 'dc' ? 'The splitter tool is for AC.' : '' }) },
    { at: 'three', host: '.card', read: () => { const kva = /^([\d.]+) kVA/.exec($('answer')?.innerText || ''); return { volts: val('pv'), taps: kva ? single('transformer', { name: 'Transformer', kva: kva[1], secondary: val('sv'), phases: val('three') }) : [] }; } }
  ];
  function place() {
    for (const p of PAGES) {
      const field = $(p.at), host = field?.closest(p.host); if (!host || host.querySelector(':scope > .splitter-link')) continue;
      const box = document.createElement('p'), a = document.createElement('a'), note = document.createElement('span'); box.className = 'splitter-link'; a.href = '/splitter-planner.html'; a.textContent = p.plain ? 'Plan a whole splitter with motors, welders and transformers' : 'Add this to a splitter or feeder tap'; a.style.cssText = 'display:inline-block;padding:11px 0;min-height:44px;box-sizing:border-box'; note.setAttribute('role', 'status'); note.style.display = 'block';
      box.append(a, note); host.append(box);
      if (!p.plain) a.addEventListener('click', e => { let r; try { r = p.read(); } catch (x) { r = { taps: [] }; } if (!r.taps.length) { e.preventDefault(); note.textContent = r.why || 'Fill in the current or size first.'; return; } try { localStorage.setItem(INBOX, JSON.stringify(r)); } catch (x) { /* the tool still opens */ } });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place); else place();
})();
