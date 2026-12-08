"use client";

import { useCallback, useMemo } from "react";
import {
  getDefaultAddressCode,
  getProjectAddressPrefix,
  normalizeAddressFolderName,
} from "@/domain/warehouse/addressCodes";
import { isAddressItemType } from "@/domain/warehouse/modelCapabilities";

export function getOutlinerFolderKey(item) {
  if (!item || !isAddressItemType(item.type)) return null;
  return item.folderId || item.props?.folderId || `folder_addr_${item.id}`;
}

export function getOutlinerParentFolderKey(item) {
  if (!item) return null;
  return item.parentFolderId || item.props?.parentFolderId || null;
}

/**
 * Constrói árvore hierárquica do Outliner, aplica filtro e achata em linhas virtualizadas.
 */
export function useOutlinerTree({
  items,
  projectName,
  searchQuery,
  expandedFolders,
  scrollTop,
  viewportHeight,
}) {
  const currentPrefix = useMemo(
    () => getProjectAddressPrefix(projectName),
    [projectName]
  );
  const defaultAddrCode = useMemo(
    () => getDefaultAddressCode(projectName),
    [projectName]
  );

  const getFolderKey = useCallback((item) => getOutlinerFolderKey(item), []);
  const getParentFolderKey = useCallback(
    (item) => getOutlinerParentFolderKey(item),
    []
  );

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

  const treeNodes = useMemo(() => {
    const nodes = [];
    const seenParents = new Map();
    const seenFolders = new Map();

    filteredItems.forEach((item) => {
      const parentKey = getParentFolderKey(item);
      const folderKey = getFolderKey(item);

      if (!folderKey) {
        nodes.push({ type: "item", id: item.id, item });
        return;
      }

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

  const { flatRows, totalTreeHeight, itemTopById } = useMemo(() => {
    const rows = [];
    const topMap = new Map();
    let y = 0;
    const ROW_H = 26;

    const pushItemRows = (item, depth, folderName) => {
      const hasSplitVagas =
        item.type === "drawer_g" &&
        Array.isArray(item.props?.compartments) &&
        item.props.compartments.length >= 2;

      if (hasSplitVagas) {
        item.props.compartments.forEach((comp, cIdx) => {
          if (cIdx === 0 && !topMap.has(item.id)) topMap.set(item.id, y);
          rows.push({
            key: `comp-${item.id}-${comp.id || cIdx}`,
            kind: "comp",
            item,
            comp,
            cIdx,
            folderName: folderName || defaultAddrCode,
            depth,
            top: y,
            height: ROW_H,
          });
          y += ROW_H;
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
        height: ROW_H,
      });
      y += ROW_H;
    };

    for (let i = 0; i < treeNodes.length; i++) {
      const node = treeNodes[i];
      if (node.type === "item") {
        pushItemRows(node.item, 0, null);
      } else if (node.type === "parentFolder") {
        const parentTop = y;
        rows.push({
          key: `parent-${node.id}`,
          kind: "folder",
          node,
          depth: 0,
          top: parentTop,
          height: ROW_H,
        });
        y += ROW_H;

        if (expandedFolders[node.id] === true) {
          for (let c = 0; c < node.children.length; c++) {
            const childFolder = node.children[c];
            const childTop = y;
            rows.push({
              key: `folder-${childFolder.id}`,
              kind: "folder",
              node: childFolder,
              depth: 1,
              top: childTop,
              height: ROW_H,
            });
            y += ROW_H;

            if (expandedFolders[childFolder.id] === true) {
              for (let j = 0; j < childFolder.items.length; j++) {
                pushItemRows(childFolder.items[j], 2, childFolder.name);
              }
            } else {
              for (let j = 0; j < childFolder.items.length; j++) {
                const it = childFolder.items[j];
                if (!topMap.has(it.id)) topMap.set(it.id, childTop);
              }
            }
          }
        } else {
          for (let j = 0; j < node.items.length; j++) {
            const it = node.items[j];
            if (!topMap.has(it.id)) topMap.set(it.id, parentTop);
          }
        }
      } else {
        const folderTop = y;
        rows.push({
          key: `folder-${node.id}`,
          kind: "folder",
          node,
          depth: 0,
          top: folderTop,
          height: ROW_H,
        });
        y += ROW_H;

        if (expandedFolders[node.id] === true) {
          for (let j = 0; j < node.items.length; j++) {
            pushItemRows(node.items[j], 1, node.name);
          }
        } else {
          for (let j = 0; j < node.items.length; j++) {
            const it = node.items[j];
            if (!topMap.has(it.id)) topMap.set(it.id, folderTop);
          }
        }
      }
    }

    return { flatRows: rows, totalTreeHeight: y, itemTopById: topMap };
  }, [treeNodes, expandedFolders, defaultAddrCode]);

  const { visibleRows, paddingTop } = useMemo(() => {
    if (flatRows.length === 0) return { visibleRows: [], paddingTop: 0 };
    const ROOT_HEADER_H = 28;
    const overscan = 160;
    const viewMin = Math.max(0, scrollTop - ROOT_HEADER_H - overscan);
    const viewMax = scrollTop - ROOT_HEADER_H + viewportHeight + overscan;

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

  return {
    currentPrefix,
    defaultAddrCode,
    filteredItems,
    totalTreeHeight,
    itemTopById,
    visibleRows,
    paddingTop,
    getFolderKey,
    getParentFolderKey,
  };
}
