import * as THREE from "three";
import { refine } from "./profile.js";

// The swim axis is +X. Each station is [x, centre y, half breadth,
// height above centre, depth below centre]. The two outlines deliberately
// differ: a rounded melon and a scooped chin, or a flat resting belly.
const whaleSections = [
  [-1.78, 0.016, 0.025, 0.034, 0.035],
  [-1.65, 0.018, 0.097, 0.068, 0.06],
  [-1.5, 0.025, 0.117, 0.127, 0.115],
  [-1.29, 0.014, 0.14, 0.194, 0.175],
  [-1.05, 0.0, 0.203, 0.257, 0.235],
  [-0.8, -0.014, 0.278, 0.334, 0.31],
  [-0.54, -0.01, 0.379, 0.416, 0.415],
  [-0.25, 0.0, 0.469, 0.491, 0.479],
  [0.04, 0.015, 0.507, 0.521, 0.519],
  [0.32, 0.023, 0.517, 0.529, 0.545],
  [0.56, 0.026, 0.492, 0.513, 0.528],
  [0.73, 0.02, 0.458, 0.484, 0.468],
  [0.9, 0.008, 0.415, 0.447, 0.415],
  [1.04, 0.006, 0.385, 0.442, 0.395],
  [1.16, 0.016, 0.38, 0.484, 0.383],
  [1.29, 0.032, 0.394, 0.544, 0.394],
  [1.415, 0.02, 0.39, 0.55, 0.39],
  [1.54, 0.01, 0.366, 0.515, 0.36],
  [1.655, -0.022, 0.334, 0.456, 0.325],
  [1.744, -0.05, 0.3, 0.343, 0.305],
  [1.8, -0.072, 0.265, 0.228, 0.27],
  [1.84, -0.091, 0.244, 0.135, 0.228],
  [1.9, -0.111, 0.216, 0.099, 0.186],
  [1.977, -0.116, 0.171, 0.105, 0.135],
  [2.03, -0.109, 0.123, 0.093, 0.096],
  [2.069, -0.098, 0.067, 0.058, 0.05],
  [2.08, -0.093, 0.003, 0.004, 0.004],
];
const sealSections = [
  [-0.849, 0.154, 0.049, 0.053, 0.04],
  [-0.774, 0.164, 0.115, 0.086, 0.066],
  [-0.691, 0.159, 0.167, 0.134, 0.116],
  [-0.543, 0.205, 0.227, 0.195, 0.182],
  [-0.377, 0.252, 0.275, 0.235, 0.252],
  [-0.188, 0.276, 0.311, 0.272, 0.276],
  [0.007, 0.283, 0.334, 0.301, 0.283],
  [0.191, 0.289, 0.319, 0.299, 0.289],
  [0.329, 0.312, 0.306, 0.284, 0.304],
  [0.433, 0.353, 0.281, 0.267, 0.3],
  [0.506, 0.42, 0.249, 0.241, 0.297],
  [0.565, 0.496, 0.227, 0.217, 0.284],
  [0.622, 0.582, 0.222, 0.204, 0.263],
  [0.681, 0.646, 0.226, 0.201, 0.245],
  [0.742, 0.67, 0.233, 0.216, 0.224],
  [0.806, 0.674, 0.233, 0.211, 0.197],
  [0.875, 0.671, 0.207, 0.176, 0.176],
  [0.925, 0.655, 0.174, 0.14, 0.148],
  [0.972, 0.644, 0.132, 0.095, 0.11],
  [1.016, 0.651, 0.097, 0.068, 0.076],
  [1.039, 0.655, 0.057, 0.045, 0.043],
  [1.046, 0.66, 0.002, 0.003, 0.003],
];
const { sin, cos, PI } = Math,
  tau = 2 * PI;
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tint = (a, b, m) => new THREE.Color(a).lerp(new THREE.Color(b), m);
const tone = (rgb) => new THREE.Color(rgb);
const sides = [1, -1];
const stationPoint = ([x, y, w, h, d], angle) =>
  V(x, y + cos(angle) * (cos(angle) > 0 ? h : d), w * sin(angle));

