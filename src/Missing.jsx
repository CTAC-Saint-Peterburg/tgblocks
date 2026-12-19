import i18n from "i18next";
import React from "react";
import { Html } from "@react-three/drei";
import { requestAsset } from "./network";
export function Missing({ asset, position }) {
  return (
    <mesh
      position={position}
      userData={{ asset }}
      onClick={(e) => {
        e.stopPropagation();
        requestAsset(asset, true);
      }}
    >
      <boxGeometry />
      <meshLambertMaterial color="#665688" />
      <Html center zIndexRange={[3, 1]}>
        <button className="missing" onClick={() => requestAsset(asset, true)}>
          {i18n.t("Загрузка…")}
        </button>
      </Html>
    </mesh>
  );
}
