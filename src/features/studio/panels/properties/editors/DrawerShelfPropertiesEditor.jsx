"use client";

import React, { useMemo, useState } from "react";
import { getDrawerLayoutMode } from "@/domain/warehouse/drawerShelfConfig";
import {
  createColumnClusterUnitKeyGetter,
  getHorizontalAlignmentUnits,
  getItemsInSameGroupOrParent,
} from "@/three/transformMath";
import HorizontalAlignButton from "../shared/HorizontalAlignButton";
import SeparateGroupButton from "../shared/SeparateGroupButton";

const DRAWER_QUICK_COLORS = [
  { label: "Preto", hex: "#26272B" },
  { label: "Azul", hex: "#1d4ed8" },
  { label: "Verde", hex: "#15803d" },
];

const VAGA_OPTIONS = [
  {
    key: "0",
    mode: "none",
    label: "1 Vaga",
    patch: { dividers: 0, dividerType: "none", compartments: ["D1"] },
  },
  {
    key: "1",
    mode: "1_div",
    label: "2 Vagas",
    patch: { dividers: 1, dividerType: "1_div", compartments: ["D1", "D2"] },
  },
  {
    key: "2_long",
    mode: "3_vagas",
    label: "3 Vagas",
    patch: { dividers: 2, dividerType: "2_long", compartments: ["D1", "D2", "D3"] },
  },
  {
    key: "cross",
    mode: "cross",
    label: "4 Vagas",
    patch: {
      dividers: 2,
      dividerType: "cross",
      compartments: ["D1", "D2", "D3", "D4"],
    },
  },
];

/**
 * Editor de propriedades para Gavetas GG em Gaiola Metálica (colunas, divisórias e cor).
 */
export default function DrawerShelfPropertiesEditor({
  item,
  selectedItems = [],
  items,
  onUpdateProps,
  onUpdateTransform,
  onUpdateTransforms,
  onMultiplyColumns,
  onSeparateMisgrouped,
  targetRegistryRef,
}) {
  const tierNumber = Number(item.props?.tierIndex ?? 0) + 1;
  const activeMode = getDrawerLayoutMode(item.props);
  const currentColor = item.props?.color || "#26272B";

  const shelfDrawers = useMemo(
    () => getItemsInSameGroupOrParent(items, item, "drawer_g"),
    [items, item]
  );

  const columnKeyGetter = useMemo(
    () => createColumnClusterUnitKeyGetter(shelfDrawers, 0.15),
    [shelfDrawers]
  );

  const shelfColumnCount = useMemo(
    () => getHorizontalAlignmentUnits(shelfDrawers, columnKeyGetter).length,
    [shelfDrawers, columnKeyGetter]
  );

  const isMultiColumnShelf = shelfColumnCount >= 2;
  const alignTargetItems = isMultiColumnShelf ? shelfDrawers : selectedItems;
  const alignUnitKey = isMultiColumnShelf ? columnKeyGetter : undefined;

  const currentDrawerColumns = useMemo(() => {
    const parentId = item.parentFolderId || item.props?.parentFolderId;
    if (!parentId) return 1;
    const colIndices = new Set();
    items.forEach((it) => {
      if (
        it.type === "drawer_g" &&
        (it.parentFolderId || it.props?.parentFolderId) === parentId
      ) {
        colIndices.add(Number(it.props?.colIndex ?? 0));
      }
    });
    return Math.max(1, colIndices.size);
  }, [items, item.parentFolderId, item.props?.parentFolderId]);

  const [prevSyncKey, setPrevSyncKey] = useState(`${item.id}:${currentDrawerColumns}`);
  const [drawerMultiplier, setDrawerMultiplier] = useState(currentDrawerColumns);

  const syncKey = `${item.id}:${currentDrawerColumns}`;
  if (syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    setDrawerMultiplier(currentDrawerColumns);
  }

  const handleApplyColumns = () => {
    const clampedCols = Math.max(1, Math.min(4, Math.round(Number(drawerMultiplier) || 1)));
    setDrawerMultiplier(clampedCols);
    onMultiplyColumns?.(item.id, clampedCols);
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-white/[0.03] border border-white/[0.06]">
        <span className="text-[11px] text-white/55">Posição na Gaiola</span>
        <span className="text-[11px] font-mono font-semibold text-white">
          Nível {tierNumber} de 5
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">
          Cor da Gaveta
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {DRAWER_QUICK_COLORS.map((swatch) => {
            const active = currentColor.toLowerCase() === swatch.hex.toLowerCase();
            return (
              <button
                key={swatch.hex}
                type="button"
                onClick={() => onUpdateProps(item.id, { color: swatch.hex })}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded border text-[11px] transition-colors cursor-pointer ${
                  active
                    ? "bg-white/[0.12] border-white/50 text-white font-medium"
                    : "bg-white/[0.03] border-white/[0.08] text-white/65 hover:border-white/25"
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/25"
                  style={{ backgroundColor: swatch.hex }}
                />
                <span>{swatch.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">
          Colunas da Prateleira (1–4)
        </span>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={1}
            max={4}
            value={drawerMultiplier}
            onChange={(e) => setDrawerMultiplier(e.target.value)}
            className="w-20 h-7 bg-[#121214] border border-white/10 rounded px-2 text-xs font-mono text-white outline-none focus:border-white/30"
          />
          <button
            type="button"
            onClick={handleApplyColumns}
            className="flex-1 h-7 rounded bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-[11px] font-medium text-white transition-colors cursor-pointer"
          >
            Alterar
          </button>
        </div>
        <HorizontalAlignButton
          targetItems={alignTargetItems}
          primaryItem={item}
          getUnitKey={alignUnitKey}
          targetRegistryRef={targetRegistryRef}
          onUpdateTransform={onUpdateTransform}
          onUpdateTransforms={onUpdateTransforms}
          disabledTitle="Necessário 2 ou mais colunas ou prateleiras selecionadas para alinhar"
        />
        <SeparateGroupButton
          items={items}
          item={item}
          onSeparateMisgrouped={onSeparateMisgrouped}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">
          Número de Vagas (Divisórias)
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {VAGA_OPTIONS.map((vaga) => {
            const active = activeMode === vaga.mode;
            return (
              <button
                key={vaga.key}
                type="button"
                onClick={() => onUpdateProps(item.id, vaga.patch)}
                className={`py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-white text-black border-white"
                    : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:bg-white/[0.08]"
                }`}
              >
                {vaga.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
