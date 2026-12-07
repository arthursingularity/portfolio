import * as THREE from "three";
import { DEFAULT_BOX_COLOR, HOOK_CRATE_SPEC, ULMA_M_SPEC } from "./crateCatalog";

/**
 * Hash determinístico para converter IDs ou coordenadas em inteiro positivo.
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
 * Gerador pseudo-aleatório determinístico (retorna float em [0, 1)).
 */
export function pseudoRandom(seed) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

/**
 * Resolve a semente determinística base do modelo para estabilidade visual.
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
 * Calcula variação tonal HSL atuando exclusivamente na Luminosidade (L),
 * preservando Matiz (H) e Saturação (S) das cores oficiais.
 */
export function computeBoxColor(hex = DEFAULT_BOX_COLOR, seedBase = 1, index = 0) {
  const baseColor = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  baseColor.getHSL(hsl);

  const upperHex = String(hex).trim().toUpperCase();
  let maxEscurecimento = 0.026;

  if (upperHex.includes("009F5A")) {
    maxEscurecimento = 0.02;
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
    maxEscurecimento = 0.1;
  } else if (upperHex.includes("676767")) {
    maxEscurecimento = 0.028;
  } else {
    maxEscurecimento = Math.min(0.028, Math.max(0.015, hsl.l * 0.06));
  }

  const tierSeed = seedBase * 1009 + (index + 1) * 6271 + 4057;
  const rand = pseudoRandom(tierSeed);

  const darkFactor = rand * maxEscurecimento;
  const newL = Math.max(0.1, hsl.l - darkFactor);

  const col = new THREE.Color();
  col.setHSL(hsl.h, hsl.s, newL);
  return col;
}

/**
 * Variação determinística sutil de luminosidade para caixas ULMA (M e P).
 */
export function computeUlmaColor(seedBase = 1, index = 0, spec = ULMA_M_SPEC) {
  const baseColor = new THREE.Color(spec.baseColor);
  const hsl = { h: 0, s: 0, l: 0 };
  baseColor.getHSL(hsl);

  const pseudo = Math.abs(
    Math.sin((seedBase * 31 + index) * spec.sinFreq + spec.sinPhase)
  );
  const lVar = (pseudo - 0.4) * 0.1;

  const col = new THREE.Color();
  col.setHSL(hsl.h, hsl.s, Math.max(0.17, Math.min(0.18, hsl.l + lVar)));
  return col;
}

/**
 * Variação tonal sutil por unidade para Caixa Gancho.
 */
export function computeHookCrateColor(seedBase = 1, index = 0) {
  const baseColor = new THREE.Color(HOOK_CRATE_SPEC.baseColor);
  const hsl = { h: 0, s: 0, l: 0 };
  baseColor.getHSL(hsl);

  const pseudo = Math.abs(Math.sin((seedBase * 29 + index) * 17.419 + 21.83));
  const lVar = (pseudo - 0.5) * 0.03;

  const col = new THREE.Color();
  col.setHSL(hsl.h, hsl.s, Math.max(0.07, Math.min(0.13, hsl.l + lVar)));
  return col;
}