// Static face details share a draw call, even the fine whiskers. The
// vertices stay in skull coordinates, so turning doesn't make them slide.
class Parts {
  verts = [];
  colors = [];
  faces = [];
  vertex(p, c) {
    this.verts.push(p.x, p.y, p.z);
    this.colors.push(c.r, c.g, c.b);
  }
  // Share the closing edge and both poles, except where texture UVs wrap.
  rings(length, sides, point, { seam = false, poles = false } = {}) {
    let previous;
    for (let i = 0; i < length; i++) {
      const pole = poles && (i === 0 || i === length - 1);
      const first = this.verts.length / 3;
      for (let j = 0; j < (pole ? 1 : sides + Number(seam)); j++) {
        point(i, (tau * j) / sides);
      }
      if (previous) {
        for (let j = 0; j < sides; j++) {
          const next = seam ? j + 1 : (j + 1) % sides;
          const a = previous.first + (previous.pole ? 0 : j);
          const b = previous.first + (previous.pole ? 0 : next);
          const c = first + (pole ? 0 : j);
          if (!previous.pole) this.faces.push(a, b, c);
          if (!pole) this.faces.push(b, first + next, c);
        }
      }
      previous = { first, pole };
    }
  }
  oval(p, r, color, n = 8, m = 5) {
    n *= 2;
    m *= 2;
    const c = tone(color);
    this.rings(
      m + 1,
      n,
      (i, t) => {
        const a = (i * PI) / m;
        this.vertex(
          V(
            p.x - r[0] * cos(a),
            p.y + r[1] * sin(a) * cos(t),
            p.z + r[2] * sin(a) * sin(t),
          ),
          c,
        );
      },
      { poles: true },
    );
  }
  tube(path, radius, color, n = 5) {
    const c = tone(color);
    this.rings(path.length, Math.max(n, 8), (i, t) => {
      const tangent = path[Math.min(path.length - 1, i + 1)]
        .clone()
        .sub(path[Math.max(0, i - 1)])
        .normalize();
      const normal = V(0, 1, 0).cross(tangent).normalize();
      const up = tangent.clone().cross(normal);
      const r = Array.isArray(radius) ? radius[i] : radius;
      this.vertex(
        path[i]
          .clone()
          .addScaledVector(normal, r * cos(t))
          .addScaledVector(up, r * sin(t)),
        c,
      );
    });
  }
  mesh(parent, options = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.verts, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    g.setIndex(this.faces);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.78,
        ...options,
      }),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
}

// Map a mouth line or a nostril to the exact triangles of a changing
// profile. In profile x fixes a section and angle runs down from the ridge.
function skinPoint(rows, n, x, angle) {
  let i = rows.length - 1;
  while (i > 0 && rows[i][0] > x) i--;
  const a = rows[i],
    b = rows[i + 1] || a;
  const j = Math.floor((angle / tau) * n),
    u = (x - a[0]) / (b[0] - a[0] || 1),
    v = (angle / tau) * n - j;
  const t = (j * tau) / n,
    t2 = ((j + 1) * tau) / n;
  const p = stationPoint(a, t2),
    q = stationPoint(b, t);
  if (u + v <= 1)
    return stationPoint(a, t)
      .multiplyScalar(1 - u - v)
      .addScaledVector(p, v)
      .addScaledVector(q, u);
  return stationPoint(b, t2)
    .multiplyScalar(u + v - 1)
    .addScaledVector(p, 1 - u)
    .addScaledVector(q, 1 - v);
}

