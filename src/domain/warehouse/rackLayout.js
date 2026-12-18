import {
  BOXES_PER_LAYER,
  CAIXA_ALTURA,
  GAP_Y,
  MAX_PALLET_BOXES,
} from "./crateCatalog";
import {
  PALLET_HEIGHT,
  PALLET_WIDTH,
  PLACA_PLANK_COUNT,
  computePalletLocalExtents,
  isPlacaBase,
} from "./palletMetrics";

// ============================================================================
// CONFIGURAÇÃO DO PORTA-PALETES (em metros reais — 1 unidade 3D = 1 metro)
// Altere os valores abaixo para ajustar facilmente o espaçamento e a estrutura.
// ============================================================================

/** Gap horizontal entre o palete das pontas e as barras metálicas verticais. */
export const PALETE_PORTA_GAP = 0.02;
/** Gap horizontal entre um palete e outro dentro do mesmo vão do Porta-Paletes. */
export const PALETE_PALETE_GAP = 0.07;
/** Largura manual de cada placa individual (em metros). Use null para cálculo automático (1/3 do palete). */
export const LARGURA_PLACA = 0.365;
/** Gap horizontal entre uma placa e outra (as 3 placas que substituem 1 palete). */
export const PLACA_PLACA_GAP = 0.0015;
/** Gap horizontal entre um conjunto de 3 placas e outro conjunto de 3 placas. */
export const PLACA_VAO_PLACA_GAP = 0.002;
/** Gap vertical padrão (topo) entre a carga mais alta do palete e a longarina superior. */
export const PALETE_TOPO_GAP = 0.16;
/** Gap vertical mínimo (topo) quando o palete tem 30 caixas plásticas (6 fileiras). */
export const PALETE_TOPO_GAP_30_CAIXAS = 0.02;

/** Gap vertical mínimo (topo) quando o tipo de palete é Placa. */
export const PLACA_TOPO_GAP = 0.04;
/** Largura/espessura de cada coluna vertical (montante). */
export const COLUNA_LARGURA = 0.08;
/** Altura vertical de cada barra horizontal (longarina). */
export const LONGARINA_ALTURA = 0.08;
/** Profundidade (espessura) de cada barra horizontal (longarina). */
export const LONGARINA_PROFUNDIDADE = 0.05;
/** Espessura das travessas diagonais e horizontais laterais. */
export const TRAVESSA_ESPESSURA = 0.028;
/** Profundidade padrão do Porta-Paletes (eixo Z). */
export const PORTA_PALETE_PROFUNDIDADE = 1.15;
/** Quantidade de camadas de referência para calcular a altura de um nível vazio. */
export const NIVEL_VAZIO_CAMADAS = 5;

/** Cores dos componentes do Porta-Paletes. */
export const RACK_CORES = {
  coluna: "#1d4ed8",
  longarina: "#FF6600",
  travessa: "#94a3b8",
  sapata: "#334155",
};

/**
 * Configuração consolidada do Porta-Paletes (derivada das constantes acima).
 */
export const RACK_CONFIG = {
  postSize: COLUNA_LARGURA,
  beamHeight: LONGARINA_ALTURA,
  beamDepth: LONGARINA_PROFUNDIDADE,
  braceThickness: TRAVESSA_ESPESSURA,
  sideGap: PALETE_PORTA_GAP,
  palletGap: PALETE_PALETE_GAP,
  placaWidth: LARGURA_PLACA,
  placaGap: PLACA_PLACA_GAP,
  placaSetGap: PLACA_VAO_PLACA_GAP,
  forkClearance: PALETE_TOPO_GAP,
  forkClearance30Boxes: PALETE_TOPO_GAP_30_CAIXAS,
  forkClearancePlaca: PLACA_TOPO_GAP,
  defaultDepth: PORTA_PALETE_PROFUNDIDADE,
  emptyLevelLayers: NIVEL_VAZIO_CAMADAS,
  postColor: RACK_CORES.coluna,
  beamColor: RACK_CORES.longarina,
  braceColor: RACK_CORES.travessa,
  footplateColor: RACK_CORES.sapata,
};

