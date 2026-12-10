import * as THREE from "three";

/**
 * Dimensões métricas exatas da Empilhadeira Elétrica Patolada (Jungheinrich ERC 214)
 * conforme especificação e fotografias de referência:
 * - Comprimento (Z): 2.134 m  [-1.067 .. +1.067] (+Z = garfos, -Z = plataforma do operador)
 * - Largura (X):     0.814 m  [-0.407 .. +0.407]
 * - Altura (Y):      2.450 m  [ 0.000 .. +2.450]
 */
export const ELECTRIC_FORKLIFT_DIMENSIONS = {
  length: 2.134,
  width: 0.814,
  height: 2.45,
  halfLength: 1.067,
  halfWidth: 0.407,
  // Estações longitudinais ao longo do eixo Z (soma = 2.134 m)
  zPlatformRear: -1.067,
  zChassisRear: -0.747,
  zBatteryRear: -0.437,
  zMastRear: 0.003,
  zMastFront: 0.148,
  zForkTip: 1.067,
};

let cachedGeometries = null;
const cachedTextures = new Map();

/**
 * Helper: cria uma geometria 3D fechada a partir de anéis ordenados em sentido
 * anti-horário (CCW) vistos da direção de progressão (ring[r] -> ring[r+1]).
 * Garante normais voltadas para fora e atributos UV válidos para consolidação GLB.
 */
