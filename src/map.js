export const plots = [
  { id: "01", x: 0, z: -16 },
  { id: "02", x: -18, z: -16 },
  { id: "03", x: 18, z: -16 },
];
export const hub = 9;
export const plateHeight = 0.16;
export const signPoint = (p) => [p.x, 1.58, p.z + 5.52];
const step = 1,
  edge = 54;
export const craters = [
  [5, 0, 2.1],
  [-6, 3, 2.7],
  [-10, -7, 3.8],
  [9, -7, 3.2],
  [11, 7, 5],
  [-21, 9, 5],
  [-8, -24, 3],
  [7, -25, 4],
  [25, -4, 4],
  [-28, -5, 4],
  [-1, 17, 5],
  [19, 20, 3],
  [-15, 22, 3],
  [1, -35, 7],
];
export function elevation(x, z) {
  if (Math.hypot(x, z) < hub + 1) return 0;
  if (plots.some((p) => Math.abs(p.x - x) < 6.8 && Math.abs(p.z - z) < 6.8))
    return 0;
  let y =
    0.075 * Math.sin(x * 1.35 + z * 0.8) + 0.06 * Math.cos(z * 0.75 - x * 0.53);
  for (const [cx, cz, r] of craters) {
    const t = Math.hypot((x - cx) * 1.08, z - cz) / r;
    if (t < 1.38)
      y +=
        t < 0.83
          ? -r * 0.39 * (1 - t * t)
          : 0.39 * Math.sin((Math.PI * (t - 0.83)) / 0.55);
  }
  return y;
}
// Sample the same triangle that the terrain mesh renders under the player's feet.
export function groundHeight(x, z) {
  if (Math.hypot(x, z) <= hub) return 0.12;
  if (plots.some((p) => Math.abs(p.x - x) <= 5 && Math.abs(p.z - z) <= 5))
    return plateHeight;
  const a = Math.floor(x / step) * step,
    b = Math.floor(z / step) * step,
    u = (x - a) / step,
    v = (z - b) / step;
  const h00 = elevation(a, b),
    h10 = elevation(a + step, b),
    h01 = elevation(a, b + step),
    h11 = elevation(a + step, b + step);
  return u + v <= 1
    ? h00 + (h10 - h00) * u + (h01 - h00) * v
    : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}

export function installMap(map) {
  plots.splice(0, plots.length, ...map.plots);
  craters.splice(0, craters.length, ...map.craters);
}
