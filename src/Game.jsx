import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Box3, Ray, Vector3 } from "three";
import Bricks from "./Bricks";
import { LunarWorld, groundHeight, signPoint } from "./Moon";
import { plots } from "./house";
import { useBuilding } from "./store";
import { parts, pack } from "./model";
import { standardSkin } from "./skin";
import { useZoom } from "./useZoom";
import "./game.css";
import { Shared, Inventory } from "./Online";
import { send, useNet, leave, requestAsset } from "./network";
import { Raycaster } from "three";

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export function Avatar({ model, legs }) {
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
function World({ model, input, onFocus, session }) {
  const actor = useRef(),
    shadow = useRef(),
    legs = useRef({}),
    phase = useRef(0),
    velocity = useRef(0),
    { camera, gl } = useThree();
  const scene = useThree((s) => s.scene),
    lastSent = useRef(0);
  useEffect(() => {
    function retry(e) {
      if (e.button !== 0) return;
      const ray = new Raycaster(
        camera.position,
        camera.getWorldDirection(new Vector3()),
        0,
        40,
      );
      const targets = [];
      scene.traverse((o) => {
        if (o.userData.asset) targets.push(o);
      });
      const hit = ray.intersectObjects(targets, false)[0];
      if (hit) requestAsset(hit.object.userData.asset, true);
    }
    gl.domElement.addEventListener("click", retry);
    return () => gl.domElement.removeEventListener("click", retry);
  }, [scene, gl, camera]);
  const target = useMemo(() => new Vector3(), []);
  const scale = useCallback(
    (f) => {
      input.distance = clamp(input.distance / f, 2.3, 12);
    },
    [input],
  );
  useZoom(gl.domElement, scale);
  const aim = useMemo(() => new Ray(), []),
    sign = useMemo(() => new Vector3(), []);
  const signBounds = useMemo(() => new Box3(), []),
    signSize = useMemo(() => new Vector3(1.3, 0.68, 0.11), []);
  useLayoutEffect(() => {
    actor.current.position.fromArray(session.position);
  }, [session]);
  useEffect(() => {
    const el = gl.domElement;
    let last = null;
    const down = (e) => {
      if (e.pointerType === "mouse" && e.button === 0) {
        last = [e.clientX, e.clientY];
        el.setPointerCapture(e.pointerId);
      }
    };
    const move = (e) => {
      if (last && e.pointerType === "mouse") {
        input.yaw -= (e.clientX - last[0]) * 0.005;
        input.pitch = clamp(
          input.pitch + (e.clientY - last[1]) * 0.005,
          -0.25,
          1.05,
        );
        last = [e.clientX, e.clientY];
      }
    };
    const end = () => {
      last = null;
    };
    const events = {
      pointerdown: down,
      pointermove: move,
      pointerup: end,
      pointercancel: end,
      lostpointercapture: end,
    };
    for (const [k, f] of Object.entries(events)) el.addEventListener(k, f);
    return () => {
      for (const [k, f] of Object.entries(events)) el.removeEventListener(k, f);
    };
  }, [gl, input]);
  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta),
      p = actor.current.position,
      k = input.keys;
    const yaw = (input.yaw -= input.look.x * 2.5 * dt);
    input.pitch = clamp(input.pitch + input.look.y * 1.6 * dt, -0.25, 1.05);
    let x =
      input.move.x +
      Number(k.has("KeyD") || k.has("ArrowRight")) -
      Number(k.has("KeyA") || k.has("ArrowLeft"));
    let z =
      input.move.y +
      Number(k.has("KeyS") || k.has("ArrowDown")) -
      Number(k.has("KeyW") || k.has("ArrowUp"));
    const speed = Math.hypot(x, z),
      norm = Math.max(speed, 1);
    x /= norm;
    z /= norm;
    const dx = x * Math.cos(yaw) + z * Math.sin(yaw),
      dz = z * Math.cos(yaw) - x * Math.sin(yaw);
    const grounded = p.y <= groundHeight(p.x, p.z) + 0.01;
    if (speed > 0.04) {
      p.x = clamp(p.x + dx * dt * 3.4, -36, 36);
      p.z = clamp(p.z + dz * dt * 3.4, -36, 36);
      actor.current.rotation.y = Math.atan2(dx, dz);
      phase.current += dt * 9 * Math.min(1, speed);
    }
    if (input.jump && grounded) velocity.current = 5.1;
    input.jump = false;
    velocity.current -= 13 * dt;
    const floor = groundHeight(p.x, p.z);
    p.y = Math.max(floor, p.y + velocity.current * dt);
    if (p.y === floor) velocity.current = 0;
    if (performance.now() - lastSent.current > 65) {
      send("move", { x: p.x, y: p.y, z: p.z, yaw: actor.current.rotation.y });
      lastSent.current = performance.now();
    }
    session.position = p.toArray(session.position);
    const swing =
      p.y > floor + 0.02 || speed < 0.04
        ? 0
        : Math.sin(phase.current) * 0.59 * Math.min(speed, 1);
    legs.current.leftLeg.rotation.x = swing;
    legs.current.rightLeg.rotation.x = -swing;
    shadow.current.position.set(p.x, floor + 0.016, p.z);
    shadow.current.scale.setScalar(1 - 0.24 * (p.y - floor));
    target.set(p.x, 2.3 + p.y, p.z);
    const radius = input.distance * Math.cos(input.pitch);
    camera.position.set(
      target.x + Math.sin(yaw) * radius,
      target.y + input.distance * Math.sin(input.pitch),
      target.z + Math.cos(yaw) * radius,
    );
    camera.position.y = Math.max(
      camera.position.y,
      groundHeight(camera.position.x, camera.position.z) + 0.3,
    );
    camera.lookAt(target);
    aim.origin.copy(camera.position);
    camera.getWorldDirection(aim.direction);
    let near = null,
      aimed = false;
    for (const plot of plots) {
      sign.fromArray(signPoint(plot));
      if (Math.hypot(p.x - sign.x, p.z - sign.z) < 3.45) {
        near = plot.id;
        aimed = aim.intersectsBox(
          signBounds.setFromCenterAndSize(sign, signSize),
        );
        break;
      }
    }
    if (input.near !== near || input.aimed !== aimed) {
      input.near = near;
      input.aimed = aimed;
      onFocus({ near, aimed });
    }
    session.yaw = input.yaw;
    session.pitch = input.pitch;
    session.distance = input.distance;
  });
  return (
    <>
      <color attach="background" args={["#121c35"]} />
      <fog attach="fog" args={["#30334b", 34, 79]} />
      <hemisphereLight args={["#f0f3ff", "#9994b2", 1.65]} />
      <directionalLight position={[6, 12, 8]} intensity={1.7} />
      <LunarWorld />
      <Shared session={session} />
      <mesh ref={shadow} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.53, 20]} />
        <meshBasicMaterial
          transparent
          opacity={0.21}
          color="#3f5142"
          depthWrite={false}
        />
      </mesh>
      <group ref={actor} name="player">
        <Avatar model={model} legs={legs} />
      </group>
    </>
  );
}
function Stick({ label, value }) {
  const [pos, setPos] = useState([0, 0]),
    owner = useRef(null);
  const move = (e) => {
    if (owner.current !== e.pointerId) return;
    const b = e.currentTarget.getBoundingClientRect(),
      r = b.width * 0.32;
    let x = (e.clientX - b.left - b.width / 2) / r,
      y = (e.clientY - b.top - b.height / 2) / r;
    const n = Math.max(1, Math.hypot(x, y));
    value.x = x / n;
    value.y = y / n;
    setPos([value.x * r, value.y * r]);
  };
  const stop = (e) => {
    if (owner.current === e.pointerId) {
      owner.current = null;
      value.x = value.y = 0;
      setPos([0, 0]);
    }
  };
  return (
    <div className="stick-zone">
      <div
        className="stick"
        aria-label={label}
        onPointerDown={(e) => {
          if (owner.current !== null) return;
          owner.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onLostPointerCapture={stop}
        onPointerCancel={stop}
        onPointerUp={stop}
      >
        <i style={{ transform: `translate(${pos[0]}px,${pos[1]}px)` }} />
      </div>
      <span>{label}</span>
    </div>
  );
}
export default function Game({ model, custom, skin, onSkin, session }) {
  const [{ near, aimed }, setFocus] = useState({ near: null, aimed: false }),
    [error, setError] = useState("");
  const building = useBuilding(),
    revision = useNet((s) => s.revision),
    activePlot = useNet(
      (s) => s.world.houses.find((h) => h.owner === s.id)?.plot,
    );
  useEffect(() => {
    send("skin", { model: custom && skin === "custom" ? model : null });
  }, [custom, skin, model]);
  const input = useMemo(
    () => ({
      move: { x: 0, y: 0 },
      look: { x: 0, y: 0 },
      keys: new Set(),
      yaw: session.yaw,
      pitch: session.pitch,
      distance: session.distance,
      jump: false,
    }),
    [session],
  );
  const claim = useCallback(() => {
    if (
      !input.near ||
      input.near === activePlot ||
      !Object.keys(building.cells).length
    )
      return;
    try {
      send("house", { plot: input.near, cells: building.cells });
      setError("");
    } catch {
      setError("Не удалось сохранить участок в браузере");
    }
  }, [building, input, activePlot]);
  useEffect(() => {
    const down = (e) => {
      if (e.target.closest?.("select, input") && e.code.startsWith("Arrow"))
        return;
      if (e.target.closest?.("select, input, button") && e.code === "Space")
        return;
      if (
        ["Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
          e.code,
        )
      )
        e.preventDefault();
      if (e.code === "KeyE" && !e.repeat) claim();
      input.keys.add(e.code);
      if (e.code === "Space" && !e.repeat) input.jump = true;
    };
    const up = (e) => input.keys.delete(e.code),
      clear = () => {
        input.keys.clear();
        input.jump = false;
        for (const axis of [input.move, input.look]) axis.x = axis.y = 0;
      };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [input, claim]);
  return (
    <section className="game-screen" aria-label="Игра">
      <Canvas
        key={revision}
        camera={{ fov: 48, near: 0.1, far: 235 }}
        dpr={[1, 1.5]}
      >
        <World
          model={custom && skin === "custom" ? model : standardSkin}
          input={input}
          onFocus={setFocus}
          session={session}
        />
      </Canvas>
      <Inventory session={session} />
      <div className="game-skin">
        <button onClick={leave}>Выйти</button>
        <label htmlFor="skin">Персонаж</label>
        <select
          id="skin"
          value={custom ? skin : "standard"}
          onChange={(e) => onSkin(e.target.value)}
        >
          <option value="standard">Стандартный скин</option>
          <option value="custom" disabled={!custom}>
            Моя модель
          </option>
        </select>
      </div>
      {near && (
        <button
          className="plot-prompt"
          disabled={near === activePlot || !Object.keys(building.cells).length}
          onClick={claim}
        >
          Участок {near} ·{" "}
          {near === activePlot
            ? "Дом здесь"
            : Object.keys(building.cells).length
              ? "Вызвать дом [E]"
              : "Сохраните дом в разделе «Стройка»"}
        </button>
      )}
      {error && (
        <div className="toast" role="status">
          {error}
        </div>
      )}
      <span
        className={"crosshair " + (aimed ? "on-target" : "")}
        aria-hidden="true"
      >
        *
      </span>
      <div className="move-stick">
        <Stick label="Движение" value={input.move} />
      </div>
      <div className="look-stick">
        <Stick label="Обзор" value={input.look} />
      </div>
      <div className="interactions">
        <button disabled aria-label="Первое взаимодействие (заглушка)">
          ✧
        </button>
        <button disabled aria-label="Второе взаимодействие (заглушка)">
          ☆
        </button>
      </div>
      <button
        className="jump-button"
        aria-label="Прыжок"
        title="Прыжок"
        onPointerDown={() => {
          input.jump = true;
        }}
        onClick={(e) => {
          if (!e.detail) input.jump = true;
        }}
      >
        ↑
      </button>
    </section>
  );
}
