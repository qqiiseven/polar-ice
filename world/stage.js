import * as T from "three";
import { makeHorizon } from "./horizon.js";
import { ocean } from "./ocean.js";
import { pack, clamp } from "./pack.js";
import { cast } from "./actors.js";
const V = T.Vector3;
export function environment(canvas, shadowSize) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const camera = new T.PerspectiveCamera(38, 1, 0.065, 145);
  const scene = new T.Scene();
  scene.background = new T.Color(0xbde7ff);
  scene.fog = new T.FogExp2(0xbde7ff, 0.023);
  const skyLight = new T.HemisphereLight(0xe8faff, 0xa2ccea, 1.75);
  const key = new T.DirectionalLight(0xfff6df, 2.05);
  key.position.set(-7, 11, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(key.shadow.camera, {
    left: -9,
    right: 9,
    top: 9,
    bottom: -9,
    near: 1,
    far: 36,
  });
  key.shadow.bias = -0.00025;
  key.shadow.normalBias = 0.018;
  const rim = new T.DirectionalLight(0xa2e4ff, 0.65);
  rim.position.set(4, 3, -6);
  scene.add(key, rim, skyLight);
  const water = ocean(scene, renderer), terrain = pack(scene);
  const horizon = makeHorizon();
  scene.add(horizon.root);
  let submerged = false;
  function lighting(sub) {
    if (submerged === sub) return;
    submerged = sub;
    scene.fog.color.set(sub ? 0x097cab : 0xbde7ff);
    scene.fog.density = sub ? 0.053 : 0.023;
    skyLight.color.set(sub ? 0x96f6ff : 0xe8faff);
    key.color.set(sub ? 0xc8f6ff : 0xfff6df);
    skyLight.intensity = sub ? 2.52 : 1.75;
    horizon.root.visible = !sub;
  }
  return { scene, camera, renderer, water, terrain, horizon, lighting };
}

// Find the closest free spot for a small marker when its anchor falls
// behind the date bar. Prefer a sideways shift to covering the bear's face.
function bearSpot(x, y, size, width, bottom, boxes) {
  const xs = [clamp(x - size / 2, 6, width - size - 6)];
  const ys = [clamp(y - size, 6, bottom - size - 16)];
  for (const box of boxes) {
    xs.push(box.left - size - 6, box.right + 6);
    ys.push(box.bottom + 6);
  }
  let best = null,
    distance = Infinity;
  for (const left of xs) {
    if (left < 6 || left + size > width - 6) continue;
    for (const top of ys) {
      if (top < 6 || top + size > bottom - 16) continue;
      const dy = top + size - y;
      const score = (left + size / 2 - x) ** 2 + (dy > 0 ? 4 : 1) * dy ** 2;
      if (score >= distance) continue;
      // Keep the short stem and the space between the pin and bear clear.
      const blocked = boxes.some((box) =>
        left < box.right + 5 && left + size > box.left - 5 &&
        top < box.bottom + 5 && Math.max(y, top + size) + 11 > box.top
      );
      if (blocked) continue;
      best = { left, top };
      distance = score;
    }
  }
  return best;
}

