import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { pack } from "./model";
import { neutral } from "./equipment";
import { useNet } from "./network";
import Bricks from "./Bricks";

import { sample } from "./animation";
export { sample } from "./animation";
const defaultSize = [20, 20, 20];
export function AnimatedItem({
  cells,
  clip,
  started,
  pose,
  progress,
  loop = false,
  phase = 0,
  size = defaultSize,
}) {
  const root = useRef(),
    part = useRef(),
    flash = useRef();
  const [fixed, hidden, tip] = useMemo(() => {
    const fixed = [],
      hidden = [];
    let tip = [0, 0, 10];
    for (const b of pack(cells, size)) {
      const x = b.x + b.w / 2 - 10,
        y = b.y + b.h / 2 - 10;
      if (b.z - size[2] / 2 < tip[2]) tip = [x, y, b.z - size[2] / 2];
      (b.color === clip?.hide ? hidden : fixed).push([
        x,
        y,
        b.z + b.d / 2 - size[2] / 2,
        b.w,
        b.h,
        b.d,
        b.color,
      ]);
    }
    return [fixed, hidden, tip];
  }, [cells, clip?.hide, size]);
  useFrame(() => {
    const t =
      progress ??
      (loop
        ? (performance.now() / clip.duration + phase) % 1
        : clip
          ? (performance.now() - started) / clip.duration
          : 2);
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
