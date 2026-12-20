import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
import { createResources } from "./resources.js";
import { animal, layout, breach, deposit } from "../src/resources.js";
import { groundHeight } from "../src/map.js";
import { fieldTools } from "../src/fieldModels.js";
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "tg-mine-")),
    file = join(dir, "resources.json");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const user = { x: 0, z: 0, y: 0.12, cx: 0, cz: 0, radius: 14 },
    admin = { admin: true };
  const peers = new Map([
      [1, user],
      [2, admin],
    ]),
    events = [];
  const start = () =>
    createResources(file, peers, (ws, m) => events.push({ ws, ...m }));
  const api = start();
  api.sync(2, admin);
  api.sync(1, user);
  const zones = (ws = 2) =>
    events.findLast((m) => m.type === "nature" && m.ws === ws).zones;
  const zone = (kind) => zones().find((z) => z.kind === kind);
  const fire = (p, m, now = Date.now()) =>
    api.command(p.admin ? 2 : 1, p, m, now);
  const aim = (o, now, p = user) => {
    Object.assign(p, { x: o.x, y: o.y, z: o.z });
    fire(
      p,
      { type: "harvest", origin: [o.x, o.y + 1.65, o.z], dir: [0, -1, 0] },
      now,
    );
  };
  return { start, user, admin, api, zones, zone, fire, aim, events };
}
test("Зоны · фильтрация, права, создание, перенос, восстановление и удаление", (t) => {
  const { fire, zones, user, admin, start } = fixture(t);
  assert.ok(zones().length > zones(1).length);
  const add = {
    type: "zone",
    op: "add",
    kind: "ore",
    x: 60,
    z: -134,
    period: 20,
    radius: 6,
    ore: "diamond",
  };
  assert.throws(() => fire(user, add));
  assert.throws(() => fire(admin, { ...add, x: 0, z: 0 }));
  fire(admin, add);
  const id = zones().at(-1).id;
  fire(admin, { ...add, id, op: "update", x: 67 });
  assert.equal(zones().at(-1).x, 67);
  assert.ok(layout(zones().at(-1)).every((o) => o.loot === "diamond"));
  fire(admin, { type: "zone", op: "refresh", id });
  start().sync(2, admin);
  assert.equal(zones().at(-1).x, 67);
  fire(admin, { type: "zone", op: "delete", id });
  assert.ok(!zones().some((z) => z.id === id));
});
test("Руда · инструмент, один владелец добычи, таймер", (t) => {
  const { user, zone, fire, aim, api, events } = fixture(t),
    z = zone("ore"),
    o = layout(z)[0],
    time = Date.now() + 1000;
  assert.throws(() => aim(o, time), /перфоратор/);
  fire(user, { type: "hand", tool: "drill" });
  aim(o, time + 500);
  assert.equal(zone("ore").removed[o.key], time + 500 + z.period * 1000);
  assert.throws(() => aim(o, time + 600, { hand: "drill" }));
  assert.equal(events.filter((m) => m.type === "loot").length, 1);
  api.tick(time + 501 + z.period * 1000);
  assert.equal(zone("ore").removed[o.key], undefined);
});
test("Кратер · 12 слоёв, порода под коркой, сохранение и восстановление", (t) => {
  const { user, admin, zone, start, fire, aim, events } = fixture(t);
  const z = zone("pit"),
    o = layout(z).find((o) => o.key === "0:0");
  const time = Date.now();
  fire(user, { type: "hand", tool: "drill" });
  for (let d = 0; d < 12; d++) {
    aim({ ...o, y: o.y - d }, time + d * 420);
    assert.equal(groundHeight(o.x, o.z), o.y - d - 1);
    assert.equal(
      events.findLast((m) => m.type === "loot").items[0],
      deposit(z, o.key, d),
    );
  }
  assert.throws(() => aim({ ...o, y: o.y - 12 }, time + 6000));
  const restored = start();
  restored.sync(2, admin);
  assert.equal(zone("pit").holes[o.key], 12);
  restored.tick(time + z.period * 1000 + 1);
  assert.equal(groundHeight(o.x, o.z), o.y);
});
test("Рыбалка · оснастка, поклёвка, вылов, отмена при уходе", (t) => {
  const { user, zone, fire, aim, api, events } = fixture(t),
    z = zone("lake"),
    o = { x: z.x, y: z.base, z: z.z },
    time = Date.now();
  assert.throws(() => aim(o, time), /удочку/);
  fire(user, { type: "hand", tool: "rod" });
  aim(o, time + 500);
  assert.throws(() => aim(o, time + 920), /сорвалась/);
  aim(o, time + 1400);
  const bite = user.cast.bite;
  aim(o, bite + 60);
  assert.ok(
    ["blue", "mint", "violet"].includes(
      events.findLast((m) => m.type === "loot").items[0],
    ),
  );
  assert.equal(Object.keys(zone("lake").removed).length, 1);
  aim(o, bite + 600);
  user.x += 4;
  api.tick(bite + 700);
  assert.equal(user.cast, undefined);
});
test("Плод, мышь, выброс червя и награда за ядро", (t) => {
  const { zone, aim, api, events } = fixture(t),
    tree = zone("tree"),
    o = layout(tree).find((o) => !o.trunk);
  const time = tree.born + 12000;
  assert.throws(() => aim(o, tree.born + 500), /созревает/);
  aim(o, time);
  assert.equal(events.findLast((m) => m.type === "loot").items[0], o.loot);
  const mouse = zone("mouse");
  aim(animal(mouse, layout(mouse)[0], time + 500), time + 500);
  assert.equal(events.findLast((m) => m.type === "loot").items[0], "sand");
  const event = time - breach(time).age + 6100;
  api.tick(event);
  const drop = zone("relic");
  assert.ok(drop);
  aim(layout(drop)[0], time + 1300);
  assert.equal(events.findLast((m) => m.type === "loot").items[0], "prism");
  assert.equal(zone("relic"), undefined);
});
test("Составные инструменты используют запись use и выходят за длину одного куба", () => {
  for (const item of Object.values(fieldTools)) {
    assert.ok(item.size[2] > 20);
    assert.equal(item.clip.frames.at(-1)[0], 1);
    assert.ok(
      Object.keys(item.cells).every((k) =>
        k.split(",").every((a, i) => +a >= 0 && +a < item.size[i]),
      ),
    );
  }
});
