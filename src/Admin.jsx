import React, { useEffect, useLayoutEffect, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Raycaster, Vector2 } from "three";
import { connect, send, useNet, notify } from "./network";
import { LunarWorld } from "./Moon";
import { Shared } from "./Online";
const observer = { position: [0, 0, 0] };
function Spectator({ color, brush }) {
  const { camera, scene, gl } = useThree();
  useLayoutEffect(() => {
    const el = gl.domElement;
    let start;
    function down(e) {
      start = [e.clientX, e.clientY];
    }
    function up(e) {
      if (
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
      const hit = ray.intersectObject(surface)[0];
      if (hit) send("spawn", { x: hit.point.x, z: hit.point.z, color });
    }
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
    };
  }, [camera, scene, gl, brush, color]);
  return (
    <>
      <color attach="background" args={["#121c35"]} />
      <hemisphereLight args={["#f0f3ff", "#9994b2", 1.65]} />
      <directionalLight position={[6, 12, 8]} intensity={1.7} />
      <LunarWorld />
      <Shared session={observer} />
      <OrbitControls maxPolarAngle={1.54} />
    </>
  );
}
export default function Admin() {
  const { id, players, stats, world, revision, status } = useNet();
  const [color, tint] = useState("#ac91ff"),
    [brush, paint] = useState(false),
    [text, setText] = useState(""),
    [list, show] = useState(false);
  const users = players.filter((p) => !p.bot);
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
            send("message", { text });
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
        <h2>Строительство</h2>
        <input
          aria-label="Цвет куба"
          type="color"
          value={color}
          onChange={(e) => tint(e.target.value)}
        />
        <button aria-pressed={brush} onClick={() => paint(!brush)}>
          {brush ? "Кисть включена" : "Ставить кубы"}
        </button>
        <p>Клик — куб · ЛКМ — вращение · ПКМ — сдвиг · Колесо — масштаб</p>
      </aside>
      {id && (
        <Canvas key={revision} camera={{ position: [12, 23, 27], far: 260 }}>
          <Spectator color={color} brush={brush} />
        </Canvas>
      )}
    </div>
  );
}