// A deterministic coat generated in skin coordinates. The pale outlines
// deform with the flank and continue across the dorsal UV seam.
function ringsTexture() {
  const width = 512,
    height = 384;
  const rgba = new Uint8Array(width * height * 4).fill(255);
  for (let x = 0; x < width; x++)
    for (let y = 0; y < height; y++) {
      const k = (x + y * width) * 4;
      const ventral = Math.abs(y - height / 2) / (height / 2);
      const gradient = 1 - 0.64 * smoothstep(ventral, 0, 0.81);
      rgba[k] = rgba[k + 1] = rgba[k + 2] = 255 * gradient;
    }
  let seed = 17421;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 11; i++)
    for (let j = -4; j <= 4; j++) {
      const cx = 41 + i * 34 + 22 * random(),
        cy = j * 26 + 14 * (i % 2) + 19 * random() - 11;
      const rx = 5 + random() * 12,
        ry = rx * (0.69 + 0.4 * random());
      const shift = random() * tau;
      for (let x = Math.floor(cx - rx * 1.5); x < cx + rx * 1.5; x++)
        for (let y = Math.floor(cy - ry * 1.5); y < cy + ry * 1.5; y++) {
          const u = (x - cx) / rx,
            v = (y - cy) / ry;
          const a = Math.atan2(u, v);
          const d =
            Math.hypot(u, v) +
            0.07 * sin(a * 3 + shift) +
            0.04 * cos(a * 7 + shift);
          const k = 4 * (x + ((y + height) % height) * width);
          if (d >= 1.12) continue;
          const rim = lerp(49, 189, smoothstep(d, 0.5, 0.76));
          const v0 = lerp(rgba[k], rim, 1 - smoothstep(d, 0.78, 1.12));
          rgba[k] = rgba[k + 1] = rgba[k + 2] = v0;
        }
    }
  const map = new THREE.DataTexture(rgba, width, height);
  map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Flippers widen and flatten along the local +Z (or aft, -X) axis.
// The negative-Z counterpart is a reflection of the same control net.
function blade(parent, rows, upper, lower, aft = false) {
  const parts = new Parts();
  rows = refine(rows);
  parts.rings(rows.length, 20, (i, a) => {
    const [x, y, z, w, h] = rows[i];
    const p = V(
      x - (aft ? 0 : w * sin(a)),
      y + h * cos(a),
      z - (aft ? w * sin(a) : 0),
    );
    parts.vertex(p, tint(lower, upper, 0.5 + 0.5 * cos(a)));
  });
  return parts.mesh(parent);
}
function pair(parent, rows, upper, lower, aft = false) {
  const first = blade(parent, rows, upper, lower, aft);
  const other = first.clone();
  other.scale.z = -1;
  parent.add(other);
  return [first, other];
}

function eyes(head, whale) {
  const parts = new Parts();
  parts.oval(V(0, 0, 0), [1.12, 1.03, 0.65], 0x445263, 10, 6);
  parts.oval(V(0.06, 0.02, 0.18), [1, 0.94, 0.66], 0x06192a, 10, 6);
  parts.oval(V(0.23, 0.35, 0.79), [0.21, 0.21, 0.124], 0xf7ffff, 6, 4);
  parts.oval(V(-0.36, -0.22, 0.8), [0.09, 0.09, 0.07], 0x9ddcff, 5, 4);
  const first = parts.mesh(head, { roughness: 0.22 });
  const second = first.clone();
  head.add(second);
  const size = whale ? 0.047 : 0.052;
  [first, second].forEach((obj, i) => {
    obj.position.copy(
      whale
        ? V(1.483, -0.027, sides[i] * 0.369)
        : V(0.907, 0.723, sides[i] * 0.16),
    );
    obj.rotation.y = sides[i] * (whale ? 0.24 : 0.68) + (i ? PI : 0);
    obj.rotation.x = -0.17 * sides[i];
    obj.scale.setScalar(size);
  });
  return (time) => {
    const blink = Math.pow(
      0.5 + 0.5 * cos(time * 1.61 + (whale ? 1 : 2.6)),
      210,
    );
    first.scale.y = second.scale.y = size * (1 - 0.97 * blink);
  };
}

