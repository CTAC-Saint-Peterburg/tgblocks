import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BufferGeometry,
  Float32BufferAttribute,
  Color,
  DoubleSide,
  CanvasTexture,
  SRGBColorSpace,
} from "three";
import { plots, unit, housePart } from "./house";
import { pack } from "./model";

import Bricks from "./Bricks";

import { groundHeight, signPoint, plateHeight, hub, elevation } from "./map";
export { groundHeight, signPoint } from "./map";
import { useNet } from "./network";
import { Missing } from "./Missing";
const step = 1,
  edge = 54;
function surface() {
  const positions = [],
    colors = [],
    tint = new Color();
  function triangle(a, b, c) {
    const n = Math.sin(a[0] * 52.3 + b[2] * 19.4 + c[0]) * 43758.5;
    tint
      .set("#9996b6")
      .multiplyScalar(
        0.96 +
          0.045 * (n - Math.floor(n)) +
          Math.min(0, (a[1] + b[1] + c[1]) / 3) * 0.26,
      );
    positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b);
  }
  for (let x = -edge; x < edge; x += step)
    for (let z = -edge; z < edge; z += step) {
      const a = [x, elevation(x, z), z],
        b = [x + step, elevation(x + step, z), z],
        c = [x, elevation(x, z + step), z + step],
        d = [x + step, elevation(x + step, z + step), z + step];
      triangle(a, c, b);
      triangle(b, c, d);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
function Sign({ plot, active }) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#192e43";
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = "#7edce9";
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 120);
    ctx.fillStyle = "#baf7ff";
    ctx.font = "bold 48px monospace";
    ctx.textAlign = "center";
    ctx.fillText("⌂  " + plot.id, 128, 64);
    ctx.font = "24px sans-serif";
    ctx.fillText("50 × 50", 128, 103);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [plot.id]);
  useEffect(() => () => texture.dispose(), [texture]);
  const [x, y, z] = signPoint(plot);
  return (
    <group name={"sign-" + plot.id} position={[x, 0, z]}>
      <mesh position-y={0.71}>
        <boxGeometry args={[0.13, 1.43, 0.14]} />
        <meshLambertMaterial color="#59647e" />
      </mesh>
      <mesh position-y={y}>
        <boxGeometry args={[1.3, 0.68, 0.11]} />
        <meshLambertMaterial color={active ? "#73daca" : "#6987a5"} />
      </mesh>
      <mesh position={[0, y, 0.057]}>
        <planeGeometry args={[1.27, 0.64]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  );
}
function Dome({ boxes = [], radius = 7.45 }) {
  // Fit both the base corners and the highest occupied voxel.
  let shell = radius;
  for (const [x, y, z, w, h, d] of boxes)
    shell = Math.max(
      shell,
      Math.hypot(Math.abs(x) + w / 2, y + h / 2, Math.abs(z) + d / 2) * unit +
        0.3,
    );
  return (
    <mesh name="lunar-dome">
      <sphereGeometry args={[shell, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        side={DoubleSide}
        vertexShader={`
 varying vec3 vNormal; varying vec3 vEye;
 void main(){vec4 p=modelViewMatrix*vec4(position,1.);vNormal=normalize(normalMatrix*normal);vEye=-p.xyz;gl_Position=projectionMatrix*p;}
 `}
        fragmentShader={`
 varying vec3 vNormal; varying vec3 vEye;
 void main(){float rim=pow(1.-abs(dot(normalize(vNormal),normalize(vEye))),3.5);gl_FragColor=vec4(mix(vec3(.20,.53,.74),vec3(.48,.91,1.),rim),.045+.76*rim);}
 `}
      />
    </mesh>
  );
}
function House({ plot, asset }) {
  const cells = useNet((s) => s.assets[asset]);
  const boxes = useMemo(
    () =>
      pack(cells || {}, housePart[2]).map((b) => [
        b.x + b.w / 2 - 25,
        b.y + b.h / 2,
        b.z + b.d / 2 - 25,
        b.w,
        b.h,
        b.d,
        b.color,
      ]),
    [cells],
  );

  if (!cells) return <Missing asset={asset} position={[0, 0.5, 0]} />;
  return (
    <group name={"claimed-" + plot}>
      <group scale={unit}>
        <Bricks boxes={boxes} />
      </group>
      <Dome boxes={boxes} />
    </group>
  );
}
export function LunarWorld() {
  const sky = useRef();
  useFrame(({ camera }) => {
    sky.current.position.copy(camera.position);
  });
  const houses = useNet((s) => s.world.houses),
    land = useMemo(surface, []);
  useEffect(() => () => land.dispose(), [land]);
  const stars = useMemo(() => {
    const a = [];
    for (let i = 0; i < 2300; i++) {
      const y = (i + 0.5) / 2300,
        angle = i * 2.3999632,
        r = Math.sqrt(1 - y * y);
      a.push(172 * r * Math.cos(angle), 172 * y, 172 * r * Math.sin(angle));
    }
    return new Float32Array(a);
  }, []);
  const rocks = useMemo(() => {
    const boxes = [];
    for (let i = 0; i < 470; i++) {
      const x = 40 * Math.sin(i * 42.13),
        z = 42 * Math.sin(i * 15.37 + 0.7);
      if (
        Math.hypot(x, z) < hub + 1 ||
        plots.some((p) => Math.abs(x - p.x) < 6.5 && Math.abs(z - p.z) < 6.5)
      )
        continue;
      const w = 0.12 + 0.59 * (0.5 + 0.5 * Math.sin(i * 39.4));
      boxes.push([
        x,
        groundHeight(x, z) + w * 0.22,
        z,
        w,
        w * 0.45,
        w * 0.72,
        i % 3 ? "#928eab" : "#b2b0c9",
      ]);
    }
    for (let i = 0; i < 90; i++) {
      const a = i * 2.39996,
        r = 53 + (i % 8),
        h = 0.4 + 1.35 * (0.5 + 0.5 * Math.cos(i * 13.9));
      boxes.push([
        r * Math.cos(a),
        h / 2 - 0.2,
        r * Math.sin(a),
        5,
        h,
        4,
        "#8c88a5",
      ]);
    }
    return boxes;
  }, []);

  return (
    <>
      <points ref={sky}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[stars, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color="#e2ecff"
          fog={false}
          size={0.57}
          sizeAttenuation
        />
      </points>
      <group name="hub">
        <mesh position-y={0.06}>
          <cylinderGeometry args={[hub, hub, 0.12, 64]} />
          <meshLambertMaterial color="#858ca9" />
        </mesh>
        {[3, 8.7].map((r) => (
          <mesh key={r} rotation-x={-Math.PI / 2} position-y={0.125}>
            <ringGeometry args={[r - 0.06, r, 64]} />
            <meshBasicMaterial color="#97e2fa" />
          </mesh>
        ))}
        <Dome radius={hub} />
      </group>
      <mesh name="surface" geometry={land}>
        <meshLambertMaterial vertexColors />
      </mesh>
      <Bricks boxes={rocks} />
      {plots.map((p) => (
        <group key={p.id}>
          <group position={[p.x, plateHeight, p.z]}>
            <mesh position-y={-0.09}>
              <boxGeometry args={[10, 0.18, 10]} />
              <meshLambertMaterial color="#6a718e" />
            </mesh>
            <lineLoop position-y={0.008}>
              <bufferGeometry>
                <bufferAttribute
                  attach="attributes-position"
                  args={[
                    new Float32Array([-5, 0, -5, 5, 0, -5, 5, 0, 5, -5, 0, 5]),
                    3,
                  ]}
                />
              </bufferGeometry>
              <lineBasicMaterial color="#9ad7e7" />
            </lineLoop>
            {houses
              .filter((h) => h.plot === p.id)
              .map((h) => (
                <House key={h.asset} {...h} />
              ))}
          </group>
          <Sign plot={p} active={houses.some((h) => h.plot === p.id)} />
        </group>
      ))}
    </>
  );
}
