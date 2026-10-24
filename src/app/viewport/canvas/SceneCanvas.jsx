"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, GizmoHelper, GizmoViewport } from "@react-three/drei";
import BlenderGrid from "./helpers/BlenderGrid";
import EditableItem from "./EditableItem";
import BlenderScaleModal from "./helpers/BlenderScaleModal";
import BlenderGrabModal from "./helpers/BlenderGrabModal";
import BlenderAxisGuide from "./helpers/BlenderAxisGuide";
import SelectionGizmo from "./helpers/SelectionGizmo";
import GroupHoverBoundingBox from "./helpers/GroupHoverBoundingBox";

/**
 * Helper component inside Canvas to keep camera, viewport size, and renderer live
 */
function CameraProjector({ projectorRef }) {
  const { camera, size, gl } = useThree();
  projectorRef.current = { camera, size, gl };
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

  items.forEach((item) => {
    // Floor is ignored during box drag to avoid selecting the entire warehouse room
    if (item.hidden || item.type === "floor") return;

    const node = targetRegistryRef?.current?.[item.id];
    let corners = [];

    if (node) {
      const box3 = new THREE.Box3().setFromObject(node);
      if (!box3.isEmpty()) {
        corners = [
          new THREE.Vector3(box3.min.x, box3.min.y, box3.min.z),
          new THREE.Vector3(box3.min.x, box3.min.y, box3.max.z),
          new THREE.Vector3(box3.min.x, box3.max.y, box3.min.z),
          new THREE.Vector3(box3.min.x, box3.max.y, box3.max.z),
          new THREE.Vector3(box3.max.x, box3.min.y, box3.min.z),
          new THREE.Vector3(box3.max.x, box3.min.y, box3.max.z),
          new THREE.Vector3(box3.max.x, box3.max.y, box3.min.z),
          new THREE.Vector3(box3.max.x, box3.max.y, box3.max.z),
          box3.getCenter(new THREE.Vector3()),
        ];
      }
    }

    if (corners.length === 0) {
      const px = item.position[0];
      const py = item.position[1];
      const pz = item.position[2];
      corners = [
        new THREE.Vector3(px - 0.35, py, pz - 0.35),
        new THREE.Vector3(px + 0.35, py, pz + 0.35),
        new THREE.Vector3(px - 0.35, py + 0.8, pz - 0.35),
        new THREE.Vector3(px + 0.35, py + 0.8, pz + 0.35),
        new THREE.Vector3(px, py + 0.4, pz),
      ];
    }

    let minScreenX = Infinity;
    let maxScreenX = -Infinity;
    let minScreenY = Infinity;
    let maxScreenY = -Infinity;
    let anyInFront = false;

    corners.forEach((pt) => {
      const p = pt.clone().project(camera);
      if (p.z < 1) {
        anyInFront = true;
      }
      const sx = ((p.x + 1) * size.width) / 2;
      const sy = ((-p.y + 1) * size.height) / 2;

      minScreenX = Math.min(minScreenX, sx);
      maxScreenX = Math.max(maxScreenX, sx);
      minScreenY = Math.min(minScreenY, sy);
      maxScreenY = Math.max(maxScreenY, sy);
    });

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
  });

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
}) {
  const containerRef = useRef(null);
  const localControlsRef = useRef(null);
  const activeControls = controlsRef || localControlsRef;
  const localExportRef = useRef(null);
  const activeExportRef = exportGroupRef || localExportRef;
  const localTargetRegistryRef = useRef({});
  const targetRegistryRef = externalTargetRegistryRef || localTargetRegistryRef;
  const projectorRef = useRef(null);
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

  const selectedItem = items.find((it) => it.id === selectedId);
  const activeSelectedIds =
    selectedIds && selectedIds.length > 0
      ? selectedIds
      : selectedId
        ? [selectedId]
        : [];
  const activeSelectedItems =
    selectedItems && selectedItems.length > 0
      ? selectedItems
      : selectedItem
        ? [selectedItem]
        : [];

  const hoveredItem = hoveredId ? items.find((it) => it.id === hoveredId) : null;
  const hoveredGroupItems = React.useMemo(() => {
    if (!hoveredItem) return [];
    const gid = hoveredItem.groupId || hoveredItem.props?.groupId;
    const fid = (hoveredItem.isMultiplied || hoveredItem.props?.isMultiplied)
      ? (hoveredItem.folderId || hoveredItem.props?.folderId)
      : null;

    if (!gid && !fid) return [];

    const group = items.filter((it) => {
      if (it.hidden) return false;
      if (gid && (it.groupId === gid || it.props?.groupId === gid)) return true;
      if (fid && (it.folderId === fid || it.props?.folderId === fid)) return true;
      return false;
    });

    return group.length > 1 ? group : [];
  }, [hoveredItem, items]);

  const selectedGroupItems = React.useMemo(() => {
    if (!activeSelectedItems || activeSelectedItems.length === 0) return [];

    const groupIds = new Set();
    const folderIds = new Set();
    activeSelectedItems.forEach((it) => {
      const gid = it.groupId || it.props?.groupId;
      if (gid) groupIds.add(gid);
      if (it.isMultiplied || it.props?.isMultiplied) {
        const fid = it.folderId || it.props?.folderId;
        if (fid) folderIds.add(fid);
      }
    });

    if (groupIds.size === 0 && folderIds.size === 0) return [];

    const group = items.filter((it) => {
      if (it.hidden) return false;
      const gid = it.groupId || it.props?.groupId;
      if (gid && groupIds.has(gid)) return true;
      const fid = it.folderId || it.props?.folderId;
      if (fid && folderIds.has(fid)) return true;
      return false;
    });

    return group.length > 1 ? group : [];
  }, [activeSelectedItems, items]);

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

  const isGrabTransforming = Boolean(isModalGrab && axisLock);
  const isScaleTransforming = Boolean(transformMode === "size");
  const isCurrentlyTransforming =
    isTransforming || isGrabTransforming || isScaleTransforming;

  useEffect(() => {
    if (isCurrentlyTransforming) {
      setHoveredId(null);
    }
  }, [isCurrentlyTransforming]);

  const handleTransformStart = useCallback((id) => {
    isTransformingRef.current = true;
    setIsTransforming(true);
    setHoveredId(null);
  }, []);

  const handleTransformEnd = useCallback(
    (id) => {
      justFinishedTransformRef.current = true;
      setHoveredId(null);

      // Re-enforce selection strictly on the transformed model (or multi-selection)
      const targetId = id || selectedId;
      if (activeSelectedIds && activeSelectedIds.length > 1) {
        setSelectedIds?.([...activeSelectedIds]);
      } else if (targetId) {
        onSelect?.(targetId, false);
      }

      // Swallows synthetic pointer/click events to guarantee selection and hover integrity
      setTimeout(() => {
        justFinishedTransformRef.current = false;
        isTransformingRef.current = false;
        setIsTransforming(false);
      }, 200);
    },
    [activeSelectedIds, onSelect, selectedId, setSelectedIds]
  );

  const handleItemPointerOver = useCallback(
    (id) => {
      if (
        isCurrentlyTransforming ||
        isTransformingRef.current ||
        justFinishedTransformRef.current
      ) {
        return;
      }
      setHoveredId(id);
    },
    [isCurrentlyTransforming]
  );

  const handleItemPointerOut = useCallback(
    (id) => {
      if (
        isCurrentlyTransforming ||
        isTransformingRef.current ||
        justFinishedTransformRef.current
      ) {
        return;
      }
      setHoveredId((cur) => (cur === id ? null : cur));
    },
    [isCurrentlyTransforming]
  );

  const handleItemSelect = useCallback(
    (newId, isMulti) => {
      if (
        justFinishedBoxDragRef.current ||
        justFinishedTransformRef.current ||
        isTransformingRef.current ||
        isCurrentlyTransforming
      ) {
        return;
      }
      if (
        newId !== selectedId &&
        selectedItem?.type === "floor" &&
        selectedItem?.props?.markingMode
      ) {
        onUpdateProps?.(selectedItem.id, { markingMode: false });
      }
      onSelect?.(newId, isMulti);
    },
    [isCurrentlyTransforming, selectedId, selectedItem, onUpdateProps, onSelect]
  );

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
        dpr={[1, 1.35]}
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
        <CameraProjector projectorRef={projectorRef} />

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

        {/* Dynamic Sector Items (Racks, Pallets, Floor, Cargo, Forklift, Gaveta G, etc.) */}
        <group ref={activeExportRef} name="SetorPrincipal">
          {items.map((item) => (
            <EditableItem
              key={item.id}
              item={item}
              isSelected={activeSelectedIds.includes(item.id)}
              isPrimarySelected={item.id === selectedId}
              isHovered={item.id === hoveredId}
              onPointerOverItem={handleItemPointerOver}
              onPointerOutItem={handleItemPointerOut}
              onSelect={handleItemSelect}
              onUpdateTransform={onUpdateTransform}
              onUpdateTransforms={onUpdateTransforms}
              onUpdateProps={onUpdateProps}
              selectedItems={activeSelectedItems}
              allItems={items}
              targetRegistryRef={targetRegistryRef}
              transformMode={transformMode}
              axisLock={axisLock}
              isModalGrab={isModalGrab}
              snapToGrid={snapToGrid}
              gridSnapSize={0.025}
              orbitControlsRef={activeControls}
              hideGizmo={false}
              justFinishedBoxDragRef={justFinishedBoxDragRef}
              isTransforming={isCurrentlyTransforming}
              isTransformingRef={isTransformingRef}
              justFinishedTransformRef={justFinishedTransformRef}
              onTransformStart={handleTransformStart}
              onTransformEnd={handleTransformEnd}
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
