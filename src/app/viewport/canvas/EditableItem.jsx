"use client";

import React, { useRef, useEffect, useState, useCallback, useMemo } from "react";
import FloorModel from "../models/FloorModel";
import WallModel from "../models/WallModel";
import BarModel from "../models/BarModel";
import CubeModel from "../models/CubeModel";
import TableModel from "../models/TableModel";
import RackModel from "../models/RackModel";
import JoinedModel from "../models/JoinedModel";
import UlmaMModel from "../models/UlmaMModel";
import UlmaPModel from "../models/UlmaPModel";
import CaixaGancho from "../models/CaixaGancho";
import HoverBoundingBox from "./helpers/HoverBoundingBox";
import { BATCHED_ITEM_TYPES } from "./InstancedSceneBatcher";
import { getDefaultAddressCode, isAddressItemType } from "../state/sectorState";

function EditableItem({
  item,
  isSelected,
  isHovered: isHoveredProp,
  onPointerOverItem,
  onPointerOutItem,
  onSelect,
  onUpdateProps,
  targetRegistryRef,
  isModalGrab = false,
  orbitControlsRef,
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

  // Mantém posição, rotação e escala do grupo ancorado sincronizados com o estado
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
      parentFolderId:
        item.parentFolderId || item.props?.parentFolderId || null,
      parentFolderName:
        item.parentFolderName || item.props?.parentFolderName || null,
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
    // Modelos 'drawer_g', 'box' e 'pallet' são renderizados pelo InstancedSceneBatcher
    if (isBatched) return null;

    switch (item.type) {
      case "floor":
        return (
          <FloorModel
            {...item.props}
            itemId={item.id}
            onUpdateProps={onUpdateProps}
            orbitControlsRef={orbitControlsRef}
          />
        );
      case "wall":
        return <WallModel {...item.props} />;
      case "bar":
        return <BarModel {...item.props} />;
      case "cube":
        return <CubeModel {...item.props} />;
      case "table":
        return <TableModel {...item.props} />;
      case "rack":
        return (
          <RackModel
            {...item.props}
            rackId={item.id}
            rackPosition={item.position}
            rackRotation={item.rotation}
            pallets={palletItems}
          />
        );
      case "joined":
        return <JoinedModel {...item.props} />;
      case "ulma_m":
        return (
          <UlmaMModel
            {...item.props}
            itemId={item.id}
            modelId={item.id}
            position={item.position}
          />
        );
      case "ulma_p":
        return (
          <UlmaPModel
            {...item.props}
            itemId={item.id}
            modelId={item.id}
            position={item.position}
          />
        );
      case "caixa_gancho":
        return (
          <CaixaGancho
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
              if (isHoverBlocked || justFinishedBoxDragRef?.current) {
                return;
              }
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

      {/* 3D Blue Bounding Box Outline on Hover or when Selected (hides during floor marking mode) */}
      {(isHovered || isSelected) && target && !item.props?.markingMode && (
        <HoverBoundingBox
          target={target}
          item={item}
          itemProps={item.props}
          color="#38bdf8"
        />
      )}
    </group>
  );
}

export default React.memo(EditableItem);
