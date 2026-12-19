import { report } from "./results.js";
import { createRoster, approach, steerPlayer, movePlayer } from "./roster.js";
import { eggGate, bowl } from "../src/map.js";
import {
  sides,
  names,
  roundTicks,
  nests,
  nestAt,
  distance,
  closestEgg,
} from "../src/eggs.js";

export function createEggs(peers, send) {
  const eggs = [],
    origin = { x: bowl, z: 0 };
  let round = 0,
    phase,
    until,
    now = 0,
    winners = [];
  function spawn(p) {
    const { angle } = nests[p.team],
      a = angle + (p.slotIndex - 1) * 0.21;
    Object.assign(p, {
      x: bowl + 8 * Math.sin(a),
      z: 8 * Math.cos(a),
      y: 0,
      yaw: a + Math.PI,
      vy: 0,
      dx: 0,
      dz: 0,
      jump: false,
      dead: 0,
      nextGrab: 0,
    });
  }
  function held(p) {
    return eggs.find((e) => e.owner === p.id);
  }
  function drop(p) {
    if (p.mode !== "eggs") return;
    const e = held(p);
    if (e) Object.assign(e, { owner: null, x: p.x, z: p.z });
  }

  const roster = createRoster(peers, "eggs", 3, spawn, drop, sides);
  function score() {
    const points = { blue: 0, red: 0, yellow: 0 };
    for (const e of eggs) {
      const t = nestAt(e);
      if (!e.owner && t) points[t] += e.value;
    }
    return points;
  }
  const status = () => ({
    round,
    phase,
    seconds: Math.ceil((until - now) * 0.067),
    score: score(),
    winners,
    eggs,
  });
  function teleport(ws, p) {
    send(ws, {
      type: "teleport",
      position: [p.x, p.y, p.z],
      yaw: p.yaw - Math.PI,
    });
  }
  function reset() {
    round++;
    phase = "ready";
    until = now + 44;
    winners = [];
    eggs.length = 0;
    for (let i = 0; i < 21; i++) {
      const a = round * 0.31 + (i * 2 * Math.PI) / (i < 3 ? 3 : 18),
        r = i < 3 ? 1 : 3.3;
      eggs.push({
        id: i,
        x: bowl + Math.sin(a) * r,
        z: Math.cos(a) * r,
        owner: null,
        value: i < 3 ? 5 : 1,
      });
    }
    for (const [ws, p] of roster.entries()) {
      spawn(p);
      if (!p.bot) teleport(ws, p);
    }
  }
  reset();
  function command(ws, p, m) {
    if (p.mode) return;
    if (p.admin && m.type === "enter") {
      p.mode = "eggs";
      p.watch = true;
    } else if (!p.admin && eggGate(p.x, p.z)) {
      if (m.type === "enter") {
        p.gate = "eggs";
        send(ws, { type: "teams", mode: "eggs", models: {} });
        return;
      }
      if (m.type !== "team" || p.gate !== "eggs" || !sides.includes(m.team))
        return;
      roster.fill();
      if (!roster.join(p, m.team))
        return send(ws, { type: "error", text: "Команда заполнена" });
      if (!roster.bots.size) reset();
    } else return;
    send(ws, {
      type: "arena",
      mode: "eggs",
      models: {},
      team: p.team,
      match: status(),
    });
    if (!p.admin && roster.bots.size) teleport(ws, p);
  }
  function interact(p, target) {
    if (p.mode !== "eggs" || p.admin || phase !== "run" || p.nextGrab > now)
      return;
    const carried = held(p);
    if (carried) drop(p);
    else {
      const e = target || closestEgg(eggs, p);
      if (!e || e.owner || distance(e, p) > 1.85) return;
      e.owner = p.id;
    }
    p.nextGrab = now + 4;
  }
  function drive(bot, claims) {
    const home = nests[bot.team],
      carried = held(bot);
    if (carried) {
      const a = carried.id * 2.4,
        r = 1 + (carried.id % 4) * 0.52;
      const x = home.x + r * Math.sin(a),
        z = home.z + r * Math.cos(a);
      approach(bot, x, z, 0.275);
      if (Math.hypot(bot.x - x, bot.z - z) < 0.26) interact(bot);
      return;
    }
    let target,
      best = Infinity;
    for (const e of eggs) {
      if (e.owner || nestAt(e) === bot.team) continue;
      const cost =
        distance(bot, e) +
        (claims.has(e.id) ? 12 : 0) -
        (e.value === 5 ? 5 : 0);
      if (cost < best) {
        best = cost;
        target = e;
      }
    }
    if (!target) {
      approach(bot, home.x, home.z, 0.26);
      return;
    }
    claims.add(target.id);
    approach(bot, target.x, target.z, 0.3);
    if (distance(bot, target) < 0.84) interact(bot, target);
  }
  function steer(p, m) {
    if (p.mode === "eggs" && phase === "run") steerPlayer(p, m, now);
  }
  function tick() {
    now++;
    roster.fill();
    if (now >= until) {
      if (phase === "end") {
        reset();
        return;
      }
      if (phase === "ready") {
        phase = "run";
        until = now + roundTicks;
      } else {
        const points = score(),
          high = Math.max(...Object.values(points));
        winners = sides.filter((t) => points[t] === high);
        report(
          peers,
          send,
          "eggs",
          (q) => winners.length === 1 && winners[0] === q.team,
        );
        phase = "end";
        until = now + 74;
        for (const [ws, p] of peers)
          if (p.mode === "eggs")
            send(ws, {
              type: "message",
              text:
                "Гоголь-моголь · " +
                (winners.length > 1
                  ? "Ничья"
                  : "Победили " + names[winners[0]]),
            });
      }
    }
    if (phase !== "run") return;
    const claims = new Set(),
      entries = roster.entries();
    // Rotate priority when multiple bots reach the same egg together.
    for (let i = 0; i < entries.length; i++) {
      const p = entries[(i + now) % entries.length][1];
      if (p.bot) drive(p, claims);
      else {
        movePlayer(p, now, held(p) ? 0.29 : 0.32);
        const radius = distance(p, origin);
        if (radius > 17.5) {
          p.x = bowl + ((p.x - bowl) * 17.5) / radius;
          p.z *= 17.5 / radius;
        }
        if (p.jump && !p.y) p.vy = 6.4;
        p.jump = false;
        p.vy -= 0.9;
        p.y = Math.max(0, p.y + p.vy * 0.067);
        if (!p.y) p.vy = 0;
      }
    }
  }
  return { roster, command, tick, leave: drop, steer, status, interact };
}
