"use client";

import React, { useRef, useLayoutEffect, useCallback } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { computeItemLocalBox } from "../../state/modelBounds";

const _localBox = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

/**
 * Geometrias unitárias estáticas reutilizáveis.
 * Elimina 100% das recriações e desalocações de buffers na GPU a cada frame.
 */
const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const UNIT_EDGES_GEO = new THREE.EdgesGeometry(UNIT_BOX_GEO);

/**
 * Verifica se um nó 3D é um editor helper ou gizmo para nunca medir a si mesmo.
 */
function isHelperNode(node, root) {
  let curr = node;
  while (curr && curr !== root) {
    if (
      curr.name?.startsWith("__helper") ||
      curr.name?.startsWith("TransformControls") ||
      curr.userData?.isHelper ||
      curr.userData?.isGizmo ||
      curr.isTransformControls ||
      curr.type === "TransformControlsPlane"
    ) {
      return true;
    }
    curr = curr.parent;
  }
  return false;
}

/**
 * 3D Bounding Box Outline (Borda Azul no Hover e Seleção)
 * Ultra-otimizado para alto desempenho em computadores menos potentes:
 * - Geometria estática unitária 1x1x1 (sem alocações na VRAM por frame)
 * - Posicionamento e dimensionamento via transform matrices
 * - Dirty check para evitar processamento desnecessário quando o modelo está estático
 */
export default function HoverBoundingBox({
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

    const padX = 0.006;
    const padY = 0.016;
    const padZ = 0.016;
    const sx = Math.max(0.04, _size.x + padX);
    const sy = Math.max(0.02, _size.y + padY);
    const sz = Math.max(0.04, _size.z + padZ);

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
      {/* Contorno wireframe limpo de 12 arestas */}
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

      {/* Preenchimento sutil translúcido */}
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
