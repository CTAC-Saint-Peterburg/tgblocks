import { groundHeight } from "./map.js";
export const minerals = ["iron", "copper", "gold", "diamond"];
export const resources = {
  coin: ["Юань", "#ffc452"],
  iron: ["Железо", "#dce2ed"],
  copper: ["Медь", "#ef844e"],
  gold: ["Золото", "#ffcf47"],
  diamond: ["Алмаз", "#59e9ff"],
  coral: ["Коралл", "#ff627e"],
  lime: ["Лайм", "#b3eb57"],
  blue: ["Лазурь", "#429aff"],
  amber: ["Янтарь", "#ffac39"],
  mint: ["Мята", "#50ffce"],
  violet: ["Аметист", "#aa6bff"],
  pink: ["Фуксия", "#ff48df"],
  pearl: ["Перламутр", "#fff5cf"],
  sand: ["Песок", "#dcb78c"],
  dust: ["Реголит", "#83769e"],
  prism: ["Звёздное ядро", "#efedff"],
};
export const kinds = {
  tree: "Лунные деревья",
  ore: "Рудные выбросы",
  pit: "Глубокий кратер",
  lake: "Озеро",
  mouse: "Песчаные мыши",
};
export const gear = {
  head: ["Шлем", "#63d9ef"],
  arms: ["Перчатки", "#fbbb55"],
  body: ["Жилет", "#bd8bff"],
  legs: ["Ботинки", "#89e893"],
};
export const toolNames = { drill: "Перфоратор", rod: "Удочка" };
export const colors = ["coral", "lime", "blue", "amber"],
  catches = ["mint", "blue", "violet"];
