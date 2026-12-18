"use client";

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { getDefaultAddressCode } from "@/domain/warehouse/addressCodes";
import {
  BATCHED_ITEM_TYPES,
  isAddressItemType,
} from "@/domain/warehouse/modelCapabilities";
import CounterbalanceForkliftModel from "../models/CounterbalanceForkliftModel";
import CubeModel from "../models/CubeModel";
import ElectricChargerModel from "../models/ElectricChargerModel";
import ElectricForkliftModel from "../models/ElectricForkliftModel";
import GirafaAzulModel from "../models/GirafaAzulModel";
import JoinedCompositeModel from "../models/JoinedCompositeModel";
import MetalBarModel from "../models/MetalBarModel";
import PalletRackModel from "../models/PalletRackModel";
import IndustrialWallModel from "../models/IndustrialWallModel";
import WallModel from "../models/WallModel";
import WarehouseFloorModel from "../models/WarehouseFloorModel";
import WorkstationTableModel from "../models/WorkstationTableModel";
import HookCrateStackModel from "../models/crates/HookCrateStackModel";
import UlmaMediumStackModel from "../models/crates/UlmaMediumStackModel";
import UlmaThinStackModel from "../models/crates/UlmaThinStackModel";

function SceneObjectNode({
  item,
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
  const targetRef = useRef(null);

  const isBatched = BATCHED_ITEM_TYPES.has(item.type);
  const isHoverBlocked = Boolean(isTransforming) || Boolean(isModalGrab);

  const setTargetCallback = useCallback(
    (node) => {
      targetRef.current = node;
      if (node) {
        node.position.set(...item.position);
        node.rotation.set(...item.rotation);
        if (item.scale) {
          node.scale.set(...item.scale);
        } else {
          node.scale.set(1, 1, 1);
        }
        if (targetRegistryRef) {
          targetRegistryRef.current[item.id] = node;
        }
      } else if (targetRegistryRef) {
        delete targetRegistryRef.current[item.id];
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, targetRegistryRef]
  );

  useEffect(() => {
    const target = targetRef.current;
    if (target) {
      target.position.set(...item.position);
      target.rotation.set(...item.rotation);
      if (item.scale) {
        target.scale.set(...item.scale);
      } else {
        target.scale.set(1, 1, 1);
      }
    }
  }, [item.position, item.rotation, item.scale]);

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
      case "industrial_wall":
        return <IndustrialWallModel {...item.props} />;
      case "bar":
        return <MetalBarModel {...item.props} />;
      case "cube":
        return <CubeModel {...item.props} />;
      case "table":
        return <WorkstationTableModel {...item.props} />;
      case "electric_forklift":
      case "forklift":
        return <ElectricForkliftModel {...item.props} />;
      case "counterbalance_forklift":
        return <CounterbalanceForkliftModel {...item.props} />;
      case "girafa_azul":
        return <GirafaAzulModel {...item.props} />;
      case "electric_charger":
        return <ElectricChargerModel {...item.props} />;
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
                document.body.style.cursor = "pointer";
              }
            }
      }
      onPointerOut={
        isBatched
          ? undefined
          : () => {
              if (isHoverBlocked || justFinishedBoxDragRef?.current) {
                return;
              }
              if (!item.props?.markingMode) {
                onPointerOutItem?.(item.id);
                document.body.style.cursor = "default";
              }
            }
      }
    >
      {renderModel()}
    </group>
  );
}

export default React.memo(SceneObjectNode);
