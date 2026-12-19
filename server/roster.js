export function createRoster(
  peers,
  mode,
  size,
  initialize,
  onReplace = () => {},
  groups = ["blue", "red"],
) {
  const bots = new Map();
  const entries = () => [
    ...Array.from(peers).filter(([, p]) => p.mode === mode && p.team),
    ...bots,
  ];
  function fill() {
    for (const team of groups) {
      const used = new Set(
        entries()
          .filter(([, p]) => p.team === team)
          .map(([, p]) => p.slotIndex),
      );
      for (let i = 0; i < size; i++) {
        if (used.has(i)) continue;
        const id = mode + "-" + team + i;
        const bot = {
          id,
          nick: "Бот " + (i + 1),
          team,
          mode,
          bot: true,
          slotIndex: i,
          points: 0,
        };
        initialize(bot);
        bots.set(id, bot);
      }
    }
  }
  function join(
    p,
    team,
    bot = [...bots.values()].find((b) => b.team === team),
  ) {
    if (!bot || bot.team !== team || !bots.has(bot.id)) return false;
    onReplace(bot);
    bots.delete(bot.id);
    Object.assign(p, {
      mode,
      team,
      slotIndex: bot.slotIndex,
      points: 0,
      gate: false,
    });
    initialize(p);
    return true;
  }
  fill();
  return { entries, join, fill, bots };
}
export function approach(p, x, z, distance) {
  const dx = x - p.x,
    dz = z - p.z,
    length = Math.hypot(dx, dz);
  if (length < 0.001) return;
  const fraction = Math.min(1, distance / length);
  p.x += dx * fraction;
  p.z += dz * fraction;
  p.yaw = Math.atan2(dx, dz);
}
export function steerPlayer(p, m, tick) {
  if (p.admin || p.dead || ![m.dx, m.dz].every(Number.isFinite)) return;
  const n = Math.max(1, Math.hypot(m.dx, m.dz));
  p.dx = m.dx / n;
  p.dz = m.dz / n;
  p.jump ||= m.jump === true;
  p.duck = m.crouch === true;
  p.last = tick;
}
export function movePlayer(p, tick, speed = 0.32) {
  if (tick - p.last < 6) {
    p.x += p.dx * speed;
    p.z += p.dz * speed;
    if (p.dx || p.dz) p.yaw = Math.atan2(p.dx, p.dz);
  }
}
