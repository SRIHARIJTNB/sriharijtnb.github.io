// Full-screen viewer: swipe, arrow keys or buttons to move, click a design to zoom.
const $ = (id) => document.getElementById(id);
const dialog = $('viewer');
const reel = $('reel');
let title = '';
let at = 0;

const slides = () => [...reel.children];

function show() {
  $('v-count').textContent = `${title} · ${at + 1} of ${reel.children.length}`;
  $('v-zoom').textContent = reel.children[at]?.classList.contains('zoom') ? 'Zoom out' : 'Zoom in';
  $('v-prev').hidden = at === 0;
  $('v-next').hidden = at === reel.children.length - 1;
}

function go(n, behavior) {
  at = Math.max(0, Math.min(reel.children.length - 1, n));
  reel.scrollTo({ left: at * reel.clientWidth, behavior: behavior || (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth') });
  show();
}

function zoom() {
  reel.children[at].classList.toggle('zoom');
  show();
}

export function openViewer(name, pieces, start) {
  title = name;
  reel.replaceChildren(
    ...pieces.map((c, i) => {
      const box = document.createElement('div');
      const img = new Image(c.w, c.h);
      img.style.setProperty('--w', `${c.w}px`);
      img.loading = 'lazy';
      img.alt = `${name}, design ${i + 1} of ${pieces.length}`;
      img.src = c.src;
      img.onclick = zoom;
      box.append(img);
      return box;
    })
  );
  dialog.showModal();
  document.documentElement.style.overflow = 'hidden';
  go(start, 'instant');
}

reel.addEventListener('scrollend', () => {
  const n = Math.round(reel.scrollLeft / reel.clientWidth);
  if (n !== at) slides()[at]?.classList.remove('zoom');
  at = n;
  show();
});
dialog.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    go(at + (e.key === 'ArrowRight' ? 1 : -1));
  }
});
dialog.addEventListener('close', () => (document.documentElement.style.overflow = ''));
addEventListener('hashchange', () => dialog.open && dialog.close());
addEventListener('resize', () => dialog.open && go(at, 'instant'));
$('v-prev').onclick = () => go(at - 1);
$('v-next').onclick = () => go(at + 1);
$('v-zoom').onclick = zoom;
$('v-close').onclick = () => dialog.close();
