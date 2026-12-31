/* Lighting Control Panels in a real browser: the tool page, the one-line drawing, every system, phone widths and themes. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), dir = path.join(__dirname, '../portal/src/main/resources/static'), out = process.argv[2], types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, r) => { const f = path.join(dir, q.url.split('?')[0]); if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(d => server.listen(0, '127.0.0.1', d)); const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), problems = [];
  const open = async (page, width = 390, theme) => { const c = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' }); c.setDefaultTimeout(10000); if (theme) await c.addInitScript(t => localStorage.setItem('ewb-theme', t), theme); const p = await c.newPage(); p.on('pageerror', e => problems.push(e.message)); await p.goto(base + page); return p; };
  const shot = (p, n, full = true) => out ? p.screenshot({ path: path.join(out, n + '.png'), fullPage: full }) : null;
  try {
    // Fixed LED branch layout: real page, all themes and mobile widths.
    for (const width of [320, 360, 390, 430, 844, 1280]) for (const theme of ['daylight','midnight','workshop','contrast']) {
      const p = await open('lighting-control.html#branch', width, theme);
      await p.waitForSelector('#branch-design:not([hidden])');
      assert.match(await p.locator('#lb-answer').innerText(), /Fits one breaker/);
      assert.match(await p.locator('#lb-tiles').innerText(), /7.44 A/);
      assert.equal(await p.locator('#lb-picture circle').count(),24);
      await p.selectOption('#lb-voltage','120'); assert.match(await p.locator('#lb-answer').innerText(), /Exceeds/);
      await p.selectOption('#lb-mode','auto'); assert.equal(await p.locator('#lb-schedule tbody tr').count(),2);
      await p.selectOption('#lb-mode','rows'); assert.equal(await p.locator('#lb-schedule tbody tr').count(),3);
      await p.click('#branch-design details summary'); await p.selectOption('#lb-mount','yoke');
      assert.match(await p.locator('#lb-mount-note').innerText(), /yoke/);
      await p.click('#ft'); assert.match(await p.locator('#lb-spacing').innerText(), /ft/); await p.click('#m');
      await p.selectOption('#lb-fixture','manual'); await p.fill('#lb-amps','1');
      assert.match(await p.locator('#lb-answer').innerText(), /Entered label current/);
      await p.selectOption('#lb-voltage','347'); assert.equal(await p.inputValue('#lb-amps'),'');
      assert.match(await p.locator('#lb-answer').innerText(), /Estimated/);
      await p.fill('#lb-rows',''); assert.match(await p.locator('#lb-answer').innerText(), /Check inputs/);
      assert.equal(await p.locator('#lb-picture svg').count(),0);
      await p.fill('#lb-rows','3'); await p.selectOption('#lb-fixture','rab');
      assert.ok(await p.evaluate(w=>document.documentElement.scrollWidth<=w,width), 'branch layout overflows at '+width+' '+theme);
      if(width===390 && theme==='daylight') await shot(p,'lighting-branch-layout');
      await p.click('#lb-office');
      assert.match(await p.locator('#lb-answer').innerText(), /1 planned circuit.*4 junction boxes/s);
      assert.equal(await p.locator('#lb-picture [data-jb]').count(),4);
      assert.equal(await p.locator('#lb-picture [data-fixture]').count(),24);
      assert.match(await p.locator('#lb-route').innerText(), /17.5 m/);
      assert.match(await p.locator('#lb-route').innerText(), /40 m/);
      await p.fill('#lb-boxLimit','2'); assert.match(await p.locator('#lb-answer').innerText(),/2 planned circuits/);
      await p.selectOption('#lb-wiring','home'); assert.match(await p.locator('#lb-route').innerText(), /72 m/);
      await p.click('#ft'); assert.match(await p.locator('#lb-route').innerText(), /ft/); await p.click('#m');
      assert.ok(await p.evaluate(w=>document.documentElement.scrollWidth<=w,width), 'office layout overflows at '+width+' '+theme);
      if(width===390 && theme==='daylight') await shot(p,'lighting-office-layout');
      await p.selectOption('#lb-control','douglas2');
      await p.selectOption('#lb-zone','box');
      await p.selectOption('#lb-control-supply','208Y');
      assert.ok(await p.locator('#lb-control-open').isHidden());
      await p.selectOption('#lb-control-supply','600Y');
      assert.match(await p.locator('#lb-control-result').innerText(), /2 proposed breakers · 4 proposed control zones/);
      assert.ok(await p.locator('#lb-control-open').isVisible());
      assert.ok(await p.evaluate(w=>document.documentElement.scrollWidth<=w,width), 'control layout overflows at '+width+' '+theme);
      if(width===390 && theme==='daylight') {
        await shot(p,'lighting-controls-layout');
        p.once('dialog', d=>d.dismiss());
        await p.click('#lb-control-open');
        assert.ok(await p.locator('#branch-design').isVisible());
        p.once('dialog', d=>d.accept());
        await p.click('#lb-control-open');
        assert.ok(await p.locator('#panel-design').isVisible());
        assert.match(await p.locator('#panel-design #panel').innerText(), /editable planning copy/);
        assert.equal(await p.locator('#panel-design #panel .lc-board button:not(.is-spare)').count(),4);
        await p.click('[data-view=branch]');
        assert.equal(await p.inputValue('#lb-boxLimit'),'2');
      }
      await p.selectOption('#lb-control','0-10');
      assert.ok(await p.locator('#lb-control-open').isHidden());

      await p.fill('#lb-sideLimit',''); assert.match(await p.locator('#lb-answer').innerText(),/Check inputs/); assert.equal(await p.locator('#lb-picture svg').count(),0); assert.equal(await p.locator('#lb-route').innerText(),'');
      await p.click('#lb-office');
      await p.selectOption('#lb-mode','rows'); await p.fill('#lb-rows','3');

      await p.click('[data-view=practice]'); await p.waitForSelector('#wiring-practice:not([hidden])');
      await p.click('[data-view=design]'); await p.waitForSelector('#panel-design:not([hidden])');
      await p.click('[data-view=branch]'); assert.equal(await p.inputValue('#lb-rows'),'3');
      await p.context().close();
    }
    // A reviewed count is only used on acceptance; real ratings/dimensions are
    // required, and the panel import writes logical branches without wire lengths.
    {
      const p = await open('lighting-control.html#branch',390);
      await p.evaluate(()=>sessionStorage.setItem('ewb.planTakeoff.lighting.v1',JSON.stringify({lightingCountVersion:1,made:Date.now(),page:1,fixtureType:'Office LED',count:24,grid:{rows:6,columns:4}})));
      await p.reload();
      await p.waitForSelector('#lb-plan-import:not([hidden])');
      assert.equal(await p.inputValue('#lb-rows'),'3');
      await p.click('#lb-import-accept');
      assert.equal(await p.inputValue('#lb-rows'),'6');
      assert.equal(await p.inputValue('#lb-length'),'');
      assert.equal(await p.inputValue('#lb-voltage'),'');
      assert.match(await p.locator('#lb-answer').innerText(),/Check inputs/);
      await p.selectOption('#lb-voltage','347'); await p.selectOption('#lb-breaker','20');
      await p.fill('#lb-watts','40'); await p.fill('#lb-pf','.95');
      await p.fill('#lb-length','20'); await p.fill('#lb-width','12');
      assert.equal(await p.locator('#lb-picture [data-fixture]').count(),24);
      await p.fill('#lb-columns','5'); assert.match(await p.locator('#lb-warnings').innerText(),/24 checked/);
      assert.equal(await p.locator('#lb-panel').isVisible(),false);
      await p.fill('#lb-columns','4'); await p.fill('#lb-boxLimit','2');
      p.once('dialog',d=>d.accept());
      await p.click('#lb-panel');
      await p.waitForSelector('[data-light-fresh]');
      await p.click('[data-light-fresh]');
      await p.waitForFunction(()=>window.__ewbOneLine?.drawing.items.some(i=>i.type==='panel'&&i.points?.length===28));
      const panel = await p.evaluate(()=>window.__ewbOneLine.drawing.items.find(i=>i.type==='panel'));
      assert.equal(panel.circuits.length,2);
      assert.equal(panel.points.filter(q=>q.type==='light').length,24);
      assert.ok(panel.points.every(q=>q.lenM===null));
      await p.context().close();
    }
    assert.deepEqual(problems, []);
    if (process.env.BRANCH_ONLY === '1') { console.log('Lighting branch designer passed: layout, loading, validation, units, view switching, themes and widths.'); return; }
    const systems = ['douglas2', 'douglasKO', 'ge3', 'lutronXP', 'lutronGP', 'lutronLP', 'homeworks', 'driver', 'contactor', 'wattstopper', 'greenmax', 'nlight', 'other'];
    for (const width of [320, 360, 390, 430, 844, 1280]) for (const theme of ['daylight', 'midnight', 'workshop', 'contrast']) {
      const p = await open('lighting-control.html', width, theme); await p.waitForSelector('.lc-board');
      for (const system of width === 320 || width === 1280 ? systems : ['douglas2', 'ge3', 'driver']) {
        await p.focus('[data-k=system]'); await p.selectOption('[data-k=system]', system); assert.equal(await p.evaluate(() => document.activeElement.dataset.k), 'system', 'focus kept');
        for (const tab of ['relays', 'switches', 'wiring']) {
          await p.click(`[data-tab=${tab}]`); const where = `${system} ${tab} ${width} ${theme}`;
          assert.ok(await p.evaluate(w => document.documentElement.scrollWidth <= w, width), where + ' scrolls sideways');
          assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.lc button,.lc input:not([type=checkbox]),.lc select')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.outerHTML.slice(0, 80))), [], where + ' small target');
          assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.lc-picture svg text')].filter(t => { const b = t.ownerSVGElement.viewBox.baseVal, x = t.getBBox(); return x.x < 0 || x.x + x.width > b.width || x.y < 0 || x.y + x.height > b.height; }).map(t => t.textContent)), [], where + ' text cut off');
          if (width === 390 && (theme === 'daylight' || theme === 'midnight')) await shot(p, `lighting-${system}-${tab}-${theme}`);
          if (width === 1280 && theme === 'daylight') await shot(p, `lighting-wide-${system}-${tab}`);
        }
      }
      await p.context().close();
    }
    // Wide lettering and long names, whatever fonts this computer has: nothing in a drawing is cut off.
    { const p = await open('lighting-control.html', 390); await p.evaluate(() => { const s = document.createElement('style'); s.textContent = '.lc svg text{letter-spacing:.09em}'; document.head.append(s); });
      await p.click('[data-r="1"]'); await p.fill('[data-k="r.0.circuit"]', '888'); await p.click('[data-tab=switches]'); await p.fill('[data-k="s.0.name"]', 'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW'); await p.click('[data-tab=wiring]');
      for (const system of systems) { await p.selectOption('[data-k=system]', system); for (const press of ['on', 'off']) { await p.click(`[data-do=${press}]`); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.lc-picture svg text')].filter(t => { const b = t.ownerSVGElement.viewBox.baseVal, x = t.getBBox(); return x.x < 0 || x.x + x.width > b.width; }).map(t => t.textContent)), [], system + ' cut off with wide lettering'); } } await p.context().close(); }
    // Two-pole lights show their second line.
    { const p = await open('lighting-control.html'); await p.click('[data-r="1"]'); await p.selectOption('[data-k="r.0.poles"]', '2'); assert.match(await p.locator('.lc-answer').innerText(), /A/); await p.click('[data-tab=wiring]'); assert.match(await p.locator('.lc-picture svg').first().textContent(), /L2/); assert.match(await p.locator('.lc-picture .lc-note').innerText(), /two-pole load/); await p.context().close(); }
    // Pressing a switch, a wrong entry, saving and opening again.
    const p = await open('lighting-control.html'), text = s => p.locator(s).innerText(); assert.match(await text('.lc-answer'), /12 A[^]*busiest phase/);
    await p.click('[data-tab=switches]'); await p.click('[data-do=on]'); assert.equal(await p.locator('.lc-board .is-on').count(), 2); assert.match(await text('[data-now]'), /1, 2\. 1\.44 kVA/); await p.click('[data-tab=wiring]'); assert.equal(await p.locator('.lc-picture circle.lit').count(), 2); await p.click('[data-do=off]'); assert.equal(await p.locator('.lc-picture circle.lit').count(), 0);
    await p.click('[data-tab=relays]'); await p.click('[data-r="1"]'); await p.fill('[data-k="r.0.va"]', '1o0'); assert.match(await text('.lc-answer'), /Enter one number/); assert.ok(await p.locator('#save').isDisabled()); await p.fill('[data-k="r.0.va"]', '2,400'); assert.match(await p.locator('.lc-list').first().innerText(), /Relay 1 switches 20 A\. Its limit is 16 A/);
    await p.fill('[data-k="r.0.va"]', '600'); await p.fill('#name', 'LCP-A'); await p.click('#save'); assert.match(await text('#designs'), /LCP-A/); await p.click('#reset'); assert.match(await text('.lc-answer'), /No lights entered/); await p.click('#designs summary'); await p.click('[data-open]'); assert.equal(await p.inputValue('[data-k="r.0.va"]'), '600');
    await p.click('[data-tab=switches]'); await p.click('#ft'); assert.equal(await p.inputValue('[data-k="s.0.lenM"]'), '98.43'); await p.click('#m'); assert.equal(await p.inputValue('[data-k="s.0.lenM"]'), '30');
    // Sent to the one-line, fed from its panel, edited there, undone.
    await p.click('#draw'); await p.waitForURL(/one-line/); await p.waitForSelector('#olDialog[open]'); assert.match(await text('#olDialog'), /Add LCP-A/); await p.click('[data-lcp=""]'); assert.match(await p.locator('#olCanvas').textContent(), /LCP-A/); await p.context().close();
    const q = await open('one-line.html', 1280); await q.click('[data-start=blank]'); await q.waitForSelector('#olCanvas [data-id]'); await q.locator('#olf-volts').fill('208'); await q.locator('#olf-volts').blur(); await q.click('#olPalette [data-type=panel]'); await q.click('#olPalette [data-type=lcp]');
    const side = () => q.locator('#olPane').innerText(), until = s => q.waitForFunction(t => document.getElementById('olPane').innerText.includes(t), s); assert.match(await side(), /Lighting control panel/); assert.match(await side(), /no lights entered yet/); assert.match(await side(), /120\/208 V, 3-phase/);
    await q.click('[data-do=lcp]'); await q.waitForSelector('#lcDialog[open]'); await q.fill('#lcDialog [data-k="r.0.va"]', '1200'); await q.fill('#lcDialog [data-k="r.0.name"]', 'Lobby'); if (out) await q.screenshot({ path: path.join(out, 'lighting-one-line-editor.png') }); await q.click('#lcDialog [data-done]');
    await until('10 A'); assert.match(await q.locator('#olCanvas').textContent(), /LCP1/); if (out) await q.screenshot({ path: path.join(out, 'lighting-one-line.png') });
    await q.reload(); assert.match(await q.locator('#olCanvas').textContent(), /LCP1/); const kept = await q.evaluate(() => JSON.stringify(localStorage).includes('Lobby')); assert.ok(kept, 'saved with the drawing');
    await q.locator('#olCanvas [data-id]').last().click(); await q.click('[data-do=lcp]'); await q.fill('#lcDialog [data-k="r.0.va"]', '600'); await q.keyboard.press('Escape'); await until('5 A'); await q.click('#olUndo'); await until('10 A');
    assert.deepEqual(problems, []); console.log('Lighting control panels passed: every system, layout, switches, saving, and the one-line drawing.');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
