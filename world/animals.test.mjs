import assert from "node:assert/strict";
import test from "node:test";
import { makeBear } from "./bear.js";
import { makeSeal, makeBeluga } from "./marine.js";

const cases = [
  [
    makeBear,
    [
      "stand",
      "walk",
      "hunt",
      "stand:wave",
      "rest",
      "swim",
      "swim:splash",
      "jump",
    ],
  ],
  [makeSeal, ["rest", "rest:wave", "peek:wave", "swim", "swim:roll", "dive"]],
  [makeBeluga, ["swim", "dive", "dive:roll", "surface", "surface:call"]],
];

for (const [create, actions] of cases) {
  test(create.name + " keeps smooth shading during movement", () => {
    const { root, update } = create();
    const surfaces = new Set();
    root.traverse((part) => {
      if (!part.isMesh) return;
      assert.equal(part.material.flatShading, false);
      surfaces.add(part.geometry);
    });
    assert.ok(surfaces.size);
    let time = 0;
    for (const step of actions) {
      const [mode, action = ""] = step.split(":");
      for (let i = 0; i <= 12; i++) {
        time += 1 / 30;
        update({ dt: 1 / 30, time, mode, action, phase: i / 12, speed: 0.9 });
        for (const {
          attributes: { position, normal, uv },
        } of surfaces) {
          const n = normal.array;
          for (let j = 0; j < n.length; j += 3) {
            const length2 = n[j] ** 2 + n[j + 1] ** 2 + n[j + 2] ** 2;
            assert.ok(Math.abs(length2 - 1) < 1e-4, step);
          }
          if (!uv) continue;
          // For the textured trunk, the first and last vertex of each
          // cross section differ only in their UV, even during a roll.
          let first;
          for (let j = 0; j < uv.count; j++) {
            if (uv.getY(j) === 0) first = j;
            if (uv.getY(j) !== 1) continue;
            for (const attr of [position, normal]) {
              for (let k = 0; k < 3; k++)
                assert.ok(
                  Math.abs(attr.array[3 * first + k] - attr.array[3 * j + k]) <
                    1e-5,
                  step,
                );
            }
          }
        }
      }
    }
  });
}
