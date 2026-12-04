import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import * as THREE from "three";
import { isModelResizable } from "../models/modelTypes";
import { getDrawerGColumnStep } from "../models/DrawerGModel";
import {
  computeRackLayout,
  getRackSlotLocalX,
  rackLocalToWorld,
} from "../models/RackModel";
import {
  CAIXA_LARGURA,
  GAP_Y,
  DEFAULT_BOX_COLOR,
  DRAWER_G_STANDARD_NAME,
  CAIXA_GANCHO_PER_LAYER,
  MAX_CAIXA_GANCHO_BOXES,
  getPalletAddressCodeName,
  getBoxRailAddressCodeName,
  isGeneratedObjectCode,
} from "../models/boxConfig";

const resolvePalletName = (props = {}) =>
  getPalletAddressCodeName(props, {
    caixaGanchoMax: MAX_CAIXA_GANCHO_BOXES,
    caixaGanchoPerLayer: CAIXA_GANCHO_PER_LAYER,
  });

const STORAGE_KEY = "sector_studio_scene_data_v3";
const CLIPBOARD_KEY = "sector_studio_clipboard_v1";

export function getProjectAddressPrefix(projectName) {
  const clean = String(projectName || "")
    .replace(/\.glb$/i, "")
    .trim();
  return clean || "01";
}

export function getDefaultAddressCode(projectName) {
  return `${getProjectAddressPrefix(projectName)}A01N1`;
}

export function isAddressItemType(type) {
  return type === "box" || type === "drawer_g" || type === "pallet";
}

export function isItemMovementLocked(item) {
  return Boolean(
    item?.isRackPallet || item?.props?.isRackPallet || item?.props?.rackId || item?.rackId
  );
}

