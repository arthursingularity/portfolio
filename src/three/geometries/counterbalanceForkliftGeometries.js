import * as THREE from "three";

/**
 * Dimensões métricas exatas da Empilhadeira Contrabalançada (Yale ERP20UX / 20UX)
 * calibradas diretamente das fotografias ortográficas de estúdio (razão L/H = 1.3768):
 * - Comprimento (Z): 3.442 m  [-1.721 .. +1.721] (+Z = ponta dos garfos, -Z = traseira do contrapeso)
 * - Largura (X):     1.251 m  [-0.6255 .. +0.6255] (face externa dos pneus dianteiros)
 * - Altura (Y):      2.500 m  [ 0.000 .. +2.500] (pneus em Y=0, topo do giroflex/setas em Y=2.500)
 */
export const COUNTERBALANCE_FORKLIFT_DIMENSIONS = {
  length: 3.442,
  width: 1.251,
  height: 2.5,
  halfLength: 1.721,
  halfWidth: 0.6255,
  // Estações longitudinais calibradas em 1:1 da vista lateral (soma = 3.442 m)
  zCounterweightRear: -1.721,
  zRearAxle: -1.405,
  zBatteryFront: -0.5,
  zFrontAxle: 0.16,
  zMastRear: 0.2,
  zMastFront: 0.46,
  zForkHeelFront: 0.566,
  zForkTip: 1.721,
  defaultForkLength: 1.155,
  mastTopHeight: 2.285,
  ropsRoofHeight: 2.435,
};

let cachedGeometries = null;
const cachedTextures = new Map();

/**
 * Cria malha fechada a partir de anéis ordenados CCW vistos da direção de progressão.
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
      pushTri(cur[i], cur[ni], nxt[i], [u0, v0], [u1, v0], [u0, v1]);
      pushTri(cur[ni], nxt[ni], nxt[i], [u1, v0], [u1, v1], [u0, v1]);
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
 * Gera anel em planta (XZ, CCW visto de +Y) com frente plana em zFront e traseira arredondada em zRear.
 */
function sampleCounterweightRingXZ(width, zFront, zRear, rearRadius, y, cornerSteps = 9) {
  const hw = width / 2;
  const rr = Math.min(rearRadius, hw * 0.9, Math.max(0.03, zFront - zRear - 0.015));
  const fr = 0.018;
  const pts = [];

  const arcTopDown = (cx, cz, r, a0, a1, steps) => {
    for (let s = 0; s <= steps; s++) {
      const a = a0 + (a1 - a0) * (s / steps);
      pts.push([cx + Math.cos(a) * r, y, cz - Math.sin(a) * r]);
    }
  };

  arcTopDown(hw - fr, zFront - fr, fr, -Math.PI / 2, 0, 2);
  arcTopDown(hw - rr, zRear + rr, rr, 0, Math.PI / 2, cornerSteps);
  arcTopDown(-hw + rr, zRear + rr, rr, Math.PI / 2, Math.PI, cornerSteps);
  arcTopDown(-hw + fr, zFront - fr, fr, Math.PI, Math.PI * 1.5, 2);
  return pts;
}

/**
 * Anel retangular arredondado no plano XY (CCW visto de +Z) para a ponta forjada dos garfos.
 */
function sampleRoundedRectXY(w, yBot, yTop, r, z, steps = 2) {
  const hw = w / 2;
  const cr = Math.min(r, hw * 0.45, (yTop - yBot) * 0.45);
  const pts = [];
  const arc = (cx, cy, rad, a0, a1) => {
    for (let s = 0; s <= steps; s++) {
      const a = a0 + (a1 - a0) * (s / steps);
      pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, z]);
    }
  };
  arc(hw - cr, yBot + cr, cr, -Math.PI / 2, 0);
  arc(hw - cr, yTop - cr, cr, 0, Math.PI / 2);
  arc(-hw + cr, yTop - cr, cr, Math.PI / 2, Math.PI);
  arc(-hw + cr, yBot + cr, cr, Math.PI, Math.PI * 1.5);
  return pts;
}

/**
 * Extrusão de perfil lateral desenhado em (shapeX = worldZ, shapeY = worldY),
 * extrudado simetricamente ao longo de X com espessura final `thickness` (incluindo bevel).
 */
