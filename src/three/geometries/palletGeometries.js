import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  CAIXA_ALTURA,
  CAIXA_COMPRIMENTO,
  CAIXA_LARGURA,
} from "@/domain/warehouse/crateCatalog";
import {
  PALLET_DEPTH,
  PALLET_HEIGHT,
  PALLET_WIDTH,
  PLACA_HEIGHT,
  getDefaultPlacaWidth,
} from "@/domain/warehouse/palletMetrics";

const palletBaseGeoCache = new Map();
const placaBaseGeoCache = new Map();
let cachedHorizontalBoxGeo = null;
let cachedVerticalBoxGeo = null;

export function getCachedPalletBaseGeometry(
  width = PALLET_WIDTH,
  depth = PALLET_DEPTH,
  height = PALLET_HEIGHT
) {
  const key = `${Number(width).toFixed(4)}_${Number(depth).toFixed(4)}_${Number(height).toFixed(4)}`;
  if (palletBaseGeoCache.has(key)) {
    return palletBaseGeoCache.get(key);
  }

  const parts = [];
  const numTopSlats = 7;
  const slatW = width / (numTopSlats + 6 * 0.285);
  const slatGap = (width - numTopSlats * slatW) / (numTopSlats - 1);

  const topSlatH = height * 0.16;
  const crossBoardH = height * 0.18;
  const bottomRunnerH = height * 0.18;
  const blockH = height - topSlatH - crossBoardH - bottomRunnerH;

  const colW = slatW;
  const colPositionsX = [-width / 2 + colW / 2, 0, width / 2 - colW / 2];

  const endBlockD = depth * 0.115;
  const midBlockD = depth * 0.115;
  const rowPositionsZ = [
    { z: -depth / 2 + endBlockD / 2, d: endBlockD },
    { z: 0, d: midBlockD },
    { z: depth / 2 - endBlockD / 2, d: endBlockD },
  ];

  const yBottomRunner = bottomRunnerH / 2;
  const yBlock = bottomRunnerH + blockH / 2;
  const yCrossBoard = bottomRunnerH + blockH + crossBoardH / 2;
  const yTopSlat = height - topSlatH / 2;

  for (let i = 0; i < numTopSlats; i++) {
    const x = -width / 2 + slatW / 2 + i * (slatW + slatGap);
    const slat = new THREE.BoxGeometry(slatW, topSlatH, depth);
    slat.translate(x, yTopSlat, 0);
    parts.push(slat);
  }

  for (const row of rowPositionsZ) {
    const cross = new THREE.BoxGeometry(width, crossBoardH, row.d);
    cross.translate(0, yCrossBoard, row.z);
    parts.push(cross);
  }

  for (const x of colPositionsX) {
    for (const row of rowPositionsZ) {
      const block = new THREE.BoxGeometry(colW, blockH, row.d);
      block.translate(x, yBlock, row.z);
      parts.push(block);
    }
  }

  for (const x of colPositionsX) {
    const runner = new THREE.BoxGeometry(colW, bottomRunnerH, depth);
    runner.translate(x, yBottomRunner, 0);
    parts.push(runner);
  }

  const raw = mergeGeometries(
    parts.map((g) => (g.index ? g.toNonIndexed() : g)),
    false
  );
  raw.computeVertexNormals();
  const merged = mergeVertices(raw);

  parts.forEach((g) => g.dispose());
  raw.dispose();

  palletBaseGeoCache.set(key, merged);
  return merged;
}

/**
 * Geometria de uma Placa individual fina de madeira (sem pés/blocos).
 */
export function getCachedPlacaBaseGeometry(
  width = getDefaultPlacaWidth(),
  depth = PALLET_DEPTH,
  height = PLACA_HEIGHT
) {
  const key = `placa_${Number(width).toFixed(4)}_${Number(depth).toFixed(4)}_${Number(height).toFixed(4)}`;
  if (placaBaseGeoCache.has(key)) {
    return placaBaseGeoCache.get(key);
  }

  const geo = new THREE.BoxGeometry(width, height, depth);
  geo.translate(0, height / 2, 0);
  geo.computeVertexNormals();

  placaBaseGeoCache.set(key, geo);
  return geo;
}

export function getCachedPalletPlasticGeometries() {
  if (!cachedHorizontalBoxGeo) {
    cachedHorizontalBoxGeo = new THREE.BoxGeometry(
      CAIXA_COMPRIMENTO,
      CAIXA_ALTURA,
      CAIXA_LARGURA
    );
  }
  if (!cachedVerticalBoxGeo) {
    cachedVerticalBoxGeo = new THREE.BoxGeometry(
      CAIXA_LARGURA,
      CAIXA_ALTURA,
      CAIXA_COMPRIMENTO
    );
  }
  return {
    geomHorizontal: cachedHorizontalBoxGeo,
    geomVertical: cachedVerticalBoxGeo,
  };
}
