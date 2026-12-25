'use strict';
// Measures how many symbols are found on made-up plans: clean, as a small screenshot, and with blur, slant, shadow and noise. Needs Playwright.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), path = require('node:path'), F = require('./plan-fixtures.cjs');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); p.on('console', m => console.log(m.text())); await p.setContent('<canvas id=c></canvas>'); await p.addScriptTag({ path: path.resolve(__dirname, '../portal/src/main/resources/static/plan-takeoff-engine.js') });
  const modes = [['clean', {}], ['screenshot 70%', { scale: .7 }], ['photo', { photo: 1 }]]; const only=process.argv[2];
  for (const [name, o] of modes) { if(only&&!name.startsWith(only))continue; for (const seed of (name==="clean"?[1,2,3,4,5,6]:[1,2,5])) {
    const pl = F.plan({ seed });
    const r = await p.evaluate(async ({ pl, o }) => {
      const E = EWBPlan, img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pl.svg); await img.decode(); const k = o.scale || 1, W = Math.round(pl.W * k), H = Math.round(pl.H * k), c = document.getElementById('c'); c.width = W; c.height = H; const x = c.getContext('2d'); 
      if (o.photo) { x.filter = 'blur(0.9px)'; x.setTransform(.9994, .012, -.012, .9994, 14, 0); } x.drawImage(img, 0, 0, W, H); x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'none';
      if (o.photo) { x.globalCompositeOperation = 'multiply'; const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#f4efe4'); g.addColorStop(.5, '#b9b2a4'); g.addColorStop(1, '#77716a'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; const d = x.getImageData(0, 0, W, H); let s = 9; for (let i = 0; i < d.data.length; i += 4) { s = (s * 1103515245 + 12345) & 0x7fffffff; const n = (s >> 16) % 17 - 8; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0); }
      const d = x.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H); let t = performance.now(); E.gray(d, W, H, g, W); const pg = E.page(g, W, H); const t1 = performance.now() - t; t = performance.now();
      const map = (X, Y) => o.photo ? [.9994 * X - .012 * Y + 14, .012 * X + .9994 * Y] : [X * k, Y * k], a = map(pl.area.x, pl.area.y), rows = E.legendRows(pg, { x: a[0] + 6, y: a[1] + 40 * k, w: pl.area.w * k - 12, h: pl.area.h * k - 46 * k }), lists = [];
      for (const q of pl.legend) { const [qx, qy] = map(q.x, q.y), row = rows.find(r => Math.abs(r.y + r.h / 2 - qy) < 18 * k); if (!row) { lists.push({ type: q.type, found: [], ink: 0, none: 1 }); continue; } const s = E.shape(pg, row); if (!s) { continue; } lists.push({ type: q.type, ink: s.n, found: await E.find(pg, s, { skip: [{ x: a[0] - 20, y: a[1] - 20, w: pl.area.w * k + 60, h: pl.area.h * k + 60 }], ...(E.openShape(s)?{turns:[0],lettering:true}:{}) }) }); }
      const got = E.settle(lists), un = (X, Y) => o.photo ? [((X - 14) + .012 * Y) , (Y - .012 * (X-14))] : [X / k, Y / k];
      return { kind: pg.kind, t1: t1 | 0, t2: (performance.now() - t) | 0, rows: rows.length, none: lists.filter(l => l.none).map(l => l.type), got: got.map(b => { const [cx, cy] = un(b.x + b.w / 2, b.y + b.h / 2); return { ...b, x: cx, y: cy, w: 0, h: 0 }; }) };
    }, { pl, o });
    const s = F.score(pl.truth, r.got), sure = r.got.filter(g => g.sure), bad = [...s.extras, ...r.got.filter(g => g.was)];
    console.log(name, seed, r.kind, `ink ${r.t1}ms find ${r.t2}ms legend ${r.rows}/11`, `total ${s.total} right ${s.right} wrongkind ${s.wrongKind} extra ${s.extra} missed ${s.missed}`, 'sure', sure.length, 'sure&wrong', bad.filter(b => b.sure).length, 'missed:', count(s.left.map(t => t.type+t.turn)), 'extra:', count(s.extras.map(t => t.type + (t.sure?'!':'')+t.score.toFixed(2))), 'conf:', count(r.got.filter(g => g.was).map(g => g.was + '>' + g.type)), r.none.length ? 'norow ' + r.none : '');
  } }
  await b.close();
})();
const count = a => JSON.stringify(a.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {}));
