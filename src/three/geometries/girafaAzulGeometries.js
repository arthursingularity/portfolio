import * as THREE from "three";

/**
 * Dimensões métricas exatas da Plataforma Elevatória Tesoura ("Girafa Azul")
 * calibradas em 1:1 das fotografias (Comprimento = 2.884 m, Largura = 1.251 m):
 * - Comprimento (Z): 2.884 m  [-1.442 .. +1.442] (+Z = frente / controle, -Z = traseira / escada)
 * - Largura (X):     1.251 m  [-0.6255 .. +0.6255] (face externa das longarinas/para-choques azuis)
 * - Altura (Y):      2.735 m  [ 0.000 .. +2.735] (topo do guarda-corpo em 2.678 m + olhais em 2.735 m)
 */
export const GIRAFA_AZUL_DIMENSIONS = {
  length: 2.884,
  width: 1.251,
  height: 2.735,
  railTopHeight: 2.678,
  halfLength: 1.442,
  halfWidth: 0.6255,
  wheelRadius: 0.206,
  wheelWidth: 0.145,
  zRearWheel: -0.943,
  zFrontWheel: 0.904,
  chassisHalfWidth: 0.565,
  platformHalfWidth: 0.575,
  platformZMin: -1.21,
  platformZMax: 1.151,
};

let cachedGeometries = null;
const cachedTextures = new Map();

/**
 * Longarina/para-choque lateral azul de ponta a ponta (2.884 m exatos: Z = -1.442 .. +1.442),
 * com pontas salientes arredondadas e furos de amarração/içamento (Images 1, 2, 3).
 */
function createSideBumperRailGeometry() {
  const bevel = 0.004;
  const s = new THREE.Shape();
  // shapeX = worldZ (-1.442 .. +1.442 compensado por bevel), shapeY = worldY (0.668 .. 0.791)
  const zMin = -1.442 + bevel;
  const zMax = 1.442 - bevel;

  s.moveTo(zMin + 0.035, 0.7);
  s.lineTo(-1.16, 0.7);
  s.lineTo(-1.14, 0.672);
  s.lineTo(1.14, 0.672);
  s.lineTo(1.16, 0.7);
  s.lineTo(zMax - 0.035, 0.7);
  s.quadraticCurveTo(zMax, 0.7, zMax, 0.735);
  s.quadraticCurveTo(zMax, 0.772, zMax - 0.04, 0.772);
  s.lineTo(1.14, 0.772);
  s.lineTo(1.11, 0.788);
  s.lineTo(-1.11, 0.788);
  s.lineTo(-1.14, 0.772);
  s.lineTo(zMin + 0.04, 0.772);
  s.quadraticCurveTo(zMin, 0.772, zMin, 0.735);
  s.quadraticCurveTo(zMin, 0.7, zMin + 0.035, 0.7);
  s.closePath();

  // Furos circulares de amarração nas pontas salientes dianteira e traseira (Image 2 & 3)
  for (const hz of [-1.36, -1.24, 1.24, 1.36]) {
    const hole = new THREE.Path();
    hole.absarc(hz, 0.736, 0.017, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }

  const thickness = 0.115;
  const coreDepth = thickness - bevel * 2;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -coreDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Perfil tubular retangular OCO para os braços da tesoura (20 pontas ocas visíveis em Image 1 & 3!).
 * Extrudado ao longo de Z com comprimento 1.98 m, largura X = 0.095 m, altura Y = 0.086 m.
 */
function createHollowScissorArmGeometry() {
  const outer = new THREE.Shape();
  const hw = 0.0475;
  const hh = 0.043;
  const r = 0.008;

  outer.moveTo(-hw + r, -hh);
  outer.lineTo(hw - r, -hh);
  outer.quadraticCurveTo(hw, -hh, hw, -hh + r);
  outer.lineTo(hw, hh - r);
  outer.quadraticCurveTo(hw, hh, hw - r, hh);
  outer.lineTo(-hw + r, hh);
  outer.quadraticCurveTo(-hw, hh, -hw, hh - r);
  outer.lineTo(-hw, -hh + r);
  outer.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  outer.closePath();

  // Cavidade retangular interna real para o visual autêntico dos tubos ocos de perfil quadrado
  const wall = 0.011;
  const hole = new THREE.Path();
  hole.moveTo(-(hw - wall), -(hh - wall));
  hole.lineTo(hw - wall, -(hh - wall));
  hole.lineTo(hw - wall, hh - wall);
  hole.lineTo(-(hw - wall), hh - wall);
  hole.closePath();
  outer.holes.push(hole);

  const length = 1.98;
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: length,
    bevelEnabled: false,
    curveSegments: 4,
  });
  geo.translate(0, 0, -length / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Cabo espiralado/curvo saindo por baixo da caixa de comando superior (Image 1 & 2).
 */
function createControlBoxCableGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.02, 2.18, 1.1),
    new THREE.Vector3(-0.05, 2.09, 1.04),
    new THREE.Vector3(-0.15, 2.04, 1.07),
    new THREE.Vector3(-0.22, 2.13, 1.12),
  ]);
  return new THREE.TubeGeometry(curve, 18, 0.01, 8, false);
}

