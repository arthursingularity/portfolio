"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { computeItemLocalBox } from "@/three/modelBounds";

const _rectBox = new THREE.Box3();
const _rectMat = new THREE.Matrix4();
const _projScreenMat = new THREE.Matrix4();
const _rectPos = new THREE.Vector3();
const _rectEuler = new THREE.Euler();
const _rectQuat = new THREE.Quaternion();
const _rectScl = new THREE.Vector3(1, 1, 1);
const _rectPt = new THREE.Vector3();

function arraysEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function getItemsInRect(rect, camera, size, items, targetRegistryRef) {
  if (!camera || !size || !rect || !items) return [];
  const minX = rect.left;
  const maxX = rect.left + rect.width;
  const minY = rect.top;
  const maxY = rect.top + rect.height;
  const halfW = size.width * 0.5;
  const halfH = size.height * 0.5;

  camera.updateMatrixWorld();
  _projScreenMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

  const registry = targetRegistryRef?.current;
  const matchedIds = [];

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    if (!item || item.hidden || item.type === "floor") continue;

    const node = registry?.[item.id];
    computeItemLocalBox(item, node, _rectBox);

    if (!_rectBox.isEmpty()) {
      if (node) {
        _rectMat.compose(node.position, node.quaternion, node.scale);
      } else {
        const p = item.position || [0, 0, 0];
        const r = item.rotation || [0, 0, 0];
        const s = item.scale || [1, 1, 1];
        _rectPos.set(p[0] || 0, p[1] || 0, p[2] || 0);
        _rectEuler.set(r[0] || 0, r[1] || 0, r[2] || 0, "XYZ");
        _rectQuat.setFromEuler(_rectEuler);
        _rectScl.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
        _rectMat.compose(_rectPos, _rectQuat, _rectScl);
      }
      _rectBox.applyMatrix4(_rectMat);
    } else {
      const px = item.position?.[0] || 0;
      const py = item.position?.[1] || 0;
      const pz = item.position?.[2] || 0;
      _rectBox.min.set(px - 0.35, py, pz - 0.35);
      _rectBox.max.set(px + 0.35, py + 0.8, pz + 0.35);
    }

    const bMin = _rectBox.min;
    const bMax = _rectBox.max;

    let minScreenX = Infinity;
    let maxScreenX = -Infinity;
    let minScreenY = Infinity;
    let maxScreenY = -Infinity;
    let anyInFront = false;

    for (let ix = 0; ix < 2; ix++) {
      const wx = ix === 0 ? bMin.x : bMax.x;
      for (let iy = 0; iy < 2; iy++) {
        const wy = iy === 0 ? bMin.y : bMax.y;
        for (let iz = 0; iz < 2; iz++) {
          const wz = iz === 0 ? bMin.z : bMax.z;
          _rectPt.set(wx, wy, wz).applyMatrix4(_projScreenMat);
          if (_rectPt.z < 1) anyInFront = true;
          const sx = (_rectPt.x + 1) * halfW;
          const sy = (-_rectPt.y + 1) * halfH;
          if (sx < minScreenX) minScreenX = sx;
          if (sx > maxScreenX) maxScreenX = sx;
          if (sy < minScreenY) minScreenY = sy;
          if (sy > maxScreenY) maxScreenY = sy;
        }
      }
    }

    _rectPt
      .set((bMin.x + bMax.x) * 0.5, (bMin.y + bMax.y) * 0.5, (bMin.z + bMax.z) * 0.5)
      .applyMatrix4(_projScreenMat);
    if (_rectPt.z < 1) anyInFront = true;
    const csx = (_rectPt.x + 1) * halfW;
    const csy = (-_rectPt.y + 1) * halfH;
    if (csx < minScreenX) minScreenX = csx;
    if (csx > maxScreenX) maxScreenX = csx;
    if (csy < minScreenY) minScreenY = csy;
    if (csy > maxScreenY) maxScreenY = csy;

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
  const rafIdRef = useRef(null);
  const latestBoxRectRef = useRef(null);
  const lastAppliedIdsRef = useRef(null);
  const [selectionRect, setSelectionRect] = useState(null);

  const applySelectionFromRect = useCallback(
    (boxRect, dragState) => {
      if (!boxRect || !dragState) return;
      if (!projectorRef.current?.camera || !projectorRef.current?.size) return;

      const matched = getItemsInRect(
        boxRect,
        projectorRef.current.camera,
        projectorRef.current.size,
        items,
        targetRegistryRef
      );

      const nextIds = dragState.shiftKey
        ? Array.from(new Set([...dragState.initialSelectedIds, ...matched]))
        : matched;

      if (arraysEqual(lastAppliedIdsRef.current, nextIds)) return;
      lastAppliedIdsRef.current = nextIds;

      if (setSelectedIds) {
        setSelectedIds(nextIds);
      } else if (onSelect && nextIds.length === 1) {
        onSelect(nextIds[0]);
      }
    },
    [projectorRef, items, targetRegistryRef, setSelectedIds, onSelect]
  );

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
      lastAppliedIdsRef.current = activeSelectedIds || [];
      latestBoxRectRef.current = null;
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
      latestBoxRectRef.current = boxRect;
      setSelectionRect(boxRect);

      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(() => {
          rafIdRef.current = null;
          if (dragStateRef.current && latestBoxRectRef.current) {
            applySelectionFromRect(latestBoxRectRef.current, dragStateRef.current);
          }
        });
      }
    },
    [containerRef, justFinishedBoxDragRef, applySelectionFromRect]
  );

  const handlePointerUp = useCallback(() => {
    if (!dragStateRef.current) return;

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    const dragState = dragStateRef.current;
    const wasDragging = dragState.isDragging;
    const finalRect = latestBoxRectRef.current;

    if (wasDragging && finalRect) {
      applySelectionFromRect(finalRect, dragState);
    }

    dragStateRef.current = null;
    latestBoxRectRef.current = null;
    lastAppliedIdsRef.current = null;
    setSelectionRect(null);

    if (wasDragging) {
      setTimeout(() => {
        justFinishedBoxDragRef.current = false;
      }, 100);
    } else {
      justFinishedBoxDragRef.current = false;
    }
  }, [applySelectionFromRect, justFinishedBoxDragRef]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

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
