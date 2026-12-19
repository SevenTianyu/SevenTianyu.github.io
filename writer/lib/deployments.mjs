import { PublicError } from './github.mjs';
import { validSha } from './publish.mjs';

const endpoint = 'https://api.github.com/repos/SevenTianyu/SevenTianyu.github.io/actions/runs';
const workflow = 'dynamic/pages/pages-build-deployment';
const cacheByFetcher = new WeakMap();
const unavailable = 'Could not check GitHub Pages right now. Please try again later.';

// GitHub Pages runs are public. Keep all editor credentials out of these requests.
async function read(fetcher, suffix) {
  let response;
  try {
    response = await fetcher(endpoint + suffix, {
      method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'treeyeert-writer' },
      signal: AbortSignal.timeout(6000)
    });
  } catch {
    throw new PublicError(502, unavailable);
  }
  if (response.status === 429 || (response.status === 403 &&
      (response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after')))) {
    throw new PublicError(429, 'GitHub is limiting requests. Wait a few minutes and try again.');
  }
  if (response.status !== 200) throw new PublicError(502, unavailable);
  try { return await response.json(); }
  catch { throw new PublicError(502, unavailable); }
}

const positive = value => Number.isSafeInteger(value) && value > 0;
const timestamp = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) &&
  Number.isFinite(Date.parse(value));
const label = value => typeof value === 'string' && /^[a-z_]{1,32}$/.test(value);

function isPagesRun(run, sha) {
  return run?.path === workflow && run.head_branch === 'main' && validSha(run.head_sha) &&
    (!sha || run.head_sha === sha) && positive(run.id) && positive(run.run_number) &&
    timestamp(run.created_at) && timestamp(run.updated_at) && label(run.status) &&
    (run.conclusion == null || label(run.conclusion));
}

function summarize(run) {
  const stage = run.status === 'completed' ? 'complete' : run.status === 'in_progress' ? 'running' : 'queued';
  return {
    id: run.id, number: run.run_number, sha: run.head_sha, status: run.status,
    conclusion: run.conclusion ?? null, startedAt: run.created_at, updatedAt: run.updated_at, stage
  };
}

async function jobStage(fetcher, run) {
  try {
    const { jobs } = await read(fetcher, '/' + run.id + '/jobs');
    const build = jobs.find(job => job?.name === 'build');
    const deploy = jobs.find(job => job?.name === 'deploy');
    if (deploy?.status === 'in_progress') return 'deploying';
    if (build?.status === 'in_progress') return 'building';
    // Pages can queue deployment before it creates the second job.
    if (build?.conclusion === 'success' && !deploy?.conclusion) return 'deploying';
    if (build?.status === 'queued') return 'queued';
    return run.stage;
  } catch {
    // Job detail is optional, including when its rate limit is exhausted.
    return 'running';
  }
}

async function lookup(fetcher, sha) {
  const query = '?branch=main&per_page=20' + (sha ? '&head_sha=' + sha : '');
  const data = await read(fetcher, query);
  if (!Array.isArray(data?.workflow_runs)) throw new PublicError(502, unavailable);
  const runs = data.workflow_runs.filter(run => isPagesRun(run, sha))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id)
    .slice(0, sha ? 20 : 4).map(summarize);
  const active = runs.find(run => run.stage !== 'complete');
  if (active) active.stage = await jobStage(fetcher, active);
  return { runs };
}

export async function deployments(input, { fetcher = fetch } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => key !== 'sha') ||
      (Object.hasOwn(input, 'sha') && !validSha(input.sha))) {
    throw new PublicError(400, 'Expected an empty request or a full GitHub commit SHA.');
  }
  const sha = Object.hasOwn(input, 'sha') ? input.sha : '';
  // Share simultaneous polls for the same commit. Never cache a failed request.
  if (!cacheByFetcher.has(fetcher)) cacheByFetcher.set(fetcher, new Map());
  const cache = cacheByFetcher.get(fetcher);
  const hit = cache.get(sha);
  if (hit && hit.until > Date.now()) return hit.promise;
  cache.delete(sha);
  if (cache.size >= 16) cache.delete(cache.keys().next().value);
  const entry = { promise: lookup(fetcher, sha), until: Infinity };
  cache.set(sha, entry);
  try {
    const result = await entry.promise;
    entry.until = Date.now() + 6000;
    return result;
  } catch (error) {
    if (cache.get(sha) === entry) cache.delete(sha);
    throw error;
  }
}
