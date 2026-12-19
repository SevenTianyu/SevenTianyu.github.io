import test from 'node:test';
import assert from 'node:assert/strict';
import { deployments } from '../lib/deployments.mjs';
import { PublicError } from '../lib/github.mjs';

const endpoint = 'https://api.github.com/repos/SevenTianyu/SevenTianyu.github.io/actions/runs';
const recent = endpoint + '?branch=main&per_page=20';
const sha = 'a'.repeat(40);
const other = 'b'.repeat(40);

function run(id, overrides = {}) {
  return {
    id, run_number: id + 1, head_sha: sha, head_branch: 'main',
    path: 'dynamic/pages/pages-build-deployment',
    created_at: new Date(1700000000000 + id * 1000).toISOString(),
    updated_at: new Date(1700000000000 + id * 2000).toISOString(),
    status: 'completed', conclusion: 'success', extra: 'ignored', ...overrides
  };
}
const active = run(3, { status: 'in_progress', conclusion: null });
function fixture(...responses) {
  const calls = [];
  async function fetcher(url, options) {
    calls.push({ url, ...options });
    const response = responses.shift();
    if (response === undefined) throw Error('private error');
    if (response instanceof Response) return response;
    return Response.json(Array.isArray(response) ? { workflow_runs: response } : response);
  }
  return { calls, poll: input => deployments(input, { fetcher }) };
}

test('only main Pages runs appear, newest first, with a single anonymous job lookup', async () => {
  const f = fixture([
    run(1), active, run(6, { head_branch: 'elsewhere' }), run(5, { conclusion: 'failure' }),
    run(2, { status: 'queued', conclusion: null }), run(4, { head_sha: other }),
    run(8, { path: 'dynamic/pages/pages-build-deployment-copy' }), run(9, { id: -1 }),
    run(10, { run_number: 0 }), run(11, { head_sha: 'invalid' }), run(12, { updated_at: null }), null
  ], { jobs: [{ name: 'build', status: 'in_progress' }] });
  const { runs } = await f.poll({});
  assert.deepEqual(runs.map(r => [r.id, r.stage]), [[5, 'complete'], [4, 'complete'], [3, 'building'], [2, 'queued']]);
  assert.equal(runs[0].conclusion, 'failure');
  assert.deepEqual(runs[2], {
    id: 3, number: 4, sha, status: 'in_progress', conclusion: null,
    startedAt: active.created_at, updatedAt: active.updated_at, stage: 'building'
  });
  assert.deepEqual(f.calls.map(c => c.url), [recent, endpoint + '/3/jobs']);
  for (const call of f.calls) {
    assert.equal(call.method, 'GET');
    assert.equal(call.body, undefined);
    assert.equal(call.redirect, 'error');
    assert.equal(call.credentials, 'omit');
    assert(!new Headers(call.headers).has('Authorization'));
    assert(!new Headers(call.headers).has('Cookie'));
  }
});

test('commit polling cannot report a previous deployment or an unrelated workflow', async () => {
  const f = fixture([run(4, { head_sha: other }), run(1), run(2), run(3, { path: 'tests' })], [run(1)]);
  assert.deepEqual((await f.poll({ sha })).runs.map(r => r.id), [2, 1]);
  assert.deepEqual(await f.poll({ sha: other }), { runs: [] });
  assert.deepEqual(f.calls.map(c => c.url), [sha, other].map(s => recent + '&head_sha=' + s));
  for (const input of [null, undefined, [], { id: 1 }, { sha: null }, { sha: 'abc' }, { sha: sha.toUpperCase() },
    { sha: sha + '&branch=dev' }, { sha, action: 'rerun' }, { url: 'https://example.org' }]) {
    await assert.rejects(f.poll(input), { status: 400 });
  }
  assert.equal(f.calls.length, 2);
});

test('job details distinguish build, deployment and the wait between those jobs', async () => {
  const built = { name: 'build', status: 'completed', conclusion: 'success' };
  const waiting = { name: 'deploy', status: 'queued', conclusion: null };
  for (const [jobs, stage] of [
    [[{ name: 'build', status: 'queued' }], 'queued'],
    [[{ name: 'build', status: 'in_progress' }, waiting], 'building'],
    [[built], 'deploying'], [[built, waiting], 'deploying'],
    [[{ name: 'deploy', status: 'in_progress' }], 'deploying'],
    [[{ name: 'report-build-status', status: 'in_progress' }], 'running']
  ]) {
    const { runs } = await fixture([active], { jobs }).poll({});
    assert.equal(runs[0].stage, stage);
  }
});

test('job errors preserve the main run while failed run lookups return safe errors and are not cached', async () => {
  for (const [status, headers, expected] of [
    [429, {}, 429], [403, { 'Retry-After': '6' }, 429], [403, { 'X-RateLimit-Remaining': '0' }, 429],
    [403, {}, 502], [500, {}, 502], [200, {}, 502]
  ]) {
    const failure = () => new Response('private error', { status, headers });
    const f = fixture(failure(), [active], failure());
    await assert.rejects(f.poll({}), error => error instanceof PublicError &&
      error.status === expected && !error.message.includes('private error'));
    const { runs } = await f.poll({});
    assert.equal(runs[0].stage, 'running');
    assert.equal(runs[0].status, 'in_progress');
    assert.equal(f.calls.length, 3);
  }
  await assert.rejects(fixture({}).poll({}), { status: 502 });
  await assert.rejects(fixture().poll({}), { status: 502 });
});

test('identical polls share a short bounded cache per fetcher and SHA', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const f = fixture([run(1)], [], [run(2)]);
  const [first, second] = await Promise.all([f.poll({ sha }), f.poll({ sha })]);
  assert.deepEqual(first, second);
  assert.equal(first.runs[0].id, 1);
  assert.equal(f.calls.length, 1);
  assert.deepEqual(await f.poll({}), { runs: [] });
  assert.deepEqual(await fixture([]).poll({ sha }), { runs: [] });
  t.mock.timers.tick(5000);
  assert.deepEqual(await f.poll({ sha }), first);
  t.mock.timers.tick(1500);
  assert.equal((await f.poll({ sha })).runs[0].id, 2);
  assert.equal(f.calls.length, 3);

  const bounded = fixture(...Array.from({ length: 18 }, () => []));
  for (let n = 0; n < 17; n++) await bounded.poll({ sha: n.toString(16).padStart(40, '0') });
  await bounded.poll({ sha: '0'.repeat(40) });
  assert.equal(bounded.calls.length, 18);
});