function createLoftedHullGeometry(rings, capStart = true, capEnd = true) {
  const ringCount = rings.length;
  const segCount = rings[0].length;

  const positions = [];
  const uvs = [];

  const pushTri = (a, b, c, ua, ub, uc) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };

  for (let r = 0; r < ringCount - 1; r++) {
    const v0 = r / (ringCount - 1);
    const v1 = (r + 1) / (ringCount - 1);
    const cur = rings[r];
    const nxt = rings[r + 1];

    for (let i = 0; i < segCount; i++) {
      const ni = (i + 1) % segCount;
      const u0 = i / segCount;
      const u1 = (i + 1) / segCount;

      const a = cur[i];
      const b = cur[ni];
      const c = nxt[i];
      const d = nxt[ni];

      pushTri(a, b, c, [u0, v0], [u1, v0], [u0, v1]);
      pushTri(b, d, c, [u1, v0], [u1, v1], [u0, v1]);
    }
  }

  const ringCentroid = (ring) => {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let i = 0; i < ring.length; i++) {
      cx += ring[i][0];
      cy += ring[i][1];
      cz += ring[i][2];
    }
    return [cx / ring.length, cy / ring.length, cz / ring.length];
  };

  if (capStart) {
    const ring = rings[0];
    const center = ringCentroid(ring);
    for (let i = 0; i < segCount; i++) {
      const ni = (i + 1) % segCount;
      pushTri(center, ring[ni], ring[i], [0.5, 0.5], [1, 0], [0, 0]);
    }
  }

  if (capEnd) {
    const ring = rings[ringCount - 1];
    const center = ringCentroid(ring);
    for (let i = 0; i < segCount; i++) {
      const ni = (i + 1) % segCount;
      pushTri(center, ring[i], ring[ni], [0.5, 0.5], [0, 1], [1, 1]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Gera um anel 2D retangular com cantos arredondados no plano XY (CCW visto de +Z).
 */
function sampleRoundedRectXY(w, yBot, yTop, rTop, rBot, z, cornerSteps = 3) {
  const hw = w / 2;
  const rt = Math.min(rTop, hw * 0.45, (yTop - yBot) * 0.45);
  const rb = Math.min(rBot, hw * 0.45, (yTop - yBot) * 0.45);
  const pts = [];

  const arc = (cx, cy, r, a0, a1) => {
    for (let s = 0; s <= cornerSteps; s++) {
      const a = a0 + (a1 - a0) * (s / cornerSteps);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]);
    }
  };

  // Bottom-right -> Top-right -> Top-left -> Bottom-left (CCW in XY)
  arc(hw - rb, yBot + rb, rb, -Math.PI / 2, 0);
  arc(hw - rt, yTop - rt, rt, 0, Math.PI / 2);
  arc(-hw + rt, yTop - rt, rt, Math.PI / 2, Math.PI);
  arc(-hw + rb, yBot + rb, rb, Math.PI, Math.PI * 1.5);
  return pts;
}

/**
 * Gera um anel 2D em planta (plano XZ, CCW visto de +Y) com frente plana em zFront
 * e traseira arredondada em zRear com raio rearRadius.
 */
function sampleRearCowlingRingXZ(width, zFront, zRear, rearRadius, y, rearCornerSteps = 7) {
  const hw = width / 2;
  const rr = Math.min(rearRadius, hw * 0.88, Math.max(0.02, zFront - zRear - 0.01));
  const fr = 0.012;
  const pts = [];

  // Em (x, z), CCW visto de +Y corresponde a girar em (x, -z) no sentido anti-horário:
  // x = cx + r*cos(a), z = cz - r*sin(a)
  const arcTopDown = (cx, cz, r, a0, a1, steps) => {
    for (let s = 0; s <= steps; s++) {
      const a = a0 + (a1 - a0) * (s / steps);
      pts.push([cx + Math.cos(a) * r, y, cz - Math.sin(a) * r]);
    }
  };

  // Front-right (x+, zFront) -> Rear-right (x+, zRear) -> Rear-left (x-, zRear) -> Front-left (x-, zFront)
  arcTopDown(hw - fr, zFront - fr, fr, -Math.PI / 2, 0, 2);
  arcTopDown(hw - rr, zRear + rr, rr, 0, Math.PI / 2, rearCornerSteps);
  arcTopDown(-hw + rr, zRear + rr, rr, Math.PI / 2, Math.PI, rearCornerSteps);
  arcTopDown(-hw + fr, zFront - fr, fr, Math.PI, Math.PI * 1.5, 2);
  return pts;
}

/**
 * Extrusão de perfil lateral desenhado em (shapeX = worldZ, shapeY = worldY),
 * extrudado simetricamente ao longo de X com espessura `thickness`.
 */
function extrudeSideProfile(shape, thickness, bevel = 0.004) {
  const coreDepth = Math.max(0.002, thickness - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -coreDepth / 2);
  // (shapeX, shapeY, extrudeZ) -> (-extrudeZ, shapeY, shapeX)
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Extrusão em planta desenhada em (x = worldX, y = -worldZ),
 * crescendo ao longo de +Y de [0 .. height].
 */
function extrudePlanProfile(shape, height, bevel = 0.004) {
  const coreDepth = Math.max(0.002, height - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, bevel);
  // (x, y, z) -> (x, z, -y)
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Ponta afunilada em aço escovado de cada garfo (Z local: 0.000 -> +0.202,
 * encaixando em worldZ = +0.865 -> +1.067).
 */
function createTaperedForkTipGeometry() {
  const rings = [
    sampleRoundedRectXY(0.18, 0.025, 0.088, 0.006, 0.005, 0.0, 3),
    sampleRoundedRectXY(0.166, 0.026, 0.081, 0.007, 0.006, 0.065, 3),
    sampleRoundedRectXY(0.142, 0.029, 0.069, 0.008, 0.007, 0.135, 3),
    sampleRoundedRectXY(0.114, 0.034, 0.056, 0.008, 0.007, 0.184, 3),
    sampleRoundedRectXY(0.094, 0.039, 0.050, 0.005, 0.005, 0.198, 3),
    sampleRoundedRectXY(0.078, 0.042, 0.047, 0.0025, 0.0025, 0.202, 3),
  ];
  return createLoftedHullGeometry(rings, true, true);
}

/**
 * Carena traseira amarela esculpida Jungheinrich ERC 214 (Z: -0.747 .. -0.422, Y: 0.255 .. 0.925).
 * Reproduz a leve curvatura automotiva traseira, o vinco de ombro horizontal em Y ≈ 0.74
 * e o chanfro superior macio que encontra o painel de instrumentos.
 */
function createRearYellowCowlingGeometry() {
  const zFront = -0.422;
  const profiles = [
    { y: 0.255, w: 0.786, zRear: -0.742, r: 0.145 },
    { y: 0.34, w: 0.790, zRear: -0.747, r: 0.145 },
    { y: 0.52, w: 0.786, zRear: -0.744, r: 0.142 },
    { y: 0.71, w: 0.778, zRear: -0.733, r: 0.138 },
    // Vinco horizontal discreto na altura da faixa "JUNGHEINRICH ERC 214"
    { y: 0.745, w: 0.774, zRear: -0.727, r: 0.136 },
    { y: 0.880, w: 0.766, zRear: -0.715, r: 0.132 },
    { y: 0.915, w: 0.746, zRear: -0.575, r: 0.125 },
    { y: 0.930, w: 0.706, zRear: -0.560, r: 0.115 },
  ];

  const rings = profiles.map((p) =>
    sampleRearCowlingRingXZ(p.w, zFront, p.zRear, p.r, p.y, 7)
  );
  return createLoftedHullGeometry(rings, true, true);
}

/**
 * Saia inferior estrutural cinza-carvão com cantos traseiros arredondados (largura exata 0.814 m).
 */
function createLowerChassisSkirtGeometry() {
  const profiles = [
    { y: 0.032, w: 0.796, zFront: 0.003, zRear: -0.735, r: 0.148 },
    { y: 0.065, w: 0.814, zFront: 0.003, zRear: -0.747, r: 0.152 },
    { y: 0.245, w: 0.814, zFront: 0.003, zRear: -0.747, r: 0.152 },
    { y: 0.275, w: 0.796, zFront: 0.003, zRear: -0.740, r: 0.146 },
  ];
  const rings = profiles.map((p) =>
    sampleRearCowlingRingXZ(p.w, p.zFront, p.zRear, p.r, p.y, 8)
  );
  return createLoftedHullGeometry(rings, true, true);
}

/**
 * Armação lateral cinza-carvão do compartimento de bateria (perfil lateral característico em degrau
 * diagonal da foto lateral Image 4, indo de Z=+0.003 atrás da torre até o recorte em Z=-0.525).
 */
function createBatteryFrameSideGeometry() {
  const bevel = 0.006;
  const s = new THREE.Shape();
  // shapeX = worldZ (compensado pelo bevelSize para face dianteira em Z = +0.003), shapeY = worldY
  s.moveTo(0.003 - bevel, 0.246);
  s.lineTo(0.003 - bevel, 0.899);
  s.quadraticCurveTo(0.003 - bevel, 0.916, -0.015, 0.916);
  s.lineTo(-0.395, 0.916);
  s.quadraticCurveTo(-0.435, 0.916, -0.449, 0.874);
  // Transição inclinada característica que acompanha a curva da carenagem amarela traseira
  s.lineTo(-0.522, 0.27);
  s.lineTo(-0.522, 0.246);
  s.closePath();

  // Extrusão de toda a largura da seção da bateria (0.806 m, dentro de 0.814 m)
  return extrudeSideProfile(s, 0.806, bevel);
}

/**
 * Quadro frontal em arco ("U" invertido) do porta-garfos amarelo (Image 1 & Image 5).
 */
function createCarriageArchGeometry() {
  const outer = new THREE.Shape();
  const hw = 0.285;
  const h = 0.355; // de Y=0.085 até Y=0.440
  const r = 0.032;

  outer.moveTo(-hw, 0);
  outer.lineTo(hw, 0);
  outer.lineTo(hw, h - r);
  outer.quadraticCurveTo(hw, h, hw - r, h);
  outer.lineTo(-hw + r, h);
  outer.quadraticCurveTo(-hw, h, -hw, h - r);
  outer.closePath();

  const hole = new THREE.Path();
  const ihw = 0.195;
  const ih = 0.280;
  const ir = 0.024;
  hole.moveTo(-ihw, 0.048);
  hole.lineTo(ihw, 0.048);
  hole.lineTo(ihw, ih - ir);
  hole.quadraticCurveTo(ihw, ih, ihw - ir, ih);
  hole.lineTo(-ihw + ir, ih);
  hole.quadraticCurveTo(-ihw, ih, -ihw, ih - ir);
  hole.closePath();
  outer.holes.push(hole);

  const depth = 0.036;
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Cabeçote superior protetor das roldanas de cada coluna externa da torre (Image 1, 3, 4).
 * Encaixa no topo da coluna externa atingindo exatamente Y = 2.450 m.
 */
function createMastTopHoodGeometry() {
  const bevel = 0.004;
  const s = new THREE.Shape();
  // shapeX = worldZ, shapeY = worldY (compensado pelo bevelSize para topo exato em Y = 2.450 m)
  s.moveTo(0.003 + bevel, 2.139);
  s.lineTo(0.148 - bevel, 2.139);
  s.lineTo(0.148 - bevel, 2.434);
  s.quadraticCurveTo(0.148 - bevel, 2.45 - bevel, 0.132, 2.45 - bevel);
  s.lineTo(-0.008, 2.45 - bevel);
  s.quadraticCurveTo(-0.024, 2.45 - bevel, -0.024, 2.422);
  s.lineTo(-0.024, 2.215);
  s.quadraticCurveTo(-0.024, 2.185, 0.003 + bevel, 2.155);
  s.closePath();

  return extrudeSideProfile(s, 0.068, bevel);
}

/**
 * Braço lateral de proteção — corpo estrutural amarelo (Image 3 & Image 4).
 * Origem local na articulação em Z = -0.605, Y = 0.905.
 */
function createSideArmYellowGeometry() {
  const s = new THREE.Shape();
  // Coordenadas locais (u = dZ, v = dY) relativas ao pivô (Z = -0.605, Y = 0.905)
  // Ponta traseira em dZ = -0.448 (worldZ = -1.053)
  s.moveTo(0.02, -0.025);
  s.lineTo(-0.05, -0.025);
  s.lineTo(-0.23, 0.028);
  s.lineTo(-0.425, 0.098);
  s.quadraticCurveTo(-0.448, 0.108, -0.448, 0.132);
  s.lineTo(-0.448, 0.212);
  s.lineTo(-0.225, 0.148);
  s.lineTo(-0.04, 0.088);
  s.lineTo(0.02, 0.072);
  s.closePath();

  return extrudeSideProfile(s, 0.064, 0.005);
}

/**
 * Braço lateral de proteção — almofada superior/traseira em poliuretano preto (Image 3 & Image 4).
 * Origem local no mesmo pivô (Z = -0.605, Y = 0.905), atingindo worldZ = -1.067 exato.
 */
function createSideArmPadGeometry() {
  const bevel = 0.006;
  const s = new THREE.Shape();
  // u = dZ (até -0.456 - bevel = -0.462 => worldZ = -0.605 - 0.462 = -1.067 exato), v = dY
  s.moveTo(0.018, 0.068);
  s.lineTo(-0.045, 0.084);
  s.lineTo(-0.225, 0.144);
  s.lineTo(-0.432, 0.205);
  s.lineTo(-0.432, 0.118);
  s.quadraticCurveTo(-0.456, 0.118, -0.456, 0.146);
  s.lineTo(-0.456, 0.232);
  s.quadraticCurveTo(-0.456, 0.256, -0.428, 0.256);
  s.lineTo(-0.245, 0.226);
  s.quadraticCurveTo(-0.195, 0.216, -0.155, 0.188);
  s.lineTo(-0.04, 0.128);
  s.quadraticCurveTo(0.018, 0.112, 0.018, 0.088);
  s.closePath();

  return extrudeSideProfile(s, 0.078, bevel);
}

/**
 * Plataforma dobrável do operador (base de aço amarelo + tapete antiderrapante preto).
 * Origem local no pivô (Z = -0.755, Y = 0.102); comprimento local = 0.312 m (até Z = -1.067).
 */
function createRoundedPlatformShape(width, depth, rearRadius) {
  const hw = width / 2;
  const r = Math.min(rearRadius, hw * 0.65, depth * 0.65);
  const s = new THREE.Shape();
  // Em planta (x = worldX, y = -localZ): localZ varia de 0 até -depth => y varia de 0 até +depth
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(hw, depth - r);
  s.quadraticCurveTo(hw, depth, hw - r, depth);
  s.lineTo(-hw + r, depth);
  s.quadraticCurveTo(-hw, depth, -hw, depth - r);
  s.closePath();
  return s;
}

function createPlatformBaseGeometry() {
  // bevel = 0.005: depth 0.307 + 0.005 = 0.312 -> pivô em Z=-0.755 atinge Z=-1.067 exato
  const shape = createRoundedPlatformShape(0.55, 0.307, 0.07);
  return extrudePlanProfile(shape, 0.036, 0.005);
}

function createPlatformMatGeometry() {
  const shape = createRoundedPlatformShape(0.532, 0.291, 0.062);
  return extrudePlanProfile(shape, 0.018, 0.003);
}

/**
 * Corpo ergonômico em asa ("butterfly") da cabeça do timão Jungheinrich (Image 2 & Image 3).
 */
function createTillerWingHeadGeometry() {
  const s = new THREE.Shape();
  // Desenhado em planta (x = largura X, y = profundidade -Z)
  s.moveTo(-0.075, -0.055);
  s.lineTo(0.075, -0.055);
  s.quadraticCurveTo(0.145, -0.045, 0.21, 0.008);
  s.quadraticCurveTo(0.222, 0.025, 0.205, 0.048);
  s.quadraticCurveTo(0.185, 0.068, 0.145, 0.062);
  s.quadraticCurveTo(0.11, 0.052, 0.088, 0.072);
  s.lineTo(-0.088, 0.072);
  s.quadraticCurveTo(-0.11, 0.052, -0.145, 0.062);
  s.quadraticCurveTo(-0.185, 0.068, -0.205, 0.048);
  s.quadraticCurveTo(-0.222, 0.025, -0.21, 0.008);
  s.quadraticCurveTo(-0.145, -0.045, -0.075, -0.055);
  s.closePath();

  const geo = extrudePlanProfile(s, 0.064, 0.012);
  geo.translate(0, -0.032, 0);
  return geo;
}

/**
 * Borboleta verde de aceleração do timão (Jungheinrich green drive rocker).
 */
function createGreenThrottleWingGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.019, 0);
  s.lineTo(0.019, 0);
  s.quadraticCurveTo(0.024, 0.026, 0.017, 0.052);
  s.quadraticCurveTo(0.008, 0.062, 0, 0.062);
  s.quadraticCurveTo(-0.008, 0.062, -0.017, 0.052);
  s.quadraticCurveTo(-0.024, 0.026, -0.019, 0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -0.012);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Retorna o conjunto em cache de todas as geometrias esculpidas da Electric Forklift.
 */
export function getCachedElectricForkliftGeometries() {
  if (cachedGeometries) return cachedGeometries;

  cachedGeometries = {
    forkTipGeo: createTaperedForkTipGeometry(),
    rearCowlingGeo: createRearYellowCowlingGeometry(),
    lowerSkirtGeo: createLowerChassisSkirtGeometry(),
    batteryFrameGeo: createBatteryFrameSideGeometry(),
    carriageArchGeo: createCarriageArchGeometry(),
    mastTopHoodGeo: createMastTopHoodGeometry(),
    sideArmYellowGeo: createSideArmYellowGeometry(),
    sideArmPadGeo: createSideArmPadGeometry(),
    platformBaseGeo: createPlatformBaseGeometry(),
    platformMatGeo: createPlatformMatGeometry(),
    tillerHeadGeo: createTillerWingHeadGeometry(),
    throttleWingGeo: createGreenThrottleWingGeometry(),
  };

  return cachedGeometries;
}

/**
 * Helper seguro para gerar CanvasTexture somente no cliente (evita erro em SSR Next.js).
 */
function getOrCreateCanvasTexture(key, width, height, drawFn) {
  if (cachedTextures.has(key)) return cachedTextures.get(key);
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  drawFn(ctx, width, height);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  cachedTextures.set(key, texture);
  return texture;
}

/**
 * Textura procedural do emblema traseiro "JUNGHEINRICH / ERC 214" (Image 2 & Image 3).
 */
export function getRearBrandingTexture() {
  return getOrCreateCanvasTexture("ef_rear_branding_v1", 512, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);

    // Logo principal JUNGHEINRICH em cinza-carvão inclinado/bold
    ctx.save();
    ctx.fillStyle = "#1c1e22";
    ctx.font = "italic 900 54px 'Inter', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText("JUNGHEINRICH", w - 20, 62);

    // Seta vermelha sutil característica à esquerda do J
    ctx.fillStyle = "#c8232c";
    ctx.beginPath();
    ctx.moveTo(32, 62);
    ctx.lineTo(54, 48);
    ctx.lineTo(50, 74);
    ctx.closePath();
    ctx.fill();

    // Subtítulo ERC 214 em branco suave / cinza claro (como na foto 2)
    ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
    ctx.font = "italic 700 32px 'Inter', 'Helvetica Neue', Arial, sans-serif";
    ctx.fillText("ERC 214", w - 24, 118);
    ctx.restore();
  });
}

/**
 * Textura procedural da lateral da torre externa (Image 1, 3, 4):
 * - Letreiro vertical "JUNGHEINRICH" + seta vermelha
 * - Etiqueta QR Code + "EMP 026"
 * - Adesivo circular de advertência no topo
 */
export function getMastSideDecalTexture() {
  return getOrCreateCanvasTexture("ef_mast_side_decal_v1", 160, 1024, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);

    // 1) Ícone circular de segurança ("Não colocar as mãos") próximo ao topo
    ctx.save();
    const cy = 78;
    const cx = w / 2;
    ctx.fillStyle = "#f4f4f5";
    ctx.beginPath();
    ctx.arc(cx, cy, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c8232c";
    ctx.lineWidth = 10;
    ctx.stroke();

    // Silhueta escura interna + faixa diagonal vermelha
    ctx.fillStyle = "#18181b";
    ctx.fillRect(cx - 14, cy - 16, 28, 32);
    ctx.strokeStyle = "#c8232c";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx - 28, cy - 28);
    ctx.lineTo(cx + 28, cy + 28);
    ctx.stroke();
    ctx.restore();

    // 2) Tag retangular amarela/branca "EMP 026"
    ctx.save();
    ctx.fillStyle = "#e8e8ea";
    ctx.fillRect(28, 224, w - 56, 40);
    ctx.strokeStyle = "#3f3f46";
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 224, w - 56, 40);
    ctx.fillStyle = "#18181b";
    ctx.font = "700 20px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("EMP 026", w / 2, 245);
    ctx.restore();

    // 3) QR Code + borda laranja/amarela (como na Image 4)
    ctx.save();
    const qx = 30;
    const qy = 335;
    const qs = w - 60;
    ctx.fillStyle = "#f4f4f5";
    ctx.fillRect(qx, qy, qs, qs + 24);
    ctx.fillStyle = "#18181b";
    const cell = 8;
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const isCorner =
          (r < 3 && c < 3) || (r < 3 && c > 6) || (r > 6 && c < 3);
        const hash = (r * 31 + c * 17) % 5;
        if (isCorner || hash === 0 || hash === 2) {
          ctx.fillRect(qx + 10 + c * cell, qy + 8 + r * cell, cell - 1, cell - 1);
        }
      }
    }
    ctx.font = "700 14px monospace";
    ctx.textAlign = "center";
    ctx.fillText("EMP 026", w / 2, qy + qs + 13);
    ctx.restore();

    // 4) Letreiro vertical "JUNGHEINRICH" lido de baixo para cima + seta vermelha embaixo
    ctx.save();
    ctx.translate(w / 2, 745);
    ctx.rotate(-Math.PI / 2);

    ctx.fillStyle = "#c8232c";
    ctx.beginPath();
    ctx.moveTo(-210, 0);
    ctx.lineTo(-182, -16);
    ctx.lineTo(-186, 16);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#1b1d20";
    ctx.font = "italic 900 44px 'Inter', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("JUNGHEINRICH", -174, 2);
    ctx.restore();
  });
}

