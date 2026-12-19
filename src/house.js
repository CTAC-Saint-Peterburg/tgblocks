import { writeLocal } from "./network";
import { plots } from "./map.js";
import { key } from "./model";
export const housePart = ["house", "Лунный дом", [50, 50, 50]];
export { plots } from "./map.js";
export const unit = 0.2;
const storageKey = "tgblocks.lunar-house.v1";
function starter() {
  const cells = {};
  const box = (x, y, z, w, h, d, c) => {
    for (let i = x; i < x + w; i++)
      for (let j = y; j < y + h; j++)
        for (let k = z; k < z + d; k++) cells[key(i, j, k)] = c;
  };
  box(8, 0, 10, 33, 2, 27, "#8794ae");
  box(12, 2, 13, 26, 10, 1, "#cfdae5");
  box(12, 2, 14, 1, 10, 17, "#a4b2cb");
  box(37, 2, 14, 1, 10, 17, "#afbbd1");
  box(12, 2, 31, 9, 10, 1, "#e1e6ee");
  box(26, 2, 31, 12, 10, 1, "#d9e1eb");
  box(21, 10, 31, 5, 2, 1, "#d9e1eb");
  box(28, 5, 31, 8, 5, 1, "#4e879f");
  box(14, 5, 31, 5, 5, 1, "#638ea3");
  box(11, 12, 12, 28, 2, 22, "#cd855d");
  box(12, 14, 13, 26, 1, 20, "#e9d5bf");
  box(16, 15, 15, 8, 2, 4, "#8997b2");
  box(20, 0, 37, 8, 1, 2, "#b3c2d1");
  return cells;
}
export function readHouse() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (
      saved?.version === 1 &&
      typeof saved.data === "string" &&
      saved.data.length <= 666668
    ) {
      const bytes = atob(saved.data),
        cells = {};
      if (bytes.length % 4 || bytes.length > 500000) throw Error();
      for (let i = 0; i < bytes.length; i += 4)
        if (bytes.charCodeAt(i + 3)) {
          const index = i / 4,
            rgb =
              (bytes.charCodeAt(i) << 16) |
              (bytes.charCodeAt(i + 1) << 8) |
              bytes.charCodeAt(i + 2);
          cells[
            key(
              index % 50,
              Math.floor(index / 50) % 50,
              Math.floor(index / 2500),
            )
          ] = "#" + rgb.toString(16).padStart(6, "0");
        }
      return {
        cells,
        plot: plots.some((p) => p.id === saved.plot) ? saved.plot : null,
      };
    }
  } catch {}
  return { cells: starter(), plot: "02" };
}
export function persistHouse(cells, plot) {
  const bytes = new Uint8Array(500000);
  let end = 0;
  for (const [k, c] of Object.entries(cells)) {
    const [x, y, z] = k.split(",").map(Number),
      i = 4 * (x + y * 50 + z * 2500),
      rgb = parseInt(c.slice(1), 16);
    bytes[i] = rgb >> 16;
    bytes[i + 1] = rgb >> 8;
    bytes[i + 2] = rgb;
    bytes[i + 3] = 255;
    end = Math.max(end, i + 4);
  }
  let binary = "";
  for (let i = 0; i < end; i += 8192)
    binary += String.fromCharCode(
      ...bytes.subarray(i, Math.min(end, i + 8192)),
    );
  writeLocal(
    storageKey,
    JSON.stringify({ version: 1, plot, data: btoa(binary) }),
  );
}
