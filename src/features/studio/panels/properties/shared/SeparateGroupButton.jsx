"use client";

import React, { useMemo } from "react";
import { Icon } from "@iconify/react";
import { hasGroupSeparationIssues } from "@/state/sceneOperations";

/**
 * Botão condicional exibido quando o grupo/pasta atual contém clusters desconectados,
 * tipos misturados (Caixa + Prateleira G) ou mais de 4 colunas de Prateleira G.
 */
export default function SeparateGroupButton({
  items = [],
  item = null,
  onSeparateMisgrouped,
}) {
  const needsSeparation = useMemo(
    () => hasGroupSeparationIssues(items, item),
    [items, item]
  );

  if (!needsSeparation || !onSeparateMisgrouped) return null;

  return (
    <button
      type="button"
      onClick={() => onSeparateMisgrouped()}
      title="Separar objetos desconectados ou misturados em pastas individuais corretas"
      className="w-full h-7 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-[11px] font-medium text-amber-200 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
    >
      <Icon icon="lucide:ungroup" className="text-[13px] shrink-0 text-amber-300" />
      <span>Separar em pastas corretas</span>
    </button>
  );
}
