"use client";

import React, { useMemo } from "react";
import { getSharedStandardMaterial } from "./materialCache";

/**
 * WallModel (Parede Arquitetônica / Industrial)
 * Componente 3D para paredes com dimensões e acabamento customizáveis.
 */
function WallModel({
  width = 0.2,
  height = 2.8,
  depth = 4.0,
  color = "#d1d5db",
}) {
  const safeWidth = Math.max(0.01, Number(width) || 0.2);
  const safeHeight = Math.max(0.01, Number(height) || 2.8);
  const safeDepth = Math.max(0.01, Number(depth) || 4.0);

  const material = useMemo(
    () =>
      getSharedStandardMaterial({
        color: color || "#d1d5db",
        roughness: 0.88,
        metalness: 0.04,
      }),
    [color]
  );

  return (
    <group position={[0, safeHeight / 2, 0]}>
      <mesh material={material}>
        <boxGeometry args={[safeWidth, safeHeight, safeDepth]} />
      </mesh>
    </group>
  );
}

export default React.memo(WallModel);
