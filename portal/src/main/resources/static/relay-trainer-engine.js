/* Relay ladder trainer: works out any ladder of contacts, relays, timers and loads. No page code here.
   A circuit is data. A rung is contacts in series (a list), with { any: [...] } for branches in parallel, then its loads.
   The circuits and where they come from: docs/RELAY_TRAINER.md. */
(function (root, make) { const api = make(); if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBRelay = api; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const no = d => ({ d }), nc = d => ({ d, nc: true }), any = (...paths) => ({ any: paths });
  const press = (id, name, start) => ({ id, name, kind: 'press', nc: start === 'closed' }), flip = (id, name, rest, act, closed) => ({ id, name, kind: 'flip', rest, act, nc: closed });
  const relay = id => ({ type: 'relay', id, name: 'Relay ' + id.slice(2) }), light = (id, colour, name) => ({ type: 'light', id, colour, name }), motor = (id, name) => ({ type: 'motor', id, name });
  // A step says what to do, then exactly which loads are on. The tests run every step.
  const CIRCUITS = [
    { id: 'loop', name: 'Alarm loop', goal: 'A closed loop holds the relay in. Open a door, a window or the wire and the alarm sounds.',
      inputs: [flip('DOOR', 'Door', 'Shut', 'Open', true), flip('WIN', 'Window', 'Shut', 'Open', true), flip('SW1', 'Loop switch', 'Closed', 'Open', true)],
      rungs: [{ net: [nc('SW1'), nc('DOOR'), nc('WIN')], loads: [relay('CR1')] }, { net: [no('CR1')], loads: [light('G', 'G', 'Green light, loop healthy')] }, { net: [nc('CR1')], loads: [light('R1', 'R', 'Red light'), light('R2', 'R', 'Alarm bell light')] }],
      steps: [['Start with everything shut.', [], ['CR1', 'G']], ['Open the door.', ['DOOR'], ['R1', 'R2']], ['Shut the door. The alarm clears by itself.', ['DOOR'], ['CR1', 'G']], ['Open the loop switch, like a cut wire.', ['SW1'], ['R1', 'R2']]],
      why: ['The relay is energized when all is well. A cut wire or a lost supply to the relay looks the same as an open door, so the loop watches itself.', 'The contacts are in series: any one of them breaks the loop.', 'The two alarm lights are in parallel, so each gets full voltage.', 'It does not remember. Compare it with Alarm that latches.'],
      faults: [['CR1', 'coil'], ['0.1', 'open'], ['1.0', 'open'], ['2.0', 'open']] },
    { id: 'latch', name: 'Alarm that latches', goal: 'The alarm stays on after the door shuts, until someone resets it. A bypass switch lets you go through without an alarm.',
      inputs: [flip('DOOR', 'Door', 'Shut', 'Open', true), flip('WIN', 'Window', 'Shut', 'Open', true), flip('SW1', 'Loop switch', 'Closed', 'Open', true), flip('SW2', 'Bypass switch', 'Armed', 'Bypassed'), press('RESET', 'Reset', 'closed')],
      rungs: [{ net: [any([nc('SW1'), nc('DOOR'), nc('WIN')], [no('SW2')])], loads: [relay('CR1')] }, { net: [nc('RESET'), any([nc('CR1')], [no('CR2')])], loads: [relay('CR2')] }, { net: [no('CR2')], loads: [light('R', 'R', 'Alarm light')] }],
      steps: [['Turn the power on. It comes up in alarm, even with everything shut.', [], ['CR1', 'CR2', 'R']], ['Press and let go of Reset.', ['RESET', 'RESET'], ['CR1']], ['Open the door.', ['DOOR'], ['CR2', 'R']], ['Shut the door. The alarm stays on.', ['DOOR'], ['CR1', 'CR2', 'R']], ['Press and let go of Reset.', ['RESET', 'RESET'], ['CR1']], ['Turn on the bypass, then open the door. No alarm.', ['SW2', 'DOOR'], ['CR1']]],
      why: ['Relay 2 holds itself in through its own contact. That is the memory.', 'Reset is normally closed and in series, so pressing it breaks the hold.', 'Reset cannot clear the alarm while the loop is still open: let go and it comes back.', 'The bypass is in parallel with the whole loop, so it keeps Relay 1 in.', 'At power-up both relays start to pull in together. Relay 2 can seal before Relay 1 opens its contact. That is a relay race, and it is why alarms are reset after a power failure.'],
      faults: [['1.2', 'open'], ['1.1', 'open'], ['0.3', 'closed'], ['CR2', 'coil']] },
    { id: 'hands', name: 'Two-hand run', goal: 'Enable the machine, then hold both run buttons. Let go of either one and it stops.', hold: true,
      inputs: [press('EN', 'Enable'), press('RUNA', 'Run, left hand'), press('RUNB', 'Run, right hand'), press('RESET', 'Reset', 'closed')],
      rungs: [{ net: [nc('RESET'), any([no('EN')], [no('CR1')])], loads: [relay('CR1')] }, { net: [no('CR1')], loads: [light('G', 'G', 'Green light, enabled')] }, { net: [no('CR1'), no('RUNA'), no('RUNB')], loads: [relay('CR2')] }, { net: [no('CR2')], loads: [light('R1', 'R', 'Red light 1, running'), light('R2', 'R', 'Red light 2, running')] }],
      steps: [['Hold both run buttons before enabling. Nothing runs.', ['RUNA', 'RUNB'], []], ['Let go, then press and let go of Enable.', ['RUNA', 'RUNB', 'EN', 'EN'], ['CR1', 'G']], ['Hold one run button. Not enough.', ['RUNA'], ['CR1', 'G']], ['Hold the other one too.', ['RUNB'], ['CR1', 'G', 'CR2', 'R1', 'R2']], ['Let go of one hand.', ['RUNA'], ['CR1', 'G']], ['Press and let go of Reset.', ['RUNB', 'RESET', 'RESET'], []]],
      why: ['Relay 1 seals itself in around the Enable button.', 'The run buttons are in series and have no seal, so both must stay down.', 'For learning only. Real two-hand controls need a listed safety relay that also checks both buttons were pressed together and catches a taped-down button or a welded contact.'],
      faults: [['0.2', 'open'], ['2.1', 'closed'], ['CR2', 'coil'], ['0.0', 'closed']] },
    { id: 'water', name: 'Low water alarm', goal: 'Low water sounds the alarm. Acknowledge silences the bell, but a light stays on until reset.',
      inputs: [flip('FS', 'Water', 'Normal', 'Low'), press('ACK', 'Acknowledge'), press('RESET', 'Reset', 'closed')],
      rungs: [{ net: [nc('RESET'), any([no('FS')], [no('CR1')])], loads: [relay('CR1')] }, { net: [no('CR1'), any([no('ACK')], [no('CR2')])], loads: [relay('CR2')] }, { net: [no('CR1')], loads: [light('R1', 'R', 'Red alarm light')] }, { net: [no('CR1'), nc('CR2')], loads: [light('R2', 'R', 'Bell light')] }, { net: [no('CR2')], loads: [light('G', 'G', 'Green light, acknowledged')] }],
      steps: [['Press and let go of Acknowledge first. It cannot be silenced early.', ['ACK', 'ACK'], []], ['The water goes low.', ['FS'], ['CR1', 'R1', 'R2']], ['The water comes back. The alarm stays on.', ['FS'], ['CR1', 'R1', 'R2']], ['Press and let go of Acknowledge.', ['ACK', 'ACK'], ['CR1', 'CR2', 'R1', 'G']], ['Press and let go of Reset.', ['RESET', 'RESET'], []]],
      why: ['Relay 1 remembers the alarm. Relay 2 remembers that someone answered it.', 'Relay 2 is fed through Relay 1, so Acknowledge does nothing until there is an alarm.', 'A normally closed contact of Relay 2 turns off the bell.', 'Reset with the water still low, and the alarm comes back when you let go.'],
      faults: [['0.2', 'open'], ['3.1', 'closed'], ['1.2', 'open'], ['4.0', 'open']] },
    { id: 'order', name: 'Start in order', goal: 'Three buttons that only work in order: 1, then 2, then 3.',
      inputs: [press('PB1', 'Start 1'), press('PB2', 'Start 2'), press('PB3', 'Start 3'), press('RESET', 'Reset', 'closed')],
      rungs: [{ net: [nc('RESET'), any([no('PB1')], [no('CR1')])], loads: [relay('CR1')] }, { net: [no('CR1'), any([no('PB2')], [no('CR2')])], loads: [relay('CR2')] }, { net: [no('CR2'), any([no('PB3')], [no('CR3')])], loads: [relay('CR3')] }, { net: [no('CR1')], loads: [light('R1', 'R', 'Red light 1')] }, { net: [no('CR2')], loads: [light('R2', 'R', 'Red light 2')] }, { net: [no('CR3')], loads: [light('G', 'G', 'Green light')] }],
      steps: [['Try Start 3 first. Nothing.', ['PB3', 'PB3'], []], ['Press and let go of Start 1.', ['PB1', 'PB1'], ['CR1', 'R1']], ['Try Start 3 again. Still nothing.', ['PB3', 'PB3'], ['CR1', 'R1']], ['Press and let go of Start 2.', ['PB2', 'PB2'], ['CR1', 'CR2', 'R1', 'R2']], ['Press and let go of Start 3.', ['PB3', 'PB3'], ['CR1', 'CR2', 'CR3', 'R1', 'R2', 'G']], ['Press and let go of Reset.', ['RESET', 'RESET'], []]],
      why: ['Each relay is fed through a contact of the one before it.', 'Reset breaks only Relay 1. Relays 2 and 3 fall out after it.', 'Conveyors and pumps are started in order the same way.'],
      faults: [['1.0', 'open'], ['1.2', 'open'], ['2.1', 'open'], ['CR3', 'coil']] },
    { id: 'tank', name: 'Tank fill and drain', goal: 'The pump fills from the low float to the high float. Then the drain opens until the tank is low again.',
      inputs: [press('START', 'Start'), press('STOP', 'Stop', 'closed'), flip('LOW', 'Low float', 'Below', 'Covered', true), flip('HIGH', 'High float', 'Below', 'Covered', true)],
      rungs: [{ net: [nc('STOP'), any([no('START')], [no('CR1')])], loads: [relay('CR1')] }, { net: [no('CR1'), any([nc('LOW')], [no('CR2')]), nc('HIGH')], loads: [relay('CR2')] }, { net: [no('CR2')], loads: [motor('P1', 'Fill pump')] }, { net: [no('CR1'), nc('CR2')], loads: [{ type: 'valve', id: 'SV1', name: 'Drain valve' }] }],
      steps: [['Tank empty. Press and let go of Start.', ['START', 'START'], ['CR1', 'CR2', 'P1']], ['Water covers the low float. The pump keeps going.', ['LOW'], ['CR1', 'CR2', 'P1']], ['Water covers the high float. Pump off, drain open.', ['HIGH'], ['CR1', 'SV1']], ['Water drops below the high float. Still draining.', ['HIGH'], ['CR1', 'SV1']], ['Water drops below the low float. The pump starts again.', ['LOW'], ['CR1', 'CR2', 'P1']], ['Press and let go of Stop.', ['STOP', 'STOP'], []]],
      why: ['Relay 2 seals around the low float, so the pump does not stop as soon as the float lifts.', 'The high float is in series after the seal, so it can always stop the pump.', 'Stop drops Relay 1, which feeds both the pump relay and the drain. The level stays where it is.'],
      faults: [['1.2', 'open'], ['1.3', 'closed'], ['0.2', 'open'], ['3.1', 'open']] },
    { id: 'lube', name: 'Oil first, then motors', goal: 'The oil pump starts first. Oil pressure starts the main motor, and the feed motor follows 5 seconds later.',
      inputs: [press('START', 'Start'), press('STOP', 'Stop', 'closed'), flip('PS1', 'Oil pressure', 'Low', 'Up'), flip('OL1', 'Oil pump overload', 'Healthy', 'Tripped', true), flip('OL2', 'Main motor overload', 'Healthy', 'Tripped', true)],
      rungs: [{ net: [nc('STOP'), any([no('START')], [no('M1')]), nc('OL1')], loads: [motor('M1', 'Oil pump')] }, { net: [no('PS1'), nc('OL2')], loads: [motor('M2', 'Main motor'), { type: 'timer', id: 'TD1', name: 'Timer, 5 s', preset: 5 }] }, { net: [{ d: 'TD1', timed: true }], loads: [motor('M3', 'Feed motor')] }],
      steps: [['Press and let go of Start.', ['START', 'START'], ['M1']], ['Oil pressure comes up. The timer starts.', ['PS1'], ['M1', 'M2', 'TD1']], ['Wait 5 seconds.', [5], ['M1', 'M2', 'TD1', 'M3']], ['Press and let go of Stop. Only the oil pump stops at first.', ['STOP', 'STOP'], ['M2', 'TD1', 'M3']], ['The pressure falls.', ['PS1'], []]],
      why: ['The timer is on-delay: its contact closes 5 seconds after the timer gets power, and opens at once when it loses it.', 'Stop does not stop the main motor directly. It runs until the oil pressure falls. Many machines need a stop that drops everything together.', 'The main motor’s overload also takes out the timer, so the feed stops with it.'],
      faults: [['0.2', 'open'], ['1.0', 'open'], ['TD1', 'coil'], ['M2', 'coil']] }
  ];

  /* Nodes and edges of one rung. Node 0 is the left side of the supply. Contacts are numbered as they are read: "rung.contact". */
  function compile(circuit) {
    let node = 0;
    return circuit.rungs.map((rung, r) => {
      const edges = [], end = ++node;
      // The tree keeps the shape for drawing; the edges are the same contacts in a flat list.
      const path = (list, from, to) => { let at = from; return list.map((part, i) => { const a = at, b = at = i === list.length - 1 ? to : ++node; if (part.any) return { a, b, any: part.any.map(p => path(p, a, b)) }; const e = { id: r + '.' + edges.length, a, b, part }; edges.push(e); return e; }); };
      const tree = path(rung.net, 0, end);
      return { tree, edges, end, loads: rung.loads };
    });
  }
  const loadsOf = c => c.rungs.flatMap(r => r.loads), partsOf = c => compile(c).flatMap(r => r.edges);
  function begin(circuit, fault) { const s = { circuit, rungs: compile(circuit), moved: {}, on: {}, time: {}, fault: fault || null, hot: new Set([0]), chatter: false }; settle(s); return s; }
  const timed = (s, id) => !!s.on[id] && (s.time[id] || 0) >= loadsOf(s.circuit).find(l => l.id === id).preset - 1e-9;
  function closed(s, edge) {
    if (s.fault && s.fault[0] === edge.id) return s.fault[1] === 'closed';
    const p = edge.part, worked = p.d in s.on ? (p.timed ? timed(s, p.d) : s.on[p.d]) : !!s.moved[p.d];
    return worked !== !!p.nc;
  }
  function power(s) {
    const hot = new Set([0]);
    for (const r of s.rungs) { let more = true; while (more) { more = false; for (const e of r.edges) if (closed(s, e) && hot.has(e.a) !== hot.has(e.b)) { hot.add(e.a).add(e.b); more = true; } } }
    return hot;
  }
  function settle(s) {
    for (const l of loadsOf(s.circuit)) if (!(l.id in s.on)) s.on[l.id] = false;
    s.chatter = true;
    for (let pass = 0; pass < 40; pass++) {
      const hot = power(s); let same = true;
      for (const r of s.rungs) for (const l of r.loads) {
        const on = hot.has(r.end) && !(s.fault && s.fault[0] === l.id);
        if (on !== s.on[l.id]) { s.on[l.id] = on; same = false; if (!on) delete s.time[l.id]; }
      }
      s.hot = hot; if (same) { s.chatter = false; break; }
    }
    return s;
  }
  const move = (s, id, to) => { if (!s.circuit.inputs.some(i => i.id === id)) throw new Error('No such device: ' + id); s.moved[id] = to === undefined ? !s.moved[id] : !!to; return settle(s); };
  const running = s => loadsOf(s.circuit).filter(l => l.type === 'timer' && s.on[l.id] && (s.time[l.id] || 0) < l.preset);
  const wait = (s, seconds) => { for (const l of running(s)) s.time[l.id] = Math.min(l.preset, (s.time[l.id] || 0) + seconds); return settle(s); };
  const act = (s, doing) => { for (const a of doing) typeof a === 'number' ? wait(s, a) : move(s, a); return s; };
  const lit = s => loadsOf(s.circuit).filter(l => s.on[l.id]).map(l => l.id);
  // Which lines use a relay's contacts, as written beside its coil on a drawing. A normally closed contact is marked.
  const uses = (rungs, id) => rungs.flatMap((r, i) => r.edges.filter(e => e.part.d === id).map(e => ({ rung: i, id: e.id, nc: !!e.part.nc })));
  return { CIRCUITS, compile, begin, move, wait, act, lit, closed, running, loadsOf, partsOf, uses };
});
