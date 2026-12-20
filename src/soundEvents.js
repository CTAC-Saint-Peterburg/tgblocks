import { gap, tile } from "./floor.js";

// Read the state before applying each packet, so repeated snapshots stay silent.
export function createSoundRouter(play) {
  let bite = 0;
  function poker(prev, g, now) {
    if (!g) return;
    if (!prev || g.round !== prev.round || g.index !== prev.index) {
      play("poker.deal");
      return;
    }
    if (g.board.length !== prev.board.length)
      play("poker.deal", { gain: 0.65 });
    for (const [i, s] of g.seats.entries()) {
      const m = s.motion;
      if (!m || m.at === prev.seats[i].motion?.at) continue;
      const delay = m.amount ? 790 : m.op === "check" ? 170 : 0;
      play("poker." + m.op, {
        gain: i === g.seat ? 0.92 : 0.52,
        delay: Math.max(0, delay - (now - m.at)),
      });
    }
    if (
      g.result &&
      !prev.result &&
      g.seats[g.seat].stack > prev.seats[g.seat].stack
    )
      play("poker.win", { delay: 820, gain: 0.8 });
  }
  function players(s, m, me, now) {
    const p = m.players.find((q) => q.id === s.id);
    if (!me || !p) return;
    const mode = s.arena?.mode;
    if (mode === "battle" && p.hp < me.hp) play("player.damage");
    if (p.dead || me.dead) {
      if (p.dead && !me.dead && mode !== "battle") play("game.impact");
      return;
    }
    if ((mode === "race" || mode === "jump") && p.hitUntil > me.hitUntil)
      play("game.impact");
    if (mode === "eggs") {
      const held = (eggs) => eggs?.some((e) => e.owner === s.id);
      const was = held(s.eggMatch?.eggs),
        has = held(m.eggMatch?.eggs);
      if (was !== has) play(has ? "egg.pick" : "egg.drop");
    }
    if (mode === "football" && s.ball && m.ball) {
      const a = s.ball,
        b = m.ball;
      const impulse = Math.hypot(a.vx - b.vx, a.vz - b.vz);
      const distance = Math.hypot(b.x - p.x, b.z - p.z);
      if (impulse > 3 && distance < 14 && Math.hypot(a.x - b.x, a.z - b.z) < 3)
        play("football.kick", { gain: 1 - distance / 16 });
    }
    if (!mode) {
      if (p.cast && !me.cast) play("world.cast");
      if (p.cast && p.cast.bite <= now && p.cast.bite !== bite) {
        bite = p.cast.bite;
        play("world.bite");
      }
      if (p.hand && p.hand !== me.hand) play("ui.select");
    }
  }
  return (s, m, now = Date.now() + (s.clockOffset || 0)) => {
    switch (m.type) {
      case "players":
        players(
          s,
          m,
          s.players.find((p) => p.id === s.id),
          now,
        );
        break;
      case "poker":
        poker(s.poker, m.game, now);
        break;
      case "arena":
        if (!m.watch && s.arena?.mode !== m.mode) play("ui.portal");
        break;
      case "roundResult":
        if (m.win) play("round.win");
        break;
      case "effect":
        if (m.kind === "goal") play("football.goal", { gain: 0.64 });
        break;
      case "loot": {
        const mined =
          ["iron", "gold", "diamond", "copper", "dust"].includes(m.items[0]) ||
          s.underground;
        play(mined ? "world.mine" : "world.collect");
        break;
      }
      case "action":
        if (m.id !== s.id) break;
        if (m.event === "reloadTool") play("battle.reload");
        if (m.event === "use" && m.tool === "dig") play("world.mine");
        if (m.event === "use" && m.tool === "build") play("battle.build");
        break;
      case "shot": {
        const own = m.id === s.id;
        const me = s.players.find((p) => p.id === s.id);
        if (!own && (!me || me.dead)) break;
        const d = own ? 0 : Math.hypot(m.from[0] - me.x, m.from[2] - me.z);
        if (d < 26)
          play(m.tool === "blast" ? "battle.blast" : "battle.shot", {
            gain: own ? 0.91 : 0.36 * (1 - d / 26),
            rate: m.tool === "flux" ? 1.17 : 1,
            remote: !own,
          });
        break;
      }
      case "tiles": {
        const p = s.players.find((q) => q.id === s.id);
        if (!p || p.dead || !s.arena?.tiles) break;
        const i = tile(p.x, p.z, Math.round(p.y / gap));
        if (s.arena.tiles[i] === 0 && m.tiles[i] === 1) play("floor.crack");
        break;
      }
    }
  };
}

// Integrate distance actually covered on the ground, independent of frame rate.
export function createFootsteps(play) {
  let distance = 0,
    started = false,
    px = 0,
    py = 0,
    pz = 0,
    airborne = false,
    side = false;
  return (position, grounded, reset = false) => {
    const { x, z, y } = position;
    const d = started ? Math.hypot(x - px, z - pz) : 0;
    const dy = started ? y - py : 0;
    px = x;
    py = y;
    pz = z;
    started = true;
    if (reset || d > 1.8 || Math.abs(dy) > 2) {
      airborne = false;
      distance = 0;
      return;
    }
    if (!grounded) {
      if (!airborne && dy > 0) play("player.jump");
      airborne = true;
      distance = 0;
      return;
    }
    if (airborne) {
      play("player.land");
      airborne = false;
      return;
    }
    if (d < 0.001) {
      distance = 0;
      return;
    }
    distance += d;
    if (distance >= 1.55) {
      distance -= 1.55;
      side = !side;
      play("player.step", { rate: side ? 1.06 : 0.94 });
    }
  };
}
