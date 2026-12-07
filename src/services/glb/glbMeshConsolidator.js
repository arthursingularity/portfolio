"use client";

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { getSharedStandardMaterial } from "@/three/materialCache";

/**
 * Consolida um grupo multi-mesh (ou InstancedMesh) em um único THREE.Mesh multi-material,
 * evitando que o glTF/Blender crie um Empty extra envolvendo vários "mesh_0, mesh_1..."
 * e preservando o padrão Blender: Pasta (Empty - Plain Axes) -> Objeto (Mesh único).
 */
export function collapseGroupToSingleMesh(rootGroup, targetName) {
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
