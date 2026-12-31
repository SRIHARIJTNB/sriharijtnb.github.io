const TOPICS = ['Full-time role', 'Freelance project', 'Something else'];
const SESSION_DAYS = 7;
const enc = new TextEncoder();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Visitors are only ever stored as a salted hash.
async function visitor(request, env) {
  const salt = await env.DB.prepare("SELECT value FROM settings WHERE name = 'salt'").first('value');
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  return (await hmac(salt, ip)).slice(0, 32);
}

async function limit(env, key, max, minutes) {
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare('DELETE FROM attempts WHERE at < ?').bind(now - 86400).run();
  const used = await env.DB.prepare('SELECT COUNT(*) AS n FROM attempts WHERE key = ? AND at > ?').bind(key, now - minutes * 60).first('n');
  if (used >= max) throw new HttpError(429, 'Too many tries. Please wait a few minutes and try again.');
  await env.DB.prepare('INSERT INTO attempts (key, at) VALUES (?, ?)').bind(key, now).run();
}

async function body(request) {
  if (!(request.headers.get('content-type') || '').startsWith('application/json')) throw new HttpError(415, 'Send JSON.');
  const text = await request.text();
  if (text.length > 20000) throw new HttpError(413, 'That is too long.');
  try {
    const data = JSON.parse(text);
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {}
  throw new HttpError(400, 'That request could not be read.');
}

function field(data, name, label, max) {
  const value = typeof data[name] === 'string' ? data[name].trim() : '';
  if (!value) throw new HttpError(422, `Please fill in ${label}.`);
  if (value.length > max) throw new HttpError(422, `Please keep ${label} under ${max} characters.`);
  return value;
}

// ---------- public ----------

async function listProjects(env, all = false) {
  const [projects, pieces, likes] = await env.DB.batch([
    env.DB.prepare(`SELECT * FROM projects ${all ? '' : 'WHERE visible = 1'} ORDER BY sort`),
    env.DB.prepare('SELECT * FROM pieces ORDER BY project_id, position'),
    env.DB.prepare('SELECT project_id, COUNT(*) AS n FROM likes GROUP BY project_id')
  ]);
  const count = Object.fromEntries(likes.results.map((r) => [r.project_id, r.n]));
  const byProject = Map.groupBy(pieces.results, (p) => p.project_id);
  return projects.results.map(({ sort, visible, edited, ...p }) => ({
    ...p,
    ...(all ? { visible: !!visible } : {}),
    likes: count[p.id] || 0,
    pieces: (byProject.get(p.id) || []).map(({ project_id, position, gallery, ...c }) => ({ ...c, gallery: !!gallery }))
  }));
}

async function requireProject(env, id) {
  if (!(await env.DB.prepare('SELECT 1 FROM projects WHERE id = ? AND visible = 1').bind(id).first())) throw new HttpError(404, 'No such project.');
}

async function like(request, env, id) {
  await requireProject(env, id);
  const who = await visitor(request, env);
  if (request.method === 'DELETE') await env.DB.prepare('DELETE FROM likes WHERE project_id = ? AND visitor = ?').bind(id, who).run();
  else await env.DB.prepare('INSERT OR IGNORE INTO likes (project_id, visitor) VALUES (?, ?)').bind(id, who).run();
  return json({ likes: await env.DB.prepare('SELECT COUNT(*) AS n FROM likes WHERE project_id = ?').bind(id).first('n') });
}

async function view(env, id) {
  await requireProject(env, id);
  await env.DB.prepare("INSERT INTO views (project_id, day, count) VALUES (?, date('now'), 1) ON CONFLICT (project_id, day) DO UPDATE SET count = count + 1")
    .bind(id)
    .run();
  return json({ ok: true });
}

async function sendMessage(request, env) {
  const data = await body(request);
  if (data.website) return json({ ok: true }, 201); // hidden field: only bots fill it in
  const name = field(data, 'name', 'your name', 100);
  const email = field(data, 'email', 'your email', 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(422, 'Please check your email address.');
  const message = field(data, 'message', 'your message', 5000);
  const topic = TOPICS.includes(data.topic) ? data.topic : TOPICS[2];
  await limit(env, `message:${await visitor(request, env)}`, 5, 30);
  await env.DB.prepare('INSERT INTO messages (name, email, topic, message) VALUES (?, ?, ?, ?)').bind(name, email, topic, message).run();
  return json({ ok: true }, 201);
}

// ---------- admin ----------

const cookie = (value, age) => `session=${value}; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;

async function login(request, env) {
  if (!env.ADMIN_PASSWORD) throw new HttpError(503, 'Set ADMIN_PASSWORD first (see the README).');
  await limit(env, `login:${await visitor(request, env)}`, 8, 15);
  const { password } = await body(request);
  const [given, real] = await Promise.all([hmac('login', String(password ?? '')), hmac('login', env.ADMIN_PASSWORD)]);
  if (!same(given, real)) throw new HttpError(401, 'That password is not right.');
  const until = String(Date.now() + SESSION_DAYS * 86400000);
  return json({ ok: true }, 200, { 'set-cookie': cookie(`${until}.${await hmac(env.ADMIN_PASSWORD, `session:${until}`)}`, SESSION_DAYS * 86400) });
}

async function requireAdmin(request, env) {
  const [until, sign] = (/(?:^|;\s*)session=([^;]+)/.exec(request.headers.get('cookie') || '')?.[1] || '').split('.');
  if (!env.ADMIN_PASSWORD || !sign || !(Number(until) > Date.now()) || !same(sign, await hmac(env.ADMIN_PASSWORD, `session:${until}`)))
    throw new HttpError(401, 'Please sign in.');
}

async function admin(request, env, [what, id]) {
  const { method } = request;
  if (what === 'login' && method === 'POST') return login(request, env);
  await requireAdmin(request, env);
  if (what === 'logout' && method === 'POST') return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
  if (what === 'overview' && method === 'GET') {
    const [messages, views] = await env.DB.batch([
      env.DB.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 500'),
      env.DB.prepare("SELECT project_id, SUM(count) AS n FROM views WHERE day > date('now', '-30 days') GROUP BY project_id")
    ]);
    const seen = Object.fromEntries(views.results.map((r) => [r.project_id, r.n]));
    const projects = (await listProjects(env, true)).map((p) => ({ ...p, views: seen[p.id] || 0 }));
    return json({ messages: messages.results, projects });
  }
  if (what === 'messages' && id) {
    if (method === 'DELETE') await env.DB.prepare('DELETE FROM messages WHERE id = ?').bind(id).run();
    else if (method === 'PATCH') await env.DB.prepare('UPDATE messages SET is_read = ? WHERE id = ?').bind((await body(request)).is_read ? 1 : 0, id).run();
    else throw new HttpError(405, 'Not allowed.');
    return json({ ok: true });
  }
  if (what === 'projects' && id && method === 'PATCH') {
    const data = await body(request);
    const title = field(data, 'title', 'the title', 120);
    const description = field(data, 'description', 'the description', 600);
    const { meta } = await env.DB.prepare(
      'UPDATE projects SET edited = CASE WHEN title = ?1 AND description = ?2 THEN edited ELSE 1 END, title = ?1, description = ?2, visible = ?3 WHERE id = ?4'
    )
      .bind(title, description, data.visible ? 1 : 0, id)
      .run();
    if (!meta.changes) throw new HttpError(404, 'No such project.');
    return json({ ok: true });
  }
  throw new HttpError(404, 'Not found.');
}

async function route(request, env) {
  const url = new URL(request.url);
  const { method } = request;
  if (method !== 'GET') {
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) throw new HttpError(403, 'Not allowed from another site.');
  }
  const [what, id, action] = url.pathname.replace(/^\/api\//, '').split('/').map(decodeURIComponent);
  if (what === 'admin') return admin(request, env, [id, action]);
  if (what === 'projects' && !id && method === 'GET') return json(await listProjects(env));
  if (what === 'projects' && action === 'like' && ['POST', 'DELETE'].includes(method)) return like(request, env, id);
  if (what === 'projects' && action === 'view' && method === 'POST') return view(env, id);
  if (what === 'messages' && !id && method === 'POST') return sendMessage(request, env);
  throw new HttpError(404, 'Not found.');
}

export default {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await route(request, env);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      if (e instanceof URIError) return json({ error: 'Not found.' }, 404);
      console.error(e);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  }
};
