'use strict';
/* Account, sign-in, sync, billing-setup and deletion checks at both production addresses, against the packaged server.
 * Disposable accounts, an in-memory mailbox and made-up keys only. Never the live site, a real key or a real customer.
 * Usage: node scripts/test-domain-accounts.cjs <remote-portal.jar>   (needs SPRING_DATASOURCE_* for an empty PostgreSQL) */
const assert = require('node:assert/strict'), http = require('node:http'), net = require('node:net'), { spawn } = require('node:child_process'), { randomBytes, createHmac } = require('node:crypto');
const NEW = 'https://electricalworkbench.ca', OLD = 'https://remote-javafx-portal.onrender.com', PORT = 18082, MAIL = 18025;
const jar = process.argv[2], secret = () => randomBytes(12).toString('hex'), hook = 'whsec_' + secret(), admin = { name: 'domainqa-admin', password: secret() };
const mailbox = [];
const smtp = net.createServer(socket => {
  let data = false, text = '', buffer = ''; socket.on('error', () => {}); socket.write('220 test\r\n');
  socket.on('data', chunk => {
    buffer += chunk;
    for (let end; (end = buffer.indexOf('\r\n')) >= 0;) {
      const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
      if (data) { if (line === '.') { mailbox.push(text); text = ''; data = false; socket.write('250 ok\r\n'); } else text += line + '\n'; }
      else if (/^DATA/i.test(line)) { data = true; socket.write('354 go\r\n'); }
      else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n'); else socket.write('250 ok\r\n');
    }
  });
});
/** One request as Render's proxy passes it on. Redirects are returned, not followed. */
function ask(origin, method, path, { body, form, cookie, basic, headers = {} } = {}) {
  const sent = form ? new URLSearchParams(form).toString() : body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
  return new Promise((ok, no) => {
    const request = http.request({ host: '127.0.0.1', port: PORT, method, path, headers: { Host: new URL(origin).host, 'X-Forwarded-Proto': 'https', 'X-Forwarded-Port': '443', Accept: 'application/json',
      ...(sent === undefined ? {} : { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json', 'Content-Length': Buffer.byteLength(sent) }),
      ...(cookie ? { Cookie: cookie } : {}), ...(basic ? { Authorization: 'Basic ' + Buffer.from(basic.name + ':' + basic.password).toString('base64') } : {}), ...headers } }, reply => {
      let text = ''; reply.setEncoding('utf8'); reply.on('data', c => text += c); reply.on('end', () => { let json; try { json = JSON.parse(text); } catch (e) { /* a page */ } ok({ status: reply.statusCode, headers: reply.headers, text, json, to: reply.headers.location && new URL(reply.headers.location, origin) }); });
    }); request.on('error', no); request.end(sent);
  });
}
const expect = (reply, status, what) => { assert.equal(reply.status, status, what + ': HTTP ' + reply.status + ' ' + reply.text.slice(0, 200)); return reply; };
const code = words => { const message = mailbox.at(-1) || ''; assert.match(message, words); return message.match(/code(?: is)?: (\d{6})/)[1]; };
async function signIn(origin, name, password) {
  const reply = expect(await ask(origin, 'POST', '/login', { form: { username: name, password } }), 302, 'sign-in');
  const cookie = (reply.headers['set-cookie'] || []).find(c => c.startsWith('JSESSIONID=')); return { ok: reply.to.href === origin + '/portal.html', to: reply.to.href, raw: cookie, cookie: cookie?.split(';')[0] };
}
async function account(origin) {
  const user = { name: 'domainqa-' + randomBytes(4).toString('hex'), password: secret() }, email = user.name + '@example.test', other = origin === NEW ? OLD : NEW;
  // Registration and email verification
  const start = { username: user.name, displayName: 'Domain QA', email, password: user.password, requestedTier: 'TIER_1' };
  expect(await ask(origin, 'POST', '/api/public/register/start', { body: start }), 200, 'registration');
  const verify = code(/verification code/); assert.equal((await signIn(origin, user.name, user.password)).ok, false, 'signed in before verifying');
  expect(await ask(origin, 'POST', '/api/public/register/verify', { body: { username: user.name, code: verify === '000000' ? '000001' : '000000' } }), 400, 'wrong code');
  expect(await ask(origin, 'POST', '/api/public/register/verify', { body: { username: user.name, code: verify } }), 200, 'verification');
  // Password sign-in: stays on the address the person used, with a cookie for that address only
  const web = await signIn(origin, user.name, user.password); assert.ok(web.ok, 'sign-in went to ' + web.to); assert.doesNotMatch(web.raw, /domain=/i);
  assert.ok((await signIn(origin, email, user.password)).ok, 'sign-in by email'); assert.equal((await signIn(origin, user.name, 'wrong')).to, origin + '/?error=1');
  assert.equal(expect(await ask(origin, 'GET', '/api/profile', { cookie: web.cookie }), 200, 'profile').json.username, user.name);
  // The phone and Windows apps' sign-in, at both addresses, for the same account
  for (const place of [origin, other]) assert.equal(expect(await ask(place, 'GET', '/api/client/bootstrap', { basic: user }), 200, 'app sign-in').json.user.username, user.name);
  // Username reminder and password recovery
  expect(await ask(origin, 'POST', '/api/public/recovery/username', { body: { email } }), 200, 'username reminder'); assert.ok(mailbox.at(-1).includes(user.name));
  expect(await ask(origin, 'POST', '/api/public/recovery/password/start', { body: { account: email } }), 200, 'reset request');
  const reset = code(/password reset/), before = user.password; user.password = secret();
  expect(await ask(origin, 'POST', '/api/public/recovery/password/complete', { body: { username: user.name, code: reset, newPassword: user.password } }), 200, 'reset');
  assert.equal((await signIn(origin, user.name, before)).ok, false, 'the old password still works'); assert.ok((await signIn(other, user.name, user.password)).ok, 'new password at the other address');
  // A project saved at one address opens at the other, and a stale edit cannot replace it
  const project = { id: 'p1', revision: 0, deleted: false, data: { name: 'Saved at ' + origin } }, save = (place, record) => ask(place, 'POST', '/api/sync/projects/batch', { basic: user, body: { records: [record] } });
  assert.equal(expect(await save(origin, project), 200, 'save').json.accepted.length, 1);
  assert.equal(expect(await ask(other, 'GET', '/api/sync/projects', { basic: user }), 200, 'open').json[0].data.name, project.data.name);
  assert.equal((await save(other, { ...project, data: { name: 'stale' } })).json.conflicts.length, 1);
  // Plans follow the account, not the address
  expect(await ask(origin, 'PUT', '/api/admin/users/' + user.name + '/tier', { basic: admin, body: { subscriptionTier: 'TIER_2' } }), 200, 'set plan');
  for (const place of [origin, other]) assert.equal(expect(await ask(place, 'GET', '/api/profile/billing-options', { basic: user }), 200, 'restore plan').json.currentTier, 'TIER_2');
  // Google Play purchases stay off here: the server verifies them only in its separate sandbox
  assert.equal(expect(await ask(origin, 'GET', '/api/client/play-billing/options', { basic: user }), 200, 'Play options').json.enabled, false);
  expect(await ask(origin, 'POST', '/api/client/play-billing/verify', { basic: user, headers: { 'X-Workbench-Play': '1' }, body: { token: 'not-a-real-token' } }), 503, 'Play verification');
  // AI Assist, and the ChatGPT return address
  assert.match(expect(await ask(origin, 'GET', '/ai-assist.js', { basic: user }), 200, 'AI Assist').text, /EWBAssist/);
  const chat = expect(await ask(origin, 'GET', '/api/chatgpt/connect', { basic: user }), 302, 'ChatGPT'); assert.equal(chat.to.host, 'auth.openai.com'); assert.equal(chat.to.searchParams.get('redirect_uri'), NEW + '/api/chatgpt/callback');
  // Account deletion: asked for by the person, seen and moved on by the administrator
  const deletion = { basic: user, headers: { 'X-Workbench-Deletion': '1' } };
  assert.equal(expect(await ask(origin, 'POST', '/api/profile/account-deletion-request', deletion), 200, 'deletion request').json.stage, 'RECEIVED');
  assert.ok(expect(await ask(other, 'GET', '/api/admin/account-deletion-requests', { basic: admin }), 200, 'deletion queue').text.includes(user.name));
  expect(await ask(origin, 'GET', '/api/admin/account-deletion-requests', { basic: user }), 403, 'customer in the deletion queue');
  expect(await ask(origin, 'POST', '/api/admin/account-deletion-requests/review', { basic: admin, headers: deletion.headers, body: { username: user.name, stage: 'REVIEWING' } }), 200, 'deletion review');
  assert.equal((await ask(other, 'GET', '/api/profile/account-deletion-request', { basic: user })).json.stage, 'REVIEWING');
}
async function address(origin) {
  const google = expect(await ask(origin, 'GET', '/oauth2/authorization/google'), 302, 'Google'); assert.equal(google.to.host, 'accounts.google.com');
  assert.equal(google.to.searchParams.get('redirect_uri'), origin + '/login/oauth2/code/google');
  for (const page of ['/', '/account.html', '/account-deletion.html', '/privacy', '/privacy.html', '/support', '/support.html', '/terms', '/terms.html', '/downloads', '/downloads.html', '/testers', '/testers.html', '/move-work.html', '/site-move.js'])
    expect(await ask(origin, 'GET', page, { headers: { Accept: 'text/html,*/*' } }), 200, page);
  expect(await ask(origin, 'GET', '/api/profile'), 401, 'profile without sign-in');
  const options = expect(await ask(origin, 'GET', '/api/public/account-options'), 200, 'plans').json; assert.ok(options.stripeConfigured && options.emailConfigured && options.tiers.every(t => t.checkoutConfigured), 'billing is off');
  // Stripe: only a correctly signed live event is accepted. This type changes nothing, so Stripe is never contacted.
  const event = live => JSON.stringify({ id: 'evt_' + secret(), object: 'event', api_version: '2025-01-01', type: 'invoice.created', livemode: live, data: { object: {} } });
  const send = (body, key) => { const at = Math.floor(Date.now() / 1000); return ask(origin, 'POST', '/api/public/stripe/webhook', { body, headers: key ? { 'Stripe-Signature': 't=' + at + ',v1=' + createHmac('sha256', key).update(at + '.' + body).digest('hex') } : {} }); };
  expect(await send(event(true)), 400, 'unsigned event'); expect(await send(event(true), 'whsec_wrong'), 400, 'wrongly signed event'); expect(await send(event(false), hook), 400, 'test event'); expect(await send(event(true), hook), 200, 'signed event');
  const windows = expect(await ask(origin, 'GET', '/api/public/releases/windows/download'), 302, 'Windows download'); assert.ok(windows.to.href.startsWith('https://github.com/GFH-GhostsFromHell/electrical-workbench/releases'), windows.to.href);
}
(async () => {
  await new Promise(ok => smtp.listen(MAIL, '127.0.0.1', ok));
  const env = { ...process.env, SERVER_ADDRESS: '127.0.0.1', SERVER_PORT: String(PORT), ADMIN_USERNAME: admin.name, ADMIN_PASSWORD: admin.password, CLIENT_USERNAME: 'domainqa-seed', CLIENT_PASSWORD: secret(),
    SPRING_MAIL_HOST: '127.0.0.1', SPRING_MAIL_PORT: String(MAIL), MAIL_FROM: 'qa@example.test', GOOGLE_CLIENT_ID: 'fixture', GOOGLE_CLIENT_SECRET: 'fixture', OPENAI_CHATGPT_CLIENT_ID: 'fixture',
    STRIPE_LIVE_ENABLED: 'true', STRIPE_SECRET_KEY: 'sk_live_fixture', STRIPE_WEBHOOK_SECRET: hook, TIER_2_STRIPE_PRICE_ID: 'price_two', TIER_3_STRIPE_PRICE_ID: 'price_three', RENDER_SERVICE_ID: 'srv-dbj3eoc9v7es73916h1g' };
  delete env.APP_BASE_URL; // The built-in default must be the production address.
  const server = spawn('java', ['-jar', jar], { env }); let log = ''; for (const s of [server.stdout, server.stderr]) s.on('data', c => log += c);
  try {
    for (let i = 0; ; i++) { try { if ((await ask(NEW, 'GET', '/actuator/health')).status === 200) break; } catch (e) { /* starting */ } if (i > 120 || server.exitCode !== null) throw Error('The server did not start'); await new Promise(ok => setTimeout(ok, 1000)); }
    for (const origin of [NEW, OLD]) { await address(origin); await account(origin); console.log('Passed at ' + origin); }
  } catch (e) { console.error(log.split('\n').filter(l => /ERROR|WARN|Caused by|APPLICATION FAILED/.test(l)).slice(-15).join('\n')); console.error('::error::' + String(e.message).replace(/\s+/g, ' ').slice(0, 400)); console.error(e); process.exitCode = 1; }
  finally { server.kill(); smtp.close(); setTimeout(() => process.exit(), 1500).unref(); }
})();