/**
 * Mangueira hidráulica preta em laço lateral na frente/traseira da pilha de tesoura (Image 1 & 3).
 */
function createScissorHoseLoopGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.06, 0),
    new THREE.Vector3(0.06, 0.03, 0.065),
    new THREE.Vector3(0.08, -0.04, 0.075),
    new THREE.Vector3(0.01, -0.09, 0.01),
  ]);
  return new THREE.TubeGeometry(curve, 14, 0.014, 8, false);
}

/**
 * Pneu sólido cinza não-marcante com ombro suavemente chanfrado (Images 1, 2, 3).
 */
function createScissorLiftTireGeometry(radius = 0.206, width = 0.145) {
  const hw = width / 2;
  const rimR = radius * 0.78;
  const pts = [
    new THREE.Vector2(rimR, -hw * 0.92),
    new THREE.Vector2(radius * 0.94, -hw),
    new THREE.Vector2(radius, -hw * 0.88),
    new THREE.Vector2(radius, hw * 0.88),
    new THREE.Vector2(radius * 0.94, hw),
    new THREE.Vector2(rimR, hw * 0.92),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Retorna todas as geometrias em cache da Girafa Azul.
 */
export function getCachedGirafaAzulGeometries() {
  if (cachedGeometries) return cachedGeometries;

  cachedGeometries = {
    sideBumperRailGeo: createSideBumperRailGeometry(),
    hollowScissorArmGeo: createHollowScissorArmGeometry(),
    controlCableGeo: createControlBoxCableGeometry(),
    scissorHoseLoopGeo: createScissorHoseLoopGeometry(),
    tireGeo: createScissorLiftTireGeometry(
      GIRAFA_AZUL_DIMENSIONS.wheelRadius,
      GIRAFA_AZUL_DIMENSIONS.wheelWidth
    ),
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
 * Faixa zebrada diagonal amarelo-preta contínua (repetível horizontalmente ou verticalmente).
 */
export function getHazardStripeTexture(variant = "horiz") {
  const key = `ga_hazard_${variant}_v1`;
  return getOrCreateCanvasTexture(key, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#eab308";
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "#16181a";
    const stripe = 64;
    for (let x = -h * 2; x < w * 2; x += stripe * 2) {
      ctx.beginPath();
      if (variant === "vert") {
        ctx.moveTo(0, x);
        ctx.lineTo(w, x - w);
        ctx.lineTo(w, x - w + stripe);
        ctx.lineTo(0, x + stripe);
      } else {
        ctx.moveTo(x, 0);
        ctx.lineTo(x + stripe, 0);
        ctx.lineTo(x + stripe + h, h);
        ctx.lineTo(x + h, h);
      }
      ctx.closePath();
      ctx.fill();
    }
  });
}

/**
 * Placa lateral direita do chassi: adesivos amarelos NR 18, avisos e ícone circular (Image 2).
 */
export function getRightChassisDecalTexture() {
  return getOrCreateCanvasTexture("ga_right_chassis_v1", 512, 192, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);

    // Adesivo retangular amarelo esquerdo (aviso + livro manual)
    ctx.fillStyle = "#facc15";
    ctx.fillRect(14, 18, 86, 46);
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 18, 86, 46);
    ctx.fillStyle = "#18181b";
    ctx.beginPath();
    ctx.moveTo(36, 26);
    ctx.lineTo(52, 54);
    ctx.lineTo(20, 54);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(62, 28, 28, 24);

    // Adesivo retangular amarelo centro-direito
    ctx.fillStyle = "#facc15";
    ctx.fillRect(284, 24, 96, 52);
    ctx.strokeRect(284, 24, 96, 52);
    ctx.fillStyle = "#18181b";
    ctx.beginPath();
    ctx.moveTo(310, 32);
    ctx.lineTo(328, 66);
    ctx.lineTo(292, 66);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(342, 36, 28, 28);

    // Triângulo amarelo grande "NR 18" (Image 2!)
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(426, 22);
    ctx.lineTo(476, 102);
    ctx.lineTo(376, 102);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "#18181b";
    ctx.font = "900 22px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("NR 18", 426, 86);

    // Selo circular branco/vermelho no canto superior direito
    ctx.fillStyle = "#f4f4f5";
    ctx.fillRect(468, 22, 34, 34);
    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(485, 39, 12, 0, Math.PI * 2);
    ctx.stroke();
  });
}

