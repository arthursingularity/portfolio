"use client";

import React, { useMemo, useRef, useLayoutEffect } from "react";
import * as THREE from "three";
import {
  mergeGeometries,
  mergeVertices,
} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  FATOR_ESCALA,
  CAIXA_COMPRIMENTO,
  CAIXA_LARGURA,
  CAIXA_ALTURA,
  GAP_Y,
  GAP_LATERAL,
  BOXES_PER_LAYER,
  MAX_PALLET_BOXES,
  DEFAULT_BOX_COLOR,
  resolveSeedBase,
  computeBoxColor,
} from "./boxConfig";
import {
  getSharedStandardMaterial,
  getInstancedStandardMaterial,
} from "./materialCache";
import UlmaMModel from "./UlmaMModel";
import UlmaPModel from "./UlmaPModel";
import CaixaGancho from "./CaixaGancho";

// Re-exporta para manter compatibilidade
export { FATOR_ESCALA, CAIXA_COMPRIMENTO, CAIXA_LARGURA, CAIXA_ALTURA };

// Dimensões reais do Pallet em metros (1 unidade = 1 metro)
export const PALLET_WIDTH = 1 * FATOR_ESCALA;  // ~0.8155m (Eixo X)
export const PALLET_DEPTH = 1.2 * FATOR_ESCALA;  // ~0.9842m (Eixo Z)
export const PALLET_HEIGHT = 0.10 * FATOR_ESCALA; // ~0.1100m (Eixo Y)

const palletBaseGeoCache = new Map();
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

export function getCachedPalletplasticaGeometries() {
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

export function getPalletplasticaLayout({
  boxCount = 0,
  boxColor = DEFAULT_BOX_COLOR,
  seedBase = 12345,
  height = PALLET_HEIGHT,
}) {
  const validCount = Math.min(MAX_PALLET_BOXES, Math.max(0, parseInt(boxCount, 10) || 0));
  if (validCount <= 0) return { horizontal: [], vertical: [] };

  const boxL = CAIXA_COMPRIMENTO;
  const boxW = CAIXA_LARGURA;
  const boxH = CAIXA_ALTURA;
  const gap = GAP_LATERAL;
  const gapY = GAP_Y;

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

function PalletModel({
  width = PALLET_WIDTH,
  depth = PALLET_DEPTH,
  height = PALLET_HEIGHT,
  color = "#c49a67",
  wireframe = false,
  boxType = "plastica",
  boxCount = 0,
  boxColor = DEFAULT_BOX_COLOR,
  itemId = null,
  modelId = null,
  colorSeed = null,
  seed = null,
  position = null,
}) {
  const horizRef = useRef(null);
  const vertRef = useRef(null);

  const seedBase = useMemo(() => {
    return resolveSeedBase({
      colorSeed,
      seed,
      itemId,
      modelId,
      position,
      fallbackSeed: 12345,
    });
  }, [colorSeed, seed, itemId, modelId, position]);

  const palletMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color,
        roughness: 0.78,
        metalness: 0.05,
        wireframe,
      }),
    [color, wireframe]
  );

  const boxInstMat = useMemo(
    () =>
      getInstancedStandardMaterial({
        roughness: 0.65,
        metalness: 0.05,
        wireframe,
      }),
    [wireframe]
  );

  const palletGeo = useMemo(
    () => getCachedPalletBaseGeometry(width, depth, height),
    [width, depth, height]
  );

  const { geomHorizontal, geomVertical } = useMemo(
    () => getCachedPalletplasticaGeometries(),
    []
  );

  const currentBoxType = boxType || "plastica";

  const boxLayout = useMemo(() => {
    if (currentBoxType !== "plastica") return { horizontal: [], vertical: [] };
    return getPalletplasticaLayout({ boxCount, boxColor, seedBase, height });
  }, [currentBoxType, boxCount, boxColor, seedBase, height]);

  useLayoutEffect(() => {
    const syncMesh = (mesh, list, maxCap) => {
      if (!mesh) return;
      if (!mesh.instanceColor || mesh.instanceColor.count < maxCap) {
        mesh.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array(maxCap * 3).fill(1),
          3
        );
      }
      const mat4 = new THREE.Matrix4();
      mesh.count = list.length;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        mat4.makeTranslation(b.position[0], b.position[1], b.position[2]);
        mesh.setMatrixAt(i, mat4);
        mesh.setColorAt(i, b.color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingBox();
      mesh.computeBoundingSphere();
    };

    syncMesh(horizRef.current, boxLayout.horizontal, 18);
    syncMesh(vertRef.current, boxLayout.vertical, 12);
  }, [boxLayout]);

  return (
    <group position={[0, 0, 0]}>
      <mesh geometry={palletGeo} material={palletMaterial} />
      {currentBoxType === "ulma_m" && (
        <UlmaMModel
          boxCount={boxCount}
          baseY={height}
          wireframe={wireframe}
          itemId={itemId}
          modelId={modelId}
          colorSeed={colorSeed}
          seed={seed}
          position={position}
        />
      )}
      {currentBoxType === "ulma_p" && (
        <UlmaPModel
          boxCount={boxCount}
          baseY={height}
          wireframe={wireframe}
          itemId={itemId}
          modelId={modelId}
          colorSeed={colorSeed}
          seed={seed}
          position={position}
        />
      )}
      {currentBoxType === "caixa_gancho" && (
        <CaixaGancho
          boxCount={boxCount}
          baseY={height}
          wireframe={wireframe}
          itemId={itemId}
          modelId={modelId}
          colorSeed={colorSeed}
          seed={seed}
          position={position}
        />
      )}
      {currentBoxType === "plastica" && boxLayout.horizontal.length > 0 && (
        <instancedMesh
          ref={horizRef}
          args={[geomHorizontal, boxInstMat, 18]}
          frustumCulled={false}
        />
      )}
      {currentBoxType === "plastica" && boxLayout.vertical.length > 0 && (
        <instancedMesh
          ref={vertRef}
          args={[geomVertical, boxInstMat, 12]}
          frustumCulled={false}
        />
      )}
    </group>
  );
}

export default React.memo(PalletModel);
