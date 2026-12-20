export const shop = { x: -6, z: -2 };
export const hall = { x: -18, z: -2 };
export const prices = {
  diamond: 12,
  gold: 5,
  pearl: 10,
  pink: 4,
  violet: 3,
  mint: 2,
};
export const tables = [-5, 0, 5];
export const seatAngle = (i) => (i * Math.PI) / 2;
export function seatAt(center, table, i) {
  const a = seatAngle(i);
  return {
    x: center.x + tables[table] + 1.85 * Math.sin(a),
    z: center.z + 1.85 * Math.cos(a),
    yaw: a + Math.PI,
  };
}
export function nearby(p, center = hall) {
  if (Math.hypot(p.x - shop.x, p.z - shop.z) < 3.6) return "shop";
  const index = tables.reduce(
    (best, x, i) =>
      Math.hypot(p.x - center.x - x, p.z - center.z) <
      (best < 0
        ? 3.25
        : Math.hypot(p.x - center.x - tables[best], p.z - center.z))
        ? i
        : best,
    -1,
  );
  return index < 0 ? null : index;
}
export function walkable(x, z, center = hall) {
  if (Math.abs(x - shop.x) < 2.1 && Math.abs(z - shop.z) < 1.3) return false;
  const a = Math.abs(x - center.x),
    b = z - center.z;
  return (
    !(a < 8.5 && Math.abs(b) < 4.6 && (a > 7.8 || b < -3.9)) &&
    !tables.some((dx) => Math.hypot(x - center.x - dx, b) < 1.55)
  );
}
export const stages = ["Префлоп", "Флоп", "Тёрн", "Ривер", "Итог"];
export const ranks = [
  "Старшая карта",
  "Пара",
  "Две пары",
  "Тройка",
  "Стрит",
  "Флеш",
  "Фулл-хаус",
  "Каре",
  "Стрит-флеш",
];
export const announcements = {
  info: "Объявление",
  coin: "Монета",
  diamond: "Алмаз",
  poker: "Покер",
  race: "Корона",
  pulse: "Импульс",
  football: "Футбол",
};
