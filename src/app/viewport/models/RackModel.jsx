"use client";

import React, { useMemo, useEffect } from "react";
import * as THREE from "three";
import { CAIXA_ALTURA, GAP_Y } from "./boxConfig";
import { PALLET_WIDTH, PALLET_HEIGHT } from "./PalletModel";
import { computePalletLocalExtents } from "./palletMetrics";
import { getSharedStandardMaterial } from "./materialCache";

/**
 * Configuracao fixa do Porta-Paletes (em metros).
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
export function rackLocalToWorld(rackPosition = [0, 0, 0], rackRotation = [0, 0, 0], lx = 0, ly = 0, lz = 0) {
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
 * Calcula o deslocamento local X do slot de pallet (modulo m, vaga s) dentro do Porta-Paletes.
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
 * Calcula largura total (para 1..N porta-paletes lado a lado), altura por nivel
 * baseada na altura real dos pallets colocados/gerados em cada nivel
 * e elevacao das longarinas com topo alinhado ao ultimo nivel.
 */
export function computeRackLayout(
  props = {},
  rackPosition = [0, 0, 0],
  rackRotation = [0, 0, 0],
  pallets = [],
  rackId = null
) {
  const levels = Math.min(6, Math.max(1, parseInt(props.levels, 10) || 3));
  const moduleCount = Math.min(
    50,
    Math.max(1, parseInt(props.quantity, 10) || 1)
  );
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

  // Altura padrao para nivel quando todos os pallets estiverem vazios (0 caixas)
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

      if (
        Math.abs(lx) <= totalWidth / 2 + 0.18 &&
        Math.abs(lz) <= depth / 2 + 0.38
      ) {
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

    // Se houver ao menos um pallet com caixas no nivel, ajusta a altura pela carga mais alta.
    // Se todos estiverem vazios (0 caixas), mantem o vao padrao de prateleira para nao achatar os niveis.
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
  const totalHeight =
    levels >= 2 ? lastLevel.beamTopY : lastLevel.clearSpaceHeight;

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

function RackSideFrame({
  xPos,
  halfZ,
  postGeo,
  footplateGeo,
  footplateH,
  braceHGeo,
  braceDiagGeo,
  braces,
  totalHeight,
  postMaterial,
  braceMaterial,
  footplateMaterial,
}) {
  return (
    <group position={[xPos, 0, 0]}>
      {/* Coluna frontal */}
      <mesh
        position={[0, totalHeight / 2, halfZ]}
        geometry={postGeo}
        material={postMaterial}
        castShadow
        receiveShadow
      />
      <mesh
        position={[0, footplateH / 2, halfZ]}
        geometry={footplateGeo}
        material={footplateMaterial}
        receiveShadow
      />

      {/* Coluna traseira */}
      <mesh
        position={[0, totalHeight / 2, -halfZ]}
        geometry={postGeo}
        material={postMaterial}
        castShadow
        receiveShadow
      />
      <mesh
        position={[0, footplateH / 2, -halfZ]}
        geometry={footplateGeo}
        material={footplateMaterial}
        receiveShadow
      />

      {/* Contraventamento lateral sem ultrapassar a ultima longarina */}
      {braces.map((b) => (
        <mesh
          key={b.key}
          position={b.pos}
          rotation={[b.rotX, 0, 0]}
          geometry={b.isHorizontal ? braceHGeo : braceDiagGeo}
          material={braceMaterial}
          castShadow
        />
      ))}
    </group>
  );
}

const RackModel = React.memo(function RackModel({
  rackId = null,
  rackPosition = [0, 0, 0],
  rackRotation = [0, 0, 0],
  pallets = [],
  levels,
  quantity,
  palletsPerLevel,
  depth: depthProp,
  forkClearance,
}) {
  const layout = useMemo(
    () =>
      computeRackLayout(
        {
          levels,
          quantity,
          palletsPerLevel,
          depth: depthProp,
          forkClearance,
        },
        rackPosition,
        rackRotation,
        pallets,
        rackId
      ),
    [
      levels,
      quantity,
      palletsPerLevel,
      depthProp,
      forkClearance,
      rackPosition,
      rackRotation,
      pallets,
      rackId,
    ]
  );

  const postMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: RACK_CONFIG.postColor,
        roughness: 0.42,
        metalness: 0.45,
      }),
    []
  );

  const beamMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: RACK_CONFIG.beamColor,
        roughness: 0.38,
        metalness: 0.35,
      }),
    []
  );

  const braceMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: RACK_CONFIG.braceColor,
        roughness: 0.4,
        metalness: 0.65,
      }),
    []
  );

  const footplateMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: RACK_CONFIG.footplateColor,
        roughness: 0.5,
        metalness: 0.6,
      }),
    []
  );

  const {
    moduleCount,
    clearWidth,
    moduleStep,
    totalWidth,
    depth,
    postSize,
    beamHeight,
    beamDepth,
    totalHeight,
    levelsData,
  } = layout;

  const halfZ = depth / 2 - postSize / 2;
  const braceSpanZ = Math.max(0.1, halfZ * 2);
  const footplateH = 0.014;
  const footplateSize = postSize + 0.04;
  const connectorW = 0.032;
  const connectorH = beamHeight;

  const usableStart = 0.22;
  const usableEnd = Math.max(usableStart + 0.2, totalHeight - beamHeight / 2);
  const segmentCount = Math.max(
    2,
    Math.round((usableEnd - usableStart) / 0.62)
  );
  const stepY = (usableEnd - usableStart) / segmentCount;
  const diagLen = Math.hypot(braceSpanZ, stepY);

  const geometries = useMemo(() => {
    const t = RACK_CONFIG.braceThickness;
    return {
      postGeo: new THREE.BoxGeometry(postSize, totalHeight, postSize),
      footplateGeo: new THREE.BoxGeometry(
        footplateSize,
        footplateH,
        footplateSize
      ),
      braceHGeo: new THREE.BoxGeometry(t, t, braceSpanZ),
      braceDiagGeo: new THREE.BoxGeometry(t, t, diagLen),
      beamGeo: new THREE.BoxGeometry(clearWidth, beamHeight, beamDepth),
      connectorGeo: new THREE.BoxGeometry(
        connectorW,
        connectorH,
        beamDepth + 0.012
      ),
    };
  }, [
    postSize,
    totalHeight,
    footplateSize,
    footplateH,
    braceSpanZ,
    diagLen,
    clearWidth,
    beamHeight,
    beamDepth,
    connectorW,
    connectorH,
  ]);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((geo) => geo.dispose());
    };
  }, [geometries]);

  const braces = useMemo(() => {
    const items = [
      {
        key: "h-bot",
        pos: [0, usableStart, 0],
        rotX: 0,
        isHorizontal: true,
      },
      {
        key: "h-top",
        pos: [0, usableEnd, 0],
        rotX: 0,
        isHorizontal: true,
      },
    ];

    levelsData.forEach((lvl) => {
      if (lvl.index === 0 || lvl.index === levelsData.length - 1) return;
      const y = lvl.beamTopY - beamHeight / 2;
      if (y > usableStart + 0.15 && y < usableEnd - 0.15) {
        items.push({
          key: `h-lvl-${lvl.index}`,
          pos: [0, y, 0],
          rotX: 0,
          isHorizontal: true,
        });
      }
    });

    const baseAngle = Math.atan2(stepY, braceSpanZ);
    for (let i = 0; i < segmentCount; i += 1) {
      const yCenter = usableStart + (i + 0.5) * stepY;
      const dir = i % 2 === 0 ? 1 : -1;
      items.push({
        key: `diag-${i}`,
        pos: [0, yCenter, 0],
        rotX: dir * baseAngle,
        isHorizontal: false,
      });
    }

    return items;
  }, [usableStart, usableEnd, levelsData, beamHeight, stepY, braceSpanZ, segmentCount]);

  const frameXPositions = useMemo(() => {
    const positions = [];
    for (let i = 0; i <= moduleCount; i += 1) {
      positions.push(-totalWidth / 2 + postSize / 2 + i * moduleStep);
    }
    return positions;
  }, [moduleCount, totalWidth, postSize, moduleStep]);

  const bayXPositions = useMemo(() => {
    const positions = [];
    for (let m = 0; m < moduleCount; m += 1) {
      positions.push(
        -totalWidth / 2 + postSize + clearWidth / 2 + m * moduleStep
      );
    }
    return positions;
  }, [moduleCount, totalWidth, postSize, clearWidth, moduleStep]);

  const beamZ = depth / 2 - beamDepth / 2;

  return (
    <group>
      {/* Quadros verticais azuis (N + 1 quadros para N porta-paletes lado a lado) */}
      {frameXPositions.map((fx, idx) => (
        <RackSideFrame
          key={`rack-frame-${idx}`}
          xPos={fx}
          halfZ={halfZ}
          postGeo={geometries.postGeo}
          footplateGeo={geometries.footplateGeo}
          footplateH={footplateH}
          braceHGeo={geometries.braceHGeo}
          braceDiagGeo={geometries.braceDiagGeo}
          braces={braces}
          totalHeight={totalHeight}
          postMaterial={postMaterial}
          braceMaterial={braceMaterial}
          footplateMaterial={footplateMaterial}
        />
      ))}

      {/* Longarinas horizontais laranjas para cada modulo e cada nivel superior */}
      {bayXPositions.map((bx, bayIdx) => (
        <group key={`rack-bay-${bayIdx}`} position={[bx, 0, 0]}>
          {levelsData.map((lvl) => {
            if (lvl.index === 0) return null;
            const beamCenterY = lvl.beamTopY - beamHeight / 2;
            return (
              <group key={`rack-lvl-${bayIdx}-${lvl.index}`}>
                <mesh
                  position={[0, beamCenterY, beamZ]}
                  geometry={geometries.beamGeo}
                  material={beamMaterial}
                  castShadow
                  receiveShadow
                />
                <mesh
                  position={[0, beamCenterY, -beamZ]}
                  geometry={geometries.beamGeo}
                  material={beamMaterial}
                  castShadow
                  receiveShadow
                />

                {[-1, 1].map((xSign) =>
                  [-1, 1].map((zSign) => (
                    <mesh
                      key={`conn-${bayIdx}-${lvl.index}-${xSign}-${zSign}`}
                      position={[
                        xSign * (clearWidth / 2 - connectorW / 2),
                        beamCenterY,
                        zSign * beamZ,
                      ]}
                      geometry={geometries.connectorGeo}
                      material={beamMaterial}
                      castShadow
                    />
                  ))
                )}
              </group>
            );
          })}
        </group>
      ))}
    </group>
  );
});

export default RackModel;
