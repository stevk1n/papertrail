const tokenPattern = /^[A-Za-z0-9_-]{32,100}$/;
const itemId = /^[A-Za-z0-9_-]{1,100}$/;
const colors = new Set(['butter', 'sage', 'rose', 'sky', 'lilac']);
const headers = {'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff'};

function json(value, status = 200) {
  return Response.json(value, {status, headers});
}

async function readObject(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) throw new Error('Expected JSON');
  const stream = request.body?.getReader();
  if (!stream) throw new Error('Expected a body');
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  for (;;) {
    const {value, done} = await stream.read();
    if (done) break;
    bytes += value.length;
    if (bytes > 2_000_000) {
      await stream.cancel();
      throw new Error('Board is too large');
    }
    text += decoder.decode(value, {stream:true});
  }
  const parsed = JSON.parse(text + decoder.decode());
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Expected an object');
  return parsed;
}

async function digest(token) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function cleanBoard(board) {
  for (const [key, count] of [['notes', 1000], ['sections', 250], ['links', 5000]]) {
    if (!Array.isArray(board[key]) || board[key].length > count) throw new Error('Invalid ' + key);
  }
  function number(value, min) {
    if (!Number.isFinite(value) || value < min || value > 1_000_000) throw new Error('Invalid dimension');
    return value;
  }
  function item(value, ids) {
    if (typeof value.id !== 'string' || !itemId.test(value.id) || ids.has(value.id)) throw new Error('Invalid item ID');
    if (value.done !== undefined && typeof value.done !== 'boolean') throw new Error('Invalid completion status');
    ids.add(value.id);
    return {id:value.id, x:number(value.x, 0), y:number(value.y, 0), width:number(value.width, 1),
      height:number(value.height, 1), ...(value.done === undefined ? {} : {done:value.done})};
  }
  const noteIds = new Set();
  const sectionIds = new Set();
  const notes = board.notes.map(note => {
    if (typeof note.title !== 'string' || note.title.length > 32000 || !colors.has(note.color)) throw new Error('Invalid note');
    return {...item(note, noteIds), title:note.title, color:note.color};
  });
  const sections = board.sections.map(section => {
    if (typeof section.name !== 'string' || section.name.length > 100) throw new Error('Invalid section name');
    return {...item(section, sectionIds), name:section.name};
  });
  const links = board.links.map(link => {
    if (!Array.isArray(link) || link.length !== 2 || link[0] === link[1] || !link.every(id => noteIds.has(id))) {
      throw new Error('Invalid connection');
    }
    return link;
  });
  const result = {notes, sections, links, width:number(board.width, 1), height:number(board.height, 1)};
  if (new TextEncoder().encode(JSON.stringify(result)).length > 2_000_000) throw new Error('Board is too large');
  return result;
}

function applyPatch(board, patch) {
  for (const key of ['notes', 'sections']) {
    if (!patch[key]) continue;
    const change = patch[key];
    const items = new Map(board[key].map(item => [item.id, item]));
    for (const id of change.remove ?? []) items.delete(id);
    for (const item of change.add ?? []) if (!items.has(item.id)) items.set(item.id, item);
    for (const item of change.update ?? []) if (items.has(item.id)) items.set(item.id, {...items.get(item.id), ...item});
    board[key] = [...items.values()];
  }
  const noteIds = new Set(board.notes.map(note => note.id));
  const linkKey = link => JSON.stringify([...link].sort());
  const links = new Map([...board.links, ...(patch.addLinks ?? [])].map(link => [linkKey(link), link]));
  for (const link of patch.removeLinks ?? []) links.delete(linkKey(link));
  board.links = [...links.values()].filter(link => link.every(id => noteIds.has(id)));
  for (const key of ['width', 'height']) if (patch[key] !== undefined) board[key] = Math.max(board[key], patch[key]);
  return cleanBoard(board);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const method = request.method;
    if ((method === 'GET' || method === 'HEAD') && Object.hasOwn(assets, url.pathname)) {
      const [type, body] = assets[url.pathname];
      return new Response(method === 'HEAD' ? null : body, {headers:{...headers, 'Content-Type':type}});
    }
    if ((method === 'POST' || method === 'PUT') && request.headers.get('Sec-Fetch-Site') === 'cross-site') return json({error:'Cross-site request'}, 403);
    if (url.pathname === '/api/session' && method === 'GET') {
      const profile = await getSession(request, env);
      return json({google:googleConfigured(env), name:profile?.name ?? null, board:profile?.board ?? null});
    }
    if (url.pathname === '/auth/google' && method === 'GET') return beginGoogle(env, url);
    if (url.pathname === '/auth/google/callback' && method === 'GET') return finishGoogle(request, env, url);
    if (url.pathname === '/auth/signout' && method === 'POST') return signOut(request, env);
    if (!url.pathname.startsWith('/api/boards')) return json({error:'Page not found'}, 404);
    if (!env.DB) return json({error:'Board storage is unavailable'}, 503);
    if (url.pathname === '/api/boards' && method === 'POST') {
      let board;
      try { board = cleanBoard(await readObject(request)); } catch { return json({error:'Invalid board data'}, 400); }
      const token = [...crypto.getRandomValues(new Uint8Array(32))].map(byte => byte.toString(16).padStart(2, '0')).join('');
      await env.DB.prepare('INSERT INTO boards VALUES (?,1,?)').bind(await digest(token), JSON.stringify(board)).run();
      return json({token, revision:1, board}, 201);
    }
    const token = url.pathname.slice('/api/boards/'.length);
    if (!tokenPattern.test(token)) return json({error:'Board not found'}, 404);
    const hashed = await digest(token);
    const select = () => env.DB.prepare('SELECT revision,data FROM boards WHERE token=?').bind(hashed).first();
    if (method === 'PUT') {
      let board;
      try { board = cleanBoard(await readObject(request)); } catch { return json({error:'Invalid board data'}, 400); }
      const inserted = await env.DB.prepare('INSERT OR IGNORE INTO boards VALUES (?,1,?)')
        .bind(hashed, JSON.stringify(board)).run();
      return json({ok:true}, inserted.meta.changes ? 201 : 200);
    }
    if (method === 'GET') {
      const row = await select();
      if (!row) return json({error:'Board not found'}, 404);
      if (url.searchParams.get('since') === String(row.revision)) return new Response(null, {status:204, headers});
      return json({revision:row.revision, board:JSON.parse(row.data)});
    }
    if (method !== 'POST') return json({error:'Method not allowed'}, 405);
    let patch;
    try { patch = await readObject(request); } catch { return json({error:'Invalid board data'}, 400); }
    for (let attempt = 0; attempt < 6; attempt++) {
      const row = await select();
      if (!row) return json({error:'Board not found'}, 404);
      let board;
      try { board = applyPatch(JSON.parse(row.data), patch); } catch { return json({error:'Invalid board data'}, 400); }
      const result = await env.DB.prepare('UPDATE boards SET revision=revision+1,data=? WHERE token=? AND revision=?')
        .bind(JSON.stringify(board), hashed, row.revision).run();
      if (result.meta.changes) return json({revision:row.revision + 1, board});
    }
    return json({error:'Board is busy. Try again.'}, 409);
  },
};
