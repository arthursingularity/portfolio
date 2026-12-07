"use client";

import React, { useRef, useState } from "react";
import { Icon } from "@iconify/react";
import { isModelResizable } from "@/domain/warehouse/modelCapabilities";
import ModelCatalogPopover from "./ModelCatalogPopover";

const TRANSFORM_TOOLS = [
  {
    mode: "select",
    title: "Modo Seleção (W)",
    icon: "reicon:pointer-filled",
    iconClass: "text-[22px]",
  },
  {
    mode: "translate",
    title: "Mover (G)",
    icon: "basil:move-outline",
    iconClass: "text-[25px]",
  },
  {
    mode: "rotate",
    title: "Rotacionar (R)",
    icon: "griddy-icons:refresh-cw",
    iconClass: "text-[23px]",
  },
  {
    mode: "size",
    title: "Modificar Tamanho (S)",
    icon: "lsicon:screen-full-outline",
    iconClass: "text-[23px]",
  },
];

const getToolbarBtnClass = (isActive) =>
  `relative rounded w-[32px] h-[32px] cursor-pointer flex items-center justify-center ${
    isActive
      ? "bg-neutral-600/70 text-primary-300"
      : "text-neutral-300 hover:bg-neutral-600/70 hover:text-primary-300"
  }`;

/**
 * ViewportToolbar
 * Barra lateral flutuante do viewport 3D (Ferramentas de Transformação, Catálogo, Ações e Câmera).
 */
