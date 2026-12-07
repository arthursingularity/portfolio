"use client";

import React from "react";

const ADDRESS_MODES = [
  { key: "F", label: "Fixo", activeBg: "bg-sky-600/80 border-sky-400" },
  { key: "D", label: "Dinâmico", activeBg: "bg-violet-600/80 border-violet-400" },
];

/**
 * Alternador compartilhado entre endereço Fixo (F) e Dinâmico (D) para pallets e caixas.
 */
export default function AddressTypeToggle({ value = "F", onChange }) {
  const current = value === "D" ? "D" : "F";

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] font-medium text-white/55">
        Tipo de Endereço
      </span>
      <div className="grid grid-cols-2 gap-1.5">
        {ADDRESS_MODES.map((mode) => {
          const isActive = current === mode.key;
          return (
            <button
              key={mode.key}
              type="button"
              onClick={() => onChange?.(mode.key)}
              className={`px-2 py-1.5 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                isActive
                  ? `${mode.activeBg} text-white`
                  : "bg-white/[0.04] border-white/[0.08] text-white/60 hover:bg-white/[0.08] hover:text-white"
              }`}
            >
              <span className="font-mono font-bold text-[10px] px-1 rounded bg-black/25">
                {mode.key}
              </span>
              <span>{mode.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
