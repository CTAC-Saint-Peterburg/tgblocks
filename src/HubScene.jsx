import { Board, Pocket, Wager } from "./TableMotion";
import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useNet } from "./network";
import { pack, parts } from "./model";
import { standardSkin } from "./skin";
import Bricks from "./Bricks";
import { hall, shop, tables, seatAngle } from "./hub";
const dark = "#292543",
  wood = "#944d45",
  gold = "#ffb540",
  mint = "#50ebcc",
  ivory = "#fff1d2",
  violet = "#9972ff";
const coin = [];
for (const side of [-1, 1]) {
  coin.push(
    [0, 0.31 * side, 0, 0.94, 0.32, 0.16, gold],
    [0.31 * side, 0, 0, 0.32, 0.3, 0.16, gold],
  );
  for (const k of [0.43, 0.18])
    coin.push(
      [0, k * side, 0.09, k * 2 + 0.06, 0.06, 0.05, ivory],
      [k * side, 0, 0.09, 0.06, k * 2, 0.05, ivory],
    );
}
export function Coin() {
  const ref = useRef();
  useFrame(({ clock }) => {
    ref.current.rotation.y = 0.56 * Math.sin(clock.elapsedTime * 1.6);
  });
  return (
    <group ref={ref} rotation-z={-0.12}>
      <Bricks boxes={coin} />
    </group>
  );
}
function Figure({ model = standardSkin, sitting = false, tint }) {
  const boxes = useMemo(
    () =>
      parts
        .filter(([id]) => !sitting || id !== "rightArm")
        .flatMap(([id, , dim, center]) =>
          pack(model[id] || {}, dim).map((b) => {
            let [x, y, z] = [b.x, b.y, b.z].map(
              (n, i) => center[i] + n + ([b.w, b.h, b.d][i] - dim[i]) / 2,
            );
            const leg = sitting && id.endsWith("Leg");
            return [
              x,
              leg ? 12 : y,
              leg ? 12 - y : z,
              b.w,
              leg ? b.d : b.h,
              leg ? b.h : b.d,
              tint && id === "torso" ? tint : b.color,
            ];
          }),
        ),
    [model, sitting, tint],
  );
  return (
    <group scale={1 / 16}>
      <Bricks boxes={boxes} />
    </group>
  );
}
const stand = [
  [0, 0.5, 0.75, 3.8, 0.85, 0.85, wood],
  [0, 0.99, 0.75, 4.2, 0.18, 1, dark],
  [0, 0.73, 1.19, 3.7, 0.1, 0.06, gold],
  [0, 1.45, -1.1, 3.9, 2.9, 0.15, dark],
  [0, 2.95, 0, 4.45, 0.26, 2.9, wood],
  ...[-1, 1].map((s) => [1.87 * s, 1.42, 0.97, 0.18, 2.84, 0.18, gold]),
  ...Array.from({ length: 11 }, (_, i) => [
    (i - 5) * 0.4,
    2.85,
    0.9,
    0.4,
    0.42,
    1.46,
    i % 2 ? ivory : "#fb6c56",
  ]),
  ...[mint, violet, "#57beff", gold].map((c, i) => [
    i * 0.36 - 1.42,
    1.23,
    0.9,
    0.3,
    0.3,
    0.3,
    c,
  ]),
];
const house = [
  [0, 0.03, 0, 16.3, 0.06, 8.35, dark],
  [0, 2.3, -4.1, 16.3, 4.6, 0.24, dark],
  [0, 4.62, 0, 16.95, 0.36, 9, dark],
  [0, 4.55, 4.52, 16.8, 0.12, 0.08, mint],
  [0, 4.1, 4.24, 16.46, 0.65, 0.26, "#4c3580"],
  [0, 3.77, 4.41, 16.4, 0.08, 0.08, gold],
  ...[-1, 1].flatMap((s) => [
    [s * 8.1, 2.3, 0, 0.23, 4.6, 8.4, dark],
    [s * 8, 2, 4.2, 0.46, 4, 0.46, violet],
    [s * 8, 2, 4.46, 0.11, 4, 0.06, mint],
  ]),
  ...tables.flatMap((x) => [
    [x, 2.32, -3.93, 4.52, 3, 0.16, "#423462"],
    [x, 2.32, -3.82, 4.2, 2.68, 0.1, "#203b51"],
    [x, 4.4, 0, 3, 0.12, 0.48, ivory],
    [x, 0.08, 4, 4, 0.05, 0.11, mint],
  ]),
];
function Table({ index }) {
  const view = useNet((s) => s.tables?.[index]),
    me = useNet((s) => s.poker);
  const game = me?.index === index ? me : view;
  const assets = useNet((s) => s.assets);
  return (
    <group position-x={tables[index]}>
      {[
        [0.5, 0.45, 0.9, dark],
        [1.45, 0.94, 0.18, wood],
        [1.46, 1.045, 0.04, gold],
        [1.32, 1.076, 0.05, "#16705e"],
      ].map(([r, y, h, c]) => (
        <mesh key={y} position-y={y}>
          <cylinderGeometry args={[r, r, h, 12]} />
          <meshStandardMaterial color={c} />
        </mesh>
      ))}
      <mesh position-y={1.103} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.93, 0.949, 48]} />
        <meshBasicMaterial color="#9cdcc0" />
      </mesh>
      {me?.index === index && <Board game={me} />}
      {Array.from(
        { length: me?.index === index ? 0 : game?.count || 0 },
        (_, i) => (
          <mesh key={i} position={[(i - 2) * 0.24, 1.115, 0]}>
            <boxGeometry args={[0.21, 0.025, 0.31]} />
            <meshBasicMaterial color={ivory} />
          </mesh>
        ),
      )}
      {[0, 1, 2, 3].map((i) => {
        const seat = game?.seats[i],
          player = seat?.id ? seat : null;
        const mine = me?.index === index && me.seat === i;
        return (
          <group key={i} rotation-y={seatAngle(i)}>
            <group position-z={1.85} rotation-y={Math.PI}>
              <Bricks
                boxes={[
                  [0, 0.32, 0, 0.46, 0.64, 0.46, wood],
                  [0, 0.665, 0, 0.93, 0.12, 0.82, violet],
                  [0, 1, -0.41, 0.94, 0.8, 0.13, dark],
                ]}
              />
              {!mine && (
                <Figure
                  sitting
                  model={assets[player?.asset]}
                  tint={player ? null : [violet, mint, gold, "#fc7c8e"][i]}
                />
              )}
            </group>
            {!mine &&
              !seat?.fold &&
              [-1, 1].map((s) => (
                <mesh
                  key={s}
                  position={[s * 0.125, 1.126, 1.1]}
                  rotation-y={s * -0.13}
                >
                  <boxGeometry args={[0.22, 0.04, 0.32]} />
                  <meshStandardMaterial color="#ba597c" />
                </mesh>
              ))}
            {seat && (
              <Wager mine={mine} seat={seat} settled={game.stage === 4} />
            )}
            {mine && !seat.fold && <Pocket key={game.round} seat={seat} />}
            {game?.turn === i && (
              <mesh position={[-0.34, 1.132, 0.85]}>
                <cylinderGeometry args={[0.075, 0.075, 0.044, 12]} />
                <meshBasicMaterial color={gold} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}
export function HubScene() {
  const c = useNet((s) => s.world.hall || hall);
  return (
    <>
      <group position={[shop.x, 0.12, shop.z]}>
        <Bricks boxes={stand} />
        <Figure tint={gold} />
        <group position={[0, 3.74, 1]} scale={1.13}>
          <Coin />
        </group>
      </group>
      <group position={[c.x, 0.12, c.z]}>
        <Bricks boxes={house} />
        {tables.map((x, i) => (
          <group position={[x, 4.33, 4.58]} key={i} rotation-z={-0.16}>
            <Bricks
              boxes={[
                [0, 0, 0, 0.85, 1.14, 0.1, ivory],
                [0, 0, 0.06, 0.4, 0.4, 0.04, i === 1 ? dark : "#e23e62"],
              ]}
            />
          </group>
        ))}
        {tables.map((x, i) => (
          <Table key={i} index={i} />
        ))}
      </group>
    </>
  );
}
