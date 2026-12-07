import * as THREE from "three";
import {
  HOOK_CRATE_SPEC,
  ULMA_M_SPEC,
  ULMA_P_SPEC,
} from "@/domain/warehouse/crateCatalog";

let cachedUlmaMGeo = null;
let cachedUlmaPGeo = null;
let cachedHookCrateGeo = null;

export function getCachedUlmaMGeometry() {
  if (!cachedUlmaMGeo) {
    cachedUlmaMGeo = new THREE.BoxGeometry(
      ULMA_M_SPEC.width,
      ULMA_M_SPEC.height,
      ULMA_M_SPEC.length
    );
  }
  return cachedUlmaMGeo;
}

export function getCachedUlmaPGeometry() {
  if (!cachedUlmaPGeo) {
    cachedUlmaPGeo = new THREE.BoxGeometry(
      ULMA_P_SPEC.width,
      ULMA_P_SPEC.height,
      ULMA_P_SPEC.length
    );
  }
  return cachedUlmaPGeo;
}

/**
 * Cria ou retorna geometria em cache da Caixa Gancho com bordas arredondadas.
 */
export function getCachedHookCrateGeometry() {
  if (cachedHookCrateGeo) return cachedHookCrateGeo;

  const { length, width, height, cornerRadius, bevel } = HOOK_CRATE_SPEC;
  const safeBevel = Math.min(bevel, length * 0.08, width * 0.08, height * 0.2);
  const sx = Math.max(0.01, length / 2 - safeBevel);
  const sz = Math.max(0.01, width / 2 - safeBevel);
  const r = Math.min(Math.max(0.001, cornerRadius - safeBevel), sx * 0.45, sz * 0.45);

  const shape = new THREE.Shape();
  shape.moveTo(-sx + r, -sz);
  shape.lineTo(sx - r, -sz);
  shape.quadraticCurveTo(sx, -sz, sx, -sz + r);
  shape.lineTo(sx, sz - r);
  shape.quadraticCurveTo(sx, sz, sx - r, sz);
  shape.lineTo(-sx + r, sz);
  shape.quadraticCurveTo(-sx, sz, -sx, sz - r);
  shape.lineTo(-sx, -sz + r);
  shape.quadraticCurveTo(-sx, -sz, -sx + r, -sz);
  shape.closePath();

  const extrudeDepth = Math.max(0.005, height - safeBevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: safeBevel > 0,
    bevelSegments: 2,
    steps: 1,
    bevelSize: safeBevel,
    bevelThickness: safeBevel,
    curveSegments: 4,
  });

  geo.rotateX(-Math.PI / 2);
  geo.center();
  geo.computeVertexNormals();
  cachedHookCrateGeo = geo;
  return cachedHookCrateGeo;
}
