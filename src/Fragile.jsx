import i18n from "i18next";
import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { location, colors, gap, area } from "./floor";
import { tower } from "./map";
import { Color, Matrix4 } from "three";
import { useNet, send, admin } from "./network";

function Layer({ level, tiles }) {
  const ref = useRef();
  const body = useRef(),
    tops = useRef();
  React.useLayoutEffect(() => {
    const matrix = new Matrix4(),
      tint = new Color();
    let count = 0;
    for (let i = level * area; i < (level + 1) * area; i++) {
      if (tiles[i] === 2) continue;
      const [x, y, z] = location(i),
        hot = tiles[i] === 1;
      body.current.setMatrixAt(count, matrix.makeTranslation(x, y - 0.2, z));
      body.current.setColorAt(
        count,
        tint.set(hot ? "#ec393f" : colors[level]).multiplyScalar(0.52),
      );
      tops.current.setMatrixAt(count, matrix.makeTranslation(x, y - 0.045, z));
      tops.current.setColorAt(count, tint.set(hot ? "#ffcd55" : colors[level]));
      count++;
    }
    for (const mesh of [body.current, tops.current]) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [tiles, level]);
  useFrame(({ camera }) => {
    ref.current.visible =
      admin || level * gap < camera.userData.followHeight + 2.6;
  });
  return (
    <group ref={ref}>
      <instancedMesh
        ref={body}
        args={[undefined, undefined, area]}
        frustumCulled={false}
      >
        <boxGeometry args={[1.92, 0.28, 1.92]} />
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh
        ref={tops}
        args={[undefined, undefined, area]}
        frustumCulled={false}
      >
        <boxGeometry args={[1.82, 0.09, 1.82]} />
        <meshLambertMaterial />
      </instancedMesh>
    </group>
  );
}
export default function Fragile() {
  const tiles = useNet((s) => s.arena?.tiles);
  return (
    <>
      <mesh position={[tower, 8, 0]}>
        <sphereGeometry args={[62, 32, 18]} />
        <meshBasicMaterial side={1} color="#201938" />
      </mesh>
      <mesh position={[tower, -4, 0]}>
        <cylinderGeometry args={[42, 42, 1, 48]} />
        <meshBasicMaterial color="#a82a65" />
      </mesh>
      {[13, 16, 20, 25, 31].map((r) => (
        <mesh key={r} rotation-x={-Math.PI / 2} position={[tower, -3.45, 0]}>
          <ringGeometry args={[r, r + 0.15, 64]} />
          <meshBasicMaterial color="#fa689d" />
        </mesh>
      ))}
      {tiles && colors.map((c, i) => <Layer key={c} tiles={tiles} level={i} />)}
    </>
  );
}
export function FloorStatus() {
  const status = useNet((s) => s.floor || s.arena),
    players = useNet((s) => s.players),
    id = useNet((s) => s.id);
  const alive = players.filter((p) => !p.dead),
    dead = players.find((p) => p.id === id)?.dead;
  if (!status) return null;
  return (
    <>
      {i18n.t("Хрупкий пол")} · {alive.length}/6
      <br />
      {status.phase === "ready" ? (
        <b>
          {i18n.t("Старт через")} {status.remaining} · Бегите и прыгайте
        </b>
      ) : status.phase === "end" ? (
        <b>
          {status.winner
            ? i18n.t("Победитель") + " — " + status.winner
            : i18n.t("Ничья")}{" "}
          · {status.remaining}
        </b>
      ) : dead ? (
        i18n.t("Вы выбыли · Наблюдение за") + " " + (alive[0]?.nick || "…")
      ) : (
        i18n.t("Раунд") + " " + status.round + " · " + i18n.t("Плиты исчезают")
      )}
    </>
  );
}
export function FloorUI() {
  return (
    <>
      <div className="score">
        <FloorStatus />
      </div>
      <button className="back-hub" onClick={() => send("exit")}>
        {i18n.t("В хаб")}
      </button>
    </>
  );
}