/**
 * Converte coordenadas locais (lx, ly, lz) de um Porta-Paletes para coordenadas globais.
 */
export function rackLocalToWorld(
  rackPosition = [0, 0, 0],
  rackRotation = [0, 0, 0],
  lx = 0,
  ly = 0,
  lz = 0
) {
  const rx = rackPosition?.[0] || 0;
  const ry = rackPosition?.[1] || 0;
  const rz = rackPosition?.[2] || 0;
  const rotY = rackRotation?.[1] || 0;
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);

  return [
    Math.round((rx + lx * cosY + lz * sinY) * 10000) / 10000,
    Math.round((ry + ly) * 10000) / 10000,
    Math.round((rz - lx * sinY + lz * cosY) * 10000) / 10000,
  ];
}

/**
 * Calcula o deslocamento local X do slot de pallet (módulo m, vaga s) dentro do Porta-Paletes.
 */
export function getRackSlotLocalX(layout, moduleIdx = 0, slotIdx = 0) {
  const bayCenterX =
    -layout.totalWidth / 2 +
    layout.postSize +
    layout.clearWidth / 2 +
    moduleIdx * layout.moduleStep;
  const slotOffsetX =
    -layout.clearWidth / 2 +
    PALETE_PORTA_GAP +
    PALLET_WIDTH / 2 +
    slotIdx * (PALLET_WIDTH + PALETE_PALETE_GAP);
  return bayCenterX + slotOffsetX;
}

/**
 * Calcula a largura individual de cada uma das 3 placas que substituem 1 palete.
 * Respeita LARGURA_PLACA quando definida manualmente (> 0).
 */
export function getSinglePlacaWidth(gap = PLACA_PLACA_GAP) {
  const manualWidth = Number(LARGURA_PLACA);
  if (Number.isFinite(manualWidth) && manualWidth > 0) {
    return manualWidth;
  }
  return (PALLET_WIDTH - (PLACA_PLANK_COUNT - 1) * gap) / PLACA_PLANK_COUNT;
}

/**
 * Calcula a largura total ocupada por 1 conjunto de 3 placas (incluindo os gaps internos).
 */
export function getPlacaSetWidth(gap = PLACA_PLACA_GAP) {
  const placaWidth = getSinglePlacaWidth(gap);
  return PLACA_PLANK_COUNT * placaWidth + (PLACA_PLANK_COUNT - 1) * gap;
}

/**
 * Calcula o deslocamento local X de uma placa individual (0, 1 ou 2) dentro do conjunto de 3 placas.
 */
export function getPlacaLocalOffsetX(placaIndex = 0, gap = PLACA_PLACA_GAP) {
  const placaWidth = getSinglePlacaWidth(gap);
  const setWidth = getPlacaSetWidth(gap);
  return -setWidth / 2 + placaWidth / 2 + placaIndex * (placaWidth + gap);
}

/**
 * Calcula os deslocamentos locais X centrais de cada vaga de um módulo,
 * aplicando PLACA_VAO_PLACA_GAP entre dois conjuntos de placas e PALETE_PALETE_GAP nos demais casos.
 */
export function getRackModuleSlotCentersX(layout, moduleIdx = 0, slotIsPlaca = []) {
  const bayCenterX =
    -layout.totalWidth / 2 +
    layout.postSize +
    layout.clearWidth / 2 +
    moduleIdx * layout.moduleStep;
  const count = layout.palletsPerLevel;
  const placaSetW = getPlacaSetWidth(PLACA_PLACA_GAP);

  const widths = Array.from({ length: count }, (_, s) =>
    slotIsPlaca[s] ? placaSetW : PALLET_WIDTH
  );
  const gaps = Array.from({ length: Math.max(0, count - 1) }, (_, s) =>
    slotIsPlaca[s] && slotIsPlaca[s + 1] ? PLACA_VAO_PLACA_GAP : PALETE_PALETE_GAP
  );

  const occupiedWidth =
    widths.reduce((sum, w) => sum + w, 0) + gaps.reduce((sum, g) => sum + g, 0);
  let cursorX = -occupiedWidth / 2;

  return widths.map((w, s) => {
    const center = cursorX + w / 2;
    cursorX += w + (gaps[s] ?? 0);
    return bayCenterX + center;
  });
}