function whaleFace(head, rows, n) {
  const parts = new Parts();
  parts.oval(V(2.079, -0.093, 0), [0.008, 0.01, 0.019], 0x455e78, 6, 4);
  const blowhole = new THREE.Object3D();
  blowhole.position.copy(skinPoint(rows, n, 1.16, 0));
  head.add(blowhole);
  parts.oval(blowhole.position, [0.028, 0.009, 0.065], 0x406582, 10, 4);
  for (const side of sides) {
    const arc = [
      [1.63, 1.88],
      [1.68, 1.93],
      [1.72, 1.965],
      [1.762, 1.985],
      [1.8, 1.975],
      [1.84, 1.94],
      [1.9, 1.87],
      [1.977, 1.71],
      [2.03, 1.61],
      [2.069, 1.59],
      [2.079, 1.57],
    ];
    parts.tube(
      arc.map(([x, a]) => skinPoint(rows, n, x, side * a)),
      [
        0.002, 0.013, 0.016, 0.015, 0.014, 0.013, 0.012, 0.011, 0.01, 0.01,
        0.009,
      ],
      0x455e78,
    );
    parts.tube(
      [
        V(1.407, 0.041, side * 0.392),
        V(1.474, 0.054, side * 0.383),
        V(1.546, 0.045, side * 0.364),
      ],
      [0.002, 0.008, 0.002],
      0x91abc2,
    );
  }
  parts.mesh(head);
  return blowhole;
}
function sealFace(head) {
  const parts = new Parts();
  for (const side of sides) {
    parts.oval(
      V(1.001, 0.625, side * 0.055),
      [0.063, 0.066, 0.079],
      0xc2d5da,
      10,
      6,
    );
    parts.oval(
      V(1.048, 0.675, side * 0.018),
      [0.022, 0.024, 0.033],
      0x1b2d3d,
      8,
      4,
    );
    parts.oval(
      V(1.066, 0.68, side * 0.024),
      [0.009, 0.01, 0.012],
      0x031121,
      6,
      4,
    );
    parts.tube(
      [
        V(1.054, 0.594, 0),
        V(1.053, 0.579, side * 0.035),
        V(1.034, 0.576, side * 0.074),
        V(0.997, 0.58, side * 0.108),
      ],
      [0.006, 0.006, 0.005, 0.002],
      0x314957,
    );
    for (let i = 0; i < 6; i++) {
      const y = 0.646 - 0.012 * i,
        x = 1.023 + 0.012 * (i % 2);
      const p = V(x, y, side * (0.115 - 0.005 * i));
      parts.tube(
        [
          p,
          V(x + 0.032, y + 0.005, side * 0.183),
          V(x + 0.05, y + 0.003 - 0.003 * i, side * 0.235),
          V(
            x + 0.062 + 0.004 * i,
            y - 0.013 - 0.011 * i,
            side * (0.31 - 0.008 * i),
          ),
        ],
        [0.0038, 0.003, 0.0024, 0.0006],
        0xddf4ff,
        4,
      );
      parts.oval(p, [0.006, 0.006, 0.006], 0x546373, 4, 3);
    }
  }
  parts.tube(
    [V(1.06, 0.663, 0), V(1.053, 0.626, 0), V(1.054, 0.595, 0)],
    0.006,
    0x182b3e,
  );
  parts.mesh(head);
}