export function stage(canvas, pins, s) {
  const { scene, camera, renderer, water, terrain, horizon, lighting } =
    environment(canvas, 1536);
  const castaway = cast(scene, terrain, camera);
  const center = new V(),
    desired = new V(),
    dir = new V();
  let w,
    h,
    deck,
    landscape,
    pitch = 0,
    yaw = 0,
    radius = 12;
  const ray = new T.Raycaster();
  const controls = s.el.querySelectorAll(
    ".polarTitle, .polarTools, .polarZoom, #polarDates, #sceneChoices",
  );
  const bearMark = s.el.querySelector(".bearMark");
  const bearInfo = s.el.querySelector(".bearInfo");
  let reserved;
  function pinExclusions() {
    const origin = canvas.getBoundingClientRect();
    return [...controls]
      .filter((control) => !control.hidden && getComputedStyle(control).visibility !== "hidden")
      .map((control) => {
        const r = control.getBoundingClientRect();
        return {
          left: r.left - origin.left,
          right: r.right - origin.left,
          top: r.top - origin.top,
          bottom: r.bottom - origin.top,
        };
      });
  }
  function resize() {
    reserved = null;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    deck = s.deck.offsetHeight + parseFloat(getComputedStyle(s.deck).bottom);
    s.el.style.setProperty("--deckClear", deck + 12 + "px");
    landscape = h < 515;
    const ratio = Math.min(
      devicePixelRatio,
      1.75,
      Math.sqrt(2300000 / (w * h)),
    );
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = clamp(38 + (1.24 - camera.aspect) * 23, 38, 64);
    // Recenter the view in the area above the translucent deck.
    const offset = clamp(
      (deck - (landscape ? 45 : w < 760 ? 95 : 116)) * 0.5 + 4,
      0,
      h * 0.23,
    );
    camera.setViewOffset(w, h, 0, offset, w, h);
    camera.updateProjectionMatrix();
  }
  function reset() {
    s.spin = 0;
    s.tilt = 0;
    s.zoom = 1;
  }
  function followOffset(name) {
    const obj = castaway.props[name],
      p = obj.root.position;
    desired.copy(p);
    desired.y +=
      name === "bear"
        ? obj.mode === "swim"
          ? 0.4
          : obj.mode === "rest"
            ? 0.51
            : 0.85
        : name === "seal"
          ? 0.33
          : 0.19;
  }
  function render(time, dt, tween, initial = false, force = false) {
    terrain.update(s.ice, time);
    horizon.update({ time, dt, ice: s.ice });
    castaway.tick(s, time, dt, initial);
    // A paused scrub needs a settled pose even if no further animation runs.
    if (initial) for (let i = 0; i < 8; i++) castaway.tick(s, time, 0.1, true);
    const close = s.follow,
      portrait = camera.aspect < 1.04;
    const sub = s.submerged;
    const transition = initial || s.reduced ? 1 : 1 - Math.exp(-tween * 5.6);
    if (close) followOffset(s.selected);
    else desired.set(s.ice < 0.15 ? -1 : 0, 0.49, 0.26);
    if (sub) desired.y = Math.min(desired.y, -1.54);
    const baseAngle = sub ? -0.102 : close ? 0.24 : portrait ? 0.52 : 0.26;
    const targetPitch = clamp(
      baseAngle + s.tilt,
      sub ? -0.72 : 0.055,
      sub ? -0.05 : 1.28,
    );
    const span = close
      ? { bear: 4.55, seal: 3.55, beluga: 5.35 }[s.selected]
      : s.ice < 0.15
        ? 12.45
        : 11.05;
    const normalHeight = close
      ? s.selected === "seal"
        ? 2.91
        : sub
          ? 4.96
          : 4.18
      : 8.15 + 1.55 * Math.abs(Math.sin(s.spin)) * Math.max(0, 0.5 + s.tilt);
    const targetRadius =
      Math.max(span / camera.aspect, normalHeight) /
      2 /
      Math.tan((camera.fov * Math.PI) / 360) /
      s.zoom;
    center.lerp(desired, transition);
    radius += (targetRadius - radius) * transition;
    yaw +=
      Math.atan2(Math.sin(s.spin - yaw), Math.cos(s.spin - yaw)) * transition;
    pitch += (targetPitch - pitch) * transition;
    dir.set(
      Math.cos(pitch) * Math.sin(yaw),
      Math.sin(pitch),
      Math.cos(pitch) * Math.cos(yaw),
    );
    camera.position.copy(center).addScaledVector(dir, radius);
    if (sub) camera.position.y = clamp(camera.position.y, -4.3, -1.86);
    else camera.position.y = Math.max(0.36, camera.position.y);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    lighting(sub);
    // Under the ice, cut away only the slabs between the lens and the whale.
    terrain.island.visible = true;
    if (close) {
      const boat = castaway.props[s.selected];
      for (const m of terrain.group.children) {
        if (
          !m.visible ||
          (m.userData.slab?.j === boat.ground?.key && boat.ground)
        )
          continue;
        const dx = m.position.x - center.x,
          dz = m.position.z - center.z;
        const forward = dx * Math.sin(yaw) + dz * Math.cos(yaw);
        const lateral = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
        if (
          forward > 0 &&
          forward < radius + 2.7 &&
          lateral < 2.3 + forward * 0.35 &&
          (sub || (camera.position.y < 1.5 && forward > 1.5))
        ) {
          if (m !== terrain.island || boat.ground?.key !== 2) m.visible = false;
        }
      }
    }
    water.reflect(camera, time, s.ice, force || initial);
    renderer.render(scene, camera);
    // Leave room for the controls and the full width of each impact badge.
    if (!reserved || initial || force) reserved = pinExclusions();
    const occupied = reserved.slice();
    for (const btn of pins) {
      const id = btn.dataset.pin;
      const actor = castaway.props[id];
      const p = actor.root.position.clone();
      const humps =
        id === "bear"
          ? actor.mode === "swim"
            ? 0.64
            : actor.mode === "rest"
              ? 1.05
              : 1.85
          : id === "seal"
            ? 1.1
            : 0.74;
      p.y += humps;
      p.project(camera);
      const x = (0.5 + p.x * 0.5) * w,
        y = (0.5 - p.y * 0.5) * h - 15;
      if (!actor.root.visible || s.pointing || sub || close || Math.abs(p.z) >= 1) {
        btn.style.visibility = "hidden";
        continue;
      }
      // The circle and text are measured independently of the current mode.
      const bear = id === "bear";
      const size = bear ? bearMark.offsetWidth + 2 : 0;
      let bw = bear ? size + bearInfo.offsetWidth : btn.offsetWidth;
      let bh = bear ? Math.max(size, bearInfo.offsetHeight + 2) : btn.offsetHeight;
      let left = 6,
        right = w - 6;
      for (const box of occupied) {
        if (y + 12 < box.top || y - bh > box.bottom + 6) continue;
        if (box.left > x) right = Math.min(right, box.left - 6);
        else left = Math.max(left, box.right + 6);
      }
      const fits =
        x >= left && x <= right && right - left >= bw &&
        y - bh > 6 && y < h - deck - 16;
      let spot = null;
      if (fits) {
        spot = { left: clamp(x - bw / 2, left, right - bw), top: y - bh };
      } else if (bear && x >= 0 && x <= w && y < h - deck) {
        // The head can project above the viewport while the body is still visible.
        if (y >= 0 || p.copy(actor.root.position).project(camera).y <= 1)
          spot = bearSpot(x, y, size, w, h - deck, occupied);
        bw = bh = size;
      }
      btn.style.visibility = spot ? "visible" : "hidden";
      if (spot) {
        if (bear) btn.toggleAttribute("data-compact", !fits);
        const start = Math.round(spot.left), top = Math.round(spot.top);
        occupied.push({
          left: start,
          right: start + bw,
          top,
          bottom: top + bh + 6,
        });
        btn.style.setProperty(
          "--pin-tip",
          Math.round(clamp(x - start, 10, bw - 10)) + "px",
        );
        btn.style.transform = `translate3d(${start}px,${top}px,0)`;
        btn.dataset.pick = String(s.selected === id);
      }
    }
  }
  function locate(x, y, goal) {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        ((x - rect.left) / rect.width) * 2 - 1,
        1 - ((y - rect.top) / rect.height) * 2,
      ),
      camera,
    );
    if (!goal) {
      const hits = ray.intersectObjects(
        castaway.animals.filter((a) => a.root.visible).map((a) => a.root),
        true,
      );
      for (const { object } of hits) {
        let obj = object;
        while (obj && !obj.userData.wild) obj = obj.parent;
        if (obj) return obj.userData.wild;
      }
      return null;
    }
    const hits = ray.intersectObjects(
      [...terrain.group.children.filter((m) => m.visible), water.surface],
      false,
    );
    const p = hits[0]?.point;
    if (!p || p.x * p.x + p.z * p.z > 7.65 ** 2) return null;
    const id = s.selected;
    const surface = terrain.floor(p.x, p.z);
    if (id === "beluga" && surface) return false;
    // An animal needs room for its body. Snap a click close to a jagged
    // edge to the nearest usable landing point rather than leaving it wedged.
    const safe = (x, z, land) => {
      const radius = id === "bear" ? 1.05 : id === "seal" ? 0.71 : 1.24;
      if (land?.key !== terrain.floor(x, z)?.key) return false;
      for (let i = 0; i < 12; i++) {
        const angle = (Math.PI * i) / 6;
        const q = terrain.floor(
          x + radius * Math.cos(angle),
          z + radius * Math.sin(angle),
        );
        if (q?.key !== land?.key) return false;
      }
      return !castaway.animals.some(
        (a) =>
          a.root.visible && a.name !== id &&
          Math.hypot(x - a.root.position.x, z - a.root.position.z) <
            (a.name === "beluga" || id === "beluga" ? 2.45 : 2.05),
      );
    };
    for (let r = 0; r <= 1.55; r += 0.16)
      for (let i = 0; i < (r ? 20 : 1); i++) {
        const x = p.x + r * Math.sin((Math.PI * i) / 10),
          z = p.z + r * Math.cos((Math.PI * i) / 10);
        if (safe(x, z, surface)) return new V(x, surface?.height ?? 0, z);
      }
    if (!surface && id !== "beluga") {
      for (const b of terrain.blocks) {
        const { x, z } = b.m.position;
        if (
          b.m.visible &&
          Math.hypot(x - p.x, z - p.z) < 2.3 &&
          safe(x, z, terrain.floor(x, z))
        )
          return new V(x, b.m.position.y, z);
      }
    }
    return "落点太窄或有其他动物，请选更开阔的位置";
  }
  resize();
  return { render, resize, reset, locate, actors: castaway };
}
