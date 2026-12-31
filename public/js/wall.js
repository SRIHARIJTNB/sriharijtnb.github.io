// The temple wall: granite carvings lit by a lamp. The scroll walks the camera along it.
import { hangGarland } from './garland.js';
import * as THREE from './vendor/three.min.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const part = (p, from, to) => ease(clamp((p - from) / (to - from)));
const GOLD = '#f0b03c';
const LOW = 0.75; // the carved panels stand on the strip of elephants

// Every carved panel: size in metres, where it is, and between which scroll positions it is carved.
const PANELS = [
  { file: 'title', w: 3.3, h: 2, x: 0 },
  { file: 'ganesha', w: 2.1, h: 2.62, x: 5.6, from: 0.1, to: 0.245 },
  { file: 'murugan', w: 2.1, h: 3, x: 11.2, from: 0.38, to: 0.53 },
  { file: 'nataraja', w: 2.7, h: 2.95, x: 17.6, from: 0.66, to: 0.79 }
];

const VERTEX = `
  uniform sampler2D uH; uniform float uCarve; uniform vec2 uSize; uniform vec2 uRepeat; uniform float uShadow;
  varying vec2 vUv; varying vec3 vP;
  FRONT
  void main() {
    vUv = uv * uRepeat;
    vec3 p = position;
    p.z += heightAt(vUv);
    // The rim of a panel goes back into the wall, so the block has sides.
    if (uShadow > .5 && (min(uv.x, uv.y) < .0001 || max(uv.x, uv.y) > .9999)) p.z = -.13;
    vec4 w = modelMatrix * vec4(p, 1.);
    vP = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
// How far the chisel has come (0 rough stone, 1 finished) and how high the stone stands.
const FRONT = `
  float grit(vec2 p) { return sin(p.x * 31. + sin(p.y * 23.) * 2.) * .5 + sin(p.y * 47. + sin(p.x * 37.) * 1.7) * .5; }
  float carved(vec2 uv) {
    float d = length((fract(uv) - vec2(.5, .46)) * uSize) / length(uSize * .56);
    return smoothstep(-.02, .05, uCarve * 1.25 - d - grit(uv) * .035);
  }
  float heightAt(vec2 uv) { return mix(-.05, texture2D(uH, uv).r * .48 - .14, carved(uv)); }`;
const FRAGMENT = `
  uniform sampler2D uC; uniform sampler2D uN; uniform sampler2D uH; uniform sampler2D uRC; uniform sampler2D uRN;
  uniform float uCarve; uniform vec2 uSize; uniform vec2 uRepeat; uniform vec3 uLamp; uniform vec3 uLeft; uniform vec3 uRight; uniform float uFlicker; uniform float uShadow;
  varying vec2 vUv; varying vec3 vP;
  FRONT
  float shade(vec3 l, float reach) {
    if (uShadow < .5) return 1.;
    float z = heightAt(vUv) + .006, block = 0.;
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    for (int i = 0; i < STEPS; i++) {
      float t = (float(i) + jitter) / float(STEPS) * reach + .004;
      vec2 at = vUv + l.xy * t / uSize;
      if (at.x < 0. || at.y < 0. || at.x > 1. || at.y > 1.) break;
      block = max(block, (heightAt(at) - z - l.z * t) / (t * .16 + .012));
    }
    return 1. - clamp(block, 0., 1.);
  }
  vec3 glowFrom(vec3 at, vec3 n, vec3 eye, vec3 colour, float power, float gloss, bool drops) {
    vec3 d = at - vP; float far2 = dot(d, d); vec3 l = d / sqrt(far2);
    float s = max(dot(n, l), 0.); if (drops && s > 0.) s *= shade(l, .55);
    float shine = pow(max(dot(n, normalize(l + eye)), 0.), 26.) * gloss * s;
    return colour * power * (s + shine) / (1. + far2 * 1.15);
  }
  void main() {
    float c = carved(vUv);
    vec2 rough = vP.xy / 2.4;
    vec3 colour = mix(texture2D(uRC, rough).rgb, texture2D(uC, vUv).rgb, c);
    vec3 n = normalize(mix(texture2D(uRN, rough).xyz * 2. - 1., texture2D(uN, vUv).xyz * 2. - 1., c));
    float line = c * (1. - c) * 4.;
    colour = mix(colour, vec3(.6, .5, .38), line * .7);
    vec3 eye = normalize(cameraPosition - vP);
    float gold = smoothstep(.12, .3, colour.r - colour.b);
    float gloss = mix(.35, 2.2, gold);
    vec3 light = vec3(.055, .075, .066) + vec3(.09, .14, .12) * max(dot(n, normalize(vec3(-.5, .8, .45))), 0.);
    light += glowFrom(uLamp, n, eye, vec3(1., .74, .43), 4. * uFlicker, gloss, true);
    light += glowFrom(uLeft, n, eye, vec3(1., .6, .26), 1.5 * uFlicker, gloss, false);
    light += glowFrom(uRight, n, eye, vec3(1., .6, .26), 1.5, gloss, false);
    gl_FragColor = vec4(colour * light * 1.5 + vec3(1., .55, .2) * line * .05, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function picture(draw, w = 64, h = 64) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The standing oil lamp made by sculpting/gods.py: positions, normals and shading, packed small.
async function loadLamp() {
  const text = (await import('../wall/vilakku.js')).default;
  const data = Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;
  const view = new DataView(data);
  const nv = view.getUint32(0, true);
  const nt = view.getUint32(4, true);
  const box = [2, 3, 4, 5, 6, 7].map((i) => view.getFloat32(i * 4, true));
  const packed = new Uint16Array(data, 32, nv * 3);
  const at = 32 + nv * 6 + (nv % 2 ? 2 : 0);
  const normals = new Int8Array(data, at, nv * 4);
  const position = new Float32Array(nv * 3);
  const normal = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    for (let k = 0; k < 3; k++) {
      position[i * 3 + k] = box[k] + ((box[k + 3] - box[k]) * packed[i * 3 + k]) / 65535;
      normal[i * 3 + k] = normals[i * 4 + k] / 127;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(data, at + nv * 4, nt * 3), 1));
  return g;
}

export function buildWall(canvas, posters, { calm, small }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  let ratio = Math.min(devicePixelRatio || 1, 1.6);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#02140e');
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);

  // ----- stone -----
  const loader = new THREE.TextureLoader();
  const load = (name, colour = false, repeat = false) =>
    new Promise((done, fail) => {
      const t = loader.load(`wall/${name}.webp`, done, undefined, fail);
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
    });
  const shared = {
    uLamp: { value: new THREE.Vector3(0, 2, 1) },
    uLeft: { value: new THREE.Vector3(-2, 1.4, 0.7) },
    uRight: { value: new THREE.Vector3(2, 1.4, 0.7) },
    uFlicker: { value: 1 },
    uRC: { value: null },
    uRN: { value: null }
  };
  const stoneMaterial = (c, n, h, size, repeat = [1, 1], shadow = 1) =>
    new THREE.ShaderMaterial({
      uniforms: {
        ...shared,
        uC: { value: c },
        uN: { value: n },
        uH: { value: h },
        uCarve: { value: 2 },
        uSize: { value: new THREE.Vector2(...size) },
        uRepeat: { value: new THREE.Vector2(...repeat) },
        uShadow: { value: shadow }
      },
      defines: { STEPS: small ? 10 : 16 },
      vertexShader: VERTEX.replace('FRONT', FRONT),
      fragmentShader: FRAGMENT.replace('FRONT', FRONT)
    });
  const slab = (material, x, y, z, w, h, sw = 1, sh = 1) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, sw, sh), material);
    m.position.set(x, y + h / 2, z);
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const FROM = -9.6;
  const LONG = 38.4;
  const base = Promise.all([
    load('stones', true, true),
    load('stones-n', false, true),
    load('stones-h', false, true),
    load('band', true, true),
    load('band-n', false, true),
    load('band-h', false, true)
  ]).then(([c, n, h, bc, bn, bh]) => {
    shared.uRC.value = c;
    shared.uRN.value = n;
    slab(stoneMaterial(c, n, h, [2.4, 2.4], [LONG / 2.4, 4], 0), FROM + LONG / 2, 0, -0.1, LONG, 9.6);
    for (const y of [0, 3.95])
      slab(stoneMaterial(bc, bn, bh, [2.4, 0.75], [LONG / 2.4, 1], 0), FROM + LONG / 2, y, y ? 0.02 : 0.06, LONG, 0.75, 640, 36);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(LONG, 12),
      new THREE.MeshStandardMaterial({
        map: c.clone(),
        normalMap: n.clone(),
        color: '#6f8a7c',
        roughness: 0.42,
        metalness: 0.1,
        envMapIntensity: 0.25
      })
    );
    for (const t of [floor.material.map, floor.material.normalMap]) t.repeat.set(LONG / 2.4, 5);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(FROM + LONG / 2, 0, 6);
    scene.add(floor);
  });
  const panels = PANELS.map((p) => ({ ...p }));
  const ready = panels.map((p) =>
    Promise.all([base, load(p.file, true), load(`${p.file}-n`), load(`${p.file}-h`)]).then(([, c, n, h]) => {
      p.material = stoneMaterial(c, n, h, [p.w, p.h]);
      p.material.uniforms.uCarve.value = 0;
      slab(p.material, p.x, LOW, 0.03, p.w, p.h, Math.round(p.w * (small ? 90 : 130)), Math.round(p.h * (small ? 90 : 130)));
    })
  );

  // ----- gold, and what it reflects -----
  const room = new THREE.Scene();
  room.background = new THREE.Color('#06301f');
  for (const [colour, power, x, y, z, a, b, d] of [
    ['#ffe2a8', 9, -6, 6, 5, 3, 5, 3],
    ['#fff1d0', 5, 6, 3, 6, 1, 6, 2],
    ['#27c48a', 2, 8, 0, -4, 1, 8, 6],
    ['#021a12', 1, 0, -6, 0, 20, 1, 20]
  ]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(power) }));
    m.position.set(x, y, z);
    room.add(m);
  }
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(room, 0.03).texture;
  const gold = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.32, metalness: 1 });
  const hand = new THREE.PointLight('#ffbd6e', 9, 9, 1.6);
  scene.add(hand);

  const garland = hangGarland(scene, { x: 0, top: LOW + 2.52, wide: small ? 3.5 : 3.82, sides: !small, calm, small });
  let breeze = 0;
  let lookX = 0;

  // ----- lamps -----
  const glow = picture(
    (c, w) => {
      const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(255,190,100,.9)');
      g.addColorStop(0.25, 'rgba(255,128,30,.32)');
      g.addColorStop(1, 'rgba(255,90,10,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, w);
    },
    128,
    128
  );
  const flame = picture(
    (c, w, h) => {
      for (const [s, colour] of [
        [1, '#ff8a1e'],
        [0.68, '#ffc648'],
        [0.36, '#fff6d8']
      ]) {
        c.fillStyle = colour;
        c.beginPath();
        c.moveTo(w / 2, h - 4);
        c.bezierCurveTo(w / 2 - 30 * s, h - 14, w / 2 - 16 * s, h - 4 - 70 * s, w / 2, h - 4 - 118 * s);
        c.bezierCurveTo(w / 2 + 16 * s, h - 4 - 70 * s, w / 2 + 30 * s, h - 14, w / 2, h - 4);
        c.fill();
      }
    },
    64,
    128
  );
  const sprite = (map, blending = THREE.NormalBlending) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending, transparent: true, depthWrite: false }));
    scene.add(s);
    return s;
  };
  const fires = [];
  const burn = (x, y, z, size) => {
    const f = { x, y, z, size, tongue: sprite(flame), halo: sprite(glow, THREE.AdditiveBlending) };
    f.tongue.center.set(0.5, 0.05);
    fires.push(f);
    return f;
  };
  const stands = panels.flatMap((p) => [
    [p.x - p.w / 2 - 0.42, 0.75],
    [p.x + p.w / 2 + 0.42, 0.75]
  ]);
  stands.forEach(([x, z]) => burn(x, 1.13, z, 1));
  const lamp = burn(0, 2, 1, 1.15);
  loadLamp().then(
    (g) => {
      const m = new THREE.InstancedMesh(g, gold, stands.length);
      const o = new THREE.Object3D();
      stands.forEach(([x, z], i) => {
        o.position.set(x, 0, z);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.frustumCulled = false;
      scene.add(m);
    },
    () => {}
  );

  // ----- posters: set into the wall between the carvings, and circling Nataraja -----
  const flat = new THREE.PlaneGeometry(1, 1);
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const pictures = [];
  const hang = (p, tall, widest = 1.35) => {
    const map = loader.load(p.thumb);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const shape = p.w / p.h;
    const wide = Math.min(tall * shape, tall * widest);
    const high = wide / shape;
    const box = new THREE.Group();
    const face = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map, toneMapped: false }));
    face.scale.set(wide, high, 1);
    face.position.z = 0.032;
    face.userData.id = p.id;
    const frame = new THREE.Mesh(cube, gold);
    frame.scale.set(wide + 0.05, high + 0.05, 0.05);
    box.add(face, frame);
    scene.add(box);
    pictures.push(face);
    return box;
  };
  const circle = small ? 12 : 15;
  let next = circle;
  const set = [];
  for (const x of [3.08, 8.38, 14.35]) {
    for (const [dx, y] of [
      [-0.52, 1.42],
      [0.52, 1.42],
      [-0.52, 2.46],
      [0.52, 2.46],
      [-0.52, 3.44],
      [0.52, 3.44]
    ]) {
      const box = hang(posters[next++ % posters.length], 0.88, 1.05);
      box.userData.home = [x + dx * (x < 4 ? 0.92 : 1), y];
      box.position.set(box.userData.home[0], y, 0.05);
      set.push(box);
    }
  }
  const last = panels[3];
  const heart = { x: last.x, y: LOW + 1.52 };
  const dancing = posters.slice(0, circle).map((p) => hang(p, small ? 0.56 : 0.66));

  // ----- stone chips and dust while a panel is being carved -----
  const COUNT = 240;
  const seeds = Array.from({ length: COUNT }, () => [Math.random(), Math.random(), Math.random(), Math.random()]);
  const spots = new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3);
  const chipShape = new THREE.BufferGeometry();
  chipShape.setAttribute('position', spots);
  const chips = new THREE.Points(
    chipShape,
    new THREE.PointsMaterial({ color: '#cbb89a', size: 0.022, transparent: true, opacity: 0.9, depthWrite: false })
  );
  chips.frustumCulled = false;
  scene.add(chips);

  // ----- the walk. far: distance; turn: the camera swings from one side to the other while it stays -----
  const middle = (p) => LOW + p.h * 0.5;
  const stops = [
    { from: 0, until: 0.015, x: 0, y: LOW + 1.0, far: small ? 11.6 : 5.6, turn: [0, 0], shift: [0, 0] },
    {
      from: 0.14,
      until: 0.3,
      x: panels[1].x,
      y: middle(panels[1]),
      far: small ? 7.4 : 5.4,
      turn: [-0.62, 0.16],
      shift: small ? [0, 0.16] : [0.17, 0]
    },
    {
      from: 0.43,
      until: 0.58,
      x: panels[2].x,
      y: middle(panels[2]),
      far: small ? 7.9 : 5.9,
      turn: [0.62, -0.16],
      shift: small ? [0, 0.15] : [-0.17, 0]
    },
    { from: 0.71, until: 0.89, x: heart.x, y: heart.y, far: small ? 10.4 : 7, turn: [-0.5, 0], shift: small ? [0, 0.06] : [0.13, 0] },
    { from: 0.96, until: 1, x: heart.x, y: heart.y, far: small ? 12.6 : 7.6, turn: [0, 0], shift: small ? [0, 0.2] : [0.215, 0] }
  ];

  let W = 0;
  let H = 0;
  let slow = 0;
  let before = 0;
  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const cast = (x, y) => {
    pointer.set(x, y);
    ray.setFromCamera(pointer, camera);
    return ray;
  };
  const hit = (x, y) => {
    const r = canvas.getBoundingClientRect();
    const found = cast(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1).intersectObjects(pictures, false)[0];
    return found && found.object.parent.visible ? found.object.userData.id : null;
  };
  const goal = new THREE.Vector3();
  const light = new THREE.Vector3(-1.5, 2.6, 1);

  function draw(p, t, opening, look, touched) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    // Lower the sharpness if this computer cannot keep up.
    const gap = t - before;
    before = t;
    if (gap > 0.03 && gap < 0.5) slow++;
    else if (slow > 0) slow -= 0.5;
    let resized = w !== W || h !== H;
    if (slow > 40 && ratio > 0.8) {
      ratio = Math.max(0.8, ratio * 0.75);
      slow = 0;
      resized = true;
    }
    if (resized) {
      W = w;
      H = h;
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Step back on narrower screens, so everything still fits beside the words.
      if (!small) {
        stops[0].far = 5.6 * Math.max(1, 1.5 / camera.aspect);
        stops[4].far = 7.6 * Math.max(1, 1.95 / camera.aspect);
      }
    }

    // Camera
    let i = 0;
    while (i < 4 && p >= stops[i + 1].from) i++;
    const a = stops[i];
    const b = stops[Math.min(i + 1, 4)];
    const raw = i === 4 ? 0 : clamp((p - a.until) / (b.from - a.until));
    const u = ease(raw);
    const between = (key) => mix(a[key], b[key], u);
    const swing = mix(mix(a.turn[0], a.turn[1], ease(clamp((p - a.from) / Math.max(0.01, a.until - a.from)))), b.turn[0], u);
    const far = between('far') + Math.sin(raw * Math.PI) * (small ? 0.6 : 1.1);
    const x = between('x');
    const y = between('y');
    const angle = swing + look.x * 0.07;
    camera.position.set(x + Math.sin(angle) * far, Math.max(0.5, y + 0.1 - look.y * 0.15), Math.cos(angle) * far);
    camera.lookAt(x, y, 0);
    camera.setViewOffset(W, H, -mix(a.shift[0], b.shift[0], u) * W, mix(a.shift[1], b.shift[1], u) * H, W, H);
    camera.updateMatrixWorld();

    // The lamp in the visitor's hand: follows the mouse, or wanders by itself
    if (touched) {
      const o = cast(look.x, -look.y).ray;
      const s = (0.85 - o.origin.z) / o.direction.z;
      goal.copy(o.origin).addScaledVector(o.direction, s);
    } else goal.set(x + Math.sin(t * 0.55) * 1.25, y + 0.55 + Math.sin(t * 0.8) * 0.5, 0.85);
    goal.y = clamp(goal.y, 0.4, 6);
    light.lerp(goal, calm ? 1 : 0.12);
    const flicker = 1 + Math.sin(t * 11) * 0.05 + Math.sin(t * 27) * 0.03;
    shared.uLamp.value.copy(light);
    shared.uFlicker.value = flicker;
    hand.position.copy(light);
    Object.assign(lamp, { x: light.x, y: light.y, z: light.z });
    fires.forEach((f, k) => {
      const s = f.size * (1 + Math.sin(t * 10 + k * 3) * 0.07 + Math.sin(t * 23 + k) * 0.05);
      f.tongue.position.set(f.x, f.y, f.z);
      f.tongue.scale.set(0.11 * f.size, 0.22 * s, 1);
      f.tongue.material.rotation = Math.sin(t * 5 + k) * 0.06;
      f.halo.position.set(f.x, f.y + 0.08, f.z);
      f.halo.scale.setScalar(0.95 * s);
    });
    // The two standing lamps nearest to the camera light the wall as well
    const nearest = panels.reduce((m, q) => (Math.abs(q.x - x) < Math.abs(m.x - x) ? q : m));
    shared.uLeft.value.set(nearest.x - nearest.w / 2 - 0.42, 1.25, 0.75);
    shared.uRight.value.set(nearest.x + nearest.w / 2 + 0.42, 1.25, 0.75);

    // The welcome garland swings when the pointer moves past it
    breeze = Math.min(1, mix(breeze, Math.abs(look.x - lookX) * 14, 0.05));
    lookX = look.x;
    garland(t, x < 4.6, breeze);

    // The chisel
    let busy = null;
    panels.forEach((q, k) => {
      const done = k ? clamp((p - q.from) / (q.to - q.from)) : opening;
      if (q.material) q.material.uniforms.uCarve.value = done;
      if (done > 0.02 && done < 0.97) busy = [q, done];
    });
    chips.visible = !!busy && !calm;
    if (chips.visible) {
      const [q, done] = busy;
      const reach = done * 1.25 * Math.hypot(q.w, q.h) * 0.56;
      seeds.forEach(([r1, r2, r3, r4], k) => {
        const age = (t * (0.8 + r1 * 0.7) + r2) % 1;
        const way = r3 * Math.PI * 2;
        const sx = clamp(Math.cos(way) * reach, -q.w / 2, q.w / 2);
        const sy = clamp(Math.sin(way) * reach, -q.h * 0.46, q.h * 0.54);
        spots.setXYZ(
          k,
          q.x + sx + (r4 - 0.5) * age * 0.5,
          Math.max(0.02, LOW + q.h * 0.46 + sy + age * 0.25 - age * age * 2.6),
          0.12 + age * (0.2 + r4 * 0.6)
        );
      });
      spots.needsUpdate = true;
    }

    // Posters in the wall slide out of it as the visitor comes near
    set.forEach((box, k) => {
      const on = ease(clamp(1.5 - Math.abs(box.userData.home[0] - x) / 3.4 - (k % 6) * 0.05));
      // The last ones sink back into the stone, to leave room for the circle.
      const away = k < 12 ? 0 : part(p, 0.64 + (k % 6) * 0.008, 0.7 + (k % 6) * 0.008);
      box.visible = away < 1;
      box.scale.setScalar(1 - away * 0.4);
      box.position.z = mix(mix(-0.03, 0.16, on), -0.12, away);
      box.rotation.y = mix(0, Math.sin(t * 0.7 + k) * 0.05, on);
    });
    // and at the end they circle around the ring of fire
    dancing.forEach((box, k) => {
      const on = part(p, 0.78 + k * 0.003, 0.88 + k * 0.003);
      box.visible = on > 0.01;
      if (!box.visible) return;
      const at = (k / circle) * Math.PI * 2 + (calm ? 0 : t * 0.14) + (1 - on) * 2.6;
      const rx = (small ? 1.62 : 2.06) * mix(0.55, 1, on);
      const ry = (small ? 2.05 : 1.76) * mix(0.55, 1, on);
      box.position.set(heart.x + Math.cos(at) * rx, heart.y + Math.sin(at) * ry, mix(-0.1, 0.5, on) + Math.sin(at * 2 + t * 0.5) * 0.08);
      box.rotation.set(Math.sin(at) * 0.16, -Math.cos(at) * 0.28, Math.sin(t * 0.9 + k) * 0.05);
      box.scale.setScalar(mix(0.3, 1, on));
    });
    renderer.render(scene, camera);
  }

  return { draw, hit, first: ready[0], all: Promise.all(ready) };
}
