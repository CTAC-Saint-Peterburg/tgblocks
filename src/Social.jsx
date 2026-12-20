import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { send, useNet } from "./network";
import { Action, Mini, Message } from "./Messages";
import { hall, prices, stages, ranks } from "./hub";
import { resources } from "./resources";
export function interact() {
  const { hubTarget } = useNet.getState();
  if (hubTarget == null) return false;
  if (hubTarget === "shop") useNet.setState({ tradeOpen: true });
  else send("poker", { op: "sit", table: hubTarget });
  return true;
}
export function closeSocial() {
  if (useNet.getState().poker) send("poker", { op: "leave" });
  useNet.setState({ tradeOpen: false });
}
export function HallSettings() {
  const center = useNet((s) => s.world.hall || hall);
  const [pos, set] = useState(center);
  useEffect(() => set(center), [center]);
  return (
    <details className="zone-panel">
      <summary>Покерный зал</summary>
      <p>
        3 стола · центр {center.x}, {center.z}
      </p>
      <div className="zone-fields">
        {["x", "z"].map((k) => (
          <label key={k}>
            {k.toUpperCase()}
            <input
              type="number"
              value={pos[k]}
              onChange={(e) => set({ ...pos, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <button
        onClick={() => useNet.setState({ focusZone: { ...center, r: 11 } })}
      >
        К залу
      </button>
      <button
        disabled={pos.x === "" || pos.z === ""}
        onClick={() => send("hall", { x: Number(pos.x), z: Number(pos.z) })}
      >
        Переместить зал
      </button>
    </details>
  );
}
export function Social() {
  const target = useNet((s) => s.hubTarget),
    coins = useNet((s) => s.bag.coin || 0),
    trade = useNet((s) => s.tradeOpen),
    game = useNet((s) => s.poker);
  const { t } = useTranslation();
  if (game) return <Poker game={game} />;
  return (
    <>
      <div className="cash">
        <span className="coin-space" />
        {coins}
      </div>
      {trade ? (
        <Trade />
      ) : (
        target != null && (
          <Action
            icon={target === "shop" ? "shop" : "poker"}
            className="hub-prompt"
            onClick={interact}
          >
            {target === "shop" ? t("Обмен") : t("За стол") + " " + (target + 1)}{" "}
            · E
          </Action>
        )
      )}
    </>
  );
}
function Trade() {
  const bag = useNet((s) => s.bag);
  const { t } = useTranslation(),
    goods = Object.keys(prices);
  const [item, select] = useState(() => goods.find((k) => bag[k]) || goods[0]),
    [qty, set] = useState(1);
  const max = Math.min(999, bag[item] || 0),
    count = Math.min(max, qty);
  function choose(k) {
    select(k);
    set(1);
  }
  return (
    <div className="exchange" role="dialog" aria-modal="true">
      <section>
        <header>
          <Mini icon="shop" />
          <h2>{t("Обмен")}</h2>
          <Mini icon="coin" />
          {bag.coin || 0}
          <button onClick={closeSocial}>×</button>
        </header>
        <main>
          {[false, true].map((seller) => (
            <div key={String(seller)}>
              <h3>{t(seller ? "Торговец" : "Инвентарь")}</h3>
              {goods.map((k) => (
                <button
                  key={k}
                  aria-pressed={k === item}
                  onClick={() => choose(k)}
                >
                  <Mini icon={k} />
                  <span>{t(resources[k][0])}</span>
                  <b>
                    {seller ? (
                      <>
                        {prices[k]} <Mini icon="coin" />
                      </>
                    ) : (
                      "×" + (bag[k] || 0)
                    )}
                  </b>
                </button>
              ))}
            </div>
          ))}
        </main>
        <div className="trade-total">
          <button disabled={count < 2} onClick={() => set(count - 1)}>
            −
          </button>
          {count}
          <button disabled={count >= max} onClick={() => set(count + 1)}>
            +
          </button>
          <button disabled={!count} onClick={() => set(max)}>
            {t("Все")}
          </button>
          <button
            className="confirm"
            disabled={!count}
            onClick={() => {
              send("trade", { item, count });
              set(1);
            }}
          >
            {t("Обменять")} · {count * prices[item]} <Mini icon="coin" />
          </button>
        </div>
      </section>
    </div>
  );
}
function Cards({ cards = [] }) {
  return (
    <span className="cards">
      {cards.map((c) => (
        <b className={c >= 13 && c < 39 ? "red-card" : ""} key={c}>
          {
            ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"][
              c % 13
            ]
          }
          <i>{"♠♥♦♣"[Math.floor(c / 13)]}</i>
        </b>
      ))}
    </span>
  );
}
function Poker({ game: g }) {
  const { t } = useTranslation();
  const [time, tick] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 200);
    return () => clearInterval(id);
  }, []);
  const self = g.seats[g.seat],
    due = g.stake - self.bet,
    mine = g.turn === g.seat;
  const remaining = Math.max(
    0,
    Math.ceil((g.until - time - useNet.getState().clockOffset) / 1000),
  );
  function move(op) {
    send("poker", { op, token: g.until, round: g.round });
  }
  return (
    <div className="poker-ui">
      <header>
        <Action icon="exit" onClick={closeSocial}>
          {t("Встать")}
        </Action>
        <strong>
          ♠ {g.index + 1} · {t(stages[g.stage])} · {t("Банк")} {g.pot}
        </strong>
        <button
          aria-label={t("По центру")}
          title={t("По центру")}
          onClick={() => useNet.setState({ centerLook: true })}
        >
          ◎
        </button>
        <b>{remaining} s</b>
      </header>
      <div className="opponents">
        {[3, 2, 1].map((offset) => {
          const i = (g.seat + offset) % 4,
            s = g.seats[i];
          return (
            <div className={g.turn === i ? "turn" : ""} key={i}>
              <strong>
                {g.dealer === i ? "ⓓ " : ""}
                {s.nick}
              </strong>
              <small>
                {s.stack} ·{" "}
                {s.fold ? t("Пас") : s.last ? t(s.last) + " " + s.bet : s.bet}
              </small>
              <Cards cards={s.cards} />
            </div>
          );
        })}
      </div>

      <div className="hand">
        {g.result ? (
          <Message icon="poker">
            {g.result.names.join(", ")} · {t("Банк")} {g.pot}
            {g.result.rank != null && " · " + t(ranks[g.result.rank])}
          </Message>
        ) : (
          <strong>
            {mine
              ? t("Ваш ход")
              : self.fold
                ? t("Пас")
                : g.seats[g.turn].nick + "…"}
          </strong>
        )}
        <div>
          <span>
            {t("Фишки")} {self.stack}
            <br />
            {t("Ставка")} {self.bet}
          </span>
        </div>
        <div>
          <button disabled={!mine} onClick={() => move("fold")}>
            {t("Пас")}
          </button>
          <button
            className="confirm"
            disabled={!mine}
            onClick={() => move("call")}
          >
            {due ? t("Колл") + " " + due : t("Чек")}
          </button>
          <button
            disabled={!mine || g.raises >= 3}
            onClick={() => move("raise")}
          >
            {t("Повысить")} +{g.stage < 2 ? 2 : 4}
          </button>
        </div>
      </div>
    </div>
  );
}
