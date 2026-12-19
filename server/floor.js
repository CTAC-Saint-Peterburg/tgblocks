import { createSurvival } from "./survival.js";
import { movePlayer, approach } from "./roster.js";
import { tower } from "../src/map.js";
import { tile, location, levels, area, gap, size } from "../src/floor.js";

export function createFloor(peers, send) {
  const state = new Uint8Array(area * levels),
    expires = new Map();
  let dirty = false;
  function spawn(p) {
    const angle = (p.slotIndex * Math.PI) / 3;
    Object.assign(p, {
      x: tower + Math.round(4 * Math.sin(angle)) * size,
      z: Math.round(4 * Math.cos(angle)) * size,
      y: (levels - 1) * gap,
      yaw: angle + Math.PI,
      vy: 0,
      dead: 0,
      goal: null,
      dx: 0,
      dz: 0,
      jump: false,
    });
  }
  function sync(emit) {
    emit({ type: "tiles", tiles: Array.from(state) });
    dirty = false;
  }
  function botMove(p, on) {
    if (
      on &&
      (!p.goal ||
        Math.hypot(p.goal[0] - p.x, p.goal[2] - p.z) < 0.3 ||
        state[p.goal[3]])
    ) {
      const options = [];
      for (const d of [1, 2])
        for (const [a, b] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const id = tile(p.x + a * size * d, p.z + b * size * d, p.y / gap);
          if (state[id] === 0) options.push([...location(id), id, d]);
        }
      const pick =
        options.find((o) => o[4] === 1) && Math.random() < 0.86
          ? options.filter((o) => o[4] === 1)
          : options;
      p.goal = pick[Math.floor(Math.random() * pick.length)];
      if (p.goal?.[4] === 2) p.jump = true;
    }
    if (p.goal) approach(p, p.goal[0], p.goal[2], 0.32);
  }
  function advance(p, tickNo) {
    if (p.dead) return;
    const layer = p.y / gap,
      under = tile(p.x, p.z, layer);
    const on =
      Number.isInteger(layer) && under >= 0 && state[under] !== 2 && p.vy === 0;
    if (p.bot) botMove(p, on);
    else movePlayer(p, tickNo);
    if (p.jump && on) p.vy = 6.4;
    p.jump = false;
    const old = p.y;
    p.vy -= 0.9;
    p.y += p.vy * 0.067;
    const level = Math.floor(old / gap),
      id = tile(p.x, p.z, level);
    if (id >= 0 && p.y <= level * gap && state[id] !== 2) {
      p.vy = 0;
      p.y = level * gap;
      if (!state[id]) {
        state[id] = 1;
        expires.set(id, tickNo + 12);
        dirty = true;
      }
    }
    if (p.y < -3) {
      p.crossing = (old + 3) / (old - p.y);
      p.dead = 1;
    }
  }
  function step(contenders, tickNo, emit) {
    for (const [id, due] of expires)
      if (tickNo >= due) {
        expires.delete(id);
        state[id] = 2;
        dirty = true;
      }

    for (const p of contenders) advance(p, tickNo);
    if (dirty) sync(emit);
  }
  function resetWorld(emit) {
    state.fill(0);
    expires.clear();
    sync(emit);
  }
  return {
    ...createSurvival(peers, send, {
      mode: "floor",
      title: "Хрупкий пол",
      spawn,
      step,
      resetWorld,
      snapshot: () => ({ tiles: Array.from(state) }),
    }),
    state,
  };
}
