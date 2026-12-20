// Mono recipes: offset and length in ms, frequency sweep in Hz, peak amplitude.
// A negative start frequency selects filtered noise instead of a sine.
export const sampleRate = 24000;
const bell = (at, note, level = 0.22) => [
  [at, 260, note, note, level],
  [at, 105, note * 2.01, note * 2, 0.24 * level],
];
const coin = (at, f) => [
  [at, 65, f, f * 0.98, 0.16],
  [at, 24, -4800, -900, 0.14],
];
export const sounds = {
  win: [
    ...bell(0, 523),
    ...bell(115, 659),
    ...bell(232, 784),
    ...bell(378, 1047),
    ...bell(380, 659, 0.12),
    [376, 440, 523, 523, 0.09],
  ],
  collect: [[0, 72, 304, 495, 0.2], ...bell(48, 880, 0.16)],
  mine: [
    [0, 95, -2700, -240, 0.32],
    [0, 85, 191, 78, 0.28],
    [51, 60, -1600, -390, 0.18],
    ...bell(93, 784, 0.145),
  ],
  damage: [
    [0, 115, -1800, -140, 0.34],
    [0, 188, 234, 61, 0.31],
    [46, 112, 113, 72, 0.19],
  ],
  step: [
    [0, 75, 134, 68, 0.133],
    [3, 83, -1150, -185, 0.13],
    [28, 65, -2150, -400, 0.055],
  ],
  jump: [
    [0, 118, 162, 362, 0.133],
    [0, 86, -1230, -370, 0.08],
  ],
  land: [
    [0, 94, 149, 58, 0.21],
    [2, 137, -970, -180, 0.18],
  ],
  shot: [
    [0, 78, -4600, -530, 0.42],
    [1, 112, 310, 67, 0.37],
    [7, 154, -1550, -205, 0.22],
    [25, 88, 102, 57, 0.16],
  ],
  blast: [
    [0, 122, -2600, -290, 0.44],
    [0, 200, 183, 48, 0.43],
    [31, 267, -910, -130, 0.33],
  ],
  reload: [
    [0, 50, -3600, -950, 0.22],
    [0, 38, 580, 314, 0.136],
    [180, 55, -2800, -560, 0.21],
    [187, 45, 375, 198, 0.18],
  ],
  impact: [
    [0, 124, 193, 65, 0.32],
    [1, 89, -1710, -380, 0.23],
    [30, 100, 99, 68, 0.13],
  ],
  kick: [
    [0, 103, 166, 83, 0.31],
    [2, 89, -950, -240, 0.17],
    [11, 77, 274, 111, 0.11],
  ],
  crack: [
    [0, 61, -3900, -610, 0.19],
    [34, 68, 580, 314, 0.105],
    [78, 80, -2200, -330, 0.12],
  ],
  goal: [...bell(0, 392), ...bell(90, 587), ...bell(180, 784)],
  deal: [
    [0, 85, -2200, -610, 0.16],
    [82, 79, -2800, -730, 0.16],
    [141, 46, 246, 128, 0.1],
  ],
  chips: [
    ...coin(0, 1340),
    ...coin(42, 960),
    ...coin(87, 1180),
    [6, 112, 294, 179, 0.11],
  ],
  check: [
    [0, 61, 306, 195, 0.18],
    [97, 52, 293, 188, 0.15],
  ],
  fold: [
    [0, 139, -3020, -235, 0.17],
    [80, 102, -1600, -360, 0.09],
  ],
  trade: [...coin(0, 1240), ...bell(68, 988, 0.19), ...bell(149, 1318, 0.14)],
  splash: [
    [0, 195, -1500, -470, 0.17],
    [28, 110, 385, 659, 0.12],
    [82, 98, 470, 748, 0.1],
  ],
  bite: [...bell(0, 987, 0.2), ...bell(133, 1175, 0.18)],
  portal: [
    [0, 254, 196, 392, 0.15],
    [45, 241, 294, 587, 0.08],
  ],
  tap: [
    [0, 68, 554, 466, 0.11],
    [4, 56, -1980, -360, 0.055],
  ],
};
export function renderSound(name) {
  const recipe = sounds[name];
  const data = new Float32Array(
    Math.ceil(
      (Math.max(...recipe.map(([start, d]) => start + d)) * sampleRate) / 1000,
    ),
  );
  let seed = 57651;
  for (const [at, ms, from, to, amp] of recipe) {
    const offset = Math.round((at * sampleRate) / 1000),
      length = Math.round((ms * sampleRate) / 1000);
    let phase = 0,
      filtered = 0;
    for (let i = 0; i < length; i++) {
      const t = i / (length - 1),
        freq = from + (to - from) * t;
      const envelope = Math.min(1, i / (sampleRate * 0.003)) * (1 - t) ** 3;
      let v;
      if (from < 0) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        filtered +=
          (seed / 2147483648 - 1 - filtered) *
          Math.min(1, (-freq * 5) / sampleRate);
        v = filtered;
      } else {
        phase += (2 * Math.PI * freq) / sampleRate;
        v = Math.sin(phase);
      }
      data[offset + i] += amp * envelope * v;
    }
  }
  return data;
}
export const bindings = {
  "round.win": "win",
  "player.damage": "damage",
  "player.step": "step",
  "player.jump": "jump",
  "player.land": "land",
  "world.collect": "collect",
  "world.mine": "mine",
  "world.cast": "splash",
  "world.bite": "bite",
  "world.trade": "trade",
  "battle.shot": "shot",
  "battle.blast": "blast",
  "battle.reload": "reload",
  "battle.build": "check",
  "game.impact": "impact",
  "football.kick": "kick",
  "football.goal": "goal",
  "floor.crack": "crack",
  "egg.pick": "collect",
  "egg.drop": "land",
  "poker.deal": "deal",
  "poker.call": "chips",
  "poker.raise": "chips",
  "poker.check": "check",
  "poker.fold": "fold",
  "poker.win": "win",
  "ui.portal": "portal",
  "ui.select": "tap",
  "ui.preview": "collect",
};
