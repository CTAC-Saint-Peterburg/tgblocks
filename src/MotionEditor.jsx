import i18n from "i18next";
import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Canvas } from "@react-three/fiber";
import { tools } from "./arena";
import { neutral, defaultClips } from "./equipment";
import { AnimatedItem } from "./Motion";
import "./motion.css";
const clamp = (n, m) => Math.max(-m, Math.min(m, n));
export default function MotionEditor({ cells, motion, close, apply }) {
  const [tool, setTool] = useState(motion.tool || "pulse"),
    [event, choose] = useState("use");
  const [clips, set] = useState(() => ({
    ...defaultClips(tool),
    ...motion.clips,
  }));
  const clip = clips[event],
    update = (patch) => set({ ...clips, [event]: { ...clip, ...patch } });
  const [pose, move] = useState(neutral),
    [record, setRecord] = useState(false),
    [rotate, toggle] = useState(false);
  const [progress, scrub] = useState(1),
    [started, play] = useState(0);
  const timeline = useRef();
  React.useEffect(() => {
    if (record) return;
    if (progress !== undefined) {
      if (timeline.current) timeline.current.value = progress;
      return;
    }
    let frame;
    function refresh() {
      const t = Math.min(1, (performance.now() - started) / clip.duration);
      if (timeline.current) timeline.current.value = t;
      if (t < 1) frame = requestAnimationFrame(refresh);
    }
    refresh();
    return () => cancelAnimationFrame(frame);
  }, [started, record, clip.duration, progress]);

  const points = useRef([]),
    origin = useRef(),
    drag = useRef();
  function recordPoint(next) {
    if (!record) return;
    move(next);
    const frames = points.current,
      point = [performance.now() - origin.current, ...next];
    if (
      frames.length > 1 &&
      (point[0] - frames.at(-1)[0] < 15 || frames.length >= 599)
    )
      frames.pop();
    frames.push(point);
  }
  function start() {
    origin.current = performance.now();
    points.current = [[0, ...neutral]];
    move(neutral);
    setRecord(true);
  }
  function stop() {
    const duration = Math.max(1, performance.now() - origin.current);
    points.current.push([duration, ...pose]);
    update({
      frames: points.current.map(([t, ...values]) => [t / duration, ...values]),
      duration: Math.min(10000, Math.max(60, Math.round(duration))),
    });
    setRecord(false);
    scrub(undefined);
    play(performance.now());
  }
  const [a, b, c, d] = clip.curve;
  return createPortal(
    <div className="motion-mask">
      <section
        role="dialog"
        aria-label={i18n.t("Анимация предмета")}
        className="motion"
      >
        <header>
          <strong>{i18n.t("Анимация и действия")}</strong>
          <button onClick={close}>{i18n.t("Отмена")}</button>
          <button
            className="accept"
            disabled={record}
            onClick={() => apply({ tool, clips })}
          >
            {i18n.t("Применить")}
          </button>
        </header>
        <div className="motion-grid">
          <div>
            <div
              className="stage"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = [e.clientX, e.clientY, pose];
              }}
              onLostPointerCapture={() => (drag.current = null)}
              onPointerMove={(e) => {
                if (!drag.current || !record) return;
                const [x, y, p] = drag.current,
                  next = [...p];
                if (rotate) {
                  next[3] = clamp(p[3] + e.clientY - y, 180);
                  next[4] = clamp(p[4] + e.clientX - x, 180);
                } else {
                  next[0] = clamp(p[0] + (e.clientX - x) / 12, 10);
                  next[1] = clamp(p[1] - (e.clientY - y) / 12, 10);
                }
                recordPoint(next);
              }}
            >
              <Canvas camera={{ position: [-21, 14, 30], fov: 48 }}>
                <ambientLight intensity={1.6} />
                <directionalLight position={[6, 10, -8]} intensity={2} />
                <AnimatedItem
                  cells={cells}
                  clip={clip}
                  started={started}
                  progress={progress}
                  pose={record ? pose : null}
                />
              </Canvas>
            </div>
            <div className="controls">
              <button className="accept" onClick={record ? stop : start}>
                {record ? i18n.t("■ Стоп") : i18n.t("● Запись")}
              </button>
              <button onClick={() => toggle(!rotate)}>
                {rotate ? i18n.t("Вращение") : i18n.t("Сдвиг")} ⇄
              </button>
              <button
                disabled={record}
                onClick={() => {
                  scrub(undefined);
                  play(performance.now());
                }}
              >
                {i18n.t("▶ Повтор")}
              </button>
            </div>
            {record ? (
              <>
                <p>{i18n.t("Ведите по модели или меняйте координаты")}</p>
                {["X", "Y", "Z", "RX", "RY", "RZ"].map((key, i) => (
                  <label key={key}>
                    {key}
                    <input
                      type="range"
                      min={i < 3 ? -10 : -180}
                      max={i < 3 ? 10 : 180}
                      step=".1"
                      value={pose[i]}
                      onChange={(e) =>
                        recordPoint(
                          pose.map((v, j) => (j === i ? +e.target.value : v)),
                        )
                      }
                    />
                    {pose[i].toFixed(1)}
                  </label>
                ))}
                <button onClick={() => recordPoint(neutral)}>
                  {i18n.t("В исходную позу")}
                </button>
              </>
            ) : (
              <>
                <label>
                  {i18n.t("Кадр")}
                  <input
                    ref={timeline}
                    type="range"
                    min="0"
                    max="1"
                    step=".001"
                    defaultValue={1}
                    onChange={(e) => scrub(+e.target.value)}
                  />
                  {clip.frames.length} {i18n.t("точек")}
                </label>
                <p>
                  {i18n.t(
                    "После применения сохраните предмет. В бою используется последняя сохранённая модель для выбранного слота.",
                  )}
                </p>
              </>
            )}
          </div>
          <fieldset disabled={record}>
            <label>
              {i18n.t("Слот арены")}
              <select value={tool} onChange={(e) => setTool(e.target.value)}>
                {tools.map((t) => (
                  <option key={t.id} value={t.id}>
                    {i18n.t(t.name)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {i18n.t("Команда API")}
              <select
                value={event}
                onChange={(e) => {
                  choose(e.target.value);
                  scrub(1);
                }}
              >
                <option value="use">
                  {i18n.t("Выстрел / действие · use")}
                </option>
                <option value="reloadTool">
                  {i18n.t("Перезарядка · reloadTool")}
                </option>
                <option value="reloadDone">
                  {i18n.t("Готово · reloadDone")}
                </option>
              </select>
            </label>
            <label>
              {i18n.t("Длительность")}
              <input
                type="range"
                min="60"
                max="10000"
                step="10"
                value={clip.duration}
                onChange={(e) => update({ duration: +e.target.value })}
              />
              {clip.duration} {i18n.t("мс")}
            </label>
            <label>
              <input
                type="checkbox"
                checked={!!clip.flash}
                onChange={(e) => update({ flash: e.target.checked })}
              />
              {i18n.t("Вспышка ствола")}
            </label>
            <label>
              {i18n.t("Скрыть цвет")}
              <select
                style={{
                  borderLeft: "12px solid " + (clip.hide || "transparent"),
                }}
                value={clip.hide || ""}
                onChange={(e) =>
                  update({
                    hide: e.target.value,
                    start: clip.start ?? 0.2,
                    end: clip.end ?? 0.8,
                  })
                }
              >
                <option value="">{i18n.t("Не скрывать")}</option>
                {[...new Set(Object.values(cells))].map((color) => (
                  <option key={color} value={color} style={{ color }}>
                    {color}
                  </option>
                ))}
              </select>
            </label>
            {clip.hide &&
              ["start", "end"].map((key, i) => (
                <label key={key}>
                  {i ? i18n.t("До") : i18n.t("От")}
                  <input
                    type="range"
                    min={i ? clip.start : 0}
                    max={i ? 1 : clip.end}
                    step=".01"
                    value={clip[key]}
                    onChange={(e) => update({ [key]: +e.target.value })}
                  />
                  {Math.round(clip[key] * 100)}%
                </label>
              ))}
            <h4>{i18n.t("Кривая Безье")}</h4>
            <svg viewBox="0 0 100 100">
              <path
                d={`M0 100 L${a * 100} ${100 - b * 100} M100 0 L${c * 100} ${100 - d * 100}`}
                stroke="#8794b5"
              />
              <path
                d={`M0 100 C${a * 100} ${100 - b * 100} ${c * 100} ${100 - d * 100} 100 0`}
                strokeWidth="3"
                stroke="#c3a9ff"
                fill="none"
              />
            </svg>
            {clip.curve.map((v, i) => (
              <label key={i}>
                {["X₁", "Y₁", "X₂", "Y₂"][i]}
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  value={v}
                  onChange={(e) =>
                    update({
                      curve: clip.curve.map((n, j) =>
                        i === j ? +e.target.value : n,
                      ),
                    })
                  }
                />
                {v.toFixed(2)}
              </label>
            ))}
            <button
              onClick={() =>
                set({ ...clips, [event]: defaultClips(tool)[event] })
              }
            >
              {i18n.t("Вернуть стандартную запись")}
            </button>
          </fieldset>
        </div>
      </section>
    </div>,
    document.body,
  );
}
