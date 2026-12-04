"use client";

import React, { useMemo, useRef, useLayoutEffect } from "react";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  CAIXA_COMPRIMENTO,
  CAIXA_LARGURA,
  CAIXA_ALTURA,
  GAP_Y,
  DEFAULT_BOX_COLOR,
  resolveSeedBase,
  computeBoxColor,
} from "./boxConfig";
import {
  getSharedStandardMaterial,
  getInstancedStandardMaterial,
} from "./materialCache";

const BOX_RAIL_H = 0.070;
const BOX_POST_W = 0.04;
const BOX_POST_D = 0.02;
const BOX_BEAM_H = 0.045;
const BOX_TAB_W = 0.25;
const BOX_TAB_H = 0.09;
const BOX_GAP_ABOVE_6TH = 0.03;
const BOX_GAP_Z = 0.004;

let cachedCrateGeo = null;
let cachedPlacaGeo = null;
const steelGeoCache = new Map();

export function getCachedBoxCrateGeometry() {
  if (!cachedCrateGeo) {
    cachedCrateGeo = new THREE.BoxGeometry(CAIXA_LARGURA, CAIXA_ALTURA, CAIXA_COMPRIMENTO);
  }
  return cachedCrateGeo;
}

export function getCachedBoxPlacaGeometry() {
  if (!cachedPlacaGeo) {
    cachedPlacaGeo = new THREE.BoxGeometry(BOX_TAB_W, BOX_TAB_H, BOX_POST_D + 0.006);
  }
  return cachedPlacaGeo;
}

export function getCachedBoxSteelGeometry({
  hasRail = false,
  hasVaral = false,
  isDoubleRail = false,
  connectedLeft = false,
  connectedRight = false,
} = {}) {
  if (!hasRail && !hasVaral) return null;

  const key = `${hasRail ? 1 : 0}_${hasVaral ? 1 : 0}_${isDoubleRail ? 1 : 0}_${connectedLeft ? 1 : 0}_${connectedRight ? 1 : 0}`;
  if (steelGeoCache.has(key)) {
    return steelGeoCache.get(key);
  }

  const crateW = CAIXA_LARGURA;
  const crateD = CAIXA_COMPRIMENTO;
  const crateH = CAIXA_ALTURA;

  const bridgeLeft = connectedLeft ? GAP_Y / 2 : 0;
  const bridgeRight = connectedRight ? GAP_Y / 2 : 0;
  const topBeamW = crateW + bridgeLeft + bridgeRight;
  const topBeamCenterX = (bridgeRight - bridgeLeft) / 2;
  const railW = crateW + bridgeLeft + bridgeRight;
  const railCenterX = (bridgeRight - bridgeLeft) / 2;

  const effectiveCrateD = isDoubleRail ? 2 * crateD + BOX_GAP_Z : crateD;
  const baseCenterZ = isDoubleRail ? (crateD + BOX_GAP_Z) / 2 : 0;
  const railD = hasVaral ? effectiveCrateD + BOX_POST_D : effectiveCrateD;
  const railCenterZ = baseCenterZ + (hasVaral ? -BOX_POST_D / 2 : 0);

  const stackTopY = BOX_RAIL_H + 6 * crateH + 5 * GAP_Y;
  const topBeamBottomY = stackTopY + BOX_GAP_ABOVE_6TH;
  const postHeight = topBeamBottomY - BOX_RAIL_H;
  const postCenterY = BOX_RAIL_H + postHeight / 2;
  const topBeamCenterY = topBeamBottomY + BOX_BEAM_H / 2;

  const leftPostX = -crateW / 2 + BOX_POST_W / 2;
  const rightPostX = crateW / 2 - BOX_POST_W / 2;
  const varalZ = -crateD / 2 - BOX_POST_D / 2;

  const parts = [];

  if (hasRail) {
    const viga = new THREE.BoxGeometry(railW, BOX_RAIL_H, railD);
    viga.translate(railCenterX, BOX_RAIL_H / 2, railCenterZ);
    parts.push(viga);

    if (!connectedLeft) {
      const footL = new THREE.BoxGeometry(0.06, 0.008, railD - 0.03);
      footL.translate(-crateW * 0.35 + railCenterX, 0.004, railCenterZ);
      parts.push(footL);
    }
    if (!connectedRight) {
      const footR = new THREE.BoxGeometry(0.06, 0.008, railD - 0.03);
      footR.translate(crateW * 0.35 + railCenterX, 0.004, railCenterZ);
      parts.push(footR);
    }
  }

  if (hasVaral) {
    if (!connectedLeft) {
      const postL = new THREE.BoxGeometry(BOX_POST_W, postHeight, BOX_POST_D);
      postL.translate(leftPostX, postCenterY, varalZ);
      parts.push(postL);
    }
    if (!connectedRight) {
      const postR = new THREE.BoxGeometry(BOX_POST_W, postHeight, BOX_POST_D);
      postR.translate(rightPostX, postCenterY, varalZ);
      parts.push(postR);
    }
    const topBeam = new THREE.BoxGeometry(topBeamW, BOX_BEAM_H, BOX_POST_D);
    topBeam.translate(topBeamCenterX, topBeamCenterY, varalZ);
    parts.push(topBeam);
  }

  if (parts.length === 0) {
    steelGeoCache.set(key, null);
    return null;
  }

  const raw = mergeGeometries(
    parts.map((g) => (g.index ? g.toNonIndexed() : g)),
    false
  );
  raw.computeVertexNormals();
  const result = mergeVertices(raw);
  parts.forEach((g) => g.dispose());
  raw.dispose();

  steelGeoCache.set(key, result);
  return result;
}

