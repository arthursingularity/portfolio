"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { computeItemLocalBox } from "@/three/modelBounds";

const _rectBox = new THREE.Box3();
const _rectMat = new THREE.Matrix4();
const _rectPos = new THREE.Vector3();
const _rectEuler = new THREE.Euler();
const _rectQuat = new THREE.Quaternion();
const _rectScl = new THREE.Vector3(1, 1, 1);
const _rectPt = new THREE.Vector3();

function getItemsInRect(rect, camera, size, items, targetRegistryRef) {
  if (!camera || !size || !rect || !items) return [];
  const minX = rect.left;
  const maxX = rect.left + rect.width;
  const minY = rect.top;
  const maxY = rect.top + rect.height;

  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();

  const matchedIds = [];

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    if (item.hidden || item.type === "floor") continue;

    const node = targetRegistryRef?.current?.[item.id];
    computeItemLocalBox(item, node, _rectBox);

    if (!_rectBox.isEmpty()) {
      if (node) {
        node.updateMatrixWorld(true);
        _rectBox.applyMatrix4(node.matrixWorld);
      } else {
        const p = item.position || [0, 0, 0];
        const r = item.rotation || [0, 0, 0];
        const s = item.scale || [1, 1, 1];
        _rectPos.set(p[0] || 0, p[1] || 0, p[2] || 0);
        _rectEuler.set(r[0] || 0, r[1] || 0, r[2] || 0, "XYZ");
        _rectQuat.setFromEuler(_rectEuler);
        _rectScl.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
        _rectMat.compose(_rectPos, _rectQuat, _rectScl);
        _rectBox.applyMatrix4(_rectMat);
      }
    } else {
      const px = item.position[0];
      const py = item.position[1];
      const pz = item.position[2];
      _rectBox.min.set(px - 0.35, py, pz - 0.35);
      _rectBox.max.set(px + 0.35, py + 0.8, pz + 0.35);
    }

    const bMin = _rectBox.min;
    const bMax = _rectBox.max;
    const cx = (bMin.x + bMax.x) * 0.5;
    const cy = (bMin.y + bMax.y) * 0.5;
    const cz = (bMin.z + bMax.z) * 0.5;

    const ptCoords = [
      bMin.x, bMin.y, bMin.z,
      bMin.x, bMin.y, bMax.z,
      bMin.x, bMax.y, bMin.z,
      bMin.x, bMax.y, bMax.z,
      bMax.x, bMin.y, bMin.z,
      bMax.x, bMin.y, bMax.z,
      bMax.x, bMax.y, bMin.z,
      bMax.x, bMax.y, bMax.z,
      cx, cy, cz,
    ];

    let minScreenX = Infinity;
    let maxScreenX = -Infinity;
    let minScreenY = Infinity;
    let maxScreenY = -Infinity;
    let anyInFront = false;

    for (let c = 0; c < ptCoords.length; c += 3) {
      _rectPt.set(ptCoords[c], ptCoords[c + 1], ptCoords[c + 2]).project(camera);
      if (_rectPt.z < 1) anyInFront = true;
      const sx = ((_rectPt.x + 1) * size.width) / 2;
      const sy = ((-_rectPt.y + 1) * size.height) / 2;

      if (sx < minScreenX) minScreenX = sx;
      if (sx > maxScreenX) maxScreenX = sx;
      if (sy < minScreenY) minScreenY = sy;
      if (sy > maxScreenY) maxScreenY = sy;
    }

    if (
      anyInFront &&
      minX <= maxScreenX &&
      maxX >= minScreenX &&
      minY <= maxScreenY &&
      maxY >= minScreenY
    ) {
      matchedIds.push(item.id);
    }
  }

  return matchedIds;
}

/**
 * Gerencia seleção em caixa 2D (Marquee Box Selection) quando transformMode === "select".
 */
