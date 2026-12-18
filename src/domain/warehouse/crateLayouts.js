import {
  BOXES_PER_LAYER,
  CAIXA_ALTURA,
  CAIXA_COMPRIMENTO,
  CAIXA_LARGURA,
  DEFAULT_BOX_COLOR,
  GAP_LATERAL,
  GAP_Y,
  HOOK_CRATE_SPEC,
  MAX_PALLET_BOXES,
  ULMA_M_SPEC,
  ULMA_P_SPEC,
} from "./crateCatalog";
import {
  computeBoxColor,
  computeHookCrateColor,
  computeUlmaColor,
  resolveSeedBase,
} from "./deterministicColor";
import { PALLET_HEIGHT, PLACA_MAX_BOXES } from "./palletMetrics";
import { isBoxRailDynamicAddress } from "./addressCodes";

export const BOX_RAIL_METRICS = {
  railH: 0.07,
  postW: 0.04,
  postD: 0.02,
  beamH: 0.045,
  tabW: 0.25,
  tabH: 0.09,
  gapAbove6th: 0.03,
  gapZ: 0.004,
};

/**
 * Calcula todos os metadados estruturais e lista de caixas de uma coluna BoxModel
 * (reutilizado por BoxRailColumnModel, InstancedSceneBatcher e glbBatchPopulator).
 */
export function getBoxRailLayoutData(props = {}, meta = {}) {
  const hasRail = Boolean(props.rail || props.trilho);
  const hasVaral = Boolean(hasRail && (props.varal || props.showVaral));
  const isDoubleRail = Boolean(props.doubleRail || props.trilhoDuplo);
  const connectedLeft = Boolean(props.connectedLeft);
  const connectedRight = Boolean(props.connectedRight);

  const baseY = hasRail ? BOX_RAIL_METRICS.railH : 0;
  const hideBoxes = isBoxRailDynamicAddress(props);
  const targetCount = hideBoxes ? 0 : (props.maxHeight ?? props.count ?? 6);
  const safeCount = Math.min(6, Math.max(0, targetCount));

  const seedBase = resolveSeedBase({
    colorSeed: props.colorSeed,
    seed: props.seed,
    itemId: meta.itemId ?? props.itemId,
    modelId: meta.modelId ?? props.modelId,
    position: meta.position ?? props.position,
    fallbackSeed: 12345,
  });

  const steelKey =
    hasRail || hasVaral
      ? `${hasRail ? 1 : 0}_${hasVaral ? 1 : 0}_${isDoubleRail ? 1 : 0}_${connectedLeft ? 1 : 0}_${connectedRight ? 1 : 0}`
      : null;

  const stackTopY = BOX_RAIL_METRICS.railH + 6 * CAIXA_ALTURA + 5 * GAP_Y;
  const topBeamBottomY = stackTopY + BOX_RAIL_METRICS.gapAbove6th;
  const tabCenterY = topBeamBottomY + BOX_RAIL_METRICS.tabH / 2;
  const varalZ = -CAIXA_COMPRIMENTO / 2 - BOX_RAIL_METRICS.postD / 2;
  const row2OffsetZ = CAIXA_COMPRIMENTO + BOX_RAIL_METRICS.gapZ;

  const resolveHex = (tierIdx) => {
    if (Array.isArray(props.boxColors) && props.boxColors[tierIdx]) {
      return props.boxColors[tierIdx];
    }
    if (Array.isArray(props.selectedColors) && props.selectedColors.length > 0) {
      return props.selectedColors[tierIdx % props.selectedColors.length];
    }
    if (props.boxColor) {
      return props.boxColor;
    }
    return DEFAULT_BOX_COLOR;
  };

  const crates = [];
  for (let tierIdx = 0; tierIdx < safeCount; tierIdx++) {
    const crateY = baseY + (tierIdx + 0.5) * CAIXA_ALTURA + tierIdx * GAP_Y;
    const hex = resolveHex(tierIdx);
    crates.push({
      position: [0, crateY, 0],
      color: computeBoxColor(hex, seedBase, tierIdx),
      hex,
      seedBase,
      seedIndex: tierIdx,
    });
  }

  if (isDoubleRail && safeCount > 0) {
    for (let tierIdx = 0; tierIdx < safeCount; tierIdx++) {
      const crateY = baseY + (tierIdx + 0.5) * CAIXA_ALTURA + tierIdx * GAP_Y;
      const hex = resolveHex(tierIdx);
      crates.push({
        position: [0, crateY, row2OffsetZ],
        color: computeBoxColor(hex, seedBase, tierIdx + 12),
        hex,
        seedBase,
        seedIndex: tierIdx + 12,
      });
    }
  }

  return {
    hasRail,
    hasVaral,
    isDoubleRail,
    connectedLeft,
    connectedRight,
    steelKey,
    placaPosition: hasVaral ? [0, tabCenterY, varalZ] : null,
    crates,
  };
}

/**
 * Calcula disposição horizontal e vertical das caixas plásticas sobre o pallet ou placa.
 * Quando palletBaseType === "placa": no máximo 2 caixas, 1 fileira de altura, uma atrás da outra (eixo Z).
 */
