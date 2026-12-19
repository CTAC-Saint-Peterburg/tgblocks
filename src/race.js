import { mountainZ } from "./map.js";
export const startZ = mountainZ + 34,
  finish = 68,
  slope = 0.23,
  stepHeight = 1.08;
export const steps = [49, 53, 57, 61];
export const height = (s) =>
  Math.min(46, Math.max(0, s - 2)) * slope +
  steps.filter((edge) => s >= edge).length * stepHeight;
export const halfWidth = (s) => (s < 49 ? 10 : s < 61 ? 8 : 5);
export const summit = height(finish);
export const crownHeight = (t) => summit + 4 + 1.35 * Math.sin(t * 0.105);
export const hammers = [
  [-5, 18, 1],
  [5, 18, -1],
  [0, 33, 1],
  [-5, 43, -1],
  [5, 43, 1],
  [0, 56, -1],
];
export function hammerAt(index, t) {
  const [x, s, sign] = hammers[index],
    angle = sign * t * 0.105 + index * 1.35;
  return { x: x + 3 * Math.sin(angle), s: s - 3 * Math.cos(angle), angle };
}
export const lanes = [-8, -4, 0, 4, 8];
export function ballAt(index, t) {
  const s = 47 - ((t * 0.48 + index * 21) % 58);
  return { x: lanes[index] + 0.75 * Math.sin(t * 0.065 + index), s };
}
