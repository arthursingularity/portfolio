/**
 * Configuração central dimensional e regras de layout da GAVETA GG e Gaiola Metálica.
 */

export const DRAWER_G_CONFIG = {
  tamanho: 10,
  escalaAltura: 1.0,

  // Dimensões nominais exatas da gaveta de polipropileno (em metros)
  width: 0.37,
  depth: 0.55,
  height: 0.22,
  wallThickness: 0.006,

  // Gaiola metálica estrutural / Prateleira (em metros)
  barSize: 0.015,
  plateThickness: 0.008,
  sideGap: 0.025,
  depthGap: 0.0025,
  cageDepth: 0.555,
  topGap: 0.029,

  // Pés da base (Tier 0)
  hasFeet: true,
  legHeight: 0.14,

  // Gap entre colunas multiplicadas (0 = encostadas lado a lado -> 4 * 0.45m = 1.80m)
  gavetasGap: 0,

  // Divisórias internas de madeira (em metros)
  divisoria: {
    width: 0.358,
    depth: 0.538,
    height: 0.21,
    thickness: 0.007,
  },
};

export const BASE_DIMENSIONS = {
  width: DRAWER_G_CONFIG.width,
  depth: DRAWER_G_CONFIG.depth,
  height: DRAWER_G_CONFIG.height,
};

export const GAVETAS_GAP = DRAWER_G_CONFIG.gavetasGap;
export const DRAWER_G_DEFAULT_SCALE_BASE = 10;

/**
 * Calcula o passo horizontal entre colunas de gaveta ao multiplicar.
 */
export function getDrawerGColumnStep(customGap) {
  const scaleFactor = Math.max(0.01, DRAWER_G_CONFIG.tamanho / DRAWER_G_DEFAULT_SCALE_BASE);
  const cageW =
    DRAWER_G_CONFIG.width + DRAWER_G_CONFIG.sideGap * 2 + DRAWER_G_CONFIG.barSize * 2;
  const totalWidth = cageW * scaleFactor;
  const gapOffset = customGap !== undefined ? Number(customGap) : DRAWER_G_CONFIG.gavetasGap;
  return totalWidth + gapOffset;
}

/**
 * Determina o modo de divisória da gaveta ("none" | "1_div" | "3_vagas" | "cross").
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
