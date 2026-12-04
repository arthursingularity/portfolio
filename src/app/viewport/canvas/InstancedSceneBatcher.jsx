"use client";

import React, { useRef, useLayoutEffect, useEffect, useCallback } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import {
  DRAWER_G_CONFIG,
  getDrawerGeometries,
  getDrawerLayoutMode,
} from "../models/DrawerGModel";
import {
  getCachedBoxCrateGeometry,
  getCachedBoxPlacaGeometry,
  getCachedBoxSteelGeometry,
  getBoxLayoutData,
} from "../models/BoxModel";
import {
  PALLET_WIDTH,
  PALLET_DEPTH,
  PALLET_HEIGHT,
  getCachedPalletBaseGeometry,
  getCachedPalletplasticaGeometries,
  getPalletplasticaLayout,
} from "../models/PalletModel";
import {
  getCachedUlmaMGeometry,
  getUlmaMLayout,
  ROTACAO_PADRAO_Y as ULMA_M_ROT_Y,
} from "../models/UlmaMModel";
import {
  getCachedUlmaPGeometry,
  getUlmaPLayout,
  ROTACAO_PADRAO_Y as ULMA_P_ROT_Y,
} from "../models/UlmaPModel";
import {
  getCachedCaixaGanchoGeometry,
  getCaixaGanchoLayout,
  ORIENTACAO as CAIXA_GANCHO_DEFAULT_ORIENT,
} from "../models/CaixaGancho";
import {
  DEFAULT_BOX_COLOR,
  resolveSeedBase,
} from "../models/boxConfig";
import { getInstancedStandardMaterial } from "../models/materialCache";

export const BATCHED_ITEM_TYPES = new Set(["drawer_g", "box", "pallet"]);

const _pos = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3(1, 1, 1);
const _itemMat = new THREE.Matrix4();
const _localMat = new THREE.Matrix4();
const _worldMat = new THREE.Matrix4();
const _nodeMat = new THREE.Matrix4();
const _finalMat = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpPos = new THREE.Vector3();
const _tmpScl = new THREE.Vector3(1, 1, 1);
const _upAxis = new THREE.Vector3(0, 1, 0);
const _col = new THREE.Color();
const _drawerCol = new THREE.Color();
const _cageCol = new THREE.Color();
const _plateCol = new THREE.Color();
const _palCol = new THREE.Color();

const WOOD_COLOR = new THREE.Color("#c19a6b");
const PLACA_COLOR = new THREE.Color("#18181b");
const RAIL_ORANGE_COLOR = new THREE.Color("#FF6600");

function nextCapacity(needed) {
  const minCap = Math.max(64, needed);
  return Math.pow(2, Math.ceil(Math.log2(minCap)));
}

/**
 * InstancedSceneBatcher
 * Agrupa dinamicamente centenas/milhares de modelos ('drawer_g', 'box', 'pallet')
 * em poucos InstancedMeshes compartilhados, reduzindo ~4.500+ draw calls para ~15-20 draw calls.
 * Suporta:
 * - Cores individuais por instância (instanceColor)
 * - Hover e clique exatos por instanceId -> item.id
 * - Movimentação/rotação em tempo real a 120+ FPS durante Gizmo/Grab sem reconstruir o batch inteiro
 */
