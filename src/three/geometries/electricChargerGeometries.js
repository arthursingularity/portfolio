import * as THREE from "three";

/**
 * Dimensões métricas exatas do Carregador Elétrico (Jungheinrich SLT 100 — 24V 70A):
 * - Comprimento / Profundidade (Z): 0.486 m  [-0.243 .. +0.243] (+Z = frente / painel inclinado)
 * - Largura (X):                    0.508 m  [-0.254 .. +0.254]
 * - Altura (Y):                     0.650 m  [ 0.000 .. +0.650] (base do suporte em Y=0, topo em Y=0.650)
 */
export const ELECTRIC_CHARGER_DIMENSIONS = {
  length: 0.486,
  width: 0.508,
  height: 0.65,
  halfLength: 0.243,
  halfWidth: 0.254,
  standHeight: 0.15,
  plinthHeight: 0.022,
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
 * Anel em planta (XZ, CCW visto de +Y) com cantos dianteiros arredondados (raio frontR)
 * e traseira reta encostando no gabinete preto traseiro.
 */
function sampleFrontShellRingXZ(width, zFront, zRear, frontR, y, steps = 6) {
  const hw = width / 2;
  const fr = Math.min(frontR, hw * 0.4, Math.max(0.01, zFront - zRear - 0.01));
  const rr = 0.004;
  const pts = [];

  const arcTopDown = (cx, cz, r, a0, a1, st) => {
    for (let s = 0; s <= st; s++) {
      const a = a0 + (a1 - a0) * (s / st);
      pts.push([cx + Math.cos(a) * r, y, cz - Math.sin(a) * r]);
    }
  };

  // Front-right (+X, +Z) -> Rear-right (+X, -Z) -> Rear-left (-X, -Z) -> Front-left (-X, +Z)
  arcTopDown(hw - fr, zFront - fr, fr, -Math.PI / 2, 0, steps);
  arcTopDown(hw - rr, zRear + rr, rr, 0, Math.PI / 2, 2);
  arcTopDown(-hw + rr, zRear + rr, rr, Math.PI / 2, Math.PI, 2);
  arcTopDown(-hw + fr, zFront - fr, fr, Math.PI, Math.PI * 1.5, steps);
  return pts;
}

/**
 * Carenagem frontal/lateral envolvente amarela Jungheinrich (Y = 0.172 .. 0.542,
 * cantos frontais arredondados r = 0.024 m, largura exata 0.508 m, frente em Z = +0.243 m).
 */
function createYellowMainShellGeometry() {
  const rings = [
    sampleFrontShellRingXZ(0.504, 0.241, -0.095, 0.024, 0.172, 6),
    sampleFrontShellRingXZ(0.508, 0.243, -0.095, 0.024, 0.178, 6),
    sampleFrontShellRingXZ(0.508, 0.243, -0.095, 0.024, 0.536, 6),
    sampleFrontShellRingXZ(0.504, 0.241, -0.095, 0.024, 0.542, 6),
  ];
  return createLoftedHullGeometry(rings, true, true);
}

/**
 * Aba lateral superior triangular-chanfrada amarela (espelhada nas laterais esquerda e direita)
 * que acompanha a inclinação do painel de controle frontal até Y = 0.650 m exato (Image 1).
 */
function createYellowUpperSideCheekGeometry() {
  const bevel = 0.002;
  const s = new THREE.Shape();
  // shapeX = worldZ, shapeY = worldY (compensado pelo bevel)
  s.moveTo(-0.095 + bevel, 0.538);
  s.lineTo(0.241 - bevel, 0.538);
  s.lineTo(0.112, 0.65 - bevel);
  s.lineTo(-0.095 + bevel, 0.65 - bevel);
  s.closePath();

  const thickness = 0.016;
  const coreDepth = thickness - bevel * 2;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -coreDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Corpo interno inclinado do painel de controle superior (Y = 0.538 .. 0.648, Z = -0.095 .. +0.236).
 */
function createSlopedPanelBodyGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.095, 0.538);
  s.lineTo(0.236, 0.538);
  s.lineTo(0.11, 0.648);
  s.lineTo(-0.095, 0.648);
  s.closePath();

  const width = 0.48;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Cabo de alimentação / recarga preto grosso passando atrás e sobre a borda superior traseira (Image 1 & 2).
 */
function createChargerCableGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.225, 0.24, -0.228),
    new THREE.Vector3(-0.245, 0.42, -0.232),
    new THREE.Vector3(-0.235, 0.625, -0.215),
    new THREE.Vector3(-0.08, 0.642, -0.175),
    new THREE.Vector3(0.14, 0.642, -0.175),
    new THREE.Vector3(0.242, 0.62, -0.21),
    new THREE.Vector3(0.246, 0.36, -0.225),
    new THREE.Vector3(0.215, 0.16, -0.22),
  ]);
  return new THREE.TubeGeometry(curve, 36, 0.008, 8, false);
}

/**
 * Retorna todas as geometrias em cache do Carregador Elétrico Jungheinrich SLT 100.
 */
