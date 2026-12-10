"use client";

import React from "react";
import { Icon } from "@iconify/react";
import ColorPresetGrid from "../shared/ColorPresetGrid";

const BODY_COLOR_SWATCHES = [
  "#f4ae00",
  "#eab308",
  "#f97316",
  "#3f4449",
  "#dc2626",
];

/**
 * Editor de propriedades para o Carregador Elétrico (Jungheinrich SLT 100).
 */
export default function ElectricChargerPropertiesEditor({ item, onUpdateProps }) {
  const showStand = item.props?.showStand !== false;
  const bodyColor = item.props?.bodyColor || "#f4ae00";

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">Base</span>
        <button
          type="button"
          onClick={() => onUpdateProps(item.id, { showStand: !showStand })}
          className={`px-2.5 py-1.5 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            showStand
              ? "bg-white text-black border-white"
              : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:bg-white/[0.08]"
          }`}
        >
          <Icon icon="lucide:frame" className="text-xs" />
          <span>Suporte Metálico</span>
        </button>
      </div>

      <ColorPresetGrid
        label="Pintura do Gabinete"
        value={bodyColor}
        swatches={BODY_COLOR_SWATCHES}
        onChange={(hex) => onUpdateProps(item.id, { bodyColor: hex })}
      />
    </div>
  );
}
