"use client";

import React from "react";
import { Icon } from "@iconify/react";
import { isGeneratedObjectCode } from "@/domain/warehouse/addressCodes";

export function OutlinerItemRow({
  item,
  depth = 0,
  isSelected,
  isEditing,
  tempName,
  setTempName,
  onClickItem,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onToggleMainFloor,
  onToggleVisibility,
}) {
  const isHidden = item.hidden;
  const isCodeLocked = isGeneratedObjectCode(item.name);
  const isMainFloor =
    item.type === "floor" &&
    Boolean(item.isMainFloor || item.props?.isMain || item.props?.isMainFloor);
  const padClass = depth >= 2 ? "pl-11" : depth === 1 ? "pl-7" : "pl-3.5";

  return (
    <div
      data-tree-item-id={item.id}
      onClick={(e) => onClickItem(e, item.id)}
      className={`h-[26px] group flex items-center justify-between ${padClass} pr-2.5 cursor-pointer border-l-2 select-none ${
        isSelected
          ? "bg-[#284968] text-white border-blue-400"
          : "hover:bg-white/[0.06] text-white/70 border-transparent"
      }`}
    >
      <div className="flex items-center gap-1.5 min-w-0 flex-1 pl-0.5">
        <span className="w-3" />
        <Icon icon="at-icons:cube" className="text-[14px] text-neutral-400" />
        {isEditing && !isCodeLocked ? (
          <input
            type="text"
            value={tempName}
            autoFocus
            onClick={(e) => e.stopPropagation()}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setTempName(e.target.value)}
            onBlur={() => onCommitEdit(item.id, item.name)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                onCommitEdit(item.id, item.name);
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                onCancelEdit();
              }
            }}
            className="bg-black/90 border border-blue-400 rounded px-1.5 py-0.5 text-[11px] text-white outline-none w-full font-medium"
          />
        ) : (
          <span
            onDoubleClick={
              isCodeLocked
                ? undefined
                : (e) => {
                    e.stopPropagation();
                    onStartEdit(item.id, item.name);
                  }
            }
            title={
              isCodeLocked
                ? "Código automático (não editável)"
                : "Clique duas vezes para renomear"
            }
            className={`truncate text-[11px] ${
              isCodeLocked ? "" : "cursor-pointer hover:underline"
            } ${
              isHidden
                ? "opacity-50"
                : isSelected
                  ? "font-medium text-white"
                  : "text-white/80"
            }`}
          >
            {item.name}
          </span>
        )}
      </div>

      <div
        className={`flex items-center gap-1 shrink-0 ${
          isMainFloor ? "opacity-100" : "opacity-70"
        } group-hover:opacity-100`}
      >
        {item.type === "floor" && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMainFloor?.(item.id);
            }}
            className={`p-1 rounded hover:bg-white/20 cursor-pointer ${
              isMainFloor
                ? "text-primary-300 opacity-100"
                : "text-white/50 hover:text-white"
            }`}
            title={
              isMainFloor
                ? "Piso principal ativo (novos modelos serão gerados sobre este piso)"
                : "Definir como piso principal"
            }
          >
            <Icon
              icon={
                isMainFloor ? "reicon:main-component-filled" : "reicon:main-component"
              }
              className={`text-[14px] ${isMainFloor ? "text-primary-300" : ""}`}
            />
          </button>
        )}

        {!isCodeLocked && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStartEdit(item.id, item.name);
            }}
            className="p-1 rounded hover:bg-white/20 text-white/50 hover:text-white cursor-pointer"
            title="Renomear modelo"
          >
            <Icon icon="lucide:pencil" className="text-[11px]" />
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleVisibility(item.id);
          }}
          className={`p-0.5 rounded hover:bg-white/20 cursor-pointer ${
            isHidden
              ? "text-red-400"
              : isSelected
                ? "text-white"
                : "text-white/50 hover:text-white"
          }`}
          title={isHidden ? "Exibir modelo no 3D" : "Ocultar modelo no 3D"}
        >
          <Icon
            icon={isHidden ? "carbon:view-off" : "carbon:view"}
            className="text-[15px]"
          />
        </button>
      </div>
    </div>
  );
}