// Blend the articulated head and tail into a flexible trunk. Keep the
// mouth and blowhole attached to the same refined sections as the skin.
function bodyRig(parent, whale) {
  const rows = refine(whale ? whaleSections : sealSections);
  const n = 48;
  const parts = new Parts(),
    uv = [];
  parts.rings(
    rows.length,
    n,
    (i, a) => {
      const row = rows[i],
        x = row[0],
        p = stationPoint(row, a);
      let color;
      if (whale) {
        color = tint(0xacc9e0, 0xfffdf6, smoothstep(cos(a), -0.94, 0.55));
        color.lerp(tone(0xdaedf2), smoothstep(x, 1.7, 2.08) * 0.27);
      } else {
        const cheeks = smoothstep(x, 0.74, 1.01);
        color = tint(0xf8fffa, 0x8aa5bb, smoothstep(cos(a), -0.61, 0.84));
        color.lerp(tone(0xc3d4d7), 0.55 * cheeks);
      }
      parts.vertex(p, color);
      uv.push((x + 0.85) / 1.9, a / tau);
    },
    { seam: true },
  );
  const skin = parts.mesh(
    parent,
    whale ? { roughness: 0.5 } : { map: ringsTexture(), roughness: 0.69 },
  );
  const g = skin.geometry;
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.boundingSphere = new THREE.Sphere(V(0, 0.2, 0), whale ? 2.4 : 1.45);
  const points = g.getAttribute("position");
  const source = points.array.slice();
  const normals = g.getAttribute("normal").setUsage(THREE.DynamicDrawUsage);
  const seamNormal = V(),
    other = V();
  function smoothSkin() {
    g.computeVertexNormals();
    // Both copies of the dorsal seam need identical normals even as the
    // backbone flexes and the two sides receive different lighting.
    for (let i = 0; i < rows.length; i++) {
      const first = i * (n + 1),
        last = first + n;
      seamNormal
        .fromBufferAttribute(normals, first)
        .add(other.fromBufferAttribute(normals, last))
        .normalize();
      normals.setXYZ(first, seamNormal.x, seamNormal.y, seamNormal.z);
      normals.setXYZ(last, seamNormal.x, seamNormal.y, seamNormal.z);
    }
  }
  smoothSkin();
  points.setUsage(THREE.DynamicDrawUsage);
  const head = new THREE.Group(),
    tail = new THREE.Group();
  parent.add(head, tail);
  const face = whale ? whaleFace(head, rows, n) : sealFace(head);
  const blink = eyes(head, whale);
  const vertex = new THREE.Vector3(),
    pivot = new THREE.Vector3();
  const setFrame = (frame, x, y, tilt, yaw, roll) => {
    frame.rotation.set(roll, -yaw, tilt, "YZX");
    pivot.set(x, y, 0);
    frame.position
      .copy(pivot)
      .applyQuaternion(frame.quaternion)
      .negate()
      .add(pivot);
    frame.updateMatrix();
  };
  const headWeight = rows.map(([x]) =>
    whale ? smoothstep(x, 0.43, 1.14) : smoothstep(x, 0.25, 0.665),
  );
  const tailWeight = rows.map(([x]) =>
    whale ? 1 - smoothstep(x, -1.49, 0.12) : 1 - smoothstep(x, -0.77, 0.04),
  );
  function pose(t, tilt, yaw, tailTilt, sweep, twist, breathe) {
    blink(t);
    setFrame(head, whale ? 0.78 : 0.465, whale ? 0 : 0.435, tilt, yaw, 0);
    setFrame(
      tail,
      whale ? -0.78 : -0.325,
      whale ? 0 : 0.235,
      tailTilt,
      sweep,
      twist,
    );
    for (let i = 0; i < rows.length; i++) {
      const att = tailWeight[i] || headWeight[i];
      const mat = tailWeight[i] ? tail.matrix : head.matrix;
      for (let j = 0; j <= n; j++) {
        const k = 3 * (i * (n + 1) + j);
        vertex.fromArray(source, k).applyMatrix4(mat);
        points.array[k] = lerp(source[k], vertex.x, att);
        points.array[k + 1] =
          lerp(source[k + 1], vertex.y, att) +
          breathe * (1 - att) * Math.max(0, source[k + 1]);
        points.array[k + 2] = lerp(source[k + 2], vertex.z, att);
      }
    }
    points.needsUpdate = true;
    smoothSkin();
  }
  return { pose, tail, blowhole: face };
}

