"use client";

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  DRAWER_G_CONFIG,
  getDrawerGeometries,
  getDrawerLayoutMode,
} from "../models/DrawerGModel";
import {
  getCachedBoxCrateGeometry,
  getCachedBoxPlacaGeometry,
  getCachedBoxSteelGeometry,
  getBoxLayoutData,
} from "../models/BoxModel";
import {
  PALLET_WIDTH,
  PALLET_DEPTH,
  PALLET_HEIGHT,
  getCachedPalletBaseGeometry,
  getCachedPalletplasticaGeometries,
  getPalletplasticaLayout,
} from "../models/PalletModel";
import {
  getCachedUlmaMGeometry,
  getUlmaMLayout,
  ROTACAO_PADRAO_Y as ULMA_M_ROT_Y,
} from "../models/UlmaMModel";
import {
  getCachedUlmaPGeometry,
  getUlmaPLayout,
  ROTACAO_PADRAO_Y as ULMA_P_ROT_Y,
} from "../models/UlmaPModel";
import {
  getCachedCaixaGanchoGeometry,
  getCaixaGanchoLayout,
  ORIENTACAO as CAIXA_GANCHO_DEFAULT_ORIENT,
} from "../models/CaixaGancho";
import { DEFAULT_BOX_COLOR, resolveSeedBase } from "../models/boxConfig";
import { getSharedStandardMaterial } from "../models/materialCache";
import { getDefaultAddressCode } from "./sectorState";

/**
 * Constrói os meshes padrão glTF 2.0 dentro de um grupo clonado para itens renderizados via InstancedSceneBatcher.
 * Reutiliza geometrias e materiais cacheados para que o GLTFExporter dedupliche tudo e mantenha o .glb leve.
 */
