// Runs the real backend with a throwaway local database.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const bin = 'node_modules/wrangler/bin/wrangler.js';
const state = mkdtempSync(join(tmpdir(), 'portfolio-'));
const PORT = 8799;
const base = `http://localhost:${PORT}`;
const PASSWORD = 'test-password';
let server;
let cookie = '';

const wrangler = (...args) => execFileSync(process.execPath, [bin, ...args, '--local', '--persist-to', state], { env: { ...process.env, CI: '1' }, stdio: 'pipe' });
const seed = () => {
  execFileSync(process.execPath, ['scripts/build-seed.mjs']);
  wrangler('d1', 'execute', 'DB', '--file=seed/seed.sql', '--yes');
};
async function api(path, method = 'GET', data, headers = {}) {
  const res = await fetch(`${base}/api/${path}`, { method, headers: { 'content-type': 'application/json', cookie, ...headers }, body: data && JSON.stringify(data) });
  return { status: res.status, body: await res.json(), res };
}
const good = { name: 'Asha', email: 'asha@example.com', topic: 'Freelance project', message: "It's a poster; DROP TABLE messages;--" };

before(async () => {
  wrangler('d1', 'migrations', 'apply', 'DB');
  seed();
  server = spawn(process.execPath, [bin, 'dev', '--port', String(PORT), '--persist-to', state, '--var', `ADMIN_PASSWORD:${PASSWORD}`], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 80; i++) {
    if (await fetch(`${base}/api/projects`).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('The server did not start.');
});
after(() => {
  try {
    process.kill(-server.pid);
  } catch {}
  rmSync(state, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
});

test('serves the site and its files', async () => {
  const home = await fetch(base);
  assert.match(await home.text(), /Design rooted in heritage/);
  assert.match(home.headers.get('content-security-policy'), /default-src 'self'/);
});

test('lists every project with images that exist', async () => {
  const { body } = await api('projects');
  const listed = JSON.parse(readFileSync('public/data/projects.json', 'utf8'));
  assert.deepEqual(body.map((p) => p.id), listed.map((p) => p.id));
  for (const p of body) {
    assert.ok(p.pieces.some((c) => c.cover) && p.pieces.some((c) => c.gallery), p.id);
    for (const c of p.pieces) for (const f of [c.src, c.thumb]) assert.equal((await fetch(`${base}/${f}`, { method: 'HEAD' })).headers.get('content-type'), 'image/webp', f);
  }
});

test('likes count once per visitor and can be taken back', async () => {
  await api('projects/asal/like', 'POST');
  assert.equal((await api('projects/asal/like', 'POST')).body.likes, 1);
  assert.equal((await api('projects/asal/like', 'DELETE')).body.likes, 0);
  assert.equal((await api('projects/nope/like', 'POST')).status, 404);
});

test('admin needs the password', async () => {
  assert.equal((await api('admin/overview')).status, 401);
  assert.equal((await api('admin/login', 'POST', { password: 'wrong' })).status, 401);
  const forged = `session=${Date.now() + 1e9}.${'0'.repeat(64)}`;
  assert.equal((await api('admin/overview', 'GET', undefined, { cookie: forged })).status, 401);
  const { status, res } = await api('admin/login', 'POST', { password: PASSWORD });
  assert.equal(status, 200);
  assert.match(res.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
  cookie = res.headers.get('set-cookie').split(';')[0];
});

test('contact messages are checked, saved and shown to the admin only', async () => {
  assert.equal((await api('messages', 'POST', { ...good, email: 'nope' })).status, 422);
  assert.equal((await api('messages', 'POST', { ...good, message: ' ' })).status, 422);
  assert.equal((await api('messages', 'POST', good, { origin: 'https://elsewhere.example' })).status, 403);
  assert.equal((await api('messages', 'POST', { ...good, website: 'spam' })).status, 201);
  assert.equal((await api('messages', 'POST', good)).status, 201);
  const { messages } = (await api('admin/overview')).body;
  assert.equal(messages.length, 1);
  assert.equal(messages[0].message, good.message);
  await api(`admin/messages/${messages[0].id}`, 'PATCH', { is_read: true });
  assert.equal((await api('admin/overview')).body.messages[0].is_read, 1);
  await api(`admin/messages/${messages[0].id}`, 'DELETE');
  assert.equal((await api('admin/overview')).body.messages.length, 0);
});

test('admin edits show on the site and survive the next deploy', async () => {
  await api('admin/projects/asal', 'PATCH', { title: 'New title', description: 'New text', visible: true });
  await api('admin/projects/wso', 'PATCH', { title: 'x', description: 'y', visible: false });
  seed();
  const { body } = await api('projects');
  assert.equal(body.find((p) => p.id === 'asal').title, 'New title');
  assert.ok(!body.some((p) => p.id === 'wso'));
});

test('too many messages from one visitor are stopped', async () => {
  let last;
  for (let i = 0; i < 6; i++) last = await api('messages', 'POST', good);
  assert.equal(last.status, 429);
});
