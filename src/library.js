import { pack, key } from "./model";
import { readLocal, writeLocal, notify } from "./network";

export const count = (model) =>
  Object.values(model).reduce((n, c) => n + Object.keys(c).length, 0);
const skinsKey = "tg.skins.v1",
  housesKey = "tg.houses.v1";
function include(list, value) {
  const serialized = JSON.stringify(value);
  if (list.some((v) => JSON.stringify(v) === serialized)) return false;
  list.push(value);
  return true;
}
export function skinsWith(model) {
  const list = readLocal(skinsKey, []);
  if (count(model)) include(list, model);
  return list;
}
export function archive(model) {
  if (!count(model)) return;
  try {
    writeLocal(skinsKey, JSON.stringify(skinsWith(model)));
  } catch {
    notify("Не хватает места для скина");
  }
}
export function housesWith(cells) {
  const list = readLocal(housesKey, []);
  if (
    localStorage.getItem("tgblocks.lunar-house.v1") &&
    Object.keys(cells).length
  )
    include(list, pack(cells, [50, 50, 50]));
  return list;
}
export function archiveHouses(cells) {
  const houses = housesWith(cells);
  if (houses.length)
    try {
      writeLocal(housesKey, JSON.stringify(houses));
    } catch {
      notify("Не хватает места для копии дома");
    }
}
export function restoreHouse(boxes) {
  const house = {};
  for (const { x, y, z, w, h, d, color } of boxes)
    for (let i = x; i < x + w; i++)
      for (let j = y; j < y + h; j++)
        for (let k = z; k < z + d; k++) house[key(i, j, k)] = color;
  return { house };
}
