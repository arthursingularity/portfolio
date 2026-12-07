import { CAIXA_ALTURA, GAP_Y } from "./crateCatalog";
import {
  PALLET_HEIGHT,
  PALLET_WIDTH,
  computePalletLocalExtents,
} from "./palletMetrics";

/**
 * Configuração fixa do Porta-Paletes (em metros).
 */
export const RACK_CONFIG = {
  postSize: 0.08,
  beamHeight: 0.11,
  beamDepth: 0.05,
  braceThickness: 0.028,
  sideGap: 0.1,
  forkClearance: 0.16,
  defaultDepth: 1.15,
  emptyLevelLayers: 4,
  postColor: "#1d4ed8",
  beamColor: "#FF6600",
  braceColor: "#94a3b8",
  footplateColor: "#334155",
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
    RACK_CONFIG.sideGap +
    PALLET_WIDTH / 2 +
    slotIdx * (PALLET_WIDTH + RACK_CONFIG.sideGap);
  return bayCenterX + slotOffsetX;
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
  const forkClearance = Math.max(
    0.08,
    Number(props.forkClearance) || RACK_CONFIG.forkClearance
  );

  const postSize = RACK_CONFIG.postSize;
  const beamHeight = RACK_CONFIG.beamHeight;
  const clearWidth =
    palletsPerLevel * PALLET_WIDTH + (palletsPerLevel + 1) * RACK_CONFIG.sideGap;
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
      const boxCount = parseInt(p.props?.boxCount, 10) || 0;
      const pRackId = p.rackId || p.props?.rackId;

      if (rackId && pRackId === rackId && p.props?.rackLevel !== undefined) {
        const lvlIdx = parseInt(p.props.rackLevel, 10);
        if (!Number.isNaN(lvlIdx) && lvlIdx >= 0 && lvlIdx < levels) {
          if (!attachedByLevel.has(lvlIdx)) attachedByLevel.set(lvlIdx, []);
          attachedByLevel.get(lvlIdx).push({
            id: p.id,
            height: extents.height * scaleY,
            hasBoxes: boxCount > 0,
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

    const effectiveLoadHeight =
      loadedPallets.length > 0
        ? Math.max(...loadedPallets.map((p) => p.height))
        : emptyFallbackLoadHeight;

    const clearSpaceHeight = effectiveLoadHeight + forkClearance;
    const beamTopY = lvl === 0 ? 0 : currentSurfaceY;

    levelsData.push({
      index: lvl,
      levelNumber: lvl + 1,
      surfaceY: Number(currentSurfaceY.toFixed(3)),
      beamTopY: Number(beamTopY.toFixed(3)),
      maxPalletHeight: Number(effectiveLoadHeight.toFixed(3)),
      clearSpaceHeight: Number(clearSpaceHeight.toFixed(3)),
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
