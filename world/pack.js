import * as T from "three";
const PI = Math.PI;
export const clamp = (a, l = 0, h = 1) => Math.max(l, Math.min(h, a));
const smooth = (a, b, x) => {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
export function random(seed) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
const iceMaterial = new T.MeshStandardMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.72,
  side: T.DoubleSide,
});
function geometry() {
  const vertices = [],
    cols = [];
  function tri(a, b, c, hex, gain = 1) {
    vertices.push(...a, ...b, ...c);
    const col = new T.Color(hex).multiplyScalar(gain);
    for (let i = 0; i < 3; i++) cols.push(col.r, col.g, col.b);
  }
  function mesh() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    const m = new T.Mesh(g, iceMaterial);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
  return { tri, mesh };
}
// Voronoi boundaries lock together at high ice and retract around the
// same seed as the slider moves. Leave a sinuous lead through the pack.
function cell(points, j) {
  const [x, z] = points[j];
  let v = [
    [-19, -19],
    [19, -19],
    [19, 19],
    [-19, 19],
  ];
  for (const [a, b] of points) {
    const f = ([p, q]) =>
      (a - x) * (p - (a + x) / 2) + (b - z) * (q - (b + z) / 2);
    let next = [];
    v.forEach((p, i) => {
      const q = v[(i + 1) % v.length],
        fa = f(p),
        fb = f(q);
      if (fa <= 0) next.push(p);
      if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0))
        next.push([
          p[0] + ((q[0] - p[0]) * fa) / (fa - fb),
          p[1] + ((q[1] - p[1]) * fa) / (fa - fb),
        ]);
    });
    v = next;
  }
  return v.map(([a, b]) => [a - x, b - z]);
}
function slab(poly, thickness, rand) {
  const { tri, mesh } = geometry(),
    top = [],
    bevel = [],
    side = [],
    deep = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length],
      d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const steps = d > 1.2 ? [0, 0.12, 0.43, 0.72, 0.93] : [0];
    for (const t of steps) {
      const x = p[0] + (q[0] - p[0]) * t,
        z = p[1] + (q[1] - p[1]) * t;
      const a = (t === 0 ? 0.925 : 0.962) + 0.03 * rand(),
        h = rand() * 0.025;
      const vec = (r, y) => [x * r, y, z * r];
      top.push(vec(a - 0.047, -h));
      bevel.push(vec(a, -0.05 - h));
      side.push(vec(a + 0.006, -0.14 - 0.065 * rand()));
      deep.push(
        vec(a * (0.84 + 0.16 * rand()), -thickness * (0.88 + rand() * 0.42)),
      );
    }
  }
  const cap = [0, 0, 0],
    base = [0, -thickness * 1.32, 0];
  top.forEach((p, i) => {
    const j = (i + 1) % top.length;
    tri(cap, top[j], p, 0xeaf8ff, 0.975 + rand() * 0.048);
    const band = (first, next, col, col2) => {
      tri(first[i], first[j], next[j], col, 0.92 + rand() * 0.096);
      tri(first[i], next[j], next[i], col2, 0.92 + rand() * 0.096);
    };
    band(top, bevel, 0xd5f2ff, 0xe9fbff);
    band(bevel, side, 0xb8e8ff, 0xace6ff);
    band(side, deep, 0x6fcaf5, 0x48b3de);
    tri(deep[i], deep[j], base, 0x59b8e3);
  });
  return mesh();
}
function beach(rand) {
  const { tri, mesh } = geometry(),
    n = 27,
    upper = [],
    edge = [],
    rock = [];
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * PI) / n,
      x = Math.cos(a) * 2.28,
      z = Math.sin(a) * 1.94,
      r = 0.93 + rand() * 0.095;
    upper.push([x * r, 0.33 + rand() * 0.05, z * r]);
    edge.push([x, 0.18 + rand() * 0.14, z]);
    rock.push([x * 1.1, -0.53, z * 1.16]);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tri([0, 0.37, 0], upper[j], upper[i], 0xb7a06a, 0.94 + rand() * 0.23);
    tri(upper[i], upper[j], edge[i], 0xc5ad78);
    tri(upper[j], edge[j], edge[i], 0x8a8077);
    tri(edge[i], edge[j], rock[j], 0x686970);
    tri(edge[i], rock[j], rock[i], 0x8a8681);
  }
  for (let i = 0; i < 180; i++) {
    const a = rand() * PI * 2,
      x = 2.02 * Math.cos(a),
      z = 1.71 * Math.sin(a);
    const k = 0.035 + rand() ** 4 * 0.29,
      y = 0.34,
      h = k * (0.65 + rand() * 0.4);
    const p = [
      [x - k, y, z],
      [x, y, z + k],
      [x + k, y, z],
      [x, y, z - k],
    ];
    for (let j = 0; j < 4; j++)
      tri(
        p[j],
        p[(j + 1) % 4],
        [x + 0.04, y + h, z],
        i % 2 ? 0x92837b : 0x757683,
        0.84 + rand() * 0.3,
      );
  }
  for (let i = 0; i < 115; i++) {
    const a = rand() * PI * 2,
      r = 0.53 + rand() * 0.36,
      x = 2 * r * Math.cos(a),
      z = 1.8 * r * Math.sin(a);
    for (let j = 0; j < 4; j++)
      tri(
        [x, 0.36, z],
        [x + 0.04, 0.36, z + 0.04],
        [x + rand() * 0.11, 0.42 + rand() * 0.16, z + rand() * 0.1],
        rand() < 0.5 ? 0xe5a347 : 0xb46b38,
      );
  }
  const m = mesh();
  m.position.set(-5.87, 0, -0.74);
  return m;
}
export function pack(scene) {
  // Both the full world and the guide use the same coastline and floes.
  const rand = random(983);
  const points = [
    [-1.84, -0.38],
    [2.58, -0.95],
    [-5.87, -0.74],
    [0.25, 3.28],
    [-2.95, 3.48],
    [3.47, 3.07],
    [-1.7, -4.75],
    [2.25, -4.85],
    [6.75, -2.19],
    [6.86, 1.85],
    [-6, 3.21],
    [-5.6, -4.44],
    [0.4, 6.15],
    [-3.8, 6.6],
    [4.7, 6.3],
  ];
  for (let r of [9.1, 12.3, 15.7, 19]) {
    const count = Math.round((2 * PI * r) / (2.75 + rand()));
    for (let i = 0; i < count; i++) {
      const a = ((i + rand() * 0.63) * 2 * PI) / count;
      points.push([
        (r + rand() - 0.5) * Math.sin(a),
        (r + rand() - 0.5) * Math.cos(a),
      ]);
    }
  }
  const group = new T.Group();
  scene.add(group);
  const island = beach(rand);
  group.add(island);
  const blocks = [];
  points.forEach(([x, z], j) => {
    if (j === 2 || (j >= 3 && j <= 5) || Math.hypot(x, z) > 16.25) return;
    const main = j < 2;
    const poly = cell(points, j);
    const m = slab(poly, main ? 1.22 : 0.74 + rand() * 0.67, rand);
    const gate = j === 0 ? 0.36 : j === 1 ? 0.56 : rand() * 0.67;
    const height = j === 0 ? 0.32 : j === 1 ? 0.245 : 0.12 + rand() * 0.26;
    m.position.set(x, height, z);
    group.add(m);
    const info = {
      m,
      poly,
      gate,
      height,
      phase: rand() * 6,
      main,
      j,
      scale: 0,
    };
    blocks.push(info);
    m.userData.slab = info;
  });
  const little = [];
  for (let j = 0; j < 126; j++) {
    const a = rand() * 2 * PI,
      r = 3.65 + rand() * 10,
      x = r * Math.sin(a),
      z = r * Math.cos(a);
    if (
      (Math.abs(x) < 4.7 && z < 5.7 && z > -2.3) ||
      (z > 6 && Math.abs(x) < 4)
    )
      continue;
    const pts = Array.from({ length: 5 }, (_, i) => [
      Math.sin(-i * PI * 0.4) * (0.7 + rand() * 0.42),
      Math.cos(i * PI * 0.4) * (0.55 + rand() * 0.32),
    ]);
    const m = slab(pts, 0.49, rand);
    m.position.set(x, 0.063, z);
    m.castShadow = false;
    group.add(m);
    little.push({ m, phase: a * 4, sz: 0.072 + rand() ** 2 * 0.55 });
  }
  const islandHeight = () => 0.37;
  function update(ice, t) {
    const snow = smooth(0.23, 0.77, ice);
    if (island.userData.snow !== snow) {
      const c = island.geometry.attributes.color;
      if (!island.userData.colors) island.userData.colors = c.array.slice();
      const base = island.userData.colors,
        white = new T.Color(0xe5f6ff);
      for (let i = 0; i < c.count; i++) {
        const k = snow * (i < 27 * 15 ? 0.98 : 0.74);
        c.setXYZ(
          i,
          base[i * 3] * (1 - k) + white.r * k,
          base[i * 3 + 1] * (1 - k) + white.g * k,
          base[i * 3 + 2] * (1 - k) + white.b * k,
        );
      }
      c.needsUpdate = true;
      island.userData.snow = snow;
    }
    for (const b of blocks) {
      const { m, gate, main, height, phase, j } = b;
      const v = clamp((ice - gate) / (1 - gate));
      b.scale = main
        ? ice < gate
          ? 0
          : 0.502 + 0.498 * Math.sqrt(v)
        : Math.pow(v, 0.675);
      m.visible = b.scale > 0.018;
      if (!m.visible) continue;
      const depth = main
        ? Math.min(1, b.scale * 1.45)
        : Math.pow(b.scale, 0.55);
      m.scale.set(b.scale, depth, b.scale);
      m.position.y = depth * (height + Math.sin(0.88 * t + phase) * 0.022);
      m.rotation.z = main ? 0 : Math.cos(t * 0.72 + phase) * 0.022;
    }
    for (const { m, sz, phase } of little) {
      const s =
        sz * smooth(0.005, 0.43, ice) * (1 - 0.51 * smooth(0.76, 1, ice));
      m.visible = s > 0.016;
      m.scale.set(s, s * 0.72, s);
      m.position.y = s * 0.22 + Math.sin(t * 1.6 + phase) * 0.03;
      m.rotation.z = 0.069 * Math.cos(t + phase);
    }
  }
  function floor(x, z) {
    if (((x + 5.87) / 2.22) ** 2 + ((z + 0.74) / 1.84) ** 2 < 1)
      return { height: islandHeight(), key: 2 };
    for (const b of blocks) {
      if (!b.m.visible) continue;
      const u = (x - b.m.position.x) / b.scale,
        v = (z - b.m.position.z) / b.scale;
      if (Math.abs(u) > 4 || Math.abs(v) > 4) continue;
      if (
        b.poly.every(([px, pz], i) => {
          const [qx, qz] = b.poly[(i + 1) % b.poly.length];
          return (qx - px) * (v - 0.95 * pz) - (qz - pz) * (u - 0.95 * px) >= 0;
        })
      )
        return { height: b.m.position.y - 0.01, key: b.j };
    }
    return null;
  }
  return { update, floor, blocks, group, island };
}
