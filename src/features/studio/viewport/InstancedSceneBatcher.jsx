"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { buildInstancedSceneBuckets } from "./batching/instancedBatchBuilders";

const _nodeMat = new THREE.Matrix4();
const _finalMat = new THREE.Matrix4();

function nextCapacity(needed) {
  const minCap = Math.max(64, needed);
  return Math.pow(2, Math.ceil(Math.log2(minCap)));
}

/**
 * InstancedSceneBatcher
 * Agrupa dinamicamente modelos ('drawer_g', 'box', 'pallet') em poucos InstancedMeshes,
 * suportando instanceColor, raycast por instanceId e movimento em tempo real via useFrame.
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

  useEffect(() => {
    if (isHoverBlocked && hoveredItemIdRef.current) {
      const prev = hoveredItemIdRef.current;
      hoveredItemIdRef.current = null;
      onPointerOutItem?.(prev);
    }
  }, [isHoverBlocked, onPointerOutItem]);

  useEffect(() => {
    const buckets = bucketsRef.current;
    return () => {
      buckets.forEach((b) => {
        if (b.mesh) b.mesh.dispose();
      });
      buckets.clear();
    };
  }, []);

  useLayoutEffect(() => {
    const group = batchGroupRef.current;
    if (!group) return;

    const bucketDefs = buildInstancedSceneBuckets(items);
    const existingBuckets = bucketsRef.current;
    const newSlotsMap = new Map();

    existingBuckets.forEach((bucket, key) => {
      if (!bucketDefs.has(key)) {
        bucket.mesh.count = 0;
        bucket.mesh.visible = false;
        bucket.mesh.userData.instanceToItemId = [];
      }
    });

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
