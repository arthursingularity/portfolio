"use client";

import React from "react";
import { Icon } from "@iconify/react";

/**
 * Editor de propriedades para Modelos Unidos (União Composta) com ação para desagrupar.
 */
export default function JoinedModelPropertiesEditor({ item, onSeparateItem }) {
  const parts = Array.isArray(item.props?.parts) ? item.props.parts : [];

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between px-2.5 py-2 rounded-md bg-white/[0.03] border border-white/[0.06]">
        <span className="text-[11px] text-white/60">Modelos Agrupados</span>
        <span className="text-xs font-mono font-semibold text-white">
          {parts.length}
        </span>
      </div>

      {parts.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {parts.map((part, idx) => (
            <span
              key={part.id || idx}
              className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-[10px] font-mono text-white/75"
            >
              {part.name || part.type || `Parte ${idx + 1}`}
            </span>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => onSeparateItem?.(item.id)}
        className="w-full py-2 px-3 rounded-lg bg-white text-black hover:bg-white/90 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <Icon icon="lucide:ungroup" className="text-sm" />
        <span>Separar Modelos</span>
      </button>
    </div>
  );
}
