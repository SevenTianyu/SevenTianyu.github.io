import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { handler } from '../lib/routes.mjs';
import { appPath, origin } from '../lib/github.mjs';

const owner = { id: 26671966, login: 'SevenTianyu' };
const app = { id: 10, client_id: 'test-client', client_secret: 'test-secret', slug: 'treeyeert-test' };
const credentials = { access_token: 'test-token', refresh_token: 'test-refresh', expires_in: 3600 };
const post = { origin, 'x-writer': '1', 'content-type': 'application/json; charset=utf-8' };
const cookie = '__Host-treeyeert';
const month = 30 * 86400;

// Each request gets a fresh handler. Only browser cookies and private records persist.
function fixture(registered = true) {
  const calls = [], records = new Map(), cookies = new Map();
  let version = 0;
  if (registered) records.set(appPath, { value: JSON.stringify(app), etag: 'app' });
  const store = {
    async read(key) { return records.get(key) ?? null; },
    async get(key) { return records.get(key)?.value ?? null; },
    async set(key, value, { create, etag, ttlDays }) {
      if (create ? records.has(key) : records.get(key)?.etag !== etag) throw Error('conflict');
      records.set(key, { value, etag: String(++version), ttlDays });
    },
    async remove(key) { records.delete(key); }
  };
  const responses = {
    '/app-manifests/test-code/conversions': {
      ...app, owner, external_url: origin + '/', permissions: { contents: 'write' },
      pem: 'discard-this-key', webhook_secret: 'discard-this-secret'
    },
    '/login/oauth/access_token': { ...credentials },
    '/user': { ...owner },
    '/user/installations?per_page=100': { installations: [{
      id: 20, app_id: app.id, account: owner, repository_selection: 'selected', permissions: { contents: 'write' }
    }] },
    '/user/installations/20/repositories?per_page=2': {
      total_count: 1, repositories: [{ id: 644436886, owner }]
    }
  };
  async function fetcher(url, { method, body, headers }) {
    const { pathname, search } = new URL(url);
    const path = pathname + search;
    calls.push({ url, method, body: body && JSON.parse(body), token: headers.Authorization });
    if (!responses[path]) throw Error('Unexpected mock request');
    return Response.json(responses[path]);
  }
  async function request(path, method = 'GET', extra = {}) {
    const headers = {}, jar = [...cookies].map(([key, value]) => key + '=' + value).join('; ');
    const res = {
      setHeader(key, value) { headers[key] = value; },
      getHeader(key) { return headers[key]; },
      end(body) { this.body = body; }
    };
    await handler(store, fetcher)({
      url: '/api/' + path, method, headers: { host: new URL(origin).host, cookie: jar, ...extra }
    }, res);
    assert.match(headers['Cache-Control'], /no-store/);
    const set = headers['Set-Cookie'] || [];
    for (const entry of set) {
      const [name, value] = entry.split(';')[0].split('=');
      for (const attr of ['HttpOnly', 'Secure', 'Path=/', 'SameSite=Lax']) assert(entry.includes(attr));
      if (entry.includes('Max-Age=0')) cookies.delete(name);
      else cookies.set(name, value);
    }
    return { status: res.statusCode, location: headers.Location, body: res.body, set };
  }
  function callback(action = 'callback') {
    const state = cookies.get('__Host-flow').split('.')[1];
    return request(action + '?state=' + state + '&code=test-code');
  }
  async function login() {
    assert.equal((await request('login')).status, 303);
    return callback();
  }
  async function authenticated() {
    const result = await request('session');
    assert.equal(result.status, 200);
    return JSON.parse(result.body).authenticated;
  }
  return { requests: calls, records, cookies, responses, request, login, callback, authenticated };
}

