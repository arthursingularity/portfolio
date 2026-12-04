"use client";

import * as THREE from "three";

// ---------------------------------------------------------------------------
// CONFIGURAÇÃO CENTRALIZADA DE ESCALA, DIMENSÕES E CORES DAS CAIXAS
// Compartilhada entre PalletModel.jsx e BoxModel.jsx
// ---------------------------------------------------------------------------

// Fator de escala unificado em metros reais (1 unidade = 1 metro)
export const FATOR_ESCALA = 1.0;

// Dimensões base métricas das caixas (em metros)
export const CAIXA_COMPRIMENTO_BASE = 0.555; // L
export const CAIXA_LARGURA_BASE = 0.36;     // W
export const CAIXA_ALTURA_BASE = 0.24;      // H

// Dimensões em metros prontas para uso no Three.js
export const CAIXA_COMPRIMENTO = CAIXA_COMPRIMENTO_BASE * FATOR_ESCALA; // ~0.4669m
export const CAIXA_LARGURA = CAIXA_LARGURA_BASE * FATOR_ESCALA;         // ~0.2981m
export const CAIXA_ALTURA = CAIXA_ALTURA_BASE * FATOR_ESCALA;           // ~0.1938m

// Gaps milimétricos entre caixas
export const GAP_Y = 0.003;       // 3mm de separação vertical sutil
export const GAP_LATERAL = 0.009; // 3mm de separação lateral entre caixas

// Constantes de empilhamento no Pallet
export const BOXES_PER_LAYER = 5;
export const MAX_PALLET_BOXES = 30;

// Cor padrão da caixa plástica
export const DEFAULT_BOX_COLOR = "#E0E0E0";

// Paleta padrão de cores cadastradas com seus respectivos códigos
export const BOX_PALETTE_COLORS = [
  { id: "branco", name: "Branca", code: "004", hex: "#E0E0E0", border: "#B0B0B0" },
  { id: "verde", name: "Verde", code: "019", hex: "#009F5A", border: "#007A44" },
  { id: "azul", name: "Azul", code: "034", hex: "#4C75B7", border: "#3B5F9E" },
  { id: "vermelho", name: "Vermelha", code: "033", hex: "#B65241", border: "#9A4132" },
];

// Cadastro oficial de códigos por tipo de caixa/gaveta
export const BOX_CODES = {
  PLASTICA_BRANCA: "004",
  PLASTICA_VERDE: "019",
  PLASTICA_AZUL: "034",
  PLASTICA_VERMELHA: "033",
  ULMA_M: "002",
  ULMA_P: "003",
  CAIXA_GANCHO: "030",
  GAVETA_GG: "026",
};

// Nome padrão fixo para Gavetas G nas prateleiras:
// 026 (Gaveta GG) + F (Fixo) + 00 (Base padrão) + 01 (Altura padrão)
export const DRAWER_G_STANDARD_NAME = "026F0001";

/**
 * Retorna o código numérico de 3 dígitos cadastrado para o tipo/cor da caixa.
 */
export function getBoxCode({ itemType, boxType, boxColor } = {}) {
  if (itemType === "drawer_g") return BOX_CODES.GAVETA_GG;
  if (boxType === "ulma_m") return BOX_CODES.ULMA_M;
  if (boxType === "ulma_p") return BOX_CODES.ULMA_P;
  if (boxType === "caixa_gancho") return BOX_CODES.CAIXA_GANCHO;

  const upperHex = String(boxColor || DEFAULT_BOX_COLOR).trim().toUpperCase();
  const matched = BOX_PALETTE_COLORS.find(
    (c) => c.hex.toUpperCase() === upperHex
  );
  return matched ? matched.code : BOX_CODES.PLASTICA_BRANCA;
}

/**
 * Gera o código completo do Pallet de Madeira (ex: 004DPM05):
 * [Código da caixa (3)] + [F ou D] + [PM] + [Camadas/Andares com 2 dígitos]
 */
