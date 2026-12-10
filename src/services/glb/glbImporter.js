"use client";

import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

function inferModelTypeFromName(name) {
  const lower = String(name || "").toLowerCase();
  if (lower.includes("floor") || lower.includes("piso")) return "floor";
  if (lower.includes("box") || lower.includes("caixa")) return "box";
  if (lower.includes("ulma_m") || lower.includes("ulma m")) return "ulma_m";
  if (lower.includes("ulma_p") || lower.includes("ulma p")) return "ulma_p";
  if (lower.includes("caixa_gancho") || lower.includes("caixa gancho")) return "caixa_gancho";
  if (lower.includes("pallet")) return "pallet";
  if (lower.includes("wall") || lower.includes("parede")) return "wall";
  if (lower.includes("table") || lower.includes("mesa")) return "table";
  if (
    lower.includes("electric_charger") ||
    lower.includes("carregador") ||
    lower.includes("carregaro") ||
    lower.includes("charger")
  ) {
    return "electric_charger";
  }
  if (
    lower.includes("girafa_azul") ||
    lower.includes("girafa azul") ||
    lower.includes("scissor") ||
    lower.includes("tesoura")
  ) {
    return "girafa_azul";
  }
  if (
    lower.includes("counterbalance_forklift") ||
    lower.includes("counterbalance") ||
    lower.includes("contrabalan")
  ) {
    return "counterbalance_forklift";
  }
  if (
    lower.includes("electric_forklift") ||
    lower.includes("electric forklift") ||
    lower.includes("forklift") ||
    lower.includes("empilhadeira")
  ) {
    return "electric_forklift";
  }
  if (
    lower.includes("rack") ||
    lower.includes("porta-paletes") ||
    lower.includes("porta paletes")
  ) {
    return "rack";
  }
  return "cube";
}

function extractEmbeddedProject(gltf) {
  let foundRaw =
    gltf.scene?.userData?.sectorStudioProject ||
    gltf.userData?.sectorStudioProject ||
    null;

  if (!foundRaw && gltf.scene) {
    const metaNode = gltf.scene.getObjectByName("__sectorStudioMetadata");
    if (metaNode?.userData?.sectorStudioProject) {
      foundRaw = metaNode.userData.sectorStudioProject;
    }
  }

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

  return foundRaw;
}

/**
 * Importa projeto a partir de um arquivo GLB binário (Buffer, File ou Blob),
 * extraindo metadados embutidos ou recuperando objetos da cena 3D.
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
            const foundRaw = extractEmbeddedProject(gltf);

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

            const recoveredItems = [];
            const timestamp = Date.now();
            let idx = 1;

            if (gltf.scene) {
              gltf.scene.children.forEach((child) => {
                if (child.name === "__sectorStudioMetadata") return;
                const childName = child.name || `Objeto ${idx}`;
                recoveredItems.push({
                  id: `imported-${timestamp}-${idx++}`,
                  name: childName,
                  type: inferModelTypeFromName(childName),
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
              error:
                "O arquivo .glb selecionado não contém modelos válidos ou metadados de projeto.",
            });
          },
          (err) => {
            reject(
              new Error("Falha ao processar arquivo .glb: " + (err.message || String(err)))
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
 * Importação unificada de projetos (.glb ou .gltf).
 */
export async function importProjectFile(file) {
  if (!file) throw new Error("Nenhum arquivo fornecido.");
  const fileName = (file.name || "").toLowerCase();

  if (fileName.endsWith(".glb") || fileName.endsWith(".gltf")) {
    return await importProjectFromGlb(file);
  }
  throw new Error(
    "Formato não suportado. Por favor, selecione um arquivo 3D .glb do projeto."
  );
}
