import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
export default function Moon({ detail = 28 }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    ref.current.rotation.y = clock.elapsedTime * 0.115;
  });
  const surface = useMemo(() => {
    const geo = new T.IcosahedronGeometry(0.47, detail),
      pos = geo.attributes.position,
      colors = [];
    const holes = Array.from({ length: 54 }, (_, i) => [
      new T.Vector3().setFromSphericalCoords(
        1,
        Math.acos(1 - (2 * (i + 0.5)) / 54),
        i * 2.39996,
      ),
      0.055 + 0.165 * (((i * 23) % 37) / 37) ** 2,
    ]);
    for (let i = 0; i < pos.count; i++) {
      const v = new T.Vector3().fromBufferAttribute(pos, i).normalize();
      let d = 10;
      for (const [center, r] of holes)
        d = Math.min(d, v.distanceTo(center) / r);
      const noise = Math.sin(v.x * 12 + v.y * 7) * Math.sin(v.z * 13 + v.x * 3);
      const radius =
        0.469 +
        0.004 * noise +
        (d < 1.24 ? (d < 0.79 ? -0.019 : 0.013 * Math.sin((d - 0.79) * 7)) : 0);
      pos.setXYZ(i, v.x * radius, v.y * radius, v.z * radius);
      const c = new T.Color(
        d < 0.8
          ? "#8b87b6"
          : d < 1.15
            ? "#e2dfff"
            : noise < -0.33
              ? "#b5b4db"
              : "#cfcfee",
      );
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [detail]);
  return (
    <mesh ref={ref} geometry={surface}>
      <meshStandardMaterial vertexColors flatShading />
    </mesh>
  );
}
