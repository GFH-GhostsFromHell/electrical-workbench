/* The page at the old Fuse and breaker type address. The tool now shows inside each tool that sizes a fuse or breaker;
   this page stays for saved links and for looking a type up by hand. Answers and drawings are in device-viewer.js. */
window.EWBToolPage = function () {
  'use strict';
  const F = window.EWBFuseMath, { runFuse, runBreaker } = window.EWBDeviceViewer;
  const isFuse = r => r.device === 'fuse', pick = (k, label, options, value, more) => ({ k, label, type: 'select', value, options: () => options, ...more });
  const JOBS = [['general', 'Lighting, outlets or a feeder', 'Circuits'], ['service', 'Main service', 'Circuits'], ['heat', 'Heater, dryer or water heater', 'Circuits'], ['motor', 'Motor', 'Equipment'], ['transformer', 'Transformer', 'Equipment'], ['drive', 'Variable-speed drive or soft starter', 'Equipment']];
  return {
    category: 'calculations', picker: 'What does it protect?', planning: 'Planning and training help. It picks a type, not a size. A qualified person confirms the code book, the equipment label and the fault current.',
    modes: JOBS,
    fields: [
      pick('device', 'Fuse or breaker', [['fuse', 'Fuse'], ['breaker', 'Breaker']], 'fuse'),
      { k: 'amps', label: 'Size already worked out (A)', value: 60 },
      pick('system', 'Voltage', [['', 'Choose'], ...F.SYSTEMS.map(s => [s.id, s.name])], '347/600'),
      { k: 'ka', label: 'Fault current (kA), if known', blank: true },
      pick('sized', 'Size worked out for', [['td', 'Time-delay fuse'], ['fast', 'Non-time-delay fuse']], 'td', { mode: 'motor', when: isFuse }),
      pick('trip', 'Size worked out for', [['inverse', 'Inverse-time breaker'], ['inst', 'Instantaneous-trip breaker']], 'inverse', { mode: 'motor', when: r => !isFuse(r) }),
      pick('overload', 'Overload relay', [['yes', 'Yes'], ['no', 'No']], 'yes', { mode: 'motor', when: isFuse }),
      pick('poles', 'Poles', [['1', 'One'], ['2', 'Two'], ['3', 'Three']], '3', { when: r => !isFuse(r) }),
      pick('holder', 'Fuse holder', F.HOLDERS.map(h => [h[0], h[1]]), 'new', { wide: true, when: isFuse })
    ],
    // From another worksheet: #task=motor&amps=60&system=347/600&sized=td&from=Motor
    fromLink(p) {
      const amps = p.get('amps'), task = p.get('task'); if (!JOBS.some(j => j[0] === task) || !/^\d+(\.\d+)?$/.test(amps || '')) return null;
      const sized = p.get('sized'), system = p.get('system') || '', raw = { amps, ka: '', holder: 'new', device: ['inverse', 'inst'].includes(sized) ? 'breaker' : 'fuse', system: F.SYSTEMS.some(s => s.id === system) ? system : '' };
      if (['td', 'fast'].includes(sized)) raw.sized = sized; if (raw.device === 'breaker') raw.trip = sized;
      return { mode: task, raw };
    },
    run(raw, state) {
      const q = { ...raw, job: state.mode, sized: isFuse(raw) ? raw.sized : raw.trip }, from = state.borrowed ? ['The size came from the worksheet you were on. Change it here if needed.'] : [];
      return isFuse(raw) ? runFuse(q, from) : runBreaker(q, from);
    }
  };
};
