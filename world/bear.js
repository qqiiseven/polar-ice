import * as THREE from "three";
import { coatBlender } from "./coat.js";
import { refine } from "./profile.js";

// Sculpted in the bind pose, in metres, with the muzzle pointing along +X.
// Keep the rig outside the scene graph: all the fur, claws and face details
// share one draw call, and hit testing sees exactly the posed vertices.
export function makeBear() {
  const root = new THREE.Group();
  root.name = "Polar bear";
  const { sin, cos, PI, hypot } = Math;
  const tau = 2 * PI,
    mix = THREE.MathUtils.lerp;
  const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
  const smooth = (v) => {
    const t = clamp(v);
    return t * t * (3 - 2 * t);
  };
  const rig = new THREE.Object3D(),
    bones = [];
  function joint(x, y, z, parent) {
    const node = new THREE.Object3D();
    const bind = new THREE.Vector3(x, y, z);
    node.position.copy(bind);
    if (parent) node.position.sub(parent.bind);
    (parent?.node ?? rig).add(node);
    const bone = {
      bind,
      node,
      matrix: new THREE.Matrix4(),
      inverse: new THREE.Matrix4().makeTranslation(-x, -y, -z),
    };
    bones.push(bone);
    return bone;
  }
  const torso = joint(0, 1.02, 0);
  const neck = joint(0.53, 1.11, 0, torso);
  const skull = joint(1.065, 1.294, 0, neck);
  const tail = joint(-1.111, 1.09, 0, torso);
  const positions = [],
    colors = [],
    faces = [],
    skin = [];
  const blend = (a, b, t) => ({ a, b, t });
  const fur = 0xfef4e9,
    ivory = 0xfef6f0,
    shade = 0xd3d9e0,
    cool = 0xbcbfc8,
    ink = 0x1e2530;
  const rgb = (color) => new THREE.Color(color);
  function vertex(p, bone, color) {
    const slot = skin.length;
    positions.push(...p);
    colors.push(color.r, color.g, color.b);
    skin.push(bone.node ? { a: bone, b: null, t: 0 } : bone);
    return slot;
  }

  // Express the attachment as a continuous distance along a joint chain.
  // Interpolate it with the outline once at build time, then skin every
  // sample between its two neighbouring bones during animation.
  function skinProfile(rows, column, joints = [rows[0][column]]) {
    const keys = rows.map((row) => {
      const copy = row.slice();
      const link = row[column];
      copy[column] = link.node
        ? joints.indexOf(link)
        : mix(joints.indexOf(link.a), joints.indexOf(link.b), link.t);
      return copy;
    });
    return refine(keys).map((row) => {
      const u = row[column],
        i = Math.floor(u);
      row[column] =
        u === i ? joints[i] : blend(joints[i], joints[i + 1], u - i);
      return row;
    });
  }

  // Join closed cross-sections. Radius changes along the profile give each
  // silhouette its landmarks: haunches, shoulder blades, brow and nasal bridge.
  function loft(rows, n, point) {
    let previous;
    rows.forEach((row, j) => {
      const ring = [];
      for (let i = 0; i < n; i++)
        ring.push(vertex(...point(row, (i * tau) / n, j)));
      // Give each end a centred cap. A fan based on a rim vertex would
      // pull its normal along the main axis and leave a visible crease.
      const cap = j === 0 || j === rows.length - 1;
      let center;
      if (cap) {
        const p = [0, 0, 0];
        for (const v of ring)
          for (let k = 0; k < 3; k++) p[k] += positions[v * 3 + k] / n;
        const v = ring[0];
        center = vertex(p, skin[v], new THREE.Color().fromArray(colors, 3 * v));
      }
      for (let i = 0; i < n; i++) {
        const a = ring[i],
          b = ring[(i + 1) % n];
        if (previous) {
          const c = previous[i],
            d = previous[(i + 1) % n];
          faces.push(c, d, a, d, b, a);
        }
        if (cap) {
          if (j === 0) faces.push(center, b, a);
          else faces.push(center, a, b);
        }
      }
      previous = ring;
    });
  }
  function axial(rows, n = 12, color = fur, tint = shade, joints) {
    if (rows.length > 3) rows = skinProfile(rows, 4, joints);
    loft(rows, n, ([x, y, height, width, bone, z = 0], a) => {
      const h = cos(a);
      return [
        [x, y + height * h, z + width * sin(a) * (1 - 0.045 * h)],
        bone,
        rgb(tint).lerp(rgb(color), smooth(0.82 + 0.58 * h)),
      ];
    });
  }
  // Small details share the very same skinning and colour pipeline.
  function oval(
    bone,
    x,
    y,
    z,
    rx,
    ry,
    rz,
    c,
    n = 7,
    rings = 5,
    angles = [0, 0, 0],
  ) {
    const rot = new THREE.Euler(...angles);
    n *= 2;
    rings *= 2;
    const rows = Array.from(
      { length: rings },
      (_, i) => -PI / 2 + 0.055 + (i * (PI - 0.11)) / (rings - 1),
    );
    loft(rows, n, (t, a) => {
      const p = new THREE.Vector3(
        rx * sin(t),
        ry * cos(a) * cos(t),
        rz * sin(a) * cos(t),
      ).applyEuler(rot);
      return [[x + p.x, y + p.y, z + p.z], bone, rgb(c)];
    });
  }
  axial(
    [
      [-1.196, 1.038, 0.041, 0.045, torso],
      [-1.183, 1.038, 0.126, 0.15, torso],
      [-1.135, 1.022, 0.286, 0.286, torso],
      [-0.994, 1.024, 0.415, 0.404, torso],
      [-0.796, 1.035, 0.487, 0.486, torso],
      [-0.571, 1.018, 0.47, 0.47, torso],
      [-0.28, 0.988, 0.449, 0.439, torso],
      [-0.026, 0.983, 0.456, 0.453, torso],
      [0.234, 1.015, 0.478, 0.448, torso],
      [0.431, 1.061, 0.497, 0.447, torso],
      [0.575, 1.095, 0.445, 0.411, blend(torso, neck, 0.32)],
      [0.711, 1.145, 0.369, 0.361, blend(torso, neck, 0.8)],
      [0.848, 1.202, 0.321, 0.327, neck],
      [0.995, 1.245, 0.3, 0.298, blend(neck, skull, 0.18)],
      [1.105, 1.295, 0.309, 0.305, blend(neck, skull, 0.66)],
      [1.211, 1.337, 0.312, 0.311, skull],
      [1.312, 1.343, 0.292, 0.298, skull],
      [1.399, 1.322, 0.259, 0.265, skull],
      [1.474, 1.284, 0.213, 0.216, skull],
      [1.562, 1.255, 0.18, 0.187, skull],
      [1.693, 1.239, 0.147, 0.15, skull],
      [1.761, 1.253, 0.095, 0.11, skull],
    ],
    48,
    ivory,
    shade,
    [torso, neck, skull],
  );
  const back = [0, positions.length];
  axial(
    [
      [-1.304, 1.001, 0.026, 0.036, tail],
      [-1.252, 1.051, 0.087, 0.101, tail],
      [-1.167, 1.086, 0.112, 0.126, tail],
      [-1.062, 1.11, 0.069, 0.084, tail],
    ],
    20,
  );
  axial(
    [
      [1.666, 1.293, 0.069, 0.094, skull],
      [1.736, 1.292, 0.081, 0.122, skull],
      [1.796, 1.292, 0.063, 0.103, skull],
      [1.82, 1.289, 0.031, 0.069, skull],
    ],
    24,
    0x3c3940,
    0x141923,
  );
  const ears = [],
    eyes = [];
  for (const side of [-1, 1]) {
    const ear = joint(1.162, 1.54, side * 0.19, skull);
    ears.push(ear);
    oval(ear, 1.165, 1.586, side * 0.219, 0.073, 0.102, 0.098, fur, 9, 6, [
      side * 0.32,
      -side * 0.45,
      0.15,
    ]);
    oval(ear, 1.209, 1.588, side * 0.246, 0.029, 0.071, 0.066, 0xbab4a7, 8, 5, [
      side * 0.32,
      -side * 0.45,
      0.15,
    ]);
    const eye = joint(1.431, 1.399, side * 0.218, skull);
    eyes.push(eye);
    const angle = [side * 0.32, -side * 0.922, -0.1];
    oval(
      eye,
      1.429,
      1.395,
      side * 0.205,
      0.032,
      0.051,
      0.054,
      0xbcbab1,
      8,
      4,
      angle,
    );
    oval(
      eye,
      1.44,
      1.399,
      side * 0.219,
      0.029,
      0.036,
      0.038,
      0x27232a,
      8,
      5,
      angle,
    );
    oval(eye, 1.457, 1.414, side * 0.241, 0.009, 0.011, 0.009, 0xffffff, 5, 3);
    oval(
      skull,
      1.795,
      1.304,
      side * 0.078,
      0.021,
      0.017,
      0.024,
      0x0b0f17,
      6,
      4,
    );
    // The last segment wraps around the flat end of the muzzle.
    const lip = refine([
      [1.476, 1.194, 0.189, 0.003],
      [1.541, 1.161, 0.163, 0.01],
      [1.626, 1.15, 0.135, 0.01],
      [1.693, 1.153, 0.12, 0.009],
      [1.725, 1.164, 0.095, 0.0085],
      [1.75, 1.175, 0.076, 0.008],
      [1.762, 1.181, 0.068, 0.0075],
      [1.762, 1.194, 0.031, 0.006],
      [1.762, 1.19, 0, 0.005],
    ]);
    loft(lip, 10, ([x, y, z, r], a, i) => {
      const prev = lip[Math.max(0, i - 1)],
        next = lip[Math.min(i + 1, lip.length - 1)];
      const t = Math.atan2(side * (next[2] - prev[2]), next[0] - prev[0]);
      return [
        [
          x - r * sin(a) * sin(t),
          y + r * cos(a),
          side * z + r * sin(a) * cos(t),
        ],
        skull,
        rgb(ink),
      ];
    });
  }
  oval(skull, 1.762, 1.207, 0, 0.005, 0.02, 0.005, ink, 5, 3);

  const legs = [];
  for (const front of [false, true])
    for (const side of [-1, 1]) {
      const x = front ? 0.484 : -0.724,
        z = side * 0.28;
      const upper = joint(x, 1.02, z),
        lower = joint(x, 0.57, z),
        foot = joint(x, 0.15, z);
      const hip = new THREE.Vector3(x, 1.02, z);
      const legStart = positions.length;
      const width = front ? 1.07 : 1.13;
      // Bellies of the muscles flow into the leg immediately below the shoulder.
      // Assign the middle rings across both joints so knees can bend without seams.
      loft(
        skinProfile(
          [
            [1.266, 0.109, 0.043, blend(upper, torso, 0.85)],
            [1.195, 0.194, 0.109, blend(upper, torso, 0.52)],
            [1.021, 0.238, 0.177, blend(upper, torso, 0.07)],
            [0.846, 0.249, 0.185, upper],
            [0.719, 0.218, 0.173, blend(upper, lower, 0.075)],
            [0.583, 0.183, 0.155, blend(upper, lower, 0.48)],
            [0.472, 0.152, 0.149, blend(upper, lower, 0.89)],
            [0.314, 0.137, 0.132, lower],
            [0.202, 0.12, 0.128, blend(lower, foot, 0.16)],
            [0.134, 0.103, 0.118, blend(lower, foot, 0.72)],
            [0.102, 0.085, 0.101, foot],
          ],
          3,
          [torso, upper, lower, foot],
        ),
        24,
        ([y, w, d, bone], a) => {
          // Match the cool underside of the trunk where the limbs emerge.
          const flank = smooth(
            0.82 + (0.58 * (y - (front ? 1.055 : 1.025))) / 0.48,
          );
          const tint = mix(
            clamp(0.9 - 0.54 * y + 0.14 * sin(a) * side),
            flank,
            0.94 * smooth((y - 0.38) / 0.33),
          );
          return [
            [x + w * cos(a) * width, y, z + d * sin(a)],
            bone,
            rgb(shade).lerp(rgb(ivory), tint),
          ];
        },
      );
      const leg = [legStart, positions.length];
      axial(
        [
          [x - 0.122, 0.139, 0.072, 0.079, foot, z],
          [x - 0.065, 0.126, 0.114, 0.122, foot, z],
          [x + 0.022, 0.126, 0.124, 0.143, foot, z],
          [x + 0.128, 0.106, 0.106, 0.158, foot, z],
          [x + 0.224, 0.083, 0.077, 0.141, foot, z],
          [x + 0.267, 0.074, 0.061, 0.094, foot, z],
          [x + 0.274, 0.065, 0.036, 0.048, foot, z],
        ],
        22,
        fur,
        cool,
      );
      const paw = [leg[1], positions.length];
      legs.push({ upper, lower, foot, hip, front, side, leg, paw });
      // The pads and claw tips are most visible as the animal lifts a paw.
      oval(foot, x + 0.084, 0.027, z, 0.113, 0.025, 0.105, 0x615b57, 7, 4);
      for (let toe = -2; toe <= 2; toe++) {
        const tip = x + 0.254 - 0.014 * toe * toe,
          tz = z + toe * 0.056;
        axial(
          [
            [tip - 0.041, 0.064, 0.026, 0.023, foot, tz],
            [tip + 0.012, 0.055, 0.017, 0.015, foot, tz],
            [tip + 0.037, 0.028, 0.004, 0.004, foot, tz],
          ],
          9,
          0x6d665e,
          ink,
        );
        oval(foot, tip - 0.055, 0.025, tz, 0.037, 0.018, 0.024, 0x635e5c, 5, 3);
      }
    }
  const blendCoat = coatBlender();
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.Float32BufferAttribute(positions, 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  geo.setAttribute("position", attr);
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(faces);
  // A conservative bound for all poses, including paws in mid-stroke.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.56, 0), 2.94);
  const surface = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: false,
      roughness: 0.91,
    }),
  );
  surface.name = "Polar bear / ivory coat";
  surface.castShadow = surface.receiveShadow = true;
  root.add(surface);
  const point = new THREE.Vector3(),
    second = new THREE.Vector3();
  function pose() {
    rig.updateMatrixWorld(true);
    for (const bone of bones)
      bone.matrix.multiplyMatrices(bone.node.matrixWorld, bone.inverse);
    for (let i = 0; i < skin.length; i++) {
      const { a, b, t } = skin[i];
      point.fromArray(positions, i * 3).applyMatrix4(a.matrix);
      if (b)
        point.lerp(
          second.fromArray(positions, i * 3).applyMatrix4(b.matrix),
          t,
        );
      attr.setXYZ(i, point.x, point.y, point.z);
    }
    attr.needsUpdate = true;
    geo.computeVertexNormals();
    for (const { leg, paw, upper, foot } of legs) {
      blendCoat(geo.attributes, upper.node.position, back, leg, 0.134);
      blendCoat(geo.attributes, foot.node.position, leg, paw, 0.055);
    }
  }

  const states = ["walk", "rest", "hunt", "swim", "jump", "stand"];
  const weight = {};
  let initialized = false,
    stride = 0,
    stroke = 0,
    gaze = 0;
  function update({
    time = 0,
    dt = 1 / 60,
    sample = false,
    mode = "stand",
    action = "",
    phase = 0,
    speed = 0,
    look = 0,
  } = {}) {
    const transition = initialized && !sample && dt < 0.25 ? 1 - Math.exp(-15 * dt) : 1;
    for (const key of states)
      weight[key] = mix(weight[key] ?? 0, mode === key ? 1 : 0, transition);
    gaze = mix(gaze, clamp(look, -1, 1), transition);
    initialized = true;
    const { walk, rest, hunt, swim, jump } = weight;
    const strideLength = 1.06;
    const pace = clamp(Math.abs(speed) / strideLength, 0.22, 2.1);
    stride = sample ? time * tau * pace : (stride + tau * pace * dt * walk) % tau;
    const a = clamp(phase);
    const pulse = smooth(a / 0.27) * smooth((1 - a) / 0.23);
    const wave = action === "wave" ? pulse : 0;
    const sniff = action === "sniff" ? pulse : 0;
    const splash = action === "splash" ? pulse : 0;
    // Integrate the extra stroke speed. Multiplying absolute time by a
    // changing frequency would make a late click jump several cycles.
    stroke = sample ? time * 4.1 : (stroke + dt * (4.1 + 2.9 * splash)) % tau;
    surface.material.roughness = 0.91 - 0.34 * swim;
    surface.material.color.setRGB(
      1 - 0.18 * swim,
      1 - 0.14 * swim,
      1 - 0.08 * swim,
    );
    const breathing = sin(time * 1.77);
    const rocking = sin(stride);
    const pitch =
      0.038 * sin(stride * 2) * walk -
      0.131 * hunt -
      0.048 * rest +
      0.065 * swim +
      0.056 * sniff +
      0.08 * wave +
      0.14 * jump;
    const lift =
      0.011 * breathing +
      0.025 * walk * cos(2 * stride) -
      0.012 * hunt -
      0.417 * rest -
      1.145 * swim +
      0.037 * swim * sin(3.8 * time) +
      0.135 * splash +
      0.048 * sniff;
    torso.node.position.set(
      -0.09 * wave,
      1.032 + lift,
      0.027 * walk * rocking - 0.056 * wave,
    );
    torso.node.rotation.set(0.034 * walk * rocking, pitch * 0.018, pitch);
    tail.node.rotation.set(
      0,
      0.22 * sin(time * 3.4) + 0.5 * wave * sin(time * 6),
      -0.33 * rest - 0.2 * swim,
    );
    const inspect = hunt * (1 - 0.76 * sniff) * (1 - wave);
    neck.node.rotation.set(
      0,
      -0.16 * gaze + 0.045 * walk * sin(stride) + 0.042 * sin(time * 1.24),
      -0.678 * inspect -
        0.847 * rest +
        0.07 * swim +
        0.026 * sin(time * 2.16) +
        0.13 * sniff +
        0.088 * wave +
        0.031 * walk * sin(2 * stride),
    );
    skull.node.rotation.set(
      -0.146 * rest - 0.118 * wave + 0.039 * sin(time * 1.31),
      -0.36 * gaze - 0.24 * wave - 0.032 * sin(time * 1.83),
      -0.049 -
        0.72 * inspect +
        0.706 * rest +
        0.141 * swim +
        0.032 * cos(time * 1.87) +
        sniff * (0.278 + 0.061 * sin(a * tau * 5)) +
        0.037 * wave -
        0.15 * jump,
    );
    ears.forEach((part, i) => {
      part.node.rotation.z =
        0.07 * sin(time * 2.73 + i * 0.8) + 0.17 * sniff + 0.24 * swim;
    });
    const blink = Math.pow(Math.max(0, cos(time * 1.472 + 0.3)), 350);
    for (const eye of eyes)
      eye.node.scale.y = Math.max(0.09, 1 - 0.94 * blink - 0.85 * rest);
    torso.node.updateMatrixWorld(true);

    // A four-beat walk with grounded stance. Only the returning paw swings up.
    // The two-link solution bends front elbows and hind knees in opposite directions.
    torso.matrix.multiplyMatrices(torso.node.matrixWorld, torso.inverse);
    for (const { upper, lower, foot, front, side, hip } of legs) {
      const u =
        (stride / tau + (side === 1 ? 0.5 : 0) + (front ? 0 : 0.23)) % 1;
      const progress = clamp((u - 0.6) / 0.4);
      const swing = sin(progress * PI);
      const gait = u < 0.6 ? 0.3 - u : -0.3 + 0.6 * smooth(progress);
      const limb = point.copy(hip).applyMatrix4(torso.matrix);
      const paddle = stroke + (side < 0 ? 0 : PI);
      const greeting = side === 1 && front ? wave : 0;
      // Offset the planted feet slightly to keep four distinct silhouettes.
      const lateral = (front ? 1 : -1) * (0.042 + 0.062 * side * (1 - walk));
      let targetX = hip.x + lateral + walk * strideLength * gait;
      let targetY = 0.15 + walk * 0.156 * swing;
      let targetZ = side * (0.287 + 0.028 * walk * swing);
      let toe = -0.32 * walk * swing * (1 - progress);
      targetX = mix(targetX, hip.x + (front ? 0.715 : -0.083), rest);
      targetZ += side * (front ? 0.028 : 0.164) * rest;
      targetX = mix(
        targetX,
        limb.x + (front ? 0.18 + 0.515 * sin(paddle) : -0.803),
        swim,
      );
      targetY = mix(
        targetY,
        limb.y +
          (front ? -0.542 + 0.248 * cos(paddle) : -0.199 + 0.12 * sin(paddle)),
        swim,
      );
      targetZ +=
        side * swim * (front ? 0.186 + 0.177 * sin(paddle - 0.84) : 0.06);
      toe = mix(toe, front ? -0.62 + 0.5 * sin(paddle) : -2.21, swim);
      if (front) {
        const reach = splash * swim * (0.5 + 0.5 * sin(paddle + 0.21));
        targetX +=
          0.39 * splash * swim * (0.5 + 0.5 * cos(paddle)) - 0.13 * reach;
        targetY += 0.57 * reach;
        toe += 0.36 * reach;
      }
      targetX = mix(targetX, limb.x + (front ? 0.813 : -0.802), jump);
      targetY = mix(
        targetY,
        limb.y + (front ? -0.127 : -0.335) + 0.078 * side,
        jump,
      );
      toe = mix(toe, front ? -0.14 : -1.98, jump);
      targetX = mix(targetX, limb.x + 0.605 + 0.105 * sin(a * 16), greeting);
      targetY = mix(targetY, limb.y + 0.174 + 0.057 * cos(a * 16), greeting);
      targetZ += greeting * 0.194;
      toe = mix(toe, 1.88 + 0.42 * sin(a * 16), greeting);
      const dx = targetX - limb.x,
        dy = targetY - limb.y;
      const length = hypot(dx, dy),
        angle = Math.atan2(dx, -dy);
      const bend = Math.acos(clamp(length / 0.896, 0.36, 1)) * (front ? -1 : 1);
      const thigh = angle + bend,
        shin = angle - bend;
      const radius = Math.max(0.448, length / 2);
      const midZ = mix(limb.z, targetZ, 0.51);
      upper.node.position.copy(limb);
      lower.node.position.set(
        limb.x + radius * sin(thigh),
        limb.y - radius * cos(thigh),
        midZ,
      );
      upper.node.rotation.set(0, 0, thigh);
      lower.node.rotation.set(0, 0, shin);
      foot.node.position.set(targetX, targetY, targetZ);
      foot.node.rotation.set(
        0.14 * swim * side,
        -side * 0.066 - 0.22 * greeting,
        toe,
      );
    }
    pose();
  }
  update({ dt: 0 });
  geo.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  initialized = false;
  return { root, update };
}
