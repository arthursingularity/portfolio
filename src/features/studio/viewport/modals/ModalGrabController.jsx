"use client";

import { useCallback, useEffect, useRef } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { isItemMovementLocked } from "@/domain/warehouse/modelCapabilities";
import { getLastPointerPos } from "@/services/input/pointerTracker";
import { getSelectionWorldCenter } from "@/three/transformMath";

function getAxisVector(axis, space = "global", primaryNode = null) {
  if (!axis) return null;

  if (space === "local" && primaryNode) {
    primaryNode.updateMatrixWorld(true);
    const mat = primaryNode.matrixWorld;
    if (axis === "x") return new THREE.Vector3().setFromMatrixColumn(mat, 0).normalize();
    if (axis === "y") return new THREE.Vector3().setFromMatrixColumn(mat, 2).normalize();
    if (axis === "z") return new THREE.Vector3().setFromMatrixColumn(mat, 1).normalize();
  }

  if (axis === "x") return new THREE.Vector3(1, 0, 0);
  if (axis === "y") return new THREE.Vector3(0, 0, 1);
  if (axis === "z") return new THREE.Vector3(0, 1, 0);
  return null;
}

/**
 * ModalGrabController (Mover G + X/Y/Z estilo Blender com PointerLock wrap).
 */
