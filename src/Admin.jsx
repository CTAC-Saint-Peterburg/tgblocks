import { announcements } from "./hub";
import { HallSettings } from "./Social";
import { ZonePanel, ZoneMarkers, useZoneCamera } from "./ZoneEditor";
import Race, { RaceStatus } from "./Race.jsx";
import { mountainZ } from "./map";
import JumpClub, { JumpStatus } from "./JumpClub";
import { spinner } from "./map";
import EggGame, { EggScore } from "./EggGame";
import { bowl } from "./map";
import Fragile, { FloorStatus } from "./Fragile";
import { tower } from "./map";
import Football from "./Football";
import { field } from "./map";
import React, { useEffect, useLayoutEffect, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Raycaster, Vector2 } from "three";
import { connect, send, useNet, notify } from "./network";
import { LunarWorld } from "./Moon";
import { Battle } from "./Battle";
import { center, maxRadius, chunk } from "./map";
import { templates } from "./equipment";
import { tools } from "./arena";
import { Shared, Preview } from "./Online";
const observer = { position: [0, 0, 0] };
function Spectator({
  color,
  brush,
  radius,
  arena,
  fragile,
  football,
  eggMode,
  jumping,
  racing,
}) {
  const controls = React.useRef();
  useZoneCamera(controls, arena);
  const editingZones = useNet((s) => s.editingZones);
  const last = React.useRef(""),
    focus = React.useRef({ x: 0, z: 0 }),
    target = React.useMemo(
      () =>
        racing
          ? [0, 8, mountainZ]
          : jumping
            ? [spinner, 0, 0]
            : eggMode
              ? [bowl, 0, 0]
              : fragile
                ? [tower, 10, 0]
                : arena
                  ? [football ? field : center, 0, 0]
                  : [0, 0, 0],
      [arena],
    );
  function track(e) {
    if (arena) return;
    const { x, z } = e.target.target,
      key = [chunk(x), chunk(z), radius].join(",");
    focus.current = { x, z };
    if (last.current !== key) {
      last.current = key;
      send("view", { x, z, radius });
    }
  }
  useLayoutEffect(() => {
    if (!arena) send("view", { ...focus.current, radius });
  }, [radius, arena]);
  const { camera, scene, gl } = useThree();
  useLayoutEffect(() => {
    const el = gl.domElement;
    let start;
    function down(e) {
      start = [e.clientX, e.clientY];
    }
    function up(e) {
      if (
        arena ||
        !brush ||
        !start ||
        e.button !== 0 ||
        Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4
      )
        return;
      const b = el.getBoundingClientRect(),
        ray = new Raycaster();
      ray.setFromCamera(
        new Vector2(
          ((e.clientX - b.left) / b.width) * 2 - 1,
          1 - ((e.clientY - b.top) / b.height) * 2,
        ),
        camera,
      );
      const surface = scene.getObjectByName("surface");
      if (!surface) return;
      const hit = ray.intersectObject(surface, true)[0];
      if (hit) send("spawn", { x: hit.point.x, z: hit.point.z, color });
    }
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
    };
  }, [camera, scene, gl, brush, color, arena]);
  return (
    <>
      <color attach="background" args={["#121c35"]} />
      <hemisphereLight args={["#f0f3ff", "#9994b2", 1.65]} />
      <directionalLight position={[6, 12, 8]} intensity={1.7} />
      {racing ? (
        <Race />
      ) : jumping ? (
        <JumpClub />
      ) : eggMode ? (
        <EggGame />
      ) : fragile ? (
        <Fragile />
      ) : football ? (
        <Football />
      ) : arena ? (
        <Battle />
      ) : (
        <LunarWorld />
      )}
      <Shared session={observer} />
      {!arena && editingZones && <ZoneMarkers controls={controls} />}
      <OrbitControls
        ref={controls}
        target={target}
        onChange={track}
        maxDistance={racing ? 80 : arena ? 41 : 600}
        maxPolarAngle={1.54}
      />
    </>
  );
}
export default function Admin() {
  const { id, stats, world, revision, status, editingZones } = useNet();
  const [color, tint] = useState("#ac91ff"),
    [brush, paint] = useState(false),
    [text, setText] = useState(""),
    [icon, setIcon] = useState("info"),
    [list, show] = useState(false);
  const users = useNet((s) => s.users),
    arena = useNet((s) => s.arena),
    [radius, setRadius] = useState(14),
    [catalog, setCatalog] = useState(false);
  useEffect(() => {
    connect(location.origin, "admin");
  }, []);
  return (
    <div className="admin">
      <aside>
        <h2>TG Blocks · Сервер</h2>
        <p>
          {id ? "В сети" : status} · {users.length} игроков
        </p>
        <div className="metrics">
          CPU {stats.cpu ?? 0}% · RAM {stats.memory ?? 0} МБ
          <br />
          Цикл событий {stats.load ?? 0}%<br />
          Объекты {world.objects.length}
        </div>
        {!arena && (
          <>
            <button
              aria-pressed={!!editingZones}
              onClick={() => {
                paint(false);
                useNet.setState({ editingZones: !editingZones });
              }}
            >
              Зоны ресурсов
            </button>
            {editingZones && <ZonePanel />}
            <HallSettings />
          </>
        )}
        <button
          onClick={() =>
            id ? send("reload") : connect(location.origin, "admin")
          }
        >
          {id ? "Перезагрузить мир" : "Подключиться"}
        </button>
        <button onClick={() => show(!list)}>
          Кикнуть игрока ({users.length})
        </button>
        {list &&
          users.map((p) => (
            <button key={p.id} onClick={() => send("kick", { id: p.id })}>
              {p.nick} · {p.id.slice(0, 6)} ×
            </button>
          ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send("message", { text, icon });
            setText("");
          }}
        >
          <input
            required
            value={text}
            placeholder="Сообщение игрокам"
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
          />
          <select
            aria-label="Миниатюра"
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
          >
            {Object.entries(announcements).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button>Отправить всем</button>
        </form>
        <label>
          Передать файл · до 5 МБ
          <input
            type="file"
            onChange={(e) => {
              const f = e.target.files[0];
              e.target.value = "";
              if (!f) return;
              if (f.size > 5242880) return notify("Файл больше 5 МБ");
              const reader = new FileReader();
              reader.onload = () =>
                send("file", {
                  name: f.name,
                  data: reader.result.split(",")[1],
                });
              reader.readAsDataURL(f);
            }}
          />
        </label>
        <button onClick={() => send(arena ? "exit" : "enter")}>
          {arena ? "Вернуться на Луну" : "Наблюдать · Переправа"}
        </button>
        {!arena && (
          <button onClick={() => send("enter", { mode: "football" })}>
            Наблюдать · Футбол
          </button>
        )}
        {!arena && (
          <button onClick={() => send("enter", { mode: "floor" })}>
            Наблюдать · Хрупкий пол
          </button>
        )}
        {!arena && (
          <button onClick={() => send("enter", { mode: "eggs" })}>
            Наблюдать · Гоголь-моголь
          </button>
        )}
        {!arena && (
          <button onClick={() => send("enter", { mode: "jump" })}>
            Наблюдать · Клуб прыгунов
          </button>
        )}
        {!arena && (
          <button onClick={() => send("enter", { mode: "race" })}>
            Наблюдать · Покорение вершины
          </button>
        )}
        {arena?.mode === "race" ? (
          <section>
            <RaceStatus />
          </section>
        ) : arena?.mode === "jump" ? (
          <section>
            <JumpStatus />
          </section>
        ) : arena?.mode === "eggs" ? (
          <section>
            <EggScore />
          </section>
        ) : arena?.mode === "floor" ? (
          <p>
            <FloorStatus />
          </p>
        ) : arena ? (
          <p>
            Blue {arena.score.blue} · {arena.score.red} Red
          </p>
        ) : (
          <label>
            Радиус · {radius} чанков
            <input
              type="range"
              min="1"
              max={maxRadius}
              value={radius}
              onChange={(e) => setRadius(+e.target.value)}
            />
          </label>
        )}
        <button onClick={() => setCatalog(!catalog)}>Предметы и API</button>
        {catalog && (
          <section>
            <p>
              equip · модель и записи → action · use, reloadTool или reloadDone.
              На Луне команда activate запускает use.
            </p>
            {tools.map((t, i) => (
              <div className="tool-doc" key={t.id}>
                <Preview cells={templates[i].cells} />
                <p>
                  <b>{t.name}</b> · {t.info}
                  <br />
                  <code>
                    {JSON.stringify({
                      type: "use",
                      tool: t.id,
                      dir: [0, 0, -1],
                    })}
                  </code>
                  {t.ammo && (
                    <>
                      <br />
                      Магазин {t.ammo} · reloadTool → reloadDone
                    </>
                  )}
                </p>
              </div>
            ))}
          </section>
        )}
        {!arena && (
          <>
            <h2>Строительство</h2>
            <input
              aria-label="Цвет куба"
              type="color"
              value={color}
              onChange={(e) => tint(e.target.value)}
            />
            <button
              aria-pressed={brush}
              onClick={() => {
                useNet.setState({ editingZones: false });
                paint(!brush);
              }}
            >
              {brush ? "Кисть включена" : "Ставить кубы"}
            </button>
            <p>Клик — куб · ЛКМ — вращение · ПКМ — сдвиг · Колесо — масштаб</p>
          </>
        )}
      </aside>
      {id && (
        <Canvas
          key={revision + String(!!arena)}
          camera={{
            position: arena
              ? arena.mode === "race"
                ? [48, 45, mountainZ + 32]
                : arena.mode === "jump"
                  ? [spinner, 23, 20]
                  : arena.mode === "eggs"
                    ? [bowl, 32, 23]
                    : arena.mode === "floor"
                      ? [tower, 28, 30]
                      : [arena.mode === "football" ? field : center, 26, 21]
              : [12, 23, 27],
            far: 1600,
          }}
        >
          <Spectator
            color={color}
            brush={brush}
            arena={!!arena}
            racing={arena?.mode === "race"}
            jumping={arena?.mode === "jump"}
            eggMode={arena?.mode === "eggs"}
            fragile={arena?.mode === "floor"}
            football={arena?.mode === "football"}
            radius={radius}
          />
        </Canvas>
      )}
    </div>
  );
}