function populateBatchedExportGroup(targetGroup, item) {
  if (!targetGroup || !item) return;
  const props = item.props || {};

  if (item.type === "drawer_g") {
    const cfg = DRAWER_G_CONFIG;
    const scaleFactor = Math.max(0.01, (Number(cfg.tamanho) || 10) / 10);
    const effectiveLegH = cfg.hasFeet ? Math.max(0.005, Number(cfg.legHeight) || 0.04) : 0;
    const geos = getDrawerGeometries(props.dividerDimensions);
    const isIndividualTier = props.tierIndex !== undefined;
    const numDrawers = Math.min(5, Math.max(1, Number(props.quantity ?? props.levels) || 5));
    const tiers = isIndividualTier
      ? [Number(props.tierIndex)]
      : Array.from({ length: numDrawers }, (_, idx) => idx);
    const shouldRenderBase = !isIndividualTier || Number(props.tierIndex) === 0;
    const layoutMode = getDrawerLayoutMode(props);

    const drawerMat = getSharedStandardMaterial({
      color: props.color || "#26272B",
      roughness: 0.42,
      metalness: 0.1,
    });
    const cageMat = getSharedStandardMaterial({
      color: props.cageColor || "#ff6600",
      roughness: 0.38,
      metalness: 0.2,
    });
    const plateMat = getSharedStandardMaterial({
      color: props.plateColor || "#DBDBDB",
      roughness: 0.45,
      metalness: 0.12,
    });
    const woodMat = getSharedStandardMaterial({
      color: "#c19a6b",
      roughness: 0.68,
      metalness: 0.05,
    });

    const scaleGroup = new THREE.Group();
    scaleGroup.scale.set(scaleFactor, scaleFactor, scaleFactor);

    if (shouldRenderBase && geos.legsGeo) {
      scaleGroup.add(new THREE.Mesh(geos.legsGeo, cageMat));
    }
    if (shouldRenderBase) {
      const baseMesh = new THREE.Mesh(geos.basePlateGeo, plateMat);
      baseMesh.position.set(0, effectiveLegH + geos.plateThickness / 2, 0);
      scaleGroup.add(baseMesh);
    }

    for (let t = 0; t < tiers.length; t++) {
      const i = tiers[t];
      const Yi = effectiveLegH + i * geos.tierStep;

      const drawerMesh = new THREE.Mesh(geos.drawerBodyGeo, drawerMat);
      drawerMesh.position.set(0, Yi + geos.barSize, 0);
      scaleGroup.add(drawerMesh);

      const cageMesh = new THREE.Mesh(geos.cageFrameGeo, cageMat);
      cageMesh.position.set(0, Yi, 0);
      scaleGroup.add(cageMesh);

      const ceilMesh = new THREE.Mesh(geos.ceilingPlateGeo, plateMat);
      ceilMesh.position.set(0, Yi + geos.cageH + geos.plateThickness / 2, 0);
      scaleGroup.add(ceilMesh);

      if (layoutMode === "1_div" && geos.dividerLongGeo) {
        const divM = new THREE.Mesh(geos.dividerLongGeo, woodMat);
        divM.position.set(0, Yi + geos.barSize, 0);
        scaleGroup.add(divM);
      } else if (layoutMode === "3_vagas" && geos.dividerLongGeo) {
        const divL = new THREE.Mesh(geos.dividerLongGeo, woodMat);
        divL.position.set(-geos.div3XOffset, Yi + geos.barSize, 0);
        scaleGroup.add(divL);
        const divR = new THREE.Mesh(geos.dividerLongGeo, woodMat);
        divR.position.set(geos.div3XOffset, Yi + geos.barSize, 0);
        scaleGroup.add(divR);
      } else if (layoutMode === "cross") {
        if (geos.dividerLongGeo) {
          const divL = new THREE.Mesh(geos.dividerLongGeo, woodMat);
          divL.position.set(0, Yi + geos.barSize, 0);
          scaleGroup.add(divL);
        }
        if (geos.dividerTransGeo) {
          const divT = new THREE.Mesh(geos.dividerTransGeo, woodMat);
          divT.position.set(0, Yi + geos.barSize, 0);
          scaleGroup.add(divT);
        }
      }
    }

    targetGroup.add(scaleGroup);
  } else if (item.type === "box") {
    const layout = getBoxLayoutData(props, {
      itemId: item.id,
      modelId: item.id,
      position: item.position,
    });

    if (layout.steelKey) {
      const steelGeo = getCachedBoxSteelGeometry({
        hasRail: layout.hasRail,
        hasVaral: layout.hasVaral,
        isDoubleRail: layout.isDoubleRail,
        connectedLeft: layout.connectedLeft,
        connectedRight: layout.connectedRight,
      });
      if (steelGeo) {
        const orangeMat = getSharedStandardMaterial({
          color: "#FF6600",
          roughness: 0.38,
          metalness: 0.33,
        });
        targetGroup.add(new THREE.Mesh(steelGeo, orangeMat));
      }
    }

    if (layout.hasVaral && layout.placaPosition) {
      const placaMat = getSharedStandardMaterial({
        color: "#18181b",
        roughness: 0.5,
        metalness: 0.2,
      });
      const placaMesh = new THREE.Mesh(getCachedBoxPlacaGeometry(), placaMat);
      placaMesh.position.set(...layout.placaPosition);
      targetGroup.add(placaMesh);
    }

    const crateGeo = getCachedBoxCrateGeometry();
    for (let i = 0; i < layout.crates.length; i++) {
      const c = layout.crates[i];
      const mat = getSharedStandardMaterial({
        color: `#${c.color.getHexString()}`,
        roughness: 0.65,
        metalness: 0.05,
      });
      const mesh = new THREE.Mesh(crateGeo, mat);
      mesh.position.set(...c.position);
      targetGroup.add(mesh);
    }
  } else if (item.type === "pallet") {
    const pw = props.width ?? PALLET_WIDTH;
    const pd = props.depth ?? PALLET_DEPTH;
    const ph = props.height ?? PALLET_HEIGHT;
    const palMat = getSharedStandardMaterial({
      color: props.color || "#c49a67",
      roughness: 0.78,
      metalness: 0.05,
    });
    targetGroup.add(new THREE.Mesh(getCachedPalletBaseGeometry(pw, pd, ph), palMat));

    const seedBase = resolveSeedBase({
      colorSeed: props.colorSeed,
      seed: props.seed,
      itemId: item.id,
      modelId: item.id,
      position: item.position,
      fallbackSeed: 12345,
    });
    const boxType = props.boxType || "plastica";
    const boxCount = parseInt(props.boxCount, 10) || 0;

    if (boxCount > 0) {
      if (boxType === "plastica" || boxType === "branca") {
        const { geomHorizontal, geomVertical } = getCachedPalletplasticaGeometries();
        const { horizontal, vertical } = getPalletplasticaLayout({
          boxCount,
          boxColor: props.boxColor || DEFAULT_BOX_COLOR,
          seedBase,
          height: ph,
        });
        horizontal.forEach((b) => {
          const mat = getSharedStandardMaterial({
            color: `#${b.color.getHexString()}`,
            roughness: 0.65,
            metalness: 0.05,
          });
          const m = new THREE.Mesh(geomHorizontal, mat);
          m.position.set(...b.position);
          targetGroup.add(m);
        });
        vertical.forEach((b) => {
          const mat = getSharedStandardMaterial({
            color: `#${b.color.getHexString()}`,
            roughness: 0.65,
            metalness: 0.05,
          });
          const m = new THREE.Mesh(geomVertical, mat);
          m.position.set(...b.position);
          targetGroup.add(m);
        });
      } else if (boxType === "ulma_m") {
        const grp = new THREE.Group();
        grp.rotation.set(0, ULMA_M_ROT_Y, 0);
        const geo = getCachedUlmaMGeometry();
        getUlmaMLayout({ boxCount, baseY: ph, seedBase }).forEach((b) => {
          const mat = getSharedStandardMaterial({
            color: `#${b.color.getHexString()}`,
            roughness: 0.6,
            metalness: 0.08,
          });
          const m = new THREE.Mesh(geo, mat);
          m.position.set(...b.position);
          grp.add(m);
        });
        targetGroup.add(grp);
      } else if (boxType === "ulma_p") {
        const grp = new THREE.Group();
        grp.rotation.set(0, ULMA_P_ROT_Y, 0);
        const geo = getCachedUlmaPGeometry();
        getUlmaPLayout({ boxCount, baseY: ph, seedBase }).forEach((b) => {
          const mat = getSharedStandardMaterial({
            color: `#${b.color.getHexString()}`,
            roughness: 0.6,
            metalness: 0.08,
          });
          const m = new THREE.Mesh(geo, mat);
          m.position.set(...b.position);
          grp.add(m);
        });
        targetGroup.add(grp);
      } else if (boxType === "caixa_gancho") {
        const grp = new THREE.Group();
        const rotY =
          String(props.orientacao || CAIXA_GANCHO_DEFAULT_ORIENT).toUpperCase() === "Y"
            ? Math.PI / 2
            : 0;
        grp.rotation.set(0, rotY, 0);
        const geo = getCachedCaixaGanchoGeometry();
        getCaixaGanchoLayout({ boxCount, baseY: ph, seedBase }).forEach((b) => {
          const mat = getSharedStandardMaterial({
            color: `#${b.color.getHexString()}`,
            roughness: 0.52,
            metalness: 0.08,
          });
          const m = new THREE.Mesh(geo, mat);
          m.position.set(...b.position);
          grp.add(m);
        });
        targetGroup.add(grp);
      }
    }
  }
}

