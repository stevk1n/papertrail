const oauthCookie = 'papertrail_oauth';
const sessionCookie = 'papertrail_session';
const nowSeconds = () => Math.floor(Date.now() / 1000);
const googleConfigured = env => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const boardPath = token => tokenPattern.test(token) ? '/#board=' + token : '/';
const randomHex = () => [...crypto.getRandomValues(new Uint8Array(32))]
  .map(byte => byte.toString(16).padStart(2, '0')).join('');

function readCookie(request, name) {
  const cookie = (request.headers.get('Cookie') ?? '').split(';')
    .map(value => value.trim()).find(value => value.startsWith(name + '='));
  const token = cookie?.slice(name.length + 1) ?? '';
  return tokenPattern.test(token) ? token : '';
}

function authRedirect(location, cookies = []) {
  const response = new Response(null, {status:303, headers:{...headers, Location:location}});
  for (const [name, value, age] of cookies) {
    response.headers.append('Set-Cookie', name + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + age);
  }
  return response;
}

async function getSession(request, env) {
  const token = readCookie(request, sessionCookie);
  if (!token || !env.DB) return null;
  return env.DB.prepare(
    'SELECT a.subject,a.name,a.board FROM papertrail_sessions s JOIN papertrail_accounts a ON s.subject=a.subject WHERE s.token=? AND s.expires>?',
  ).bind(await digest(token), nowSeconds()).first();
}

async function beginGoogle(env, url) {
  if (!googleConfigured(env)) return json({error:'Google sign-in needs an OAuth client'}, 503);
  const candidate = url.searchParams.get('board') ?? '';
  const board = tokenPattern.test(candidate) ? candidate : '';
  const state = randomHex();
  const verifier = randomHex();
  const now = nowSeconds();
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const challenge = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM papertrail_oauth WHERE expires<=?').bind(now),
    env.DB.prepare('INSERT INTO papertrail_oauth VALUES (?,?,?,?,?)')
      .bind(await digest(state), verifier, board, Number(url.searchParams.get('prefer') === '1'), now + 600),
  ]);
  const parameters = new URLSearchParams({
    client_id:env.GOOGLE_CLIENT_ID, redirect_uri:url.origin + '/auth/google/callback',
    response_type:'code', scope:'openid email profile', state, code_challenge:challenge, code_challenge_method:'S256',
  });
  return authRedirect('https://accounts.google.com/o/oauth2/v2/auth?' + parameters, [[oauthCookie, state, 600]]);
}

async function finishGoogle(request, env, url) {
  const state = url.searchParams.get('state') ?? '';
  const code = url.searchParams.get('code');
  const stateCookie = readCookie(request, oauthCookie);
  const failure = board => authRedirect('/?auth=failed' + boardPath(board).slice(1), [[oauthCookie, '', 0]]);
  if (!googleConfigured(env) || !stateCookie || state !== stateCookie) return failure('');
  const now = nowSeconds();
  const flow = await env.DB.prepare(
    'DELETE FROM papertrail_oauth WHERE state=? AND expires>? RETURNING verifier,board,prefer_board',
  ).bind(await digest(state), now).first();
  if (!flow || !code) return failure(flow?.board ?? '');
  let profile;
  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method:'POST',
      body:new URLSearchParams({
        client_id:env.GOOGLE_CLIENT_ID, client_secret:env.GOOGLE_CLIENT_SECRET,
        code, code_verifier:flow.verifier, grant_type:'authorization_code',
        redirect_uri:url.origin + '/auth/google/callback',
      }),
    });
    if (!tokenResponse.ok) return failure(flow.board);
    const token = (await tokenResponse.json()).access_token;
    if (typeof token !== 'string' || !token) return failure(flow.board);
    const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers:{Authorization:'Bearer ' + token},
    });
    if (!response.ok) return failure(flow.board);
    profile = await response.json();
    if (typeof profile.sub !== 'string' || !profile.sub) return failure(flow.board);
  } catch {
    return failure(flow.board);
  }
  const previous = await env.DB.prepare('SELECT board FROM papertrail_accounts WHERE subject=?').bind(profile.sub).first();
  let board = '';
  const candidates = flow.prefer_board ? [flow.board, previous?.board] : [previous?.board, flow.board];
  for (const candidate of candidates) {
    if (!tokenPattern.test(candidate ?? '')) continue;
    if (await env.DB.prepare('SELECT 1 FROM boards WHERE token=?').bind(await digest(candidate)).first()) {
      board = candidate;
      break;
    }
  }
  const name = String(profile.name || profile.email || 'Google account').slice(0, 200);
  const session = randomHex();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO papertrail_accounts VALUES (?,?,?) ON CONFLICT(subject) DO UPDATE SET name=excluded.name,board=excluded.board')
      .bind(profile.sub, name, board),
    env.DB.prepare('DELETE FROM papertrail_sessions WHERE expires<=?').bind(now),
    env.DB.prepare('INSERT INTO papertrail_sessions VALUES (?,?,?)').bind(await digest(session), profile.sub, now + 2592000),
  ]);
  return authRedirect(boardPath(board), [[oauthCookie, '', 0], [sessionCookie, session, 2592000]]);
}

async function signOut(request, env) {
  const token = readCookie(request, sessionCookie);
  if (token && env.DB) {
    await env.DB.prepare('DELETE FROM papertrail_sessions WHERE token=?').bind(await digest(token)).run();
  }
  return authRedirect('/', [[sessionCookie, '', 0]]);
}
