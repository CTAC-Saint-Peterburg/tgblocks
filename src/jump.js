export const radius = 12,
  core = 2.3,
  lowY = 0.68,
  highY = 1.92,
  thickness = 0.56,
  crouchedHeight = 1.38;
export const lowColor = "#49fbd2",
  highColor = "#ff8055";
export const tau = Math.PI * 2;
export const wrap = (angle, period) => ((angle % period) + period) % period;
// Both the column and the character use the same height units.
export function overlaps(height, feet, crouch) {
  return (
    feet < height + thickness / 2 &&
    feet + (crouch ? crouchedHeight : 2) > height - thickness / 2
  );
}
