"use client";

import React, { useMemo, useRef, useLayoutEffect } from "react";
import * as THREE from "three";
import { resolveSeedBase } from "./boxConfig";
import { getInstancedStandardMaterial } from "./materialCache";

// ---------------------------------------------------------------------------
// 📦 CONFIGURAÇÃO DIDÁTICA E EDITÁVEL - NOVA CAIXA CINZA FINA (ULMA P)
// ---------------------------------------------------------------------------
// Estrutura: 2 colunas de 12 andares = 24 caixas no total

// Fator de escala unificado em metros reais (1 unidade = 1 metro)
export const FATOR_ESCALA = 1.0;

// Dimensões base métricas de cada caixa individual (em metros)
export const LARGURA_BASE = 0.6;      // Largura no eixo da coluna (W)
export const COMPRIMENTO_BASE = 0.8;  // Comprimento da caixa (L)
export const ALTURA_BASE = 0.11;       // Altura reduzida de cada caixa fina (H)

// Dimensões finais em metros prontas para uso no Three.js
export const LARGURA = LARGURA_BASE * FATOR_ESCALA;         // 0.4840m
export const COMPRIMENTO = COMPRIMENTO_BASE * FATOR_ESCALA; // 0.6800m
export const ALTURA = ALTURA_BASE * FATOR_ESCALA;           // 0.0910m

// Gaps e espaçamento entre caixas (em metros)
export const GAP_COLUNAS = 0.005 * FATOR_ESCALA;  // Separação lateral entre as 2 colunas (5mm)
export const GAP_VERTICAL = 0.005 * FATOR_ESCALA; // Separação vertical entre andares (5mm)

// Configuração do empilhamento
export const NUM_COLUNAS = 2;                       // 2 colunas lado a lado
export const NUM_ANDARES = 12;                      // 12 andares de empilhamento
export const MAX_BOXES = NUM_COLUNAS * NUM_ANDARES; // 24 caixas no total
export const MAX_ULMA_P_BOXES = MAX_BOXES;

// Rotação padrão (90 graus no eixo Y para alinhamento ao pallet)
export const ROTACAO_PADRAO_Y = Math.PI / 2; // 90° em radianos

// Cor base industrial e propriedades do material
export const COR_BASE = "#404142"; // Cinza escuro industrial padronizado
export const ROUGHNESS = 0.6;      // Rugosidade fosca
export const METALNESS = 0.08;     // Reflexo metálico suave

// Aliases para manter compatibilidade com módulos externos
export const ULMA_P_LARGURA = LARGURA;
export const ULMA_P_COMPRIMENTO = COMPRIMENTO;
export const ULMA_P_ALTURA = ALTURA;
export const ULMA_GAP = GAP_COLUNAS;
export const ULMA_BASE_COLOR = COR_BASE;

let cachedUlmaPGeo = null;

export function getCachedUlmaPGeometry() {
  if (!cachedUlmaPGeo) {
    cachedUlmaPGeo = new THREE.BoxGeometry(LARGURA, ALTURA, COMPRIMENTO);
  }
  return cachedUlmaPGeo;
}

export function computeUlmaColor(seedBase = 1, index = 0) {
  const baseColor = new THREE.Color(COR_BASE);
  const hsl = { h: 0, s: 0, l: 0 };
  baseColor.getHSL(hsl);

  const pseudo = Math.abs(Math.sin((seedBase * 31 + index) * 19.345 + 32.112));
  const lVar = (pseudo - 0.4) * 0.1;

  const col = new THREE.Color();
  col.setHSL(
    hsl.h,
    hsl.s,
    Math.max(0.17, Math.min(0.18, hsl.l + lVar))
  );
  return col;
}

export function createUlmaMaterial(seedBase = 1, index = 0, wireframe = false) {
  const col = computeUlmaColor(seedBase, index);
  return new THREE.MeshStandardMaterial({
    color: col,
    roughness: ROUGHNESS,
    metalness: METALNESS,
    wireframe,
  });
}

export function getUlmaPLayout({ boxCount = MAX_BOXES, baseY = 0, seedBase = 73921 }) {
  const safeCount = Math.min(MAX_BOXES, Math.max(0, parseInt(boxCount, 10) || 0));
  if (safeCount <= 0) return [];
  const offsetX = (LARGURA + GAP_COLUNAS) / 2;

  return Array.from({ length: safeCount }).map((_, i) => {
    const andarCaixa = Math.floor(i / NUM_COLUNAS);
    const coluna = i % NUM_COLUNAS;
    const localX = coluna === 0 ? -offsetX : offsetX;
    const y = baseY + (andarCaixa + 0.5) * (ALTURA + GAP_VERTICAL);
    return {
      position: [localX, y, 0],
      color: computeUlmaColor(seedBase, i),
      seedIndex: i,
    };
  });
}

function UlmaPModel({
  count = MAX_BOXES,
  boxCount,
  baseY = 0,
  wireframe = false,
  rotation = [0, ROTACAO_PADRAO_Y, 0],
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
      fallbackSeed: 73921,
    });
  }, [colorSeed, seed, itemId, modelId, position]);

  const rawCount = boxCount !== undefined ? boxCount : count;
  const boxes = useMemo(
    () => getUlmaPLayout({ boxCount: rawCount, baseY, seedBase }),
    [rawCount, baseY, seedBase]
  );

  const boxGeo = useMemo(() => getCachedUlmaPGeometry(), []);
  const boxInstMat = useMemo(
    () =>
      getInstancedStandardMaterial({
        roughness: ROUGHNESS,
        metalness: METALNESS,
        wireframe,
      }),
    [wireframe]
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
    <group name="ulma-p-model" rotation={rotation}>
      <instancedMesh
        ref={instRef}
        args={[boxGeo, boxInstMat, MAX_BOXES]}
        frustumCulled={false}
      />
    </group>
  );
}

export default React.memo(UlmaPModel);
