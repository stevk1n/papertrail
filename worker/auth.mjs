function chatGPTIdentity(request) {
  const id = request.headers.get('oai-authenticated-user-id');
  if (!id) return null;
  let name = request.headers.get('oai-authenticated-user-full-name');
  if (name && request.headers.get('oai-authenticated-user-full-name-encoding') === 'percent-encoded-utf-8') {
    try { name = decodeURIComponent(name); } catch { name = null; }
  }
  return {subject:'chatgpt:' + id, name:name || 'ChatGPT account'};
}

async function getSession(request, env) {
  const identity = chatGPTIdentity(request);
  if (!identity) return null;
  const account = await env.DB.prepare('SELECT board FROM papertrail_accounts WHERE subject=?').bind(identity.subject).first();
  return {...identity, board:account?.board ?? null};
}
