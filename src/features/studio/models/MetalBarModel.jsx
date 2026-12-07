"use client";

import React, { useMemo } from "react";
import * as THREE from "three";
import { getCachedBarGeometry } from "@/three/geometries/barGeometries";
import { getSharedStandardMaterial } from "@/three/materialCache";

function MetalBarModel({
  width = 0.05,
  height = 0.05,
  depth = 2.0,
  color = "#383d42",
}) {
  const safeWidth = Math.max(0.005, Number(width) || 0.05);
  const safeHeight = Math.max(0.005, Number(height) || 0.05);
  const safeDepth = Math.max(0.01, Number(depth) || 2.0);

  const geometry = useMemo(
    () => getCachedBarGeometry(safeWidth, safeHeight, safeDepth),
    [safeWidth, safeHeight, safeDepth]
  );

  const material = useMemo(
    () =>
      getSharedStandardMaterial({
        color: color || "#383d42",
        roughness: 0.36,
        metalness: 0.85,
        side: THREE.DoubleSide,
      }),
    [color]
  );

  return (
    <group position={[0, safeHeight / 2, 0]}>
      <mesh geometry={geometry} material={material} />
    </group>
  );
}

export default React.memo(MetalBarModel);
