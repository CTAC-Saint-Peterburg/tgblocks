import React, { useLayoutEffect, useRef } from "react";
import { Matrix4, Color } from "three";
export default function Bricks({ boxes }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const mesh = ref.current,
      matrix = new Matrix4(),
      tint = new Color();
    boxes.forEach(([x, y, z, w, h, d, color], i) => {
      matrix.makeScale(w, h, d).setPosition(x, y, z);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, tint.set(color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [boxes]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, boxes.length]}>
      <boxGeometry />
      <meshLambertMaterial />
    </instancedMesh>
  );
}
