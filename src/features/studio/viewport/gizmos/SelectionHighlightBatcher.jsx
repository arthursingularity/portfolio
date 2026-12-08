"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { computeItemLocalBox } from "@/three/modelBounds";

const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const NOOP_RAYCAST = () => null;

const UNIT_CORNERS = [
  -0.5, -0.5, -0.5,
   0.5, -0.5, -0.5,
   0.5,  0.5, -0.5,
  -0.5,  0.5, -0.5,
  -0.5, -0.5,  0.5,
   0.5, -0.5,  0.5,
   0.5,  0.5,  0.5,
  -0.5,  0.5,  0.5,
];

const EDGE_INDICES = [
  0, 1, 1, 2, 2, 3, 3, 0,
  4, 5, 5, 6, 6, 7, 7, 4,
  0, 4, 1, 5, 2, 6, 3, 7,
];

const _localBox = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();
const _itemPos = new THREE.Vector3();
const _itemEuler = new THREE.Euler();
const _itemQuat = new THREE.Quaternion();
const _itemScl = new THREE.Vector3(1, 1, 1);
const _itemMat = new THREE.Matrix4();
const _boxMat = new THREE.Matrix4();
const _boxQuat = new THREE.Quaternion();
const _boxScl = new THREE.Vector3();
const _worldMat = new THREE.Matrix4();
const _cornersBuf = new Float32Array(24);

function nextCapacity(needed) {
  const minCap = Math.max(64, needed);
  return Math.pow(2, Math.ceil(Math.log2(minCap)));
}

/**
 * SelectionHighlightBatcher
 * Renderiza todos os wireframes e preenchimentos de seleção e hover em apenas 2 draw calls
 * (1 InstancedMesh + 1 LineSegments), mantendo FPS alto mesmo com centenas de objetos selecionados.
 */
