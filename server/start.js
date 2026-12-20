import { pokerRoom } from "./poker.js";
import {
  announcements,
  hall,
  shop,
  prices,
  nearby,
  walkable,
} from "../src/hub.js";
import { pitAt } from "../src/map.js";
import { createResources } from "./resources.js";
import { playEmote, updateEmote } from "./emotes.js";
import { createChat } from "./chat.js";
import { createRace } from "./race.js";
import { raceGate } from "../src/map.js";
import { createJump } from "./jump.js";
import { jumpGate } from "../src/map.js";
import { createEggs } from "./eggs.js";
import { eggGate } from "../src/map.js";
import { createFloor } from "./floor.js";
import { floorGate } from "../src/map.js";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import {
  existsSync,
  readFileSync,
  mkdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, extname, sep } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import {
  groundHeight,
  plots,
  craters,
  installMap,
  hub,
  portals,
} from "../src/map.js";
import { createMatch } from "./match.js";
import { tools } from "../src/arena.js";
import { createFootball } from "./football.js";
import { field, footballGate } from "../src/map.js";
import { equipment, defaultClips } from "../src/equipment.js";
import { limit, chunk, visible, inArena, maxRadius } from "../src/map.js";
import { parts } from "../src/model.js";

const root = fileURLToPath(new URL("../", import.meta.url)),
  dist = resolve(root, "dist");
const dir = resolve(root, process.env.WORLD_DIR || "server/world"),
  file = resolve(dir, "map.json");
mkdirSync(resolve(dir, "assets"), { recursive: true });
if (!existsSync(resolve(dist, "index.html")))
  execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build"], {
    cwd: root,
    stdio: "inherit",
  });
const port = Number(process.env.PORT || 4174),
  adminPort = Number(process.env.ADMIN_PORT || 4175);
const peers = new Map(),
  reservations = new Map();
function cancel(ws) {
  const o = reservations.get(ws);
  if (!o) return;
  clearTimeout(o.timer);
  reservations.delete(ws);
  broadcast({ type: "cancel", id: o.object.id });
}
function readWorld() {
  const { house, ...map } = JSON.parse(readFileSync(file, "utf8"));
  for (const plot of map.plots) if ([-16, -28].includes(plot.z)) plot.z = -43;
  map.houses ??= house ? [house] : [];
  return map;
}
function publishHouse(owner, house) {
  const houses = world.houses.filter(
    (h) => h.owner !== owner && h.plot !== house?.plot,
  );
  if (house) houses.push(house);
  commit({ ...world, houses });
  broadcast({ type: "house", houses });
}
let world = existsSync(file)
  ? readWorld()
  : { version: 1, plots, craters, objects: [], houses: [] };