function extrudeSideProfile(shape, thickness, bevel = 0.005, curveSegments = 12) {
  const coreDepth = Math.max(0.002, thickness - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments,
  });
  geo.translate(0, 0, -coreDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Contrapeso traseiro amarelo esculpido Yale ERP20UX (Image 2 & Image 5).
 * Chanfro inferior diagonal agudo revelando ambos os pneus traseiros (eixo em Z = -1.405),
 * quadris alargados em Y ≈ 0.62..0.90 (1.12 m) e face traseira exata em Z = -1.721 m.
 */
function createCounterweightGeometry() {
  const profiles = [
    // Bloco central inferior estreito entre os pneus traseiros (Image 5)
    { y: 0.175, w: 0.67, zFront: -1.46, zRear: -1.675, r: 0.11 },
    { y: 0.25, w: 0.7, zFront: -1.45, zRear: -1.698, r: 0.125 },
    // Chanfros diagonais subindo acima das rodas traseiras (Image 5)
    { y: 0.42, w: 0.88, zFront: -1.42, zRear: -1.714, r: 0.17 },
    { y: 0.56, w: 1.07, zFront: -1.24, zRear: -1.72, r: 0.21 },
    { y: 0.68, w: 1.12, zFront: -1.16, zRear: -1.721, r: 0.22 },
    { y: 0.88, w: 1.11, zFront: -1.16, zRear: -1.714, r: 0.215 },
    // Ombro superior levemente inclinado para dentro até o tampo traseiro (Y = 1.168)
    { y: 1.06, w: 1.06, zFront: -1.16, zRear: -1.692, r: 0.2 },
    { y: 1.135, w: 1.02, zFront: -1.16, zRear: -1.668, r: 0.19 },
    { y: 1.168, w: 0.96, zFront: -1.16, zRear: -1.635, r: 0.175 },
  ];

  const rings = profiles.map((p) =>
    sampleCounterweightRingXZ(p.w, p.zFront, p.zRear, p.r, p.y, 9)
  );
  return createLoftedHullGeometry(rings, true, true);
}

/**
 * Painel lateral traseiro/contrapeso superior sobre o arco da roda traseira +
 * porta da bateria + soleira baixa ("Yale") + para-lama dianteiro (Image 2, 1:1).
 */
function createSideChassisPanelGeometry() {
  const bevel = 0.008;
  const s = new THREE.Shape();
  // shapeX = worldZ, shapeY = worldY (compensado pelo bevel)
  // Inicia atrás da roda traseira e contorna o arco POR CIMA (sentido horário = ângulo decrescente)
  s.absarc(-1.405, 0.275, 0.305, Math.PI - 0.68, -0.32, true);
  // Soleira inferior horizontal reta entre os pneus (Y = 0.170, logo "Yale")
  s.lineTo(-0.18, 0.178);
  // Contorna o arco da roda dianteira POR CIMA (centro Z = +0.160, Y = 0.348, R = 0.382)
  s.absarc(0.16, 0.348, 0.382, Math.PI + 0.45, 0.58, true);
  // Topo curto do para-lama dianteiro seguindo para trás até atrás da coluna ROPS
  s.lineTo(0.465, 0.665);
  s.quadraticCurveTo(0.44, 0.77, 0.28, 0.778);
  s.lineTo(0.08, 0.78);
  // Ombro amarelo diagonal descendo atrás da coluna ROPS até o degrau de embarque (Image 2)
  s.lineTo(-0.02, 0.885);
  s.lineTo(-0.185, 0.745);
  s.lineTo(-0.195, 0.49);
  // Degrau horizontal de embarque (Z = -0.195 -> -0.50, Y = 0.49)
  s.lineTo(-0.5, 0.49);
  // Frente quase vertical da caixa de bateria com curva superior justa (característica Yale UX, Image 2!)
  s.lineTo(-0.51, 1.035);
  s.quadraticCurveTo(-0.518, 1.185, -0.668, 1.2);
  // Teto longo quase plano da tampa da bateria descendo sutilmente para o contrapeso traseiro
  s.lineTo(-1.42, 1.2);
  s.lineTo(-1.46, 1.158);
  s.lineTo(-1.64, 1.142);
  s.quadraticCurveTo(-1.675, 0.9, -1.64, 0.47);
  s.closePath();

  return extrudeSideProfile(s, 0.165, bevel, 20);
}

/**
 * Ressalto lateral curvo estilizado (vinco arqueado em relevo na porta da bateria, Images 1, 2, 6).
 */
function createSideDoorSculptBulgeGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.555, 0.54);
  s.lineTo(-1.39, 0.81);
  s.lineTo(-1.39, 1.135);
  s.lineTo(-0.68, 1.145);
  s.quadraticCurveTo(-0.565, 1.135, -0.555, 1.01);
  s.closePath();

  return extrudeSideProfile(s, 0.024, 0.008, 12);
}

