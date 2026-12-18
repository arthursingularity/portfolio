"use client";

import React, { useCallback, useMemo } from "react";
import { Icon } from "@iconify/react";
import BoxRailPropertiesEditor from "./editors/BoxRailPropertiesEditor";
import CounterbalanceForkliftPropertiesEditor from "./editors/CounterbalanceForkliftPropertiesEditor";
import CubePropertiesEditor from "./editors/CubePropertiesEditor";
import DrawerShelfPropertiesEditor from "./editors/DrawerShelfPropertiesEditor";
import ElectricChargerPropertiesEditor from "./editors/ElectricChargerPropertiesEditor";
import ElectricForkliftPropertiesEditor from "./editors/ElectricForkliftPropertiesEditor";
import FloorPropertiesEditor from "./editors/FloorPropertiesEditor";
import GirafaAzulPropertiesEditor from "./editors/GirafaAzulPropertiesEditor";
import IndustrialWallPropertiesEditor from "./editors/IndustrialWallPropertiesEditor";
import JoinedModelPropertiesEditor from "./editors/JoinedModelPropertiesEditor";
import MetalBarPropertiesEditor from "./editors/MetalBarPropertiesEditor";
import PalletPropertiesEditor from "./editors/PalletPropertiesEditor";
import RackPropertiesEditor from "./editors/RackPropertiesEditor";
import TablePropertiesEditor from "./editors/TablePropertiesEditor";
import WallPropertiesEditor from "./editors/WallPropertiesEditor";

const TYPE_LABELS = {
  pallet: "Pallet",
  rack: "Porta-Paletes",
  box: "Caixa Plástica",
  drawer_g: "Gaveta GG",
  floor: "Piso",
  wall: "Parede",
  industrial_wall: "Parede Industrial",
  bar: "Barra Metálica",
  cube: "Cubo",
  table: "Mesa",
  electric_forklift: "Electric Forklift",
  forklift: "Electric Forklift",
  counterbalance_forklift: "Empilhadeira Contrabalançada",
  girafa_azul: "Girafa Azul",
  electric_charger: "Carregador Elétrico",
  joined: "Modelo Unido",
};

/**
 * Painel direito inferior de propriedades do objeto selecionado, delegando para editores específicos por tipo.
 */
