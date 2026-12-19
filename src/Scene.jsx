import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, Edges } from "@react-three/drei";
import * as T from "three";
import { parts, pack } from "./model";
import { housePart } from "./house";
import { useZoom } from "./useZoom";

import { useEditor, useHouse, useItem, itemPart } from "./store";

function Lines({ points, color, opacity = 1 }) {
  const array = useMemo(() => new Float32Array(points.flat()), [points]);
  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[array, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        transparent
        opacity={opacity}
        color={color}
        depthWrite={false}
      />
    </lineSegments>
  );
}
function guides([w, h, d], layer) {
  const grid = [],
    base = [],
    edges = [],
    floor = [];
  for (let i = -42; i <= 42; i++) {
    floor.push(
      [i, -0.12, -42],
      [i, -0.12, 42],
      [-42, -0.12, i],
      [42, -0.12, i],
    );
  }
  for (let i = 0; i <= w; i++) {
    const x = i - w / 2;
    base.push([x, layer, -d / 2], [x, layer, d / 2]);
    for (const z of [-d / 2, d / 2]) grid.push([x, 0, z], [x, h, z]);
    grid.push([x, h, -d / 2], [x, h, d / 2]);
  }
  for (let i = 0; i <= d; i++) {
    const z = i - d / 2;
    base.push([-w / 2, layer, z], [w / 2, layer, z]);
    for (const x of [-w / 2, w / 2]) grid.push([x, 0, z], [x, h, z]);
    grid.push([-w / 2, h, z], [w / 2, h, z]);
  }
  for (let y = 1; y < h; y++) {
    for (const x of [-w / 2, w / 2]) grid.push([x, y, -d / 2], [x, y, d / 2]);
    for (const z of [-d / 2, d / 2]) grid.push([-w / 2, y, z], [w / 2, y, z]);
  }
  for (const x of [-w / 2, w / 2])
    for (const z of [-d / 2, d / 2]) edges.push([x, 0, z], [x, h, z]);
  for (const y of [0, h]) {
    for (const x of [-w / 2, w / 2]) edges.push([x, y, -d / 2], [x, y, d / 2]);
    for (const z of [-d / 2, d / 2]) edges.push([-w / 2, y, z], [w / 2, y, z]);
  }
  return { floor, grid, base, edges };
}
function Voxels({ cells, w, d, meshRef, building }) {
  const entries = useMemo(
    () =>
      building
        ? pack(cells || {}, building === "item" ? itemPart[2] : housePart[2])
        : Object.entries(cells || {}).map(([k, color]) => {
            const [x, y, z] = k.split(",").map(Number);
            return { x, y, z, w: 1, h: 1, d: 1, color };
          }),
    [cells, building],
  );
  useLayoutEffect(() => {
    const mesh = meshRef.current,
      matrix = new T.Matrix4(),
      color = new T.Color();
    entries.forEach(
      ({ x, y, z, w: width, h: height, d: depth, color: value }, i) => {
        mesh.setMatrixAt(
          i,
          matrix
            .makeScale(width, height, depth)
            .setPosition(
              x + (width - w) / 2,
              y + height / 2,
              z + (depth - d) / 2,
            ),
        );
        mesh.setColorAt(i, color.set(value));
      },
    );
    mesh.count = entries.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [entries, w, d, meshRef]);
  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, Math.max(1, entries.length)]}
    >
      <boxGeometry />
      <meshStandardMaterial roughness={1} />
    </instancedMesh>
  );
}
function Workspace({ building }) {
  const useWorkspace =
    building === "item" ? useItem : building ? useHouse : useEditor;
  const s = useWorkspace(),
    dim =
      building === "item"
        ? itemPart[2]
        : building
          ? housePart[2]
          : parts.find((p) => p[0] === s.id)[2],
    [w, h, d] = dim;
  const { camera, gl, size, invalidate } = useThree(),
    controls = useRef(),
    blocks = useRef(),
    [hover, setHover] = useState(null);
  const editorScale = React.useCallback(
    (f) => {
      const state = useWorkspace.getState();
      state.change({
        zoom: Math.max(0.6, Math.min(building ? 8 : 2, state.zoom * f)),
      });
    },
    [building, useWorkspace],
  );
  useZoom(gl.domElement, editorScale);
  const g = useMemo(() => guides(dim, s.layer), [dim, s.layer]);
  useLayoutEffect(() => {
    const center = building ? 10 : h / 2,
      factor = building ? 3 : 1;
    camera.position.set(17 * factor, center + 13 * factor, 22 * factor);
    controls.current.target.set(0, center, 0);
    controls.current.update();
    invalidate();
  }, [s.id, s.view, camera, h, invalidate, building]);
  useLayoutEffect(() => {
    camera.zoom =
      Math.min(
        size.width / (Math.max(w, d) * 1.95),
        size.height / (h * (building ? 1.32 : 1.95) + 4),
      ) * s.zoom;
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, w, h, d, s.zoom, building, invalidate]);
  useEffect(() => {
    const el = gl.domElement,
      ray = new T.Raycaster(),
      plane = new T.Plane(new T.Vector3(0, 1, 0), -s.layer);
    let start = null,
      drag = false;
    const locate = (e) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(
        new T.Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          1 - ((e.clientY - r.top) / r.height) * 2,
        ),
        camera,
      );
      const hit = ray.intersectObject(blocks.current, false)[0];
      const remove = s.mode === "remove",
        v = new T.Vector3();
      const floor = ray.ray.intersectPlane(plane, v);
      const useBlock =
        hit &&
        (remove ||
          !floor ||
          hit.distance <= ray.ray.origin.distanceTo(v) + 0.001);
      if (useBlock) {
        v.copy(hit.point).addScaledVector(
          hit.face.normal,
          remove ? -0.01 : 0.01,
        );
      } else if (remove || !floor) return null;
      const pos = [
        Math.floor(v.x + w / 2),
        useBlock ? Math.floor(v.y) : s.layer,
        Math.floor(v.z + d / 2),
      ];
      return pos.every((n, i) => n >= 0 && n < dim[i]) ? pos : null;
    };
    const down = (e) => {
      if (!e.isPrimary) {
        drag = true;
        return;
      }
      if (e.button !== 0) return;
      start = [e.clientX, e.clientY];
      drag = false;
    };
    const move = (e) => {
      if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5)
        drag = true;
      setHover(drag ? null : locate(e));
    };
    const up = (e) => {
      if (
        start &&
        e.isPrimary &&
        !drag &&
        Math.hypot(e.clientX - start[0], e.clientY - start[1]) <= 5
      )
        s.edit(locate(e), s.mode === "remove");
      start = null;
      setHover(null);
    };
    const cancel = () => {
      start = null;
      setHover(null);
    };
    const leave = () => setHover(null);
    const events = {
      pointerdown: down,
      pointermove: move,
      pointerup: up,
      pointercancel: cancel,
      pointerleave: leave,
    };
    for (const [k, f] of Object.entries(events)) el.addEventListener(k, f);
    return () => {
      for (const [k, f] of Object.entries(events)) el.removeEventListener(k, f);
      setHover(null);
    };
  }, [gl, camera, dim, w, d, s.layer, s.mode, s.edit, s.id]);
  return (
    <>
      <ambientLight intensity={1.7} />
      <directionalLight position={[6, 15, 9]} intensity={2.2} />
      <Lines points={g.floor} color="#363540" opacity={0.5} />
      <mesh rotation-x={-Math.PI / 2} position-y={s.layer - 0.012}>
        <planeGeometry args={[w, d]} />
        <meshBasicMaterial
          color="#a287f4"
          transparent
          opacity={0.12}
          depthWrite={false}
          side={T.DoubleSide}
        />
      </mesh>
      <Lines points={g.grid} color="#a69abf" opacity={building ? 0.09 : 0.27} />
      <Lines points={g.base} color="#a793d4" opacity={0.58} />
      <Lines points={g.edges} color="#b4a0e3" opacity={0.88} />
      <Voxels
        building={building}
        cells={s.model[s.id]}
        meshRef={blocks}
        w={w}
        d={d}
      />
      {hover && (
        <mesh
          position={[
            hover[0] + 0.5 - w / 2,
            hover[1] + 0.5,
            hover[2] + 0.5 - d / 2,
          ]}
        >
          <boxGeometry args={[1.012, 1.012, 1.012]} />
          <meshBasicMaterial
            transparent
            opacity={0.36}
            color={s.mode === "remove" ? "#ff808c" : s.color}
            depthWrite={false}
          />
          <Edges color="#dfd5fa" />
        </mesh>
      )}
      <OrbitControls
        domElement={gl.domElement}
        ref={controls}
        enablePan={!!building}
        enableZoom={false}
        enableDamping={false}
        minPolarAngle={0.1}
        maxPolarAngle={Math.PI * 0.49}
      />
    </>
  );
}
export default function Scene({ building = false }) {
  return (
    <Canvas
      orthographic
      frameloop="demand"
      dpr={[1, 1.6]}
      gl={{ antialias: true, alpha: true }}
      camera={{ position: [17, 17, 22], near: 0.1, far: 170 }}
    >
      <Workspace building={building} />
    </Canvas>
  );
}