/**
 * Corpo central amarelo da caixa de bateria sob o assento (Image 2 & Image 3).
 */
function createCenterBatteryBoxGeometry() {
  const bevel = 0.01;
  const s = new THREE.Shape();
  s.moveTo(-1.44, 0.22);
  s.lineTo(-0.505, 0.22);
  s.lineTo(-0.512, 1.04);
  s.quadraticCurveTo(-0.518, 1.19, -0.668, 1.2);
  s.lineTo(-1.44, 1.2);
  s.closePath();

  return extrudeSideProfile(s, 0.88, bevel, 14);
}

/**
 * Painel trapezoidal esculpido superior da face traseira do contrapeso (emoldura "Yale" e refletores, Image 5).
 */
function createRearFasciaBezelGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.44, 0.14);
  s.lineTo(0.44, 0.14);
  s.lineTo(0.39, -0.02);
  s.lineTo(0.3, -0.045);
  s.lineTo(0.24, -0.145);
  s.lineTo(-0.24, -0.145);
  s.lineTo(-0.3, -0.045);
  s.lineTo(-0.39, -0.02);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.009);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Refletor/lanterna traseira vermelha trapezoidal (Image 5).
 * sign = +1 (lado +X local) ou -1 (lado -X local), com determinante +1 (sem scale negativo).
 */
function createRearReflectorGeometry(sign = 1) {
  const s = new THREE.Shape();
  // Em coordenadas locais do painel traseiro (+Z para fora):
  // topo largo plano, base mais estreita inclinada acompanhando a moldura trapezoidal
  const pts = [
    [-0.068 * sign, 0.036],
    [0.064 * sign, 0.036],
    [0.048 * sign, -0.034],
    [-0.032 * sign, -0.028],
  ];
  // Garante orientação CCW em ambos os sinais
  const ordered = sign > 0 ? pts : [...pts].reverse();
  s.moveTo(ordered[0][0], ordered[0][1]);
  for (let i = 1; i < ordered.length; i++) {
    s.lineTo(ordered[i][0], ordered[i][1]);
  }
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.004);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Arco lateral contínuo preto do protetor superior (ROPS, Image 2 & Image 6):
 * coluna traseira vertical reta + teto reto + dobra curva superior + perna dianteira reta inclinada.
 */
function createRopsMainArchGeometry() {
  const curve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 1.13, -1.39),
      new THREE.Vector3(0, 2.34, -1.39),
      new THREE.Vector3(0, 2.405, -1.33),
      new THREE.Vector3(0, 2.405, -0.58),
      new THREE.Vector3(0, 2.365, -0.43),
      new THREE.Vector3(0, 2.23, -0.295),
      new THREE.Vector3(0, 1.98, -0.19),
      new THREE.Vector3(0, 0.74, 0.155),
    ],
    false,
    "centripetal",
    0.25
  );
  const geo = new THREE.TubeGeometry(curve, 52, 0.032, 12, false);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Aba lateral em chapa preta do visor frontal em balanço do teto ROPS (Image 1, 2, 6).
 * Avança horizontalmente à frente da curva dos arcos tubulares até Z = -0.19 m.
 */
function createRopsFrontVisorCheekGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.56, 2.435);
  s.lineTo(-0.19, 2.435);
  s.lineTo(-0.28, 2.295);
  s.lineTo(-0.46, 2.295);
  s.quadraticCurveTo(-0.53, 2.36, -0.56, 2.435);
  s.closePath();

  return extrudeSideProfile(s, 0.022, 0.002, 8);
}

/**
 * Grade de carga tubular branco-creme em "U" invertido com cantos arredondados (Image 1 & 6).
 * Largura 1.050 m, altura total 0.565 m (Y = 0.655 .. 1.220, nivelada com o capô amarelo!).
 */
