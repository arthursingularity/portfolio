"use client";

import { isPalletDynamicAddress } from "@/domain/warehouse/addressCodes";
import React, { useLayoutEffect, useMemo, useRef } from "react";
import { DEFAULT_BOX_COLOR } from "@/domain/warehouse/crateCatalog";
import { getPalletPlasticCratesLayout } from "@/domain/warehouse/crateLayouts";
import { resolveSeedBase } from "@/domain/warehouse/deterministicColor";
import {
  PALLET_DEPTH,
  PALLET_HEIGHT,
  PALLET_WIDTH,
  PLACA_HEIGHT,
  getDefaultPlacaWidth,
} from "@/domain/warehouse/palletMetrics";
import {
  getCachedPalletBaseGeometry,
  getCachedPalletPlasticGeometries,
  getCachedPlacaBaseGeometry,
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
  addressType = "D",
  boxType = "plastica",
  boxCount = 0,
  boxColor = DEFAULT_BOX_COLOR,
  palletBaseType = "palete",
  itemId = null,
  modelId = null,
  colorSeed = null,
  seed = null,
  position = null,
}) {
  const hideBoxes = isPalletDynamicAddress({ addressType });
  const effectiveBoxCount = hideBoxes ? 0 : boxCount;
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

  const isPlaca = palletBaseType === "placa";
  const effectiveWidth = isPlaca && width === PALLET_WIDTH ? getDefaultPlacaWidth() : width;
  const effectiveHeight = isPlaca ? PLACA_HEIGHT : height;
  const palletGeo = useMemo(
    () =>
      isPlaca
        ? getCachedPlacaBaseGeometry(effectiveWidth, depth, effectiveHeight)
        : getCachedPalletBaseGeometry(effectiveWidth, depth, effectiveHeight),
    [isPlaca, effectiveWidth, depth, effectiveHeight]
  );

  const { geomHorizontal, geomVertical } = useMemo(
    () => getCachedPalletPlasticGeometries(),
    []
  );

  const currentBoxType = isPlaca ? "plastica" : boxType || "plastica";

  const boxLayout = useMemo(() => {
    if (hideBoxes || currentBoxType !== "plastica") return { horizontal: [], vertical: [] };
    return getPalletPlasticCratesLayout({
      boxCount: effectiveBoxCount,
      boxColor,
      seedBase,
      height: effectiveHeight,
      palletBaseType: isPlaca ? "placa" : "palete",
    });
  }, [hideBoxes, currentBoxType, effectiveBoxCount, boxColor, seedBase, effectiveHeight, isPlaca]);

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
      {!hideBoxes && currentBoxType === "ulma_m" && (
        <UlmaMediumStackModel
          boxCount={effectiveBoxCount}
          baseY={height}
          wireframe={wireframe}
          itemId={itemId}
          modelId={modelId}
          colorSeed={colorSeed}
          seed={seed}
          position={position}
        />
      )}
      {!hideBoxes && currentBoxType === "ulma_p" && (
        <UlmaThinStackModel
          boxCount={effectiveBoxCount}
          baseY={height}
          wireframe={wireframe}
          itemId={itemId}
          modelId={modelId}
          colorSeed={colorSeed}
          seed={seed}
          position={position}
        />
      )}
      {!hideBoxes && currentBoxType === "caixa_gancho" && (
        <HookCrateStackModel
          boxCount={effectiveBoxCount}
          baseY={height}
          wireframe={wireframe}
          itemId={itemId}
          modelId={modelId}
          colorSeed={colorSeed}
          seed={seed}
          position={position}
        />
      )}
      {!hideBoxes && currentBoxType === "plastica" && boxLayout.horizontal.length > 0 && (
        <instancedMesh
          ref={horizRef}
          args={[geomHorizontal, boxInstMat, 18]}
          frustumCulled={false}
        />
      )}
      {!hideBoxes && currentBoxType === "plastica" && boxLayout.vertical.length > 0 && (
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
