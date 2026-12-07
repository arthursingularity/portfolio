"use client";

import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { getDefaultAddressCode } from "@/domain/warehouse/addressCodes";
import { populateBatchedExportGroup } from "./glbBatchPopulator";
import { collapseGroupToSingleMesh } from "./glbMeshConsolidator";

/**
 * Cria um clone limpo do grupo da cena para exportação GLTF/GLB.
 * Remove helpers exclusivos do editor e embute os metadados completos do projeto.
 */
function createCleanExportGroup(exportGroup, customName = "SetorPrincipal", projectData = null) {
  const cleanRoot = new THREE.Group();
  cleanRoot.name = customName;

  const itemsById = new Map();
  if (projectData && typeof projectData === "object" && Array.isArray(projectData.items)) {
    projectData.items.forEach((it) => {
      if (it?.id) itemsById.set(it.id, it);
    });
  }

  if (projectData) {
    const serialized =
      typeof projectData === "string" ? projectData : JSON.stringify(projectData);
    cleanRoot.userData.sectorStudioProject = serialized;

    const metaNode = new THREE.Object3D();
    metaNode.name = "__sectorStudioMetadata";
    metaNode.userData = {
      sectorStudioProject: serialized,
    };
    cleanRoot.add(metaNode);
  }

  if (!exportGroup || !exportGroup.children) {
    return cleanRoot;
  }

  const parentGroupsMap = new Map();

  exportGroup.children.forEach((child) => {
    if (
      child.isTransformControls ||
      child.type === "TransformControlsPlane" ||
      child.name?.startsWith("__helper") ||
      child.userData?.isHelper
    ) {
      return;
    }

    try {
      const cloned = child.clone(true);

      const toRemove = [];
      cloned.traverse((node) => {
        if (
          node.name?.startsWith("__helper") ||
          node.userData?.isHelper ||
          node.isTransformControls ||
          node.type === "TransformControlsPlane"
        ) {
          toRemove.push(node);
        }
      });
      toRemove.forEach((node) => {
        if (node.parent) node.parent.remove(node);
      });

      if (cloned.userData?.isBatched && cloned.userData?.itemId) {
        const sourceItem = itemsById.get(cloned.userData.itemId);
        if (sourceItem) {
          populateBatchedExportGroup(cloned, sourceItem);
        }
      }

      const isAddressModel =
        ["box", "drawer_g", "pallet"].includes(cloned.userData?.itemType) ||
        Boolean(cloned.userData?.addressCode);

      const fallbackAddressCode = getDefaultAddressCode(projectData?.projectName);
      const addressName = isAddressModel
        ? cloned.userData?.addressCode || cloned.userData?.folderName || fallbackAddressCode
        : null;

      const worldPos = cloned.position.clone();
      const worldRot = cloned.rotation.clone();
      const worldScale = cloned.scale.clone();

      cloned.position.set(0, 0, 0);
      cloned.rotation.set(0, 0, 0);
      cloned.scale.set(1, 1, 1);

      const consolidated = collapseGroupToSingleMesh(cloned, cloned.name);
      const modelNode = consolidated || cloned;

      if (addressName) {
        const addressGroup = new THREE.Group();
        addressGroup.name = addressName;
        addressGroup.userData = {
          addressCode: addressName,
          folderName: addressName,
          isAddressFolder: true,
          itemId: cloned.userData?.itemId,
        };

        addressGroup.position.copy(worldPos);
        addressGroup.rotation.copy(worldRot);
        addressGroup.scale.copy(worldScale);

        modelNode.position.set(0, 0, 0);
        modelNode.rotation.set(0, 0, 0);
        modelNode.scale.set(1, 1, 1);
        addressGroup.add(modelNode);

        const pId = cloned.userData?.parentFolderId;
        const pName = cloned.userData?.parentFolderName;
        if (pId && pName) {
          let pGroup = parentGroupsMap.get(pId);
          if (!pGroup) {
            pGroup = new THREE.Group();
            pGroup.name = pName;
            pGroup.userData = {
              isMultiplicationFolder: true,
              parentFolderId: pId,
              parentFolderName: pName,
            };
            parentGroupsMap.set(pId, pGroup);
            cleanRoot.add(pGroup);
          }
          pGroup.add(addressGroup);
        } else {
          cleanRoot.add(addressGroup);
        }
      } else {
        modelNode.position.copy(worldPos);
        modelNode.rotation.copy(worldRot);
        modelNode.scale.copy(worldScale);
        cleanRoot.add(modelNode);
      }
    } catch (err) {
      console.warn("Aviso ao clonar objeto para exportação:", err);
    }
  });

  return cleanRoot;
}

/**
 * Exporta o grupo da cena 3D para ArrayBuffer GLB binário com metadados embutidos.
 */
export function exportToGlbBuffer(exportGroup, options = {}) {
  return new Promise((resolve, reject) => {
    try {
      const cleanRoot = createCleanExportGroup(
        exportGroup,
        options.name || "SetorPrincipal",
        options.projectData || null
      );

      const exporter = new GLTFExporter();
      exporter.parse(
        cleanRoot,
        (glbArrayBuffer) => resolve(glbArrayBuffer),
        (error) => {
          console.error("Erro no GLTFExporter:", error);
          reject(error);
        },
        {
          binary: true,
          onlyVisible: true,
          embedImages: true,
        }
      );
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Exporta o cenário em .glb, inicia download no navegador e sincroniza cópia em /public/models.
 */
export async function saveSectorGlb({
  exportGroup,
  filename = "33.glb",
  projectData = null,
}) {
  let cleanName = String(filename).trim();
  if (!cleanName || cleanName === "File name") {
    cleanName = "33.glb";
  }
  if (!cleanName.toLowerCase().endsWith(".glb")) {
    cleanName += ".glb";
  }

  const glbBuffer = await exportToGlbBuffer(exportGroup, {
    name: cleanName.replace(/\.glb$/i, ""),
    projectData,
  });

  const blob = new Blob([glbBuffer], { type: "model/gltf-binary" });

  if (typeof window !== "undefined") {
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = cleanName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 2000);
  }

  let result = { success: true, filename: cleanName };
  try {
    const formData = new FormData();
    formData.append("file", blob, cleanName);
    formData.append("filename", cleanName);

    const response = await fetch("/api/save-model", {
      method: "POST",
      body: formData,
    });
    if (response.ok) {
      result = await response.json();
    }
  } catch (err) {
    console.warn("Aviso ao sincronizar cópia em /public/models:", err);
  }

  return result;
}