function createLoadBackrestPerimeterGeometry() {
  const outer = new THREE.Shape();
  const hw = 0.525;
  const h = 0.565;
  const r = 0.11;

  outer.moveTo(-hw, 0);
  outer.lineTo(hw, 0);
  outer.lineTo(hw, h - r);
  outer.quadraticCurveTo(hw, h, hw - r, h);
  outer.lineTo(-hw + r, h);
  outer.quadraticCurveTo(-hw, h, -hw, h - r);
  outer.closePath();

  const hole = new THREE.Path();
  const wall = 0.032;
  const ihw = hw - wall;
  const ih = h - wall;
  const ir = r - wall * 0.75;
  hole.moveTo(-ihw, 0.082);
  hole.lineTo(ihw, 0.082);
  hole.lineTo(ihw, ih - ir);
  hole.quadraticCurveTo(ihw, ih, ihw - ir, ih);
  hole.lineTo(-ihw + ir, ih);
  hole.quadraticCurveTo(-ihw, ih, -ihw, ih - ir);
  hole.closePath();
  outer.holes.push(hole);

  const depth = 0.028;
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Ponta forjada afunilada creme-branca de cada garfo contrabalançado (comprimento 0.42 m).
 */
function createCounterbalanceForkTipGeometry() {
  const rings = [
    sampleRoundedRectXY(0.122, 0.018, 0.06, 0.004, 0.0, 2),
    sampleRoundedRectXY(0.122, 0.018, 0.052, 0.004, 0.14, 2),
    sampleRoundedRectXY(0.118, 0.018, 0.041, 0.004, 0.28, 2),
    sampleRoundedRectXY(0.104, 0.019, 0.031, 0.0035, 0.385, 2),
    sampleRoundedRectXY(0.078, 0.021, 0.027, 0.0025, 0.42, 2),
  ];
  return createLoftedHullGeometry(rings, true, true);
}

/**
 * Pneu industrial maciço com ombros arredondados via LatheGeometry (girado para eixo X).
 * Garante largura externa exata `width` e raio externo exato `radius`.
 */
function createRoundedTireGeometry(radius, width) {
  const hw = width / 2;
  const rimR = radius * 0.56;
  const shoulderR = radius * 0.945;
  const innerLip = hw * 0.84;
  // Perfil em (x = raio, y = eixo axial)
  const pts = [
    new THREE.Vector2(rimR, -innerLip),
    new THREE.Vector2(radius * 0.72, -hw * 0.95),
    new THREE.Vector2(shoulderR, -hw),
    new THREE.Vector2(radius, -hw * 0.86),
    new THREE.Vector2(radius, hw * 0.86),
    new THREE.Vector2(shoulderR, hw),
    new THREE.Vector2(radius * 0.72, hw * 0.95),
    new THREE.Vector2(rimR, innerLip),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Peças anatômicas do banco de suspensão em vinil preto (Image 3).
 */
function createRoundedPadGeo(w, h, thickness, radius, bevel = 0.018) {
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(radius, hw * 0.85, hh * 0.85);
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.translate(0, 0, -thickness / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Encosto trapezoidal anatômico do assento Yale UX (Image 3 & Image 5).
 */
function createSeatBackrestGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.225, -0.235);
  s.lineTo(0.225, -0.235);
  s.quadraticCurveTo(0.255, -0.05, 0.22, 0.165);
  s.quadraticCurveTo(0.2, 0.245, 0.105, 0.25);
  s.lineTo(-0.105, 0.25);
  s.quadraticCurveTo(-0.2, 0.245, -0.22, 0.165);
  s.quadraticCurveTo(-0.255, -0.05, -0.225, -0.235);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.translate(0, 0, -0.034);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Apoio de braço escamoteável espesso acolchoado (Image 3).
 */
function createThickArmrestGeometry() {
  const s = new THREE.Shape();
  // shapeX = dZ (+Z frente), shapeY = dY
  s.moveTo(-0.08, -0.032);
  s.lineTo(0.26, -0.024);
  s.quadraticCurveTo(0.32, -0.018, 0.325, 0.012);
  s.quadraticCurveTo(0.32, 0.038, 0.25, 0.042);
  s.lineTo(-0.06, 0.048);
  s.quadraticCurveTo(-0.095, 0.042, -0.095, 0.006);
  s.quadraticCurveTo(-0.095, -0.026, -0.08, -0.032);
  s.closePath();

  return extrudeSideProfile(s, 0.082, 0.012, 8);
}

/**
 * Alça curva ergonômica de embarque montada na coluna dianteira esquerda ROPS (Image 2 & 6).
 */
function createGrabHandleGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.18, 0.05),
    new THREE.Vector3(0, 0.145, -0.038),
    new THREE.Vector3(0, -0.115, -0.082),
    new THREE.Vector3(0, -0.18, 0.01),
  ]);
  return new THREE.TubeGeometry(curve, 18, 0.015, 10, false);
}

