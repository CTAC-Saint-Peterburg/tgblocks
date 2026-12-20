import { bindings, sampleRate, renderSound, sounds } from "./sounds.js";

const key = "tg.volume.v1",
  defaults = 35;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
function readVolume() {
  try {
    const value = localStorage.getItem(key);
    if (value !== null && Number.isFinite(+value)) return clamp(+value, 0, 100);
  } catch {}
  return defaults;
}
let volume = readVolume(),
  ctx,
  master;
const buffers = new Map(),
  voices = new Set(),
  routes = new Map(Object.entries(bindings)),
  last = new Map();
const limits = {
  step: 225,
  impact: 215,
  kick: 180,
  damage: 160,
  shot: 86,
  win: 850,
  tap: 90,
  collect: 135,
  crack: 230,
};
const level = () => Math.pow(volume / 100, 1.35);
export function unlockAudio() {
  if (!volume || document.hidden) return;
  try {
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      ctx = new Context({ latencyHint: "interactive" });
      master = ctx.createGain();
      master.gain.value = level();
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended" || ctx.state === "interrupted")
      ctx.resume().catch(() => {});
  } catch {
    ctx = master = null;
  }
}
function quiet() {
  for (const voice of voices) voice.stop();
  voices.clear();
  last.clear();
}
function adjust(next) {
  volume = next;
  if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.012);
  if (!volume) quiet();
}
export function installAudio() {
  const events = ["pointerdown", "touchend", "keydown"];
  const visible = () => {
    if (document.hidden) quiet();
    else if (ctx) unlockAudio();
  };
  const sync = (e) => {
    if (e.key === key) adjust(readVolume());
  };
  for (const event of events) window.addEventListener(event, unlockAudio, true);
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("storage", sync);
  return () => {
    for (const event of events)
      window.removeEventListener(event, unlockAudio, true);
    document.removeEventListener("visibilitychange", visible);
    window.removeEventListener("storage", sync);
    quiet();
  };
}
export function bindSound(action, name) {
  if (!Object.hasOwn(sounds, name)) throw new Error("Unknown sound: " + name);
  const previous = routes.get(action);
  routes.set(action, name);
  return () => {
    if (previous) routes.set(action, previous);
    else routes.delete(action);
  };
}
export function playSound(
  action,
  { gain = 1, rate = 1, delay = 0, remote = false } = {},
) {
  const name = routes.get(action);
  if (![gain, rate, delay].every(Number.isFinite)) return;
  if (
    !name ||
    !ctx ||
    ctx.state !== "running" ||
    !volume ||
    document.hidden ||
    gain <= 0
  )
    return;
  const group = remote ? "remote:" + name : name;
  const time = ctx.currentTime;
  const gap = remote ? Math.max(180, limits[name] || 0) : limits[name] || 70;
  if (
    time - (last.get(group) ?? -1) < gap / 1000 ||
    voices.size >= (remote ? 4 : 9)
  )
    return;
  last.set(group, time);
  if (!buffers.has(name)) {
    const data = renderSound(name),
      buffer = ctx.createBuffer(1, data.length, sampleRate);
    buffer.copyToChannel(data, 0);
    buffers.set(name, buffer);
  }
  const source = ctx.createBufferSource(),
    mix = ctx.createGain();
  mix.gain.value = clamp(gain, 0, 1);
  source.buffer = buffers.get(name);
  source.playbackRate.value = clamp(rate, 0.55, 1.75);
  source.connect(mix).connect(master);
  voices.add(source);
  source.onended = () => {
    voices.delete(source);
    source.disconnect();
    mix.disconnect();
  };
  source.start(time + clamp(delay, 0, 1500) / 1000);
}
export function setVolume(value) {
  if (!Number.isFinite(value)) return;
  adjust(clamp(Math.round(value), 0, 100));
  try {
    localStorage.setItem(key, String(volume));
  } catch {}
  unlockAudio();
}
export const getVolume = () => volume;
export function clearAudio() {
  quiet();
}
