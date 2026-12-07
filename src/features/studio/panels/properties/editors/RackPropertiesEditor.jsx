"use client";

import React, { useMemo } from "react";
import { computeRackLayout } from "@/domain/warehouse/rackLayout";

const LEVEL_OPTIONS = [1, 2, 3, 4, 5];
const PALLETS_PER_LEVEL_OPTIONS = [1, 2, 3];

/**
 * Editor de propriedades para Porta-Paletes (níveis, módulos e densidade por nível).
 */
export default function RackPropertiesEditor({ item, items, onUpdateProps }) {
  const levels = Math.max(1, Math.min(5, Number(item.props?.levels) || 3));
  const quantity = Math.max(1, Math.min(50, Number(item.props?.quantity) || 1));
  const palletsPerLevel = Math.max(
    1,
    Math.min(3, Number(item.props?.palletsPerLevel) || 2)
  );

  const scenePallets = useMemo(
    () =>
      items.filter(
        (it) =>
          it.type === "pallet" &&
          (!it.hidden || (it.rackId || it.props?.rackId) === item.id)
      ),
    [items, item.id]
  );

  const rackLayout = useMemo(
    () =>
      computeRackLayout(
        item.props,
        item.position,
        item.rotation,
        scenePallets,
        item.id
      ),
    [item.props, item.position, item.rotation, scenePallets, item.id]
  );

  const setQuantity = (nextVal) => {
    const clamped = Math.max(1, Math.min(50, Math.round(Number(nextVal) || 1)));
    onUpdateProps(item.id, { quantity: clamped });
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-white/55">Níveis</span>
          <span className="text-[10px] font-mono text-white/40">
            {rackLayout.totalHeight.toFixed(2)} m alt.
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {LEVEL_OPTIONS.map((lvl) => {
            const active = levels === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => onUpdateProps(item.id, { levels: lvl })}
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
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-white/55">
            Pallets por Nível
          </span>
          <span className="text-[10px] font-mono text-white/40">
            {quantity * palletsPerLevel} pallets/nível
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {PALLETS_PER_LEVEL_OPTIONS.map((count) => {
            const active = palletsPerLevel === count;
            return (
              <button
                key={count}
                type="button"
                onClick={() => onUpdateProps(item.id, { palletsPerLevel: count })}
                className={`py-1.5 rounded border text-xs font-mono transition-colors cursor-pointer ${
                  active
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:bg-white/[0.08]"
                }`}
              >
                {count}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-white/55">
            Qtd. Porta-Paletes
          </span>
          <span className="text-[10px] font-mono text-white/40">
            {rackLayout.totalWidth.toFixed(2)} m larg.
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setQuantity(quantity - 1)}
            className="w-7 h-7 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-white text-xs font-mono cursor-pointer"
          >
            -
          </button>
          <input
            type="number"
            min={1}
            max={50}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="flex-1 h-7 bg-[#121214] border border-white/10 rounded px-2 text-center text-xs font-mono text-white outline-none focus:border-white/30"
          />
          <button
            type="button"
            onClick={() => setQuantity(quantity + 1)}
            className="w-7 h-7 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-white text-xs font-mono cursor-pointer"
          >
            +
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1 pt-1 border-t border-white/[0.06]">
        <span className="text-[10px] font-medium uppercase tracking-wider text-white/40">
          Resumo dos Níveis
        </span>
        <div className="flex flex-col gap-1">
          {rackLayout.levelsData.map((lvlData) => (
            <div
              key={lvlData.index}
              className="flex items-center justify-between px-2 py-1 rounded bg-white/[0.03] border border-white/[0.05] text-[10px] font-mono"
            >
              <span className="text-white/75">Nível {lvlData.levelNumber}</span>
              <span className="text-white/45">
                {(lvlData.surfaceY ?? 0).toFixed(2)} m • {lvlData.detectedCount ?? 0} pos.
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
