import { emotes } from "../src/emotes.js";
import { groundHeight } from "../src/map.js";
const states = new WeakMap();
function available(p) {
  if (p.admin || p.bot || p.dead || p.watch || p.gate || p.mode === "battle")
    return false;
  if (!p.mode) return Math.abs(groundHeight(p.x, p.z) - p.y) < 0.015;
  if (p.mode === "football") return p.y < 0.015;
  return !p.vy && !p.crouch && !p.jump;
}
// Keep private timing data separate from the public player snapshot.
export function updateEmote(p, now) {
  let s = states.get(p);
  if (
    !s ||
    p.mode !== s.mode ||
    p.x !== s.x ||
    p.y !== s.y ||
    p.z !== s.z ||
    !available(p)
  ) {
    s = {
      mode: p.mode,
      x: p.x,
      y: p.y,
      z: p.z,
      stillSince: now,
      started: -Infinity,
    };
    states.set(p, s);
    delete p.emote;
  }
  if (p.emote) {
    const elapsed = Math.round(now - s.started);
    if (elapsed >= emotes[p.emote.name].duration) delete p.emote;
    else p.emote.elapsed = elapsed;
  }
  return s;
}
export function playEmote(p, name, now) {
  if (typeof name !== "string" || !Object.hasOwn(emotes, name)) return false;
  const state = updateEmote(p, now);
  if (
    !available(p) ||
    now - state.stillSince < 100 ||
    now - state.started < 300
  )
    return false;
  state.started = now;
  p.emote = { name, elapsed: 0 };
  return true;
}
