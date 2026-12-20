import React, { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { resources } from "./resources";
import { useNet, send } from "./network";
import { templates } from "./equipment";
import "./social.css";
const glyphs = {
  info: "✦",
  error: "!",
  battle: "⚑",
  football: "⚽",
  floor: "▦",
  jump: "↻",
  eggs: "⬮",
  race: "♛",
  poker: "♠",
  exit: "↩",
  reload: "⟳",
  fire: "◎",
  duck: "↓",
  shop: "⇄",
  file: "⇩",
  leap: "⇧",
  grab: "✋",
};
const shapes = {
  lightning: (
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
  ),
  scan: (
    <svg viewBox="0 0 32 32">
      <path
        d="M14 3 18 13 28 17 18 21 14 31 10 21 1 17 10 13Z"
        fill="#80f6ec"
        stroke="#cbfff8"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <path d="M14 3v14H1l9-4Zm0 28V17h14l-10 4Z" fill="#dcfffb" />
      <path d="M26 1 28 5 32 7 28 9 26 13 24 9 20 7 24 5Z" fill="#fff" />
    </svg>
  ),
  leap: (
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
  ),
  floor: (
    <>
      <path
        fill="#8d7ce2"
        d="M2 9 14 3 26 9 14 15ZM4 18l7 3v7l-7-3ZM17 19l10-5v7l-10 5Z"
      />
      <path fill="#cabeff" d="M2 9l12 6 12-6v4l-12 6-12-6Z" />
    </>
  ),
  eggs: (
    <>
      <ellipse fill="#ffb629" cx="16" cy="17" rx="10" ry="13" />
      <ellipse fill="#fff3ac" cx="13" cy="12" rx="4" ry="6" />
    </>
  ),
  race: <path fill="#ffcc57" d="M2 7l8 7 6-11 6 11 8-7-3 17H5Zm3 19h22v3H5Z" />,
  jump: (
    <>
      <circle
        cx="16"
        cy="16"
        r="12"
        stroke="#88efdf"
        strokeWidth="4"
        fill="none"
      />
      <path stroke="#ff7592" strokeWidth="5" d="M3 23 29 9" />
    </>
  ),
  football: (
    <>
      <circle cx="16" cy="16" r="14" fill="#eff3ff" />
      <path
        fill="#474892"
        d="m16 9 7 5-3 8h-8l-3-8Zm-6-5 6-2 6 2-6 3Zm-8 9 5 1-3 8Zm28 0-5 1 3 8Zm-22 14 4-3 1 6Zm16 0-4-3-1 6Z"
      />
    </>
  ),
  battle: <path fill="#7fe5ff" d="M5 3h3v2l17 3-5 5 6 7-18-3v12H5Z" />,
  fire: (
    <>
      <circle
        cx="16"
        cy="16"
        r="10"
        fill="none"
        stroke="#fff1d2"
        strokeWidth="3"
      />
      <path
        d="M16 1v10m0 10v10M1 16h10m10 0h10"
        stroke="#ffcf77"
        strokeWidth="3"
      />
    </>
  ),
  duck: <path fill="#88edce" d="M13 3h6v15l7-7 4 4-14 14L2 15l4-4 7 7Z" />,
};
export function Mini({ icon }) {
  if (["leap", "lightning", "scan"].includes(icon)) return shapes[icon];
  if (Object.hasOwn(shapes, icon))
    return (
      <svg aria-hidden className="mini" viewBox="0 0 32 32">
        {shapes[icon]}
      </svg>
    );
  const item = templates.find((t) => t.tool === icon);
  if (item)
    return (
      <span className="mini">
        <Preview cells={item.cells} />
      </span>
    );
  if (icon === "coin")
    return (
      <svg className="mini" viewBox="0 0 32 32">
        <path
          fill="#ae5919"
          fillRule="evenodd"
          d="M2 5h28v26H2zM12 12v8h8v-8z"
        />
        <path
          fill="#ffbc36"
          stroke="#ffe8a0"
          strokeWidth="2"
          fillRule="evenodd"
          d="M3 3h26v24H3zM11 10v10h10V10z"
        />
      </svg>
    );
  const color = Object.hasOwn(resources, icon) && resources[icon][1];
  return (
    <span aria-hidden className="mini" data-icon={icon}>
      {color ? (
        <i style={{ background: color }} />
      ) : Object.hasOwn(glyphs, icon) ? (
        glyphs[icon]
      ) : (
        "✦"
      )}
    </span>
  );
}
export function Action({ icon, children, ...props }) {
  return (
    <button {...props}>
      <Mini icon={icon} />
      {children}
    </button>
  );
}
export function Panel({ icon, className = "", children }) {
  return (
    <div className={"score mode-panel " + className}>
      <Mini icon={icon} />
      <div>{children}</div>
    </div>
  );
}
export function Back() {
  const { t } = useTranslation();
  return (
    <Action icon="exit" className="back-hub" onClick={() => send("exit")}>
      {t("В хаб")}
    </Action>
  );
}
export function Message({ icon = "info", children, className = "" }) {
  return (
    <div className={"event-note " + className}>
      <Mini icon={icon} />
      <span>{children}</span>
    </div>
  );
}
export function Alerts() {
  const notices = useNet((s) => s.notices),
    file = useNet((s) => s.file);
  const { t } = useTranslation();
  return (
    <div className="event-feed" role="status">
      {notices.map((n) => (
        <Message key={n.id} icon={n.icon}>
          {n.text}
        </Message>
      ))}
      {file && (
        <Message icon="file">
          <a
            download={file.name}
            href={"data:application/octet-stream;base64," + file.data}
          >
            {t("Скачать")} · {file.name}
          </a>{" "}
          <button onClick={() => useNet.setState({ file: null })}>×</button>
        </Message>
      )}
    </div>
  );
}
export function Preview({ cells }) {
  const ref = useRef();
  useEffect(() => {
    const ctx = ref.current.getContext("2d");
    ctx.resetTransform();
    ctx.clearRect(0, 0, 128, 128);
    const points = Object.entries(cells)
      .map(([k, c]) => [...k.split(",").map(Number), c])
      .sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
    const project = ([x, y, z]) => [(x - z) * 4, (x + z) * 2 - y * 4];
    const coords = points.map(project),
      xs = coords.map((p) => p[0]),
      ys = coords.map((p) => p[1]);
    const minX = Math.min(...xs),
      minY = Math.min(...ys),
      maxX = Math.max(...xs),
      maxY = Math.max(...ys);
    const scale = 110 / Math.max(maxX - minX + 8, maxY - minY + 8);
    ctx.setTransform(
      scale,
      0,
      0,
      scale,
      64 - (scale * (minX + maxX)) / 2,
      64 - (scale * (minY + maxY)) / 2,
    );
    for (const p of points) {
      const [x, y] = project(p);
      const face = (vertices, shade) => {
        ctx.beginPath();
        for (const [u, v] of vertices) ctx.lineTo(x + u, y + v);
        ctx.closePath();
        ctx.fillStyle = p[3];
        ctx.fill();
        ctx.fillStyle = shade;
        ctx.fill();
      };
      face(
        [
          [0, -4],
          [4, -2],
          [0, 0],
          [-4, -2],
        ],
        "#fff2",
      );
      face(
        [
          [-4, -2],
          [0, 0],
          [0, 4],
          [-4, 2],
        ],
        "#0001",
      );
      face(
        [
          [0, 0],
          [4, -2],
          [4, 2],
          [0, 4],
        ],
        "#0004",
      );
    }
  }, [cells]);
  return <canvas width="128" height="128" ref={ref} />;
}
