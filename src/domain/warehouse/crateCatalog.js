/**
 * Catálogo centralizado de especificações métricas, códigos e paletas de cores
 * das caixas industriais utilizadas no Sector Studio 3D.
 *
 * Todas as medidas são expressas em metros reais (1 unidade Three.js = 1 metro).
 */

export const FATOR_ESCALA = 1.0;

// Caixas plásticas padrão (Trilho e Pallet)
export const CAIXA_COMPRIMENTO_BASE = 0.555;
export const CAIXA_LARGURA_BASE = 0.36;
export const CAIXA_ALTURA_BASE = 0.24;

export const CAIXA_COMPRIMENTO = CAIXA_COMPRIMENTO_BASE * FATOR_ESCALA;
export const CAIXA_LARGURA = CAIXA_LARGURA_BASE * FATOR_ESCALA;
export const CAIXA_ALTURA = CAIXA_ALTURA_BASE * FATOR_ESCALA;

export const GAP_Y = 0.003;
export const GAP_LATERAL = 0.009;

export const BOXES_PER_LAYER = 5;
export const MAX_PALLET_BOXES = 30;

export const DEFAULT_BOX_COLOR = "#E0E0E0";

export const BOX_PALETTE_COLORS = [
  { id: "branco", name: "Branca", code: "004", hex: "#E0E0E0", border: "#B0B0B0" },
  { id: "verde", name: "Verde", code: "019", hex: "#009F5A", border: "#007A44" },
  { id: "azul", name: "Azul", code: "034", hex: "#4C75B7", border: "#3B5F9E" },
  { id: "vermelho", name: "Vermelha", code: "033", hex: "#B65241", border: "#9A4132" },
];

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

/** Código padrão fixo para Gavetas G nas prateleiras (026 + F + 00 + 01). */
export const DRAWER_G_STANDARD_NAME = "026F0001";

/** Especificação da caixa cinza padrão ULMA M (2 colunas x 6 andares = 12 caixas). */
export const ULMA_M_SPEC = {
  key: "ulma_m",
  widthBase: 0.6,
  lengthBase: 0.8,
  heightBase: 0.23,
  width: 0.6 * FATOR_ESCALA,
  length: 0.8 * FATOR_ESCALA,
  height: 0.23 * FATOR_ESCALA,
  colGap: 0.008 * FATOR_ESCALA,
  vertGap: 0.008 * FATOR_ESCALA,
  columns: 2,
  tiers: 6,
  maxBoxes: 12,
  defaultRotationY: Math.PI / 2,
  baseColor: "#404142",
  roughness: 0.6,
  metalness: 0.08,
  fallbackSeed: 42109,
  sinFreq: 15.123,
  sinPhase: 45.678,
};

/** Especificação da caixa cinza fina ULMA P (2 colunas x 12 andares = 24 caixas). */
export const ULMA_P_SPEC = {
  key: "ulma_p",
  widthBase: 0.6,
  lengthBase: 0.8,
  heightBase: 0.11,
  width: 0.6 * FATOR_ESCALA,
  length: 0.8 * FATOR_ESCALA,
  height: 0.11 * FATOR_ESCALA,
  colGap: 0.005 * FATOR_ESCALA,
  vertGap: 0.005 * FATOR_ESCALA,
  columns: 2,
  tiers: 12,
  maxBoxes: 24,
  defaultRotationY: Math.PI / 2,
  baseColor: "#404142",
  roughness: 0.6,
  metalness: 0.08,
  fallbackSeed: 73921,
  sinFreq: 19.345,
  sinPhase: 32.112,
};

/** Especificação da Caixa Gancho preta arredondada (39cm x 29cm x 14.5cm). */
export const HOOK_CRATE_SPEC = {
  key: "caixa_gancho",
  lengthBase: 0.39,
  widthBase: 0.29,
  heightBase: 0.145,
  length: 0.39 * FATOR_ESCALA,
  width: 0.29 * FATOR_ESCALA,
  height: 0.145 * FATOR_ESCALA,
  cornerRadius: 0.025,
  bevel: 0.0025,
  defaultOrientation: "Y",
  maxHeightTiers: 10,
  maxLengthCount: 3,
  maxWidthCount: 3,
  lateralGap: 0.004 * FATOR_ESCALA,
  verticalGap: 0.002 * FATOR_ESCALA,
  perLayer: 9,
  maxBoxes: 90,
  baseColor: "#1a1a1c",
  roughness: 0.52,
  metalness: 0.08,
  fallbackSeed: 58391,
};

export const CAIXA_GANCHO_PER_LAYER = HOOK_CRATE_SPEC.perLayer;
export const MAX_CAIXA_GANCHO_BOXES = HOOK_CRATE_SPEC.maxBoxes;
