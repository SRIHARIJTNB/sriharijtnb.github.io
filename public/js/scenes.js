// The live scenes. Each one reads how far its section has been scrolled and draws that moment.
import { buildStone } from './stone.js';
import { buildWall } from './wall.js';

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const part = (p, from, to) => ease(clamp((p - from) / (to - from))); // how much of from..to is done
const settle = (t) => 1 - (1 - t) ** 4;
const TURN = Math.PI * 2;

// Where the pointer is, from -1 to 1. The lamp and the camera follow it.
const look = { x: 0, y: 0 };
const aim = { x: 0, y: 0 };

// 0 when a pinned section reaches the top, 1 when it lets go; null while it is off screen.
function progress(section) {
  const r = section.getBoundingClientRect();
  if (!r.height || r.bottom < 0 || r.top > innerHeight) return null;
  return clamp((64 - r.top) / Math.max(1, r.height - innerHeight));
}

// Splits text into words and letters that can move by themselves. Screen readers still get the whole text.
function split(node) {
  const text = node.textContent;
  const letters = [];
  node.replaceChildren();
  const read = document.createElement('span');
  read.className = 'read-only';
  read.textContent = text;
  const show = document.createElement('span');
  show.setAttribute('aria-hidden', 'true');
  text.split(' ').forEach((w, n) => {
    if (n) show.append(' ');
    const word = document.createElement('span');
    word.className = 'word';
    for (const ch of w) {
      const i = document.createElement('i');
      i.textContent = ch;
      i.style.setProperty('--i', letters.length);
      letters.push(i);
      word.append(i);
    }
    show.append(word);
  });
  node.append(read, show);
  return letters;
}

// Letters come in one after another from below and leave upwards.
function riseLetters(letters, s) {
  letters.forEach((l, i) => {
    const e = settle(clamp(s * 2 - i / letters.length));
    l.style.opacity = clamp(e * 1.6);
    l.style.transform = `translateY(${(1 - e) * 70}%) rotate(${(1 - e) * 10}deg)`;
  });
}

let partyStart = 0;
export const celebrate = () => (partyStart = performance.now());

export function startScenes(posters, open, project) {
  const scenes = [temple(posters, open), wheel(posters, open, project), phone(), tower(), lamps()];
  const stone = buildStone({ calm });
  if (!stone) headings();
  addEventListener('pointermove', (e) => {
    aim.x = (e.clientX / innerWidth) * 2 - 1;
    aim.y = (e.clientY / innerHeight) * 2 - 1;
  });
  const frame = (now) => {
    look.x = mix(look.x, aim.x, 0.06);
    look.y = mix(look.y, aim.y, 0.06);
    $('read').style.setProperty('--read', clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)));
    for (const scene of scenes) scene(now);
    stone?.(now, look);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// ---------- 1. The wall: gods are carved out of the granite, and posters circle the last one ----------

