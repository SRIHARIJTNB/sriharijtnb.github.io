const $ = (id) => document.getElementById(id);
const say = (t) => ($('note').textContent = t);

async function api(path, method = 'GET', data) {
  const res = await fetch(`/api/admin/${path}`, { method, headers: { 'content-type': 'application/json' }, body: data ? JSON.stringify(data) : undefined });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(out.error || 'The backend is not running.'), { status: res.status });
  return out;
}
const act = (job) => async (e) => {
  e?.preventDefault();
  try {
    await job(e);
  } catch (err) {
    say(err.message);
  }
};
function el(tag, text = '', props = {}) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(text);
  return node;
}
const link = (text, job) => el('button', text, { type: 'button', className: 'link', onclick: act(job) });

function message(m) {
  const box = el('article', '', { className: m.is_read ? '' : 'new' });
  const reply = el('a', m.email, { href: `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Re: ' + m.topic)}` });
  const row = el('div', '', { className: 'row' });
  row.append(
    link(m.is_read ? 'Mark as new' : 'Mark as read', async () => {
      await api(`messages/${m.id}`, 'PATCH', { is_read: !m.is_read });
      await load();
    })
  );
  const remove = link('Delete', async () => {
    if (remove.textContent === 'Delete') return void (remove.textContent = 'Delete for good?');
    await api(`messages/${m.id}`, 'DELETE');
    await load();
  });
  row.append(remove);
  box.append(el('strong', `${m.is_read ? '' : 'New: '}${m.name}, ${m.topic.toLowerCase()}`), el('br'), reply, el('span', ` · ${new Date(m.created_at).toLocaleString()}`), el('p', m.message), row);
  return box;
}

function project(p) {
  const form = el('form', '', { className: 'project' });
  const cover = p.pieces.find((c) => c.cover === 1) || p.pieces[0];
  const title = el('input', '', { value: p.title, maxLength: 120, required: true });
  const text = el('textarea', '', { value: p.description, maxLength: 600, rows: 2, required: true });
  const visible = el('input', '', { type: 'checkbox', checked: p.visible });
  const fields = el('div');
  const wrap = (name, input, cls = '') => {
    const l = el('label', '', { className: cls });
    cls ? l.append(input, name) : l.append(name, input);
    return l;
  };
  fields.append(
    el('span', `${p.company || p.client} · opens: ${p.views} · likes: ${p.likes}`),
    wrap('Title', title),
    wrap('Description', text),
    wrap('Show on the site', visible, 'check'),
    el('button', 'Save', { className: 'btn' })
  );
  form.append(el('img', '', { src: `../${cover.thumb}`, alt: '', loading: 'lazy' }), fields);
  form.onsubmit = act(async () => {
    await api(`projects/${p.id}`, 'PATCH', { title: title.value, description: text.value, visible: visible.checked });
    say(`Saved “${title.value}”.`);
  });
  return form;
}

async function load() {
  try {
    const { messages, projects } = await api('overview');
    $('messages').replaceChildren(...(messages.length ? messages.map(message) : [el('p', 'No messages yet.')]));
    $('projects').replaceChildren(...projects.map(project));
    $('login').hidden = true;
    $('panel').hidden = false;
  } catch (err) {
    $('login').hidden = false;
    $('panel').hidden = true;
    if (err.status !== 401) say(err.message);
  }
}

$('login').onsubmit = act(async () => {
  await api('login', 'POST', { password: $('password').value });
  $('password').value = '';
  say('');
  await load();
});
$('logout').onclick = act(async () => {
  await api('logout', 'POST');
  await load();
});
load();
