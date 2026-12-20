import { Mesh } from "three";
import { environment } from "./stage.js";
import { ensemble } from "./actors.js";

const { sin, cos, PI } = Math;
const motions = {
  bear: ["rest", "swim", "stand", "walk", "hunt"],
  seal: ["swim", "peek", "peek", "rest", "rest"],
  beluga: ["swim", "swim", "surface", "surface", "dive"],
};

// A close-up of one activity, with the same terrain, light and articulated
// animals as the free-roaming scene. Sample by time so consecutive views
// cannot inherit each other's stride, head angle or swimming pose.
function portraitStudio(canvas) {
  const { scene, camera, renderer, terrain, water, horizon, lighting } =
    environment(canvas, 1024);
  const { props, animals, fx } = ensemble(scene);
  // The channel in the wide shot extends past the portrait crop. Bring its
  // near bank into view when the whale travels between floes.
  const slab = terrain.blocks.find(b => b.j === 12).m;
  const bank = new Mesh(slab.geometry, slab.material);
  scene.add(bank);

  return function render(target, species, percent, time, kind, smallCard) {
    const { band } = window.iceScene(percent);
    const ice = percent / 100;
    const mode = motions[species][band];
    const bear = species === "bear", seal = species === "seal";
    const under = mode === "dive" || (!bear && band === 0);
    const channel = species === "beluga" && band === 3;
    const portrait = kind === "main", avatar = kind === "avatar";
    const a = props[species], root = a.root;
    for (const other of animals) other.root.visible = other === a;
    terrain.island.visible = true;
    terrain.update(ice, time);
    bank.visible = channel;
    if (channel) {
      bank.position.set(0.5, 0.13, 5.45 - (ice - 0.56) * 2);
      bank.scale.set(0.92, 0.6, 0.64);
    }
    horizon.update({ time, ice });
    lighting(under);

    let x, z, y = 0, yaw, speed = 0, look = 0, focus, span, height;
    const sway = sin(time * 0.76);
    if (bear) {
      x = band === 0 ? -5.55 : -1.97;
      z = band === 0 ? -0.55 : -0.35;
      yaw = [-0.68, -0.49, -0.91, -0.44, -0.57][band];
      look = band === 2 ? 0.44 * sway + 0.25 : 0.07 + 0.08 * sway;
      if (band === 1) {
        x += 0.32 * sway;
        speed = 0.55;
      } else if (band === 3) {
        // Follow the same short circuit as the bear on the main floe.
        const q = time * 0.83 - 1.37;
        x += 0.48 * sin(q);
        z += 0.29 * cos(q);
        yaw = Math.atan2(0.64 * sin(q), cos(q));
        speed = 0.48;
      }
      focus = [0.51, 0.29, 0.81, 0.8, 0.66][band];
      span = 4.18;
      height = band < 2 ? 2.05 : 2.52;
    } else if (seal) {
      x = band === 2 ? 0.52 : 2.66;
      z = band === 2 ? 0.26 : -0.95;
      yaw = [-2.59, -2.36, -2.7, -2.73, -2.45][band];
      look = band >= 3 ? -0.68 + 0.22 * sway : -0.24 + 0.14 * sway;
      if (under) {
        x += 0.32 * sway;
        y = -1.48;
        speed = 0.77;
      }
      focus = under ? -0.11 : band < 3 ? 0.25 : 0.35;
      span = mode === "peek" ? 2.54 : 3.3;
      height = 1.69;
    } else {
      x = 0.87 + 0.27 * sway;
      z = channel ? 2.12 : 2.48;
      y = (under ? -2.02 : band === 1 ? 0.035 : -0.045) + 0.035 * sin(time * 1.74);
      yaw = -PI + [0.52, 0.45, 0.73, 0.25, 0.32][band];
      speed = band < 2 ? 0.85 : 0.45;
      focus = under ? -0.06 : 0.22;
      span = channel ? 5.95 : 5.22;
      height = 2.26;
    }
    a.mode = mode;
    const onLand = (bear && band !== 1) || (seal && band >= 3);
    a.ground = onLand ? terrain.floor(x, z) : null;
    if (a.ground) y = a.ground.height;
    root.position.set(x, y, z);
    root.rotation.y = yaw;
    const breathing = species === "beluga" && band === 2;
    a.update({ time, mode, speed, look, sample: true,
      action: breathing ? "call" : "", phase: (time % 3.6) / 3.6 });
    fx.update(time, 0, under, null, ice);

    // Keep space for the caption on the live portrait and the year picker
    // on the two comparison cards, even on a short laptop or a narrow phone.
    const w = target.width, h = target.height;
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const viewHeight = avatar ? (bear ? 1.49 : seal ? 1.33 : 1.7) :
      Math.max(span / camera.aspect, height * (portrait ? 1.21 : 1));
    const distance = viewHeight / (2 * Math.tan(camera.fov * PI / 360));
    const tilt = under ? -0.13 : channel ? 0.56 : mode === "peek" ? 0.26 : 0.19;
    const cx = x + (avatar ? (bear ? 0.72 : seal ? -0.63 : -1.10)
      : bear ? 0.22 : seal && mode === "peek" ? -0.39 : -0.12);
    let cy = y + focus;
    if (avatar) cy += bear ? 0.48 : seal ? 0.13 : 0;
    else if (portrait) cy -= 0.085 * viewHeight;
    else if (kind === "pair" && (camera.aspect < 1.5 || smallCard))
      cy += 0.075 * viewHeight;
    const cz = z + (avatar ? (bear ? 1.13 : seal ? 0.26 : 0.75) : 0);
    camera.position.set(cx, cy + distance * sin(tilt), cz + distance * cos(tilt));
    camera.lookAt(cx, cy, cz);
    camera.updateMatrixWorld();
    // Cut away foreground slabs between the lens and the animal.
    for (const m of terrain.group.children) {
      if (!m.visible || m.position.z <= z + 1.2) continue;
      if (Math.abs(m.position.x - x) < 2.65) m.visible = false;
    }
    water.reflect(camera, time, ice, true);
    renderer.render(scene, camera);
    target.getContext("2d").drawImage(canvas, 0, 0);
    if (target.dataset.mode !== mode) target.dataset.mode = mode;
  };
}

