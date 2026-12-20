import { useTranslation } from "react-i18next";
import Race from "./Race.jsx";
import JumpClub from "./JumpClub";
import { spinner } from "./map";
import EggGame, { EggCarrier } from "./EggGame";
import Fragile from "./Fragile";
import Football from "./Football";
import { field } from "./map";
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
import { Avatar } from "./Avatar";
import { GameHud, stickTravel } from "./GameHud";

import { LunarWorld, groundHeight, signPoint } from "./Moon";
import { plots } from "./house";
import { useBuilding } from "./store";

import { standardSkin } from "./skin";
import { useZoom } from "./useZoom";
import "./game.css";
import { LoadingBar, Shared, Inventory } from "./Online";
import { send, useNet, leave, requestAsset, finishFrame } from "./network";
import { Battle, Held, FightUI } from "./Battle";
import { tools, canStand, floorAt } from "./arena";
import { limit, nearGate } from "./map";
import { Raycaster } from "three";

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
function World({ model, input, onFocus, session, first, tool }) {
  const football = useNet((s) => s.arena?.mode === "football"),
    eggMode = useNet((s) => s.arena?.mode === "eggs"),
    racing = useNet((s) => s.arena?.mode === "race"),
    jumping = useNet((s) => s.arena?.mode === "jump"),
    fragile = useNet(
      (s) =>
        s.arena?.mode === "floor" ||
        s.arena?.mode === "jump" ||
        s.arena?.mode === "race",
    ),
    combat = useNet((s) => s.arena?.mode === "battle"),
    gate = useNet((s) => !!s.gate);
  const id = useNet((s) => s.id),
    team = useNet((s) => s.arena?.team);
  const crouch = useNet(
    (s) =>
      s.arena?.mode === "jump" && s.players.find((p) => p.id === s.id)?.crouch,
  );
  useFrame(finishFrame);
  const fps = !eggMode && !fragile && (first || combat);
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
      if (
        useNet.getState().arena?.mode === "battle" &&
        e.pointerType === "mouse"
      ) {
        input.press = true;
        return;
      }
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
  }, [scene, gl, camera, input]);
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
      if (
        (fps || e.pointerType === "mouse") &&
        (e.isPrimary || e.pointerType === "touch") &&
        e.button === 0
      ) {
        last = [e.clientX, e.clientY, e.pointerId];
        el.setPointerCapture(e.pointerId);
      }
    };
    const move = (e) => {
      if (last && last[2] === e.pointerId) {
        input.yaw -= (e.clientX - last[0]) * 0.005;
        input.pitch = clamp(
          input.pitch + (e.clientY - last[1]) * 0.005,
          -1.25,
          1.45,
        );
        last = [e.clientX, e.clientY, e.pointerId];
      }
    };
    const end = (e) => {
      if (last && e.pointerId !== last[2]) return;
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
  }, [gl, input, fps]);
  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta),
      p = actor.current.position,
      k = input.keys;
    const state = useNet.getState();
    // Do not consume a destination in the previous scene during a React transition.
    if (
      racing !== (state.arena?.mode === "race") ||
      eggMode !== (state.arena?.mode === "eggs") ||
      jumping !== (state.arena?.mode === "jump") ||
      fragile !==
        (state.arena?.mode === "floor" ||
          state.arena?.mode === "jump" ||
          state.arena?.mode === "race") ||
      football !== (state.arena?.mode === "football") ||
      combat !== (state.arena?.mode === "battle")
    )
      return;
    if (state.teleport) {
      p.fromArray(state.teleport.position);
      input.yaw = jumping ? Math.atan2(p.x - spinner, p.z) : state.teleport.yaw;
      input.pitch = racing
        ? 0.135
        : jumping
          ? 0.86
          : state.arena?.mode === "eggs"
            ? 0.74
            : state.arena?.mode === "floor"
              ? 0.65
              : state.arena?.mode === "football"
                ? 0.26
                : 0;
      actor.current.rotation.y = input.yaw + Math.PI;
      velocity.current = 0;
      input.entering = false;
      input.fire = false;
      input.press = false;
      input.duck = false;
      input.jump = false;
      useNet.setState({ teleport: null });
    }
    const self = state.players.find((q) => q.id === state.id);
    if (gate || (!fragile && self?.dead)) return;
    actor.current.visible = !fps;
    shadow.current.visible = !fragile;

    const floorFor = (x, z) =>
      football
        ? 0
        : combat
          ? floorAt(state.arena.edits, x, p.y + 0.02, z)
          : groundHeight(x, z);
    const yaw = (input.yaw -= input.look.x * 2.5 * dt);
    input.pitch = clamp(input.pitch + input.look.y * 1.6 * dt, -1.25, 1.45);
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
    if (fragile || eggMode) {
      if (!self) return;
      const follow = self.dead
        ? state.players.find((q) => !q.dead) || self
        : self;
      actor.current.visible = !self.dead;
      if (
        !self.dead &&
        (performance.now() - lastSent.current > 55 ||
          input.jump ||
          input.changed)
      ) {
        send("steer", {
          dx,
          dz,
          jump: input.jump,
          crouch:
            jumping &&
            (input.duck ||
              k.has("KeyC") ||
              k.has("ShiftLeft") ||
              k.has("ShiftRight")),
        });
        input.changed = false;
        lastSent.current = performance.now();
      }
      input.jump = false;
      target.set(follow.x, follow.y, follow.z);
      if (p.distanceToSquared(target) > 100) p.copy(target);
      else p.lerp(target, 1 - Math.exp(-dt * 26));
      session.position = p.toArray(session.position);
      actor.current.rotation.y = follow.yaw;
      phase.current += dt * 10;
      legs.current.leftLeg.rotation.x =
        speed > 0.05 ? Math.sin(phase.current) * 0.5 : 0;
      legs.current.rightLeg.rotation.x = -legs.current.leftLeg.rotation.x;
      camera.userData.followHeight = p.y;
      input.pitch = clamp(input.pitch, racing ? 0.08 : 0.35, 1.38);
      const distance = racing
          ? clamp(input.distance * (camera.aspect < 1 ? 1.92 : 1.4), 5, 15)
          : jumping
            ? clamp(input.distance * (camera.aspect < 1 ? 2.65 : 1.78), 7, 18)
            : eggMode
              ? clamp(input.distance * (camera.aspect < 1 ? 1.8 : 1.32), 6, 16)
              : clamp(input.distance, 5, 11),
        radius = distance * Math.cos(input.pitch);
      camera.position.set(
        p.x + Math.sin(yaw) * radius,
        p.y + 1 + distance * Math.sin(input.pitch),
        p.z + Math.cos(yaw) * radius,
      );
      camera.lookAt(p.x, p.y + 1, p.z);
      return;
    }
    const grounded = p.y <= floorFor(p.x, p.z) + 0.01;
    if (speed > 0.04) {
      const nx = football
          ? clamp(p.x + dx * dt * 4.8, field - 15.8, field + 15.8)
          : clamp(p.x + dx * dt * 4.8, -limit, limit),
        nz = football
          ? clamp(p.z + dz * dt * 4.8, -9.8, 9.8)
          : clamp(p.z + dz * dt * 4.8, -limit, limit);
      if (!combat || canStand(state.arena.edits, nx, p.y, p.z)) p.x = nx;
      if (!combat || canStand(state.arena.edits, p.x, p.y, nz)) p.z = nz;
      actor.current.rotation.y = Math.atan2(dx, dz);
      phase.current += dt * 9 * Math.min(1, speed);
    }
    if (input.jump && grounded) velocity.current = combat ? 6.1 : 5.1;
    input.jump = false;
    velocity.current -= 13 * dt;
    const floor = floorFor(p.x, p.z);
    if (
      combat &&
      velocity.current > 0 &&
      !canStand(state.arena.edits, p.x, p.y + velocity.current * dt, p.z)
    )
      velocity.current = 0;
    p.y = Math.max(floor, p.y + velocity.current * dt);
    if (p.y === floor) velocity.current = 0;
    if (performance.now() - lastSent.current > 65) {
      send("move", {
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: fps ? yaw + Math.PI : actor.current.rotation.y,
      });
      lastSent.current = performance.now();
    }
    if (!football && !combat && nearGate(p.x, p.z) && !input.entering) {
      input.entering = true;
      send("move", { x: p.x, y: p.y, z: p.z, yaw });
      send("enter");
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
      football ? 0.3 : groundHeight(camera.position.x, camera.position.z) + 0.3,
    );
    if (fps) {
      camera.position.set(p.x, p.y + 1.65, p.z);
      camera.rotation.set(-input.pitch, yaw, 0, "YXZ");
    } else camera.lookAt(target);
    if (
      combat &&
      (input.fire || input.press) &&
      performance.now() >= (input.next || 0)
    ) {
      input.next =
        performance.now() + tools.find((t) => t.id === tool).delay + 12;
      input.press = false;
      send("use", { tool, dir: camera.getWorldDirection(target).toArray() });
    }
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
      <fog
        attach="fog"
        args={[
          combat ? "#a6cde2" : "#30334b",
          combat ? 55 : 85,
          combat ? 96 : 145,
        ]}
      />
      <hemisphereLight args={["#f0f3ff", "#9994b2", 1.65]} />
      <directionalLight position={[6, 12, 8]} intensity={1.7} />
      {racing ? (
        <Race />
      ) : jumping ? (
        <JumpClub />
      ) : eggMode ? (
        <EggGame />
      ) : fragile ? (
        <Fragile />
      ) : football ? (
        <Football />
      ) : combat ? (
        <>
          <Battle />
          <Held tool={tool} />
        </>
      ) : (
        <LunarWorld />
      )}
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
      <group ref={actor} visible={!fps} name="player">
        <Avatar model={model} legs={legs} crouch={crouch} />
        {eggMode && <EggCarrier id={id} team={team} />}
      </group>
    </>
  );
}
function Stick({ label, value }) {
  const owner = useRef(null);
  const move = (e) => {
    if (owner.current !== e.pointerId) return;
    const b = e.currentTarget.getBoundingClientRect(),
      r = b.width * stickTravel;
    let x = (e.clientX - b.left - b.width / 2) / r,
      y = (e.clientY - b.top - b.height / 2) / r;
    const n = Math.max(1, Math.hypot(x, y));
    value.x = x / n;
    value.y = y / n;
  };
  const stop = (e) => {
    if (owner.current === e.pointerId) {
      owner.current = null;
      value.x = value.y = 0;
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
        {[0, 90, 180, 270].map((a) => (
          <svg
            key={a}
            style={{ transform: "rotate(" + a + "deg)" }}
            viewBox="0 0 100 100"
            aria-hidden="true"
          >
            <path
              d="M45 12 50 8 55 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ))}
      </div>
      <span>{label}</span>
    </div>
  );
}
export default function Game({ model, custom, skin, onSkin, session }) {
  const { t } = useTranslation();
  const [{ near, aimed }, setFocus] = useState({ near: null, aimed: false }),
    [error, setError] = useState("");
  const [first, setFirst] = useState(false),
    [tool, select] = useState("pulse"),
    football = useNet((s) => s.arena?.mode === "football"),
    eggMode = useNet((s) => s.arena?.mode === "eggs"),
    racing = useNet((s) => s.arena?.mode === "race"),
    jumping = useNet((s) => s.arena?.mode === "jump"),
    fragile = useNet(
      (s) =>
        s.arena?.mode === "floor" ||
        s.arena?.mode === "jump" ||
        s.arena?.mode === "race",
    ),
    combat = useNet((s) => s.arena?.mode === "battle");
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
      if (
        !jumping &&
        !racing &&
        e.target.closest?.("select, input, button") &&
        e.code === "Space"
      )
        return;
      if (
        ["Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
          e.code,
        )
      )
        e.preventDefault();
      if (e.code === "KeyE" && !e.repeat)
        eggMode || racing ? send("grab") : claim();
      if (e.code === "KeyV" && !e.repeat && !combat && !fragile && !eggMode)
        setFirst((f) => !f);
      if (combat) {
        if (e.code === "KeyR") send("reloadTool", { tool });
        if (e.code === "KeyF") {
          input.fire = true;
          input.press = true;
        }
        if (/^Digit[1-5]$/.test(e.code))
          select(tools[Number(e.key) - 1]?.id || "pulse");
      }
      if (jumping && !e.repeat) input.changed = true;
      input.keys.add(e.code);
      if (e.code === "Space" && !e.repeat) input.jump = true;
    };
    const up = (e) => {
        if (e.code === "KeyF") input.fire = false;
        input.keys.delete(e.code);
        if (jumping) input.changed = true;
      },
      clear = () => {
        input.keys.clear();
        input.duck = false;
        input.fire = false;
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
  }, [input, claim, combat, tool, eggMode, jumping, racing, fragile]);
  const activeModel = custom && skin === "custom" ? model : standardSkin;
  const hub = !eggMode && !fragile && !football && !combat;
  const canSwitch = hub || football;
  const viewLabel = t(first ? "Вид от третьего лица" : "Вид от первого лица");
  return (
    <section className="game-screen" aria-label={t("Игра")}>
      <Canvas
        key={revision}
        camera={{ fov: 48, near: 0.1, far: 235 }}
        dpr={[1, 1.5]}
      >
        <World
          first={first}
          tool={tool}
          model={activeModel}
          input={input}
          onFocus={setFocus}
          session={session}
        />
        <GameHud
          model={activeModel}
          input={input}
          first={first}
          canSwitch={canSwitch}
          hub={hub}
        />
      </Canvas>
      <LoadingBar />
      <FightUI input={input} tool={tool} select={select} />
      {canSwitch && (
        <button
          className="face"
          aria-label={viewLabel}
          title={viewLabel + " · V"}
          aria-pressed={first}
          onClick={(e) => {
            setFirst((v) => !v);
            if (e.detail) e.currentTarget.blur();
          }}
        />
      )}
      {hub && <Inventory session={session} />}
      <div className={hub ? "game-skin" : "game-skin arena-exit"}>
        {hub && custom && (
          <select
            id="skin"
            aria-label={t("Персонаж")}
            value={skin}
            onChange={(e) => onSkin(e.target.value)}
          >
            <option value="standard">{t("Стандартный скин")}</option>
            <option value="custom">{t("Моя модель")}</option>
          </select>
        )}
        <button
          className="exit-game"
          onClick={leave}
          aria-label={t("Выйти")}
          title={t("Выйти")}
        >
          <svg
            width="23"
            height="23"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <path d="M11 4H4v16h7M9 12h12m-5-5 5 5-5 5" />
          </svg>
          <span>{t("Выйти")}</span>
        </button>
      </div>
      {hub && near && (
        <button
          className="plot-prompt"
          disabled={near === activePlot || !Object.keys(building.cells).length}
          onClick={claim}
        >
          {t("Участок")} {near} ·{" "}
          {near === activePlot
            ? t("Дом здесь")
            : Object.keys(building.cells).length
              ? t("Вызвать дом [E]")
              : t("Сохраните дом в разделе «Стройка»")}
        </button>
      )}
      {error && (
        <div className="toast" role="status">
          {error}
        </div>
      )}
      <span
        hidden={fragile || eggMode}
        className={"crosshair " + (aimed ? "on-target" : "")}
        aria-hidden="true"
      >
        *
      </span>
      <div className="move-stick">
        <Stick label={t("Движение")} value={input.move} />
      </div>
      <div className="look-stick">
        <Stick label={t("Обзор")} value={input.look} />
      </div>
      {hub && (
        <div className="interactions">
          <button disabled aria-label={t("Первое взаимодействие")}>
            <svg viewBox="0 0 32 32">
              <path
                d="m18 2-13 17h10l-2 11 14-18H17Z"
                fill="#ffd47a"
                stroke="#fff1ba"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path d="M18 2 5 19l10-4Z" fill="#fff3c2" />
            </svg>
          </button>
          <button disabled aria-label={t("Второе взаимодействие")}>
            <svg viewBox="0 0 32 32">
              <path
                d="M14 3 18 13 28 17 18 21 14 31 10 21 1 17 10 13Z"
                fill="#80f6ec"
                stroke="#cbfff8"
                strokeLinejoin="round"
                strokeWidth="1.5"
              />
              <path d="M14 3v14H1l9-4Zm0 28V17h14l-10 4Z" fill="#dcfffb" />
              <path
                d="M26 1 28 5 32 7 28 9 26 13 24 9 20 7 24 5Z"
                fill="#fff"
              />
            </svg>
          </button>
        </div>
      )}
      <button
        className="jump-button"
        aria-label={t("Прыжок")}
        title={t("Прыжок")}
        onPointerDown={() => {
          input.jump = true;
        }}
        onClick={(e) => {
          if (!e.detail) input.jump = true;
        }}
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 15 10-10 10 10M16 6v15M8 27h16" />
        </svg>
      </button>
    </section>
  );
}
