import * as THREE from "three";

const radians = Math.PI / 180;
const polar = (angle, distance, y) => [
  Math.sin(angle) * distance,
  y,
  -Math.cos(angle) * distance,
];

// A compact unindexed mesh keeps the faces crisp but lets the colour vary
// between faces. A whole coastline takes only one draw call.
function facets() {
  const positions = [],
    colors = [];
  const pigment = new THREE.Color();
  function tri(a, b, c, hue, brightness = 1) {
    positions.push(...a, ...b, ...c);
    pigment.set(hue).multiplyScalar(brightness);
    for (let i = 0; i < 3; i++) colors.push(pigment.r, pigment.g, pigment.b);
  }
  function mesh(name, material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const object = new THREE.Mesh(geometry, material);
    object.name = name;
    return object;
  }
  return { tri, mesh };
}

// The two sides of each ridge share an irregular spine. Longitudinal folds
// produce alternating spurs and gullies. Steep exposed faces show bedrock.
function ridge({ tri }, random, distance, start, span, peaks) {
  const sub = 3;
  const n = sub * (peaks.length - 1);
  const edge = new THREE.Vector3(),
    normal = new THREE.Vector3();
  function rock(a, b, c) {
    edge.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    normal
      .set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
      .crossVectors(edge, normal)
      .normalize();
    const slope = normal.y;
    const elevation = (a[1] + b[1] + c[1]) / 3;
    const snow =
      elevation > 0.22 &&
      slope > 0.74 - Math.min(0.4, elevation * 0.064) + (random() - 0.5) * 0.19;
    tri(
      a,
      b,
      c,
      snow
        ? slope > 0.76
          ? 0xf4ffff
          : 0xcce8fa
        : slope > 0.48
          ? 0x93b9d8
          : 0x7197be,
      0.78 + 0.16 * random() + 0.15 * Math.min(1, elevation / 4),
    );
  }
  const twist = random() * 6;
  let prev;
  for (let i = 0; i <= n; i++) {
    const idx = Math.min(peaks.length - 2, Math.floor(i / sub));
    const amount = i / sub - idx;
    const u = (i + (random() - 0.5) * 0.43) / n;
    const angle = (start + u * span) * radians;
    const envelope = Math.min(1, i * 0.5, (n - i) * 0.5);
    const h =
      (THREE.MathUtils.lerp(peaks[idx], peaks[idx + 1], amount) +
        (i % sub ? random() * 1.15 - 0.58 : 0)) *
      envelope;
    const offset =
      distance + 1.85 * Math.sin(twist + i * 0.42) + random() * 0.86;
    const apron = 9 + random() * 1.6 + Math.sin(i * 2.35 + twist) * 1.1;
    const row = [];
    for (const [extent, level] of [
      [-1.12, -1],
      [-1, 0],
      [-0.78, 0.14],
      [-0.46, 0.37],
      [-0.22, 0.74],
      [0, 1],
      [0.41, 0.55],
      [0.77, 0.1],
      [0.93, -1],
    ]) {
      const r = offset + extent * apron;
      const y =
        level < 0
          ? -1.3
          : 0.13 +
            Math.max(
              0,
              h *
                (level +
                  (level > 0 && level < 1 ? (random() - 0.5) * 0.125 : 0)),
            );
      row.push(
        polar(angle + (random() - 0.5) * 0.009, r, y - 1.7 * (1 - envelope)),
      );
    }
    if (prev)
      for (let j = 1; j < row.length; j++) {
        const a = prev[j - 1],
          b = row[j - 1],
          c = row[j],
          d = prev[j];
        if (random() > 0.5) {
          rock(a, b, c);
          rock(a, c, d);
        } else {
          rock(a, b, d);
          rock(b, c, d);
        }
      }
    prev = row;
  }
}

