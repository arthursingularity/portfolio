"use client";

import React, { useLayoutEffect, useMemo, useRef } from "react";
import { DEFAULT_BOX_COLOR } from "@/domain/warehouse/crateCatalog";
import { getPalletPlasticCratesLayout } from "@/domain/warehouse/crateLayouts";
import { resolveSeedBase } from "@/domain/warehouse/deterministicColor";
import {
  PALLET_DEPTH,
  PALLET_HEIGHT,
  PALLET_WIDTH,
} from "@/domain/warehouse/palletMetrics";
import {
  getCachedPalletBaseGeometry,
  getCachedPalletPlasticGeometries,
} from "@/three/geometries/palletGeometries";
import { syncInstancedTranslationEntries } from "@/three/instancing";
import {
  getInstancedStandardMaterial,
  getSharedStandardMaterial,
} from "@/three/materialCache";
import HookCrateStackModel from "./crates/HookCrateStackModel";
import UlmaMediumStackModel from "./crates/UlmaMediumStackModel";
import UlmaThinStackModel from "./crates/UlmaThinStackModel";

function PalletLoadModel({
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

  const seedBase = useMemo(
    () =>
      resolveSeedBase({
        colorSeed,
        seed,
        itemId,
        modelId,
        position,
        fallbackSeed: 12345,
      }),
    [colorSeed, seed, itemId, modelId, position]
  );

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
    () => getCachedPalletPlasticGeometries(),
    []
  );

  const currentBoxType = boxType || "plastica";

  const boxLayout = useMemo(() => {
    if (currentBoxType !== "plastica") return { horizontal: [], vertical: [] };
    return getPalletPlasticCratesLayout({ boxCount, boxColor, seedBase, height });
  }, [currentBoxType, boxCount, boxColor, seedBase, height]);

  useLayoutEffect(() => {
    if (horizRef.current && boxLayout.horizontal.length > 0) {
      syncInstancedTranslationEntries(horizRef.current, boxLayout.horizontal, 18);
    }
    if (vertRef.current && boxLayout.vertical.length > 0) {
      syncInstancedTranslationEntries(vertRef.current, boxLayout.vertical, 12);
    }
  }, [boxLayout]);

  return (
    <group position={[0, 0, 0]}>
      <mesh geometry={palletGeo} material={palletMaterial} />
      {currentBoxType === "ulma_m" && (
        <UlmaMediumStackModel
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
        <UlmaThinStackModel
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
        <HookCrateStackModel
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

export default React.memo(PalletLoadModel);
