import { report } from "./results.js";
import { createRoster, steerPlayer } from "./roster.js";
export function createSurvival(
  peers,
  send,
  {
    mode,
    title,
    spawn,
    resetWorld,
    step,
    restartOnFirst = false,
    snapshot = () => ({}),
    extraStatus = () => ({}),
  },
) {
  const slots = [],
    out = new Set();
  let round = 0,
    phase,
    remaining,
    winner,
    tickNo = 0;
  function inherit(p) {
    const prev = slots[p.slotIndex];
    if (prev) {
      const { x, y, z, vy, yaw, dead } = prev;
      Object.assign(p, {
        x,
        y,
        z,
        vy,
        yaw,
        dead,
        goal: null,
        reach: 0,
        crouch: false,
        knockX: prev.knockX || 0,
        knockZ: prev.knockZ || 0,
        hitUntil: prev.hitUntil || 0,
        dx: 0,
        dz: 0,
        jump: false,
      });
    } else spawn(p);
  }
  const roster = createRoster(peers, mode, 6, inherit, () => {}, ["solo"]);
  const status = () => ({
    round,
    phase,
    remaining: Math.ceil(remaining / 15),
    winner,
    ...extraStatus(),
  });
  function emit(m) {
    for (const [ws, p] of peers) if (p.mode === mode) send(ws, m);
  }
  function reset(joining) {
    roster.fill();
    round++;
    phase = "ready";
    remaining = 45;
    winner = null;

    out.clear();
    for (const [ws, p] of roster.entries()) {
      spawn(p);
      slots[p.slotIndex] = p;
      if (!p.bot && p !== joining)
        send(ws, {
          type: "teleport",
          position: [p.x, p.y, p.z],
          yaw: p.yaw - Math.PI,
        });
    }
    resetWorld(emit);
  }
  reset();
  function leave(p) {
    if (p.mode === mode && !p.admin) {
      slots[p.slotIndex] = { ...p };
      if (p.dead) out.add(p.id);
    }
  }
  function enter(ws, p) {
    if (p.mode) return;
    roster.fill();
    if (p.admin) {
      p.watch = true;
      p.mode = mode;
    } else {
      const available = [...roster.bots.values()].sort((a, b) =>
        out.has(p.id) ? b.dead - a.dead : a.dead - b.dead,
      );
      if (!roster.join(p, "solo", available[0])) {
        send(ws, { type: "error", text: "Все шесть мест заняты" });
        send(ws, { type: "teleport", position: [0, 0.12, 0], yaw: 0 });
        return;
      }
      if (out.has(p.id)) p.dead = 1;
      if (!roster.bots.size || (restartOnFirst && roster.bots.size === 5))
        reset(p);
      slots[p.slotIndex] = p;
    }
    send(ws, {
      type: "arena",
      mode: mode,
      models: {},
      ...snapshot(),
      ...status(),
    });
    if (!p.admin)
      send(ws, {
        type: "teleport",
        position: [p.x, p.y, p.z],
        yaw: p.yaw - Math.PI,
      });
  }
  function steer(p, m) {
    if (p.mode === mode && phase === "run") steerPlayer(p, m, tickNo);
  }
  function tick() {
    tickNo++;
    roster.fill();
    const players = roster.entries().map(([, p]) => p);
    for (const p of players) slots[p.slotIndex] = p;
    if (phase !== "run") {
      if (--remaining <= 0) {
        if (phase === "end") reset();
        else phase = "run";
      }
      return;
    }
    const contenders = players.filter((p) => !p.dead);
    const result = step(contenders, tickNo, emit);
    for (const p of contenders) if (p.dead && !p.bot) out.add(p.id);
    const alive = players.filter((p) => !p.dead);
    if (result || alive.length <= 1) {
      let winnerId = result?.winnerId;
      if (result) winner = result.winner;
      else {
        // Sub-tick crossing time resolves falls in the same frame.
        const last =
          alive[0] || contenders.sort((a, b) => b.crossing - a.crossing)[0];
        winner =
          !alive.length &&
          contenders.length > 1 &&
          last.crossing === contenders[1].crossing
            ? null
            : last?.nick || null;
        if (winner) winnerId = last.id;
      }
      report(peers, send, mode, (q) => q.id === winnerId);
      phase = "end";
      remaining = 60;
      emit({
        type: "message",
        text: winner ? title + " · Победа — " + winner : title + " · Ничья",
      });
    }
  }
  return { roster, enter, leave, steer, tick, status };
}
