"use client";

import React, { useRef, useLayoutEffect, useCallback } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

/**
 * Geometrias unitárias estáticas reutilizáveis para o grupo.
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
 * GroupHoverBoundingBox (Borda Amarela no Hover de Todo o Grupo de Modelos)
 * Ultra-otimizado para desempenho máximo sem engasgos:
 * - Geometrias estáticas unitárias
 * - Posicionamento e escala orientados via matrizes de transformação
 * - Dirty check para evitar traversal redundante a cada frame
 */
export default function GroupHoverBoundingBox({
  groupItems = [],
  targetRegistryRef,
  color = "#D0C07E",
}) {
  const groupRef = useRef(null);
  const lastVersionRef = useRef(-1);

  const updateBoundingBox = useCallback(() => {
    if (
      !groupRef.current ||
      !groupItems ||
      groupItems.length === 0 ||
      !targetRegistryRef?.current
    ) {
      if (groupRef.current) groupRef.current.visible = false;
      return;
    }

    const registry = targetRegistryRef.current;
    let refNode = null;
    for (let i = 0; i < groupItems.length; i++) {
      const node = registry[groupItems[i].id];
      if (node) {
        refNode = node;
        break;
      }
    }

    if (!refNode) {
      groupRef.current.visible = false;
      return;
    }

    refNode.updateMatrixWorld(true);
    const invRefMatrix = refNode.matrixWorld.clone().invert();
    const groupLocalBox = new THREE.Box3();
    let meshCount = 0;

    groupItems.forEach((it) => {
      const node = registry[it.id];
      if (!node) return;

      node.updateMatrixWorld(true);
      node.traverse((child) => {
        if (!child.isMesh || !child.geometry || !child.visible) return;
        if (isHelperNode(child, node)) return;

        if (!child.geometry.boundingBox) {
          child.geometry.computeBoundingBox();
        }

        if (child.geometry.boundingBox) {
          const geomBox = child.geometry.boundingBox.clone();
          child.updateMatrixWorld(true);
          const childToRef = child.matrixWorld.clone().premultiply(invRefMatrix);
          geomBox.applyMatrix4(childToRef);
          groupLocalBox.union(geomBox);
          meshCount++;
        }
      });
    });

    if (groupLocalBox.isEmpty() || meshCount === 0) {
      groupRef.current.visible = false;
      return;
    }

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    groupLocalBox.getSize(size);
    groupLocalBox.getCenter(center);

    const padX = 0.014;
    const padY = 0.020;
    const padZ = 0.020;
    const sx = Math.max(0.04, size.x + padX);
    const sy = Math.max(0.02, size.y + padY);
    const sz = Math.max(0.04, size.z + padZ);

    const worldCenter = refNode.localToWorld(center.clone());
    const worldQuat = new THREE.Quaternion();
    refNode.getWorldQuaternion(worldQuat);

    if (groupRef.current.parent) {
      groupRef.current.parent.updateMatrixWorld(true);
      const invParent = groupRef.current.parent.matrixWorld.clone().invert();
      const parentLocalCenter = worldCenter.clone().applyMatrix4(invParent);
      groupRef.current.position.copy(parentLocalCenter);

      const parentWorldQuat = new THREE.Quaternion();
      groupRef.current.parent.getWorldQuaternion(parentWorldQuat);
      const localQuat = parentWorldQuat.invert().multiply(worldQuat);
      groupRef.current.quaternion.copy(localQuat);
    } else {
      groupRef.current.position.copy(worldCenter);
      groupRef.current.quaternion.copy(worldQuat);
    }

    groupRef.current.scale.set(sx, sy, sz);
    groupRef.current.visible = true;
  }, [groupItems, targetRegistryRef]);

  useLayoutEffect(() => {
    updateBoundingBox();
  }, [updateBoundingBox]);

  useFrame(() => {
    if (!groupRef.current || !groupItems || groupItems.length === 0) return;
    const firstId = groupItems[0]?.id;
    const firstNode = targetRegistryRef?.current?.[firstId];
    if (firstNode) {
      const ver =
        firstNode.position.x +
        firstNode.position.z +
        firstNode.scale.x +
        groupItems.length;
      if (Math.abs(ver - lastVersionRef.current) > 0.0001) {
        lastVersionRef.current = ver;
        updateBoundingBox();
      }
    }
  });

  return (
    <group
      ref={groupRef}
      name="__helper_group_hover_box"
      userData={{ isHelper: true }}
      visible={false}
      raycast={() => null}
    >
      {/* Contorno wireframe limpo de 12 arestas */}
      <lineSegments
        geometry={UNIT_EDGES_GEO}
        name="__helper_group_hover_lines"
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
        name="__helper_group_hover_mesh"
        userData={{ isHelper: true }}
        raycast={() => null}
      >
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.035}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
