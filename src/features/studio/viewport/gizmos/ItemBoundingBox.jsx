"use client";

import React, { useCallback, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { computeItemLocalBox } from "@/three/modelBounds";

const _localBox = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const UNIT_EDGES_GEO = new THREE.EdgesGeometry(UNIT_BOX_GEO);

/**
 * ItemBoundingBox (Borda azul wireframe no hover e na seleção de item individual)
 */
export default function ItemBoundingBox({
  target,
  item = null,
  itemProps = null,
  color = "#38bdf8",
}) {
  const groupRef = useRef(null);
  const lastMatrixVersionRef = useRef(-1);

  const updateBoundingBox = useCallback(() => {
    if (!target || !groupRef.current) return;

    computeItemLocalBox(item, target, _localBox);

    if (_localBox.isEmpty()) {
      groupRef.current.visible = false;
      return;
    }

    _localBox.getSize(_size);
    _localBox.getCenter(_center);

    const sx = Math.max(0.04, _size.x + 0.006);
    const sy = Math.max(0.02, _size.y + 0.016);
    const sz = Math.max(0.04, _size.z + 0.016);

    groupRef.current.position.set(_center.x, _center.y, _center.z);
    groupRef.current.scale.set(sx, sy, sz);
    groupRef.current.visible = true;
  }, [target, item]);

  useLayoutEffect(() => {
    updateBoundingBox();
  }, [target, item, itemProps, updateBoundingBox]);

  useFrame(() => {
    if (!target || !groupRef.current) return;
    const currentVer =
      target.matrixWorld.elements[0] +
      target.matrixWorld.elements[12] +
      target.scale.x +
      target.scale.y;
    if (Math.abs(currentVer - lastMatrixVersionRef.current) > 0.0001) {
      lastMatrixVersionRef.current = currentVer;
      updateBoundingBox();
    }
  });

  return (
    <group
      ref={groupRef}
      name="__helper_hover_box"
      userData={{ isHelper: true }}
      visible={false}
      raycast={() => null}
    >
      <lineSegments
        geometry={UNIT_EDGES_GEO}
        name="__helper_hover_lines"
        userData={{ isHelper: true }}
        raycast={() => null}
      >
        <lineBasicMaterial
          color={color}
          linewidth={2}
          transparent
          opacity={0.95}
          depthTest={false}
        />
      </lineSegments>

      <mesh
        geometry={UNIT_BOX_GEO}
        name="__helper_hover_mesh"
        userData={{ isHelper: true }}
        raycast={() => null}
      >
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.07}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
