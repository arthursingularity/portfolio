"use client";

import React from "react";
import ColorPresetGrid from "../shared/ColorPresetGrid";

const LIFT_PRESETS = [
  { label: "0.0 m", value: 0 },
  { label: "1.0 m", value: 1.0 },
  { label: "2.0 m", value: 2.0 },
  { label: "3.2 m", value: 3.2 },
];

const BODY_COLOR_SWATCHES = [
  "#f0aa1e",
  "#f5c400",
  "#f97316",
  "#d97706",
  "#dc2626",
];

/**
 * Editor de propriedades para a Empilhadeira Contrabalançada (Yale 20UX).
 */
export default function CounterbalanceForkliftPropertiesEditor({ item, onUpdateProps }) {
  const forkElevation = Math.max(0, Math.min(3.3, Number(item.props?.forkElevation) || 0));
  const bodyColor = item.props?.bodyColor || "#f0aa1e";

  const handleLiftInput = (e) => {
    const val = parseFloat(e.target.value);
    if (Number.isNaN(val)) return;
    onUpdateProps(item.id, {
      forkElevation: Math.max(0, Math.min(3.3, Math.round(val * 100) / 100)),
    });
  };

  return (
    <div className="flex flex-col gap-3.5">
    </div>
  );
}