export default function PropertiesPanel({
  item,
  selectedItems = [],
  items = [],
  onUpdateProps,
  onUpdatePropsMany,
  onUpdateTransform,
  onUpdateTransforms,
  onMultiplyColumns,
  onSeparateItem,
  onSeparateMisgrouped,
  targetRegistryRef,
}) {
  const sameTypeSelectedItems = useMemo(
    () =>
      selectedItems.length > 1
        ? selectedItems.filter((it) => it && it.type === item?.type)
        : item
          ? [item]
          : [],
    [selectedItems, item]
  );
  const hasMultiSelection = sameTypeSelectedItems.length > 1;

  const handleUpdateProps = useCallback(
    (targetId, propUpdates) => {
      if (hasMultiSelection && item && targetId === item.id) {
        const ids = sameTypeSelectedItems.map((it) => it.id);
        if (onUpdatePropsMany) {
          onUpdatePropsMany(ids, propUpdates);
        } else {
          ids.forEach((id) => onUpdateProps?.(id, propUpdates));
        }
        return;
      }
      onUpdateProps?.(targetId, propUpdates);
    },
    [hasMultiSelection, item, sameTypeSelectedItems, onUpdateProps, onUpdatePropsMany]
  );

  if (!item) {
    return (
      <div className="h-full flex flex-col bg-[#141417] text-white select-none">
        <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between">
          <span className="text-xs font-medium text-white/80 tracking-tight">
            Propriedades
          </span>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2">
          <Icon
            icon="carbon:select-window"
            className="text-2xl text-white/20"
          />
          <p className="text-xs font-medium text-white/55">
            Nenhum objeto selecionado
          </p>
          <p className="text-[11px] text-white/35 max-w-[200px] leading-relaxed">
            Selecione um objeto no cenário ou no Outliner para editar propriedades
          </p>
        </div>
      </div>
    );
  }

  const renderEditor = () => {
    switch (item.type) {
      case "pallet":
        return <PalletPropertiesEditor item={item} onUpdateProps={handleUpdateProps} />;
      case "rack":
        return (
          <RackPropertiesEditor
            item={item}
            items={items}
            onUpdateProps={handleUpdateProps}
          />
        );
      case "box":
        return (
          <BoxRailPropertiesEditor
            item={item}
            selectedItems={selectedItems}
            items={items}
            onUpdateProps={handleUpdateProps}
            onUpdateTransform={onUpdateTransform}
            onUpdateTransforms={onUpdateTransforms}
            onMultiplyColumns={onMultiplyColumns}
            onSeparateMisgrouped={onSeparateMisgrouped}
            targetRegistryRef={targetRegistryRef}
          />
        );
      case "drawer_g":
        return (
          <DrawerShelfPropertiesEditor
            item={item}
            selectedItems={selectedItems}
            items={items}
            onUpdateProps={handleUpdateProps}
            onUpdateTransform={onUpdateTransform}
            onUpdateTransforms={onUpdateTransforms}
            onMultiplyColumns={onMultiplyColumns}
            onSeparateMisgrouped={onSeparateMisgrouped}
            targetRegistryRef={targetRegistryRef}
          />
        );
      case "floor":
        return <FloorPropertiesEditor item={item} onUpdateProps={handleUpdateProps} />;
      case "wall":
        return <WallPropertiesEditor item={item} onUpdateProps={handleUpdateProps} />;
      case "industrial_wall":
        return (
          <IndustrialWallPropertiesEditor
            item={item}
            onUpdateProps={handleUpdateProps}
          />
        );
      case "bar":
        return <MetalBarPropertiesEditor item={item} onUpdateProps={handleUpdateProps} />;
      case "cube":
        return <CubePropertiesEditor item={item} onUpdateProps={handleUpdateProps} />;
      case "table":
        return <TablePropertiesEditor item={item} onUpdateProps={handleUpdateProps} />;
      case "electric_forklift":
      case "forklift":
        return (
          <ElectricForkliftPropertiesEditor
            item={item}
            onUpdateProps={handleUpdateProps}
          />
        );
      case "counterbalance_forklift":
        return (
          <CounterbalanceForkliftPropertiesEditor
            item={item}
            onUpdateProps={handleUpdateProps}
          />
        );
      case "girafa_azul":
        return (
          <GirafaAzulPropertiesEditor
            item={item}
            onUpdateProps={handleUpdateProps}
          />
        );
      case "electric_charger":
        return (
          <ElectricChargerPropertiesEditor
            item={item}
            onUpdateProps={handleUpdateProps}
          />
        );
      case "joined":
        return (
          <JoinedModelPropertiesEditor
            item={item}
            onSeparateItem={onSeparateItem}
          />
        );
      default:
        return (
          <p className="text-[11px] text-white/40">
            Este tipo de objeto não possui propriedades editáveis.
          </p>
        );
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#141417] text-white select-none overflow-hidden">
      <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <span className="text-xs font-medium text-white/85 block truncate">
            {hasMultiSelection
              ? `${sameTypeSelectedItems.length} selecionados`
              : item.name || "Objeto"}
          </span>
          <span className="text-[10px] font-mono text-white/35 uppercase">
            {TYPE_LABELS[item.type] || item.type}
          </span>
        </div>
        <span className="text-[10px] font-mono text-white/30 px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.06] shrink-0">
          {hasMultiSelection ? `${sameTypeSelectedItems.length} sel.` : "Props"}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3">{renderEditor()}</div>
    </div>
  );
}
