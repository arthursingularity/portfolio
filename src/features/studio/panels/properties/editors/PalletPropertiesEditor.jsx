"use client";

import React from "react";
import {
  BOX_PALETTE_COLORS,
  CAIXA_GANCHO_PER_LAYER,
  DEFAULT_BOX_COLOR,
  MAX_CAIXA_GANCHO_BOXES,
} from "@/domain/warehouse/crateCatalog";
import { PLACA_MAX_BOXES } from "@/domain/warehouse/palletMetrics";
import AddressTypeToggle from "../shared/AddressTypeToggle";

const BOX_TYPES = [
  { id: "plastica", label: "Caixa Plástica", max: 30, perTier: 5, gridCols: "grid-cols-7", presets: [0, 5, 10, 15, 20, 25, 30] },
  { id: "ulma_m", label: "Ulma M", max: 12, perTier: 2, gridCols: "grid-cols-7", presets: [0, 2, 4, 6, 8, 10, 12] },
  { id: "ulma_p", label: "Ulma P", max: 24, perTier: 2, gridCols: "grid-cols-7", presets: [0, 4, 8, 12, 16, 20, 24] },
  {
    id: "caixa_gancho",
    label: "Caixa Gancho",
    max: MAX_CAIXA_GANCHO_BOXES,
    perTier: CAIXA_GANCHO_PER_LAYER,
    gridCols: "grid-cols-6",
    presets: [0, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250],
  },
];

const PALLET_BASE_TYPES = [
  { id: "palete", label: "Palete" },
  { id: "placa", label: "Placa" },
];

const PLACA_BOX_SPEC = {
  id: "plastica",
  label: "Caixa Plástica",
  max: PLACA_MAX_BOXES,
  perTier: PLACA_MAX_BOXES,
  gridCols: "grid-cols-3",
  presets: [0, 1, 2],
};

/**
 * Editor de propriedades para Pallets e suas cargas (Plástica, Ulma M/P, Caixa Gancho).
 * Para pallets de Porta-Paletes, permite alternar entre Palete tradicional e Placa fina.
 */
export default function PalletPropertiesEditor({ item, onUpdateProps }) {
  const isRackPallet = Boolean(
    item.isRackPallet || item.rackId || item.props?.rackId
  );
  const palletBaseType = item.props?.palletBaseType === "placa" ? "placa" : "palete";
  const isPlaca = palletBaseType === "placa";

  const boxType = isPlaca ? "plastica" : item.props?.boxType || "plastica";
  const spec = isPlaca
    ? PLACA_BOX_SPEC
    : BOX_TYPES.find((t) => t.id === boxType) || BOX_TYPES[0];
  const boxCount = Math.min(spec.max, Math.max(0, Number(item.props?.boxCount) || 0));
  const boxColor = item.props?.boxColor || DEFAULT_BOX_COLOR;
  const tiers = boxCount > 0 ? Math.ceil(boxCount / spec.perTier) : 0;

  const handleBaseTypeChange = (nextBaseType) => {
    if (nextBaseType === "placa") {
      onUpdateProps(item.id, {
        palletBaseType: "placa",
        boxType: "plastica",
        boxCount: Math.min(boxCount, PLACA_MAX_BOXES),
      });
    } else {
      onUpdateProps(item.id, { palletBaseType: "palete" });
    }
  };

  const handleBoxTypeChange = (nextType) => {
    const nextSpec = BOX_TYPES.find((t) => t.id === nextType) || BOX_TYPES[0];
    onUpdateProps(item.id, {
      boxType: nextType,
      boxCount: Math.min(boxCount, nextSpec.max),
    });
  };

  const setCount = (val) => {
    const clamped = Math.min(spec.max, Math.max(0, Math.round(Number(val) || 0)));
    onUpdateProps(item.id, { boxCount: clamped });
  };

  const normalizedAddressType =
    item.props?.addressType === "F" ||
    String(item.props?.addressType || "").toLowerCase() === "fixo"
      ? "F"
      : "D";

  return (
    <div className="flex flex-col gap-3.5">
      <AddressTypeToggle
        value={normalizedAddressType}
        onChange={(val) => onUpdateProps(item.id, { addressType: val })}
      />

      {isRackPallet && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium text-white/55">
            Tipo de Palete
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {PALLET_BASE_TYPES.map((baseOption) => {
              const active = palletBaseType === baseOption.id;
              return (
                <button
                  key={baseOption.id}
                  type="button"
                  onClick={() => handleBaseTypeChange(baseOption.id)}
                  className={`px-2 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-white text-black border-white"
                      : "bg-white/[0.04] border-white/[0.08] text-white/70 hover:bg-white/[0.08] hover:text-white"
                  }`}
                >
                  {baseOption.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!isPlaca && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium text-white/55">
            Tipo de Carga
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {BOX_TYPES.map((typeOption) => {
              const active = boxType === typeOption.id;
              return (
                <button
                  key={typeOption.id}
                  type="button"
                  onClick={() => handleBoxTypeChange(typeOption.id)}
                  className={`px-2 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-white text-black border-white"
                      : "bg-white/[0.04] border-white/[0.08] text-white/70 hover:bg-white/[0.08] hover:text-white"
                  }`}
                >
                  {typeOption.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-white/55">
            Quantidade de Caixas
          </span>
          <span className="text-[10px] font-mono text-white/40">
            {tiers} lastro{tiers === 1 ? "" : "s"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCount(boxCount - 1)}
            className="w-7 h-7 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-white text-xs font-mono cursor-pointer"
          >
            -
          </button>
          <input
            type="number"
            min={0}
            max={spec.max}
            value={boxCount}
            onChange={(e) => setCount(e.target.value)}
            className="flex-1 h-7 bg-[#121214] border border-white/10 rounded px-2 text-center text-xs font-mono text-white outline-none focus:border-white/30"
          />
          <button
            type="button"
            onClick={() => setCount(boxCount + 1)}
            className="w-7 h-7 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-white text-xs font-mono cursor-pointer"
          >
            +
          </button>
        </div>

        <input
          type="range"
          min={0}
          max={spec.max}
          value={boxCount}
          onChange={(e) => setCount(e.target.value)}
          className="w-full accent-white cursor-pointer"
        />

        <div className={`grid ${spec.gridCols} gap-1`}>
          {spec.presets.map((preset) => {
            const active = boxCount === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => setCount(preset)}
                className={`py-1 rounded border text-[10px] font-mono transition-colors cursor-pointer ${
                  active
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-white/[0.04] border-white/[0.08] text-white/65 hover:bg-white/[0.08]"
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>
      </div>

      {boxType === "plastica" && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium text-white/55">
            Cor das Caixas
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {BOX_PALETTE_COLORS.map((swatch) => {
              const active = boxColor.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  title={swatch.name}
                  onClick={() => onUpdateProps(item.id, { boxColor: swatch.hex })}
                  className={`flex items-center gap-1.5 px-1.5 py-1 rounded border text-[10px] transition-colors cursor-pointer ${
                    active
                      ? "bg-white/[0.12] border-white/50 text-white"
                      : "bg-white/[0.03] border-white/[0.08] text-white/65 hover:border-white/25"
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                    style={{ backgroundColor: swatch.hex }}
                  />
                  <span className="truncate">{swatch.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
