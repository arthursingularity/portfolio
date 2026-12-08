"use client";

import React, { useCallback, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { computeItemLocalBox } from "@/three/modelBounds";

const _invRefMatrix = new THREE.Matrix4();
const _childToRef = new THREE.Matrix4();
const _invParent = new THREE.Matrix4();
const _groupLocalBox = new THREE.Box3();
const _itemLocalBox = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();
const _worldCenter = new THREE.Vector3();
const _parentLocalCenter = new THREE.Vector3();
const _worldQuat = new THREE.Quaternion();
const _parentWorldQuat = new THREE.Quaternion();
const _localQuat = new THREE.Quaternion();

const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const UNIT_EDGES_GEO = new THREE.EdgesGeometry(UNIT_BOX_GEO);

/**
 * GroupBoundingBox (Borda amarela em volta de todo o grupo multiplicado/agrupado)
 */
export default function GroupBoundingBox({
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

    refNode.updateMatrixWorld(false);
    _invRefMatrix.copy(refNode.matrixWorld).invert();
    _groupLocalBox.makeEmpty();
    let itemCount = 0;

    for (let i = 0; i < groupItems.length; i++) {
      const it = groupItems[i];
      const node = registry[it.id];
      if (!node) continue;

      computeItemLocalBox(it, node, _itemLocalBox);
      if (!_itemLocalBox.isEmpty()) {
        node.updateMatrixWorld(false);
        _childToRef.copy(node.matrixWorld).premultiply(_invRefMatrix);
        _itemLocalBox.applyMatrix4(_childToRef);
        _groupLocalBox.union(_itemLocalBox);
        itemCount++;
      }
    }

    if (_groupLocalBox.isEmpty() || itemCount === 0) {
      groupRef.current.visible = false;
      return;
    }

    _groupLocalBox.getSize(_size);
    _groupLocalBox.getCenter(_center);

    const sx = Math.max(0.04, _size.x + 0.014);
    const sy = Math.max(0.02, _size.y + 0.02);
    const sz = Math.max(0.04, _size.z + 0.02);

    _worldCenter.copy(_center);
    refNode.localToWorld(_worldCenter);
    refNode.getWorldQuaternion(_worldQuat);

    if (groupRef.current.parent) {
      groupRef.current.parent.updateMatrixWorld(true);
      _invParent.copy(groupRef.current.parent.matrixWorld).invert();
      _parentLocalCenter.copy(_worldCenter).applyMatrix4(_invParent);
      groupRef.current.position.copy(_parentLocalCenter);

      groupRef.current.parent.getWorldQuaternion(_parentWorldQuat);
      _localQuat.copy(_parentWorldQuat).invert().multiply(_worldQuat);
      groupRef.current.quaternion.copy(_localQuat);
    } else {
      groupRef.current.position.copy(_worldCenter);
      groupRef.current.quaternion.copy(_worldQuat);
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
