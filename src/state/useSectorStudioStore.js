"use client";

import {
  MAX_CAIXA_GANCHO_BOXES,
  MAX_PALLET_BOXES,
  ULMA_M_SPEC,
  ULMA_P_SPEC,
} from "@/domain/warehouse/crateCatalog";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getBoxRailAddressCodeName,
  getProjectAddressPrefix,
} from "@/domain/warehouse/addressCodes";
import { isGeneratedObjectCode } from "@/domain/warehouse/addressCodes";
import { isItemMovementLocked } from "@/domain/warehouse/modelCapabilities";
import {
  WAREHOUSE_TEMPLATE,
  computeSpawnPosition,
  createInitialDrawerShelfItems,
  createSceneItem,
  resolvePalletName,
} from "./sceneItemFactory";
import {
  applyGroupTransformToItems,
  cloneItemsWithFreshGroups,
  computeBoxRailMultiplication,
  computeDrawerColumnUpdate,
  computeJoinedItem,
  computeSeparatedItems,
  deepCloneValue,
  expandSelectionForClone,
  sanitizeLoadedItems,
  sanitizeMultipliedGroups,
  sortBoxesAlongLocalX,
  syncAddressFoldersInList,
  syncRackItemsInList,
  convertBoxConjuntoToAvulso,
  convertBoxGroupToConjunto,
} from "./sceneOperations";
import {
  loadClipboardFromStorage,
  loadSceneFromStorage,
  persistClipboardToStorage,
  persistSceneToStorage,
} from "./sceneStorage";

import { PLACA_MAX_BOXES, isPlacaBase } from "@/domain/warehouse/palletMetrics";

function clampPalletBoxCount(boxType, rawCount, palletBaseType = "palete") {
  const maxBoxes =
    palletBaseType === "placa"
      ? PLACA_MAX_BOXES
      : boxType === "ulma_m"
        ? ULMA_M_SPEC.maxBoxes
        : boxType === "ulma_p"
          ? ULMA_P_SPEC.maxBoxes
          : boxType === "caixa_gancho"
            ? MAX_CAIXA_GANCHO_BOXES
            : MAX_PALLET_BOXES;
  return Math.min(maxBoxes, Math.max(0, Math.round(Number(rawCount) || 0)));
}

/**
 * Hook central de gerenciamento de estado do Sector Studio 3D:
 * - Lista de objetos do cenário, seleção simples/múltipla e modo de transformação
 * - Histórico Undo / Redo, Clipboard (Ctrl+C / Ctrl+V) e persistência localStorage
 * - Operações de domínio: porta-paletes, multiplicação de colunas, união/separação
 */
