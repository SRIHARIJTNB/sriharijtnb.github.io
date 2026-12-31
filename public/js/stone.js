// The stone wall behind the rest of the page. Every element with data-carve gets its frame, plaque or gold
// lettering cut into the wall right behind it, and the lamp from the opening keeps lighting it.
import * as THREE from './vendor/three.min.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const EDGE = 170; // the canvas reaches this far past the screen, so fast scrolling never shows its end

// Baked carvings (sculpting/relief.py): the picture, and where its recess is, as shares of the width and height.
const inner = (w, h, side, top, bottom) => [side / w, top / h, 1 - side / w, 1 - bottom / h];
const CARVINGS = {
  tower: { file: 'gopuram', recess: [0, 0, 0, 0], gold: 0.106 },
  arch: { file: 'arch', recess: [0.133, 0.107, 0.867, 0.893], round: 1 },
  wide: { file: 'frame-wide', recess: inner(3.2, 1.596, 0.15, 0.226, 0.136) }
};
for (const k of ['rays', 'lotus', 'lattice', 'scales', 'knots', 'waves'])
  CARVINGS[k] = { file: `frame-${k}`, recess: inner(2.1, 1.7195, 0.145, 0.226, 0.136) };

const VERTEX = `
  uniform vec4 uRect; uniform vec4 uView; varying vec2 vP; varying vec2 vUv;
  void main() {
    vUv = uv;
    vP = uRect.xy + vec2(uv.x, 1. - uv.y) * uRect.zw;
    vec2 q = (vP - uView.xy) / uView.zw;
    gl_Position = vec4(q.x * 2. - 1., 1. - q.y * 2., 0., 1.);
  }`;

const SHARED = `
  uniform vec4 uRect; uniform float uTile; uniform vec3 uLamp; uniform float uFlicker; uniform float uCut; uniform vec3 uTint;
  uniform sampler2D uWall; uniform sampler2D uWallN; uniform sampler2D uGrain; uniform sampler2D uMap;
  varying vec2 vP; varying vec2 vUv;
  float grit(vec2 p) { return sin(p.x * .11 + sin(p.y * .083) * 2.) * .5 + sin(p.y * .17 + sin(p.x * .13) * 1.7) * .5; }
  vec2 tile() { return vec2(vP.x, -vP.y) / uTile; }
  // Lamp light, a little sky, and the shine of polished places. Up is positive y here.
  vec3 lit(vec3 colour, vec3 n, float ao, float gloss) {
    vec3 d = vec3(uLamp.x - vP.x, vP.y - uLamp.y, uLamp.z);
    vec3 l = normalize(d);
    float fall = 1. / (1. + dot(d.xy, d.xy) / 52000.);
    float s = max(dot(n, l), 0.);
    float shine = pow(max(dot(n, normalize(l + vec3(0., 0., 1.))), 0.), 30.) * gloss;
    vec3 light = vec3(.115, .11, .088) + vec3(.33, .31, .235) * max(dot(n, normalize(vec3(-.5, .75, .5))), 0.);
    light += vec3(1., .72, .42) * uFlicker * fall * (s * 1.25 + shine);
    return colour * light * ao * 1.5;
  }
  void done(vec3 c) { gl_FragColor = vec4(c, 1.); }`;
