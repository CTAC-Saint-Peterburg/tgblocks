import { createSurvival } from "./survival.js";
import { movePlayer } from "./roster.js";
import { spinner } from "../src/map.js";
import { radius, core, lowY, highY, overlaps, tau, wrap } from "../src/jump.js";

export function createJump(peers, send) {
  let elapsed, low, high, lowStep, highStep;
  function resetWorld() {
    elapsed = 0;
    low = ((0.35 + Math.floor(Math.random() * 6)) * tau) / 6;
    high = ((0.65 + Math.floor(Math.random() * 3)) * tau) / 6;
    lowStep = 0;
    highStep = 0;
  }
  function spawn(p) {
    const a = (p.slotIndex * tau) / 6;
    Object.assign(p, {
      x: spinner + 8 * Math.sin(a),
      z: 8 * Math.cos(a),
      y: 0,
      yaw: a + Math.PI,
      vy: 0,
      dx: 0,
      dz: 0,
      dead: 0,
      jump: false,
      duck: false,
      crouch: false,
      knockX: 0,
      knockZ: 0,
      hitUntil: 0,
    });
  }
  function drive(p, a, r, tick) {
    const toLow = wrap(a - low, tau) / lowStep,
      toHigh = wrap(a - high, Math.PI) / highStep;
    const dodge = Math.abs(toLow - toHigh) < 10 && toLow < 19;
    const drift = dodge
      ? -0.18
      : 0.07 * Math.sin(elapsed * 0.037 + p.slotIndex);
    const radial = Math.max(-0.12, Math.min(0.12, (7.7 - r) * 0.1));
    p.dx = (Math.sin(a) * radial + Math.cos(a) * drift) / 0.32;
    p.dz = (Math.cos(a) * radial - Math.sin(a) * drift) / 0.32;
    p.last = tick;
    p.duck = toHigh < 5 || wrap(high - a, Math.PI) / highStep < 4;
    if (!p.y && toLow > 4 && toLow <= 7 && !p.duck && Math.random() > 0.15)
      p.jump = true;
  }
  function advance(p, tick) {
    const angle = () => Math.atan2(p.x - spinner, p.z);
    const distance = () => Math.hypot(p.x - spinner, p.z);
    const oldAngle = angle(),
      oldY = p.y,
      oldR = distance();
    if (p.bot) drive(p, oldAngle, distance(), tick);
    p.crouch = !!(p.duck && tick - p.last < 6 && !p.y && !p.jump);
    movePlayer(p, tick, p.crouch ? 0.145 : 0.32);
    if (p.jump && !p.y) p.vy = 8.5;
    p.jump = false;
    p.vy -= 0.9;
    p.y = Math.max(0, p.y + p.vy * 0.067);
    if (!p.y) p.vy = 0;
    p.x += p.knockX;
    p.z += p.knockZ;
    p.knockX *= 0.85;
    p.knockZ *= 0.85;
    let r = distance(),
      a = angle();
    if (r < core + 0.4) {
      r = core + 0.4;
      p.x = spinner + r * Math.sin(a);
      p.z = r * Math.cos(a);
    }
    if (r > radius) {
      p.dead = 1;
      p.crossing = (radius - oldR) / (r - oldR);
      return;
    }
    if (tick < p.hitUntil) return;
    // Sweep across one network step so a fast bar cannot skip a player.
    const turn = wrap(a - oldAngle + Math.PI, tau) - Math.PI;
    function hit(bar, step, period, y) {
      const delta =
        wrap(oldAngle - (bar - step) + period / 2, period) - period / 2;
      const closing = step - turn;
      const t = closing ? Math.max(0, Math.min(1, delta / closing)) : 1;
      return (
        Math.abs(delta - closing * t) * r < 0.61 &&
        overlaps(y, oldY + (p.y - oldY) * t, p.crouch)
      );
    }
    if (hit(low, lowStep, tau, lowY) || hit(high, highStep, Math.PI, highY)) {
      const force = 0.78 + Math.min(0.52, elapsed / 1500);
      p.knockX = force * (Math.sin(a) * 0.78 + Math.cos(a) * 0.6);
      p.knockZ = force * (Math.cos(a) * 0.78 - Math.sin(a) * 0.6);
      p.vy = 3;
      p.crouch = false;
      p.hitUntil = tick + 12;
    }
  }
  function step(players, tick) {
    elapsed++;
    lowStep = Math.min(0.205, 0.058 + elapsed * 0.00016);
    highStep = Math.min(0.082, 0.037 + elapsed * 0.000044);
    low += lowStep;
    high += highStep;
    for (const p of players) advance(p, tick);
  }
  return createSurvival(peers, send, {
    mode: "jump",
    title: "Клуб прыгунов",
    spawn,
    resetWorld,
    step,
    extraStatus: () => ({ low, high, lowStep, highStep, elapsed }),
  });
}