/**
 * Textura procedural da placa técnica e adesivos na porta lateral da bateria (Image 1, 3, 4).
 */
export function getBatteryDoorDecalTexture() {
  return getOrCreateCanvasTexture("ef_battery_door_v1", 320, 560, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);

    // 1) Placa de especificações técnicas cinza/branca (meio-superior)
    ctx.fillStyle = "#d8dce0";
    ctx.fillRect(68, 128, 184, 152);
    ctx.strokeStyle = "#52525b";
    ctx.lineWidth = 3;
    ctx.strokeRect(68, 128, 184, 152);

    // Linhas de tabela técnica
    ctx.fillStyle = "#27272a";
    ctx.font = "700 14px monospace";
    ctx.fillText("JUNGHEINRICH", 82, 150);
    ctx.fillStyle = "#52525b";
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(82, 164 + i * 15, i % 2 === 0 ? 150 : 112, 5);
    }
    // Pequenos ícones circulares de aviso na base da placa
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(92 + i * 32, 264, 9, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? "#2563eb" : "#3f3f46";
      ctx.fill();
    }

    // 2) Etiqueta branca com código de barras logo abaixo
    ctx.fillStyle = "#e4e4e7";
    ctx.fillRect(68, 294, 148, 72);
    ctx.fillStyle = "#18181b";
    for (let x = 78; x < 164; x += 5) {
      const bw = ((x * 7) % 3) + 1;
      ctx.fillRect(x, 304, bw, 22);
    }
    ctx.fillStyle = "#52525b";
    ctx.fillRect(78, 338, 118, 6);
    ctx.fillRect(78, 350, 86, 5);

    // 3) Adesivo cinza claro inferior com ícones de reciclagem / bateria Pb (como na Image 4)
    ctx.fillStyle = "#a1a5ac";
    ctx.fillRect(102, 412, 116, 70);
    ctx.strokeStyle = "#27272a";
    ctx.lineWidth = 3;
    ctx.strokeRect(102, 412, 116, 70);

    // Símbolo reciclagem (esquerda) + lixeira riscada (direita)
    ctx.beginPath();
    ctx.arc(134, 444, 16, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeRect(172, 430, 26, 28);
    ctx.beginPath();
    ctx.moveTo(168, 426);
    ctx.lineTo(202, 462);
    ctx.moveTo(202, 426);
    ctx.lineTo(168, 462);
    ctx.stroke();

    ctx.fillStyle = "#18181b";
    ctx.font = "700 13px sans-serif";
    ctx.fillText("Pb", 126, 474);
    ctx.fillText("Pb", 178, 474);
  });
}

