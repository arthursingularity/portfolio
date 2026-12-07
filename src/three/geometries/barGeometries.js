import * as THREE from "three";

const barGeoCache = new Map();

export function getCachedBarGeometry(safeWidth, safeHeight, safeDepth) {
  const key = `${safeWidth.toFixed(4)}_${safeHeight.toFixed(4)}_${safeDepth.toFixed(4)}`;
  if (barGeoCache.has(key)) return barGeoCache.get(key);

  const hw = safeWidth / 2;
  const hh = safeHeight / 2;
  const minDim = Math.min(safeWidth, safeHeight);
  const wallThick = Math.min(minDim * 0.45, Math.max(0.0015, minDim * 0.08));
  const innerHw = Math.max(0.0005, hw - wallThick);
  const innerHh = Math.max(0.0005, hh - wallThick);

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-innerHw, -innerHh);
  hole.lineTo(-innerHw, innerHh);
  hole.lineTo(innerHw, innerHh);
  hole.lineTo(innerHw, -innerHh);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: safeDepth,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -safeDepth / 2);

  barGeoCache.set(key, geo);
  return geo;
}
