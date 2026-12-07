"use client";

import React from "react";
import ColorPresetGrid from "../shared/ColorPresetGrid";
import MetricDimensionInputs from "../shared/MetricDimensionInputs";

const CUBE_SIZE_PRESETS = [0.5, 1.0, 1.5, 2.0];

const CUBE_DIMENSION_FIELDS = [
  { key: "width", label: "Largura (X)", min: 0.01, max: 100, step: 0.1, fallback: 1.0 },
  { key: "height", label: "Altura (Y)", min: 0.01, max: 100, step: 0.1, fallback: 1.0 },
  { key: "depth", label: "Profundidade (Z)", min: 0.01, max: 100, step: 0.1, fallback: 1.0 },
];

const CUBE_COLOR_SWATCHES = [
  "#3b82f6",
  "#e2e8f0",
  "#374151",
  "#10b981",
  "#ea580c",
  "#f59e0b",
];

/**
 * Editor de propriedades para Cubos / Blocos Volumétricos genéricos.
 */
export default function CubePropertiesEditor({ item, onUpdateProps }) {
  const curW = Number(item.props?.width ?? 1.0);
  const curH = Number(item.props?.height ?? 1.0);
  const curD = Number(item.props?.depth ?? 1.0);

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">
          Escala Cúbica Rápida
        </span>
        <div className="grid grid-cols-4 gap-1">
          {CUBE_SIZE_PRESETS.map((size) => {
            const active =
              Math.abs(curW - size) < 0.01 &&
              Math.abs(curH - size) < 0.01 &&
              Math.abs(curD - size) < 0.01;
            return (
              <button
                key={size}
                type="button"
                onClick={() =>
                  onUpdateProps(item.id, {
                    width: size,
                    height: size,
                    depth: size,
                  })
                }
                className={`py-1 rounded border text-[10px] font-mono transition-colors cursor-pointer ${
                  active
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:bg-white/[0.08]"
                }`}
              >
                {size}m
              </button>
            );
          })}
        </div>
      </div>

      <MetricDimensionInputs
        fields={CUBE_DIMENSION_FIELDS}
        values={item.props}
        onChange={(key, val) => onUpdateProps(item.id, { [key]: val })}
      />

      <ColorPresetGrid
        label="Cor do Cubo"
        value={item.props?.color || "#3b82f6"}
        swatches={CUBE_COLOR_SWATCHES}
        onChange={(hex) => onUpdateProps(item.id, { color: hex })}
      />
    </div>
  );
}