function temple(posters, open) {
  const section = $('top');
  const canvas = $('wall');
  const wanted = [
    'asal',
    'outworks',
    'ads',
    'trading',
    'poptopia',
    'deepseek',
    'growth',
    'summer',
    'community',
    'brightchamps',
    'bqpsocial',
    'diwali'
  ];
  const first = wanted.map((id) => posters.find((p) => p.id === id)).filter(Boolean);
  const list = [...first, ...posters.filter((p) => !first.includes(p))];
  const headline = split($('headline'));
  const still = () => {
    section.classList.add('plain');
    section.style.setProperty('--p', 1);
    $('pitch').classList.add('in');
    riseLetters(headline, 1);
  };
  let world;
  try {
    world = buildWall(canvas, list, { calm, small: innerWidth < 760 });
  } catch {
    still();
    return () => {};
  }
  let begun = calm || scrollY > innerHeight * 0.5 ? -9 : null; // when the chisel starts on the greeting, in seconds
  let broken = false;
  const start = performance.now() / 1000;
  world.first.then(
    () => (begun ??= Math.max(performance.now() / 1000 - start, 0.6)),
    () => {
      broken = true;
      still();
    }
  );

  if (!matchMedia('(hover: hover)').matches) $('hint').textContent = 'Scroll to walk along the wall.';
  let down = null;
  let touched = false;
  canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  canvas.addEventListener('click', (e) => {
    const id = down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 8 && world.hit(e.clientX, e.clientY);
    if (id) open(id);
  });
  let checked = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    touched = true;
    if (performance.now() - checked < 90) return;
    checked = performance.now();
    canvas.style.cursor = world.hit(e.clientX, e.clientY) ? 'pointer' : '';
  });

  const chapters = [...section.querySelectorAll('.chapter')].map((node) => ({
    node,
    letters: split(node.querySelector('h2')),
    from: +node.dataset.from,
    to: +node.dataset.to
  }));
  let smooth = null;
  return (now) => {
    const raw = progress(section);
    if (raw === null || broken) return;
    smooth = calm ? 1 : smooth === null ? raw : mix(smooth, raw, 0.1);
    const p = smooth;
    const t = calm ? 3 : now / 1000 - start;
    world.draw(p, t, begun === null ? 0 : clamp((t - begun) / 3.2), calm ? { x: 0, y: 0 } : look, touched);
    $('hint').style.opacity = clamp(t - 3) * (1 - part(p, 0.01, 0.04));

    for (const c of chapters) {
      const show = clamp((p - c.from) / 0.05) * clamp((c.to - p) / 0.02);
      c.node.style.visibility = show > 0 && !calm ? 'visible' : 'hidden';
      if (show <= 0) continue;
      c.node.style.setProperty('--show', show.toFixed(3));
      riseLetters(c.letters, show);
    }
    $('pitch').classList.toggle('in', p > 0.9);
    section.style.setProperty('--p', p.toFixed(4));
    riseLetters(headline, clamp((p - 0.915) / 0.05));
  };
}

// ---------- 2. A chariot wheel with a design at the end of every spoke ----------

function wheelArt() {
  const spokes = 12;
  const at = (a, r) => `${(500 + Math.sin(a) * r).toFixed(1)} ${(500 - Math.cos(a) * r).toFixed(1)}`;
  const dots = (n, r, size) =>
    Array.from({ length: n }, (_, i) => `<circle cx="${at((i / n) * TURN, r).replace(' ', '" cy="')}" r="${size}"/>`).join('');
  const petals = (n, r1, r2, w) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TURN;
      return `<path d="M${at(a - w, r1)}Q${at(a - w * 1.1, (r1 + r2) / 2)} ${at(a, r2)}Q${at(a + w * 1.1, (r1 + r2) / 2)} ${at(a + w, r1)}z"/>`;
    }).join('');
  const bars = Array.from(
    { length: spokes },
    (_, i) =>
      `<g transform="rotate(${(i / spokes) * 360} 500 500)"><path d="M490 400 482 330 490 300 484 235 492 200 488 118h24l-4 82 8 35-6 65 8 30-8 70z"/><circle cx="500" cy="265" r="25"/><circle cx="500" cy="265" r="13" class="cut"/><circle cx="500" cy="265" r="6"/></g>`
  ).join('');
  return `<svg viewBox="0 0 1000 1000"><style>.g{fill:#e0ab3f}.l{fill:none;stroke:#e0ab3f}.cut{fill:#04382a}</style>
    <circle cx="500" cy="500" r="432" fill="none" stroke="#04382a" stroke-width="96"/>
    <circle cx="500" cy="500" r="484" class="l" stroke-width="12"/><circle cx="500" cy="500" r="466" class="l" stroke-width="3"/><circle cx="500" cy="500" r="384" class="l" stroke-width="10"/>
    <g class="g">${petals(48, 392, 420, 0.045)}${dots(72, 452, 6)}${dots(48, 436, 3)}${bars}${petals(24, 106, 142, 0.1)}</g>
    <circle cx="500" cy="500" r="104" class="g"/><circle cx="500" cy="500" r="88" class="cut"/><g class="g">${petals(12, 36, 80, 0.2)}</g><circle cx="500" cy="500" r="30" class="g"/><circle cx="500" cy="500" r="14" class="cut"/></svg>`;
}