const END = `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
// Mixes the uncut wall and the finished carving; the edge of the cut is fresh, bright stone.
const CHISEL = `
  void chisel(vec3 colour, vec3 n, float ao, float gloss, vec3 extra, float c) {
    vec3 wall = texture2D(uWall, tile()).rgb;
    vec3 wn = texture2D(uWallN, tile()).xyz * 2. - 1.;
    float line = c * (1. - c) * 4.;
    vec3 a = mix(mix(wall, colour, c), vec3(.62, .52, .4), line * .7);
    vec3 r = lit(a, normalize(mix(wn, n, c)), mix(1., ao, c), mix(.25, gloss, c)) + extra * c + vec3(1., .55, .2) * line * .05;
    gl_FragColor = vec4(r, 1.);
  }
  float outward(vec2 at) {
    float d = length((at - .5) * uRect.zw) / length(uRect.zw * .5);
    return smoothstep(-.02, .05, uCut * 1.2 - d - grit(vP) * .04);
  }`;

const WALL = `${SHARED}
  void main() {
    done(lit(texture2D(uWall, tile()).rgb, texture2D(uWallN, tile()).xyz * 2. - 1., 1., .25));${END}`;

const BAND = `${SHARED} uniform sampler2D uMapN;
  void main() {
    vec2 at = vec2(vP.x / (uRect.w * 3.2), vUv.y);
    done(lit(texture2D(uMap, at).rgb, texture2D(uMapN, at).xyz * 2. - 1., 1., .35));${END}`;

const RELIEF = `${SHARED} uniform vec4 uRecess; uniform float uRound; uniform float uGold; ${CHISEL}
  void main() {
    vec3 t = texture2D(uMap, vUv).rgb;
    vec3 n = vec3(t.xy * 2. - 1., 0.); n.z = sqrt(max(1. - dot(n.xy, n.xy), .02));
    vec3 stone = texture2D(uGrain, tile() * 2.4).rgb * 1.02;
    vec2 at = vec2(vUv.x, 1. - vUv.y);
    // distance inside the recess, in pixels
    vec2 a = (at - uRecess.xy) * uRect.zw, b = (uRecess.zw - at) * uRect.zw;
    float inside = min(min(a.x, b.x), min(a.y, b.y));
    float r = (uRecess.z - uRecess.x) * uRect.z * .5;
    vec2 m = vec2(at.x * uRect.z - (uRecess.x * uRect.z + r), at.y * uRect.w - (uRecess.y * uRect.w + r));
    if (uRound > .5 && m.y < 0.) inside = r - length(m);
    float rim = max(3., uRect.z * .009);
    float paint = smoothstep(0., 3., inside);
    float gold = uGold > 0. ? step(at.y, uGold) * step(.045, at.y) * step(abs(at.x - .5), .15) * smoothstep(.12, .3, length(n.xy)) : smoothstep(-rim - 1., -rim, inside) * (1. - smoothstep(-1., 0., inside));
    float grey = dot(stone, vec3(.33));
    vec3 colour = mix(stone, uTint * (.35 + grey * 1.5), paint * .8);
    colour = mix(colour, vec3(.98, .56, .12), gold);
    // a small light of the project's own colour under the lintel
    vec3 d = vec3((.5 - at.x) * uRect.z * .7, (at.y - uRecess.y) * uRect.w, uRect.w * .3);
    float glow = max(dot(n, normalize(d)), 0.) / (1. + dot(d, d) / (uRect.w * uRect.w * .3));
    vec3 extra = colour * gold * .3 + colour * mix(vec3(1., .85, .62), uTint + .25, .5) * glow * paint * 1.5 * t.b + colour * gold * (.25 + .5 * max(n.y, 0.));
    float c = uGold > 0. ? smoothstep(-.02, .03, uCut * 1.1 - vUv.y - grit(vP) * .02) : outward(vUv);
    chisel(colour, n, t.b, mix(.4, 1.8, max(gold, paint * .3)), extra, c);${END}`;

// A polished plaque of any size: a moulding, a row of beads and a dark green face.
const PLAQUE = `${SHARED} uniform float uBeads; ${CHISEL}
  float inset(vec2 p) {
    vec2 h = uRect.zw * .5; vec2 q = abs(p - uRect.xy - h) - h + 7.;
    return 7. - length(max(q, 0.)) - min(max(q.x, q.y), 0.);
  }
  float height(vec2 p) {
    float d = inset(p);
    float z = smoothstep(0., 5., d) * 5.;
    if (uBeads < .5) return z - smoothstep(9., 13., d) * 6.;
    vec2 a = p - uRect.xy, b = uRect.zw - a;
    bool level = min(a.y, b.y) < min(a.x, b.x);
    float along = level ? a.x : a.y, size = (level ? uRect.z : uRect.w) - 34.;
    float step_ = size / floor(size / 15. + .5);
    float s = (fract((along - 17.) / step_ + .5) - .5) * step_, e = d - 17.;
    z += sqrt(max(0., 36. - s * s - e * e)) - smoothstep(8., 10., d) * 2.5;
    return z + smoothstep(23., 25., d) * 3.5 - smoothstep(29., 35., d) * 9.;
  }
  void main() {
    float d = inset(vP), face = uBeads > .5 ? 33. : 12.;
    float h = height(vP);
    vec3 n = normalize(vec3(h - height(vP + vec2(1., 0.)), height(vP + vec2(0., 1.)) - h, 1.1));
    vec3 grain = texture2D(uGrain, tile() * 2.4).rgb;
    float in_ = smoothstep(face - 2., face, d);
    float gold = smoothstep(face - 7., face - 6., d) * (1. - smoothstep(face - 2.5, face - 1.5, d));
    vec3 colour = mix(mix(grain, vec3(.98, .56, .12), gold), uTint * (.75 + dot(grain, vec3(.6))), in_);
    float ao = mix(1., .72 + .28 * smoothstep(face, face + 22., d), in_);
    vec3 streak = colour * in_ * .06 * (1. + sin(vP.x * .012 + vP.y * .02));
    chisel(colour, n, ao, mix(mix(.4, 1.6, gold), 1.4, in_), streak + colour * gold * .55, outward(vUv));${END}`;

// Gold letters standing out of the wall. Red: rounded letters, green: sharp letters, blue: their soft shadow.
const LETTERS = `${SHARED} uniform vec2 uPixel; uniform float uSize; ${CHISEL}
  void main() {
    vec3 t = texture2D(uMap, vUv).rgb;
    float x = texture2D(uMap, vUv + vec2(uPixel.x, 0.)).r - texture2D(uMap, vUv - vec2(uPixel.x, 0.)).r;
    float y = texture2D(uMap, vUv + vec2(0., uPixel.y)).r - texture2D(uMap, vUv - vec2(0., uPixel.y)).r;
    vec3 n = normalize(vec3(-x, -y, .34));
    float c = smoothstep(-.02, .03, uCut * 1.12 - vUv.x - grit(vP) * .03);
    vec2 away = normalize(vec2(vP.x - uLamp.x, uLamp.y - vP.y) + .01) * uSize * .09;
    float dark = max(t.b, texture2D(uMap, vUv - away * uPixel).b) * c;
    vec3 wall = lit(texture2D(uWall, tile()).rgb, texture2D(uWallN, tile()).xyz * 2. - 1., 1., .25) * (1. - .78 * dark);
    vec3 grain = texture2D(uGrain, tile() * 2.4).rgb;
    vec3 gold = vec3(1., .55, .1) * (.62 + grain.r * 1.1);
    vec3 letters = lit(gold, n, 1., 1.6) + gold * (.36 + .95 * max(dot(n, normalize(vec3(-.4, .8, .4))), 0.));
    float line = c * (1. - c) * 4.;
    gl_FragColor = vec4(mix(wall, letters, t.g * c) + vec3(1., .6, .3) * line * .12 * t.b, 1.);${END}`;

const FLAME = `varying vec2 vUv; uniform float uTime; uniform float uStrong;
  void main() {
    vec2 q = vec2((vUv.x - .5) * 2., vUv.y);
    float halo = exp(-dot((vUv - vec2(.5, .3)) * vec2(3.4, 3.4), (vUv - vec2(.5, .3)) * vec2(3.4, 3.4)) * 2.2) * smoothstep(0., .2, min(min(vUv.x, 1. - vUv.x), min(vUv.y, 1. - vUv.y)) * 2.);
    float y = clamp((vUv.y - .2) / .38, 0., 1.);
    float x = (vUv.x - .5 - sin(uTime * 7. + y * 3.) * .012 * y) / .105;
    float w = sqrt(y) * (1. - y) * 2.3;
    float f = smoothstep(w, w * .35, abs(x)) * step(.001, y) * step(y, .999);
    vec3 c = mix(vec3(1., .42, .06), vec3(1., .93, .66), smoothstep(w * .8, 0., abs(x)) * (1. - y * .7));
    gl_FragColor = vec4(c * f + vec3(1., .5, .14) * halo * .34, 1.) * uStrong;
  }`;

export function buildStone({ calm }) {
  const home = document.createElement('div');
  home.id = 'stone';
  home.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  home.append(canvas);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  document.body.prepend(home);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.sortObjects = true;
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const square = new THREE.PlaneGeometry(1, 1);

  const loader = new THREE.TextureLoader();
  const loaded = {};
  const load = (file, colour = false) =>
    (loaded[file] ??= new Promise((done, fail) => {
      const t = loader.load(`wall/${file}.webp`, done, undefined, fail);
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
    }));
  const shared = {
    uView: { value: new THREE.Vector4() },
    uTile: { value: 620 },
    uLamp: { value: new THREE.Vector3(0, 0, 95) },
    uFlicker: { value: 1 },
    uTime: { value: 0 },
    uWall: { value: null },
    uWallN: { value: null },
    uGrain: { value: null }
  };
  const EMERALD = new THREE.Color(0.012, 0.062, 0.043);
  const quad = (shader, order, own = {}) => {
    const uniforms = { ...shared, uRect: { value: new THREE.Vector4() }, uCut: { value: 1 }, uTint: { value: EMERALD }, uMap: { value: null } };
    for (const k in own) uniforms[k] = { value: own[k] };
    const m = new THREE.Mesh(
      square,
      new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: shader, depthTest: false, depthWrite: false })
    );
    m.frustumCulled = false;
    m.renderOrder = order;
    scene.add(m);
    return m;
  };
  const wall = quad(WALL, 0);
  const flame = quad(FLAME, 9, { uStrong: 1 });
  Object.assign(flame.material, { transparent: true, blending: THREE.AdditiveBlending, toneMapped: false });

  // Stone dust that falls from the chisel
  const COUNT = 150;
  const seeds = Array.from({ length: COUNT }, () => [Math.random(), Math.random(), Math.random(), Math.random()]);
  const spots = new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3);
  const dustShape = new THREE.BufferGeometry();
  dustShape.setAttribute('position', spots);
  const dust = new THREE.Points(
    dustShape,
    new THREE.ShaderMaterial({
      uniforms: { ...shared, uDot: { value: 3 } },
      vertexShader: `uniform vec4 uView; uniform float uDot; varying float vA;
        void main() { vec2 q = (position.xy - uView.xy) / uView.zw; vA = position.z; gl_PointSize = uDot * (.6 + vA); gl_Position = vec4(q.x * 2. - 1., 1. - q.y * 2., 0., 1.); }`,
      fragmentShader: 'varying float vA; void main() { if (length(gl_PointCoord - .5) > .5) discard; gl_FragColor = vec4(.82, .7, .52, vA * .85); }',
      transparent: true,
      depthTest: false,
      depthWrite: false
    })
  );
  dust.frustumCulled = false;
  dust.renderOrder = 8;
  scene.add(dust);

  // ----- one mesh for every element that asks for a carving -----
  const items = new Map();
  const drop = (item) => {
    scene.remove(item.mesh);
    if (item.kind === 'text') item.mesh.material.uniforms.uMap.value?.dispose();
    item.mesh.material.dispose();
  };
  function add(node) {
    const kind = node.dataset.carve;
    const own = node.dataset.tint ? { uTint: new THREE.Color(node.dataset.tint) } : {};
    const item = { node, kind, cut: calm ? 1 : 0, ready: true };
    if (kind === 'text') {
      item.mesh = quad(LETTERS, 5, { uPixel: new THREE.Vector2(), uSize: 1 });
      item.pad = 0;
    } else if (kind === 'plaque') item.mesh = quad(PLAQUE, 3, { uBeads: node.dataset.small === undefined ? 1 : 0, ...own });
    else if (kind === 'band') {
      item.mesh = quad(BAND, 2, { uMapN: null });
      item.cut = 1;
      item.ready = false;
      Promise.all([load('band', true), load('band-n')]).then(
        ([c, n]) => {
          item.mesh.material.uniforms.uMap.value = c;
          item.mesh.material.uniforms.uMapN.value = n;
          item.ready = true;
        },
        () => {}
      );
    } else {
      const spec = CARVINGS[kind];
      item.mesh = quad(RELIEF, 4, { uRecess: new THREE.Vector4(...spec.recess), uRound: spec.round || 0, uGold: spec.gold || 0, ...own });
      item.ready = false;
      item.start = () => {
        item.start = null;
        load(spec.file).then(
          (t) => {
            item.mesh.material.uniforms.uMap.value = t;
            item.ready = true;
          },
          () => node.classList.add('cut')
        );
      };
    }
    items.set(node, item);
  }
  let stale = true;
  function collect() {
    stale = false;
    const now = new Set(document.querySelectorAll('[data-carve]'));
    for (const [node, item] of items) {
      if (now.has(node)) continue;
      drop(item);
      items.delete(node);
    }
    now.forEach((node) => items.has(node) || add(node));
  }
  new MutationObserver(() => (stale = true)).observe(document.body, { childList: true, subtree: true });

  // Draws the words of a heading exactly where the browser put them.
  function letter(item, box) {
    const style = getComputedStyle(item.node);
    const size = parseFloat(style.fontSize);
    const key = `${item.node.textContent}|${Math.round(box.width)}|${size}`;
    if (item.key === key) return;
    item.key = key;
    const sharp = Math.min(2, Math.max(1.5, devicePixelRatio || 1));
    const pad = (item.pad = Math.ceil(size * 0.4));
    const c = document.createElement('canvas');
    c.width = Math.ceil((box.width + pad * 2) * sharp);
    c.height = Math.ceil((box.height + pad * 2) * sharp);
    const g = c.getContext('2d');
    g.fillRect(0, 0, c.width, c.height);
    const words = [];
    const walk = document.createTreeWalker(item.node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walk.nextNode()) {
      for (const m of walk.currentNode.data.matchAll(/\S+/g)) {
        range.setStart(walk.currentNode, m.index);
        range.setEnd(walk.currentNode, m.index + m[0].length);
        words.push([m[0], range.getBoundingClientRect()]);
      }
    }
    const far = 20000;
    g.globalCompositeOperation = 'lighter';
    g.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
    // The letters are drawn outside the picture; only their coloured shadows, more or less soft, fall inside.
    for (const [colour, soft] of [
      ['#f00', 0.075],
      ['#0f0', 0.004],
      ['#00f', 0.3]
    ]) {
      g.shadowColor = colour;
      g.shadowBlur = size * soft * sharp;
      g.shadowOffsetX = far;
      for (const [word, r] of words) {
        const m = g.measureText(word);
        g.setTransform((sharp * r.width) / m.width, 0, 0, sharp, (r.left - box.left + pad) * sharp - far, (r.top - box.top + pad) * sharp);
        g.fillStyle = '#fff';
        g.fillText(word, 0, m.fontBoundingBoxAscent + (r.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
      }
    }
    const u = item.mesh.material.uniforms;
    u.uMap.value?.dispose();
    const t = new THREE.CanvasTexture(c);
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    u.uMap.value = t;
    u.uPixel.value.set(1 / (box.width + pad * 2), 1 / (box.height + pad * 2));
    u.uSize.value = size;
  }

  let works = false;
  const fail = () => {
    works = false;
    home.remove();
    document.documentElement.classList.remove('carved');
  };
  canvas.addEventListener('webglcontextlost', fail);
  Promise.all([load('stones', true), load('stones-n'), load('grain', true), document.fonts.ready]).then(([c, n, g]) => {
    shared.uWall.value = c;
    shared.uWallN.value = n;
    shared.uGrain.value = g;
    works = true;
  }, fail);
  document.documentElement.classList.add('carved');

  let W = 0;
  let H = 0;
  let ratio = Math.min(devicePixelRatio || 1, 1.5);
  let slow = 0;
  let before = 0;
  let touched = false;
  addEventListener('pointermove', (e) => (touched ||= e.pointerType === 'mouse'));
  const hero = document.getElementById('top');

  return (now, look) => {
    if (!works) return;
    const vh = innerHeight;
    const top = hero.getBoundingClientRect();
    const covered = top.height > 0 && top.bottom > vh + 40;
    home.style.visibility = covered ? 'hidden' : '';
    if (covered) return;
    if (stale) collect();

    const gap = now - before;
    before = now;
    if (gap > 30 && gap < 500) slow++;
    else if (slow > 0) slow -= 0.5;
    const w = document.documentElement.clientWidth;
    const h = vh + EDGE * 2;
    if (w !== W || h !== H || (slow > 40 && ratio > 0.75)) {
      if (slow > 40) ratio = Math.max(0.75, ratio * 0.78);
      slow = 0;
      W = w;
      H = h;
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h);
      shared.uTile.value = w < 760 ? 440 : 620;
      flame.material.uniforms.uStrong.value = w < 760 || calm ? 0.4 : 1; // on a phone it wanders over the words
    }
    const scroll = scrollY;
    const y0 = clamp(scroll - EDGE, 0, Math.max(0, home.clientHeight - h));
    canvas.style.transform = `translateY(${y0}px)`;
    shared.uView.value.set(0, y0, w, h);
    wall.material.uniforms.uRect.value.set(0, y0, w, h);

    const t = calm ? 2 : now / 1000;
    const x = touched && !calm ? ((look.x + 1) / 2) * w : w * (0.5 + Math.sin(t * 0.5) * 0.34);
    const y = scroll + (touched && !calm ? ((look.y + 1) / 2) * vh : vh * (0.42 + Math.sin(t * 0.73) * 0.22));
    shared.uLamp.value.set(x, y, 95);
    shared.uTime.value = t;
    shared.uFlicker.value = 1 + Math.sin(t * 11) * 0.05 + Math.sin(t * 27) * 0.03;
    flame.material.uniforms.uRect.value.set(x - 80, y - 92, 160, 160);

    let busy = null;
    for (const item of items.values()) {
      const r = item.node.getBoundingClientRect();
      const near = r.width > 0 && r.bottom > -EDGE - 60 && r.top < vh + EDGE + 60;
      if (r.width > 0 && r.top < vh * 2.5 && r.bottom > -vh) item.start?.();
      item.mesh.visible = near && item.ready;
      if (!near) {
        if (r.width > 0 && r.bottom < 0 && item.cut < 1) {
          item.cut = 1;
          item.node.classList.add('cut');
        }
        continue;
      }
      if (item.kind === 'text') letter(item, r);
      const pad = item.pad || 0;
      const u = item.mesh.material.uniforms;
      u.uRect.value.set(r.left - pad, r.top + scroll - pad, r.width + pad * 2, r.height + pad * 2);
      if (item.ready && item.cut < 1) {
        // The chisel follows the scroll and never goes back.
        const goal = clamp((vh * 0.94 - r.top) / (Math.min(r.height, vh * 0.6) * 0.75 + vh * 0.16));
        item.cut = Math.max(item.cut, item.cut + (goal - item.cut) * 0.07);
        if (item.cut > 0.985) item.cut = 1;
        if (item.cut > 0.02 && item.cut < 0.9) busy = [item, r];
      }
      if (item.cut > 0.5) item.node.classList.add('cut');
      u.uCut.value = item.cut;
    }

    dust.visible = !!busy;
    if (busy) {
      const [item, r] = busy;
      dust.material.uniforms.uDot.value = 2.8 * ratio;
      seeds.forEach(([a, b, c, d], k) => {
        const age = (t * (0.7 + a * 0.6) + b) % 1;
        let px;
        let py;
        if (item.kind === 'text') {
          px = r.left + r.width * item.cut * 1.1;
          py = r.top + r.height * c;
        } else if (item.kind === 'tower') {
          px = r.left + r.width * c;
          py = r.bottom - r.height * item.cut * 1.08;
        } else {
          const reach = item.cut * 0.6 * Math.hypot(r.width, r.height);
          px = clamp(r.left + r.width / 2 + Math.cos(c * 6.283) * reach, r.left, r.right);
          py = clamp(r.top + r.height / 2 + Math.sin(c * 6.283) * reach, r.top, r.bottom);
        }
        spots.setXYZ(k, px + (d - 0.5) * 90 * age, py + scroll - age * 40 + age * age * 260, 1 - age);
      });
      spots.needsUpdate = true;
    }
    renderer.render(scene, camera);
  };
}
