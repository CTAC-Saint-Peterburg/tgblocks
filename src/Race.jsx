import i18n from "i18next";
import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { mountainZ } from "./map";
import {
  startZ,
  finish,
  slope,
  height,
  steps,
  halfWidth,
  summit,
  crownHeight,
  lanes,
  ballAt,
  hammers,
  hammerAt,
} from "./race.js";
import { useNet, send } from "./network";
import Bricks from "./Bricks";
import "./race.css";

const gold = "#ffbd24",
  snow = "#eef6ff",
  navy = "#25365c";
const crown = [
  [0, 0, 0, 2, 0.48, 0.74, gold],
  [0, -0.25, 0, 2.1, 0.14, 0.8, "#ff8521"],
  [0, 0.05, 0.41, 0.32, 0.32, 0.12, "#ff4870"],
];
for (const i of [-1, 0, 1])
  crown.push(
    [i * 0.8, 0.45, 0, 0.4, i ? 0.6 : 1, 0.7, gold],
    [i * 0.8, i ? 0.8 : 1, 0, 0.4, 0.18, 0.7, "#fff397"],
  );
export function Crown() {
  return <Bricks boxes={crown} />;
}

const rocks = [],
  deck = [];
for (let i = 0; i < 34; i++) {
  const a = i * 2.4,
    r = 37 + Math.sin(i * 12) * 7,
    h = 12 + Math.cos(i * 3.4) * 12;
  const x = r * Math.sin(a),
    z = mountainZ + r * Math.cos(a);
  if (Math.abs(x) < 17) continue;
  rocks.push(
    [x, h / 2 - 9, z, 8, h + 15, 9, "#7c8cbe"],
    [x, h - 1, z, 8.2, 1.3, 9.2, snow],
    [x, h + 1, z, 5, 3, 6, snow],
  );
}
for (let s = -3; s < 71; s++) {
  const wide = halfWidth(s),
    top = height(s);
  for (const side of [-1, 1]) {
    deck.push([
      side * (wide + 0.25),
      top - 0.18,
      startZ - s - 0.5,
      0.52,
      1,
      1,
      s % 4 < 2 ? "#ff8b38" : snow,
    ]);
    if (s % 8 === 0)
      deck.push(
        [side * (wide + 0.25), top + 1, startZ - s, 0.16, 2, 0.16, navy],
        [side * (wide + 1), top + 1.75, startZ - s, 1.4, 0.62, 0.15, "#fe5277"],
      );
  }
}
for (let x = -10; x < 10; x++)
  for (let row = 0; row < 2; row++)
    deck.push([
      x + 0.5,
      0.012,
      startZ - 1.6 + row * 0.55,
      1,
      0.025,
      0.55,
      (x + row) % 2 ? snow : navy,
    ]);
deck.push([0, -1, startZ + 0.5, 20, 2, 5, "#68c8da"]);
for (const [i, s] of [48, ...steps].entries()) {
  const end = [...steps, 71][i],
    w = halfWidth(s) * 2,
    y = height(s);
  deck.push(
    [0, y / 2 - 1, startZ - (s + end) / 2, w, y + 2, end - s, "#55578b"],
    [
      0,
      y - 0.09,
      startZ - (s + end) / 2,
      w,
      0.18,
      end - s,
      i % 2 ? "#46c9bd" : "#62bbeb",
    ],
    [0, y - 0.25, startZ - s, w, 0.2, 0.08, "#ffcd56"],
  );
}
for (const side of [-1, 1])
  deck.push(
    [side * 3.2, summit + 2.5, startZ - finish - 1, 0.38, 5, 0.38, navy],
    [side * 3.2, summit + 5, startZ - finish - 1, 0.65, 0.65, 0.65, gold],
  );
