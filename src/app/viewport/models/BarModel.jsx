"use client";

import React, { useMemo } from "react";
import * as THREE from "three";
import { getSharedStandardMaterial } from "./materialCache";

const barGeoCache = new Map();

function getCachedBarGeometry(safeWidth, safeHeight, safeDepth) {
  const key = `${safeWidth.toFixed(4)}_${safeHeight.toFixed(4)}_${safeDepth.toFixed(4)}`;
  if (barGeoCache.has(key)) return barGeoCache.get(key);

  const hw = safeWidth / 2;
  const hh = safeHeight / 2;
  const minDim = Math.min(safeWidth, safeHeight);
  const wallThick = Math.min(minDim * 0.45, Math.max(0.0015, minDim * 0.08));
  const innerHw = Math.max(0.0005, hw - wallThick);
  const innerHh = Math.max(0.0005, hh - wallThick);

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-innerHw, -innerHh);
  hole.lineTo(-innerHw, innerHh);
  hole.lineTo(innerHw, innerHh);
  hole.lineTo(innerHw, -innerHh);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: safeDepth,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -safeDepth / 2);

  barGeoCache.set(key, geo);
  return geo;
}

/**
 * BarModel (Barra / Tubo Metálico Quadrado - Metalon)
 */
function BarModel({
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

export default React.memo(BarModel);
