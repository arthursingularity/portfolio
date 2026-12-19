import * as THREE from "three";
import {
  getBoxRailAddressCodeName,
  getDefaultAddressCode,
  normalizeAddressFolderName,
} from "@/domain/warehouse/addressCodes";
import {
  CAIXA_LARGURA,
  DEFAULT_BOX_COLOR,
  DRAWER_G_STANDARD_NAME,
  GAP_Y,
} from "@/domain/warehouse/crateCatalog";
import { getDrawerGColumnStep } from "@/domain/warehouse/drawerShelfConfig";
import {
  isAddressItemType,
  isItemMovementLocked,
  isModelResizable,
} from "@/domain/warehouse/modelCapabilities";
import {
  PLACA_HEIGHT,
  PLACA_MAX_BOXES,
  PLACA_PLANK_COUNT,
  isPlacaBase,
} from "@/domain/warehouse/palletMetrics";
import {
  PLACA_PLACA_GAP,
  computeRackLayout,
  getPlacaLocalOffsetX,
  getRackModuleSlotCentersX,
  getSinglePlacaWidth,
  rackLocalToWorld,
} from "@/domain/warehouse/rackLayout";
import { resolvePalletName } from "./sceneItemFactory";

export function deepCloneValue(value) {
  return typeof structuredClone === "function"
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value));
}

/**
 * Garante no máximo 1 piso principal ativo e desativa markingMode ao carregar.
 */
export function sanitizeLoadedItems(list) {
  if (!Array.isArray(list)) return list;
  let hasMainFloor = false;
  const normalized = list.map((item) => {
    if (item?.type === "floor") {
      const isMain = Boolean(
        item.isMainFloor || item.props?.isMain || item.props?.isMainFloor
      );
      const active = isMain && !hasMainFloor;
      if (active) hasMainFloor = true;
      return {
        ...item,
        isMainFloor: active,
        props: {
          ...item.props,
          markingMode: false,
          isMain: active,
          isMainFloor: active,
        },
      };
    }
    return item?.props?.markingMode
      ? { ...item, props: { ...item.props, markingMode: false } }
      : item;
  });

  return sanitizeMultipliedGroups(normalized);
}

/**
 * Sincroniza um Porta-Paletes com seus pallets de madeira gerados automaticamente.
 */
export function syncRackItemsInList(list, rackId, projectName = "33") {
  if (!Array.isArray(list) || !rackId) return list;
  const rack = list.find((it) => it.id === rackId && it.type === "rack");
  if (!rack) return list;

  const rackProps = rack.props || {};
  const levels = Math.min(6, Math.max(1, parseInt(rackProps.levels, 10) || 3));
  const quantity = Math.min(50, Math.max(1, parseInt(rackProps.quantity, 10) || 1));
  const palletsPerLevel = Math.min(
    3,
    Math.max(1, parseInt(rackProps.palletsPerLevel, 10) || 2)
  );

  const existingSlotMap = new Map();
  const baseList = [];

  for (const it of list) {
    const pRackId = it.rackId || it.props?.rackId;
    if (it.type === "pallet" && pRackId === rackId) {
      const m = parseInt(it.props?.rackModule, 10);
      const lvl = parseInt(it.props?.rackLevel, 10);
      const s = parseInt(it.props?.rackSlot, 10);
      if (
        !Number.isNaN(m) &&
        !Number.isNaN(lvl) &&
        !Number.isNaN(s) &&
        m >= 0 &&
        m < quantity &&
        lvl >= 0 &&
        lvl < levels &&
        s >= 0 &&
        s < palletsPerLevel
      ) {
        const key = `${m}-${lvl}-${s}`;
        if (!existingSlotMap.has(key)) existingSlotMap.set(key, []);
        existingSlotMap.get(key).push(it);
      }
      continue;
    }
    baseList.push(it);
  }

  const validSlotPallets = [];
  for (const group of existingSlotMap.values()) {
    validSlotPallets.push(...group);
  }
  
  const levelDefaultBoxCount = new Map();
  for (const p of validSlotPallets) {
    const lvl = parseInt(p.props?.rackLevel, 10);
    const count = parseInt(p.props?.boxCount, 10) || 0;
    if (
      !Number.isNaN(lvl) &&
      (!levelDefaultBoxCount.has(lvl) || count > levelDefaultBoxCount.get(lvl))
    ) {
      levelDefaultBoxCount.set(lvl, count);
    }
  }

  const layout = computeRackLayout(
    rackProps,
    rack.position || [0, 0, 0],
    rack.rotation || [0, 0, 0],
    validSlotPallets,
    rack.id
  );

  const defaultAddrCode = getDefaultAddressCode(projectName);
  const parentFolderId = `folder_rack_${rack.id}`;
  const parentFolderName = (rack.name || "PORTA-PALETES").toUpperCase();
  const rackRotation = [...(rack.rotation || [0, 0, 0])];
  const now = Date.now();
  const syncedPallets = [];
  const resolvedSlotMap = new Map();

  const resolveTemplateSlotItems = (m, lvl, s) => {
    if (m > 0) {
      const prevModuleSlot = resolvedSlotMap.get(`${m - 1}-${lvl}-${s}`);
      if (prevModuleSlot && prevModuleSlot.length > 0) return prevModuleSlot;
    }
    if (s > 0) {
      const prevSlot = resolvedSlotMap.get(`${m}-${lvl}-${s - 1}`);
      if (prevSlot && prevSlot.length > 0) return prevSlot;
    }
    return [];
  };

  for (let m = 0; m < quantity; m += 1) {
    for (let lvl = 0; lvl < levels; lvl += 1) {
      const levelInfo = layout.levelsData[lvl];
      const ly = levelInfo ? levelInfo.surfaceY : 0;

      const slotIsPlaca = Array.from({ length: palletsPerLevel }, (_, slotIdx) => {
        const slotList = existingSlotMap.get(`${m}-${lvl}-${slotIdx}`) || [];
        if (slotList.length > 0) {
          return slotList.some((it) => isPlacaBase(it.props));
        }
        const tplList = resolveTemplateSlotItems(m, lvl, slotIdx);
        return tplList.some((it) => isPlacaBase(it.props));
      });
      const slotCentersX = getRackModuleSlotCentersX(layout, m, slotIsPlaca);

      for (let s = 0; s < palletsPerLevel; s += 1) {
        const key = `${m}-${lvl}-${s}`;
        const lx = slotCentersX[s];
        const worldPos = rackLocalToWorld(
          rack.position || [0, 0, 0],
          rackRotation,
          lx,
          ly,
          0
        );

        const existingSlotItems = existingSlotMap.get(key) || [];
        const templateSlotItems =
          existingSlotItems.length === 0 ? resolveTemplateSlotItems(m, lvl, s) : [];
        const isNewSlot = existingSlotItems.length === 0;
        const sourceItems = isNewSlot ? templateSlotItems : existingSlotItems;
        const hasPlacaInSlot = sourceItems.some((it) => isPlacaBase(it.props));

        if (hasPlacaInSlot) {
          const placaWidth = getSinglePlacaWidth(PLACA_PLACA_GAP);
          const sortedExisting = isNewSlot
            ? []
            : [...existingSlotItems].sort(
                (a, b) => (a.props?.placaIndex ?? 0) - (b.props?.placaIndex ?? 0)
              );
          const byPlacaIndex = new Map();
          for (const pl of sortedExisting) {
            if (Number.isInteger(pl.props?.placaIndex)) {
              byPlacaIndex.set(pl.props.placaIndex, pl);
            }
          }
          const templateByIndex = new Map();
          const sortedTemplates = [...sourceItems].sort(
            (a, b) => (a.props?.placaIndex ?? 0) - (b.props?.placaIndex ?? 0)
          );
          for (const tpl of sortedTemplates) {
            if (Number.isInteger(tpl.props?.placaIndex)) {
              templateByIndex.set(tpl.props.placaIndex, tpl);
            }
          }
          const fallbackTemplate = sortedTemplates[0] || null;
          const createdForSlot = [];

          for (let pIdx = 0; pIdx < PLACA_PLANK_COUNT; pIdx += 1) {
            const pOffsetX = getPlacaLocalOffsetX(pIdx, PLACA_PLACA_GAP);
            const pWorldPos = rackLocalToWorld(
              rack.position || [0, 0, 0],
              rackRotation,
              lx + pOffsetX,
              ly,
              0
            );
            const existingPlaca = byPlacaIndex.get(pIdx);
            if (existingPlaca) {
              const clampedCount = Math.min(
                PLACA_MAX_BOXES,
                Math.max(0, parseInt(existingPlaca.props?.boxCount, 10) || 0)
              );
              const nextProps = {
                ...existingPlaca.props,
                palletBaseType: "placa",
                placaIndex: pIdx,
                width: placaWidth,
                height: PLACA_HEIGHT,
                boxType: "plastica",
                boxCount: clampedCount,
                isRackPallet: true,
                rackId: rack.id,
                rackModule: m,
                rackLevel: lvl,
                rackSlot: s,
                parentFolderId,
                parentFolderName,
              };
              const nextItem = {
                ...existingPlaca,
                isRackPallet: true,
                rackId: rack.id,
                parentFolderId,
                parentFolderName,
                position: pWorldPos,
                rotation: rackRotation,
                name: resolvePalletName(nextProps),
                props: nextProps,
              };
              syncedPallets.push(nextItem);
              createdForSlot.push(nextItem);
            } else {
              const tpl = templateByIndex.get(pIdx) || fallbackTemplate;
              const srcProps = tpl?.props || {};
              const placaId = `placa-${rack.id}-m${m}-l${lvl}-s${s}-p${pIdx}-${now}`;
              const folderId = `folder_addr_${placaId}`;
              const clampedCount = Math.min(
                PLACA_MAX_BOXES,
                Math.max(0, parseInt(srcProps.boxCount, 10) || 0)
              );
              const initialPlacaProps = {
                boxCount: clampedCount,
                boxType: "plastica",
                boxColor: srcProps.boxColor || DEFAULT_BOX_COLOR,
                addressType: srcProps.addressType || "D",
                palletBaseType: "placa",
                placaIndex: pIdx,
                width: placaWidth,
                height: PLACA_HEIGHT,
                isRackPallet: true,
                rackId: rack.id,
                rackModule: m,
                rackLevel: lvl,
                rackSlot: s,
                parentFolderId,
                parentFolderName,
                folderId,
                folderName: defaultAddrCode,
              };
              const newItem = {
                id: placaId,
                type: "pallet",
                isRackPallet: true,
                rackId: rack.id,
                parentFolderId,
                parentFolderName,
                folderId,
                folderName: defaultAddrCode,
                name: resolvePalletName(initialPlacaProps),
                position: pWorldPos,
                rotation: rackRotation,
                hidden: Boolean(tpl?.hidden ?? rack.hidden),
                props: initialPlacaProps,
              };
              syncedPallets.push(newItem);
              createdForSlot.push(newItem);
            }
          }
          resolvedSlotMap.set(key, createdForSlot);
          continue;
        }

        const existing = existingSlotItems[0];
        if (existing) {
          const nextItem = {
            ...existing,
            isRackPallet: true,
            rackId: rack.id,
            parentFolderId,
            parentFolderName,
            position: worldPos,
            rotation: rackRotation,
            props: {
              ...existing.props,
              isRackPallet: true,
              rackId: rack.id,
              rackModule: m,
              rackLevel: lvl,
              rackSlot: s,
              parentFolderId,
              parentFolderName,
            },
          };
          syncedPallets.push(nextItem);
          resolvedSlotMap.set(key, [nextItem]);
        } else {
          const tpl = templateSlotItems[0] || null;
          const srcProps = tpl?.props || {};
          const palletId = `pallet-${rack.id}-m${m}-l${lvl}-s${s}-${now}`;
          const folderId = `folder_addr_${palletId}`;
          const initialPalletProps = {
            boxCount:
              tpl !== null
                ? parseInt(srcProps.boxCount, 10) || 0
                : levelDefaultBoxCount.get(lvl) || 0,
            boxType: srcProps.boxType || "plastica",
            boxColor: srcProps.boxColor || DEFAULT_BOX_COLOR,
            addressType: srcProps.addressType || "D",
            ...(srcProps.orientacao ? { orientacao: srcProps.orientacao } : {}),
            isRackPallet: true,
            rackId: rack.id,
            rackModule: m,
            rackLevel: lvl,
            rackSlot: s,
            parentFolderId,
            parentFolderName,
            folderId,
            folderName: defaultAddrCode,
          };
          const newItem = {
            id: palletId,
            type: "pallet",
            isRackPallet: true,
            rackId: rack.id,
            parentFolderId,
            parentFolderName,
            folderId,
            folderName: defaultAddrCode,
            name: resolvePalletName(initialPalletProps),
            position: worldPos,
            rotation: rackRotation,
            hidden: Boolean(tpl?.hidden ?? rack.hidden),
            props: initialPalletProps,
          };
          syncedPallets.push(newItem);
          resolvedSlotMap.set(key, [newItem]);
        }
      }
    }
  }

  return [...baseList, ...syncedPallets];
}

