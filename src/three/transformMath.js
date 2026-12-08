import * as THREE from "three";
import { isItemMovementLocked } from "@/domain/warehouse/modelCapabilities";
import { computeItemLocalBox, getItemLocalCenterFast } from "./modelBounds";

const _localBox = new THREE.Box3();
const _combinedBox = new THREE.Box3();
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3(1, 1, 1);
const _corner = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _perp = new THREE.Vector3();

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

function defaultAlignmentUnitKey(item) {
  const gid = item.groupId || item.props?.groupId;
  return gid ? `group:${gid}` : `item:${item.id}`;
}

/**
 * Retorna os itens do mesmo tipo que compartilham groupId ou parentFolderId com o item base.
 */
export function getItemsInSameGroupOrParent(items, item, itemType) {
  if (!item) return [];
  const targetGroupId = item.groupId || item.props?.groupId;
  const targetParentId = item.parentFolderId || item.props?.parentFolderId;
  if (!targetGroupId && !targetParentId) return [item];

  const list = (items || []).filter((it) => {
    if (!it || (itemType && it.type !== itemType)) return false;
    const matchesGroup =
      targetGroupId &&
      (it.groupId === targetGroupId || it.props?.groupId === targetGroupId);
    const matchesParent =
      targetParentId &&
      (it.parentFolderId === targetParentId ||
        it.props?.parentFolderId === targetParentId);
    return Boolean(matchesGroup || matchesParent);
  });

  return list.length > 0 ? list : [item];
}

/**
 * Gera uma função de chave por coluna para empilhamentos verticais (ex: gavetas GG em colunas).
 */
export function createColumnClusterUnitKeyGetter(items, tolerance = 0.15) {
  const buckets = [];
  const keyById = new Map();

  for (let i = 0; i < (items?.length || 0); i++) {
    const it = items[i];
    if (!it) continue;
    const x = it.position?.[0] || 0;
    const z = it.position?.[2] || 0;
    let bucket = buckets.find((b) => Math.hypot(x - b.x, z - b.z) < tolerance);
    if (!bucket) {
      bucket = { key: `col:${buckets.length}`, x, z };
      buckets.push(bucket);
    }
    keyById.set(it.id, bucket.key);
  }

  return (it) => keyById.get(it.id) || `item:${it.id}`;
}

/**
 * Agrupa itens desbloqueados em unidades de alinhamento (respeitando grupos existentes ou chave customizada).
 */
export function getHorizontalAlignmentUnits(items, getUnitKey = defaultAlignmentUnitKey) {
  if (!items || items.length === 0) return [];

  const unitMap = new Map();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it || isItemMovementLocked(it)) continue;
    const key = getUnitKey(it);
    let unit = unitMap.get(key);
    if (!unit) {
      unit = { key, items: [], order: unitMap.size };
      unitMap.set(key, unit);
    }
    unit.items.push(it);
  }

  return Array.from(unitMap.values());
}

/**
 * Calcula atualizações de posição para alinhar horizontalmente os objetos selecionados lado a lado.
 */