export function getPalletPlasticCratesLayout({
  boxCount = 0,
  boxColor = DEFAULT_BOX_COLOR,
  seedBase = 12345,
  height = PALLET_HEIGHT,
  palletBaseType = "palete",
}) {
  const boxL = CAIXA_COMPRIMENTO;
  const boxW = CAIXA_LARGURA;
  const boxH = CAIXA_ALTURA;
  const gap = GAP_LATERAL;
  const gapY = GAP_Y;

  if (palletBaseType === "placa") {
    const validCount = Math.min(PLACA_MAX_BOXES, Math.max(0, parseInt(boxCount, 10) || 0));
    if (validCount <= 0) return { horizontal: [], vertical: [] };

    // Caixas giradas em 90º (vertical): lado menor em X, lado maior em Z, 1 fileira de altura.
    const depth2 = 2 * boxL + gap;
    const startZ2 = -depth2 / 2;
    const y = height + boxH / 2;
    const zPositions = [startZ2 + boxL / 2, startZ2 + boxL + gap + boxL / 2];

    const vertical = [];
    for (let i = 0; i < validCount; i++) {
      vertical.push({
        position: [0, y, zPositions[i]],
        color: computeBoxColor(boxColor, seedBase, i),
        seedIndex: i,
      });
    }
    return { horizontal: [], vertical };
  }

  const validCount = Math.min(MAX_PALLET_BOXES, Math.max(0, parseInt(boxCount, 10) || 0));
  if (validCount <= 0) return { horizontal: [], vertical: [] };

  const patternWidth = boxL + gap + boxW;
  const leftColX = -patternWidth / 2 + boxL / 2;
  const rightColX = patternWidth / 2 - boxW / 2;

  const depth3 = 3 * boxW + 2 * gap;
  const startZ3 = -depth3 / 2;
  const depth2 = 2 * boxL + gap;
  const startZ2 = -depth2 / 2;

  const boxConfigs = [
    { x: leftColX, z: startZ3 + boxW / 2, isVertical: false },
    { x: leftColX, z: startZ3 + boxW + gap + boxW / 2, isVertical: false },
    { x: leftColX, z: startZ3 + 2 * (boxW + gap) + boxW / 2, isVertical: false },
    { x: rightColX, z: startZ2 + boxL / 2, isVertical: true },
    { x: rightColX, z: startZ2 + boxL + gap + boxL / 2, isVertical: true },
  ];

  const horizontal = [];
  const vertical = [];

  for (let i = 0; i < validCount; i++) {
    const layerIdx = Math.floor(i / BOXES_PER_LAYER);
    const boxInLayer = i % BOXES_PER_LAYER;
    const cfg = boxConfigs[boxInLayer];
    const y = height + layerIdx * (boxH + gapY) + boxH / 2;
    const entry = {
      position: [cfg.x, y, cfg.z],
      color: computeBoxColor(boxColor, seedBase, i),
      seedIndex: i,
    };
    if (cfg.isVertical) {
      vertical.push(entry);
    } else {
      horizontal.push(entry);
    }
  }

  return { horizontal, vertical };
}

/**
 * Calcula layout empilhado paramétrico para caixas ULMA (compartilhado entre M e P).
 */
export function computeUlmaStackLayout(
  spec,
  { boxCount = spec.maxBoxes, baseY = 0, seedBase = spec.fallbackSeed } = {}
) {
  const safeCount = Math.min(spec.maxBoxes, Math.max(0, parseInt(boxCount, 10) || 0));
  if (safeCount <= 0) return [];
  const offsetX = (spec.width + spec.colGap) / 2;

  return Array.from({ length: safeCount }, (_, i) => {
    const tier = Math.floor(i / spec.columns);
    const col = i % spec.columns;
    const localX = col === 0 ? -offsetX : offsetX;
    const y = baseY + (tier + 0.5) * (spec.height + spec.vertGap);
    return {
      position: [localX, y, 0],
      color: computeUlmaColor(seedBase, i, spec),
      seedIndex: i,
    };
  });
}

export function getUlmaMLayout(params) {
  return computeUlmaStackLayout(ULMA_M_SPEC, params);
}

export function getUlmaPLayout(params) {
  return computeUlmaStackLayout(ULMA_P_SPEC, params);
}

/**
 * Calcula posições e cores da grade empilhada de Caixa Gancho no pallet.
 */
export function getHookCrateLayout({
  boxCount = HOOK_CRATE_SPEC.maxBoxes,
  baseY = 0,
  seedBase = HOOK_CRATE_SPEC.fallbackSeed,
}) {
  const safeCount = Math.min(
    HOOK_CRATE_SPEC.maxBoxes,
    Math.max(0, parseInt(boxCount, 10) || 0)
  );
  if (safeCount <= 0) return [];

  const stepX = HOOK_CRATE_SPEC.length + HOOK_CRATE_SPEC.lateralGap;
  const stepZ = HOOK_CRATE_SPEC.width + HOOK_CRATE_SPEC.lateralGap;
  const stepY = HOOK_CRATE_SPEC.height + HOOK_CRATE_SPEC.verticalGap;

  return Array.from({ length: safeCount }, (_, i) => {
    const tier = Math.floor(i / HOOK_CRATE_SPEC.perLayer);
    const posInLayer = i % HOOK_CRATE_SPEC.perLayer;
    const colX = posInLayer % HOOK_CRATE_SPEC.maxLengthCount;
    const rowZ = Math.floor(posInLayer / HOOK_CRATE_SPEC.maxLengthCount);

    const x = (colX - (HOOK_CRATE_SPEC.maxLengthCount - 1) / 2) * stepX;
    const z = (rowZ - (HOOK_CRATE_SPEC.maxWidthCount - 1) / 2) * stepZ;
    const y = baseY + tier * stepY + HOOK_CRATE_SPEC.height / 2;

    return {
      position: [x, y, z],
      color: computeHookCrateColor(seedBase, i),
      seedIndex: i,
    };
  });
}

export function getBoxRailColumnCount(props = {}) {
  if (props?.boxMode !== "conjunto") return 1;
  return Math.max(1, Math.min(200, parseInt(props.columnCount, 10) || 1));
}