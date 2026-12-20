export const plots = [
  { id: "01", x: 0, z: -43 },
  { id: "02", x: -18, z: -43 },
  { id: "03", x: 18, z: -43 },
];
export const hub = 36;
export const plateHeight = 0.16;
export const signPoint = (p) => [p.x, 1.58, p.z + 5.52];
const step = 1;
export const limit = 400,
  chunkSize = 10,
  maxRadius = 80;
export const chunk = (v) => Math.floor(v / chunkSize);
export const portals = [
  [-6, -8],
  [0, -10],
  [6, -8],
  [11, -5],
  [13, 0],
  [11, 5],
];
export const center = 250,
  shell = 67;
export const inArena = (x, z) => Math.hypot(x - center, z) <= shell;
export const field = -200;
export const footballGate = (x, z) =>
  Math.hypot(x + 6, z + 8) < 1.6 || Math.hypot(x - field, z) < 28;
export const tower = 120;
export const floorGate = (x, z) =>
  Math.hypot(x - 6, z + 8) < 1.6 || Math.hypot(x - tower, z) < 32;
export const bowl = -100;
export const eggGate = (x, z) =>
  Math.hypot(x - 11, z + 5) < 1.6 || Math.hypot(x - bowl, z) < 30;
export const spinner = -300;
export const jumpGate = (x, z) =>
  Math.hypot(x - 13, z) < 1.6 || Math.hypot(x - spinner, z) < 30;
export const mountainZ = 200;
export const raceGate = (x, z) =>
  Math.hypot(x - 11, z - 5) < 1.6 || Math.hypot(x, z - mountainZ) < 49;
export const nearGate = (x, z) =>
  raceGate(x, z) ||
  jumpGate(x, z) ||
  eggGate(x, z) ||
  floorGate(x, z) ||
  footballGate(x, z) ||
  inArena(x, z) ||
  portals.some(([a, b]) => Math.hypot(x - a, z - b) < 1.6);
export const visible = (view, o) =>
  Math.max(Math.abs(chunk(o.x) - view.cx), Math.abs(chunk(o.z) - view.cz)) <=
  view.radius;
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
let beds = [];
export function installBeds(zones) {
  beds = zones.filter((z) => z.kind === "pit" || z.kind === "lake");
}
export function pitAt(x, z) {
  return beds.find(
    (b) =>
      b.kind === "pit" &&
      Math.hypot(Math.floor(x) + 0.5 - b.x, Math.floor(z) + 0.5 - b.z) <=
        b.radius,
  );
}
export function elevation(x, z) {
  for (const b of beds) {
    const edge = Math.hypot(x - b.x, z - b.z) - b.radius;
    if (edge > 4) continue;
    const level = b.base - (b.kind === "lake" ? 0.27 : 0);
    if (edge <= 1) return level;
    return level + ((rawElevation(x, z) - level) * (edge - 1)) / 3;
  }
  return rawElevation(x, z);
}
export function rawElevation(x, z) {
  if (Math.hypot(x, z) < hub + 1) return 0;
  if (plots.some((p) => Math.abs(p.x - x) < 6.8 && Math.abs(p.z - z) < 6.8))
    return 0;
  let y =
    0.075 * Math.sin(x * 1.35 + z * 0.8) + 0.06 * Math.cos(z * 0.75 - x * 0.53);
  if (Math.max(Math.abs(x), Math.abs(z)) > 48)
    return (
      y +
      1.6 * Math.sin(x * 0.06) * Math.cos(z * 0.08) +
      0.6 * Math.cos(x * 0.17 + z * 0.13)
    );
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
  const pit = pitAt(x, z);
  if (pit)
    return (
      pit.base -
      (pit.holes[Math.floor(x) - pit.x + ":" + (Math.floor(z) - pit.z)] || 0)
    );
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
