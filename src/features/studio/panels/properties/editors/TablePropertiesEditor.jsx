"use client";

import React from "react";
import { Icon } from "@iconify/react";
import ColorPresetGrid from "../shared/ColorPresetGrid";
import MetricDimensionInputs from "../shared/MetricDimensionInputs";

const TABLE_DIMENSION_FIELDS = [
  { key: "width", label: "Largura (X)", min: 0.3, max: 20, step: 0.05, fallback: 1.4 },
  { key: "height", label: "Altura (Y)", min: 0.2, max: 5, step: 0.05, fallback: 0.75 },
  { key: "depth", label: "Profundidade (Z)", min: 0.3, max: 20, step: 0.05, fallback: 0.75 },
];

const TOP_THICKNESS_PRESETS = [
  { label: "Fina", value: 0.015 },
  { label: "Mediana", value: 0.03 },
  { label: "Grossa", value: 0.06 },
  { label: "Extra", value: 0.1 },
];

const TABLE_COLOR_SWATCHES = [
  "#ffffff",
  "#d4d4d8",
  "#c49a67",
  "#3f3f46",
  "#18181b",
];

/**
 * Editor de propriedades para Mesas / Estações de Trabalho.
 */
export default function TablePropertiesEditor({ item, onUpdateProps }) {
  const topThickness = Number(item.props?.topThickness ?? 0.03);
  const showComputer = Boolean(item.props?.showComputer);
  const showChair = Boolean(item.props?.showChair);

  const handleThicknessInput = (e) => {
    const val = parseFloat(e.target.value);
    if (Number.isNaN(val)) return;
    onUpdateProps(item.id, { topThickness: Math.max(0.01, Math.min(0.5, val)) });
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">Dimensões</span>
        <MetricDimensionInputs
          fields={TABLE_DIMENSION_FIELDS}
          values={item.props}
          onChange={(key, val) => onUpdateProps(item.id, { [key]: val })}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-white/55">
            Espessura do Tampo
          </span>
          <input
            type="number"
            min={0.01}
            max={0.5}
            step={0.005}
            value={topThickness}
            onChange={handleThicknessInput}
            className="w-16 bg-[#121214] border border-white/10 rounded px-1.5 py-0.5 text-right text-[11px] font-mono text-white outline-none focus:border-white/30"
          />
        </div>
        <div className="grid grid-cols-4 gap-1">
          {TOP_THICKNESS_PRESETS.map((preset) => {
            const active = Math.abs(topThickness - preset.value) < 0.002;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onUpdateProps(item.id, { topThickness: preset.value })}
                className={`py-1 rounded border text-[10px] transition-colors cursor-pointer ${
                  active
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:bg-white/[0.08]"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">Acessórios</span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              onUpdateProps(item.id, { showComputer: !showComputer })
            }
            className={`px-2 py-1.5 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              showComputer
                ? "bg-white text-black border-white"
                : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:bg-white/[0.08]"
            }`}
          >
            <Icon icon="lucide:monitor" className="text-xs" />
            <span>Computador</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateProps(item.id, { showChair: !showChair })}
            className={`px-2 py-1.5 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              showChair
                ? "bg-white text-black border-white"
                : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:bg-white/[0.08]"
            }`}
          >
            <Icon icon="lucide:armchair" className="text-xs" />
            <span>Cadeira</span>
          </button>
        </div>
      </div>

      <ColorPresetGrid
        label="Cor da Placa"
        value={item.props?.color || "#ffffff"}
        swatches={TABLE_COLOR_SWATCHES}
        onChange={(hex) => onUpdateProps(item.id, { color: hex })}
      />
    </div>
  );
}
