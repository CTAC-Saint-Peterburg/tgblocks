import { Coin } from "./HubScene";
import { emotes } from "./emotes";
import React, { useMemo, useRef, useLayoutEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Hud, OrthographicCamera, RoundedBox } from "@react-three/drei";
import { MathUtils } from "three";
import { Avatar } from "./Avatar";
import Bricks from "./Bricks";
import { pack } from "./model";
import { standardSkin } from "./skin";
import Moon from "./SmallMoon";

// Work in CSS pixels. Measure only when layout changes, never during a drag.
function Anchor({ selector, children, tile = false }) {
  const { gl, size } = useThree(),
    ref = useRef();
  useLayoutEffect(() => {
    const root = gl.domElement.closest(".game-screen"),
      node = root.querySelector(selector);
    if (!node) return;
    function place() {
      const r = node.getBoundingClientRect(),
        screen = gl.domElement.getBoundingClientRect();
      ref.current.position.set(
        r.x - screen.x + (r.width - screen.width) / 2,
        screen.y - r.y + (screen.height - r.height) / 2,
        0,
      );
      ref.current.scale.setScalar(r.width);
    }
    const observer = new ResizeObserver(place);
    observer.observe(node);
    observer.observe(root);
    place();
    return () => observer.disconnect();
  }, [gl, size, selector]);
  return (
    <group ref={ref}>
      {tile ? (
        <RoundedBox
          args={[0.99, 0.99, 0.36]}
          radius={0.165}
          smoothness={2}
          position-z={-0.65}
        >
          <meshBasicMaterial color="#252949" />
        </RoundedBox>
      ) : (
        <mesh position-z={-0.65}>
          <circleGeometry args={[0.49, 48]} />
          <meshBasicMaterial
            color="#12183a"
            transparent
            opacity={0.69}
            depthWrite={false}
          />
        </mesh>
      )}
      {children}
    </group>
  );
}
function Portrait({ model, axis, full = false }) {
  const root = useRef(),
    legs = useRef({});
  const boxes = useMemo(() => {
    const cells =
      model.head && Object.keys(model.head).length
        ? model.head
        : standardSkin.head;
    return pack(cells, [8, 8, 8]).map(({ x, y, z, w, h, d, color }) => [
      x + w / 2 - 4,
      y + h / 2 - 4,
      z + d / 2 - 4,
      w,
      h,
      d,
      color,
    ]);
  }, [model]);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime,
      turn = 0.68 * Math.sin(t * 1.65) * Math.sin(t * 0.6),
      nod = 0.15 * Math.cos(t * 2);
    if (full) {
      const head = legs.current.head;
      if (head) head.rotation.set(nod, turn, 0, "YXZ");
      return;
    }
    const r = root.current.rotation;
    r.y = MathUtils.damp(r.y, axis ? axis.x * 1.05 : turn - 0.16, 24, dt);
    r.x = MathUtils.damp(r.x, axis ? axis.y * 0.83 + 0.08 : nod + 0.12, 24, dt);
    r.z = axis ? -axis.x * 0.14 : 0;
  });
  return full ? (
    <group rotation={[0.08, -0.22, 0]} position-y={-0.41} scale={0.41}>
      <Avatar model={model} legs={legs} />
    </group>
  ) : (
    <group ref={root} rotation-order="YXZ" scale={axis ? 0.039 : 0.066}>
      <Bricks boxes={boxes} />
    </group>
  );
}
export const stickTravel = 0.29;
function Thumb({ axis, children }) {
  const ref = useRef();
  useFrame(() =>
    ref.current.position.set(axis.x * stickTravel, -axis.y * stickTravel, 0),
  );
  return <group ref={ref}>{children}</group>;
}
function Preview({ model, name }) {
  const bones = useRef({});
  return (
    <Anchor tile selector={'[data-emote="' + name + '"]'}>
      <group
        scale={name === "victory" ? 0.248 : 0.286}
        rotation={[0.09, name === "tired" ? -0.85 : -0.33, 0]}
        position-y={-0.205}
      >
        <Avatar model={model} legs={bones} preview={name} />
      </group>
    </Anchor>
  );
}
export function GameHud({ model, input, first, canSwitch, hub, openEmotes }) {
  return (
    <Hud>
      <OrthographicCamera
        makeDefault
        position={[0, 0, 200]}
        near={0.1}
        far={500}
      />
      <hemisphereLight args={["#fffaff", "#b5b4de", 1.85]} />
      <directionalLight position={[-4, 6, 5]} intensity={2.2} />
      <directionalLight position={[4, 1, -2]} color="#aca2ff" intensity={1.4} />
      {hub && (
        <Anchor selector=".coin-space">
          <group scale={0.86}>
            <Coin />
          </group>
        </Anchor>
      )}
      <Anchor selector=".move-stick .stick">
        <Thumb axis={input.move}>
          <group scale={0.47}>
            <Moon detail={6} />
          </group>
        </Thumb>
      </Anchor>
      <Anchor selector=".look-stick .stick">
        <Thumb axis={input.look}>
          <Portrait model={model} axis={input.look} />
        </Thumb>
      </Anchor>
      {openEmotes &&
        Object.keys(emotes).map((name) => (
          <Preview key={name} name={name} model={model} />
        ))}
      {canSwitch && (
        <Anchor key={String(hub)} selector=".face">
          <Portrait key={String(first)} model={model} full={first} />
        </Anchor>
      )}
    </Hud>
  );
}
