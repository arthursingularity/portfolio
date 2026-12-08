"use client";

import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { GizmoHelper, GizmoViewport, OrbitControls } from "@react-three/drei";
import InstancedSceneBatcher from "./InstancedSceneBatcher";
import SceneObjectNode from "./SceneObjectNode";
import BlenderViewportGrid from "./environment/BlenderViewportGrid";
import GroupBoundingBox from "./gizmos/GroupBoundingBox";
import SelectionHighlightBatcher from "./gizmos/SelectionHighlightBatcher";
import SelectionTransformGizmo from "./gizmos/SelectionTransformGizmo";
import { useMarqueeSelection } from "./hooks/useMarqueeSelection";
import InfiniteAxisGuide from "./modals/InfiniteAxisGuide";
import ModalGrabController from "./modals/ModalGrabController";
import ModalScaleController from "./modals/ModalScaleController";
import TransformOverlaySvg from "./modals/TransformOverlaySvg";

function CameraProjector({ onProjectorChange }) {
  const { camera, size, gl } = useThree();
  useLayoutEffect(() => {
    onProjectorChange({ camera, size, gl });
  }, [onProjectorChange, camera, size, gl]);
  return null;
}

/**
 * ViewportCanvas
 * Cenário 3D principal com iluminação industrial, grid Blender, batching GPU e controles.
 */
