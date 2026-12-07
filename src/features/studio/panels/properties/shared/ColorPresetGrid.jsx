"use client";

import React from "react";
import ColorPicker from "./ColorPicker";

/**
 * Grade compacta de presets de cor com seletor HSV opcional integrado.
 */
export default function ColorPresetGrid({
  label = "Cor",
  value = "#ffffff",
  swatches = [],
  onChange,
  showPicker = true,
}) {
  const normalized = (value || "").toLowerCase();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-white/55">{label}</span>
        <span className="text-[10px] font-mono text-white/40 uppercase">
          {value}
        </span>
      </div>

      {swatches.length > 0 && (
        <div className="grid grid-cols-6 gap-1.5">
          {swatches.map((swatch) => {
            const hex = typeof swatch === "string" ? swatch : swatch.hex;
            const title = typeof swatch === "string" ? swatch : swatch.label;
            const isSelected = normalized === hex.toLowerCase();

            return (
              <button
                key={hex}
                type="button"
                title={title}
                onClick={() => onChange?.(hex)}
                className={`h-6 rounded border transition-all cursor-pointer ${
                  isSelected
                    ? "border-white ring-1 ring-white/40 scale-[1.04]"
                    : "border-white/15 hover:border-white/45"
                }`}
                style={{ backgroundColor: hex }}
              />
            );
          })}
        </div>
      )}

      {showPicker && <ColorPicker color={value} onChange={onChange} />}
    </div>
  );
}