export default function ViewportToolbar({
  onResetCamera,
  onAddItem,
  onOpenAddMenu,
  onCloseAddMenu,
  isAddMenuOpen: controlledIsOpen,
  setIsAddMenuOpen: controlledSetIsOpen,
  transformMode = "translate",
  setTransformMode,
  selectedItem = null,
  selectedItems = [],
  onJoinModels,
  onDelete,
  onUndo,
  onRedo,
}) {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const triggerRef = useRef(null);

  const activeItems =
    selectedItems && selectedItems.length > 0
      ? selectedItems
      : selectedItem
        ? [selectedItem]
        : [];
  const canResize =
    activeItems.length > 0 && activeItems.every((it) => isModelResizable(it));

  const canJoin =
    activeItems.length >= 2 && activeItems.every((it) => isModelResizable(it));

  let joinTitle = "Juntar modelos (Ctrl+J)";
  if (activeItems.length === 0) {
    joinTitle = "Juntar modelos - Selecione 2 modelos que permitem alterar tamanho";
  } else if (activeItems.length === 1) {
    joinTitle = "Juntar modelos - Selecione outro modelo (Shift+Clique) para juntar";
  } else if (!canJoin) {
    joinTitle =
      "Juntar modelos - Apenas modelos que permitem alterar tamanho podem ser unidos";
  }

  const canDelete = activeItems.length > 0;
  let deleteTitle = "Deletar modelo(s) selecionado(s) (Del / X)";
  if (!canDelete) {
    deleteTitle = "Deletar modelo - Selecione um modelo para deletar";
  } else if (activeItems.length === 1) {
    deleteTitle = `Deletar ${activeItems[0].name || "modelo"} (Del / X)`;
  } else {
    deleteTitle = `Deletar ${activeItems.length} modelos selecionados (Del / X)`;
  }

  const isAddMenuOpen =
    controlledIsOpen !== undefined ? controlledIsOpen : internalIsOpen;
  const setIsAddMenuOpen = controlledSetIsOpen || setInternalIsOpen;

  const toggleMenu = (e) => {
    if (onOpenAddMenu && controlledIsOpen === undefined) {
      onOpenAddMenu(e);
    } else {
      setIsAddMenuOpen((prev) => !prev);
    }
  };

  const closeMenu = () => {
    setIsAddMenuOpen(false);
    onCloseAddMenu?.();
  };

  return (
    <div className="absolute left-1 top-1 flex flex-col space-y-1 items-center z-20 select-none">
      <div className="bg-black/30 backdrop-blur-md rounded-md flex flex-col space-y-1 justify-center p-1 border border-neutral-800">
        {TRANSFORM_TOOLS.map((tool) => {
          const isSizeTool = tool.mode === "size";
          const isDisabled = isSizeTool && !canResize;

          let btnTitle = tool.title;
          if (isSizeTool) {
            if (activeItems.length === 0) {
              btnTitle =
                "Modificar Tamanho (S) - Selecione um modelo que permita alterar tamanho";
            } else if (!canResize) {
              btnTitle =
                "Modificar Tamanho (S) - Este modelo não permite alterar tamanho";
            }
          }

          return (
            <button
              key={tool.mode}
              type="button"
              disabled={isDisabled}
              onClick={() => {
                if (!isDisabled) setTransformMode?.(tool.mode);
              }}
              title={btnTitle}
              className={`relative rounded w-[32px] h-[32px] flex items-center justify-center ${
                isDisabled
                  ? "opacity-70 cursor-not-allowed text-neutral-500"
                  : transformMode === tool.mode
                    ? "bg-neutral-600/70 text-primary-300 cursor-pointer"
                    : "text-neutral-300 hover:bg-neutral-600/70 hover:text-primary-300 cursor-pointer"
              }`}
            >
              <Icon icon={tool.icon} className={tool.iconClass} />
            </button>
          );
        })}
      </div>

      <div className="relative bg-black/30 backdrop-blur-md rounded-md flex flex-col space-y-1 justify-center p-1 border border-neutral-800">
        <button
          ref={triggerRef}
          type="button"
          onClick={toggleMenu}
          title="Adicionar modelo"
          className={getToolbarBtnClass(isAddMenuOpen)}
        >
          <span className="text-[20px] text-primary-300 absolute -top-[7px] -right-[1px] pointer-events-none leading-none">
            +
          </span>
          <Icon icon="carbon:cube" className="text-[19px]" />
        </button>

        <ModelCatalogPopover
          isOpen={isAddMenuOpen}
          onClose={closeMenu}
          onAddItem={(type) => onAddItem?.(type)}
          triggerRef={triggerRef}
        />

        <button
          type="button"
          disabled={!canJoin}
          onClick={() => {
            if (canJoin) onJoinModels?.();
          }}
          title={joinTitle}
          className={`relative rounded w-[32px] h-[32px] flex items-center justify-center ${
            !canJoin
              ? "opacity-70 cursor-not-allowed text-neutral-500"
              : "text-neutral-300 hover:bg-neutral-600/70 hover:text-primary-300 cursor-pointer"
          }`}
        >
          <Icon icon="iconoven:blend-mode" className="text-[22px]" />
        </button>

        <button
          type="button"
          onClick={() => onUndo?.()}
          title="Desfazer (Ctrl + Z)"
          className={getToolbarBtnClass(false)}
        >
          <Icon icon="akar-icons:arrow-back" className="text-[19px]" />
        </button>

        <button
          type="button"
          onClick={() => onRedo?.()}
          title="Refazer (Ctrl + Shift + Z)"
          className={getToolbarBtnClass(false)}
        >
          <Icon icon="akar-icons:arrow-forward" className="text-[19px]" />
        </button>

        <button
          type="button"
          disabled={!canDelete}
          onClick={() => {
            if (canDelete) onDelete?.();
          }}
          title={deleteTitle}
          className={`relative rounded w-[32px] h-[32px] flex items-center justify-center ${
            !canDelete
              ? "opacity-70 cursor-not-allowed text-neutral-500"
              : "text-neutral-300 hover:bg-neutral-600/70 hover:text-red-400 cursor-pointer"
          }`}
        >
          <Icon icon="carbon:trash-can" className="text-[19px]" />
        </button>
      </div>

      <div className="bg-black/30 backdrop-blur-md rounded-md flex flex-col space-y-1 justify-center p-1 border border-neutral-800">
        <button
          type="button"
          onClick={() => onResetCamera?.()}
          title="Resetar Câmera"
          className={getToolbarBtnClass(false)}
        >
          <Icon
            icon="boxicons:refresh-cw-filled"
            className="text-[12px] text-primary-300 absolute top-[1px] right-[1px] pointer-events-none"
          />
          <Icon icon="carbon:camera" className="text-[18px]" />
        </button>
      </div>
    </div>
  );
}
