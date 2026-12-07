"use client";

import React from "react";
import ColorPresetGrid from "../shared/ColorPresetGrid";
import MetricDimensionInputs from "../shared/MetricDimensionInputs";

const WALL_DIMENSION_FIELDS = [
  { key: "height", label: "Altura (Y)", min: 0.1, max: 100, step: 0.1, fallback: 2.8 },
  { key: "width", label: "Espessura (X)", min: 0.01, max: 20, step: 0.05, fallback: 0.2 },
  { key: "depth", label: "Comprimento (Z)", min: 0.1, max: 200, step: 0.5, fallback: 4.0 },
];

const WALL_COLOR_SWATCHES = [
  "#f1f5f9",
  "#d1d5db",
  "#9ca3af",
  "#4b5563",
  "#994d38",
  "#1e3a5f",
];

/**
 * Editor de propriedades para Paredes (altura, espessura, comprimento e cor).
 */
export default function WallPropertiesEditor({ item, onUpdateProps }) {
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">Dimensões</span>
        <MetricDimensionInputs
          fields={WALL_DIMENSION_FIELDS}
          values={item.props}
          onChange={(key, val) => onUpdateProps(item.id, { [key]: val })}
        />
      </div>

      <ColorPresetGrid
        label="Cor da Parede"
        value={item.props?.color || "#d1d5db"}
        swatches={WALL_COLOR_SWATCHES}
        onChange={(hex) => onUpdateProps(item.id, { color: hex })}
      />
    </div>
  );
}