export function random(seed) {
  let x = seed >>> 0;
  return () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function cellsOf(z) {
  const out = [];
  for (let a = -z.radius; a < z.radius; a++)
    for (let b = -z.radius; b < z.radius; b++) {
      if (Math.hypot(a + 0.5, b + 0.5) > z.radius) continue;
      const key = a + ":" + b,
        depth = z.holes[key] || 0;
      out.push({
        x: z.x + a + 0.5,
        z: z.z + b + 0.5,
        y: z.base - depth,
        key,
        depth,
      });
    }
  return out;
}
export function deposit(zone, key, depth) {
  const [a, b] = key.split(":").map(Number);
  const r = random(zone.seed + a * 234357 + b * 3812857 + depth * 91099)();
  if (depth === 0) return "dust";
  if (depth >= 8)
    return ["diamond", "gold", "pearl", "pink", "violet"][Math.floor(r * 5)];
  if (r < 0.13) return depth > 3 ? "pink" : "violet";
  if (r < 0.36) return colors[Math.floor(r * 91) % 4];
  return depth > 4 ? (r < 0.6 ? "gold" : "iron") : r < 0.68 ? "copper" : "iron";
}
export function layout(zone) {
  const { kind, x, z, radius, seed } = zone,
    rand = random(seed),
    out = [],
    spots = [];
  if (kind === "relic")
    return [{ key: "core", x, y: groundHeight(x, z) + 0.53, z, loot: "prism" }];
  if (kind === "pit") return cellsOf(zone);
  if (kind === "lake" || kind === "mouse")
    return Array.from(
      { length: Math.max(3, Math.floor(radius * 0.65)) },
      (_, i) => ({
        key: String(i),
        i,
        loot: kind === "mouse" ? "sand" : catches[i % 3],
      }),
    );
  const count =
    kind === "ore"
      ? Math.max(4, Math.floor(radius * 0.8))
      : Math.max(1, Math.floor(radius / 6));
  for (let i = 0; i < 100 && spots.length < count; i++) {
    const a = rand() * Math.PI * 2,
      d = i === 0 ? 0 : Math.sqrt(rand()) * radius;
    const X = x + Math.round(d * Math.cos(a)),
      Z = z + Math.round(d * Math.sin(a));
    if (
      spots.some(
        (s) => Math.hypot(s.x - X, s.z - Z) < (kind === "tree" ? 6 : 2),
      )
    )
      continue;
    const spot = {
      x: X,
      y: groundHeight(X, Z),
      z: Z,
      key: String(spots.length),
    };
    spots.push(spot);
    if (kind === "ore")
      out.push({
        ...spot,
        y: spot.y + 0.39,
        loot: zone.ore || minerals[(spots.length - 1) % 4],
      });
    else {
      out.push({ ...spot, trunk: true });
      for (let j = 0; j < 4; j++)
        out.push({
          ...spot,
          x: X + 1.23 * Math.cos((j * Math.PI) / 2),
          z: Z + 1.23 * Math.sin((j * Math.PI) / 2),
          y: spot.y + 2 + (j % 2) * 0.48,
          key: spot.key + "f" + j,
          loot: colors[Math.floor(rand() * 4)],
        });
    }
  }
  return out;
}
export function animal(z, item, now) {
  const fish = z.kind === "lake",
    a = item.i * 2.39 + z.seed,
    t = now / 1000;
  const r = z.radius * (0.42 + (0.4 * (item.i % 3)) / 2);
  const phase = a + t * (fish ? 0.36 : 4.7 / r);
  const x = z.x + Math.cos(phase) * r,
    Z = z.z + Math.sin(phase) * (fish ? r : r * Math.cos(a + t * 0.35));
  const y = fish
    ? z.base + 0.045 + 0.045 * Math.sin(phase * 8)
    : groundHeight(x, Z) + 0.22 + Math.abs(Math.sin(t * 13 + a)) * 0.12;
  return {
    ...item,
    x,
    y,
    z: Z,
    yaw: Math.atan2(
      -Math.sin(phase),
      Math.cos(phase) * (fish ? 1 : Math.cos(a + t * 0.35)),
    ),
  };
}
export const wormPeriod = 95000;
export function breach(time) {
  const n = Math.floor(time / wormPeriod),
    r = 242 + 53 * Math.sin(n * 17);
  let angle = n * 2.399963;
  if (Math.abs(Math.sin(angle)) < 0.42 || Math.abs(Math.cos(angle)) < 0.4)
    angle = Math.PI / 4 + (Math.PI / 2) * (n % 4) + 0.18 * Math.sin(n);
  return {
    x: Math.round(Math.cos(angle) * r),
    z: Math.round(Math.sin(angle) * r),
    angle,
    age: time - n * wormPeriod,
    n,
  };
}
export function targetBox(z, o, now) {
  const kind = z.kind;
  if (kind === "pit") return { x: o.x, y: o.y - 0.5, z: o.z, w: 1, h: 1, d: 1 };
  if (kind === "lake")
    return {
      x: z.x,
      y: z.base,
      z: z.z,
      w: 2 * z.radius,
      h: 0.14,
      d: 2 * z.radius,
    };
  if (kind === "mouse")
    return { ...animal(z, o, now), w: 1.05, h: 0.9, d: 1.05 };
  const w = kind === "tree" ? 0.77 : 1;
  return { ...o, w, h: w, d: w };
}
// Slab intersection with the same resource bounds on client and server.
export function hitDistance(origin, dir, b) {
  let near = 0,
    far = 90;
  for (const [i, k] of ["x", "y", "z"].entries()) {
    const half = [b.w, b.h, b.d][i] / 2,
      offset = b[k] - origin[i];
    if (Math.abs(dir[i]) < 1e-7) {
      if (Math.abs(offset) > half) return Infinity;
      continue;
    }
    const a = (offset - half) / dir[i],
      c = (offset + half) / dir[i];
    near = Math.max(near, Math.min(a, c));
    far = Math.min(far, Math.max(a, c));
    if (near > far) return Infinity;
  }
  return near;
}
export function targetAt(zones, origin, dir, p, now) {
  let best = Infinity,
    hit = null;
  for (const z of zones) {
    if (Math.hypot(p.x - z.x, p.z - z.z) > z.radius + 13) continue;
    for (const o of z.nodes) {
      if (o.trunk || z.removed[o.key] || o.depth === 12) continue;
      const b = targetBox(z, o, now);
      let dist = hitDistance(origin, dir, b);
      if (z.kind === "lake") {
        if (Math.abs(dir[1]) < 0.00001) continue;
        dist = (z.base - origin[1]) / dir[1];
        if (
          dist < 0 ||
          Math.hypot(
            origin[0] + dist * dir[0] - z.x,
            origin[2] + dist * dir[2] - z.z,
          ) > z.radius
        )
          continue;
      }
      if (dist >= best) continue;
      const reach = Math.hypot(
        origin[0] + dist * dir[0] - p.x,
        origin[1] + dist * dir[1] - p.y - 1.4,
        origin[2] + dist * dir[2] - p.z,
      );
      if (reach > (z.kind === "lake" ? 12 : 5.5)) continue;
      best = dist;
      hit = {
        zone: z,
        node: o,
        box: b,
        point: origin.map((v, i) => v + dir[i] * dist),
      };
      if (z.kind === "lake") break;
    }
  }
  return hit;
}
