"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { TransformControls } from "@react-three/drei";
import { isItemMovementLocked } from "@/domain/warehouse/modelCapabilities";
import { getSelectionWorldCenter } from "@/three/transformMath";

/**
 * SelectionTransformGizmo - Manipulador 3D centralizado para seleção única e múltipla.
 */
export default function SelectionTransformGizmo({
  selectedItems = [],
  selectedId = null,
  allItems = [],
  targetRegistryRef,
  transformMode = "translate",
  axisLock = null,
  snapToGrid = true,
  gridSnapSize = 0.025,
  hideGizmo = false,
  isModalGrab = false,
  onSetOrbitEnabled,
  onSetTransformingFlag,
  onSetTransformFinished,
  onTransformStart,
  onTransformEnd,
  onUpdateTransform,
  onUpdateTransforms,
}) {
  const [pivotNode, setPivotNode] = useState(null);
  const pivotRef = useRef(null);
  const controlsRef = useRef(null);
  const isDraggingRef = useRef(false);

  const setPivotCallback = useCallback((node) => {
    pivotRef.current = node;
    setPivotNode(node);
  }, []);

  const activeSelectedItems = useMemo(() => {
    if (selectedItems && selectedItems.length > 0) return selectedItems;
    if (selectedId && allItems) {
      const match = allItems.find((it) => it.id === selectedId);
      return match ? [match] : [];
    }
    return [];
  }, [selectedItems, selectedId, allItems]);

  const effectiveGroupItems = useMemo(() => {
    if (!activeSelectedItems || activeSelectedItems.length === 0) return [];
    const groupIds = new Set();
    activeSelectedItems.forEach((it) => {
      const gid = it.groupId || it.props?.groupId;
      if (gid) groupIds.add(gid);
    });

    const candidates = allItems && allItems.length > 0 ? allItems : activeSelectedItems;
    const map = new Map();
    activeSelectedItems.forEach((it) => map.set(it.id, it));

    candidates.forEach((it) => {
      const gid = it.groupId || it.props?.groupId;
      if (gid && groupIds.has(gid)) {
        map.set(it.id, it);
      }
    });
    return Array.from(map.values()).filter((it) => !isItemMovementLocked(it));
  }, [activeSelectedItems, allItems]);

  const isGizmoActive =
    effectiveGroupItems.length > 0 &&
    !hideGizmo &&
    !isModalGrab &&
    transformMode !== "select" &&
    transformMode !== "size";

  // Centro inicial computado puramente dos dados de estado (sem ler refs no render)
  const initialCenter = useMemo(() => {
    if (!isGizmoActive) return new THREE.Vector3(0, 0, 0);
    return getSelectionWorldCenter(effectiveGroupItems, null);
  }, [isGizmoActive, effectiveGroupItems]);

  useEffect(() => {
    if (isGizmoActive && pivotNode && !isDraggingRef.current) {
      const center =
        effectiveGroupItems.length > 0
          ? getSelectionWorldCenter(effectiveGroupItems, targetRegistryRef?.current)
          : initialCenter;
      pivotNode.position.copy(center);
      pivotNode.rotation.set(0, 0, 0);
      if (controlsRef.current) {
        controlsRef.current.attach(pivotNode);
        controlsRef.current.updateMatrixWorld();
      }
    }
  }, [isGizmoActive, pivotNode, initialCenter, effectiveGroupItems, targetRegistryRef]);

  const fixGizmoCones = useCallback((controls) => {
    if (!controls) return false;
    const fwdMap = {};
    const bwdList = [];

    controls.traverse((child) => {
      if (child.isMesh) {
        if (child.tag === "fwd") fwdMap[child.name] = child;
        else if (child.tag === "bwd") bwdList.push(child);
      }
    });

    for (const bwdChild of bwdList) {
      const fwdChild = fwdMap[bwdChild.name];
      if (fwdChild && fwdChild.geometry) {
        bwdChild.geometry = fwdChild.geometry.clone();
      }
    }

    controls.traverse((child) => {
      if ((child.isMesh || child.isLine) && child.material && child.material.color) {
        if (child.name === "Y") {
          child.material = child.material.clone();
          child.material.color.set("#3b82f6");
        } else if (child.name === "Z") {
          child.material = child.material.clone();
          child.material.color.set("#52b536");
        }
      }
    });

    controls._conesFixed = true;
    return true;
  }, []);

  const lastCenterCheckRef = useRef({ version: -1, center: new THREE.Vector3() });

  useFrame(() => {
    if (!isGizmoActive) return;
    const controls = controlsRef.current;
    if (controls && !controls._conesFixed) {
      fixGizmoCones(controls);
    }

    if (isDraggingRef.current || !pivotRef.current || effectiveGroupItems.length === 0) {
      return;
    }

    let sumPos = 0;
    const registry = targetRegistryRef?.current;
    for (let i = 0; i < effectiveGroupItems.length; i++) {
      const node = registry?.[effectiveGroupItems[i].id];
      if (node) {
        sumPos += node.position.x + node.position.y + node.position.z + node.scale.x;
      }
    }

    if (Math.abs(sumPos - lastCenterCheckRef.current.version) > 0.0001) {
      lastCenterCheckRef.current.version = sumPos;
      const center = getSelectionWorldCenter(effectiveGroupItems, registry);
      lastCenterCheckRef.current.center.copy(center);
      pivotRef.current.position.copy(center);
      if (controlsRef.current) {
        controlsRef.current.updateMatrixWorld();
      }
    }

    if (!controlsRef.current?.dragging) {
      pivotRef.current.rotation.set(0, 0, 0);
    }
  });

  useEffect(() => {
    if (!controlsRef.current) return;
    const controls = controlsRef.current;
    controls.showX = !axisLock || axisLock === "x";
    controls.showY = !axisLock || axisLock === "z";
    controls.showZ = !axisLock || axisLock === "y";
  }, [axisLock]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    controls._conesFixed = false;
    fixGizmoCones(controls);

    const dragSession = {
      startPivotPos: new THREE.Vector3(),
      startPivotQuat: new THREE.Quaternion(),
      targets: [],
    };

    const handleDraggingChanged = (event) => {
      onSetOrbitEnabled?.(!event.value);

      if (event.value) {
        isDraggingRef.current = true;
        onSetTransformFinished?.(false);
        onSetTransformingFlag?.(true);
        onTransformStart?.(selectedId);

        if (pivotRef.current) {
          dragSession.startPivotPos.copy(pivotRef.current.position);
          dragSession.startPivotQuat.copy(pivotRef.current.quaternion);

          const baseTargets =
            effectiveGroupItems.length > 0 ? effectiveGroupItems : activeSelectedItems;
          const selectedRackIds = new Set(
            baseTargets.filter((it) => it.type === "rack").map((it) => it.id)
          );
          const rackPallets =
            selectedRackIds.size > 0 && Array.isArray(allItems)
              ? allItems.filter(
                  (it) =>
                    !baseTargets.some((b) => b.id === it.id) &&
                    selectedRackIds.has(it.rackId || it.props?.rackId)
                )
              : [];
          const targetItems = [...baseTargets, ...rackPallets];

          dragSession.targets = targetItems.map((it) => {
            const node = targetRegistryRef?.current?.[it.id];
            return {
              id: it.id,
              isAttachedRackPallet: isItemMovementLocked(it),
              node,
              startPos: node
                ? node.position.clone()
                : new THREE.Vector3(it.position[0], it.position[1], it.position[2]),
              startRot: node ? node.rotation.clone() : new THREE.Euler(...it.rotation),
              startQuat: node
                ? node.quaternion.clone()
                : new THREE.Quaternion().setFromEuler(new THREE.Euler(...it.rotation)),
            };
          });
        }
      } else {
        isDraggingRef.current = false;
        onSetTransformFinished?.(true);
        onSetTransformingFlag?.(false);

        if (dragSession.targets.length > 0) {
          const updates = dragSession.targets
            .filter((t) => !t.isAttachedRackPallet)
            .map((t) => {
              const pos = t.node ? t.node.position : t.startPos;
              const eul = t.node
                ? new THREE.Euler().setFromQuaternion(t.node.quaternion, "XYZ")
                : t.startRot;

              return {
                id: t.id,
                position: [
                  Math.round(pos.x * 10000) / 10000,
                  Math.round(pos.y * 10000) / 10000,
                  Math.round(pos.z * 10000) / 10000,
                ],
                rotation: [
                  Math.round(eul.x * 10000) / 10000,
                  Math.round(eul.y * 10000) / 10000,
                  Math.round(eul.z * 10000) / 10000,
                ],
              };
            });

          if (onUpdateTransforms && updates.length > 1) {
            onUpdateTransforms(updates);
          } else if (onUpdateTransform && updates.length === 1) {
            onUpdateTransform(updates[0].id, updates[0]);
          }

          dragSession.targets = [];
        }

        if (pivotRef.current) {
          pivotRef.current.rotation.set(0, 0, 0);
          const center = getSelectionWorldCenter(
            effectiveGroupItems,
            targetRegistryRef?.current
          );
          pivotRef.current.position.copy(center);
        }

        onTransformEnd?.(selectedId);
      }
    };

    const handleObjectChange = () => {
      if (!isDraggingRef.current || !pivotRef.current || dragSession.targets.length === 0) {
        return;
      }

      if (transformMode === "translate") {
        const delta = pivotRef.current.position.clone().sub(dragSession.startPivotPos);
        dragSession.targets.forEach((t) => {
          if (t.node) {
            t.node.position.copy(t.startPos).add(delta);
          }
        });
      } else if (transformMode === "rotate") {
        const deltaQuat = pivotRef.current.quaternion
          .clone()
          .multiply(dragSession.startPivotQuat.clone().invert());
        const pivotCenter = dragSession.startPivotPos;

        dragSession.targets.forEach((t) => {
          if (t.node) {
            const offset = t.startPos.clone().sub(pivotCenter);
            offset.applyQuaternion(deltaQuat);
            t.node.position.copy(pivotCenter).add(offset);
            t.node.quaternion.copy(deltaQuat).multiply(t.startQuat);
          }
        });
      }
    };

    controls.addEventListener("dragging-changed", handleDraggingChanged);
    controls.addEventListener("objectChange", handleObjectChange);

    return () => {
      controls.removeEventListener("dragging-changed", handleDraggingChanged);
      controls.removeEventListener("objectChange", handleObjectChange);
    };
  }, [
    pivotNode,
    activeSelectedItems,
    effectiveGroupItems,
    allItems,
    selectedId,
    transformMode,
    fixGizmoCones,
    onSetOrbitEnabled,
    onSetTransformingFlag,
    onSetTransformFinished,
    onTransformStart,
    onTransformEnd,
    onUpdateTransform,
    onUpdateTransforms,
    targetRegistryRef,
  ]);

  if (effectiveGroupItems.length === 0 || hideGizmo || isModalGrab) {
    return null;
  }

  const isFloorMarking = activeSelectedItems.some(
    (it) => it.type === "floor" && it.props?.markingMode
  );
  if (isFloorMarking) return null;

  if (transformMode === "select" || transformMode === "size") {
    return null;
  }

  return (
    <>
      <group
        key={`pivot_${selectedId || "none"}`}
        ref={setPivotCallback}
        name="__selection_gizmo_pivot"
        position={[initialCenter.x, initialCenter.y, initialCenter.z]}
      />
      {pivotNode && (
        <TransformControls
          key={`tc_${selectedId || "none"}_${transformMode}`}
          ref={controlsRef}
          object={pivotNode}
          mode={transformMode}
          translationSnap={snapToGrid ? gridSnapSize || 0.025 : null}
          rotationSnap={snapToGrid ? 0.05 : null}
          size={0.85}
          showX={!axisLock || axisLock === "x"}
          showY={!axisLock || axisLock === "z"}
          showZ={!axisLock || axisLock === "y"}
        />
      )}
    </>
  );
}
