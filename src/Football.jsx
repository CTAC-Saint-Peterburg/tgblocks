import { GoalEffects } from "./Effects";
import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { field } from "./map";
import { useNet } from "./network";
import Bricks from "./Bricks";
const boxes = [];
for (let i = -8; i < 8; i++)
  boxes.push([i * 2 + 1, -0.15, 0, 2, 0.3, 20, i % 2 ? "#459f80" : "#52af87"]);
for (const side of [-1, 1]) {
  const color = side === 1 ? "#fb6874" : "#529fff";
  boxes.push(
    [0, 0.6, side * 10.1, 32, 1.2, 0.2, "#cedee9"],
    [side * 16, 4.45, 0, 0.4, 0.35, 8.35, color],
    [side * 17, -0.1, 0, 2, 0.2, 8, color],
  );
  for (const z of [-1, 1])
    boxes.push(
      [side * 16, 2.2, z * 4, 0.36, 4.4, 0.36, color],
      [side * 16, 0.65, z * 7, 0.24, 1.3, 6, color],
      [side * 17, 1, z * 4, 2, 2, 0.16, color],
    );
}
boxes.push([0, 0.01, 0, 0.1, 0.02, 20, "#ffffff"]);
export default function Football() {
  const ball = useRef();
  useFrame((_, dt) => {
    const pos = useNet.getState().ball;
    if (!pos) return;
    const v = ball.current.position,
      k = 1 - Math.exp(-dt * 22);
    ball.current.rotation.z -= (pos.x - field - v.x) * k;
    ball.current.rotation.x += (pos.z - v.z) * k;
    v.x += (pos.x - field - v.x) * k;
    v.y += (pos.y - v.y) * k;
    v.z += (pos.z - v.z) * k;
  });
  return (
    <group position={[field, 0, 0]}>
      <mesh>
        <sphereGeometry args={[56, 36, 18]} />
        <meshBasicMaterial side={1} color="#a6d7ef" />
      </mesh>
      <Bricks boxes={boxes} />
      <GoalEffects />
      <mesh rotation-x={-Math.PI / 2} position-y={0.02}>
        <ringGeometry args={[3, 3.12, 48]} />
        <meshBasicMaterial color="white" />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * 18, 2.2, 0]}
          rotation-y={Math.PI / 2}
        >
          <planeGeometry args={[8, 4.4, 14, 9]} />
          <meshBasicMaterial wireframe side={2} color="white" />
        </mesh>
      ))}
      <group ref={ball} position-y={1}>
        <mesh>
          <icosahedronGeometry args={[0.85, 1]} />
          <meshStandardMaterial flatShading color="#fffced" />
        </mesh>
        <mesh>
          <icosahedronGeometry args={[0.86, 1]} />
          <meshBasicMaterial color="#232944" wireframe />
        </mesh>
        {[-1, 1].flatMap((d) =>
          [0, 1, 2].map((a) => (
            <mesh
              key={d + "-" + a}
              position={[0, 1, 2].map((i) => (i === a ? d * 0.75 : 0))}
            >
              <dodecahedronGeometry args={[0.27]} />
              <meshLambertMaterial color="#253044" />
            </mesh>
          )),
        )}
      </group>
    </group>
  );
}