/**
 * Sincroniza um Porta-Paletes com seus pallets de madeira gerados automaticamente:
 * - Cria os N * niveis * vagas pallets faltantes (mantendo caixas dos slots existentes)
 * - Remove excessos se niveis/quantidade/vagas diminuirem
 * - Recalcula todas as posicoes (inclusive acompanhando o aumento/reducao de camadas nos niveis abaixo)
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

export function normalizeAddressFolderName(currentName, nextPrefix, prevPrefix = null) {
  const trimmed = String(currentName || "").trim();
  if (!trimmed) return `${nextPrefix}A01N1`;
  if (trimmed.startsWith(nextPrefix)) return trimmed;
  if (prevPrefix && trimmed.startsWith(prevPrefix)) {
    return `${nextPrefix}${trimmed.slice(prevPrefix.length)}`;
  }
  if (trimmed === "01A01N1" || (/^01[A-Za-z]/.test(trimmed) && nextPrefix !== "01")) {
    return `${nextPrefix}${trimmed.slice(2)}`;
  }
  return `${nextPrefix}${trimmed}`;
}

// Altura padrao de geracao dos objetos (eixo Z vertical no Blender / Y no Three.js) acima do grid
export const DEFAULT_SPAWN_Z = 0.145;

// Cenário padrão: Apenas o Piso
export const WAREHOUSE_TEMPLATE = [
  {
    id: "floor-main",
    type: "floor",
    name: "Piso",
    position: [0, DEFAULT_SPAWN_Z, 0],
    rotation: [0, 0, 0],
    props: { width: 16, depth: 14, thickness: 0.08, showDemarcation: true, color: "#b0b4b8", paintedCells: {} },
  },
];

// Separa clusters desconectados de caixas plasticas para garantir que cada multiplicação seja 100% isolada
function sanitizeBoxGroups(itemList) {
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
            const dist = Math.hypot(dx, dy, dz);
            // Caixas multiplicadas ficam lado a lado a ~0.30m. Se > 0.65m, são de linhas/multiplicações diferentes
            if (dist <= 0.65) {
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

  // Se caixas fisicamente distantes compartilham o mesmo groupId, divide em grupos independentes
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

    // Garante que cada cluster de caixas multiplicadas tenha conexões laterais perfeitas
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

export function useSectorState(projectName = "33") {
  const [items, setItems] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            // Garante que haja estritamente no máximo 1 piso principal ativo na cena
            let hasMainFloor = false;
            const initialList = parsed.map((item) => {
              if (item?.type === "floor") {
                const isMain = Boolean(item.isMainFloor || item.props?.isMain || item.props?.isMainFloor);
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

            // Sanitiza e isola qualquer multiplicação desconectada
            return sanitizeBoxGroups(initialList);
          }
        }
      } catch (err) {
        console.warn("Erro ao ler cenário do localStorage:", err);
      }
    }
    return WAREHOUSE_TEMPLATE;
  });

  const [selectedIds, setSelectedIds] = useState([]);
  const selectedId = selectedIds[selectedIds.length - 1] || null;
  const [transformMode, setTransformMode] = useState("translate"); // 'translate' | 'rotate'
  const [snapToGrid, setSnapToGrid] = useState(true);

  // Undo / Redo History Stacks
  const pastRef = useRef([]);
  const futureRef = useRef([]);
  const lastStateRef = useRef(null);

  // Autocura imediata para separar grupos desconectados caso já existam no estado
  useEffect(() => {
    setItems((prev) => sanitizeBoxGroups([...prev]));
  }, []);

  // Copy / Paste Clipboard
  const clipboardRef = useRef(null);

  // Selection handler supporting single and multi-selection (Shift/Ctrl + Click)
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

  // Helper to push snapshot before state mutation (usa structuredClone para evitar JSON.stringify/parse síncrono em cenas grandes)
  const pushHistory = useCallback((currentItems) => {
    if (!currentItems || currentItems.length === 0) return;
    if (lastStateRef.current === currentItems) return;
    lastStateRef.current = currentItems;

    const snapshot =
      typeof structuredClone === "function"
        ? structuredClone(currentItems)
        : JSON.parse(JSON.stringify(currentItems));
    pastRef.current.push(snapshot);
    if (pastRef.current.length > 25) {
      pastRef.current.shift();
    }
    futureRef.current = [];
  }, []);

  // Initialize clipboard from localStorage on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const savedClip = localStorage.getItem(CLIPBOARD_KEY);
        if (savedClip) {
          clipboardRef.current = JSON.parse(savedClip);
        }
      } catch (e) {
        // ignore
      }
    }
  }, []);

  const latestItemsRef = useRef(items);
  latestItemsRef.current = items;

  const persistSceneToStorage = useCallback((list) => {
    if (typeof window === "undefined") return;
    try {
      const sanitizedItems = list.map((item) =>
        item?.props?.markingMode
          ? { ...item, props: { ...item.props, markingMode: false } }
          : item
      );
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizedItems));
    } catch (err) {
      console.warn("Erro ao persistir cenário no localStorage:", err);
    }
  }, []);

  // Auto-save debounced (evita bloquear a thread principal durante movimentos/alterações rápidas)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const timer = setTimeout(() => {
      persistSceneToStorage(items);
    }, 450);
    return () => clearTimeout(timer);
  }, [items, persistSceneToStorage]);

  // Garante gravação imediata antes de fechar/atualizar a aba
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleFlush = () => persistSceneToStorage(latestItemsRef.current);
    window.addEventListener("beforeunload", handleFlush);
    return () => window.removeEventListener("beforeunload", handleFlush);
  }, [persistSceneToStorage]);

  const prevPrefixRef = useRef(getProjectAddressPrefix(projectName));

  // Mantém o código das pastas de endereço sempre iniciado com o nome atual do arquivo .glb
  // e preserva/migra pastas pai de multiplicação ('Prateleira G N', 'Trilho N') separadas das pastas filhas de endereço
  useEffect(() => {
    const prevPrefix = prevPrefixRef.current;
    const nextPrefix = getProjectAddressPrefix(projectName);
    prevPrefixRef.current = nextPrefix;
    const defaultAddrCode = `${nextPrefix}A01N1`;

    setItems((prev) => {
      let changed = false;
      const next = prev.map((it) => {
        if (!it || !isAddressItemType(it.type)) {
          return it;
        }

        const curFolderId = it.folderId || it.props?.folderId || "";
        const curName = it.folderName || it.props?.folderName || "";
        const curParentId = it.parentFolderId || it.props?.parentFolderId || null;
        const curParentName = it.parentFolderName || it.props?.parentFolderName || null;

        // Migração automática caso uma versão anterior tenha sobrescrito folderName com "Prateleira G N" / "Trilho N"
        const isLegacyMultipliedFolder =
          !curParentId &&
          /^(Prateleira G|Trilho)\s+\d+/i.test(curName);

        const nextParentId = isLegacyMultipliedFolder
          ? curFolderId || `folder_parent_${it.groupId || it.id}`
          : curParentId;
        const nextParentName = isLegacyMultipliedFolder ? curName : curParentName;
        const nextFolderId = isLegacyMultipliedFolder
          ? `folder_addr_${it.id}`
          : curFolderId || `folder_addr_${it.id}`;

        const rawAddressName = isLegacyMultipliedFolder ? defaultAddrCode : curName;
        const aligned = normalizeAddressFolderName(
          rawAddressName,
          nextPrefix,
          prevPrefix
        );

        let nextName = it.name;
        if (it.type === "pallet" && /^PALLET_MAD_CXBR(_DIN)?$/i.test(String(it.name || "").trim())) {
          nextName = resolvePalletName(it.props);
        } else if (
          it.type === "box" &&
          /^Caixas?\s+(brancas?|pl[aá]sticas?)(\s+\d+)?$/i.test(String(it.name || "").trim())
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
    });
  }, [projectName]);

  // Add new item to center of scene or on top of the main floor
  const addItem = useCallback(
    (type) => {
      pushHistory(items);
      const timestamp = Date.now();

      // Encontra o piso definido como principal (se houver)
      const mainFloor = items.find(
        (it) =>
          it.type === "floor" &&
          !it.hidden &&
          Boolean(it.isMainFloor || it.props?.isMain || it.props?.isMainFloor)
      );

      // Topo milimétrico do piso: a geometria de FloorModel ancora a superfície do piso em Y = 0 local
      // (com espessura de 0.08m projetada para baixo em -fixedThickness/2).
      // Portanto, a face superior do piso coincide exatamente com mainFloor.position[1].
      const floorTopY = mainFloor ? (mainFloor.position?.[1] ?? DEFAULT_SPAWN_Z) : DEFAULT_SPAWN_Z;
      const spawnPos = mainFloor
        ? [
          Math.round((mainFloor.position?.[0] || 0) * 10000) / 10000,
          Math.round(floorTopY * 10000) / 10000,
          Math.round((mainFloor.position?.[2] || 0) * 10000) / 10000,
        ]
        : [0, DEFAULT_SPAWN_Z, 0];

      const isAddressType = isAddressItemType(type);
      const defaultAddrCode = getDefaultAddressCode(projectName);
      const folderId = isAddressType ? `folder_addr_${type}-${timestamp}` : undefined;
      const folderName = isAddressType ? defaultAddrCode : undefined;

      let newItem = {
        id: `${type}-${timestamp}`,
        type,
        name: `${type.toUpperCase()} #${Math.floor(Math.random() * 900 + 100)}`,
        folderId,
        folderName,
        position: type === "floor" ? [0, DEFAULT_SPAWN_Z, 0] : [...spawnPos],
        rotation: [0, 0, 0],
        props: isAddressType ? { folderId, folderName } : {},
      };

      switch (type) {
        case "rack": {
          const rackCount = items.filter((it) => it.type === "rack").length + 1;
          newItem.name = `Porta-Paletes ${rackCount}`;
          newItem.position = [...spawnPos];
          newItem.props = {
            levels: 3,
            quantity: 1,
            palletsPerLevel: 2,
            depth: 1.15,
            forkClearance: 0.16,
          };
          setItems((prev) =>
            syncRackItemsInList([...prev, newItem], newItem.id, projectName)
          );
          setSelectedIds([newItem.id]);
          setTransformMode("translate");
          return;
        }
        case "pallet": {
          const initialPalletProps = {
            boxCount: 0,
            boxType: "plastica",
            boxColor: DEFAULT_BOX_COLOR,
            addressType: "D",
          };
          newItem.name = resolvePalletName(initialPalletProps);
          newItem.position = [...spawnPos];
          newItem.props = { ...newItem.props, ...initialPalletProps };
          break;
        }
        case "cargo_red":
          newItem.name = "Carga Vermelha";
          newItem.position = [...spawnPos];
          newItem.props = { layers: 3 };
          break;
        case "cargo_gray":
          newItem.name = "Carga Cinza";
          newItem.position = [...spawnPos];
          newItem.props = { layers: 4 };
          break;
        case "floor":
          newItem.name = "Piso";
          newItem.position = [0, DEFAULT_SPAWN_Z, 0];
          newItem.props = { width: 10, depth: 10, thickness: 0.1, showDemarcation: true, color: "#b0b4b8", paintedCells: {} };
          break;
        case "forklift":
          newItem.name = "Empilhadeira";
          newItem.position = [...spawnPos];
          newItem.props = {};
          break;
        case "column":
          newItem.name = "Coluna Estrutural";
          newItem.position = [...spawnPos];
          newItem.props = { height: 4.5, size: 0.5 };
          break;
        case "box": {
          const initialBoxProps = {
            columns: 1,
            maxHeight: 6,
            addressType: "F",
            rail: false,
            trilho: false,
            varal: false,
            doubleRail: false,
            trilhoDuplo: false,
            colorSeed: Math.random(),
            boxColor: "#E0E0E0",
            selectedColors: ["#E0E0E0"],
            boxColors: ["#E0E0E0", "#E0E0E0", "#E0E0E0", "#E0E0E0", "#E0E0E0", "#E0E0E0"],
          };
          newItem.name = getBoxRailAddressCodeName(initialBoxProps);
          newItem.position = [...spawnPos];
          newItem.props = { ...newItem.props, ...initialBoxProps };
          break;
        }
        case "wall":
          newItem.name = `Parede ${items.filter((it) => it.type === "wall").length + 1}`;
          newItem.position = [...spawnPos];
          newItem.props = {
            width: 0.2,
            height: 2.8,
            depth: 4.0,
            color: "#d1d5db",
          };
          break;
        case "bar":
          newItem.name = `Barra ${items.filter((it) => it.type === "bar").length + 1}`;
          newItem.position = [...spawnPos];
          newItem.props = {
            width: 0.05,
            height: 0.05,
            depth: 2.0,
            color: "#383d42",
          };
          break;
        case "cube":
          newItem.name = `Cubo ${items.filter((it) => it.type === "cube").length + 1}`;
          newItem.position = [...spawnPos];
          newItem.props = {
            width: 1.0,
            height: 1.0,
            depth: 1.0,
            color: "#3b82f6",
          };
          break;
        case "table":
          newItem.name = `Mesa ${items.filter((it) => it.type === "table").length + 1}`;
          newItem.position = [...spawnPos];
          newItem.props = {
            width: 1.4,
            height: 0.75,
            depth: 0.75,
            topThickness: 0.03,
            color: "#ffffff",
            legColor: "#FF6600",
            showComputer: false,
            showChair: false,
          };
          break;
        case "drawer_g": {
          pushHistory(items);
          const timestamp = Date.now();
          const groupId = `drawer_group_${timestamp}`;
          const parentFolderId = `folder_drawer_${timestamp}`;
          const existingParentNames = new Set(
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
          while (existingParentNames.has(`PRATELEIRA G ${shelfNum}`)) {
            shelfNum++;
          }
          const parentFolderName = `PRATELEIRA G ${shelfNum}`;

          const defaultCols = 4; // Sempre gera por padrão já com 4 colunas (1.80 m)
          const PASSO_COLUNA = getDrawerGColumnStep();
          const defaultAddrCode = getDefaultAddressCode(projectName);
          const newGroupItems = [];
          const newGroupIds = [];

          for (let c = 0; c < defaultCols; c++) {
            const colPos = [
              Math.round((spawnPos[0] + c * PASSO_COLUNA) * 10000) / 10000,
              spawnPos[1],
              spawnPos[2],
            ];
            for (let i = 0; i < 5; i++) {
              const itemId = `drawer_g-${timestamp}-c${c}-${i + 1}`;
              const fId = `folder_addr_${itemId}`;
              newGroupIds.push(itemId);
              newGroupItems.push({
                id: itemId,
                type: "drawer_g",
                isMultiplied: true,
                groupId,
                parentFolderId,
                parentFolderName,
                folderId: fId,
                folderName: defaultAddrCode,
                name: DRAWER_G_STANDARD_NAME,
                position: colPos,
                rotation: [0, 0, 0],
                props: {
                  tierIndex: i,
                  colIndex: c,
                  isMultiplied: true,
                  groupId,
                  parentFolderId,
                  parentFolderName,
                  folderId: fId,
                  folderName: defaultAddrCode,
                  color: "#26272B",
                  cageColor: "#ff6600",
                  plateColor: "#DBDBDB",
                },
              });
            }
          }

          setItems((prev) => [...prev, ...newGroupItems]);
          setSelectedIds([newGroupIds[0]]);
          setTransformMode("translate");
          return;
        }
        default:
          break;
      }

      setItems((prev) => [...prev, newItem]);
      setSelectedIds([newItem.id]);
      setTransformMode("translate");
    },
    [items, pushHistory, projectName]
  );

  // Update single item transforms (syncs entire group when item has groupId, and syncs rack pallets when moving a rack)
  const updateTransform = useCallback(
    (id, { position, rotation, scale }) => {
      const targetItem = items.find((it) => it.id === id);
      if (!targetItem || isItemMovementLocked(targetItem)) return;
      pushHistory(items);
      const groupId = targetItem?.groupId || targetItem?.props?.groupId;

      if (groupId && targetItem) {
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

        setItems((prev) => {
          const movedRackIds = [];
          let next = prev.map((item) => {
            if (isItemMovementLocked(item)) return item;
            if ((item.groupId || item.props?.groupId) === groupId) {
              if (item.type === "rack") movedRackIds.push(item.id);
              if (item.id === id) {
                return {
                  ...item,
                  position: position || item.position,
                  rotation: rotation || item.rotation,
                  scale: scale !== undefined ? scale : (item.scale || [1, 1, 1]),
                };
              }

              let newPos = [
                Math.round((item.position[0] + deltaPos[0]) * 10000) / 10000,
                Math.round((item.position[1] + deltaPos[1]) * 10000) / 10000,
                Math.round((item.position[2] + deltaPos[2]) * 10000) / 10000,
              ];
              if (Math.abs(deltaRotY) > 1e-6) {
                const ox = item.position[0] - targetItem.position[0];
                const oz = item.position[2] - targetItem.position[2];
                const cos = Math.cos(deltaRotY);
                const sin = Math.sin(deltaRotY);
                const rx = ox * cos - oz * sin;
                const rz = ox * sin + oz * cos;
                newPos[0] = Math.round((targetItem.position[0] + deltaPos[0] + rx) * 10000) / 10000;
                newPos[2] = Math.round((targetItem.position[2] + deltaPos[2] + rz) * 10000) / 10000;
              }
              if (Math.abs(deltaRotX) > 1e-6) {
                const oy = newPos[1] - (targetItem.position[1] + deltaPos[1]);
                const oz = newPos[2] - (targetItem.position[2] + deltaPos[2]);
                const cos = Math.cos(deltaRotX);
                const sin = Math.sin(deltaRotX);
                const ry = oy * cos - oz * sin;
                const rz = oy * sin + oz * cos;
                newPos[1] = Math.round((targetItem.position[1] + deltaPos[1] + ry) * 10000) / 10000;
                newPos[2] = Math.round((targetItem.position[2] + deltaPos[2] + rz) * 10000) / 10000;
              }
              if (Math.abs(deltaRotZ) > 1e-6) {
                const ox = newPos[0] - (targetItem.position[0] + deltaPos[0]);
                const oy = newPos[1] - (targetItem.position[1] + deltaPos[1]);
                const cos = Math.cos(deltaRotZ);
                const sin = Math.sin(deltaRotZ);
                const rx = ox * cos - oy * sin;
                const ry = ox * sin + oy * cos;
                newPos[0] = Math.round((targetItem.position[0] + deltaPos[0] + rx) * 10000) / 10000;
                newPos[1] = Math.round((targetItem.position[1] + deltaPos[1] + ry) * 10000) / 10000;
              }

              return {
                ...item,
                position: newPos,
                rotation: [
                  Math.round((item.rotation[0] + deltaRotX) * 10000) / 10000,
                  Math.round((item.rotation[1] + deltaRotY) * 10000) / 10000,
                  Math.round((item.rotation[2] + deltaRotZ) * 10000) / 10000,
                ],
                scale: scale !== undefined ? scale : (item.scale || [1, 1, 1]),
              };
            }
            return item;
          });
          movedRackIds.forEach((rId) => {
            next = syncRackItemsInList(next, rId, projectName);
          });
          return next;
        });
        return;
      }

      setItems((prev) => {
        let next = prev.map((item) =>
          item.id === id
            ? {
              ...item,
              position: position || item.position,
              rotation: rotation || item.rotation,
              scale: scale !== undefined ? scale : (item.scale || [1, 1, 1]),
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

  // Batch update multiple item transforms simultaneously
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
          if (match) {
            if (item.type === "rack") movedRackIds.push(item.id);
            return {
              ...item,
              position: match.position || item.position,
              rotation: match.rotation || item.rotation,
              scale: match.scale !== undefined ? match.scale : (item.scale || [1, 1, 1]),
            };
          }
          return item;
        });
        movedRackIds.forEach((rId) => {
          next = syncRackItemsInList(next, rId, projectName);
        });
        return next;
      });
    },
    [items, pushHistory, projectName]
  );

  // Update item custom properties
  const updateProps = useCallback(
    (id, propUpdates) => {
      pushHistory(items);
      const target = items.find((it) => it.id === id);
      const targetGroupId = target?.groupId || target?.props?.groupId;

      // Se for uma caixa plástica e a atualização envolver Trilho, Varal ou Trilho Duplo,
      // sincroniza todas as caixas pertencentes àquela multiplicação específica
      let connectedBoxIds = null;
      let connectionMap = null;
      if (
        target?.type === "box" &&
        (
          "rail" in propUpdates ||
          "trilho" in propUpdates ||
          "varal" in propUpdates ||
          "doubleRail" in propUpdates ||
          "trilhoDuplo" in propUpdates
        )
      ) {
        if (targetGroupId) {
          const groupBoxes = items.filter(
            (it) =>
              it.type === "box" &&
              (it.groupId === targetGroupId || it.props?.groupId === targetGroupId)
          );

          if (groupBoxes.length > 0) {
            connectedBoxIds = new Set(groupBoxes.map((it) => it.id));

            if (groupBoxes.length > 1) {
              const sorted = [...groupBoxes].sort((a, b) => {
                const numA = parseInt(a.name?.match(/\s+(\d+)$/)?.[1] || "0", 10);
                const numB = parseInt(b.name?.match(/\s+(\d+)$/)?.[1] || "0", 10);
                if (numA && numB) return numA - numB;
                const dx = (a.position?.[0] ?? 0) - (b.position?.[0] ?? 0);
                if (Math.abs(dx) > 0.001) return dx;
                return (a.position?.[2] ?? 0) - (b.position?.[2] ?? 0);
              });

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
      }

      // Se a atualização for o nome da pasta pai de multiplicação ('Prateleira G 1', 'Trilho 1')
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

      // Se a atualização for o nome de uma pasta de endereço (folderName), propaga para os modelos daquela pasta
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

      // Se for um piso e a atualização envolver isMain / isMainFloor,
      // garante ESTRITAMENTE que no máximo 1 piso seja o principal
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

      setItems((prev) => {
        let next = prev.map((item) => {
          if (connectedBoxIds && connectedBoxIds.has(item.id)) {
            const conns = connectionMap?.get(item.id) || {};
            return {
              ...item,
              props: {
                ...item.props,
                ...propUpdates,
                ...conns,
              },
            };
          }
          if (item.id === id) {
            const nextProps = { ...item.props, ...propUpdates };
            const shouldSyncPalletName =
              item.type === "pallet" &&
              ("boxType" in propUpdates ||
                "boxColor" in propUpdates ||
                "boxCount" in propUpdates ||
                "addressType" in propUpdates);
            const shouldSyncBoxName =
              item.type === "box" &&
              ("addressType" in propUpdates ||
                "maxHeight" in propUpdates ||
                "boxColor" in propUpdates ||
                "selectedColors" in propUpdates ||
                "boxColors" in propUpdates);
            return {
              ...item,
              ...(shouldSyncPalletName ? { name: resolvePalletName(nextProps) } : {}),
              ...(shouldSyncBoxName ? { name: getBoxRailAddressCodeName(nextProps) } : {}),
              props: nextProps,
            };
          }
          return item;
        });

        // Sincroniza Porta-Paletes + seus pallets acoplados quando a estrutura ou carga mudar
        const targetRackId =
          target?.type === "rack"
            ? target.id
            : target?.type === "pallet"
              ? target.rackId || target.props?.rackId
              : null;

        if (targetRackId) {
          const rackChanged =
            target?.type === "rack" &&
            ("levels" in propUpdates ||
              "quantity" in propUpdates ||
              "palletsPerLevel" in propUpdates ||
              "depth" in propUpdates ||
              "forkClearance" in propUpdates);
          const palletHeightChanged =
            target?.type === "pallet" &&
            ("boxCount" in propUpdates ||
              "boxType" in propUpdates ||
              "orientacao" in propUpdates);
          if (rackChanged || palletHeightChanged) {
            next = syncRackItemsInList(next, targetRackId, projectName);
          }
        }

        return next;
      });
    },
    [items, pushHistory, projectName]
  );

  // Update item name (bloqueado para objetos com código gerado automaticamente)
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

  // Duplicate item (supports single and multi-selection, preserving groups)
  const duplicateItem = useCallback(
    (id) => {
      let idsToDup =
        selectedIds.length > 1 && (!id || selectedIds.includes(id))
          ? selectedIds
          : id
            ? [id]
            : selectedIds;

      if (idsToDup.length === 0) return;

      // Expand to include the entire group (and any rack + attached rack pallets)
      const groupIds = new Set();
      const rackIds = new Set();
      idsToDup.forEach((tid) => {
        const it = items.find((x) => x.id === tid);
        const gid = it?.groupId || it?.props?.groupId;
        if (gid) groupIds.add(gid);
        if (it?.type === "rack") rackIds.add(it.id);
      });

      idsToDup = idsToDup.filter((tid) => {
        const it = items.find((x) => x.id === tid);
        if (!it) return false;
        if (isItemMovementLocked(it)) {
          return rackIds.has(it.rackId || it.props?.rackId);
        }
        return true;
      });
      if (idsToDup.length === 0) return;

      if (groupIds.size > 0 || rackIds.size > 0) {
        const extraIds = items
          .filter((it) => {
            const gid = it.groupId || it.props?.groupId;
            const rid = it.rackId || it.props?.rackId;
            return (gid && groupIds.has(gid)) || (rid && rackIds.has(rid));
          })
          .map((it) => it.id);
        idsToDup = [...new Set([...idsToDup, ...extraIds])];
      }

      pushHistory(items);
      const timestamp = Date.now();
      const newItems = [];
      const newIds = [];
      const groupMap = {};
      const rackMap = {};

      // Garante que racks sejam mapeados antes de seus pallets acoplados
      const orderedIdsToDup = [...idsToDup].sort((a, b) => {
        const ia = items.find((x) => x.id === a);
        const ib = items.find((x) => x.id === b);
        const ra = ia?.type === "rack" ? 0 : 1;
        const rb = ib?.type === "rack" ? 0 : 1;
        return ra - rb;
      });

      orderedIdsToDup.forEach((targetId, idx) => {
        const target = items.find((it) => it.id === targetId);
        if (!target) return;
        const newId = `${target.type}-${timestamp}-${idx}`;
        newIds.push(newId);

        let newGroupId = target.groupId || target.props?.groupId;
        if (newGroupId) {
          if (!groupMap[newGroupId]) {
            const prefix = target.type === "box" ? "box_group" : "drawer_group";
            groupMap[newGroupId] = `${prefix}_${timestamp}_${Math.floor(Math.random() * 1000)}`;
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
        const isFloor = target.type === "floor";

        newItems.push({
          ...JSON.parse(JSON.stringify(target)),
          id: newId,
          isMainFloor: false, // Duplicatas de piso nunca são o piso principal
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
            : {}),
          name: itemName,
          position: [
            target.position?.[0] !== undefined ? target.position[0] : 0,
            target.position?.[1] !== undefined ? target.position[1] : 0,
            target.position?.[2] !== undefined ? target.position[2] : 0,
          ],
          props: {
            ...(target.props ? JSON.parse(JSON.stringify(target.props)) : {}),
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
              : {}),
            colorSeed: Math.random(),
            ...(isFloor ? { isMain: false, isMainFloor: false } : {}),
          },
        });
      });

      if (newItems.length > 0) {
        setItems((prev) => [...prev, ...newItems]);
        setSelectedIds(newIds.length > 0 ? [newIds[0]] : []);
        setTransformMode("translate");
      }
    },
    [items, selectedIds, pushHistory, projectName]
  );

  // Multiplicar colunas lateralmente (BoxModel) ou alterar quantidade de colunas da Prateleira G (1 a 4 colunas)
  const multiplyColumns = useCallback(
    (id, count = 4, customGap) => {
      const target = items.find((it) => it.id === id);
      if (!target) return;

      if (target.type === "drawer_g") {
        // Limite rígido entre 1 e 4 colunas na Prateleira G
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
        while (existingParentFolderNames.has(`PRATELEIRA G ${shelfNum}`)) {
          shelfNum++;
        }
        const parentFolderName =
          target.parentFolderName ||
          target.props?.parentFolderName ||
          `PRATELEIRA G ${shelfNum}`;
        const parentFolderId = targetParentId || `folder_drawer_${now}`;
        const defaultAddrCode = getDefaultAddressCode(projectName);

        // Coleta todas as gavetas pertencentes à mesma prateleira G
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

        // Agrupa as gavetas por coluna ao longo do eixo local X da estante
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
        if (currentCols === 0 || targetCols === currentCols) return;

        pushHistory(items);

        const resolveDrawerAddrName = (drawer) => {
          const raw = drawer.folderName || drawer.props?.folderName;
          if (!raw || /^(PRATELEIRA G|Trilho)\s+\d+/i.test(raw)) {
            return defaultAddrCode;
          }
          return raw;
        };

        if (targetCols < currentCols) {
          // Reduz a quantidade de colunas removendo as colunas excedentes à direita
          const removeIds = new Set();
          for (let c = targetCols; c < currentCols; c++) {
            colBuckets[c].items.forEach((d) => removeIds.add(d.id));
          }

          setItems((prev) =>
            prev
              .filter((it) => !removeIds.has(it.id))
              .map((it) => {
                if (
                  it.type === "drawer_g" &&
                  colBuckets.slice(0, targetCols).some((b) =>
                    b.items.some((bi) => bi.id === it.id)
                  )
                ) {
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
              })
          );

          const fallbackId = colBuckets[0]?.items?.[0]?.id || null;
          setSelectedIds((prev) => {
            const kept = prev.filter((sid) => !removeIds.has(sid));
            if (kept.length > 0) return kept;
            return fallbackId ? [fallbackId] : [];
          });
          return;
        }

        // Aumenta até o limite máximo de 4 colunas
        const anchorCol = colBuckets[0].items;
        const PASSO_COLUNA = getDrawerGColumnStep(customGap);
        const dir = axisX.clone().multiplyScalar(PASSO_COLUNA);

        const existingNumbers = items
          .filter((it) => it.type === "drawer_g")
          .map((it) => {
            const m = it.name?.match(/Gaveta\s+G\s+(\d+)/i);
            return m ? parseInt(m[1], 10) : 0;
          });
        let nextNumber = Math.max(0, ...existingNumbers) + 1;

        const newItems = [];
        for (let c = currentCols; c < targetCols; c++) {
          anchorCol.forEach((drawer, tierIdx) => {
            const newId = `drawer_g-${now}-c${c}-${tierIdx + 1}`;
            const newPos = [
              Math.round((drawer.position[0] + c * dir.x) * 10000) / 10000,
              drawer.position[1],
              Math.round((drawer.position[2] + c * dir.z) * 10000) / 10000,
            ];
            const newName = DRAWER_G_STANDARD_NAME;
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
              name: newName,
              position: newPos,
              rotation: [...(drawer.rotation || rot)],
              props: {
                ...JSON.parse(JSON.stringify(drawer.props || {})),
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
        setItems((prev) => {
          const updated = prev.map((it) => {
            if (existingShelfIds.has(it.id)) {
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
          return [...updated, ...newItems];
        });

        setSelectedIds([target.id]);
        return;
      }

      if (count < 2) return;
      pushHistory(items);

      const targetGroupId = target.groupId || target.props?.groupId;
      // Se já estiver multiplicada (mais de 1 caixa no mesmo grupo ou conexões laterais ou flag isMultiplied), bloqueia
      if (target.isMultiplied || target.props?.isMultiplied) return;
      if (targetGroupId) {
        const groupCount = items.filter(
          (it) => it.type === "box" && (it.groupId === targetGroupId || it.props?.groupId === targetGroupId)
        ).length;
        if (groupCount > 1) return;
      }
      if (target.props?.connectedLeft || target.props?.connectedRight) return;

      const GAP_X = customGap !== undefined ? Number(customGap) : GAP_Y;
      const PASSO_COLUNA = CAIXA_LARGURA + GAP_X;
      const rot = target.rotation || [0, 0, 0];
      const dir = new THREE.Vector3(PASSO_COLUNA, 0, 0).applyEuler(
        new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0)
      );

      const now = Date.now();

      const hasRail = Boolean(target.props?.rail || target.props?.trilho);
      const hasVaral = Boolean(hasRail && target.props?.varal);
      const hasDoubleRail = Boolean(target.props?.doubleRail || target.props?.trilhoDuplo);

      const uniqueGroupId = `box_group_${now}_${Math.floor(Math.random() * 10000)}`;

      // Identifica o próximo número de Trilho disponível para a pasta pai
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
      while (existingFolderNames.has(`Trilho ${railNum}`)) {
        railNum++;
      }
      const parentFolderName = `Trilho ${railNum}`;
      const parentFolderId = `folder_box_${now}`;
      const defaultAddrCode = getDefaultAddressCode(projectName);
      const baseBoxAddrName =
        target.folderName && !/^(PRATELEIRA G|Trilho)\s+\d+/i.test(target.folderName)
          ? target.folderName
          : target.props?.folderName && !/^(PRATELEIRA G|Trilho)\s+\d+/i.test(target.props.folderName)
            ? target.props.folderName
            : defaultAddrCode;
      const origBoxFolderId =
        target.folderId && !String(target.folderId).startsWith("folder_box_")
          ? target.folderId
          : `folder_addr_${target.id}`;

      const boxCodeName = getBoxRailAddressCodeName(target.props);

      // Atualiza o item original para manter seu endereço filho e entrar na pasta pai 'Trilho N'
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

      // Cria as count - 1 novas colunas à direita, cada uma com sua pasta filha de endereço
      const newItems = [];
      const newIds = [target.id];
      for (let i = 1; i < count; i++) {
        const colPos = [
          Math.round((target.position[0] + i * dir.x) * 10000) / 10000,
          target.position[1],
          Math.round((target.position[2] + i * dir.z) * 10000) / 10000,
        ];

        const isLast = i === count - 1;
        const colId = `box-${now}-${i}`;
        const childFolderId = `folder_addr_${colId}`;
        newIds.push(colId);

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
            ...JSON.parse(JSON.stringify(target.props || {})),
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

      setItems((prev) => {
        const updated = prev.map((it) => (it.id === target.id ? updatedOriginal : it));
        return [...updated, ...newItems];
      });

      // Mantém a caixa alvo selecionada
      setSelectedIds([target.id]);
    },
    [items, pushHistory, projectName]
  );

  // Copy item to clipboard (Ctrl + C) - supports multiple items and full group expansion
  const copyItem = useCallback(
    (id) => {
      const idsToCopy =
        selectedIds.length > 1 && (!id || selectedIds.includes(id))
          ? selectedIds
          : id
            ? [id]
            : selectedIds;

      if (idsToCopy.length === 0) return null;

      // Expand to include the entire group and any rack + attached rack pallets
      const groupIds = new Set();
      const rackIds = new Set();
      idsToCopy.forEach((tid) => {
        const it = items.find((x) => x.id === tid);
        const gid = it?.groupId || it?.props?.groupId;
        if (gid) groupIds.add(gid);
        if (it?.type === "rack") rackIds.add(it.id);
      });

      let fullList = items.filter((it) => {
        if (!idsToCopy.includes(it.id)) return false;
        if (isItemMovementLocked(it)) {
          return rackIds.has(it.rackId || it.props?.rackId);
        }
        return true;
      });
      if (groupIds.size > 0 || rackIds.size > 0) {
        const groupItems = items.filter((it) => {
          const gid = it.groupId || it.props?.groupId;
          const rid = it.rackId || it.props?.rackId;
          return (gid && groupIds.has(gid)) || (rid && rackIds.has(rid));
        });
        const map = new Map();
        fullList.forEach((it) => map.set(it.id, it));
        groupItems.forEach((it) => map.set(it.id, it));
        fullList = Array.from(map.values());
      }

      if (fullList.length === 0) return null;

      const copy = JSON.parse(JSON.stringify(fullList));
      clipboardRef.current = copy;
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(CLIPBOARD_KEY, JSON.stringify(copy));
        } catch (e) {
          // ignore
        }
      }
      return copy;
    },
    [items, selectedIds]
  );

  // Paste item from clipboard (Ctrl + V) - creates an independent copy with fresh group/rack IDs
  const pasteItem = useCallback(() => {
    let targets = clipboardRef.current;
    if (!targets && typeof window !== "undefined") {
      try {
        const savedClip = localStorage.getItem(CLIPBOARD_KEY);
        if (savedClip) {
          targets = JSON.parse(savedClip);
          clipboardRef.current = targets;
        }
      } catch (e) {
        // ignore
      }
    }
    if (!targets) return null;

    const list = Array.isArray(targets) ? targets : [targets];
    if (list.length === 0) return null;

    pushHistory(items);

    const timestamp = Date.now();
    const newItems = [];
    const newIds = [];
    const groupMap = {};
    const rackMap = {};

    const orderedList = [...list].sort((a, b) => {
      const ra = a?.type === "rack" ? 0 : 1;
      const rb = b?.type === "rack" ? 0 : 1;
      return ra - rb;
    });

    orderedList.forEach((target, idx) => {
      const newId = `${target.type}-${timestamp}-${idx}`;
      newIds.push(newId);

      let newGroupId = target.groupId || target.props?.groupId;
      if (newGroupId) {
        if (!groupMap[newGroupId]) {
          const prefix = target.type === "box" ? "box_group" : "drawer_group";
          groupMap[newGroupId] = `${prefix}_${timestamp}_${Math.floor(Math.random() * 1000)}`;
        }
        newGroupId = groupMap[newGroupId];
      }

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
      const isAddressType = isAddressItemType(target.type);
      const newFolderId = isAddressType ? `folder_addr_${newId}` : undefined;
      const newFolderName = isAddressType
        ? target.folderName || target.props?.folderName || getDefaultAddressCode(projectName)
        : undefined;

      newItems.push({
        ...JSON.parse(JSON.stringify(target)),
        id: newId,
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
          : {}),
        name: itemName,
        position: [
          target.position?.[0] !== undefined ? target.position[0] : 0,
          target.position?.[1] !== undefined ? target.position[1] : 0,
          target.position?.[2] !== undefined ? target.position[2] : 0,
        ],
        props: {
          ...(target.props ? JSON.parse(JSON.stringify(target.props)) : {}),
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
            : {}),
          colorSeed: Math.random(),
        },
      });
    });

    setItems((prev) => [...prev, ...newItems]);
    setSelectedIds(newIds.length > 0 ? [newIds[0]] : []);
    setTransformMode("translate");

    clipboardRef.current = newItems;
    return newItems;
  }, [items, pushHistory, projectName]);

  // Undo last action (Ctrl + Z)
  const undo = useCallback(() => {
    if (pastRef.current.length === 0) return false;
    const previous = pastRef.current.pop();
    futureRef.current.push(JSON.parse(JSON.stringify(items)));
    lastStateRef.current = JSON.stringify(previous);
    setItems(previous);
    setSelectedIds((cur) => cur.filter((id) => previous.some((it) => it.id === id)));
    return true;
  }, [items]);

  // Redo last undone action (Ctrl + Shift + Z or Ctrl + Y)
  const redo = useCallback(() => {
    if (futureRef.current.length === 0) return false;
    const next = futureRef.current.pop();
    pastRef.current.push(JSON.parse(JSON.stringify(items)));
    lastStateRef.current = JSON.stringify(next);
    setItems(next);
    setSelectedIds((cur) => cur.filter((id) => next.some((it) => it.id === id)));
    return true;
  }, [items]);

  // Remove item (supports single or multi-selected items, cleans up full group and rack + attached pallets)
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

      // Pallets acoplados a um Porta-Paletes so podem ser removidos junto com o proprio Porta-Paletes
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

  // Juntar modelos (Join Models - Blender Ctrl+J)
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
      if (itemsToJoin.length < 2) return null;

      // Valida se todos os modelos permitem alteração de tamanho
      const invalid = itemsToJoin.some((it) => !isModelResizable(it));
      if (invalid) {
        return null;
      }

      pushHistory(items);

      // Decompõe cada item em peças no espaço global (world space)
      const worldParts = [];
      itemsToJoin.forEach((item) => {
        if (item.type === "joined" && Array.isArray(item.props?.parts)) {
          const parentMat = new THREE.Matrix4();
          const pos = new THREE.Vector3(...item.position);
          const eul = new THREE.Euler(...(item.rotation || [0, 0, 0]));
          const quat = new THREE.Quaternion().setFromEuler(eul);
          const scl = new THREE.Vector3(...(item.scale || [1, 1, 1]));
          parentMat.compose(pos, quat, scl);

          item.props.parts.forEach((p) => {
            const partMat = new THREE.Matrix4();
            const pPos = new THREE.Vector3(...(p.position || [0, 0, 0]));
            const pEul = new THREE.Euler(...(p.rotation || [0, 0, 0]));
            const pQuat = new THREE.Quaternion().setFromEuler(pEul);
            const pScl = new THREE.Vector3(...(p.scale || [1, 1, 1]));
            partMat.compose(pPos, pQuat, pScl);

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
              props: JSON.parse(JSON.stringify(p.props || {})),
            });
          });
        } else {
          worldParts.push({
            id: item.id,
            type: item.type,
            worldPos: [...item.position],
            worldRot: [...(item.rotation || [0, 0, 0])],
            worldScale: [...(item.scale || [1, 1, 1])],
            props: JSON.parse(JSON.stringify(item.props || {})),
          });
        }
      });

      // Calcula o centroide médio de todas as peças
      let sumX = 0, sumY = 0, sumZ = 0;
      worldParts.forEach((wp) => {
        sumX += wp.worldPos[0];
        sumY += wp.worldPos[1];
        sumZ += wp.worldPos[2];
      });
      const count = worldParts.length;
      const centerX = Math.round((sumX / count) * 1000) / 1000;
      const centerY = Math.round((sumY / count) * 1000) / 1000;
      const centerZ = Math.round((sumZ / count) * 1000) / 1000;

      // Converte as coordenadas das peças para espaço local relativo ao novo centro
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
      const newJoinedItem = {
        id: `joined_${timestamp}`,
        type: "joined",
        name: `União (${itemsToJoin.map((it) => it.name || it.type).join(" + ")})`,
        position: [centerX, centerY, centerZ],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        props: {
          parts: relativeParts,
        },
      };

      const idsToRemoveSet = new Set(itemsToJoin.map((it) => it.id));
      setItems((prev) => [
        ...prev.filter((it) => !idsToRemoveSet.has(it.id)),
        newJoinedItem,
      ]);
      setSelectedIds([newJoinedItem.id]);
      setTransformMode("translate");

      return newJoinedItem;
    },
    [items, selectedIds, pushHistory, setTransformMode]
  );

  // Separar modelo unido (Desfazer união)
  const separateItem = useCallback(
    (id) => {
      const targetId = id || selectedIds[0];
      const target = items.find((it) => it.id === targetId);
      if (!target || target.type !== "joined" || !Array.isArray(target.props?.parts)) {
        return;
      }

      pushHistory(items);

      const parentMat = new THREE.Matrix4();
      const pos = new THREE.Vector3(...target.position);
      const eul = new THREE.Euler(...(target.rotation || [0, 0, 0]));
      const quat = new THREE.Quaternion().setFromEuler(eul);
      const scl = new THREE.Vector3(...(target.scale || [1, 1, 1]));
      parentMat.compose(pos, quat, scl);

      const timestamp = Date.now();
      const newItems = target.props.parts.map((p, idx) => {
        const partMat = new THREE.Matrix4();
        const pPos = new THREE.Vector3(...(p.position || [0, 0, 0]));
        const pEul = new THREE.Euler(...(p.rotation || [0, 0, 0]));
        const pQuat = new THREE.Quaternion().setFromEuler(pEul);
        const pScl = new THREE.Vector3(...(p.scale || [1, 1, 1]));
        partMat.compose(pPos, pQuat, pScl);

        const combinedMat = new THREE.Matrix4().multiplyMatrices(parentMat, partMat);
        const wPos = new THREE.Vector3();
        const wQuat = new THREE.Quaternion();
        const wScl = new THREE.Vector3();
        combinedMat.decompose(wPos, wQuat, wScl);
        const wEul = new THREE.Euler().setFromQuaternion(wQuat);

        const typeName =
          p.type === "wall"
            ? "Parede"
            : p.type === "bar"
              ? "Barra"
              : p.type === "cube"
                ? "Cubo"
                : p.type === "table"
                  ? "Mesa"
                  : p.type === "floor"
                    ? "Piso"
                    : "Modelo";

        return {
          id: `${p.type}-${timestamp}-${idx}`,
          type: p.type,
          name: `${typeName} ${idx + 1}`,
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
          props: JSON.parse(JSON.stringify(p.props || {})),
        };
      });

      const newIds = newItems.map((it) => it.id);
      setItems((prev) => [...prev.filter((it) => it.id !== target.id), ...newItems]);
      setSelectedIds(newIds);
    },
    [items, selectedIds, pushHistory]
  );

  // Toggle item or folder (array of IDs) visibility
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

  // Alterna a definição do Piso Principal da cena (Garante ESTRITAMENTE no máximo 1 piso principal)
  const toggleMainFloor = useCallback(
    (floorId) => {
      pushHistory(items);
      const targetFloor = items.find((it) => it.id === floorId);
      const targetIsCurrentlyMain = Boolean(
        targetFloor?.isMainFloor || targetFloor?.props?.isMain || targetFloor?.props?.isMainFloor
      );
      // Se o piso clicado já era principal, desativa. Se não era, ele se torna o ÚNICO piso principal da cena.
      const shouldBeMain = !targetIsCurrentlyMain;

      setItems((prev) =>
        prev.map((it) => {
          if (it.type !== "floor") return it;
          const isThisTarget = it.id === floorId;
          const active = isThisTarget ? shouldBeMain : false;

          return {
            ...it,
            isMainFloor: active,
            props: {
              ...it.props,
              isMain: active,
              isMainFloor: active,
            },
          };
        })
      );
    },
    [items, pushHistory]
  );

  // Clear all items
  const clearAll = useCallback(() => {
    pushHistory(items);
    setItems([]);
    setSelectedIds([]);
  }, [items, pushHistory]);

  // Load sample template
  const loadTemplate = useCallback(() => {
    pushHistory(items);
    setItems(WAREHOUSE_TEMPLATE);
    setSelectedIds([]);
  }, [items, pushHistory]);

  // Load complete project from imported .glb or .json
  const loadProject = useCallback(
    (project) => {
      if (!project || !Array.isArray(project.items)) return false;
      pushHistory(items);

      let hasMainFloor = false;
      const sanitizedList = project.items.map((item) => {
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

      const finalItems = sanitizeBoxGroups(sanitizedList);
      setItems(finalItems);
      setSelectedIds([]);
      return true;
    },
    [items, pushHistory]
  );

  const selectedIdsSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedItem = useMemo(
    () => (selectedId ? items.find((it) => it.id === selectedId) || null : null),
    [items, selectedId]
  );
  const selectedItems = useMemo(
    () =>
      selectedIdsSet.size === 0
        ? []
        : items.filter((it) => selectedIdsSet.has(it.id)),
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
    updateName,
    duplicateItem,
    multiplyColumns,
    joinItems,
    separateItem,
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
