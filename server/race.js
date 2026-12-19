import { createSurvival } from "./survival.js";
import { movePlayer } from "./roster.js";
import {
  startZ,
  finish,
  steps,
  height,
  halfWidth,
  summit,
  crownHeight,
  lanes,
  ballAt,
  hammers,
  hammerAt,
} from "../src/race.js";
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
export function createRace(peers, send) {
  let elapsed = 0,
    offset = 0;
  const time = () => elapsed + offset;
  function spawn(p) {
    Object.assign(p, {
      x: (p.slotIndex - 2.5) * 2.65,
      y: 0,
      z: startZ,
      yaw: Math.PI,
      vy: 0,
      dx: 0,
      dz: 0,
      dead: 0,
      jump: false,
      reach: 0,
      knockX: 0,
      knockZ: 0,
      hitUntil: 0,
    });
  }
  function drive(p, tick) {
    const s = startZ - p.z;
    let target =
      s < 45
        ? (((p.slotIndex + Math.floor(offset / 7)) % 6) - 2.5) * 2.65
        : s < 59
          ? p.slotIndex % 2
            ? 4
            : -4
          : 0;
    for (let i = 0; i < lanes.length; i++) {
      const b = ballAt(i, time());
      if (b.s > s && b.s - s < 6 && Math.abs(b.x - p.x) < 1.9)
        target = clamp(b.x + (p.x < b.x ? -2.3 : 2.3), -9, 9);
    }
    const dx = clamp((target - p.x) * 0.65, -1, 1);
    const dz = s < finish - 0.3 ? -1 : 0;
    const n = Math.max(1, Math.hypot(dx, dz));
    p.dx = dx / n;
    p.dz = dz / n;
    p.last = tick;
    if (steps.some((edge) => s < edge && edge - s < 1.38)) p.jump = true;
    if (
      hammers.some((_, i) => {
        const h = hammerAt(i, time() + 4);
        return Math.hypot(p.x - h.x, s + 1 - h.s) < 1.8;
      })
    )
      p.jump = true;
    if (
      s > finish - 1.6 &&
      Math.abs(p.x) < 1.45 &&
      crownHeight(time() + 7) < summit + 3.65
    ) {
      p.jump = true;
      p.reach = 12;
    }
  }
  function advance(p, tick, obstacles) {
    if (p.bot) drive(p, tick);
    const oldS = startZ - p.z,
      ground = height(oldS);
    if (p.jump && p.y <= ground + 0.01) p.vy = 7.6;
    p.jump = false;
    const oldZ = p.z;
    movePlayer(p, tick, p.bot ? 0.245 : 0.32);
    p.x += p.knockX;
    p.z += p.knockZ;
    p.knockX *= 0.78;
    p.knockZ *= 0.78;
    p.z = clamp(p.z, startZ - finish - 0.5, startZ + 1);
    p.vy -= 0.9;
    p.y += p.vy * 0.067;
    if (height(startZ - p.z) > ground + 0.4 && p.y < height(startZ - p.z))
      p.z = oldZ;
    const s = startZ - p.z,
      base = height(s),
      limit = halfWidth(s) - 0.4;
    for (const [x, at] of hammers) {
      const d = Math.abs(s - at);
      if (d < 0.88 && Math.abs(p.x - x) < Math.sqrt(0.88 ** 2 - d * d))
        p.x = x + (p.x < x ? -1 : 1) * Math.sqrt(0.88 ** 2 - d * d);
    }
    p.x = clamp(p.x, -limit, limit);
    if (p.y <= base) {
      p.y = base;
      p.vy = 0;
    }
    if (tick >= p.hitUntil) {
      for (const o of obstacles) {
        if (
          Math.hypot(p.x - o.x, s - o.s) > o.radius ||
          p.y - height(o.s) > o.top
        )
          continue;
        p.hitUntil = tick + 13;
        p.knockZ = 1.14;
        p.knockX = (p.x < o.x ? -1 : 1) * 0.52;
        p.vy = 3.2;
        p.reach = 0;
        break;
      }
    }
    if (p.reach > 0) {
      p.reach--;
      return (
        p.y > summit + 0.1 &&
        Math.hypot(p.x, s - finish) < 1.65 &&
        p.y + 2.25 >= crownHeight(time()) - 0.45
      );
    }
    return false;
  }
  function step(players, tick) {
    elapsed++;
    const obstacles = [
      ...lanes.map((_, i) => ({
        ...ballAt(i, time()),
        radius: 1.55,
        top: 2.3,
      })),
      ...hammers.map((_, i) => ({
        ...hammerAt(i, time()),
        radius: 1.28,
        top: 1.2,
      })),
    ];
    const winners = players.filter((p) => advance(p, tick, obstacles));
    if (winners.length) {
      const distance = (p) => Math.hypot(p.x, startZ - p.z - finish);
      winners.sort((a, b) => distance(a) - distance(b));
      return { winner: winners[0].nick, winnerId: winners[0].id };
    }
    if (elapsed >= 1343) return { winner: null };
  }
  const game = createSurvival(peers, send, {
    mode: "race",
    title: "Покорение вершины",
    spawn,
    step,
    restartOnFirst: true,
    resetWorld() {
      elapsed = 0;
      offset = Math.floor(Math.random() * 200);
    },
    extraStatus: () => ({
      time: time(),
      seconds: Math.ceil((1343 - elapsed) * 0.067),
    }),
  });
  function grab(p) {
    if (
      p.mode === "race" &&
      !p.admin &&
      game.status().phase === "run" &&
      startZ - p.z >= finish - 5
    )
      p.reach = 12;
  }
  return { ...game, grab };
}
