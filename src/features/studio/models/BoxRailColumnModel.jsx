"use client";

import React, { useLayoutEffect, useMemo, useRef } from "react";
import { DEFAULT_BOX_COLOR } from "@/domain/warehouse/crateCatalog";
import { getBoxRailLayoutData } from "@/domain/warehouse/crateLayouts";
import {
  getCachedBoxCrateGeometry,
  getCachedBoxPlacaGeometry,
  getCachedBoxSteelGeometry,
} from "@/three/geometries/boxRailGeometries";
import { syncInstancedTranslationEntries } from "@/three/instancing";
import {
  getInstancedStandardMaterial,
  getSharedStandardMaterial,
} from "@/three/materialCache";

/**
 * BoxRailColumnModel (Trilho com Caixas Plásticas Empilhadas)
 */
function BoxRailColumnModel({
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
      getBoxRailLayoutData(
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
    if (!instRef.current || layout.crates.length === 0) return;
    syncInstancedTranslationEntries(instRef.current, layout.crates, 12);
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

export default React.memo(BoxRailColumnModel);