/**
 * Expande IDs selecionados para incluir grupos inteiros e racks + pallets acoplados.
 */
export function expandSelectionForClone(rawIds, allItems) {
  if (!Array.isArray(rawIds) || rawIds.length === 0) return [];
  const groupIds = new Set();
  const multipliedParentIds = new Set();
  const rackIds = new Set();

  rawIds.forEach((tid) => {
    const it = allItems.find((x) => x.id === tid);
    if (!it) return;
    const gid = it.groupId || it.props?.groupId;
    if (gid) groupIds.add(gid);
    if (!isItemMovementLocked(it) && (it.isMultiplied || it.props?.isMultiplied)) {
      const pid = it.parentFolderId || it.props?.parentFolderId;
      if (pid) multipliedParentIds.add(pid);
    }
    if (it.type === "rack") rackIds.add(it.id);
  });

  let expandedIds = rawIds.filter((tid) => {
    const it = allItems.find((x) => x.id === tid);
    if (!it) return false;
    if (isItemMovementLocked(it)) {
      return rackIds.has(it.rackId || it.props?.rackId);
    }
    return true;
  });

  if (expandedIds.length === 0) return [];

  if (groupIds.size > 0 || multipliedParentIds.size > 0 || rackIds.size > 0) {
    const extraIds = allItems
      .filter((it) => {
        const gid = it.groupId || it.props?.groupId;
        const pid = it.parentFolderId || it.props?.parentFolderId;
        const rid = it.rackId || it.props?.rackId;
        const matchGroup = gid && groupIds.has(gid);
        const matchParent =
          pid && multipliedParentIds.has(pid) && !isItemMovementLocked(it);
        const matchRack = rid && rackIds.has(rid);
        return matchGroup || matchParent || matchRack;
      })
      .map((it) => it.id);
    expandedIds = [...new Set([...expandedIds, ...extraIds])];
  }

  return expandedIds;
}

/**
 * Clona itens criando groupId, folderId, rackId e parentFolderId totalmente novos.
 */
