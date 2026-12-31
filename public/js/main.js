import { call, isLive, loadProjects } from './api.js';
import { COMPANIES, CONTACTS, EMAIL, JOBS, SECTIONS, SERVICES, SUMMARY, TOOLS } from './content.js';
import { celebrate, startScenes } from './scenes.js';
import { openViewer } from './viewer.js';

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// el('p.kind', { title: 'x' }, 'text', child): builds elements, so text from the database is never read as HTML.
function el(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const node = document.createElement(name);
  if (classes.length) node.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
}
const picture = (piece, alt = '', big = false) =>
  el('img', { loading: 'lazy', decoding: 'async', width: piece.w, height: piece.h, alt, src: big ? piece.src : piece.thumb });
const swap = (change) => {
  if (!document.startViewTransition || calm) return change();
  document.startViewTransition(change).ready.catch(() => {}); // a quick second click skips the first transition
};

let projects = [];
let filter = 'all';
let returnTo = 0;

// ---------- home page ----------

const gallery = (p) => p.pieces.filter((c) => c.gallery);
const count = (p) => {
  const n = gallery(p).length;
  return `${n} ${n === 1 ? p.unit.replace(/s$/, '') : p.unit}`;
};

// The stone frame behind a project: its pattern and paint follow the project's own backdrop.
const PATTERNS = [
  [/repeating-conic/, 'rays'],
  [/repeating-radial/, 'scales'],
  [/repeating-linear-gradient\((45|11\d|135)deg/, 'waves'],
  [/radial-gradient\(circle,/, 'knots'],
  [/repeating-linear-gradient\(0deg/, 'lattice']
];
function tintOf(p) {
  const strength = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return Math.max(...c) - Math.min(...c) + Math.min(...c) * 0.1;
  };
  return (p.backdrop.match(/#[0-9a-f]{6}/gi) || ['#0a5a42']).sort((a, b) => strength(b) - strength(a))[0];
}
function carve(node, kind, tint) {
  node.dataset.carve = kind;
  if (tint) node.dataset.tint = tint;
  if (kind === 'plaque') node.dataset.small = '';
  return node;
}
const patternOf = (p) => (PATTERNS.find(([test]) => test.test(p.backdrop)) || [0, 'lotus'])[1];

function card(p, size = '') {
  const covers = p.pieces.filter((c) => c.cover).sort((a, b) => a.cover - b.cover);
  const box = el('span.cover');
  box.style.background = p.backdrop;
  covers.forEach((c) => {
    const img = picture(c, '', size === 'full');
    if (covers.length > 1) img.style.cssText = `flex: ${(c.w / c.h).toFixed(3)} 1 0; width: 0; height: auto`;
    box.append(img);
  });
  const a = el(
    `a.card${size && '.' + size}`,
    { href: `#${p.id}` },
    carve(el('span.shrine', {}, box), size === 'full' ? 'wide' : patternOf(p), tintOf(p)),
    carve(el('span.caption', {}, el('b', {}, `${p.client} · ${count(p)}`), el('strong', {}, p.title)), 'plaque')
  );
  if (!calm && matchMedia('(hover: hover)').matches) {
    a.addEventListener('pointermove', (e) => {
      const r = box.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = Math.min(1, (e.clientY - r.top) / r.height) - 0.5;
      const set = { '--ry': `${x * 9}deg`, '--rx': `${-y * 9}deg`, '--mx': x.toFixed(3), '--my': y.toFixed(3) };
      for (const k in set) box.style.setProperty(k, set[k]);
    });
    a.addEventListener('pointerleave', () => ['--rx', '--ry', '--mx', '--my'].forEach((k) => box.style.removeProperty(k)));
  }
  return a;
}

// Rows of three small, two half or one full-width card, whichever fills the row.
function cards(list) {
  const n = list.length;
  const sizeOf = (i) => {
    if (n === 1) return 'full';
    if (n === 2 || n === 4) return 'half';
    if (n % 3 === 2 && i < 2) return 'half';
    if (n % 3 === 1 && i < 4) return 'half';
    return '';
  };
  return el('div.cards', {}, ...list.map((p, i) => card(p, sizeOf(i))));
}

function drawWork() {
  $('filters').replaceChildren(
    ...[{ id: 'all', title: 'All' }, ...SECTIONS].map((s) => {
      const b = el('button', { type: 'button' }, s.title);
      b.setAttribute('aria-pressed', filter === s.id);
      b.onclick = () => {
        filter = s.id;
        swap(drawWork);
      };
      return b;
    })
  );
  $('sections').replaceChildren(
    ...SECTIONS.filter((s) => filter === 'all' || filter === s.id).map((s) => {
      const list = projects.filter((p) => p.section === s.id);
      const box = el(
        'div.group',
        {},
        carve(el('div.frieze', { ariaHidden: 'true' }), 'band'),
        el('div.head', {}, carve(el('h3', {}, s.title), 'text'), el('p', {}, s.text))
      );
      const names = [...new Set(list.map((p) => p.company))];
      names.forEach((name) => {
        if (name) box.append(carve(el('h4', {}, name, el('span', {}, COMPANIES[name] || '')), 'plaque'));
        box.append(cards(list.filter((p) => p.company === name)));
      });
      return list.length ? box : '';
    })
  );
}

// Mixes the projects, so neighbouring posters in the moving scenes come from different ones.
function posters() {
  return projects
    .flatMap((p) =>
      gallery(p)
        .filter((c) => c.w / c.h > 0.6 && c.w / c.h < 2)
        .slice(0, 2)
        .map((c, i) => ({ ...c, id: p.id, turn: i }))
    )
    .sort((a, b) => a.turn - b.turn);
}

// Email opens the mail app, WhatsApp opens a chat, and the resume is downloaded.
function drawContacts() {
  const address = ({ id, href }) => {
    if (id === 'email') return { href };
    if (id === 'resume') return { href, download: href.split('/').pop() };
    return { href, target: '_blank', rel: 'noopener' };
  };
  $('reach').append(...CONTACTS.map((c) => el('li', {}, el('span', {}, c.name), el('a', address(c), c.text))));
  document.querySelectorAll('[data-link]').forEach((a) =>
    Object.assign(
      a,
      address(CONTACTS.find((c) => c.id === a.dataset.link))
    )
  );
  $('summary-facts').append(...SUMMARY.map(([name, text]) => el('div', {}, el('dt', {}, name), el('dd', {}, text))));
}

function drawText() {
  $('tools').append(...TOOLS.map((t) => el('li', {}, t)));
  $('jobs').append(...JOBS.map(([when, role, where]) => el('li', {}, el('time', {}, when), el('strong', {}, role), el('span', {}, where))));
  SERVICES.forEach(([title, text, id]) => {
    const p = projects.find((x) => x.id === id);
    const c = p && (p.pieces.find((x) => x.cover === 1) || p.pieces[0]);
    $('service-list').append(
      el(
        'a.card',
        p ? { href: `#${id}` } : {},
        c ? carve(el('span.shrine', {}, el('span.cover', {}, picture(c))), patternOf(p), tintOf(p)) : '',
        carve(el('span.caption', {}, el('h3', {}, title), el('p', {}, text)), 'plaque')
      )
    );
  });
}

// ---------- one project ----------

const liked = {
  get: (id) => {
    try {
      return localStorage.getItem(`liked-${id}`) === '1';
    } catch {
      return false;
    }
  },
  set: (id, on) => {
    try {
      on ? localStorage.setItem(`liked-${id}`, '1') : localStorage.removeItem(`liked-${id}`);
    } catch {}
  }
};

function likeButton(p) {
  const text = el('span');
  const b = el('button.like', { type: 'button' });
  b.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C5 15.5 3 12 3 8.7A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 9 1.7c0 3.3-2 6.8-9 11.8Z"/></svg>';
  b.append(text);
  const show = () => {
    const on = liked.get(p.id);
    b.setAttribute('aria-pressed', on);
    text.textContent = `${on ? 'Liked' : 'Like this project'}${p.likes ? ` · ${p.likes}` : ''}`;
  };
  b.onclick = async () => {
    const on = !liked.get(p.id);
    b.disabled = true;
    try {
      p.likes = (await call(`projects/${p.id}/like`, on ? 'POST' : 'DELETE')).likes;
      liked.set(p.id, on);
    } catch {}
    b.disabled = false;
    show();
  };
  show();
  return b;
}

function drawProject(p) {
  const items = gallery(p);
  const stage = el('div.stage');
  stage.style.background = p.backdrop;
  carve(stage, 'plaque', tintOf(p));
  delete stage.dataset.small;
  stage.style.setProperty('--cols', Math.min(p.columns, items.length));
  items.forEach((c, i) => {
    const b = el('button', { type: 'button' }, picture(c, `${p.title}, design ${i + 1} of ${items.length}`, p.columns < 3 || items.length < 3));
    b.onclick = () => openViewer(p.title, items, i);
    stage.append(b);
  });
  const at = projects.indexOf(p);
  const next = [1, 2, 3].map((k) => projects[(at + k) % projects.length]);
  const section = SECTIONS.find((s) => s.id === p.section);
  $('project').replaceChildren(
    el(
      'div.wrap',
      {},
      el('a.back', { href: '#work' }, '← All work'),
      el('p.kind', {}, [section?.title, p.company, p.client, count(p)].filter((x, i, a) => x && a.indexOf(x) === i).join(' · ')),
      el(
        'div.intro',
        {},
        el('div', {}, carve(el('h1', { tabIndex: -1 }, p.title), 'text'), el('p.lead', {}, p.description)),
        isLive() ? likeButton(p) : ''
      ),
      stage,
      carve(el('div.frieze', { ariaHidden: 'true' }), 'band'),
      carve(el('h2.more', {}, 'More designs'), 'text'),
      cards(next)
    )
  );
}

function route(first) {
  const id = location.hash.slice(1);
  const p = projects.find((x) => x.id === id);
  const wasHome = $('project').hidden;
  if (p && wasHome && !first) returnTo = scrollY;
  const jump = (y) => scrollTo({ top: y, behavior: 'instant' });
  if (!p && wasHome) {
    if (first && id) document.getElementById(id)?.scrollIntoView();
    return;
  }
  swap(() => {
    $('home').hidden = !!p;
    $('project').hidden = !p;
    document.title = p ? `${p.title} by Srihari` : 'Srihari portfolio';
    if (p) {
      drawProject(p);
      jump(0);
      if (!first) $('project').querySelector('h1').focus({ preventScroll: true });
      if (isLive()) call(`projects/${p.id}/view`).catch(() => {});
    } else if (id === 'work' && returnTo) jump(returnTo);
    else (document.getElementById(id) || document.body).scrollIntoView({ behavior: 'instant' });
  });
}

// ---------- contact form ----------

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const data = Object.fromEntries(new FormData(form));
  const say = (t) => ($('status').textContent = t);
  let bad;
  for (const id of ['name', 'email', 'message']) {
    const ok = $(id).value.trim() && $(id).checkValidity();
    $(id).setAttribute('aria-invalid', !ok);
    if (!ok) bad ??= $(id);
  }
  if (bad) {
    say(bad.id === 'email' && bad.value ? 'Please check your email address.' : 'Please fill in your name, email and message.');
    return bad.focus();
  }
  if (!isLive()) {
    const link = el(
      'a',
      { href: `mailto:${EMAIL}?subject=${encodeURIComponent(data.topic)}&body=${encodeURIComponent(`${data.message}\n\n${data.name}`)}` },
      EMAIL
    );
    // Without the backend the visitor's own mail app sends the message.
    $('status').replaceChildren('Your mail app opens with this message, ready to send. If it does not, write to ', link, '.');
    link.click();
    return;
  }
  $('send').disabled = true;
  say('Sending…');
  try {
    await call('messages', 'POST', data);
    form.reset();
    celebrate();
    say('Thank you, your message has arrived. I will reply by email.');
  } catch (err) {
    say(err.message);
  }
  $('send').disabled = false;
});

drawContacts();
loadProjects().then(
  (list) => {
    projects = list;
    drawWork();
    startScenes(
      posters(),
      (id) => (location.hash = id),
      (id) => projects.find((p) => p.id === id)
    );
    drawText();
    route(true);
    addEventListener('hashchange', () => route(false));
  },
  () => ($('sections').textContent = 'The work could not load. Please refresh the page.')
);
