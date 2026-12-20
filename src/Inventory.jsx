import { Mini, Message, Action } from "./Messages";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { items, Preview } from "./Online";
import { parts } from "./model";
import { Cube } from "./Art";
import {
  useNet,
  send,
  readLocal,
  writeLocal,
  spawnItem,
  notify,
} from "./network";
import { fieldTools } from "./fieldModels";
import { gear, resources, toolNames, kinds } from "./resources";
import "./inventory.css";

const tabs = ["Ингредиенты", "Награды", "Мои предметы", "Персонаж", "Одежда"];
const profileKey = "tg.loadout.v1";
function save(profile) {
  useNet.setState({ profile });
  try {
    writeLocal(profileKey, JSON.stringify(profile));
  } catch {
    notify("Нет места для инвентаря");
  }
}
const initial = readLocal(profileKey, {
  slots: ["drill", "rod", null, null],
  wear: [],
});
useNet.setState({ profile: initial });
export function selectSlot(i) {
  const { activeSlot, profile } = useNet.getState();
  const next = activeSlot === i ? -1 : i;
  useNet.setState({ activeSlot: next });
  const id = profile.slots[next];
  if (id?.startsWith("gear:")) {
    const slot = id.slice(5);
    const wear = profile.wear.includes(slot)
      ? profile.wear.filter((s) => s !== slot)
      : [...profile.wear, slot];
    save({ ...profile, wear });
  }
  send("hand", { tool: Object.hasOwn(fieldTools, id) ? id : null });
}
export function activateSlot(session) {
  const { activeSlot, profile } = useNet.getState();
  const key = profile.slots[activeSlot];
  if (key?.startsWith("item:")) {
    const entry = items().find((i) => i.name === key.slice(5));
    if (entry) {
      place(entry, session);
      return true;
    }
  }
  return false;
}
function place(item, session) {
  const [x, , z] = session.position,
    d = Math.max(
      1.5,
      Math.min(5, 2.3 / Math.tan(Math.max(0.01, session.pitch))),
    );
  spawnItem(item, x - Math.sin(session.yaw) * d, z - Math.cos(session.yaw) * d);
}
function Icon({ entry }) {
  if (!entry) return null;
  if (entry.id === "coin") return <Mini icon="coin" />;
  return entry.slot ? (
    <svg viewBox="0 0 24 24" width={34} height={34} fill={entry.color}>
      <path
        d={
          {
            head: "M2 5h20v14h-5V11H7v8H2Z",
            body: "M2 4h6v4h8V4h6v17H2Z",
            arms: "M1 6h7v4h3v10H1ZM16 6h7v14H13V10h3Z",
            legs: "M2 5h7v10h2v5H2ZM14 5h7v10h2v5h-9Z",
          }[entry.slot]
        }
      />
    </svg>
  ) : entry.cells ? (
    <Preview cells={entry.cells} />
  ) : (
    <Cube color={entry.color} size={36} />
  );
}
function Character({ model, wear }) {
  const voxels = useMemo(() => {
    const front = new Map();
    for (const [id, , [w, h], [cx, cy]] of parts)
      for (const [key, c] of Object.entries(model[id] || {})) {
        const [a, b, z] = key.split(",").map(Number),
          x = 8 + cx - w / 2 + a,
          y = 31 - cy + h / 2 - b,
          k = x + "," + y;
        if (!front.has(k) || front.get(k).z < z) front.set(k, { x, y, z, c });
      }
    return [...front.values()];
  }, [model]);
  return (
    <svg className="bag-skin" viewBox="-1 -2 18 35" shapeRendering="crispEdges">
      {voxels.map(({ x, y, c }, i) => (
        <rect key={i} x={x} y={y} width="1" height="1" fill={c} />
      ))}
      {wear.includes("head") && <path d="M3 -1h10v3H3z" fill={gear.head[1]} />}
      {wear.includes("body") && <path d="M4 8h8v9H4z" fill={gear.body[1]} />}
      {wear.includes("arms") && (
        <path d="M0 16h4v4H0zM12 16h4v4h-4z" fill={gear.arms[1]} />
      )}
      {wear.includes("legs") && <path d="M4 28h8v4H4z" fill={gear.legs[1]} />}
    </svg>
  );
}
export function Inventory({ session, model }) {
  const { t } = useTranslation();
  const open = useNet((s) => s.inventoryOpen),
    bag = useNet((s) => s.bag),
    profile = useNet((s) => s.profile),
    active = useNet((s) => s.activeSlot);
  const [tab, go] = useState(2),
    [selected, pick] = useState(null),
    [page, setPage] = useState(0),
    [drag, setDrag] = useState(null);
  const pointer = useRef(),
    dialog = useRef();
  const toggle = (v) => {
    useNet.setState({ inventoryOpen: v });
    pick(null);
    setDrag(null);
  };
  useEffect(() => {
    send("wear", { parts: profile.wear });
  }, [profile.wear]);
  useEffect(() => {
    if (open) dialog.current.showModal();
    return () => {
      pointer.current = null;
    };
  }, [open]);
  const categories = useMemo(() => {
    const all = [[], [], [], [], []];
    for (const [id, count] of Object.entries({ coin: 0, ...bag })) {
      if (!count && id !== "coin") continue;
      const slot = id.startsWith("gear:") ? id.slice(5) : null,
        def = slot ? gear[slot] : resources[id];
      if (def)
        all[slot ? 4 : id === "prism" ? 1 : 0].push({
          id,
          name: def[0],
          color: def[1],
          count,
          slot,
        });
    }
    all[2] = [
      ...Object.entries(fieldTools).map(([id, obj]) => ({
        id,
        cells: obj.cells,
        name: toolNames[id],
      })),
      ...items().map((item) => ({
        ...item,
        name: item.builtin ? item.name.split(" · ").at(-1) : item.name,
        id: "item:" + item.name,
      })),
    ];
    all[3] = all[4].filter((item) => profile.wear.includes(item.slot));
    return all;
  }, [bag, open, profile.wear]);
  const catalog = new Map(categories.flat().map((e) => [e.id, e]));
  const chosen = catalog.get(selected);
  function assign(i, id) {
    if (!catalog.has(id)) return;
    const slots = profile.slots.slice(),
      old = slots.indexOf(id);
    if (old !== -1) slots[old] = slots[i];
    slots[i] = id;
    save({ ...profile, slots });
    pick(null);
    if (active === i || active === old) selectSlot(active);
  }
  function equip(slot, entry) {
    if (entry && entry.slot !== slot) return;
    const wear = profile.wear.filter((s) => s !== slot);
    if (entry && !profile.wear.includes(slot)) wear.push(slot);
    save({ ...profile, wear });
    pick(null);
  }
  function bar(edit) {
    return (
      <div className={"quick-slots" + (edit ? " editing" : "")}>
        {profile.slots.map((id, i) => {
          const entry = catalog.get(id);
          return (
            <button
              key={i}
              onPointerDown={(e) => {
                if (edit && entry) begin(e, entry.id);
              }}
              onPointerMove={move}
              onPointerUp={(e) => {
                if (pointer.current && drag) end(e);
                else pointer.current = null;
              }}
              data-quick={i}
              aria-pressed={active === i}
              title={entry ? t(entry.name) : String(i + 1)}
              onClick={(e) => {
                e.currentTarget.blur();
                if (!edit) selectSlot(i);
                else if (chosen) assign(i, selected);
                else if (entry) pick(entry.id);
              }}
            >
              <small>{i + 1}</small>
              <Icon entry={entry} />
              {entry?.count != null && <b>{entry.count}</b>}
            </button>
          );
        })}
      </div>
    );
  }
  function begin(e, id) {
    if (!id || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current = { x: e.clientX, y: e.clientY, id };
  }
  function move(e) {
    const src = pointer.current;
    if (src && Math.hypot(src.x - e.clientX, src.y - e.clientY) > 7)
      setDrag({ id: src.id, x: e.clientX, y: e.clientY });
  }
  function end(e) {
    const src = pointer.current;
    pointer.current = null;
    setDrag(null);
    if (!src) return;
    const target = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest("[data-quick],[data-wear]");
    if (target?.dataset.quick != null) assign(+target.dataset.quick, src.id);
    else if (target?.dataset.wear)
      equip(target.dataset.wear, catalog.get(src.id));
    else pick(src.id === selected ? null : src.id);
  }
  const entries = categories[tab],
    max = Math.max(1, Math.ceil(entries.length / 27));
  return (
    <>
      <div className="inventory">
        <button
          title={t("Инвентарь")}
          aria-label={t("Инвентарь")}
          onClick={() => toggle(true)}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            stroke="currentColor"
            fill="none"
            strokeWidth="1.8"
          >
            <rect x="4" y="5" width="16" height="17" rx="4" fill="#8061cf" />
            <path d="M9 5V2h6v3M7 20v-7h10v7M8 9h8M8 16h8" />
          </svg>
          <span>{t("Инвентарь")}</span>
        </button>
      </div>
      {bar(false)}
      {open && (
        <dialog
          ref={dialog}
          className="bag-panel"
          onCancel={() => toggle(false)}
          aria-label={t("Инвентарь")}
        >
          <div className="bag-inner">
            <div className="bag-heading">
              <h2>
                <Cube size={30} color="#c5afff" />
                {t("Инвентарь")}
              </h2>
              <button aria-label={t("Закрыть")} onClick={() => toggle(false)}>
                ×
              </button>
            </div>
            <div className="bag-tabs">
              {tabs.map((k, i) => (
                <button
                  key={k}
                  aria-pressed={tab === i}
                  onClick={() => {
                    go(i);
                    setPage(0);
                    pick(null);
                  }}
                >
                  {t(k)}
                </button>
              ))}
            </div>
            {tab === 3 && (
              <div className="bag-doll">
                <Character model={model} wear={profile.wear} />
                <div>
                  {t("Персонаж")} · {profile.wear.length}/4
                  <br />
                  {t("Ингредиенты")} ·{" "}
                  {categories[0].reduce((n, e) => n + e.count, 0)}
                </div>
              </div>
            )}
            {tab === 4 && (
              <div className="bag-doll">
                <div className="suit">
                  {[...Object.entries(gear), ["arms", gear.arms]].map(
                    ([slot, [label, color]], index) => (
                      <button
                        key={index}
                        data-wear={slot}
                        aria-pressed={profile.wear.includes(slot)}
                        onClick={() => equip(slot, chosen)}
                      >
                        {profile.wear.includes(slot) ? (
                          <Cube color={color} size={25} />
                        ) : (
                          t(label)
                        )}
                      </button>
                    ),
                  )}
                </div>
                <div>
                  {t("Одежда")} · {profile.wear.length}/4
                  <br />
                  <small>{t("Выберите вещь и часть тела")}</small>
                </div>
              </div>
            )}
            <div className="bag-grid">
              {Array.from({ length: 27 }, (_, i) => {
                const entry = entries[i + page * 27];
                return (
                  <button
                    key={i}
                    disabled={!entry}
                    aria-pressed={!!entry && selected === entry.id}
                    title={entry ? t(entry.name) : ""}
                    onPointerDown={(e) => begin(e, entry?.id)}
                    onPointerMove={move}
                    onPointerUp={end}
                    onPointerCancel={() => {
                      pointer.current = null;
                      setDrag(null);
                    }}
                    onClick={(e) => {
                      if (!e.detail) pick(entry.id);
                    }}
                  >
                    <Icon entry={entry} />
                    {entry && (
                      <span>
                        {entry.id.startsWith("item:") && !entry.builtin
                          ? entry.name
                          : t(entry.name)}
                      </span>
                    )}
                    {entry?.count != null && <b>{entry.count}</b>}
                  </button>
                );
              })}
            </div>
            <div className="bag-tools">
              {max > 1 && (
                <>
                  <button disabled={!page} onClick={() => setPage(page - 1)}>
                    ‹
                  </button>
                  {page + 1}/{max}
                  <button
                    disabled={page + 1 >= max}
                    onClick={() => setPage(page + 1)}
                  >
                    ›
                  </button>
                </>
              )}
              <span>
                {chosen
                  ? t(chosen.name)
                  : t("Перетащите предмет в быстрый слот")}
              </span>
              {chosen?.slot && (
                <button onClick={() => equip(chosen.slot, chosen)}>
                  {t(profile.wear.includes(chosen.slot) ? "Снять" : "Надеть")}
                </button>
              )}
              {chosen?.id.startsWith("item:") && (
                <button
                  onClick={() => {
                    place(chosen, session);
                    toggle(false);
                  }}
                >
                  {t("Разместить")}
                </button>
              )}
              {chosen && profile.slots.includes(selected) && (
                <button
                  onClick={() => {
                    if (profile.slots[active] === selected) selectSlot(active);
                    save({
                      ...profile,
                      slots: profile.slots.map((k) =>
                        k === selected ? null : k,
                      ),
                    });
                    pick(null);
                  }}
                >
                  {t("Убрать")}
                </button>
              )}
            </div>
            {bar(true)}
            {drag && (
              <div className="bag-ghost" style={{ left: drag.x, top: drag.y }}>
                <Icon entry={catalog.get(drag.id)} />
              </div>
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
export function FieldStatus({ session }) {
  const { t } = useTranslation();
  const label = useNet((s) => s.harvestLabel),
    below = useNet((s) => s.underground),
    scan = useNet((s) => s.scan),
    cast = useNet((s) => s.players.find((p) => p.id === s.id)?.cast?.bite);
  const [time, tick] = useState(0);
  useEffect(() => {
    if (!scan && !cast) return;
    const id = setInterval(() => tick(Date.now()), 130);
    return () => clearInterval(id);
  }, [scan, cast]);
  const state = useNet.getState(),
    kind = Object.keys(kinds)[scan - 1];
  const [x, , z] = session.position,
    dist = (o) => Math.hypot(o.x - x, o.z - z);
  const target =
    kind &&
    state.zones
      .filter((o) => o.kind === kind)
      .sort((a, b) => dist(a) - dist(b))[0];
  const angle = target
    ? Math.atan2(target.x - x, z - target.z) + session.yaw
    : 0;
  const bite = time + state.clockOffset >= cast;
  return (
    <>
      {scan > 0 && (
        <div className="resource-compass">
          {target && <b style={{ transform: "rotate(" + angle + "rad)" }}>↑</b>}
          {t(kinds[kind])} · {target ? Math.round(dist(target)) + " m" : "—"}
        </div>
      )}
      {(cast || label) && (
        <Message className="resource-hint" icon="info">
          {cast
            ? t(bite ? "Клюёт! Нажмите действие" : "Ждите поклёвки…")
            : t(label) + " · F"}
        </Message>
      )}
      {below && (
        <Action icon="leap" className="climb" onClick={() => send("climb")}>
          {t("На поверхность")}
        </Action>
      )}
    </>
  );
}