test('setup requests consent before conversion and stores only the private app configuration', async () => {
  const f = fixture(false);
  const setup = await f.request('login?popup=1');
  assert.equal(setup.status, 200);
  assert.equal(f.requests.length + f.records.size, 0);
  assert.match(setup.body, /Continue to GitHub/);
  assert.match(setup.body, /private Vercel storage/);
  const state = f.cookies.get('__Host-flow').split('.')[1];
  assert(setup.body.includes('https://github.com/settings/apps/new?state=' + state));
  const manifest = JSON.parse(setup.body.match(/name="manifest" value="([^"]+)"/)[1].replaceAll('&quot;', '"'));
  assert.equal(manifest.public, false);
  assert.deepEqual(manifest.default_permissions, { contents: 'write' });
  assert.equal(manifest.redirect_url, origin + '/api/registered');
  assert.equal(manifest.setup_url, origin + '/api/installed');
  assert.deepEqual(manifest.callback_urls, [origin + '/api/callback']);
  assert.equal((await f.request('registered?state=wrong&code=test-code')).status, 400);
  assert.equal((await f.callback()).status, 400);
  assert.equal(f.requests.length, 0);
  const redirect = await f.callback('registered');
  assert.equal(redirect.location, 'https://github.com/apps/' + app.slug + '/installations/new');
  assert.equal(f.requests[0].method, 'POST');
  assert.deepEqual(JSON.parse(f.records.get(appPath).value), app);
  assert.equal((await f.request('installed')).status, 303);
  const signedIn = await f.callback();
  assert.match(signedIn.body, /Signed in/);
  assert.equal(await f.authenticated(), true);
});

test('resume cancelled installation without registering a second app or accessing other repositories', async () => {
  assert.equal((await fixture(false).request('install')).location, '/api/login');
  const f = fixture();
  const install = f.responses['/user/installations?per_page=100'].installations[0];
  install.repository_selection = 'all';
  const denied = await f.login();
  assert.equal(denied.status, 403);
  assert.match(denied.body, /href="\/api\/install"/);
  assert.equal(f.requests.some(r => r.url.includes('/repositories?')), false);
  const recovery = await f.request('install');
  assert.equal(recovery.status, 303);
  assert.equal(recovery.location, 'https://github.com/apps/' + app.slug + '/installations/new');
  assert.equal(f.records.size, 1);
  install.repository_selection = 'selected';
  const signIn = await f.request('installed');
  assert.equal(new URL(signIn.location).pathname, '/login/oauth/authorize');
  assert.equal((await f.callback()).location, '/');
  assert.equal(await f.authenticated(), true);
});

test('OAuth validates state, verifier and PKCE, then keeps an opaque cookie until logout', async () => {
  const f = fixture();
  assert.equal(await f.authenticated(), false);
  assert.equal((await f.request('callback?code=test-code&state=bogus')).status, 400);
  const login = await f.request('login');
  const auth = new URL(login.location);
  assert.equal(auth.origin + auth.pathname, 'https://github.com/login/oauth/authorize');
  const [, state, verifier] = f.cookies.get('__Host-flow').split('.');
  const params = auth.searchParams;
  assert.equal(params.get('state'), state);
  assert.equal(params.get('code_challenge_method'), 'S256');
  assert.equal(params.get('code_challenge'), createHash('sha256').update(verifier).digest('base64url'));
  assert.equal(params.get('redirect_uri'), origin + '/api/callback');
  assert(!login.location.includes(verifier));
  const callback = 'callback?state=' + state + '&code=test-code';
  assert.equal((await f.request(callback, 'GET', { cookie: '' })).status, 400);
  assert.equal((await f.request('callback?state=wrong&code=test-code')).status, 400);
  assert.equal((await f.request('callback?state=' + state)).status, 400);
  assert.equal(f.requests.length, 0);
  const result = await f.request(callback);
  assert.equal(result.location, '/');
  assert.equal(f.cookies.has('__Host-flow'), false);
  assert(result.set.some(line => line.startsWith(cookie + '=') && line.includes('Max-Age=' + month)));
  assert.equal(f.requests[0].url, 'https://github.com/login/oauth/access_token');
  assert.equal(f.requests[0].method, 'POST');
  assert.deepEqual(f.requests[0].body, {
    client_id: app.client_id, client_secret: app.client_secret, code: 'test-code',
    redirect_uri: origin + '/api/callback', code_verifier: verifier
  });
  assert.equal(f.requests.length, 4);
  assert(f.requests.slice(1).every(req => req.token === 'Bearer ' + credentials.access_token));
  const key = f.cookies.get(cookie);
  const [path, record] = [...f.records].find(([name]) => name.startsWith('sessions/'));
  assert.equal(record.ttlDays, 30);
  assert(!path.includes(key));
  for (const token of [credentials.access_token, credentials.refresh_token]) {
    assert(!key.includes(token) && !record.value.includes(token) && !JSON.stringify(result).includes(token));
  }
  assert.equal((await f.request(callback)).status, 400);
  assert.equal(await f.authenticated(), true);
  assert.equal(await f.authenticated(), true);
  assert.equal(f.requests.length, 4);
  const logout = await f.request('logout', 'POST', post);
  assert.equal(logout.status, 200);
  assert.equal(f.cookies.has(cookie), false);
  assert(!f.records.has(path));
  f.cookies.set(cookie, key);
  assert.equal(await f.authenticated(), false);
});

