import { HubScene } from "./HubScene";
import { Nature } from "./Nature";
import { pitAt } from "./map";
import { Crown } from "./Race.jsx";
import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BufferGeometry,
  Float32BufferAttribute,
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
import {
  center,
  shell,
  portals,
  chunkSize,
  tower,
  field,
  bowl,
  spinner,
  mountainZ,
} from "./map";
function terrainPage(px, pz, endX, endZ, step) {
  const positions = [],
    indices = [];
  const rows = ((endX - px) * chunkSize) / step + 1,
    cols = ((endZ - pz) * chunkSize) / step + 1;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const x = px * chunkSize + i * step,
        z = pz * chunkSize + j * step;
      positions.push(x, elevation(x, z), z);
      const a = i * cols + j;
      if (i < rows - 1 && j < cols - 1 && !pitAt(x, z))
        indices.push(a, a + 1, a + cols, a + cols, a + 1, a + cols + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
const Page = React.memo(function Page({ x, z, endX, endZ, step }) {
  const geometry = useMemo(
    () => terrainPage(x, z, endX, endZ, step),
    [x, z, endX, endZ, step],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshLambertMaterial color="#9996b6" flatShading />
    </mesh>
  );
});
function Landscape() {
  const { cx, cz, radius } = useNet((s) => s.view);
  const beds = useNet((s) => s.zones).filter(
    (t) => t.kind === "lake" || t.kind === "pit",
  );
  const tiles = [];
  for (
    let x = Math.max(-8, Math.floor((cx - radius) / 5));
    x <= Math.min(7, Math.floor((cx + radius) / 5));
    x++
  )
    for (
      let z = Math.max(-8, Math.floor((cz - radius) / 5));
      z <= Math.min(7, Math.floor((cz + radius) / 5));
      z++
    ) {
      const far =
        Math.max(Math.abs(x * 5 + 2 - cx), Math.abs(z * 5 + 2 - cz)) > 9;
      const local = beds.filter(
        (b) =>
          Math.abs(b.x - x * 50 - 25) < 30 + b.radius &&
          Math.abs(b.z - z * 50 - 25) < 30 + b.radius,
      );
      const terrainKey = local
        .map((b) => [b.kind, b.x, b.z, b.radius, b.base].join("/"))
        .join(",");
      tiles.push(
        <Page
          key={x + "," + z + terrainKey}
          x={Math.max(x * 5, cx - radius)}
          z={Math.max(z * 5, cz - radius)}
          endX={Math.min(x * 5 + 5, cx + radius + 1)}
          endZ={Math.min(z * 5 + 5, cz + radius + 1)}
          step={far && !terrainKey.includes("pit") ? 5 : 1}
        />,
      );
    }
  return <group name="surface">{tiles}</group>;
}
function Gates() {
  return (
    <>
      {portals.map(([x, z], i) => (
        <group position={[x, 0.12, z]} rotation-y={Math.atan2(-x, -z)} key={x}>
          {i === 5 && (
            <group position-y={5.5}>
              <Crown />
            </group>
          )}
          {i === 4 && (
            <group position-y={5.8}>
              <mesh>
                <boxGeometry args={[0.34, 1.5, 0.34]} />
                <meshStandardMaterial color="#463477" />
              </mesh>
              {[-1, 1].map((n) => (
                <mesh key={n} position-y={n * 0.38} rotation-y={n * 0.53}>
                  <boxGeometry args={[2.6, 0.24, 0.28]} />
                  <meshBasicMaterial color={n < 0 ? "#49fbd2" : "#ff8055"} />
                </mesh>
              ))}
            </group>
          )}
          {i === 3 && (
            <mesh position-y={5.8} scale={[0.63, 0.88, 0.63]}>
              <icosahedronGeometry args={[1, 1]} />
              <meshStandardMaterial
                flatShading
                color="#ffca27"
                emissive="#a76100"
              />
            </mesh>
          )}
          {i === 2 &&
            [0, 1, 2].map((n) => (
              <mesh key={n} position={[(n - 1) * 0.52, 5.45 + n * 0.39, 0]}>
                <boxGeometry args={[1.1, 0.22, 1.1]} />
                <meshStandardMaterial
                  color={["#ff739b", "#ffb54d", "#35cbce"][n]}
                />
              </mesh>
            ))}
          {i === 0 && (
            <mesh position={[0, 5.65, 0]}>
              <icosahedronGeometry args={[0.68, 1]} />
              <meshStandardMaterial color="white" flatShading />
            </mesh>
          )}
          {[-1.85, 1.85].map((a) => (
            <mesh key={a} position={[a, 2.4, 0]}>
              <boxGeometry args={[0.55, 4.8, 0.85]} />
              <meshStandardMaterial color="#302a53" />
            </mesh>
          ))}
          {[0.15, 4.65].map((y) => (
            <mesh key={y} position={[0, y, 0]}>
              <boxGeometry args={[3.4, 0.32, 0.8]} />
              <meshStandardMaterial color="#635582" />
            </mesh>
          ))}
          <mesh position-y={2.4}>
            <boxGeometry args={[3.2, 4.3, 0.28]} />
            <meshBasicMaterial
              transparent
              opacity={0.78}
              color={
                [
                  "#6ce782",
                  "#54ddf5",
                  "#ff78ac",
                  "#ffcb52",
                  "#a987ff",
                  "#ff824e",
                ][i]
              }
            />
          </mesh>
          {Array.from({ length: 15 }, (_, j) => (
            <mesh
              key={"s" + j}
              position={[1.3 * Math.sin(j * 18), 0.6 + j * 0.25, 0.18]}
            >
              <boxGeometry args={[0.14, 0.14, 0.08]} />
              <meshBasicMaterial color="#e2f5ff" />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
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
    view = useNet((s) => s.view);
  const shown = (x, z, r = 0) =>
    Math.max(
      Math.abs(Math.floor(x / 10) - view.cx),
      Math.abs(Math.floor(z / 10) - view.cz),
    ) <=
    view.radius + r;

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
      {shown(0, 0, 2) && (
        <group name="hub">
          <mesh position-y={0.06}>
            <cylinderGeometry args={[hub, hub, 0.12, 64]} />
            <meshLambertMaterial color="#858ca9" />
          </mesh>
          {[3, hub - 0.3].map((r) => (
            <mesh key={r} rotation-x={-Math.PI / 2} position-y={0.125}>
              <ringGeometry args={[r - 0.06, r, 64]} />
              <meshBasicMaterial color="#97e2fa" />
            </mesh>
          ))}
          <Dome radius={hub} />
          <HubScene />
        </group>
      )}
      <Landscape />
      <Nature />
      {shown(0, mountainZ, 5) && (
        <mesh position={[0, 0, mountainZ]}>
          <sphereGeometry args={[49, 36, 16]} />
          <meshStandardMaterial color="#965846" side={DoubleSide} />
        </mesh>
      )}
      {shown(spinner, 0, 4) && (
        <mesh position={[spinner, 0, 0]}>
          <sphereGeometry args={[30, 36, 16]} />
          <meshStandardMaterial color="#544286" side={DoubleSide} />
        </mesh>
      )}
      {shown(bowl, 0, 4) && (
        <mesh position={[bowl, 0, 0]}>
          <sphereGeometry args={[30, 36, 16]} />
          <meshStandardMaterial color="#946536" side={DoubleSide} />
        </mesh>
      )}
      {shown(tower, 0, 4) && (
        <mesh position={[tower, 0, 0]}>
          <sphereGeometry args={[32, 36, 16]} />
          <meshStandardMaterial color="#63355d" side={DoubleSide} />
        </mesh>
      )}
      {shown(field, 0, 3) && (
        <mesh position={[field, 0, 0]}>
          <sphereGeometry args={[28, 36, 16]} />
          <meshStandardMaterial color="#296266" side={DoubleSide} />
        </mesh>
      )}
      {shown(0, 0, 2) && <Gates />}
      {shown(center, 0, 7) && (
        <mesh position={[center, 0, 0]}>
          <sphereGeometry args={[shell, 48, 24]} />
          <meshStandardMaterial color="#504d75" side={DoubleSide} />
        </mesh>
      )}
      {shown(0, 0, 5) && (
        <Bricks boxes={rocks.filter(([x, , z]) => shown(x, z))} />
      )}
      {plots
        .filter((p) => shown(p.x, p.z, 1))
        .map((p) => (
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
                      new Float32Array([
                        -5, 0, -5, 5, 0, -5, 5, 0, 5, -5, 0, 5,
                      ]),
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