function commit(next) {
  writeFileSync(file + ".tmp", JSON.stringify(next), { flush: true });
  renameSync(file + ".tmp", file);
  world = next;
}
world.hall ??= hall;
commit(world);
installMap(world);
const assetPath = (id) => resolve(dir, "assets", id + ".json");
const send = (ws, data) => {
  if (ws.readyState === 1) ws.send(JSON.stringify(data));
};
function broadcast(data, filter = () => true) {
  const body = JSON.stringify(data);
  for (const [ws, p] of peers)
    if (ws.readyState === 1 && filter(p)) ws.send(body);
}
const nature = createResources(resolve(dir, "resources.json"), peers, send);
setInterval(() => nature.tick(), 500).unref();
const room = pokerRoom(peers, send, () => world.hall || hall);
let lastTables = "";
setInterval(() => {
  room.tick();
  const tables = room.publicView(),
    signature = JSON.stringify(tables);
  if (lastTables !== signature) {
    lastTables = signature;
    broadcast({ type: "tables", tables }, (p) => !p.mode);
  }
}, 200).unref();
const online = () => [...peers.values()].filter((p) => !p.admin);
const color = (c) => typeof c === "string" && /^#[a-f0-9]{6}$/i.test(c);
function check(ok, msg = "Неверные данные") {
  if (!ok) throw Error(msg);
}
function validate(cells, size) {
  check(cells && typeof cells === "object" && !Array.isArray(cells));
  for (const [k, c] of Object.entries(cells)) {
    const pos = k.split(",").map(Number);
    check(
      pos.length === 3 &&
        pos.join(",") === k &&
        pos.every((v, i) => Number.isInteger(v) && v >= 0 && v < size[i]) &&
        color(c),
    );
  }
}
function storeAsset(data) {
  const body = JSON.stringify(data),
    id = createHash("sha256").update(body).digest("hex");
  const path = assetPath(id);
  if (!existsSync(path)) {
    writeFileSync(path + ".tmp", body);
    renameSync(path + ".tmp", path);
  }
  return id;
}
const models = Object.fromEntries(
  tools.map((t) => [
    t.id,
    storeAsset({ cells: equipment(t.id), clips: defaultClips(t.id) }),
  ]),
);
const loadouts = new Map();
const match = createMatch(peers, send, models, loadouts);
const football = createFootball(peers, send);
const floor = createFloor(peers, send);
const eggs = createEggs(peers, send);
const jump = createJump(peers, send);
const race = createRace(peers, send);
function animatedAsset(m) {
  validate(m.cells, [20, 20, 20]);
  check(Object.keys(m.cells).length > 0);
  check(m.clips && typeof m.clips === "object" && !Array.isArray(m.clips));
  for (const [event, c] of Object.entries(m.clips)) {
    check(
      ["use", "reloadTool", "reloadDone"].includes(event) &&
        Number.isFinite(c.duration) &&
        c.duration >= 60 &&
        c.duration <= 10000,
    );
    check(
      Array.isArray(c.curve) &&
        c.curve.length === 4 &&
        c.curve.every((v) => Number.isFinite(v) && v >= 0 && v <= 1),
    );
    check(
      Array.isArray(c.frames) &&
        c.frames.length >= 2 &&
        c.frames.length <= 600 &&
        c.frames.every(
          (f, i) =>
            Array.isArray(f) &&
            f.length === 7 &&
            f.every((v) => Number.isFinite(v) && Math.abs(v) <= 720) &&
            f[0] >= 0 &&
            f[0] <= 1 &&
            (!i || f[0] >= c.frames[i - 1][0]),
        ),
    );
    check(
      Object.keys(c).every((k) =>
        [
          "frames",
          "curve",
          "duration",
          "flash",
          "hide",
          "start",
          "end",
        ].includes(k),
      ),
    );
    check(c.flash === undefined || typeof c.flash === "boolean");
    check(c.hide === undefined || c.hide === "" || color(c.hide));
    if (c.hide || c.start !== undefined || c.end !== undefined)
      check(
        Number.isFinite(c.start) &&
          Number.isFinite(c.end) &&
          c.start >= 0 &&
          c.end <= 1 &&
          c.start <= c.end,
      );
    check(c.frames[0][0] === 0 && c.frames.at(-1)[0] === 1);
  }
  return storeAsset({ cells: m.cells, clips: m.clips });
}
function equip(ws, p, m) {
  check(p.mode === "battle" && p.team && tools.some((t) => t.id === m.tool));
  const asset = m.cells ? animatedAsset(m) : models[m.tool];
  loadouts.set(p.id, { ...loadouts.get(p.id), [m.tool]: asset });
  p.weapon = asset;
  p.tool = m.tool;
  send(ws, { type: "equipped", asset, tool: m.tool });
}
const buckets = new Map();
function indexObject(o) {
  const key = chunk(o.x) + "," + chunk(o.z);
  if (!buckets.has(key)) buckets.set(key, []);
  buckets.get(key).push(o);
}
function rebuildIndex() {
  buckets.clear();
  world.objects.forEach(indexObject);
}
rebuildIndex();
function view(ws, p, force = false) {
  const cx = chunk(p.x),
    cz = chunk(p.z);
  if (!force && p.cx === cx && p.cz === cz) return;
  const previous = { cx: p.cx, cz: p.cz, radius: p.radius };
  Object.assign(p, { cx, cz });
  const objects = [];
  if (!p.team && !p.watch)
    for (const group of buckets.values()) {
      if (visible(p, group[0]) && (force || !visible(previous, group[0])))
        objects.push(...group);
    }
  nature.sync(ws, p);
  send(ws, {
    type: "chunks",
    cx,
    cz,
    radius: p.radius,
    reset: force || previous.cx === undefined,
    objects,
    pending: [...reservations.values()]
      .map((r) => r.object)
      .filter((o) => visible(p, o)),
  });
}
function publishObject(type, object) {
  if (type === "object") indexObject(object);
  broadcast({ type, object }, (p) => !p.watch && !p.team && visible(p, object));
}
const bots = Array.from({ length: 6 }, (_, i) => ({
  id: "bot" + i,
  nick: "Ровер " + (i + 1),
  x: Math.cos(i) * 8,
  z: Math.sin(i) * 8,
  y: 0,
  yaw: i,
  bot: true,
}));
function spawn(ws, p, m) {
  check(Number.isFinite(m.x) && Number.isFinite(m.z));
  check(
    !p.team &&
      !p.watch &&
      !inArena(m.x, m.z) &&
      !footballGate(m.x, m.z) &&
      !floorGate(m.x, m.z) &&
      !eggGate(m.x, m.z) &&
      !jumpGate(m.x, m.z) &&
      !raceGate(m.x, m.z),
    "Зона арены",
  );
  const x = Math.round(m.x),
    z = Math.round(m.z);
  check(Math.max(Math.abs(x), Math.abs(z)) <= limit, "Край карты");
  check(
    Math.hypot(x, z) > hub + 0.5,
    "В хабе строительство закрыто. Выйдите за купол.",
  );
  check(
    !plots.some((q) => Math.abs(q.x - x) <= 5 && Math.abs(q.z - z) <= 5),
    "Здесь участок дома",
  );
  check(p.admin || Math.hypot(p.x - x, p.z - z) <= 6, "Слишком далеко");
  check(
    ![...reservations.values()].some(
      (r) => r.object.x === x && r.object.z === z,
    ),
    "Место занято загрузкой",
  );
  const level = (buckets.get(chunk(x) + "," + chunk(z)) || []).filter(
    (o) => o.x === x && o.z === z,
  ).length;
  check(level < 32, "Достигнут предел высоты");
  const object = {
    id: randomUUID(),
    x,
    z,
    y: groundHeight(x, z) + 0.5 + level,
  };
  if (p.admin) {
    check(color(m.color));
    object.color = m.color;
  } else {
    check(!reservations.has(ws), "Дождитесь загрузки");
    reservations.set(ws, {
      object,
      timer: setTimeout(() => cancel(ws), 15000),
    });
    publishObject("pending", object);
    send(ws, { type: "upload", id: object.id });
    return;
  }
  commit({ ...world, objects: [...world.objects, object] });
  publishObject("object", object);
}
function handle(ws, p, m) {
  if (m.type === "poker") {
    room.command(ws, p, m);
    if (p.poker) nature.cancel(p);
    return;
  }
  if (
    p.poker &&
    [
      "move",
      "enter",
      "emote",
      "harvest",
      "spawn",
      "hand",
      "house",
      "climb",
      "trade",
    ].includes(m.type)
  )
    return;
  if (m.type === "hall") {
    const { x, z } = m;
    check(
      p.admin &&
        Number.isInteger(x) &&
        Number.isInteger(z) &&
        Math.hypot(Math.abs(x) + 8.5, Math.abs(z) + 4.6) < hub - 1,
      "Выберите место внутри купола",
    );
    check(
      ![...peers.values()].some((q) => q.poker),
      "Дождитесь выхода игроков",
    );
    const center = { x, z };
    check(
      [shop, { x: 0, z: 0 }, ...portals.map(([x, z]) => ({ x, z }))].every(
        (o) => Math.abs(x - o.x) > 11 || Math.abs(z - o.z) > 7,
      ),
      "Рядом вход, магазин или портал",
    );
    check(
      [...peers.values()].every(
        (o) => o.admin || o.mode || walkable(o.x, o.z, center),
      ),
      "Место занято игроком",
    );
    commit({ ...world, hall: center });
    broadcast({ type: "hall", center });
    return;
  }
  if (m.type === "trade") {
    check(
      !p.admin && !p.gate && !p.mode && nearby(p) === "shop",
      "Подойдите к прилавку",
    );
    check(
      Object.hasOwn(prices, m.item) &&
        Number.isInteger(m.count) &&
        m.count > 0 &&
        m.count <= 999,
      "Неверный обмен",
    );
    send(ws, {
      type: "trade",
      item: m.item,
      count: m.count,
      coins: m.count * prices[m.item],
    });
    return;
  }
  switch (m.type) {
    case "zone":
    case "hand":
    case "harvest":
    case "wear":
      nature.command(ws, p, m);
      break;
    case "climb": {
      const pit = pitAt(p.x, p.z);
      if (!p.mode && !p.admin && pit && p.y < pit.base - 0.25) {
        const x = pit.x + pit.radius + 1,
          z = pit.z;
        send(ws, {
          type: "teleport",
          position: [x, groundHeight(x, z), z],
          yaw: Math.PI / 2,
        });
      }
      break;
    }
    case "emote":
      playEmote(p, m.name, performance.now());
      break;
    case "grab":
      if (p.mode === "race") race.grab(p);
      else eggs.interact(p);
      break;
    case "steer":
      if (p.mode === "race") race.steer(p, m);
      else if (p.mode === "jump") jump.steer(p, m);
      else if (p.mode === "eggs") eggs.steer(p, m);
      else floor.steer(p, m);
      break;
    case "equip":
      equip(ws, p, m);
      break;
    case "enter":
    case "exit":
    case "team":
    case "use":
    case "reloadTool":
      if (m.type === "enter") nature.cancel(p);
      if (m.type === "exit") {
        eggs.leave(p);
        floor.leave(p);
        jump.leave(p);
        race.leave(p);
      }
      if (
        m.type === "enter" &&
        (p.admin ? m.mode === "race" : raceGate(p.x, p.z))
      )
        race.enter(ws, p);
      else if (
        m.type === "enter" &&
        (p.admin ? m.mode === "jump" : jumpGate(p.x, p.z))
      )
        jump.enter(ws, p);
      else if (
        (m.type === "enter" &&
          (p.admin ? m.mode === "eggs" : eggGate(p.x, p.z))) ||
        (m.type === "team" && p.gate === "eggs")
      )
        eggs.command(ws, p, m);
      else if (
        m.type === "enter" &&
        (p.admin ? m.mode === "floor" : floorGate(p.x, p.z))
      )
        floor.enter(ws, p);
      else if (
        (m.type === "enter" &&
          (p.admin ? m.mode === "football" : footballGate(p.x, p.z))) ||
        (m.type === "team" && p.gate === "football")
      )
        football.command(ws, p, m);
      else match.command(ws, p, m);
      if (m.type === "exit") {
        loadouts.delete(p.id);
        football.roster.fill();
        match.roster.fill();
      }
      if (["team", "exit", "enter"].includes(m.type)) view(ws, p, true);
      break;
    case "view":
      check(
        p.admin &&
          Number.isFinite(m.x) &&
          Number.isFinite(m.z) &&
          Number.isInteger(m.radius),
      );
      p.x = Math.min(limit, Math.max(-limit, m.x));
      p.z = Math.min(limit, Math.max(-limit, m.z));
      p.radius = Math.max(1, Math.min(maxRadius, m.radius));
      view(ws, p, true);
      break;
    case "move":
      if (
        p.mode === "floor" ||
        p.mode === "eggs" ||
        p.mode === "jump" ||
        p.mode === "race"
      )
        break;
      check(
        !p.admin &&
          [m.x, m.y, m.z, m.yaw].every(Number.isFinite) &&
          Math.max(Math.abs(m.x), Math.abs(m.z)) <= limit &&
          Math.abs(m.y) < 50,
      );
      if (
        p.mode === "football"
          ? Math.abs(m.x - field) > 16 ||
            Math.abs(m.z) > 10 ||
            m.y < 0 ||
            m.y > 2
          : !match.move(p, m)
      )
        break;
      Object.assign(p, { x: m.x, y: m.y, z: m.z, yaw: m.yaw });
      view(ws, p);
      break;
    case "skin":
      check(!p.admin);
      if (m.model) {
        for (const [id, , size] of parts) validate(m.model[id] || {}, size);
        check(
          Object.keys(m.model).every((id) => parts.some((a) => a[0] === id)),
        );
        p.asset = storeAsset(m.model);
      } else p.asset = null;
      break;
    case "asset":
      check(typeof m.id === "string" && /^[a-f0-9]{64}$/.test(m.id));
      if (!existsSync(assetPath(m.id))) {
        send(ws, { type: "missing", id: m.id });
        break;
      }
      send(ws, {
        type: "asset",
        id: m.id,
        data: JSON.parse(readFileSync(assetPath(m.id), "utf8")),
      });
      break;
    case "spawn":
      spawn(ws, p, m);
      break;
    case "activate": {
      check(!p.mode && !p.admin);
      const o = world.objects.find((q) => q.asset && q.id === m.id);
      if (
        !o ||
        Math.hypot(o.x - p.x, o.z - p.z, o.y - p.y) > 7 ||
        Date.now() < p.nextActivation
      )
        break;
      p.nextActivation = Date.now() + 150;
      broadcast(
        { type: "action", id: o.id, asset: o.asset, event: "use" },
        (q) => !q.mode && visible(q, o),
      );
      break;
    }
    case "upload": {
      const reservation = reservations.get(ws);
      check(reservation && reservation.object.id === m.id);
      try {
        validate(m.cells, [20, 20, 20]);
        check(Object.keys(m.cells).length);
        const object = {
          ...reservation.object,
          asset: m.clips ? animatedAsset(m) : storeAsset(m.cells),
        };
        commit({ ...world, objects: [...world.objects, object] });
        clearTimeout(reservation.timer);
        reservations.delete(ws);
        publishObject("object", object);
      } catch (e) {
        cancel(ws);
        throw e;
      }
      break;
    }
    case "house": {
      const q = plots.find((a) => a.id === m.plot);
      check(
        !p.admin && q && Math.hypot(p.x - q.x, p.z - q.z - 5.52) < 3.6,
        "Подойдите к табличке",
      );
      validate(m.cells, [50, 50, 50]);
      check(Object.keys(m.cells).length);
      const occupant = world.houses.find((h) => h.plot === q.id);
      check(
        !occupant ||
          occupant.owner === p.id ||
          !online().some((player) => player.id === occupant.owner),
        "Участок занят другим игроком",
      );
      const house = { owner: p.id, plot: q.id, asset: storeAsset(m.cells) };
      publishHouse(p.id, house);
      break;
    }
    case "updateHouse": {
      const active = world.houses.find((h) => h.owner === p.id);
      check(active);
      validate(m.cells, [50, 50, 50]);
      const house = Object.keys(m.cells).length
        ? { ...active, asset: storeAsset(m.cells) }
        : null;
      publishHouse(p.id, house);
      break;
    }
    default:
      check(p.admin, "Только для администратора");
      if (m.type === "kick") {
        for (const [client, user] of peers)
          if (!user.admin && user.id === m.id) client.close(4003, "kick");
      } else if (m.type === "reload") {
        for (const key of reservations.keys()) cancel(key);
        world = readWorld();
        rebuildIndex();
        installMap(world);
        for (const [client, user] of peers) {
          send(client, { type: "world", world: { ...world, objects: [] } });
          view(client, user, true);
        }
      } else if (m.type === "message") {
        check(typeof m.text === "string" && m.text.trim());
        broadcast({
          type: "message",
          text: m.text.slice(0, 500),
          icon: Object.hasOwn(announcements, m.icon) ? m.icon : "info",
        });
      } else if (m.type === "file") {
        check(
          typeof m.name === "string" &&
            typeof m.data === "string" &&
            m.data.length <= 6990508 &&
            /^[A-Za-z0-9+/]*={0,2}$/.test(m.data),
        );
        broadcast(
          { type: "file", name: m.name.slice(0, 140), data: m.data },
          (a) => !a.admin,
        );
        send(ws, { type: "message", text: "Файл отправлен" });
      } else check(false);
  }
}
const chat = createChat(resolve(dir, "chat.json"));
function listen(admin) {
  const server = createServer((req, res) => {
    const path = req.url.split("?")[0];
    if (!admin && path === "/api/chat") return chat(req, res);
    if (path === "/api/info") {
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
      });
      return res.end(
        JSON.stringify({
          name: process.env.SERVER_NAME || "Луна · 01",
          players: online().length,
          version: 4,
        }),
      );
    }
    const name = resolve(dist, "." + (path === "/" ? "/index.html" : path));
    if (!name.startsWith(dist + sep)) {
      res.writeHead(403);
      return res.end();
    }
    try {
      let body = readFileSync(name);
      if (admin && extname(name) === ".html")
        body = body
          .toString()
          .replace("<head>", '<head><meta name="spectator" content="true">');
      res.setHeader(
        "Content-Type",
        {
          ".html": "text/html; charset=utf-8",
          ".js": "text/javascript",
          ".css": "text/css",
        }[extname(name)] || "application/octet-stream",
      );
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  const sockets = new WebSocketServer({
    server,
    path: "/world",
    maxPayload: admin ? 8 * 1024 * 1024 : 4 * 1024 * 1024,
    verifyClient: ({ origin, req }) =>
      !admin ||
      (["127.0.0.1:" + adminPort, "localhost:" + adminPort].includes(
        req.headers.host,
      ) &&
        origin === "http://" + req.headers.host),
  });
  sockets.on("connection", (ws) => {
    const timeout = setTimeout(() => {
      if (!peers.has(ws)) ws.close();
    }, 10000);
    ws.on("error", () => ws.terminate());
    ws.on("close", () => {
      clearTimeout(timeout);
      if (peers.has(ws)) {
        room.leave(ws, peers.get(ws));
        nature.cancel(peers.get(ws));
        loadouts.delete(peers.get(ws).id);
        eggs.leave(peers.get(ws));
        floor.leave(peers.get(ws));
        jump.leave(peers.get(ws));
        race.leave(peers.get(ws));
        match.leave(peers.get(ws));
      }
      peers.delete(ws);
      cancel(ws);
    });
    ws.on("message", (raw) => {
      try {
        const m = JSON.parse(raw);
        if (!peers.has(ws)) {
          check(
            m.type === "join" && typeof m.nick === "string" && m.nick.trim(),
          );
          const p = {
            id: randomUUID(),
            nick: m.nick.trim().slice(0, 24),
            admin,
            radius: 14,
            x: 0,
            y: 0.12,
            z: 0,
            yaw: 0,
          };
          peers.set(ws, p);
          send(ws, {
            type: "welcome",
            serverName: process.env.SERVER_NAME || "Луна · 01",
            id: p.id,
            world: { ...world, objects: [] },
          });
          view(ws, p, true);
          send(ws, { type: "tables", tables: room.publicView() });
          return;
        }
        handle(ws, peers.get(ws), m);
      } catch (e) {
        send(ws, {
          type: "error",
          text: e.code ? "Ошибка сохранения мира" : e.message.slice(0, 160),
        });
      }
    });
  });
  server.listen(
    admin ? adminPort : port,
    admin ? "127.0.0.1" : process.env.HOST || "0.0.0.0",
    () =>
      console.log(
        (admin ? "Admin" : "Game") +
          " http://127.0.0.1:" +
          (admin ? adminPort : port),
      ),
  );
}
listen(false);
listen(true);
setInterval(() => {
  for (const b of bots) {
    if (Math.random() < 0.025) b.yaw += (Math.random() - 0.5) * 4;
    if (Math.hypot(b.x, b.z) > 76) b.yaw = Math.atan2(-b.x, -b.z);
    if (
      !walkable(
        b.x + Math.sin(b.yaw) * 0.16,
        b.z + Math.cos(b.yaw) * 0.16,
        world.hall,
      )
    ) {
      b.yaw += Math.PI * 0.73;
      continue;
    }
    b.x += Math.sin(b.yaw) * 0.16;
    b.z += Math.cos(b.yaw) * 0.16;
    b.y = groundHeight(b.x, b.z);
  }
  match.tick();
  football.tick();
  floor.tick();
  eggs.tick();
  jump.tick();
  race.tick();
  const players = online();
  const frameTime = performance.now();
  for (const p of players) updateEmote(p, frameTime);
  for (const [ws, p] of peers) {
    const roster =
      p.mode === "race"
        ? race.roster
        : p.mode === "jump"
          ? jump.roster
          : p.mode === "eggs"
            ? eggs.roster
            : p.mode === "floor"
              ? floor.roster
              : p.mode === "football"
                ? football.roster
                : p.mode === "battle"
                  ? match.roster
                  : null;
    send(ws, {
      type: "players",
      race: p.mode === "race" ? race.status() : undefined,
      jump: p.mode === "jump" ? jump.status() : undefined,
      eggMatch: p.mode === "eggs" ? eggs.status() : undefined,
      floor: p.mode === "floor" ? floor.status() : undefined,
      ball: p.mode === "football" ? football.ball : undefined,
      players: roster
        ? roster.entries().map(([, q]) => q)
        : [...players, ...bots].filter((q) => !q.team && visible(p, q)),
      users: p.admin
        ? players.map(({ nick, id }) => ({ nick, id }))
        : undefined,
    });
  }
}, 67);
let cpu = process.cpuUsage(),
  last = performance.now(),
  loop = performance.eventLoopUtilization();
setInterval(() => {
  const now = performance.now(),
    usage = process.cpuUsage(cpu),
    busy = performance.eventLoopUtilization(loop);
  broadcast(
    {
      type: "stats",
      cpu: Math.round((usage.user + usage.system) / (now - last) / 10),
      memory: Math.round(process.memoryUsage().rss / 1048576),
      load: Math.round(busy.utilization * 100),
      uptime: Math.floor(process.uptime()),
    },
    (p) => p.admin,
  );
  cpu = process.cpuUsage();
  last = now;
  loop = performance.eventLoopUtilization();
}, 1000);