/**
 * Consolida um grupo multi-mesh (ou InstancedMesh) em um único THREE.Mesh multi-material,
 * evitando que o glTF/Blender crie um Empty extra envolvendo vários "mesh_0, mesh_1..."
 * e preservando o padrão Blender: Pasta (Empty - Plain Axes) -> Objeto (Mesh único).
 */
function collapseGroupToSingleMesh(rootGroup, targetName) {
  if (!rootGroup) return null;

  let hasNonMeshRenderable = false;
  rootGroup.traverse((node) => {
    if (node.isLine || node.isLineSegments || node.isPoints) {
      hasNonMeshRenderable = true;
    }
  });
  if (hasNonMeshRenderable) return null;

  rootGroup.updateMatrixWorld(true);

  const entries = [];
  const _instMat = new THREE.Matrix4();
  const _finalMat = new THREE.Matrix4();
  const _instCol = new THREE.Color();

  rootGroup.traverse((node) => {
    if (!node.isMesh) return;

    if (node.isInstancedMesh) {
      const count = node.count || 0;
      const baseMat = Array.isArray(node.material) ? node.material[0] : node.material;
      const roughness = baseMat?.roughness ?? 0.5;
      const metalness = baseMat?.metalness ?? 0.1;

      for (let i = 0; i < count; i++) {
        node.getMatrixAt(i, _instMat);
        _finalMat.multiplyMatrices(node.matrixWorld, _instMat);

        const g = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
        g.applyMatrix4(_finalMat);

        let mat = baseMat;
        if (node.instanceColor) {
          node.getColorAt(i, _instCol);
          mat = getSharedStandardMaterial({
            color: `#${_instCol.getHexString()}`,
            roughness,
            metalness,
          });
        }
        entries.push({ geo: g, mat });
      }
      return;
    }

    const g = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
    g.applyMatrix4(node.matrixWorld);
    const mat = Array.isArray(node.material) ? node.material[0] : node.material;
    entries.push({ geo: g, mat });
  });

  if (entries.length === 0) return null;

  const allHaveUv = entries.every((e) => Boolean(e.geo.attributes.uv));
  for (let i = 0; i < entries.length; i++) {
    const g = entries[i].geo;
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    const attrNames = Object.keys(g.attributes);
    for (let a = 0; a < attrNames.length; a++) {
      const attr = attrNames[a];
      if (attr !== "position" && attr !== "normal" && !(allHaveUv && attr === "uv")) {
        g.deleteAttribute(attr);
      }
    }
  }

  // Agrupa geometrias por material idêntico para gerar o menor número de primitivas glTF
  const buckets = new Map();
  for (let i = 0; i < entries.length; i++) {
    const { geo, mat } = entries[i];
    const key = mat?.uuid || "default";
    let b = buckets.get(key);
    if (!b) {
      b = { mat: mat || getSharedStandardMaterial(), geos: [] };
      buckets.set(key, b);
    }
    b.geos.push(geo);
  }

  const perMatGeos = [];
  const uniqueMats = [];
  buckets.forEach((b) => {
    if (b.geos.length === 1) {
      perMatGeos.push(b.geos[0]);
      uniqueMats.push(b.mat);
    } else {
      const combined = mergeGeometries(b.geos, false);
      b.geos.forEach((g) => g.dispose());
      if (combined) {
        perMatGeos.push(combined);
        uniqueMats.push(b.mat);
      }
    }
  });

  if (perMatGeos.length === 0) return null;

  let finalGeo;
  let finalMat;
  if (perMatGeos.length === 1) {
    finalGeo = perMatGeos[0];
    finalMat = uniqueMats[0];
  } else {
    finalGeo = mergeGeometries(perMatGeos, true);
    perMatGeos.forEach((g) => g.dispose());
    finalMat = uniqueMats;
  }

  if (!finalGeo) return null;

  const mergedMesh = new THREE.Mesh(finalGeo, finalMat);
  mergedMesh.name = targetName || rootGroup.name || "Objeto";
  mergedMesh.userData = { ...(rootGroup.userData || {}) };
  return mergedMesh;
}

