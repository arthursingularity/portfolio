"use client";

import { isPalletDynamicAddress } from "@/domain/warehouse/addressCodes";
import * as THREE from "three";
import {
  CAIXA_LARGURA,
  DEFAULT_BOX_COLOR,
  GAP_Y,
  HOOK_CRATE_SPEC,
  ULMA_M_SPEC,
  ULMA_P_SPEC,
} from "@/domain/warehouse/crateCatalog";
import {
  getBoxRailColumnCount,
  getBoxRailLayoutData,
  getHookCrateLayout,
  getPalletPlasticCratesLayout,
  getUlmaMLayout,
  getUlmaPLayout,
} from "@/domain/warehouse/crateLayouts";
import { resolveSeedBase } from "@/domain/warehouse/deterministicColor";
import {
  DRAWER_G_CONFIG,
  getDrawerLayoutMode,
} from "@/domain/warehouse/drawerShelfConfig";
import {
  PALLET_DEPTH,
  PALLET_WIDTH,
  getDefaultPlacaWidth,
  getPalletBaseHeight,
  isPlacaBase,
} from "@/domain/warehouse/palletMetrics";
import { getSharedStandardMaterial } from "@/three/materialCache";
import {
  getCachedBoxCrateGeometry,
  getCachedBoxPlacaGeometry,
  getCachedBoxSteelGeometry,
} from "@/three/geometries/boxRailGeometries";
import {
  getCachedHookCrateGeometry,
  getCachedUlmaMGeometry,
  getCachedUlmaPGeometry,
} from "@/three/geometries/crateGeometries";
import { getDrawerGeometries } from "@/three/geometries/drawerShelfGeometries";
import {
  getCachedPalletBaseGeometry,
  getCachedPalletPlasticGeometries,
  getCachedPlacaBaseGeometry,
} from "@/three/geometries/palletGeometries";

function addCrateMeshes(targetGroup, crates, geometry, materialOpts) {
  for (let i = 0; i < crates.length; i++) {
    const crate = crates[i];
    const mat = getSharedStandardMaterial({
      color: `#${crate.color.getHexString()}`,
      ...materialOpts,
    });
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(...crate.position);
    targetGroup.add(mesh);
  }
}

/**
 * Constrói os meshes padrão glTF 2.0 dentro de um grupo clonado para itens
 * renderizados via InstancedSceneBatcher, permitindo exportação fiel para .glb.
 */
