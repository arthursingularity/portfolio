"use client";

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";

/**
 * InfiniteAxisGuide
 * Linha guia 3D infinita estilo Blender passando pelo pivô do objeto ativo.
 */
export default function InfiniteAxisGuide({
  pivot = [0, 0, 0],
  axis = null,
  axisVector = null,
  axisSpace = "global",
  length = 2000,
}) {
  const lineData = useMemo(() => {
    if (!axis) return null;

    const px = pivot[0] ?? pivot.x ?? 0;
    const py = pivot[1] ?? pivot.y ?? 0;
    const pz = pivot[2] ?? pivot.z ?? 0;
    const p = new THREE.Vector3(px, py, pz);

    const half = length / 2;
    const start = new THREE.Vector3();
    const end = new THREE.Vector3();
    let color = "#ef4444";

    if (axis === "x") {
      color = "#ef4444";
    } else if (axis === "y") {
      color = "#22c55e";
    } else if (axis === "z") {
      color = "#3b82f6";
    } else {
      return null;
    }

    if (axisVector && axisVector.isVector3) {
      const dir = axisVector.clone().normalize();
      start.copy(p).addScaledVector(dir, -half);
      end.copy(p).addScaledVector(dir, half);
    } else if (axis === "x") {
      start.set(px - half, py, pz);
      end.set(px + half, py, pz);
    } else if (axis === "y") {
      start.set(px, py, pz - half);
      end.set(px, py, pz + half);
    } else if (axis === "z") {
      start.set(px, py - half, pz);
      end.set(px, py + half, pz);
    }

    const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
    const material = new THREE.LineBasicMaterial({
      color,
      linewidth: 2,
      depthTest: false,
      transparent: true,
      opacity: axisSpace === "local" ? 0.95 : 0.85,
    });
    const lineObj = new THREE.Line(geometry, material);

    return { geometry, material, lineObj, color, pivot: [px, py, pz] };
  }, [axis, axisVector, axisSpace, pivot, length]);

  useEffect(() => {
    if (!lineData) return;
    return () => {
      lineData.geometry.dispose();
      lineData.material.dispose();
    };
  }, [lineData]);

  if (!lineData) return null;

  return (
    <group renderOrder={999}>
      <primitive object={lineData.lineObj} />
      <mesh position={lineData.pivot}>
        <sphereGeometry args={[0.04, 16, 16]} />
        <meshBasicMaterial
          color={lineData.color}
          depthTest={false}
          transparent
          opacity={0.9}
        />
      </mesh>
    </group>
  );
}