export function cloneItemsWithFreshGroups(
  sourceList,
  existingItems = [],
  projectName = "33"
) {
  if (!Array.isArray(sourceList) || sourceList.length === 0) {
    return { newItems: [], newIds: [] };
  }

  const timestamp = Date.now();
  const newItems = [];
  const newIds = [];
  const groupMap = {};
  const rackMap = {};
  const parentFolderMap = {};

  const usedParentNames = new Set(
    (existingItems || [])
      .map((it) =>
        String(it.parentFolderName || it.props?.parentFolderName || "")
          .trim()
          .toUpperCase()
      )
      .filter(Boolean)
  );

  const allocateParentFolderName = (oldName, itemType) => {
    const raw = String(oldName || "").trim();
    if (itemType === "drawer_g" || /^PRATELEIRA\s+G\s+\d+/i.test(raw)) {
      let n = 1;
      while (usedParentNames.has(`PRATELEIRA G ${n}`)) n += 1;
      const next = `PRATELEIRA G ${n}`;
      usedParentNames.add(next.toUpperCase());
      return next;
    }
    if (itemType === "box" || /^TRILHO\s+\d+/i.test(raw)) {
      let n = 1;
      while (usedParentNames.has(`TRILHO ${n}`)) n += 1;
      const next = `Trilho ${n}`;
      usedParentNames.add(next.toUpperCase());
      return next;
    }
    const base = raw || "Grupo";
    if (!usedParentNames.has(base.toUpperCase())) {
      usedParentNames.add(base.toUpperCase());
      return base;
    }
    let idx = 2;
    while (usedParentNames.has(`${base} (${idx})`.toUpperCase())) idx += 1;
    const next = `${base} (${idx})`;
    usedParentNames.add(next.toUpperCase());
    return next;
  };

  const orderedList = [...sourceList].sort((a, b) => {
    const ra = a?.type === "rack" ? 0 : 1;
    const rb = b?.type === "rack" ? 0 : 1;
    return ra - rb;
  });

  orderedList.forEach((target, idx) => {
    if (!target) return;
    const newId = `${target.type}-${timestamp}-${idx}`;
    newIds.push(newId);

    let newGroupId = target.groupId || target.props?.groupId;
    if (newGroupId) {
      if (!groupMap[newGroupId]) {
        const prefix = target.type === "box" ? "box_group" : "drawer_group";
        groupMap[newGroupId] = `${prefix}_${timestamp}_${Math.floor(Math.random() * 10000)}`;
      }
      newGroupId = groupMap[newGroupId];
    }

    const isAddressType = isAddressItemType(target.type);
    const newFolderId = isAddressType ? `folder_addr_${newId}` : undefined;
    const newFolderName = isAddressType
      ? target.folderName || target.props?.folderName || getDefaultAddressCode(projectName)
      : undefined;

    let itemName = target.name;
    if (target.type === "drawer_g") {
      itemName = target.name || DRAWER_G_STANDARD_NAME;
    } else if (target.type === "pallet") {
      itemName = resolvePalletName(target.props);
    } else if (target.type === "box") {
      itemName = getBoxRailAddressCodeName(target.props);
    } else if (!itemName?.includes("(Cópia)")) {
      itemName = `${itemName || target.type} (Cópia)`;
    }

    if (target.type === "rack") {
      rackMap[target.id] = {
        newRackId: newId,
        parentFolderId: `folder_rack_${newId}`,
        parentFolderName: itemName.toUpperCase(),
      };
    }

    const oldRackId = target.rackId || target.props?.rackId;
    const mappedRack = oldRackId ? rackMap[oldRackId] : null;

    let newParentFolderId = target.parentFolderId || target.props?.parentFolderId;
    let newParentFolderName = target.parentFolderName || target.props?.parentFolderName;

    if (!mappedRack && (newParentFolderId || newGroupId)) {
      const parentKey = newParentFolderId || `group_parent_${newGroupId}`;
      if (!parentFolderMap[parentKey]) {
        const prefix = target.type === "box" ? "folder_box" : "folder_drawer";
        parentFolderMap[parentKey] = {
          id: `${prefix}_${timestamp}_${Object.keys(parentFolderMap).length + 1}`,
          name: allocateParentFolderName(newParentFolderName, target.type),
        };
      }
      newParentFolderId = parentFolderMap[parentKey].id;
      newParentFolderName = parentFolderMap[parentKey].name;
    }

    const isFloor = target.type === "floor";

    newItems.push({
      ...deepCloneValue(target),
      id: newId,
      isMainFloor: false,
      groupId: newGroupId || target.groupId,
      folderId: newFolderId,
      folderName: newFolderName,
      ...(mappedRack
        ? {
            isRackPallet: true,
            rackId: mappedRack.newRackId,
            parentFolderId: mappedRack.parentFolderId,
            parentFolderName: mappedRack.parentFolderName,
          }
        : newParentFolderId
          ? {
              parentFolderId: newParentFolderId,
              parentFolderName: newParentFolderName,
            }
          : {}),
      name: itemName,
      position: [
        target.position?.[0] !== undefined ? target.position[0] : 0,
        target.position?.[1] !== undefined ? target.position[1] : 0,
        target.position?.[2] !== undefined ? target.position[2] : 0,
      ],
      props: {
        ...(target.props ? deepCloneValue(target.props) : {}),
        groupId: newGroupId || target.props?.groupId,
        folderId: newFolderId,
        folderName: newFolderName,
        ...(mappedRack
          ? {
              isRackPallet: true,
              rackId: mappedRack.newRackId,
              parentFolderId: mappedRack.parentFolderId,
              parentFolderName: mappedRack.parentFolderName,
            }
          : newParentFolderId
            ? {
                parentFolderId: newParentFolderId,
                parentFolderName: newParentFolderName,
              }
            : {}),
        colorSeed: Math.random(),
        ...(isFloor ? { isMain: false, isMainFloor: false } : {}),
      },
    });
  });

  return { newItems, newIds };
}

const _opEuler = new THREE.Euler();
const _opLocalX = new THREE.Vector3();
const _opLocalZ = new THREE.Vector3();
const _opOtherX = new THREE.Vector3();
const _opOtherZ = new THREE.Vector3();

function getLocalHorizontalAxes(rot = [0, 0, 0]) {
  _opEuler.set(rot?.[0] || 0, rot?.[1] || 0, rot?.[2] || 0, "XYZ");
  _opLocalX.set(1, 0, 0).applyEuler(_opEuler);
  _opLocalZ.set(0, 0, 1).applyEuler(_opEuler);
  const lxLen = Math.hypot(_opLocalX.x, _opLocalX.z) || 1;
  const lzLen = Math.hypot(_opLocalZ.x, _opLocalZ.z) || 1;
  return {
    axX: _opLocalX.x / lxLen,
    axZ: _opLocalX.z / lxLen,
    azX: _opLocalZ.x / lzLen,
    azZ: _opLocalZ.z / lzLen,
  };
}

function areSameHorizontalOrientation(rotA, rotB) {
  _opEuler.set(rotA?.[0] || 0, rotA?.[1] || 0, rotA?.[2] || 0, "XYZ");
  _opLocalX.set(1, 0, 0).applyEuler(_opEuler);
  _opLocalZ.set(0, 0, 1).applyEuler(_opEuler);

  _opEuler.set(rotB?.[0] || 0, rotB?.[1] || 0, rotB?.[2] || 0, "XYZ");
  _opOtherX.set(1, 0, 0).applyEuler(_opEuler);
  _opOtherZ.set(0, 0, 1).applyEuler(_opEuler);

  return _opLocalX.dot(_opOtherX) > 0.98 && _opLocalZ.dot(_opOtherZ) > 0.98;
}

function areSameHorizontalRow(aPos, aRot, bPos, bRot, maxStepX, maxOffsetZ = 0.25) {
  if (!areSameHorizontalOrientation(aRot, bRot)) return false;
  const dx = (bPos?.[0] ?? 0) - (aPos?.[0] ?? 0);
  const dz = (bPos?.[2] ?? 0) - (aPos?.[2] ?? 0);
  const { axX, axZ, azX, azZ } = getLocalHorizontalAxes(aRot);
  const localDx = Math.abs(dx * axX + dz * axZ);
  const localDz = Math.abs(dx * azX + dz * azZ);
  return localDx <= maxStepX && localDz <= maxOffsetZ;
}

export function sortBoxesAlongLocalX(boxList) {
  if (!Array.isArray(boxList) || boxList.length <= 1) return boxList || [];
  const { axX, axZ, azX, azZ } = getLocalHorizontalAxes(boxList[0]?.rotation);

  return [...boxList].sort((a, b) => {
    const projA = (a.position?.[0] ?? 0) * axX + (a.position?.[2] ?? 0) * axZ;
    const projB = (b.position?.[0] ?? 0) * axX + (b.position?.[2] ?? 0) * axZ;
    if (Math.abs(projA - projB) > 0.005) return projA - projB;
    const perpA = (a.position?.[0] ?? 0) * azX + (a.position?.[2] ?? 0) * azZ;
    const perpB = (b.position?.[0] ?? 0) * azX + (b.position?.[2] ?? 0) * azZ;
    return perpA - perpB;
  });
}

function getCanonicalLocalXAxis(rot = [0, 0, 0]) {
  let { axX: dx, axZ: dz } = getLocalHorizontalAxes(rot);
  if (Math.abs(dx) >= Math.abs(dz)) {
    if (dx < 0) {
      dx = -dx;
      dz = -dz;
    }
  } else if (dz < 0) {
    dx = -dx;
    dz = -dz;
  }
  return [dx, dz];
}

function collectConnectedGroupBuckets(typedItems) {
  const byGroupId = new Map();
  const byParentId = new Map();

  typedItems.forEach((it) => {
    const gid = it.groupId || it.props?.groupId;
    const pid = it.parentFolderId || it.props?.parentFolderId;
    if (gid) {
      if (!byGroupId.has(gid)) byGroupId.set(gid, []);
      byGroupId.get(gid).push(it);
    }
    if (pid) {
      if (!byParentId.has(pid)) byParentId.set(pid, []);
      byParentId.get(pid).push(it);
    }
  });

  const visited = new Set();
  const buckets = [];

  typedItems.forEach((root) => {
    if (visited.has(root.id)) return;
    const gid0 = root.groupId || root.props?.groupId;
    const pid0 = root.parentFolderId || root.props?.parentFolderId;
    if (!gid0 && !pid0 && !root.isMultiplied && !root.props?.isMultiplied) {
      return;
    }

    const bucket = [];
    const queue = [root];
    visited.add(root.id);

    while (queue.length > 0) {
      const curr = queue.shift();
      bucket.push(curr);
      const gid = curr.groupId || curr.props?.groupId;
      const pid = curr.parentFolderId || curr.props?.parentFolderId;
      const neighbors = [
        ...(gid ? byGroupId.get(gid) || [] : []),
        ...(pid ? byParentId.get(pid) || [] : []),
      ];
      neighbors.forEach((nb) => {
        if (!visited.has(nb.id)) {
          visited.add(nb.id);
          queue.push(nb);
        }
      });
    }

    buckets.push(bucket);
  });

  return buckets;
}

