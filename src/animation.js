const cubic = (t, a, b) =>
  3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
export function sample({ curve: [a, b, c, d], frames }, time) {
  if (time <= 0) return frames[0].slice(1);
  if (time >= 1) return frames.at(-1).slice(1);
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (cubic(mid, a, c) < time) lo = mid;
    else hi = mid;
  }
  const t = cubic((lo + hi) / 2, b, d);
  const index = frames.findIndex((f) => f[0] >= t);
  if (index < 0) return frames.at(-1).slice(1);
  if (!index) return frames[0].slice(1);
  const from = frames[index - 1],
    to = frames[index],
    k = (t - from[0]) / (to[0] - from[0]);
  return from.slice(1).map((v, i) => v + (to[i + 1] - v) * k);
}
// Shared effect timelines. Server events specify the start, rendering never advances simulation.
export const respawnMs = 3000;
export const unit = (t) => Math.max(0, Math.min(1, t));
export const ease = (t) => unit(t) ** 2 * (3 - 2 * unit(t));
export const arc = (t) => 4 * unit(t) * (1 - unit(t));
export const flightMs = (distance) =>
  Math.max(80, Math.min(265, distance * 3.4));
export function fallPose(left) {
  const elapsed = respawnMs - left;
  const t = unit(elapsed / 630);
  return {
    angle: -1.55 * (t * t * (1.9 - 0.9 * t)) + 0.1 * arc((elapsed - 630) / 215),
    lift: 0.26 * t,
    scale: ease(left / 460),
  };
}
export function denominations(amount) {
  return [Math.floor(amount / 25), Math.floor((amount % 25) / 5), amount % 5];
}
const reach = {
  curve: [0.3, 0.12, 0.65, 1],
  frames: [
    [0, 0.296, 1.32, 1.324],
    [0.23, 0.24, 1.34, 0.833],
    [0.32, 0.24, 1.27, 0.833],
    [0.42, 0.3, 1.45, 1.03],
    [0.56, 0.19, 1.37, 0.68],
    [0.73, 0.22, 1.46, 1.1],
    [1, 0.296, 1.32, 1.324],
  ],
};
export function betPose(ms) {
  const t = unit(ms / 900),
    hand = sample(reach, t),
    f = unit((t - 0.52) / 0.36);
  const chip =
    f > 0
      ? [0.2 - 0.15 * f, 1.31 - 0.2 * f + 0.23 * arc(f), 0.79 - 0.132 * f]
      : [hand[0], hand[1] - 0.085, hand[2]];
  return {
    hand,
    chip,
    picked: t >= 0.26,
    landed: f === 1,
    spin: f * Math.PI * 2,
  };
}