export function getPalletAddressCodeName(props = {}, limits = {}) {
  const boxType = props.boxType || "plastica";
  const boxCode = getBoxCode({
    itemType: "pallet",
    boxType,
    boxColor: props.boxColor,
  });
  const addrChar =
    props.addressType === "F" ||
    String(props.addressType || "").toLowerCase() === "fixo"
      ? "F"
      : "D";
  const baseCode = "PM";

  const maxBoxes =
    boxType === "ulma_m"
      ? 12
      : boxType === "ulma_p"
        ? 24
        : boxType === "caixa_gancho"
          ? limits.caixaGanchoMax ?? 90
          : MAX_PALLET_BOXES;

  const boxesPerTier =
    boxType === "ulma_m" || boxType === "ulma_p"
      ? 2
      : boxType === "caixa_gancho"
        ? limits.caixaGanchoPerLayer ?? 9
        : BOXES_PER_LAYER;

  const numBoxes = Math.min(
    maxBoxes,
    Math.max(0, parseInt(props.boxCount, 10) || 0)
  );
  const layers = numBoxes > 0 ? Math.ceil(numBoxes / boxesPerTier) : 0;
  const layersStr = String(layers).padStart(2, "0");

  return `${boxCode}${addrChar}${baseCode}${layersStr}`;
}

/**
 * Gera o código completo para Caixas Plásticas no Trilho (ex: 004FTR05):
 * [Código da cor da caixa (3)] + [F ou D] + [TR] + [Camadas/Altura com 2 dígitos]
 */
export function getBoxRailAddressCodeName(props = {}) {
  const primaryColor =
    props.boxColor ||
    (Array.isArray(props.selectedColors) && props.selectedColors[0]) ||
    (Array.isArray(props.boxColors) && props.boxColors[0]) ||
    DEFAULT_BOX_COLOR;

  const boxCode = getBoxCode({
    itemType: "box",
    boxType: "plastica",
    boxColor: primaryColor,
  });

  const addrChar =
    props.addressType === "D" ||
    String(props.addressType || "").toLowerCase() === "dinamico"
      ? "D"
      : "F";
  const baseCode = "TR";

  const rawHeight =
    props.maxHeight !== undefined && props.maxHeight !== ""
      ? parseInt(props.maxHeight, 10)
      : 6;
  const layers = Math.min(6, Math.max(0, isNaN(rawHeight) ? 6 : rawHeight));
  const layersStr = String(layers).padStart(2, "0");

  return `${boxCode}${addrChar}${baseCode}${layersStr}`;
}

/**
 * Verifica se o nome do objeto segue o padrão de código gerado automaticamente
 * (ex: 004DPM25, 026F0001, 004FTR05).
 */
export function isGeneratedObjectCode(name) {
  const clean = String(name || "").trim();
  if (!clean) return false;
  return /^\d{3}[FD](?:PM|TR|00)\d{2}$/i.test(clean);
}

/**
 * Hash determinístico para converter strings (ex: item.id ou coordenadas) em inteiro positivo
 */
export function hashString(str) {
  if (!str) return 1;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) + 1;
}

/**
 * Gerador pseudo-aleatório determinístico (retorna float entre 0 e 1)
 */
export function pseudoRandom(seed) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

/**
 * Resolve a semente determinística base do modelo para garantir estabilidade visual
 */
export function resolveSeedBase({ colorSeed, seed, itemId, modelId, position, fallbackSeed }) {
  if (typeof colorSeed === "number" && !isNaN(colorSeed)) {
    return Math.floor(colorSeed * 1000000) + 1;
  }
  if (typeof seed === "number" && !isNaN(seed)) {
    return Math.floor(seed) + 1;
  }
  const idToUse =
    itemId ||
    modelId ||
    (Array.isArray(position) ? position.join(",") : null);
  if (idToUse) {
    return hashString(String(idToUse));
  }
  return fallbackSeed || 12345;
}

/**
 * Calcula a variação tonal HSL sutil e realista para cada caixa individual
 */