/**
 * Separa clusters desconectados/misturados de caixas plásticas (Trilhos) e Prateleiras G
 * garantindo groupId, parentFolderId, parentFolderName e índices coerentes com o sistema atual.
 */
export function sanitizeMultipliedGroups(itemList) {
  if (!Array.isArray(itemList) || itemList.length === 0) return itemList;

  const boxes = itemList.filter((it) => it?.type === "box");
  const drawers = itemList.filter((it) => it?.type === "drawer_g");
  if (boxes.length === 0 && drawers.length === 0) return itemList;

  const drawerParentIds = new Set();
  drawers.forEach((d) => {
    const pid = d.parentFolderId || d.props?.parentFolderId;
    if (pid) drawerParentIds.add(pid);
  });

  const usedParentNames = new Set();
  itemList.forEach((it) => {
    if (!it) return;
    const pName = String(it.parentFolderName || it.props?.parentFolderName || "")
      .trim()
      .toUpperCase();
    if (pName) usedParentNames.add(pName);
  });

  const allocateParentName = (type) => {
    if (type === "box") {
      let n = 1;
      while (usedParentNames.has(`TRILHO ${n}`)) n += 1;
      const next = `Trilho ${n}`;
      usedParentNames.add(next.toUpperCase());
      return next;
    }
    let n = 1;
    while (usedParentNames.has(`PRATELEIRA G ${n}`)) n += 1;
    const next = `PRATELEIRA G ${n}`;
    usedParentNames.add(next.toUpperCase());
    return next;
  };

  const claimedGroupIds = new Set();
  const claimedParentIds = new Set();
  const claimedParentNames = new Set();
  const updatesById = new Map();
  const now = Date.now();
  let allocSeq = 0;

  const queueUpdate = (id, mutator) => {
    const base = updatesById.get(id) || itemList.find((x) => x.id === id);
    if (!base) return;
    const cloned = deepCloneValue(base);
    const changed = mutator(cloned);
    if (changed) {
      updatesById.set(id, cloned);
    }
  };

  // 1) Sanitizar Prateleiras G (drawer_g)
  const drawerBuckets = collectConnectedGroupBuckets(drawers);
  drawerBuckets.forEach((bucket) => {
    const colStacks = [];
    bucket.forEach((d) => {
      const dx = d.position?.[0] ?? 0;
      const dz = d.position?.[2] ?? 0;
      const dRot = d.rotation || [0, 0, 0];
      let stack = colStacks.find(
        (s) =>
          Math.hypot(dx - s.x, dz - s.z) < 0.15 &&
          areSameHorizontalOrientation(dRot, s.rot)
      );
      if (!stack) {
        stack = { x: dx, z: dz, rot: dRot, items: [] };
        colStacks.push(stack);
      }
      stack.items.push(d);
    });

    const visitedCols = new Set();
    const spatialClusters = [];
    colStacks.forEach((col, idx) => {
      if (visitedCols.has(idx)) return;
      const cluster = [];
      const queue = [idx];
      visitedCols.add(idx);
      while (queue.length > 0) {
        const cIdx = queue.shift();
        const curr = colStacks[cIdx];
        cluster.push(curr);
        colStacks.forEach((nb, nbIdx) => {
          if (visitedCols.has(nbIdx)) return;
          if (
            areSameHorizontalRow(
              [curr.x, 0, curr.z],
              curr.rot,
              [nb.x, 0, nb.z],
              nb.rot,
              0.75,
              0.25
            )
          ) {
            visitedCols.add(nbIdx);
            queue.push(nbIdx);
          }
        });
      }
      spatialClusters.push(cluster);
    });

    // Subdividir clusters espaciais em prateleiras válidas (1–4 colunas e mesma altura de níveis)
    const shelves = [];
    spatialClusters.forEach((cluster) => {
      const [axisX, axisZ] = getCanonicalLocalXAxis(cluster[0]?.rot);
      const sortedCols = [...cluster].sort((a, b) => {
        const projA = a.x * axisX + a.z * axisZ;
        const projB = b.x * axisX + b.z * axisZ;
        if (Math.abs(projA - projB) > 0.01) return projA - projB;
        return a.z - b.z;
      });

      let currentShelf = [];
      sortedCols.forEach((col) => {
        const colTiers = col.items.length;
        const prevTiers =
          currentShelf.length > 0 ? currentShelf[0].items.length : colTiers;
        if (currentShelf.length >= 4 || colTiers !== prevTiers) {
          if (currentShelf.length > 0) shelves.push(currentShelf);
          currentShelf = [col];
        } else {
          currentShelf.push(col);
        }
      });
      if (currentShelf.length > 0) shelves.push(currentShelf);
    });

    shelves.forEach((shelfCols) => {
      const sample = shelfCols[0].items[0];
      const origGid = sample.groupId || sample.props?.groupId;
      const origPid = sample.parentFolderId || sample.props?.parentFolderId;
      const origPName = String(
        sample.parentFolderName || sample.props?.parentFolderName || ""
      ).trim();

      const canReuseOrig =
        origGid &&
        origPid &&
        !claimedGroupIds.has(origGid) &&
        !claimedParentIds.has(origPid) &&
        !/^TRILHO\b/i.test(origPName) &&
        (!origPName || !claimedParentNames.has(origPName.toUpperCase()));

      let nextGid = origGid;
      let nextPid = origPid;
      let nextPName = origPName;

      if (canReuseOrig) {
        claimedGroupIds.add(nextGid);
        claimedParentIds.add(nextPid);
        nextPName = nextPName || allocateParentName("drawer_g");
        claimedParentNames.add(nextPName.toUpperCase());
        usedParentNames.add(nextPName.toUpperCase());
      } else {
        allocSeq += 1;
        nextGid = `drawer_group_${now}_${allocSeq}`;
        nextPid = `folder_drawer_${now}_${allocSeq}`;
        nextPName = allocateParentName("drawer_g");
        claimedGroupIds.add(nextGid);
        claimedParentIds.add(nextPid);
        claimedParentNames.add(nextPName.toUpperCase());
      }

      shelfCols.forEach((col, colIdx) => {
        col.items.forEach((d) => {
          queueUpdate(d.id, (clone) => {
            if (!clone.props) clone.props = {};
            const curGid = clone.groupId || clone.props.groupId;
            const curPid = clone.parentFolderId || clone.props.parentFolderId;
            const curPName =
              clone.parentFolderName || clone.props.parentFolderName;
            const curCol = clone.props.colIndex;
            const curMult = Boolean(clone.isMultiplied || clone.props.isMultiplied);

            if (
              curGid === nextGid &&
              curPid === nextPid &&
              curPName === nextPName &&
              curCol === colIdx &&
              curMult
            ) {
              return false;
            }

            clone.isMultiplied = true;
            clone.groupId = nextGid;
            clone.parentFolderId = nextPid;
            clone.parentFolderName = nextPName;
            clone.props.isMultiplied = true;
            clone.props.groupId = nextGid;
            clone.props.parentFolderId = nextPid;
            clone.props.parentFolderName = nextPName;
            clone.props.colIndex = colIdx;
            return true;
          });
        });
      });
    });
  });

  // 2) Sanitizar Caixas Plásticas (box)
  const boxBuckets = collectConnectedGroupBuckets(boxes);
  boxBuckets.forEach((bucket) => {
    const visited = new Set();
    const clusters = [];

    bucket.forEach((b) => {
      if (visited.has(b.id)) return;
      const cluster = [];
      const queue = [b];
      visited.add(b.id);

      while (queue.length > 0) {
        const curr = queue.shift();
        cluster.push(curr);
        bucket.forEach((nb) => {
          if (visited.has(nb.id)) return;
          const dy = Math.abs((curr.position?.[1] ?? 0) - (nb.position?.[1] ?? 0));
          if (
            dy <= 0.25 &&
            areSameHorizontalRow(
              curr.position,
              curr.rotation,
              nb.position,
              nb.rotation,
              0.7,
              0.25
            )
          ) {
            visited.add(nb.id);
            queue.push(nb);
          }
        });
      }
      clusters.push(cluster);
    });

    clusters.forEach((cluster) => {
      if (cluster.length === 1) {
        const b = cluster[0];
        queueUpdate(b.id, (clone) => {
          if (!clone.props) clone.props = {};
          const hadGroup = Boolean(
            clone.groupId ||
              clone.props.groupId ||
              clone.parentFolderId ||
              clone.props.parentFolderId ||
              clone.isMultiplied ||
              clone.props.isMultiplied ||
              clone.props.connectedLeft ||
              clone.props.connectedRight
          );
          if (!hadGroup) return false;
          delete clone.groupId;
          delete clone.parentFolderId;
          delete clone.parentFolderName;
          clone.isMultiplied = false;
          delete clone.props.groupId;
          delete clone.props.parentFolderId;
          delete clone.props.parentFolderName;
          clone.props.isMultiplied = false;
          clone.props.connectedLeft = false;
          clone.props.connectedRight = false;
          return true;
        });
        return;
      }

      const sorted = sortBoxesAlongLocalX(cluster);

      const sample = sorted[0];
      const { axX: localDirX, axZ: localDirZ } = getLocalHorizontalAxes(sample?.rotation);
      const colStep = CAIXA_LARGURA + GAP_Y;
      const anchorPos = sample.position || [0, 0, 0];

      const isWhiteVaralGroup = sorted.some((it) => {
        const p = it.props || {};
        const rail = Boolean(p.rail || p.trilho);
        const varal = Boolean(rail && (p.varal || p.showVaral));
        if (!varal) return false;
        const boxCol = String(p.boxColor || DEFAULT_BOX_COLOR).toUpperCase();
        const isWhiteCol = boxCol === DEFAULT_BOX_COLOR || boxCol === "#FFFFFF";
        const hasWhiteSelected =
          Array.isArray(p.selectedColors) &&
          p.selectedColors.some((c) => {
            const up = String(c).toUpperCase();
            return up === DEFAULT_BOX_COLOR || up === "#FFFFFF";
          });
        return isWhiteCol || hasWhiteSelected;
      });
      const origGid = sample.groupId || sample.props?.groupId;
      const origPid = sample.parentFolderId || sample.props?.parentFolderId;
      const origPName = String(
        sample.parentFolderName || sample.props?.parentFolderName || ""
      ).trim();

      const canReuseOrig =
        origGid &&
        origPid &&
        !drawerParentIds.has(origPid) &&
        !claimedGroupIds.has(origGid) &&
        !claimedParentIds.has(origPid) &&
        !/^PRATELEIRA\s+G\b/i.test(origPName) &&
        (!origPName || !claimedParentNames.has(origPName.toUpperCase()));

      let nextGid = origGid;
      let nextPid = origPid;
      let nextPName = origPName;

      if (canReuseOrig) {
        claimedGroupIds.add(nextGid);
        claimedParentIds.add(nextPid);
        nextPName = nextPName || allocateParentName("box");
        claimedParentNames.add(nextPName.toUpperCase());
        usedParentNames.add(nextPName.toUpperCase());
      } else {
        allocSeq += 1;
        nextGid = `box_group_${now}_${allocSeq}`;
        nextPid = `folder_box_${now}_${allocSeq}`;
        nextPName = allocateParentName("box");
        claimedGroupIds.add(nextGid);
        claimedParentIds.add(nextPid);
        claimedParentNames.add(nextPName.toUpperCase());
      }

      sorted.forEach((b, idx) => {
        const connLeft = idx > 0;
        const connRight = idx < sorted.length - 1;
        const targetX =
          Math.round((anchorPos[0] + idx * colStep * localDirX) * 10000) / 10000;
        const targetZ =
          Math.round((anchorPos[2] + idx * colStep * localDirZ) * 10000) / 10000;

        queueUpdate(b.id, (clone) => {
          if (!clone.props) clone.props = {};
          const curGid = clone.groupId || clone.props.groupId;
          const curPid = clone.parentFolderId || clone.props.parentFolderId;
          const curPName =
            clone.parentFolderName || clone.props.parentFolderName;
          const curMult = Boolean(clone.isMultiplied || clone.props.isMultiplied);
          const curLeft = Boolean(clone.props.connectedLeft);
          const curRight = Boolean(clone.props.connectedRight);
          const curPos = clone.position || [0, 0, 0];
          const needsPosAlign =
            isWhiteVaralGroup &&
            (Math.abs(curPos[0] - targetX) > 0.004 ||
              Math.abs(curPos[2] - targetZ) > 0.004);

          if (
            curGid === nextGid &&
            curPid === nextPid &&
            curPName === nextPName &&
            curMult &&
            curLeft === connLeft &&
            curRight === connRight &&
            !needsPosAlign
          ) {
            return false;
          }

          if (needsPosAlign) {
            clone.position = [targetX, curPos[1] ?? anchorPos[1], targetZ];
          }
          clone.isMultiplied = true;
          clone.groupId = nextGid;
          clone.parentFolderId = nextPid;
          clone.parentFolderName = nextPName;
          clone.props.isMultiplied = true;
          clone.props.groupId = nextGid;
          clone.props.parentFolderId = nextPid;
          clone.props.parentFolderName = nextPName;
          clone.props.connectedLeft = connLeft;
          clone.props.connectedRight = connRight;
          return true;
        });
      });
    });
  });

  if (updatesById.size === 0) return itemList;
  return itemList.map((it) => updatesById.get(it.id) || it);
}

