"use client";

import React, { useMemo } from "react";
import {
  INDUSTRIAL_WALL_DEFAULTS,
  computeIndustrialWallMetrics,
} from "@/features/studio/models/IndustrialWallModel";
import MetricDimensionInputs from "../shared/MetricDimensionInputs";

const DIMENSION_FIELDS = [
  { key: "height", label: "Altura (Y)", min: 0.6, max: 20, step: 0.1, fallback: INDUSTRIAL_WALL_DEFAULTS.height },
  { key: "bayWidth", label: "Larg. Coluna", min: 0.2, max: 10, step: 0.05, fallback: INDUSTRIAL_WALL_DEFAULTS.bayWidth },
  { key: "depth", label: "Profund. (Z)", min: 0.04, max: 2, step: 0.02, fallback: INDUSTRIAL_WALL_DEFAULTS.depth },
];

const FRAME_FIELDS = [
  { key: "frameWidth", label: "Mold. Vert.", min: 0.02, max: 0.6, step: 0.01, fallback: INDUSTRIAL_WALL_DEFAULTS.frameWidth },
  { key: "frameHeight", label: "Mold. Horiz.", min: 0.02, max: 0.6, step: 0.01, fallback: INDUSTRIAL_WALL_DEFAULTS.frameHeight },
  { key: "panelDepth", label: "Esp. Fundo", min: 0.005, max: 0.5, step: 0.005, fallback: INDUSTRIAL_WALL_DEFAULTS.panelDepth },
];

/**
 * Editor de propriedades para Parede Industrial (colunas de vidro, fundos, moldura e cores).
 */
export default function IndustrialWallPropertiesEditor({ item, onUpdateProps }) {
  const props = useMemo(() => item.props || {}, [item.props]);
  const metrics = useMemo(() => computeIndustrialWallMetrics(props), [props]);

  const columns = metrics.columns;
  const showBottomPanel = props.showBottomPanel !== false;
  const showTopPanel = props.showTopPanel !== false;
  const bottomPanelHeight = Number(
    props.bottomPanelHeight ?? INDUSTRIAL_WALL_DEFAULTS.bottomPanelHeight
  );
  const topPanelHeight = Number(
    props.topPanelHeight ?? INDUSTRIAL_WALL_DEFAULTS.topPanelHeight
  );
  const glassOpacity = Number(
    props.glassOpacity ?? INDUSTRIAL_WALL_DEFAULTS.glassOpacity
  );

  const setColumns = (val) => {
    const clamped = Math.max(1, Math.min(30, Math.round(Number(val) || 1)));
    onUpdateProps(item.id, { columns: clamped });
  };

  return (
    <div className="flex flex-col gap-3.5">
      {/* Colunas de vidro */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-white/55">
            Colunas de Vidro
          </span>
          <span className="text-[10px] font-mono text-white/40">
            {metrics.totalWidth.toFixed(2)} m larg.
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setColumns(columns - 1)}
            className="w-7 h-7 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-white text-xs font-mono cursor-pointer"
          >
            -
          </button>
          <input
            type="number"
            min={1}
            max={30}
            value={columns}
            onChange={(e) => setColumns(e.target.value)}
            className="flex-1 h-7 bg-[#121214] border border-white/10 rounded px-2 text-center text-xs font-mono text-white outline-none focus:border-white/30"
          />
          <button
            type="button"
            onClick={() => setColumns(columns + 1)}
            className="w-7 h-7 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-white text-xs font-mono cursor-pointer"
          >
            +
          </button>
        </div>
      </div>

      {/* Dimensões principais */}
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">Dimensões</span>
        <MetricDimensionInputs
          fields={DIMENSION_FIELDS}
          values={props}
          onChange={(key, val) => onUpdateProps(item.id, { [key]: val })}
        />
      </div>

      {/* Moldura e profundidade do fundo */}
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">Moldura</span>
        <MetricDimensionInputs
          fields={FRAME_FIELDS}
          values={props}
          onChange={(key, val) => onUpdateProps(item.id, { [key]: val })}
        />
      </div>

      {/* Fundos das extremidades */}
      <div className="flex flex-col gap-2 pt-1 border-t border-white/[0.06]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-white/55">
            Fundos das Extremidades
          </span>
          <span className="text-[10px] font-mono text-white/40">
            Vidro: {metrics.glassHeight.toFixed(2)} m
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateProps(item.id, { showTopPanel: !showTopPanel })}
            className={`py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
              showTopPanel
                ? "bg-white text-black border-white"
                : "bg-white/[0.04] border-white/[0.08] text-white/60 hover:bg-white/[0.08]"
            }`}
          >
            Fundo Superior
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateProps(item.id, { showBottomPanel: !showBottomPanel })
            }
            className={`py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
              showBottomPanel
                ? "bg-white text-black border-white"
                : "bg-white/[0.04] border-white/[0.08] text-white/60 hover:bg-white/[0.08]"
            }`}
          >
            Fundo Inferior
          </button>
        </div>

        {showTopPanel && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] font-mono text-white/50">
              <span>Altura Fundo Superior</span>
              <span>{topPanelHeight.toFixed(2)} m</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1.2}
              step={0.01}
              value={topPanelHeight}
              onChange={(e) =>
                onUpdateProps(item.id, { topPanelHeight: Number(e.target.value) })
              }
              className="w-full accent-white cursor-pointer"
            />
          </div>
        )}

        {showBottomPanel && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] font-mono text-white/50">
              <span>Altura Fundo Inferior</span>
              <span>{bottomPanelHeight.toFixed(2)} m</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1.2}
              step={0.01}
              value={bottomPanelHeight}
              onChange={(e) =>
                onUpdateProps(item.id, {
                  bottomPanelHeight: Number(e.target.value),
                })
              }
              className="w-full accent-white cursor-pointer"
            />
          </div>
        )}
      </div>

      {/* Opacidade do vidro */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[10px] font-mono text-white/50">
          <span>Opacidade do Vidro</span>
          <span>{Math.round(glassOpacity * 100)}%</span>
        </div>
        <input
          type="range"
          min={0.1}
          max={1}
          step={0.05}
          value={glassOpacity}
          onChange={(e) =>
            onUpdateProps(item.id, { glassOpacity: Number(e.target.value) })
          }
          className="w-full accent-white cursor-pointer"
        />
      </div>
    </div>
  );
}
