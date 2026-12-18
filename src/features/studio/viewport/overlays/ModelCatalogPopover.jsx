"use client";

import React, { useEffect, useRef } from "react";
import { Icon } from "@iconify/react";

const CATALOG_ITEMS = [
  { type: "pallet", name: "Pallet de Madeira", icon: "fa7-solid:pallet" },
  { type: "floor", name: "Piso", icon: "akar-icons:square-fill" },
  { type: "box", name: "Caixa Plástica", icon: "at-icons:cube" },
  { type: "drawer_g", name: "Prateleira G", icon: "lucide:inbox" },
  { type: "wall", name: "Parede", icon: "lucide:brick-wall" },
  { type: "industrial_wall", name: "Parede Industrial", icon: "lucide:layout-panel-top" },
  { type: "cube", name: "Cubo", icon: "lucide:box" },
  { type: "table", name: "Mesa", icon: "mdi:desk" },
  { type: "rack", name: "Porta-Paletes", icon: "lucide:layers" },
  { type: "electric_forklift", name: "Empilhadeira Elétrica", icon: "mdi:forklift" },
  {
    type: "counterbalance_forklift",
    name: "Empilhadeira Contrabalançada",
    icon: "mdi:forklift",
  },
  {
    type: "girafa_azul",
    name: "Girafa Azul",
    icon: "mdi:boom-gate-up",
  },
  {
    type: "electric_charger",
    name: "Carregador Elétrico",
    icon: "mdi:battery-charging",
  },
];

/**
 * ModelCatalogPopover
 * Popover flutuante para adicionar novos modelos industriais ao cenário 3D.
 */
export default function ModelCatalogPopover({
  isOpen = false,
  onClose = () => {},
  onAddItem = () => {},
  triggerRef,
}) {
  const menuRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e) => {
      const clickedMenu = menuRef.current?.contains(e.target);
      const clickedTrigger = triggerRef?.current?.contains(e.target);
      if (!clickedMenu && !clickedTrigger) {
        onClose();
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };

    window.addEventListener("pointerdown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  return (
    <div ref={menuRef} className="absolute left-[44px] -top-[2px] z-50 !m-0">
      <div className="w-[220px] bg-[#1e1e21] border border-white/[0.08] rounded-lg p-1.5 flex flex-col gap-0.5 backdrop-blur-md shadow-2xl">
        <div className="flex items-center justify-between px-2 pl-1.5 py-1 text-[11px] font-semibold text-white/50 border-b border-white/[0.06] mb-0.5">
          <span>Adicionar Modelo</span>
        </div>

        {CATALOG_ITEMS.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => {
              onAddItem(item.type);
              onClose();
            }}
            className="w-full flex items-center justify-between px-2 py-1.5 rounded-[4px] text-xs text-white/85 hover:bg-[#3D3D42] hover:text-white cursor-pointer text-left group"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Icon
                icon={item.icon}
                className="text-[15px] text-neutral-400 group-hover:text-primary-300 shrink-0"
              />
              <span className="truncate">{item.name}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