/**
 * Calcula todos os metadados estruturais e lista de caixas de um BoxModel
 * (reutilizado por BoxModel, InstancedSceneBatcher e exportGlb).
 */
export function getBoxLayoutData(props = {}, meta = {}) {
  const hasRail = Boolean(props.rail || props.trilho);
  const hasVaral = Boolean(hasRail && (props.varal || props.showVaral));
  const isDoubleRail = Boolean(props.doubleRail || props.trilhoDuplo);
  const connectedLeft = Boolean(props.connectedLeft);
  const connectedRight = Boolean(props.connectedRight);

  const baseY = hasRail ? BOX_RAIL_H : 0;
  const targetCount = props.maxHeight ?? props.count ?? 6;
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

  const stackTopY = BOX_RAIL_H + 6 * CAIXA_ALTURA + 5 * GAP_Y;
  const topBeamBottomY = stackTopY + BOX_GAP_ABOVE_6TH;
  const tabCenterY = topBeamBottomY + BOX_TAB_H / 2;
  const varalZ = -CAIXA_COMPRIMENTO / 2 - BOX_POST_D / 2;
  const row2OffsetZ = CAIXA_COMPRIMENTO + BOX_GAP_Z;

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
 * Trilho com Caixas (Warehouse Stacking Rail)
 * - Utiliza geometrias/materiais cacheados e InstancedMesh para todas as caixas da coluna
 */
function BoxModel({
  maxHeight = 6,
  count = 6,
  rail = false,
  trilho = false,
  varal = false,
  showVaral = false,
  doubleRail = false,
  trilhoDuplo = false,
  connectedLeft = false,
  connectedRight = false,
  boxColor = DEFAULT_BOX_COLOR,
  selectedColors = null,
  boxColors = null,
  wireframe = false,
  itemId = null,
  modelId = null,
  colorSeed = null,
  seed = null,
  position = null,
}) {
  const instRef = useRef(null);

  const layout = useMemo(
    () =>
      getBoxLayoutData(
        {
          maxHeight,
          count,
          rail,
          trilho,
          varal,
          showVaral,
          doubleRail,
          trilhoDuplo,
          connectedLeft,
          connectedRight,
          boxColor,
          selectedColors,
          boxColors,
          colorSeed,
          seed,
        },
        { itemId, modelId, position }
      ),
    [
      maxHeight,
      count,
      rail,
      trilho,
      varal,
      showVaral,
      doubleRail,
      trilhoDuplo,
      connectedLeft,
      connectedRight,
      boxColor,
      selectedColors,
      boxColors,
      colorSeed,
      seed,
      itemId,
      modelId,
      position,
    ]
  );

  const crateGeo = useMemo(() => getCachedBoxCrateGeometry(), []);
  const placaGeo = useMemo(
    () => (layout.hasVaral ? getCachedBoxPlacaGeometry() : null),
    [layout.hasVaral]
  );
  const steelStructureGeo = useMemo(
    () =>
      getCachedBoxSteelGeometry({
        hasRail: layout.hasRail,
        hasVaral: layout.hasVaral,
        isDoubleRail: layout.isDoubleRail,
        connectedLeft: layout.connectedLeft,
        connectedRight: layout.connectedRight,
      }),
    [
      layout.hasRail,
      layout.hasVaral,
      layout.isDoubleRail,
      layout.connectedLeft,
      layout.connectedRight,
    ]
  );

  const orangeMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#FF6600",
        roughness: 0.38,
        metalness: 0.33,
        wireframe,
      }),
    [wireframe]
  );

  const blackPlacaMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#18181b",
        roughness: 0.5,
        metalness: 0.2,
        wireframe,
      }),
    [wireframe]
  );

  const crateInstMat = useMemo(
    () =>
      getInstancedStandardMaterial({
        roughness: 0.65,
        metalness: 0.05,
        wireframe,
      }),
    [wireframe]
  );

  useLayoutEffect(() => {
    const mesh = instRef.current;
    if (!mesh || layout.crates.length === 0) return;

    const dummyMat = new THREE.Matrix4();
    if (!mesh.instanceColor || mesh.instanceColor.count < 12) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(12 * 3).fill(1),
        3
      );
    }

    mesh.count = layout.crates.length;
    for (let i = 0; i < layout.crates.length; i++) {
      const c = layout.crates[i];
      dummyMat.makeTranslation(c.position[0], c.position[1], c.position[2]);
      mesh.setMatrixAt(i, dummyMat);
      mesh.setColorAt(i, c.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  }, [layout.crates]);

  return (
    <group position={[0, 0, 0]}>
      {steelStructureGeo && (
        <mesh geometry={steelStructureGeo} material={orangeMat} />
      )}

      {layout.hasVaral && placaGeo && layout.placaPosition && (
        <mesh
          geometry={placaGeo}
          material={blackPlacaMat}
          position={layout.placaPosition}
        />
      )}

      {layout.crates.length > 0 && (
        <instancedMesh
          ref={instRef}
          args={[crateGeo, crateInstMat, 12]}
          frustumCulled={false}
        />
      )}
    </group>
  );
}

export default React.memo(BoxModel);
