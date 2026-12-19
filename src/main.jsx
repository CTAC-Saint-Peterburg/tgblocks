import MotionEditor from "./MotionEditor";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button, ThemeProvider, createTheme } from "@mui/material";
import styled from "@emotion/styled";
import Menu from "./Menu";
import { archive, archiveHouses } from "./library";
import { useTranslation } from "react-i18next";
import { Icon, Cube, Figure, Skeleton } from "./Art";
import Scene from "./Scene";
import Game from "./Game";
import { loadModel } from "./load";
import { useEditor, useHouse, useBuilding } from "./store";
import { housePart } from "./house";
import { parts } from "./model";
import "./style.css";
import { admin, useNet, writeLocal, send } from "./network";
import { Alerts, items, saveItem } from "./Online";
import { useItem, itemPart } from "./store";
import Admin from "./Admin";
import "./online.css";

const theme = createTheme({
  palette: { mode: "dark", primary: { main: "#ac91ff" } },
  typography: { fontFamily: "Inter, Arial, sans-serif" },
});
const SaveButton = styled(Button)({
  background: "#b69afa",
  color: "#211a32",
  textTransform: "none",
  fontSize: 13,
  fontWeight: 700,
  borderRadius: 8,
  padding: "10px 16px",
  gap: 9,
  "&:hover": { background: "#c5afff" },
});
function Tool({ icon, label, onClick, active, disabled }) {
  return (
    <button
      className={"tool " + (active ? "active" : "")}
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name={icon} />
    </button>
  );
}
function App() {
  const inMatch = useNet((s) => s.arena?.mode);
  const [motion, setMotion] = useState({}),
    [editing, edit] = useState(false);
  const [building, setBuilding] = useState(false);
  const id = useNet((s) => s.id),
    item = useItem(),
    isItem = building === "item",
    [itemName, setItemName] = useState("");
  const character = useEditor(),
    house = useHouse(),
    saved = useBuilding();
  const [session] = useState(() => ({
    position: [0, 0, 0],
    yaw: 0,
    pitch: 0.12,
    distance: 6.3,
  }));
  const s = isItem ? item : building ? house : character,
    part = isItem
      ? itemPart
      : building
        ? housePart
        : parts.find((p) => p[0] === s.id),
    dims = part[2],
    count = Object.values(s.model).reduce(
      (n, c) => n + Object.keys(c).length,
      0,
    );
  const [tab, setTab] = useState("game"),
    [skin, setSkin] = useState("standard"),
    [selected, select] = useState(null),
    [slide, change] = useState(0);
  async function openFile(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const model = await loadModel(file),
        state = useEditor.getState();
      archive(state.model);
      state.change({
        model,
        past: [...state.past.slice(-99), state.model],
        future: [],
        id: "head",
        layer: 0,
      });
      archive(model);
      select(null);
      setSkin("custom");
      message(t("Модель открыта"));
    } catch {
      message(
        t("Не удалось открыть файл. Выберите GLB, сохранённый в TG Blocks."),
      );
    } finally {
      setBusy(false);
    }
  }
  const [msg, message] = useState(""),
    [busy, setBusy] = useState(false),
    { t } = useTranslation();
  useEffect(() => {
    if (msg) {
      const timer = setTimeout(() => message(""), 3800);
      return () => clearTimeout(timer);
    }
  }, [msg]);
  async function download() {
    if (isItem) {
      if (!count || !itemName.trim())
        return message(t("Укажите название и добавьте блоки"));
      try {
        saveItem(itemName.trim(), item.model.item, motion);
        message(t("Предмет сохранён"));
      } catch {
        message(t("Не хватает места для предмета"));
      }
      return;
    }
    if (building) {
      try {
        archiveHouses(saved.cells);
        saved.save(house.model.house);
        if (id && useNet.getState().world.houses.some((h) => h.owner === id))
          send("updateHouse", { cells: house.model.house });
        message(t("Дом сохранён в этом браузере"));
      } catch {
        message(t("Не удалось сохранить дом в этом браузере"));
      }
      return;
    }
    if (!count) {
      message(t("Добавьте хотя бы один блок для сохранения"));
      return;
    }
    setBusy(true);
    try {
      const { save } = await import("./save");
      await save(s.model);
      archive(s.model);
      message(t("Файл GLB готов к скачиванию"));
    } catch {
      message(t("Не удалось сохранить модель. Попробуйте ещё раз."));
    } finally {
      setBusy(false);
    }
  }
  if (!id && tab === "game")
    return (
      <Menu
        model={character.model}
        house={saved.cells}
        slide={slide}
        change={change}
        onSelect={(m) => {
          select(m);
          setSkin(m ? "custom" : "standard");
        }}
        openEditor={(i, entry) => {
          setTab("editor");
          setBuilding([false, true, "item"][i]);
          edit(false);
          select(null);
          if (!entry) return;
          if (i === 0) archive(character.model);
          const store = [character, house, item][i];
          store.change({
            model: entry.model,
            layer: 0,
            past: [...store.past.slice(-10), store.model],
            future: [],
          });
          if (i === 2) {
            setMotion({ tool: entry.tool, clips: entry.clips });
            setItemName(entry.name);
          }
        }}
      />
    );
  return (
    <>
      <header>
        <div className="brand">
          <div className="brand-icon">
            <Cube size={29} color="#c3a9ff" />
          </div>
          TG<span>Blocks</span>
        </div>
        <i className="divider" />
        <div className="app-tabs">
          {[
            ["game", id ? t("Игра") : t("Меню")],
            ["editor", t("Редактор")],
          ].map(([id, title]) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={(e) => {
                setTab(id);
                message("");
                if (e.detail) e.currentTarget.blur();
              }}
            >
              {title}
            </button>
          ))}
        </div>
        {tab === "editor" && (
          <div className="top-actions">
            {!building && (
              <label className="file-open">
                {t("Открыть GLB")}
                <input
                  type="file"
                  disabled={busy}
                  accept=".glb"
                  onChange={openFile}
                />
              </label>
            )}
            <Tool
              icon="undo"
              label={t("Отменить")}
              disabled={!s.past.length}
              onClick={s.undo}
            />
            <Tool
              icon="redo"
              label={t("Повторить")}
              disabled={!s.future.length}
              onClick={s.redo}
            />
            <i className="divider" />
            <SaveButton disabled={busy} onClick={download}>
              <Icon name="save" />
              {isItem
                ? t("Сохранить предмет")
                : building
                  ? t("Сохранить дом")
                  : t(busy ? "Сохранение…" : "Сохранить GLB")}
            </SaveButton>
          </div>
        )}
      </header>
      {tab === "editor" && (
        <div className="editor-modes">
          <div className="app-tabs">
            <button aria-pressed={!building} onClick={() => setBuilding(false)}>
              {t("Персонаж")}
            </button>
            <button
              aria-pressed={building === true}
              onClick={() => setBuilding(true)}
            >
              {t("Стройка")}
            </button>
            <button aria-pressed={isItem} onClick={() => setBuilding("item")}>
              {t("Предметы")}
            </button>
          </div>
          {building === true && (
            <span role="status">
              {saved.cells === house.model.house
                ? t("Дом сохранён")
                : t("Есть изменения")}
            </span>
          )}
        </div>
      )}
      {tab === "game" ? (
        <Game
          session={session}
          model={selected || character.model}
          custom={Object.values(selected || character.model).some(
            (c) => Object.keys(c).length > 0,
          )}
          skin={skin}
          onSkin={setSkin}
        />
      ) : (
        <main>
          <aside>
            {building ? (
              <section className="panel house-tools">
                <h2>
                  <Icon name="box" />
                  {isItem ? t("Предмет") : t("Постройка")}
                </h2>
                {isItem && (
                  <>
                    <input
                      aria-label={t("Название предмета")}
                      placeholder={t("Название предмета")}
                      maxLength={32}
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                    />
                    <select
                      aria-label={t("Открыть предмет")}
                      value="__choose__"
                      onChange={(e) => {
                        const entry = items().find(
                          (i) => i.name === e.target.value,
                        );
                        setMotion({ tool: entry?.tool, clips: entry?.clips });
                        setItemName(entry?.name || "");
                        s.change({
                          model: { item: entry?.cells || {} },
                          layer: 0,
                          past: [],
                          future: [],
                        });
                      }}
                    >
                      <option value="__choose__" disabled>
                        {t("Открыть предмет")}
                      </option>
                      <option value="">{t("Новый предмет")}</option>
                      {items().map((i) => (
                        <option key={i.name}>{i.name}</option>
                      ))}
                    </select>
                    <button
                      className="motion-open"
                      disabled={!count}
                      onClick={() => edit(true)}
                    >
                      {t("Анимация и действия")}
                    </button>
                    {editing && (
                      <MotionEditor
                        cells={item.model.item}
                        motion={motion}
                        close={() => edit(false)}
                        apply={(m) => {
                          setMotion(m);
                          edit(false);
                        }}
                      />
                    )}
                  </>
                )}
                <label htmlFor="house-layer">
                  {t("Рабочий слой")}{" "}
                  <strong>
                    {s.layer + 1} / {dims[1]}
                  </strong>
                </label>
                <input
                  id="house-layer"
                  type="range"
                  min="0"
                  max={dims[1] - 1}
                  value={s.layer}
                  onChange={(e) => s.change({ layer: Number(e.target.value) })}
                />
                <h3>{t("Материалы")}</h3>
                <div className="house-colors">
                  {[
                    "#d9e1eb",
                    "#8794ae",
                    "#4e879f",
                    "#cd855d",
                    "#637182",
                    "#73daca",
                  ].map((c) => (
                    <button
                      key={c}
                      title={c}
                      aria-label={"Материал " + c}
                      onClick={() => s.change({ color: c })}
                    >
                      <Cube color={c} size={25} />
                    </button>
                  ))}
                </div>
                <button
                  className="empty-house"
                  disabled={!count}
                  onClick={() =>
                    s.change({
                      model: { [s.id]: {} },
                      past: [...s.past.slice(-11), s.model],
                      future: [],
                    })
                  }
                >
                  {t("Очистить площадку")}
                </button>
              </section>
            ) : (
              <>
                <section className="panel parts">
                  <h2>
                    <Icon name="parts" />
                    {t("Части тела")}
                  </h2>
                  <div className="portrait">
                    <div className="rings" />
                    <Figure selected={s.id} />
                  </div>
                  <nav>
                    {parts.map(([id, name, size]) => (
                      <button
                        key={id}
                        className={s.id === id ? "selected" : ""}
                        aria-pressed={s.id === id}
                        onClick={() => s.choose(id)}
                      >
                        <Figure selected={id} tiny />
                        <span>{t(name)}</span>
                        <small>{size.join("×")}</small>
                      </button>
                    ))}
                  </nav>
                </section>
                <section className="panel animation">
                  <h2>
                    <Icon name="motion" />
                    {t("Анимация")} <em>{t("Эскиз")}</em>
                  </h2>
                  <div className="rig">
                    <Skeleton />
                  </div>
                </section>
              </>
            )}
          </aside>
          <section className="panel workspace">
            <div className="scene-title">
              <div className="title-icon">
                <Icon name="box" size={23} />
              </div>
              <div>
                <h1>{t(part[1])}</h1>
                <p>{t("Рабочая область")}</p>
              </div>
              <span className="dimension">
                <Icon name="grid" size={13} />
                {dims.join(" × ")}
              </span>
            </div>
            <div className="viewport">
              <Scene key={String(building)} building={building} />
              <div className="view-label">
                <b /> {t("Ортография")} <span>/</span> 3D
              </div>
              <div className="palette">
                <h3>
                  <Icon name="palette" size={15} />
                  {t("Цвет блока")}
                </h3>
                <div className="swatches">
                  {s.recent.map((c) => (
                    <button
                      key={c}
                      title={c}
                      aria-label={"Цвет " + c}
                      className={s.color === c ? "chosen" : ""}
                      onClick={() => s.change({ color: c })}
                    >
                      <Cube color={c} size={26} />
                    </button>
                  ))}
                  <label
                    title={t("Выбрать свой цвет")}
                    className={
                      "picker " + (!s.recent.includes(s.color) ? "chosen" : "")
                    }
                  >
                    <Icon name="plus" size={17} />
                    <input
                      aria-label={t("Произвольный цвет")}
                      type="color"
                      value={s.color}
                      onChange={(e) => s.change({ color: e.target.value })}
                    />
                  </label>
                </div>
                <div className="hex">
                  <b style={{ background: s.color }} />
                  {s.color.toUpperCase()}
                </div>
              </div>
              <div className="toolrow">
                <div className="toolgroup modes">
                  <button
                    className={s.mode === "add" ? "active" : ""}
                    onClick={() => s.change({ mode: "add" })}
                  >
                    <Icon name="box" />
                    {t("Блок")}
                  </button>
                  <button
                    className={s.mode === "remove" ? "active" : ""}
                    onClick={() => s.change({ mode: "remove" })}
                  >
                    <Icon name="eraser" />
                    {t("Ластик")}
                  </button>
                </div>
                <div className="toolgroup zoom">
                  <Tool
                    label={t("Уменьшить")}
                    icon="minus"
                    disabled={s.zoom <= 0.6}
                    onClick={() =>
                      s.change({ zoom: Math.max(0.6, s.zoom - 0.2) })
                    }
                  />
                  <span>{Math.round(s.zoom * 100)}%</span>
                  <Tool
                    label={t("Увеличить")}
                    icon="plus"
                    disabled={s.zoom >= (building ? 8 : 2)}
                    onClick={() =>
                      s.change({
                        zoom: Math.min(building ? 8 : 2, s.zoom + 0.2),
                      })
                    }
                  />
                  <Tool
                    label={t("Исходный вид")}
                    icon="focus"
                    onClick={() => s.change({ zoom: 1, view: s.view + 1 })}
                  />
                </div>
              </div>
            </div>
            <div className="scene-foot">
              <div className="layers">
                <Icon name="layer" size={16} />
                {t("Слой")}{" "}
                <Tool
                  icon="minus"
                  label={t("Слой ниже")}
                  disabled={!s.layer}
                  onClick={() => s.change({ layer: s.layer - 1 })}
                />
                <strong>
                  {s.layer + 1} / {dims[1]}
                </strong>
                <Tool
                  icon="plus"
                  label={t("Слой выше")}
                  disabled={s.layer === dims[1] - 1}
                  onClick={() => s.change({ layer: s.layer + 1 })}
                />
              </div>
              <span>
                <b className="mint" />
                {t("Блоков")} <strong>{count}</strong>
              </span>
            </div>
          </section>
        </main>
      )}
      <footer>
        <span>
          <Icon name="mouse" size={15} />
          {tab === "game"
            ? inMatch === "race"
              ? t("Покорение вершины · Пробел — прыжок · E — схватить корону")
              : inMatch === "jump"
                ? t(
                    "Клуб прыгунов · Пробел — высокий прыжок · C или Shift — присесть",
                  )
                : inMatch === "eggs"
                  ? t(
                      "Гоголь-моголь · E — взять или положить яйцо · Пробел — прыжок",
                    )
                  : inMatch === "floor"
                    ? t("Хрупкий пол · WASD — движение · Пробел — прыжок")
                    : inMatch === "football"
                      ? t(
                          "WASD — движение · Пробел — прыжок · Толкайте мяч в чужие ворота",
                        )
                      : inMatch
                        ? t(
                            "1–5 — предмет · F — огонь · R — перезарядка · Пробел — прыжок",
                          )
                        : t("WASD — движение · V — вид · E — вызвать дом")
            : t("Клик — действие · Перетаскивание — вращение")}
        </span>
        <span>
          TG BLOCKS <i /> V4.5
        </span>
      </footer>
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <ThemeProvider theme={theme}>
    {admin ? <Admin /> : <App />}
    <Alerts />
  </ThemeProvider>,
);
