import { respawnMs } from "../src/animation.js";
import { report } from "./results.js";
import {
  tools,
  teams,
  base,
  enemy,
  trace,
  inside,
  canStand,
} from "../src/arena.js";
import { createRoster, approach } from "./roster.js";
import { floorAt } from "../src/arena.js";
import { center, nearGate } from "../src/map.js";
export function createMatch(peers, send, models, loadouts = new Map()) {
  let edits = {},
    score = { blue: 0, red: 0 },
    carriers = {};
  const roster = createRoster(peers, "battle", 6, reset, release);
  const members = () => roster.entries().map(([, p]) => p);
  const emit = (data) => {
    for (const [ws, p] of peers) if (p.mode === "battle") send(ws, data);
  };
  const message = (text) => emit({ type: "message", text });
  const sync = () => emit({ type: "score", score, carriers });
  function reset(p) {
    Object.assign(p, {
      x: base(p.team),
      y: 0,
      z: p.bot ? (p.slotIndex % 2 ? 1 : -1) * (2 + p.slotIndex) : 0,
      tool: p.bot ? "pulse" : p.tool || "pulse",
      weapon: p.bot
        ? models.pulse
        : loadouts.get(p.id)?.[p.tool] || models[p.tool] || models.pulse,
      action: null,
      hp: 100,
      ammo: tools.map((t) => t.ammo || 0),
      ready: 0,
      reload: 0,
      dead: 0,
      yaw: p.team === "blue" ? -Math.PI / 2 : Math.PI / 2,
    });
  }
  function teleport(ws, p) {
    send(ws, { type: "teleport", position: [p.x, p.y, p.z], yaw: p.yaw });
  }
  function release(p) {
    if (carriers[enemy(p.team)] === p.id) {
      delete carriers[enemy(p.team)];
      sync();
    }
  }
  function leave(p) {
    if (p.mode === "battle" && p.team) release(p);
    Object.assign(p, {
      team: null,
      mode: null,
      tool: null,
      weapon: null,
      action: null,
      gate: false,
      watch: false,
      x: 0,
      y: 0.12,
      z: 0,
      yaw: 0,
      hp: 100,
      dead: 0,
      reload: 0,
    });
  }
  function snapshot(ws, p) {
    send(ws, {
      type: "arena",
      mode: "battle",
      edits,
      score,
      carriers,
      models,
      team: p.team,
      watch: p.watch,
    });
  }
  function command(ws, p, m) {
    if (m.type === "exit") {
      leave(p);
      send(ws, { type: "exit" });
      teleport(ws, p);
      return;
    }
    if (m.type === "enter") {
      if (p.admin) {
        p.watch = true;
        p.mode = "battle";
        snapshot(ws, p);
        return;
      }
      if (!nearGate(p.x, p.z) || p.team) return;
      p.gate = "battle";
      send(ws, { type: "teams", models });
      return;
    }
    if (
      m.type === "team" &&
      typeof m.team === "string" &&
      p.gate === "battle" &&
      nearGate(p.x, p.z) &&
      Object.hasOwn(teams, m.team)
    ) {
      if (!roster.join(p, m.team))
        return send(ws, { type: "error", text: "Команда заполнена" });
      snapshot(ws, p);
      teleport(ws, p);
      return;
    }
    if (p.mode !== "battle" || !p.team || !p.hp) return;
    const now = Date.now(),
      i = tools.findIndex((t) => t.id === m.tool),
      tool = tools[i];
    if (!tool || p.reload) return;
    if (m.type === "reloadTool" && tool.ammo && p.ammo[i] < tool.ammo) {
      p.reload = now + 1450;
      p.slot = i;
      action(p, tool.id, "reloadTool");
      return;
    }
    if (
      now < p.ready ||
      m.type !== "use" ||
      !Array.isArray(m.dir) ||
      m.dir.length !== 3 ||
      !m.dir.every(Number.isFinite) ||
      Math.abs(Math.hypot(...m.dir) - 1) > 0.01
    )
      return;
    if (tool.ammo && !p.ammo[i]) {
      if (!p.bot) send(ws, { type: "message", text: "Перезарядите оружие" });
      return;
    }
    p.ready = now + tool.delay;
    if (tool.ammo) p.ammo[i]--;
    action(p, tool.id, "use");
    const all = members(),
      hit = trace(edits, p, m.dir, tool.ammo ? 85 : 6, tool.ammo ? all : []);
    if (tool.ammo)
      emit({
        type: "shot",
        from: [p.x, p.y + 1.55, p.z],
        impact: !!hit.pos,
        tool: tool.id,
        to: hit.point || [
          p.x + 85 * m.dir[0],
          p.y + 1.65 + 85 * m.dir[1],
          p.z + 85 * m.dir[2],
        ],
        team: p.team,
        id: p.id,
        hit: !!hit.victim,
      });
    if (!hit.pos) return;
    const delta = {};
    function change(pos, color) {
      if (!pos) return;
      const [x, y, z] = pos;
      if (
        !inside(x, z) ||
        y < -10 ||
        y >= 30 ||
        (Math.abs(x - base("blue")) < 2 && Math.abs(z) < 2) ||
        (Math.abs(x - base("red")) < 2 && Math.abs(z) < 2)
      )
        return;
      if (
        color &&
        all.some(
          (q) =>
            Math.abs(q.x - x) < 0.8 &&
            Math.abs(q.z - z) < 0.8 &&
            y + 1 > q.y &&
            y < q.y + 2,
        )
      )
        return;
      delta[pos.join(",")] = color;
    }
    function damage(q, value) {
      q.hp = Math.max(0, q.hp - value);
      if (!q.hp) {
        q.dead = now + respawnMs;
        q.reload = 0;
        release(q);
        p.points++;
        message(p.nick + " → " + q.nick + " · +1 · " + p.points + " очк.");
      }
    }
    if (tool.id === "dig") change(hit.pos, null);
    else if (tool.id === "build") change(hit.previous, teams[p.team]);
    else if (tool.id === "blast") {
      const [x, y, z] = hit.pos;
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (let c = -1; c <= 1; c++) change([x + a, y + b, z + c], null);
      for (const q of all)
        if (
          q.team !== p.team &&
          q.hp &&
          Math.hypot(q.x - x, q.y + 1 - y, q.z - z) <= 3
        )
          damage(q, tool.damage);
    } else if (hit.victim) damage(hit.victim, tool.damage);
    if (Object.keys(delta).length) {
      Object.assign(edits, delta);
      emit({ type: "blocks", delta });
    }
  }
  function action(p, tool, event) {
    p.tool = tool;
    p.weapon = loadouts.get(p.id)?.[tool] || models[tool];
    p.action = { tool, event, at: Date.now() };
    emit({ type: "action", id: p.id, asset: p.weapon, tool, event });
  }
  function drive(bot) {
    const other = enemy(bot.team),
      home = carriers[other] === bot.id;
    const dest = base(home ? bot.team : other);
    const lane =
      (bot.slotIndex % 2 ? 1 : -1) *
      (13.5 + Math.floor(bot.slotIndex / 2) * 2.5);
    const past = Math.sign(dest - center) * (bot.x - center) > 32;
    const entering = Math.sign(dest - center) * (bot.x - center) < -32;
    const oldX = bot.x,
      oldZ = bot.z;
    const laneX = center + Math.sign(dest - center) * 34;
    const targetX =
      entering && Math.abs(bot.z - lane) > 1 ? bot.x : past ? dest : laneX;
    approach(bot, targetX, past ? 0 : lane, 0.33 + bot.slotIndex * 0.019);
    const floor = floorAt(edits, bot.x, bot.y + 1.05, bot.z);
    if (canStand(edits, bot.x, floor, bot.z) && floor >= bot.y - 2)
      bot.y = floor;
    else {
      bot.x = oldX;
      bot.z = oldZ;
      const direction = Math.sign(dest - bot.x);
      command(null, bot, {
        type: "use",
        tool: "dig",
        dir: [direction * 0.8, -0.6, 0],
      });
    }
    const now = Date.now();
    if (bot.ready > now || bot.reload || bot.think > now) return;
    bot.think = now + 1000 + Math.random() * 950;
    if (!bot.ammo[0]) {
      command(null, bot, { type: "reloadTool", tool: "pulse" });
      return;
    }
    const range = (q) => Math.hypot(q.x - bot.x, q.z - bot.z);
    const target = members()
      .filter((q) => q.team !== bot.team && q.hp && range(q) < 16)
      .sort((a, b) => range(a) - range(b))[0];
    if (!target) return;
    const dx = target.x - bot.x,
      dz = target.z - bot.z;
    bot.yaw = Math.atan2(dx, dz);
    const dir = [
      dx + (Math.random() - 0.5) * 4.2,
      target.y - bot.y - 0.6,
      dz + (Math.random() - 0.5) * 4.2,
    ];
    const length = Math.hypot(...dir);
    command(null, bot, {
      type: "use",
      tool: "pulse",
      dir: dir.map((v) => v / length),
    });
  }
  function tick() {
    roster.fill();
    for (const [ws, p] of roster.entries()) {
      if (p.dead) {
        if (Date.now() >= p.dead) {
          reset(p);
          if (!p.bot) teleport(ws, p);
        }
        continue;
      }
      if (p.reload && Date.now() >= p.reload) {
        p.ammo[p.slot] = tools[p.slot].ammo;
        p.reload = 0;
        action(p, tools[p.slot].id, "reloadDone");
      }
      if (p.bot) drive(p);
      const other = enemy(p.team),
        at = (t) => Math.hypot(p.x - base(t), p.y, p.z) < 2;
      if (at(other) && !carriers[other]) {
        carriers[other] = p.id;
        message(p.nick + " забрал маяк");
        sync();
      }
      if (at(p.team) && carriers[other] === p.id) {
        p.points += 5;
        score[p.team]++;
        delete carriers[other];
        message(
          p.nick + " принёс маяк · +5 · " + score.blue + " : " + score.red,
        );
        sync();
        if (score[p.team] >= 3) {
          report(peers, send, "battle", (q) => q.team === p.team);
          message("Победа " + p.team.toUpperCase() + " · новый раунд");
          score = { blue: 0, red: 0 };
          edits = {};
          carriers = {};
          for (const bot of roster.bots.values()) {
            reset(bot);
            bot.points = 0;
          }
          for (const [socket, q] of peers)
            if (q.mode === "battle") {
              if (q.team) {
                reset(q);
                q.points = 0;
                teleport(socket, q);
              }
              snapshot(socket, q);
            }
        }
      }
    }
  }
  function move(p, m) {
    if (!p.team) return true;
    if (!p.hp || m.y < -10 || m.y > 32 || !canStand(edits, m.x, m.y, m.z))
      return false;
    return true;
  }
  return { command, tick, leave, move, roster };
}