export default function ModalGrabController({
  selectedItem,
  selectedItems = [],
  allItems = [],
  onUpdateTransform,
  onUpdateTransforms,
  targetRegistryRef,
  isGrabActive = false,
  axisLock = null,
  setAxisLock = () => {},
  snapToGrid = false,
  gridSnapSize = 0.025,
  onSetOrbitEnabled,
  onMarkTransformFinished,
  onTransformStart,
  onFinishGrab = () => {},
  onGrabInfoChange = () => {},
}) {
  const { camera, gl } = useThree();

  const stateRef = useRef({
    isGrabbing: false,
    axisLock: null,
    axisSpace: "none",
    pivot3D: new THREE.Vector3(),
    centerScreen: { x: 0, y: 0 },
    initialData: {},
    currentDelta: new THREE.Vector3(0, 0, 0),
    virtualMouse: { x: 0, y: 0 },
    initialVirtualMouse: { x: 0, y: 0 },
    lastClientPos: null,
    activeTargets: [],
  });

  const callbacksRef = useRef({
    onUpdateTransform,
    onUpdateTransforms,
    setAxisLock,
    onTransformStart,
    onFinishGrab,
    onGrabInfoChange,
    onSetOrbitEnabled,
    onMarkTransformFinished,
  });

  useEffect(() => {
    callbacksRef.current = {
      onUpdateTransform,
      onUpdateTransforms,
      setAxisLock,
      onTransformStart,
      onFinishGrab,
      onGrabInfoChange,
      onSetOrbitEnabled,
      onMarkTransformFinished,
    };
  }, [
    onUpdateTransform,
    onUpdateTransforms,
    setAxisLock,
    onTransformStart,
    onFinishGrab,
    onGrabInfoChange,
    onSetOrbitEnabled,
    onMarkTransformFinished,
  ]);

  useEffect(() => {
    if (stateRef.current.isGrabbing && axisLock !== undefined) {
      stateRef.current.axisLock = axisLock;
      stateRef.current.axisSpace = axisLock ? "global" : "none";
    }
  }, [axisLock]);

  useEffect(() => {
    const rawTargets = (
      selectedItems && selectedItems.length > 0
        ? selectedItems
        : selectedItem
          ? [selectedItem]
          : []
    ).filter((it) => !isItemMovementLocked(it));

    if (!isGrabActive || !axisLock || rawTargets.length === 0) {
      if (stateRef.current.isGrabbing) {
        stateRef.current.isGrabbing = false;
        stateRef.current.axisLock = null;
        stateRef.current.axisSpace = "none";
        callbacksRef.current.onSetOrbitEnabled?.(true);
        document.body.style.cursor = "default";
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        callbacksRef.current.onGrabInfoChange?.(null);
      }
      return;
    }

    if (stateRef.current.isGrabbing) return;

    const groupIds = new Set();
    const rackIds = new Set();
    rawTargets.forEach((it) => {
      const gid = it.groupId || it.props?.groupId;
      if (gid) groupIds.add(gid);
      if (it.type === "rack") rackIds.add(it.id);
    });

    let effectiveTargets = rawTargets;
    if (allItems && allItems.length > 0) {
      const others = allItems.filter((it) => {
        if (rawTargets.some((r) => r.id === it.id)) return false;
        const rid = it.rackId || it.props?.rackId;
        if (rid && rackIds.has(rid)) return true;
        if (isItemMovementLocked(it)) return false;
        const gid = it.groupId || it.props?.groupId;
        if (gid && groupIds.has(gid)) return true;
        if (it.type === "drawer_g") {
          return rawTargets.some((r) => {
            if (r.type !== "drawer_g") return false;
            const dx = Math.abs((it.position?.[0] ?? 0) - (r.position?.[0] ?? 0));
            const dz = Math.abs((it.position?.[2] ?? 0) - (r.position?.[2] ?? 0));
            return dx < 0.05 && dz < 0.05;
          });
        }
        return false;
      });
      effectiveTargets = [...rawTargets, ...others];
    }

    const pivot = getSelectionWorldCenter(effectiveTargets, targetRegistryRef?.current);

    const initMap = {};
    effectiveTargets.forEach((it) => {
      const node = targetRegistryRef?.current?.[it.id];
      const curPos = node
        ? new THREE.Vector3(node.position.x, node.position.y, node.position.z)
        : new THREE.Vector3(it.position[0], it.position[1], it.position[2]);
      initMap[it.id] = curPos.clone();
    });

    stateRef.current.pivot3D = pivot;
    stateRef.current.initialData = initMap;
    stateRef.current.activeTargets = effectiveTargets;
    stateRef.current.isGrabbing = true;
    stateRef.current.axisLock = axisLock || null;
    stateRef.current.axisSpace = axisLock ? "global" : "none";
    stateRef.current.currentDelta = new THREE.Vector3(0, 0, 0);

    camera.updateMatrixWorld();
    const proj = pivot.clone().project(camera);
    const rect = gl.domElement.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const centerScreenX = ((proj.x + 1) / 2) * w;
    const centerScreenY = ((-proj.y + 1) / 2) * h;
    stateRef.current.centerScreen = { x: centerScreenX, y: centerScreenY };

    const pointer = getLastPointerPos();
    let initialCanvasMouseX = centerScreenX;
    let initialCanvasMouseY = centerScreenY;

    if (pointer.clientX !== null && pointer.clientY !== null) {
      initialCanvasMouseX = pointer.clientX - rect.left;
      initialCanvasMouseY = pointer.clientY - rect.top;
    }

    stateRef.current.virtualMouse = { x: initialCanvasMouseX, y: initialCanvasMouseY };
    stateRef.current.initialVirtualMouse = {
      x: initialCanvasMouseX,
      y: initialCanvasMouseY,
    };
    stateRef.current.lastClientPos = {
      x: pointer.clientX ?? rect.left + initialCanvasMouseX,
      y: pointer.clientY ?? rect.top + initialCanvasMouseY,
    };

    callbacksRef.current.onSetOrbitEnabled?.(false);
    document.body.style.cursor = "move";

    try {
      if (gl.domElement && !document.pointerLockElement) {
        const p = gl.domElement.requestPointerLock?.();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
    } catch {
      // ignore pointer lock rejection
    }

    const primaryTarget = effectiveTargets[0];
    const targetNode = primaryTarget ? targetRegistryRef?.current?.[primaryTarget.id] : null;
    const axisVec = getAxisVector(axisLock, "global", targetNode);

    callbacksRef.current.onTransformStart?.(rawTargets[0]?.id);

    const wrappedX = ((initialCanvasMouseX % w) + w) % w;
    const wrappedY = ((initialCanvasMouseY % h) + h) % h;

    callbacksRef.current.onGrabInfoChange?.({
      axisLock: axisLock || null,
      axisSpace: axisLock ? "global" : "none",
      axisVector: axisVec,
      deltaVector: new THREE.Vector3(0, 0, 0),
      deltaAmount: 0,
      mousePos: { x: wrappedX, y: wrappedY },
      centerPos: { x: centerScreenX, y: centerScreenY },
      pivot3D: pivot,
    });
  }, [
    isGrabActive,
    selectedItem,
    selectedItems,
    allItems,
    axisLock,
    camera,
    gl,
    targetRegistryRef,
  ]);

  const confirmGrab = useCallback(() => {
    const s = stateRef.current;
    if (!s.isGrabbing) return;

    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }

    const updates = s.activeTargets
      .filter((it) => !isItemMovementLocked(it))
      .map((it) => {
        const node = targetRegistryRef?.current?.[it.id];
        const newPos = node
          ? [
              Math.round(node.position.x * 1000) / 1000,
              Math.round(node.position.y * 1000) / 1000,
              Math.round(node.position.z * 1000) / 1000,
            ]
          : it.position;
        return { id: it.id, position: newPos };
      });

    if (updates.length > 1 && callbacksRef.current.onUpdateTransforms) {
      callbacksRef.current.onUpdateTransforms(updates);
    } else if (updates.length === 1 && callbacksRef.current.onUpdateTransform) {
      callbacksRef.current.onUpdateTransform(updates[0].id, {
        position: updates[0].position,
      });
    }

    callbacksRef.current.onMarkTransformFinished?.();
    callbacksRef.current.onSetOrbitEnabled?.(true);
    document.body.style.cursor = "default";
    const finishedId = s.activeTargets[0]?.id;
    s.isGrabbing = false;
    s.axisLock = null;
    s.axisSpace = "none";
    callbacksRef.current.onGrabInfoChange?.(null);
    callbacksRef.current.setAxisLock?.(null);
    callbacksRef.current.onFinishGrab?.(finishedId);
  }, [targetRegistryRef]);

  const cancelGrab = useCallback(() => {
    const s = stateRef.current;
    if (!s.isGrabbing) return;

    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }

    callbacksRef.current.onMarkTransformFinished?.();

    s.activeTargets.forEach((it) => {
      const node = targetRegistryRef?.current?.[it.id];
      const init = s.initialData[it.id];
      if (node && init) {
        node.position.copy(init);
        node.updateMatrixWorld(true);
      }
    });

    callbacksRef.current.onSetOrbitEnabled?.(true);
    document.body.style.cursor = "default";
    const finishedId = s.activeTargets[0]?.id;
    s.isGrabbing = false;
    s.axisLock = null;
    s.axisSpace = "none";
    callbacksRef.current.onGrabInfoChange?.(null);
    callbacksRef.current.setAxisLock?.(null);
    callbacksRef.current.onFinishGrab?.(finishedId);
  }, [targetRegistryRef]);

  const cycleAxisLock = useCallback(
    (axisKey) => {
      const s = stateRef.current;
      if (!s.isGrabbing) return;

      let nextAxis = axisKey;
      let nextSpace = "global";

      if (s.axisLock !== axisKey) {
        nextAxis = axisKey;
        nextSpace = "global";
      } else if (s.axisSpace === "global") {
        nextAxis = axisKey;
        nextSpace = "local";
      } else if (s.axisSpace === "local") {
        confirmGrab();
        return;
      }

      s.axisLock = nextAxis;
      s.axisSpace = nextSpace;

      s.initialVirtualMouse = { ...s.virtualMouse };
      s.activeTargets.forEach((it) => {
        const node = targetRegistryRef?.current?.[it.id];
        if (node) {
          s.initialData[it.id] = new THREE.Vector3(
            node.position.x,
            node.position.y,
            node.position.z
          );
        }
      });
      s.currentDelta = new THREE.Vector3(0, 0, 0);

      const primaryTarget = s.activeTargets[0];
      const targetNode = primaryTarget ? targetRegistryRef?.current?.[primaryTarget.id] : null;
      const axisVec = getAxisVector(nextAxis, nextSpace, targetNode);

      const rect = gl.domElement.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      const wrappedX = ((s.virtualMouse.x % w) + w) % w;
      const wrappedY = ((s.virtualMouse.y % h) + h) % h;

      callbacksRef.current.setAxisLock?.(nextAxis);
      callbacksRef.current.onGrabInfoChange?.({
        axisLock: nextAxis,
        axisSpace: nextSpace,
        axisVector: axisVec,
        deltaVector: s.currentDelta,
        deltaAmount: 0,
        mousePos: { x: wrappedX, y: wrappedY },
        centerPos: s.centerScreen,
        pivot3D: s.pivot3D,
      });
    },
    [confirmGrab, gl, targetRegistryRef]
  );

  useEffect(() => {
    const handlePointerMove = (e) => {
      const s = stateRef.current;
      if (!s.isGrabbing) return;

      const rect = gl.domElement.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);

      camera.updateMatrixWorld();
      const proj = s.pivot3D.clone().project(camera);
      s.centerScreen = {
        x: ((proj.x + 1) / 2) * w,
        y: ((-proj.y + 1) / 2) * h,
      };

      let dx = 0;
      let dy = 0;
      const isLocked = Boolean(document.pointerLockElement);
      if (isLocked && typeof e.movementX === "number") {
        dx = e.movementX;
        dy = e.movementY;
      } else if (s.lastClientPos) {
        dx = e.clientX - s.lastClientPos.x;
        dy = e.clientY - s.lastClientPos.y;
      } else {
        s.virtualMouse.x = e.clientX - rect.left;
        s.virtualMouse.y = e.clientY - rect.top;
        s.initialVirtualMouse = { x: s.virtualMouse.x, y: s.virtualMouse.y };
      }
      s.lastClientPos = { x: e.clientX, y: e.clientY };

      s.virtualMouse.x += dx;
      s.virtualMouse.y += dy;

      const wrappedX = ((s.virtualMouse.x % w) + w) % w;
      const wrappedY = ((s.virtualMouse.y % h) + h) % h;

      const primaryTarget = s.activeTargets[0];
      const targetNode = primaryTarget ? targetRegistryRef?.current?.[primaryTarget.id] : null;
      const axisVec = getAxisVector(s.axisLock, s.axisSpace, targetNode);

      if (!axisVec) return;

      const p0 = s.pivot3D.clone().project(camera);
      const p1 = s.pivot3D.clone().add(axisVec).project(camera);
      const screenDir = new THREE.Vector2(
        (p1.x - p0.x) * w * 0.5,
        -(p1.y - p0.y) * h * 0.5
      );
      const len = screenDir.length();

      const mouseDeltaX = s.virtualMouse.x - s.initialVirtualMouse.x;
      const mouseDeltaY = s.virtualMouse.y - s.initialVirtualMouse.y;

      let deltaS =
        len > 0.001
          ? (mouseDeltaX * screenDir.x + mouseDeltaY * screenDir.y) / (len * len)
          : -mouseDeltaY * 0.01;

      if (e.shiftKey) deltaS *= 0.15;

      if (snapToGrid) {
        const snap = gridSnapSize || 0.025;
        deltaS = Math.round(deltaS / snap) * snap;
      }

      deltaS = Math.round(deltaS * 1000) / 1000;
      const deltaVector = axisVec.clone().multiplyScalar(deltaS);
      s.currentDelta = deltaVector;

      s.activeTargets.forEach((it) => {
        const node = targetRegistryRef?.current?.[it.id];
        const init = s.initialData[it.id];
        if (node && init) {
          node.position.set(
            init.x + deltaVector.x,
            init.y + deltaVector.y,
            init.z + deltaVector.z
          );
          node.updateMatrixWorld(true);
        }
      });

      callbacksRef.current.onGrabInfoChange?.({
        axisLock: s.axisLock,
        axisSpace: s.axisSpace,
        axisVector: axisVec,
        deltaVector,
        deltaAmount: deltaS,
        mousePos: { x: wrappedX, y: wrappedY },
        centerPos: s.centerScreen,
        pivot3D: s.pivot3D,
      });
    };

    const handlePointerDown = (e) => {
      if (!stateRef.current.isGrabbing) return;
      if (e.button === 0) {
        e.preventDefault();
        e.stopPropagation();
        callbacksRef.current.onMarkTransformFinished?.();
        confirmGrab();
      } else if (e.button === 2) {
        e.preventDefault();
        e.stopPropagation();
        callbacksRef.current.onMarkTransformFinished?.();
        cancelGrab();
      }
    };

    const handleKeyDown = (e) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }
      if (!stateRef.current.isGrabbing) return;

      if (e.key === "x" || e.key === "X") {
        e.preventDefault();
        e.stopPropagation();
        cycleAxisLock("x");
      } else if (e.key === "y" || e.key === "Y") {
        e.preventDefault();
        e.stopPropagation();
        cycleAxisLock("y");
      } else if (e.key === "z" || e.key === "Z") {
        e.preventDefault();
        e.stopPropagation();
        cycleAxisLock("z");
      } else if (
        e.key === "Enter" ||
        e.key === " " ||
        e.key === "g" ||
        e.key === "G"
      ) {
        e.preventDefault();
        e.stopPropagation();
        callbacksRef.current.onMarkTransformFinished?.();
        confirmGrab();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        callbacksRef.current.onMarkTransformFinished?.();
        cancelGrab();
      }
    };

    const handleContextMenu = (e) => {
      if (stateRef.current.isGrabbing) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("contextmenu", handleContextMenu, true);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("contextmenu", handleContextMenu, true);
    };
  }, [
    camera,
    gl,
    snapToGrid,
    gridSnapSize,
    targetRegistryRef,
    confirmGrab,
    cancelGrab,
    cycleAxisLock,
  ]);

  return null;
}
