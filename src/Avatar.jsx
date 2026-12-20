import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import Bricks from "./Bricks";
import { parts, pack } from "./model";
export function Avatar({ model, legs, crouch = false }) {
  const packed = useMemo(
    () =>
      parts.map(([id, , dim, center]) => {
        const pivot = id.endsWith("Leg") ? 6 : 0;
        const boxes = pack(model[id] || {}, dim).map((b) => [
          b.x + (b.w - dim[0]) / 2,
          b.y + (b.h - dim[1]) / 2 - pivot,
          b.z + (b.d - dim[2]) / 2,
          b.w,
          b.h,
          b.d,
          b.color,
        ]);
        return { id, boxes, at: [center[0], center[1] + pivot, center[2]] };
      }),
    [model],
  );
  const bend = useRef(0);
  useFrame((_, dt) => {
    if (!crouch && !bend.current) return;
    bend.current +=
      ((crouch ? 1 : 0) - bend.current) * (1 - Math.exp(-dt * 30));
    if (!crouch && bend.current < 0.002) bend.current = 0;
    const k = bend.current;
    for (const { id, at } of packed) {
      const bone = legs.current[id];
      if (!bone) continue;
      bone.position.y = at[1] - 9.92 * k;
      if (id.endsWith("Leg")) bone.rotation.x = -1.396 * k;
      else {
        bone.position.z = at[2] + (id === "head" ? 3 : 1.5) * k;
        bone.rotation.x =
          (id === "torso" ? 0.26 : id === "head" ? 0 : 0.65) * k;
      }
    }
  });
  return (
    <bone scale={1 / 16}>
      {packed.map(({ id, boxes, at }) => (
        <bone
          name={id}
          position={at}
          key={id}
          ref={(bone) => {
            legs.current[id] = bone;
          }}
        >
          {boxes.length > 0 && <Bricks boxes={boxes} />}
        </bone>
      ))}
    </bone>
  );
}
