"use client";

import React, { useLayoutEffect, useMemo, useRef } from "react";
import { HOOK_CRATE_SPEC } from "@/domain/warehouse/crateCatalog";
import { getHookCrateLayout } from "@/domain/warehouse/crateLayouts";
import { resolveSeedBase } from "@/domain/warehouse/deterministicColor";
import { getCachedHookCrateGeometry } from "@/three/geometries/crateGeometries";
import { syncInstancedTranslationEntries } from "@/three/instancing";
import { getInstancedStandardMaterial } from "@/three/materialCache";

function HookCrateStackModel({
  count = HOOK_CRATE_SPEC.maxBoxes,
  boxCount,
  baseY = 0,
  wireframe = false,
  orientacao = HOOK_CRATE_SPEC.defaultOrientation,
  rotation,
  itemId = null,
  modelId = null,
  colorSeed = null,
  seed = null,
  position = null,
}) {
  const instRef = useRef(null);

  const seedBase = useMemo(
    () =>
      resolveSeedBase({
        colorSeed,
        seed,
        itemId,
        modelId,
        position,
        fallbackSeed: HOOK_CRATE_SPEC.fallbackSeed,
      }),
    [colorSeed, seed, itemId, modelId, position]
  );

  const rawCount = boxCount !== undefined ? boxCount : count;

  const resolvedRotation = useMemo(() => {
    if (Array.isArray(rotation) && rotation.length === 3) {
      return rotation;
    }
    return [0, String(orientacao).toUpperCase() === "Y" ? Math.PI / 2 : 0, 0];
  }, [orientacao, rotation]);

  const boxGeo = useMemo(() => getCachedHookCrateGeometry(), []);
  const boxInstMat = useMemo(
    () =>
      getInstancedStandardMaterial({
        roughness: HOOK_CRATE_SPEC.roughness,
        metalness: HOOK_CRATE_SPEC.metalness,
        wireframe,
      }),
    [wireframe]
  );

  const boxes = useMemo(
    () => getHookCrateLayout({ boxCount: rawCount, baseY, seedBase }),
    [rawCount, baseY, seedBase]
  );

  useLayoutEffect(() => {
    if (!instRef.current || boxes.length === 0) return;
    syncInstancedTranslationEntries(instRef.current, boxes, HOOK_CRATE_SPEC.maxBoxes);
  }, [boxes]);

  if (boxes.length === 0) return null;

  return (
    <group name="caixa-gancho-model" rotation={resolvedRotation}>
      <instancedMesh
        ref={instRef}
        args={[boxGeo, boxInstMat, HOOK_CRATE_SPEC.maxBoxes]}
        frustumCulled={false}
      />
    </group>
  );
}

export default React.memo(HookCrateStackModel);
