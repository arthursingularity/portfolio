"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { isModelResizable } from "@/domain/warehouse/modelCapabilities";
import {
  loadProjectNameFromStorage,
  persistProjectNameToStorage,
} from "@/state/sceneStorage";
import { useSectorStudioStore } from "@/state/useSectorStudioStore";
import { useProjectFileTransfer } from "./hooks/useProjectFileTransfer";
import { useStudioShortcuts } from "./hooks/useStudioShortcuts";
import StudioMenuBar from "./panels/StudioMenuBar";
import SceneOutlinerPanel from "./panels/outliner/SceneOutlinerPanel";
import PropertiesPanel from "./panels/properties/PropertiesPanel";
import FileDropOverlay from "./panels/shared/FileDropOverlay";
import StatusToast from "./panels/shared/StatusToast";
import ViewportCanvas from "./viewport/ViewportCanvas";
import ViewportFpsBadge from "./viewport/overlays/ViewportFpsBadge";
import ViewportStatusBar from "./viewport/overlays/ViewportStatusBar";
import ViewportToolbar from "./viewport/overlays/ViewportToolbar";
import FloorMarkingPopup from "./viewport/popups/FloorMarkingPopup";
import TransformControlPopup from "./viewport/popups/TransformControlPopup";

const CELL_SIZE = 1;

/**
 * Orquestrador principal do Sector Studio 3D (Barra superior, Viewport 3D, Outliner e Inspetor de Propriedades).
 */
