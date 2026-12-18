import {
  CAIXA_ALTURA,
  CAIXA_GANCHO_PER_LAYER,
  FATOR_ESCALA,
  GAP_Y,
  BOXES_PER_LAYER,
  HOOK_CRATE_SPEC,
  MAX_CAIXA_GANCHO_BOXES,
  MAX_PALLET_BOXES,
  ULMA_M_SPEC,
  ULMA_P_SPEC,
} from "./crateCatalog";

export const PALLET_WIDTH = 1 * FATOR_ESCALA;
export const PALLET_DEPTH = 1.2 * FATOR_ESCALA;
export const PALLET_HEIGHT = 0.1 * FATOR_ESCALA;

export const PLACA_HEIGHT = 0.02 * FATOR_ESCALA;
export const PLACA_MAX_BOXES = 2;
export const PLACA_PLANK_COUNT = 3;
export const PLACA_PLANK_GAP = 0.014 * FATOR_ESCALA;

/** Largura padrão de 1 placa individual (1/3 da largura do palete descontando o gap). */
export function getDefaultPlacaWidth(gap = PLACA_PLANK_GAP) {
  return (PALLET_WIDTH - (PLACA_PLANK_COUNT - 1) * gap) / PLACA_PLANK_COUNT;
}

/** Retorna se o item está configurado como Placa (em vez de Palete). */
export function isPlacaBase(props = {}) {
  return props?.palletBaseType === "placa";
}

/** Altura efetiva da base (Palete tradicional ou Placa fina). */
export function getPalletBaseHeight(props = {}) {
  if (isPlacaBase(props)) {
    return props?.placaHeight ?? PLACA_HEIGHT;
  }
  return props?.height ?? PALLET_HEIGHT;
}

/**
 * Calcula os limites locais exatos de um pallet ou placa (base + caixas empilhadas),
 * compartilhado entre modelBounds e Porta-Paletes para evitar duplicação.
 */
export function computePalletLocalExtents(props = {}) {
  const placa = isPlacaBase(props);
  const baseWidth = placa
    ? props?.width ?? getDefaultPlacaWidth()
    : props?.width ?? PALLET_WIDTH;
  const baseHeight = getPalletBaseHeight(props);
  let minX = -baseWidth / 2;
  let maxX = baseWidth / 2;
  const minY = 0;
  let maxY = baseHeight;
  let minZ = -PALLET_DEPTH / 2;
  let maxZ = PALLET_DEPTH / 2;

  const boxType = props.boxType || "plastica";
  const rawCount = parseInt(props.boxCount, 10) || 0;

  if (rawCount > 0) {
    if (placa) {
      // Placa suporta no máximo 2 caixas plásticas, em apenas 1 fileira de altura.
      const topY = baseHeight + CAIXA_ALTURA;
      maxY = Math.max(maxY, topY);
    } else if (boxType === "plastica") {
      const validCount = Math.min(MAX_PALLET_BOXES, rawCount);
      const layers = Math.ceil(validCount / BOXES_PER_LAYER);
      const topY = baseHeight + layers * CAIXA_ALTURA + (layers - 1) * GAP_Y;
      maxY = Math.max(maxY, topY);
    } else if (boxType === "ulma_m") {
      const validCount = Math.min(ULMA_M_SPEC.maxBoxes, rawCount);
      const tiers = Math.ceil(validCount / ULMA_M_SPEC.columns);
      const topY = baseHeight + tiers * (ULMA_M_SPEC.height + ULMA_M_SPEC.vertGap);
      maxY = Math.max(maxY, topY);
      const totalW = 2 * ULMA_M_SPEC.width + ULMA_M_SPEC.colGap;
      minX = Math.min(minX, -ULMA_M_SPEC.length / 2);
      maxX = Math.max(maxX, ULMA_M_SPEC.length / 2);
      minZ = Math.min(minZ, -totalW / 2);
      maxZ = Math.max(maxZ, totalW / 2);
    } else if (boxType === "ulma_p") {
      const validCount = Math.min(ULMA_P_SPEC.maxBoxes, rawCount);
      const tiers = Math.ceil(validCount / ULMA_P_SPEC.columns);
      const topY = baseHeight + tiers * (ULMA_P_SPEC.height + ULMA_P_SPEC.vertGap);
      maxY = Math.max(maxY, topY);
      const totalW = 2 * ULMA_P_SPEC.width + ULMA_P_SPEC.colGap;
      minX = Math.min(minX, -ULMA_P_SPEC.length / 2);
      maxX = Math.max(maxX, ULMA_P_SPEC.length / 2);
      minZ = Math.min(minZ, -totalW / 2);
      maxZ = Math.max(maxZ, totalW / 2);
    } else if (boxType === "caixa_gancho") {
      const validCount = Math.min(MAX_CAIXA_GANCHO_BOXES, rawCount);
      const tiers = Math.ceil(validCount / CAIXA_GANCHO_PER_LAYER);
      const topY =
        baseHeight +
        tiers * HOOK_CRATE_SPEC.height +
        Math.max(0, tiers - 1) * HOOK_CRATE_SPEC.verticalGap;
      maxY = Math.max(maxY, topY);
      const spanLen =
        HOOK_CRATE_SPEC.maxLengthCount * HOOK_CRATE_SPEC.length +
        (HOOK_CRATE_SPEC.maxLengthCount - 1) * HOOK_CRATE_SPEC.lateralGap;
      const spanWid =
        HOOK_CRATE_SPEC.maxWidthCount * HOOK_CRATE_SPEC.width +
        (HOOK_CRATE_SPEC.maxWidthCount - 1) * HOOK_CRATE_SPEC.lateralGap;
      const isY =
        String(props.orientacao || HOOK_CRATE_SPEC.defaultOrientation).toUpperCase() === "Y";
      const halfX = (isY ? spanWid : spanLen) / 2;
      const halfZ = (isY ? spanLen : spanWid) / 2;
      minX = Math.min(minX, -halfX);
      maxX = Math.max(maxX, halfX);
      minZ = Math.min(minZ, -halfZ);
      maxZ = Math.max(maxZ, halfZ);
    }
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    height: maxY - minY,
  };
}