/**
 * Creates a clean clone of the sector group for GLTF/GLB export.
 * Strips out editor-only helpers like TransformControls, selection rings, and gizmos.
 * Embeds full project metadata (items, properties, folders, hierarchy) inside the GLB.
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

  // Embed Sector Studio project metadata into the 3D scene root
  if (projectData) {
    const serialized = typeof projectData === "string" ? projectData : JSON.stringify(projectData);
    cleanRoot.userData.sectorStudioProject = serialized;

    // Guaranteed child node with metadata so GLTF loaders preserve extras reliably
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
    // Skip TransformControls, planes or gizmo helper objects
    if (
      child.isTransformControls ||
      child.type === "TransformControlsPlane" ||
      child.name?.startsWith("__helper") ||
      child.userData?.isHelper
    ) {
      return;
    }

    try {
      // Deep clone item model group
      const cloned = child.clone(true);

      // Remove internal helper meshes (e.g. selection ring)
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
        if (node.parent) {
          node.parent.remove(node);
        }
      });

      // Se o item foi renderizado via InstancedSceneBatcher, popula suas geometrias para o arquivo .glb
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

      // Salva a transformação global do modelo e zera localmente antes de consolidar sub-meshes em 1 objeto Mesh
      const worldPos = cloned.position.clone();
      const worldRot = cloned.rotation.clone();
      const worldScale = cloned.scale.clone();

      cloned.position.set(0, 0, 0);
      cloned.rotation.set(0, 0, 0);
      cloned.scale.set(1, 1, 1);

      const consolidated = collapseGroupToSingleMesh(cloned, cloned.name);
      const modelNode = consolidated || cloned;

      if (addressName) {
        // Pasta exportada como Empty (glTF node sem mesh = Empty - Plain Axes no Blender)
        // contendo diretamente o objeto Mesh único com o código do modelo (ex: 004DPM25, 026F0001)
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
 * Exports the 3D scene sector group to GLB ArrayBuffer with embedded project configuration.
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
        (glbArrayBuffer) => {
          resolve(glbArrayBuffer);
        },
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
 * Exports the sector 3D group and saves it as .glb on the user's computer and server (/public/models).
 * The exported .glb includes 100% of the project layout, configurations and models embedded.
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

  // 1. Export scene to binary GLB with embedded project data
  const glbBuffer = await exportToGlbBuffer(exportGroup, {
    name: cleanName.replace(/\.glb$/i, ""),
    projectData,
  });

  // 2. Prepare Blob
  const blob = new Blob([glbBuffer], { type: "model/gltf-binary" });

  // 3. Trigger direct browser download for user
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

  // 4. Also persist to /public/models on the server if the endpoint is available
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

/**
 * Imports project from a binary GLB file, extracting embedded Sector Studio configuration.
 */