export function useSectorStudioStore(projectName = "33") {
  const [items, setItems] = useState(() => {
    const saved = loadSceneFromStorage();
    return saved ? sanitizeLoadedItems(saved) : WAREHOUSE_TEMPLATE;
  });

  const [selectedIds, setSelectedIds] = useState([]);
  const selectedId = selectedIds[selectedIds.length - 1] || null;
  const [transformMode, setTransformMode] = useState("translate");
  const [snapToGrid, setSnapToGrid] = useState(true);

  const pastRef = useRef([]);
  const futureRef = useRef([]);
  const lastStateRef = useRef(null);
  const clipboardRef = useRef(null);

  const setSelectedId = useCallback((id, isMulti = false) => {
    if (id === null || id === undefined) {
      setSelectedIds([]);
      return;
    }
    if (isMulti) {
      setSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
    } else {
      setSelectedIds([id]);
    }
  }, []);

  const pushHistory = useCallback((currentItems) => {
    if (!currentItems || currentItems.length === 0) return;
    if (lastStateRef.current === currentItems) return;
    lastStateRef.current = currentItems;

    pastRef.current.push(deepCloneValue(currentItems));
    if (pastRef.current.length > 25) {
      pastRef.current.shift();
    }
    futureRef.current = [];
  }, []);

  useEffect(() => {
    const savedClip = loadClipboardFromStorage();
    if (savedClip) {
      clipboardRef.current = savedClip;
    }
  }, []);

  const latestItemsRef = useRef(items);
  useEffect(() => {
    latestItemsRef.current = items;
  }, [items]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const timer = setTimeout(() => {
      persistSceneToStorage(items);
    }, 450);
    return () => clearTimeout(timer);
  }, [items]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleFlush = () => persistSceneToStorage(latestItemsRef.current);
    window.addEventListener("beforeunload", handleFlush);
    return () => window.removeEventListener("beforeunload", handleFlush);
  }, []);

  const prevPrefixRef = useRef(getProjectAddressPrefix(projectName));

  useEffect(() => {
    const prevPrefix = prevPrefixRef.current;
    const nextPrefix = getProjectAddressPrefix(projectName);
    prevPrefixRef.current = nextPrefix;
    setItems((prev) => syncAddressFoldersInList(prev, nextPrefix, prevPrefix));
  }, [projectName]);

  const addItem = useCallback(
    (type) => {
      pushHistory(items);
      const spawnPos = computeSpawnPosition(items);

      if (type === "drawer_g") {
        const { newItems, newIds } = createInitialDrawerShelfItems({
          items,
          spawnPos,
          projectName,
        });
        setItems((prev) => [...prev, ...newItems]);
        setSelectedIds([newIds[0]]);
        setTransformMode("translate");
        return;
      }

      const newItem = createSceneItem({ type, items, spawnPos, projectName });

      if (type === "rack") {
        setItems((prev) =>
          syncRackItemsInList([...prev, newItem], newItem.id, projectName)
        );
        setSelectedIds([newItem.id]);
        setTransformMode("translate");
        return;
      }

      setItems((prev) => [...prev, newItem]);
      setSelectedIds([newItem.id]);
      setTransformMode("translate");
    },
    [items, pushHistory, projectName]
  );

  const updateTransform = useCallback(
    (id, { position, rotation, scale }) => {
      const targetItem = items.find((it) => it.id === id);
      if (!targetItem || isItemMovementLocked(targetItem)) return;
      pushHistory(items);

      const groupId = targetItem.groupId || targetItem.props?.groupId;
      if (groupId) {
        setItems((prev) =>
          applyGroupTransformToItems(
            prev,
            targetItem,
            groupId,
            { position, rotation, scale },
            projectName
          )
        );
        return;
      }

      setItems((prev) => {
        let next = prev.map((item) =>
          item.id === id
            ? {
                ...item,
                position: position || item.position,
                rotation: rotation || item.rotation,
                scale: scale !== undefined ? scale : item.scale || [1, 1, 1],
              }
            : item
        );
        if (targetItem.type === "rack") {
          next = syncRackItemsInList(next, targetItem.id, projectName);
        }
        return next;
      });
    },
    [items, pushHistory, projectName]
  );

  const updateTransforms = useCallback(
    (updates) => {
      if (!updates || updates.length === 0) return;
      const updateList = Array.isArray(updates) ? updates : Object.values(updates);
      const validUpdates = updateList.filter((u) => {
        const it = items.find((x) => x.id === u?.id);
        return it && !isItemMovementLocked(it);
      });
      if (validUpdates.length === 0) return;

      pushHistory(items);
      setItems((prev) => {
        const movedRackIds = [];
        let next = prev.map((item) => {
          if (isItemMovementLocked(item)) return item;
          const match = validUpdates.find((u) => u.id === item.id);
          if (!match) return item;
          if (item.type === "rack") movedRackIds.push(item.id);
          return {
            ...item,
            position: match.position || item.position,
            rotation: match.rotation || item.rotation,
            scale: match.scale !== undefined ? match.scale : item.scale || [1, 1, 1],
          };
        });
        movedRackIds.forEach((rId) => {
          next = syncRackItemsInList(next, rId, projectName);
        });
        return next;
      });
    },
    [items, pushHistory, projectName]
  );

  const updateProps = useCallback(
    (id, propUpdates) => {
      pushHistory(items);
      const target = items.find((it) => it.id === id);
      const targetGroupId = target?.groupId || target?.props?.groupId;

      let connectedBoxIds = null;
      let connectionMap = null;
      if (
        target?.type === "box" &&
        ("rail" in propUpdates ||
          "trilho" in propUpdates ||
          "varal" in propUpdates ||
          "doubleRail" in propUpdates ||
          "trilhoDuplo" in propUpdates) &&
        targetGroupId
      ) {
        const groupBoxes = items.filter(
          (it) =>
            it.type === "box" &&
            (it.groupId === targetGroupId || it.props?.groupId === targetGroupId)
        );

        if (groupBoxes.length > 0) {
          connectedBoxIds = new Set(groupBoxes.map((it) => it.id));
          if (groupBoxes.length > 1) {
            const sorted = sortBoxesAlongLocalX(groupBoxes);
            connectionMap = new Map();
            sorted.forEach((b, idx) => {
              connectionMap.set(b.id, {
                connectedLeft: idx > 0,
                connectedRight: idx < sorted.length - 1,
              });
            });
          }
        }
      }

      if (propUpdates && "parentFolderName" in propUpdates) {
        const parentKey =
          propUpdates.parentFolderId ||
          target?.parentFolderId ||
          target?.props?.parentFolderId ||
          target?.groupId ||
          target?.props?.groupId;
        if (parentKey) {
          setItems((prev) =>
            prev.map((item) => {
              if (
                item.parentFolderId === parentKey ||
                item.props?.parentFolderId === parentKey ||
                item.groupId === parentKey ||
                item.props?.groupId === parentKey ||
                item.id === id
              ) {
                return {
                  ...item,
                  parentFolderId:
                    propUpdates.parentFolderId || item.parentFolderId || parentKey,
                  parentFolderName: propUpdates.parentFolderName,
                  props: {
                    ...item.props,
                    parentFolderId:
                      propUpdates.parentFolderId || item.parentFolderId || parentKey,
                    parentFolderName: propUpdates.parentFolderName,
                  },
                };
              }
              return item;
            })
          );
          return;
        }
      }

      if (propUpdates && "folderName" in propUpdates) {
        const folderKey =
          propUpdates.folderId ||
          target?.folderId ||
          target?.props?.folderId ||
          target?.groupId ||
          target?.props?.groupId;
        if (folderKey) {
          setItems((prev) =>
            prev.map((item) => {
              if (
                item.folderId === folderKey ||
                item.props?.folderId === folderKey ||
                item.groupId === folderKey ||
                item.props?.groupId === folderKey ||
                item.id === id
              ) {
                return {
                  ...item,
                  folderId: propUpdates.folderId || item.folderId || folderKey,
                  folderName: propUpdates.folderName,
                  props: {
                    ...item.props,
                    folderId: propUpdates.folderId || item.folderId || folderKey,
                    folderName: propUpdates.folderName,
                  },
                };
              }
              return item;
            })
          );
          return;
        }
      }

      if (
        target?.type === "floor" &&
        ("isMain" in propUpdates || "isMainFloor" in propUpdates)
      ) {
        const nextVal = Boolean(propUpdates.isMain ?? propUpdates.isMainFloor);
        setItems((prev) =>
          prev.map((item) => {
            if (item.type !== "floor") return item;
            const isTarget = item.id === id;
            const active = isTarget ? nextVal : false;
            return {
              ...item,
              isMainFloor: active,
              props: {
                ...item.props,
                ...(isTarget ? propUpdates : {}),
                isMain: active,
                isMainFloor: active,
              },
            };
          })
        );
        return;
      }

      if (target?.type === "box" && "boxMode" in propUpdates) {
        const nextMode = propUpdates.boxMode === "conjunto" ? "conjunto" : "avulso";
        setItems((prev) => {
          const currentTarget = prev.find((it) => it.id === id) || target;
          return nextMode === "conjunto"
            ? convertBoxGroupToConjunto(prev, currentTarget, projectName)
            : convertBoxConjuntoToAvulso(prev, currentTarget, projectName);
        });
        return;
      }

      setItems((prev) => {
        const currentTarget = prev.find((it) => it.id === id) || target;
        const targetRackId =
          currentTarget?.type === "rack"
            ? currentTarget.id
            : currentTarget?.type === "pallet"
              ? currentTarget.rackId || currentTarget.props?.rackId
              : null;

        const rawTargetRackLevel =
          currentTarget?.type === "pallet" &&
          (currentTarget.props?.rackLevel ?? currentTarget.rackLevel) !== undefined
            ? parseInt(currentTarget.props?.rackLevel ?? currentTarget.rackLevel, 10)
            : NaN;
        const targetRackLevel = Number.isNaN(rawTargetRackLevel)
          ? null
          : rawTargetRackLevel;

        const rawTargetRackSlot =
          currentTarget?.type === "pallet" &&
          (currentTarget.props?.rackSlot ?? currentTarget.rackSlot) !== undefined
            ? parseInt(currentTarget.props?.rackSlot ?? currentTarget.rackSlot, 10)
            : NaN;
        const targetRackSlot = Number.isNaN(rawTargetRackSlot)
          ? null
          : rawTargetRackSlot;

        const rawTargetRackModule =
          currentTarget?.type === "pallet" &&
          (currentTarget.props?.rackModule ?? currentTarget.rackModule) !== undefined
            ? parseInt(currentTarget.props?.rackModule ?? currentTarget.rackModule, 10)
            : NaN;
        const targetRackModule = Number.isNaN(rawTargetRackModule)
          ? null
          : rawTargetRackModule;

        const isSwitchingBaseToPalete =
          currentTarget?.type === "pallet" &&
          Boolean(targetRackId) &&
          propUpdates.palletBaseType === "palete" &&
          targetRackModule !== null &&
          targetRackLevel !== null &&
          targetRackSlot !== null;

        if (isSwitchingBaseToPalete) {
          const kept = [];
          for (const item of prev) {
            const pRackId = item.rackId || item.props?.rackId;
            const sameSlot =
              item.type === "pallet" &&
              pRackId === targetRackId &&
              parseInt(item.props?.rackModule, 10) === targetRackModule &&
              parseInt(item.props?.rackLevel, 10) === targetRackLevel &&
              parseInt(item.props?.rackSlot, 10) === targetRackSlot;
            if (sameSlot) {
              if (item.id !== id) continue;
              const nextProps = { ...item.props, palletBaseType: "palete" };
              delete nextProps.placaIndex;
              delete nextProps.width;
              delete nextProps.height;
              kept.push({
                ...item,
                name: resolvePalletName(nextProps),
                props: nextProps,
              });
              continue;
            }
            kept.push(item);
          }
          return syncRackItemsInList(kept, targetRackId, projectName);
        }

        const shouldSyncRackLevelBoxCount =
          currentTarget?.type === "pallet" &&
          Boolean(targetRackId) &&
          targetRackLevel !== null &&
          "boxCount" in propUpdates &&
          !("palletBaseType" in propUpdates) &&
          (!("boxType" in propUpdates) ||
            Number(propUpdates.boxCount) !== Number(currentTarget.props?.boxCount ?? 0));

        let next = prev.map((item) => {
          if (connectedBoxIds && connectedBoxIds.has(item.id)) {
            const conns = connectionMap?.get(item.id) || {};
            return {
              ...item,
              props: { ...item.props, ...propUpdates, ...conns },
            };
          }
          if (item.id === id) {
            const nextProps = { ...item.props, ...propUpdates };
            const shouldSyncPalletName =
              item.type === "pallet" &&
              ("boxType" in propUpdates ||
                "boxColor" in propUpdates ||
                "boxCount" in propUpdates ||
                "addressType" in propUpdates ||
                "palletBaseType" in propUpdates);
            const shouldSyncBoxName =
              item.type === "box" &&
              ("addressType" in propUpdates ||
                "maxHeight" in propUpdates ||
                "boxColor" in propUpdates ||
                "selectedColors" in propUpdates ||
                "boxColors" in propUpdates ||
                "doubleRail" in propUpdates ||
                "trilhoDuplo" in propUpdates ||
                "boxMode" in propUpdates ||
                "columnCount" in propUpdates);
            return {
              ...item,
              ...(shouldSyncPalletName ? { name: resolvePalletName(nextProps) } : {}),
              ...(shouldSyncBoxName ? { name: getBoxRailAddressCodeName(nextProps) } : {}),
              props: nextProps,
            };
          }
          if (
            shouldSyncRackLevelBoxCount &&
            item.type === "pallet" &&
            (item.rackId || item.props?.rackId) === targetRackId &&
            parseInt(item.props?.rackModule ?? item.rackModule, 10) === targetRackModule &&
            parseInt(item.props?.rackLevel ?? item.rackLevel, 10) === targetRackLevel &&
            isPlacaBase(item.props) === isPlacaBase(currentTarget.props)
          ) {
            const syncedBoxCount = clampPalletBoxCount(
              item.props?.boxType || "plastica",
              propUpdates.boxCount,
              item.props?.palletBaseType || "palete"
            );
            const nextProps = {
              ...item.props,
              boxCount: syncedBoxCount,
            };
            return {
              ...item,
              name: resolvePalletName(nextProps),
              props: nextProps,
            };
          }
          return item;
        });

        if (targetRackId) {
          const rackChanged =
            currentTarget?.type === "rack" &&
            ("levels" in propUpdates ||
              "quantity" in propUpdates ||
              "palletsPerLevel" in propUpdates ||
              "depth" in propUpdates ||
              "forkClearance" in propUpdates);
          const palletHeightChanged =
            currentTarget?.type === "pallet" &&
            ("boxCount" in propUpdates ||
              "boxType" in propUpdates ||
              "orientacao" in propUpdates ||
              "palletBaseType" in propUpdates);
          if (rackChanged || palletHeightChanged) {
            next = syncRackItemsInList(next, targetRackId, projectName);
          }
        }

        return next;
      });
    },
    [items, pushHistory, projectName]
  );

  const updatePropsMany = useCallback(
    (rawIds, propUpdates) => {
      const uniqueIds = Array.from(new Set((rawIds || []).filter(Boolean)));
      if (uniqueIds.length === 0 || !propUpdates) return;
      if (uniqueIds.length === 1) {
        updateProps(uniqueIds[0], propUpdates);
        return;
      }

      pushHistory(items);
      const idSet = new Set(uniqueIds);

      setItems((prev) => {
        const affectedRackIds = new Set();
        const isMergingPlacasToPalete = propUpdates.palletBaseType === "palete";
        const slotsToMerge = new Map();

        if (isMergingPlacasToPalete) {
          for (const it of prev) {
            if (!idSet.has(it.id) || it.type !== "pallet") continue;
            const rId = it.rackId || it.props?.rackId;
            const m = parseInt(it.props?.rackModule ?? it.rackModule, 10);
            const lvl = parseInt(it.props?.rackLevel ?? it.rackLevel, 10);
            const s = parseInt(it.props?.rackSlot ?? it.rackSlot, 10);
            if (!rId || Number.isNaN(m) || Number.isNaN(lvl) || Number.isNaN(s)) continue;
            const slotKey = `${rId}:${m}:${lvl}:${s}`;
            if (!slotsToMerge.has(slotKey)) {
              slotsToMerge.set(slotKey, { rackId: rId, m, lvl, s, keepId: it.id });
              affectedRackIds.add(rId);
            }
          }
        }

        const kept = [];
        for (const it of prev) {
          if (isMergingPlacasToPalete && it.type === "pallet") {
            const rId = it.rackId || it.props?.rackId;
            const m = parseInt(it.props?.rackModule ?? it.rackModule, 10);
            const lvl = parseInt(it.props?.rackLevel ?? it.rackLevel, 10);
            const s = parseInt(it.props?.rackSlot ?? it.rackSlot, 10);
            const slotKey =
              rId && !Number.isNaN(m) && !Number.isNaN(lvl) && !Number.isNaN(s)
                ? `${rId}:${m}:${lvl}:${s}`
                : null;
            const mergeInfo = slotKey ? slotsToMerge.get(slotKey) : null;
            if (mergeInfo) {
              if (it.id !== mergeInfo.keepId) continue;
              const nextProps = { ...it.props, ...propUpdates, palletBaseType: "palete" };
              delete nextProps.placaIndex;
              delete nextProps.width;
              delete nextProps.height;
              kept.push({
                ...it,
                name: resolvePalletName(nextProps),
                props: nextProps,
              });
              continue;
            }
          }

          if (!idSet.has(it.id)) {
            kept.push(it);
            continue;
          }

          const nextProps = { ...it.props, ...propUpdates };

          if (it.type === "pallet") {
            if (
              "boxCount" in propUpdates ||
              "boxType" in propUpdates ||
              "palletBaseType" in propUpdates
            ) {
              nextProps.boxCount = clampPalletBoxCount(
                nextProps.boxType || "plastica",
                nextProps.boxCount,
                nextProps.palletBaseType || "palete"
              );
            }
            const shouldSyncPalletName =
              "boxType" in propUpdates ||
              "boxColor" in propUpdates ||
              "boxCount" in propUpdates ||
              "addressType" in propUpdates ||
              "palletBaseType" in propUpdates;
            const rId = it.rackId || it.props?.rackId;
            if (
              rId &&
              ("boxCount" in propUpdates ||
                "boxType" in propUpdates ||
                "orientacao" in propUpdates ||
                "palletBaseType" in propUpdates)
            ) {
              affectedRackIds.add(rId);
            }
            kept.push({
              ...it,
              ...(shouldSyncPalletName ? { name: resolvePalletName(nextProps) } : {}),
              props: nextProps,
            });
            continue;
          }

          if (it.type === "box") {
            const shouldSyncBoxName =
              "addressType" in propUpdates ||
              "maxHeight" in propUpdates ||
              "boxColor" in propUpdates ||
              "selectedColors" in propUpdates ||
              "boxColors" in propUpdates ||
              "doubleRail" in propUpdates ||
              "trilhoDuplo" in propUpdates ||
              "boxMode" in propUpdates ||
              "columnCount" in propUpdates;
            kept.push({
              ...it,
              ...(shouldSyncBoxName ? { name: getBoxRailAddressCodeName(nextProps) } : {}),
              props: nextProps,
            });
            continue;
          }

          if (
            it.type === "rack" &&
            ("levels" in propUpdates ||
              "quantity" in propUpdates ||
              "palletsPerLevel" in propUpdates ||
              "depth" in propUpdates ||
              "forkClearance" in propUpdates)
          ) {
            affectedRackIds.add(it.id);
          }

          kept.push({
            ...it,
            props: nextProps,
          });
        }

        let next = kept;
        affectedRackIds.forEach((rId) => {
          next = syncRackItemsInList(next, rId, projectName);
        });
        return next;
      });
    },
    [items, pushHistory, projectName, updateProps]
  );

  const updateName = useCallback(
    (id, name) => {
      const target = items.find((it) => it.id === id);
      if (!target || isGeneratedObjectCode(target.name)) return;
      pushHistory(items);
      setItems((prev) =>
        prev.map((item) => {
          if (item.id === id) return { ...item, name };
          if (
            target.type === "rack" &&
            (item.rackId === id || item.props?.rackId === id)
          ) {
            const pName = String(name || "PORTA-PALETES").toUpperCase();
            return {
              ...item,
              parentFolderName: pName,
              props: { ...item.props, parentFolderName: pName },
            };
          }
          return item;
        })
      );
    },
    [items, pushHistory]
  );

  const duplicateItem = useCallback(
    (id) => {
      const baseIds =
        selectedIds.length > 1 && (!id || selectedIds.includes(id))
          ? selectedIds
          : id
            ? [id]
            : selectedIds;

      const idsToDup = expandSelectionForClone(baseIds, items);
      if (idsToDup.length === 0) return;

      pushHistory(items);
      const sourceList = idsToDup
        .map((tid) => items.find((it) => it.id === tid))
        .filter(Boolean);
      const { newItems, newIds } = cloneItemsWithFreshGroups(
        sourceList,
        items,
        projectName
      );

      if (newItems.length > 0) {
        setItems((prev) => [...prev, ...newItems]);
        setSelectedIds(newIds.length > 0 ? [newIds[0]] : []);
        setTransformMode("translate");
      }
    },
    [items, selectedIds, pushHistory, projectName]
  );

  const multiplyColumns = useCallback(
    (id, count = 4, customGap) => {
      const target = items.find((it) => it.id === id);
      if (!target) return;

      if (target.type === "drawer_g") {
        const res = computeDrawerColumnUpdate({
          items,
          target,
          count,
          customGap,
          projectName,
        });
        if (!res) return;
        pushHistory(items);
        setItems(res.nextItems);
        if (res.mode === "shrink") {
          setSelectedIds((prev) => {
            const kept = prev.filter((sid) => !res.removedIds.has(sid));
            if (kept.length > 0) return kept;
            return res.fallbackId ? [res.fallbackId] : [];
          });
        } else {
          setSelectedIds([target.id]);
        }
        return;
      }

      const nextList = computeBoxRailMultiplication({
        items,
        target,
        count,
        customGap,
        projectName,
      });
      if (!nextList) return;
      pushHistory(items);
      setItems(nextList);
      setSelectedIds([target.id]);
    },
    [items, pushHistory, projectName]
  );

  const copyItem = useCallback(
    (id) => {
      const baseIds =
        selectedIds.length > 1 && (!id || selectedIds.includes(id))
          ? selectedIds
          : id
            ? [id]
            : selectedIds;

      const expandedIds = expandSelectionForClone(baseIds, items);
      if (expandedIds.length === 0) return null;

      const expandedSet = new Set(expandedIds);
      const fullList = items.filter((it) => expandedSet.has(it.id));
      if (fullList.length === 0) return null;

      const copy = deepCloneValue(fullList);
      clipboardRef.current = copy;
      persistClipboardToStorage(copy);
      return copy;
    },
    [items, selectedIds]
  );

  const pasteItem = useCallback(() => {
    let targets = clipboardRef.current;
    if (!targets) {
      const savedClip = loadClipboardFromStorage();
      if (savedClip) {
        targets = savedClip;
        clipboardRef.current = savedClip;
      }
    }
    if (!targets) return null;

    const list = Array.isArray(targets) ? targets : [targets];
    if (list.length === 0) return null;

    pushHistory(items);
    const { newItems, newIds } = cloneItemsWithFreshGroups(list, items, projectName);
    if (newItems.length === 0) return null;

    setItems((prev) => [...prev, ...newItems]);
    setSelectedIds(newIds.length > 0 ? [newIds[0]] : []);
    setTransformMode("translate");

    clipboardRef.current = newItems;
    return newItems;
  }, [items, pushHistory, projectName]);

  const undo = useCallback(() => {
    if (pastRef.current.length === 0) return false;
    const previous = pastRef.current.pop();
    futureRef.current.push(deepCloneValue(items));
    lastStateRef.current = JSON.stringify(previous);
    setItems(previous);
    setSelectedIds((cur) => cur.filter((id) => previous.some((it) => it.id === id)));
    return true;
  }, [items]);

  const redo = useCallback(() => {
    if (futureRef.current.length === 0) return false;
    const next = futureRef.current.pop();
    pastRef.current.push(deepCloneValue(items));
    lastStateRef.current = JSON.stringify(next);
    setItems(next);
    setSelectedIds((cur) => cur.filter((id) => next.some((it) => it.id === id)));
    return true;
  }, [items]);

  const removeItem = useCallback(
    (id) => {
      let idsToRemove =
        selectedIds.length > 1 && (!id || selectedIds.includes(id))
          ? selectedIds
          : id
            ? [id]
            : selectedIds;

      if (idsToRemove.length === 0) return;

      const groupIds = new Set();
      const rackIds = new Set();
      idsToRemove.forEach((tid) => {
        const it = items.find((x) => x.id === tid);
        const gid = it?.groupId || it?.props?.groupId;
        if (gid) groupIds.add(gid);
        if (it?.type === "rack") rackIds.add(it.id);
      });

      idsToRemove = idsToRemove.filter((tid) => {
        const it = items.find((x) => x.id === tid);
        if (!it) return false;
        if (isItemMovementLocked(it)) {
          return rackIds.has(it.rackId || it.props?.rackId);
        }
        return true;
      });

      if (idsToRemove.length === 0) return;

      if (groupIds.size > 0 || rackIds.size > 0) {
        const extraIds = items
          .filter((it) => {
            const gid = it.groupId || it.props?.groupId;
            const rid = it.rackId || it.props?.rackId;
            return (gid && groupIds.has(gid)) || (rid && rackIds.has(rid));
          })
          .map((it) => it.id);
        idsToRemove = [...new Set([...idsToRemove, ...extraIds])];
      }

      pushHistory(items);
      setItems((prev) => prev.filter((it) => !idsToRemove.includes(it.id)));
      setSelectedIds((cur) => cur.filter((x) => !idsToRemove.includes(x)));
    },
    [items, selectedIds, pushHistory]
  );

  const joinItems = useCallback(
    (targetIds) => {
      const idsToJoin =
        targetIds && targetIds.length >= 2
          ? targetIds
          : selectedIds.length >= 2
            ? selectedIds
            : [];

      if (idsToJoin.length < 2) return null;
      const itemsToJoin = items.filter((it) => idsToJoin.includes(it.id));
      const newJoinedItem = computeJoinedItem(itemsToJoin);
      if (!newJoinedItem) return null;

      pushHistory(items);
      const idsToRemoveSet = new Set(itemsToJoin.map((it) => it.id));
      setItems((prev) => [
        ...prev.filter((it) => !idsToRemoveSet.has(it.id)),
        newJoinedItem,
      ]);
      setSelectedIds([newJoinedItem.id]);
      setTransformMode("translate");

      return newJoinedItem;
    },
    [items, selectedIds, pushHistory]
  );

  const separateItem = useCallback(
    (id) => {
      const targetId = id || selectedIds[0];
      const target = items.find((it) => it.id === targetId);
      const newItems = computeSeparatedItems(target);
      if (!newItems) return;

      pushHistory(items);
      setItems((prev) => [...prev.filter((it) => it.id !== target.id), ...newItems]);
      setSelectedIds(newItems.map((it) => it.id));
    },
    [items, selectedIds, pushHistory]
  );

  const toggleVisibility = useCallback(
    (idOrIds) => {
      if (Array.isArray(idOrIds)) {
        const idSet = new Set(idOrIds);
        if (idSet.size === 0) return;
        pushHistory(items);
        setItems((prev) => {
          const targets = prev.filter((it) => idSet.has(it.id));
          const allHidden =
            targets.length > 0 && targets.every((it) => Boolean(it.hidden));
          const nextHidden = !allHidden;
          return prev.map((it) =>
            idSet.has(it.id) ? { ...it, hidden: nextHidden } : it
          );
        });
        return;
      }

      if (!idOrIds) return;
      pushHistory(items);
      const targetItem = items.find((it) => it.id === idOrIds);
      const nextHidden = !targetItem?.hidden;
      const isRack = targetItem?.type === "rack";
      setItems((prev) =>
        prev.map((it) => {
          if (it.id === idOrIds) return { ...it, hidden: nextHidden };
          if (isRack && (it.rackId === idOrIds || it.props?.rackId === idOrIds)) {
            return { ...it, hidden: nextHidden };
          }
          return it;
        })
      );
    },
    [items, pushHistory]
  );

  const toggleMainFloor = useCallback(
    (floorId) => {
      pushHistory(items);
      const targetFloor = items.find((it) => it.id === floorId);
      const targetIsCurrentlyMain = Boolean(
        targetFloor?.isMainFloor ||
          targetFloor?.props?.isMain ||
          targetFloor?.props?.isMainFloor
      );
      const shouldBeMain = !targetIsCurrentlyMain;

      setItems((prev) =>
        prev.map((it) => {
          if (it.type !== "floor") return it;
          const active = it.id === floorId ? shouldBeMain : false;
          return {
            ...it,
            isMainFloor: active,
            props: { ...it.props, isMain: active, isMainFloor: active },
          };
        })
      );
    },
    [items, pushHistory]
  );

  const clearAll = useCallback(() => {
    pushHistory(items);
    setItems([]);
    setSelectedIds([]);
  }, [items, pushHistory]);

  const loadTemplate = useCallback(() => {
    pushHistory(items);
    setItems(WAREHOUSE_TEMPLATE);
    setSelectedIds([]);
  }, [items, pushHistory]);

  const loadProject = useCallback(
    (project) => {
      if (!project || !Array.isArray(project.items)) return false;
      pushHistory(items);
      setItems(sanitizeLoadedItems(project.items));
      setSelectedIds([]);
      return true;
    },
    [items, pushHistory]
  );

  const separateMisgroupedGroups = useCallback(() => {
    const next = sanitizeMultipliedGroups(items);
    if (next === items) return false;
    pushHistory(items);
    setItems(next);
    return true;
  }, [items, pushHistory]);

  const selectedIdsSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedItem = useMemo(
    () => (selectedId ? items.find((it) => it.id === selectedId) || null : null),
    [items, selectedId]
  );
  const selectedItems = useMemo(
    () =>
      selectedIdsSet.size === 0 ? [] : items.filter((it) => selectedIdsSet.has(it.id)),
    [items, selectedIdsSet]
  );

  return {
    items,
    selectedId,
    selectedIds,
    setSelectedId,
    setSelectedIds,
    selectedItem,
    selectedItems,
    transformMode,
    setTransformMode,
    snapToGrid,
    setSnapToGrid,
    addItem,
    updateTransform,
    updateTransforms,
    updateProps,
    updatePropsMany,
    updateName,
    duplicateItem,
    multiplyColumns,
    joinItems,
    separateItem,
    separateMisgroupedGroups,
    removeItem,
    toggleVisibility,
    toggleMainFloor,
    clearAll,
    loadTemplate,
    loadProject,
    undo,
    redo,
    copyItem,
    pasteItem,
  };
}