/**
 * Retorna todas as geometrias em cache da Empilhadeira Contrabalançada Yale ERP20UX.
 */
export function getCachedCounterbalanceForkliftGeometries() {
  if (cachedGeometries) return cachedGeometries;

  const seatCushionGeo = createRoundedPadGeo(0.47, 0.45, 0.068, 0.085, 0.024);
  seatCushionGeo.rotateX(-Math.PI / 2);

  const bootPleatGeo = createRoundedPadGeo(0.45, 0.43, 0.018, 0.06, 0.014);
  bootPleatGeo.rotateX(-Math.PI / 2);

  cachedGeometries = {
    counterweightGeo: createCounterweightGeometry(),
    sideChassisGeo: createSideChassisPanelGeometry(),
    sideDoorBulgeGeo: createSideDoorSculptBulgeGeometry(),
    centerHoodGeo: createCenterBatteryBoxGeometry(),
    rearFasciaBezelGeo: createRearFasciaBezelGeometry(),
    rearReflectorPosGeo: createRearReflectorGeometry(1),
    rearReflectorNegGeo: createRearReflectorGeometry(-1),
    ropsArchGeo: createRopsMainArchGeometry(),
    ropsVisorCheekGeo: createRopsFrontVisorCheekGeometry(),
    loadBackrestGeo: createLoadBackrestPerimeterGeometry(),
    forkTipGeo: createCounterbalanceForkTipGeometry(),
    frontTireGeo: createRoundedTireGeometry(0.348, 0.22),
    rearTireGeo: createRoundedTireGeometry(0.275, 0.195),
    seatCushionGeo,
    bootPleatGeo,
    seatBackGeo: createSeatBackrestGeometry(),
    armrestGeo: createThickArmrestGeometry(),
    grabHandleGeo: createGrabHandleGeometry(),
  };

  return cachedGeometries;
}

/**
 * Helper seguro para gerar CanvasTexture somente no cliente (evita erro em SSR).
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
 * Logo preto limpo "Yale" (contrapeso traseiro e saias laterais, Images 1, 2, 5, 6).
 */
export function getYaleWordmarkTexture() {
  return getOrCreateCanvasTexture("cb_yale_clean_v2", 512, 192, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#16181a";
    ctx.font = "italic 900 138px 'Inter', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Yale", w / 2, h / 2 + 6);
  });
}

/**
 * Decalque vertical amarelo limpo "Yale" + triângulo de içamento + placa dupla de aviso na torre (Images 1, 2, 6).
 */
export function getMastYaleCleanDecalTexture() {
  return getOrCreateCanvasTexture("cb_mast_yale_v2", 180, 1024, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);

    // Pequeno triângulo branco de ponto de içamento no canto superior esquerdo/frontal (Image 2)
    ctx.fillStyle = "#f4f4f5";
    ctx.beginPath();
    ctx.moveTo(46, 26);
    ctx.lineTo(68, 62);
    ctx.lineTo(24, 62);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#18181b";
    ctx.fillRect(43, 40, 6, 16);

    // Logo vertical "Yale" em amarelo ouro vivo lido de baixo para cima
    ctx.save();
    ctx.translate(w / 2, 295);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#f4c016";
    ctx.font = "italic 900 94px 'Inter', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Yale", 0, 2);
    ctx.restore();

    // Placa retangular branca com dois pictogramas de proibição vermelhos (Image 2 & 6)
    const py = 740;
    ctx.fillStyle = "#f4f4f5";
    ctx.fillRect(18, py, w - 36, 54);
    ctx.strokeStyle = "#27272a";
    ctx.lineWidth = 2;
    ctx.strokeRect(18, py, w - 36, 54);

    for (const cx of [w * 0.34, w * 0.66]) {
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, py + 27, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 12, py + 15);
      ctx.lineTo(cx + 12, py + 39);
      ctx.stroke();
    }
  });
}

/**
 * Decalque vertical amarelo "20UX" na coluna traseira da grade ROPS (Image 1).
 */
export function getPillar20UXTexture() {
  return getOrCreateCanvasTexture("cb_pillar_20ux_v2", 128, 384, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#f4c016";
    ctx.font = "italic 900 66px 'Inter', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("20UX", 0, 0);
    ctx.restore();
  });
}

/**
 * Bolso de manual preto limpo nas costas do assento (Image 5).
 */
