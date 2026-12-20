import { defaultClips } from "./equipment.js";
import { resources } from "./resources.js";
const steel = "#a7bbd9",
  ink = "#273452",
  yellow = "#ffae37",
  ice = "#66fff1";
export function bake(parts) {
  const cells = {};
  let length = 0;
  for (const [offset, boxes] of parts) {
    for (const [x, y, z, w, h, d, c] of boxes) {
      for (let a = x; a < x + w; a++)
        for (let b = y; b < y + h; b++)
          for (let k = z; k < z + d; k++) cells[[a, b, k + offset]] = c;
      length = Math.max(length, offset + z + d);
    }
  }
  return { cells, size: [20, 20, Math.max(20, length)] };
}
const clip = (duration, frames) => ({
  ...defaultClips("dig").use,
  duration,
  frames,
});
const rest = [0, 0, 0, 0, 0, 0];
const drill = bake([
  [
    0,
    [
      [9, 9, 0, 2, 2, 14, steel],
      [8, 8, 7, 4, 4, 2, ink],
      [8, 8, 11, 4, 4, 3, steel],
      [7, 7, 14, 6, 6, 4, ink],
    ],
  ],
  [
    18,
    [
      [5, 5, 0, 10, 10, 14, yellow],
      [4, 6, 3, 12, 8, 3, ink],
      [6, 7, 13, 8, 6, 5, steel],
      [9, 0, 9, 3, 7, 5, ink],
      [7, 14, 6, 6, 2, 4, ice],
      [5, 4, 12, 10, 2, 3, ink],
    ],
  ],
]);
drill.clip = clip(
  600,
  Array.from({ length: 13 }, (_, i) => [
    i / 12,
    0,
    0,
    i === 12 ? 0 : i % 2 ? -3 : 0,
    0,
    0,
    i === 12 ? 0 : i % 2 ? 7 : -7,
  ]),
);
const rod = bake(
  [0, 20, 40].map((n) => [
    n,
    Array.from({ length: 5 }, (_, i) => [
      9,
      17 - n / 4 - i,
      i * 4,
      2,
      2,
      4,
      i === 4 ? yellow : ink,
    ]).concat(
      n === 40
        ? [
            [7, 4, 6, 6, 5, 4, steel],
            [8, 2, 13, 4, 3, 7, yellow],
          ]
        : n === 0
          ? [
              [9, 10, 0, 1, 7, 1, steel],
              [8, 8, 0, 3, 3, 3, "#ff596a"],
            ]
          : [],
    ),
  ]),
);
rod.clip = clip(850, [
  [0, ...rest],
  [0.28, 0, 3, 2, 48, 0, 0],
  [0.57, 0, -1, -5, -19, 0, 0],
  [1, ...rest],
]);
export const fieldTools = { drill, rod };
export const animals = Object.fromEntries(
  ["mint", "blue", "violet", "sand"].map((k) => {
    const c = resources[k][1],
      mouse = k === "sand";
    const model = bake([
      [
        0,
        mouse
          ? [
              [6, 7, 5, 8, 6, 10, c],
              [7, 8, 14, 6, 5, 5, c],
              [6, 12, 13, 3, 3, 2, "#f89897"],
              [11, 12, 13, 3, 3, 2, "#f89897"],
              [9, 8, 0, 1, 1, 6, "#ecad99"],
              [7, 10, 18, 1, 1, 1, ink],
              [12, 10, 18, 1, 1, 1, ink],
              [9, 9, 19, 2, 1, 1, "#e58083"],
            ]
          : [
              [7, 7, 5, 6, 6, 11, c],
              [8, 8, 15, 4, 4, 3, steel],
              [9, 5, 1, 2, 10, 4, c],
              [5, 8, 8, 10, 1, 4, ice],
              [9, 12, 8, 2, 3, 5, c],
              [7, 10, 14, 1, 1, 2, ink],
              [12, 10, 14, 1, 1, 2, ink],
            ],
      ],
    ]);
    model.clip = clip(mouse ? 230 : 720, [
      [0, 0, 0, 0, 0, -13, 0],
      [0.5, 0, mouse ? 2 : 0, 0, 0, 13, 0],
      [1, 0, 0, 0, 0, -13, 0],
    ]);
    return [k, model];
  }),
);
