"use client";

import React from "react";
import { Icon } from "@iconify/react";
import ColorPicker from "../shared/ColorPicker";
import MetricDimensionInputs from "../shared/MetricDimensionInputs";

const FLOOR_DIMENSION_FIELDS = [
  { key: "width", label: "Largura (X)", min: 0.1, max: 200, step: 0.5, fallback: 10 },
  { key: "depth", label: "Comprimento (Z)", min: 0.1, max: 200, step: 0.5, fallback: 10 },
];

/**
 * Editor de propriedades para o Piso (dimensões, modo marcação no grid e cor base).
 */
export default function FloorPropertiesEditor({ item, onUpdateProps }) {
  const markingMode = Boolean(item.props?.markingMode);
  const currentColor = item.props?.color || "#b0b4b8";

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">
          Dimensões do Piso
        </span>
        <MetricDimensionInputs
          fields={FLOOR_DIMENSION_FIELDS}
          values={item.props}
          onChange={(key, val) => onUpdateProps(item.id, { [key]: val })}
        />
      </div>

      <button
        type="button"
        onClick={() => onUpdateProps(item.id, { markingMode: !markingMode })}
        className={`w-full py-2 px-3 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
          markingMode
            ? "bg-amber-500/20 border-amber-400/60 text-amber-200"
            : "bg-white/[0.04] border-white/[0.08] text-white/75 hover:bg-white/[0.08]"
        }`}
      >
        <span className="flex items-center gap-2">
          <Icon icon="lucide:grid" className="text-sm" />
          <span>Modo Marcação</span>
        </span>
        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-black/30">
          {markingMode ? "Ativo" : "Inativo"}
        </span>
      </button>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-white/55">
            Cor do Piso
          </span>
          <span className="text-[10px] font-mono text-white/40 uppercase">
            {currentColor}
          </span>
        </div>
        <ColorPicker
          color={currentColor}
          onChange={(hex) => onUpdateProps(item.id, { color: hex })}
        />
      </div>
    </div>
  );
}
