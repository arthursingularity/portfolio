"use client";

import React, { useMemo } from "react";
import { getSharedStandardMaterial } from "./materialCache";

/**
 * CubeModel (Cubo Paramétrico)
 */
function CubeModel({
  width = 1.0,
  height = 1.0,
  depth = 1.0,
  color = "#3b82f6",
}) {
  const safeWidth = Math.max(0.01, Number(width) || 1.0);
  const safeHeight = Math.max(0.01, Number(height) || 1.0);
  const safeDepth = Math.max(0.01, Number(depth) || 1.0);

  const material = useMemo(
    () =>
      getSharedStandardMaterial({
        color: color || "#3b82f6",
        roughness: 0.45,
        metalness: 0.15,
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

export default React.memo(CubeModel);
