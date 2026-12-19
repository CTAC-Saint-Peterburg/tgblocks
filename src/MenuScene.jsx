import React, { useRef, useMemo, useLayoutEffect } from "react";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import * as T from "three";
import { Avatar } from "./Game";
const gold = "#ffb332";
function B({ p, s, c = gold, r }) {
  return (
    <mesh position={p} rotation={r}>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} />
    </mesh>
  );
}
function Emblem({ i }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    ref.current.rotation.y = -0.32 + 0.28 * Math.sin(t * 1.6 + i);
    ref.current.rotation.z =
      i === 0
        ? (Math.PI / 2) * T.MathUtils.smootherstep(t % 6, 4.4, 6)
        : 0.095 * Math.sin(t * 2 + i);
  });
  return (
    <group ref={ref} rotation={[0.22, 0, 0]}>
      {i === 0 ? (
        <>
          <mesh>
            <torusGeometry args={[0.27, 0.105, 8, 24]} />
            <meshStandardMaterial color="#b9c9ff" />
          </mesh>
          {Array.from({ length: 8 }, (_, j) => (
            <group key={j} rotation={[0, 0, (j * Math.PI) / 4]}>
              <B p={[0, 0.4, 0]} s={[0.17, 0.2, 0.16]} c="#b9c9ff" />
            </group>
          ))}
        </>
      ) : i === 1 ? (
        <>
          <mesh position={[0, 0.19, 0]}>
            <cylinderGeometry args={[0.34, 0.145, 0.49, 10]} />
            <meshStandardMaterial color={gold} />
          </mesh>
          {[-1, 1].map((n) => (
            <mesh key={n} position={[0.32 * n, 0.22, 0]}>
              <torusGeometry args={[0.143, 0.044, 6, 12]} />
              <meshStandardMaterial color={gold} />
            </mesh>
          ))}
          <B p={[0, -0.18, 0]} s={[0.14, 0.28, 0.14]} />
          <B p={[0, -0.35, 0]} s={[0.44, 0.095, 0.35]} />
          <B p={[0, -0.45, 0]} s={[0.53, 0.125, 0.4]} c="#7960af" />
        </>
      ) : i === 2 ? (
        [0.42, 0.68, 0.96].map((h, j) => (
          <B
            key={j}
            s={[0.24, h, 0.28]}
            p={[(j - 1) * 0.33, h / 2 - 0.46, 0]}
            c={["#798cff", "#4ed5ff", "#52f6bd"][j]}
          />
        ))
      ) : (
        <>
          <B s={[0.95, 0.62, 0.27]} p={[0, 0.08, 0]} c="#9777ff" />
          <B
            s={[0.24, 0.24, 0.25]}
            p={[-0.22, -0.23, 0]}
            r={[0, 0, Math.PI / 4]}
            c="#9777ff"
          />
          {[-1, 0, 1].map((n) => (
            <B
              key={n}
              s={[0.13, 0.14, 0.065]}
              p={[n * 0.24, 0.08, 0.15]}
              c="white"
            />
          ))}
        </>
      )}
    </group>
  );
}
function Moon() {
  const ref = useRef();
  useFrame(({ clock }) => {
    ref.current.rotation.y = clock.elapsedTime * 0.115;
  });
  const surface = useMemo(() => {
    const geo = new T.IcosahedronGeometry(0.47, 28),
      pos = geo.attributes.position,
      colors = [];
    const holes = Array.from({ length: 54 }, (_, i) => [
      new T.Vector3().setFromSphericalCoords(
        1,
        Math.acos(1 - (2 * (i + 0.5)) / 54),
        i * 2.39996,
      ),
      0.055 + 0.165 * (((i * 23) % 37) / 37) ** 2,
    ]);
    for (let i = 0; i < pos.count; i++) {
      const v = new T.Vector3().fromBufferAttribute(pos, i).normalize();
      let d = 10;
      for (const [center, r] of holes)
        d = Math.min(d, v.distanceTo(center) / r);
      const noise = Math.sin(v.x * 12 + v.y * 7) * Math.sin(v.z * 13 + v.x * 3);
      const radius =
        0.469 +
        0.004 * noise +
        (d < 1.24 ? (d < 0.79 ? -0.019 : 0.013 * Math.sin((d - 0.79) * 7)) : 0);
      pos.setXYZ(i, v.x * radius, v.y * radius, v.z * radius);
      const c = new T.Color(
        d < 0.8
          ? "#8b87b6"
          : d < 1.15
            ? "#e2dfff"
            : noise < -0.33
              ? "#b5b4db"
              : "#cfcfee",
      );
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, []);
  return (
    <mesh ref={ref} geometry={surface}>
      <meshStandardMaterial vertexColors flatShading />
    </mesh>
  );
}
function Center({ slide }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    ref.current.rotation.y = -0.47 + 0.3 * Math.sin(clock.elapsedTime);
    ref.current.position.y = 0.018 * Math.sin(clock.elapsedTime * 2);
  });
  return (
    <group ref={ref} scale={slide === 2 ? 0.84 : 1} rotation={[0.32, 0, 0]}>
      {slide === 1 ? (
        Array.from({ length: 27 }, (_, i) => (
          <mesh
            key={i}
            position={[
              ((i % 3) - 1) * 0.22,
              ((Math.floor(i / 3) % 3) - 1) * 0.22,
              (Math.floor(i / 9) - 1) * 0.22,
            ]}
          >
            <boxGeometry args={[0.207, 0.207, 0.207]} />
            <meshStandardMaterial
              color={i % 4 ? "#93aaff" : "#77f8ec"}
              transparent
              opacity={0.75}
            />
          </mesh>
        ))
      ) : (
        <>
          <B s={[0.85, 0.64, 0.58]} c="#ad5836" />
          {[-1, 1].map((n) => (
            <B key={n} p={[n * 0.345, 0, 0]} s={[0.1, 0.69, 0.635]} />
          ))}
          <B p={[0, 0.18, 0]} s={[0.86, 0.235, 0.59]} c="#f59142" />
          <B p={[0, 0.04, 0]} s={[0.89, 0.065, 0.63]} c="#4d3040" />
          <B p={[0, 0, 0.33]} s={[0.18, 0.23, 0.09]} c="#ffe66c" />
          <B p={[0, 0, 0.38]} s={[0.058, 0.09, 0.02]} c="#46213c" />
        </>
      )}
    </group>
  );
}
function Mascot({ model }) {
  const bones = useRef({}),
    look = useRef(null);
  useLayoutEffect(() => {
    function aim(e) {
      const btn = e.target.closest?.("button");
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      look.current = {
        x: ((rect.left + rect.width / 2) / innerWidth - 0.5) * 1.6 + 0.26,
        y: ((rect.top + rect.height / 2) / innerHeight - 0.65) * 0.7,
        until: performance.now() + 1400,
      };
    }
    window.addEventListener("pointerover", aim);
    return () => window.removeEventListener("pointerover", aim);
  }, []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime,
      { head, leftArm } = bones.current;
    if (!head || !leftArm) return;
    const target =
      look.current?.until > performance.now() ? look.current : null;
    head.rotation.y = T.MathUtils.damp(
      head.rotation.y,
      target?.x ?? [0.28, -0.45, 0.65, 0.17][Math.floor(t / 2.5) % 4],
      4,
      dt,
    );
    head.rotation.x = T.MathUtils.damp(
      head.rotation.x,
      target?.y ?? (t % 10 > 3 && t % 10 < 7 ? -0.37 : -0.06),
      5,
      dt,
    );
    const a =
      Math.min(1, Math.max(0, Math.sin(((t % 9) - 1) * 1.3) * 2)) *
      (t % 9 < 4 ? 1 : 0) *
      (2.38 + 0.23 * Math.sin(t * 11));
    leftArm.rotation.z = a;
    leftArm.position.set(6 + 5 * Math.sin(a), 23 - 5 * Math.cos(a), 0);
  });
  return (
    <group rotation={[0.135, 0, 0]}>
      <group position={[0, -0.435, 0]} rotation={[0, -0.31, 0]} scale={0.46}>
        <Avatar model={model} legs={bones} />
      </group>
      {[
        [-0.535, 0.11, 0.603, "#473a84"],
        [-0.484, 0.045, 0.63, "#a891ff"],
        [-0.45, 0.055, 0.625, "#6862aa"],
        [-0.42, 0.018, 0.55, "#a7a4ef"],
      ].map(([y, h, r, c]) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[r, r, h, 12]} />
          <meshStandardMaterial color={c} flatShading />
        </mesh>
      ))}
      <mesh position={[0, -0.404, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.51, 0.01, 6, 48]} />
        <meshBasicMaterial color="#d5faff" />
      </mesh>
    </group>
  );
}
function Anchor({ target, children }) {
  const ref = useRef(),
    size = useThree((s) => s.size);
  useLayoutEffect(() => {
    const el = document.getElementById("art-" + target);
    const place = () => {
      const r = el.getBoundingClientRect();
      ref.current.position.set(
        r.x + r.width / 2 - size.width / 2,
        size.height / 2 - r.y - r.height / 2,
        0,
      );
      ref.current.scale.setScalar(r.height);
    };
    const observer = new ResizeObserver(place);
    observer.observe(el);
    place();
    return () => observer.disconnect();
  }, [size, target]);
  return <group ref={ref}>{children}</group>;
}
export default function MenuScene({ model, slide }) {
  return (
    <Canvas
      orthographic
      camera={{ position: [0, 0, 1000], zoom: 1, far: 2200 }}
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true }}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      <ambientLight intensity={1.18} color="#d6daff" />
      <directionalLight position={[-4, 6, 4]} intensity={2.5} />
      <directionalLight position={[4, 1, -3]} color="#978aff" intensity={3} />
      {[0, 1, 2, 3].map((i) => (
        <Anchor key={i} target={i}>
          <Emblem i={i} />
        </Anchor>
      ))}
      <Anchor target="main">
        {slide ? <Center slide={slide} /> : <Moon />}
      </Anchor>
      <Anchor target="skin">
        <Mascot model={model} />
      </Anchor>
    </Canvas>
  );
}
