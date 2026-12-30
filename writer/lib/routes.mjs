import { pipeline } from 'node:stream/promises';
import { appPath, authorizeURL, github, origin, PublicError, random, registration } from './github.mjs';
import { library } from './library.mjs';
import { editionLibrary, publishEditions, deleteEditions } from './editions.mjs';
import { deletePost } from './delete-post.mjs';
import { deployments } from './deployments.mjs';
import { session, createSession, lifetime, logout } from './session.mjs';
import { publish } from './publish.mjs';

const sessionCookie = '__Host-treeyeert';
const flowCookie = '__Host-flow';
const host = new URL(origin).host;
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

function html(title, body) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + escape(title) + ' · treeyeert</title><style>' +
    'body{font:17px/1.7 system-ui,sans-serif;color:#202c3c;background:#fcfbf6;margin:10vh auto;padding:0 24px;max-width:580px}' +
    'h1{font:600 36px/1.2 Baskerville,Georgia,serif}em{font:italic 24px Georgia,serif;color:#254575}' +
    'li{margin-bottom:10px}p,li{color:#495568}a{color:#254575;text-underline-offset:4px}' +
    'button{color:#fcfbf6;background:#254575;border:0;padding:11px 16px;font:inherit;cursor:pointer;border-radius:3px}' +
    '</style></head><body><main><em>treeyeert</em><h1>' + escape(title) + '</h1>' + body +
    '<p><a href="/">Back to the editor</a></p></main></body></html>';
}

function setup(state) {
  return html('Set up GitHub sign-in', '<p>One-time setup for <strong>SevenTianyu</strong>. You’ll create a private GitHub App for this editor.</p>' +
    '<ol><li>On GitHub, keep the suggested name and select <strong>Create GitHub App</strong>.</li>' +
    '<li>Choose <strong>Only select repositories</strong> and select <strong>SevenTianyu.github.io</strong>. The app needs read and write access to repository contents.</li>' +
    '<li>Install the app and authorize your GitHub account. This browser will stay signed in for up to 30 days.</li></ol>' +
    '<p>Continuing lets this editor save the app’s OAuth client credentials in your private Vercel storage. The editor discards the app’s private key and webhook secret.</p>' +
    '<form method="post" action="https://github.com/settings/apps/new?state=' + state + '">' +
    '<input type="hidden" name="manifest" value="' + escape(JSON.stringify(registration())) + '">' +
    '<button type="submit">Continue to GitHub →</button></form>');
}

function cookieValue(req, key) {
  const cookie = (req.headers.cookie || '').split(/;\s*/).find(v => v.startsWith(key + '='));
  return cookie?.slice(key.length + 1) || '';
}

function setCookie(res, key, value, seconds) {
  const previous = res.getHeader('Set-Cookie') || [];
  res.setHeader('Set-Cookie', [...previous, key + '=' + value +
    '; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=' + seconds]);
}

function flow(res, stage, popup) {
  const state = random(), verifier = random();
  setCookie(res, flowCookie, [stage, state, verifier, popup ? '1' : '0'].join('.'), 900);
  return { state, verifier };
}

function takeFlow(req, res, stage, params) {
  const [kind, state, verifier, popup] = cookieValue(req, flowCookie).split('.');
  const code = params.get('code');
  if (stage !== kind || !state || state !== params.get('state') || !/^[\w-]{43}$/.test(verifier || '') ||
      !code || !/^[a-zA-Z0-9_-]{6,256}$/.test(code)) {
    throw new PublicError(400, 'This sign-in attempt was canceled, expired or could not be verified. Start again from the editor.');
  }
  setCookie(res, flowCookie, '', 0);
  return { verifier, code, popup: popup === '1' };
}

