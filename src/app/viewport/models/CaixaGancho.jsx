"use client";

import React, { useMemo, useRef, useLayoutEffect } from "react";
import * as THREE from "three";
import { resolveSeedBase } from "./boxConfig";
import { getInstancedStandardMaterial } from "./materialCache";

// ---------------------------------------------------------------------------
// 📦 CONFIGURAÇÃO DIDÁTICA E EDITÁVEL - CAIXA GANCHO (39cm x 29cm x 14.5cm)
// ---------------------------------------------------------------------------
// Estrutura padrão no Pallet:
//   - 5 caixas na largura
//   - 5 caixas no comprimento
//   - 10 caixas de altura
//   Total máximo = 5 x 5 x 10 = 250 caixas por pallet

// Fator de escala unificado em metros reais (1 unidade = 1 metro)
export const FATOR_ESCALA = 1.0;

// Dimensões base métricas de cada caixa individual (em metros)
export const COMPRIMENTO_BASE = 0.390; // 39,0 cm (L)
export const LARGURA_BASE = 0.290;     // 29,0 cm (W)
export const ALTURA_BASE = 0.145;      // 14,5 cm (H)

// Dimensões finais em metros prontas para uso no Three.js
export const COMPRIMENTO = COMPRIMENTO_BASE * FATOR_ESCALA; // 0.3900m
export const LARGURA = LARGURA_BASE * FATOR_ESCALA;         // 0.2900m
export const ALTURA = ALTURA_BASE * FATOR_ESCALA;           // 0.1450m

// Arredondamento leve das bordas (em metros)
export const RAIO_BORDA = 0.025;       // Raio dos cantos arredondados (18mm)
export const CHANFRO_BORDA = 0.0025;   // Suavização das quinas superiores/inferiores (2.5mm)

// ---------------------------------------------------------------------------
// 🧭 DISPOSIÇÃO E EMPILHAMENTO NO PALLET (EDITE AQUI DE FORMA DIDÁTICA)
// ---------------------------------------------------------------------------
// ORIENTACAO: "X" ou "Y"
//   - "X" -> Comprimento (39cm) ao longo do eixo X do pallet e Largura (29cm) ao longo do eixo Z
//   - "Y" -> Rotacionado 90° (Comprimento 39cm ao longo do eixo Z e Largura 29cm ao longo do eixo X)
export const ORIENTACAO = "Y";

export const ALTURA_MAX = 10;          // 10 CAIXAS DE ALTURA MÁXIMA
export const COMPRIMENTO_MAX = 3;      // 5 CAIXAS DE COMPRIMENTO MÁXIMO
export const LARGURA_MAX = 3;          // 5 CAIXAS DE LARGURA MÁXIMA

// Gaps e espaçamento entre caixas (em metros)
export const GAP_LATERAL = 0.004 * FATOR_ESCALA;  // Separação lateral entre caixas (4mm)
export const GAP_VERTICAL = 0.002 * FATOR_ESCALA; // Separação vertical entre andares (2mm)

// Totais calculados automaticamente a partir da grade configurada
export const CAIXAS_POR_CAMADA = LARGURA_MAX * COMPRIMENTO_MAX; // 5 x 5 = 25 caixas por camada
export const MAX_BOXES = CAIXAS_POR_CAMADA * ALTURA_MAX;        // 25 x 10 = 250 caixas no total
export const MAX_CAIXA_GANCHO_BOXES = MAX_BOXES;

// Cor base preta e propriedades do material
export const COR_BASE = "#1a1a1c"; // Preto fosco industrial
export const ROUGHNESS = 0.52;
export const METALNESS = 0.08;

// Aliases para compatibilidade com módulos externos
export const CAIXA_GANCHO_LARGURA = LARGURA;
export const CAIXA_GANCHO_COMPRIMENTO = COMPRIMENTO;
export const CAIXA_GANCHO_ALTURA = ALTURA;

let cachedCaixaGanchoGeo = null;

/**
 * Calcula variação tonal sutil por caixa para distinguir cada unidade na pilha
 */
export function computeCaixaGanchoColor(seedBase = 1, index = 0) {
  const baseColor = new THREE.Color(COR_BASE);
  const hsl = { h: 0, s: 0, l: 0 };
  baseColor.getHSL(hsl);

  const pseudo = Math.abs(Math.sin((seedBase * 29 + index) * 17.419 + 21.83));
  const lVar = (pseudo - 0.5) * 0.03;

  const col = new THREE.Color();
  col.setHSL(
    hsl.h,
    hsl.s,
    Math.max(0.07, Math.min(0.13, hsl.l + lVar))
  );
  return col;
}