export function importProjectFromGlb(fileOrBuffer) {
  return new Promise((resolve, reject) => {
    try {
      const parseBuffer = (arrayBuffer, originalName = "") => {
        const loader = new GLTFLoader();
        loader.parse(
          arrayBuffer,
          "",
          (gltf) => {
            let foundRaw = null;

            // 1. Root scene userData
            if (gltf.scene?.userData?.sectorStudioProject) {
              foundRaw = gltf.scene.userData.sectorStudioProject;
            } else if (gltf.userData?.sectorStudioProject) {
              foundRaw = gltf.userData.sectorStudioProject;
            }

            // 2. Metadata helper node
            if (!foundRaw && gltf.scene) {
              const metaNode = gltf.scene.getObjectByName("__sectorStudioMetadata");
              if (metaNode?.userData?.sectorStudioProject) {
                foundRaw = metaNode.userData.sectorStudioProject;
              }
            }

            // 3. Traverse all nodes in the scene
            if (!foundRaw && gltf.scene) {
              gltf.scene.traverse((node) => {
                if (foundRaw) return;
                if (node.userData?.sectorStudioProject) {
                  foundRaw = node.userData.sectorStudioProject;
                } else if (node.userData?.project) {
                  foundRaw = node.userData.project;
                }
              });
            }

            if (foundRaw) {
              try {
                const parsed =
                  typeof foundRaw === "string" ? JSON.parse(foundRaw) : foundRaw;
                if (parsed && Array.isArray(parsed.items)) {
                  resolve({
                    success: true,
                    projectName:
                      parsed.projectName ||
                      originalName.replace(/\.glb$/i, "") ||
                      "setor_restaurado",
                    items: parsed.items,
                    version: parsed.version || 2,
                    savedAt: parsed.savedAt,
                    hasFullConfig: true,
                  });
                  return;
                }
              } catch (parseErr) {
                console.warn("Erro ao fazer parse dos metadados embutidos no GLB:", parseErr);
              }
            }

            // Se for um modelo GLB exportado sem metadados JSON, podemos recuperar a estrutura básica
            const recoveredItems = [];
            const timestamp = Date.now();
            let idx = 1;

            if (gltf.scene) {
              gltf.scene.children.forEach((child) => {
                if (child.name === "__sectorStudioMetadata") return;
                const childName = child.name || `Objeto ${idx}`;
                const lowerName = childName.toLowerCase();
                let inferredType = "cube";
                if (lowerName.includes("floor") || lowerName.includes("piso")) inferredType = "floor";
                else if (lowerName.includes("box") || lowerName.includes("caixa")) inferredType = "box";
                else if (lowerName.includes("ulma_m") || lowerName.includes("ulma m")) inferredType = "ulma_m";
                else if (lowerName.includes("ulma_p") || lowerName.includes("ulma p")) inferredType = "ulma_p";
                else if (lowerName.includes("caixa_gancho") || lowerName.includes("caixa gancho")) inferredType = "caixa_gancho";
                else if (lowerName.includes("pallet")) inferredType = "pallet";
                else if (lowerName.includes("wall") || lowerName.includes("parede")) inferredType = "wall";
                else if (lowerName.includes("table") || lowerName.includes("mesa")) inferredType = "table";
                else if (lowerName.includes("rack") || lowerName.includes("porta-paletes") || lowerName.includes("porta paletes")) inferredType = "rack";

                recoveredItems.push({
                  id: `imported-${timestamp}-${idx++}`,
                  name: childName,
                  type: inferredType,
                  position: [
                    Math.round(child.position.x * 1000) / 1000,
                    Math.round(child.position.y * 1000) / 1000,
                    Math.round(child.position.z * 1000) / 1000,
                  ],
                  rotation: [
                    Math.round(child.rotation.x * 1000) / 1000,
                    Math.round(child.rotation.y * 1000) / 1000,
                    Math.round(child.rotation.z * 1000) / 1000,
                  ],
                  props: child.userData || {},
                });
              });
            }

            if (recoveredItems.length > 0) {
              resolve({
                success: true,
                projectName: originalName.replace(/\.glb$/i, "") || "modelo_importado",
                items: recoveredItems,
                hasFullConfig: false,
                message: "Objetos 3D recuperados da cena GLB.",
              });
              return;
            }

            resolve({
              success: false,
              error: "O arquivo .glb selecionado não contém modelos válidos ou metadados de projeto.",
            });
          },
          (err) => {
            reject(
              new Error(
                "Falha ao processar arquivo .glb: " + (err.message || String(err))
              )
            );
          }
        );
      };

      if (fileOrBuffer instanceof ArrayBuffer) {
        parseBuffer(fileOrBuffer);
      } else if (fileOrBuffer instanceof Blob || fileOrBuffer instanceof File) {
        const originalName = fileOrBuffer.name || "";
        const reader = new FileReader();
        reader.onload = () => parseBuffer(reader.result, originalName);
        reader.onerror = () => reject(new Error("Falha ao ler o arquivo .glb."));
        reader.readAsArrayBuffer(fileOrBuffer);
      } else {
        reject(new Error("Entrada inválida para importação de GLB."));
      }
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * Unified project import: imports project from .glb or .gltf
 */
export async function importProjectFile(file) {
  if (!file) throw new Error("Nenhum arquivo fornecido.");
  const fileName = (file.name || "").toLowerCase();

  if (fileName.endsWith(".glb") || fileName.endsWith(".gltf")) {
    return await importProjectFromGlb(file);
  } else {
    throw new Error(
      "Formato não suportado. Por favor, selecione um arquivo 3D .glb do projeto."
    );
  }
}