export const sanitizeBoxGroups = sanitizeMultipliedGroups;

/**
 * Verifica se o grupo/pasta do item selecionado possui mistura de tipos ou clusters desconectados.
 */
export function hasGroupSeparationIssues(items, item) {
  if (!Array.isArray(items) || !item) return false;
  const gid = item.groupId || item.props?.groupId;
  const pid = item.parentFolderId || item.props?.parentFolderId;
  if (!gid && !pid) return false;

  const related = items.filter((it) => {
    if (!it) return false;
    const itGid = it.groupId || it.props?.groupId;
    const itPid = it.parentFolderId || it.props?.parentFolderId;
    return Boolean((gid && itGid === gid) || (pid && itPid === pid));
  });
  if (related.length === 0) return false;

  return sanitizeMultipliedGroups(related) !== related;
}

/**
 * Alinha o prefixo das pastas de endereço com o nome do projeto e migra formatos legados.
 */
export function syncAddressFoldersInList(prev, nextPrefix, prevPrefix) {
  const defaultAddrCode = `${nextPrefix}A01N1`;
  let changed = false;

  const next = prev.map((it) => {
    if (!it || !isAddressItemType(it.type)) return it;

    const curFolderId = it.folderId || it.props?.folderId || "";
    const curName = it.folderName || it.props?.folderName || "";
    const curParentId = it.parentFolderId || it.props?.parentFolderId || null;
    const curParentName = it.parentFolderName || it.props?.parentFolderName || null;

    const isLegacyMultipliedFolder =
      !curParentId && /^(Prateleira G|Trilho)\s+\d+/i.test(curName);

    const nextParentId = isLegacyMultipliedFolder
      ? curFolderId || `folder_parent_${it.groupId || it.id}`
      : curParentId;
    const nextParentName = isLegacyMultipliedFolder ? curName : curParentName;
    const nextFolderId = isLegacyMultipliedFolder
      ? `folder_addr_${it.id}`
      : curFolderId || `folder_addr_${it.id}`;

    const rawAddressName = isLegacyMultipliedFolder ? defaultAddrCode : curName;
    const aligned = normalizeAddressFolderName(rawAddressName, nextPrefix, prevPrefix);

    let nextName = it.name;
    if (
      it.type === "pallet" &&
      (/^PALLET_MAD_CXBR(_DIN)?$/i.test(String(it.name || "").trim()) ||
        (isPlacaBase(it.props) && /^\d{3}[FD]PM\d{2}$/i.test(String(it.name || "").trim())))
    ) {
      nextName = resolvePalletName(it.props);
    } else if (
      it.type === "box" &&
      /^(?:Caixas?\s+(brancas?|pl[aá]sticas?)(\s+\d+)?|\d{3}[FD]TR\d{2}(?:-0[12])?)$/i.test(
        String(it.name || "").trim()
      )
    ) {
      nextName = getBoxRailAddressCodeName(it.props);
    } else if (
      it.type === "drawer_g" &&
      /^GAVETA\s+GG?\s+\d+$/i.test(String(it.name || "").trim())
    ) {
      nextName = DRAWER_G_STANDARD_NAME;
    }

    if (
      !isLegacyMultipliedFolder &&
      nextName === it.name &&
      aligned === curName &&
      it.folderName === aligned &&
      it.props?.folderName === aligned &&
      it.folderId === nextFolderId &&
      it.props?.folderId === nextFolderId
    ) {
      return it;
    }

    changed = true;
    return {
      ...it,
      name: nextName,
      folderId: nextFolderId,
      folderName: aligned,
      ...(nextParentId ? { parentFolderId: nextParentId } : {}),
      ...(nextParentName ? { parentFolderName: nextParentName } : {}),
      props: {
        ...(it.props || {}),
        folderId: nextFolderId,
        folderName: aligned,
        ...(nextParentId ? { parentFolderId: nextParentId } : {}),
        ...(nextParentName ? { parentFolderName: nextParentName } : {}),
      },
    };
  });

  return changed ? sanitizeMultipliedGroups(next) : sanitizeMultipliedGroups(prev);
}

