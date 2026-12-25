(function (root) {
  'use strict';
  const families = {
    D8: {duct: false, multicore: false},
    D9: {duct: true, multicore: false},
    D10: {duct: false, multicore: true},
    D11: {duct: true, multicore: true}
  };
  function screen({family, material, voltage, kind, shielded, matchesMethod, confirmed, amps, load, cover, maxCover, requiredCover}) {
    if (!Object.hasOwn(families, family) || !['A', 'B'].includes(material)) throw new Error('Unknown table family.');
    const table = family + material;
    if (kind !== 'ac' || voltage > 5000 || shielded) return {table, status: 'other-method'};
    if (!matchesMethod || !confirmed) return {table, status: 'unconfirmed'};
    if (![cover, maxCover, requiredCover].every(value => Number.isFinite(value) && value > 0)) return {table, status: 'cover-unverified'};
    if (cover < requiredCover || cover > maxCover) return {table, status: 'outside-cover'};
    if (![amps, load].every(value => Number.isFinite(value) && value > 0)) return {table, status: 'enter-values'};
    return {table, status: amps >= load ? 'within' : 'exceeds', marginA: amps - load};
  }
  if (typeof module !== 'undefined') {
    module.exports = {screen};
    return;
  }

  const $ = id => document.getElementById(id);
  const svg = $('appendixDrawing');
  let burial = null, latestReview = null;
  function shape(name, attrs, label) {
    const item = document.createElementNS('http://www.w3.org/2000/svg', name);
    Object.entries(attrs).forEach(([key, value]) => item.setAttribute(key, value));
    if (label) item.textContent = label;
    svg.append(item);
  }
  function render() {
    svg.replaceChildren();latestReview=null;
    if (!burial) {
      $('appendixResult').textContent = 'Correct the burial inputs to review the arrangement.';
      return;
    }
    const family = $('appendixArrangement').value;
    const {duct, multicore} = families[family];
    const cover = burial.plannedCoverMm ?? burial.referenceCoverMm;
    const input = {
      family, material: $('appendixMaterial').value, voltage: burial.voltage, kind: burial.kind,
      shielded: $('appendixCable').value === 'shielded',
      matchesMethod: duct === (burial.method === 'raceway'),
      cover, requiredCover: burial.referenceCoverMm, maxCover: $('appendixMaxCover').valueAsNumber,
      confirmed: $('appendixConfirmed').checked, amps: $('appendixAmps').valueAsNumber, load: $('appendixLoad').valueAsNumber
    };
    const result = screen(input);
    latestReview={input,result};
    const labels = {
      'other-method': 'Review the applicable shielded-cable table or IEEE 835 method.',
      unconfirmed: 'Match the burial method and confirm the exact source conditions.',
      'cover-unverified': 'Enter the verified maximum cover for the selected detail.',
      'outside-cover': 'Cover falls outside the usable range. Review the burial requirement or use an applicable ampacity method.',
      'enter-values': 'Enter the verified ampacity and required current.',
      within: 'Entered ampacity meets the entered current.',
      exceeds: 'Entered current exceeds the entered ampacity.'
    };
    $('appendixResult').textContent = 'Table ' + result.table + ' · ' + labels[result.status]
      + (result.marginA === undefined ? '' : ' Margin: ' + Number(result.marginA.toPrecision(6)) + ' A.');
    const cutaway = $('appendixView').value === 'cutaway';
    $('appendixAngleRow').hidden = !cutaway;
    const offset = cutaway ? Number($('appendixAngle').value) : 0;
    const rise = cutaway ? 32 : 0;
    shape('rect', {x: 0, y: 0, width: 500, height: 275, fill: '#e4edf4'});
    shape('rect', {x: 40, y: 65, width: 420, height: 172, fill: '#a58162'});
    shape('polygon', {points: '40,65 460,65 ' + (460+offset/2) + ',' + (65-rise) + ' ' + (40+offset/2) + ',' + (65-rise), fill: '#699367'});
    shape('path', {d: 'M40 65H460 M90 65V172 M84 172H96 M84 65H96', stroke: '#16283c', 'stroke-width': 2});
    const radius = multicore ? 21 : 14;
    for (const x of multicore && !duct ? [250] : [180, 250, 320]) {
      const y = 172 + radius;
      if (cutaway) shape('line', {x1: x, y1: y, x2: x+offset, y2: y-rise, stroke: duct ? '#546e81' : '#2b4154', 'stroke-width': radius*2, 'stroke-linecap': 'round'});
      shape('circle', {cx: x, cy: y, r: radius, fill: duct ? '#546e81' : '#2b4154', stroke: '#16283c', 'stroke-width': 2});
      for (const [dx,dy] of multicore ? [[0,-7],[-7,5],[7,5]] : [[0,0]]) {
        shape('circle', {cx: x+dx, cy: y+dy, r: 4, fill: '#efb86d'});
      }
    }
    shape('text', {x: 42, y: 53, fill: '#16283c'}, 'Finished grade');
    shape('text', {x: 100, y: 115, fill: '#16283c'}, (burial.plannedCoverMm === null ? 'Reference' : 'Planned') + ' cover: ' + cover + ' mm');
    shape('text', {x: 42, y: 260, fill: '#16283c'}, family + ' arrangement · schematic');
  }
  for (const id of ['appendixArrangement','appendixMaterial','appendixCable']) {
    $(id).addEventListener('change', () => {
      $('appendixConfirmed').checked = false;
      $('appendixAmps').value = '';
      $('appendixMaxCover').value = '';
      render();
    });
  }
  for (const id of ['appendixAmps','appendixMaxCover','appendixLoad','appendixConfirmed','appendixView','appendixAngle']) {
    $(id).addEventListener('input', render);
  }
  root.EWBAppendixLayout = {snapshot(){return latestReview?JSON.parse(JSON.stringify(latestReview)):null},update(result) {
    burial = result;
    $('appendixConfirmed').checked = false;
    render();
  }};
})(globalThis);
