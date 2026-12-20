import { getVolume, setVolume, playSound } from "./audio";
import { Message } from "./Messages";
import { count, skinsWith, housesWith, restoreHouse } from "./library";
import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import MenuScene from "./MenuScene";
import { Lobby } from "./Online";
import { standardSkin } from "./skin";
import { progressKey, servers, readLocal, writeLocal, notify } from "./network";
import { languages } from "./translation";
import "./menu.css";

const nav = ["Настройки", "Достижения", "Статистика", "Общий чат"],
  slides = ["Играть", "Редактор", "Мои работы"],
  categories = ["Персонаж", "Стройка", "Предметы"];
const modes = {
  battle: "Арена",
  football: "Футбол",
  floor: "Хрупкий пол",
  eggs: "Гоголь-моголь",
  jump: "Клуб прыгунов",
  race: "Покорение вершины",
};
function Stats({ badges }) {
  const { t, i18n } = useTranslation();
  const list = Object.entries(readLocal(progressKey, {})).sort(
    (a, b) => b[1].last - a[1].last,
  );
  if (badges)
    return (
      <table>
        <thead>
          <tr>
            <th>{t("Режим")}</th>
            <th>{t("Участие")}</th>
            <th>{t("Победа")}</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(modes).map(([id, title]) => (
            <tr key={id}>
              <td>{t(title)}</td>
              {["entries", "wins"].map((key) => (
                <td key={key}>
                  {list.some(([, s]) => s.modes[id]?.[key]) ? (
                    <b className="earned">★</b>
                  ) : (
                    "—"
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  return list.length ? (
    list.map(([url, s]) => (
      <div key={url}>
        <h3>
          {s.name} · {t("Входы")} {s.visits}
        </h3>
        <small>
          {url} · {new Date(s.last).toLocaleString(i18n.language)}
        </small>
        <table>
          <thead>
            <tr>
              {["Режим", "Входы", "Раунды", "Победы"].map((k) => (
                <th key={k}>{t(k)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(modes).map(([id, title]) => (
              <tr key={id}>
                <td>{t(title)}</td>
                {["entries", "rounds", "wins"].map((k) => (
                  <td key={k}>{s.modes[id]?.[k] || 0}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ))
  ) : (
    <p>{t("Пока пусто")}</p>
  );
}
const chatUrl =
  (import.meta.env.VITE_CHAT_URL || servers[0]).replace(/\/$/, "") +
  "/api/chat";
function Chat() {
  const { t } = useTranslation(),
    [nick, name] = useState(readLocal("tg.nick", "")),
    [text, type] = useState(""),
    [messages, set] = useState([]),
    [error, warn] = useState(""),
    log = useRef(),
    seq = useRef(0);
  async function sync(e) {
    e?.preventDefault();
    const id = ++seq.current;
    try {
      const r = await fetch(chatUrl, {
        method: e ? "POST" : "GET",
        body: e ? JSON.stringify({ nick, text }) : undefined,
        signal: AbortSignal.timeout(6000),
      });
      if (!r.ok)
        return warn(r.status === 429 ? "Подождите секунду" : "Нет связи");
      const data = await r.json();
      if (e) {
        type((current) => (current === text ? "" : current));
        writeLocal("tg.nick", JSON.stringify(nick));
      }
      if (id === seq.current || e) {
        set(data.messages);
        warn("");
      }
    } catch {
      warn("Нет связи");
    }
  }
  useEffect(() => {
    sync();
    const timer = setInterval(() => sync(), 2000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    log.current.scrollTop = log.current.scrollHeight;
  }, [messages.at(-1)?.time]);
  return (
    <form onSubmit={sync}>
      <small>{t("История очищается в 00:00 UTC")}</small>
      <div className="chat-log" ref={log}>
        {messages.map((m, i) => (
          <Message key={i} icon="info">
            <small>
              {new Date(m.time).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </small>{" "}
            <b>{m.nick}</b> {m.text}
          </Message>
        ))}
      </div>
      {error && <Message icon="error">{t(error)}</Message>}
      <input
        aria-label={t("Ник")}
        placeholder={t("Ник")}
        value={nick}
        maxLength={24}
        onChange={(e) => name(e.target.value)}
      />
      <div className="menu-row">
        <input
          aria-label={t("Сообщение")}
          placeholder={t("Сообщение")}
          maxLength={400}
          value={text}
          onChange={(e) => type(e.target.value)}
        />
        <button disabled={!nick.trim() || !text.trim()}>
          {t("Отправить")}
        </button>
      </div>
    </form>
  );
}
function Arrows({ move, disabled, label }) {
  const { t } = useTranslation();
  return [-1, 1].map((n) => (
    <button
      key={n}
      className={"turn " + (n > 0 ? "next" : "prev")}
      disabled={disabled}
      onClick={() => move(n)}
      aria-label={label + " · " + t(n > 0 ? "Далее" : "Назад")}
    >
      <svg width="26" height="26" viewBox="0 0 24 24">
        <path
          d="M9 5l7 7-7 7"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  ));
}
function Popup({ title, close, children }) {
  const { t } = useTranslation(),
    ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      className="menu-popup"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-label={t(title)}
    >
      <div>
        <button className="dismiss" aria-label={t("Закрыть")} onClick={close}>
          ×
        </button>
        <h2>{t(title)}</h2>
        {children}
      </div>
    </dialog>
  );
}
const stars = Array.from({ length: 320 }, (_, i) => (
  <i
    key={i}
    style={{
      left: ((i * 137.519) % 100) + "%",
      top: Math.sin(i * 42) * 49 + 50 + "%",
      opacity: 0.2 + (i % 7) * 0.11,
      width: i % 19 ? (i % 3) + 1 : 5,
    }}
  />
));

function Volume() {
  const { t } = useTranslation();
  const [value, set] = useState(getVolume);
  useEffect(() => {
    const sync = () => set(getVolume());
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const preview = () => playSound("ui.preview", { gain: 0.84 });
  return (
    <div className="volume-control">
      <label htmlFor="volume">{t("Громкость звуков")}</label>
      <output htmlFor="volume">{value}%</output>
      <input
        id="volume"
        type="range"
        min="0"
        max="100"
        step="1"
        value={value}
        style={{ "--level": value + "%" }}
        onChange={(e) => {
          const n = e.currentTarget.valueAsNumber;
          set(n);
          setVolume(n);
        }}
        onPointerUp={preview}
        onKeyUp={preview}
      />
      <button
        type="button"
        disabled={!value}
        onClick={preview}
        title={t("Прослушать")}
        aria-label={t("Прослушать")}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" />
          {value ? (
            <>
              <path d="M16 9q3 3 0 6" />
              {value > 50 && <path d="M19 6q6 6 0 12" />}
            </>
          ) : (
            <path d="m16 10 5 5m0-5-5 5" />
          )}
        </svg>
      </button>
    </div>
  );
}
export default function Menu({
  model,
  house,
  onSelect,
  openEditor,
  slide,
  change,
}) {
  const { t, i18n } = useTranslation();
  const [panel, show] = useState(null),
    [idx, choose] = useState(0),
    [cat, category] = useState(0);
  const [skins] = useState(() => [standardSkin, ...skinsWith(model)]);
  const skinName = (i) =>
    i ? t("Моя модель") + " " + i : t("Стандартный скин");
  const rows = [
    skins.slice(1).map((m, i) => ({ name: skinName(i + 1), model: m })),
    panel === slides[2] && cat === 1
      ? housesWith(house).map((boxes, i) => ({
          name: t("Дом") + " " + (i + 1),
          boxes,
        }))
      : [],
    readLocal("tg.items.v1", []).map((entry) => ({
      ...entry,
      model: { item: entry.cells },
    })),
  ][cat];
  return (
    <div className="launch">
      <div className="stars">{stars}</div>
      <div className="horizon" />
      <div className="menu-top">
        {nav.map((k, i) => (
          <button key={k} aria-label={t(k)} onClick={() => show(k)}>
            <i id={"art-" + i} />
            {i ? t(k) : null}
          </button>
        ))}
      </div>
      <div className="selector worlds">
        <Arrows label={t("Режим")} move={(n) => change((slide + n + 3) % 3)} />
        <button
          className="planet"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => {
            onSelect(idx ? skins[idx] : null);
            show(slides[slide]);
          }}
          aria-label={t(slides[slide])}
        >
          <i id="art-main" />
        </button>
        <button
          className="launch-action"
          onClick={() => {
            onSelect(idx ? skins[idx] : null);
            show(slides[slide]);
          }}
        >
          <svg
            width="25"
            height="25"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <path d="M8 8l13 6-6 1 4 5-2 2-5-5-2 5zM4 4l1 1M9 2v2M2 9h2M14 5l1-1M4 15l1-1" />
          </svg>
          {t(slides[slide])}
        </button>
        <div className="dots">
          {slides.map((k, i) => (
            <i key={k} className={i === slide ? "on" : ""} />
          ))}
        </div>
      </div>
      <div className="selector mascot">
        <Arrows
          label={t("Персонаж")}
          disabled={skins.length === 1}
          move={(n) => choose((idx + n + skins.length) % skins.length)}
        />
        <i id="art-skin" />
        <strong>{skinName(idx)}</strong>
      </div>
      <MenuScene slide={slide} model={skins[idx]} />
      {panel && (
        <Popup
          title={panel === slides[0] ? "Выбор сервера" : panel}
          close={() => show(null)}
        >
          {panel === slides[0] ? (
            <Lobby />
          ) : panel === slides[1] ? (
            categories.map((k, i) => (
              <button
                className="menu-option"
                key={k}
                onClick={() => openEditor(i)}
              >
                {t(k)} ›
              </button>
            ))
          ) : panel === slides[2] ? (
            <>
              <div className="menu-row">
                {categories.map((k, i) => (
                  <button
                    key={k}
                    aria-pressed={i === cat}
                    onClick={() => category(i)}
                  >
                    {t(k)}
                  </button>
                ))}
              </div>
              {rows.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>{t(categories[cat])}</th>
                      <th>{t("Блоков")}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((entry, i) => (
                      <tr key={i}>
                        <td>{entry.name}</td>
                        <td>
                          {entry.boxes
                            ? entry.boxes.reduce(
                                (n, b) => n + b.w * b.h * b.d,
                                0,
                              )
                            : count(entry.model)}
                        </td>
                        <td>
                          <button
                            onClick={() =>
                              openEditor(
                                cat,
                                entry.boxes
                                  ? { model: restoreHouse(entry.boxes) }
                                  : entry,
                              )
                            }
                          >
                            {t("Открыть")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>{t("Пока пусто")}</p>
              )}
            </>
          ) : panel === nav[0] ? (
            <>
              <Volume />
              <small>{t("Язык")}</small>
              {Object.entries(languages).map(([code, name]) => (
                <button
                  key={code}
                  className="menu-option"
                  aria-pressed={code === i18n.language}
                  onClick={() => i18n.changeLanguage(code)}
                >
                  {name}
                </button>
              ))}
            </>
          ) : panel === nav[3] ? (
            <Chat />
          ) : (
            <Stats badges={panel === nav[1]} />
          )}
        </Popup>
      )}
    </div>
  );
}
