import { center } from "./map.js";
export const teams = { blue: "#368bff", red: "#ff535a" };
export const enemy = (t) => (t === "blue" ? "red" : "blue");
export const base = (t) => center + (t === "blue" ? -39 : 39);
export const inside = (x, z) => Math.abs(x - center) <= 46 && Math.abs(z) <= 33;
export const tools = [
  {
    id: "pulse",
    name: "Импульс",
    info: "Точный выстрел · 55 урона",
    ammo: 8,
    delay: 480,
    damage: 55,
  },
  {
    id: "flux",
    name: "Поток",
    info: "Автоматический огонь · 18 урона",
    ammo: 28,
    delay: 115,
    damage: 18,
  },
  {
    id: "blast",
    name: "Сфера",
    info: "Взрыв в точке попадания · радиус 3",
    ammo: 2,
    delay: 1100,
    damage: 90,
  },
  { id: "dig", name: "Бур", info: "Разобрать блок в пределах 6 м", delay: 220 },
  {
    id: "build",
    name: "Панель",
    info: "Установить блок цвета команды",
    delay: 180,
  },
];
export function terrain(x, z) {
  const u = Math.abs(x - center);
  const mountain = 13 - Math.hypot(u * 0.65, z) * 1.12;
  if (mountain > 0) return Math.ceil(mountain);
  if (u <= 3) return -2;
  if (Math.abs(Math.abs(z) - 16) <= 3 || u >= 31) return 0;
  if (Math.abs(z) < 5 || (Math.abs(u - 26) < 4 && Math.abs(z) < 7)) return 0;
  return Math.max(
    0,
    Math.floor(5 * Math.sin(u * 0.21 + z * 0.14) * Math.sin(z * 0.26)),
  );
}
export function voxel(edits, x, y, z) {
  if (!inside(x, z) || y >= 30 || y < -10) return null;
  const k = [x, y, z].join(",");
  if (Object.hasOwn(edits, k)) return edits[k];
  if (
    Math.abs(x - center) <= 3 &&
    y === -1 &&
    (Math.abs(z) <= 2 || Math.abs(Math.abs(z) - 16) <= 3)
  )
    return "#b88755";
  const top = terrain(x, z);
  return y >= top
    ? null
    : y === top - 1
      ? top < 0
        ? "#547d92"
        : "#78ad74"
      : "#88735c";
}
export function floorAt(edits, x, y, z) {
  x = Math.round(x);
  z = Math.round(z);
  for (let j = Math.min(29, Math.floor(y + 0.99) - 1); j >= -10; j--)
    if (voxel(edits, x, j, z)) return j + 1;
  return -10;
}
export function canStand(edits, x, y, z) {
  return (
    inside(x, z) &&
    !voxel(edits, Math.round(x), Math.floor(y + 0.01), Math.round(z)) &&
    !voxel(edits, Math.round(x), Math.floor(y + 1.85), Math.round(z))
  );
}
export function trace(edits, p, dir, range, players = []) {
  let previous;
  for (let d = 0; d < range; d += 0.075) {
    const x = p.x + dir[0] * d,
      y = p.y + 1.65 + dir[1] * d,
      z = p.z + dir[2] * d;
    const pos = [Math.round(x), Math.floor(y), Math.round(z)];
    if (!inside(pos[0], pos[2])) break;
    if (voxel(edits, ...pos) || y < -10)
      return { pos, previous, point: [x, y, z] };
    const victim = players.find(
      (q) =>
        q !== p &&
        q.hp > 0 &&
        q.team !== p.team &&
        Math.abs(q.x - x) < 0.43 &&
        Math.abs(q.z - z) < 0.43 &&
        y >= q.y &&
        y <= q.y + 2,
    );
    if (victim) return { pos, previous, victim, point: [x, y, z] };
    previous = pos;
  }
  return {};
}