// Each band describes part of a real volume, starting at the submerged keel,
// then a wave-cut notch, the fractured face, an overhanging lip and snow cap.
// Narrow peaks lean toward one side while the tabular forms stay nearly flat.
function iceberg(
  { tri },
  random,
  azimuth,
  radius,
  width,
  depth,
  height,
  peak,
  roll,
) {
  const count = height > 1 ? 15 : 8;
  const theta = azimuth * radians;
  const origin = polar(theta, radius, 0);
  const co = Math.cos(theta + roll),
    si = Math.sin(theta + roll);
  const local = (x, z, y) => [
    origin[0] + x * co - z * si,
    y,
    origin[2] + x * si + z * co,
  ];
  const style = Math.abs(peak);
  const rim = [];
  const cliff = height > 1;
  const slope = cliff ? 0.12 + style * 0.38 : 0.15;
  for (let i = 0; i < count; i++) {
    const a = ((i + random() * 0.5) * 2 * Math.PI) / count;
    const skew = (t) => Math.sign(t) * Math.pow(Math.abs(t), 0.75);
    const x = skew(Math.sin(a)),
      z = skew(Math.cos(a));
    rim.push({
      x: x * width * 0.5,
      z: z * depth * 0.5,
      r: 0.88 + random() * 0.15,
      top:
        1 -
        slope * (1 - x * peak) * 0.48 -
        (0.11 + style * 0.25) * random() +
        0.07 * z,
      crack: random(),
    });
  }
  // Insert narrow bands into the wall itself rather than coplanar decals.
  // Their tapered ends follow the geometry of the glacier.
  function wall(prev, next, tint, level) {
    const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
    const groove = [0, 0, 0, 0.06, 0.125, 0.09, 0.043, 0];
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      let a = prev[i],
        d = next[i];
      const b = prev[j],
        c = next[j];
      const glint = 0.86 + rim[i].crack * 0.37;
      const shade = random() * 0.29 + 0.76;
      if (height > 1.8 && level >= 3 && ((i + 2) % 4 < 2 || i === 0)) {
        const f = 0.3 + 1.2 * rim[i].crack;
        const p = mix(a, b, groove[level - 1] * f),
          q = mix(d, c, groove[level] * f);
        const vein = i % 2 === 0 ? 0xb5f7ff : 0x288ac3;
        if (level !== 3) tri(a, p, q, vein, 0.96);
        if (level !== 7) tri(a, q, d, vein, 0.89);
        a = p;
        d = q;
      }
      if (random() > 0.5) {
        tri(a, b, c, tint, glint * shade);
        tri(a, c, d, tint, glint);
      } else {
        tri(a, b, d, tint, glint);
        tri(b, c, d, tint, glint * shade);
      }
    }
  }
  const profile = cliff
    ? [
        [-1, 0.54, 0x2585b9],
        [-0.12, 1.1, 0x168ac2],
        [0.028, 1.03, 0x1685b9],
        [0.125, 0.96, 0x32d2db],
        [0.56, 0.875 - 0.21 * style, 0x65cbf0],
        [0.85, 0.83 - 0.37 * style, 0xa9ecff],
        [0.932, 0.86 - 0.4 * style, 0xd7f8ff],
        [1, 0.76 - 0.41 * style, 0xf7ffff],
      ]
    : [
        [-1, 0.74, 0x389dbe],
        [0.08, 1.01, 0x36bfd5],
        [0.71, 0.95, 0x76daec],
        [1, 0.81, 0xebffff],
      ];
  let previous;
  for (const [band, [level, scale, tint]] of profile.entries()) {
    const drift = Math.max(0, level) * peak * 0.245 * width;
    const row = rim.map(({ x, z, r, top, crack }) => {
      const shear =
        cliff && level > 0.1 && level < 0.9 ? (crack - 0.5) * 0.185 : 0;
      const size = r * (scale + (random() - 0.5) * 0.065 + shear);
      const y = height * level * (level < 0 ? 0.95 : top + shear * 1.2);
      return local(x * size + drift, z * size, y);
    });
    if (previous) wall(previous, row, tint, band);
    else if (cliff) {
      const keel = local(0, 0, -1.12 * height);
      for (let i = 0; i < count; i++)
        tri(row[(i + 1) % count], row[i], keel, tint);
    } else {
      for (let i = 1; i < count - 1; i++) tri(row[i + 1], row[i], row[0], tint);
    }
    previous = row;
  }
  const crown = local(peak * width * 0.245, 0, height * (cliff ? 0.96 : 1.02));
  for (let i = 0; i < count; i++)
    tri(
      previous[i],
      previous[(i + 1) % count],
      crown,
      0xf8ffff,
      0.91 + random() * 0.1,
    );
}

