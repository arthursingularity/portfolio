"use client";

import React, { useRef, useState, useEffect, useLayoutEffect, useCallback, useMemo } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, GizmoHelper, GizmoViewport } from "@react-three/drei";
import BlenderGrid from "./helpers/BlenderGrid";
import EditableItem from "./EditableItem";
import InstancedSceneBatcher from "./InstancedSceneBatcher";
import BlenderScaleModal from "./helpers/BlenderScaleModal";
import BlenderGrabModal from "./helpers/BlenderGrabModal";
import BlenderAxisGuide from "./helpers/BlenderAxisGuide";
import SelectionGizmo from "./helpers/SelectionGizmo";
import GroupHoverBoundingBox from "./helpers/GroupHoverBoundingBox";
import { computeItemLocalBox } from "../state/modelBounds";

const _rectBox = new THREE.Box3();
const _rectMat = new THREE.Matrix4();
const _rectPos = new THREE.Vector3();
const _rectEuler = new THREE.Euler();
const _rectQuat = new THREE.Quaternion();
const _rectScl = new THREE.Vector3(1, 1, 1);
const _rectPt = new THREE.Vector3();

/**
 * Helper component inside Canvas to keep camera, viewport size, and renderer live
 */
function CameraProjector({ onProjectorChange }) {
  const { camera, size, gl } = useThree();
  useLayoutEffect(() => {
    onProjectorChange({ camera, size, gl });
  }, [onProjectorChange, camera, size, gl]);
  return null;
}

/**
 * Calculates which 3D items fall inside or intersect the 2D screen selection box
 */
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
    // Floor is ignored during box drag to avoid selecting the entire warehouse room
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
      if (_rectPt.z < 1) {
        anyInFront = true;
      }
      const sx = ((_rectPt.x + 1) * size.width) / 2;
      const sy = ((-_rectPt.y + 1) * size.height) / 2;

      if (sx < minScreenX) minScreenX = sx;
      if (sx > maxScreenX) maxScreenX = sx;
      if (sy < minScreenY) minScreenY = sy;
      if (sy > maxScreenY) maxScreenY = sy;
    }

    if (anyInFront) {
      const overlaps =
        minX <= maxScreenX &&
        maxX >= minScreenX &&
        minY <= maxScreenY &&
        maxY >= minScreenY;

      if (overlaps) {
        matchedIds.push(item.id);
      }
    }
  }

  return matchedIds;
}

/**
 * 3D Viewport Scene Canvas with Interactive Sector Items & Blender Navigation
 */