export default function SelectionHighlightBatcher({
  items = [],
  selectedIdsSet,
  hoveredId = null,
  targetRegistryRef,
  isTransformingRef,
  isTransforming = false,
  isModalGrab = false,
  color = "#38bdf8",
}) {
  const groupRef = useRef(null);
  const instancedMeshRef = useRef(null);
  const lineSegmentsRef = useRef(null);
  const capacityRef = useRef(0);
  const wasTransformingRef = useRef(false);

  const materials = useMemo(
    () => ({
      fill: new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.07,
        depthWrite: false,
      }),
      line: new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
        depthTest: false,
      }),
    }),
    [color]
  );

  useEffect(() => {
    return () => {
      materials.fill.dispose();
      materials.line.dispose();
    };
  }, [materials]);

  useEffect(() => {
    const group = groupRef.current;
    return () => {
      if (instancedMeshRef.current) {
        group?.remove(instancedMeshRef.current);
        instancedMeshRef.current.dispose();
        instancedMeshRef.current = null;
      }
      if (lineSegmentsRef.current) {
        group?.remove(lineSegmentsRef.current);
        lineSegmentsRef.current.geometry?.dispose();
        lineSegmentsRef.current = null;
      }
    };
  }, []);

  const highlightedItems = useMemo(() => {
    if ((!selectedIdsSet || selectedIdsSet.size === 0) && !hoveredId) return [];
    const list = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || it.hidden || it.props?.markingMode) continue;
      if (selectedIdsSet?.has(it.id) || it.id === hoveredId) {
        list.push(it);
      }
    }
    return list;
  }, [items, selectedIdsSet, hoveredId]);

  const highlightedItemsRef = useRef(highlightedItems);
  useLayoutEffect(() => {
    highlightedItemsRef.current = highlightedItems;
  }, [highlightedItems]);

  const ensureCapacity = (needed) => {
    const group = groupRef.current;
    if (!group || needed <= capacityRef.current) return;

    const cap = nextCapacity(needed);
    capacityRef.current = cap;

    if (instancedMeshRef.current) {
      group.remove(instancedMeshRef.current);
      instancedMeshRef.current.dispose();
    }
    const mesh = new THREE.InstancedMesh(UNIT_BOX_GEO, materials.fill, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.raycast = NOOP_RAYCAST;
    mesh.name = "__helper_selection_fill_batch";
    mesh.userData = { isHelper: true };
    group.add(mesh);
    instancedMeshRef.current = mesh;

    if (lineSegmentsRef.current) {
      group.remove(lineSegmentsRef.current);
      lineSegmentsRef.current.geometry?.dispose();
    }
    const lineGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(new Float32Array(cap * 24 * 3), 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    lineGeo.setAttribute("position", posAttr);
    const lines = new THREE.LineSegments(lineGeo, materials.line);
    lines.frustumCulled = false;
    lines.raycast = NOOP_RAYCAST;
    lines.name = "__helper_selection_lines_batch";
    lines.userData = { isHelper: true };
    group.add(lines);
    lineSegmentsRef.current = lines;
  };

  const updateHighlights = (useLiveNodeTransforms) => {
    const list = highlightedItemsRef.current;
    if (!list || list.length === 0) {
      if (instancedMeshRef.current) {
        instancedMeshRef.current.count = 0;
        instancedMeshRef.current.visible = false;
      }
      if (lineSegmentsRef.current) {
        lineSegmentsRef.current.visible = false;
        lineSegmentsRef.current.geometry.setDrawRange(0, 0);
      }
      return;
    }

    ensureCapacity(list.length);
    const mesh = instancedMeshRef.current;
    const lines = lineSegmentsRef.current;
    if (!mesh || !lines) return;

    const posAttr = lines.geometry.getAttribute("position");
    const posArr = posAttr.array;
    const registry = targetRegistryRef?.current;

    let count = 0;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const node = registry?.[it.id];
      computeItemLocalBox(it, node, _localBox);
      if (_localBox.isEmpty()) continue;

      _localBox.getSize(_size);
      _localBox.getCenter(_center);

      if (useLiveNodeTransforms && node) {
        _itemMat.compose(node.position, node.quaternion, node.scale);
      } else {
        const p = it.position || [0, 0, 0];
        const r = it.rotation || [0, 0, 0];
        const s = it.scale || [1, 1, 1];
        _itemPos.set(p[0] || 0, p[1] || 0, p[2] || 0);
        _itemEuler.set(r[0] || 0, r[1] || 0, r[2] || 0, "XYZ");
        _itemQuat.setFromEuler(_itemEuler);
        _itemScl.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
        _itemMat.compose(_itemPos, _itemQuat, _itemScl);
      }

      const sx = Math.max(0.04, _size.x + 0.006);
      const sy = Math.max(0.02, _size.y + 0.016);
      const sz = Math.max(0.04, _size.z + 0.016);

      _boxScl.set(sx, sy, sz);
      _boxMat.compose(_center, _boxQuat, _boxScl);
      _worldMat.multiplyMatrices(_itemMat, _boxMat);

      mesh.setMatrixAt(count, _worldMat);

      const m = _worldMat.elements;
      const m0 = m[0], m1 = m[1], m2 = m[2];
      const m4 = m[4], m5 = m[5], m6 = m[6];
      const m8 = m[8], m9 = m[9], m10 = m[10];
      const m12 = m[12], m13 = m[13], m14 = m[14];

      for (let c = 0; c < 8; c++) {
        const ci = c * 3;
        const ux = UNIT_CORNERS[ci];
        const uy = UNIT_CORNERS[ci + 1];
        const uz = UNIT_CORNERS[ci + 2];
        _cornersBuf[ci] = m0 * ux + m4 * uy + m8 * uz + m12;
        _cornersBuf[ci + 1] = m1 * ux + m5 * uy + m9 * uz + m13;
        _cornersBuf[ci + 2] = m2 * ux + m6 * uy + m10 * uz + m14;
      }

      let outIdx = count * 72;
      for (let e = 0; e < 24; e++) {
        const src = EDGE_INDICES[e] * 3;
        posArr[outIdx++] = _cornersBuf[src];
        posArr[outIdx++] = _cornersBuf[src + 1];
        posArr[outIdx++] = _cornersBuf[src + 2];
      }

      count++;
    }

    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;

    lines.visible = count > 0;
    lines.geometry.setDrawRange(0, count * 24);
    posAttr.needsUpdate = true;
  };

  useLayoutEffect(() => {
    highlightedItemsRef.current = highlightedItems;
    updateHighlights(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightedItems, materials]);

  useFrame(() => {
    const isTransformingNow = Boolean(
      isTransformingRef?.current || isTransforming || isModalGrab
    );
    if (!isTransformingNow && !wasTransformingRef.current) return;
    wasTransformingRef.current = isTransformingNow;
    updateHighlights(true);
  });

  return (
    <group
      ref={groupRef}
      name="__selection_highlight_batcher"
      userData={{ isHelper: true }}
      raycast={NOOP_RAYCAST}
    />
  );
}
