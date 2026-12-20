import { fallPose, flightMs, respawnMs } from "../src/animation.js";
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch } from "./match.js";
import { createFootball } from "./football.js";
import { base, trace } from "../src/arena.js";
import { field } from "../src/map.js";

test("Гора закрывает базы, боты стреляют и доставляют маяки", (t) => {
  const hit = trace({}, { x: base("blue"), y: 0, z: 0 }, [1, 0, 0], 78);
  assert.ok(hit.pos && hit.pos[0] < base("red"));
  let now = 1000,
    seed = 5;
  t.mock.method(Date, "now", () => now);
  t.mock.method(
    Math,
    "random",
    () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  );
  const peers = new Map([[1, { mode: "battle", watch: true }]]);
  let kills = 0,
    deliveries = 0;
  const match = createMatch(
    peers,
    (_, m) => {
      if (m.type === "message" && m.text.includes("+1")) kills++;
      if (m.type === "message" && m.text.includes("+5")) deliveries++;
    },
    { pulse: "pulse" },
  );
  for (let i = 0; i < 3200; i++) {
    now += 67;
    match.tick();
  }
  assert.ok(kills > 0 && deliveries > 0);
  assert.equal(match.roster.bots.size, 12);
  const player = { id: "human", x: 0, z: -10 };
  peers.set(2, player);
  match.command(2, player, { type: "enter" });
  match.command(2, player, { type: "team", team: "blue" });
  assert.equal(match.roster.bots.size, 11);
  assert.equal(
    match.roster.entries().filter(([, p]) => p.team === "blue").length,
    6,
  );
  match.leave(player);
  match.tick();
  assert.equal(match.roster.bots.size, 12);
});

test("Футбол с ботами, замены, новое лобби, отскок и пять голов", (t) => {
  let seed = 5,
    goals = 0,
    bursts = 0;
  t.mock.method(
    Math,
    "random",
    () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  );
  const peers = new Map([["observer", { mode: "football", watch: true }]]),
    mode = createFootball(peers, (_, m) => {
      if (m.type === "message") goals++;
      if (m.type === "effect" && m.kind === "goal") bursts++;
    });
  function ticks(n) {
    for (let i = 0; i < n; i++) mode.tick();
  }
  ticks(3200);
  assert.equal(mode.roster.bots.size, 4);
  assert.ok(goals > 0);
  assert.equal(bursts, goals);
  for (let i = 0; i < 4; i++) {
    const p = { id: i, x: -6, z: -8 };
    peers.set(i, p);
    if (i === 3) mode.score.red = 3;
    mode.command(i, p, { type: "enter" });
    mode.command(i, p, { type: "team", team: i % 2 ? "red" : "blue" });
  }
  assert.equal(mode.roster.bots.size, 0);
  assert.deepEqual(mode.score, { blue: 0, red: 0 });
  ticks(12);
  Object.assign(mode.ball, { z: 9.1, vz: 6 });
  mode.tick();
  assert.ok(mode.ball.vz < 0);
  const p = peers.get(0);
  Object.assign(mode.ball, { x: p.x + 1, z: p.z, vx: -2 });
  mode.tick();
  assert.ok(mode.ball.vx > 0);
  for (let i = 1; i <= 5; i++) {
    Object.assign(mode.ball, { x: field + 15.1, y: 1, z: 0, vx: 8 });
    mode.tick();
    assert.equal(mode.score.blue, i);
    ticks(12);
  }
  ticks(55);
  assert.equal(mode.score.blue, 0);
  peers.delete(0);
  mode.tick();
  assert.equal(mode.roster.bots.size, 1);
});
import { createFloor } from "./floor.js";
import {
  portals,
  footballGate,
  floorGate,
  eggGate,
  jumpGate,
  raceGate,
} from "../src/map.js";
test("Шесть порталов ведут на разные арены", () => {
  assert.equal(portals.length, 6);
  assert.deepEqual(
    portals.map((p) => raceGate(...p)),
    [false, false, false, false, false, true],
  );
  assert.deepEqual(
    portals.map((p) => jumpGate(...p)),
    [false, false, false, false, true, false],
  );
  assert.deepEqual(
    portals.map((p) => eggGate(...p)),
    [false, false, false, true, false, false],
  );
  assert.deepEqual(
    portals.map((p) => footballGate(...p)),
    [true, false, false, false, false, false],
  );
  assert.deepEqual(
    portals.map((p) => floorGate(...p)),
    [false, false, true, false, false, false],
  );
  assert.equal(footballGate(11, -5), false);
});
test("Хрупкий пол · шесть игроков, старт, прыжок, выбывание, победитель, повтор", () => {
  const peers = new Map(),
    events = [];
  const mode = createFloor(peers, (ws, m) => events.push({ ...m, ws }));
  function run(n) {
    for (let i = 0; i < n; i++) mode.tick();
  }
  function join(i) {
    const p = { id: "p" + i, nick: "Player " + i };
    peers.set(i, p);
    mode.enter(i, p);
    return p;
  }
  run(80);
  assert.ok(mode.state.includes(2));
  for (let i = 0; i < 5; i++) join(i);
  assert.equal(mode.status().round, 1);
  const last = join(5);
  peers.get(0).nick = last.nick;
  assert.equal(mode.status().round, 2);
  assert.equal(mode.roster.bots.size, 0);
  assert.ok(mode.state.every((v) => v === 0));
  assert.equal(join(6).mode, undefined);
  assert.ok(events.some((e) => e.type === "error"));
  run(46);
  assert.equal(mode.state.filter((v) => v === 1).length, 6);
  mode.steer(last, { dx: 0, dz: 0, jump: true });
  mode.tick();
  assert.ok(last.y > 21);
  for (let i = 0; i < 2; i++) peers.get(i).y = -2.99;
  mode.tick();
  assert.equal(peers.get(0).dead, 1);
  mode.steer(peers.get(0), { dx: 1, dz: 0, jump: true });
  run(15);
  assert.equal(peers.get(0).dead, 1);
  assert.equal(mode.status().phase, "run");
  for (let i = 2; i < 5; i++) {
    peers.get(i).y = -2.99;
    peers.get(i).vy = -1;
  }
  mode.tick();
  assert.equal(mode.status().winner, last.nick);
  const results = events.filter((e) => e.type === "roundResult");
  assert.equal(results.length, 6);
  assert.deepEqual(
    results.filter((e) => e.win).map((e) => e.ws),
    [5],
  );
  run(60);
  assert.equal(mode.status().phase, "ready");
  assert.equal(peers.get(0).dead, 0);
  assert.ok(mode.state.every((v) => v === 0));
  mode.leave(last);
  peers.delete(5);
  mode.tick();
  assert.equal(mode.roster.bots.size, 1);
});
import { createEggs } from "./eggs.js";
import { nests, sides } from "../src/eggs.js";