export function computeBoxColor(hex = DEFAULT_BOX_COLOR, seedBase = 1, index = 0) {
  const baseColor = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  baseColor.getHSL(hsl);

  const upperHex = String(hex).trim().toUpperCase();
  let maxEscurecimento = 0.026;

  if (upperHex.includes("009F5A")) {
    maxEscurecimento = 0.020;
  } else if (upperHex.includes("DAB900")) {
    maxEscurecimento = 0.022;
  } else if (upperHex.includes("4C75B7")) {
    maxEscurecimento = 0.026;
  } else if (upperHex.includes("B65241")) {
    maxEscurecimento = 0.026;
  } else if (
    upperHex.includes("E0E0E0") ||
    upperHex.includes("DEDEDE") ||
    upperHex.includes("FFFFFF") ||
    upperHex.includes("E2E4E6")
  ) {
    // Branco: variação sutil (~10%) que dá textura natural de papelão branco a cada caixa
    maxEscurecimento = 0.1;
  } else if (upperHex.includes("676767")) {
    maxEscurecimento = 0.028;
  } else {
    maxEscurecimento = Math.min(0.028, Math.max(0.015, hsl.l * 0.06));
  }

  // Semente única para este modelo + índice da caixa
  const tierSeed = seedBase * 1009 + (index + 1) * 6271 + 4057;
  const rand = pseudoRandom(tierSeed); // [0, 1]

  const darkFactor = rand * maxEscurecimento;
  const newL = Math.max(0.10, hsl.l - darkFactor);

  const col = new THREE.Color();
  col.setHSL(hsl.h, hsl.s, newL);
  return col;
}

/**
 * Cria o MeshStandardMaterial correspondente com os parâmetros de material unificados
 */
export function createBoxMaterial(hex = DEFAULT_BOX_COLOR, seedBase = 1, index = 0, wireframe = false) {
  const col = computeBoxColor(hex, seedBase, index);
  return new THREE.MeshStandardMaterial({
    color: col,
    roughness: 0.65,
    metalness: 0.05,
    wireframe,
  });
}

// ---------------------------------------------------------------------------
// MODELOS ULMA M E ULMA P (Configurações didáticas em seus próprios arquivos)
// ---------------------------------------------------------------------------
export {
  LARGURA_BASE as ULMA_M_LARGURA_BASE,
  COMPRIMENTO_BASE as ULMA_M_COMPRIMENTO_BASE,
  ALTURA_BASE as ULMA_M_ALTURA_BASE,
  LARGURA as ULMA_M_LARGURA,
  COMPRIMENTO as ULMA_M_COMPRIMENTO,
  ALTURA as ULMA_M_ALTURA,
  GAP_COLUNAS as ULMA_GAP,
  MAX_BOXES as MAX_ULMA_M_BOXES,
  NUM_ANDARES as ULMA_M_TIERS,
  COR_BASE as ULMA_BASE_COLOR,
  computeUlmaColor,
  createUlmaMaterial,
} from "./UlmaMModel";

export {
  LARGURA_BASE as ULMA_P_LARGURA_BASE,
  COMPRIMENTO_BASE as ULMA_P_COMPRIMENTO_BASE,
  ALTURA_BASE as ULMA_P_ALTURA_BASE,
  LARGURA as ULMA_P_LARGURA,
  COMPRIMENTO as ULMA_P_COMPRIMENTO,
  ALTURA as ULMA_P_ALTURA,
  MAX_BOXES as MAX_ULMA_P_BOXES,
  NUM_ANDARES as ULMA_P_TIERS,
} from "./UlmaPModel";

export {
  LARGURA_BASE as CAIXA_GANCHO_LARGURA_BASE,
  COMPRIMENTO_BASE as CAIXA_GANCHO_COMPRIMENTO_BASE,
  ALTURA_BASE as CAIXA_GANCHO_ALTURA_BASE,
  LARGURA as CAIXA_GANCHO_LARGURA,
  COMPRIMENTO as CAIXA_GANCHO_COMPRIMENTO,
  ALTURA as CAIXA_GANCHO_ALTURA,
  ORIENTACAO as CAIXA_GANCHO_ORIENTACAO,
  LARGURA_MAX as CAIXA_GANCHO_LARGURA_MAX,
  COMPRIMENTO_MAX as CAIXA_GANCHO_COMPRIMENTO_MAX,
  ALTURA_MAX as CAIXA_GANCHO_ALTURA_MAX,
  CAIXAS_POR_CAMADA as CAIXA_GANCHO_PER_LAYER,
  MAX_BOXES as MAX_CAIXA_GANCHO_BOXES,
} from "./CaixaGancho";


