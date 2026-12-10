"use client";

import React from "react";
import { Icon } from "@iconify/react";
import { ELECTRIC_FORKLIFT_DIMENSIONS } from "@/three/geometries/electricForkliftGeometries";
import ColorPresetGrid from "../shared/ColorPresetGrid";

const LIFT_PRESETS = [
  { label: "0.0 m", value: 0 },
  { label: "0.6 m", value: 0.6 },
  { label: "1.2 m", value: 1.2 },
  { label: "2.0 m", value: 2.0 },
];

const BODY_COLOR_SWATCHES = [
  "#f2b705",
  "#eab308",
  "#f97316",
  "#d97706",
  "#dc2626",
];

/**
 * Editor de propriedades para a Empilhadeira Elétrica (Electric Forklift - ERC 214).
 */
export default function ElectricForkliftPropertiesEditor({ item, onUpdateProps }) {
  const forkElevation = Math.max(0, Math.min(2.2, Number(item.props?.forkElevation) || 0));
  const platformDeployed = item.props?.platformDeployed !== false;
  const sideArmsDeployed = item.props?.sideArmsDeployed !== false;
  const bodyColor = item.props?.bodyColor || "#f2b705";

  const handleLiftInput = (e) => {
    const val = parseFloat(e.target.value);
    if (Number.isNaN(val)) return;
    onUpdateProps(item.id, {
      forkElevation: Math.max(0, Math.min(2.2, Math.round(val * 100) / 100)),
    });
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-white/55">Operador</span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              onUpdateProps(item.id, { platformDeployed: !platformDeployed })
            }
            className={`px-2 py-1.5 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              platformDeployed
                ? "bg-white text-black border-white"
                : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:bg-white/[0.08]"
            }`}
          >
            <Icon icon="lucide:panel-bottom" className="text-xs" />
            <span>Plataforma</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateProps(item.id, { sideArmsDeployed: !sideArmsDeployed })
            }
            className={`px-2 py-1.5 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              sideArmsDeployed
                ? "bg-white text-black border-white"
                : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:bg-white/[0.08]"
            }`}
          >
            <Icon icon="lucide:shield" className="text-xs" />
            <span>Braços</span>
          </button>
        </div>
      </div>
    </div>
  );
}
