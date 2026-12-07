import * as THREE from "three";
import { computeItemLocalBox, getItemLocalCenterFast } from "./modelBounds";

const _localBox = new THREE.Box3();
const _combinedBox = new THREE.Box3();
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3(1, 1, 1);

/**
 * Calcula o centro geométrico local de um modelo (O(1) para modelos padrão/instanciados).
 */
export function getModelLocalCenter(node, item) {
  return getItemLocalCenterFast(node, item);
}

/**
 * Calcula o centro geométrico global (world space) de um único modelo.
 */
export function getModelWorldCenter(node, item) {
  if (node) {
    const localCenter = getModelLocalCenter(node, item);
    node.updateMatrixWorld(true);
    return node.localToWorld(localCenter.clone());
  }

  const p = item?.position || [0, 0, 0];
  const r = item?.rotation || [0, 0, 0];
  const localCenter = getModelLocalCenter(null, item);
  const euler = new THREE.Euler(r[0], r[1], r[2], "XYZ");
  localCenter.applyEuler(euler);
  return new THREE.Vector3(p[0] + localCenter.x, p[1] + localCenter.y, p[2] + localCenter.z);
}

/**
 * Calcula o centro global 3D de uma seleção de modelos sem travessia completa de meshes.
 */
export function getSelectionWorldCenter(items, targetRegistry) {
  if (!items || items.length === 0) {
    return new THREE.Vector3(0, 0, 0);
  }

  if (items.length === 1) {
    const it = items[0];
    const node = targetRegistry?.[it.id];
    return getModelWorldCenter(node, it);
  }

  _combinedBox.makeEmpty();
  let hasValid = false;

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const node = targetRegistry?.[it.id];
    computeItemLocalBox(it, node, _localBox);

    if (!_localBox.isEmpty()) {
      if (node) {
        node.updateMatrixWorld(true);
        _localBox.applyMatrix4(node.matrixWorld);
      } else {
        const p = it.position || [0, 0, 0];
        const r = it.rotation || [0, 0, 0];
        const s = it.scale || [1, 1, 1];
        _pos.set(p[0] || 0, p[1] || 0, p[2] || 0);
        _euler.set(r[0] || 0, r[1] || 0, r[2] || 0, "XYZ");
        _quat.setFromEuler(_euler);
        _scl.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
        _mat.compose(_pos, _quat, _scl);
        _localBox.applyMatrix4(_mat);
      }
      _combinedBox.union(_localBox);
      hasValid = true;
    }
  }

  if (hasValid && !_combinedBox.isEmpty()) {
    return _combinedBox.getCenter(new THREE.Vector3());
  }

  const sum = new THREE.Vector3();
  items.forEach((it) => {
    const node = targetRegistry?.[it.id];
    sum.add(getModelWorldCenter(node, it));
  });
  return sum.divideScalar(items.length);
}