/**
 * Calcula atualização de transformação de grupo sincronizada ao redor do item alvo.
 */
export function applyGroupTransformToItems(
  prev,
  targetItem,
  groupId,
  { position, rotation, scale },
  projectName
) {
  const deltaPos = position
    ? [
        position[0] - targetItem.position[0],
        position[1] - targetItem.position[1],
        position[2] - targetItem.position[2],
      ]
    : [0, 0, 0];
  const deltaRotX = rotation ? rotation[0] - targetItem.rotation[0] : 0;
  const deltaRotY = rotation ? rotation[1] - targetItem.rotation[1] : 0;
  const deltaRotZ = rotation ? rotation[2] - targetItem.rotation[2] : 0;

  const movedRackIds = [];
  let next = prev.map((item) => {
    if (isItemMovementLocked(item)) return item;
    if ((item.groupId || item.props?.groupId) !== groupId) return item;

    if (item.type === "rack") movedRackIds.push(item.id);
    if (item.id === targetItem.id) {
      return {
        ...item,
        position: position || item.position,
        rotation: rotation || item.rotation,
        scale: scale !== undefined ? scale : item.scale || [1, 1, 1],
      };
    }

    const newPos = [
      Math.round((item.position[0] + deltaPos[0]) * 10000) / 10000,
      Math.round((item.position[1] + deltaPos[1]) * 10000) / 10000,
      Math.round((item.position[2] + deltaPos[2]) * 10000) / 10000,
    ];
    if (Math.abs(deltaRotY) > 1e-6) {
      const ox = item.position[0] - targetItem.position[0];
      const oz = item.position[2] - targetItem.position[2];
      const cos = Math.cos(deltaRotY);
      const sin = Math.sin(deltaRotY);
      newPos[0] = Math.round((targetItem.position[0] + deltaPos[0] + (ox * cos - oz * sin)) * 10000) / 10000;
      newPos[2] = Math.round((targetItem.position[2] + deltaPos[2] + (ox * sin + oz * cos)) * 10000) / 10000;
    }
    if (Math.abs(deltaRotX) > 1e-6) {
      const oy = newPos[1] - (targetItem.position[1] + deltaPos[1]);
      const oz = newPos[2] - (targetItem.position[2] + deltaPos[2]);
      const cos = Math.cos(deltaRotX);
      const sin = Math.sin(deltaRotX);
      newPos[1] = Math.round((targetItem.position[1] + deltaPos[1] + (oy * cos - oz * sin)) * 10000) / 10000;
      newPos[2] = Math.round((targetItem.position[2] + deltaPos[2] + (oy * sin + oz * cos)) * 10000) / 10000;
    }
    if (Math.abs(deltaRotZ) > 1e-6) {
      const ox = newPos[0] - (targetItem.position[0] + deltaPos[0]);
      const oy = newPos[1] - (targetItem.position[1] + deltaPos[1]);
      const cos = Math.cos(deltaRotZ);
      const sin = Math.sin(deltaRotZ);
      newPos[0] = Math.round((targetItem.position[0] + deltaPos[0] + (ox * cos - oy * sin)) * 10000) / 10000;
      newPos[1] = Math.round((targetItem.position[1] + deltaPos[1] + (ox * sin + oy * cos)) * 10000) / 10000;
    }

    return {
      ...item,
      position: newPos,
      rotation: [
        Math.round((item.rotation[0] + deltaRotX) * 10000) / 10000,
        Math.round((item.rotation[1] + deltaRotY) * 10000) / 10000,
        Math.round((item.rotation[2] + deltaRotZ) * 10000) / 10000,
      ],
      scale: scale !== undefined ? scale : item.scale || [1, 1, 1],
    };
  });

  movedRackIds.forEach((rId) => {
    next = syncRackItemsInList(next, rId, projectName);
  });
  return next;
}

/**
 * Multiplica ou ajusta colunas da Prateleira G (1 a 4 colunas).
 */
export function computeDrawerColumnUpdate({ items, target, count, customGap, projectName }) {
  const targetCols = Math.min(4, Math.max(1, Math.round(Number(count) || 1)));
  const targetGroupId = target.groupId || target.props?.groupId;
  const targetParentId = target.parentFolderId || target.props?.parentFolderId;

  const now = Date.now();
  const masterGroupId =
    targetGroupId || `drawer_group_${now}_${Math.floor(Math.random() * 10000)}`;

  const existingParentFolderNames = new Set(
    items
      .map((it) =>
        (
          it.parentFolderName ||
          it.props?.parentFolderName ||
          it.folderName ||
          it.props?.folderName ||
          ""
        ).toUpperCase()
      )
      .filter(Boolean)
  );
  let shelfNum = 1;
  while (existingParentFolderNames.has(`PRATELEIRA G ${shelfNum}`)) shelfNum++;
  const parentFolderName =
    target.parentFolderName ||
    target.props?.parentFolderName ||
    `PRATELEIRA G ${shelfNum}`;
  const parentFolderId = targetParentId || `folder_drawer_${now}`;
  const defaultAddrCode = getDefaultAddressCode(projectName);

  const shelfDrawers = items.filter((it) => {
    if (it.type !== "drawer_g") return false;
    if (
      targetGroupId &&
      (it.groupId === targetGroupId || it.props?.groupId === targetGroupId)
    ) {
      return true;
    }
    if (
      targetParentId &&
      (it.parentFolderId === targetParentId ||
        it.props?.parentFolderId === targetParentId)
    ) {
      return true;
    }
    return it.id === target.id;
  });

  const rot = target.rotation || [0, 0, 0];
  const axisX = new THREE.Vector3(1, 0, 0).applyEuler(
    new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0)
  );

  const colBuckets = [];
  shelfDrawers.forEach((d) => {
    const p = d.position || [0, 0, 0];
    const proj = p[0] * axisX.x + p[1] * axisX.y + p[2] * axisX.z;
    let bucket = colBuckets.find((b) => Math.abs(b.proj - proj) < 0.15);
    if (!bucket) {
      bucket = { proj, items: [] };
      colBuckets.push(bucket);
    }
    bucket.items.push(d);
  });

  colBuckets.sort((a, b) => a.proj - b.proj);
  colBuckets.forEach((b) =>
    b.items.sort((a, c) => (a.props?.tierIndex ?? 0) - (c.props?.tierIndex ?? 0))
  );

  const currentCols = colBuckets.length;
  if (currentCols === 0 || targetCols === currentCols) return null;

  const resolveDrawerAddrName = (drawer) => {
    const raw = drawer.folderName || drawer.props?.folderName;
    if (!raw || /^(PRATELEIRA G|Trilho)\s+\d+/i.test(raw)) return defaultAddrCode;
    return raw;
  };

  if (targetCols < currentCols) {
    const removeIds = new Set();
    for (let c = targetCols; c < currentCols; c++) {
      colBuckets[c].items.forEach((d) => removeIds.add(d.id));
    }
    const keptColIds = new Set(
      colBuckets.slice(0, targetCols).flatMap((b) => b.items.map((bi) => bi.id))
    );

    const nextItems = items
      .filter((it) => !removeIds.has(it.id))
      .map((it) => {
        if (it.type === "drawer_g" && keptColIds.has(it.id)) {
          const childFolderId =
            it.folderId && !String(it.folderId).startsWith("folder_drawer_")
              ? it.folderId
              : `folder_addr_${it.id}`;
          const childFolderName = resolveDrawerAddrName(it);
          return {
            ...it,
            isMultiplied: true,
            groupId: masterGroupId,
            parentFolderId,
            parentFolderName,
            folderId: childFolderId,
            folderName: childFolderName,
            props: {
              ...it.props,
              isMultiplied: true,
              groupId: masterGroupId,
              parentFolderId,
              parentFolderName,
              folderId: childFolderId,
              folderName: childFolderName,
            },
          };
        }
        return it;
      });

    return {
      nextItems,
      removedIds: removeIds,
      fallbackId: colBuckets[0]?.items?.[0]?.id || null,
      mode: "shrink",
    };
  }

  const anchorCol = colBuckets[0].items;
  const colStep = getDrawerGColumnStep(customGap);
  const dir = axisX.clone().multiplyScalar(colStep);

  const newItems = [];
  for (let c = currentCols; c < targetCols; c++) {
    anchorCol.forEach((drawer, tierIdx) => {
      const newId = `drawer_g-${now}-c${c}-${tierIdx + 1}`;
      const newPos = [
        Math.round((drawer.position[0] + c * dir.x) * 10000) / 10000,
        drawer.position[1],
        Math.round((drawer.position[2] + c * dir.z) * 10000) / 10000,
      ];
      const childFolderId = `folder_addr_${newId}`;
      const childFolderName = resolveDrawerAddrName(drawer);

      newItems.push({
        id: newId,
        type: "drawer_g",
        isMultiplied: true,
        groupId: masterGroupId,
        parentFolderId,
        parentFolderName,
        folderId: childFolderId,
        folderName: childFolderName,
        name: DRAWER_G_STANDARD_NAME,
        position: newPos,
        rotation: [...(drawer.rotation || rot)],
        props: {
          ...deepCloneValue(drawer.props || {}),
          isMultiplied: true,
          groupId: masterGroupId,
          parentFolderId,
          parentFolderName,
          folderId: childFolderId,
          folderName: childFolderName,
          tierIndex: drawer.props?.tierIndex ?? tierIdx,
          colIndex: c,
        },
      });
    });
  }

  const existingShelfIds = new Set(shelfDrawers.map((sd) => sd.id));
  const updated = items.map((it) => {
    if (!existingShelfIds.has(it.id)) return it;
    const childFolderId =
      it.folderId && !String(it.folderId).startsWith("folder_drawer_")
        ? it.folderId
        : `folder_addr_${it.id}`;
    const childFolderName = resolveDrawerAddrName(it);
    return {
      ...it,
      isMultiplied: true,
      groupId: masterGroupId,
      parentFolderId,
      parentFolderName,
      folderId: childFolderId,
      folderName: childFolderName,
      props: {
        ...it.props,
        isMultiplied: true,
        groupId: masterGroupId,
        parentFolderId,
        parentFolderName,
        folderId: childFolderId,
        folderName: childFolderName,
      },
    };
  });

  return {
    nextItems: [...updated, ...newItems],
    mode: "expand",
  };
}

