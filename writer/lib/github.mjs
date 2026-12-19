import { createHash, randomBytes } from 'node:crypto';

export const origin = 'https://treeyeert-writer.vercel.app';
export const owner = 26671966;
export const appPath = 'config/github.json';
export const random = () => randomBytes(32).toString('base64url');
export const digest = value => createHash('sha256').update(value).digest('base64url');
const callback = origin + '/api/callback';
const api = 'https://api.github.com';

export class PublicError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function registration() {
  return {
    name: 'treeyeert-writer-' + randomBytes(4).toString('hex'),
    url: origin, description: 'Private editor for SevenTianyu.github.io',
    redirect_url: origin + '/api/registered',
    callback_urls: [callback], setup_url: origin + '/api/installed',
    hook_attributes: { url: origin + '/api/events', active: false },
    public: false, request_oauth_on_install: false,
    default_permissions: { contents: 'write' }, default_events: []
  };
}

export function authorizeURL(app, state, verifier) {
  const q = new URLSearchParams({
    client_id: app.client_id, redirect_uri: callback, state,
    code_challenge: digest(verifier), code_challenge_method: 'S256',
    login: 'SevenTianyu'
  });
  return 'https://github.com/login/oauth/authorize?' + q;
}

export function github(fetcher) {
  async function request(path, { token, data, method = 'GET' } = {}) {
    const exchange = path === '/login/oauth/access_token';
    const response = await fetcher((exchange ? 'https://github.com' : api) + path, {
      method, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(16000),
      headers: {
        Accept: exchange ? 'application/json' : 'application/vnd.github+json',
        'User-Agent': 'treeyeert-writer',
        ...(data && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: 'Bearer ' + token })
      },
      body: data && JSON.stringify(data)
    });
    if (!response.ok) {
      if (response.status === 401) throw new PublicError(401, 'Sign in to GitHub again.');
      throw new PublicError(502, 'GitHub could not complete this step. Check your installation and try again.');
    }
    return response.json();
  }

  async function register(code) {
    const app = await request('/app-manifests/' + code + '/conversions', { method: 'POST' });
    if (app.owner?.id !== owner || !Number.isSafeInteger(app.id) ||
        !app.client_id || !app.client_secret || !/^[a-z0-9-]+$/.test(app.slug) ||
        app.permissions?.contents !== 'write' || app.external_url?.replace(/\/$/, '') !== origin) {
      throw new PublicError(403, 'Only SevenTianyu can register this editor. Check the GitHub account and app settings.');
    }
    // Discard the private key and webhook secret. We never act as an installation.
    return { id: app.id, client_id: app.client_id, client_secret: app.client_secret, slug: app.slug };
  }

  async function exchange(app, grant) {
    const data = await request('/login/oauth/access_token', { method: 'POST', data: {
      client_id: app.client_id, client_secret: app.client_secret, ...grant
    } });
    if (typeof data.access_token !== 'string' || !data.access_token) {
      throw new PublicError(401, 'Authorization expired or was denied. Sign in again.');
    }
    return {
      token: data.access_token,
      refresh: data.refresh_token || null,
      expires: data.expires_in ? Date.now() + data.expires_in * 1000 : null
    };
  }

  async function verify(token, app) {
    const user = await request('/user', { token });
    if (user.id !== owner || user.login !== 'SevenTianyu') {
      throw new PublicError(403, 'Only SevenTianyu can use this editor to publish.');
    }
    const { installations } = await request('/user/installations?per_page=100', { token });
    const install = installations?.find(i => i.app_id === app.id && i.account?.id === owner);
    if (!install || install.suspended_at || !Number.isSafeInteger(install.id)) {
      throw new PublicError(403, 'Install the private GitHub App on SevenTianyu.github.io first.');
    }
    if (install.repository_selection !== 'selected' || install.permissions?.contents !== 'write') {
      throw new PublicError(403, 'This editor requires write access to one selected repository.');
    }
    const { total_count, repositories } = await request('/user/installations/' + install.id +
      '/repositories?per_page=2', { token });
    if (total_count !== 1 || repositories?.[0]?.id !== 644436886 || repositories[0].owner?.id !== owner) {
      throw new PublicError(403, 'Select only SevenTianyu.github.io in the app installation and allow Contents read and write.');
    }
  }
  return {
    register, verify,
    login: (app, code, verifier) => exchange(app, { code, code_verifier: verifier, redirect_uri: callback }),
    refresh: (app, refresh_token) => exchange(app, { grant_type: 'refresh_token', refresh_token })
  };
}
