import React, { useEffect, useRef, useMemo, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Vector3, Matrix4, Quaternion } from "three";
import { useTranslation } from "react-i18next";
import { arc, ease, unit, flightMs, fallPose, respawnMs } from "./animation";
import { teams } from "./arena";
import { useNet } from "./network";

const left = (until) => until - Date.now() - useNet.getState().clockOffset;
export function Fall({ until, children }) {
  const ref = useRef();
  useFrame(() => {
    const g = ref.current;
    if (!until) {
      if (g.rotation.x) {
        g.rotation.x = g.position.y = 0;
        g.scale.setScalar(1);
      }
      return;
    }
    const pose = fallPose(left(until));
    g.rotation.x = pose.angle;
    g.position.y = pose.lift;
    g.scale.setScalar(pose.scale);
  });
  return <group ref={ref}>{children}</group>;
}
export function Respawn({ until }) {
  const { t } = useTranslation();
  const [ms, set] = useState(() => left(until));
  useEffect(() => {
    const timer = setInterval(() => set(left(until)), 42);
    return () => clearInterval(timer);
  }, [until]);
  return (
    <div className="respawning">
      <div>
        <strong>{Math.max(1, Math.min(3, Math.ceil(ms / 1000)))}</strong>
        {t("Возрождение…")}
        <progress value={unit(1 - ms / respawnMs)} max={1} />
      </div>
    </div>
  );
}
// One instanced draw for every concurrent streak and burst in the scene.
function Particles({ kind }) {
  const ref = useRef();
  const pool = useMemo(() => {
    const origins = new WeakMap();
    const mat = new Matrix4(),
      tint = new Color(),
      scale = new Vector3(),
      pos = new Vector3(),
      q = new Quaternion();
    const forward = new Vector3(0, 0, 1),
      start = new Vector3(),
      end = new Vector3(),
      dir = new Vector3();
    let n = 0;
    function put(x, y, z, w, h, d, color, rot) {
      if (n >= 720) return;
      mat.compose(pos.set(x, y, z), rot, scale.set(w, h, d));
      ref.current.setMatrixAt(n, mat);
      ref.current.setColorAt(n++, tint.set(color));
    }
    return (camera) => {
      const mesh = ref.current,
        state = useNet.getState(),
        time = performance.now();
      n = 0;
      for (const e of state.effects) {
        if (e.kind !== kind) continue;
        const age = time - e.time;
        if (age > 1350) continue;
        const color = teams[e.team];
        if (kind === "goal") {
          if (age >= 1300) continue;
          const t = unit(age / 1300);
          for (let i = 0; i < 68; i++) {
            const a = i * 2.39;
            q.setFromAxisAngle(forward, a + t * 10);
            put(
              15.7 * e.side - e.side * t * (2 + (i % 6)),
              0.5 + arc(t) * (3 + (i % 4)),
              Math.sin(a) * (1 + t * 5),
              0.09,
              0.22,
              0.07,
              i % 3 ? color : "#ffe280",
              q,
            );
          }
          continue;
        }
        start.fromArray(e.from);
        end.fromArray(e.to);
        if (e.id === state.id) {
          if (!origins.has(e))
            origins.set(
              e,
              new Vector3(Math.min(0.108, camera.aspect * 0.09), -0.082, -0.65)
                .applyQuaternion(camera.quaternion)
                .add(camera.position),
            );
          start.copy(origins.get(e));
        }
        dir.subVectors(end, start);
        const len = dir.length(),
          duration = flightMs(len);
        if (len < 0.01) continue;
        dir.normalize();
        if (age < duration) {
          const d = (age / duration) * len,
            r = e.tool === "blast" ? 0.125 : 0.043;
          q.setFromUnitVectors(forward, dir);
          for (let i = 0; i < 5; i++) {
            const offset = d - i * Math.min(0.31, len * 0.026);
            if (offset < 0) break;
            const width = r * (1 - i * 0.17);
            put(
              start.x + offset * dir.x,
              start.y + offset * dir.y,
              start.z + offset * dir.z,
              width,
              width,
              Math.min(0.33, len * 0.03),
              i === 0 ? "#fffce7" : i === 1 ? "#ffdb68" : color,
              q,
            );
          }
        } else if (e.impact) {
          const boom = e.tool === "blast",
            f = unit((age - duration) / (boom ? 450 : 210));
          if (f >= 1) continue;
          const size = (1 - f) * (boom ? 0.19 : 0.06);
          for (let j = 0; j < (boom ? 26 : 9); j++) {
            const a = j * 2.4,
              r = (boom ? 2.45 : 0.51) * ease(f);
            q.setFromAxisAngle(forward, a + f * 6);
            put(
              end.x + r * (Math.cos(a) - dir.x * 0.65),
              end.y + r * Math.sin(a) + arc(f) * 0.14,
              end.z + r * (Math.sin(a * 7) - dir.z * 0.65),
              size,
              size * 1.6,
              size,
              j % 2 ? "#fff2b1" : e.hit ? color : "#ffa540",
              q,
            );
          }
        }
      }
      if (!mesh.count && !n) return;
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
  }, [kind]);
  useFrame(({ camera }) => pool(camera));
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, 720]}
      frustumCulled={false}
    >
      <boxGeometry />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
export function Projectiles() {
  return <Particles kind="shot" />;
}
export function GoalEffects() {
  return <Particles kind="goal" />;
}