export default function SceneCanvas({
  cellSize = 1,
  sectionSize = 5,
  gridVisible = true,
  items = [],
  selectedId = null,
  selectedIds = [],
  setSelectedIds,
  selectedItems = [],
  onSelect = () => { },
  onUpdateTransform = () => { },
  onUpdateTransforms = () => { },
  transformMode = "translate",
  setTransformMode,
  axisLock = null,
  setAxisLock,
  isModalGrab = false,
  setIsModalGrab,
  snapToGrid = true,
  onUpdateProps,
  controlsRef,
  exportGroupRef,
  targetRegistryRef: externalTargetRegistryRef,
  projectName = "33",
}) {
  const containerRef = useRef(null);
  const localControlsRef = useRef(null);
  const activeControls = controlsRef || localControlsRef;
  const localExportRef = useRef(null);
  const activeExportRef = exportGroupRef || localExportRef;
  const localTargetRegistryRef = useRef({});
  const targetRegistryRef = externalTargetRegistryRef || localTargetRegistryRef;
  const projectorRef = useRef(null);
  const handleProjectorChange = useCallback((proj) => {
    projectorRef.current = proj;
  }, []);
  const dragStateRef = useRef(null);
  const justFinishedBoxDragRef = useRef(false);

  // Global transform locks to prevent hover or selection theft when moving / rotating
  const isTransformingRef = useRef(false);
  const [isTransforming, setIsTransforming] = useState(false);
  const justFinishedTransformRef = useRef(false);

  const [selectionRect, setSelectionRect] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [scaleInfo, setScaleInfo] = useState(null);
  const [grabInfo, setGrabInfo] = useState(null);

  const { itemById, itemsByGroup, itemsByMultipliedFolder, itemsByRackId } = useMemo(() => {
    const byId = new Map();
    const byGid = new Map();
    const byFid = new Map();
    const byRackId = new Map();

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it) continue;
      byId.set(it.id, it);
      if (it.hidden) continue;

      const rid = it.rackId || it.props?.rackId;
      if (rid) {
        let rArr = byRackId.get(rid);
        if (!rArr) {
          rArr = [];
          byRackId.set(rid, rArr);
        }
        rArr.push(it);
      }

      const gid = it.groupId || it.props?.groupId;
      if (gid) {
        let arr = byGid.get(gid);
        if (!arr) {
          arr = [];
          byGid.set(gid, arr);
        }
        arr.push(it);
      }

      const fid =
        it.parentFolderId ||
        it.props?.parentFolderId ||
        it.folderId ||
        it.props?.folderId;
      if (fid) {
        let arr = byFid.get(fid);
        if (!arr) {
          arr = [];
          byFid.set(fid, arr);
        }
        arr.push(it);
      }
    }

    return {
      itemById: byId,
      itemsByGroup: byGid,
      itemsByMultipliedFolder: byFid,
      itemsByRackId: byRackId,
    };
  }, [items]);

  const selectedItem = selectedId ? itemById.get(selectedId) || null : null;
  const activeSelectedIds = useMemo(
    () =>
      selectedIds && selectedIds.length > 0
        ? selectedIds
        : selectedId
          ? [selectedId]
          : [],
    [selectedIds, selectedId]
  );
  const activeSelectedItems = useMemo(
    () =>
      selectedItems && selectedItems.length > 0
        ? selectedItems
        : selectedItem
          ? [selectedItem]
          : [],
    [selectedItems, selectedItem]
  );

  const palletItems = useMemo(
    () =>
      items.filter(
        (it) =>
          it.type === "pallet" &&
          (!it.hidden || Boolean(it.rackId || it.props?.rackId))
      ),
    [items]
  );

  const hoveredItem = hoveredId ? itemById.get(hoveredId) || null : null;
  const hoveredGroupItems = useMemo(() => {
    if (!hoveredItem || hoveredItem.hidden) return [];
    const gid = hoveredItem.groupId || hoveredItem.props?.groupId;
    const fid = (hoveredItem.isMultiplied || hoveredItem.props?.isMultiplied)
      ? (hoveredItem.parentFolderId ||
        hoveredItem.props?.parentFolderId ||
        hoveredItem.folderId ||
        hoveredItem.props?.folderId)
      : null;

    if (!gid && !fid) return [];

    if (gid && !fid) {
      const g = itemsByGroup.get(gid) || [];
      return g.length > 1 ? g : [];
    }
    if (fid && !gid) {
      const f = itemsByMultipliedFolder.get(fid) || [];
      return f.length > 1 ? f : [];
    }

    const seen = new Set();
    const combined = [];
    (itemsByGroup.get(gid) || []).forEach((it) => {
      if (!seen.has(it.id)) {
        seen.add(it.id);
        combined.push(it);
      }
    });
    (itemsByMultipliedFolder.get(fid) || []).forEach((it) => {
      if (!seen.has(it.id)) {
        seen.add(it.id);
        combined.push(it);
      }
    });
    return combined.length > 1 ? combined : [];
  }, [hoveredItem, itemsByGroup, itemsByMultipliedFolder]);

  const selectedGroupItems = useMemo(() => {
    if (!activeSelectedItems || activeSelectedItems.length === 0) return [];

    const groupIds = new Set();
    const folderIds = new Set();
    activeSelectedItems.forEach((it) => {
      const gid = it.groupId || it.props?.groupId;
      if (gid) groupIds.add(gid);
      if (it.isMultiplied || it.props?.isMultiplied) {
        const fid =
          it.parentFolderId ||
          it.props?.parentFolderId ||
          it.folderId ||
          it.props?.folderId;
        if (fid) folderIds.add(fid);
      }
    });

    if (groupIds.size === 0 && folderIds.size === 0) return [];

    const seen = new Set();
    const combined = [];
    groupIds.forEach((gid) => {
      (itemsByGroup.get(gid) || []).forEach((it) => {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          combined.push(it);
        }
      });
    });
    folderIds.forEach((fid) => {
      (itemsByMultipliedFolder.get(fid) || []).forEach((it) => {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          combined.push(it);
        }
      });
    });

    return combined.length > 1 ? combined : [];
  }, [activeSelectedItems, itemsByGroup, itemsByMultipliedFolder]);

  const activeGroupBoxes = React.useMemo(() => {
    const list = [];
    const seenGroupKeys = new Set();

    // 1. Grupo do modelo selecionado (mantém a borda amarela visível na seleção)
    if (selectedGroupItems.length > 1) {
      const first = selectedGroupItems[0];
      const key = first.groupId || first.props?.groupId || first.folderId || first.props?.folderId || first.id;
      seenGroupKeys.add(key);
      list.push({ key: `group-sel-${key}`, items: selectedGroupItems });
    }

    // 2. Grupo do modelo sob hover (se for diferente do selecionado)
    if (hoveredGroupItems.length > 1) {
      const first = hoveredGroupItems[0];
      const key = first.groupId || first.props?.groupId || first.folderId || first.props?.folderId || first.id;
      if (!seenGroupKeys.has(key)) {
        seenGroupKeys.add(key);
        list.push({ key: `group-hov-${key}`, items: hoveredGroupItems });
      }
    }

    return list;
  }, [selectedGroupItems, hoveredGroupItems]);

  const selectedIdsSet = useMemo(
    () => new Set(activeSelectedIds),
    [activeSelectedIds]
  );

  const activeTransformIds = useMemo(() => {
    if (activeSelectedItems.length === 0 && selectedGroupItems.length === 0) {
      return [];
    }
    const set = new Set();
    const addWithRackChildren = (it) => {
      if (!it) return;
      set.add(it.id);
      if (it.type === "rack") {
        (itemsByRackId.get(it.id) || []).forEach((child) => set.add(child.id));
      }
    };
    activeSelectedItems.forEach(addWithRackChildren);
    selectedGroupItems.forEach(addWithRackChildren);
    return Array.from(set);
  }, [activeSelectedItems, selectedGroupItems, itemsByRackId]);

  const isGrabTransforming = Boolean(isModalGrab && axisLock);
  const isScaleTransforming = Boolean(transformMode === "size");
  const isCurrentlyTransforming =
    isTransforming || isGrabTransforming || isScaleTransforming;

  const latestInteractRef = useRef({
    isCurrentlyTransforming,
    selectedId,
    selectedItem,
    activeSelectedIds,
    onSelect,
    setSelectedIds,
    onUpdateProps,
  });

  useLayoutEffect(() => {
    latestInteractRef.current = {
      isCurrentlyTransforming,
      selectedId,
      selectedItem,
      activeSelectedIds,
      onSelect,
      setSelectedIds,
      onUpdateProps,
    };
  }, [
    isCurrentlyTransforming,
    selectedId,
    selectedItem,
    activeSelectedIds,
    onSelect,
    setSelectedIds,
    onUpdateProps,
  ]);

  useEffect(() => {
    if (isCurrentlyTransforming) {
      setHoveredId(null);
    }
  }, [isCurrentlyTransforming]);

  const handleTransformStart = useCallback(() => {
    isTransformingRef.current = true;
    setIsTransforming(true);
    setHoveredId(null);
  }, []);

  const handleTransformEnd = useCallback((id) => {
    justFinishedTransformRef.current = true;
    setHoveredId(null);

    const {
      selectedId: curSelId,
      activeSelectedIds: curSelIds,
      onSelect: curOnSelect,
      setSelectedIds: curSetSelIds,
    } = latestInteractRef.current;

    const targetId = id || curSelId;
    if (curSelIds && curSelIds.length > 1) {
      curSetSelIds?.([...curSelIds]);
    } else if (targetId) {
      curOnSelect?.(targetId, false);
    }

    setTimeout(() => {
      justFinishedTransformRef.current = false;
      isTransformingRef.current = false;
      setIsTransforming(false);
    }, 200);
  }, []);

  const handleItemPointerOver = useCallback((id) => {
    if (
      latestInteractRef.current.isCurrentlyTransforming ||
      isTransformingRef.current ||
      justFinishedTransformRef.current
    ) {
      return;
    }
    setHoveredId(id);
  }, []);

  const handleItemPointerOut = useCallback((id) => {
    if (
      latestInteractRef.current.isCurrentlyTransforming ||
      isTransformingRef.current ||
      justFinishedTransformRef.current
    ) {
      return;
    }
    setHoveredId((cur) => (cur === id ? null : cur));
  }, []);

  const handleItemSelect = useCallback((newId, isMulti) => {
    const {
      isCurrentlyTransforming: busy,
      selectedId: curSelId,
      selectedItem: curSelItem,
      onUpdateProps: curUpdateProps,
      onSelect: curOnSelect,
    } = latestInteractRef.current;

    if (
      justFinishedBoxDragRef.current ||
      justFinishedTransformRef.current ||
      isTransformingRef.current ||
      busy
    ) {
      return;
    }
    if (
      newId !== curSelId &&
      curSelItem?.type === "floor" &&
      curSelItem?.props?.markingMode
    ) {
      curUpdateProps?.(curSelItem.id, { markingMode: false });
    }
    curOnSelect?.(newId, isMulti);
  }, []);

  const isFloorMarkingActive = Boolean(
    selectedItem?.type === "floor" && selectedItem?.props?.markingMode
  );

  const handlePointerDown = (e) => {
    if (
      document.activeElement?.tagName === "INPUT" ||
      document.activeElement?.tagName === "TEXTAREA"
    ) {
      document.activeElement.blur();
    }
    if (e.button !== 0) return; // Only LMB
    if (transformMode !== "select" || isFloorMarkingActive) return;

    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const startX = e.clientX - rect.left;
    const startY = e.clientY - rect.top;

    dragStateRef.current = {
      startX,
      startY,
      isDragging: false,
      shiftKey: e.shiftKey || e.ctrlKey || e.metaKey,
      initialSelectedIds: activeSelectedIds || [],
    };
  };

  const handlePointerMove = (e) => {
    if (!dragStateRef.current || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const curX = e.clientX - rect.left;
    const curY = e.clientY - rect.top;

    const dx = curX - dragStateRef.current.startX;
    const dy = curY - dragStateRef.current.startY;
    const dist = Math.hypot(dx, dy);

    if (dist >= 4) {
      dragStateRef.current.isDragging = true;
      justFinishedBoxDragRef.current = true;

      const left = Math.min(dragStateRef.current.startX, curX);
      const top = Math.min(dragStateRef.current.startY, curY);
      const width = Math.abs(dx);
      const height = Math.abs(dy);

      const boxRect = { left, top, width, height };
      setSelectionRect(boxRect);

      if (projectorRef.current?.camera && projectorRef.current?.size) {
        const matched = getItemsInRect(
          boxRect,
          projectorRef.current.camera,
          projectorRef.current.size,
          items,
          targetRegistryRef
        );

        let nextIds = matched;
        if (dragStateRef.current.shiftKey) {
          nextIds = Array.from(
            new Set([...dragStateRef.current.initialSelectedIds, ...matched])
          );
        }

        if (setSelectedIds) {
          setSelectedIds(nextIds);
        } else if (onSelect) {
          if (nextIds.length === 1) onSelect(nextIds[0]);
        }
      }
    }
  };

  const handlePointerUp = () => {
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

      let nextIds = matched;
      if (shiftKey) {
        nextIds = Array.from(new Set([...initialIds, ...matched]));
      }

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
  };

  useEffect(() => {
    const onWindowPointerUp = () => {
      if (dragStateRef.current) {
        handlePointerUp();
      }
    };
    window.addEventListener("pointerup", onWindowPointerUp);
    return () => window.removeEventListener("pointerup", onWindowPointerUp);
  }, [selectionRect, items]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full select-none overflow-hidden ${
        (scaleInfo || grabInfo)
          ? "cursor-none"
          : transformMode === "select"
          ? "cursor-crosshair"
          : ""
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={() => {
        handlePointerUp();
        setHoveredId(null);
      }}
      style={{
        background:
          "radial-gradient(ellipse at 50% 45%, #46464a 0%, #38383c 60%, #2e2e32 100%)",
        cursor: (scaleInfo || grabInfo) ? "none" : undefined,
      }}
    >
      {/* Visual Box Selection Rect (matches desktop marquee box) */}
      {selectionRect && (
        <div
          className="absolute pointer-events-none z-30 border border-[#0078d7] bg-[#0078d7]/20 rounded-[1px]"
          style={{
            left: selectionRect.left,
            top: selectionRect.top,
            width: selectionRect.width,
            height: selectionRect.height,
          }}
        />
      )}

      {/* Indicadores Visuais SVG Blender-Style com Suporte a Mouse Wrap Contínuo (Camada Persistente sem Composite Flash) */}
      <svg
        className={`absolute inset-0 pointer-events-none z-20 w-full h-full overflow-hidden transition-opacity duration-100 ${
          scaleInfo || grabInfo ? "opacity-100 visible" : "opacity-0 invisible"
        }`}
      >
        {/* Exclusivo para Escala ('S'): Linha Tracejada do Centro ao Cursor e Ponto Central */}
        {scaleInfo && (() => {
          const strokeColor =
            scaleInfo.axisLock === "x"
              ? "#f87171"
              : scaleInfo.axisLock === "y"
              ? "#4ade80"
              : scaleInfo.axisLock === "z"
              ? "#60a5fa"
              : "#facc15";
          return (
            <>
              {/* Linha Tracejada do Centro ao Cursor */}
              <line
                x1={scaleInfo.centerPos.x}
                y1={scaleInfo.centerPos.y}
                x2={scaleInfo.mousePos.x}
                y2={scaleInfo.mousePos.y}
                stroke={strokeColor}
                strokeWidth="1.5"
                strokeDasharray="4 4"
                opacity="0.85"
              />

              {/* Marcador do Centro do Modelo (Pivô 3D) */}
              <circle
                cx={scaleInfo.centerPos.x}
                cy={scaleInfo.centerPos.y}
                r="7"
                fill="none"
                stroke={strokeColor}
                strokeWidth="1"
                opacity="0.35"
              />
              <circle
                cx={scaleInfo.centerPos.x}
                cy={scaleInfo.centerPos.y}
                r="3.5"
                fill={strokeColor}
              />

              {/* Cursor Virtual de Escala no Ponto do Mouse com Wrap Cíclico */}
              <g transform={`translate(${scaleInfo.mousePos.x}, ${scaleInfo.mousePos.y})`}>
                <circle
                  r="10"
                  fill="rgba(0,0,0,0.55)"
                  stroke="rgba(255,255,255,0.25)"
                  strokeWidth="1"
                />
                <line
                  x1="-5.5"
                  y1="5.5"
                  x2="5.5"
                  y2="-5.5"
                  stroke={strokeColor}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <polyline
                  points="2,-5.5 5.5,-5.5 5.5,-2"
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <polyline
                  points="-2,5.5 -5.5,5.5 -5.5,2"
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle r="2" fill={strokeColor} />
              </g>
            </>
          );
        })()}

        {/* Exclusivo para Mover ('G' + X/Y/Z): Cursor de Precisão com Wrap Cíclico (Sem Linha Tracejada) */}
        {grabInfo && (() => {
          const strokeColor =
            grabInfo.axisLock === "x"
              ? "#f87171"
              : grabInfo.axisLock === "y"
              ? "#4ade80"
              : grabInfo.axisLock === "z"
              ? "#60a5fa"
              : "#ffffff";
          return (
            <g transform={`translate(${grabInfo.mousePos.x}, ${grabInfo.mousePos.y})`}>
              <circle
                r="10"
                fill="rgba(0,0,0,0.55)"
                stroke="rgba(255,255,255,0.25)"
                strokeWidth="1"
              />
              <line
                x1="-8"
                y1="0"
                x2="-3.5"
                y2="0"
                stroke={strokeColor}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <line
                x1="3.5"
                y1="0"
                x2="8"
                y2="0"
                stroke={strokeColor}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <line
                x1="0"
                y1="-8"
                x2="0"
                y2="-3.5"
                stroke={strokeColor}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <line
                x1="0"
                y1="3.5"
                x2="0"
                y2="8"
                stroke={strokeColor}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <circle r="2" fill={strokeColor} />
            </g>
          );
        })()}
      </svg>

      <Canvas
        shadows={false}
        dpr={[1, 1.25]}
        camera={{
          position: [12, 10, 14],
          fov: 45,
          near: 0.15,
          far: 450,
        }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          alpha: true,
          stencil: false,
        }}
        onCreated={({ gl }) => {
          gl.shadowMap.enabled = false;
        }}
        className="w-full h-full"
        onPointerMissed={() => {
          if (
            justFinishedBoxDragRef.current ||
            justFinishedTransformRef.current ||
            isTransformingRef.current ||
            isCurrentlyTransforming
          ) {
            return;
          }
          if (selectedItem?.type === "floor" && selectedItem?.props?.markingMode) {
            onUpdateProps?.(selectedItem.id, { markingMode: false });
          }
          if (setSelectedIds) {
            setSelectedIds([]);
          } else {
            onSelect(null);
          }
          setHoveredId(null);
        }}
      >
        <CameraProjector onProjectorChange={handleProjectorChange} />

        {/* Balanced Industrial Studio Lighting for High-Performance CAD */}
        <ambientLight intensity={0.78} />
        <directionalLight
          position={[14, 28, 12]}
          intensity={0.88}
        />
        <directionalLight
          position={[-18, 18, -18]}
          intensity={0.42}
          color="#dbeafe"
        />
        <directionalLight
          position={[-5, 16, 20]}
          intensity={0.30}
          color="#fef3c7"
        />

        {/* Blender Ground Grid */}
        {gridVisible && (
          <BlenderGrid
            cellSize={cellSize}
            sectionSize={sectionSize}
            fadeDistance={120}
          />
        )}

        {/* Instanced GPU Batching para centenas/milhares de gavetas, caixas e pallets */}
        <InstancedSceneBatcher
          items={items}
          activeTransformIds={activeTransformIds}
          targetRegistryRef={targetRegistryRef}
          isTransformingRef={isTransformingRef}
          isTransforming={isCurrentlyTransforming}
          isModalGrab={isModalGrab}
          justFinishedBoxDragRef={justFinishedBoxDragRef}
          justFinishedTransformRef={justFinishedTransformRef}
          onSelect={handleItemSelect}
          onPointerOverItem={handleItemPointerOver}
          onPointerOutItem={handleItemPointerOut}
        />

        {/* Dynamic Sector Items (Âncoras leves + itens não-instanciados) */}
        <group ref={activeExportRef} name="SetorPrincipal">
          {items.map((item) => (
            <EditableItem
              key={item.id}
              item={item}
              isSelected={selectedIdsSet.has(item.id)}
              isHovered={item.id === hoveredId}
              onPointerOverItem={handleItemPointerOver}
              onPointerOutItem={handleItemPointerOut}
              onSelect={handleItemSelect}
              onUpdateProps={onUpdateProps}
              targetRegistryRef={targetRegistryRef}
              isModalGrab={isModalGrab}
              orbitControlsRef={activeControls}
              justFinishedBoxDragRef={justFinishedBoxDragRef}
              isTransforming={isCurrentlyTransforming}
              isTransformingRef={isTransformingRef}
              justFinishedTransformRef={justFinishedTransformRef}
              projectName={projectName}
              palletItems={item.type === "rack" ? palletItems : undefined}
            />
          ))}

          {/* Borda Amarela em volta de todo o Grupo de Modelos (Hover ou Seleção) */}
          {activeGroupBoxes.map((grp) => (
            <GroupHoverBoundingBox
              key={grp.key}
              groupItems={grp.items}
              targetRegistryRef={targetRegistryRef}
              color="#D0C07E"
            />
          ))}
        </group>

        {/* Centralized 3D Selection Gizmo (Mover / Rotacionar at Model / Selection Center) */}
        <SelectionGizmo
          selectedItems={activeSelectedItems}
          selectedId={selectedId}
          allItems={items}
          targetRegistryRef={targetRegistryRef}
          transformMode={transformMode}
          axisLock={axisLock}
          snapToGrid={snapToGrid}
          gridSnapSize={0.025}
          orbitControlsRef={activeControls}
          hideGizmo={false}
          isModalGrab={isModalGrab}
          isTransformingRef={isTransformingRef}
          justFinishedTransformRef={justFinishedTransformRef}
          onTransformStart={handleTransformStart}
          onTransformEnd={handleTransformEnd}
          onUpdateTransform={onUpdateTransform}
          onUpdateTransforms={onUpdateTransforms}
        />

        {/* Blender Modal Move / Grab (G + Axis X/Y/Z + Mouse Move) */}
        <BlenderGrabModal
          selectedItem={selectedItem}
          selectedItems={activeSelectedItems}
          allItems={items}
          onUpdateTransform={onUpdateTransform}
          onUpdateTransforms={onUpdateTransforms}
          targetRegistryRef={targetRegistryRef}
          orbitControlsRef={activeControls}
          isGrabActive={Boolean(isModalGrab && axisLock)}
          axisLock={axisLock}
          setAxisLock={setAxisLock}
          snapToGrid={snapToGrid}
          gridSnapSize={0.025}
          justFinishedTransformRef={justFinishedTransformRef}
          onTransformStart={handleTransformStart}
          onFinishGrab={(primaryId) => {
            handleTransformEnd(primaryId || selectedId);
            setIsModalGrab?.(false);
            setAxisLock?.(null);
            setTransformMode?.("translate");
          }}
          onGrabInfoChange={setGrabInfo}
        />

        {/* Blender Modal Scale (S + Axis X/Y/Z + Mouse Move) */}
        <BlenderScaleModal
          selectedItem={selectedItem}
          selectedItems={activeSelectedItems}
          onUpdateTransform={onUpdateTransform}
          onUpdateTransforms={onUpdateTransforms}
          onUpdateProps={onUpdateProps}
          targetRegistryRef={targetRegistryRef}
          orbitControlsRef={activeControls}
          isScaleActive={transformMode === "size"}
          axisLock={axisLock}
          setAxisLock={setAxisLock}
          justFinishedTransformRef={justFinishedTransformRef}
          onTransformStart={handleTransformStart}
          onFinishScale={() => {
            handleTransformEnd(selectedId);
            setAxisLock?.(null);
            setTransformMode?.("select");
          }}
          onScaleInfoChange={setScaleInfo}
        />

        {/* 3D Infinite Blender Axis Guides */}
        {grabInfo?.axisLock && (
          <BlenderAxisGuide
            pivot={grabInfo.pivot3D}
            axis={grabInfo.axisLock}
            axisVector={grabInfo.axisVector}
            axisSpace={grabInfo.axisSpace}
          />
        )}
        {scaleInfo?.axisLock && (
          <BlenderAxisGuide
            pivot={scaleInfo.pivot3D}
            axis={scaleInfo.axisLock}
          />
        )}

        {/* Orbit Controls (LMB = Rotate when not in select mode, RMB = Pan, MMB = Rotate) */}
        <OrbitControls
          ref={activeControls}
          makeDefault
          enableDamping
          dampingFactor={0.06}
          screenSpacePanning
          minDistance={1.2}
          maxDistance={250}
          target={[0, 1.2, 0]}
          mouseButtons={{
            LEFT: isFloorMarkingActive || transformMode === "select" ? -1 : 0,
            MIDDLE: 0,
            RIGHT: 2,
          }}
        />

        {/* Blender Orientation Gizmo (Top-Right of 3D Viewport) */}
        <GizmoHelper alignment="top-right" margin={[65, 75]}>
          <GizmoViewport
            axisColors={["#e03535", "#3b82f6", "#52b536"]}
            labels={["X", "Z", "Y"]}
            labelColor="#ffffff"
          />
        </GizmoHelper>
      </Canvas>
    </div>
  );
}
