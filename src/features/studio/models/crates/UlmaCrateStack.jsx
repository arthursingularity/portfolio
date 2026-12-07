"use client";

import React, { useLayoutEffect, useMemo, useRef } from "react";
import { resolveSeedBase } from "@/domain/warehouse/deterministicColor";
import { computeUlmaStackLayout } from "@/domain/warehouse/crateLayouts";
import { syncInstancedTranslationEntries } from "@/three/instancing";
import { getInstancedStandardMaterial } from "@/three/materialCache";

/**
 * Renderizador compartilhado de pilhas instanciadas ULMA (M e P).
 */
function UlmaCrateStack({
  name,
  spec,
  geometry,
  count,
  boxCount,
  baseY = 0,
  wireframe = false,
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
        fallbackSeed: spec.fallbackSeed,
      }),
    [colorSeed, seed, itemId, modelId, position, spec.fallbackSeed]
  );

  const rawCount = boxCount !== undefined ? boxCount : count ?? spec.maxBoxes;
  const boxes = useMemo(
    () => computeUlmaStackLayout(spec, { boxCount: rawCount, baseY, seedBase }),
    [spec, rawCount, baseY, seedBase]
  );

  const boxInstMat = useMemo(
    () =>
      getInstancedStandardMaterial({
        roughness: spec.roughness,
        metalness: spec.metalness,
        wireframe,
      }),
    [spec.roughness, spec.metalness, wireframe]
  );

  useLayoutEffect(() => {
    if (!instRef.current || boxes.length === 0) return;
    syncInstancedTranslationEntries(instRef.current, boxes, spec.maxBoxes);
  }, [boxes, spec.maxBoxes]);

  if (boxes.length === 0) return null;

  return (
    <group name={name} rotation={rotation || [0, spec.defaultRotationY, 0]}>
      <instancedMesh
        ref={instRef}
        args={[geometry, boxInstMat, spec.maxBoxes]}
        frustumCulled={false}
      />
    </group>
  );
}

export default React.memo(UlmaCrateStack);
