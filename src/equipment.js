import { tools } from "./arena.js";
export function equipment(id) {
  const cells = {};
  function box(x, y, z, w, h, d, c) {
    for (let a = x; a < x + w; a++)
      for (let b = y; b < y + h; b++)
        for (let k = z; k < z + d; k++) cells[[a, b, k].join(",")] = c;
  }
  const dark = "#32364d",
    steel = "#8e9bb8",
    accent = "#67e4d3";
  if (id === "build") box(5, 5, 5, 10, 10, 10, "#70a6ed");
  else if (id === "blast") {
    box(6, 5, 6, 8, 9, 8, "#da8351");
    box(7, 14, 7, 6, 2, 6, dark);
    box(6, 8, 6, 8, 2, 8, accent);
  } else if (id === "dig") {
    box(9, 8, 5, 2, 2, 14, dark);
    box(7, 6, 1, 6, 6, 5, steel);
    box(8, 7, 0, 4, 4, 2, accent);
  } else {
    box(8, 8, 6, 4, 4, 12, dark);
    box(9, 4, 13, 2, 4, 3, id === "pulse" ? "#7384a3" : steel);
    box(9, 9, 1, 2, 2, 6, steel);
    box(8, 9, 9, 4, 1, 7, accent);
    if (id === "pulse") {
      box(9, 12, 8, 2, 2, 6, steel);
      box(9, 9, 0, 2, 2, 3, dark);
    } else {
      box(8, 5, 7, 4, 4, 3, "#ec9563");
      box(7, 9, 4, 6, 2, 4, steel);
    }
  }
  return cells;
}
export const neutral = [0, 0, 0, 0, 0, 0];
export function defaultClips(tool) {
  const gun = tools.find((t) => t.id === tool)?.ammo;
  const curve = [0.22, 0.55, 0.42, 1];
  return {
    use: {
      duration: tool === "flux" ? 110 : 280,
      curve,
      frames: [
        [0, ...neutral],
        [0.3, 0, 0.4, 1.8, gun ? 10 : -26, 0, 0],
        [1, ...neutral],
      ],
      flash: !!gun,
    },
    reloadTool: {
      duration: 1450,
      curve: [0.42, 0, 0.58, 1],
      frames: [
        [0, ...neutral],
        [0.35, -1, -2, 1, 18, 24, -33],
        [0.7, 0, -2, 1, 15, 12, -28],
        [1, ...neutral],
      ],
      hide: tool === "flux" ? "#ec9563" : tool === "pulse" ? "#7384a3" : "",
      start: 0.2,
      end: 0.78,
    },
    reloadDone: {
      duration: 160,
      curve,
      frames: [
        [0, 0, 0, 0.6, 3, 0, 0],
        [1, ...neutral],
      ],
    },
  };
}
export const templates = tools.map((t) => ({
  name: "Переправа · " + t.name,
  builtin: true,
  cells: equipment(t.id),
  tool: t.id,
  clips: defaultClips(t.id),
}));
