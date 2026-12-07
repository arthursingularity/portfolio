"use client";

import React from "react";
import ColorPresetGrid from "../shared/ColorPresetGrid";
import MetricDimensionInputs from "../shared/MetricDimensionInputs";

const BAR_PROFILES = [
  { label: "30x30", width: 0.03, height: 0.03 },
  { label: "50x50", width: 0.05, height: 0.05 },
  { label: "80x40", width: 0.04, height: 0.08 },
  { label: "100x100", width: 0.1, height: 0.1 },
];

const BAR_DIMENSION_FIELDS = [
  { key: "height", label: "Altura Perfil (Y)", min: 0.005, max: 10, step: 0.01, fallback: 0.05 },
  { key: "width", label: "Largura Perfil (X)", min: 0.005, max: 10, step: 0.01, fallback: 0.05 },
  { key: "depth", label: "Comprimento (Z)", min: 0.05, max: 100, step: 0.1, fallback: 2.0 },
];

const BAR_COLOR_SWATCHES = [
  "#383d42",
  "#8a929a",
  "#1f1f23",
  "#d4d4d8",
  "#ea580c",
  "#eab308",
];

/**
 * Editor de propriedades para Barras / Perfis Metálicos.
 */
export default function MetalBarPropertiesEditor({ item, onUpdateProps }) {
  const curW = Number(item.props?.width ?? 0.05);
  const curH = Number(item.props?.height ?? 0.05);

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">
          Perfis Padrão (mm)
        </span>
        <div className="grid grid-cols-4 gap-1">
          {BAR_PROFILES.map((profile) => {
            const active =
              Math.abs(curW - profile.width) < 0.001 &&
              Math.abs(curH - profile.height) < 0.001;
            return (
              <button
                key={profile.label}
                type="button"
                onClick={() =>
                  onUpdateProps(item.id, {
                    width: profile.width,
                    height: profile.height,
                  })
                }
                className={`py-1 rounded border text-[10px] font-mono transition-colors cursor-pointer ${
                  active
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:bg-white/[0.08]"
                }`}
              >
                {profile.label}
              </button>
            );
          })}
        </div>
      </div>

      <MetricDimensionInputs
        fields={BAR_DIMENSION_FIELDS}
        values={item.props}
        onChange={(key, val) => onUpdateProps(item.id, { [key]: val })}
      />

      <ColorPresetGrid
        label="Cor da Barra"
        value={item.props?.color || "#383d42"}
        swatches={BAR_COLOR_SWATCHES}
        onChange={(hex) => onUpdateProps(item.id, { color: hex })}
      />
    </div>
  );
}
