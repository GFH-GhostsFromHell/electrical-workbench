'use strict';
// The pages the server builds or guards (sign-in, dashboard, account centres, Engineering Power, conduit route planner, field operations)
// must be readable, labelled and no wider than the screen in every theme, for each kind of account. Companion to test-accessibility-browser.cjs, which covers the worksheets.
// Accounts and records here are invented and no server is contacted. Needs PLAYWRIGHT_MODULE, CHROME_BIN and AXE_MODULE, as that script does.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const repo = path.join(__dirname, '..'), resources = path.join(repo, 'portal/src/main/resources'), java = name => fs.readFileSync(path.join(repo, 'portal/src/main/java/com/example/remoteportal/web', name + '.java'), 'utf8');
const axe = fs.readFileSync(require.resolve(process.env.AXE_MODULE || 'axe-core/axe.min.js'), 'utf8'), file = name => fs.readFileSync(path.join(resources, name), 'utf8');
// Text the controllers add to a page is read from the controllers, so the page checked is the page served.
const block = (source, after) => { const at = source.indexOf(after); assert.ok(at >= 0, after + ' not found'); const from = source.indexOf('"""', at) + 4; return source.slice(from, source.indexOf('"""', from)).replace(/\\\\/g, '\\'); };
const line = (source, name) => JSON.parse(source.match(new RegExp(name + '=("(?:[^"\\\\]|\\\\.)*");'))[1]);
const portal = java('PortalPageController'), engineering = java('EngineeringPowerPageController'), login = java('LoginPageController');
const swap = (html, from, to) => { assert.ok(html.includes(from), 'the page no longer holds the text the server replaces'); return html.replace(from, () => to); };
const pages = {
  '/index.html': () => swap(file('static/index.html'), '</form>', '</form>\n' + block(login, 'ACCOUNT_LINKS =')),
  '/portal.html': () => swap(swap(file('static/portal.html'), line(portal, 'TIERS_BLOCK'), block(portal, 'BILLING_TIERS=')), '</body>', block(portal, 'BILLING_SCRIPT=') + block(portal, 'MANAGEMENT_SCRIPTS=') + '</body>'),
  '/engineering-power.html': who => who === 'free' ? block(engineering, 'String lockedPage()') : swap(file('engineering/engineering-power.html'), '</body>', block(engineering, 'String symmetricalReferencePatch()') + '</body>')
};
for (const name of ['installation-route', 'field-operations', 'enterprise-system-designer', 'enterprise-field-demo', 'field-offline-editor']) pages[`/${name}.html`] = () => file(`enterprise/${name}.html`);
const user = (username, subscriptionTier, more) => ({ username, displayName: username[0].toUpperCase() + username.slice(1), email: username + '@example.test', subscriptionTier, enabled: true, authProvider: 'LOCAL', roleLabel: 'Apprentice', ...more });
const accounts = { free: user('sam', 'TIER_1'), owner: user('riley', 'TIER_4'), admin: user('admin', 'ADMIN') }, crew = [user('jo', 'TIER_2'), user('lee', 'TIER_1', { enabled: false, email: '' })];
const task = { id: 'one', project_name: 'North plant', title: 'Survey panel', equipment_tag: 'P1', assigned_to: 'jo', state: 'ASSIGNED', priority: 'NORMAL', revision: 1, instructions: 'Invented record', due_date: '', review_note: '', submission: '{}', task_type: 'GENERAL' };
const answers = {
  '/api/public/auth-options': () => ({ google: true }), '/api/public/client-health': () => ({ apiVersion: 1 }),
  '/api/profile': who => accounts[who], '/api/client/bootstrap': () => ({ features: { ENGINEERING_POWER_SYSTEMS: true, PDF_EXPORT: false } }),
  '/api/profile/billing-options': who => ({ currentTier: accounts[who].subscriptionTier, hasSubscription: false, billingPortalAvailable: true, tiers: [{ id: 'TIER_2', checkoutConfigured: true }, { id: 'TIER_3', checkoutConfigured: false }] }),
  '/api/admin/users': who => who === 'admin' ? [...crew, accounts.owner] : null, '/api/admin/account-deletion-requests': who => who === 'admin' ? [{ username: 'pat', requested_at: '2026-12-01' }] : null,
  '/api/enterprise': who => who === 'owner' ? { businessName: 'Example Electric', ownerUsername: 'riley', seatCount: 2, tier1Count: 1, tier2Count: 1, tier3Count: 0, members: crew, invitations: [{ id: 'i1', username: 'sam', subscriptionTier: 'TIER_2', roleLabel: 'Apprentice', state: 'PENDING', expiresAt: '2027-01-10T00:00:00Z' }, { id: 'i2', username: 'pat', subscriptionTier: 'TIER_1', roleLabel: '', state: 'DECLINED', expiresAt: '2027-01-20T00:00:00Z' }, { id: 'i4', username: 'kim', subscriptionTier: 'TIER_1', roleLabel: '', state: 'LEFT', changedAt: '2026-12-20T00:00:00Z', expiresAt: '2027-01-19T00:00:00Z' }] } : null,
  '/api/enterprise/access': who => ({ fieldOperations: who === 'owner', systemDesigner: who === 'owner', recordsDeletedOn: who === 'free' ? '2027-06-27' : null }),
  '/api/enterprise/invitations': who => who === 'free' ? [{ id: 'i3', ownerUsername: 'morgan', businessName: 'Second Electric', assignedTier: 'TIER_2', roleLabel: 'Apprentice', expiresAt: '2027-01-10T00:00:00Z' }] : [],
  '/api/enterprise/membership': who => who === 'free' ? { managed: true, businessName: 'Example Electric', ownerUsername: 'riley', assignedTier: 'TIER_1', roleLabel: 'Apprentice' } : { managed: false },
  '/api/enterprise/field/context': () => ({ username: 'riley', manager: true, ownerAccount: true, managedProjects: ['North plant'], workers: ['jo'], templates: { GENERAL: ['completionNotes', 'evidence'], MOTOR: ['hp', 'voltageV', 'flaA', 'phase', 'serviceFactor', 'evidence'] } }),
  '/api/enterprise/field/tasks': () => [task, { ...task, id: 'two', title: 'Survey motor', equipment_tag: 'M1', task_type: 'MOTOR', state: 'SUBMITTED' }], '/api/enterprise/field/csrf': () => ({ header: 'X-CSRF-TOKEN', token: 'invented' }),
  '/api/enterprise/field/activity': () => [{ task_id: 'one', actor: 'riley', kind: 'CREATE', occurred_at: '2026-11-29T00:00:00Z', title: task.title, project_name: task.project_name, equipment_tag: 'P1' }], '/api/enterprise/field/project-access': () => [{ project_name: 'North plant', member_name: 'jo' }]
};
// Two invented routes for the planner's own hallway example, in the shape RevitRouteDraftPlanner answers with.
const routes = { bankWidthM: 0.05, notice: 'Concept only.', rejectedCandidates: [], options: ['Fewest corners', 'Shortest centreline'].map((preference, i) => { const amount = { totalCentrelineM: 18.7 + i, straightStockPieces: 8, straightCouplings: 5, individualSupportClamps: 16 };
  return { preference, pipes: [{ number: 1, label: 'Example', outsideDiameterM: 0.0234, points: [{ x: 2.5, y: 1 }, { x: 2.5, y: 5 }, { x: 13, y: 5 }] }], takeoff: { ...amount, bySize: [{ ...amount, conduitCount: 1, input: { label: 'Example' } }] } }; }) };