/**
 * Textura procedural antiderrapante texturizada do tapete da plataforma (Image 2 & Image 3).
 */
export function getPlatformMatTexture() {
  return getOrCreateCanvasTexture("ef_platform_mat_v1", 256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#33363b";
    ctx.fillRect(0, 0, w, h);

    // Padrão regular de pastilhas antiderrapantes (studs de borracha)
    const step = 16;
    for (let y = 8; y < h; y += step) {
      for (let x = 8; x < w; x += step) {
        ctx.fillStyle = "#41454c";
        ctx.beginPath();
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#26282c";
        ctx.beginPath();
        ctx.arc(x + 1.2, y + 1.2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

/**
 * Textura procedural da corrente articulada de elevação (leaf chain) da torre (Image 1 & Image 5).
 */
export function getLiftChainTexture() {
  return getOrCreateCanvasTexture("ef_lift_chain_v1", 64, 512, (ctx, w, h) => {
    ctx.fillStyle = "#1c1e22";
    ctx.fillRect(0, 0, w, h);

    const linkH = 16;
    for (let y = 0; y < h; y += linkH) {
      const alt = Math.floor(y / linkH) % 2 === 0;
      ctx.fillStyle = alt ? "#383c42" : "#2c3036";
      ctx.fillRect(6, y + 2, w - 12, linkH - 4);

      // Pinos laterais metálicos dos elos
      ctx.fillStyle = "#5a6069";
      ctx.fillRect(10, y + 5, 10, 6);
      ctx.fillRect(w - 20, y + 5, 10, 6);

      // Separador escuro entre elos
      ctx.fillStyle = "#141619";
      ctx.fillRect(4, y, w - 8, 2);
    }
  });
}
