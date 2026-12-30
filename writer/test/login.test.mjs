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
    if (responses[path] instanceof Response) return responses[path].clone();
    return Response.json(responses[path]);
  }
  async function request(path, method = 'GET', extra = {}, body) {
    const headers = {}, jar = [...cookies].map(([key, value]) => key + '=' + value).join('; ');
    const res = {
      setHeader(key, value) { headers[key] = value; },
      getHeader(key) { return headers[key]; },
      end(body) { this.body = body; }
    };
    await handler(store, fetcher)({
      url: '/api/' + path, method, body, headers: { host: new URL(origin).host, cookie: jar, ...extra }
    }, res);
    assert.match(headers['Cache-Control'], /no-store/);
    const set = headers['Set-Cookie'] || [];
    for (const entry of set) {
      const [name, value] = entry.split(';')[0].split('=');
      for (const attr of ['HttpOnly', 'Secure', 'Path=/', 'SameSite=Lax']) assert(entry.includes(attr));
      if (entry.includes('Max-Age=0')) cookies.delete(name);
      else cookies.set(name, value);
    }
    return { status: res.statusCode, location: headers.Location, body: res.body, type: headers['Content-Type'], set };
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

test('editor POST routes require same origin, host, POST, JSON and the editor header', async () => {
  const f = fixture();
  assert.equal((await f.request('posts', 'POST', post)).status, 401);
  assert.equal((await f.login()).status, 303);
  for (const path of ['posts', 'library', 'delete-post', 'deployments', 'logout',
    'editions', 'edition-library', 'edition-delete']) {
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

test('editions require sign-in and recheck repository access before reading or committing', async () => {
  const f = fixture();
  const requests = [
    ['editions', { index: 0, total: 2 }], ['editions', { index: 1, total: 2 }],
    ['edition-library', {}], ['edition-delete', { confirm: true }]
  ];
  for (const [path, body] of requests) assert.equal((await f.request(path, 'POST', post, body)).status, 401);
  assert.equal((await f.login()).status, 303);
  f.responses['/user'].id = 1;
  for (const [path, body] of requests) assert.equal((await f.request(path, 'POST', post, body)).status, 403);
  f.responses['/user'].id = owner.id;
  const installation = f.responses['/user/installations?per_page=100'].installations[0];
  installation.repository_selection = 'all';
  for (const [path, body] of requests) assert.equal((await f.request(path, 'POST', post, body)).status, 403);
  assert(!f.requests.some(r => r.url.includes('/repos/')));
  installation.repository_selection = 'selected';
  const tree = '/repos/SevenTianyu/SevenTianyu.github.io/git/trees/main?recursive=1';
  f.responses[tree] = { sha: 'a'.repeat(40), tree: [], truncated: false };
  assert.deepEqual(JSON.parse((await f.request('edition-library', 'POST', post, {})).body), { files: [] });
  f.responses[tree] = new Response(credentials.access_token, { status: 401 });
  const revoked = await f.request('edition-library', 'POST', post, {});
  assert.equal(revoked.status, 401);
  assert(!revoked.body.includes(credentials.access_token));
  assert.equal(await f.authenticated(), false);
});

const directory = '/repos/SevenTianyu/SevenTianyu.github.io/contents/content';
const markdown = '# The slope\n\n山坡 🌱\n\n![Lake](lake.webp)\n';
const article = { name: 'the-slope.md', sha: 'a'.repeat(40) };
const file = { ...article, type: 'file', size: Buffer.byteLength(markdown) };
const metadata = { ...file, encoding: 'base64', content: Buffer.from(markdown).toString('base64') };
const listing = directory + '?ref=main';
const detail = directory + '/' + file.name + '?ref=main';
const library = (f, body = {}) => f.request('library', 'POST', post, body);

test('library requires sign-in for both listing and reading, including after expiration', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const f = fixture();
  for (const input of [{}, article]) assert.equal((await library(f, input)).status, 401);
  assert.equal(f.requests.length, 0);
  assert.equal((await f.login()).status, 303);
  t.mock.timers.tick(month * 1000);
  for (const input of [{}, article]) assert.equal((await library(f, input)).status, 401);
  assert.equal(f.requests.length, 4);
});

test('library lists valid posts and reads the selected UTF-8 Markdown version via authenticated GETs', async () => {
  const f = fixture();
  assert.equal((await f.login()).status, 303);
  f.requests.length = 0;
  f.responses[listing] = [
    { ...file, name: '.gitkeep' }, { ...file, name: 'lake.webp' }, { ...file, name: '../else.md' },
    { ...file, name: 'folder.md', type: 'dir' }, { ...file, name: 'bad-id.md', sha: 'short' }
  ];
  const empty = await library(f);
  assert.equal(empty.status, 200);
  assert.deepEqual(JSON.parse(empty.body), { files: [] });
  const index = 'https://seventianyu.github.io/posts.json';
  assert(!f.requests.some(r => r.url === index));
  f.responses['/posts.json'] = [{ name: file.name, title: 'The slope' }];
  f.responses[listing].push({ ...file, download_url: 'unused', path: 'content/' + file.name });
  const result = await library(f);
  assert.equal(result.status, 200);
  assert.match(result.type, /^application\/json/);
  assert.deepEqual(JSON.parse(result.body), { files: [{ ...file, title: 'The slope' }] });
  f.responses[detail] = { ...metadata, content: metadata.content.match(/.{1,60}/g).join('\n') + '\n' };
  const opened = await library(f, article);
  assert.equal(opened.status, 200);
  assert.match(opened.type, /^text\/plain;\s*charset=utf-8$/i);
  assert.equal(opened.body.toString(), markdown);
  const reads = f.requests.filter(r => r.url.includes('/repos/'));
  assert.deepEqual(reads.map(r => r.url), [listing, listing, detail].map(path => 'https://api.github.com' + path));
  assert.equal(f.requests.filter(r => r.url === index).length, 1);
  for (const call of f.requests) {
    assert.equal(call.method, 'GET');
    assert.equal(call.body, undefined);
    assert.equal(call.token, call.url === index ? undefined : 'Bearer ' + credentials.access_token);
  }
});

test('library rejects escaped paths and invalid versions before repository access', async () => {
  const f = fixture();
  assert.equal((await f.login()).status, 303);
  for (const name of ['../post.md', '..%2Fpost.md', 'a/b.md', 'post.md?ref=other', 'logo.svg', '']) {
    assert.equal((await library(f, { ...article, name })).status, 400, name);
  }
  for (const fields of [{ name: file.name }, { ...article, sha: 'invalid' }, { sha: article.sha }]) {
    assert.equal((await library(f, fields)).status, 400);
  }
  assert(!f.requests.some(r => r.url.includes('/repos/')));
});

test('library refuses stale files and clears the session if GitHub revokes the token', async () => {
  const f = fixture();
  assert.equal((await f.login()).status, 303);
  f.requests.length = 0;
  f.responses[detail] = { ...metadata, sha: 'b'.repeat(40) };
  const stale = await library(f, article);
  assert.equal(stale.status, 409);
  assert(!stale.body.includes(markdown));
  f.responses[listing] = Response.json({ message: credentials.access_token }, { status: 401 });
  const expired = await library(f);
  assert.equal(expired.status, 401);
  assert(!expired.body.includes(credentials.access_token));
  assert.equal(await f.authenticated(), false);
  assert.equal(f.cookies.has(cookie), false);
  assert(f.requests.every(r => r.method === 'GET'));
});

test('library rechecks GitHub repository permissions on every list and open', async () => {
  for (const input of [{}, article]) {
    const f = fixture();
    assert.equal((await f.login()).status, 303);
    f.responses['/user/installations?per_page=100'].installations[0].permissions.contents = 'read';
    const denied = await library(f, input);
    assert.equal(denied.status, 403);
    assert(!f.requests.some(r => r.url.includes('/repos/')));
  }
});

const remove = (f, input = { ...article, confirm: true }) => f.request('delete-post', 'POST', post, input);

test('delete-post requires sign-in and verifies the owner and installation on every call', async () => {
  const f = fixture();
  assert.equal((await remove(f)).status, 401);
  assert.equal(f.requests.length, 0);
  assert.equal((await f.login()).status, 303);
  f.responses['/user'].id = 1;
  assert.equal((await remove(f)).status, 403);
  f.responses['/user'].id = owner.id;
  const install = f.responses['/user/installations?per_page=100'].installations[0];
  install.permissions.contents = 'read';
  assert.equal((await remove(f)).status, 403);
  install.permissions.contents = 'write';
  assert.equal((await remove(f, article)).status, 400);
  assert(!f.requests.some(r => r.url.includes('/repos/')));
  const commit = { sha: 'd'.repeat(40) };
  f.responses[detail] = { ...file, path: 'content/' + file.name };
  f.responses[directory + '/' + file.name] = { commit, secret: credentials.access_token };
  f.requests.length = 0;
  const result = await remove(f);
  assert.equal(result.status, 200);
  assert.deepEqual(JSON.parse(result.body), { commit });
  assert.deepEqual(f.requests.map(r => r.method), ['GET', 'GET', 'GET', 'GET', 'DELETE']);
  assert(f.requests.every(r => r.token === 'Bearer ' + credentials.access_token));
  assert.equal(f.requests.at(-1).body.sha, article.sha);
});

test('delete-post propagates safe errors and clears a revoked session', async () => {
  const f = fixture();
  await f.login();
  for (const [status, expected] of [[404, 409], [401, 401]]) {
    f.responses[detail] = new Response(credentials.access_token, { status });
    const result = await remove(f);
    assert.equal(result.status, expected);
    assert(!result.body.includes(credentials.access_token));
  }
  assert.equal(await f.authenticated(), false);
  assert(!f.requests.some(r => r.method === 'DELETE'));
});

test('deployments requires a current owner session but sends no credentials to public Actions', async () => {
  const f = fixture();
  const poll = (input = {}) => f.request('deployments', 'POST', post, input);
  assert.equal((await poll()).status, 401);
  assert.equal(f.requests.length, 0);
  assert.equal((await f.login()).status, 303);
  f.requests.length = 0;
  assert.equal((await poll({ index: 0 })).status, 400);
  const path = '/repos/SevenTianyu/SevenTianyu.github.io/actions/runs?branch=main&per_page=20';
  f.responses[path] = { workflow_runs: [] };
  const result = await poll();
  assert.equal(result.status, 200);
  assert.deepEqual(JSON.parse(result.body), { runs: [] });
  assert.deepEqual(f.requests, [{
    url: 'https://api.github.com' + path, method: 'GET', token: undefined, body: undefined
  }]);
  f.responses[path + '&head_sha=' + article.sha] = new Response(credentials.access_token, { status: 429 });
  const limited = await poll({ sha: article.sha });
  assert.equal(limited.status, 429);
  assert(!limited.body.includes(credentials.access_token));
  assert.equal(await f.authenticated(), true);
  await f.request('logout', 'POST', post);
  assert.equal((await poll()).status, 401);
  assert.equal(f.requests.length, 2);
});
