import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import {
  installBeds,
  rawElevation,
  groundHeight,
  visible,
  limit,
} from "../src/map.js";
import {
  breach,
  deposit,
  kinds,
  minerals,
  gear,
  layout,
  targetAt,
  toolNames,
} from "../src/resources.js";

function requireValid(value, msg = "Неверные параметры зоны") {
  if (!value) throw Error(msg);
}
const rand = () => Math.floor(Math.random() * 1e8);
export function makeZone(
  kind,
  x,
  z,
  radius,
  period = 120,
  ore = null,
  now = Date.now(),
) {
  return {
    id: randomUUID(),
    kind,
    x,
    z,
    radius,
    period,
    ore,
    seed: rand(),
    base: rawElevation(x, z) - (kind === "pit" ? 1.25 : 0),
    holes: {},
    removed: {},
    born: now,
  };
}
function defaults() {
  const zones = [];
  for (const [kind, x, z, r, t] of [
    ["tree", 0, -60, 11, 45],
    ["tree", 66, 52, 15, 45],
    ["tree", -84, 72, 16, 45],
    ["tree", 160, -135, 14, 60],
    ["tree", -201, -158, 14, 55],
    ["ore", 37, -55, 12, 100],
    ["ore", -49, -57, 11, 90],
    ["ore", 32, 87, 13, 90],
    ["ore", -138, 112, 14, 120],
    ["ore", 184, 90, 16, 100],
    ["lake", -83, -87, 8, 50],
    ["lake", 88, -98, 9, 65],
    ["lake", -95, 156, 10, 75],
    ["lake", 143, 159, 9, 60],
    ["pit", 5, -107, 6, 480],
    ["pit", -53, 100, 7, 540],
    ["pit", 178, -81, 6, 480],
    ["pit", -147, -77, 8, 540],
    ["mouse", -25, -48, 10, 40],
    ["mouse", 58, -79, 14, 50],
    ["mouse", -34, 65, 16, 45],
    ["mouse", 108, 88, 16, 50],
  ])
    zones.push(makeZone(kind, x, z, r, t));
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      x = Math.round(314 * Math.cos(a)),
      z = Math.round(314 * Math.sin(a));
    if (Math.abs(z) < 60) continue;
    const kind = ["tree", "ore", "pit", "lake", "mouse"][i % 5];
    zones.push(
      makeZone(kind, x, z, kind === "pit" ? 7 : 10, kind === "pit" ? 480 : 90),
    );
  }
  return { zones, drops: [], last: null };
}
export function createResources(file, peers, send) {
  const state = existsSync(file)
    ? JSON.parse(readFileSync(file, "utf8"))
    : defaults();
  const casts = new Map(),
    cooldown = new WeakMap();
  let zones;
  function save() {
    writeFileSync(file + ".tmp", JSON.stringify(state));
    renameSync(file + ".tmp", file);
  }
  function rebuild() {
    installBeds(state.zones);
    zones = [...state.zones, ...state.drops].map((z) => ({
      ...z,
      nodes: layout(z),
    }));
  }
  function sync(ws, p) {
    const data = zones
      .filter(
        (z) =>
          p.admin || (!p.mode && visible({ ...p, radius: p.radius + 3 }, z)),
      )
      .map(({ nodes, ...z }) => z);
    send(ws, { type: "nature", zones: data, now: Date.now() });
  }
  function publish() {
    rebuild();
    save();
    for (const [ws, p] of peers) sync(ws, p);
  }
  rebuild();
  save();
  function edit(p, m) {
    requireValid(p.admin, "Только для администратора");
    const { op, id, kind, x, z, radius, period, ore } = m;
    const index = state.zones.findIndex((t) => t.id === id);
    if (op !== "add") requireValid(index >= 0, "Зона не найдена");
    if (op === "delete") state.zones.splice(index, 1);
    else if (op === "refresh") {
      const t = state.zones[index];
      Object.assign(t, {
        born: Date.now() - 10000,
        removed: {},
        holes: {},
        restoreAt: null,
        seed: rand(),
      });
    } else {
      requireValid(op === "add" || op === "update");
      requireValid(
        Object.hasOwn(kinds, kind) &&
          [x, z, radius, period].every(Number.isInteger) &&
          radius >= 3 &&
          radius <= (kind === "pit" ? 10 : 20) &&
          period >= 15 &&
          period <= 3600 &&
          (!ore || minerals.includes(ore)),
      );
      requireValid(
        Math.max(Math.abs(x), Math.abs(z)) + radius + 4 < limit,
        "За границей мира",
      );
      for (const [a, b, r] of [
        [0, 0, 40],
        [250, 0, 67],
        [-200, 0, 28],
        [120, 0, 32],
        [-100, 0, 30],
        [-300, 0, 30],
        [0, 200, 49],
      ])
        requireValid(
          Math.hypot(x - a, z - b) > r + radius + 2,
          "Слишком близко к хабу или арене",
        );
      requireValid(
        state.zones.every(
          (t, i) =>
            (op === "update" && i === index) ||
            Math.hypot(x - t.x, z - t.z) > radius + t.radius + 4,
        ),
        "Зоны пересекаются",
      );
      const next = makeZone(kind, x, z, radius, period, ore);
      if (op === "add") {
        requireValid(state.zones.length < 128);
        state.zones.push(next);
      } else state.zones[index] = { ...next, id };
    }
    publish();
  }
  const cancel = (p) => {
    casts.delete(p);
    delete p.cast;
  };
  function reward(ws, p, loot) {
    const items = [loot];
    if (loot === "prism" || Math.random() < 0.14)
      items.push("gear:" + Object.keys(gear)[Math.floor(Math.random() * 4)]);
    send(ws, { type: "loot", items });
  }
  function command(ws, p, m, now = Date.now()) {
    if (m.type === "zone") return edit(p, m);
    requireValid(!p.admin && !p.mode && !p.gate && !p.dead, "Доступно на Луне");
    if (m.type === "wear") {
      requireValid(
        Array.isArray(m.parts) &&
          m.parts.length <= 4 &&
          m.parts.every((k) => Object.hasOwn(gear, k)),
      );
      p.wear = [...new Set(m.parts)];
      return;
    }
    if (m.type === "hand") {
      requireValid(m.tool === null || Object.hasOwn(toolNames, m.tool));
      cancel(p);
      p.hand = m.tool;
      return;
    }
    if (now < (cooldown.get(p) || 0)) return;
    cooldown.set(p, now + 320);
    if (casts.has(p)) {
      const cast = casts.get(p);
      cancel(p);
      const lake = zones.find((z) => z.id === cast.id);
      requireValid(
        lake &&
          lake.seed === cast.seed &&
          p.hand === "rod" &&
          Math.hypot(p.x - cast.x, p.z - cast.z) < 2,
        "Леска оборвалась",
      );
      requireValid(
        now >= cast.bite && now <= cast.bite + 3200,
        "Рыба сорвалась",
      );
      const fish = lake.nodes.filter((o) => !lake.removed[o.key]);
      requireValid(fish.length, "Рыба ещё не появилась");
      const caught = fish[Math.floor(Math.random() * fish.length)];
      lake.removed[caught.key] = now + lake.period * 1000;
      reward(ws, p, caught.loot);
      p.swing = now;
      publish();
      return;
    }
    const { origin, dir } = m;
    requireValid(
      [origin, dir].every(
        (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite),
      ) &&
        Math.abs(Math.hypot(...dir) - 1) < 0.01 &&
        Math.hypot(origin[0] - p.x, origin[1] - p.y - 2, origin[2] - p.z) < 14,
      "Цель недоступна",
    );
    const hit = targetAt(zones, origin, dir, p, now);
    requireValid(hit, "Подойдите ближе и наведите прицел");
    const { zone: z, node: o } = hit;
    let loot = o.loot;
    if (z.kind === "lake") {
      requireValid(p.hand === "rod", "Выберите удочку");
      const bite = now + 2000 + Math.floor(Math.random() * 2500);
      casts.set(p, { bite, id: z.id, seed: z.seed, x: p.x, z: p.z });
      p.cast = { bite, point: hit.point };
      p.swing = now;
      return;
    }
    if (z.kind === "ore" || z.kind === "pit")
      requireValid(p.hand === "drill", "Выберите перфоратор");
    if (z.kind === "tree")
      requireValid(now - z.born >= 9000, "Плод ещё созревает");
    if (z.kind === "pit") {
      requireValid(o.depth < 12);
      z.holes[o.key] = o.depth + 1;
      loot = deposit(z, o.key, o.depth);
      const original = state.zones.find((t) => t.id === z.id);
      original.restoreAt ??= now + z.period * 1000;
    } else if (z.kind === "relic")
      state.drops = state.drops.filter((d) => d.id !== z.id);
    else z.removed[o.key] = now + z.period * 1000;
    p.swing = now;
    reward(ws, p, loot);
    publish();
  }
  function tick(now = Date.now()) {
    for (const [p, c] of casts)
      if (
        now > c.bite + 3200 ||
        p.mode ||
        Math.hypot(p.x - c.x, p.z - c.z) > 1.8
      )
        cancel(p);
    let changed = false;
    for (const z of state.zones) {
      for (const [k, due] of Object.entries(z.removed))
        if (due <= now) {
          delete z.removed[k];
          changed = true;
        }
      if (z.restoreAt && z.restoreAt <= now) {
        z.holes = {};
        delete z.restoreAt;
        changed = true;
      }
    }
    const path = breach(now);
    if (state.last !== path.n && path.age >= 6000) {
      state.last = path.n;
      // If the middle of the arc crosses a lake or another zone, drop on the nearest free rim.
      for (let offset = 0; offset <= 42; offset += 2) {
        const x = Math.round(path.x + offset * Math.cos(path.angle)),
          z = Math.round(path.z + offset * Math.sin(path.angle));
        if (
          state.zones.some((t) => Math.hypot(x - t.x, z - t.z) < t.radius + 2)
        )
          continue;
        state.drops.push(makeZone("relic", x, z, 1, 0));
        state.drops = state.drops.slice(-5);
        break;
      }
      changed = true;
    }
    if (changed) publish();
  }
  return { sync, command, tick, cancel };
}