function land(random, material) {
  const body = facets();
  // Keep a saddle at the main sightline and open a few broad channels for
  // views obtained when orbiting, rather than surrounding the bay with walls.
  ridge(
    body,
    random,
    52,
    -78,
    83,
    [0, 6.2, 4, 9, 5, 7.5, 6.7, 3.5, 5.5, 7.3, 5.2, 7.35, 6, 3, 4.1, 0],
  );
  ridge(
    body,
    random,
    50,
    7,
    97,
    [0, 2.1, 4, 7.6, 6, 8.9, 3.3, 5, 7.8, 7, 5, 3.5, 6.5, 3, 0],
  );
  ridge(
    body,
    random,
    52,
    111,
    93,
    [0, 5.5, 4, 3, 8.3, 6.6, 7, 4.1, 5, 7.3, 4, 6.9, 8.2, 0],
  );
  ridge(body, random, 53, 221, 54, [0, 5, 6.1, 4, 8, 5.9, 7.5, 4, 3.5, 0]);
  ridge(body, random, 36, -48, 39, [0, 2, 5.6, 3.1, 6.7, 5, 5.9, 4, 2, 2.9, 0]);
  ridge(body, random, 36, 5, 44, [0, 1.8, 2.5, 4.5, 5, 3.1, 6.2, 4.3, 3.9, 0]);
  ridge(
    body,
    random,
    37,
    75,
    49,
    [0, 1.8, 3.4, 5.8, 4.2, 1.9, 5, 6.5, 4.5, 1.8, 0],
  );
  ridge(body, random, 36, 134, 43, [0, 4.9, 3.8, 6.9, 6.5, 4.6, 5.7, 1.7, 0]);
  ridge(body, random, 37, 200, 39, [0, 1.1, 3, 5, 4.1, 6.3, 5.8, 4.2, 0]);
  ridge(
    body,
    random,
    36,
    260,
    41,
    [0, 1.7, 3.6, 6.5, 4.6, 4.3, 6, 2.6, 1.8, 0],
  );
  // Azimuth, distance, width, depth, height, sharpness, rotation.
  const islands = [
    [-38, 24, 11, 6, 5.6, 0.76, 0.21],
    [-26, 23, 4.7, 3.8, 2.6, -0.84, -0.11],
    [-44, 20, 5.1, 3.6, 1.4, 0.12, 0.16],
    [-20, 22, 3.2, 2.1, 0.93, 0.53, -0.27],
    [31, 26, 14, 6, 3.1, 0.29, 0.15],
    [42, 24, 6.9, 4, 4.6, -0.91, -0.49],
    [20, 23, 5.4, 3.6, 1.57, 0.41, -0.15],
    [16, 21.8, 3.9, 2.1, 0.61, -0.1, 0.35],
    [66, 28, 9, 7, 6.4, -0.9, -0.4],
    [73, 25, 4.6, 4, 3.4, 0.5, 0.2],
    [106, 23, 12, 6, 2.7, 0.15, -0.26],
    [92, 21, 4.4, 4.3, 1.4, 0.44, 0.37],
    [134, 25, 6.4, 5.5, 3.5, 0.19, 0.41],
    [149, 28, 11, 8, 4.6, -0.37, 0.22],
    [176, 25, 8.2, 5.8, 6.1, 0.97, 0.29],
    [188, 25, 5.3, 5.2, 3.2, -0.72, -0.16],
    [191, 22, 4.5, 2, 1.9, -0.54, 0.15],
    [228, 25, 14, 7, 3.2, -0.23, 0.2],
    [213, 24, 5, 3.3, 2, 0.12, -0.35],
    [262, 25, 8, 6, 4.2, 0.68, -0.12],
    [271, 23, 4, 3, 2.8, -0.7, 0.24],
    [273, 21, 3.8, 3, 0.82, -0.06, 0.1],
    [295, 26, 9, 4, 2.2, -0.15, 0.4],
  ];
  for (const settings of islands) iceberg(body, random, ...settings);
  return body.mesh("Glacial coastline", material);
}

