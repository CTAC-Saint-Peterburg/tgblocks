import { bowl } from "./map.js";
export const eggColors = { blue: "#419dff", red: "#ff596b", yellow: "#ffd14b" };
export const names = { blue: "Синие", red: "Красные", yellow: "Жёлтые" };
export const sides = Object.keys(eggColors);
export const roundTicks = Math.floor(90000 / 67);
export const nests = Object.fromEntries(
  sides.map((team, i) => {
    const angle = (i * Math.PI * 2) / 3;
    return [
      team,
      { x: bowl + 12 * Math.sin(angle), z: 12 * Math.cos(angle), angle },
    ];
  }),
);
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const nestAt = (o) => sides.find((t) => distance(o, nests[t]) <= 4);
export function closestEgg(eggs, p) {
  return eggs
    .filter((e) => !e.owner && distance(e, p) <= 1.85)
    .sort((a, b) => distance(a, p) - distance(b, p))[0];
}
