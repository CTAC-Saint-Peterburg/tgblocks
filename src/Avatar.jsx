import { gear } from "./resources";
import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import Bricks from "./Bricks";
import { parts, pack } from "./model";
import { emotes, samplePose } from "./emotes";

function Tears({ started, clip, preview }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    const t = playhead(clip, started, preview, clock);
    ref.current.visible = t > 0.17 && t < 0.91;
    ref.current.children.forEach((drop, i) => {
      const f = (t * 5 + i * 0.47) % 1;
      drop.position.set(i ? 2 : -2, 4 - 9 * f, 4.7 + 3 * f);
      drop.scale.setScalar(Math.sin(Math.PI * f) ** 0.5);
    });
  });
  return (
    <group ref={ref}>
      {[0, 1].map((i) => (
        <mesh key={i}>
          <boxGeometry args={[1.1, 2.4, 1.1]} />
          <meshBasicMaterial color="#58dcff" />
        </mesh>
      ))}
    </group>
  );
}
function playhead(clip, started, preview, clock) {
  return preview
    ? ((clock.elapsedTime * 1000) / clip.duration + 0.32) % 1
    : Math.max(0, (performance.now() - started) / clip.duration);
}

export function Avatar({ wear, model, legs, crouch = false, emote, preview }) {
  const clip = emotes[preview || emote?.name],
    upper = useRef(),
    rig = useRef(),
    playing = useRef(false),
    bend = useRef(0);
  const packed = useMemo(
    () =>
      parts.map(([id, , dim, center]) => {
        const leg = id.endsWith("Leg"),
          pivot = leg ? 6 : id.endsWith("Arm") ? 5 : id === "head" ? -4 : 0;
        const boxes = pack(model[id] || {}, dim).map((b) => [
          b.x + (b.w - dim[0]) / 2,
          b.y + (b.h - dim[1]) / 2 - pivot,
          b.z + (b.d - dim[2]) / 2,
          b.w,
          b.h,
          b.d,
          b.color,
        ]);
        return {
          id,
          leg,
          boxes,
          at: [center[0], center[1] + pivot - (leg ? 0 : 12), center[2]],
        };
      }),
    [model],
  );
  useFrame(({ clock }, dt) => {
    if (clip || playing.current) {
      const time =
        clip && !crouch ? playhead(clip, emote?.started, preview, clock) : 1;
      const pose = time < 1 ? samplePose(clip, time) : {};
      playing.current = time < 1;
      rig.current.position.set(...(pose.root || [0, 0, 0]));
      upper.current.rotation.set(...(pose.torso || [0, 0, 0]));
      for (const id of ["leftArm", "rightArm", "head"])
        legs.current[id].rotation.set(...(pose[id] || [0, 0, 0]));
    }
    if (!crouch && !bend.current) return;
    bend.current +=
      ((crouch ? 1 : 0) - bend.current) * (1 - Math.exp(-dt * 30));
    if (!crouch && bend.current < 0.002) bend.current = 0;
    const k = bend.current;
    for (const { id, at, leg } of packed) {
      const bone = legs.current[id];
      bone.position.y = at[1] - 9.92 * k;
      if (leg) bone.rotation.x = -1.396 * k;
      else {
        bone.position.z = at[2] + (id === "head" ? 3 : 1.5) * k;
        bone.rotation.x =
          (id === "torso" ? 0.26 : id === "head" ? 0 : 0.65) * k;
      }
    }
  });
  const render = ({ id, boxes, at }) => (
    <bone
      name={id}
      position={at}
      key={id}
      ref={(bone) => {
        legs.current[id] = bone;
      }}
    >
      {!!boxes.length && <Bricks boxes={boxes} />}
      {wear?.length > 0 && <Clothing wear={wear} id={id} />}
      {id === "head" && clip?.effect === "tears" && (
        <Tears clip={clip} started={emote?.started} preview={preview} />
      )}
    </bone>
  );
  return (
    <bone scale={1 / 16}>
      <bone ref={rig}>
        {packed.filter((p) => p.leg).map(render)}
        <bone ref={upper} position-y={12}>
          {packed.filter((p) => !p.leg).map(render)}
        </bone>
      </bone>
    </bone>
  );
}
function Clothing({ wear, id }) {
  const key =
    id === "torso"
      ? "body"
      : id === "head"
        ? "head"
        : id.endsWith("Arm")
          ? "arms"
          : "legs";
  if (!wear.includes(key)) return null;
  const boxes = {
    head: [
      [0, 7, 0, 9, 3, 9],
      [0, 6, 4.5, 9, 1, 2],
    ],
    body: [[0, 1, 0, 8.35, 9, 4.5]],
    arms: [[0, -5, 0, 4.5, 4, 4.5]],
    legs: [[0, -10, 0.5, 4.5, 4.2, 5.4]],
  };
  return <Bricks boxes={boxes[key].map((b) => [...b, gear[key][1]])} />;
}
