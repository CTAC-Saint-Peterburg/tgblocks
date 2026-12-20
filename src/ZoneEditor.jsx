import React, { useEffect, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import { Plane, Vector3, Raycaster, DoubleSide } from "three";
import { groundHeight } from "./map";
import { useNet, send } from "./network";
import { kinds, minerals, resources, breach } from "./resources";
import "./zones.css";

function fields(zone) {
  const { id, kind, x, z, radius, period, ore } = zone;
  return { id, kind, x, z, radius, period, ore };
}
function select(zone, focus = false) {
  useNet.setState({
    zoneId: zone.id,
    ...(focus ? { focusZone: { x: zone.x, z: zone.z, r: zone.radius } } : {}),
  });
}
export function ZonePanel() {
  const zones = useNet((s) => s.zones),
    id = useNet((s) => s.zoneId);
  const list = zones.filter((z) => kinds[z.kind]);
  const zone = list.find((t) => t.id === id);
  const [form, set] = useState({
    kind: "ore",
    x: 62,
    z: -113,
    radius: 8,
    period: 90,
    ore: "",
  });
  const [time, tick] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (zone) set(fields(zone));
  }, [
    zone?.id,
    zone?.x,
    zone?.z,
    zone?.radius,
    zone?.kind,
    zone?.period,
    zone?.ore,
  ]);
  function update(key, v) {
    set((f) => ({ ...f, [key]: v }));
  }
  const worm = breach(time + useNet.getState().clockOffset);
  const remaining = zone
    ? [...Object.values(zone.removed), zone.restoreAt].filter(Boolean)
    : [];
  return (
    <section className="zone-panel">
      <b>Зоны ресурсов · {list.length}</b>
      <select
        aria-label="Зона"
        value={zone?.id || ""}
        onChange={(e) => {
          const z = list.find((t) => t.id === e.target.value);
          if (z) select(z, true);
          else useNet.setState({ zoneId: null });
        }}
      >
        <option value="">＋ Новая зона</option>
        {list.map((t) => (
          <option key={t.id} value={t.id}>
            {kinds[t.kind]} · {t.x}, {t.z}
          </option>
        ))}
      </select>
      {zone && (
        <>
          <small>
            {zone.kind === "pit"
              ? Object.values(zone.holes).reduce((a, b) => a + b, 0) + " добыто"
              : zone.nodes.filter((o) => !o.trunk && !zone.removed[o.key])
                  .length + " доступно"}
            {remaining.length
              ? " · обновление через " +
                Math.max(0, Math.ceil((Math.min(...remaining) - time) / 1000)) +
                " с"
              : ""}
          </small>
          <button onClick={() => select(zone, true)}>К блоку зоны</button>
        </>
      )}
      <label>
        Тип
        <select
          value={form.kind}
          onChange={(e) => update("kind", e.target.value)}
        >
          {Object.entries(kinds).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {form.kind === "ore" && (
        <label>
          Руда
          <select
            value={form.ore || ""}
            onChange={(e) => update("ore", e.target.value)}
          >
            <option value="">Смесь</option>
            {minerals.map((m) => (
              <option key={m} value={m}>
                {resources[m][0]}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="zone-fields">
        {["x", "z", "radius", "period"].map((k, i) => (
          <label key={k}>
            {["X", "Z", "Радиус", "Период, с"][i]}
            <input
              type="number"
              step={1}
              min={[-400, -400, 3, 15][i]}
              max={[400, 400, form.kind === "pit" ? 10 : 20, 3600][i]}
              value={form[k]}
              onChange={(e) =>
                update(k, e.target.value === "" ? "" : Number(e.target.value))
              }
            />
          </label>
        ))}
      </div>
      <button
        onClick={() =>
          useNet.setState({
            focusZone: { x: Number(form.x), z: Number(form.z), r: form.radius },
          })
        }
      >
        Перейти к X, Z
      </button>
      <button
        onClick={() =>
          send("zone", {
            ...form,
            ore: form.kind === "ore" ? form.ore : null,
            id: zone?.id,
            op: zone ? "update" : "add",
          })
        }
      >
        {zone ? "Применить и обновить" : "Добавить зону"}
      </button>
      {zone && (
        <>
          <button onClick={() => send("zone", { op: "refresh", id })}>
            Восстановить сейчас
          </button>
          <button
            onClick={() => {
              if (confirm("Удалить выбранную зону?"))
                send("zone", { op: "delete", id });
            }}
          >
            Удалить зону
          </button>
        </>
      )}
      <p>
        Перетащите блок мышью. Изменение зоны пересоздаёт ресурсы внутри неё.
      </p>
      <button
        onClick={() =>
          useNet.setState({ focusZone: { x: worm.x, z: worm.z, r: 35 } })
        }
      >
        Червь · {worm.x}, {worm.z}
      </button>
      <small>
        {worm.age < 15500
          ? "Над поверхностью"
          : "Следующий прыжок через " +
            Math.ceil((95000 - worm.age) / 1000) +
            " с"}
      </small>
      {zones
        .filter((z) => z.kind === "relic")
        .map((z) => (
          <button key={z.id} onClick={() => select(z, true)}>
            Ядро · {z.x}, {z.z}
          </button>
        ))}
    </section>
  );
}

export function ZoneMarkers({ controls }) {
  const zones = useNet((s) => s.zones),
    id = useNet((s) => s.zoneId);
  const { camera, gl } = useThree(),
    root = useRef();
  useEffect(() => {
    const el = gl.domElement,
      ray = new Raycaster(),
      plane = new Plane(new Vector3(0, 1, 0), 0),
      point = new Vector3();
    let drag;
    function aim(e) {
      const b = el.getBoundingClientRect();
      ray.setFromCamera(
        {
          x: ((e.clientX - b.left) / b.width) * 2 - 1,
          y: 1 - ((e.clientY - b.top) / b.height) * 2,
        },
        camera,
      );
    }
    function down(e) {
      if (e.button !== 0 || drag) return;
      aim(e);
      const hit = ray
        .intersectObjects(root.current.children, true)
        .find((h) => h.object.userData.zone);
      if (!hit) return;
      const marker = hit.object.parent,
        zone = hit.object.userData.zone;
      plane.constant = -marker.position.y;
      if (!ray.ray.intersectPlane(plane, point)) return;
      e.stopImmediatePropagation();
      controls.current.enabled = false;
      drag = {
        zone,
        marker,
        dx: zone.x - point.x,
        dz: zone.z - point.z,
        pointer: e.pointerId,
      };
      el.setPointerCapture(e.pointerId);
      select(zone);
    }
    function move(e) {
      if (!drag || drag.pointer !== e.pointerId) return;
      aim(e);
      if (!ray.ray.intersectPlane(plane, point)) return;
      drag.marker.position.x = Math.round(point.x + drag.dx);
      drag.marker.position.z = Math.round(point.z + drag.dz);
    }
    function end(e) {
      if (!drag || (e && drag.pointer !== e.pointerId)) return;
      const { zone, marker } = drag,
        { x, z } = marker.position;
      marker.position.x = zone.x;
      marker.position.z = zone.z;
      drag = null;
      if (controls.current) controls.current.enabled = true;
      if (e?.type === "pointerup" && (x !== zone.x || z !== zone.z))
        send("zone", { ...fields(zone), op: "update", x, z });
    }
    const events = {
      pointerdown: down,
      pointermove: move,
      pointerup: end,
      pointercancel: end,
      lostpointercapture: end,
    };
    for (const [k, f] of Object.entries(events))
      el.addEventListener(k, f, true);
    return () => {
      end();
      for (const [k, f] of Object.entries(events))
        el.removeEventListener(k, f, true);
    };
  }, [gl, camera, controls]);
  return (
    <group ref={root}>
      {zones
        .filter((z) => kinds[z.kind])
        .map((z) => {
          const selected = z.id === id,
            color = selected ? "#64ffe2" : "#ff9b56";
          return (
            <group key={z.id} position={[z.x, z.base + 1.55, z.z]}>
              <mesh userData={{ zone: z }}>
                <boxGeometry args={[1.8, 1.8, 1.8]} />
                <meshStandardMaterial
                  color={color}
                  emissive={color}
                  emissiveIntensity={0.29}
                />
              </mesh>
              <mesh>
                <boxGeometry args={[1.86, 1.86, 1.86]} />
                <meshBasicMaterial wireframe color="#392553" />
              </mesh>
              {[0, 1, 2].map((i) => (
                <mesh key={i}>
                  <boxGeometry
                    args={[0, 1, 2].map((a) => (a === i ? 1.92 : 0.92))}
                  />
                  <meshBasicMaterial color="#493864" />
                </mesh>
              ))}
              <mesh rotation-x={-Math.PI / 2} position-y={0.06}>
                <ringGeometry args={[z.radius - 0.15, z.radius + 0.15, 64]} />
                <meshBasicMaterial
                  side={DoubleSide}
                  color={color}
                  transparent
                  opacity={selected ? 1 : 0.45}
                />
              </mesh>
              {selected && (
                <mesh>
                  <cylinderGeometry
                    args={[z.radius, z.radius, 5, 64, 1, true]}
                  />
                  <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={0.19}
                    side={DoubleSide}
                    depthWrite={false}
                  />
                </mesh>
              )}
            </group>
          );
        })}
    </group>
  );
}
export function useZoneCamera(controls, arena) {
  const focus = useNet((s) => s.focusZone),
    { camera } = useThree();
  useEffect(() => {
    if (!focus || arena || !controls.current) return;
    const { x, z, r } = focus,
      y = groundHeight(x, z);
    controls.current.target.set(x, y, z);
    camera.position.set(x + r * 0.75, y + r * 1.6 + 6, z + r * 1.55 + 5);
    controls.current.update();
    useNet.setState({ focusZone: null });
  }, [focus, arena, camera, controls]);
}
