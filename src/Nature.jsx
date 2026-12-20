import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { Vector3 } from "three";
import Bricks from "./Bricks";
import { useNet, admin } from "./network";
import { animal, breach, deposit, resources } from "./resources";
import { groundHeight, chunkSize } from "./map";
import { animals, fieldTools } from "./fieldModels";
import { AnimatedItem } from "./Motion";

const now = () => Date.now() + useNet.getState().clockOffset;
export function FieldHand({ player, first = false }) {
  const ref = useRef();
  const model = fieldTools[player.hand];
  useFrame(({ camera }) => {
    if (!ref.current || !first) return;
    ref.current.position
      .set(Math.min(0.19, 0.21 * camera.aspect), -0.143, -0.52)
      .applyQuaternion(camera.quaternion)
      .add(camera.position);
    ref.current.quaternion.copy(camera.quaternion);
  });
  if (!model) return null;
  const rod = player.hand === "rod";
  return (
    <group
      ref={ref}
      position={first ? undefined : [-0.44, 0.95, rod ? 1.12 : 0.85]}
      rotation-y={first ? 0 : Math.PI}
      scale={first ? (rod ? 0.011 : 0.008) : 0.043}
    >
      <group
        rotation-x={rod ? 0.35 : first ? 0.18 : 0}
        rotation-y={first && !rod ? 0.34 : 0}
      >
        <AnimatedItem
          {...model}
          started={performance.now() - (now() - player.swing)}
        />
      </group>
    </group>
  );
}
export function FloatLine({ player }) {
  const ref = useRef(),
    point = player.cast.point;
  useFrame(() => {
    ref.current.position.y =
      point[1] +
      (now() >= player.cast.bite
        ? 0.15 * Math.sin(now() * 0.022)
        : 0.04 * Math.sin(now() * 0.005));
  });
  return (
    <>
      <Line
        points={[[player.x, player.y + 1.6, player.z], point]}
        color="#eafcff"
        lineWidth={1}
      />
      <mesh ref={ref} position={point}>
        <sphereGeometry args={[0.15, 10, 7]} />
        <meshBasicMaterial color="#ff6c54" />
      </mesh>
    </>
  );
}
function Creature({ zone, item }) {
  const ref = useRef(),
    model = animals[item.loot];
  useFrame(() => {
    const p = animal(zone, item, now());
    ref.current.position.set(p.x, p.y, p.z);
    ref.current.rotation.y = p.yaw;
  });
  return (
    <group ref={ref} scale={zone.kind === "lake" ? 0.059 : 0.052}>
      <AnimatedItem {...model} loop phase={item.i * 0.32} />
    </group>
  );
}
function Fruit({ zone, item }) {
  const ref = useRef(),
    ready = zone.removed[item.key] ?? zone.born + 9000;
  useFrame(() => {
    const f = Math.min(1, Math.max(0, 1 - (ready - now()) / 9000));
    ref.current.visible = f > 0;
    ref.current.scale.setScalar(0.2 + 0.42 * f);
    ref.current.rotation.y = now() * 0.0006;
  });
  return (
    <mesh ref={ref} position={[item.x, item.y, item.z]}>
      <boxGeometry />
      <meshStandardMaterial
        color={resources[item.loot][1]}
        emissive={resources[item.loot][1]}
        emissiveIntensity={0.26}
      />
    </mesh>
  );
}
function blocks(zone) {
  const boxes = [];
  for (const o of zone.nodes) {
    if (zone.removed[o.key]) continue;
    const { x, y, z } = o;
    if (o.trunk) {
      boxes.push(
        [x, y + 1.8, z, 0.62, 3.8, 0.62, "#453b6d"],
        [x, y + 4.12, z, 1.8, 0.9, 1.8, "#a4d5ff"],
        [x, y + 3.45, z, 3.28, 0.6, 3.28, "#638ace"],
        [x, y + 4.78, z, 0.72, 0.56, 0.72, "#c0f6ff"],
      );
      for (let i = 0; i < 4; i++) {
        const a = Math.cos((i * Math.PI) / 2),
          b = Math.sin((i * Math.PI) / 2);
        boxes.push(
          [
            x + a * 0.72,
            y + 3,
            z + b * 0.72,
            0.28 + Math.abs(a) * 1.3,
            0.24,
            0.28 + Math.abs(b) * 1.3,
            "#514977",
          ],
          [
            x + a * 1.23,
            y + 2.7 + (i % 2) * 0.22,
            z + b * 1.23,
            0.12,
            0.66 - (i % 2) * 0.32,
            0.12,
            "#93e7ef",
          ],
        );
      }
    } else if (
      zone.kind === "ore" ||
      zone.kind === "pit" ||
      zone.kind === "relic"
    ) {
      const pit = zone.kind === "pit",
        Y = pit ? y - 0.5 : y;
      const key = pit ? deposit(zone, o.key, o.depth) : o.loot,
        c = resources[key][1];
      if (pit) {
        const h = 13 - o.depth;
        boxes.push([
          x,
          y - h / 2,
          z,
          1,
          h,
          1,
          o.depth === 12 ? "#302642" : o.depth === 0 ? "#625778" : "#413856",
        ]);
        if (o.depth === 12) continue;
      } else
        boxes.push([
          x,
          y,
          z,
          0.98,
          0.98,
          0.98,
          key === "prism" ? "#9757df" : "#555870",
        ]);
      for (let n = 0; n < 5; n++) {
        const a = ((n % 3) - 1) * 0.27,
          b = (Math.floor(n / 3) - 0.5) * 0.49 + (n % 2) * 0.12;
        const size = n % 2 ? 0.17 : 0.21;
        boxes.push([x + a, Y + 0.503, z + b, size, 0.025, size, c]);
        if (!pit)
          for (const d of [-1, 1])
            boxes.push(
              [x + a, Y + b, z + d * 0.493, size, size, 0.025, c],
              [x + d * 0.493, Y + a, z + b, 0.025, size, size, c],
            );
      }
    }
  }
  return boxes;
}
const Zone = React.memo(function Zone({ zone }) {
  const boxes = useMemo(() => blocks(zone), [zone]);
  return (
    <>
      {boxes.length > 0 && <Bricks boxes={boxes} />}
      {zone.kind === "lake" && (
        <>
          <mesh
            rotation-x={-Math.PI / 2}
            position={[zone.x, zone.base, zone.z]}
          >
            <circleGeometry args={[zone.radius, 48]} />
            <meshStandardMaterial
              color="#1cc8db"
              roughness={0.22}
              transparent
              opacity={0.74}
            />
          </mesh>
          <mesh
            rotation-x={-Math.PI / 2}
            position={[zone.x, zone.base + 0.015, zone.z]}
          >
            <ringGeometry args={[zone.radius - 0.12, zone.radius + 0.06, 48]} />
            <meshBasicMaterial color="#acfff6" />
          </mesh>
        </>
      )}
      {zone.nodes.map((o) =>
        zone.kind === "tree" && !o.trunk ? (
          <Fruit key={o.key} zone={zone} item={o} />
        ) : zone.removed[o.key] ? null : ["lake", "mouse"].includes(
            zone.kind,
          ) ? (
          <Creature key={o.key} zone={zone} item={o} />
        ) : null,
      )}
    </>
  );
});
function Worm() {
  const ref = useRef(),
    temp = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    const t = now(),
      path = breach(t),
      root = ref.current;
    root.visible = path.age < 15500;
    if (!root.visible) return;
    temp.set(path.x, 0, path.z).sub(camera.position);
    const dist = temp.length(),
      scale = admin ? 1 : Math.min(1, 118 / Math.max(1, dist));
    root.position.copy(camera.position).addScaledVector(temp, scale);
    root.scale.setScalar(scale);
    root.rotation.y = -path.angle;
    root.children.forEach((part, i) => {
      const u = (path.age - i * 225) / 10000;
      part.visible =
        u >= 0 && u <= 1.05 && (dist < 155 || admin || i % 2 === 0);
      if (!part.visible) return;
      const x = 86 * (u - 0.5),
        y = 162 * u * (1 - u) - 5;
      part.position.set(x, y, 0);
      part.rotation.z = Math.atan2(162 * (1 - 2 * u), 86) - Math.PI / 2;
      part.scale.y = dist >= 155 && !admin ? 2 : 1;
    });
  });
  return (
    <group ref={ref}>
      {Array.from({ length: 22 }, (_, i) => {
        const r = 5 - Math.max(0, i - 12) * 0.41;
        return (
          <group key={i}>
            <mesh>
              <cylinderGeometry args={[r, r * 0.94, 4.4, 12]} />
              <meshStandardMaterial
                flatShading
                fog={false}
                color={["#b47155", "#dc9966", "#c0815e"][i % 3]}
              />
            </mesh>
            {i === 0 && (
              <>
                <mesh position-y={2.25}>
                  <cylinderGeometry args={[4.35, 4.35, 0.2, 16]} />
                  <meshBasicMaterial color="#391f39" fog={false} />
                </mesh>
                {Array.from({ length: 12 }, (_, k) => (
                  <mesh
                    key={k}
                    position={[
                      3.9 * Math.sin((k * Math.PI) / 6),
                      3.12,
                      3.9 * Math.cos((k * Math.PI) / 6),
                    ]}
                  >
                    <coneGeometry args={[0.86, 2.1, 4]} />
                    <meshBasicMaterial color="#ffdb9c" fog={false} />
                  </mesh>
                ))}
              </>
            )}
          </group>
        );
      })}
    </group>
  );
}
export function Nature() {
  const zones = useNet((s) => s.zones),
    view = useNet((s) => s.view);
  const casts = useNet((s) => s.players);
  return (
    <>
      {zones
        .filter(
          (z) =>
            Math.max(
              Math.abs(z.x - view.cx * chunkSize),
              Math.abs(z.z - view.cz * chunkSize),
            ) <
            (view.radius + 1) * chunkSize + z.radius,
        )
        .map((z) => (
          <Zone key={z.id} zone={z} />
        ))}
      {casts
        .filter((p) => p.cast)
        .map((p) => (
          <FloatLine key={p.id} player={p} />
        ))}
      <Worm />
    </>
  );
}
