"use client";

import React, { useMemo } from "react";
import { ULMA_P_SPEC } from "@/domain/warehouse/crateCatalog";
import { getCachedUlmaPGeometry } from "@/three/geometries/crateGeometries";
import UlmaCrateStack from "./UlmaCrateStack";

function UlmaThinStackModel(props) {
  const geometry = useMemo(() => getCachedUlmaPGeometry(), []);
  return (
    <UlmaCrateStack
      {...props}
      name="ulma-p-model"
      spec={ULMA_P_SPEC}
      geometry={geometry}
    />
  );
}

export default React.memo(UlmaThinStackModel);
