import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { pack } from "./model";
import { neutral } from "./equipment";
import { useNet } from "./network";
import Bricks from "./Bricks";

const cubic = (t, a, b) =>
  3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
export function sample({ curve: [a, b, c, d], frames }, time) {
  if (time <= 0) return frames[0].slice(1);
  if (time >= 1) return frames.at(-1).slice(1);
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (cubic(mid, a, c) < time) lo = mid;
    else hi = mid;
  }
  const t = cubic((lo + hi) / 2, b, d);
  const index = frames.findIndex((f) => f[0] >= t);
  if (index < 0) return frames.at(-1).slice(1);
  if (!index) return frames[0].slice(1);
  const from = frames[index - 1],
    to = frames[index],
    k = (t - from[0]) / (to[0] - from[0]);
  return from.slice(1).map((v, i) => v + (to[i + 1] - v) * k);
}

export function AnimatedItem({ cells, clip, started, pose, progress }) {
  const root = useRef(),
    part = useRef(),
    flash = useRef();
  const [fixed, hidden, tip] = useMemo(() => {
    const fixed = [],
      hidden = [];
    let tip = [0, 0, 10];
    for (const b of pack(cells, [20, 20, 20])) {
      const x = b.x + b.w / 2 - 10,
        y = b.y + b.h / 2 - 10;
      if (b.z - 10 < tip[2]) tip = [x, y, b.z - 10];
      (b.color === clip?.hide ? hidden : fixed).push([
        x,
        y,
        b.z + b.d / 2 - 10,
        b.w,
        b.h,
        b.d,
        b.color,
      ]);
    }
    return [fixed, hidden, tip];
  }, [cells, clip?.hide]);
  useFrame(() => {
    const t =
      progress ?? (clip ? (performance.now() - started) / clip.duration : 2);
    const active = !!clip && t >= 0 && t <= 1;
    const [x, y, z, rx, ry, rz] = pose || (active ? sample(clip, t) : neutral);
    root.current.position.set(x, y, z);
    const rad = Math.PI / 180;
    root.current.rotation.set(rx * rad, ry * rad, rz * rad);
    part.current.visible = !(
      active &&
      !pose &&
      t >= clip.start &&
      t < clip.end
    );
    flash.current.visible = !!(
      active &&
      !pose &&
      clip.flash &&
      t * clip.duration < 70
    );
  });
  return (
    <group ref={root}>
      {!!fixed.length && <Bricks boxes={fixed} />}
      <group ref={part}>{!!hidden.length && <Bricks boxes={hidden} />}</group>
      <group ref={flash} position={tip} visible={false}>
        <mesh position-z={-2} scale={[1.6, 1.6, 3]}>
          <octahedronGeometry />
          <meshBasicMaterial color="#ffac32" />
        </mesh>
        <mesh position-z={-1} scale={[2.8, 0.7, 1]}>
          <octahedronGeometry />
          <meshBasicMaterial color="#fff4b1" />
        </mesh>
      </group>
    </group>
  );
}

function Playback({ data, action }) {
  return (
    <AnimatedItem
      cells={data.cells}
      clip={action && data.clips[action.event]}
      started={action && action.time}
    />
  );
}
export function Weapon({ id, asset }) {
  const data = useNet((s) => s.assets[asset]),
    action = useNet((s) => s.actions[id]);
  return data?.cells ? (
    <Playback
      key={asset}
      data={data}
      action={action?.asset === asset && action}
    />
  ) : null;
}
