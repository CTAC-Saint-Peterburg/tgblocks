import { create } from "zustand";
import { installMap, plots } from "./map";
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
  pending: [],
  world: { objects: [], houses: [] },
  players: [],
  assets: {},
  stats: {},
  notice: "",
  file: null,
  status: "",
  revision: 0,
}));
const update = useNet.setState;
let socket, timer, upload;
export function spawnItem(cells, x, z) {
  if (upload) return notify("Дождитесь загрузки");
  upload = cells;
  send("spawn", { x, z });
}
export function notify(notice) {
  update({ notice });
  clearTimeout(timer);
  timer = setTimeout(() => update({ notice: "" }), 5000);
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
export function connect(url, nick) {
  socket?.close();
  upload = null;
  waiting.clear();
  evicted.clear();
  const ws = (socket = new WebSocket(url.replace(/^http/, "ws") + "/world"));
  update({ status: "Подключение…", assets: {}, file: null });
  ws.onopen = () => ws.send(JSON.stringify({ type: "join", nick }));
  ws.onclose = (e) => {
    if (ws !== socket) return;
    update({
      id: null,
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
    switch (m.type) {
      case "welcome":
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
        update({ players: m.players });
        break;
      case "stats":
        update({ stats: m });
        break;
      case "pending":
        update((s) => ({ pending: [...s.pending, m.object] }));
        break;
      case "upload":
        if (upload) send("upload", { id: m.id, cells: upload });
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
        update((s) => ({ assets: { ...s.assets, [m.id]: m.data } }));
        break;
      case "error":
        upload = null;
        notify(m.text);
        break;
      case "message":
        notify(m.text);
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
  const { world, players } = useNet.getState();
  const visible = (o) =>
    admin || Math.hypot(o.x - position[0], o.z - position[2]) < 30;
  for (const o of world.objects) if (visible(o)) requestAsset(o.asset);
  for (const p of players) if (visible(p)) requestAsset(p.asset);
  for (const house of world.houses) {
    const plot = plots.find((p) => p.id === house.plot);
    if (plot && visible(plot)) requestAsset(house.asset);
  }
}
