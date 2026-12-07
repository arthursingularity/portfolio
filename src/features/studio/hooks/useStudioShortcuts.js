"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import {
  isItemMovementLocked,
  isModelResizable,
} from "@/domain/warehouse/modelCapabilities";

const NUDGE_STEP_METERS = 0.025;

function roundCoord(value) {
  return Math.round(value * 10000) / 10000;
}

/**
 * Registra atalhos globais de teclado no estilo Blender (G/R/S/W/X/Y/Z, Shift+A, Ctrl+Z/Y/C/V/D/J/S/O/A, Esc e setas).
 */
export function useStudioShortcuts(params) {
  const latestRef = useRef(params);

  useLayoutEffect(() => {
    latestRef.current = params;
  });

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }

      const {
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
        onSaveScene,
        onImportProject,
      } = latestRef.current;

      const keyLower = e.key.toLowerCase();
      const hasCtrlOrMeta = e.ctrlKey || e.metaKey;
      const activeTargets =
        selectedItems && selectedItems.length > 0
          ? selectedItems
          : selectedItem
            ? [selectedItem]
            : [];
      const hasSelection = selectedIds.length > 0 || Boolean(selectedId);

      if (hasCtrlOrMeta && keyLower === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if (hasCtrlOrMeta && keyLower === "y") {
        e.preventDefault();
        redo();
        return;
      }

      if (hasCtrlOrMeta && keyLower === "c") {
        if (hasSelection) {
          e.preventDefault();
          copyItem(selectedId);
        }
        return;
      }

      if (hasCtrlOrMeta && keyLower === "v") {
        e.preventDefault();
        pasteItem();
        return;
      }

      if (hasCtrlOrMeta && keyLower === "j") {
        e.preventDefault();
        joinItems();
        return;
      }

      if (hasCtrlOrMeta && (keyLower === "s" || keyLower === "e")) {
        e.preventDefault();
        onSaveScene();
        return;
      }

      if (hasCtrlOrMeta && keyLower === "o") {
        e.preventDefault();
        onImportProject();
        return;
      }

      if (hasCtrlOrMeta && keyLower === "a") {
        e.preventDefault();
        setSelectedIds(
          items.filter((it) => it.type !== "floor" && !it.hidden).map((it) => it.id)
        );
        return;
      }

      if ((e.shiftKey || hasCtrlOrMeta) && keyLower === "d") {
        e.preventDefault();
        if (hasSelection) {
          duplicateItem(selectedId);
        }
        return;
      }

      if (e.shiftKey && keyLower === "a") {
        e.preventDefault();
        setIsAddMenuOpen(true);
        return;
      }

      if (keyLower === "w" || keyLower === "b") {
        e.preventDefault();
        setTransformMode("select");
        setIsModalGrab(false);
        setAxisLock(null);
        return;
      }

      if (keyLower === "g" || keyLower === "t") {
        e.preventDefault();
        setTransformMode("translate");
        setIsModalGrab(false);
        setAxisLock(null);
        return;
      }

      if (keyLower === "r") {
        e.preventDefault();
        setTransformMode("rotate");
        setIsModalGrab(false);
        setAxisLock(null);
        return;
      }

      if (keyLower === "s" && !hasCtrlOrMeta && !e.shiftKey) {
        const canScale =
          activeTargets.length > 0 &&
          activeTargets.every((it) => isModelResizable(it));
        if (canScale) {
          e.preventDefault();
          setIsModalGrab(false);
          setTransformMode("size");
          setAxisLock(null);
        }
        return;
      }

      if (
        (keyLower === "x" || keyLower === "y" || keyLower === "z") &&
        !hasCtrlOrMeta &&
        !e.shiftKey
      ) {
        const hasMovable = activeTargets.some((it) => !isItemMovementLocked(it));
        if (hasMovable && (transformMode === "translate" || isModalGrab)) {
          e.preventDefault();
          if (!isModalGrab) {
            setTransformMode("translate");
            setIsModalGrab(true);
            setAxisLock(keyLower);
          }
        }
        return;
      }

      if (
        (e.key === "ArrowUp" ||
          e.key === "ArrowDown" ||
          e.key === "ArrowLeft" ||
          e.key === "ArrowRight") &&
        transformMode === "translate" &&
        hasSelection
      ) {
        const movableTargets = activeTargets.filter(
          (it) => !isItemMovementLocked(it)
        );
        if (movableTargets.length === 0) return;

        e.preventDefault();
        let deltaX = 0;
        let deltaY = 0;
        let deltaZ = 0;

        if (axisLock === "x") {
          deltaX =
            e.key === "ArrowRight" || e.key === "ArrowUp"
              ? NUDGE_STEP_METERS
              : -NUDGE_STEP_METERS;
        } else if (axisLock === "y") {
          deltaZ =
            e.key === "ArrowUp" || e.key === "ArrowRight"
              ? NUDGE_STEP_METERS
              : -NUDGE_STEP_METERS;
        } else if (axisLock === "z") {
          deltaY =
            e.key === "ArrowUp" || e.key === "ArrowRight"
              ? NUDGE_STEP_METERS
              : -NUDGE_STEP_METERS;
        } else {
          if (e.key === "ArrowLeft") deltaX = -NUDGE_STEP_METERS;
          if (e.key === "ArrowRight") deltaX = NUDGE_STEP_METERS;
          if (e.key === "ArrowUp") deltaZ = -NUDGE_STEP_METERS;
          if (e.key === "ArrowDown") deltaZ = NUDGE_STEP_METERS;
        }

        if (movableTargets.length > 1) {
          updateTransforms(
            movableTargets.map((it) => ({
              id: it.id,
              position: [
                roundCoord((it.position?.[0] || 0) + deltaX),
                roundCoord((it.position?.[1] || 0) + deltaY),
                roundCoord((it.position?.[2] || 0) + deltaZ),
              ],
            }))
          );
        } else {
          const single = movableTargets[0];
          updateTransform(single.id, {
            position: [
              roundCoord((single.position?.[0] || 0) + deltaX),
              roundCoord((single.position?.[1] || 0) + deltaY),
              roundCoord((single.position?.[2] || 0) + deltaZ),
            ],
          });
        }
        return;
      }

      if (e.key === "Delete" || e.key === "Backspace") {
        if (hasSelection) {
          removeItem(selectedId);
        }
        return;
      }

      if (e.key === "Escape") {
        if (axisLock !== null) {
          e.preventDefault();
          setAxisLock(null);
        } else {
          setSelectedId(null);
          setSelectedIds([]);
          setIsAddMenuOpen(false);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
