import { useEffect } from "react";
// The ratio follows the distance between two fingers and works with either camera type.
export function useZoom(element, onScale) {
  useEffect(() => {
    if (!element) return;
    const points = new Map();
    const distance = () => {
      const [a, b] = points.values();
      return Math.hypot(a[0] - b[0], a[1] - b[1]);
    };
    const down = (e) => {
      if (e.pointerType === "touch") {
        points.set(e.pointerId, [e.clientX, e.clientY]);
        element.setPointerCapture(e.pointerId);
      }
    };
    const move = (e) => {
      if (!points.has(e.pointerId)) return;
      const previous = points.size === 2 ? distance() : 0;
      points.set(e.pointerId, [e.clientX, e.clientY]);
      if (previous > 2 && distance() > 2) onScale(distance() / previous);
    };
    const end = (e) => points.delete(e.pointerId);
    const wheel = (e) => {
      e.preventDefault();
      onScale(
        Math.exp(
          -Math.max(
            -200,
            Math.min(200, e.deltaY * (e.deltaMode === 1 ? 16 : 1)),
          ) * 0.002,
        ),
      );
    };
    const events = {
      pointerdown: down,
      pointermove: move,
      pointerup: end,
      pointercancel: end,
      lostpointercapture: end,
      wheel,
    };
    for (const [k, f] of Object.entries(events))
      element.addEventListener(k, f, { passive: false });
    return () => {
      for (const [k, f] of Object.entries(events))
        element.removeEventListener(k, f);
    };
  }, [element, onScale]);
}