/**
 * Calcula largura total (para 1..N porta-paletes lado a lado), altura por nível
 * baseada na altura real dos pallets colocados/gerados em cada nível
 * e elevação das longarinas com topo alinhado ao último nível.
 */
export function computeRackLayout(
  props = {},
  rackPosition = [0, 0, 0],
  rackRotation = [0, 0, 0],
  pallets = [],
  rackId = null
) {
  const levels = Math.min(6, Math.max(1, parseInt(props.levels, 10) || 3));
  const moduleCount = Math.min(50, Math.max(1, parseInt(props.quantity, 10) || 1));
  const palletsPerLevel = Math.min(
    3,
    Math.max(1, parseInt(props.palletsPerLevel, 10) || 2)
  );
  const depth = Math.max(0.7, Number(props.depth) || RACK_CONFIG.defaultDepth);
  const parsedForkClearance = Number(props.forkClearance);
  const baseTopGap =
    Number.isFinite(parsedForkClearance) &&
    props.forkClearance !== "" &&
    props.forkClearance !== null &&
    props.forkClearance !== undefined
      ? Math.max(0, parsedForkClearance)
      : PALETE_TOPO_GAP;

  const postSize = RACK_CONFIG.postSize;
  const beamHeight = RACK_CONFIG.beamHeight;
  const hasAnyPlaca =
    Array.isArray(pallets) && pallets.some((p) => p?.type === "pallet" && isPlacaBase(p.props));
  const placaSetW = getPlacaSetWidth(PLACA_PLACA_GAP);
  const palletClearWidth =
    palletsPerLevel * PALLET_WIDTH +
    2 * PALETE_PORTA_GAP +
    Math.max(0, palletsPerLevel - 1) * PALETE_PALETE_GAP;
  const placaClearWidth =
    palletsPerLevel * placaSetW +
    2 * PALETE_PORTA_GAP +
    Math.max(0, palletsPerLevel - 1) * PLACA_VAO_PLACA_GAP;
  const clearWidth = hasAnyPlaca
    ? Math.max(palletClearWidth, placaClearWidth)
    : palletClearWidth;
  const moduleStep = clearWidth + postSize;
  const totalWidth = moduleCount * clearWidth + (moduleCount + 1) * postSize;

  const emptyFallbackLoadHeight =
    PALLET_HEIGHT +
    RACK_CONFIG.emptyLevelLayers * CAIXA_ALTURA +
    Math.max(0, RACK_CONFIG.emptyLevelLayers - 1) * GAP_Y;

  const rx = rackPosition?.[0] || 0;
  const ry = rackPosition?.[1] || 0;
  const rz = rackPosition?.[2] || 0;
  const rotY = rackRotation?.[1] || 0;
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);

  const attachedByLevel = new Map();
  const freeCandidates = [];

  if (Array.isArray(pallets) && pallets.length > 0) {
    for (const p of pallets) {
      if (!p || p.type !== "pallet") continue;
      const scaleY = Math.max(0.1, Number(p.scale?.[1]) || 1);
      const extents = computePalletLocalExtents(p.props || {});
      const boxType = p.props?.boxType || "plastica";
      const boxCount = parseInt(p.props?.boxCount, 10) || 0;
      const isPlaca = isPlacaBase(p.props);
      const is30Boxes =
        !isPlaca &&
        boxType === "plastica" &&
        Math.ceil(Math.min(MAX_PALLET_BOXES, boxCount) / BOXES_PER_LAYER) >= 6;
      const pRackId = p.rackId || p.props?.rackId;

      if (rackId && pRackId === rackId && p.props?.rackLevel !== undefined) {
        const lvlIdx = parseInt(p.props.rackLevel, 10);
        if (!Number.isNaN(lvlIdx) && lvlIdx >= 0 && lvlIdx < levels) {
          if (!attachedByLevel.has(lvlIdx)) attachedByLevel.set(lvlIdx, []);
          attachedByLevel.get(lvlIdx).push({
            id: p.id,
            height: extents.height * scaleY,
            hasBoxes: boxCount > 0,
            is30Boxes,
            isPlaca,
          });
        }
        continue;
      }

      if (p.hidden || (pRackId && (!rackId || pRackId !== rackId))) {
        continue;
      }

      const px = p.position?.[0] || 0;
      const py = p.position?.[1] || 0;
      const pz = p.position?.[2] || 0;

      const dx = px - rx;
      const dz = pz - rz;
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;
      const ly = py - ry;

      if (Math.abs(lx) <= totalWidth / 2 + 0.18 && Math.abs(lz) <= depth / 2 + 0.38) {
        freeCandidates.push({
          id: p.id,
          ly,
          height: extents.height * scaleY,
          hasBoxes: boxCount > 0,
          is30Boxes,
          isPlaca,
        });
      }
    }
  }

  const usedFreeIds = new Set();
  const levelsData = [];
  let currentSurfaceY = 0;

  for (let lvl = 0; lvl < levels; lvl += 1) {
    const attached = attachedByLevel.get(lvl) || [];
    const matchedFree = [];

    for (const cand of freeCandidates) {
      if (usedFreeIds.has(cand.id)) continue;
      const tolerance = lvl === 0 ? 0.45 : 0.68;
      if (Math.abs(cand.ly - currentSurfaceY) <= tolerance) {
        matchedFree.push(cand);
        usedFreeIds.add(cand.id);
      }
    }

    const levelPallets = [...attached, ...matchedFree];
    const loadedPallets = levelPallets.filter((p) => p.hasBoxes);
    const hasOnlyPlacas =
      levelPallets.length > 0 && levelPallets.every((p) => p.isPlaca);
    const loadedAreOnlyPlacas =
      loadedPallets.length > 0 && loadedPallets.every((p) => p.isPlaca);

    const effectiveLoadHeight =
      loadedPallets.length > 0
        ? Math.max(...loadedPallets.map((p) => p.height))
        : hasOnlyPlacas
          ? Math.max(...levelPallets.map((p) => p.height))
          : emptyFallbackLoadHeight;

    const hasMax30BoxesPallet = loadedPallets.some((p) => p.is30Boxes);
    const useMinimalPlacaGap = hasOnlyPlacas || loadedAreOnlyPlacas;
    const levelTopGap = useMinimalPlacaGap
      ? PLACA_TOPO_GAP
      : hasMax30BoxesPallet
        ? PALETE_TOPO_GAP_30_CAIXAS
        : baseTopGap;

    const clearSpaceHeight = effectiveLoadHeight + levelTopGap;
    const beamTopY = lvl === 0 ? 0 : currentSurfaceY;

    levelsData.push({
      index: lvl,
      levelNumber: lvl + 1,
      surfaceY: Number(currentSurfaceY.toFixed(3)),
      beamTopY: Number(beamTopY.toFixed(3)),
      maxPalletHeight: Number(effectiveLoadHeight.toFixed(3)),
      clearSpaceHeight: Number(clearSpaceHeight.toFixed(3)),
      topGap: Number(levelTopGap.toFixed(3)),
      detectedCount: levelPallets.length,
      loadedCount: loadedPallets.length,
      hasCustomLoad: loadedPallets.length > 0,
    });

    currentSurfaceY = currentSurfaceY + clearSpaceHeight + beamHeight;
  }

  const lastLevel = levelsData[levelsData.length - 1];
  const totalHeight = levels >= 2 ? lastLevel.beamTopY : lastLevel.clearSpaceHeight;

  return {
    levels,
    moduleCount,
    palletsPerLevel,
    clearWidth,
    moduleStep,
    totalWidth,
    depth,
    postSize,
    beamHeight,
    beamDepth: RACK_CONFIG.beamDepth,
    totalHeight: Number(totalHeight.toFixed(3)),
    levelsData,
  };
}