export default function ViewportCanvas({
  cellSize = 1,
  sectionSize = 5,
  gridVisible = true,
  items = [],
  selectedId = null,
  selectedIds = [],
  setSelectedIds,
  selectedItems = [],
  onSelect = () => {},
  onUpdateTransform = () => {},
  onUpdateTransforms = () => {},
  transformMode = "translate",
  setTransformMode,
  axisLock = null,
  setAxisLock,
  isModalGrab = false,
  setIsModalGrab,
  snapToGrid = true,
  onUpdateProps,
  onRegisterControls,
  exportGroupRef,
  targetRegistryRef: externalTargetRegistryRef,
  projectName = "33",
}) {
  const containerRef = useRef(null);
  const localControlsRef = useRef(null);
  const localExportRef = useRef(null);
  const activeExportRef = exportGroupRef || localExportRef;
  const localTargetRegistryRef = useRef({});
  const targetRegistryRef = externalTargetRegistryRef || localTargetRegistryRef;
  const projectorRef = useRef(null);

  const handleProjectorChange = useCallback((proj) => {
    projectorRef.current = proj;
  }, []);

  const justFinishedBoxDragRef = useRef(false);
  const isTransformingRef = useRef(false);
  const [isTransforming, setIsTransforming] = useState(false);
  const justFinishedTransformRef = useRef(false);

  const [hoveredId, setHoveredId] = useState(null);
  const [scaleInfo, setScaleInfo] = useState(null);
  const [grabInfo, setGrabInfo] = useState(null);

  const setOrbitEnabled = useCallback((enabled) => {
    if (localControlsRef.current) {
      localControlsRef.current.enabled = enabled;
    }
  }, []);

  const handleOrbitControlsRef = useCallback(
    (node) => {
      localControlsRef.current = node;
      onRegisterControls?.(node);
    },
    [onRegisterControls]
  );

  const markTransformFinished = useCallback(() => {
    justFinishedTransformRef.current = true;
  }, []);

  const setTransformFinished = useCallback((value) => {
    justFinishedTransformRef.current = value;
  }, []);

  const setTransformingFlag = useCallback((value) => {
    isTransformingRef.current = value;
  }, []);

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

  const isGrabTransforming = Boolean(isModalGrab && axisLock);
  const isScaleTransforming = Boolean(transformMode === "size");
  const isCurrentlyTransforming =
    isTransforming || isGrabTransforming || isScaleTransforming;

  const effectiveHoveredId = isCurrentlyTransforming ? null : hoveredId;
  const hoveredItem = effectiveHoveredId ? itemById.get(effectiveHoveredId) || null : null;

  const hoveredGroupItems = useMemo(() => {
    if (!hoveredItem || hoveredItem.hidden) return [];
    const gid = hoveredItem.groupId || hoveredItem.props?.groupId;
    const fid =
      hoveredItem.isMultiplied || hoveredItem.props?.isMultiplied
        ? hoveredItem.parentFolderId ||
          hoveredItem.props?.parentFolderId ||
          hoveredItem.folderId ||
          hoveredItem.props?.folderId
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

  const activeGroupBoxes = useMemo(() => {
    const list = [];
    const seenGroupKeys = new Set();

    if (selectedGroupItems.length > 1) {
      const first = selectedGroupItems[0];
      const key =
        first.groupId ||
        first.props?.groupId ||
        first.folderId ||
        first.props?.folderId ||
        first.id;
      seenGroupKeys.add(key);
      list.push({ key: `group-sel-${key}`, items: selectedGroupItems });
    }

    if (hoveredGroupItems.length > 1) {
      const first = hoveredGroupItems[0];
      const key =
        first.groupId ||
        first.props?.groupId ||
        first.folderId ||
        first.props?.folderId ||
        first.id;
      if (!seenGroupKeys.has(key)) {
        seenGroupKeys.add(key);
        list.push({ key: `group-hov-${key}`, items: hoveredGroupItems });
      }
    }

    return list;
  }, [selectedGroupItems, hoveredGroupItems]);

  const selectedIdsSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);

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

  const { selectionRect, handlePointerDown, handlePointerMove, handlePointerUp } =
    useMarqueeSelection({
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
    });

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full select-none overflow-hidden ${
        scaleInfo || grabInfo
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
        cursor: scaleInfo || grabInfo ? "none" : undefined,
      }}
    >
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

      <TransformOverlaySvg scaleInfo={scaleInfo} grabInfo={grabInfo} />

      <Canvas
        shadows={false}
        dpr={[1, 1.25]}
        camera={{ position: [12, 10, 14], fov: 45, near: 0.15, far: 450 }}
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
          if (setSelectedIds) setSelectedIds([]);
          else onSelect(null);
          setHoveredId(null);
        }}
      >
        <CameraProjector onProjectorChange={handleProjectorChange} />

        <ambientLight intensity={0.78} />
        <directionalLight position={[14, 28, 12]} intensity={0.88} />
        <directionalLight position={[-18, 18, -18]} intensity={0.42} color="#dbeafe" />
        <directionalLight position={[-5, 16, 20]} intensity={0.3} color="#fef3c7" />

        {gridVisible && (
          <BlenderViewportGrid
            cellSize={cellSize}
            sectionSize={sectionSize}
            fadeDistance={120}
          />
        )}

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

        <group ref={activeExportRef} name="SetorPrincipal">
          {items.map((item) => (
            <SceneObjectNode
              key={item.id}
              item={item}
              onPointerOverItem={handleItemPointerOver}
              onPointerOutItem={handleItemPointerOut}
              onSelect={handleItemSelect}
              onUpdateProps={onUpdateProps}
              onSetOrbitEnabled={setOrbitEnabled}
              targetRegistryRef={targetRegistryRef}
              isModalGrab={isModalGrab}
              justFinishedBoxDragRef={justFinishedBoxDragRef}
              isTransforming={isCurrentlyTransforming}
              isTransformingRef={isTransformingRef}
              justFinishedTransformRef={justFinishedTransformRef}
              projectName={projectName}
              palletItems={item.type === "rack" ? palletItems : undefined}
            />
          ))}

          {activeGroupBoxes.map((grp) => (
            <GroupBoundingBox
              key={grp.key}
              groupItems={grp.items}
              targetRegistryRef={targetRegistryRef}
              color="#D0C07E"
            />
          ))}
        </group>

        <SelectionHighlightBatcher
          items={items}
          selectedIdsSet={selectedIdsSet}
          hoveredId={effectiveHoveredId}
          targetRegistryRef={targetRegistryRef}
          isTransformingRef={isTransformingRef}
          isTransforming={isCurrentlyTransforming}
          isModalGrab={isModalGrab}
          color="#38bdf8"
        />

        <SelectionTransformGizmo
          selectedItems={activeSelectedItems}
          selectedId={selectedId}
          allItems={items}
          targetRegistryRef={targetRegistryRef}
          transformMode={transformMode}
          axisLock={axisLock}
          snapToGrid={snapToGrid}
          gridSnapSize={0.025}
          hideGizmo={false}
          isModalGrab={isModalGrab}
          onSetOrbitEnabled={setOrbitEnabled}
          onSetTransformingFlag={setTransformingFlag}
          onSetTransformFinished={setTransformFinished}
          onTransformStart={handleTransformStart}
          onTransformEnd={handleTransformEnd}
          onUpdateTransform={onUpdateTransform}
          onUpdateTransforms={onUpdateTransforms}
        />

        <ModalGrabController
          selectedItem={selectedItem}
          selectedItems={activeSelectedItems}
          allItems={items}
          onUpdateTransform={onUpdateTransform}
          onUpdateTransforms={onUpdateTransforms}
          targetRegistryRef={targetRegistryRef}
          isGrabActive={Boolean(isModalGrab && axisLock)}
          axisLock={axisLock}
          setAxisLock={setAxisLock}
          snapToGrid={snapToGrid}
          gridSnapSize={0.025}
          onSetOrbitEnabled={setOrbitEnabled}
          onMarkTransformFinished={markTransformFinished}
          onTransformStart={handleTransformStart}
          onFinishGrab={(primaryId) => {
            handleTransformEnd(primaryId || selectedId);
            setIsModalGrab?.(false);
            setAxisLock?.(null);
            setTransformMode?.("translate");
          }}
          onGrabInfoChange={setGrabInfo}
        />

        <ModalScaleController
          selectedItem={selectedItem}
          selectedItems={activeSelectedItems}
          onUpdateTransform={onUpdateTransform}
          onUpdateTransforms={onUpdateTransforms}
          onUpdateProps={onUpdateProps}
          targetRegistryRef={targetRegistryRef}
          isScaleActive={transformMode === "size"}
          axisLock={axisLock}
          setAxisLock={setAxisLock}
          onSetOrbitEnabled={setOrbitEnabled}
          onMarkTransformFinished={markTransformFinished}
          onTransformStart={handleTransformStart}
          onFinishScale={() => {
            handleTransformEnd(selectedId);
            setAxisLock?.(null);
            setTransformMode?.("select");
          }}
          onScaleInfoChange={setScaleInfo}
        />

        {grabInfo?.axisLock && (
          <InfiniteAxisGuide
            pivot={grabInfo.pivot3D}
            axis={grabInfo.axisLock}
            axisVector={grabInfo.axisVector}
            axisSpace={grabInfo.axisSpace}
          />
        )}
        {scaleInfo?.axisLock && (
          <InfiniteAxisGuide pivot={scaleInfo.pivot3D} axis={scaleInfo.axisLock} />
        )}

        <OrbitControls
          ref={handleOrbitControlsRef}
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
