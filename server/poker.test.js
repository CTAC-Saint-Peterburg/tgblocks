import { denominations, betPose } from "../src/animation.js";
import test from "node:test";
import assert from "node:assert/strict";
import { best, pokerRoom } from "./poker.js";
import { hall, nearby, prices, shop, seatAt, walkable } from "../src/hub.js";
test("Холдем · порядок комбинаций, кикер, младший туз, общая комбинация", () => {
  const rank = (c) => Math.floor(best(c) / 15 ** 5);
  assert.equal(rank([12, 0, 1, 2, 3, 14, 15]), 8);
  assert.equal(rank([12, 0, 1, 2, 16, 24, 21]), 4);
  assert.equal(rank([0, 13, 26, 39, 12, 25, 11]), 7);
  assert.equal(rank([0, 13, 26, 12, 25, 38, 11]), 6);
  assert.equal(rank([0, 13, 26, 12, 24, 31, 34]), 3);
  assert.ok(best([0, 13, 12, 7, 5, 21, 28]) > best([0, 13, 11, 7, 5, 21, 28]));
  assert.equal(
    best([8, 9, 10, 11, 12, 14, 15]),
    best([8, 9, 10, 11, 12, 50, 51]),
  );
});
function room() {
  const users = Array.from({ length: 5 }, (_, i) => ({
    id: "id" + i,
    nick: "Test" + i,
    ...seatAt(hall, 1, i),
  }));
  const peers = new Map(users.map((p, i) => [i, p])),
    events = [];
  const api = pokerRoom(
    peers,
    (ws, m) => (events[ws] = m.game),
    () => hall,
  );
  const sit = (i) => api.command(i, users[i], { op: "sit", table: 1 }, 100);
  const play = (i, op, g = events[i]) =>
    api.command(
      i,
      users[i],
      { op, round: g.round, token: g.until },
      g.until - 100,
    );
  return { users, events, api, sit, play };
}
test("Холдем · посадка, закрытые карты, ход, лимит ставок, вскрытие и новая раздача", () => {
  const { users, events, api, sit, play } = room();
  for (let i = 0; i < 4; i++) sit(i);
  assert.throws(() => sit(4));
  const g = events[0];
  assert.equal(new Set(events.flatMap((m, i) => m.seats[i].cards)).size, 8);
  assert.ok(events.every((m) => m.seats.filter((s) => s.cards).length === 1));
  assert.ok(!JSON.stringify(api.publicView()).includes("cards"));
  assert.throws(() => play((g.turn + 1) % 4, "call"));
  play(g.turn, "raise");
  assert.throws(() => play(g.turn, "raise", g));
  for (let i = 0; i < 2; i++) play(events[0].turn, "raise");
  assert.throws(() => play(events[0].turn, "raise"));
  for (let i = 0; i < 22 && events[0].stage < 4; i++)
    play(events[0].turn, "call");
  const end = events[0];
  assert.equal(end.stage, 4);
  assert.equal(
    new Set([...end.board, ...end.seats.flatMap((s) => s.cards)]).size,
    13,
  );
  assert.equal(
    end.seats.reduce((n, s) => n + s.stack, 0),
    400,
  );
  api.tick(end.until + 1);
  assert.equal(events[0].round, g.round + 1);
  api.leave(1, users[1]);
  assert.equal(events[1], null);
  assert.throws(() => sit(1));
});
test("Холдем · время хода, боты и запрет удалённого входа", () => {
  const { users, events, api, sit } = room();
  assert.throws(() => api.command(0, users[0], { op: "sit", table: 0 }));
  sit(0);
  const round = events[0].round;
  for (let i = 0; i < 55 && events[0].round === round; i++)
    api.tick(events[0].until + 1);
  assert.ok(events[0].round > round);
  assert.equal(api.publicView().length, 3);
});
test("Хаб · прилавок, ближайший стол и перенос", () => {
  assert.equal(nearby(shop), "shop");
  assert.equal(prices.diamond, 12);
  assert.equal(nearby({ x: 0, z: 0 }), null);
  assert.equal(walkable(shop.x, shop.z), false);
  const c = { x: 1, z: 16 };
  for (let i = 0; i < 3; i++) assert.equal(nearby(seatAt(c, i, 0), c), i);
});
test("Холдем · сумма в стопках и фазы колла без передачи карт зрителю", () => {
  const { api, sit, events, play } = room();
  for (let i = 0; i < 4; i++) sit(i);
  const { turn, pot } = events[0];
  play(turn, "call");
  const seat = api.publicView()[1].seats[turn];
  assert.equal(seat.motion.amount, 2);
  assert.equal(seat.paid, 2);
  assert.equal(seat.stack, 98);
  assert.equal(events[0].pot, pot + seat.motion.amount);
  assert.ok(!("cards" in seat));
  for (let i = 0; i <= 400; i++) {
    const [a, b, c] = denominations(i);
    assert.equal(a * 25 + b * 5 + c, i);
  }
  assert.equal(betPose(0).picked, false);
  assert.ok(betPose(400).picked && !betPose(400).landed);
  assert.ok(betPose(600).chip[1] > betPose(900).chip[1]);
  assert.equal(betPose(900).landed, true);
});