export function computeHorizontalAlignmentUpdates({
  items,
  primaryItem = null,
  targetRegistry = null,
  getUnitKey = defaultAlignmentUnitKey,
}) {
  const units = getHorizontalAlignmentUnits(items, getUnitKey);
  if (units.length < 2) return [];

  const anchorItem = primaryItem || units[0].items[0];
  const r = anchorItem?.rotation || [0, 0, 0];
  _euler.set(r[0] || 0, r[1] || 0, r[2] || 0, "XYZ");
  _dir.set(1, 0, 0).applyEuler(_euler);
  _dir.y = 0;
  if (_dir.lengthSq() < 1e-8) {
    _dir.set(1, 0, 0);
  } else {
    _dir.normalize();
  }
  if (Math.abs(_dir.x) >= Math.abs(_dir.z)) {
    if (_dir.x < 0) _dir.negate();
  } else if (_dir.z < 0) {
    _dir.negate();
  }
  _perp.set(-_dir.z, 0, _dir.x).normalize();

  const measuredUnits = units.map((unit) => {
    let minDir = Infinity;
    let maxDir = -Infinity;
    let minPerp = Infinity;
    let maxPerp = -Infinity;
    let sumY = 0;
    let containsPrimary = false;

    for (let i = 0; i < unit.items.length; i++) {
      const it = unit.items[i];
      if (primaryItem && it.id === primaryItem.id) {
        containsPrimary = true;
      }

      const p = it.position || [0, 0, 0];
      const r = it.rotation || [0, 0, 0];
      const s = it.scale || [1, 1, 1];
      sumY += p[1] || 0;

      const node = targetRegistry?.[it.id];
      computeItemLocalBox(it, node, _localBox);

      if (_localBox.isEmpty()) {
        _corner.set(p[0] || 0, p[1] || 0, p[2] || 0);
        const d = _corner.dot(_dir);
        const q = _corner.dot(_perp);
        if (d < minDir) minDir = d;
        if (d > maxDir) maxDir = d;
        if (q < minPerp) minPerp = q;
        if (q > maxPerp) maxPerp = q;
        continue;
      }

      _pos.set(p[0] || 0, p[1] || 0, p[2] || 0);
      _euler.set(r[0] || 0, r[1] || 0, r[2] || 0, "XYZ");
      _quat.setFromEuler(_euler);
      _scl.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
      _mat.compose(_pos, _quat, _scl);

      const xs = [_localBox.min.x, _localBox.max.x];
      const ys = [_localBox.min.y, _localBox.max.y];
      const zs = [_localBox.min.z, _localBox.max.z];

      for (let ix = 0; ix < 2; ix++) {
        for (let iy = 0; iy < 2; iy++) {
          for (let iz = 0; iz < 2; iz++) {
            _corner.set(xs[ix], ys[iy], zs[iz]).applyMatrix4(_mat);
            const d = _corner.dot(_dir);
            const q = _corner.dot(_perp);
            if (d < minDir) minDir = d;
            if (d > maxDir) maxDir = d;
            if (q < minPerp) minPerp = q;
            if (q > maxPerp) maxPerp = q;
          }
        }
      }
    }

    return {
      ...unit,
      minDir,
      maxDir,
      widthDir: Math.max(0, maxDir - minDir),
      centerDir: (minDir + maxDir) / 2,
      centerPerp: (minPerp + maxPerp) / 2,
      avgY: sumY / unit.items.length,
      containsPrimary,
    };
  });

  measuredUnits.sort((a, b) => {
    if (Math.abs(a.centerDir - b.centerDir) > 1e-4) {
      return a.centerDir - b.centerDir;
    }
    if (Math.abs(a.centerPerp - b.centerPerp) > 1e-4) {
      return a.centerPerp - b.centerPerp;
    }
    if (Math.abs(a.avgY - b.avgY) > 1e-4) {
      return a.avgY - b.avgY;
    }
    return a.order - b.order;
  });

  const anchorUnit =
    measuredUnits.find((u) => u.containsPrimary) || measuredUnits[0];
  const targetPerp = anchorUnit.centerPerp;
  let cursorDir = measuredUnits[0].minDir;

  const updates = [];
  for (let i = 0; i < measuredUnits.length; i++) {
    const unit = measuredUnits[i];
    const deltaDir = cursorDir - unit.minDir;
    const deltaPerp = targetPerp - unit.centerPerp;
    const deltaX = deltaDir * _dir.x + deltaPerp * _perp.x;
    const deltaZ = deltaDir * _dir.z + deltaPerp * _perp.z;

    if (Math.abs(deltaX) > 1e-5 || Math.abs(deltaZ) > 1e-5) {
      for (let j = 0; j < unit.items.length; j++) {
        const it = unit.items[j];
        const p = it.position || [0, 0, 0];
        updates.push({
          id: it.id,
          position: [
            Math.round(((p[0] || 0) + deltaX) * 10000) / 10000,
            p[1] || 0,
            Math.round(((p[2] || 0) + deltaZ) * 10000) / 10000,
          ],
        });
      }
    }

    cursorDir += unit.widthDir;
  }

  return updates;
}
