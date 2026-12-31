// The welcome at the door: a thoranam of mango leaves and marigolds over the greeting, and falling petals.
import * as THREE from './vendor/three.min.js';

const TURN = Math.PI * 2;

function leafShape() {
  const g = new THREE.PlaneGeometry(1, 1, 4, 10);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const down = 0.5 - at.getY(i); // 0 at the stalk, 1 at the tip
    const side = at.getX(i) * 2;
    const wide = Math.sin(Math.PI * Math.min(1, down * 0.94 + 0.03) ** 0.8) * 0.13;
    at.setXYZ(i, side * wide, -down, Math.abs(side) * wide * 0.45 + Math.sin(down * 2.6) * 0.09);
  }
  g.computeVertexNormals();
  return g;
}

// A marigold: a ball of small ruffled petals.
function flowerShape(small) {
  const g = new THREE.SphereGeometry(1, small ? 14 : 20, small ? 10 : 14);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const r = 1 + 0.13 * Math.sin(Math.atan2(z, x) * 9 + y * 9) * Math.sqrt(Math.max(0, 1 - y * y)) + 0.07 * Math.sin(y * 17);
    at.setXYZ(i, x * r, y * r * 0.82, z * r);
  }
  g.computeVertexNormals();
  return g;
}

export function hangGarland(scene, { x, top, wide, sides, calm, small }) {
  const group = new THREE.Group();
  scene.add(group);
  const o = new THREE.Object3D();
  const many = (shape, material, count) => {
    const m = new THREE.InstancedMesh(shape, material, count);
    m.frustumCulled = false;
    group.add(m);
    return m;
  };
  const paint = (rough) => new THREE.MeshStandardMaterial({ roughness: rough, side: THREE.DoubleSide, envMapIntensity: 0.55 });
  const Z = 0.24;
  const SWAGS = small ? 3 : 5;
  const rope = (u) => {
    const s = (u * SWAGS) % 1;
    return [x + (u - 0.5) * wide, top - Math.sin(s * Math.PI) * 0.1, Z];
  };

  const LEAVES = SWAGS * 5;
  const leaves = many(leafShape(), paint(0.42), LEAVES);
  const greens = ['#2f8a3a', '#3f9c3c', '#1f7a3c', '#5aa83a'].map((c) => new THREE.Color(c));
  for (let i = 0; i < LEAVES; i++) leaves.setColorAt(i, greens[(i * 7) % 4]);

  // Flowers along the rope, a tassel at the end of every swag, and two long strings beside the stone
  const flowers = [];
  const RUN = SWAGS * 9;
  for (let i = 0; i <= RUN; i++) flowers.push({ at: rope(Math.min(i / RUN, 0.9999)), drop: 0, size: i % 9 ? 0.05 : 0.085, tone: i % 9 ? i % 2 : 2 });
  for (let k = 1; k < SWAGS; k++)
    for (let j = 1; j < 4; j++) flowers.push({ at: rope(k / SWAGS), drop: j * 0.085, size: 0.046 - j * 0.004, tone: j % 2, k });
  if (sides)
    for (const side of [-1, 1])
      for (let j = 1; j < 19; j++)
        flowers.push({ at: [x + (side * wide) / 2, top, Z], drop: j * 0.088, size: j === 18 ? 0.075 : 0.05, tone: j === 18 ? 2 : j % 3 ? j % 2 : 2, k: side * 3 });
  const heads = many(flowerShape(small), paint(0.8), flowers.length);
  const tones = ['#ff8a00', '#ffc21a', '#e8480c'].map((c) => new THREE.Color(c));
  flowers.forEach((f, i) => heads.setColorAt(i, tones[f.tone]));

  const petalShape = new THREE.CircleGeometry(0.034, 7);
  petalShape.scale(0.7, 1, 1);
  const PETALS = calm ? 0 : small ? 26 : 46;
  const petals = many(petalShape, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: '#b8a898' }), PETALS);
  const seeds = Array.from({ length: PETALS }, (_, i) => {
    petals.setColorAt(i, tones[i % 3]);
    return [Math.random(), Math.random(), Math.random(), Math.random()];
  });

  // breeze: how fast the pointer moves, so the garland swings when the lamp passes by
  return (t, near, breeze) => {
    group.visible = near;
    if (!near) return;
    const now = calm ? 0 : t;
    for (let i = 0; i < LEAVES; i++) {
      const [px, py, pz] = rope((i + 0.5) / LEAVES);
      const wind = Math.sin(now * 1.5 + i * 0.55) * 0.07 + breeze * Math.sin(now * 5 + i) * 0.5;
      o.position.set(px, py - 0.03, pz - 0.02);
      o.rotation.set(0.12 + wind * 0.8, Math.sin(i * 2.4) * 0.5, wind + Math.sin(i * 1.7) * 0.1);
      o.scale.setScalar(0.36 + ((i * 5) % 3) * 0.03);
      o.updateMatrix();
      leaves.setMatrixAt(i, o.matrix);
    }
    flowers.forEach((f, i) => {
      const swing = f.drop ? (Math.sin(now * 1.2 + f.k) * 0.035 + breeze * Math.sin(now * 4 + f.k) * 0.25) * f.drop : 0;
      o.position.set(f.at[0] + swing, f.at[1] - f.drop, f.at[2] + Math.abs(swing) * 0.4);
      o.rotation.set(i * 1.3, i * 2.1, swing);
      o.scale.setScalar(f.size);
      o.updateMatrix();
      heads.setMatrixAt(i, o.matrix);
    });
    seeds.forEach(([a, b, c, d], i) => {
      const age = (now * (0.07 + a * 0.05) + b) % 1;
      o.position.set(x + (c - 0.5) * wide * 1.2 + Math.sin(now * 0.9 + i) * 0.14, top + 0.3 - age * (top + 0.3), 0.35 + d * 0.9);
      o.rotation.set(now * (1 + a) + i, now * (0.7 + b), i);
      o.scale.setScalar(1);
      o.updateMatrix();
      petals.setMatrixAt(i, o.matrix);
    });
    for (const m of [leaves, heads, petals]) m.instanceMatrix.needsUpdate = true;
  };
}
