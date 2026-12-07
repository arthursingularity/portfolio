import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  CAIXA_ALTURA,
  CAIXA_COMPRIMENTO,
  CAIXA_LARGURA,
  GAP_Y,
} from "@/domain/warehouse/crateCatalog";
import { BOX_RAIL_METRICS } from "@/domain/warehouse/crateLayouts";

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
    cachedPlacaGeo = new THREE.BoxGeometry(
      BOX_RAIL_METRICS.tabW,
      BOX_RAIL_METRICS.tabH,
      BOX_RAIL_METRICS.postD + 0.006
    );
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

  const { railH, postW, postD, beamH, gapAbove6th, gapZ } = BOX_RAIL_METRICS;
  const crateW = CAIXA_LARGURA;
  const crateD = CAIXA_COMPRIMENTO;
  const crateH = CAIXA_ALTURA;

  const bridgeLeft = connectedLeft ? GAP_Y / 2 : 0;
  const bridgeRight = connectedRight ? GAP_Y / 2 : 0;
  const topBeamW = crateW + bridgeLeft + bridgeRight;
  const topBeamCenterX = (bridgeRight - bridgeLeft) / 2;
  const railW = crateW + bridgeLeft + bridgeRight;
  const railCenterX = (bridgeRight - bridgeLeft) / 2;

  const effectiveCrateD = isDoubleRail ? 2 * crateD + gapZ : crateD;
  const baseCenterZ = isDoubleRail ? (crateD + gapZ) / 2 : 0;
  const railD = hasVaral ? effectiveCrateD + postD : effectiveCrateD;
  const railCenterZ = baseCenterZ + (hasVaral ? -postD / 2 : 0);

  const stackTopY = railH + 6 * crateH + 5 * GAP_Y;
  const topBeamBottomY = stackTopY + gapAbove6th;
  const postHeight = topBeamBottomY - railH;
  const postCenterY = railH + postHeight / 2;
  const topBeamCenterY = topBeamBottomY + beamH / 2;

  const leftPostX = -crateW / 2 + postW / 2;
  const rightPostX = crateW / 2 - postW / 2;
  const varalZ = -crateD / 2 - postD / 2;

  const parts = [];

  if (hasRail) {
    const viga = new THREE.BoxGeometry(railW, railH, railD);
    viga.translate(railCenterX, railH / 2, railCenterZ);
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
      const postL = new THREE.BoxGeometry(postW, postHeight, postD);
      postL.translate(leftPostX, postCenterY, varalZ);
      parts.push(postL);
    }
    if (!connectedRight) {
      const postR = new THREE.BoxGeometry(postW, postHeight, postD);
      postR.translate(rightPostX, postCenterY, varalZ);
      parts.push(postR);
    }
    const topBeam = new THREE.BoxGeometry(topBeamW, beamH, postD);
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