/**
 * Painel lateral esquerdo do chassi: placa amarela grande + nicho de controle inferior com tarja zebrada (Image 3).
 */
export function getLeftChassisDecalTexture() {
  return getOrCreateCanvasTexture("ga_left_chassis_v1", 512, 192, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);

    // Bloco grande de adesivos amarelos informativos (Image 3)
    ctx.fillStyle = "#facc15";
    ctx.fillRect(140, 22, 152, 128);
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 3;
    ctx.strokeRect(140, 22, 152, 128);
    ctx.fillStyle = "#18181b";
    for (let r = 0; r < 6; r++) {
      ctx.fillRect(156, 38 + r * 18, r % 2 === 0 ? 116 : 84, 7);
    }

    // Painel de controle de solo (emergência) com borda zebrada amarelo-preta (Image 3)
    ctx.fillStyle = "#eab308";
    ctx.fillRect(326, 20, 124, 148);
    ctx.fillStyle = "#18181b";
    ctx.fillRect(342, 36, 92, 116);
    // Botão vermelho E-stop de solo
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.arc(388, 76, 16, 0, Math.PI * 2);
    ctx.fill();
    // Chave seletora / indicador
    ctx.fillStyle = "#d4d4d8";
    ctx.fillRect(366, 108, 44, 18);
  });
}

/**
 * Plaqueta vermelha/prata do fabricante + adesivo amarelo de capacidade 227 kg (Image 1 & 3).
 */
export function getPlatformBadgeTexture() {
  return getOrCreateCanvasTexture("ga_platform_badge_v1", 320, 96, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // Placa vermelha esquerda
    ctx.fillStyle = "#c81e24";
    ctx.fillRect(6, 18, 134, 60);
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 18px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("GENIE", 73, 55);
    // Placa prateada direita
    ctx.fillStyle = "#d1d5db";
    ctx.fillRect(144, 18, 140, 60);
    ctx.fillStyle = "#374151";
    ctx.fillRect(160, 38, 108, 6);
    ctx.fillRect(160, 52, 82, 5);
  });
}

/**
 * Adesivo amarelo de capacidade "227 kg" com pictogramas de 2 operadores (Image 3).
 */
export function getCapacity227DecalTexture() {
  return getOrCreateCanvasTexture("ga_cap_227_v1", 256, 160, (ctx, w, h) => {
    ctx.fillStyle = "#facc15";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    ctx.fillStyle = "#18181b";
    ctx.font = "800 32px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("227 kg", 150, 52);

    // Triângulo de alerta esquerdo
    ctx.beginPath();
    ctx.moveTo(54, 42);
    ctx.lineTo(86, 104);
    ctx.lineTo(22, 104);
    ctx.closePath();
    ctx.stroke();

    // Silhuetas de 2 pessoas no canto superior direito
    for (const px of [205, 228]) {
      ctx.beginPath();
      ctx.arc(px, 32, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(px - 6, 42, 12, 24);
    }
    ctx.fillRect(126, 86, 48, 36);
  });
}

/**
 * Piso metálico antiderrapante cinza-chumbo da plataforma (Image 3).
 */
export function getDiamondDeckTexture() {
  return getOrCreateCanvasTexture("ga_deck_floor_v1", 256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#3f4650";
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "#56606e";
    for (let y = 8; y < h; y += 20) {
      for (let x = 8; x < w; x += 20) {
        ctx.fillRect(x, y, 8, 3);
        ctx.fillRect(x + 10, y + 10, 3, 8);
      }
    }
  });
}

/**
 * Banda de rodagem cinza clara não-marcante dos pneus maciços (Image 1 & 3).
 */
export function getNonMarkingTireTexture() {
  return getOrCreateCanvasTexture("ga_nonmark_tire_v1", 256, 512, (ctx, w, h) => {
    ctx.fillStyle = "#5a5c60";
    ctx.fillRect(0, 0, w, h);

    const rows = 14;
    const rowH = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      ctx.fillStyle = "#76797e";
      ctx.fillRect(8, y + 4, w * 0.4, rowH - 9);
      ctx.fillRect(w * 0.52, (y + rowH * 0.5) % h + 2, w * 0.4, rowH - 9);
    }
    ctx.fillStyle = "#414347";
    ctx.fillRect(w * 0.47, 0, w * 0.06, h);
  });
}
