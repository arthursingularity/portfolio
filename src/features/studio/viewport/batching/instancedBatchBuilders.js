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
  DRAWER_G_DEFAULT_SCALE_BASE,
  getDrawerLayoutMode,
} from "@/domain/warehouse/drawerShelfConfig";
import { BATCHED_ITEM_TYPES } from "@/domain/warehouse/modelCapabilities";
import {
  PALLET_DEPTH,
  PALLET_WIDTH,
  getDefaultPlacaWidth,
  getPalletBaseHeight,
  isPlacaBase,
} from "@/domain/warehouse/palletMetrics";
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
import { getInstancedStandardMaterial } from "@/three/materialCache";

const _pos = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3(1, 1, 1);
const _itemMat = new THREE.Matrix4();
const _localMat = new THREE.Matrix4();
const _worldMat = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpPos = new THREE.Vector3();
const _tmpScl = new THREE.Vector3(1, 1, 1);
const _upAxis = new THREE.Vector3(0, 1, 0);
const _drawerCol = new THREE.Color();
const _cageCol = new THREE.Color();
const _plateCol = new THREE.Color();
const _palCol = new THREE.Color();

const WOOD_COLOR = new THREE.Color("#c19a6b");
const PLACA_COLOR = new THREE.Color("#18181b");
const RAIL_ORANGE_COLOR = new THREE.Color("#FF6600");

/**
 * Constrói o mapa de buckets de instâncias GPU para todos os itens compatíveis da cena.
 */