export function mountGuide() {
  const by = id => document.getElementById(id);
  const main = by("activeShot"), lab = by("habitat"), pair = by("dayPair");
  const toggle = by("portraitMotion"), tag = by("wildFrame").querySelector(".artTag");
  const views = [];
  function add(node, kind, animal) {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    views.push({ node, canvas, kind, animal });
  }
  add(main, "main");
  for (const node of pair.querySelectorAll(".bearArt")) add(node, "pair");
  add(by("pairPicker").querySelector(".wildShot"), "avatar");
  for (const button of document.querySelectorAll("#animalTabs button, #pairChoices [role=option]"))
    add(button.querySelector(".wildShot"), "avatar", button.dataset.animal);
  for (const node of by("poseOptions").querySelectorAll(".wildShot")) add(node, "preset");

  // One WebGL context for the whole guide. Thumbnails and the two observed
  // days keep a fixed animation time, so only the live portrait needs a loop.
  const source = document.createElement("canvas");
  const visible = new Set();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let render, failed = false, paused = reduced.matches;
  let frame = 0, last = 0, time = 0.9, dirty = true;
  function schedule() {
    if (!frame && !document.hidden && visible.size && !failed)
      frame = requestAnimationFrame(draw);
  }
  function refresh() {
    dirty = true;
    schedule();
  }
  function fallback() {
    failed = true;
    toggle.hidden = true;
    tag.textContent = "插画示意";
    for (const v of views) {
      delete v.node.dataset.rendered;
      v.canvas.remove();
      v.key = null;
    }
  }
  function draw(now) {
    frame = 0;
    if (!visible.size || document.hidden || failed) return;
    const play = visible.has(main) && !paused && main.dataset.ice !== "";
    if (play) schedule();
    if (!dirty && (!play || now - last < 1000 / 24)) return;
    if (play && last) time += Math.min(0.1, (now - last) / 1000);
    last = now;
    try {
      if (!render) render = portraitStudio(source);
      const species = lab.dataset.animal;
      for (const v of views) {
        const { node, canvas, kind } = v;
        if (!visible.has(node) || (!dirty && node !== main)) continue;
        if (node.dataset.ice === "") continue;
        const id = v.animal || species;
        const value = kind === "avatar" ? { bear: 45, seal: 68, beluga: 0 }[id] : +node.dataset.ice;
        if (dirty || !v.bounds) v.bounds = node.getBoundingClientRect();
        const { width, height } = v.bounds;
        if (!width || !height) continue;
        const dpr = width < 150 ? 2 : Math.min(devicePixelRatio || 1, 1.6, 1120 / width);
        const w = Math.round(width * dpr), h = Math.round(height * dpr);
        const t = node === main ? time : 0.9;
        const key = [id, value, w, h, t].join("/");
        if (v.key === key) continue;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        render(canvas, id, value, t, kind, width < 200);
        if (!canvas.parentNode) {
          node.append(canvas);
          node.dataset.rendered = "3d";
        }
        v.key = key;
      }
      if (dirty) {
        toggle.hidden = main.dataset.ice === "" || !main.dataset.rendered;
        const label = main.dataset.ice === "" ? "当日缺测" : "3D 场景示意";
        if (tag.textContent !== label) tag.textContent = label;
      }
      dirty = false;
    } catch (error) {
      console.warn("3D guide unavailable", error);
      fallback();
    }
  }
  function pause(value) {
    paused = value;
    toggle.title = paused ? "播放动物动作" : "暂停动物动作";
    toggle.setAttribute("aria-label", toggle.title);
    toggle.querySelector("use").setAttribute("href", paused ? "#i-play" : "#i-pause");
    refresh();
  }
  pause(paused);
  toggle.onclick = () => pause(!paused);
  reduced.addEventListener("change", () => pause(reduced.matches));
  source.addEventListener("webglcontextlost", fallback);
  source.addEventListener("webglcontextrestored", () => {
    failed = false;
    refresh();
  });
  const resize = new ResizeObserver(refresh);
  // A sliver of the previous card may remain behind the sticky navigation.
  // Don't keep running the portrait while the reader compares the two years.
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      if (isIntersecting && (target !== main || intersectionRatio >= 0.12))
        visible.add(target);
      else visible.delete(target);
    }
    refresh();
  }, { threshold: [0, 0.12] });
  for (const { node } of views) {
    resize.observe(node);
    observer.observe(node);
  }
  window.addEventListener("atlas-wildlife", refresh);
  document.addEventListener("visibilitychange", refresh);
}
