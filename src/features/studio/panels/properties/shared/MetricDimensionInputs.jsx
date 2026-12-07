"use client";

import React from "react";

/**
 * Bloco reutilizável de campos numéricos dimensionais em metros.
 */
export default function MetricDimensionInputs({ fields, values, onChange }) {
  return (
    <div className="flex flex-col gap-2">
      {fields.map(({ key, label, min = 0.01, max = 200, step = 0.1, fallback = 1 }) => {
        const rawVal = values?.[key];
        const current = rawVal !== undefined && rawVal !== null ? rawVal : fallback;

        const handleInput = (e) => {
          const parsed = parseFloat(e.target.value);
          if (Number.isNaN(parsed)) return;
          const clamped = Math.max(min, Math.min(max, parsed));
          onChange?.(key, clamped);
        };

        return (
          <div
            key={key}
            className="flex items-center justify-between gap-2 bg-white/[0.03] border border-white/[0.06] rounded-md px-2.5 py-1.5"
          >
            <label className="text-[11px] text-white/65 truncate">{label}</label>
            <div className="flex items-center gap-1 shrink-0">
              <input
                type="number"
                min={min}
                max={max}
                step={step}
                value={current}
                onChange={handleInput}
                className="w-16 bg-[#121214] border border-white/10 rounded px-1.5 py-0.5 text-right text-[11px] font-mono text-white outline-none focus:border-white/30"
              />
              <span className="text-[10px] font-mono text-white/35">m</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
