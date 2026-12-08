"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Search } from "@carbon/icons-react";
import {
  isGeneratedObjectCode,
  normalizeAddressFolderName,
} from "@/domain/warehouse/addressCodes";
import { isAddressItemType } from "@/domain/warehouse/modelCapabilities";
import { ChevronIcon, FolderIcon } from "./OutlinerIcons";
import {
  OutlinerCompartmentRow,
  OutlinerFolderRow,
  OutlinerItemRow,
} from "./OutlinerRowRenderers";
import { useOutlinerTree } from "./useOutlinerTree";

/**
 * SceneOutlinerPanel (Árvore hierárquica de coleções e objetos estilo Blender)
 */
function SceneOutlinerPanel({
  items = [],
  selectedId,
  selectedIds = [],
  onSelect,
  onSelectMultiple,
  onToggleVisibility,
  onUpdateName,
  onUpdateProps,
  onToggleMainFloor,
  projectName = "33",
  setProjectName = () => {},
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [collectionExpanded, setCollectionExpanded] = useState(true);
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(projectName || "33");
  const [editingItemId, setEditingItemId] = useState(null);
  const [tempItemName, setTempItemName] = useState("");
  const [editingCompKey, setEditingCompKey] = useState(null);
  const [tempCompName, setTempCompName] = useState("");
  const [expandedFolders, setExpandedFolders] = useState({});
  const [editingFolderId, setEditingFolderId] = useState(null);
  const [tempFolderName, setTempFolderName] = useState("");

  const treeContainerRef = useRef(null);
  const lastAnchorIdRef = useRef(null);
  const isShiftSelectingRef = useRef(false);
  const skipAutoExpandRef = useRef(false);
  const scrollRafRef = useRef(null);
  const pendingScrollTopRef = useRef(0);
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
      if (el.clientHeight) setViewportHeight(el.clientHeight);
    });
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect?.height) setViewportHeight(entry.contentRect.height);
      }
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    if (selectedId && !isShiftSelectingRef.current) {
      lastAnchorIdRef.current = selectedId;
    }
    isShiftSelectingRef.current = false;
  }, [selectedId]);

  const {
    currentPrefix,
    defaultAddrCode,
    filteredItems,
    totalTreeHeight,
    itemTopById,
    visibleRows,
    paddingTop,
    getFolderKey,
    getParentFolderKey,
  } = useOutlinerTree({
    items,
    projectName,
    searchQuery,
    expandedFolders,
    scrollTop,
    viewportHeight,
  });

  const latestItemsRef = useRef(items);
  const latestGetParentFolderKeyRef = useRef(getParentFolderKey);
  const latestItemTopByIdRef = useRef(itemTopById);

  useLayoutEffect(() => {
    latestItemsRef.current = items;
    latestGetParentFolderKeyRef.current = getParentFolderKey;
    latestItemTopByIdRef.current = itemTopById;
  }, [items, getParentFolderKey, itemTopById]);

  useEffect(() => {
    if (!selectedId) return;

    const targetItem = latestItemsRef.current.find((it) => it.id === selectedId);
    const parentKey = targetItem
      ? latestGetParentFolderKeyRef.current(targetItem)
      : null;

    const expandTimer = setTimeout(() => {
      setCollectionExpanded((prev) => (prev ? prev : true));
      if (skipAutoExpandRef.current) {
        skipAutoExpandRef.current = false;
        return;
      }
      if (parentKey) {
        setExpandedFolders((prev) => {
          if (prev[parentKey] === true) return prev;
          return { ...prev, [parentKey]: true };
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
        const nextTop = Math.max(0, absTop - 26);
        container.scrollTop = nextTop;
        setScrollTop(nextTop);
      } else if (absTop + 26 > curTop + curH - 4) {
        const nextTop = Math.max(0, absTop - curH + 52);
        container.scrollTop = nextTop;
        setScrollTop(nextTop);
      }
    }, 45);

    return () => {
      clearTimeout(expandTimer);
      clearTimeout(timer);
    };
  }, [selectedId]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const handleTreeScroll = useCallback((e) => {
    pendingScrollTopRef.current = e.currentTarget.scrollTop;
    if (scrollRafRef.current === null) {
      scrollRafRef.current = requestAnimationFrame(() => {
        scrollRafRef.current = null;
        setScrollTop(pendingScrollTopRef.current);
      });
    }
  }, []);

  const startEditingItem = useCallback((id, currentName) => {
    if (isGeneratedObjectCode(currentName)) return;
    setEditingItemId(id);
    setTempItemName(currentName || "");
  }, []);

  const cancelEditItem = useCallback(() => setEditingItemId(null), []);
  const cancelEditComp = useCallback(() => setEditingCompKey(null), []);
  const cancelEditFolder = useCallback(() => setEditingFolderId(null), []);

  const commitItemName = useCallback(
    (id, currentName) => {
      if (isGeneratedObjectCode(currentName)) {
        setEditingItemId(null);
        return;
      }
      const val = tempItemName.trim();
      if (val && val !== currentName) {
        onUpdateName?.(id, val);
      }
      setEditingItemId(null);
    },
    [tempItemName, onUpdateName]
  );

  const toggleFolderExpanded = useCallback((folderId) => {
    setExpandedFolders((prev) => ({
      ...prev,
      [folderId]: !prev[folderId],
    }));
  }, []);

  const startEditingFolder = useCallback((folderId, currentName) => {
    setEditingFolderId(folderId);
    setTempFolderName(currentName || "");
  }, []);

  const commitFolderName = useCallback(
    (folderId, currentName, folderItems, nodeType = "folder") => {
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
    },
    [
      tempFolderName,
      items,
      getParentFolderKey,
      getFolderKey,
      onUpdateProps,
      currentPrefix,
    ]
  );

  const startEditingComp = useCallback((itemId, compIdx, currentDisplayName) => {
    setEditingCompKey(`${itemId}-${compIdx}`);
    setTempCompName(currentDisplayName || "");
  }, []);

  const commitCompName = useCallback(
    (item, compIdx, folderName) => {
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
    },
    [tempCompName, onUpdateProps]
  );

  const handleItemClick = useCallback(
    (e, clickedId) => {
      if (e.shiftKey) {
        e.preventDefault();
        isShiftSelectingRef.current = true;

        const anchorId =
          lastAnchorIdRef.current &&
          filteredItems.some((it) => it.id === lastAnchorIdRef.current)
            ? lastAnchorIdRef.current
            : selectedId && filteredItems.some((it) => it.id === selectedId)
              ? selectedId
              : null;

        if (!anchorId) {
          lastAnchorIdRef.current = clickedId;
          if (onSelectMultiple) onSelectMultiple([clickedId]);
          else onSelect?.(clickedId, false);
          return;
        }

        const fromIndex = filteredItems.findIndex((it) => it.id === anchorId);
        const toIndex = filteredItems.findIndex((it) => it.id === clickedId);
        if (fromIndex !== -1 && toIndex !== -1) {
          const start = Math.min(fromIndex, toIndex);
          const end = Math.max(fromIndex, toIndex);
          const rangeIds = filteredItems.slice(start, end + 1).map((it) => it.id);
          if (onSelectMultiple) onSelectMultiple(rangeIds);
          else onSelect?.(rangeIds);
        }
      } else if (e.ctrlKey || e.metaKey) {
        lastAnchorIdRef.current = clickedId;
        onSelect?.(clickedId, true);
      } else {
        lastAnchorIdRef.current = clickedId;
        if (onSelectMultiple) onSelectMultiple([clickedId]);
        else onSelect?.(clickedId, false);
      }
    },
    [filteredItems, selectedId, onSelectMultiple, onSelect]
  );

  const handleFolderClick = useCallback(
    (e, folderNode) => {
      skipAutoExpandRef.current = true;
      const folderItemIds = folderNode.items.map((it) => it.id);
      if (e.shiftKey) {
        e.preventDefault();
        const nextSelection = Array.from(
          new Set([...(selectedIds || []), ...folderItemIds])
        );
        if (onSelectMultiple) onSelectMultiple(nextSelection);
        else onSelect?.(nextSelection);
      } else if (e.ctrlKey || e.metaKey) {
        const allSelected = folderItemIds.every((id) => selectedIds?.includes(id));
        const nextSelection = allSelected
          ? (selectedIds || []).filter((id) => !folderItemIds.includes(id))
          : Array.from(new Set([...(selectedIds || []), ...folderItemIds]));
        if (onSelectMultiple) onSelectMultiple(nextSelection);
        else onSelect?.(nextSelection);
      } else if (onSelectMultiple) {
        onSelectMultiple(folderItemIds);
      } else {
        onSelect?.(folderItemIds);
      }
    },
    [selectedIds, onSelectMultiple, onSelect]
  );

  const toggleFolderVisibility = useCallback(
    (folderNode) => {
      onToggleVisibility?.(folderNode.items.map((it) => it.id));
    },
    [onToggleVisibility]
  );

  return (
    <aside className="w-full flex-1 min-h-0 flex flex-col select-none overflow-hidden">
      <div className="h-full flex flex-col bg-[#1e1e21] overflow-hidden">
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

        <div
          ref={treeContainerRef}
          onScroll={handleTreeScroll}
          className="flex-1 min-h-0 overflow-y-auto text-[11px] py-1 select-none"
        >
          <div className="flex items-center justify-between px-2.5 py-1 text-white/70 hover:bg-white/[0.03]">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setCollectionExpanded(!collectionExpanded)}
                className="p-0.5 text-white/50 hover:text-white cursor-pointer"
                title={collectionExpanded ? "Recolher" : "Expandir"}
              >
                <ChevronIcon open={collectionExpanded} className="text-white" />
              </button>
              <button
                type="button"
                onClick={() => setCollectionExpanded(!collectionExpanded)}
                className="text-blue-400 shrink-0 cursor-pointer flex items-center"
                title={collectionExpanded ? "Recolher" : "Expandir"}
              >
                <FolderIcon open={collectionExpanded} />
              </button>
              {isEditingName ? (
                <input
                  type="text"
                  value={tempName}
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setTempName(e.target.value)}
                  onBlur={() => {
                    const val =
                      tempName.trim().replace(/\.glb$/i, "").trim() || "33";
                    setProjectName(val);
                    setIsEditingName(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const val =
                        tempName.trim().replace(/\.glb$/i, "").trim() || "33";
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

          {collectionExpanded && (
            <div className="flex flex-col">
              {filteredItems.length === 0 ? (
                <div className="px-8 py-3 text-white/30 text-[10px] italic">
                  {searchQuery
                    ? "Nenhum objeto corresponde à busca."
                    : "Nenhum objeto na cena. Adicione pelo menu à esquerda."}
                </div>
              ) : (
                <div style={{ height: totalTreeHeight, position: "relative" }}>
                  <div
                    style={{
                      transform: `translateY(${paddingTop}px)`,
                      willChange: "transform",
                      contain: "layout style",
                    }}
                  >
                    {visibleRows.map((row) => {
                      if (row.kind === "item") {
                        const isSelected =
                          selectedIdsSet.size > 0
                            ? selectedIdsSet.has(row.item.id)
                            : row.item.id === selectedId;
                        return (
                          <OutlinerItemRow
                            key={row.key}
                            item={row.item}
                            depth={row.depth}
                            isSelected={isSelected}
                            isEditing={editingItemId === row.item.id}
                            tempName={tempItemName}
                            setTempName={setTempItemName}
                            onClickItem={handleItemClick}
                            onStartEdit={startEditingItem}
                            onCommitEdit={commitItemName}
                            onCancelEdit={cancelEditItem}
                            onToggleMainFloor={onToggleMainFloor}
                            onToggleVisibility={onToggleVisibility}
                          />
                        );
                      }

                      if (row.kind === "comp") {
                        const isSelected =
                          selectedIdsSet.size > 0
                            ? selectedIdsSet.has(row.item.id)
                            : row.item.id === selectedId;
                        return (
                          <OutlinerCompartmentRow
                            key={row.key}
                            item={row.item}
                            comp={row.comp}
                            cIdx={row.cIdx}
                            depth={row.depth}
                            resolvedFolder={row.folderName || defaultAddrCode}
                            isSelected={isSelected}
                            isEditing={
                              editingCompKey === `${row.item.id}-${row.cIdx}`
                            }
                            tempCompName={tempCompName}
                            setTempCompName={setTempCompName}
                            onClickItem={handleItemClick}
                            onStartEditComp={startEditingComp}
                            onCommitComp={commitCompName}
                            onCancelEditComp={cancelEditComp}
                            onToggleVisibility={onToggleVisibility}
                          />
                        );
                      }

                      const node = row.node;
                      const nodeItems = node.items;
                      let isAllSelected = nodeItems.length > 0;
                      let isAnySelected = false;
                      let allHidden = nodeItems.length > 0;
                      for (let i = 0; i < nodeItems.length; i++) {
                        const it = nodeItems[i];
                        const sel = selectedIdsSet.has(it.id) || it.id === selectedId;
                        if (sel) isAnySelected = true;
                        else isAllSelected = false;
                        if (!it.hidden) allHidden = false;
                      }
                      if (isAllSelected) isAnySelected = false;

                      return (
                        <OutlinerFolderRow
                          key={row.key}
                          node={node}
                          depth={row.depth || 0}
                          isExpanded={expandedFolders[node.id] === true}
                          isAllSelected={isAllSelected}
                          isAnySelected={isAnySelected}
                          allHidden={allHidden}
                          isEditing={editingFolderId === node.id}
                          tempFolderName={tempFolderName}
                          setTempFolderName={setTempFolderName}
                          onClickFolder={handleFolderClick}
                          onToggleExpand={toggleFolderExpanded}
                          onStartEditFolder={startEditingFolder}
                          onCommitFolder={commitFolderName}
                          onCancelEditFolder={cancelEditFolder}
                          onToggleVisibility={toggleFolderVisibility}
                        />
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

export default React.memo(SceneOutlinerPanel);
