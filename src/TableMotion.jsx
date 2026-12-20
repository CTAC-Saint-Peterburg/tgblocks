import React, { useMemo, useRef, useEffect, useLayoutEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { CanvasTexture, SRGBColorSpace, Matrix4, Color, Vector3 } from "three";
import { betPose, denominations, ease, arc } from "./animation";
import { useNet } from "./network";
import Bricks from "./Bricks";

const now = () => Date.now() + useNet.getState().clockOffset;
function Face({ card }) {
  const map = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 352;
    const g = c.getContext("2d");
    g.fillStyle = "#fffaf0";
    g.beginPath();
    g.roundRect(0, 0, 256, 352, 20);
    g.fill();
    g.fillStyle = card >= 13 && card < 39 ? "#c72f50" : "#20203a";
    const suit = "♠♥♦♣"[Math.floor(card / 13)],
      rank = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"][
        card % 13
      ];
    g.font = "bold 96px Arial";
    g.fillText(rank, 11, 91);
    g.font = "90px Arial";
    g.fillText(suit, 12, 171);
    g.textAlign = "center";
    g.font = "148px Arial";
    g.fillText(suit, 154, 270);
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }, [card]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh>
      <planeGeometry args={[1, 1.375]} />
      <meshBasicMaterial map={map} alphaTest={0.4} />
    </mesh>
  );
}
function BoardCard({ card, i }) {
  const ref = useRef(),
    start = useRef(performance.now());
  useFrame(() => {
    const f = ease((performance.now() - start.current - i * 32) / 320);
    ref.current.scale.setScalar(0.207 * f);
    ref.current.position.set((i - 2) * 0.226, 1.18 + 0.09 * arc(f), 0);
    ref.current.rotation.x = -1.05 - 0.52 * (1 - f);
  });
  return (
    <group ref={ref}>
      <Face card={card} />
    </group>
  );
}
export function Board({ game }) {
  return (
    <group rotation-y={(game.seat * Math.PI) / 2}>
      {game.board.map((c, i) => (
        <BoardCard key={game.round + "." + c} card={c} i={i} />
      ))}
    </group>
  );
}
const skin = "#cc9069",
  sleeve = "#495281";
const grip = [
  [-0.06, -0.148, 0.005, 0.173, 0.15, 0.12, skin],
  [-0.12, -0.22, 0.07, 0.17, 0.13, 0.24, sleeve],
  [-0.025, -0.09, 0.06, 0.105, 0.055, 0.05, skin],
];
export function Pocket({ seat }) {
  const ref = useRef(),
    start = useRef(performance.now());
  useFrame(({ camera, clock }) => {
    const f = ease((performance.now() - start.current) / 480);
    const w = Math.min(1, camera.aspect * 1.06);
    ref.current.position.set(
      -0.213 * w,
      1.44 - 0.37 * (1 - f) + 0.005 * Math.sin(clock.elapsedTime * 2),
      1.25,
    );
    ref.current.rotation.x = -0.48;
    ref.current.scale.setScalar(0.62 + 0.3 * w);
  });
  return (
    <group ref={ref}>
      <Bricks boxes={grip} />
      {seat.cards.map((c, i) => (
        <group
          key={c}
          scale={0.144}
          position={[(i - 0.5) * 0.108, i * 0.008, i * 0.014]}
          rotation-z={i ? -0.095 : 0.145}
        >
          <Face card={c} />
        </group>
      ))}
    </group>
  );
}
const colors = ["#9c7aff", "#f76061", "#ffbd3e"];
// Three denominations share one instanced draw, including contrasting chip edges.
function Chips({ amount }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const matrix = new Matrix4(),
      tint = new Color(),
      mesh = ref.current;
    let n = 0;
    denominations(amount).forEach((count, i) => {
      for (let j = 0; j < count; j++) {
        for (let band = 0; band < 2; band++) {
          matrix
            .makeScale(
              band ? 0.052 : 0.051,
              band ? 0.005 : 0.026,
              band ? 0.052 : 0.051,
            )
            .setPosition((i - 1) * 0.111, j * 0.032 + 0.014 + band * 0.006, 0);
          mesh.setMatrixAt(n, matrix);
          mesh.setColorAt(n++, tint.set(band ? "#ffeeca" : colors[i]));
        }
      }
    });
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [amount]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 48]}>
      <cylinderGeometry args={[1, 1, 1, 12]} />
      <meshStandardMaterial />
    </instancedMesh>
  );
}
const palm = [
  [0, 0, 0, 0.142, 0.1, 0.152, skin],
  [-0.07, -0.032, -0.01, 0.046, 0.069, 0.076, skin],
  [0, -0.035, -0.075, 0.118, 0.074, 0.047, skin],
];
const up = new Vector3(0, 1, 0);
export function Wager({ seat, settled, mine }) {
  const { stack, paid, motion } = seat;
  const amount = motion?.amount || 0;
  const hand = useRef(),
    arm = useRef(),
    chips = useRef(),
    before = useRef(),
    after = useRef(),
    pot = useRef(),
    oldPot = useRef();
  const dir = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const ms = motion ? now() - motion.at : 1000;
    const doing = amount && ms >= 0 && ms < 900;
    const pose = doing ? betPose(ms) : null;
    const pending = !!pose && !pose.picked,
      inAir = !!pose && pose.picked && !pose.landed;
    before.current.visible = pending;
    after.current.visible = !pending;
    pot.current.visible = !pending && !inAir && !settled;
    oldPot.current.visible = pending || inAir;
    chips.current.visible = inAir;
    if (inAir) {
      chips.current.position.set(...pose.chip);
      chips.current.rotation.z = pose.spin;
    }
    const h = hand.current;
    if (pose) h.position.set(...pose.hand);
    else
      h.position.set(
        mine ? 0.296 : 0.335,
        1.32 - (motion?.op === "check" ? 0.12 * arc(ms / 370) : 0),
        mine ? 1.324 : 1.34,
      );
    const a = arm.current;
    dir.set(0.34, mine ? 1.36 : 1.57, 1.87).sub(h.position);
    a.position.copy(h.position).addScaledVector(dir, 0.52);
    a.scale.y = dir.length();
    a.quaternion.setFromUnitVectors(up, dir.normalize());
  });
  return (
    <>
      <group position={[0.221, 1.11, 0.833]}>
        <group ref={before}>
          <Chips amount={stack + amount} />
        </group>
        <group ref={after}>
          <Chips amount={stack} />
        </group>
      </group>
      <group position={[0.05, 1.11, 0.658]}>
        <group ref={pot}>
          <Chips amount={paid} />
        </group>
        <group ref={oldPot}>
          <Chips amount={paid - amount} />
        </group>
      </group>
      <group ref={chips}>
        <Chips amount={amount} />
      </group>
      <group ref={hand}>
        <Bricks boxes={palm} />
      </group>
      <mesh ref={arm}>
        <boxGeometry args={[0.145, 1, 0.142]} />
        <meshLambertMaterial color={sleeve} />
      </mesh>
    </>
  );
}
