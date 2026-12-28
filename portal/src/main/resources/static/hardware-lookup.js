/* Part Names & Pictures: type what the part was called, see a picture, check it is the right one. Parts and search are in hardware-data.js, pictures in hardware-art.js. */
(function () {
  'use strict';
  const D = window.EWBHardware, A = window.EWBHardwareArt, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // Find a Part (part-finder) reads a barcode or label. Linked only where it is installed.
  const SCAN = (window.EWBAssistTools || []).some(t => t.id === 'part-finder');
  const TRY = ['mud ring', 'LB', '4 square', 'Marrette', 'Minnie'], SIZE = { size: 'Trade size', emt: 'Trade size', rigid: 'Trade size', emtko: 'Trade size', ko: 'Trade size', kohole: 'Trade size', depth: 'Depth', gangs: 'Gangs', rating: 'Rating' };
  const SIZED = /^(trade|pipe|rod|thread|knockout|hub|hole|cable|bolt|wire) size\?$|^size\?$|^how (deep|many gangs|many wires|many ports)\?$|^length\?$|^amps\?$|^kva\?$|^va\?$|^ratio\?$|^gauge\?$/i;
  let id = '', size = '', typed = '', count = 0, group = '';
  document.body.insertAdjacentHTML('afterbegin', A.defs);
  const shot = (p, dots) => `<svg viewBox="0 0 200 150" ${dots ? `role="img" aria-label="Drawing of: ${esc(p.name)}"` : 'aria-hidden="true"'}>${A.draw(p.id, dots ? p.look : [])}</svg>`;
  const card = (p, r, extra = '') => `<button type="button" class="part" data-id="${p.id}" data-size="${esc(r ? r.size : '')}" data-count="${r ? r.count : 0}" aria-pressed="${p.id === id}"><span class="shot">${shot(p)}</span><span><b>${esc(p.name)}</b>${extra}</span></button>`;
  const say = (s, bad) => { $('message').textContent = s; $('message').className = 'hint' + (bad ? ' badText' : ''); };

  function results(rows) {
    if (!rows.length) { $('results').innerHTML = group ? `<div class="strip all">${D.list.filter(p => p.cat === group).map(p => card(p)).join('')}</div>` : ''; return; }
    $('results').innerHTML = rows.map(r => {
      const missed = r.unknown.length ? `Not found: ${r.unknown.join(', ')}. ` : '', note = !r.hits.length ? missed + 'Try another name for it, or look through a group.' : missed + (r.hits.length > 1 ? 'Best match first. Compare the pictures.' : '');
      return (rows.length > 1 ? `<h2>${esc(r.text)}</h2>` : '') + (note ? `<p class="hint">${esc(note)}</p>` : '') + (r.hits.length > 1 || (r.hits.length && rows.length > 1) ? `<div class="strip" role="group" aria-label="Matches for ${esc(r.text)}">${r.hits.map(p => card(p, r)).join('')}</div>` : '');
    }).join('');
  }
  function tiles(p) {
    const rows = size ? D.measures(p, size) : []; $('tiles').innerHTML = [...(count > 1 ? [['How many', count]] : []), ...(typed && !size ? [['They said', typed + (p.sizes.length ? '. Not a usual size here' : '')]] : []), ...rows].map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
    const ask = p.ask.filter(q => !size || !SIZED.test(q)); $('questions').innerHTML = ask.map(q => `<li>${esc(q)}</li>`).join(''); $('askTitle').hidden = !ask.length;
  }
  function show() {
    const p = D.find(id); $('work').hidden = !p; for (const b of document.querySelectorAll('#results .part')) b.setAttribute('aria-pressed', String(b.dataset.id === id)); if (!p) return;
    $('answer').innerHTML = `<strong>${esc(p.name)}</strong><span>${esc(p.use)}</span>` + (p.aka.length ? `<span><b>Also called:</b> ${esc(p.aka.join(', '))}</span>` : '');
    $('picture').innerHTML = shot(p, true); $('look').innerHTML = p.look.map(([, , t], i) => `<li><i aria-hidden="true">${i + 1}</i><span>${esc(t)}</span></li>`).join('');
    $('sizeField').hidden = !p.sizes.length; const what = SIZE[p.measure] || 'Size', by = SIZE[p.measure] || !p.measure ? '' : ` (${p.measure})`; $('sizeName').textContent = what + by;
    $('size').innerHTML = `<option value="">Not said yet. Ask</option>` + p.sizes.map(s => `<option${s === size ? ' selected' : ''}>${esc(s)}</option>`).join('');
    $('mixBox').hidden = !p.not.length; $('mix').innerHTML = p.not.map(([k, how]) => card(D.find(k), null, `<small>${esc(how)}</small>`)).join('');
    $('tool').hidden = !p.link; if (p.link) { $('tool').href = p.link[0]; $('tool').textContent = p.link[1] + ' →'; } tiles(p); say('');
  }
  function choose(next, asked, amount) { const p = D.find(next); id = p ? next : ''; typed = p && asked ? asked : ''; size = typed ? D.fits(p, typed) : ''; count = Number(amount) || 0; show(); }
  function run() {
    const text = $('q').value, rows = D.search(text), first = rows.find(r => r.hits.length); $('try').hidden = $('groupField').hidden = !!text.trim(); $('scan').hidden = !SCAN || !!text.trim(); if (text.trim()) { group = ''; $('group').value = ''; }
    results(rows); if (first) choose(first.hits[0].id, first.size, first.count); else choose(''); remember();
    for (const b of document.querySelectorAll('#results .part')) b.setAttribute('aria-pressed', String(b.dataset.id === id));
  }
  // The address keeps what was typed, so Back returns to it. Nothing is stored.
  function remember() { try { const q = $('q').value.trim(); history.replaceState(null, '', location.pathname + location.search + (q ? '#q=' + encodeURIComponent(q) : '')); } catch (e) { /* some app pages do not allow it */ } }
  const jump = () => { const r = $('result').getBoundingClientRect(); if (r.top < 0 || r.top > innerHeight * .45) $('result').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };

  $('group').innerHTML = '<option value="">Choose a group</option>' + Object.entries(D.CATS).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('');
  $('try').innerHTML = TRY.map(t => `<button type="button">${esc(t)}</button>`).join('');
  $('q').addEventListener('input', run); $('form').addEventListener('submit', e => { e.preventDefault(); $('q').blur(); if (id) jump(); });
  $('try').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { $('q').value = b.textContent; run(); } });
  $('clear').addEventListener('click', () => { $('q').value = ''; group = ''; $('group').value = ''; run(); $('q').focus(); });
  $('group').addEventListener('change', () => { group = $('group').value; $('q').value = ''; $('try').hidden = !!group; choose(''); results([]); remember(); });
  $('results').addEventListener('click', e => { const b = e.target.closest('.part'); if (b) { choose(b.dataset.id, b.dataset.size, b.dataset.count); jump(); } });
  $('mix').addEventListener('click', e => { const b = e.target.closest('.part'); if (b) { const keep = size || typed, many = count; choose(b.dataset.id, keep, many); jump(); } });
  $('size').addEventListener('change', () => { size = $('size').value; tiles(D.find(id)); });
  $('copy').addEventListener('click', async () => {
    const p = D.find(id); if (!p) return; const text = (count > 1 ? count + ' x ' : '') + (size ? size + ' ' : '') + p.name + (p.sizes.length && !size ? typed ? ' (' + typed + ')' : ' (size?)' : '');
    try { await navigator.clipboard.writeText(text); say('Copied: ' + text); } catch (e) { say('Copy this: ' + text); }
  });
  const start = () => { const m = /[#&]q=([^&]*)/.exec(location.hash); let q = ''; try { q = m ? decodeURIComponent(m[1]) : ''; } catch (e) { /* a damaged link starts empty */ } $('q').value = q.slice(0, 400); run(); };
  addEventListener('hashchange', start); start();
})();
