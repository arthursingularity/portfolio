"use client";

import {
  CAIXA_ALTURA,
  GAP_Y,
  BOXES_PER_LAYER,
  MAX_PALLET_BOXES,
  ULMA_M_LARGURA,
  ULMA_M_COMPRIMENTO,
  ULMA_M_ALTURA,
  MAX_ULMA_M_BOXES,
  ULMA_P_LARGURA,
  ULMA_P_COMPRIMENTO,
  ULMA_P_ALTURA,
  MAX_ULMA_P_BOXES,
  CAIXA_GANCHO_LARGURA,
  CAIXA_GANCHO_COMPRIMENTO,
  CAIXA_GANCHO_ALTURA,
  CAIXA_GANCHO_ORIENTACAO,
  CAIXA_GANCHO_LARGURA_MAX,
  CAIXA_GANCHO_COMPRIMENTO_MAX,
  CAIXA_GANCHO_PER_LAYER,
  MAX_CAIXA_GANCHO_BOXES,
} from "./boxConfig";
import {
  PALLET_WIDTH,
  PALLET_DEPTH,
  PALLET_HEIGHT,
} from "./PalletModel";
import {
  GAP_COLUNAS as ULMA_M_GAP_COL,
  GAP_VERTICAL as ULMA_M_GAP_VER,
} from "./UlmaMModel";
import {
  GAP_COLUNAS as ULMA_P_GAP_COL,
  GAP_VERTICAL as ULMA_P_GAP_VER,
} from "./UlmaPModel";
import {
  GAP_LATERAL as CG_GAP_LAT,
  GAP_VERTICAL as CG_GAP_VER,
} from "./CaixaGancho";

/**
 * Calcula os limites locais exatos de um pallet (madeira + caixas empilhadas),
 * compartilhado entre modelBounds e Porta-Paletes para evitar duplicacao.
 */
export function computePalletLocalExtents(props = {}) {
  let minX = -PALLET_WIDTH / 2;
  let maxX = PALLET_WIDTH / 2;
  const minY = 0;
  let maxY = PALLET_HEIGHT;
  let minZ = -PALLET_DEPTH / 2;
  let maxZ = PALLET_DEPTH / 2;

  const boxType = props.boxType || "plastica";
  const rawCount = parseInt(props.boxCount, 10) || 0;

  if (rawCount > 0) {
    if (boxType === "plastica") {
      const validCount = Math.min(MAX_PALLET_BOXES, rawCount);
      const layers = Math.ceil(validCount / BOXES_PER_LAYER);
      const topY = PALLET_HEIGHT + layers * CAIXA_ALTURA + (layers - 1) * GAP_Y;
      maxY = Math.max(maxY, topY);
    } else if (boxType === "ulma_m") {
      const validCount = Math.min(MAX_ULMA_M_BOXES, rawCount);
      const tiers = Math.ceil(validCount / 2);
      const topY = PALLET_HEIGHT + tiers * (ULMA_M_ALTURA + ULMA_M_GAP_VER);
      maxY = Math.max(maxY, topY);
      const totalW = 2 * ULMA_M_LARGURA + ULMA_M_GAP_COL;
      minX = Math.min(minX, -ULMA_M_COMPRIMENTO / 2);
      maxX = Math.max(maxX, ULMA_M_COMPRIMENTO / 2);
      minZ = Math.min(minZ, -totalW / 2);
      maxZ = Math.max(maxZ, totalW / 2);
    } else if (boxType === "ulma_p") {
      const validCount = Math.min(MAX_ULMA_P_BOXES, rawCount);
      const tiers = Math.ceil(validCount / 2);
      const topY = PALLET_HEIGHT + tiers * (ULMA_P_ALTURA + ULMA_P_GAP_VER);
      maxY = Math.max(maxY, topY);
      const totalW = 2 * ULMA_P_LARGURA + ULMA_P_GAP_COL;
      minX = Math.min(minX, -ULMA_P_COMPRIMENTO / 2);
      maxX = Math.max(maxX, ULMA_P_COMPRIMENTO / 2);
      minZ = Math.min(minZ, -totalW / 2);
      maxZ = Math.max(maxZ, totalW / 2);
    } else if (boxType === "caixa_gancho") {
      const validCount = Math.min(MAX_CAIXA_GANCHO_BOXES, rawCount);
      const tiers = Math.ceil(validCount / CAIXA_GANCHO_PER_LAYER);
      const topY =
        PALLET_HEIGHT +
        tiers * CAIXA_GANCHO_ALTURA +
        Math.max(0, tiers - 1) * CG_GAP_VER;
      maxY = Math.max(maxY, topY);
      const spanLen =
        CAIXA_GANCHO_COMPRIMENTO_MAX * CAIXA_GANCHO_COMPRIMENTO +
        (CAIXA_GANCHO_COMPRIMENTO_MAX - 1) * CG_GAP_LAT;
      const spanWid =
        CAIXA_GANCHO_LARGURA_MAX * CAIXA_GANCHO_LARGURA +
        (CAIXA_GANCHO_LARGURA_MAX - 1) * CG_GAP_LAT;
      const isY =
        String(props.orientacao || CAIXA_GANCHO_ORIENTACAO).toUpperCase() === "Y";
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