export function populateBatchedExportGroup(targetGroup, item) {
  if (!targetGroup || !item) return;
  const props = item.props || {};

  if (item.type === "drawer_g") {
    const cfg = DRAWER_G_CONFIG;
    const scaleFactor = Math.max(0.01, (Number(cfg.tamanho) || 10) / 10);
    const effectiveLegH = cfg.hasFeet ? Math.max(0.005, Number(cfg.legHeight) || 0.04) : 0;
    const geos = getDrawerGeometries(props.dividerDimensions);
    const isIndividualTier = props.tierIndex !== undefined;
    const numDrawers = Math.min(5, Math.max(1, Number(props.quantity ?? props.levels) || 5));
    const tiers = isIndividualTier
      ? [Number(props.tierIndex)]
      : Array.from({ length: numDrawers }, (_, idx) => idx);
    const shouldRenderBase = !isIndividualTier || Number(props.tierIndex) === 0;
    const layoutMode = getDrawerLayoutMode(props);

    const drawerMat = getSharedStandardMaterial({
      color: props.color || "#26272B",
      roughness: 0.42,
      metalness: 0.1,
    });
    const cageMat = getSharedStandardMaterial({
      color: props.cageColor || "#ff6600",
      roughness: 0.38,
      metalness: 0.2,
    });
    const plateMat = getSharedStandardMaterial({
      color: props.plateColor || "#DBDBDB",
      roughness: 0.45,
      metalness: 0.12,
    });
    const woodMat = getSharedStandardMaterial({
      color: "#c19a6b",
      roughness: 0.68,
      metalness: 0.05,
    });

    const scaleGroup = new THREE.Group();
    scaleGroup.scale.set(scaleFactor, scaleFactor, scaleFactor);

    if (shouldRenderBase && geos.legsGeo) {
      scaleGroup.add(new THREE.Mesh(geos.legsGeo, cageMat));
    }
    if (shouldRenderBase) {
      const baseMesh = new THREE.Mesh(geos.basePlateGeo, plateMat);
      baseMesh.position.set(0, effectiveLegH + geos.plateThickness / 2, 0);
      scaleGroup.add(baseMesh);
    }

    for (let t = 0; t < tiers.length; t++) {
      const i = tiers[t];
      const Yi = effectiveLegH + i * geos.tierStep;

      const drawerMesh = new THREE.Mesh(geos.drawerBodyGeo, drawerMat);
      drawerMesh.position.set(0, Yi + geos.barSize, 0);
      scaleGroup.add(drawerMesh);

      const cageMesh = new THREE.Mesh(geos.cageFrameGeo, cageMat);
      cageMesh.position.set(0, Yi, 0);
      scaleGroup.add(cageMesh);

      const ceilMesh = new THREE.Mesh(geos.ceilingPlateGeo, plateMat);
      ceilMesh.position.set(0, Yi + geos.cageH + geos.plateThickness / 2, 0);
      scaleGroup.add(ceilMesh);

      if (layoutMode === "1_div" && geos.dividerLongGeo) {
        const divM = new THREE.Mesh(geos.dividerLongGeo, woodMat);
        divM.position.set(0, Yi + geos.barSize, 0);
        scaleGroup.add(divM);
      } else if (layoutMode === "3_vagas" && geos.dividerLongGeo) {
        const divL = new THREE.Mesh(geos.dividerLongGeo, woodMat);
        divL.position.set(-geos.div3XOffset, Yi + geos.barSize, 0);
        scaleGroup.add(divL);
        const divR = new THREE.Mesh(geos.dividerLongGeo, woodMat);
        divR.position.set(geos.div3XOffset, Yi + geos.barSize, 0);
        scaleGroup.add(divR);
      } else if (layoutMode === "cross") {
        if (geos.dividerLongGeo) {
          const divL = new THREE.Mesh(geos.dividerLongGeo, woodMat);
          divL.position.set(0, Yi + geos.barSize, 0);
          scaleGroup.add(divL);
        }
        if (geos.dividerTransGeo) {
          const divT = new THREE.Mesh(geos.dividerTransGeo, woodMat);
          divT.position.set(0, Yi + geos.barSize, 0);
          scaleGroup.add(divT);
        }
      }
    }

    targetGroup.add(scaleGroup);
    return;
  }

  if (item.type === "box") {
    const columnCount = getBoxRailColumnCount(props);
    const colStep = CAIXA_LARGURA + GAP_Y;
    const baseSeed = resolveSeedBase({
      colorSeed: props.colorSeed,
      seed: props.seed,
      itemId: item.id,
      modelId: item.id,
      position: item.position,
      fallbackSeed: 12345,
    });

    for (let colIdx = 0; colIdx < columnCount; colIdx++) {
      const colProps =
        columnCount > 1
          ? {
              ...props,
              connectedLeft: colIdx > 0,
              connectedRight: colIdx < columnCount - 1,
              colorSeed: baseSeed + colIdx * 97.13,
            }
          : props;

      const layout = getBoxRailLayoutData(colProps, {
        itemId: item.id,
        modelId: item.id,
        position: item.position,
      });

      const colGroup = columnCount > 1 ? new THREE.Group() : targetGroup;
      if (columnCount > 1) {
        colGroup.position.set(colIdx * colStep, 0, 0);
      }

      if (layout.steelKey) {
        const steelGeo = getCachedBoxSteelGeometry({
          hasRail: layout.hasRail,
          hasVaral: layout.hasVaral,
          isDoubleRail: layout.isDoubleRail,
          connectedLeft: layout.connectedLeft,
          connectedRight: layout.connectedRight,
        });
        if (steelGeo) {
          const orangeMat = getSharedStandardMaterial({
            color: "#FF6600",
            roughness: 0.38,
            metalness: 0.33,
          });
          colGroup.add(new THREE.Mesh(steelGeo, orangeMat));
        }
      }

      if (layout.hasVaral && layout.placaPosition) {
        const placaMat = getSharedStandardMaterial({
          color: "#18181b",
          roughness: 0.5,
          metalness: 0.2,
        });
        const placaMesh = new THREE.Mesh(getCachedBoxPlacaGeometry(), placaMat);
        placaMesh.position.set(...layout.placaPosition);
        colGroup.add(placaMesh);
      }

      addCrateMeshes(colGroup, layout.crates, getCachedBoxCrateGeometry(), {
        roughness: 0.65,
        metalness: 0.05,
      });

      if (columnCount > 1) {
        targetGroup.add(colGroup);
      }
    }
    return;
  }

  if (item.type === "pallet") {
    const placa = isPlacaBase(props);
    const pw = props.width ?? (placa ? getDefaultPlacaWidth() : PALLET_WIDTH);
    const pd = props.depth ?? PALLET_DEPTH;
    const ph = getPalletBaseHeight(props);
    const palMat = getSharedStandardMaterial({
      color: props.color || "#c49a67",
      roughness: 0.78,
      metalness: 0.05,
    });
    const baseGeo = placa
      ? getCachedPlacaBaseGeometry(pw, pd, ph)
      : getCachedPalletBaseGeometry(pw, pd, ph);
    targetGroup.add(new THREE.Mesh(baseGeo, palMat));

    if (isPalletDynamicAddress(props)) return;

    const seedBase = resolveSeedBase({
      colorSeed: props.colorSeed,
      seed: props.seed,
      itemId: item.id,
      modelId: item.id,
      position: item.position,
      fallbackSeed: 12345,
    });
    const boxType = placa ? "plastica" : props.boxType || "plastica";
    const boxCount = parseInt(props.boxCount, 10) || 0;
    if (boxCount <= 0) return;

    if (boxType === "plastica" || boxType === "branca") {
      const { geomHorizontal, geomVertical } = getCachedPalletPlasticGeometries();
      const { horizontal, vertical } = getPalletPlasticCratesLayout({
        boxCount,
        boxColor: props.boxColor || DEFAULT_BOX_COLOR,
        seedBase,
        height: ph,
        palletBaseType: placa ? "placa" : "palete",
      });
      const matOpts = { roughness: 0.65, metalness: 0.05 };
      addCrateMeshes(targetGroup, horizontal, geomHorizontal, matOpts);
      addCrateMeshes(targetGroup, vertical, geomVertical, matOpts);
    } else if (boxType === "ulma_m") {
      const grp = new THREE.Group();
      grp.rotation.set(0, ULMA_M_SPEC.defaultRotationY, 0);
      addCrateMeshes(
        grp,
        getUlmaMLayout({ boxCount, baseY: ph, seedBase }),
        getCachedUlmaMGeometry(),
        { roughness: ULMA_M_SPEC.roughness, metalness: ULMA_M_SPEC.metalness }
      );
      targetGroup.add(grp);
    } else if (boxType === "ulma_p") {
      const grp = new THREE.Group();
      grp.rotation.set(0, ULMA_P_SPEC.defaultRotationY, 0);
      addCrateMeshes(
        grp,
        getUlmaPLayout({ boxCount, baseY: ph, seedBase }),
        getCachedUlmaPGeometry(),
        { roughness: ULMA_P_SPEC.roughness, metalness: ULMA_P_SPEC.metalness }
      );
      targetGroup.add(grp);
    } else if (boxType === "caixa_gancho") {
      const grp = new THREE.Group();
      const rotY =
        String(props.orientacao || HOOK_CRATE_SPEC.defaultOrientation).toUpperCase() === "Y"
          ? Math.PI / 2
          : 0;
      grp.rotation.set(0, rotY, 0);
      addCrateMeshes(
        grp,
        getHookCrateLayout({ boxCount, baseY: ph, seedBase }),
        getCachedHookCrateGeometry(),
        { roughness: HOOK_CRATE_SPEC.roughness, metalness: HOOK_CRATE_SPEC.metalness }
      );
      targetGroup.add(grp);
    }
  }
}