function makeRig(whale) {
  const root = new THREE.Group(),
    swivel = new THREE.Group(),
    body = new THREE.Group();
  root.name = whale ? "Beluga" : "Ringed seal";
  root.add(swivel);
  swivel.add(body);
  const { pose, tail, blowhole } = bodyRig(body, whale);
  const fins = whale
    ? pair(
        body,
        [
          [0.0, 0.0, -0.07, 0.06, 0.034],
          [0.0, 0.0, 0.0, 0.186, 0.078],
          [-0.037, -0.029, 0.093, 0.207, 0.076],
          [-0.143, -0.105, 0.215, 0.208, 0.061],
          [-0.265, -0.127, 0.327, 0.171, 0.046],
          [-0.356, -0.125, 0.401, 0.121, 0.029],
          [-0.412, -0.111, 0.45, 0.071, 0.022],
          [-0.438, -0.11, 0.472, 0.004, 0.004],
        ],
        0xecfcff,
        0x8baac6,
      )
    : pair(
        body,
        [
          [0, 0, -0.12, 0.068, 0.039],
          [0, 0, 0, 0.121, 0.086],
          [-0.026, -0.078, 0.053, 0.1, 0.056],
          [-0.083, -0.14, 0.105, 0.109, 0.043],
          [-0.16, -0.168, 0.169, 0.09, 0.025],
          [-0.199, -0.166, 0.211, 0.061, 0.019],
          [-0.221, -0.156, 0.235, 0.008, 0.006],
        ],
        0x627a8d,
        0x3d5b6e,
      );
  if (whale) {
    pair(
      tail,
      [
        [-1.718, 0.02, 0.0, 0.133, 0.056],
        [-1.735, 0.018, 0.064, 0.186, 0.067],
        [-1.751, 0.01, 0.153, 0.227, 0.062],
        [-1.794, 0.008, 0.258, 0.217, 0.05],
        [-1.847, 0.02, 0.363, 0.184, 0.043],
        [-1.944, 0.052, 0.508, 0.11, 0.027],
        [-2.016, 0.092, 0.577, 0.043, 0.02],
        [-2.061, 0.138, 0.615, 0.003, 0.003],
      ],
      0xe0f5ff,
      0x92b8cb,
    );
  } else {
    pair(
      tail,
      [
        [-0.661, 0.156, 0.075, 0.045, 0.023],
        [-0.773, 0.137, 0.089, 0.07, 0.038],
        [-0.873, 0.121, 0.118, 0.077, 0.029],
        [-0.935, 0.125, 0.142, 0.102, 0.023],
        [-1.012, 0.168, 0.178, 0.093, 0.02],
        [-1.075, 0.222, 0.198, 0.06, 0.014],
        [-1.132, 0.257, 0.204, 0.007, 0.006],
      ],
      0x5e7684,
      0x345364,
      true,
    );
  }
  let ready = false,
    waveTime = 0,
    wet = 0,
    peek = 0,
    dive = 0,
    surface = 0,
    gaze = 0;
  function update({
    time: t = 0,
    dt = 0.016,
    sample = false,
    mode = whale ? "swim" : "rest",
    action = "",
    phase = 0,
    speed = 0,
    look = 0,
    waveSide = -1,
  } = {}) {
    const step = clamp(dt, 0, 0.12),
      blend = ready && !sample ? 1 - Math.exp(-step * 6.6) : 1;
    ready = true;
    wet = lerp(wet, mode !== "rest" ? 1 : 0, blend);
    peek = lerp(peek, mode === "peek" ? 1 : 0, blend);
    surface = lerp(surface, mode === "surface" ? 1 : 0, blend);
    dive = lerp(dive, mode === "dive" ? 1 : 0, blend);
    gaze = lerp(gaze, clamp(look, -1, 1), blend);
    const a = clamp(phase, 0, 1),
      pulse = sin(PI * a) ** 2;
    const call = action === "call" ? pulse : 0;
    const wave = action === "wave" ? pulse : 0;
    const splash = action === "splash" ? pulse : 0;
    const roll = action === "roll" ? a * a * (3 - 2 * a) : 0;
    const reach = clamp(speed, 0, 1.8);
    const frequency = 1.92 + 1.75 * reach + 4.5 * splash;
    waveTime = sample ? t * frequency : waveTime + step * frequency;
    if (whale) {
      const power = 0.4 + reach * 0.29 + 0.36 * dive;
      swivel.position.y =
        0.039 * sin(waveTime - 0.45) +
        0.065 * surface +
        0.061 * call -
        0.09 * dive;
      swivel.rotation.z =
        0.027 * sin(waveTime) + 0.049 * surface - 0.12 * dive + 0.048 * call;
      body.rotation.x = roll * tau + 0.055 * sin(t * 0.91) - 0.18 * gaze;
      pose(
        t,
        0.024 * sin(t * 1.72) + 0.073 * surface - 0.082 * dive + 0.125 * call,
        0.16 * gaze + 0.041 * cos(t * 1.4),
        (0.3 * power + 0.4 * splash) * sin(waveTime - 1.2) - 0.34 * splash,
        0.073 * cos(waveTime * 0.48),
        0.071 * sin(waveTime * 0.67),
        0.009 * cos(t * 1.9),
      );
    } else {
      swivel.position.y =
        wet * (-0.368 + 0.019 * sin(waveTime)) -
        0.236 * peek -
        0.392 * dive +
        0.004 * wave;
      swivel.rotation.z =
        -0.21 * wet + 0.884 * peek - 0.226 * dive + 0.04 * wave;
      // Roll around the spine rather than the ice-plane origin. Ashore the
      // seal only rocks its shoulders and slides a foreflipper underneath.
      const rock =
        0.023 * sin(t * 0.91) +
        0.035 * wet +
        (wet > 0.5 ? roll * tau : 0.26 * (action === "roll" ? pulse : 0));
      body.rotation.x = rock;
      body.position.set(0, 0.29 * (1 - cos(rock)), -0.29 * sin(rock));
      pose(
        t,
        -0.108 * (1 - wet) +
          0.048 * sin(1.93 * t) +
          0.086 * wet -
          0.16 * peek +
          0.28 * wave +
          0.23 * call,
        0.71 * gaze + 0.12 * sin(0.78 * t) - 0.03 * wet + 0.09 * wave,
        0.098 * sin(2.33 * t) * (1 - wet) + 0.048 * wet * sin(waveTime),
        (0.24 * wet + 0.38 * splash) * sin(waveTime * 1.55),
        0.07 * cos(waveTime),
        0.018 * cos(t * 2.48),
      );
    }
    for (let i = 0; i < 2; i++) {
      const s = sides[i],
        arm = fins[i];
      if (whale) {
        arm.position.set(0.716, -0.204, 0.344 * s);
        arm.scale.z = 1.25 * s;
        arm.rotation.x =
          s * (0.15 + 0.21 * sin(waveTime - 0.74) + 0.14 * dive - 0.8 * wave);
        arm.rotation.y = s * (-0.11 - 0.21 * reach + 0.071 * sin(waveTime));
      } else {
        const hello = s === waveSide ? wave : 0;
        arm.position.set(
          0.37 - 0.028 * hello,
          0.191 + 0.08 * hello,
          s * (0.205 + 0.014 * hello),
        );
        const lift = hello * (1.65 + 0.34 * cos(a * tau * 4));
        arm.rotation.x =
          -s *
          (lift +
            0.29 * wet * sin(waveTime) +
            0.06 * wet +
            Math.max(0, -s * body.rotation.x) * (1 - wet));
        arm.rotation.y = s * (-0.4 * wet + 0.15 * wet * cos(waveTime));
      }
    }
  }
  return { root, update, blowhole };
}
export const makeBeluga = () => makeRig(true);
export const makeSeal = () => makeRig(false);
