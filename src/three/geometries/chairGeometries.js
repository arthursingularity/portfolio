import * as THREE from "three";

export const CADEIRA_CONFIG = {
  DISTANCIA_MESA: 0.24,
  LARGURA_ALMOFADA: 0.42,
  COMPRIMENTO_ALMOFADA: 0.39,
  ALTURA_ALMOFADA: 0.03,
  LARGURA_ENCOSTO: 0.39,
  ALTURA_ENCOSTO: 0.28,
  ESPESSURA_ENCOSTO: 0.036,
  ALTURA_HASTE_ENCOSTO: 0.28,
  INCLINACAO_ENCOSTO: 0.08,
  ALTURA_PES: 0.4,
  COMPRIMENTO_PE_ESTRELA: 0.23,
  RAIO_RODINHA: 0.024,
  RAIO_PISTAO: 0.024,
};

const chairGeoCache = new Map();

function createRoundedExtrudeGeo(w, h, thickness, radius, bevel = 0.01) {
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(radius, hw * 0.85, hh * 0.85);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 5,
  });
  geo.translate(0, 0, -thickness / 2);
  geo.computeVertexNormals();
  return geo;
}

export function getCachedChairGeometries(cfg = CADEIRA_CONFIG) {
  const key = `${cfg.LARGURA_ALMOFADA}_${cfg.COMPRIMENTO_ALMOFADA}_${cfg.ALTURA_ALMOFADA}_${cfg.LARGURA_ENCOSTO}_${cfg.ALTURA_ENCOSTO}_${cfg.ESPESSURA_ENCOSTO}`;
  if (chairGeoCache.has(key)) {
    return chairGeoCache.get(key);
  }

  const seatGeo = createRoundedExtrudeGeo(
    cfg.LARGURA_ALMOFADA,
    cfg.COMPRIMENTO_ALMOFADA,
    cfg.ALTURA_ALMOFADA,
    Math.min(0.085, cfg.LARGURA_ALMOFADA * 0.2),
    0.012
  );
  seatGeo.rotateX(-Math.PI / 2);

  const seatShellGeo = createRoundedExtrudeGeo(
    Math.max(0.1, cfg.LARGURA_ALMOFADA - 0.03),
    Math.max(0.1, cfg.COMPRIMENTO_ALMOFADA - 0.03),
    0.014,
    Math.min(0.075, cfg.LARGURA_ALMOFADA * 0.18),
    0.005
  );
  seatShellGeo.rotateX(-Math.PI / 2);

  const backGeo = createRoundedExtrudeGeo(
    cfg.LARGURA_ENCOSTO,
    cfg.ALTURA_ENCOSTO,
    cfg.ESPESSURA_ENCOSTO,
    Math.min(0.09, cfg.LARGURA_ENCOSTO * 0.23),
    0.012
  );

  const res = { seatGeo, seatShellGeo, backGeo };
  chairGeoCache.set(key, res);
  return res;
}
