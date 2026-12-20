import { playSound, clearAudio } from "./audio";
import { createSoundRouter } from "./soundEvents";
import { installBeds } from "./map";
import { layout, resources, gear } from "./resources";
import i18next from "i18next";
import { create } from "zustand";
import { installMap, plots, visible as inView } from "./map";
export const admin = !!document.querySelector("meta[name=spectator]");
export const servers = (
  import.meta.env.VITE_SERVERS ||
  (location.port === "5173" || location.port === "4173"
    ? "http://" + location.hostname + ":4174"
    : location.origin)
)
  .split(",")
  .map((s) => s.trim().replace(/\/$/, ""));
export const useNet = create(() => ({
  id: null,
  arena: null,
  gate: null,
  teleport: null,
  users: [],
  zones: [],
  clockOffset: 0,
  bag: readLocal("tg.bag.v1", {}),
  inventoryOpen: false,
  activeSlot: -1,
  view: { cx: 0, cz: 0, radius: 14 },
  pending: [],
  effects: [],
  actions: {},
  equipped: {},
  ball: null,
  world: { objects: [], houses: [] },
  players: [],
  assets: {},
  stats: {},
  notices: [],
  file: null,
  loading: 0,
  status: "",
  revision: 0,
}));
const update = useNet.setState;
let socket,
  sequence = 0,
  upload;
export function spawnItem(item, x, z) {
  if (upload) return notify("Дождитесь загрузки");
  upload = { cells: item.cells, clips: item.clips };
  send("spawn", { x, z });
}
export function notify(text, icon = "info", duration = 4200) {
  if (!text) return;
  const id = ++sequence;
  update((s) => ({ notices: [...s.notices.slice(-2), { id, text, icon }] }));
  setTimeout(
    () => update((s) => ({ notices: s.notices.filter((n) => n.id !== id) })),
    duration,
  );
}
export function send(type, data = {}) {
  if (socket?.readyState === 1) socket.send(JSON.stringify({ ...data, type }));
}
const prefix = "tg.remote.",
  waiting = new Set(),
  evicted = new Set();