// What a click-through does not reach, or axe-core cannot judge.
const extras = {
  '/index.html': async p => {
    assert.ok(await p.evaluate(() => { const lum = c => { const [r, g, b] = c.match(/\d+/g).map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; const s = document.createElement('span'); s.className = 'bad'; document.getElementById('cloud').append(s); const l = lum(getComputedStyle(s).color), b = lum(getComputedStyle(document.body).backgroundColor); s.remove(); return (Math.max(l, b) + 0.05) / (Math.min(l, b) + 0.05) >= 4.5; }), 'the offline notice can be read on its page');
    if (width <= 600) assert.ok(await p.evaluate(() => { const t = document.getElementById('ewb-theme-host').getBoundingClientRect(), b = document.querySelector('.shell').getBoundingClientRect(); return t.top >= b.bottom; }), 'the Theme button does not cover the form');
  },
  '/installation-route.html': async (p, scan) => { await p.click('[data-tab=measure]'); await p.click('[data-measure-stage=room]'); await p.click('#sample'); await p.click('[data-tab=route]'); await p.check('#confirmed'); await p.click('#calculate'); await p.locator('#result').waitFor({ state: 'visible' }); await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; })); assert.equal(await p.locator('#comparisonRows li').count(), 2); await scan('with a route'); },
  '/portal.html': async p => {
    await p.click('.nav [data-view=profile]'); assert.deepEqual(await p.locator('.nav [aria-current=page] .label').allTextContents(), ['Profile & Settings'], 'the open view is announced in the menu');
    await p.locator('#avatarFile').focus(); assert.equal(await p.evaluate(() => document.activeElement.id), 'avatarFile', 'the picture button can be reached with a keyboard');
    assert.equal(await p.locator('.avatar-edit').evaluate(e => getComputedStyle(e).color), 'rgb(255, 255, 255)', 'the pencil on the picture button is visible');
  },
  '/engineering-power.html': async p => { if (await p.locator('#mainTabs').count()) { await p.click('#mainTabs [data-pane="0"]'); await p.getByText('Sbase (MVA)', { exact: true }).first().click(); assert.equal(await p.evaluate(() => document.activeElement.id), 'puS', 'pressing the words selects the field'); } }
};
const visits = [['free', '/index.html?error&googleError'], ['free', '/portal.html'], ['owner', '/portal.html'], ['admin', '/portal.html'], ['owner', '/account-management.html?scope=enterprise'], ['admin', '/account-management.html?scope=admin'],
  ['free', '/engineering-power.html'], ['owner', '/engineering-power.html'], ['owner', '/installation-route.html'], ['owner', '/field-operations.html'], ['owner', '/enterprise-system-designer.html'], ['owner', '/enterprise-field-demo.html'], ['owner', '/field-offline-editor.html']]
  .filter(v => !process.env.ONLY || process.env.ONLY.split(',').some(x => v[1].includes(x)));
