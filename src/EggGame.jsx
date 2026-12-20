import { useFrame } from "@react-three/fiber";
import { arc } from "./animation";
import { Action, Back, Panel, Mini } from "./Messages";
import i18n from "i18next";
import React from "react";

import { useNet, send } from "./network";
import { bowl } from "./map";
import { sides, eggColors, nests, names, closestEgg, nestAt } from "./eggs";
import Bricks from "./Bricks";
import "./eggs.css";

const boxes = [];
for (let i = 0; i < 64; i++) {
  const a = (i * Math.PI) / 32;
  boxes.push([
    bowl + 18.6 * Math.sin(a),
    0.44,
    18.6 * Math.cos(a),
    1.85,
    0.88,
    1.85,
    i % 2 ? "#62749e" : "#788cbd",
  ]);
}
for (const t of sides) {
  const { x, z, angle } = nests[t],
    c = eggColors[t];
  for (let j = 0; j < 8; j++) {
    const a = angle + (j - 3.5) * 0.32;
    boxes.push([
      x + 4.5 * Math.sin(a),
      0.35,
      z + 4.5 * Math.cos(a),
      1.15,
      0.7,
      1.15,
      c,
    ]);
  }
  for (let r = 5; r < 8; r++)
    boxes.push([
      bowl + Math.sin(angle) * r,
      0.02,
      Math.cos(angle) * r,
      0.4,
      0.04,
      0.4,
      c,
    ]);
}
function Ring({ r, w, color, x = bowl, z = 0, y = 0.03 }) {
  return (
    <mesh position={[x, y, z]} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[r - w, r, 60]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
}
function Egg({ egg, selected }) {
  const ref = React.useRef(),
    born = React.useRef(performance.now());
  useFrame(({ clock }) => {
    const t = (performance.now() - born.current) / 480;
    ref.current.position.y =
      0.56 +
      0.57 * arc(t) +
      (selected ? 0.12 + 0.11 * Math.sin(clock.elapsedTime * 7) : 0);
    ref.current.rotation.z = selected
      ? 0.18 * Math.sin(clock.elapsedTime * 5)
      : 0;
  });
  return (
    <group position={[egg.x, 0, egg.z]}>
      <mesh ref={ref} scale={[0.43, 0.57, 0.43]} position-y={0.56}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial
          flatShading
          color={egg.value === 5 ? "#ffc126" : "#fff6df"}
          emissive={egg.value === 5 ? "#a55502" : "#33271d"}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.06}>
        <circleGeometry args={[0.45, 14]} />
        <meshBasicMaterial color="#354961" transparent opacity={0.4} />
      </mesh>
      {selected && <Ring x={0} r={0.7} w={0.1} y={0.08} color="#ffffff" />}
    </group>
  );
}
export function EggCarrier({ id, team }) {
  const value = useNet(
    (s) => s.eggMatch?.eggs.find((e) => e.owner === id)?.value,
  );
  return (
    <>
      <mesh position-y={1.16}>
        <boxGeometry args={[0.73, 0.26, 0.4]} />
        <meshBasicMaterial color={eggColors[team]} />
      </mesh>
      {value && (
        <mesh position={[0, 2.52, 0]} scale={[0.43, 0.57, 0.43]}>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial
            flatShading
            color={value === 5 ? "#ffbf04" : "#fff7dd"}
            emissive={value === 5 ? "#aa5600" : "#33271d"}
          />
        </mesh>
      )}
    </>
  );
}
export default function EggGame() {
  const match = useNet((s) => s.eggMatch),
    me = useNet((s) => s.players.find((p) => p.id === s.id));
  const selected =
    match && me && !match.eggs.some((e) => e.owner === me.id)
      ? closestEgg(match.eggs, me)
      : null;
  return (
    <>
      <mesh position={[bowl, 0, 0]}>
        <sphereGeometry args={[58, 32, 18]} />
        <meshBasicMaterial side={1} color="#b4e8fe" />
      </mesh>
      <mesh position={[bowl, -1, 0]}>
        <cylinderGeometry args={[19, 18, 2, 64]} />
        <meshLambertMaterial color="#7abdb6" />
      </mesh>
      <Ring r={4.5} w={4.5} color="#53799b" />
      <Ring r={4.56} w={0.14} y={0.04} color="#fff4d7" />
      <Ring r={17.4} w={0.14} color="#fff4d7" />
      <Bricks boxes={boxes} />
      {sides.map((t) => {
        const { x, z, angle } = nests[t];
        return (
          <group key={t}>
            <Ring x={x} z={z} r={4} w={4} color={eggColors[t]} />
            <Ring x={x} z={z} r={4} w={0.14} y={0.04} color="#ffffff" />
            <group
              position={[
                bowl + Math.sin(angle) * 18.5,
                0,
                Math.cos(angle) * 18.5,
              ]}
              rotation-y={angle}
            >
              {[-2, 2].map((n) => (
                <mesh key={n} position={[n, 2, 0]}>
                  <boxGeometry args={[0.4, 4, 0.4]} />
                  <meshLambertMaterial color="#394663" />
                </mesh>
              ))}
              <mesh position-y={4}>
                <boxGeometry args={[4.5, 1.9, 0.45]} />
                <meshBasicMaterial color={eggColors[t]} />
              </mesh>
              <mesh position={[0, 4, -0.31]} scale={[0.47, 0.66, 0.2]}>
                <icosahedronGeometry args={[1, 1]} />
                <meshBasicMaterial color="#fff" />
              </mesh>
            </group>
          </group>
        );
      })}
      {match?.eggs.map(
        (e) => !e.owner && <Egg key={e.id} egg={e} selected={e === selected} />,
      )}
    </>
  );
}
export function EggScore() {
  const m = useNet((s) => s.eggMatch);
  if (!m) return null;
  return (
    <>
      <div className="egg-points">
        {sides.map((t) => (
          <span key={t} style={{ color: eggColors[t] }}>
            {i18n.t(names[t])} {m.score[t]}
          </span>
        ))}
      </div>
      {m.phase === "end"
        ? m.winners.length > 1
          ? i18n.t("Ничья")
          : i18n.t("Победили") + " " + i18n.t(names[m.winners[0]])
        : m.phase === "ready"
          ? i18n.t("Старт через") + " " + m.seconds
          : Math.floor(m.seconds / 60) +
            ":" +
            String(m.seconds % 60).padStart(2, "0")}
    </>
  );
}
function Radar({ match, me, yaw }) {
  return (
    <svg
      className="egg-map"
      viewBox="-20 -20 40 40"
      aria-label={i18n.t("Гнёзда и яйца")}
    >
      <g transform={"rotate(" + (yaw * 180) / Math.PI + ")"}>
        {sides.map((t) => (
          <circle
            key={t}
            cx={nests[t].x - bowl}
            cy={nests[t].z}
            r={4}
            fill={eggColors[t]}
            stroke={me.team === t ? "white" : "none"}
            strokeWidth={0.64}
          />
        ))}
        {match.eggs.map(
          (e) =>
            !e.owner && (
              <circle
                key={e.id}
                cx={e.x - bowl}
                cy={e.z}
                r={e.value === 5 ? 1.15 : 0.66}
                stroke="#292641"
                strokeWidth={0.26}
                fill={e.value === 5 ? "#ffcd17" : "white"}
              />
            ),
        )}
        <circle
          cx={me.x - bowl}
          cy={me.z}
          r={1.6}
          stroke="#151e2f"
          strokeWidth={0.55}
          fill="white"
        />
      </g>
    </svg>
  );
}
export function EggUI({ input }) {
  const m = useNet((s) => s.eggMatch),
    me = useNet((s) => s.players.find((p) => p.id === s.id));
  const held = m?.eggs.find((e) => e.owner === me?.id),
    target = me && m && closestEgg(m.eggs, me);
  const home = me && nestAt(me) === me.team;
  return (
    <>
      {m && me && <Radar match={m} me={me} yaw={input.yaw} />}
      <Panel icon="eggs" className=" egg-hud">
        <EggScore />
        {me && (
          <div style={{ color: eggColors[me.team] }}>
            {i18n.t(names[me.team])} ·{" "}
            {held
              ? home
                ? i18n.t("Положите в гнездо")
                : i18n.t("Несите домой") + " + " + held.value
              : target
                ? i18n.t("Взять") + " + " + target.value
                : i18n.t("Ищите яйца")}
          </div>
        )}
      </Panel>
      <Back />
      <Action
        icon="eggs"
        className="grab-egg"
        disabled={m?.phase !== "run" || (!held && !target)}
        onClick={() => send("grab")}
      >
        {held ? i18n.t("Положить") : i18n.t("Взять")} · E
      </Action>
    </>
  );
}
