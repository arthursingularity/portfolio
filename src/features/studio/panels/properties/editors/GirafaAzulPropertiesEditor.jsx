"use client";

import React from "react";
import ColorPresetGrid from "../shared/ColorPresetGrid";

const LIFT_PRESETS = [
  { label: "0.0 m", value: 0 },
  { label: "2.0 m", value: 2.0 },
  { label: "4.0 m", value: 4.0 },
  { label: "6.0 m", value: 6.0 },
];

const BODY_COLOR_SWATCHES = [
  "#0088e0",
  "#0284c7",
  "#1d4ed8",
  "#f59e0b",
  "#dc2626",
];

/**
 * Editor de propriedades para a Plataforma Elevatória Tesoura ("Girafa Azul").
 */
export default function GirafaAzulPropertiesEditor({ item, onUpdateProps }) {
  const platformElevation = Math.max(
    0,
    Math.min(6.0, Number(item.props?.platformElevation) || 0)
  );
  const bodyColor = item.props?.bodyColor || "#0088e0";

  const handleLiftInput = (e) => {
    const val = parseFloat(e.target.value);
    if (Number.isNaN(val)) return;
    onUpdateProps(item.id, {
      platformElevation: Math.max(0, Math.min(6.0, Math.round(val * 100) / 100)),
    });
  };

  return (
    <div className="flex flex-col gap-3.5">
    </div>
  );
}