export function OutlinerCompartmentRow({
  item,
  comp,
  cIdx,
  depth,
  resolvedFolder,
  isSelected,
  isEditing,
  tempCompName,
  setTempCompName,
  onClickItem,
  onStartEditComp,
  onCommitComp,
  onCancelEditComp,
  onToggleVisibility,
}) {
  const isHidden = item.hidden;
  const rawCompName = (comp?.name || `D${cIdx + 1}`).trim();
  const displayCompCode = rawCompName.startsWith(resolvedFolder)
    ? rawCompName
    : `${resolvedFolder}${rawCompName}`;
  const padClass = depth >= 2 ? "pl-11" : depth === 1 ? "pl-7" : "pl-3.5";

  return (
    <div
      data-tree-item-id={cIdx === 0 ? item.id : undefined}
      onClick={(e) => onClickItem(e, item.id)}
      className={`h-[26px] group flex items-center justify-between ${padClass} pr-2.5 cursor-pointer border-l-2 select-none ${
        isSelected
          ? "bg-[#284968] text-white border-blue-400"
          : "hover:bg-white/[0.06] text-white/70 border-transparent"
      }`}
    >
      <div className="flex items-center gap-1.5 min-w-0 flex-1 pl-0.5">
        <span className="w-3" />
        <Icon icon="at-icons:cube" className="text-[14px] text-neutral-400" />
        {isEditing ? (
          <input
            type="text"
            value={tempCompName}
            autoFocus
            onClick={(e) => e.stopPropagation()}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setTempCompName(e.target.value)}
            onBlur={() => onCommitComp(item, cIdx, resolvedFolder)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                onCommitComp(item, cIdx, resolvedFolder);
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                onCancelEditComp();
              }
            }}
            className="bg-black/90 border border-blue-400 rounded px-1.5 py-0.5 text-[11px] text-white outline-none w-full font-medium"
          />
        ) : (
          <span
            onDoubleClick={(e) => {
              e.stopPropagation();
              onStartEditComp(item.id, cIdx, displayCompCode);
            }}
            title="Clique duas vezes para renomear vaga"
            className={`truncate text-[11px] cursor-pointer hover:underline ${
              isHidden
                ? "opacity-50"
                : isSelected
                  ? "font-medium text-white"
                  : "text-white/80"
            }`}
          >
            {displayCompCode}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0 opacity-70 group-hover:opacity-100">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onStartEditComp(item.id, cIdx, displayCompCode);
          }}
          className="p-1 rounded hover:bg-white/20 text-white/50 hover:text-white cursor-pointer"
          title="Renomear vaga"
        >
          <Icon icon="lucide:pencil" className="text-[11px]" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleVisibility(item.id);
          }}
          className={`p-0.5 rounded hover:bg-white/20 cursor-pointer ${
            isHidden
              ? "text-red-400"
              : isSelected
                ? "text-white"
                : "text-white/50 hover:text-white"
          }`}
          title={isHidden ? "Exibir modelo no 3D" : "Ocultar modelo no 3D"}
        >
          <Icon
            icon={isHidden ? "carbon:view-off" : "carbon:view"}
            className="text-[15px]"
          />
        </button>
      </div>
    </div>
  );
}

export function OutlinerFolderRow({
  node,
  depth,
  isExpanded,
  isAllSelected,
  isAnySelected,
  allHidden,
  isEditing,
  tempFolderName,
  setTempFolderName,
  onClickFolder,
  onToggleExpand,
  onStartEditFolder,
  onCommitFolder,
  onCancelEditFolder,
  onToggleVisibility,
}) {
  const folderPadClass = depth >= 1 ? "pl-7" : "pl-3.5";

  return (
    <div
      onClick={(e) => onClickFolder(e, node)}
      className={`h-[26px] group flex items-center justify-between ${folderPadClass} pr-2.5 cursor-pointer border-l-2 select-none ${
        isAllSelected
          ? "bg-[#284968] text-white border-blue-400"
          : isAnySelected
            ? "bg-blue-500/10 text-white/90 border-blue-400/50"
            : "hover:bg-white/[0.06] text-white/80 border-transparent"
      }`}
    >
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleExpand(node.id);
          }}
          className="pl-3.5 text-white/50 hover:text-white cursor-pointer"
          title={isExpanded ? "Recolher pasta" : "Expandir pasta"}
        >
          <Icon
            icon={isExpanded ? "akar-icons:chevron-down" : "akar-icons:chevron-right"}
            className="text-[13px]"
          />
        </button>

        <Icon
          icon={
            isExpanded ? "ant-design:folder-open-filled" : "ant-design:folder-filled"
          }
          className="text-blue-400 text-[17px] shrink-0"
        />

        {isEditing ? (
          <input
            type="text"
            value={tempFolderName}
            autoFocus
            onClick={(e) => e.stopPropagation()}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setTempFolderName(e.target.value)}
            onBlur={() => onCommitFolder(node.id, node.name, node.items, node.type)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                onCommitFolder(node.id, node.name, node.items, node.type);
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                onCancelEditFolder();
              }
            }}
            className="bg-black/60 border border-blue-400/50 rounded px-1 py-0.5 text-[11px] text-white outline-none w-full"
          />
        ) : (
          <span
            onDoubleClick={(e) => {
              e.stopPropagation();
              onStartEditFolder(node.id, node.name);
            }}
            title="Clique duas vezes para renomear a pasta"
            className="truncate text-[11px] font-medium text-white/90 hover:underline"
          >
            {node.name}
          </span>
        )}

        <span className="text-[11px] text-white/40 tabular-nums">
          ({node.displayCount ?? node.items.length})
        </span>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onStartEditFolder(node.id, node.name);
          }}
          className="p-1 rounded hover:bg-white/20 text-white/40 hover:text-white cursor-pointer"
          title="Renomear pasta"
        >
          <Icon icon="lucide:pencil" className="text-[11px]" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleVisibility(node);
          }}
          className={`p-0.5 rounded hover:bg-white/20 cursor-pointer ${
            allHidden ? "text-white/30" : "text-white/70 hover:text-white"
          }`}
          title={
            allHidden
              ? "Mostrar todos os itens da pasta"
              : "Ocultar todos os itens da pasta"
          }
        >
          <Icon
            icon={allHidden ? "carbon:view-off" : "carbon:view"}
            className="text-[15px]"
          />
        </button>
      </div>
    </div>
  );
}