/**
 * Multiplica colunas de BoxModel lateralmente preservando fielmente trilho/varal/duplo.
 */
export function computeBoxRailMultiplication({
  items,
  target,
  count,
  customGap,
  projectName,
}) {
  if (count < 2) return null;

  if (target.props?.boxMode === "conjunto") {
    const curCols = Math.max(1, parseInt(target.props?.columnCount, 10) || 1);
    if (curCols > 1) return null;
    const defaultAddrCode = getDefaultAddressCode(projectName);
    const baseBoxAddrName =
      target.folderName && !/^(PRATELEIRA G|Trilho)\s+\d+/i.test(target.folderName)
        ? target.folderName
        : target.props?.folderName &&
            !/^(PRATELEIRA G|Trilho)\s+\d+/i.test(target.props.folderName)
          ? target.props.folderName
          : defaultAddrCode;
    const folderId =
      target.folderId && !String(target.folderId).startsWith("folder_box_")
        ? target.folderId
        : `folder_addr_${target.id}`;
    const boxCodeName = getBoxRailAddressCodeName({
      ...target.props,
      boxMode: "conjunto",
      columnCount: count,
      isMultiplied: true,
    });

    return items.map((it) => {
      if (it.id !== target.id) return it;
      const nextProps = {
        ...it.props,
        boxMode: "conjunto",
        columnCount: count,
        isMultiplied: true,
        connectedLeft: false,
        connectedRight: false,
        folderId,
        folderName: baseBoxAddrName,
      };
      delete nextProps.groupId;
      delete nextProps.parentFolderId;
      delete nextProps.parentFolderName;
      const updated = {
        ...it,
        isMultiplied: true,
        folderId,
        folderName: baseBoxAddrName,
        name: boxCodeName,
        props: nextProps,
      };
      delete updated.groupId;
      delete updated.parentFolderId;
      delete updated.parentFolderName;
      return updated;
    });
  }

  const targetGroupId = target.groupId || target.props?.groupId;
  if (target.isMultiplied || target.props?.isMultiplied) return null;
  if (targetGroupId) {
    const groupCount = items.filter(
      (it) =>
        it.type === "box" &&
        (it.groupId === targetGroupId || it.props?.groupId === targetGroupId)
    ).length;
    if (groupCount > 1) return null;
  }
  if (target.props?.connectedLeft || target.props?.connectedRight) return null;

  const gapX = customGap !== undefined ? Number(customGap) : GAP_Y;
  const colStep = CAIXA_LARGURA + gapX;
  const rot = target.rotation || [0, 0, 0];
  const dir = new THREE.Vector3(colStep, 0, 0).applyEuler(
    new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0)
  );

  const now = Date.now();
  const hasRail = Boolean(target.props?.rail || target.props?.trilho);
  const hasVaral = Boolean(hasRail && target.props?.varal);
  const hasDoubleRail = Boolean(target.props?.doubleRail || target.props?.trilhoDuplo);
  const uniqueGroupId = `box_group_${now}_${Math.floor(Math.random() * 10000)}`;

  const existingFolderNames = new Set(
    items
      .map(
        (it) =>
          it.parentFolderName ||
          it.props?.parentFolderName ||
          it.folderName ||
          it.props?.folderName
      )
      .filter(Boolean)
  );
  let railNum = 1;
  while (existingFolderNames.has(`Trilho ${railNum}`)) railNum++;
  const parentFolderName = `Trilho ${railNum}`;
  const parentFolderId = `folder_box_${now}`;
  const defaultAddrCode = getDefaultAddressCode(projectName);

  const baseBoxAddrName =
    target.folderName && !/^(PRATELEIRA G|Trilho)\s+\d+/i.test(target.folderName)
      ? target.folderName
      : target.props?.folderName &&
          !/^(PRATELEIRA G|Trilho)\s+\d+/i.test(target.props.folderName)
        ? target.props.folderName
        : defaultAddrCode;
  const origBoxFolderId =
    target.folderId && !String(target.folderId).startsWith("folder_box_")
      ? target.folderId
      : `folder_addr_${target.id}`;
  const boxCodeName = getBoxRailAddressCodeName(target.props);

  const updatedOriginal = {
    ...target,
    isMultiplied: true,
    groupId: uniqueGroupId,
    parentFolderId,
    parentFolderName,
    folderId: origBoxFolderId,
    folderName: baseBoxAddrName,
    name: boxCodeName,
    props: {
      ...target.props,
      isMultiplied: true,
      groupId: uniqueGroupId,
      parentFolderId,
      parentFolderName,
      folderId: origBoxFolderId,
      folderName: baseBoxAddrName,
      rail: hasRail,
      trilho: hasRail,
      varal: hasVaral,
      doubleRail: hasDoubleRail,
      trilhoDuplo: hasDoubleRail,
      connectedLeft: false,
      connectedRight: count > 1,
    },
  };

  const newItems = [];
  for (let i = 1; i < count; i++) {
    const colPos = [
      Math.round((target.position[0] + i * dir.x) * 10000) / 10000,
      target.position[1],
      Math.round((target.position[2] + i * dir.z) * 10000) / 10000,
    ];
    const isLast = i === count - 1;
    const colId = `box-${now}-${i}`;
    const childFolderId = `folder_addr_${colId}`;

    newItems.push({
      id: colId,
      type: "box",
      isMultiplied: true,
      groupId: uniqueGroupId,
      parentFolderId,
      parentFolderName,
      folderId: childFolderId,
      folderName: baseBoxAddrName,
      name: boxCodeName,
      position: colPos,
      rotation: [...rot],
      props: {
        ...deepCloneValue(target.props || {}),
        isMultiplied: true,
        groupId: uniqueGroupId,
        parentFolderId,
        parentFolderName,
        folderId: childFolderId,
        folderName: baseBoxAddrName,
        colorSeed: Math.random(),
        rail: hasRail,
        trilho: hasRail,
        varal: hasVaral,
        doubleRail: hasDoubleRail,
        trilhoDuplo: hasDoubleRail,
        connectedLeft: true,
        connectedRight: !isLast,
      },
    });
  }

  return [
    ...items.map((it) => (it.id === target.id ? updatedOriginal : it)),
    ...newItems,
  ];
}

/**
 * Une múltiplos modelos redimensionáveis em um único item "joined" (Ctrl+J).
 */
