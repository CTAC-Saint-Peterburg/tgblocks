import i18n from "i18next";
import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { spinner } from "./map";
import { useNet, send } from "./network";
import {
  tau,
  wrap,
  core,
  radius,
  lowY,
  highY,
  lowColor,
  highColor,
  thickness,
} from "./jump";
import "./jump.css";

function Band({ r, width, color, y = 0.01 }) {
  return (
    <mesh position-y={y} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[r - width, r, 96]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
}
function Beam({ upper }) {
  const ref = useRef(),
    color = upper ? highColor : lowColor;
  useFrame(() => {
    const s = useNet.getState().jump;
    if (!s) return;
    const fraction =
      s.phase === "run"
        ? Math.min(1, (performance.now() - s.received) / 67)
        : 0;
    ref.current.rotation.y = upper
      ? s.high + s.highStep * fraction
      : s.low + s.lowStep * fraction;
  });
  return (
    <group ref={ref} position-y={upper ? highY : lowY}>
      {(upper ? [0, Math.PI] : [0]).map((offset) => (
        <group key={offset} rotation-y={offset}>
          <mesh position-z={radius / 2}>
            <boxGeometry args={[thickness, thickness, radius]} />
            <meshBasicMaterial color={color} />
          </mesh>
          <mesh position={[0, -0.17, radius / 2]}>
            <boxGeometry args={[0.58, 0.2, radius]} />
            <meshLambertMaterial color={upper ? "#c73e63" : "#0e939d"} />
          </mesh>
          {[2.7, 5.6, 8.5, 11.4].map((z) => (
            <mesh key={z} position-z={z}>
              <boxGeometry args={[0.59, 0.59, 0.26]} />
              <meshBasicMaterial color="white" />
            </mesh>
          ))}
          <mesh position-z={radius}>
            <boxGeometry args={[0.75, 0.65, 0.56]} />
            <meshStandardMaterial color="#373052" />
          </mesh>
          <mesh
            position={[0, 0.045 - (upper ? highY : lowY), radius / 2]}
            rotation-x={-Math.PI / 2}
          >
            <planeGeometry args={[0.7, radius]} />
            <meshBasicMaterial
              color="#250d52"
              transparent
              opacity={0.28}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
export default function JumpClub() {
  return (
    <group position-x={spinner}>
      <mesh>
        <sphereGeometry args={[59, 40, 20]} />
        <meshBasicMaterial side={1} color="#31215c" />
      </mesh>
      <mesh position-y={-4}>
        <cylinderGeometry args={[46, 46, 1, 80]} />
        <meshBasicMaterial color="#bc427f" />
      </mesh>
      {[14, 17, 21, 26, 32].map((r) => (
        <Band key={r} r={r} width={0.16} y={-3.46} color="#fc84ad" />
      ))}
      <mesh position-y={-0.56}>
        <cylinderGeometry args={[radius, radius - 0.6, 1, 72]} />
        <meshStandardMaterial color="#544190" />
      </mesh>
      {Array.from({ length: 24 }, (_, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[core, radius, 5, 1, (i * tau) / 24, 0.257]} />
          <meshLambertMaterial color={i % 2 ? "#8570dd" : "#9882ec"} />
        </mesh>
      ))}
      <Band r={radius} width={0.24} color="#fff4b1" />
      <Band r={radius - 0.52} width={0.06} color="#fff4b1" />
      <Band r={core + 0.32} width={0.25} color="#dac7ff" />
      <Band r={7.8} width={0.07} color="#dac7ff" />
      <mesh position-y={1.4}>
        <cylinderGeometry args={[core, core, 2.8, 24]} />
        <meshStandardMaterial color="#443377" flatShading />
      </mesh>
      {[lowY, highY, 2.82].map((y, i) => (
        <mesh key={y} position-y={y}>
          <cylinderGeometry args={[core + 0.06, core + 0.06, 0.18, 24]} />
          <meshBasicMaterial color={[lowColor, highColor, "#fff0bf"][i]} />
        </mesh>
      ))}
      <Beam />
      <Beam upper />
    </group>
  );
}
export function JumpStatus() {
  const s = useNet((n) => n.jump),
    players = useNet((n) => n.players),
    id = useNet((n) => n.id);
  if (!s) return null;
  const alive = players.filter((p) => !p.dead),
    me = players.find((p) => p.id === id);
  let hint = i18n.t("Раунд") + " " + s.round;
  if (s.phase === "ready") hint = i18n.t("Старт через") + " " + s.remaining;
  else if (s.phase === "end")
    hint =
      (s.winner ? i18n.t("Победа") + " · " + s.winner : i18n.t("Ничья")) +
      " · " +
      s.remaining;
  else if (me?.dead)
    hint = i18n.t("Вы выбыли") + " · " + (alive[0]?.nick || i18n.t("Ожидание"));
  else if (me) {
    const a = Math.atan2(me.x - spinner, me.z);
    const low = wrap(a - s.low, tau) / s.lowStep,
      high = wrap(a - s.high, Math.PI) / s.highStep;
    if (Math.min(low, high) < 21)
      hint =
        Math.abs(low - high) < 8 ? (
          i18n.t("Смените позицию")
        ) : low < high ? (
          <b style={{ color: lowColor }}>
            {low < 10 ? i18n.t("↑ Прыгайте") : i18n.t("Нижняя близко")}
          </b>
        ) : (
          <b style={{ color: highColor }}>{i18n.t("↓ Удерживайте присед")}</b>
        );
  }
  return (
    <>
      {i18n.t("Клуб прыгунов")} · {alive.length}/6
      <br />
      {hint}
    </>
  );
}
function JumpRadar({ input }) {
  const s = useNet((n) => n.jump),
    players = useNet((n) => n.players),
    id = useNet((n) => n.id);
  if (!s) return null;
  return (
    <svg
      className="jump-radar"
      viewBox="-13 -13 26 26"
      aria-label={i18n.t("Перекладины и игроки")}
    >
      <g transform={"rotate(" + (input.yaw * 180) / Math.PI + ")"}>
        <circle r={radius} fill="#514087" stroke="#dacffa" strokeWidth=".3" />
        <path
          d="M0 -12V12"
          stroke={highColor}
          strokeWidth="1.1"
          transform={"rotate(" + (-s.high * 180) / Math.PI + ")"}
        />
        <path
          d="M0 0V12"
          stroke={lowColor}
          strokeWidth="1.1"
          transform={"rotate(" + (-s.low * 180) / Math.PI + ")"}
        />
        <circle r={core} fill="#231c42" />
        {players
          .filter((p) => !p.dead)
          .map((p) => (
            <circle
              key={p.id}
              cx={p.x - spinner}
              cy={p.z}
              r={p.id === id ? 1.24 : 0.64}
              fill={p.id === id ? "white" : "#ffce87"}
              stroke="#231c42"
              strokeWidth=".3"
            />
          ))}
      </g>
    </svg>
  );
}
export function JumpUI({ input }) {
  const dead = useNet((s) => s.players.find((p) => p.id === s.id)?.dead);
  const release = () => {
    input.duck = false;
    input.changed = true;
  };
  return (
    <>
      <JumpRadar input={input} />
      <div className="score jump-score">
        <JumpStatus />
      </div>
      <button className="back-hub" onClick={() => send("exit")}>
        {i18n.t("В хаб")}
      </button>
      {!dead && (
        <button
          className="duck-button"
          aria-label={i18n.t("Присесть")}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            input.duck = true;
            input.changed = true;
          }}
          onPointerCancel={release}
          onPointerUp={release}
          onLostPointerCapture={release}
        >
          ↓<small>{i18n.t("Присесть")}</small>
        </button>
      )}
    </>
  );
}
