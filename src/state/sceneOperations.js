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
  computeRackLayout,
  getRackSlotLocalX,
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

  return sanitizeBoxGroups(normalized);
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
        existingSlotMap.set(`${m}-${lvl}-${s}`, it);
      }
      continue;
    }
    baseList.push(it);
  }

  const validSlotPallets = Array.from(existingSlotMap.values());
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

  for (let m = 0; m < quantity; m += 1) {
    for (let lvl = 0; lvl < levels; lvl += 1) {
      const levelInfo = layout.levelsData[lvl];
      const ly = levelInfo ? levelInfo.surfaceY : 0;

      for (let s = 0; s < palletsPerLevel; s += 1) {
        const key = `${m}-${lvl}-${s}`;
        const lx = getRackSlotLocalX(layout, m, s);
        const worldPos = rackLocalToWorld(
          rack.position || [0, 0, 0],
          rackRotation,
          lx,
          ly,
          0
        );

        const existing = existingSlotMap.get(key);
        if (existing) {
          syncedPallets.push({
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
          });
        } else {
          const palletId = `pallet-${rack.id}-m${m}-l${lvl}-s${s}-${now}`;
          const folderId = `folder_addr_${palletId}`;
          const initialPalletProps = {
            boxCount: 0,
            boxType: "plastica",
            boxColor: DEFAULT_BOX_COLOR,
            addressType: "D",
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
          syncedPallets.push({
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
            hidden: Boolean(rack.hidden),
            props: initialPalletProps,
          });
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

/**
 * Separa clusters desconectados de caixas plásticas para isolar multiplicações.
 */
export function sanitizeBoxGroups(itemList) {
  if (!Array.isArray(itemList) || itemList.length === 0) return itemList;

  const boxes = itemList.filter((it) => it.type === "box");
  if (boxes.length <= 1) return itemList;

  const groupMap = {};
  boxes.forEach((b) => {
    const gid = b.groupId || b.props?.groupId;
    if (gid) {
      if (!groupMap[gid]) groupMap[gid] = [];
      groupMap[gid].push(b);
    }
  });

  const clusterBoxes = (boxList) => {
    const visited = new Set();
    const clusters = [];
    boxList.forEach((b) => {
      if (visited.has(b.id)) return;
      const cluster = [];
      const queue = [b];
      visited.add(b.id);
      while (queue.length > 0) {
        const curr = queue.shift();
        cluster.push(curr);
        boxList.forEach((neighbor) => {
          if (!visited.has(neighbor.id)) {
            const dx = (curr.position?.[0] ?? 0) - (neighbor.position?.[0] ?? 0);
            const dy = (curr.position?.[1] ?? 0) - (neighbor.position?.[1] ?? 0);
            const dz = (curr.position?.[2] ?? 0) - (neighbor.position?.[2] ?? 0);
            if (Math.hypot(dx, dy, dz) <= 0.65) {
              visited.add(neighbor.id);
              queue.push(neighbor);
            }
          }
        });
      }
      clusters.push(cluster);
    });
    return clusters;
  };

  Object.entries(groupMap).forEach(([gid, groupBoxes]) => {
    const clusters = clusterBoxes(groupBoxes);
    if (clusters.length > 1) {
      clusters.forEach((cluster, idx) => {
        if (idx > 0) {
          const splitGid = `${gid}_split_${idx}_${Date.now()}`;
          cluster.forEach((b) => {
            b.groupId = splitGid;
            if (!b.props) b.props = {};
            b.props.groupId = splitGid;
          });
        }
      });
    }

    clusters.forEach((cluster) => {
      if (cluster.length > 1) {
        const sorted = [...cluster].sort((a, b) => {
          const numA = parseInt(a.name?.match(/\s+(\d+)$/)?.[1] || "0", 10);
          const numB = parseInt(b.name?.match(/\s+(\d+)$/)?.[1] || "0", 10);
          if (numA && numB) return numA - numB;
          const dx = (a.position?.[0] ?? 0) - (b.position?.[0] ?? 0);
          if (Math.abs(dx) > 0.001) return dx;
          return (a.position?.[2] ?? 0) - (b.position?.[2] ?? 0);
        });

        sorted.forEach((b, idx) => {
          if (!b.props) b.props = {};
          b.props.connectedLeft = idx > 0;
          b.props.connectedRight = idx < sorted.length - 1;
        });
      }
    });
  });

  return itemList;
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
      /^PALLET_MAD_CXBR(_DIN)?$/i.test(String(it.name || "").trim())
    ) {
      nextName = resolvePalletName(it.props);
    } else if (
      it.type === "box" &&
      /^Caixas?\s+(brancas?|pl[aá]sticas?)(\s+\d+)?$/i.test(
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

  return changed ? next : prev;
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
