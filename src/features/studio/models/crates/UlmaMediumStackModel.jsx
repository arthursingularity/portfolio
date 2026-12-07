"use client";

import React, { useMemo } from "react";
import { ULMA_M_SPEC } from "@/domain/warehouse/crateCatalog";
import { getCachedUlmaMGeometry } from "@/three/geometries/crateGeometries";
import UlmaCrateStack from "./UlmaCrateStack";

function UlmaMediumStackModel(props) {
  const geometry = useMemo(() => getCachedUlmaMGeometry(), []);
  return (
    <UlmaCrateStack
      {...props}
      name="ulma-m-model"
      spec={ULMA_M_SPEC}
      geometry={geometry}
    />
  );
}

export default React.memo(UlmaMediumStackModel);