export function getCachedElectricChargerGeometries() {
  if (cachedGeometries) return cachedGeometries;

  cachedGeometries = {
    yellowShellGeo: createYellowMainShellGeometry(),
    sideCheekGeo: createYellowUpperSideCheekGeometry(),
    slopedPanelGeo: createSlopedPanelBodyGeometry(),
    cableGeo: createChargerCableGeometry(),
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
 * Textura de alta definição do painel frontal inclinado "24V 70A" + 3 blocos de carga (Images 1 & 2).
 */
export function getChargerControlPanelTexture() {
  return getOrCreateCanvasTexture("ec_panel_v1", 768, 224, (ctx, w, h) => {
    // Fundo cinza-antracite fosco
    ctx.fillStyle = "#3f4449";
    ctx.fillRect(0, 0, w, h);

    // Moldura interna sutil
    ctx.fillStyle = "#52585f";
    ctx.fillRect(24, 20, w - 48, h - 40);

    // Faixa superior esquerda cinza-prata "24V 70A" (Image 2!)
    ctx.fillStyle = "#8a9199";
    ctx.fillRect(36, 32, 340, 62);
    ctx.fillStyle = "#a3aab2";
    ctx.fillRect(36, 32, 185, 62);

    ctx.fillStyle = "#2b3036";
    ctx.font = "800 38px 'Inter', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("24V 70A", 52, 65);

    // Painel escuro esquerdo inferior vazio
    ctx.fillStyle = "#484e54";
    ctx.fillRect(36, 98, 340, 88);

    // 3 blocos indicadores de estágio de carga à direita (trapézios cinza-claro, Image 1 & 2!)
    const boxXs = [398, 504, 610];
    boxXs.forEach((bx, idx) => {
      // Polígono paralelogramo/seta cinza-prata
      ctx.fillStyle = "#8f969e";
      ctx.beginPath();
      ctx.moveTo(bx, 32);
      ctx.lineTo(bx + 86, 32);
      ctx.lineTo(bx + 98, 76);
      ctx.lineTo(bx + 86, 122);
      ctx.lineTo(bx, 122);
      ctx.lineTo(bx + 10, 76);
      ctx.closePath();
      ctx.fill();

      // Gráfico de curva de carga acima da janela
      ctx.strokeStyle = "#e5e7eb";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx + 22, 62);
      ctx.quadraticCurveTo(bx + 42, 42, bx + 74, 48);
      ctx.stroke();

      // Quadrado escuro interno de status
      ctx.fillStyle = "#2e3338";
      ctx.fillRect(bx + 32, 72, 36, 34);
      ctx.strokeStyle = "#d1d5db";
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 32, 72, 36, 34);

      // LED ativo verde-brilhante no primeiro estágio (Image 1 & 2!)
      if (idx === 0) {
        ctx.fillStyle = "#ecfdf5";
        ctx.beginPath();
        ctx.arc(bx + 21, 98, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#4ade80";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    });

    // Botão circular cinza centralizado abaixo do segundo bloco (Image 1 & 2)
    ctx.fillStyle = "#b4bac2";
    ctx.beginPath();
    ctx.arc(552, 148, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#272a2e";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Pequenos símbolos técnicos brancos abaixo do terceiro bloco
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(610, 152, 26, 12);
    ctx.fillRect(646, 152, 18, 12);
  });
}

/**
 * Logo frontal inferior direito "JUNGHEINRICH" (com seta vermelha-laranja) + "SLT 100" em branco (Images 1 & 2).
 */
export function getChargerFrontLogoTexture() {
  return getOrCreateCanvasTexture("ec_front_logo_v1", 512, 144, (ctx, w) => {
    ctx.clearRect(0, 0, w, 144);

    // Seta característica Jungheinrich em laranja-avermelhado à esquerda do J
    ctx.fillStyle = "#d9381e";
    ctx.beginPath();
    ctx.moveTo(46, 42);
    ctx.lineTo(66, 22);
    ctx.lineTo(84, 42);
    ctx.lineTo(74, 42);
    ctx.lineTo(70, 74);
    ctx.lineTo(54, 74);
    ctx.lineTo(58, 42);
    ctx.closePath();
    ctx.fill();

    // Letreiro principal JUNGHEINRICH em preto itálico forte
    ctx.fillStyle = "#181a1d";
    ctx.font = "italic 900 54px 'Inter', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText("JUNGHEINRICH", w - 16, 56);

    // Subtítulo SLT 100 em branco suave itálico logo abaixo à direita
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    ctx.font = "italic 800 34px 'Inter', 'Helvetica Neue', Arial, sans-serif";
    ctx.fillText("SLT 100", w - 18, 108);
  });
}

/**
 * Textura das aletas horizontais de ventilação nas laterais traseiras pretas (Image 1).
 */
export function getSideLouverVentTexture() {
  return getOrCreateCanvasTexture("ec_side_louvers_v1", 192, 512, (ctx, w, h) => {
    ctx.fillStyle = "#1f2226";
    ctx.fillRect(0, 0, w, h);

    // Pequena etiqueta branca/vermelha no topo (Image 1)
    ctx.fillStyle = "#e5e7eb";
    ctx.fillRect(28, 14, 62, 22);
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(32, 18, 22, 14);

    // Banco superior de aletas de ventilação (11 frestas horizontais)
    const drawBank = (startY, count) => {
      for (let i = 0; i < count; i++) {
        const y = startY + i * 17;
        ctx.fillStyle = "#0b0d0f";
        ctx.fillRect(18, y, w - 36, 8);
        ctx.fillStyle = "#2c3036";
        ctx.fillRect(18, y + 8, w - 36, 3);
      }
    };

    drawBank(52, 11);
    drawBank(286, 11);
  });
}