export function useMarqueeSelection({
  containerRef,
  projectorRef,
  targetRegistryRef,
  justFinishedBoxDragRef,
  items,
  activeSelectedIds,
  transformMode,
  isFloorMarkingActive,
  setSelectedIds,
  onSelect,
}) {
  const dragStateRef = useRef(null);
  const [selectionRect, setSelectionRect] = useState(null);

  const handlePointerDown = useCallback(
    (e) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        document.activeElement.blur();
      }
      if (e.button !== 0) return;
      if (transformMode !== "select" || isFloorMarkingActive) return;
      if (!containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      dragStateRef.current = {
        startX: e.clientX - rect.left,
        startY: e.clientY - rect.top,
        isDragging: false,
        shiftKey: e.shiftKey || e.ctrlKey || e.metaKey,
        initialSelectedIds: activeSelectedIds || [],
      };
    },
    [containerRef, transformMode, isFloorMarkingActive, activeSelectedIds]
  );

  const handlePointerMove = useCallback(
    (e) => {
      if (!dragStateRef.current || !containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      const curX = e.clientX - rect.left;
      const curY = e.clientY - rect.top;

      const dx = curX - dragStateRef.current.startX;
      const dy = curY - dragStateRef.current.startY;
      if (Math.hypot(dx, dy) < 4) return;

      dragStateRef.current.isDragging = true;
      justFinishedBoxDragRef.current = true;

      const boxRect = {
        left: Math.min(dragStateRef.current.startX, curX),
        top: Math.min(dragStateRef.current.startY, curY),
        width: Math.abs(dx),
        height: Math.abs(dy),
      };
      setSelectionRect(boxRect);

      if (projectorRef.current?.camera && projectorRef.current?.size) {
        const matched = getItemsInRect(
          boxRect,
          projectorRef.current.camera,
          projectorRef.current.size,
          items,
          targetRegistryRef
        );

        const nextIds = dragStateRef.current.shiftKey
          ? Array.from(
              new Set([...dragStateRef.current.initialSelectedIds, ...matched])
            )
          : matched;

        if (setSelectedIds) {
          setSelectedIds(nextIds);
        } else if (onSelect && nextIds.length === 1) {
          onSelect(nextIds[0]);
        }
      }
    },
    [
      containerRef,
      projectorRef,
      targetRegistryRef,
      justFinishedBoxDragRef,
      items,
      setSelectedIds,
      onSelect,
    ]
  );

  const handlePointerUp = useCallback(() => {
    if (!dragStateRef.current) return;

    const wasDragging = dragStateRef.current.isDragging;
    const shiftKey = dragStateRef.current.shiftKey;
    const initialIds = dragStateRef.current.initialSelectedIds;

    if (
      wasDragging &&
      selectionRect &&
      projectorRef.current?.camera &&
      projectorRef.current?.size
    ) {
      const matched = getItemsInRect(
        selectionRect,
        projectorRef.current.camera,
        projectorRef.current.size,
        items,
        targetRegistryRef
      );

      const nextIds = shiftKey
        ? Array.from(new Set([...initialIds, ...matched]))
        : matched;

      if (setSelectedIds) {
        setSelectedIds(nextIds);
      } else if (onSelect) {
        onSelect(nextIds[nextIds.length - 1] || null);
      }
    }

    dragStateRef.current = null;
    setSelectionRect(null);

    if (wasDragging) {
      setTimeout(() => {
        justFinishedBoxDragRef.current = false;
      }, 100);
    } else {
      justFinishedBoxDragRef.current = false;
    }
  }, [
    selectionRect,
    projectorRef,
    items,
    targetRegistryRef,
    setSelectedIds,
    onSelect,
    justFinishedBoxDragRef,
  ]);

  useEffect(() => {
    const onWindowPointerUp = () => {
      if (dragStateRef.current) handlePointerUp();
    };
    window.addEventListener("pointerup", onWindowPointerUp);
    return () => window.removeEventListener("pointerup", onWindowPointerUp);
  }, [handlePointerUp]);

  return {
    selectionRect,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
  };
}