test('token rotation rechecks owner and installation without extending the 30-day login', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const f = fixture();
  assert.equal((await f.login()).status, 303);
  const key = f.cookies.get(cookie);
  const session = () => [...f.records.values()].find(record => record.ttlDays);
  const original = session();
  t.mock.timers.tick(3500 * 1000);
  f.responses['/login/oauth/access_token'] = { access_token: 'rotated', refresh_token: 'new', expires_in: 3600 };
  assert.equal(await f.authenticated(), true);
  assert.equal(f.requests[4].body.grant_type, 'refresh_token');
  assert.equal(f.requests[4].body.refresh_token, credentials.refresh_token);
  assert.equal(f.requests.length, 8);
  assert(f.requests.slice(5).every(r => r.token === 'Bearer rotated'));
  assert.notEqual(original.etag, session().etag);
  assert.equal(key, f.cookies.get(cookie));
  t.mock.timers.tick((month - 3500) * 1000);
  assert.equal(await f.authenticated(), false);
  assert.equal(f.requests.length, 8);
});

test('expired authorization and failed refresh both require login again', async () => {
  for (const refresh_token of [null, 'mock-refresh']) {
    const f = fixture();
    f.responses['/login/oauth/access_token'] = { ...credentials, expires_in: 1, refresh_token };
    assert.equal((await f.login()).status, 303);
    f.responses['/login/oauth/access_token'] = { error: 'invalid_grant' };
    assert.equal(await f.authenticated(), false);
    assert.equal((await f.request('posts', 'POST', post)).status, 401);
  }
});

test('only the owner may register, and sign-in requires the correct single writable installation', async () => {
  const setup = fixture(false);
  setup.responses['/app-manifests/test-code/conversions'].owner = { id: 1 };
  await setup.request('login');
  assert.equal((await setup.callback('registered')).status, 403);
  assert.equal(setup.records.size, 0);
  for (const change of [
    f => { f.responses['/user'].id = 1; },
    f => { f.responses['/user'].login = 'another'; },
    f => { f.responses['/user/installations?per_page=100'].installations = []; },
    f => { f.responses['/user/installations?per_page=100'].installations[0].repository_selection = 'all'; },
    f => { f.responses['/user/installations?per_page=100'].installations[0].permissions.contents = 'read'; },
    f => { f.responses['/user/installations/20/repositories?per_page=2'].total_count = 2; },
    f => { f.responses['/user/installations/20/repositories?per_page=2'].repositories[0].id = 1; }
  ]) {
    const f = fixture();
    change(f);
    assert.equal((await f.login()).status, 403);
    assert.equal(f.cookies.has(cookie), false);
    assert.equal(f.records.size, 1);
    assert.equal(await f.authenticated(), false);
  }
});

test('mutations require same origin, host, POST, JSON and the editor header', async () => {
  const f = fixture();
  assert.equal((await f.request('posts', 'POST', post)).status, 401);
  assert.equal((await f.login()).status, 303);
  for (const path of ['posts', 'logout']) {
    assert.equal((await f.request(path)).status, 405);
    for (const override of [
      { origin: undefined }, { origin: 'https://elsewhere.example' }, { host: 'elsewhere.example' },
      { 'x-writer': undefined }, { 'content-type': 'text/plain' }
    ]) {
      assert.equal((await f.request(path, 'POST', { ...post, ...override })).status, 403);
    }
  }
  assert.equal(await f.authenticated(), true);
  assert.equal(f.requests.length, 4);
});