export function handler(store, fetcher = fetch) {
  const gh = github(fetcher);
  return async function writer(req, res) {
    const { pathname, searchParams: params } = new URL(req.url, origin);
    const action = pathname.split('/').pop();
    const editions = ['edition-library', 'editions', 'edition-delete'].includes(action);
    const isPost = editions || ['logout', 'posts', 'library', 'delete-post', 'deployments'].includes(action);
    const isApi = action === 'session' || isPost;
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action https://github.com; style-src 'unsafe-inline'");
    const send = (status, content, type = 'text/html') => {
      res.statusCode = status;
      res.setHeader('Content-Type', type + '; charset=utf-8');
      res.end(content);
    };
    const json = (body, status = 200) => send(status, JSON.stringify(body), 'application/json');
    const redirect = url => { res.setHeader('Location', url); send(303, ''); };
    try {
      if (req.headers.host !== host) return json({ error: 'Use the production editor.' }, 403);
      if (req.method !== (isPost ? 'POST' : 'GET')) return json({ error: 'Method not allowed.' }, 405);
      if (isPost && (req.headers.origin !== origin || req.headers['x-writer'] !== '1' ||
          req.headers['content-type']?.split(';')[0] !== 'application/json')) {
        return json({ error: 'Open the editor and try again.' }, 403);
      }
      const key = cookieValue(req, sessionCookie);
      if (action === 'logout') {
        setCookie(res, sessionCookie, '', 0);
        await logout(store, key);
        return json({ authenticated: false });
      }
      if (isApi) {
        const current = await session(store, key, gh);
        if (action === 'session') return json({ authenticated: Boolean(current) });
        if (!current) return json({ error: 'Sign in with GitHub to continue.' }, 401);
        if (action === 'deployments') return json(await deployments(req.body, { fetcher }));
        try {
          const upload = action === 'editions' || action === 'posts';
          if (!upload || req.body?.index === 0 || req.body?.index === req.body?.total - 1) {
            const app = JSON.parse(await store.get(appPath));
            await gh.verify(current.token, app);
          }
          if (action === 'delete-post' || action === 'edition-delete') {
            const remove = editions ? deleteEditions : deletePost;
            return json(await remove(req.body, { token: current.token, fetcher }));
          }
          if (action === 'library' || action === 'edition-library') {
            const read = editions ? editionLibrary : library;
            const result = await read(req.body, { ...current, fetcher });
            if (result.files) return json(result);
            res.setHeader('X-Post-Bytes', String(result.size));
            if (result.stream) {
              res.setHeader('Content-Type', 'text/plain; charset=utf-8');
              res.statusCode = 200;
              await pipeline(result.stream, res);
              return;
            }
            return send(200, result.text, 'text/plain');
          }
          const save = editions ? publishEditions : publish;
          return json(await save(req.body, { ...current, store, fetcher }));
        } catch (error) {
          if (res.headersSent || res.destroyed) return;
          if ((action === 'delete-post' || editions) && !(error instanceof PublicError)) throw error;
          if (error.status === 401) {
            await logout(store, key);
            setCookie(res, sessionCookie, '', 0);
          }
          if (error instanceof PublicError || [400, 401, 403, 409, 413, 429, 502, 503].includes(error.status)) {
            return json({ error: error.message }, error.status);
          }
          throw error;
        }
      }
      if (!['login', 'registered', 'install', 'installed', 'callback'].includes(action)) return send(404, '');
      const app = JSON.parse(await store.get(appPath));
      if (action === 'install') {
        if (!app) return redirect('/api/login');
        // Reopen the original GitHub App after a cancelled or removed installation.
        // The saved slug is validated at registration. No user-supplied redirect.
        return redirect('https://github.com/apps/' + app.slug + '/installations/new');
      }
      if (action === 'registered') {
        const { code, popup } = takeFlow(req, res, 'register', params);
        if (app) return redirect('/api/login');
        const config = await gh.register(code);
        await store.set(appPath, JSON.stringify(config), { create: true });
        flow(res, 'install', popup);
        return redirect('https://github.com/apps/' + config.slug + '/installations/new');
      }
      if (action === 'installed' || action === 'login') {
        const initial = action === 'installed';
        const popup = initial ? cookieValue(req, flowCookie).endsWith('.1') : params.get('popup') === '1';
        if (!app) return send(200, setup(flow(res, 'register', popup).state));
        const { state, verifier } = flow(res, 'login', popup);
        return redirect(authorizeURL(app, state, verifier));
      }
      const { code, verifier, popup } = takeFlow(req, res, 'login', params);
      if (!app) throw new PublicError(400, 'Begin setup from the editor.');
      const credentials = await gh.login(app, code, verifier);
      await gh.verify(credentials.token, app);
      const cookie = await createSession(store, credentials);
      setCookie(res, sessionCookie, cookie, lifetime);
      if (popup) return send(200, html('Signed in', '<p>Return to your original tab to continue writing. You can close this tab.</p>'));
      return redirect('/');
    } catch (error) {
      const safe = error instanceof PublicError;
      const message = safe ? error.message : 'The writer service is temporarily unavailable. Please try again later.';
      const status = safe ? error.status : 503;
      if (isApi) return json({ error: message }, status);
      const settings = status === 403 ?
        '<p><a href="/api/install">Install or configure the writer</a>. Choose <strong>Only select repositories</strong> and select just <strong>SevenTianyu.github.io</strong>.</p>' +
        '<p><a href="https://github.com/settings/installations">Manage installed apps</a> · <a href="/api/login">Sign in again</a></p>' : '';
      return send(status, html('Could not sign in', '<p>' + escape(message) + '</p>' + settings));
    }
  };
}
