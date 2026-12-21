import * as T from "three";
import { makeBear } from "./bear.js";
import { makeSeal, makeBeluga } from "./marine.js";
import { effects } from "./effects.js";
import { clamp } from "./pack.js";
const V = T.Vector3,
  { sin, cos, PI } = Math;
const shortest = (x) => Math.atan2(Math.sin(x), Math.cos(x));
export const names = { bear: "北极熊", seal: "环斑海豹", beluga: "白鲸" };
export function ensemble(scene) {
  const props = { bear: makeBear(), seal: makeSeal(), beluga: makeBeluga() };
  const animals = Object.entries(props).map(([name, a]) => {
    a.name = name;
    a.root.traverse((n) => {
      if (n.isMesh) {
        n.castShadow = n.receiveShadow = true;
        n.frustumCulled = false;
      }
    });
    scene.add(a.root);
    a.root.userData.wild = name;
    a.elapsed = 0;
    a.action = "";
    a.goal = null;
    a.hold = 0;
    return a;
  });
  const fx = effects(scene, animals);
  return { props, animals, fx };
}
export function cast(scene, terrain, camera) {
  const { props, animals, fx } = ensemble(scene);
  const apply = (a, action) => {
    a.action = action;
    a.elapsed = 0;
    a.sent = false;
  };
  function perform(id, action) {
    const a = props[id];
    // Keep the camera-facing flipper for the entire gesture, even while orbiting.
    if (id === "seal" && action === "wave") {
      const eye = a.root.worldToLocal(camera.position.clone());
      a.waveSide = eye.z >= 0 ? 1 : -1;
    }
    apply(a, action);
  }
  function guide(id, target) {
    const a = props[id];
    a.goal = target;
    a.hold = 0;
    a.action = "";
    a.path = 0;
    a.wet = 0;
    a.flight = null;
  }
  function cancel() {
    for (const a of animals) {
      a.goal = null;
      a.hold = 0;
      a.flight = null;
    }
  }
  function tick(s, t, dt, instant = false) {
    const ice = s.ice;
    for (const a of animals) {
      const { root, name } = a,
        isBear = name === "bear",
        seal = name === "seal",
        whale = name === "beluga",
        p = root.position;
      const entering = whale && !root.visible;
      if (whale) {
        root.visible = !s.migration?.away;
        if (!root.visible) {
          a.action = "";
          a.goal = null;
          continue;
        }
      }
      a.elapsed += dt;
      if (a.elapsed > 2.25) a.action = "";
      const phase = clamp(a.elapsed / 2.25),
        pulse = sin(phase * PI) ** 2;
      let x,
        z,
        heading,
        mode,
        speed = 0,
        h = 0,
        look = 0.52;
      if (isBear) {
        const q = t * 0.83 - 0.52;
        if (ice < 0.15) {
          x = -5.5;
          z = -0.55;
          heading = -0.38;
          mode = "rest";
        } else if (ice < 0.36) {
          x = -2.08 + 0.77 * sin(q * 0.68);
          z = -0.26 + 0.48 * cos(q * 0.68);
          heading = Math.atan2(sin(0.68 * q) * 0.55, cos(0.68 * q)) - 0.09;
          mode = "swim";
          speed = 0.55;
        } else if (ice < 0.56) {
          x = -1.93;
          z = -0.43;
          heading = -0.51 + 0.083 * sin(t * 0.74);
          mode = "stand";
          look = 0.72 * sin(t * 0.8);
        } else if (ice < 0.8) {
          x = -1.98 + 0.48 * sin(q);
          z = -0.4 + 0.29 * cos(q);
          heading = Math.atan2(0.64 * sin(q), cos(q));
          mode = "walk";
          speed = 0.48;
        } else {
          x = -1.97;
          z = -0.35;
          heading = -0.57;
          mode = "hunt";
          look = 0.06;
        }
        if (a.action === "wave") {
          if (mode === "rest") mode = "stand";
          heading = -0.48;
          x = p.x;
          z = p.z;
          speed = 0;
        }
      } else if (seal) {
        if (ice < 0.15) {
          x = 3.04 + 1.03 * cos(0.63 * t + 1.36);
          z = -1.55 + 0.66 * sin(0.63 * t + 1.36);
          heading = Math.atan2(
            -0.84 * cos(0.63 * t + 1.36),
            -sin(0.63 * t + 1.36),
          );
          mode = "swim";
          speed = 0.75;
        } else if (ice < 0.56) {
          x = 2.78 + 0.46 * sin(t * 0.56);
          z = -1.03 + 0.3 * cos(t * 0.61);
          heading = -2.36 + 0.19 * sin(0.6 * t);
          mode = "peek";
          look = 0.42;
        } else {
          x = 2.66;
          z = -0.95;
          heading = -2.8;
          mode = "rest";
          look = -0.79 + 0.14 * sin(t * 1.1);
          if (ice > 0.81) look = -0.62 + 0.35 * sin(t * 1.32);
        }
      } else {
        const q = t * 0.48 + 1.25;
        // Surface intervals alternate with short dives through the central lead.
        const dive =
          ice >= 0.8
            ? Math.max(0, sin(q * 0.85 - 1.45)) ** 3
            : ice < 0.36
              ? 0.16 + 0.13 * sin(q)
              : 0;
        x = 0.87 + (ice < 0.36 ? 1.72 : 0.57) * cos(q);
        z = ice < 0.36 ? 1.85 + 0.66 * sin(q) : 2.48 + 0.14 * sin(q);
        heading =
          ice < 0.36
            ? Math.atan2(0.66 * cos(q), -1.72 * sin(q))
            : -PI + 0.23 + 0.13 * sin(q);
        h = (ice < 0.36 ? -0.1 : -0.06) - dive * 0.88 + 0.042 * sin(t * 1.74);
        mode = dive > 0.33 ? "dive" : ice < 0.56 ? "swim" : "surface";
        speed = ice < 0.4 ? 0.85 : 0.45;
        // Travel out along the open lead, then dive toward the far water.
        // Reverse the same local passage on arrival. The offshore leg is
        // shown on the route strip, outside this small 3D scene.
        if (s.migration?.distance != null && !a.goal) {
          const u = clamp(s.migration.distance);
          const inbound = s.migration.phase === "return";
          x = 0.55 + 5.95 * u;
          z = 2.32 - 3.9 * u ** 3 + 0.12 * sin(q);
          heading = Math.atan2(11.7 * u * u, 5.95) + (inbound ? PI : 0);
          const depth = clamp((u - 0.42) / 0.46);
          h = -0.09 + 0.075 * sin(t * 2) - 3.5 * depth ** 2 * (3 - 2 * depth);
          mode = depth > 0.4 ? "dive" : "swim";
          speed = 1.05;
        }
        if (s.submerged && s.selected === name) {
          h = -1.96 + 0.14 * sin(0.73 * t);
          mode = "swim";
          speed = 1.03;
        }
        if (a.action === "call" && !s.submerged) {
          h = -0.08 + 0.05 * pulse;
          mode = "surface";
        }
      }
      const directed = !!a.goal;
      if (directed) {
        x = a.goal.x;
        z = a.goal.z;
      }
      if (instant || entering) {
        p.set(x, h, z);
        root.rotation.y = heading;
      }
      const dx = x - p.x,
        dz = z - p.z,
        d = Math.hypot(dx, dz),
        moving = d > 0.06;
      const movingFar = directed || d > 0.42;
      if (movingFar && moving) {
        heading = -Math.atan2(dz, dx);
        look = 0;
        speed = Math.min(d * 5, isBear ? 2.1 : 2.62);
      }
      const yTurn = shortest(heading - root.rotation.y);
      root.rotation.y += clamp(yTurn, -dt * 4.4, dt * 4.4);
      const startX = p.x,
        startZ = p.z;
      const oldFloor = terrain.floor(startX, startZ);
      // Check for firm ground on both sides of a short gap before jumping.
      if (
        isBear &&
        oldFloor &&
        directed &&
        d > 0.8 &&
        !a.flight &&
        Math.abs(yTurn) < 0.7
      ) {
        const ahead = (v) =>
          terrain.floor(startX + (dx * v) / d, startZ + (dz * v) / d);
        if (!ahead(0.51)) {
          for (let v = 0.74; v <= Math.min(2.8, d); v += 0.11) {
            const beyond = ahead(v);
            if (!beyond || beyond.key === oldFloor.key) continue;
            const reach = Math.min(v + 0.48, d);
            if (ahead(reach)?.key !== beyond.key) continue;
            a.flight = {
              start: p.clone(),
              dx: (dx * reach) / d,
              dz: (dz * reach) / d,
              h: beyond.height,
              flightTime: Math.sqrt(reach / 9.81) * 1.63,
              elapsed: 0,
            };
            break;
          }
        }
      }
      let airborne = false;
      if (a.flight) {
        const f = a.flight;
        f.elapsed += dt;
        const u = clamp(f.elapsed / f.flightTime);
        p.x = f.start.x + u * f.dx;
        p.z = f.start.z + u * f.dz;
        p.y =
          f.start.y * (1 - u) +
          f.h * u +
          4.905 * f.flightTime ** 2 * u * (1 - u);
        if (u < 1) airborne = true;
        else a.flight = null;
      } else {
        const effort =
          seal && oldFloor ? 0.28 + 0.55 * (0.5 + 0.5 * cos(9 * t)) : 1;
        const rate = movingFar
          ? Math.min(1, (dt * speed * effort) / Math.max(d, 0.001))
          : 1 - Math.exp(-dt * 10);
        p.x += dx * rate;
        p.z += dz * rate;
      }
      const land = terrain.floor(p.x, p.z);
      if (!instant && oldFloor && !land && !airborne && !whale)
        fx.splash(new V(p.x, 0.05, p.z), 1.94, 1.45);
      if (directed && !instant) {
        const ds = Math.hypot(p.x - startX, p.z - startZ);
        a.path += ds;
        if (!land && !airborne) a.wet += ds;
      }
      if (a.goal) {
        a.goal.y = terrain.floor(a.goal.x, a.goal.z)?.height ?? 0;
        if (!moving) {
          a.hold += dt;
          if (a.hold > 5.5) {
            a.goal = null;
            a.hold = 0;
          }
        }
      }
      if (isBear) {
        if (land) {
          h = land.height;
          if (movingFar && moving) mode = "walk";
          else if (directed) mode = land.key === 2 ? "rest" : "stand";
        } else {
          mode = "swim";
          h = 0;
        }
        if (a.action === "wave" && mode !== "swim" && !movingFar) {
          mode = "stand";
          look = 0.86;
        }
      } else if (seal) {
        if (land) {
          h = land.height;
          mode = "rest";
        } else if (mode === "rest" || (directed && moving))
          mode = moving ? "swim" : "peek";
        if (s.submerged && s.selected === name && !land) {
          mode = "dive";
          h = -0.22;
        }
      } else if (land) {
        h = -1.88;
        mode = "dive";
      }
      a.ground = !whale && !airborne ? land : null;
      a.diving = mode === "dive";
      if (airborne) mode = "jump";
      else if (instant) p.y = h;
      else p.y += (h - p.y) * (1 - Math.exp(-dt * 9));
      if (land && !whale) p.y = Math.max(land.height - 0.015, p.y);
      if (seal) {
        const pushing = land && movingFar && moving;
        root.rotation.z = pushing ? 0.11 * sin(t * 9) : 0;
        if (pushing) p.y += 0.039 * Math.max(0, sin(t * 9));
      }
      a.mode = mode;
      a.update({
        time: t,
        dt,
        mode,
        action: a.action,
        phase,
        speed,
        look,
        waveSide: a.waveSide,
      });
      root.updateMatrixWorld(true);
      if (!a.sent && a.action && phase > 0.35) {
        a.sent = true;
        if (whale && a.action === "call" && !land && !s.submerged) {
          const pos = a.blowhole.getWorldPosition(new V());
          pos.y = Math.max(0.05, pos.y);
          fx.splash(pos, 4.35, 1.06);
        }
        if (a.action === "splash" && !land)
          fx.splash(new V(p.x, 0.03, p.z), 2.8, 1.65);
      }
    }
    const selected = props[s.selected];
    fx.update(t, dt, s.submerged, selected.goal, s.ice);
  }
  return { props, animals, tick, perform, guide, cancel };
}
