"use client";

import React, { useMemo } from "react";
import {
  DRAWER_G_CONFIG,
  DRAWER_G_DEFAULT_SCALE_BASE,
  getDrawerLayoutMode,
} from "@/domain/warehouse/drawerShelfConfig";
import { getDrawerGeometries } from "@/three/geometries/drawerShelfGeometries";
import { getSharedStandardMaterial } from "@/three/materialCache";

/**
 * DrawerShelfModel (Prateleira com Gavetas GG e Gaiola Metálica)
 */
function DrawerShelfModel({
  tierIndex,
  quantity = 5,
  levels,
  color = "#26272B",
  cageColor = "#ff6600",
  plateColor = "#DBDBDB",
  wireframe = false,
  dividers = 0,
  dividerType,
  compartments,
  dividerDimensions,
}) {
  const isIndividualTier = tierIndex !== undefined;
  const numDrawers = Math.min(5, Math.max(1, Number(quantity ?? levels) || 5));
  const layoutMode = getDrawerLayoutMode({ dividers, dividerType, compartments });

  const cfg = DRAWER_G_CONFIG;
  const scaleFactor = Math.max(
    0.01,
    (Number(cfg.tamanho) || DRAWER_G_DEFAULT_SCALE_BASE) / DRAWER_G_DEFAULT_SCALE_BASE
  );
  const effectiveLegH = cfg.hasFeet ? Math.max(0.005, Number(cfg.legHeight) || 0.04) : 0;

  const materials = useMemo(
    () => ({
      drawer: getSharedStandardMaterial({
        color: color || "#26272B",
        roughness: 0.42,
        metalness: 0.1,
        wireframe,
      }),
      cageOrange: getSharedStandardMaterial({
        color: cageColor || "#ff6600",
        roughness: 0.38,
        metalness: 0.2,
        wireframe,
      }),
      plateGreen: getSharedStandardMaterial({
        color: plateColor || "#DBDBDB",
        roughness: 0.45,
        metalness: 0.12,
        wireframe,
      }),
      woodDivider: getSharedStandardMaterial({
        color: "#c19a6b",
        roughness: 0.68,
        metalness: 0.05,
        wireframe,
      }),
    }),
    [color, cageColor, plateColor, wireframe]
  );

  const geos = useMemo(() => getDrawerGeometries(dividerDimensions), [dividerDimensions]);

  const tiersToRender = isIndividualTier
    ? [Number(tierIndex)]
    : Array.from({ length: numDrawers }, (_, idx) => idx);

  const shouldRenderBase = !isIndividualTier || Number(tierIndex) === 0;

  return (
    <group position={[0, 0, 0]} scale={[scaleFactor, scaleFactor, scaleFactor]}>
      {shouldRenderBase && geos.legsGeo && (
        <mesh
          geometry={geos.legsGeo}
          position={[0, 0, 0]}
          material={materials.cageOrange}
        />
      )}

      {shouldRenderBase && (
        <mesh
          geometry={geos.basePlateGeo}
          position={[0, effectiveLegH + geos.plateThickness / 2, 0]}
          material={materials.plateGreen}
        />
      )}

      {tiersToRender.map((i) => {
        const Yi = effectiveLegH + i * geos.tierStep;

        return (
          <group key={`tier-${i}`}>
            <mesh
              geometry={geos.drawerBodyGeo}
              position={[0, Yi + geos.barSize, 0]}
              material={materials.drawer}
            />

            {layoutMode === "1_div" && geos.dividerLongGeo && (
              <mesh
                geometry={geos.dividerLongGeo}
                position={[0, Yi + geos.barSize, 0]}
                material={materials.woodDivider}
              />
            )}

            {layoutMode === "3_vagas" && geos.dividerLongGeo && (
              <>
                <mesh
                  geometry={geos.dividerLongGeo}
                  position={[-geos.div3XOffset, Yi + geos.barSize, 0]}
                  material={materials.woodDivider}
                />
                <mesh
                  geometry={geos.dividerLongGeo}
                  position={[geos.div3XOffset, Yi + geos.barSize, 0]}
                  material={materials.woodDivider}
                />
              </>
            )}

            {layoutMode === "cross" && (
              <>
                {geos.dividerLongGeo && (
                  <mesh
                    geometry={geos.dividerLongGeo}
                    position={[0, Yi + geos.barSize, 0]}
                    material={materials.woodDivider}
                  />
                )}
                {geos.dividerTransGeo && (
                  <mesh
                    geometry={geos.dividerTransGeo}
                    position={[0, Yi + geos.barSize, 0]}
                    material={materials.woodDivider}
                  />
                )}
              </>
            )}

            <mesh
              geometry={geos.cageFrameGeo}
              position={[0, Yi, 0]}
              material={materials.cageOrange}
            />

            <mesh
              geometry={geos.ceilingPlateGeo}
              position={[0, Yi + geos.cageH + geos.plateThickness / 2, 0]}
              material={materials.plateGreen}
            />
          </group>
        );
      })}
    </group>
  );
}

export default React.memo(DrawerShelfModel);