export function buildInstancedSceneBuckets(items) {
  const bucketDefs = new Map();

  const pushInstance = (
    bucketKey,
    geometry,
    material,
    itemId,
    itemMatrix,
    localMatrix,
    color
  ) => {
    if (!geometry || !material) return;
    let def = bucketDefs.get(bucketKey);
    if (!def) {
      def = { key: bucketKey, geometry, material, entries: [] };
      bucketDefs.set(bucketKey, def);
    }
    def.entries.push({
      itemId,
      localMatrix: localMatrix.clone(),
      worldMatrix: _worldMat.multiplyMatrices(itemMatrix, localMatrix).clone(),
      color: color.clone ? color.clone() : new THREE.Color(color),
    });
  };

  const dCfg = DRAWER_G_CONFIG;
  const dScaleFactor = Math.max(
    0.01,
    (Number(dCfg.tamanho) || DRAWER_G_DEFAULT_SCALE_BASE) / DRAWER_G_DEFAULT_SCALE_BASE
  );
  const dEffectiveLegH = dCfg.hasFeet
    ? Math.max(0.005, Number(dCfg.legHeight) || 0.04)
    : 0;
  const dGeos = getDrawerGeometries();

  const drawerBodyMat = getInstancedStandardMaterial({ roughness: 0.42, metalness: 0.1 });
  const drawerCageMat = getInstancedStandardMaterial({ roughness: 0.38, metalness: 0.2 });
  const drawerPlateMat = getInstancedStandardMaterial({ roughness: 0.45, metalness: 0.12 });
  const drawerWoodMat = getInstancedStandardMaterial({ roughness: 0.68, metalness: 0.05 });

  const boxCrateGeo = getCachedBoxCrateGeometry();
  const boxPlacaGeo = getCachedBoxPlacaGeometry();
  const boxCrateMat = getInstancedStandardMaterial({ roughness: 0.65, metalness: 0.05 });
  const boxSteelMat = getInstancedStandardMaterial({ roughness: 0.38, metalness: 0.33 });
  const boxPlacaMat = getInstancedStandardMaterial({ roughness: 0.5, metalness: 0.2 });

  const { geomHorizontal: palBoxHGeo, geomVertical: palBoxVGeo } =
    getCachedPalletPlasticGeometries();
  const palletBaseMat = getInstancedStandardMaterial({ roughness: 0.78, metalness: 0.05 });
  const ulmaMGeo = getCachedUlmaMGeometry();
  const ulmaMMat = getInstancedStandardMaterial({
    roughness: ULMA_M_SPEC.roughness,
    metalness: ULMA_M_SPEC.metalness,
  });
  const ulmaPGeo = getCachedUlmaPGeometry();
  const ulmaPMat = getInstancedStandardMaterial({
    roughness: ULMA_P_SPEC.roughness,
    metalness: ULMA_P_SPEC.metalness,
  });
  const cgGeo = getCachedHookCrateGeometry();
  const cgMat = getInstancedStandardMaterial({
    roughness: HOOK_CRATE_SPEC.roughness,
    metalness: HOOK_CRATE_SPEC.metalness,
  });

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || item.hidden || !BATCHED_ITEM_TYPES.has(item.type)) continue;

    const p = item.position || [0, 0, 0];
    const r = item.rotation || [0, 0, 0];
    const s = item.scale || [1, 1, 1];
    _pos.set(p[0] || 0, p[1] || 0, p[2] || 0);
    _euler.set(r[0] || 0, r[1] || 0, r[2] || 0, "XYZ");
    _quat.setFromEuler(_euler);
    _scl.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
    _itemMat.compose(_pos, _quat, _scl);

    if (item.type === "drawer_g") {
      const props = item.props || {};
      const geos = props.dividerDimensions
        ? getDrawerGeometries(props.dividerDimensions)
        : dGeos;

      const isIndividualTier = props.tierIndex !== undefined;
      const numDrawers = Math.min(
        5,
        Math.max(1, Number(props.quantity ?? props.levels) || 5)
      );
      const tiersToRender = isIndividualTier
        ? [Number(props.tierIndex)]
        : Array.from({ length: numDrawers }, (_, idx) => idx);
      const shouldRenderBase = !isIndividualTier || Number(props.tierIndex) === 0;
      const layoutMode = getDrawerLayoutMode(props);

      const drawerCol = _drawerCol.set(props.color || "#26272B");
      const cageCol = _cageCol.set(props.cageColor || "#ff6600");
      const plateCol = _plateCol.set(props.plateColor || "#DBDBDB");

      _tmpQuat.identity();
      _tmpScl.set(dScaleFactor, dScaleFactor, dScaleFactor);

      if (shouldRenderBase && geos.legsGeo) {
        _tmpPos.set(0, 0, 0);
        _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
        pushInstance("drawer_legs", geos.legsGeo, drawerCageMat, item.id, _itemMat, _localMat, cageCol);
      }

      if (shouldRenderBase) {
        _tmpPos.set(0, (dEffectiveLegH + geos.plateThickness / 2) * dScaleFactor, 0);
        _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
        pushInstance("drawer_baseplate", geos.basePlateGeo, drawerPlateMat, item.id, _itemMat, _localMat, plateCol);
      }

      for (let t = 0; t < tiersToRender.length; t++) {
        const tierIdx = tiersToRender[t];
        const Yi = dEffectiveLegH + tierIdx * geos.tierStep;

        _tmpPos.set(0, (Yi + geos.barSize) * dScaleFactor, 0);
        _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
        pushInstance("drawer_body", geos.drawerBodyGeo, drawerBodyMat, item.id, _itemMat, _localMat, drawerCol);

        _tmpPos.set(0, Yi * dScaleFactor, 0);
        _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
        pushInstance("drawer_cage", geos.cageFrameGeo, drawerCageMat, item.id, _itemMat, _localMat, cageCol);

        _tmpPos.set(0, (Yi + geos.cageH + geos.plateThickness / 2) * dScaleFactor, 0);
        _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
        pushInstance("drawer_ceiling", geos.ceilingPlateGeo, drawerPlateMat, item.id, _itemMat, _localMat, plateCol);

        if (layoutMode === "1_div" && geos.dividerLongGeo) {
          _tmpPos.set(0, (Yi + geos.barSize) * dScaleFactor, 0);
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance("drawer_div_long", geos.dividerLongGeo, drawerWoodMat, item.id, _itemMat, _localMat, WOOD_COLOR);
        } else if (layoutMode === "3_vagas" && geos.dividerLongGeo) {
          _tmpPos.set(-geos.div3XOffset * dScaleFactor, (Yi + geos.barSize) * dScaleFactor, 0);
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance("drawer_div_long", geos.dividerLongGeo, drawerWoodMat, item.id, _itemMat, _localMat, WOOD_COLOR);

          _tmpPos.set(geos.div3XOffset * dScaleFactor, (Yi + geos.barSize) * dScaleFactor, 0);
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance("drawer_div_long", geos.dividerLongGeo, drawerWoodMat, item.id, _itemMat, _localMat, WOOD_COLOR);
        } else if (layoutMode === "cross") {
          if (geos.dividerLongGeo) {
            _tmpPos.set(0, (Yi + geos.barSize) * dScaleFactor, 0);
            _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
            pushInstance("drawer_div_long", geos.dividerLongGeo, drawerWoodMat, item.id, _itemMat, _localMat, WOOD_COLOR);
          }
          if (geos.dividerTransGeo) {
            _tmpPos.set(0, (Yi + geos.barSize) * dScaleFactor, 0);
            _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
            pushInstance("drawer_div_trans", geos.dividerTransGeo, drawerWoodMat, item.id, _itemMat, _localMat, WOOD_COLOR);
          }
        }
      }
      continue;
    }

    if (item.type === "box") {
      const props = item.props || {};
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

      _tmpQuat.identity();
      _tmpScl.set(1, 1, 1);

      for (let colIdx = 0; colIdx < columnCount; colIdx++) {
        const offsetX = colIdx * colStep;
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

        if (layout.steelKey) {
          const steelGeo = getCachedBoxSteelGeometry({
            hasRail: layout.hasRail,
            hasVaral: layout.hasVaral,
            isDoubleRail: layout.isDoubleRail,
            connectedLeft: layout.connectedLeft,
            connectedRight: layout.connectedRight,
          });
          if (steelGeo) {
            _tmpPos.set(offsetX, 0, 0);
            _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
            pushInstance(
              `box_steel_${layout.steelKey}`,
              steelGeo,
              boxSteelMat,
              item.id,
              _itemMat,
              _localMat,
              RAIL_ORANGE_COLOR
            );
          }
        }

        if (layout.hasVaral && layout.placaPosition) {
          _tmpPos.set(
            layout.placaPosition[0] + offsetX,
            layout.placaPosition[1],
            layout.placaPosition[2]
          );
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance("box_placa", boxPlacaGeo, boxPlacaMat, item.id, _itemMat, _localMat, PLACA_COLOR);
        }

        for (let cIdx = 0; cIdx < layout.crates.length; cIdx++) {
          const crate = layout.crates[cIdx];
          _tmpPos.set(
            crate.position[0] + offsetX,
            crate.position[1],
            crate.position[2]
          );
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance("box_crates", boxCrateGeo, boxCrateMat, item.id, _itemMat, _localMat, crate.color);
        }
      }
      continue;
    }

    if (item.type === "pallet") {
      const props = item.props || {};
      const placa = isPlacaBase(props);
      const pw = props.width ?? (placa ? getDefaultPlacaWidth() : PALLET_WIDTH);
      const pd = props.depth ?? PALLET_DEPTH;
      const ph = getPalletBaseHeight(props);
      const palKey = `${placa ? "placa" : "pal"}_${Number(pw).toFixed(4)}_${Number(pd).toFixed(4)}_${Number(ph).toFixed(4)}`;
      const palGeo = placa
        ? getCachedPlacaBaseGeometry(pw, pd, ph)
        : getCachedPalletBaseGeometry(pw, pd, ph);
      const palCol = _palCol.set(props.color || "#c49a67");

      _tmpQuat.identity();
      _tmpScl.set(1, 1, 1);
      _tmpPos.set(0, 0, 0);
      _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
      pushInstance(`pallet_base_${palKey}`, palGeo, palletBaseMat, item.id, _itemMat, _localMat, palCol);

      if (isPalletDynamicAddress(props)) continue;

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
      if (boxCount <= 0) continue;

      if (boxType === "plastica") {
        const { horizontal, vertical } = getPalletPlasticCratesLayout({
          boxCount,
          boxColor: props.boxColor || DEFAULT_BOX_COLOR,
          seedBase,
          height: ph,
          palletBaseType: placa ? "placa" : "palete",
        });
        for (let bIdx = 0; bIdx < horizontal.length; bIdx++) {
          const b = horizontal[bIdx];
          _tmpPos.set(b.position[0], b.position[1], b.position[2]);
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance("pallet_box_h", palBoxHGeo, boxCrateMat, item.id, _itemMat, _localMat, b.color);
        }
        for (let bIdx = 0; bIdx < vertical.length; bIdx++) {
          const b = vertical[bIdx];
          _tmpPos.set(b.position[0], b.position[1], b.position[2]);
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance("pallet_box_v", palBoxVGeo, boxCrateMat, item.id, _itemMat, _localMat, b.color);
        }
      } else if (boxType === "ulma_m" || boxType === "ulma_p" || boxType === "caixa_gancho") {
        let boxes;
        let geo;
        let mat;
        let bucketKey;
        let rotY;

        if (boxType === "ulma_m") {
          boxes = getUlmaMLayout({ boxCount, baseY: ph, seedBase });
          geo = ulmaMGeo;
          mat = ulmaMMat;
          bucketKey = "pallet_ulma_m";
          rotY = ULMA_M_SPEC.defaultRotationY;
        } else if (boxType === "ulma_p") {
          boxes = getUlmaPLayout({ boxCount, baseY: ph, seedBase });
          geo = ulmaPGeo;
          mat = ulmaPMat;
          bucketKey = "pallet_ulma_p";
          rotY = ULMA_P_SPEC.defaultRotationY;
        } else {
          boxes = getHookCrateLayout({ boxCount, baseY: ph, seedBase });
          geo = cgGeo;
          mat = cgMat;
          bucketKey = "pallet_caixa_gancho";
          rotY =
            String(props.orientacao || HOOK_CRATE_SPEC.defaultOrientation).toUpperCase() === "Y"
              ? Math.PI / 2
              : 0;
        }

        _tmpQuat.setFromAxisAngle(_upAxis, rotY);
        for (let bIdx = 0; bIdx < boxes.length; bIdx++) {
          const b = boxes[bIdx];
          _tmpPos.set(b.position[0], b.position[1], b.position[2]).applyQuaternion(_tmpQuat);
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance(bucketKey, geo, mat, item.id, _itemMat, _localMat, b.color);
        }
      }
    }
  }

  return bucketDefs;
}
