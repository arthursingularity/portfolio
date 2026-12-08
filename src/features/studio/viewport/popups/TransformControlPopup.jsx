"use client";

import React, { useMemo, useState } from "react";
import * as THREE from "three";
import { Icon } from "@iconify/react";
import { isItemMovementLocked } from "@/domain/warehouse/modelCapabilities";
import {
  computeHorizontalAlignmentUpdates,
  getHorizontalAlignmentUnits,
  getModelLocalCenter,
  getSelectionWorldCenter,
} from "@/three/transformMath";

function formatDegrees(rad) {
  let deg = Math.round(((rad || 0) * 180) / Math.PI);
  deg = ((deg % 360) + 360) % 360;
  return String(deg);
}

/**
 * TransformControlPopup - Manipulador Fixo de Posição e Rotação
 * Exibido no canto inferior direito do Cenário 3D sempre que 1 ou mais modelos estiverem selecionados.
 */
export default function TransformControlPopup({
  selectedItem,
  selectedItems = [],
  allItems = [],
  onUpdateTransform,
  onUpdateTransforms,
  targetRegistryRef,
  className = "",
}) {
  const activeItems = useMemo(
    () =>
      selectedItems && selectedItems.length > 0
        ? selectedItems
        : selectedItem
          ? [selectedItem]
          : [],
    [selectedItems, selectedItem]
  );

  const effectiveGroupItems = useMemo(() => {
    if (activeItems.length === 0) return [];
    const groupIds = new Set();
    activeItems.forEach((it) => {
      const gid = it.groupId || it.props?.groupId;
      if (gid) groupIds.add(gid);
    });

    if (groupIds.size === 0 || !allItems || allItems.length === 0) {
      return activeItems;
    }

    const map = new Map();
    activeItems.forEach((it) => map.set(it.id, it));
    allItems.forEach((it) => {
      const gid = it.groupId || it.props?.groupId;
      if (gid && groupIds.has(gid)) {
        map.set(it.id, it);
      }
    });
    return Array.from(map.values());
  }, [activeItems, allItems]);

  const primaryItem = selectedItem || activeItems[0] || null;
  const isMulti = activeItems.length > 1 || effectiveGroupItems.length > 1;

  const alignmentTargets = useMemo(
    () => (effectiveGroupItems.length > 0 ? effectiveGroupItems : activeItems),
    [effectiveGroupItems, activeItems]
  );

  const alignmentUnitCount = useMemo(
    () => getHorizontalAlignmentUnits(alignmentTargets).length,
    [alignmentTargets]
  );

  const [draft, setDraft] = useState({ field: null, value: "" });

  if (!primaryItem) return null;

  const derivedPosX = String(primaryItem.position ? primaryItem.position[0] : 0);
  const derivedPosY = String(primaryItem.position ? primaryItem.position[2] : 0);
  const derivedPosZ = String(primaryItem.position ? primaryItem.position[1] : 0);
  const derivedRotX = formatDegrees(primaryItem.rotation ? primaryItem.rotation[0] : 0);
  const derivedRotY = formatDegrees(primaryItem.rotation ? primaryItem.rotation[1] : 0);

  const getFieldValue = (field, derived) =>
    draft.field === field ? draft.value : derived;

  const isMovementLocked =
    activeItems.length > 0 && activeItems.every((it) => isItemMovementLocked(it));

  const applyPosition = (axisKey, newNum) => {
    if (isMovementLocked || isNaN(newNum)) return;
    const rounded = Math.round(newNum * 100) / 100;
    const axisIdx = axisKey === "x" ? 0 : axisKey === "y" ? 2 : 1;
    const currentVal = primaryItem.position ? primaryItem.position[axisIdx] : 0;
    const delta = rounded - currentVal;

    const targets = effectiveGroupItems.length > 0 ? effectiveGroupItems : activeItems;
    if (targets.length > 1 && onUpdateTransforms) {
      const updates = targets.map((it) => {
        const p = [...(it.position || [0, 0, 0])];
        p[axisIdx] = Math.round((p[axisIdx] + delta) * 100) / 100;
        return { id: it.id, position: p };
      });
      onUpdateTransforms(updates);
    } else {
      const p = [...(primaryItem.position || [0, 0, 0])];
      p[axisIdx] = rounded;
      onUpdateTransform(primaryItem.id, { position: p });
    }
  };

  const performRotation = (axis, deltaDeg) => {
    if (isMovementLocked) return;
    const deltaRad = (deltaDeg * Math.PI) / 180;
    if (Math.abs(deltaRad) < 1e-6) return;

    const targets = effectiveGroupItems.length > 0 ? effectiveGroupItems : activeItems;
    const pivotCenter = getSelectionWorldCenter(targets, targetRegistryRef?.current);
    const rotAxis =
      axis === "horizontal"
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(1, 0, 0);
    const deltaQuat = new THREE.Quaternion().setFromAxisAngle(rotAxis, deltaRad);

    const updates = targets.map((it) => {
      const node = targetRegistryRef?.current?.[it.id];
      const curPos = node
        ? node.position.clone()
        : new THREE.Vector3(it.position[0], it.position[1], it.position[2]);
      const curRot = it.rotation || [0, 0, 0];
      const curEuler = new THREE.Euler(curRot[0], curRot[1], curRot[2], "XYZ");
      const curQuat = new THREE.Quaternion().setFromEuler(curEuler);

      const localCenter = getModelLocalCenter(node, it);
      const itemWorldCenter = curPos
        .clone()
        .add(localCenter.clone().applyQuaternion(curQuat));

      const offset = itemWorldCenter.clone().sub(pivotCenter);
      offset.applyQuaternion(deltaQuat);
      const newWorldCenter = pivotCenter.clone().add(offset);

      const newQuat = deltaQuat.clone().multiply(curQuat);
      const newEuler = new THREE.Euler().setFromQuaternion(newQuat, "XYZ");
      const newPos = newWorldCenter
        .clone()
        .sub(localCenter.clone().applyQuaternion(newQuat));

      return {
        id: it.id,
        position: [
          Math.round(newPos.x * 10000) / 10000,
          Math.round(newPos.y * 10000) / 10000,
          Math.round(newPos.z * 10000) / 10000,
        ],
        rotation: [
          Math.round(newEuler.x * 10000) / 10000,
          Math.round(newEuler.y * 10000) / 10000,
          Math.round(newEuler.z * 10000) / 10000,
        ],
      };
    });

    if (targets.length > 1 && onUpdateTransforms) {
      onUpdateTransforms(updates);
    } else {
      onUpdateTransform(primaryItem.id, updates[0]);
    }
  };

  const applyRotationDegHorizontal = (newDegVal) => {
    const targetDeg = parseFloat(newDegVal);
    if (isNaN(targetDeg)) return;
    const targetRad = (targetDeg * Math.PI) / 180;
    const curRad = primaryItem.rotation ? primaryItem.rotation[1] : 0;
    performRotation("horizontal", ((targetRad - curRad) * 180) / Math.PI);
  };

  const applyRotationDegVertical = (newDegVal) => {
    const targetDeg = parseFloat(newDegVal);
    if (isNaN(targetDeg)) return;
    const targetRad = (targetDeg * Math.PI) / 180;
    const curRad = primaryItem.rotation ? primaryItem.rotation[0] : 0;
    performRotation("vertical", ((targetRad - curRad) * 180) / Math.PI);
  };

  const canAlignHorizontally = !isMovementLocked && alignmentUnitCount >= 2;

  const handleAlignHorizontally = () => {
    if (!canAlignHorizontally) return;
    const updates = computeHorizontalAlignmentUpdates({
      items: alignmentTargets,
      primaryItem,
      targetRegistry: targetRegistryRef?.current,
    });
    if (updates.length === 0) return;
    if (onUpdateTransforms) {
      onUpdateTransforms(updates);
    } else if (updates.length === 1 && onUpdateTransform) {
      onUpdateTransform(updates[0].id, { position: updates[0].position });
    }
  };

  // Preserved reference helper for ground snapping if needed in future UI actions
  void isMulti;

  const positionAxes = [
    {
      field: "x",
      label: "X",
      derived: derivedPosX,
      labelClass: "text-red-400",
      borderClass: "focus-within:border-red-500/50",
    },
    {
      field: "y",
      label: "Y",
      derived: derivedPosY,
      labelClass: "text-emerald-400",
      borderClass: "focus-within:border-emerald-500/50",
    },
    {
      field: "z",
      label: "Z",
      derived: derivedPosZ,
      labelClass: "text-blue-400",
      borderClass: "focus-within:border-blue-500/50",
    },
  ];

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`relative z-30 select-none bg-[#121215]/95 backdrop-blur-md border border-white/[0.08] shadow-2xl rounded-md p-2.5 pt-2 flex flex-col space-y-2.5 w-[270px] ${className}`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-1">
          <span className="text-[11px] font-semibold text-white/90 truncate">
            Mover / Rotacionar
          </span>
        </div>
        {isMovementLocked && (
          <span className="text-[10px] font-mono text-neutral-500">
            Fixo (Porta-Paletes)
          </span>
        )}
      </div>

      <div className="h-[1px] w-auto bg-neutral-700/70" />

      <div
        className={`flex flex-col space-y-2 ${
          isMovementLocked ? "opacity-40 pointer-events-none select-none" : ""
        }`}
      >
        <div className="flex items-center space-x-1">
          <Icon icon="basil:move-outline" className="text-[17px] text-neutral-300" />
          <span className="text-[12px] text-neutral-400">Mover</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 font-mono">
          {positionAxes.map((ax) => (
            <div
              key={ax.field}
              className={`flex items-center bg-[#0a0a0c] border border-white/[0.08] ${ax.borderClass} rounded px-1.5 py-1.5 text-[11px]`}
            >
              <span
                className={`text-[10px] font-bold mr-1 ${ax.labelClass} select-none`}
              >
                {ax.label}
              </span>
              <input
                type="number"
                step="0.025"
                value={getFieldValue(ax.field, ax.derived)}
                onFocus={() => setDraft({ field: ax.field, value: ax.derived })}
                onChange={(e) => {
                  setDraft({ field: ax.field, value: e.target.value });
                  const val = parseFloat(e.target.value);
                  if (!isNaN(val)) applyPosition(ax.field, val);
                }}
                onBlur={() => {
                  const val = parseFloat(draft.value);
                  if (draft.field === ax.field && !isNaN(val)) {
                    applyPosition(ax.field, val);
                  }
                  setDraft({ field: null, value: "" });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                className="w-full bg-transparent text-white outline-none text-right font-mono"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="h-[1px] w-auto bg-neutral-700/70" />

      <div
        className={`flex flex-col space-y-2 ${
          isMovementLocked ? "opacity-40 pointer-events-none select-none" : ""
        }`}
      >
        <div className="flex items-center space-x-1">
          <Icon icon="basil:refresh-solid" className="text-[17px] text-neutral-300" />
          <span className="text-[12px] text-neutral-400">Rotação</span>
        </div>

        <div className="flex flex-col space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-neutral-400 font-medium">
              Horizontal
            </span>
          </div>
          <div className="flex items-center gap-1 font-mono">
            <button
              type="button"
              onClick={() => performRotation("horizontal", -90)}
              title="Girar 90° horizontalmente"
              className="flex-1 py-1.5 rounded bg-neutral-700/70 text-[11px] font-mono text-white buttonHover flex items-center justify-center gap-1"
            >
              <Icon icon="lucide:rotate-ccw" className="text-[12px] mr-[2px]" />
              90°
            </button>

            <div className="flex-[1.2] flex items-center bg-[#0a0a0c] border border-white/[0.08] focus-within:border-white/25 rounded px-1.5 py-1.5 text-[11px] font-mono">
              <input
                type="number"
                step="15"
                value={getFieldValue("rotY", derivedRotY)}
                onFocus={() => setDraft({ field: "rotY", value: derivedRotY })}
                onChange={(e) => {
                  setDraft({ field: "rotY", value: e.target.value });
                  const val = parseFloat(e.target.value);
                  if (!isNaN(val)) applyRotationDegHorizontal(val);
                }}
                onBlur={() => {
                  const val = parseFloat(draft.value);
                  if (draft.field === "rotY" && !isNaN(val)) {
                    applyRotationDegHorizontal(val);
                  }
                  setDraft({ field: null, value: "" });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                className="w-full bg-transparent text-white outline-none text-center font-mono"
              />
              <span className="text-white/30 text-[10px] select-none">°</span>
            </div>

            <button
              type="button"
              onClick={() => performRotation("horizontal", 180)}
              title="Girar 180° horizontalmente"
              className="flex-1 py-1.5 rounded bg-neutral-700/70 text-[11px] font-mono text-white buttonHover flex items-center justify-center gap-1"
            >
              <Icon icon="lucide:rotate-ccw" className="text-[12px] mr-[2px]" />
              180°
            </button>
          </div>
        </div>

        <div className="flex flex-col space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-neutral-400 font-medium">
              Vertical
            </span>
          </div>
          <div className="flex items-center gap-1 font-mono">
            <button
              type="button"
              onClick={() => performRotation("vertical", 90)}
              title="Girar 90° verticalmente"
              className="flex-1 py-1.5 rounded bg-neutral-700/70 text-[11px] font-mono text-white buttonHover flex items-center justify-center gap-1"
            >
              <Icon icon="lucide:rotate-cw" className="text-[12px] mr-[2px]" />
              90°
            </button>

            <div className="flex-[1.2] flex items-center bg-[#0a0a0c] border border-white/[0.08] focus-within:border-white/25 rounded px-1.5 py-1.5 text-[11px] font-mono">
              <input
                type="number"
                step="15"
                value={getFieldValue("rotX", derivedRotX)}
                onFocus={() => setDraft({ field: "rotX", value: derivedRotX })}
                onChange={(e) => {
                  setDraft({ field: "rotX", value: e.target.value });
                  const val = parseFloat(e.target.value);
                  if (!isNaN(val)) applyRotationDegVertical(val);
                }}
                onBlur={() => {
                  const val = parseFloat(draft.value);
                  if (draft.field === "rotX" && !isNaN(val)) {
                    applyRotationDegVertical(val);
                  }
                  setDraft({ field: null, value: "" });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                className="w-full bg-transparent text-white outline-none text-center font-mono"
              />
              <span className="text-white/30 text-[10px] select-none">°</span>
            </div>

            <button
              type="button"
              onClick={() => performRotation("vertical", 180)}
              title="Girar 180° verticalmente"
              className="flex-1 py-1.5 rounded bg-neutral-700/70 text-[11px] font-mono text-white buttonHover flex items-center justify-center gap-1"
            >
              <Icon icon="lucide:rotate-cw" className="text-[12px] mr-[2px]" />
              180°
            </button>
          </div>
        </div>
      </div>

      <div className="h-[1px] w-auto bg-neutral-700/70" />

      <button
        type="button"
        disabled={!canAlignHorizontally}
        onClick={handleAlignHorizontally}
        title={
          canAlignHorizontally
            ? "Alinhar objetos selecionados lado a lado horizontalmente"
            : "Selecione 2 ou mais objetos para alinhar horizontalmente"
        }
        className={`w-full py-1.5 px-2 rounded border border-white/[0.08] text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
          canAlignHorizontally
            ? "bg-neutral-700/70 text-white buttonHover cursor-pointer"
            : "bg-neutral-800/50 text-neutral-500 opacity-50 cursor-not-allowed"
        }`}
      >
        <Icon
          icon="lucide:align-horizontal-distribute-center"
          className="text-[13px] shrink-0"
        />
        <span>Alinhar horizontalmente</span>
      </button>
    </div>
  );
}
