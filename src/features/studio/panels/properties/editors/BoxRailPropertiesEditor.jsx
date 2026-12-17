"use client";

import React, { useMemo, useState } from "react";
import { BOX_PALETTE_COLORS, DEFAULT_BOX_COLOR } from "@/domain/warehouse/crateCatalog";
import { getItemsInSameGroupOrParent } from "@/three/transformMath";
import AddressTypeToggle from "../shared/AddressTypeToggle";
import HorizontalAlignButton from "../shared/HorizontalAlignButton";
import SeparateGroupButton from "../shared/SeparateGroupButton";

const CRATE_LEVEL_OPTIONS = [0, 1, 2, 3, 4, 5, 6];

/**
 * Editor de propriedades para Caixas Plásticas com Trilho, Varal e Duplicação em Colunas.
 */
export default function BoxRailPropertiesEditor({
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
  const [boxMultiplier, setBoxMultiplier] = useState(1);

  const currentCount = Math.min(
    6,
    Math.max(0, Number(item.props?.maxHeight ?? item.props?.count ?? 6))
  );
  const hasRail = Boolean(item.props?.rail || item.props?.trilho);
  const hasVaral = Boolean(hasRail && (item.props?.varal || item.props?.showVaral));
  const hasDoubleRail = Boolean(item.props?.doubleRail || item.props?.trilhoDuplo);

  const boxGroupItems = useMemo(
    () => getItemsInSameGroupOrParent(items, item, "box"),
    [items, item]
  );
  const boxGroupCount = boxGroupItems.length;

  const isMultiColumnGroup = boxGroupCount >= 2;
  const alignTargetItems = isMultiColumnGroup ? boxGroupItems : selectedItems;
  const alignUnitKey = useMemo(
    () => (isMultiColumnGroup ? (it) => `item:${it.id}` : undefined),
    [isMultiColumnGroup]
  );

  const boxMode = item.props?.boxMode === "conjunto" ? "conjunto" : "avulso";
  const columnCount =
    boxMode === "conjunto"
      ? Math.max(1, parseInt(item.props?.columnCount, 10) || 1)
      : 1;

  const isBoxMultiplied = Boolean(
    item.isMultiplied ||
      item.props?.isMultiplied ||
      boxGroupCount > 1 ||
      columnCount > 1 ||
      item.props?.connectedLeft ||
      item.props?.connectedRight
  );

  const rawSelectedColors = item.props?.selectedColors;
  const rawBoxColor = item.props?.boxColor;
  const rawBoxColors = item.props?.boxColors;

  const selectedColors = useMemo(() => {
    if (Array.isArray(rawSelectedColors) && rawSelectedColors.length > 0) {
      return rawSelectedColors;
    }
    return [rawBoxColor || DEFAULT_BOX_COLOR];
  }, [rawSelectedColors, rawBoxColor]);

  const perBoxColors = useMemo(() => {
    if (Array.isArray(rawBoxColors) && rawBoxColors.length === 6) {
      return rawBoxColors;
    }
    return Array.from({ length: 6 }, (_, i) => selectedColors[i % selectedColors.length]);
  }, [rawBoxColors, selectedColors]);

  const handleCountSelect = (lvl) => {
    if (lvl === 0 && !hasRail) {
      onUpdateProps(item.id, {
        maxHeight: 0,
        count: 0,
        rail: true,
        trilho: true,
      });
      return;
    }
    onUpdateProps(item.id, { maxHeight: lvl, count: lvl });
  };

  const handleToggleColor = (hex) => {
    const exists = selectedColors.some((c) => c.toLowerCase() === hex.toLowerCase());
    let nextColors;
    if (exists) {
      if (selectedColors.length === 1) return;
      nextColors = selectedColors.filter((c) => c.toLowerCase() !== hex.toLowerCase());
    } else {
      nextColors = [...selectedColors, hex];
    }
    onUpdateProps(item.id, {
      selectedColors: nextColors,
      boxColors: null,
      boxColor: nextColors[0],
    });
  };

  const handlePerBoxColorChange = (boxIdx, hex) => {
    const nextBoxColors = [...perBoxColors];
    nextBoxColors[boxIdx] = hex;
    onUpdateProps(item.id, { boxColors: nextBoxColors });
  };

  const handleMultiply = () => {
    const cols = Math.max(1, Math.min(200, Math.round(Number(boxMultiplier) || 1)));
    onMultiplyColumns?.(item.id, cols);
  };

  return (
    <div className="flex flex-col gap-3.5">
      <AddressTypeToggle
        value={item.props?.addressType || "F"}
        onChange={(val) => onUpdateProps(item.id, { addressType: val })}
      />

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">
          Modo do Objeto
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (boxMode !== "avulso") {
                onUpdateProps(item.id, { boxMode: "avulso" });
              }
            }}
            className={`px-2 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
              boxMode === "avulso"
                ? "bg-white text-black border-white"
                : "bg-white/[0.04] border-white/[0.08] text-white/70 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            Avulso
          </button>
          <button
            type="button"
            onClick={() => {
              if (boxMode !== "conjunto") {
                onUpdateProps(item.id, { boxMode: "conjunto" });
              }
            }}
            className={`px-2 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
              boxMode === "conjunto"
                ? "bg-white text-black border-white"
                : "bg-white/[0.04] border-white/[0.08] text-white/70 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            Conjunto
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">
          Quantidade de Caixas
        </span>
        <div className="grid grid-cols-7 gap-1">
          {CRATE_LEVEL_OPTIONS.map((lvl) => {
            const active = currentCount === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => handleCountSelect(lvl)}
                className={`py-1.5 rounded border text-xs font-mono transition-colors cursor-pointer ${
                  active
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:bg-white/[0.08]"
                }`}
              >
                {lvl}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">
          Estrutura do Trilho
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          <label className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-white/[0.03] border border-white/[0.08] text-[11px] text-white/75 cursor-pointer">
            <input
              type="checkbox"
              checked={hasRail}
              onChange={(e) => {
                const checked = e.target.checked;
                onUpdateProps(
                  item.id,
                  checked
                    ? { rail: true, trilho: true }
                    : { rail: false, trilho: false, varal: false }
                );
              }}
              className="accent-white"
            />
            <span>Trilho</span>
          </label>

          <label
            className={`flex items-center gap-1.5 px-2 py-1.5 rounded bg-white/[0.03] border border-white/[0.08] text-[11px] ${
              hasRail ? "text-white/75 cursor-pointer" : "text-white/30 cursor-not-allowed"
            }`}
          >
            <input
              type="checkbox"
              disabled={!hasRail}
              checked={hasVaral}
              onChange={(e) => onUpdateProps(item.id, { varal: e.target.checked })}
              className="accent-white"
            />
            <span>Varal</span>
          </label>

          <label className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-white/[0.03] border border-white/[0.08] text-[11px] text-white/75 cursor-pointer">
            <input
              type="checkbox"
              checked={hasDoubleRail}
              onChange={(e) =>
                onUpdateProps(item.id, {
                  doubleRail: e.target.checked,
                  trilhoDuplo: e.target.checked,
                })
              }
              className="accent-white"
            />
            <span>Duplo</span>
          </label>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">
          Multiplicar Colunas
        </span>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={1}
            max={200}
            disabled={isBoxMultiplied}
            value={boxMultiplier}
            onChange={(e) => setBoxMultiplier(e.target.value)}
            className="w-20 h-7 bg-[#121214] border border-white/10 rounded px-2 text-xs font-mono text-white outline-none focus:border-white/30 disabled:opacity-40"
          />
          <button
            type="button"
            disabled={isBoxMultiplied}
            onClick={handleMultiply}
            className="flex-1 h-7 rounded bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-[11px] font-medium text-white transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
          >
            {isBoxMultiplied
              ? boxMode === "conjunto" && columnCount > 1
                ? `Conjunto (${columnCount} col.)`
                : "Já multiplicado"
              : "Multiplicar"}
          </button>
        </div>
        <HorizontalAlignButton
          targetItems={alignTargetItems}
          primaryItem={item}
          getUnitKey={alignUnitKey}
          targetRegistryRef={targetRegistryRef}
          onUpdateTransform={onUpdateTransform}
          onUpdateTransforms={onUpdateTransforms}
          disabledTitle="Necessário 2 ou mais colunas ou caixas selecionadas para alinhar"
        />
        <SeparateGroupButton
          items={items}
          item={item}
          onSeparateMisgrouped={onSeparateMisgrouped}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">
          Cores da Coluna
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {BOX_PALETTE_COLORS.map((swatch) => {
            const active = selectedColors.some(
              (c) => c.toLowerCase() === swatch.hex.toLowerCase()
            );
            return (
              <button
                key={swatch.hex}
                type="button"
                title={swatch.name}
                onClick={() => handleToggleColor(swatch.hex)}
                className={`flex items-center gap-1.5 px-1.5 py-1 rounded border text-[10px] transition-colors cursor-pointer ${
                  active
                    ? "bg-white/[0.12] border-white/50 text-white"
                    : "bg-white/[0.03] border-white/[0.08] text-white/60 hover:border-white/25"
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                  style={{ backgroundColor: swatch.hex }}
                />
                <span className="truncate">{swatch.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {selectedColors.length > 1 && currentCount > 0 && (
        <div className="flex flex-col gap-1.5 pt-1 border-t border-white/[0.06]">
          <span className="text-[10px] font-medium uppercase tracking-wider text-white/40">
            Cor por Caixa
          </span>
          <div className="flex flex-col gap-1">
            {Array.from({ length: currentCount }, (_, idx) => {
              const currentHex = perBoxColors[idx] || selectedColors[0];
              return (
                <div
                  key={idx}
                  className="flex items-center justify-between px-2 py-1 rounded bg-white/[0.03] border border-white/[0.05]"
                >
                  <span className="text-[10px] font-mono text-white/65">
                    Caixa {idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    {selectedColors.map((hex) => {
                      const isRowActive = hex.toLowerCase() === currentHex.toLowerCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => handlePerBoxColorChange(idx, hex)}
                          className={`w-4 h-4 rounded-full border cursor-pointer ${
                            isRowActive ? "border-white scale-110" : "border-white/20 opacity-65"
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