function gull(material) {
  const body = facets();
  const front = [0.17, 0.021, 0],
    back = [-0.14, -0.005, 0],
    top = [0, 0.067, 0],
    bottom = [0, -0.055, 0];
  const white = 0xf9ffff;
  for (const s of [-1, 1]) {
    const side = [0.025, 0.002, 0.065 * s],
      tail = [-0.24, 0.01, s * 0.09];
    body.tri(side, top, front, white);
    body.tri(side, front, bottom, 0xcdddeb);
    body.tri(side, top, back, 0xe7f7ff);
    body.tri(back, side, bottom, 0xaccddd);
    body.tri(front, [0.235, 0.014, 0], [0.14, 0.012, s * 0.02], 0xf0b861);
    body.tri(side, tail, back, white);
    body.tri([-0.22, 0.015, 0], tail, back, 0xe3f6ff);
    const elbow = [0.102, 0.14, 0.333 * s],
      wrist = [-0.075, 0.087, 0.32 * s],
      tip = [-0.136, 0.041, 0.655 * s];
    body.tri(top, back, elbow, 0xe2f4ff);
    body.tri(back, wrist, elbow, 0xc0dced);
    const finger = [-0.053, 0.088, 0.451 * s];
    body.tri(elbow, wrist, finger, white);
    body.tri(finger, wrist, tip, 0x446c93);
  }
  const bird = body.mesh("Gull", material);
  const position = bird.geometry.attributes.position,
    base = position.array.slice();
  position.setUsage(THREE.DynamicDrawUsage);
  const flap = (t) => {
    const active = Math.max(0, Math.sin(t * 1.15));
    for (let k = 0; k < position.count; k++) {
      const span = Math.abs(base[k * 3 + 2]);
      if (span < 0.1) continue;
      position.setY(
        k,
        base[k * 3 + 1] + span * 0.55 * active * Math.sin(t * 9 - span * 2),
      );
    }
    position.needsUpdate = true;
  };
  return { bird, flap };
}

export function makeHorizon() {
  let seed = 8601;
  const random = () =>
    ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const root = new THREE.Group();
  root.name = "Archipelago";
  const material = new THREE.MeshLambertMaterial({
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  root.add(land(random, material));
  const floes = [];
  for (let i = 0; i < 4; i++) {
    const body = facets();
    for (let j = 0; j < 15; j++) {
      const scale = 0.45 + random() * 2.16;
      iceberg(
        body,
        random,
        (i + 4 * j + random() * 0.82) * 6,
        17.1 + random() * 9.5,
        scale,
        scale * 0.58,
        scale * (0.1 + random() * 0.17),
        0,
        random(),
      );
    }
    const obj = body.mesh("Drifting fragments", material);
    floes.push(obj);
    root.add(obj);
  }
  const plumage = new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  const flock = Array.from({ length: 3 }, (_, index) => {
    const entry = gull(plumage);
    entry.bird.scale.setScalar(1.23 - index * 0.075);
    root.add(entry.bird);
    return entry;
  });
  function update({ time, ice }) {
    floes.forEach((obj, i) => {
      obj.position.y =
        Math.sin(0.52 * time + 2 * i) * 0.041 - (1 - ice) * (0.18 + 0.082 * i);
      obj.rotation.y = 0.018 * Math.sin(0.13 * time + i);
    });
    flock.forEach(({ bird, flap }, i) => {
      const t = time + i * 2.4,
        a = t * 0.079 - 0.32;
      const distance = 16.4 + i * 0.48;
      bird.position.set(
        ...polar(a, distance, 4.65 + i * 0.31 + Math.sin(t * 0.75) * 0.27),
      );
      bird.rotation.set(
        0.2 + 0.12 * Math.cos(t * 0.96),
        -a,
        0.1 * Math.cos(t * 0.75),
        "YXZ",
      );
      flap(t);
    });
  }
  update({ time: 0, ice: 1 });
  return { root, update };
}
