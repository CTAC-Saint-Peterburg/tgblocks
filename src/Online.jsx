import { useTranslation } from "react-i18next";
import { readLocal } from "./network";
import { names } from "./eggs";
import { EggCarrier } from "./EggGame";
import { Weapon } from "./Motion";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { Vector3 } from "three";
import {
  admin,
  spawnItem,
  send,
  useNet,
  nearby,
  connect,
  servers,
  writeLocal,
} from "./network";
import { Avatar } from "./Avatar";
import { standardSkin } from "./skin";
import { pack } from "./model";
import Bricks from "./Bricks";
import { Missing } from "./Missing";
const stages = [
  "",
  "Подключение…",
  "Загрузка карты…",
  "Загрузка игроков…",
  "Загрузка моделей…",
  "Подготовка сцены…",
  "Готово",
];
export function LoadingBar() {
  const { t } = useTranslation(),
    stage = useNet((s) => s.loading);
  useEffect(() => {
    if (stage !== 6) return;
    const timer = setTimeout(() => {
      if (useNet.getState().loading === 6) useNet.setState({ loading: 0 });
    }, 700);
    return () => clearTimeout(timer);
  }, [stage]);
  if (!stage) return null;
  return (
    <div className="game-loading" role="status">
      <span>{t(stages[stage])}</span>
      <div
        role="progressbar"
        aria-label={t("Загрузка…")}
        aria-valuenow={stage}
        aria-valuemin={0}
        aria-valuemax={6}
      >
        <i style={{ width: (100 * stage) / 6 + "%" }} />
      </div>
    </div>
  );
}
export function Lobby() {
  const { t } = useTranslation();
  const [info, setInfo] = useState({}),
    [url, select] = useState(servers[0]),
    [nick, name] = useState(readLocal("tg.nick", ""));
  const status = useNet((s) => s.status);
  useEffect(() => {
    let alive = true;
    function poll() {
      for (const url of servers)
        fetch(url + "/api/info", { signal: AbortSignal.timeout(3000) })
          .then((r) => r.json())
          .catch(() => null)
          .then((data) => {
            if (alive) setInfo((s) => ({ ...s, [url]: data }));
          });
    }
    poll();
    const t = setInterval(poll, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return (
    <section className="lobby">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (nick.trim() && status !== "Подключение…" && info[url])
            connect(url, nick.trim());
        }}
      >
        <h1>{t("Выбор сервера")}</h1>
        <label>
          {t("Ник")}
          <input
            required
            maxLength={24}
            placeholder={t("Ваше имя")}
            value={nick}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        {servers.map((address) => (
          <button
            type="button"
            className="server-row"
            key={address}
            aria-pressed={url === address}
            onClick={() => select(address)}
          >
            <b>{info[address]?.name || address}</b>
            <span>
              {info[address]
                ? info[address].players + " " + t("онлайн")
                : address in info
                  ? t("Недоступен")
                  : t("Поиск…")}
            </span>
          </button>
        ))}
        <button
          className="primary"
          disabled={!nick.trim() || !info[url] || status === "Подключение…"}
        >
          {t("Играть")}
        </button>
        {status === "Подключение…" ? (
          <LoadingBar />
        ) : (
          status && <p>{t(status)}</p>
        )}
      </form>
    </section>
  );
}
export function Alerts() {
  const notice = useNet((s) => s.notice),
    file = useNet((s) => s.file);
  return (
    <>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {file && (
        <div className="incoming">
          <a
            download={file.name}
            href={"data:application/octet-stream;base64," + file.data}
          >
            Скачать · {file.name}
          </a>
          <button onClick={() => useNet.setState({ file: null })}>×</button>
        </div>
      )}
    </>
  );
}
function Remote({ player }) {
  const ref = useRef(),
    legs = useRef({}),
    target = useMemo(() => new Vector3(), []);
  const asset = useNet((s) => s.assets[player.asset]);
  const carrying = useNet(
    (s) =>
      s.arena?.carriers && Object.values(s.arena.carriers).includes(player.id),
  );
  useEffect(() => {
    ref.current.position.set(player.x, player.y, player.z);
  }, [player.id]);
  useFrame(({ clock }, dt) => {
    target.set(player.x, player.y, player.z);
    const moving = ref.current.position.distanceToSquared(target) > 0.001;
    ref.current.position.lerp(target, 1 - Math.exp(-dt * 14));
    ref.current.rotation.y = player.yaw;
    if (legs.current.leftLeg) {
      const swing = moving ? Math.sin(clock.elapsedTime * 9) * 0.54 : 0;
      legs.current.leftLeg.rotation.x = swing;
      legs.current.rightLeg.rotation.x = -swing;
    }
  });
  return (
    <group ref={ref} name={player.nick}>
      {player.mode === "eggs" ? (
        <EggCarrier id={player.id} team={player.team} />
      ) : (
        player.team &&
        player.team !== "solo" && (
          <mesh position-y={1.3}>
            <boxGeometry args={[0.68, 0.22, 0.35]} />
            <meshBasicMaterial
              color={player.team === "red" ? "#ff5264" : "#399aff"}
            />
          </mesh>
        )
      )}
      {player.weapon && (
        <group position={[0.36, 1.3, 0.52]} scale={0.045} rotation-y={Math.PI}>
          <Weapon id={player.id} asset={player.weapon} />
        </group>
      )}
      {carrying && (
        <mesh position-y={2.75}>
          <octahedronGeometry args={[0.24]} />
          <meshBasicMaterial color="#ffdc65" />
        </mesh>
      )}
      {player.asset && !asset ? (
        <Missing asset={player.asset} position={[0, 0.5, 0]} />
      ) : (
        <Avatar
          model={asset || standardSkin}
          legs={legs}
          crouch={player.mode === "jump" && player.crouch}
        />
      )}
      <Html
        center
        position={[0, player.mode === "eggs" ? 3.34 : 2.3, 0]}
        zIndexRange={[2, 0]}
        style={{ pointerEvents: "none" }}
      >
        <span className="nickname">
          {player.team && player.team !== "solo" && (
            <b
              style={{
                color:
                  player.team === "yellow"
                    ? "#ffd14b"
                    : player.team === "red"
                      ? "#ff6868"
                      : "#70bdff",
              }}
            >
              {player.mode === "eggs" ? names[player.team] : player.team} ·{" "}
            </b>
          )}
          {player.nick}
        </span>
      </Html>
    </group>
  );
}
const Item = React.memo(function Item({ object }) {
  const data = useNet((s) => s.assets[object.asset]);
  const boxes = useMemo(
    () =>
      data &&
      !data.cells &&
      pack(data, [20, 20, 20]).map((b) => [
        b.x + b.w / 2 - 10,
        b.y + b.h / 2 - 10,
        b.z + b.d / 2 - 10,
        b.w,
        b.h,
        b.d,
        b.color,
      ]),
    [data],
  );
  const pos = [object.x, object.y, object.z];
  if (data?.cells)
    return (
      <group
        position={pos}
        scale={0.05}
        onClick={(e) => {
          if (e.delta < 6) {
            e.stopPropagation();
            send("activate", { id: object.id });
          }
        }}
      >
        <Weapon asset={object.asset} id={object.id} />
      </group>
    );
  return boxes ? (
    <group position={pos} scale={0.05}>
      <Bricks boxes={boxes} />
    </group>
  ) : (
    <Missing asset={object.asset} position={pos} />
  );
});
export function Shared({ session }) {
  const arena = useNet((s) => !!s.arena),
    pending = useNet((s) => s.pending),
    players = useNet((s) => s.players),
    id = useNet((s) => s.id),
    objects = useNet((s) => s.world.objects);
  const cubes = useMemo(
    () =>
      objects
        .filter((o) => o.color)
        .map((o) => [o.x, o.y, o.z, 1, 1, 1, o.color]),
    [objects],
  );
  useEffect(() => {
    const poll = () => nearby(session.position);
    poll();
    const t = setInterval(poll, 350);
    return () => clearInterval(t);
  }, [session, objects]);
  return (
    <>
      {!arena && cubes.length > 0 && <Bricks boxes={cubes} />}
      {!arena &&
        pending.map((o) => <Missing key={o.id} position={[o.x, o.y, o.z]} />)}
      {!arena &&
        objects
          .filter((o) => o.asset)
          .map((o) => <Item key={o.id} object={o} />)}
      {players
        .filter(
          (p) =>
            p.id !== id &&
            !p.dead &&
            (arena ||
              admin ||
              Math.hypot(p.x - session.position[0], p.z - session.position[2]) <
                145),
        )
        .map((p) => (
          <Remote key={p.id} player={p} />
        ))}
    </>
  );
}
const library = "tg.items.v1";
import { templates } from "./equipment";
export function items() {
  try {
    const own = JSON.parse(localStorage.getItem(library)) || [];
    return [
      ...own,
      ...templates.filter((t) => !own.some((i) => i.name === t.name)),
    ];
  } catch {
    return [];
  }
}
export function saveItem(name, cells, motion) {
  const list = (JSON.parse(localStorage.getItem(library)) || []).filter(
    (i) => i.name !== name,
  );
  writeLocal(library, JSON.stringify([{ name, cells, ...motion }, ...list]));
}
export function Preview({ cells }) {
  const ref = useRef();
  useEffect(() => {
    const ctx = ref.current.getContext("2d");
    const points = Object.entries(cells)
      .map(([k, c]) => [...k.split(",").map(Number), c])
      .sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
    const project = ([x, y, z]) => [(x - z) * 4, (x + z) * 2 - y * 4];
    const coords = points.map(project),
      xs = coords.map((p) => p[0]),
      ys = coords.map((p) => p[1]);
    const minX = Math.min(...xs),
      minY = Math.min(...ys),
      maxX = Math.max(...xs),
      maxY = Math.max(...ys);
    const scale = 110 / Math.max(maxX - minX + 8, maxY - minY + 8);
    ctx.setTransform(
      scale,
      0,
      0,
      scale,
      64 - (scale * (minX + maxX)) / 2,
      64 - (scale * (minY + maxY)) / 2,
    );
    for (const p of points) {
      const [x, y] = project(p);
      const face = (vertices, shade) => {
        ctx.beginPath();
        for (const [u, v] of vertices) ctx.lineTo(x + u, y + v);
        ctx.closePath();
        ctx.fillStyle = p[3];
        ctx.fill();
        ctx.fillStyle = shade;
        ctx.fill();
      };
      face(
        [
          [0, -4],
          [4, -2],
          [0, 0],
          [-4, -2],
        ],
        "#fff2",
      );
      face(
        [
          [-4, -2],
          [0, 0],
          [0, 4],
          [-4, 2],
        ],
        "#0001",
      );
      face(
        [
          [0, 0],
          [4, -2],
          [4, 2],
          [0, 4],
        ],
        "#0004",
      );
    }
  }, [cells]);
  return <canvas width="128" height="128" ref={ref} />;
}
export function Inventory({ session }) {
  const { t } = useTranslation();
  const [open, toggle] = useState(false);
  const list = open ? items() : [];
  return (
    <div className="inventory">
      <button
        aria-expanded={open}
        aria-label={t("Мои предметы")}
        title={t("Мои предметы")}
        onClick={() => toggle(!open)}
      >
        <svg
          viewBox="0 0 24 24"
          width="23"
          height="23"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        >
          <path
            d="M12 2 22 7.5v10L12 23 2 17.5v-10Z"
            fill="#aa91ff"
            fillOpacity=".42"
          />
          <path d="m2 7.5 10 5.4 10-5.4M12 13v10M7 5l10 5.4v4" />
        </svg>
        <span>{t("Мои предметы")}</span>
      </button>
      {open && (
        <div>
          {!list.length && <p>{t("Создайте предмет в редакторе")}</p>}
          {list.map((i) => (
            <button
              key={i.name}
              onClick={() => {
                const [x, , z] = session.position,
                  d = Math.max(
                    1.5,
                    Math.min(5, 2.3 / Math.tan(Math.max(0.01, session.pitch))),
                  );
                spawnItem(
                  i,
                  x - Math.sin(session.yaw) * d,
                  z - Math.cos(session.yaw) * d,
                );
                toggle(false);
              }}
            >
              <Preview cells={i.cells} />
              {templates.includes(i)
                ? i.name
                    .split(" · ")
                    .map((k) => t(k))
                    .join(" · ")
                : i.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
