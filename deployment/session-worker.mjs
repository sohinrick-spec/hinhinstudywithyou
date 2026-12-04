const cookieName = '__Host-hinhin-session';
const apiPath = '/api/study';
const internalActions = new Set(['create_app_session', 'get_app_session', 'revoke_app_session']);

function json(body, status = 200, cookie) {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (cookie) headers['Set-Cookie'] = cookie;
  return new Response(JSON.stringify(body), { status, headers });
}

function sessionCookie(value, maxAge) {
  return `${cookieName}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== apiPath) {
      const asset = await env.ASSETS.fetch(request);
      if (!asset.ok || !asset.headers.get('Content-Type')?.includes('text/html')) return asset;
      return new HTMLRewriter().on('head', { element(head) {
        head.prepend('<meta name="hinhin-session-proxy" content="enabled">', { html: true });
      } }).transform(asset);
    }

    if (request.method !== 'POST') return json({ result: 'error' }, 405);
    if (request.headers.get('Origin') !== url.origin) return json({ result: 'error' }, 403);

    try {
      const { appSession, newSession, previousSession, ...payload } = await request.json();
      const session = (request.headers.get('Cookie') || '').split(';').map(part => part.trim())
        .find(part => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
      const validSession = /^[a-f0-9]{64}$/.test(session || '') ? session : undefined;
      if (payload.action === 'create_app_session') {
        payload.newSession = Array.from(crypto.getRandomValues(new Uint8Array(32)),
          byte => byte.toString(16).padStart(2, '0')).join('');
        payload.previousSession = validSession;
      } else if (validSession && (internalActions.has(payload.action) || !payload.googleCredential)) {
        payload.appSession = validSession;
      }

      const upstream = await fetch(env.APP_SCRIPT_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      if (!upstream.ok) throw new Error('Apps Script request failed');
      const data = await upstream.json();
      if (payload.action === 'revoke_app_session' && (data.result === 'success' || data.authRequired)) {
        return json({ result: 'success' }, 200, sessionCookie('', 0));
      }
      const cookie = payload.action === 'create_app_session' && data.result === 'success'
        ? sessionCookie(payload.newSession, 30 * 24 * 60 * 60) : undefined;
      return json(data, 200, cookie);
    } catch {
      return json({ result: 'error', message: '登入服務暫時無法使用，請稍後再試。' }, 503);
    }
  }
};
