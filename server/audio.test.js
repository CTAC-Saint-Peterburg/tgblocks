import test from "node:test";
import assert from "node:assert/strict";
import { sounds, bindings, renderSound, sampleRate } from "../src/sounds.js";
import { createSoundRouter, createFootsteps } from "../src/soundEvents.js";

test("Звуки · воспроизводимые короткие буферы без перегрузки и постоянной составляющей", () => {
  let bytes = 0;
  for (const name of new Set(Object.values(bindings))) {
    assert.ok(Object.hasOwn(sounds, name));
    const buffer = renderSound(name);
    bytes += buffer.byteLength;
    assert.ok(buffer.length < sampleRate, name);
    assert.ok(
      buffer.every((n) => Number.isFinite(n) && Math.abs(n) < 0.85),
      name,
    );
    assert.ok(
      buffer.some((n) => Math.abs(n) > 0.05),
      name,
    );
    assert.ok(
      Math.abs(buffer.reduce((s, n) => s + n, 0) / buffer.length) < 0.015,
      name,
    );
    assert.ok(Math.abs(buffer[0]) + Math.abs(buffer.at(-1)) < 0.0001);
    assert.deepEqual(buffer, renderSound(name));
  }
  assert.ok(bytes < 600 * 1024);
});
test("Шаги · расстояние, прыжок и телепорт", () => {
  const log = [],
    track = createFootsteps((k) => log.push(k));
  const walk = (x, y = 0) => track({ x, y, z: 0 }, y === 0);
  for (let i = 0; i < 100; i++) walk(i * 0.04);
  walk(4, 0.3);
  walk(5, 1);
  walk(6, 0.4);
  walk(7);
  walk(77);
  walk(77);
  assert.deepEqual(log, [
    "player.step",
    "player.step",
    "player.jump",
    "player.land",
  ]);
});
test("События · только собственный урон, победа, удар, добыча и близкая стрельба", () => {
  const log = [],
    route = createSoundRouter((k, o) => log.push([k, o]));
  const p = { id: "me", hp: 100, x: 0, z: 0, hitUntil: 0 },
    s = { id: p.id, players: [p], arena: { mode: "battle" } };
  const tick = (change) =>
    route(s, {
      type: "players",
      players: [
        { ...p, ...change },
        { id: "other", hp: 5 },
      ],
    });
  tick({});
  tick({ hp: 70 });
  route(s, { type: "roundResult", win: false });
  route(s, { type: "roundResult", win: true });
  route(s, { type: "shot", id: "other", from: [28, 1, 1] });
  route(s, { type: "shot", id: "other", from: [10, 1, 1] });
  route(s, { type: "shot", id: p.id, from: [0, 1, 0] });
  route(s, { type: "loot", items: ["diamond"] });
  s.arena.mode = "jump";
  tick({ hitUntil: 30 });
  assert.deepEqual(
    log.map(([k]) => k),
    [
      "player.damage",
      "round.win",
      "battle.shot",
      "battle.shot",
      "world.mine",
      "game.impact",
    ],
  );
  assert.ok(log[2][1].gain < log[3][1].gain);
});
test("Покер · синхронизация броска и защита от повтора при следующем снимке", () => {
  const log = [],
    route = createSoundRouter((k, o) => log.push([k, o]));
  const game = { round: 3, seat: 0, board: [], seats: [{ stack: 100 }] };
  route({}, { type: "poker", game });
  const next = {
    ...game,
    seats: [{ stack: 98, motion: { op: "call", amount: 2, at: 4000 } }],
  };
  route({ poker: game }, { type: "poker", game: next }, 4100);
  route({ poker: next }, { type: "poker", game: next }, 4250);
  assert.deepEqual(
    log.map(([k]) => k),
    ["poker.deal", "poker.call"],
  );
  assert.equal(log[1][1].delay, 690);
});