test("Гоголь-моголь · состав, очки, кража, выход, таймер и повтор", () => {
  const peers = new Map(),
    results = [],
    mode = createEggs(peers, (ws, m) => {
      if (m.type === "roundResult") results.push({ ws, ...m });
    });
  function run(n) {
    for (let i = 0; i < n; i++) mode.tick();
  }
  function join(i) {
    const p = { id: "player" + i, x: 11, z: -5 };
    peers.set(i, p);
    mode.command(i, p, { type: "enter" });
    mode.command(i, p, { type: "team", team: sides[i % 3] });
    return p;
  }
  run(210);
  assert.equal(mode.roster.bots.size, 9);
  assert.ok(Object.values(mode.status().score).some((v) => v > 0));
  assert.ok(mode.status().eggs.some((e) => e.owner));
  const blue = join(0),
    red = join(1);
  for (let i = 2; i < 9; i++) join(i);
  assert.equal(mode.status().round, 2);
  assert.equal(mode.roster.bots.size, 0);
  assert.equal(join(9).mode, undefined);
  const gold = mode.status().eggs[0];
  mode.interact(blue);
  assert.equal(gold.owner, null);
  run(45);
  mode.interact(blue);
  assert.equal(gold.owner, null);
  Object.assign(blue, { x: gold.x, z: gold.z });
  mode.interact(blue);
  assert.equal(gold.owner, blue.id);
  run(5);
  Object.assign(blue, nests.blue);
  mode.interact(blue);
  assert.equal(mode.status().score.blue, 5);
  Object.assign(red, nests.blue);
  mode.interact(red);
  assert.equal(mode.status().score.blue, 0);
  assert.equal(gold.owner, red.id);
  Object.assign(red, nests.red);
  mode.leave(red);
  peers.delete(1);
  assert.equal(gold.owner, null);
  assert.equal(mode.status().score.red, 5);
  run(1337);
  assert.equal(mode.status().phase, "end");
  assert.ok(mode.status().winners.length);
  assert.equal(results.length, 8);
  assert.ok(results.every((r) => r.ws !== 9 && r.ws !== 1));
  for (const result of results)
    assert.equal(
      result.win,
      mode.status().winners.length === 1 &&
        peers.get(result.ws).team === mode.status().winners[0],
    );
  run(74);
  assert.equal(mode.status().round, 3);
  assert.deepEqual(mode.status().score, { blue: 0, red: 0, yellow: 0 });
  assert.equal(mode.roster.bots.size, 1);
});
import { createJump } from "./jump.js";
import { spinner } from "../src/map.js";
import { overlaps, lowY, highY } from "../src/jump.js";
test("Клуб прыгунов · высота, присед, удар, выбывание и новый раунд", (t) => {
  t.mock.method(Math, "random", () => 0);
  const peers = new Map(),
    mode = createJump(peers, () => {});
  const run = (n) => {
    for (let i = 0; i < n; i++) mode.tick();
  };
  function join(i) {
    const p = { id: "j" + i, nick: "Jump " + i };
    peers.set(i, p);
    mode.enter(i, p);
    return p;
  }
  const a = join(0),
    b = join(1);
  for (let i = 2; i < 6; i++) join(i);
  assert.equal(mode.status().round, 2);
  assert.equal(mode.roster.bots.size, 0);
  assert.equal(join(6).mode, undefined);
  run(45);
  function place(p, angle) {
    p.x = spinner + 8 * Math.sin(angle);
    p.z = 8 * Math.cos(angle);
  }
  place(a, mode.status().high);
  place(b, mode.status().high);
  mode.steer(a, { dx: 0, dz: 0, crouch: true });
  mode.tick();
  assert.ok(a.crouch);
  assert.equal(a.hitUntil, 0);
  assert.ok(b.hitUntil > 0);
  assert.equal(overlaps(lowY, 0, true), true);
  assert.equal(overlaps(highY, 0, true), false);
  place(a, 2.5);
  mode.steer(a, { dx: 0, dz: 0, jump: true });
  run(8);
  assert.ok(a.y > 2 && !a.crouch);
  assert.ok(!overlaps(lowY, a.y, false));
  const before = mode.status().lowStep;
  run(4);
  assert.ok(mode.status().lowStep > before);
  for (let i = 1; i < 6; i++) peers.get(i).x = spinner + 16;
  mode.tick();
  assert.equal(mode.status().winner, a.nick);
  assert.ok(b.dead);
  run(60);
  assert.equal(mode.status().phase, "ready");
  assert.equal(b.dead, 0);
  mode.leave(b);
  peers.delete(1);
  mode.tick();
  assert.equal(mode.roster.bots.size, 1);
});
test("Клуб прыгунов · боты прыгают, приседают и завершают раунд", (t) => {
  let seed = 21;
  t.mock.method(
    Math,
    "random",
    () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  );
  const mode = createJump(new Map(), () => {});
  let crouch = false,
    high = false;
  for (let i = 0; i < 2000 && mode.status().round === 1; i++) {
    mode.tick();
    for (const bot of mode.roster.bots.values()) {
      crouch ||= bot.crouch;
      high ||= bot.y > 2;
    }
  }
  assert.ok(crouch && high);
  assert.equal(mode.status().round, 2);
});
import { createRace } from "./race.js";
import {
  startZ,
  finish,
  summit,
  height,
  crownHeight,
  ballAt,
} from "../src/race.js";
test("Вершина · гонка с ботами, удар, ступень, прыжок и захват", (t) => {
  t.mock.method(Math, "random", () => 0);
  const peers = new Map(),
    mode = createRace(peers, () => {});
  function run(n) {
    for (let i = 0; i < n; i++) mode.tick();
  }
  function join(i) {
    const p = { id: "r" + i, nick: "Runner " + i };
    peers.set(i, p);
    mode.enter(i, p);
    return p;
  }
  run(600);
  assert.ok(mode.status().round > 1);
  const p = join(0);
  for (let i = 1; i < 6; i++) join(i);
  assert.equal(mode.roster.bots.size, 0);
  run(45);
  const b = ballAt(0, 1);
  Object.assign(p, { x: b.x, z: startZ - b.s, y: height(b.s) });
  mode.tick();
  assert.ok(p.knockZ > 0);
  const q = peers.get(1);
  Object.assign(q, { x: 0, z: startZ - 48.99, y: height(48.99) });
  mode.steer(q, { dx: 0, dz: -1, jump: false });
  mode.tick();
  assert.ok(startZ - q.z < 49);
  mode.steer(q, { dx: 0, dz: -1, jump: true });
  run(5);
  assert.ok(startZ - q.z > 49);
  Object.assign(q, {
    x: 0,
    z: startZ - finish,
    y: summit,
    vy: 0,
    dx: 0,
    dz: 0,
  });
  mode.grab(q);
  run(14);
  assert.equal(mode.status().phase, "run");
  while (crownHeight(mode.status().time + 7) > summit + 3.3) mode.tick();
  mode.steer(q, { dx: 0, dz: 0, jump: true });
  mode.grab(q);
  run(12);
  assert.equal(mode.status().winner, q.nick);
  run(60);
  assert.equal(mode.status().phase, "ready");
  assert.equal(q.z, startZ);
});
import { createChat } from "./chat.js";
import { createServer } from "node:http";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";
test("Общий чат · смена дня, текст, ограничение длины и восстановление", async (t) => {
  const dir = mkdtempSync(joinPath(tmpdir(), "tg-chat-")),
    file = joinPath(dir, "chat.json");
  writeFileSync(
    file,
    JSON.stringify({ day: "2000-01-01", messages: [{ text: "old" }] }),
  );
  let handle = createChat(file);
  const server = createServer((req, res) => handle(req, res));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const url = "http://127.0.0.1:" + server.address().port + "/api/chat";
  const history = async () => (await (await fetch(url)).json()).messages;
  const post = (text) =>
    fetch(url, {
      method: "POST",
      body: JSON.stringify({ nick: "Tester", text }),
    });
  assert.deepEqual(await history(), []);
  assert.equal((await post("a".repeat(401))).status, 400);
  assert.equal((await post(" ")).status, 400);
  assert.equal((await post("<b>test</b>")).status, 200);
  assert.equal((await history())[0].text, "<b>test</b>");
  handle = createChat(file);
  assert.equal((await history()).length, 1);
});
import { playEmote, updateEmote } from "./emotes.js";
import { emotes, samplePose } from "../src/emotes.js";
test("Эмоции · сервер проверяет покой и имя, синхронизирует фазу и отменяет жест при движении", () => {
  const p = { x: 0, y: 0.12, z: 0 };
  updateEmote(p, 0);
  assert.equal(playEmote(p, "wave", 45), false);
  assert.equal(playEmote(p, "constructor", 400), false);
  assert.equal(playEmote(p, "wave", 400), true);
  assert.equal(playEmote(p, "cry", 500), false);
  updateEmote(p, 900);
  assert.deepEqual(p.emote, { name: "wave", elapsed: 500 });
  p.x = 0.03;
  updateEmote(p, 920);
  assert.equal(p.emote, undefined);
  assert.equal(playEmote(p, "victory", 940), false);
  assert.equal(playEmote(p, "victory", 1120), true);
  updateEmote(p, 1120 + emotes.victory.duration);
  assert.equal(p.emote, undefined);
  p.dead = 1;
  assert.equal(playEmote(p, "tired", 5000), false);
});
test("Эмоции · смена режима, прыжок и присед прерывают жест, наблюдатель не может его начать", () => {
  const p = { x: 0, y: 0.12, z: 0 };
  updateEmote(p, 0);
  assert.ok(playEmote(p, "tired", 150));
  Object.assign(p, { mode: "jump", y: 0, vy: 0 });
  updateEmote(p, 200);
  assert.equal(p.emote, undefined);
  assert.ok(playEmote(p, "cry", 400));
  p.vy = 2;
  updateEmote(p, 500);
  assert.equal(p.emote, undefined);
  p.vy = 0;
  updateEmote(p, 700);
  assert.ok(playEmote(p, "victory", 900));
  p.crouch = true;
  updateEmote(p, 950);
  assert.equal(p.emote, undefined);
  Object.assign(p, { crouch: false, admin: true });
  assert.equal(playEmote(p, "wave", 1300), false);
});
test("Эмоции · все дорожки заканчиваются нейтральной позой", () => {
  for (const clip of Object.values(emotes)) {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const values = Object.values(samplePose(clip, t)).flat();
      assert.ok(values.every(Number.isFinite));
      if (t === 0 || t === 1) assert.ok(values.every((v) => v === 0));
      else assert.ok(values.some((v) => Math.abs(v) > 0.01));
    }
  }
});
test("Арена · попадание сразу, полёт отдельно, возрождение через 3 с", (t) => {
  let now = 10000;
  t.mock.method(Date, "now", () => now);
  const a = { id: "a", x: 0, z: -10 },
    b = { id: "b", x: 0, z: -10 };
  const peers = new Map([
      [1, a],
      [2, b],
    ]),
    shots = [];
  const game = createMatch(
    peers,
    (ws, m) => {
      if (ws === 1 && m.type === "shot") shots.push(m);
    },
    { pulse: "pulse" },
  );
  for (const [ws, p] of peers) {
    game.command(ws, p, { type: "enter" });
    game.command(ws, p, { type: "team", team: ws === 1 ? "blue" : "red" });
  }
  Object.assign(b, { x: a.x + 5, z: a.z, y: a.y });
  const shoot = () =>
    game.command(1, a, { type: "use", tool: "pulse", dir: [1, 0, 0] });
  shoot();
  assert.equal(b.hp, 45);
  assert.ok(shots[0].hit && shots[0].impact);
  assert.equal(shots[0].to[1], 1.65);
  assert.ok(flightMs(5) < flightMs(80));
  now += 500;
  shoot();
  assert.equal(b.dead, now + 3000);
  assert.equal(respawnMs, 3000);
  assert.ok(fallPose(2000).angle < -1.5);
  assert.equal(fallPose(0).scale, 0);
  now += 2999;
  game.tick();
  assert.equal(b.hp, 0);
  now++;
  game.tick();
  assert.equal(b.hp, 100);
  assert.equal(b.dead, 0);
});
