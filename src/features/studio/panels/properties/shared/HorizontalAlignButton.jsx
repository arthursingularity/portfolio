"use client";

import React, { useMemo } from "react";
import { Icon } from "@iconify/react";
import {
  computeHorizontalAlignmentUpdates,
  getHorizontalAlignmentUnits,
} from "@/three/transformMath";

/**
 * Botão reutilizável para alinhar horizontalmente colunas ou objetos selecionados lado a lado.
 */
export default function HorizontalAlignButton({
  targetItems = [],
  primaryItem = null,
  getUnitKey,
  targetRegistryRef,
  onUpdateTransform,
  onUpdateTransforms,
  disabledTitle = "Necessário 2 ou mais objetos/colunas para alinhar horizontalmente",
}) {
  const unitCount = useMemo(
    () => getHorizontalAlignmentUnits(targetItems, getUnitKey).length,
    [targetItems, getUnitKey]
  );

  const canAlign = unitCount >= 2;

  const handleAlign = () => {
    if (!canAlign) return;
    const updates = computeHorizontalAlignmentUpdates({
      items: targetItems,
      primaryItem,
      targetRegistry: targetRegistryRef?.current,
      getUnitKey,
    });
    if (updates.length === 0) return;

    if (onUpdateTransforms) {
      onUpdateTransforms(updates);
    } else if (updates.length === 1 && onUpdateTransform) {
      onUpdateTransform(updates[0].id, { position: updates[0].position });
    }
  };

  return (
    <button
      type="button"
      disabled={!canAlign}
      onClick={handleAlign}
      title={
        canAlign
          ? "Alinhar horizontalmente os objetos lado a lado"
          : disabledTitle
      }
      className="hidden w-full h-7 rounded bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-[11px] font-medium text-white transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
    >
      <Icon
        icon="lucide:align-horizontal-distribute-center"
        className="text-[13px] shrink-0 text-white/80"
      />
      <span>Alinhar horizontalmente</span>
    </button>
  );
}
