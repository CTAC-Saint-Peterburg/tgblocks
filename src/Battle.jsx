import i18n from "i18next";
import { RaceUI } from "./Race.jsx";
import { JumpUI } from "./JumpClub";
import { EggUI } from "./EggGame";
import { eggColors, names } from "./eggs";
import { FloorUI } from "./Fragile";
import { Weapon } from "./Motion";
import { items } from "./Online";
import { defaultClips } from "./equipment";
import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";

import { center, shell } from "./map";
import { base, teams, tools, voxel } from "./arena";

import { useNet, send } from "./network";
import Bricks from "./Bricks";
const empty = {};
function Tracer() {
  const ref = useRef(),
    shot = useNet((s) => s.shot);
  useFrame(() => {
    if (ref.current) ref.current.visible = performance.now() - shot.time < 110;
  });
  if (!shot) return null;
  return (
    <line ref={ref}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[new Float32Array([...shot.from, ...shot.to]), 3]}
        />
      </bufferGeometry>
      <lineBasicMaterial color={teams[shot.team]} />
    </line>
  );
}
// Rebuild only the strip touched by a block edit.
const Strip = React.memo(
  function Strip({ startX, changes }) {
    const boxes = useMemo(() => {
      const result = [],
        edits = Object.fromEntries(changes);
      for (let x = startX; x < Math.min(startX + 8, center + 47); x++)
        for (let z = -33; z <= 33; z++) {
          let start = -10,
            previous = null;
          for (let y = -10; y <= 30; y++) {
            const c = voxel(edits, x, y, z);
            if (c === previous) continue;
            if (previous)
              result.push([x, (start + y) / 2, z, 1, y - start, 1, previous]);
            previous = c;
            start = y;
          }
        }
      return result;
    }, [startX, changes]);
    return <Bricks boxes={boxes} />;
  },
  (a, b) =>
    a.startX === b.startX &&
    a.changes.length === b.changes.length &&
    a.changes.every(
      ([k, c], i) => b.changes[i][0] === k && b.changes[i][1] === c,
    ),
);
export function Battle() {
  const edits = useNet((s) => s.arena?.edits || empty),
    carriers = useNet((s) => s.arena?.carriers || empty);
  const strips = useMemo(() => {
    const groups = Array.from({ length: 12 }, () => []);
    for (const entry of Object.entries(edits)) {
      const x = parseInt(entry[0], 10);
      groups[Math.floor((x - center + 46) / 8)].push(entry);
    }
    return groups.map((group, i) => (
      <Strip key={i} startX={center - 46 + i * 8} changes={group} />
    ));
  }, [edits]);
  return (
    <>
      <Tracer />
      <mesh position={[center, 0, 0]}>
        <sphereGeometry args={[shell, 36, 22]} />
        <meshBasicMaterial color="#a6cde2" side={1} />
      </mesh>
      <mesh position={[center, -10.1, 0]}>
        <boxGeometry args={[93, 0.2, 67]} />
        <meshLambertMaterial color="#51455a" />
      </mesh>
      {strips}
      <mesh position={[center, -0.66, 0]}>
        <boxGeometry args={[7, 0.14, 67]} />
        <meshBasicMaterial transparent opacity={0.68} color="#389cd2" />
      </mesh>
      {Object.entries(teams).map(([team, color]) => (
        <group key={team} position={[base(team), 0, 0]}>
          <mesh position-y={0.04}>
            <cylinderGeometry args={[1.9, 1.9, 0.08, 16]} />
            <meshBasicMaterial color={color} />
          </mesh>
          <mesh position={[0, 3, -1.7]}>
            <boxGeometry args={[0.16, 6, 0.16]} />
            <meshLambertMaterial color="#f0e2d4" />
          </mesh>
          <mesh position={[0, 5.3, -0.55]}>
            <boxGeometry args={[0.25, 1.4, 2.3]} />
            <meshBasicMaterial color={color} />
          </mesh>
          {!carriers[team] && (
            <mesh position-y={1.18}>
              <octahedronGeometry args={[0.58]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={0.5}
              />
            </mesh>
          )}
        </group>
      ))}
    </>
  );
}
export function Held({ tool }) {
  const ref = useRef(),
    id = useNet((s) => s.id),
    asset = useNet((s) => s.equipped[tool] || s.arena?.models[tool]);
  React.useEffect(() => {
    const name = "Переправа · " + tools.find((t) => t.id === tool).name;
    const item = items().find(
      (i) => i.tool === tool || (i.tool == null && i.name === name),
    );
    send(
      "equip",
      item && !item.builtin
        ? { tool, cells: item.cells, clips: item.clips || defaultClips(tool) }
        : { tool },
    );
  }, [tool]);
  useFrame(({ camera }) => {
    ref.current.position
      .set(Math.min(0.13, 0.105 * camera.aspect), -0.103, -0.48)
      .applyQuaternion(camera.quaternion)
      .add(camera.position);
    ref.current.quaternion.copy(camera.quaternion);
  });
  return (
    <group ref={ref} scale={0.015}>
      <Weapon id={id} asset={asset} />
    </group>
  );
}
export function FightUI({ input, tool, select }) {
  const arena = useNet((s) => s.arena),
    me = useNet((s) => s.players.find((p) => p.id === s.id)),
    eggs = useNet((s) => s.gateMode === "eggs"),
    football = useNet((s) => s.gateMode === "football"),
    gate = useNet((s) => s.gate);
  if (gate)
    return (
      <div className="teams">
        <h2>
          {eggs
            ? i18n.t("Гоголь-моголь · 3 × 3 × 3")
            : football
              ? i18n.t("Футбол · 2 × 2")
              : i18n.t("Переправа · 6 × 6")}
        </h2>
        <p>
          {eggs
            ? i18n.t(
                "За 90 секунд соберите больше очков. Берите яйца в центре или у соперников и кладите в круг своей команды. Обычное +1, золотое +5. Кнопка или E.",
              )
            : football
              ? i18n.t(
                  "Толкайте мяч в чужие ворота. Победа за пять голов. При входе четвёртого игрока счёт обнулится.",
                )
              : i18n.t(
                  "Заберите чужой маяк и вернитесь на свою базу. Победа за три доставки.",
                )}
        </p>
        {Object.keys(eggs ? eggColors : teams).map((t) => (
          <button
            key={t}
            style={{
              background: eggs ? eggColors[t] : teams[t],
              color: t === "yellow" ? "#221c13" : undefined,
            }}
            onClick={() => send("team", { team: t })}
          >
            {eggs ? i18n.t(names[t]) : t.toUpperCase()}
          </button>
        ))}
        <button onClick={() => send("exit")}>{i18n.t("В хаб")}</button>
      </div>
    );
  if (!arena) return null;
  if (arena.mode === "race") return <RaceUI input={input} />;
  if (arena.mode === "jump") return <JumpUI input={input} />;
  if (arena.mode === "eggs") return <EggUI input={input} />;
  if (arena.mode === "floor") return <FloorUI />;
  if (arena.mode === "football")
    return (
      <>
        <div className="score">
          <b>Blue {arena.score.blue}</b> ·{" "}
          <strong>{arena.score.red} Red</strong>
          <br />
          {arena.team.toUpperCase()} · {i18n.t("до 5")}
        </div>
        <button className="back-hub" onClick={() => send("exit")}>
          {i18n.t("В хаб")}
        </button>
      </>
    );
  const index = tools.findIndex((t) => t.id === tool);
  return (
    <>
      <div className="score">
        <b>Blue {arena.score.blue}</b> · <strong>{arena.score.red} Red</strong>
        <br />♥ {me?.hp ?? 100} · {me?.points || 0} {i18n.t("очк.")} ·{" "}
        {me?.reload
          ? i18n.t("Зарядка")
          : tools[index].ammo
            ? (me?.ammo?.[index] ?? "…")
            : "∞"}
        <br />
        {me?.dead
          ? i18n.t("Возрождение…")
          : Object.values(arena.carriers).includes(me?.id)
            ? i18n.t("Вернитесь на базу")
            : arena.team.toUpperCase()}
      </div>
      <div className="belt">
        {tools.map((t, i) => (
          <button
            key={t.id}
            title={t.info}
            aria-pressed={tool === t.id}
            onClick={() => select(t.id)}
          >
            {i18n.t(t.name)}
          </button>
        ))}
      </div>
      <div className="fire">
        <button
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            input.fire = true;
            input.press = true;
          }}
          onLostPointerCapture={() => (input.fire = false)}
          onPointerUp={() => (input.fire = false)}
          onPointerCancel={() => (input.fire = false)}
        >
          {index < 3 ? i18n.t("Огонь") : i18n.t(tools[index].name)}
        </button>
        <button onClick={() => send("reloadTool", { tool })}>↻</button>
      </div>
      <button className="back-hub" onClick={() => send("exit")}>
        {i18n.t("В хаб")}
      </button>
    </>
  );
}
