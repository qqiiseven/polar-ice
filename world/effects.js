import * as T from "three";
import { random } from "./pack.js";
const flat = (geometry, color, opacity = 1) => {
  const m = new T.Mesh(
    geometry.rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  m.renderOrder = 4;
  return m;
};
export function effects(scene, animals) {
  const rand = random(3693);
  const object = new T.Object3D(),
    dot = new T.OctahedronGeometry(1);
  const droplets = new T.InstancedMesh(
    dot,
    new T.MeshBasicMaterial({
      color: 0xdaf9ff,
      transparent: true,
      opacity: 0.87,
    }),
    140,
  );
  droplets.frustumCulled = false;
  scene.add(droplets);
  const spray = [];
  const hole = flat(new T.CircleGeometry(0.32, 14), 0x0989b8);
  const lip = flat(new T.RingGeometry(0.316, 0.395, 14), 0x9adcfc);
  const ripple = flat(
    new T.RingGeometry(0.153, 0.169, 28, 1, 0, 4.12),
    0xccccff,
  );
  hole.add(lip, ripple);
  scene.add(hole);
  const flakes = new T.InstancedMesh(
    dot,
    new T.MeshBasicMaterial({
      color: 0xf7fdff,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    }),
    265,
  );
  flakes.frustumCulled = false;
  flakes.renderOrder = 5;
  scene.add(flakes);
  const snow = Array.from({ length: 265 }, () => ({
    x: rand() * 22 - 11,
    z: rand() * 17 - 9,
    y: rand() * 10,
    r: 0.008 + rand() * 0.019,
  }));
  function splash(pos, height = 1, spread = 1) {
    for (let i = 0; i < 45; i++) {
      const a = rand() * 6.283,
        r = (0.28 + rand()) * spread;
      spray.push({
        p: pos.clone(),
        vx: Math.cos(a) * r,
        vz: Math.sin(a) * r,
        vy: (0.45 + rand() * 0.58) * height,
        time: 0,
        size: 0.012 + rand() * 0.029,
      });
    }
  }
  const floats = [];
  const tile = document.createElement("canvas");
  tile.width = tile.height = 128;
  const ctx = tile.getContext("2d"),
    fade = ctx.createRadialGradient(64, 64, 3, 64, 64, 64);
  fade.addColorStop(0, "#fff");
  fade.addColorStop(0.48, "#ffffffa8");
  fade.addColorStop(1, "#ffffff00");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 128, 128);
  const penumbra = new T.CanvasTexture(tile);
  for (const a of animals) {
    const size = a.name === "seal" ? 0.67 : a.name === "beluga" ? 1.5 : 1;
    a.rings = [];
    for (let j = 0; j < 3; j++) {
      const ring = flat(
        new T.RingGeometry(0.965, 1, 48, 1, j * 2.5, 4.75),
        0xe9ffff,
        0.62,
      );
      scene.add(ring);
      a.rings.push(ring);
    }
    a.shade = flat(new T.CircleGeometry(1, 26), 0x427595, 0.18);
    a.shade.material.map = penumbra;
    a.shade.material.opacity = 0.45;
    a.shade.scale.set(1.61 * size, 0.7 * size, 1);
    a.shade.renderOrder = 1;
    scene.add(a.shade);
  }
  const beacon = flat(new T.RingGeometry(0.81, 1, 38), 0xffad46, 0.98);
  beacon.add(
    new T.Mesh(
      new T.CircleGeometry(0.36, 20),
      new T.MeshBasicMaterial({ color: 0xff7f35, side: T.DoubleSide }),
    ),
  );
  scene.add(beacon);
  const fishGeom = new T.BufferGeometry();
  fishGeom.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [
        0.31, 0, 0, 0.07, 0.104, 0, 0.068, 0, 0.084, 0.31, 0, 0, 0.068, 0,
        0.084, 0.07, -0.105, 0, 0.31, 0, 0, 0.07, -0.105, 0, 0.068, 0, -0.084,
        0.31, 0, 0, 0.068, 0, -0.084, 0.07, 0.104, 0, 0.07, 0.104, 0, -0.21, 0,
        0, 0.068, 0, 0.084, 0.07, -0.105, 0, 0.068, 0, 0.084, -0.21, 0, 0, 0.07,
        0.104, 0, 0.068, 0, -0.084, -0.21, 0, 0, 0.07, -0.105, 0, -0.21, 0, 0,
        0.068, 0, -0.084, -0.165, 0, 0, -0.34, 0.097, 0, -0.3, 0, 0, -0.165, 0,
        0, -0.3, 0, 0, -0.34, -0.097, 0, 0.02, 0.072, 0, -0.065, 0.143, 0,
        -0.091, 0.052, 0,
      ],
      3,
    ),
  );
  fishGeom.computeVertexNormals();
  const fish = new T.InstancedMesh(
    fishGeom,
    new T.MeshLambertMaterial({ side: T.DoubleSide, color: 0x67bacf }),
    35,
  );
  fish.frustumCulled = false;
  const bubbles = new T.InstancedMesh(
    dot,
    new T.MeshBasicMaterial({
      color: 0xb3f9ff,
      transparent: true,
      opacity: 0.5,
    }),
    120,
  );
  bubbles.frustumCulled = false;
  scene.add(fish, bubbles);
  for (let i = 0; i < 120; i++)
    floats.push({
      x: (rand() - 0.5) * 22,
      z: (rand() - 0.5) * 22,
      h: rand() * 6,
      s: 0.004 + rand() * 0.025,
    });
  function update(time, dt, under, goal, ice) {
    const bear = animals[0];
    hole.visible = bear.root.visible && !under && bear.mode === "hunt" && bear.ground?.key === 0;
    if (hole.visible) {
      hole.position.set(-0.88, bear.ground.height + 0.014, 0.45);
      ripple.rotation.y = time;
    }
    flakes.visible = !under && ice > 0.76;
    if (flakes.visible) {
      flakes.material.opacity = Math.min(0.81, (ice - 0.76) * 4.18);
      for (let i = 0; i < snow.length; i++) {
        const f = snow[i];
        object.position.set(
          f.x + 0.32 * Math.sin(f.y + time * 0.7),
          9.85 - ((f.y + 0.72 * time) % 10),
          f.z + Math.cos(time * 0.3 + f.z) * 0.42,
        );
        object.scale.setScalar(f.r);
        object.updateMatrix();
        flakes.setMatrixAt(i, object.matrix);
      }
      flakes.instanceMatrix.needsUpdate = true;
    }
    beacon.visible = !!goal;
    if (goal) {
      beacon.position.copy(goal);
      beacon.position.y += 0.065;
      beacon.scale.setScalar(0.27 + 0.055 * Math.cos(time * 5));
    }
    for (const a of animals) {
      const pos = a.root.position;
      a.shade.visible = a.root.visible && !!a.ground;
      a.shade.position.set(pos.x, (a.ground?.height ?? 0) + 0.014, pos.z);
      a.shade.rotation.order = "YXZ";
      a.shade.rotation.y = a.root.rotation.y;
      a.rings.forEach((m, j) => {
        m.visible = a.root.visible && !a.ground && pos.y > -0.64 && !under && !a.diving;
        if (!m.visible) return;
        const u = (time * 0.48 + j / 3) % 1;
        m.position.set(pos.x, 0.039 + Math.sin(time * 1.3 + j) * 0.014, pos.z);
        m.rotation.order = "YXZ";
        m.rotation.y = a.root.rotation.y;
        const k = a.name === "beluga" ? 1.58 : a.name === "seal" ? 0.58 : 1;
        m.scale.set((0.83 + u * 0.84) * k, (0.29 + u * 0.64) * Math.sqrt(k), 1);
        m.material.opacity = 0.7 * Math.sin(u * Math.PI) * (1 - u * 0.68);
      });
    }
    let n = 0;
    for (let i = spray.length - 1; i >= 0; i--) {
      const d = spray[i],
        t = (d.time += dt),
        y = d.p.y + d.vy * t - 5.4 * t * t;
      if (y < -0.05 || n >= 140) {
        spray.splice(i, 1);
        continue;
      }
      object.position.set(d.p.x + t * d.vx, y, d.p.z + t * d.vz);
      object.scale.set(d.size, 1.6 * d.size, d.size);
      object.updateMatrix();
      droplets.setMatrixAt(n++, object.matrix);
    }
    droplets.count = n;
    droplets.instanceMatrix.needsUpdate = true;
    fish.visible = bubbles.visible = under;
    if (!under) return;
    for (let j = 0; j < floats.length; j++) {
      const { x, z, h, s } = floats[j];
      object.position.set(
        x + 0.1 * Math.sin(time + j),
        -5.4 + ((h + time * 0.43) % 5.4),
        z,
      );
      object.scale.setScalar(s);
      object.updateMatrix();
      bubbles.setMatrixAt(j, object.matrix);
      if (j < 35) {
        object.position.set(
          ((time * 0.69 + x * 0.29 + 30) % 20) - 10,
          -3.54 + h * 0.139 + 0.23 * Math.sin(time * 1.6 + j),
          z * 0.16 - 2.2,
        );
        object.scale.setScalar(s * 27 + 0.37);
        object.rotation.y = 0.12 * Math.sin(time * 8 + j);
        object.updateMatrix();
        fish.setMatrixAt(j, object.matrix);
      }
    }
    bubbles.instanceMatrix.needsUpdate = fish.instanceMatrix.needsUpdate = true;
  }
  return { update, splash };
}