/**
 * Cria ou retorna geometria em cache da Caixa Gancho com bordas arredondadas
 */
export function getCachedCaixaGanchoGeometry() {
  if (cachedCaixaGanchoGeo) return cachedCaixaGanchoGeo;

  const safeBevel = Math.min(
    CHANFRO_BORDA,
    COMPRIMENTO * 0.08,
    LARGURA * 0.08,
    ALTURA * 0.2
  );
  const sx = Math.max(0.01, COMPRIMENTO / 2 - safeBevel);
  const sz = Math.max(0.01, LARGURA / 2 - safeBevel);
  const r = Math.min(Math.max(0.001, RAIO_BORDA - safeBevel), sx * 0.45, sz * 0.45);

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

  const extrudeDepth = Math.max(0.005, ALTURA - safeBevel * 2);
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
  cachedCaixaGanchoGeo = geo;
  return cachedCaixaGanchoGeo;
}

export function getCaixaGanchoLayout({
  boxCount = MAX_BOXES,
  baseY = 0,
  seedBase = 58391,
}) {
  const safeCount = Math.min(MAX_BOXES, Math.max(0, parseInt(boxCount, 10) || 0));
  if (safeCount <= 0) return [];

  const stepX = COMPRIMENTO + GAP_LATERAL;
  const stepZ = LARGURA + GAP_LATERAL;
  const stepY = ALTURA + GAP_VERTICAL;

  return Array.from({ length: safeCount }).map((_, i) => {
    const andar = Math.floor(i / CAIXAS_POR_CAMADA);
    const posNaCamada = i % CAIXAS_POR_CAMADA;
    const colX = posNaCamada % COMPRIMENTO_MAX;
    const rowZ = Math.floor(posNaCamada / COMPRIMENTO_MAX);

    const x = (colX - (COMPRIMENTO_MAX - 1) / 2) * stepX;
    const z = (rowZ - (LARGURA_MAX - 1) / 2) * stepZ;
    const y = baseY + andar * stepY + ALTURA / 2;

    return {
      position: [x, y, z],
      color: computeCaixaGanchoColor(seedBase, i),
      seedIndex: i,
    };
  });
}

function CaixaGancho({
  count = MAX_BOXES,
  boxCount,
  baseY = 0,
  wireframe = false,
  orientacao = ORIENTACAO,
  rotation,
  itemId = null,
  modelId = null,
  colorSeed = null,
  seed = null,
  position = null,
}) {
  const instRef = useRef(null);

  const seedBase = useMemo(() => {
    return resolveSeedBase({
      colorSeed,
      seed,
      itemId,
      modelId,
      position,
      fallbackSeed: 58391,
    });
  }, [colorSeed, seed, itemId, modelId, position]);

  const rawCount = boxCount !== undefined ? boxCount : count;

  const resolvedRotation = useMemo(() => {
    if (Array.isArray(rotation) && rotation.length === 3) {
      return rotation;
    }
    return [0, String(orientacao).toUpperCase() === "Y" ? Math.PI / 2 : 0, 0];
  }, [orientacao, rotation]);

  const boxGeo = useMemo(() => getCachedCaixaGanchoGeometry(), []);
  const boxInstMat = useMemo(
    () =>
      getInstancedStandardMaterial({
        roughness: ROUGHNESS,
        metalness: METALNESS,
        wireframe,
      }),
    [wireframe]
  );

  const boxes = useMemo(
    () => getCaixaGanchoLayout({ boxCount: rawCount, baseY, seedBase }),
    [rawCount, baseY, seedBase]
  );

  useLayoutEffect(() => {
    const mesh = instRef.current;
    if (!mesh || boxes.length === 0) return;

    if (!mesh.instanceColor || mesh.instanceColor.count < MAX_BOXES) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(MAX_BOXES * 3).fill(1),
        3
      );
    }

    const mat4 = new THREE.Matrix4();
    mesh.count = boxes.length;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      mat4.makeTranslation(b.position[0], b.position[1], b.position[2]);
      mesh.setMatrixAt(i, mat4);
      mesh.setColorAt(i, b.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  }, [boxes]);

  if (boxes.length === 0) return null;

  return (
    <group name="caixa-gancho-model" rotation={resolvedRotation}>
      <instancedMesh
        ref={instRef}
        args={[boxGeo, boxInstMat, MAX_BOXES]}
        frustumCulled={false}
      />
    </group>
  );
}

export default React.memo(CaixaGancho);