export function computeJoinedItem(itemsToJoin) {
  if (!itemsToJoin || itemsToJoin.length < 2) return null;
  if (itemsToJoin.some((it) => !isModelResizable(it))) return null;

  const worldParts = [];
  itemsToJoin.forEach((item) => {
    if (item.type === "joined" && Array.isArray(item.props?.parts)) {
      const parentMat = new THREE.Matrix4().compose(
        new THREE.Vector3(...item.position),
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler(...(item.rotation || [0, 0, 0]))
        ),
        new THREE.Vector3(...(item.scale || [1, 1, 1]))
      );

      item.props.parts.forEach((p) => {
        const partMat = new THREE.Matrix4().compose(
          new THREE.Vector3(...(p.position || [0, 0, 0])),
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(...(p.rotation || [0, 0, 0]))
          ),
          new THREE.Vector3(...(p.scale || [1, 1, 1]))
        );
        const combinedMat = new THREE.Matrix4().multiplyMatrices(parentMat, partMat);
        const wPos = new THREE.Vector3();
        const wQuat = new THREE.Quaternion();
        const wScl = new THREE.Vector3();
        combinedMat.decompose(wPos, wQuat, wScl);
        const wEul = new THREE.Euler().setFromQuaternion(wQuat);

        worldParts.push({
          id: p.id || `part_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          type: p.type,
          worldPos: [wPos.x, wPos.y, wPos.z],
          worldRot: [wEul.x, wEul.y, wEul.z],
          worldScale: [wScl.x, wScl.y, wScl.z],
          props: deepCloneValue(p.props || {}),
        });
      });
    } else {
      worldParts.push({
        id: item.id,
        type: item.type,
        worldPos: [...item.position],
        worldRot: [...(item.rotation || [0, 0, 0])],
        worldScale: [...(item.scale || [1, 1, 1])],
        props: deepCloneValue(item.props || {}),
      });
    }
  });

  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  worldParts.forEach((wp) => {
    sumX += wp.worldPos[0];
    sumY += wp.worldPos[1];
    sumZ += wp.worldPos[2];
  });
  const count = worldParts.length;
  const centerX = Math.round((sumX / count) * 1000) / 1000;
  const centerY = Math.round((sumY / count) * 1000) / 1000;
  const centerZ = Math.round((sumZ / count) * 1000) / 1000;

  const relativeParts = worldParts.map((wp) => ({
    id: wp.id,
    type: wp.type,
    position: [
      Math.round((wp.worldPos[0] - centerX) * 1000) / 1000,
      Math.round((wp.worldPos[1] - centerY) * 1000) / 1000,
      Math.round((wp.worldPos[2] - centerZ) * 1000) / 1000,
    ],
    rotation: wp.worldRot,
    scale: wp.worldScale,
    props: wp.props,
  }));

  const timestamp = Date.now();
  return {
    id: `joined_${timestamp}`,
    type: "joined",
    name: `União (${itemsToJoin.map((it) => it.name || it.type).join(" + ")})`,
    position: [centerX, centerY, centerZ],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    props: { parts: relativeParts },
  };
}

/**
 * Separa um modelo "joined" de volta às suas peças individuais no espaço global.
 */
export function computeSeparatedItems(target) {
  if (!target || target.type !== "joined" || !Array.isArray(target.props?.parts)) {
    return null;
  }

  const parentMat = new THREE.Matrix4().compose(
    new THREE.Vector3(...target.position),
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(...(target.rotation || [0, 0, 0]))
    ),
    new THREE.Vector3(...(target.scale || [1, 1, 1]))
  );

  const labelByType = {
    wall: "Parede",
    bar: "Barra",
    cube: "Cubo",
    table: "Mesa",
    floor: "Piso",
    electric_forklift: "Electric Forklift",
    forklift: "Electric Forklift",
    counterbalance_forklift: "Empilhadeira Contrabalançada",
    girafa_azul: "Girafa Azul",
    electric_charger: "Carregador Elétrico",
  };

  const timestamp = Date.now();
  return target.props.parts.map((p, idx) => {
    const partMat = new THREE.Matrix4().compose(
      new THREE.Vector3(...(p.position || [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(...(p.rotation || [0, 0, 0]))
      ),
      new THREE.Vector3(...(p.scale || [1, 1, 1]))
    );
    const combinedMat = new THREE.Matrix4().multiplyMatrices(parentMat, partMat);
    const wPos = new THREE.Vector3();
    const wQuat = new THREE.Quaternion();
    const wScl = new THREE.Vector3();
    combinedMat.decompose(wPos, wQuat, wScl);
    const wEul = new THREE.Euler().setFromQuaternion(wQuat);

    return {
      id: `${p.type}-${timestamp}-${idx}`,
      type: p.type,
      name: `${labelByType[p.type] || "Modelo"} ${idx + 1}`,
      position: [
        Math.round(wPos.x * 1000) / 1000,
        Math.round(wPos.y * 1000) / 1000,
        Math.round(wPos.z * 1000) / 1000,
      ],
      rotation: [
        Math.round(wEul.x * 10000) / 10000,
        Math.round(wEul.y * 10000) / 10000,
        Math.round(wEul.z * 10000) / 10000,
      ],
      scale: [
        Math.round(wScl.x * 1000) / 1000,
        Math.round(wScl.y * 1000) / 1000,
        Math.round(wScl.z * 1000) / 1000,
      ],
      props: deepCloneValue(p.props || {}),
    };
  });
}

/**
 * Converte um grupo de colunas de caixa plástica em 1 único objeto (modo Conjunto),
 * preservando o ID do item selecionado e posicionando na primeira coluna.
 */
export function convertBoxGroupToConjunto(items, target, projectName = "33") {
  if (!Array.isArray(items) || !target || target.type !== "box") return items;

  const targetGroupId = target.groupId || target.props?.groupId;
  const targetParentId = target.parentFolderId || target.props?.parentFolderId;

  const groupBoxes =
    targetGroupId || targetParentId
      ? items.filter(
          (it) =>
            it.type === "box" &&
            ((targetGroupId &&
              (it.groupId === targetGroupId || it.props?.groupId === targetGroupId)) ||
              (targetParentId &&
                (it.parentFolderId === targetParentId ||
                  it.props?.parentFolderId === targetParentId)))
        )
      : [target];

  const sorted = sortBoxesAlongLocalX(groupBoxes);
  const anchor = sorted[0] || target;
  const columnCount = Math.max(
    sorted.length,
    parseInt(target.props?.columnCount, 10) || 1
  );
  const idsToRemove = new Set(groupBoxes.map((b) => b.id).filter((bid) => bid !== target.id));

  const defaultAddrCode = getDefaultAddressCode(projectName);
  const rawAddr = anchor.folderName || anchor.props?.folderName || target.folderName || target.props?.folderName;
  const cleanAddr =
    rawAddr && !/^(PRATELEIRA G|Trilho)\s+\d+/i.test(rawAddr) ? rawAddr : defaultAddrCode;
  const folderId =
    target.folderId && !String(target.folderId).startsWith("folder_box_")
      ? target.folderId
      : `folder_addr_${target.id}`;

  return items
    .filter((it) => !idsToRemove.has(it.id))
    .map((it) => {
      if (it.id !== target.id) return it;
      const nextProps = {
        ...it.props,
        boxMode: "conjunto",
        columnCount,
        isMultiplied: columnCount > 1,
        connectedLeft: false,
        connectedRight: false,
        folderId,
        folderName: cleanAddr,
      };
      delete nextProps.groupId;
      delete nextProps.parentFolderId;
      delete nextProps.parentFolderName;

      const updated = {
        ...it,
        isMultiplied: columnCount > 1,
        position: [...(anchor.position || it.position)],
        rotation: [...(anchor.rotation || it.rotation)],
        folderId,
        folderName: cleanAddr,
        name: getBoxRailAddressCodeName(nextProps),
        props: nextProps,
      };
      delete updated.groupId;
      delete updated.parentFolderId;
      delete updated.parentFolderName;
      return updated;
    });
}

/**
 * Expande um objeto em modo Conjunto de volta para colunas individuais (modo Avulso).
 */
export function convertBoxConjuntoToAvulso(items, target, projectName = "33") {
  if (!Array.isArray(items) || !target || target.type !== "box") return items;

  const colCount = Math.max(1, parseInt(target.props?.columnCount, 10) || 1);
  const resetTarget = {
    ...target,
    isMultiplied: false,
    props: {
      ...target.props,
      boxMode: "avulso",
      columnCount: 1,
      isMultiplied: false,
      connectedLeft: false,
      connectedRight: false,
    },
  };

  if (colCount < 2) {
    return items.map((it) => (it.id === target.id ? resetTarget : it));
  }

  const baseList = items.map((it) => (it.id === target.id ? resetTarget : it));
  return (
    computeBoxRailMultiplication({
      items: baseList,
      target: resetTarget,
      count: colCount,
      projectName,
    }) || baseList
  );
}