export function getSeatBackManualTexture() {
  return getOrCreateCanvasTexture("cb_seat_manual_v2", 256, 320, (ctx, w, h) => {
    ctx.fillStyle = "#222529";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#111315";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.font = "600 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("REPLACE OPERATING MANUAL", w / 2, 118);
    ctx.fillRect(66, 130, w - 132, 3);
    ctx.fillRect(82, 140, w - 164, 3);
  });
}

/**
 * Display LCD multifuncional do painel do operador (Image 4: tela azul-prata, 5 botões inferiores, D-pad).
 */
export function getDashboardLcdTexture() {
  return getOrCreateCanvasTexture("cb_dash_lcd_v2", 384, 224, (ctx, w, h) => {
    // Moldura cinza-grafite arredondada
    ctx.fillStyle = "#5c636c";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#272b30";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    // Tela LCD retroiluminada cinza-azulada dividida em 2 painéis (Image 4)
    ctx.fillStyle = "#a9c0d1";
    ctx.fillRect(30, 28, 232, 122);
    ctx.strokeStyle = "#6c7f8f";
    ctx.lineWidth = 3;
    ctx.strokeRect(30, 28, 232, 122);
    ctx.beginPath();
    ctx.moveTo(132, 28);
    ctx.lineTo(132, 150);
    ctx.stroke();

    // 5 botões cinza-claro na base inferior da tela
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = "#d4d8dd";
      ctx.fillRect(36 + i * 44, 164, 32, 28);
    }

    // Teclas direcionais brancas (D-pad) à direita
    const dx = 318;
    const dy = 94;
    ctx.fillStyle = "#e4e7eb";
    ctx.fillRect(dx - 10, dy - 38, 20, 20);
    ctx.fillRect(dx - 10, dy + 18, 20, 20);
    ctx.fillRect(dx - 34, dy - 10, 20, 20);
    ctx.fillRect(dx + 14, dy - 10, 20, 20);
    ctx.beginPath();
    ctx.arc(dx, dy, 8, 0, Math.PI * 2);
    ctx.fill();
  });
}

/**
 * Pedal acelerador duplo amarelo Yale com setas pretas Frente / Ré (Monotrol, Image 4).
 */
export function getYellowDirectionPedalTexture() {
  return getOrCreateCanvasTexture("cb_yellow_pedal_v2", 256, 160, (ctx, w, h) => {
    ctx.fillStyle = "#e8a820";
    ctx.fillRect(0, 0, w, h);

    // Divisória central rebaixada entre frente e ré
    ctx.fillStyle = "#b87f10";
    ctx.fillRect(w / 2 - 4, 0, 8, h);

    // Seta preta para CIMA (lado esquerdo = frente)
    ctx.fillStyle = "#1b1d20";
    ctx.beginPath();
    ctx.moveTo(64, 24);
    ctx.lineTo(104, 78);
    ctx.lineTo(82, 78);
    ctx.lineTo(82, 130);
    ctx.lineTo(46, 130);
    ctx.lineTo(46, 78);
    ctx.lineTo(24, 78);
    ctx.closePath();
    ctx.fill();

    // Seta preta para BAIXO (lado direito = ré)
    ctx.beginPath();
    ctx.moveTo(192, 136);
    ctx.lineTo(232, 82);
    ctx.lineTo(210, 82);
    ctx.lineTo(210, 30);
    ctx.lineTo(174, 30);
    ctx.lineTo(174, 82);
    ctx.lineTo(152, 82);
    ctx.closePath();
    ctx.fill();
  });
}

/**
 * Sulcos profundos de pneus industriais maciços Yale (Image 1, 2, 5, 6).
 */
export function getIndustrialTireTreadTexture() {
  return getOrCreateCanvasTexture("cb_tire_tread_v2", 256, 512, (ctx, w, h) => {
    ctx.fillStyle = "#15171a";
    ctx.fillRect(0, 0, w, h);

    const rows = 14;
    const rowH = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      ctx.fillStyle = "#292d33";
      // Blocos alternados robustos estilo pneu superelástico
      ctx.fillRect(6, y + 4, w * 0.41, rowH - 9);
      ctx.fillRect(w * 0.53, (y + rowH * 0.5) % h + 2, w * 0.41, rowH - 9);
    }
    ctx.fillStyle = "#0e1012";
    ctx.fillRect(w * 0.465, 0, w * 0.07, h);
  });
}
