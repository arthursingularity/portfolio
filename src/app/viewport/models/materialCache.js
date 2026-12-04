"use client";

import * as THREE from "three";

const standardMaterialCache = new Map();

/**
 * Retorna um MeshStandardMaterial compartilhado em cache.
 * Reduz drasticamente recompilações de shaders e trocas de estado no WebGL.
 */
export function getSharedStandardMaterial({
  color = "#ffffff",
  roughness = 0.5,
  metalness = 0.1,
  wireframe = false,
  side = THREE.FrontSide,
  vertexColors = false,
} = {}) {
  const normColor = String(color || "#ffffff").trim().toLowerCase();
  const key = `${normColor}_${Number(roughness).toFixed(3)}_${Number(metalness).toFixed(3)}_${wireframe ? 1 : 0}_${side}_${vertexColors ? 1 : 0}`;

  if (standardMaterialCache.has(key)) {
    return standardMaterialCache.get(key);
  }

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(normColor),
    roughness,
    metalness,
    wireframe,
    side,
    vertexColors,
  });

  standardMaterialCache.set(key, mat);
  return mat;
}

/**
 * Retorna um material base branco otimizado para uso com THREE.InstancedMesh + instanceColor.
 * No Three.js, instanceColor multiplica a cor base (#ffffff) de cada instância na GPU.
 */
export function getInstancedStandardMaterial({
  roughness = 0.5,
  metalness = 0.1,
  wireframe = false,
  side = THREE.FrontSide,
} = {}) {
  return getSharedStandardMaterial({
    color: "#ffffff",
    roughness,
    metalness,
    wireframe,
    side,
  });
}
