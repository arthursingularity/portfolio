"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { getDefaultAddressCode } from "@/domain/warehouse/addressCodes";
import {
  BATCHED_ITEM_TYPES,
  isAddressItemType,
} from "@/domain/warehouse/modelCapabilities";
import CubeModel from "../models/CubeModel";
import JoinedCompositeModel from "../models/JoinedCompositeModel";
import MetalBarModel from "../models/MetalBarModel";
import PalletRackModel from "../models/PalletRackModel";
import WallModel from "../models/WallModel";
import WarehouseFloorModel from "../models/WarehouseFloorModel";
import WorkstationTableModel from "../models/WorkstationTableModel";
import HookCrateStackModel from "../models/crates/HookCrateStackModel";
import UlmaMediumStackModel from "../models/crates/UlmaMediumStackModel";
import UlmaThinStackModel from "../models/crates/UlmaThinStackModel";
import ItemBoundingBox from "./gizmos/ItemBoundingBox";

function SceneObjectNode({
  item,
  isSelected,
  isHovered: isHoveredProp,
  onPointerOverItem,
  onPointerOutItem,
  onSelect,
  onUpdateProps,
  onSetOrbitEnabled,
  targetRegistryRef,
  isModalGrab = false,
  justFinishedBoxDragRef,
  isTransforming = false,
  isTransformingRef = null,
  justFinishedTransformRef = null,
  projectName = "33",
  palletItems = undefined,
}) {
  const [target, setTarget] = useState(null);
  const [localHovered, setLocalHovered] = useState(false);

  const isBatched = BATCHED_ITEM_TYPES.has(item.type);
  const isHoverBlocked = Boolean(isTransforming) || Boolean(isModalGrab);

  const isHovered = !isHoverBlocked
    ? isHoveredProp !== undefined
      ? isHoveredProp
      : localHovered
    : false;

  const setTargetCallback = useCallback(
    (node) => {
      if (node) {
        setTarget((prev) => (prev !== node ? node : prev));
        if (targetRegistryRef) {
          targetRegistryRef.current[item.id] = node;
        }
      } else if (targetRegistryRef) {
        delete targetRegistryRef.current[item.id];
      }
    },
    [item.id, targetRegistryRef]
  );

  useEffect(() => {
    if (target) {
      target.position.set(...item.position);
      target.rotation.set(...item.rotation);
      if (item.scale) {
        target.scale.set(...item.scale);
      } else {
        target.scale.set(1, 1, 1);
      }
    }
  }, [item.position, item.rotation, item.scale, target]);

  const defaultAddressCode = getDefaultAddressCode(projectName);

  const userData = useMemo(
    () => ({
      itemId: item.id,
      itemType: item.type,
      isBatched,
      addressCode: isAddressItemType(item.type)
        ? item.folderName || item.props?.folderName || defaultAddressCode
        : null,
      folderName: isAddressItemType(item.type)
        ? item.folderName || item.props?.folderName || defaultAddressCode
        : null,
      folderId: isAddressItemType(item.type)
        ? item.folderId || item.props?.folderId || `folder_addr_${item.id}`
        : null,
      parentFolderId: item.parentFolderId || item.props?.parentFolderId || null,
      parentFolderName: item.parentFolderName || item.props?.parentFolderName || null,
    }),
    [
      item.id,
      item.type,
      item.folderName,
      item.folderId,
      item.parentFolderId,
      item.parentFolderName,
      item.props?.folderName,
      item.props?.folderId,
      item.props?.parentFolderId,
      item.props?.parentFolderName,
      isBatched,
      defaultAddressCode,
    ]
  );

  const renderModel = () => {
    if (isBatched) return null;

    switch (item.type) {
      case "floor":
        return (
          <WarehouseFloorModel
            {...item.props}
            itemId={item.id}
            onUpdateProps={onUpdateProps}
            onSetOrbitEnabled={onSetOrbitEnabled}
          />
        );
      case "wall":
        return <WallModel {...item.props} />;
      case "bar":
        return <MetalBarModel {...item.props} />;
      case "cube":
        return <CubeModel {...item.props} />;
      case "table":
        return <WorkstationTableModel {...item.props} />;
      case "rack":
        return (
          <PalletRackModel
            {...item.props}
            rackId={item.id}
            rackPosition={item.position}
            rackRotation={item.rotation}
            pallets={palletItems}
          />
        );
      case "joined":
        return <JoinedCompositeModel {...item.props} />;
      case "ulma_m":
        return (
          <UlmaMediumStackModel
            {...item.props}
            itemId={item.id}
            modelId={item.id}
            position={item.position}
          />
        );
      case "ulma_p":
        return (
          <UlmaThinStackModel
            {...item.props}
            itemId={item.id}
            modelId={item.id}
            position={item.position}
          />
        );
      case "caixa_gancho":
        return (
          <HookCrateStackModel
            {...item.props}
            itemId={item.id}
            modelId={item.id}
            position={item.position}
          />
        );
      default:
        return null;
    }
  };

  if (item.hidden) return null;

  return (
    <group
      ref={setTargetCallback}
      name={item.name || item.type}
      userData={userData}
      onClick={
        isBatched
          ? undefined
          : (e) => {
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
              e.stopPropagation();
              onSelect(item.id, e.shiftKey || e.ctrlKey || e.metaKey);
            }
      }
      onPointerOver={
        isBatched
          ? undefined
          : (e) => {
              if (isHoverBlocked || justFinishedBoxDragRef?.current) return;
              if (!item.props?.markingMode) {
                e.stopPropagation();
                onPointerOverItem?.(item.id);
                setLocalHovered(true);
                document.body.style.cursor = "pointer";
              }
            }
      }
      onPointerOut={
        isBatched
          ? undefined
          : () => {
              if (isHoverBlocked || justFinishedBoxDragRef?.current) {
                setLocalHovered(false);
                return;
              }
              if (!item.props?.markingMode) {
                onPointerOutItem?.(item.id);
                setLocalHovered(false);
                document.body.style.cursor = "default";
              }
            }
      }
    >
      {renderModel()}

      {(isHovered || isSelected) && target && !item.props?.markingMode && (
        <ItemBoundingBox
          target={target}
          item={item}
          itemProps={item.props}
          color="#38bdf8"
        />
      )}
    </group>
  );
}

export default React.memo(SceneObjectNode);