export default function SectorStudioWorkspace() {
  const [gridVisible, setGridVisible] = useState(true);
  const [axisLock, setAxisLock] = useState(null);
  const [isModalGrab, setIsModalGrab] = useState(false);
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [projectName, setProjectName] = useState(() =>
    loadProjectNameFromStorage("33")
  );

  const controlsRef = useRef(null);
  const exportGroupRef = useRef(null);
  const viewportRef = useRef(null);
  const targetRegistryRef = useRef({});

  useEffect(() => {
    persistProjectNameToStorage(projectName);
  }, [projectName]);

  const {
    items,
    selectedId,
    selectedIds,
    setSelectedId,
    setSelectedIds,
    selectedItem,
    selectedItems,
    transformMode,
    setTransformMode,
    snapToGrid,
    addItem,
    updateTransform,
    updateTransforms,
    updateProps,
    updatePropsMany,
    updateName,
    duplicateItem,
    multiplyColumns,
    joinItems,
    separateItem,
    separateMisgroupedGroups,
    removeItem,
    toggleVisibility,
    toggleMainFloor,
    loadTemplate,
    loadProject,
    undo,
    redo,
    copyItem,
    pasteItem,
  } = useSectorStudioStore(projectName);

  const {
    saveStatus,
    saveMessage,
    isDraggingFile,
    fileInputRef,
    triggerImportProject,
    handleImportFile,
    handleSaveScene,
    dragHandlers,
  } = useProjectFileTransfer({
    exportGroupRef,
    items,
    projectName,
    setProjectName,
    loadProject,
  });

  useEffect(() => {
    if (transformMode !== "size") return;
    const activeTargets =
      selectedItems && selectedItems.length > 0
        ? selectedItems
        : selectedItem
          ? [selectedItem]
          : [];
    const canScale =
      activeTargets.length > 0 &&
      activeTargets.every((it) => isModelResizable(it));
    if (!canScale) {
      setTransformMode("select");
    }
  }, [selectedItem, selectedItems, transformMode, setTransformMode]);

  const handleSetTransformMode = useCallback(
    (mode) => {
      setTransformMode(mode);
      setIsModalGrab(false);
      setAxisLock(null);
    },
    [setTransformMode]
  );

  useStudioShortcuts({
    items,
    selectedId,
    selectedIds,
    selectedItem,
    selectedItems,
    transformMode,
    setTransformMode,
    axisLock,
    setAxisLock,
    isModalGrab,
    setIsModalGrab,
    setIsAddMenuOpen,
    setSelectedId,
    setSelectedIds,
    undo,
    redo,
    copyItem,
    pasteItem,
    joinItems,
    duplicateItem,
    removeItem,
    updateTransform,
    updateTransforms,
    onSaveScene: handleSaveScene,
    onImportProject: triggerImportProject,
  });

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const preventContextMenu = (e) => e.preventDefault();
    el.addEventListener("contextmenu", preventContextMenu);
    return () => el.removeEventListener("contextmenu", preventContextMenu);
  }, []);

  const setCameraView = useCallback((viewType) => {
    if (!controlsRef.current) return;
    const controls = controlsRef.current;
    const camera = controls.object;

    switch (viewType) {
      case "top":
        camera.position.set(0, 24, 0.001);
        controls.target.set(0, 0, 0);
        break;
      case "front":
        camera.position.set(0, 6, 22);
        controls.target.set(0, 0, 0);
        break;
      case "side":
        camera.position.set(22, 6, 0);
        controls.target.set(0, 0, 0);
        break;
      case "isometric":
      default:
        camera.position.set(12, 10, 14);
        controls.target.set(0, 1.2, 0);
        break;
    }
    camera.updateProjectionMatrix();
    controls.update();
  }, []);

  const handleResetCamera = useCallback(() => {
    setCameraView("isometric");
  }, [setCameraView]);

  const registerControls = useCallback((node) => {
    controlsRef.current = node;
  }, []);

  const handleOutlinerSelect = useCallback(
    (id, isMulti) => {
      if (Array.isArray(id)) {
        setSelectedIds(id);
      } else {
        setSelectedId(id, isMulti);
      }
      setTransformMode("translate");
    },
    [setSelectedIds, setSelectedId, setTransformMode]
  );

  const handleOutlinerSelectMultiple = useCallback(
    (ids) => {
      setSelectedIds(ids);
      setTransformMode("translate");
    },
    [setSelectedIds, setTransformMode]
  );

  const activeMarkingFloor =
    selectedItem?.type === "floor"
      ? selectedItem
      : selectedItems?.find((it) => it.type === "floor");

  return (
    <div
      {...dragHandlers}
      className="relative w-screen h-screen overflow-hidden bg-[#111115] flex flex-col font-sans"
    >
      <StudioMenuBar
        onImportProject={triggerImportProject}
        onNewProject={loadTemplate}
        onUndo={undo}
        onRedo={redo}
        onCopy={() => {
          if (selectedIds.length > 0 || selectedId) copyItem(selectedId);
        }}
        onPaste={pasteItem}
        onDuplicate={() => {
          if (selectedIds.length > 0 || selectedId) duplicateItem(selectedId);
        }}
        onDelete={() => {
          if (selectedIds.length > 0 || selectedId) removeItem(selectedId);
        }}
        onExportGlb={() => handleSaveScene()}
        onResetCamera={handleResetCamera}
        gridVisible={gridVisible}
        setGridVisible={setGridVisible}
        onSelectAll={() =>
          setSelectedIds(
            items.filter((it) => it.type !== "floor" && !it.hidden).map((it) => it.id)
          )
        }
        onDeselectAll={() => setSelectedId(null)}
      />

      <div className="flex-1 min-h-0 p-2 pt-2 grid grid-cols-[1fr_310px] grid-rows-[1fr_1fr] gap-2">
        <div
          ref={viewportRef}
          className="row-span-2 col-start-1 relative w-full h-full min-w-0 min-h-0 rounded-lg overflow-hidden border border-white/[0.08] bg-[#18181b]"
        >
          <ViewportToolbar
            transformMode={transformMode}
            setTransformMode={handleSetTransformMode}
            selectedItem={selectedItem}
            selectedItems={selectedItems}
            onResetCamera={handleResetCamera}
            onAddItem={addItem}
            onJoinModels={joinItems}
            onDelete={() => {
              if (selectedIds.length > 0 || selectedId) removeItem(selectedId);
            }}
            onUndo={undo}
            onRedo={redo}
            isAddMenuOpen={isAddMenuOpen}
            setIsAddMenuOpen={setIsAddMenuOpen}
          />

          <ViewportFpsBadge />

          <ViewportStatusBar cellSize={CELL_SIZE} />

          <ViewportCanvas
            cellSize={CELL_SIZE}
            sectionSize={5}
            gridVisible={gridVisible}
            items={items}
            selectedId={selectedId}
            selectedIds={selectedIds}
            selectedItems={selectedItems}
            onSelect={setSelectedId}
            setSelectedIds={setSelectedIds}
            onUpdateTransform={updateTransform}
            onUpdateTransforms={updateTransforms}
            onUpdateProps={updateProps}
            transformMode={transformMode}
            setTransformMode={handleSetTransformMode}
            axisLock={axisLock}
            setAxisLock={setAxisLock}
            isModalGrab={isModalGrab}
            setIsModalGrab={setIsModalGrab}
            snapToGrid={snapToGrid}
            onRegisterControls={registerControls}
            exportGroupRef={exportGroupRef}
            targetRegistryRef={targetRegistryRef}
            projectName={projectName}
          />

          {(selectedId || (selectedIds && selectedIds.length > 0)) && (
            <div className="absolute bottom-1 right-1 z-30 flex flex-col space-y-1.5 items-end pointer-events-none">
              {activeMarkingFloor?.props?.markingMode && (
                <div className="pointer-events-auto">
                  <FloorMarkingPopup
                    item={activeMarkingFloor}
                    onUpdateProps={updateProps}
                  />
                </div>
              )}
              <div className="pointer-events-auto">
                <TransformControlPopup
                  selectedItem={selectedItem}
                  selectedItems={selectedItems}
                  allItems={items}
                  onUpdateTransform={updateTransform}
                  onUpdateTransforms={updateTransforms}
                  targetRegistryRef={targetRegistryRef}
                />
              </div>
            </div>
          )}
        </div>

        <div className="col-start-2 row-start-1 relative w-full h-full min-h-0 min-w-0 rounded-lg overflow-hidden border border-white/[0.08] bg-[#1e1e21] flex flex-col">
          <SceneOutlinerPanel
            items={items}
            selectedId={selectedId}
            selectedIds={selectedIds}
            onSelect={handleOutlinerSelect}
            onSelectMultiple={handleOutlinerSelectMultiple}
            onToggleVisibility={toggleVisibility}
            onUpdateName={updateName}
            onUpdateProps={updateProps}
            onToggleMainFloor={toggleMainFloor}
            projectName={projectName}
            setProjectName={setProjectName}
          />
        </div>

        <div className="col-start-2 row-start-2 relative w-full h-full min-h-0 min-w-0 rounded-lg overflow-hidden border border-white/[0.08] bg-[#1e1e21] flex flex-col">
          <PropertiesPanel
            item={selectedItem}
            selectedItems={selectedItems}
            items={items}
            onUpdateProps={updateProps}
            onUpdatePropsMany={updatePropsMany}
            onUpdateTransform={updateTransform}
            onUpdateTransforms={updateTransforms}
            onMultiplyColumns={multiplyColumns}
            onSeparateItem={separateItem}
            onSeparateMisgrouped={separateMisgroupedGroups}
            targetRegistryRef={targetRegistryRef}
          />
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleImportFile(file);
        }}
      />

      <FileDropOverlay visible={isDraggingFile} />

      <StatusToast status={saveStatus} message={saveMessage} />
    </div>
  );
}
