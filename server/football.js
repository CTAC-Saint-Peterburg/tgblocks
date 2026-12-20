import { report } from "./results.js";
import { createRoster, approach } from "./roster.js";
import { field, footballGate } from "../src/map.js";
import { teams } from "../src/arena.js";
const direction = (p) => (p.team === "blue" ? 1 : -1);
export function createFootball(peers, send) {
  const score = { blue: 0, red: 0 },
    ball = {};
  let pause = 0;
  function position(p) {
    const d = direction(p);
    if (p.bot) p.step = 0.285 + Math.random() * 0.04;
    Object.assign(p, {
      x: field - d * (p.slotIndex ? 10 : 5),
      z: p.slotIndex ? 3 : -2,
      y: 0,
      yaw: (-d * Math.PI) / 2,
      dead: 0,
      hp: 100,
    });
  }
  const roster = createRoster(peers, "football", 2, position);
  function emit(event) {
    for (const [ws, p] of peers) if (p.mode === "football") send(ws, event);
  }
  function kickoff(reset) {
    if (reset) score.red = score.blue = 0;
    Object.assign(ball, { x: field, y: 1, z: 0, vx: 0, vy: 0, vz: 0 });
    for (const [ws, p] of roster.entries()) {
      position(p);
      if (!p.bot)
        send(ws, { type: "teleport", position: [p.x, p.y, p.z], yaw: p.yaw });
    }
    emit({ type: "score", score, carriers: {} });
    pause = 12;
  }
  kickoff(true);
  function command(ws, p, m) {
    if (m.type === "enter") {
      if (p.admin) {
        p.watch = true;
        p.mode = "football";
      } else if (!p.team && footballGate(p.x, p.z)) {
        p.gate = "football";
        send(ws, { type: "teams", mode: "football", models: {} });
        return;
      } else return;
    } else if (
      m.type === "team" &&
      p.gate === "football" &&
      footballGate(p.x, p.z) &&
      Object.hasOwn(teams, m.team)
    ) {
      if (!roster.join(p, m.team))
        return send(ws, { type: "error", text: "Команда заполнена" });
      if (!roster.bots.size) kickoff(true);
    } else return;
    send(ws, {
      type: "arena",
      mode: "football",
      models: {},
      team: p.team,
      watch: p.watch,
      score,
      edits: {},
      carriers: {},
      ball,
    });
    if (!p.admin)
      send(ws, { type: "teleport", position: [p.x, p.y, p.z], yaw: p.yaw });
  }
  function tick() {
    roster.fill();
    if (pause > 0) {
      pause--;
      if (!pause && Math.max(score.blue, score.red) >= 5) kickoff(true);
      return;
    }
    for (const p of roster.bots.values()) {
      const d = direction(p),
        behind = (ball.x - p.x) * d;
      const support = p.slotIndex && d * (ball.x - field) > -3;
      const x = support ? field - 5 * d : ball.x - (behind < 0 ? 1.8 : 0) * d;
      const z = support
        ? ball.z * 0.6
        : ball.z +
          (behind < 0 ? 1.65 : Math.max(-0.55, Math.min(0.55, ball.z * 0.09)));
      approach(
        p,
        Math.max(field - 15.7, Math.min(field + 15.7, x)),
        Math.max(-9.7, Math.min(9.7, z)),
        p.step,
      );
      p.y =
        ball.y > 1.7 && Math.hypot(ball.x - p.x, ball.z - p.z) < 2
          ? 0.66
          : Math.max(0, p.y - 0.12);
    }
    const players = roster.entries().map(([, p]) => p);
    for (let i = 0; i < 4; i++) {
      const dt = 0.067 / 4;
      ball.vy -= 12 * dt;
      for (const a of ["x", "y", "z"]) ball[a] += ball["v" + a] * dt;
      if (ball.y < 0.85) {
        ball.y = 0.85;
        ball.vy = Math.abs(ball.vy) * 0.58;
      }
      for (const p of players) {
        const dx = ball.x - p.x,
          dz = ball.z - p.z,
          r = Math.hypot(dx, dz);
        if (r >= 1.32 || ball.y > p.y + 2.7 || ball.y < p.y - 0.8) continue;
        const nx = r ? dx / r : direction(p),
          nz = r ? dz / r : 0;
        ball.x = p.x + nx * 1.33;
        ball.z = p.z + nz * 1.33;
        const impact = Math.max(0, -ball.vx * nx - ball.vz * nz);
        const force = Math.min(16, 8 + impact * 0.65 + (p.y > 0.1 ? 3 : 0));
        ball.vx = nx * force;
        ball.vz = nz * force;
        ball.vy = p.y > 0.1 ? 6 : 3.3;
      }
      ball.vx *= 0.996;
      ball.vz *= 0.996;
      if (Math.abs(ball.z) > 9.15) {
        ball.z = Math.sign(ball.z) * 9.15;
        ball.vz *= -0.87;
      }
      if (Math.abs(ball.x - field) > 15.15) {
        const side = Math.sign(ball.x - field);
        if (Math.abs(ball.z) < 3.15 && ball.y < 3.6) {
          const team = side > 0 ? "blue" : "red";
          score[team]++;
          emit({ type: "effect", kind: "goal", side, team });
          emit({
            type: "message",
            text:
              (score[team] >= 5 ? "Победа " : "Гол ") +
              team.toUpperCase() +
              " · " +
              score.blue +
              " : " +
              score.red,
          });
          kickoff(false);
          if (score[team] >= 5) {
            pause = 55;
            report(peers, send, "football", (q) => q.team === team);
          }
          break;
        }
        ball.x = field + side * 15.15;
        ball.vx *= -0.87;
      }
    }
  }
  return { command, tick, ball, roster, score };
}