export default function InstancedSceneBatcher({
  items = [],
  activeTransformIds = [],
  targetRegistryRef,
  isTransformingRef,
  isTransforming = false,
  isModalGrab = false,
  justFinishedBoxDragRef,
  justFinishedTransformRef,
  onSelect,
  onPointerOverItem,
  onPointerOutItem,
}) {
  const batchGroupRef = useRef(null);
  const bucketsRef = useRef(new Map());
  const itemSlotsRef = useRef(new Map());
  const hoveredItemIdRef = useRef(null);
  const wasTransformingRef = useRef(false);

  const activeIdsRef = useRef(activeTransformIds);
  const isHoverBlocked = Boolean(isTransforming) || Boolean(isModalGrab);
  const hoverBlockedRef = useRef(isHoverBlocked);

  useLayoutEffect(() => {
    activeIdsRef.current = activeTransformIds;
    hoverBlockedRef.current = isHoverBlocked;
  }, [activeTransformIds, isHoverBlocked]);

  // Limpa hover se entrar em modo de transformação
  useEffect(() => {
    if (isHoverBlocked && hoveredItemIdRef.current) {
      const prev = hoveredItemIdRef.current;
      hoveredItemIdRef.current = null;
      onPointerOutItem?.(prev);
    }
  }, [isHoverBlocked, onPointerOutItem]);

  // Limpa meshes ao desmontar
  useEffect(() => {
    const buckets = bucketsRef.current;
    return () => {
      buckets.forEach((b) => {
        if (b.mesh) {
          b.mesh.dispose();
        }
      });
      buckets.clear();
    };
  }, []);

  // Reconstrói ou atualiza instâncias sempre que `items` mudar
  useLayoutEffect(() => {
    const group = batchGroupRef.current;
    if (!group) return;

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
        def = {
          key: bucketKey,
          geometry,
          material,
          entries: [],
        };
        bucketDefs.set(bucketKey, def);
      }
      def.entries.push({
        itemId,
        localMatrix: localMatrix.clone(),
        worldMatrix: _worldMat.multiplyMatrices(itemMatrix, localMatrix).clone(),
        color: color.clone ? color.clone() : new THREE.Color(color),
      });
    };

    // Configurações compartilhadas do DrawerG
    const dCfg = DRAWER_G_CONFIG;
    const dScaleFactor = Math.max(0.01, (Number(dCfg.tamanho) || 10) / 10);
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
      getCachedPalletplasticaGeometries();
    const palletBaseMat = getInstancedStandardMaterial({ roughness: 0.78, metalness: 0.05 });
    const ulmaMGeo = getCachedUlmaMGeometry();
    const ulmaMMat = getInstancedStandardMaterial({ roughness: 0.6, metalness: 0.08 });
    const ulmaPGeo = getCachedUlmaPGeometry();
    const ulmaPMat = getInstancedStandardMaterial({ roughness: 0.6, metalness: 0.08 });
    const cgGeo = getCachedCaixaGanchoGeometry();
    const cgMat = getInstancedStandardMaterial({ roughness: 0.52, metalness: 0.08 });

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
          pushInstance(
            "drawer_baseplate",
            geos.basePlateGeo,
            drawerPlateMat,
            item.id,
            _itemMat,
            _localMat,
            plateCol
          );
        }

        for (let t = 0; t < tiersToRender.length; t++) {
          const tierIdx = tiersToRender[t];
          const Yi = dEffectiveLegH + tierIdx * geos.tierStep;

          _tmpPos.set(0, (Yi + geos.barSize) * dScaleFactor, 0);
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance(
            "drawer_body",
            geos.drawerBodyGeo,
            drawerBodyMat,
            item.id,
            _itemMat,
            _localMat,
            drawerCol
          );

          _tmpPos.set(0, Yi * dScaleFactor, 0);
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance(
            "drawer_cage",
            geos.cageFrameGeo,
            drawerCageMat,
            item.id,
            _itemMat,
            _localMat,
            cageCol
          );

          _tmpPos.set(0, (Yi + geos.cageH + geos.plateThickness / 2) * dScaleFactor, 0);
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance(
            "drawer_ceiling",
            geos.ceilingPlateGeo,
            drawerPlateMat,
            item.id,
            _itemMat,
            _localMat,
            plateCol
          );

          if (layoutMode === "1_div" && geos.dividerLongGeo) {
            _tmpPos.set(0, (Yi + geos.barSize) * dScaleFactor, 0);
            _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
            pushInstance(
              "drawer_div_long",
              geos.dividerLongGeo,
              drawerWoodMat,
              item.id,
              _itemMat,
              _localMat,
              WOOD_COLOR
            );
          } else if (layoutMode === "3_vagas" && geos.dividerLongGeo) {
            _tmpPos.set(-geos.div3XOffset * dScaleFactor, (Yi + geos.barSize) * dScaleFactor, 0);
            _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
            pushInstance(
              "drawer_div_long",
              geos.dividerLongGeo,
              drawerWoodMat,
              item.id,
              _itemMat,
              _localMat,
              WOOD_COLOR
            );

            _tmpPos.set(geos.div3XOffset * dScaleFactor, (Yi + geos.barSize) * dScaleFactor, 0);
            _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
            pushInstance(
              "drawer_div_long",
              geos.dividerLongGeo,
              drawerWoodMat,
              item.id,
              _itemMat,
              _localMat,
              WOOD_COLOR
            );
          } else if (layoutMode === "cross") {
            if (geos.dividerLongGeo) {
              _tmpPos.set(0, (Yi + geos.barSize) * dScaleFactor, 0);
              _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
              pushInstance(
                "drawer_div_long",
                geos.dividerLongGeo,
                drawerWoodMat,
                item.id,
                _itemMat,
                _localMat,
                WOOD_COLOR
              );
            }
            if (geos.dividerTransGeo) {
              _tmpPos.set(0, (Yi + geos.barSize) * dScaleFactor, 0);
              _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
              pushInstance(
                "drawer_div_trans",
                geos.dividerTransGeo,
                drawerWoodMat,
                item.id,
                _itemMat,
                _localMat,
                WOOD_COLOR
              );
            }
          }
        }
      } else if (item.type === "box") {
        const props = item.props || {};
        const layout = getBoxLayoutData(props, {
          itemId: item.id,
          modelId: item.id,
          position: item.position,
        });

        _tmpQuat.identity();
        _tmpScl.set(1, 1, 1);

        if (layout.steelKey) {
          const steelGeo = getCachedBoxSteelGeometry({
            hasRail: layout.hasRail,
            hasVaral: layout.hasVaral,
            isDoubleRail: layout.isDoubleRail,
            connectedLeft: layout.connectedLeft,
            connectedRight: layout.connectedRight,
          });
          if (steelGeo) {
            _tmpPos.set(0, 0, 0);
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
            layout.placaPosition[0],
            layout.placaPosition[1],
            layout.placaPosition[2]
          );
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance(
            "box_placa",
            boxPlacaGeo,
            boxPlacaMat,
            item.id,
            _itemMat,
            _localMat,
            PLACA_COLOR
          );
        }

        for (let cIdx = 0; cIdx < layout.crates.length; cIdx++) {
          const crate = layout.crates[cIdx];
          _tmpPos.set(crate.position[0], crate.position[1], crate.position[2]);
          _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
          pushInstance(
            "box_crates",
            boxCrateGeo,
            boxCrateMat,
            item.id,
            _itemMat,
            _localMat,
            crate.color
          );
        }
      } else if (item.type === "pallet") {
        const props = item.props || {};
        const pw = props.width ?? PALLET_WIDTH;
        const pd = props.depth ?? PALLET_DEPTH;
        const ph = props.height ?? PALLET_HEIGHT;
        const palKey = `${Number(pw).toFixed(4)}_${Number(pd).toFixed(4)}_${Number(ph).toFixed(4)}`;
        const palGeo = getCachedPalletBaseGeometry(pw, pd, ph);
        const palCol = _palCol.set(props.color || "#c49a67");

        _tmpQuat.identity();
        _tmpScl.set(1, 1, 1);
        _tmpPos.set(0, 0, 0);
        _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
        pushInstance(
          `pallet_base_${palKey}`,
          palGeo,
          palletBaseMat,
          item.id,
          _itemMat,
          _localMat,
          palCol
        );

        const seedBase = resolveSeedBase({
          colorSeed: props.colorSeed,
          seed: props.seed,
          itemId: item.id,
          modelId: item.id,
          position: item.position,
          fallbackSeed: 12345,
        });

        const boxType = props.boxType || "plastica";
        const boxCount = parseInt(props.boxCount, 10) || 0;

        if (boxCount > 0) {
          if (boxType === "plastica") {
            const { horizontal, vertical } = getPalletplasticaLayout({
              boxCount,
              boxColor: props.boxColor || DEFAULT_BOX_COLOR,
              seedBase,
              height: ph,
            });
            for (let bIdx = 0; bIdx < horizontal.length; bIdx++) {
              const b = horizontal[bIdx];
              _tmpPos.set(b.position[0], b.position[1], b.position[2]);
              _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
              pushInstance(
                "pallet_box_h",
                palBoxHGeo,
                boxCrateMat,
                item.id,
                _itemMat,
                _localMat,
                b.color
              );
            }
            for (let bIdx = 0; bIdx < vertical.length; bIdx++) {
              const b = vertical[bIdx];
              _tmpPos.set(b.position[0], b.position[1], b.position[2]);
              _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
              pushInstance(
                "pallet_box_v",
                palBoxVGeo,
                boxCrateMat,
                item.id,
                _itemMat,
                _localMat,
                b.color
              );
            }
          } else if (boxType === "ulma_m") {
            const boxes = getUlmaMLayout({ boxCount, baseY: ph, seedBase });
            _tmpQuat.setFromAxisAngle(_upAxis, ULMA_M_ROT_Y);
            for (let bIdx = 0; bIdx < boxes.length; bIdx++) {
              const b = boxes[bIdx];
              _tmpPos.set(b.position[0], b.position[1], b.position[2]).applyQuaternion(_tmpQuat);
              _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
              pushInstance(
                "pallet_ulma_m",
                ulmaMGeo,
                ulmaMMat,
                item.id,
                _itemMat,
                _localMat,
                b.color
              );
            }
          } else if (boxType === "ulma_p") {
            const boxes = getUlmaPLayout({ boxCount, baseY: ph, seedBase });
            _tmpQuat.setFromAxisAngle(_upAxis, ULMA_P_ROT_Y);
            for (let bIdx = 0; bIdx < boxes.length; bIdx++) {
              const b = boxes[bIdx];
              _tmpPos.set(b.position[0], b.position[1], b.position[2]).applyQuaternion(_tmpQuat);
              _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
              pushInstance(
                "pallet_ulma_p",
                ulmaPGeo,
                ulmaPMat,
                item.id,
                _itemMat,
                _localMat,
                b.color
              );
            }
          } else if (boxType === "caixa_gancho") {
            const boxes = getCaixaGanchoLayout({ boxCount, baseY: ph, seedBase });
            const rotY =
              String(props.orientacao || CAIXA_GANCHO_DEFAULT_ORIENT).toUpperCase() === "Y"
                ? Math.PI / 2
                : 0;
            _tmpQuat.setFromAxisAngle(_upAxis, rotY);
            for (let bIdx = 0; bIdx < boxes.length; bIdx++) {
              const b = boxes[bIdx];
              _tmpPos.set(b.position[0], b.position[1], b.position[2]).applyQuaternion(_tmpQuat);
              _localMat.compose(_tmpPos, _tmpQuat, _tmpScl);
              pushInstance(
                "pallet_caixa_gancho",
                cgGeo,
                cgMat,
                item.id,
                _itemMat,
                _localMat,
                b.color
              );
            }
          }
        }
      }
    }

    const existingBuckets = bucketsRef.current;
    const newSlotsMap = new Map();

    // Remove/zera buckets que não têm mais entradas
    existingBuckets.forEach((bucket, key) => {
      if (!bucketDefs.has(key)) {
        bucket.mesh.count = 0;
        bucket.mesh.visible = false;
        bucket.mesh.userData.instanceToItemId = [];
      }
    });

    // Atualiza ou aloca cada bucket ativo
    bucketDefs.forEach((def, key) => {
      const needed = def.entries.length;
      if (needed === 0) return;

      let bucket = existingBuckets.get(key);
      if (
        !bucket ||
        bucket.geometry !== def.geometry ||
        bucket.material !== def.material ||
        bucket.capacity < needed
      ) {
        if (bucket?.mesh) {
          group.remove(bucket.mesh);
          bucket.mesh.dispose();
        }
        const capacity = nextCapacity(needed);
        const mesh = new THREE.InstancedMesh(def.geometry, def.material, capacity);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array(capacity * 3).fill(1),
          3
        );
        mesh.frustumCulled = false;
        mesh.name = `__batch_${key}`;
        mesh.userData = {
          isBatchBucket: true,
          instanceToItemId: new Array(needed),
        };
        group.add(mesh);

        bucket = {
          key,
          mesh,
          capacity,
          geometry: def.geometry,
          material: def.material,
        };
        existingBuckets.set(key, bucket);
      }

      const mesh = bucket.mesh;
      mesh.visible = true;
      mesh.count = needed;
      const idMap = new Array(needed);

      for (let idx = 0; idx < needed; idx++) {
        const entry = def.entries[idx];
        mesh.setMatrixAt(idx, entry.worldMatrix);
        mesh.setColorAt(idx, entry.color);
        idMap[idx] = entry.itemId;

        let itemSlots = newSlotsMap.get(entry.itemId);
        if (!itemSlots) {
          itemSlots = [];
          newSlotsMap.set(entry.itemId, itemSlots);
        }
        itemSlots.push({
          bucket,
          instanceIndex: idx,
          localMatrix: entry.localMatrix,
        });
      }

      mesh.userData.instanceToItemId = idMap;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingBox();
      mesh.computeBoundingSphere();
    });

    itemSlotsRef.current = newSlotsMap;
  }, [items]);

  // Sincroniza apenas as instâncias em movimento em tempo real durante Gizmo/Grab
  useFrame(() => {
    const isTransformingNow = Boolean(isTransformingRef?.current || isTransforming);
    if (!isTransformingNow && !wasTransformingRef.current) return;
    wasTransformingRef.current = isTransformingNow;

    const ids = activeIdsRef.current;
    const registry = targetRegistryRef?.current;
    if (!ids || ids.length === 0 || !registry) return;

    const dirtyBuckets = new Set();

    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const slots = itemSlotsRef.current.get(id);
      const node = registry[id];
      if (!slots || !node) continue;

      _nodeMat.compose(node.position, node.quaternion, node.scale);
      for (let s = 0; s < slots.length; s++) {
        const slot = slots[s];
        _finalMat.multiplyMatrices(_nodeMat, slot.localMatrix);
        slot.bucket.mesh.setMatrixAt(slot.instanceIndex, _finalMat);
        dirtyBuckets.add(slot.bucket);
      }
    }

    dirtyBuckets.forEach((b) => {
      b.mesh.instanceMatrix.needsUpdate = true;
      if (!isTransformingNow) {
        b.mesh.computeBoundingBox();
        b.mesh.computeBoundingSphere();
      }
    });
  });

  const handleClick = useCallback(
    (e) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        document.activeElement.blur();
      }
      if (
        justFinishedTransformRef?.current ||
        isTransformingRef?.current ||
        isTransforming ||
        justFinishedBoxDragRef?.current ||
        isModalGrab
      ) {
        e.stopPropagation();
        return;
      }
      const itemId = e.object?.userData?.instanceToItemId?.[e.instanceId];
      if (!itemId) return;
      e.stopPropagation();
      onSelect?.(itemId, e.shiftKey || e.ctrlKey || e.metaKey);
    },
    [
      justFinishedTransformRef,
      isTransformingRef,
      isTransforming,
      justFinishedBoxDragRef,
      isModalGrab,
      onSelect,
    ]
  );

  const handlePointerMove = useCallback(
    (e) => {
      if (
        hoverBlockedRef.current ||
        isTransformingRef?.current ||
        justFinishedBoxDragRef?.current
      ) {
        return;
      }
      const itemId = e.object?.userData?.instanceToItemId?.[e.instanceId];
      if (!itemId) return;
      e.stopPropagation();
      if (hoveredItemIdRef.current !== itemId) {
        hoveredItemIdRef.current = itemId;
        onPointerOverItem?.(itemId);
        document.body.style.cursor = "pointer";
      }
    },
    [isTransformingRef, justFinishedBoxDragRef, onPointerOverItem]
  );

  const handlePointerOut = useCallback(() => {
    const prevId = hoveredItemIdRef.current;
    if (prevId) {
      hoveredItemIdRef.current = null;
      onPointerOutItem?.(prevId);
      document.body.style.cursor = "default";
    }
  }, [onPointerOutItem]);

  return (
    <group
      ref={batchGroupRef}
      name="__instanced_scene_batcher"
      onClick={handleClick}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
    />
  );
}
