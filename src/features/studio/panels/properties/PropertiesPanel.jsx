"use client";

import React from "react";
import { Icon } from "@iconify/react";
import BoxRailPropertiesEditor from "./editors/BoxRailPropertiesEditor";
import CounterbalanceForkliftPropertiesEditor from "./editors/CounterbalanceForkliftPropertiesEditor";
import CubePropertiesEditor from "./editors/CubePropertiesEditor";
import DrawerShelfPropertiesEditor from "./editors/DrawerShelfPropertiesEditor";
import ElectricChargerPropertiesEditor from "./editors/ElectricChargerPropertiesEditor";
import ElectricForkliftPropertiesEditor from "./editors/ElectricForkliftPropertiesEditor";
import FloorPropertiesEditor from "./editors/FloorPropertiesEditor";
import GirafaAzulPropertiesEditor from "./editors/GirafaAzulPropertiesEditor";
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
  onUpdateTransform,
  onUpdateTransforms,
  onMultiplyColumns,
  onSeparateItem,
  onSeparateMisgrouped,
  targetRegistryRef,
}) {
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
        return <PalletPropertiesEditor item={item} onUpdateProps={onUpdateProps} />;
      case "rack":
        return (
          <RackPropertiesEditor
            item={item}
            items={items}
            onUpdateProps={onUpdateProps}
          />
        );
      case "box":
        return (
          <BoxRailPropertiesEditor
            item={item}
            selectedItems={selectedItems}
            items={items}
            onUpdateProps={onUpdateProps}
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
            onUpdateProps={onUpdateProps}
            onUpdateTransform={onUpdateTransform}
            onUpdateTransforms={onUpdateTransforms}
            onMultiplyColumns={onMultiplyColumns}
            onSeparateMisgrouped={onSeparateMisgrouped}
            targetRegistryRef={targetRegistryRef}
          />
        );
      case "floor":
        return <FloorPropertiesEditor item={item} onUpdateProps={onUpdateProps} />;
      case "wall":
        return <WallPropertiesEditor item={item} onUpdateProps={onUpdateProps} />;
      case "bar":
        return <MetalBarPropertiesEditor item={item} onUpdateProps={onUpdateProps} />;
      case "cube":
        return <CubePropertiesEditor item={item} onUpdateProps={onUpdateProps} />;
      case "table":
        return <TablePropertiesEditor item={item} onUpdateProps={onUpdateProps} />;
      case "electric_forklift":
      case "forklift":
        return (
          <ElectricForkliftPropertiesEditor
            item={item}
            onUpdateProps={onUpdateProps}
          />
        );
      case "counterbalance_forklift":
        return (
          <CounterbalanceForkliftPropertiesEditor
            item={item}
            onUpdateProps={onUpdateProps}
          />
        );
      case "girafa_azul":
        return (
          <GirafaAzulPropertiesEditor
            item={item}
            onUpdateProps={onUpdateProps}
          />
        );
      case "electric_charger":
        return (
          <ElectricChargerPropertiesEditor
            item={item}
            onUpdateProps={onUpdateProps}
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
            {item.name || "Objeto"}
          </span>
          <span className="text-[10px] font-mono text-white/35 uppercase">
            {TYPE_LABELS[item.type] || item.type}
          </span>
        </div>
        <span className="text-[10px] font-mono text-white/30 px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.06] shrink-0">
          Props
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3">{renderEditor()}</div>
    </div>
  );
}
