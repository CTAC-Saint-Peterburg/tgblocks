import { randomInt } from "node:crypto";
import { tables, nearby, seatAt } from "../src/hub.js";
// Cards 0..51. Most significant base-15 digit is the category, then kickers.
function five(cards) {
  const values = cards.map((c) => (c % 13) + 2).sort((a, b) => b - a);
  const counts = new Map();
  for (const n of values) counts.set(n, (counts.get(n) || 0) + 1);
  const order = [...counts.keys()].sort(
    (a, b) => counts.get(b) - counts.get(a) || b - a,
  );
  const [a, b] = order.map((n) => counts.get(n));
  const flush = cards.every(
    (c) => Math.floor(c / 13) === Math.floor(cards[0] / 13),
  );
  const straight =
    order.length === 5 &&
    (order[0] - order[4] === 4
      ? order[0]
      : order.join() === "14,5,4,3,2"
        ? 5
        : 0);
  const category =
    straight && flush
      ? 8
      : a === 4
        ? 7
        : a === 3 && b === 2
          ? 6
          : flush
            ? 5
            : straight
              ? 4
              : a === 3
                ? 3
                : a === 2 && b === 2
                  ? 2
                  : a === 2
                    ? 1
                    : 0;
  let score = category;
  for (let i = 0; i < 5; i++)
    score = score * 15 + (straight ? (i ? 0 : straight) : order[i] || 0);
  return score;
}
export function best(cards) {
  let score = 0;
  for (let i = 0; i < 7; i++)
    for (let j = i + 1; j < 7; j++)
      score = Math.max(score, five(cards.filter((_, k) => k !== i && k !== j)));
  return score;
}
const bot = (i) => ({
  nick: ["Оникс", "Нова", "Люмен", "Вега"][i],
  stack: 100,
});
function pay(t, s, amount) {
  s.paid += amount;
  s.bet += amount;
  s.stack -= amount;
  t.pot += amount;
}
function deal(t, now) {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  Object.assign(t, {
    deck,
    board: [],
    dealer: (t.dealer + 1) % 4,
    round: t.round + 1,
    stage: 0,
    stake: 2,
    raises: 0,
    pot: 0,
    result: null,
  });
  for (const s of t.seats) {
    delete s.retired;
    if (s.stack < 40) s.stack = 100;
    Object.assign(s, {
      cards: deck.splice(0, 2),
      fold: false,
      bet: 0,
      paid: 0,
      motion: null,
      acted: false,
      last: "",
    });
  }
  pay(t, t.seats[(t.dealer + 1) % 4], 1);
  pay(t, t.seats[(t.dealer + 2) % 4], 2);
  turn(t, (t.dealer + 3) % 4, now);
}
function turn(t, i, now) {
  t.turn = i;
  t.until = now + (t.seats[i].id ? 18000 : 850 + randomInt(650));
}
function finish(t, alive, now) {
  const scores = alive.map((s) =>
    alive.length === 1 ? 0 : best([...s.cards, ...t.board]),
  );
  const high = Math.max(...scores),
    winners = alive.filter((_, i) => scores[i] === high);
  winners.forEach(
    (s, i) =>
      (s.stack +=
        Math.floor(t.pot / winners.length) +
        (i < t.pot % winners.length ? 1 : 0)),
  );
  t.result = {
    names: winners.map((s) => s.nick),
    rank: alive.length > 1 ? Math.floor(high / 15 ** 5) : null,
  };
  t.stage = 4;
  t.turn = -1;
  t.until = now + 4800;
}
function play(t, move, now) {
  const s = t.seats[t.turn];
  if (move === "fold") {
    s.fold = true;
    s.motion = { op: move, at: now, amount: 0 };
  } else {
    if (move === "raise") {
      if (t.raises >= 3) throw Error("Лимит повышений");
      t.raises++;
      t.stake += t.stage < 2 ? 2 : 4;
    } else if (move !== "call") throw Error("Неизвестный ход");
    s.last =
      move === "raise" ? "Повышение" : s.bet === t.stake ? "Чек" : "Колл";
    const amount = t.stake - s.bet;
    s.motion = { at: now, amount, op: amount ? move : "check" };
    pay(t, s, amount);
  }
  s.acted = true;
  const alive = t.seats.filter((s) => !s.fold);
  if (alive.length === 1) return finish(t, alive, now);
  let next = t.turn;
  if (alive.every((s) => s.acted && s.bet === t.stake)) {
    if (t.stage === 3) return finish(t, alive, now);
    t.stage++;
    t.stake = t.raises = 0;
    t.board.push(...t.deck.splice(0, t.stage === 1 ? 3 : 1));
    for (const s of t.seats) {
      s.bet = 0;
      s.acted = false;
      s.last = "";
    }
    next = t.dealer;
  }
  do next = (next + 1) % 4;
  while (t.seats[next].fold);
  turn(t, next, now);
}
export function pokerRoom(peers, send, getCenter) {
  const games = tables.map((_, index) => ({
    index,
    round: 0,
    dealer: 3,
    seats: Array.from({ length: 4 }, (_, i) => bot(i)),
  }));
  for (const t of games) deal(t, Date.now());
  function sync(t) {
    for (const [ws, p] of peers) {
      if (p.poker?.table !== t.index) continue;
      const { seat } = p.poker;
      const {
        index,
        round,
        stage,
        board,
        stake,
        pot,
        raises,
        dealer,
        turn,
        until,
        result,
      } = t;
      send(ws, {
        type: "poker",
        game: {
          index,
          round,
          stage,
          board,
          stake,
          pot,
          raises,
          dealer,
          turn,
          until,
          result,
          seat,
          seats: t.seats.map(({ cards, retired, ...s }, i) => ({
            ...s,
            cards:
              i === seat || (stage === 4 && result.rank !== null && !s.fold)
                ? cards
                : undefined,
          })),
        },
      });
    }
  }
  function leave(ws, p) {
    if (!p.poker) return;
    const { table, seat } = p.poker,
      t = games[table];
    // A bot takes over the seat. No new player receives the previous private cards.
    const s = t.seats[seat];
    delete s.id;
    delete s.asset;
    s.nick = bot(seat).nick;
    s.retired = p.id;
    if (t.turn === seat) t.until = Date.now() + 500;
    delete p.poker;
    send(ws, { type: "poker", game: null });
    sync(t);
  }
  function command(ws, p, m, now = Date.now()) {
    if (m.op === "leave") return leave(ws, p);
    if (p.admin || p.mode || p.gate) throw Error("Доступно на Луне");
    if (m.op === "sit") {
      const t = games[m.table];
      if (
        p.poker ||
        !Number.isInteger(m.table) ||
        !t ||
        nearby(p, getCenter()) !== m.table
      )
        throw Error("Подойдите к столу");
      const alone = !t.seats.some((s) => s.id);
      if (!alone && t.seats.some((s) => s.retired === p.id))
        throw Error("Дождитесь следующей раздачи");
      const options = t.seats
        .map((s, i) => ({ ...seatAt(getCenter(), t.index, i), i, s }))
        .filter((o) => !o.s.id && (alone || !o.s.retired));
      options.sort(
        (a, b) =>
          Number(a.s.fold) - Number(b.s.fold) ||
          Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(p.x - b.x, p.z - b.z),
      );
      if (!options.length) throw Error("Нет свободных мест");
      const { i, s } = options[0];
      p.poker = { table: t.index, seat: i };
      s.id = p.id;
      s.nick = p.nick;
      s.asset = p.asset;
      if (alone) {
        for (const seat of t.seats) seat.stack = 100;
        deal(t, now);
      } else if (t.turn === i) t.until = now + 18000;
      sync(t);
      return;
    }
    const t = games[p.poker?.table];
    if (
      !t ||
      t.turn !== p.poker.seat ||
      t.round !== m.round ||
      t.until !== m.token ||
      now > t.until
    )
      throw Error("Сейчас не ваш ход");
    play(t, m.op, now);
    sync(t);
  }
  function tick(now = Date.now()) {
    for (const t of games) {
      if (t.until > now) continue;
      if (t.stage === 4) {
        deal(t, now);
      } else {
        const s = t.seats[t.turn],
          due = t.stake > s.bet;
        const values = s.cards.map((c) => c % 13);
        const strong =
          values[0] === values[1] ||
          Math.min(...values) > 8 ||
          t.board.some((c) => values.includes(c % 13));
        const move = s.id
          ? due
            ? "fold"
            : "call"
          : due && Math.random() < (strong ? 0.04 : 0.24)
            ? "fold"
            : t.raises < 2 && Math.random() < (strong ? 0.26 : 0.06)
              ? "raise"
              : "call";
        play(t, move, now);
      }
      sync(t);
    }
  }
  function publicView() {
    return games.map((t) => ({
      turn: t.turn,
      count: t.board.length,
      stage: t.stage,
      seats: t.seats.map((s) => ({
        id: s.id,
        asset: s.asset,
        fold: s.fold,
        stack: s.stack,
        paid: s.paid,
        motion: s.motion,
      })),
    }));
  }
  return { command, leave, tick, publicView };
}
