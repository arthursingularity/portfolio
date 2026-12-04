"use client";

import React, { useState, useMemo, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { Search } from "@carbon/icons-react";
import { Icon } from "@iconify/react";
import {
  getProjectAddressPrefix,
  getDefaultAddressCode,
  isAddressItemType,
  normalizeAddressFolderName,
} from "../state/sectorState";
import { isGeneratedObjectCode } from "../models/boxConfig";

/**
 * Blender-style Scene Outliner (Árvore de Coleções e Objetos)
 * Replicates the exact Outliner panel seen in Blender:
 * - Scene Collection tree hierarchy
 * - Object selection sync with 3D viewport
 * - Real-time Search filter
 * - Eye icon toggle for hide/show in 3D scene
 * - Quick delete / duplicate actions
 */
function TreeFolderSection({
  items = [],
  selectedId,
  selectedIds = [],
  onSelect,
  onSelectMultiple,
  onToggleVisibility,
  onDuplicate,
  onUpdateName,
  onUpdateProps,
  onToggleMainFloor,
  onSave,
  onImportProject,
  saveStatus = "idle",
  saveMessage = "",
  projectName = "33",
  setProjectName = () => { },
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [collectionExpanded, setCollectionExpanded] = useState(true);
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(projectName || "33");
  const [editingItemId, setEditingItemId] = useState(null);
  const [tempItemName, setTempItemName] = useState("");
  const [editingCompKey, setEditingCompKey] = useState(null);
  const [tempCompName, setTempCompName] = useState("");

  // Estado das pastas de multiplicação (ex: "Trilho 1")
  const [expandedFolders, setExpandedFolders] = useState({});
  const [editingFolderId, setEditingFolderId] = useState(null);
  const [tempFolderName, setTempFolderName] = useState("");

  const treeContainerRef = useRef(null);
  const lastAnchorIdRef = useRef(null);
  const isShiftSelectingRef = useRef(false);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(400);

  const selectedIdsSet = useMemo(
    () => new Set(selectedIds && selectedIds.length > 0 ? selectedIds : []),
    [selectedIds]
  );

  useEffect(() => {
    const el = treeContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const rafId = requestAnimationFrame(() => {
      if (el.clientHeight) {
        setViewportHeight(el.clientHeight);
      }
    });
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect?.height) {
          setViewportHeight(entry.contentRect.height);
        }
      }
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Sincroniza a âncora sempre que selectedId mudar externamente (ex: seleção no Canvas 3D)
  useEffect(() => {
    if (selectedId && !isShiftSelectingRef.current) {
      lastAnchorIdRef.current = selectedId;
    }
    isShiftSelectingRef.current = false;
  }, [selectedId]);

  const commitItemName = (id, currentName) => {
    if (isGeneratedObjectCode(currentName)) {
      setEditingItemId(null);
      return;
    }
    const val = tempItemName.trim();
    if (val && val !== currentName) {
      onUpdateName?.(id, val);
    }
    setEditingItemId(null);
  };

  const startEditing = (id, currentName) => {
    if (isGeneratedObjectCode(currentName)) return;
    setEditingItemId(id);
    setTempItemName(currentName || "");
  };

  const currentPrefix = useMemo(
    () => getProjectAddressPrefix(projectName),
    [projectName]
  );
  const defaultAddrCode = useMemo(
    () => getDefaultAddressCode(projectName),
    [projectName]
  );

  const toggleFolderExpanded = (folderId) => {
    setExpandedFolders((prev) => ({
      ...prev,
      [folderId]: prev[folderId] !== undefined ? !prev[folderId] : false,
    }));
  };

  const startEditingFolder = (folderId, currentName) => {
    setEditingFolderId(folderId);
    setTempFolderName(currentName || "");
  };

  const commitFolderName = (folderId, currentName, folderItems, nodeType = "folder") => {
    const val = tempFolderName.trim();
    if (val) {
      const targetItem =
        (Array.isArray(folderItems) && folderItems[0]) ||
        items.find((it) =>
          nodeType === "parentFolder"
            ? getParentFolderKey(it) === folderId
            : getFolderKey(it) === folderId
        );

      if (nodeType === "parentFolder") {
        if (targetItem && val !== currentName) {
          onUpdateProps?.(targetItem.id, {
            parentFolderId: folderId,
            parentFolderName: val,
          });
        }
      } else {
        const isAddrFolder = targetItem && isAddressItemType(targetItem.type);
        const finalName = isAddrFolder
          ? normalizeAddressFolderName(val, currentPrefix)
          : val;

        if (targetItem && finalName && finalName !== currentName) {
          onUpdateProps?.(targetItem.id, { folderId, folderName: finalName });
        }
      }
    }
    setEditingFolderId(null);
  };

  const startEditingComp = (itemId, compIdx, currentDisplayName) => {
    setEditingCompKey(`${itemId}-${compIdx}`);
    setTempCompName(currentDisplayName || "");
  };

  const commitCompName = (item, compIdx, folderName) => {
    const val = tempCompName.trim();
    if (val && item.props?.compartments) {
      const storedVal =
        folderName && val.startsWith(folderName) && val.length > folderName.length
          ? val.slice(folderName.length)
          : val;
      const updated = item.props.compartments.map((c, i) =>
        i === compIdx ? { ...c, name: storedVal } : c
      );
      onUpdateProps?.(item.id, { compartments: updated });
    }
    setEditingCompKey(null);
  };

  // Helper para identificar chave da pasta de endereço (Apenas 'box', 'drawer_g' e 'pallet')
  const getFolderKey = useCallback((item) => {
    if (!item || !isAddressItemType(item.type)) {
      return null;
    }
    return item.folderId || item.props?.folderId || `folder_addr_${item.id}`;
  }, []);

  // Helper para identificar pasta pai de multiplicação (ex: 'Prateleira G 1', 'Trilho 1')
  const getParentFolderKey = useCallback((item) => {
    if (!item) return null;
    return item.parentFolderId || item.props?.parentFolderId || null;
  }, []);

  // Mapeia nomes das pastas de endereço (sempre começando com o nome atual do arquivo .glb)
  const folderNamesMap = useMemo(() => {
    const map = new Map();
    items.forEach((it) => {
      const fKey = getFolderKey(it);
      if (fKey && !map.has(fKey)) {
        const rawExplicit = it.folderName || it.props?.folderName;
        const cleanExplicit =
          rawExplicit && /^(PRATELEIRA G|Trilho)\s+\d+/i.test(rawExplicit)
            ? defaultAddrCode
            : rawExplicit;
        const resolvedName = isAddressItemType(it.type)
          ? normalizeAddressFolderName(cleanExplicit || defaultAddrCode, currentPrefix)
          : cleanExplicit || defaultAddrCode;
        map.set(fKey, resolvedName);
      }
    });
    return map;
  }, [items, getFolderKey, currentPrefix, defaultAddrCode]);

  // Filter items by search query (nome, tipo, pasta pai, código de pasta ou vaga)
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    return items.filter((it) => {
      const fKey = getFolderKey(it);
      const fName = fKey ? folderNamesMap.get(fKey) || "" : "";
      const pName = it.parentFolderName || it.props?.parentFolderName || "";
      const hasMatchingComp =
        it.type === "drawer_g" &&
        Array.isArray(it.props?.compartments) &&
        it.props.compartments.some((c, idx) => {
          const suffix = (c?.name || `D${idx + 1}`).trim();
          const fullCode = suffix.startsWith(fName) ? suffix : `${fName}${suffix}`;
          return fullCode.toLowerCase().includes(q);
        });
      return (
        it.name?.toLowerCase().includes(q) ||
        it.type?.toLowerCase().includes(q) ||
        fName.toLowerCase().includes(q) ||
        pName.toLowerCase().includes(q) ||
        hasMatchingComp
      );
    });
  }, [items, searchQuery, getFolderKey, folderNamesMap]);

  // Agrupa os itens em nós hierárquicos:
  // - Pastas pai de multiplicação ('Prateleira G 1', 'Trilho 1') contêm as pastas filhas de endereço ('33A01N1')
  // - Modelos não multiplicados ficam diretamente em sua pasta de endereço 1x1 ('33A01N1')
  const treeNodes = useMemo(() => {
    const nodes = [];
    const seenParents = new Map();
    const seenFolders = new Map();

    filteredItems.forEach((item) => {
      const parentKey = getParentFolderKey(item);
      const folderKey = getFolderKey(item);

      if (folderKey) {
        const compCount =
          item.type === "drawer_g" &&
          Array.isArray(item.props?.compartments) &&
          item.props.compartments.length >= 2
            ? item.props.compartments.length
            : 1;

        const rawExplicit = item.folderName || item.props?.folderName;
        const cleanExplicit =
          rawExplicit && /^(PRATELEIRA G|Trilho)\s+\d+/i.test(rawExplicit)
            ? defaultAddrCode
            : rawExplicit;
        const folderName = isAddressItemType(item.type)
          ? normalizeAddressFolderName(
              cleanExplicit || folderNamesMap.get(folderKey) || defaultAddrCode,
              currentPrefix
            )
          : cleanExplicit || folderNamesMap.get(folderKey) || defaultAddrCode;

        let folderNode = seenFolders.get(folderKey);
        if (!folderNode) {
          folderNode = {
            type: "folder",
            id: folderKey,
            name: folderName,
            items: [item],
            displayCount: compCount,
          };
          seenFolders.set(folderKey, folderNode);

          if (parentKey) {
            let parentNode = seenParents.get(parentKey);
            if (!parentNode) {
              parentNode = {
                type: "parentFolder",
                id: parentKey,
                name:
                  item.parentFolderName ||
                  item.props?.parentFolderName ||
                  "PRATELEIRA G 1",
                children: [],
                items: [],
                displayCount: 0,
              };
              seenParents.set(parentKey, parentNode);
              nodes.push(parentNode);
            }
            parentNode.children.push(folderNode);
            parentNode.items.push(item);
            parentNode.displayCount += compCount;
          } else {
            nodes.push(folderNode);
          }
        } else {
          folderNode.items.push(item);
          folderNode.displayCount += compCount;
          if (parentKey) {
            const parentNode = seenParents.get(parentKey);
            if (parentNode) {
              parentNode.items.push(item);
              parentNode.displayCount += compCount;
            }
          }
        }
      } else {
        nodes.push({
          type: "item",
          id: item.id,
          item,
        });
      }
    });

    return nodes;
  }, [
    filteredItems,
    folderNamesMap,
    getFolderKey,
    getParentFolderKey,
    currentPrefix,
    defaultAddrCode,
  ]);

  // Achata a árvore em linhas virtuais com offsets exatos (permite renderizar 5.000+ objetos sem lag)
  const { flatRows, totalTreeHeight, itemTopById } = useMemo(() => {
    const rows = [];
    const topMap = new Map();
    let y = 0;
    const FOLDER_H = 26;
    const ITEM_H = 26;

    const pushItemRows = (item, depth, folderName) => {
      const hasSplitVagas =
        item.type === "drawer_g" &&
        Array.isArray(item.props?.compartments) &&
        item.props.compartments.length >= 2;

      if (hasSplitVagas) {
        item.props.compartments.forEach((comp, cIdx) => {
          if (cIdx === 0 && !topMap.has(item.id)) {
            topMap.set(item.id, y);
          }
          rows.push({
            key: `comp-${item.id}-${comp.id || cIdx}`,
            kind: "comp",
            item,
            comp,
            cIdx,
            folderName: folderName || defaultAddrCode,
            depth,
            top: y,
            height: ITEM_H,
          });
          y += ITEM_H;
        });
        return;
      }

      topMap.set(item.id, y);
      rows.push({
        key: `item-${item.id}`,
        kind: "item",
        item,
        depth,
        top: y,
        height: ITEM_H,
      });
      y += ITEM_H;
    };

    for (let i = 0; i < treeNodes.length; i++) {
      const node = treeNodes[i];
      if (node.type === "item") {
        pushItemRows(node.item, 0, null);
      } else if (node.type === "parentFolder") {
        rows.push({
          key: `parent-${node.id}`,
          kind: "folder",
          node,
          depth: 0,
          top: y,
          height: FOLDER_H,
        });
        y += FOLDER_H;

        const isParentExpanded = expandedFolders[node.id] !== false;
        if (isParentExpanded) {
          for (let c = 0; c < node.children.length; c++) {
            const childFolder = node.children[c];
            rows.push({
              key: `folder-${childFolder.id}`,
              kind: "folder",
              node: childFolder,
              depth: 1,
              top: y,
              height: FOLDER_H,
            });
            y += FOLDER_H;

            const isChildExpanded = expandedFolders[childFolder.id] !== false;
            if (isChildExpanded) {
              for (let j = 0; j < childFolder.items.length; j++) {
                pushItemRows(childFolder.items[j], 2, childFolder.name);
              }
            }
          }
        }
      } else {
        rows.push({
          key: `folder-${node.id}`,
          kind: "folder",
          node,
          depth: 0,
          top: y,
          height: FOLDER_H,
        });
        y += FOLDER_H;

        const isFolderExpanded = expandedFolders[node.id] !== false;
        if (isFolderExpanded) {
          for (let j = 0; j < node.items.length; j++) {
            pushItemRows(node.items[j], 1, node.name);
          }
        }
      }
    }

    return { flatRows: rows, totalTreeHeight: y, itemTopById: topMap };
  }, [treeNodes, expandedFolders, defaultAddrCode]);

  // Janela visível (virtualization) com overscan
  const { visibleRows, paddingTop } = useMemo(() => {
    if (flatRows.length === 0) return { visibleRows: [], paddingTop: 0 };
    const ROOT_HEADER_H = 28;
    const overscan = 160;
    const viewMin = Math.max(0, scrollTop - ROOT_HEADER_H - overscan);
    const viewMax = scrollTop - ROOT_HEADER_H + viewportHeight + overscan;

    // Busca binária do primeiro índice visível
    let lo = 0;
    let hi = flatRows.length - 1;
    let startIdx = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (flatRows[mid].top + flatRows[mid].height >= viewMin) {
        startIdx = mid;
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }

    let endIdx = startIdx;
    while (endIdx < flatRows.length && flatRows[endIdx].top <= viewMax) {
      endIdx++;
    }

    return {
      visibleRows: flatRows.slice(startIdx, endIdx),
      paddingTop: flatRows[startIdx]?.top || 0,
    };
  }, [flatRows, scrollTop, viewportHeight]);

  const latestItemsRef = useRef(items);
  const latestGetFolderKeyRef = useRef(getFolderKey);
  const latestGetParentFolderKeyRef = useRef(getParentFolderKey);
  const latestItemTopByIdRef = useRef(itemTopById);

  useLayoutEffect(() => {
    latestItemsRef.current = items;
    latestGetFolderKeyRef.current = getFolderKey;
    latestGetParentFolderKeyRef.current = getParentFolderKey;
    latestItemTopByIdRef.current = itemTopById;
  }, [items, getFolderKey, getParentFolderKey, itemTopById]);

  // Auto-scroll: executa apenas quando selectedId mudar de fato (ex: seleção no 3D),
  // permitindo recolher ou expandir pastas manualmente mesmo com objetos selecionados dentro delas.
  useEffect(() => {
    if (!selectedId) return;

    const targetItem = latestItemsRef.current.find((it) => it.id === selectedId);
    const parentKey = targetItem
      ? latestGetParentFolderKeyRef.current(targetItem)
      : null;
    const folderKey = targetItem
      ? latestGetFolderKeyRef.current(targetItem)
      : null;

    const expandTimer = setTimeout(() => {
      setCollectionExpanded((prev) => (prev ? prev : true));
      if (parentKey || folderKey) {
        setExpandedFolders((prev) => {
          let next = prev;
          if (parentKey && next[parentKey] === false) {
            next = { ...next, [parentKey]: true };
          }
          if (folderKey && next[folderKey] === false) {
            next = { ...next, [folderKey]: true };
          }
          return next;
        });
      }
    }, 0);

    const timer = setTimeout(() => {
      const container = treeContainerRef.current;
      if (!container) return;

      const rowTop = latestItemTopByIdRef.current.get(selectedId);
      if (rowTop === undefined) return;

      const ROOT_HEADER_H = 28;
      const absTop = rowTop + ROOT_HEADER_H;
      const curTop = container.scrollTop;
      const curH = container.clientHeight;

      if (absTop < curTop + 4) {
        container.scrollTo({ top: Math.max(0, absTop - 26), behavior: "smooth" });
      } else if (absTop + 26 > curTop + curH - 4) {
        container.scrollTo({
          top: Math.max(0, absTop - curH + 52),
          behavior: "smooth",
        });
      }
    }, 45);

    return () => {
      clearTimeout(expandTimer);
      clearTimeout(timer);
    };
  }, [selectedId]);

  // Manipulador de clique nos itens: suporta clique simples, Ctrl (toggle) e SHIFT (seleção em intervalo)
  const handleItemClick = (e, clickedId) => {
    if (e.shiftKey) {
      e.preventDefault();
      isShiftSelectingRef.current = true;

      // Ponto de partida (âncora) do intervalo
      const anchorId =
        lastAnchorIdRef.current &&
          filteredItems.some((it) => it.id === lastAnchorIdRef.current)
          ? lastAnchorIdRef.current
          : selectedId && filteredItems.some((it) => it.id === selectedId)
            ? selectedId
            : null;

      if (!anchorId) {
        lastAnchorIdRef.current = clickedId;
        if (onSelectMultiple) {
          onSelectMultiple([clickedId]);
        } else {
          onSelect?.(clickedId, false);
        }
        return;
      }

      const fromIndex = filteredItems.findIndex((it) => it.id === anchorId);
      const toIndex = filteredItems.findIndex((it) => it.id === clickedId);

      if (fromIndex !== -1 && toIndex !== -1) {
        const start = Math.min(fromIndex, toIndex);
        const end = Math.max(fromIndex, toIndex);
        const rangeIds = filteredItems.slice(start, end + 1).map((it) => it.id);

        if (onSelectMultiple) {
          onSelectMultiple(rangeIds);
        } else if (onSelect) {
          onSelect(rangeIds);
        }
      }
    } else if (e.ctrlKey || e.metaKey) {
      lastAnchorIdRef.current = clickedId;
      onSelect?.(clickedId, true);
    } else {
      lastAnchorIdRef.current = clickedId;
      if (onSelectMultiple) {
        onSelectMultiple([clickedId]);
      } else {
        onSelect?.(clickedId, false);
      }
    }
  };

  // Manipulação de seleção e visibilidade da pasta inteira
  const handleFolderClick = (e, folderNode) => {
    const folderItemIds = folderNode.items.map((it) => it.id);
    if (e.shiftKey) {
      e.preventDefault();
      const nextSelection = Array.from(
        new Set([...(selectedIds || []), ...folderItemIds])
      );
      if (onSelectMultiple) {
        onSelectMultiple(nextSelection);
      } else if (onSelect) {
        onSelect(nextSelection);
      }
    } else if (e.ctrlKey || e.metaKey) {
      const allSelected = folderItemIds.every((id) =>
        selectedIds?.includes(id)
      );
      const nextSelection = allSelected
        ? (selectedIds || []).filter((id) => !folderItemIds.includes(id))
        : Array.from(new Set([...(selectedIds || []), ...folderItemIds]));
      if (onSelectMultiple) {
        onSelectMultiple(nextSelection);
      } else if (onSelect) {
        onSelect(nextSelection);
      }
    } else {
      if (onSelectMultiple) {
        onSelectMultiple(folderItemIds);
      } else if (onSelect) {
        onSelect(folderItemIds);
      }
    }
  };

  const toggleFolderVisibility = (folderNode) => {
    const folderItemIds = folderNode.items.map((it) => it.id);
    onToggleVisibility?.(folderItemIds);
  };

  // Ícone padronizado para todos os modelos ('cube') para distinguir facilmente dos ícones de pasta azul
  const getItemIcon = () => (
    <Icon icon="at-icons:cube" className="text-[14px] text-neutral-400" />
  );

  // Renderiza uma linha individual de modelo (sem sub-vagas, que possuem linhas virtuais próprias)
  const renderSingleItemRow = (item, depth = 0) => {
    const isSelected =
      selectedIdsSet.size > 0
        ? selectedIdsSet.has(item.id)
        : item.id === selectedId;
    const isHidden = item.hidden;
    const isCodeLocked = isGeneratedObjectCode(item.name);
    const isMainFloor =
      item.type === "floor" &&
      Boolean(item.isMainFloor || item.props?.isMain || item.props?.isMainFloor);
    const padClass = depth >= 2 ? "pl-11" : depth === 1 ? "pl-7" : "pl-3.5";

    return (
      <div
        key={`item-${item.id}`}
        data-tree-item-id={item.id}
        onClick={(e) => handleItemClick(e, item.id)}
        className={`h-[26px] group flex items-center justify-between ${padClass} pr-2.5 cursor-pointer border-l-2 select-none ${isSelected
          ? "bg-[#284968] text-white border-blue-400"
          : "hover:bg-white/[0.06] text-white/70 border-transparent"
          }`}
      >
        {/* Item icon and name */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1 pl-0.5">
          <span className="w-3" />

          {getItemIcon(item.type)}
          {editingItemId === item.id && !isCodeLocked ? (
            <input
              type="text"
              value={tempItemName}
              autoFocus
              onClick={(e) => e.stopPropagation()}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setTempItemName(e.target.value)}
              onBlur={() => commitItemName(item.id, item.name)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  commitItemName(item.id, item.name);
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  setEditingItemId(null);
                }
              }}
              className="bg-black/90 border border-blue-400 rounded px-1.5 py-0.5 text-[11px] text-white outline-none w-full font-medium"
            />
          ) : (
            <span
              onDoubleClick={
                isCodeLocked
                  ? undefined
                  : (e) => {
                      e.stopPropagation();
                      startEditing(item.id, item.name);
                    }
              }
              title={
                isCodeLocked
                  ? "Código automático (não editável)"
                  : "Clique duas vezes para renomear"
              }
              className={`truncate text-[11px] ${
                isCodeLocked ? "" : "cursor-pointer hover:underline"
              } ${isHidden
                ? "opacity-50"
                : isSelected
                  ? "font-medium text-white"
                  : "text-white/80"
                }`}
            >
              {item.name}
            </span>
          )}
        </div>

        {/* Quick Actions (Main Floor, Rename & Eye toggle visibility) */}
        <div
          className={`flex items-center gap-1 shrink-0 ${isMainFloor ? "opacity-100" : "opacity-70"
            } group-hover:opacity-100`}
        >
          {/* Botão de Piso Principal (Apenas nos modelos 'Piso', antes do ícone de lápis) */}
          {item.type === "floor" && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMainFloor?.(item.id);
              }}
              className={`p-1 rounded hover:bg-white/20 cursor-pointer ${isMainFloor
                ? "text-primary-300 opacity-100"
                : "text-white/50 hover:text-white"
                }`}
              title={
                isMainFloor
                  ? "Piso principal ativo (novos modelos serão gerados sobre este piso)"
                  : "Definir como piso principal"
              }
            >
              <Icon
                icon={
                  isMainFloor
                    ? "reicon:main-component-filled"
                    : "reicon:main-component"
                }
                className={`text-[14px] ${isMainFloor ? "text-primary-300" : ""}`}
              />
            </button>
          )}

          {/* Botão de Renomear (oculto quando o objeto possui código automático) */}
          {!isCodeLocked && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                startEditing(item.id, item.name);
              }}
              className="p-1 rounded hover:bg-white/20 text-white/50 hover:text-white cursor-pointer"
              title="Renomear modelo"
            >
              <Icon icon="lucide:pencil" className="text-[11px]" />
            </button>
          )}

          {/* Toggle 3D Visibility */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleVisibility(item.id);
            }}
            className={`p-0.5 rounded hover:bg-white/20 cursor-pointer ${isHidden
              ? "text-red-400"
              : isSelected
                ? "text-white"
                : "text-white/50 hover:text-white"
              }`}
            title={isHidden ? "Exibir modelo no 3D" : "Ocultar modelo no 3D"}
          >
            <Icon
              icon={isHidden ? "carbon:view-off" : "carbon:view"}
              className="text-[15px]"
            />
          </button>
        </div>
      </div>
    );
  };

  const renderCompartmentRow = (item, comp, cIdx, depth, folderName) => {
    const isSelected =
      selectedIdsSet.size > 0
        ? selectedIdsSet.has(item.id)
        : item.id === selectedId;
    const isHidden = item.hidden;
    const resolvedFolder = folderName || defaultAddrCode;
    const rawCompName = (comp?.name || `D${cIdx + 1}`).trim();
    const displayCompCode = rawCompName.startsWith(resolvedFolder)
      ? rawCompName
      : `${resolvedFolder}${rawCompName}`;
    const padClass = depth >= 2 ? "pl-11" : depth === 1 ? "pl-7" : "pl-3.5";

    return (
      <div
        key={`comp-${item.id}-${comp.id || cIdx}`}
        data-tree-item-id={cIdx === 0 ? item.id : undefined}
        onClick={(e) => handleItemClick(e, item.id)}
        className={`h-[26px] group flex items-center justify-between ${padClass} pr-2.5 cursor-pointer border-l-2 select-none ${isSelected
          ? "bg-[#284968] text-white border-blue-400"
          : "hover:bg-white/[0.06] text-white/70 border-transparent"
          }`}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1 pl-0.5">
          <span className="w-3" />
          {getItemIcon(item.type)}
          {editingCompKey === `${item.id}-${cIdx}` ? (
            <input
              type="text"
              value={tempCompName}
              autoFocus
              onClick={(e) => e.stopPropagation()}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setTempCompName(e.target.value)}
              onBlur={() => commitCompName(item, cIdx, resolvedFolder)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  commitCompName(item, cIdx, resolvedFolder);
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  setEditingCompKey(null);
                }
              }}
              className="bg-black/90 border border-blue-400 rounded px-1.5 py-0.5 text-[11px] text-white outline-none w-full font-medium"
            />
          ) : (
            <span
              onDoubleClick={(e) => {
                e.stopPropagation();
                startEditingComp(item.id, cIdx, displayCompCode);
              }}
              title="Clique duas vezes para renomear vaga"
              className={`truncate text-[11px] cursor-pointer hover:underline ${isHidden
                ? "opacity-50"
                : isSelected
                  ? "font-medium text-white"
                  : "text-white/80"
                }`}
            >
              {displayCompCode}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 opacity-70 group-hover:opacity-100">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              startEditingComp(item.id, cIdx, displayCompCode);
            }}
            className="p-1 rounded hover:bg-white/20 text-white/50 hover:text-white cursor-pointer"
            title="Renomear vaga"
          >
            <Icon icon="lucide:pencil" className="text-[11px]" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleVisibility(item.id);
            }}
            className={`p-0.5 rounded hover:bg-white/20 cursor-pointer ${isHidden
              ? "text-red-400"
              : isSelected
                ? "text-white"
                : "text-white/50 hover:text-white"
              }`}
            title={isHidden ? "Exibir modelo no 3D" : "Ocultar modelo no 3D"}
          >
            <Icon
              icon={isHidden ? "carbon:view-off" : "carbon:view"}
              className="text-[15px]"
            />
          </button>
        </div>
      </div>
    );
  };

  return (
    <aside className="w-full flex-1 min-h-0 flex flex-col select-none overflow-hidden">
      <div className="h-full flex flex-col bg-[#1e1e21] overflow-hidden">
        {/* Search Bar */}
        <div className="px-2 py-1.5 bg-[#141416]/80 border-b border-white/[0.06] flex items-center gap-1.5 shrink-0">
          <Search size={13} className="text-white/40 shrink-0" />
          <input
            type="text"
            placeholder="Filtrar objetos..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-transparent text-[11px] text-white/90 placeholder:text-white/30 outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-[10px] text-white/40 hover:text-white px-1"
            >
              ✕
            </button>
          )}
        </div>

        {/* Tree View (Blender Scene Collection - Virtualized) */}
        <div
          ref={treeContainerRef}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          className="flex-1 min-h-0 overflow-y-auto text-[11px] py-1 select-none"
        >
          {/* Root: Arquivo .glb como Pasta Principal */}
          <div className="flex items-center justify-between px-2.5 py-1 text-white/70 hover:bg-white/[0.03]">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setCollectionExpanded(!collectionExpanded)}
                className="p-0.5 text-white/50 hover:text-white cursor-pointer"
                title={collectionExpanded ? "Recolher" : "Expandir"}
              >
                <Icon
                  icon={
                    collectionExpanded
                      ? "akar-icons:chevron-down"
                      : "akar-icons:chevron-right"
                  }
                  className="text-white text-[13px]"
                />
              </button>
              <Icon
                icon={
                  collectionExpanded
                    ? "ant-design:folder-open-filled"
                    : "ant-design:folder-filled"
                }
                className="text-blue-400 text-[17px] shrink-0 cursor-pointer"
                onClick={() => setCollectionExpanded(!collectionExpanded)}
              />
              {isEditingName ? (
                <input
                  type="text"
                  value={tempName}
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setTempName(e.target.value)}
                  onBlur={() => {
                    const val = tempName.trim().replace(/\.glb$/i, "").trim() || "33";
                    setProjectName(val);
                    setIsEditingName(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const val = tempName.trim().replace(/\.glb$/i, "").trim() || "33";
                      setProjectName(val);
                      setIsEditingName(false);
                    } else if (e.key === "Escape") {
                      setTempName(projectName);
                      setIsEditingName(false);
                    }
                  }}
                  className="bg-black/60 border border-blue-400/50 rounded px-1 py-0.5 text-[11px] text-white outline-none w-full"
                />
              ) : (
                <span
                  onClick={() => {
                    setTempName(projectName);
                    setIsEditingName(true);
                  }}
                  title="Clique para renomear"
                  className="font-medium text-white/90 text-[11px] cursor-pointer hover:text-white truncate"
                >
                  {projectName ? `${projectName}.glb` : "33.glb"}
                </span>
              )}
            </div>
          </div>

          {/* Items Tree (Windowed Virtual List) */}
          {collectionExpanded && (
            <div className="flex flex-col">
              {filteredItems.length === 0 ? (
                <div className="px-8 py-3 text-white/30 text-[10px] italic ">
                  {searchQuery
                    ? "Nenhum objeto corresponde à busca."
                    : "Nenhum objeto na cena. Adicione pelo menu à esquerda."}
                </div>
              ) : (
                <div style={{ height: totalTreeHeight, position: "relative" }}>
                  <div style={{ transform: `translateY(${paddingTop}px)` }}>
                    {visibleRows.map((row) => {
                      if (row.kind === "item") {
                        return renderSingleItemRow(row.item, row.depth);
                      }
                      if (row.kind === "comp") {
                        return renderCompartmentRow(
                          row.item,
                          row.comp,
                          row.cIdx,
                          row.depth,
                          row.folderName
                        );
                      }

                      const node = row.node;
                      const folderDepth = row.depth || 0;
                      const folderPadClass = folderDepth >= 1 ? "pl-7" : "pl-3.5";
                      const isFolderExpanded = expandedFolders[node.id] !== false;
                      const folderItemIds = node.items.map((it) => it.id);
                      const isAllSelected =
                        folderItemIds.length > 0 &&
                        folderItemIds.every((id) => selectedIdsSet.has(id));
                      const isAnySelected =
                        !isAllSelected &&
                        folderItemIds.some(
                          (id) => selectedIdsSet.has(id) || id === selectedId
                        );
                      const allHidden =
                        node.items.length > 0 && node.items.every((it) => it.hidden);

                      return (
                        <div
                          key={row.key}
                          onClick={(e) => handleFolderClick(e, node)}
                          className={`h-[26px] group flex items-center justify-between ${folderPadClass} pr-2.5 cursor-pointer border-l-2 select-none ${isAllSelected
                            ? "bg-[#284968] text-white border-blue-400"
                            : isAnySelected
                              ? "bg-blue-500/10 text-white/90 border-blue-400/50"
                              : "hover:bg-white/[0.06] text-white/80 border-transparent"
                            }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFolderExpanded(node.id);
                              }}
                              className="pl-3.5 text-white/50 hover:text-white cursor-pointer"
                              title={isFolderExpanded ? "Recolher pasta" : "Expandir pasta"}
                            >
                              <Icon
                                icon={
                                  isFolderExpanded
                                    ? "akar-icons:chevron-down"
                                    : "akar-icons:chevron-right"
                                }
                                className="text-[13px]"
                              />
                            </button>

                            <Icon
                              icon={
                                isFolderExpanded
                                  ? "ant-design:folder-open-filled"
                                  : "ant-design:folder-filled"
                              }
                              className="text-blue-400 text-[17px] shrink-0"
                            />

                            {editingFolderId === node.id ? (
                              <input
                                type="text"
                                value={tempFolderName}
                                autoFocus
                                onClick={(e) => e.stopPropagation()}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => setTempFolderName(e.target.value)}
                                onBlur={() =>
                                  commitFolderName(node.id, node.name, node.items, node.type)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    commitFolderName(node.id, node.name, node.items, node.type);
                                  } else if (e.key === "Escape") {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setEditingFolderId(null);
                                  }
                                }}
                                className="bg-black/60 border border-blue-400/50 rounded px-1 py-0.5 text-[11px] text-white outline-none w-full"
                              />
                            ) : (
                              <span
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  startEditingFolder(node.id, node.name);
                                }}
                                title="Clique duas vezes para renomear a pasta"
                                className="truncate text-[11px] font-medium text-white/90 hover:underline"
                              >
                                {node.name}
                              </span>
                            )}

                            <span className="text-[11px] text-white/40 tabular-nums">
                              ({node.displayCount ?? node.items.length})
                            </span>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                startEditingFolder(node.id, node.name);
                              }}
                              className="p-1 rounded hover:bg-white/20 text-white/40 hover:text-white cursor-pointer"
                              title="Renomear pasta"
                            >
                              <Icon icon="lucide:pencil" className="text-[11px]" />
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFolderVisibility(node);
                              }}
                              className={`p-0.5 rounded hover:bg-white/20 cursor-pointer ${allHidden
                                ? "text-white/30"
                                : "text-white/70 hover:text-white"
                                }`}
                              title={
                                allHidden
                                  ? "Mostrar todos os itens da pasta"
                                  : "Ocultar todos os itens da pasta"
                              }
                            >
                              <Icon
                                icon={allHidden ? "carbon:view-off" : "carbon:view"}
                                className="text-[15px]"
                              />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

export default React.memo(TreeFolderSection);
