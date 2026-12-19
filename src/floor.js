import { tower } from "./map.js";
export const width = 11,
  area = width * width,
  levels = 4,
  gap = 7,
  size = 2;
export const colors = ["#ff739b", "#ffb54d", "#996afb", "#35cbce"];
export function tile(x, z, level) {
  const i = Math.round((x - tower) / size) + 5,
    j = Math.round(z / size) + 5;
  return i < 0 ||
    j < 0 ||
    i >= width ||
    j >= width ||
    level < 0 ||
    level >= levels
    ? -1
    : level * area + j * width + i;
}
export function location(id) {
  return [
    tower + ((id % width) - 5) * size,
    Math.floor(id / area) * gap,
    ((Math.floor(id / width) % width) - 5) * size,
  ];
}
