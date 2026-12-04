"use client";

import React, { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { getSharedStandardMaterial } from "./materialCache";

// ══════════════════════════════════════════════════════════════════════════════
// ─── CONFIGURAÇÃO CENTRAL DE TAMANHO E GEOMETRIA (GAVETA GG & GAIOLA) ───────────
// Toda a configuração dimensional da prateleira, gaveta e pés é definida aqui!
// Altere os valores abaixo e eles serão aplicados exclusivamente por este arquivo.
// ══════════════════════════════════════════════════════════════════════════════
export const DRAWER_G_CONFIG = {
  // Escala proporcional geral (10 = 1.0x -> 1 unidade = 1 metro real)
  tamanho: 10,

  // Multiplicador exclusivo para esticar/encurtar a altura da gaveta (1.0 = normal)
  escalaAltura: 1.0,

  // Dimensões nominais exatas da gaveta de polipropileno (em metros)
  // Ref: Largura Externa = 37 cm | Comprimento = 55 cm | Altura = 22 cm
  width: 0.37,              // Largura externa da gaveta (37,0 cm)
  depth: 0.55,              // Comprimento da gaveta (55,0 cm)
  height: 0.22,             // Altura da gaveta (22,0 cm)
  wallThickness: 0.006,     // Espessura sólida das paredes (6 mm)

  // Gaiola metálica estrutural / Prateleira (em metros)
  // Ref: 1 coluna = 45,0 cm | 4 colunas = 180,0 cm (1.80 m) | Profundidade = 55,5 cm
  //      Andar = 27,2 cm | Pés = 14,0 cm | Altura total (5 andares) = 150,0 cm (1.50 m)
  barSize: 0.015,           // Espessura dos tubos/barras da gaiola (15 mm)
  plateThickness: 0.008,    // Espessura das placas de base e teto (8 mm)
  sideGap: 0.025,           // Folga lateral entre gaveta e gaiola (25 mm cada lado -> 0.37 + 0.05 + 0.03 = 0.45 m)
  depthGap: 0.0025,         // Folga em profundidade além da gaveta (2,5 mm cada lado -> 0.55 + 0.005 = 0.555 m)
  cageDepth: 0.555,         // Profundidade exata da prateleira (55,5 cm)
  topGap: 0.029,            // Folga acima da gaveta até o teto (29 mm -> 0.015 + 0.22 + 0.029 + 0.008 = 0.272 m por andar)

  // Pés da base (Tier 0)
  hasFeet: true,            // Pés ativados na base da estante
  legHeight: 0.14,          // Altura exata dos pés da prateleira (14,0 cm -> 0.14 + 5 * 0.272 = 1.50 m total)

  // Distância fixa (gap) entre colunas ao multiplicar (em metros)
  //   0 -> Encostadas perfeitamente lado a lado (4 colunas * 0.45 m = 1.80 m exatos)
  gavetasGap: 0,

  // Divisórias internas de madeira (em metros)
  divisoria: {
    width: 0.358,           // Largura da divisória transversal (0.37 - 2*0.006)
    depth: 0.538,           // Comprimento da divisória longitudinal (0.55 - 2*0.006)
    height: 0.21,           // Altura das divisórias (21,0 cm)
    thickness: 0.007,       // Espessura da chapa de madeira (7 mm)
  },
};

// Aliases para compatibilidade externa
export const BASE_DIMENSIONS = {
  width: DRAWER_G_CONFIG.width,
  depth: DRAWER_G_CONFIG.depth,
  height: DRAWER_G_CONFIG.height,
};

export const GAVETAS_GAP = DRAWER_G_CONFIG.gavetasGap;
const TAMANHO_PADRAO = 10;

/**
 * Calcula a distância de passo (offset) entre colunas de gaveta ao multiplicar.
 * Usado pelo gerenciador de cenário (sectorState) para não ter conhecimento de tamanhos.
 */
export function getDrawerGColumnStep(customGap) {
  const scaleFactor = Math.max(0.01, DRAWER_G_CONFIG.tamanho / TAMANHO_PADRAO);
  const cageW = DRAWER_G_CONFIG.width + DRAWER_G_CONFIG.sideGap * 2 + DRAWER_G_CONFIG.barSize * 2;
  const larguraTotal = cageW * scaleFactor;
  const gapOffset = customGap !== undefined ? Number(customGap) : DRAWER_G_CONFIG.gavetasGap;
  return larguraTotal + gapOffset;
}

// Cache global em memória de geometrias fundidas (compartilhado por todas as gavetas da cena)
const geometryCache = new Map();

/**
 * Constrói e funde todas as partes da GAVETA GG em geometrias compactas baseadas em DRAWER_G_CONFIG
 */
export function getDrawerGeometries(customDivDims = {}) {
  const cfg = DRAWER_G_CONFIG;
  const W = Math.max(0.15, Number(cfg.width) || BASE_DIMENSIONS.width);
  const D = Math.max(0.2, Number(cfg.depth) || BASE_DIMENSIONS.depth);
  const H = Math.max(0.1, (Number(cfg.height) || BASE_DIMENSIONS.height) * Math.max(0.1, Number(cfg.escalaAltura) || 1.0));
  const topGap = cfg.topGap;
  const effectiveLegH = cfg.hasFeet ? Math.max(0.005, Number(cfg.legHeight) || 0.04) : 0;

  const divDims = { ...cfg.divisoria, ...customDivDims };
  const divW = Number(divDims.width) || (W - 0.012);
  const divD = Number(divDims.depth) || (D - 0.012);
  const divH = Number(divDims.height) || (H * 0.42);
  const divThick = Number(divDims.thickness) || 0.007;

  const cacheKey = `${W.toFixed(4)}_${D.toFixed(4)}_${H.toFixed(4)}_${Number(topGap).toFixed(4)}_${effectiveLegH.toFixed(4)}_${divW.toFixed(4)}_${divD.toFixed(4)}_${divH.toFixed(4)}_${divThick.toFixed(4)}_${cfg.barSize.toFixed(4)}_${cfg.plateThickness.toFixed(4)}_${cfg.sideGap.toFixed(4)}_${Number(cfg.cageDepth || 0).toFixed(4)}_${Number(cfg.depthGap || 0).toFixed(4)}`;
  if (geometryCache.has(cacheKey)) {
    return geometryCache.get(cacheKey);
  }

  const t = cfg.wallThickness || 0.006;         // Espessura sólida das paredes (6mm)
  const Hf = H * 0.42;                          // Frente acompanha proporcionalmente a altura total
  const bottomCurveH = H * 0.30;                // Início da curva inferior
  const bottomCurveZ = D * 0.16;                // Recuo inferior em Z
  const innerW = W - t * 2;
  const div3XOffset = (innerW + divThick) / 6;  // Offset em X para 2 divisórias longitudinais (3 vagas iguais)

  // ─── DIMENSÕES DA GAIOLA ───
  const barSize = cfg.barSize || 0.015;         // Espessura das barras (15mm)
  const plateThickness = cfg.plateThickness || 0.008; // Placas de 8mm
  const sideGap = cfg.sideGap ?? 0.025;         // Folga lateral entre gaveta e gaiola
  const depthGap = cfg.depthGap ?? 0.0025;      // Folga em profundidade além da gaveta
  const clearanceTop = Math.max(0.002, Number(topGap) || 0.029);

  const cageW = W + sideGap * 2 + barSize * 2;
  const cageD = Number(cfg.cageDepth) || (D + depthGap * 2);
  const cageH = barSize + H + clearanceTop;

  // Coordenadas em Z da gaveta
  const zFront = -D / 2;
  const zRear = D / 2;
  const zSlopeStart = zFront + D * 0.25;
  const zSlopeTop = zFront + D * 0.20;

  // ── 1. Parede Lateral Esquerda ──
  const shapeSide = new THREE.Shape();
  const Z = (z) => -z;

  shapeSide.moveTo(Z(zFront + bottomCurveZ), 0);
  shapeSide.lineTo(Z(zRear), 0);
  shapeSide.lineTo(Z(zRear), H);
  shapeSide.lineTo(Z(zSlopeStart), H);
  shapeSide.quadraticCurveTo(
    Z(zSlopeStart - 0.012),
    H,
    Z(zSlopeTop),
    H - 0.014
  );
  shapeSide.lineTo(Z(zFront + 0.01), Hf + 0.008);
  shapeSide.quadraticCurveTo(Z(zFront), Hf + 0.002, Z(zFront), Hf - 0.006);
  shapeSide.lineTo(Z(zFront), bottomCurveH);
  shapeSide.quadraticCurveTo(
    Z(zFront + 0.006),
    0.004,
    Z(zFront + bottomCurveZ),
    0
  );
  shapeSide.closePath();

  const sideWallLeft = new THREE.ExtrudeGeometry(shapeSide, {
    steps: 1,
    depth: t,
    curveSegments: 4,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.001,
    bevelThickness: 0.001,
  });
  sideWallLeft.translate(0, 0, -t / 2);
  sideWallLeft.rotateY(Math.PI / 2);
  sideWallLeft.translate(-W / 2 + t / 2, 0, 0);

  // ── 2. Parede Lateral Direita ──
  const sideWallRight = sideWallLeft.clone();
  sideWallRight.translate(W - t, 0, 0);

  // ── 3. Frente e Fundo Curvado ──
  const shapeFront = new THREE.Shape();

  shapeFront.moveTo(Z(zFront), Hf);
  shapeFront.lineTo(Z(zFront), bottomCurveH);
  shapeFront.quadraticCurveTo(
    Z(zFront + 0.006),
    0.004,
    Z(zFront + bottomCurveZ),
    0
  );
  shapeFront.lineTo(Z(zRear), 0);
  shapeFront.lineTo(Z(zRear), t);
  shapeFront.lineTo(Z(zFront + bottomCurveZ), t);
  shapeFront.quadraticCurveTo(
    Z(zFront + t + 0.006),
    t + 0.004,
    Z(zFront + t),
    bottomCurveH
  );
  shapeFront.lineTo(Z(zFront + t), Hf);
  shapeFront.closePath();

  const frontBottomCurve = new THREE.ExtrudeGeometry(shapeFront, {
    steps: 1,
    depth: innerW,
    curveSegments: 4,
    bevelEnabled: false,
  });
  frontBottomCurve.translate(0, 0, -innerW / 2);
  frontBottomCurve.rotateY(Math.PI / 2);

  // ── 4. Friso Frontal da Borda ──
  const lipThickness = 0.007;
  const lipDepth = lipThickness * 1.4;
  const frontLip = new THREE.BoxGeometry(W, lipThickness, lipDepth);
  frontLip.translate(0, Hf - 0.002, zFront + lipDepth / 2);

  // ── 5. Parede Traseira ──
  const backWall = new THREE.BoxGeometry(W - t * 2, H, t);
  backWall.translate(0, H / 2, zRear - t / 2);

  // Fusão de todas as partes da gaveta plástica em 1 única geometria indexada
  const drawerParts = [
    sideWallLeft,
    sideWallRight,
    frontBottomCurve,
    frontLip,
    backWall,
  ].map((g) => (g.index ? g.toNonIndexed() : g));

  const rawDrawer = mergeGeometries(drawerParts, false);
  rawDrawer.computeVertexNormals();
  const drawerBodyGeo = mergeVertices(rawDrawer);

  sideWallLeft.dispose();
  sideWallRight.dispose();
  frontBottomCurve.dispose();
  frontLip.dispose();
  backWall.dispose();
  rawDrawer.dispose();

  // ── 6. Gaiola Estrutural Completa (4 colunas + 4 travessas inferiores) ──
  const xCageEdge = cageW / 2 - barSize / 2;
  const zCageEdge = cageD / 2 - barSize / 2;

  const cageParts = [];
  // 4 Colunas verticais
  [
    [-xCageEdge, -zCageEdge],
    [xCageEdge, -zCageEdge],
    [-xCageEdge, zCageEdge],
    [xCageEdge, zCageEdge],
  ].forEach(([px, pz]) => {
    const post = new THREE.BoxGeometry(barSize, cageH, barSize);
    post.translate(px, cageH / 2, pz);
    cageParts.push(post);
  });

  // 2 Travessas X (Frente e Fundo)
  [-zCageEdge, zCageEdge].forEach((pz) => {
    const beam = new THREE.BoxGeometry(cageW - barSize * 2, barSize, barSize);
    beam.translate(0, barSize / 2, pz);
    cageParts.push(beam);
  });

  // 2 Travessas Z (Laterais)
  [-xCageEdge, xCageEdge].forEach((px) => {
    const beam = new THREE.BoxGeometry(barSize, barSize, cageD - barSize * 2);
    beam.translate(px, barSize / 2, 0);
    cageParts.push(beam);
  });

  const rawCage = mergeGeometries(
    cageParts.map((g) => (g.index ? g.toNonIndexed() : g)),
    false
  );
  rawCage.computeVertexNormals();
  const cageFrameGeo = mergeVertices(rawCage);
  cageParts.forEach((g) => g.dispose());
  rawCage.dispose();

  // ── 7. Placa do Teto / Piso intermediário ──
  const ceilingPlateGeo = new THREE.BoxGeometry(cageW, plateThickness, cageD);

  // ── 8. Pés da Base (Tier 0) ──
  let legsGeo = null;
  if (effectiveLegH > 0) {
    const legParts = [
      [-xCageEdge, -zCageEdge],
      [xCageEdge, -zCageEdge],
      [-xCageEdge, zCageEdge],
      [xCageEdge, zCageEdge],
    ].map(([px, pz]) => {
      const leg = new THREE.BoxGeometry(barSize, effectiveLegH, barSize);
      leg.translate(px, effectiveLegH / 2, pz);
      return leg;
    });

    const rawLegs = mergeGeometries(
      legParts.map((g) => (g.index ? g.toNonIndexed() : g)),
      false
    );
    rawLegs.computeVertexNormals();
    legsGeo = mergeVertices(rawLegs);
    legParts.forEach((g) => g.dispose());
    rawLegs.dispose();
  }

  // ── 9. Placa da Base (Tier 0) ──
  const basePlateGeo = new THREE.BoxGeometry(
    cageW - barSize * 2,
    plateThickness,
    cageD - barSize * 2
  );

  // ── 10. Divisória de Madeira 1 (Longitudinal - Frente/Fundo dividindo Esquerda e Direita) ──
  const zFrontIn = zFront + t;
  const zBackIn = Math.min(zRear - t, zFrontIn + divD);
  const yMaxDiv = Math.min(H - 0.004, t + divH);

  // Parâmetros do chanfro/rampa da lateral da gaveta (baseados em shapeSide)
  const yRampBottom = Hf - 0.004; // Altura na boca frontal rebaixada
  const yRampTop = H - 0.014;    // Altura onde a rampa encontra o topo
  const zRampBottom = zFrontIn;
  const zRampTop = zSlopeTop;

  const shapeDivLong = new THREE.Shape();
  // 1. Início na traseira sobre o piso interno
  shapeDivLong.moveTo(Z(zBackIn), t);
  // 2. Piso reto interno até o início da curva frontal
  const zCurveStart = Math.min(zBackIn, zFront + bottomCurveZ);
  shapeDivLong.lineTo(Z(zCurveStart), t);
  // 3. Curvatura inferior que acompanha perfeitamente o perfil da gaveta
  shapeDivLong.quadraticCurveTo(
    Z(zFront + t + 0.006),
    t + 0.004,
    Z(zFrontIn),
    Math.min(yMaxDiv, bottomCurveH)
  );
  // 4. Sobe pela parede frontal até a borda rebaixada da boca da gaveta
  if (yMaxDiv > bottomCurveH) {
    shapeDivLong.lineTo(Z(zFrontIn), Math.min(yMaxDiv, yRampBottom));
  }
  // 5. Acompanha o chanfro inclinado da lateral da gaveta (evita vazar para fora)
  if (yMaxDiv > yRampBottom) {
    if (yMaxDiv < yRampTop) {
      const rampFrac = (yMaxDiv - yRampBottom) / (yRampTop - yRampBottom);
      const zIntersect = zRampBottom + rampFrac * (zRampTop - zRampBottom);
      shapeDivLong.lineTo(Z(zIntersect), yMaxDiv);
    } else {
      shapeDivLong.lineTo(Z(zRampTop), yRampTop);
      shapeDivLong.quadraticCurveTo(
        Z(zSlopeStart - 0.012),
        yMaxDiv,
        Z(zSlopeStart),
        yMaxDiv
      );
    }
  }
  // 6. Linha reta no topo até a traseira
  shapeDivLong.lineTo(Z(zBackIn), yMaxDiv);
  // 7. Parede traseira vertical até o piso
  shapeDivLong.lineTo(Z(zBackIn), t);
  shapeDivLong.closePath();

  const divider1Raw = new THREE.ExtrudeGeometry(shapeDivLong, {
    steps: 1,
    depth: divThick,
    curveSegments: 4,
    bevelEnabled: false,
  });
  divider1Raw.translate(0, 0, -divThick / 2);
  divider1Raw.rotateY(Math.PI / 2);
  divider1Raw.computeVertexNormals();
  const dividerLongGeo = mergeVertices(divider1Raw);
  divider1Raw.dispose();

  // ── 11. Divisória de Madeira 2 (Transversal - Esquerda/Direita dividindo Frente e Fundo) ──
  const divider2Raw = new THREE.BoxGeometry(divW, divH, divThick);
  divider2Raw.translate(0, t + divH / 2, 0);
  divider2Raw.computeVertexNormals();
  const dividerTransGeo = mergeVertices(divider2Raw);
  divider2Raw.dispose();

  const result = {
    drawerBodyGeo,
    cageFrameGeo,
    ceilingPlateGeo,
    legsGeo,
    basePlateGeo,
    dividerLongGeo,
    dividerTransGeo,
    div3XOffset,
    barSize,
    cageH,
    plateThickness,
    tierStep: cageH + plateThickness,
  };

  geometryCache.set(cacheKey, result);
  return result;
}

/**
 * Determina o modo de divisória da gaveta ("none" | "1_div" | "3_vagas" | "cross")
 */
export function getDrawerLayoutMode({ dividers = 0, dividerType, compartments } = {}) {
  const numDividers = Number(dividers) || 0;
  const numComps = Array.isArray(compartments) ? compartments.length : 0;

  if (dividerType === "cross" || dividerType === "4_vagas" || numComps === 4) {
    return "cross";
  }
  if (
    dividerType === "3_vagas" ||
    dividerType === "2_long" ||
    numComps === 3 ||
    (numDividers === 2 && dividerType !== "cross" && numComps !== 4) ||
    numDividers === 3
  ) {
    return "3_vagas";
  }
  if (
    numDividers === 1 ||
    numComps === 2 ||
    dividerType === "1_div" ||
    dividerType === "2_vagas"
  ) {
    return "1_div";
  }
  if (numDividers > 0) {
    return "1_div";
  }
  return "none";
}

/**
 * DrawerGModel - Modelo Otimizado de Alta Performance para Ambientes Corporativos
 * - Agrupa geometrias por material para reduzir draw calls em ~80%
 * - Caching global de geometrias unificadas e materiais compartilhados
 */
function DrawerGModel({
  tierIndex,              // Índice do nível (0 a 4) quando usado como gaveta individual na torre
  quantity = 5,           // Quantidade de gavetas empilhadas (quando tierIndex for omitido)
  levels,                 // Alias para quantity
  color = "#26272B",      // Cor da gaveta (Polipropileno preto/grafite)
  cageColor = "#ff6600",  // Laranja da gaiola (colunas e barras)
  plateColor = "#DBDBDB", // Placa do teto e da base
  wireframe = false,
  dividers = 0,
  dividerType,            // "2_vagas" | "3_vagas" | "cross" | "none"
  compartments,           // Array com especificações das vagas
  dividerDimensions,      // Opcional: override de dimensões das divisórias
}) {
  const isIndividualTier = tierIndex !== undefined;
  const numDrawers = Math.min(5, Math.max(1, Number(quantity ?? levels) || 5));
  const layoutMode = getDrawerLayoutMode({ dividers, dividerType, compartments });

  // ─── TODA CONFIGURAÇÃO DE TAMANHO VEM EXCLUSIVAMENTE DE DRAWER_G_CONFIG ───
  const cfg = DRAWER_G_CONFIG;
  const scaleFactor = Math.max(0.01, (Number(cfg.tamanho) || TAMANHO_PADRAO) / TAMANHO_PADRAO);
  const effectiveLegH = cfg.hasFeet ? Math.max(0.005, Number(cfg.legHeight) || 0.04) : 0;

  // Materiais compartilhados em cache global (zero alocação duplicada na GPU)
  const materials = useMemo(() => {
    return {
      drawer: getSharedStandardMaterial({
        color: color || "#26272B",
        roughness: 0.42,
        metalness: 0.10,
        wireframe,
      }),
      cageOrange: getSharedStandardMaterial({
        color: cageColor || "#ff6600",
        roughness: 0.38,
        metalness: 0.20,
        wireframe,
      }),
      plateGreen: getSharedStandardMaterial({
        color: plateColor || "#DBDBDB",
        roughness: 0.45,
        metalness: 0.12,
        wireframe,
      }),
      woodDivider: getSharedStandardMaterial({
        color: "#c19a6b",
        roughness: 0.68,
        metalness: 0.05,
        wireframe,
      }),
    };
  }, [color, cageColor, plateColor, wireframe]);

  // Obtém geometrias unificadas instantâneas do cache (baseadas nas dimensões centrais de DRAWER_G_CONFIG)
  const geos = useMemo(() => {
    return getDrawerGeometries(dividerDimensions);
  }, [dividerDimensions]);

  const tiersToRender = isIndividualTier
    ? [Number(tierIndex)]
    : Array.from({ length: numDrawers }, (_, idx) => idx);

  const shouldRenderBase = !isIndividualTier || Number(tierIndex) === 0;

  return (
    <group position={[0, 0, 0]} scale={[scaleFactor, scaleFactor, scaleFactor]}>
      {/* ─── PÉS DA BASE (Apenas 1 mesh unificada para os 4 pés do tier 0) ─── */}
      {shouldRenderBase && geos.legsGeo && (
        <mesh
          geometry={geos.legsGeo}
          position={[0, 0, 0]}
          material={materials.cageOrange}
        />
      )}

      {/* ─── PLACA BASE (Chão da primeira gaveta) ─── */}
      {shouldRenderBase && (
        <mesh
          geometry={geos.basePlateGeo}
          position={[0, effectiveLegH + geos.plateThickness / 2, 0]}
          material={materials.plateGreen}
        />
      )}

      {/* ─── NÍVEIS EMPILHADOS (Apenas 3 meshes de alta performance por nível!) ─── */}
      {tiersToRender.map((i) => {
        const Yi = effectiveLegH + i * geos.tierStep;

        return (
          <group key={`tier-${i}`}>
            {/* 1. Gaveta plástica inteira fundida em 1 único draw call */}
            <mesh
              geometry={geos.drawerBodyGeo}
              position={[0, Yi + geos.barSize, 0]}
              material={materials.drawer}
            />

            {/* ─── Divisórias Internas de Madeira ─── */}
            {/* 1 Divisória Longitudinal Central (2 Vagas) */}
            {layoutMode === "1_div" && geos.dividerLongGeo && (
              <mesh
                geometry={geos.dividerLongGeo}
                position={[0, Yi + geos.barSize, 0]}
                material={materials.woodDivider}
              />
            )}

            {/* 2 Divisórias Longitudinais Paralelas (3 Vagas) */}
            {layoutMode === "3_vagas" && geos.dividerLongGeo && (
              <>
                <mesh
                  geometry={geos.dividerLongGeo}
                  position={[-geos.div3XOffset, Yi + geos.barSize, 0]}
                  material={materials.woodDivider}
                />
                <mesh
                  geometry={geos.dividerLongGeo}
                  position={[geos.div3XOffset, Yi + geos.barSize, 0]}
                  material={materials.woodDivider}
                />
              </>
            )}

            {/* 2 Divisórias em Cruz (Longitudinal + Transversal - 4 Vagas) */}
            {layoutMode === "cross" && (
              <>
                {geos.dividerLongGeo && (
                  <mesh
                    geometry={geos.dividerLongGeo}
                    position={[0, Yi + geos.barSize, 0]}
                    material={materials.woodDivider}
                  />
                )}
                {geos.dividerTransGeo && (
                  <mesh
                    geometry={geos.dividerTransGeo}
                    position={[0, Yi + geos.barSize, 0]}
                    material={materials.woodDivider}
                  />
                )}
              </>
            )}

            {/* 2. Gaiola estrutural completa (4 colunas + 4 travessas) em 1 único draw call */}
            <mesh
              geometry={geos.cageFrameGeo}
              position={[0, Yi, 0]}
              material={materials.cageOrange}
            />

            {/* 3. Placa do teto / piso intermediário */}
            <mesh
              geometry={geos.ceilingPlateGeo}
              position={[0, Yi + geos.cageH + geos.plateThickness / 2, 0]}
              material={materials.plateGreen}
            />
          </group>
        );
      })}
    </group>
  );
}

export default React.memo(DrawerGModel);