function oldest() {
  let key = null,
    time = Infinity;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k.startsWith(prefix)) continue;
    const stamp = Number(localStorage.getItem(k).split("|", 1)[0]);
    if (stamp < time) {
      key = k;
      time = stamp;
    }
  }
  return key;
}
function drop(key) {
  const id = key.slice(prefix.length),
    assets = { ...useNet.getState().assets };
  evicted.add(id);
  delete assets[id];
  update({ assets });
}
window.addEventListener("storage", (e) => {
  if (e.key === "tg.bag.v1") useNet.setState({ bag: readLocal(e.key, {}) });
  if (e.key?.startsWith(prefix) && !e.newValue) drop(e.key);
});
export function writeLocal(key, value) {
  while (true) {
    try {
      localStorage.setItem(key, value);
      return;
    } catch (e) {
      const k = oldest();
      if (!k || e.name !== "QuotaExceededError") throw e;
      localStorage.removeItem(k);
      drop(k);
    }
  }
}
export function requestAsset(id, manual = false) {
  if (
    !id ||
    waiting.has(id) ||
    useNet.getState().assets[id] ||
    (!manual && evicted.has(id))
  )
    return;
  evicted.delete(id);
  try {
    const raw = localStorage.getItem(prefix + id);
    if (raw) {
      update((s) => ({
        assets: {
          ...s.assets,
          [id]: JSON.parse(raw.slice(raw.indexOf("|") + 1)),
        },
      }));
      return;
    }
  } catch {}
  waiting.add(id);
  send("asset", { id });
}
export function readLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export const progressKey = "tg.progress.v1";
// Initial sync only. Later chunks stream in without interrupting play.
let sceneStarted = 0;
export function finishFrame() {
  const { loading } = useNet.getState();
  if (
    loading === 4 &&
    (!waiting.size || performance.now() - sceneStarted > 8000)
  )
    update({ loading: 5 });
  else if (loading === 5) update({ loading: 6 });
}
export function connect(url, nick) {
  const soundEvent = createSoundRouter(playSound);
  function record(m) {
    if (admin) return;
    try {
      const all = readLocal(progressKey, {});
      const server = (all[url] ??= { visits: 0, modes: {} });
      server.last = Date.now();
      if (m.type === "welcome") {
        server.name = m.serverName || url;
        server.visits++;
        writeLocal("tg.nick", JSON.stringify(nick));
      } else {
        const row = (server.modes[m.mode] ??= {
          entries: 0,
          rounds: 0,
          wins: 0,
        });
        if (m.type === "arena") row.entries++;
        else {
          row.rounds++;
          if (m.win) row.wins++;
        }
      }
      writeLocal(progressKey, JSON.stringify(all));
    } catch {
      notify("Не удалось сохранить статистику");
    }
  }
  installBeds([]);
  update({
    zones: [],
    poker: null,
    tradeOpen: false,
    hubTarget: null,
    tables: [],
    inventoryOpen: false,
    activeSlot: -1,
    scan: 0,
    underground: false,
    harvestLabel: "",
  });
  socket?.close();
  upload = null;
  waiting.clear();
  evicted.clear();
  const ws = (socket = new WebSocket(url.replace(/^http/, "ws") + "/world"));
  update({
    loading: admin ? 0 : 1,
    status: "Подключение…",
    effects: [],
    actions: {},
    equipped: {},
    ball: null,
    assets: {},
    file: null,
    arena: null,
    gate: null,
    teleport: { position: [0, 0.12, 0], yaw: 0 },
  });
  ws.onopen = () => {
    if (ws !== socket) return;
    if (!admin) update({ loading: 2 });
    ws.send(JSON.stringify({ type: "join", nick }));
  };
  ws.onclose = (e) => {
    if (ws !== socket) return;
    clearAudio();
    update({
      id: null,
      loading: 0,
      players: [],
      status:
        e.code === 4003
          ? "Администратор отключил вас"
          : e.code === 1000
            ? ""
            : "Соединение прервано",
    });
  };
  ws.onmessage = (e) => {
    if (ws !== socket) return;
    const m = JSON.parse(e.data);
    if (!admin) soundEvent(useNet.getState(), m);
    switch (m.type) {
      case "hall":
        update((s) => ({ world: { ...s.world, hall: m.center } }));
        notify(i18next.t("Зал перемещён"), "poker");
        break;
      case "tables":
        update({ tables: m.tables });
        break;
      case "poker":
        update({ poker: m.game, inventoryOpen: false, tradeOpen: false });
        break;
      case "trade": {
        const bag = readLocal("tg.bag.v1", {});
        if (!(bag[m.item] >= m.count)) {
          notify(i18next.t("Недостаточно ингредиентов"), "error");
          break;
        }
        bag[m.item] -= m.count;
        bag.coin = (bag.coin || 0) + m.coins;
        try {
          writeLocal("tg.bag.v1", JSON.stringify(bag));
          update({ bag });
          playSound("world.trade");
          notify("+" + m.coins + " " + i18next.t("Юань"), "coin");
        } catch {
          notify("Нет места для инвентаря", "error");
        }
        break;
      }
      case "nature": {
        const beds = m.zones.filter(
          (z) => z.kind === "pit" || z.kind === "lake",
        );
        installBeds(beds);
        const previous = new Map(useNet.getState().zones.map((z) => [z.id, z]));
        const zones = m.zones.map((z) => {
          const signature = JSON.stringify(z),
            old = previous.get(z.id);
          return old?.signature === signature
            ? old
            : { ...z, signature, nodes: layout(z) };
        });
        update({ zones, clockOffset: m.now - Date.now() });
        break;
      }
      case "loot": {
        const bag = readLocal("tg.bag.v1", {});
        for (const k of m.items) bag[k] = (bag[k] || 0) + 1;
        update({ bag });
        try {
          writeLocal("tg.bag.v1", JSON.stringify(bag));
        } catch {
          notify("Нет места для инвентаря");
          break;
        }
        notify(
          m.items
            .map(
              (k) => "+1 " + i18next.t((resources[k] || gear[k.slice(5)])[0]),
            )
            .join(" · "),
          m.items[0],
        );
        break;
      }
      case "chunks": {
        const view = { cx: m.cx, cz: m.cz, radius: m.radius };
        update((s) => ({
          view,
          pending: m.pending,
          world: {
            ...s.world,
            objects: m.reset
              ? m.objects
              : [
                  ...s.world.objects.filter((o) => inView(view, o)),
                  ...m.objects,
                ],
          },
        }));
        const state = useNet.getState(),
          keep = new Set(
            [
              ...state.world.objects,
              ...state.players,
              ...state.players.map((p) => ({ asset: p.weapon })),
              ...state.world.houses.filter((h) =>
                plots.some((p) => p.id === h.plot && inView(view, p)),
              ),
            ].map((o) => o.asset),
          );
        for (const id of Object.values(state.equipped)) keep.add(id);
        for (const id of Object.values(state.arena?.models || state.gate || {}))
          keep.add(id);
        update({
          assets: Object.fromEntries(
            Object.entries(state.assets).filter(([id]) => keep.has(id)),
          ),
        });
        break;
      }
      case "roundResult":
        record(m);
        break;
      case "teams":
      case "arena":
        update({ inventoryOpen: false, underground: false, harvestLabel: "" });
        if (
          m.type === "arena" &&
          !m.watch &&
          useNet.getState().arena?.mode !== m.mode
        )
          record(m);
        for (const id of Object.values(m.models)) requestAsset(id, true);
        if (m.type === "teams")
          update({ gate: m.models, gateMode: m.mode || "battle" });
        else
          update({
            arena: m,
            race:
              m.mode === "race" ? { ...m, received: performance.now() } : null,
            jump:
              m.mode === "jump" ? { ...m, received: performance.now() } : null,
            eggMatch: m.match || null,
            floor: null,
            gate: null,
            players: [],
            ball: m.ball || null,
          });
        break;
      case "tiles":
        update((s) =>
          s.arena?.mode === "floor"
            ? { arena: { ...s.arena, tiles: m.tiles } }
            : {},
        );
        break;
      case "teleport":
        update({ teleport: m });
        break;
      case "exit":
        update({
          teleport: { position: [0, 0.12, 0], yaw: 0 },
          eggMatch: null,
          arena: null,
          jump: null,
          race: null,
          gate: null,
          players: [],
          ball: null,
          effects: [],
          actions: {},
          equipped: {},
        });
        break;
      case "equipped":
        requestAsset(m.asset);
        update((s) => ({ equipped: { ...s.equipped, [m.tool]: m.asset } }));
        break;
      case "action": {
        requestAsset(m.asset, true);
        const now = performance.now();
        update((s) => ({
          actions: {
            ...Object.fromEntries(
              Object.entries(s.actions).filter(([, a]) => now - a.time < 10000),
            ),
            [m.id]: { ...m, time: now, waiting: !s.assets[m.asset] },
          },
        }));
        break;
      }
      case "effect":
      case "shot":
        {
          const time = performance.now();
          update((s) => ({
            effects: [
              ...s.effects.filter((e) => time - e.time < 1400).slice(-47),
              {
                ...m,
                kind: m.type === "shot" ? "shot" : m.kind,
                time,
                key: ++sequence,
              },
            ],
          }));
        }
        break;
      case "blocks":
        update((s) => ({
          arena: { ...s.arena, edits: { ...s.arena.edits, ...m.delta } },
        }));
        break;
      case "score":
        update((s) => ({
          arena: { ...s.arena, score: m.score, carriers: m.carriers },
        }));
        break;
      case "welcome":
        record(m);
        if (!admin) update({ loading: 3 });
      // Both welcome and a world refresh install a new map.
      case "world":
        installMap(m.world);
        update((s) => ({
          world: m.world,
          pending: m.pending || [],
          id: m.id || s.id,
          status: "",
          revision: s.revision + 1,
        }));
        break;
      case "players":
        for (const p of m.players)
          if (p.emote) p.emote.started = performance.now() - p.emote.elapsed;
        for (const p of m.players) if (p.weapon) requestAsset(p.weapon);
        update({
          players: m.players,
          race: m.race ? { ...m.race, received: performance.now() } : null,
          jump: m.jump ? { ...m.jump, received: performance.now() } : null,
          eggMatch: m.eggMatch || null,
          floor: m.floor || null,
          users: m.users || [],
          ball: m.ball || null,
        });
        if (useNet.getState().loading === 3) {
          nearby([0, 0, 0]);
          sceneStarted = performance.now();
          update({ loading: 4 });
        }
        break;
      case "stats":
        update({ stats: m });
        break;
      case "pending":
        update((s) => ({ pending: [...s.pending, m.object] }));
        break;
      case "upload":
        if (upload) send("upload", { id: m.id, ...upload });
        upload = null;
        break;
      case "cancel":
        update((s) => ({ pending: s.pending.filter((o) => o.id !== m.id) }));
        break;
      case "missing":
        waiting.delete(m.id);
        evicted.add(m.id);
        break;
      case "object":
        update((s) => ({
          pending: s.pending.filter((o) => o.id !== m.object.id),
          world: { ...s.world, objects: [...s.world.objects, m.object] },
        }));
        break;
      case "house":
        update((s) => ({ world: { ...s.world, houses: m.houses } }));
        break;
      case "asset":
        waiting.delete(m.id);
        try {
          writeLocal(prefix + m.id, Date.now() + "|" + JSON.stringify(m.data));
        } catch {
          notify("Кэш заполнен. Модель доступна до выхода.");
        }
        update((s) => ({
          assets: { ...s.assets, [m.id]: m.data },
          actions: Object.fromEntries(
            Object.entries(s.actions).map(([id, a]) => [
              id,
              a.waiting && a.asset === m.id
                ? { ...a, waiting: false, time: performance.now() }
                : a,
            ]),
          ),
        }));
        break;
      case "error":
        upload = null;
        notify(i18next.t(m.text), "error");
        break;
      case "message":
        notify(m.text, m.icon || useNet.getState().arena?.mode || "info");
        break;
      case "file":
        update({ file: m });
        break;
    }
  };
}
export function leave() {
  socket?.close(1000);
}
export function nearby(position) {
  const { world, players, arena } = useNet.getState();
  const visible = (o) =>
    admin || Math.hypot(o.x - position[0], o.z - position[2]) < 145;
  if (!arena)
    for (const o of world.objects) if (visible(o)) requestAsset(o.asset);
  for (const p of players) if (arena || visible(p)) requestAsset(p.asset);
  for (const house of world.houses) {
    const plot = plots.find((p) => p.id === house.plot);
    if (!arena && plot && inView(useNet.getState().view, plot))
      requestAsset(house.asset);
  }
}