const themes = (process.env.THEMES || 'daylight,midnight,workshop,contrast').split(','), width = Number(process.env.WIDTH || 390);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
// Everything that only changes what is on screen, then the buttons that work something out.
const steps = '.nav button,[role=tab],.tabs button,.measure-stages button,.drawing-stages button,#sample,#markers button,#newAccount,#roster button,#userList button.secondary';
const works = /^(calculate|solve|convert|reflect|compute|add |load|run|check|generate|show|review)/i;
const check = () => axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }).then(r => r.violations.flatMap(v => v.nodes.map(n => {
  const c = n.any.find(x => x.id === 'color-contrast')?.data; return [v.id, n.target.join(' '), c ? `${c.contrastRatio} (${c.fgColor} on ${c.bgColor})` : ''];
})));
(async () => {
  let who = 'free';
  const server = http.createServer((q, r) => {
    const name = q.url.split('?')[0], send = (code, type, body) => { r.writeHead(code, { 'content-type': type }); r.end(body); };
    if (name.startsWith('/api/')) { if (q.method === 'POST' && name.endsWith('/revit-draft')) return send(200, 'application/json', JSON.stringify(routes)); const value = q.method === 'GET' ? answers[name]?.(who) : null; return send(value ? 200 : 403, 'application/json', JSON.stringify(value || {})); }
    if (pages[name]) return send(200, 'text/html; charset=utf-8', pages[name](who));
    const f = path.join(resources, 'static', path.basename(name)); return fs.existsSync(f) && fs.statSync(f).isFile() ? send(200, types[path.extname(f)] || 'text/plain', fs.readFileSync(f)) : send(404, 'text/plain', '');
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done)); const base = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
  const found = new Map(), errors = []; let states = 0;
  try {
    for (const [account, address] of visits) for (const theme of themes) {
      who = account; const c = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: /midnight|contrast/.test(theme) ? 'dark' : 'light', reducedMotion: 'reduce', serviceWorkers: 'block' });
      await c.addInitScript(t => localStorage.setItem('ewb.theme.v1', t), theme);
      const p = await c.newPage(); let settled = false; p.on('dialog', d => d.dismiss()); p.on('pageerror', e => errors.push(`${account} ${address}: ${e.message}`));
      await c.route('**/*', r => !r.request().url().startsWith(base) || (settled && r.request().isNavigationRequest()) ? r.fulfill({ status: 204 }) : r.continue());
      await p.goto(base + address, { waitUntil: 'networkidle' }); await p.waitForTimeout(80); settled = true;
      assert.equal(new URL(p.url()).pathname, address.split('?')[0], 'the page sent the visitor away');
      await p.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' }); await p.evaluate(axe);
      const scan = async state => { states++; const over = await p.evaluate(() => { const w = innerWidth; if (document.documentElement.scrollWidth <= w) return ''; return [...document.body.querySelectorAll('*')].filter(e => e.checkVisibility() && e.getBoundingClientRect().right > w + 1 && !(function inside(a) { return a && a !== document.body && (getComputedStyle(a).overflowX !== 'visible' || inside(a.parentElement)); })(e.parentElement)).slice(0, 4).map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && !e.closest('svg') ? '.' + e.className : '')).join(', ') || 'page'; });
        if (over) { const key = `${account} ${address} wider than the screen`; if (!found.has(key)) found.set(key, {}); found.get(key)[theme] ??= `${over} ${state}`; } for (const [rule, where, detail] of await p.evaluate(check)) { const key = `${account} ${address} ${rule} ${where}`; if (!found.has(key)) found.set(key, {}); found.get(key)[theme] ??= `${detail}${state ? ' ' + state : ''}`; } };
      const reveal = () => p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
      const work = () => p.evaluate(w => [...document.querySelectorAll('button')].filter(b => b.checkVisibility() && !b.disabled && new RegExp(w, 'i').test(b.textContent.trim()) && !/^add to|^load hallway/i.test(b.textContent.trim())).slice(0, 12).forEach(b => b.click()), works.source);
      // A page that ignored the chosen theme would still pass the contrast check. The account centre has its own background; the offline editor is a separate file with no shared styles.
      const themed = /engineering-power|system-designer|field-operations|field-demo/.test(address);
      if (themed) assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), { daylight: 'rgb(242, 246, 251)', midnight: 'rgb(10, 22, 37)', workshop: 'rgb(248, 240, 230)', contrast: 'rgb(0, 0, 0)' }[theme], `${account} ${address} does not follow the ${theme} theme`);
      await scan(''); await reveal(); await work(); await p.waitForTimeout(80); await scan('after calculating');
      const count = Math.min(24, await p.evaluate(q => document.querySelectorAll(q).length, steps));
      for (let i = 0; i < count; i++) {
        const label = await p.evaluate(([q, n]) => { const b = document.querySelectorAll(q)[n]; if (!b?.checkVisibility() || b.disabled) return ''; b.click(); return b.textContent.trim() || 'button'; }, [steps, i]);
        if (!label) continue; await p.waitForTimeout(60); await reveal(); await work(); await p.waitForTimeout(40); await scan(`on "${label}"`);
      }
      await extras[address.split('?')[0]]?.(p, scan);
      if (themed) { await p.emulateMedia({ media: 'print' }); await scan('on paper'); await p.emulateMedia({ media: null }); }
      if (process.env.SHOTS && themes.indexOf(theme) < 2) await p.screenshot({ path: path.join(process.env.SHOTS, `${account}${path.basename(address.split('?')[0], '.html')}-${theme}-${width}.png`), fullPage: true });
      await c.close();
    }
    const problems = [...found].map(([where, by]) => where + ' — ' + Object.entries(by).map(([t, d]) => (t + ' ' + d).trim()).join('; '));
    if (problems.length) console.error(problems.join('\n'));
    assert.deepEqual([...new Set(errors)], [], 'a page reported a script error'); assert.equal(problems.length, 0, `${problems.length} accessibility problems`); assert.ok(states > 0, 'no page was opened');
    console.log(`Signed-in accessibility passed: ${visits.length} page and account pairs in ${themes.length} themes, ${states} page states, ${width} px wide.`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