function wheel(posters, open, project) {
  const section = $('ther');
  const pin = $('ther-pin');
  const box = $('wheel');
  const plate = $('plate');
  box.innerHTML = wheelArt();
  const art = box.firstElementChild;
  // One design from each project, so the plate always has something new to say.
  const list = [...new Map(posters.map((p) => [p.id, p])).values()].slice(0, 24);
  const n = list.length;
  let moved = 0;
  const cards = list.map((p) => {
    const card = document.createElement('div');
    card.className = 'poster';
    const img = new Image(p.w, p.h);
    img.src = p.thumb;
    img.alt = '';
    img.draggable = false;
    card.append(img);
    card.onclick = () => moved < 6 && open(p.id);
    pin.append(card);
    return { card, ratio: p.h / p.w, title: project(p.id)?.title || '' };
  });
  let turn = 0;
  let push = 0;
  let from = null;
  pin.addEventListener('pointerdown', (e) => {
    from = e.clientX;
    moved = 0;
  });
  addEventListener('pointermove', (e) => {
    if (from === null) return;
    push = (e.clientX - from) * 0.0016;
    turn += push;
    moved += Math.abs(e.clientX - from);
    from = e.clientX;
  });
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => (from = null));
  let smooth = 0;
  let shown = -1;
  return () => {
    const raw = progress(section);
    if (raw === null) return;
    const W = pin.clientWidth;
    const H = pin.clientHeight;
    const small = W < 760;
    if (from === null) {
      turn += push + (calm ? 0 : 0.0006);
      push *= 0.95;
    }
    smooth = calm ? 0 : mix(smooth, raw, 0.1);
    const roll = turn - smooth * TURN * 0.95;
    // A wheel wider than the screen; its hub sits near the lower edge.
    const R = small ? H * 0.52 : Math.min(H * 0.78, W * 0.42);
    const cx = W / 2;
    const cy = small ? H * 0.74 : H * 0.99;
    const size = R * 1.72;
    box.style.width = box.style.height = `${size}px`;
    box.style.transform = `translate(${cx - size / 2}px, ${cy - size / 2}px)`;
    art.style.transform = `rotate(${roll}rad)`;
    let best = 0;
    let close = 9;
    cards.forEach(({ card, ratio }, i) => {
      const a = (i / n) * TURN + roll;
      const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); // distance from the top of the wheel
      if (off < close) {
        close = off;
        best = i;
      }
      const top = ease(clamp(1 - off / 0.34));
      const tall = R * mix(small ? 0.24 : 0.23, small ? 0.46 : 0.5, top);
      const wide = Math.min(tall / ratio, tall * 1.5);
      const x = cx + Math.sin(a) * R * mix(1, 1.06, clamp(off));
      const y = cy - Math.cos(a) * R + top * R * 0.08;
      card.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${Math.sin(a) * 26}deg) scale(${wide / 200})`;
      card.style.zIndex = Math.round(10 + top * 200 + Math.cos(a) * 5);
      card.style.visibility = off < 1.9 ? 'visible' : 'hidden';
    });
    if (best !== shown) {
      shown = best;
      plate.textContent = cards[best].title;
      if (!calm) plate.animate([{ clipPath: 'inset(0 50%)' }, { clipPath: 'inset(0 0%)' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  };
}

// ---------- 3. The Cendrol phone turns around, comes apart into its layers and closes again ----------

function phone() {
  const stage = $('phone').closest('.phone-stage');
  const layers = [...$('phone').children];
  const facts = [...$('facts').children];
  let smooth = 0;
  return (now) => {
    const r = stage.getBoundingClientRect();
    if (!r.height || r.bottom < 0 || r.top > innerHeight) return;
    const p = clamp((innerHeight * 0.9 - r.top) / (innerHeight * 0.55 + r.height));
    smooth = calm ? 0.6 : mix(smooth, p, 0.1);
    const sway = calm ? 0 : Math.sin(now / 1400) * 4;
    const apart = Math.sin(clamp((smooth - 0.3) / 0.62) * Math.PI) ** 0.8;
    const face = mix(-190, 0, part(smooth, 0, 0.34)) + mix(26, -30, smooth);
    $('phone').style.transform = `rotateX(${apart * 20}deg) rotateY(${face + sway}deg) rotateZ(${apart * -8}deg)`;
    const gap = Math.min(80, r.width * 0.15);
    layers.forEach((l, i) => (l.style.transform = `translateZ(${(i - 2) * (gap * apart + 2)}px)`));
    facts.forEach((f, i) => f.classList.toggle('now', !calm && i === clamp(Math.floor(p * 3), 0, 2)));
  };
}

// ---------- 4. A temple tower (gopuram) that builds itself storey by storey ----------

function tower() {
  const svg = $('gopuram');
  const section = $('about');
  const gold = '#eebf55';
  const storeys = 7;
  let y = 740;
  let html = '';
  const block = (x, top, w, h, fill = '#0a5a42') =>
    `<rect x="${x}" y="${top}" width="${w}" height="${h}" fill="${fill}" stroke="${gold}" stroke-width="2.5"/>`;
  // Ground floor with the gateway
  html += `<g>${block(40, y - 150, 520, 150)}${block(28, y - 14, 544, 14, '#0f6b4e')}${block(28, y - 164, 544, 16, '#0f6b4e')}
    <path d="M250 ${y - 14}v-86q0-34 50-34t50 34v86z" fill="#02241a" stroke="${gold}" stroke-width="3"/><path d="M300 ${y - 14}v-116" stroke="${gold}" stroke-width="2"/>
    ${[78, 128, 178, 398, 448, 498].map((x) => `<path d="M${x} ${y - 16}v-120M${x + 24} ${y - 16}v-120M${x - 5} ${y - 138}h34" stroke="${gold}" stroke-width="3" fill="none"/><circle cx="${x + 12}" cy="${y - 80}" r="6" fill="${gold}"/>`).join('')}</g>`;
  y -= 164;
  for (let i = 0; i < storeys; i++) {
    const w = 460 - i * 50;
    const h = 64 - i * 3.5;
    const x = 300 - w / 2;
    const count = Math.max(3, 9 - i);
    const step = w / count;
    let bits = '';
    for (let k = 0; k < count; k++) {
      const cx = x + step * (k + 0.5);
      const s = h / 64;
      const mid = Math.abs(k - (count - 1) / 2) < 0.6;
      bits += `<path d="M${cx - 13 * s} ${y - 6}v${-24 * s}q0-${16 * s} ${13 * s}-${18 * s}q${13 * s} ${2 * s} ${13 * s} ${18 * s}v${24 * s}z" fill="${mid ? '#02241a' : '#0f6b4e'}" stroke="${gold}" stroke-width="2"/>`;
      bits += mid
        ? ''
        : `<circle cx="${cx}" cy="${y - 6 - 22 * s}" r="${5 * s}" fill="${gold}"/><path d="M${cx - 6 * s} ${y - 6}q${6 * s}-${20 * s} ${12 * s} 0z" fill="${gold}"/>`;
    }
    html += `<g>${block(x, y - h, w, h)}${bits}<path d="M${x - 14} ${y - h}q14-3 16-16h${w - 4}q2 13 16 16z" fill="#0f6b4e" stroke="${gold}" stroke-width="2.5"/>${Array.from({ length: count + 1 }, (_, k) => `<circle cx="${x + (w * k) / count}" cy="${y - h - 6}" r="3.4" fill="${gold}"/>`).join('')}</g>`;
    y -= h + 14;
  }
  // Barrel roof and its row of finials
  html += `<g><path d="M212 ${y}q-14-56 34-62h108q48 6 34 62z" fill="#0f6b4e" stroke="${gold}" stroke-width="3"/><path d="M262 ${y}q0-44 38-46 38 2 38 46z" fill="#02241a" stroke="${gold}" stroke-width="3"/><circle cx="300" cy="${y - 18}" r="8" fill="${gold}"/></g><g>${[248, 274, 300, 326, 352].map((x) => `<path d="M${x - 7} ${y - 62}h14l-3-7q9-7 2-16l-4-4-2-13-2 13-4 4q-7 9 2 16z" fill="${gold}"/>`).join('')}</g>`;
  svg.innerHTML = html;
  const pieces = [...svg.children];
  let smooth = 0;
  return () => {
    const r = section.getBoundingClientRect();
    if (!r.height || r.bottom < 0 || r.top > innerHeight) return;
    const path = innerWidth < 960 ? innerHeight * 0.7 : r.height * 0.55;
    smooth = calm ? 1 : mix(smooth, clamp((innerHeight * 0.7 - r.top) / path), 0.1);
    pieces.forEach((g, i) => {
      const s = clamp(smooth * (pieces.length + 1.2) - i);
      const e = calm ? 1 : settle(clamp(s));
      g.style.opacity = clamp(s * 4);
      g.style.transform = `translateY(${(1 - e) * -130}px)`;
    });
  };
}

// ---------- 5. A row of oil lamps that light up one after another ----------

function lamps() {
  const section = $('contact');
  const canvas = $('lamps');
  const sparks = [];
  let smooth = 0;
  return (now) => {
    const r = section.getBoundingClientRect();
    if (!r.height || r.bottom < 0 || r.top > innerHeight) return;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * ratio) || canvas.height !== Math.round(H * ratio)) {
      canvas.width = Math.round(W * ratio);
      canvas.height = Math.round(H * ratio);
    }
    const c = canvas.getContext('2d');
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, W, H);
    const t = calm ? 1 : now / 1000;
    const party = partyStart ? clamp(1 - (now - partyStart) / 5000) : 0;
    const n = W < 760 ? 5 : 11;
    const s = Math.min(W / n / 130, 1.05);
    smooth = calm ? 1 : mix(smooth, clamp((innerHeight * 1.05 - (r.bottom - H * 0.12)) / (innerHeight * 0.28)), 0.1);
    for (let i = 0; i < n; i++) {
      const x = (W * (i + 0.5)) / n;
      const y = H - 46 * s;
      const on = ease(clamp(smooth * (n + 1) - i));
      const wind = Math.sin(t * 3 + i * 1.3) * 3 + look.x * 5;
      if (on > 0) {
        const far = (150 + party * 130 + Math.sin(t * 9 + i * 2) * 7) * s * on;
        const g = c.createRadialGradient(x, y - 40 * s, 0, x, y - 40 * s, far);
        g.addColorStop(0, 'rgba(255,190,80,.5)');
        g.addColorStop(1, 'rgba(255,150,40,0)');
        c.fillStyle = g;
        c.fillRect(x - far, y - 40 * s - far, far * 2, far * 2);
        const tall = (46 + party * 60 + Math.sin(t * 11 + i) * 4) * s * on;
        for (const [size, colour] of [
          [1, '#ff9a2e'],
          [0.66, '#ffd25e'],
          [0.34, '#fffbe6']
        ]) {
          c.beginPath();
          c.moveTo(x, y - 6 * s);
          c.bezierCurveTo(x - 17 * s * size, y - 14 * s, x - 9 * s * size, y - 6 * s - tall * size * 0.6, x + wind * size, y - 6 * s - tall * size);
          c.bezierCurveTo(x + 9 * s * size, y - 6 * s - tall * size * 0.6, x + 17 * s * size, y - 14 * s, x, y - 6 * s);
          c.fillStyle = colour;
          c.fill();
        }
      }
      // the clay lamp, edged in gold
      c.beginPath();
      c.moveTo(x - 46 * s, y - 6 * s);
      c.quadraticCurveTo(x, y + 8 * s, x + 46 * s, y - 6 * s);
      c.quadraticCurveTo(x + 32 * s, y + 30 * s, x, y + 32 * s);
      c.quadraticCurveTo(x - 32 * s, y + 30 * s, x - 46 * s, y - 6 * s);
      c.fillStyle = '#a8742a';
      c.fill();
      c.strokeStyle = '#eebf55';
      c.lineWidth = 3 * s;
      c.stroke();
      if (!calm && on > 0.9 && Math.random() < 0.02 + party * 0.35)
        sparks.push({ x, y: y - 40 * s, vx: (Math.random() - 0.5) * 1.6, vy: -1 - Math.random() * 2 - party * 3, life: 1 });
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const k = sparks[i];
      k.x += k.vx + Math.sin(t * 3 + i) * 0.3;
      k.y += k.vy;
      k.life -= 0.009;
      if (k.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      c.fillStyle = `rgba(255,205,100,${k.life})`;
      c.beginPath();
      c.arc(k.x, k.y, 2.4 * k.life + 0.4, 0, TURN);
      c.fill();
    }
  };
}

// Large headings rise into place letter by letter when they come into view.
function headings() {
  if (calm) return;
  const io = new IntersectionObserver(
    (seen) =>
      seen.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        io.unobserve(e.target);
      }),
    { threshold: 0.2 }
  );
  document.querySelectorAll('#home h2').forEach((h) => {
    if (h.closest('.chapter')) return;
    split(h);
    h.classList.add('flip');
    io.observe(h);
  });
}