const run = 46 * Math.hypot(1, slope);
function Course() {
  return (
    <>
      <mesh position-z={mountainZ}>
        <sphereGeometry args={[95, 44, 22]} />
        <meshBasicMaterial side={1} color="#b5e5ff" fog={false} />
      </mesh>
      <Bricks boxes={rocks} />
      <Bricks boxes={deck} />
      <group
        position={[0, height(25), startZ - 25]}
        rotation-x={Math.atan(slope)}
      >
        <mesh position-y={-1}>
          <boxGeometry args={[20, 2, run]} />
          <meshLambertMaterial color="#639bd7" />
        </mesh>
        {lanes.map((x, i) => (
          <mesh key={x} position={[x, 0.01, 0]}>
            <boxGeometry args={[3.9, 0.02, run]} />
            <meshLambertMaterial color={i % 2 ? "#8edce9" : "#78cee7"} />
          </mesh>
        ))}
        {[0, 1, 2, 3, 4, 5].flatMap((i) =>
          [-1, 1].map((side) => (
            <mesh
              key={i + ":" + side}
              position={[side * 0.58, 0.033, 19 - i * 7.5]}
              rotation-y={-side * 0.55}
            >
              <boxGeometry args={[1.46, 0.025, 0.24]} />
              <meshBasicMaterial color={snow} />
            </mesh>
          )),
        )}
      </group>
    </>
  );
}
function Obstacles() {
  const shadows = useRef([]),
    balls = useRef([]),
    arms = useRef([]),
    prize = useRef();
  useFrame(() => {
    const race = useNet.getState().race;
    if (!race) return;
    const t =
      race.time +
      (race.phase === "run"
        ? Math.min(1, (performance.now() - race.received) / 67)
        : 0);
    balls.current.forEach((b, i) => {
      const { x, s } = ballAt(i, t);
      b.visible = s >= -2;
      b.position.set(x, height(s) + 1.16, startZ - s);
      b.rotation.x = -s / 1.16;
      const shadow = shadows.current[i];
      shadow.visible = b.visible;
      shadow.position.set(x, height(s) + 0.05, startZ - s);
      shadow.rotation.x = -Math.PI / 2 + (s > 2 ? Math.atan(slope) : 0);
    });
    arms.current.forEach((arm, i) => {
      const hit = hammerAt(i, t);
      arm.rotation.y = hit.angle;
      arm.position.y = height(hit.s) - height(hammers[i][1]);
    });
    prize.current.position.y = crownHeight(t);
    prize.current.rotation.y = 0.35 * Math.sin(t * 0.09);
  });
  return (
    <>
      {lanes.map((x, i) => (
        <mesh key={x} ref={(o) => (shadows.current[i] = o)}>
          <circleGeometry args={[1.05, 20]} />
          <meshBasicMaterial
            transparent
            opacity={0.28}
            depthWrite={false}
            color="#124264"
          />
        </mesh>
      ))}
      {lanes.map((x, i) => (
        <group key={x} ref={(o) => (balls.current[i] = o)}>
          <mesh>
            <icosahedronGeometry args={[1.16, 1]} />
            <meshStandardMaterial color="#ff6137" flatShading />
          </mesh>
          <mesh>
            <torusGeometry args={[1.1, 0.09, 6, 24]} />
            <meshBasicMaterial color="#ffefa6" />
          </mesh>
        </group>
      ))}
      {hammers.map(([x, s], i) => (
        <group key={i} position={[x, height(s) + 0.8, startZ - s]}>
          <mesh>
            <cylinderGeometry args={[0.45, 0.55, 2.2, 10]} />
            <meshLambertMaterial color={navy} />
          </mesh>
          <group ref={(o) => (arms.current[i] = o)}>
            <mesh position-z={1.5}>
              <boxGeometry args={[0.32, 0.32, 3]} />
              <meshStandardMaterial color={gold} />
            </mesh>
            <mesh position-z={3}>
              <boxGeometry args={[1.86, 1.22, 1.15]} />
              <meshLambertMaterial color="#f34885" />
            </mesh>
            <mesh position-z={3}>
              <boxGeometry args={[0.32, 1.25, 1.19]} />
              <meshBasicMaterial color={snow} />
            </mesh>
          </group>
        </group>
      ))}
      <group position-z={startZ - finish} ref={prize}>
        <Crown />
      </group>
    </>
  );
}
export default function Race() {
  return (
    <>
      <Course />
      <Obstacles />
    </>
  );
}
export function RaceStatus() {
  const r = useNet((s) => s.race),
    me = useNet((s) => s.players.find((p) => p.id === s.id));
  if (!r) return null;
  const progress = me ? Math.max(0, startZ - me.z) : 0;
  return (
    <>
      {i18n.t("Покорение вершины")}
      <br />
      {r.phase === "end" ? (
        r.winner ? (
          i18n.t("Победа") + " · " + r.winner
        ) : (
          i18n.t("Время вышло")
        )
      ) : r.phase === "ready" ? (
        i18n.t("Старт через") + " " + r.remaining
      ) : (
        <>
          {r.seconds} s ·{" "}
          {!me
            ? i18n.t("Раунд") + " " + r.round
            : progress >= 63
              ? i18n.t("В прыжке схватите корону")
              : progress >= 46
                ? i18n.t("Перепрыгните ступени")
                : Math.ceil(finish - progress) + " " + i18n.t("м до короны")}
        </>
      )}
    </>
  );
}
export function RaceUI({ input }) {
  const canGrab = useNet(
    (s) =>
      s.race?.phase === "run" &&
      s.players.some((p) => p.id === s.id && startZ - p.z >= finish - 5),
  );
  const grab = () => {
    input.jump = true;
    send("grab");
  };
  return (
    <>
      <div className="score race-score">
        <RaceStatus />
      </div>
      <button className="back-hub" onClick={() => send("exit")}>
        {i18n.t("В хаб")}
      </button>
      {canGrab && (
        <button className="race-grab" onClick={grab}>
          {i18n.t("♛ Схватить")}
        </button>
      )}
    </>
  );
}
