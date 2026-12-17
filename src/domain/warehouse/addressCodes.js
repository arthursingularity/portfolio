import {
  BOX_CODES,
  BOX_PALETTE_COLORS,
  BOXES_PER_LAYER,
  CAIXA_GANCHO_PER_LAYER,
  DEFAULT_BOX_COLOR,
  MAX_CAIXA_GANCHO_BOXES,
  MAX_PALLET_BOXES,
  ULMA_M_SPEC,
  ULMA_P_SPEC,
} from "./crateCatalog";

/**
 * Extrai o prefixo numérico/nominal do projeto para compor códigos de endereço.
 */
export function getProjectAddressPrefix(projectName) {
  const clean = String(projectName || "")
    .replace(/\.glb$/i, "")
    .trim();
  return clean || "01";
}

/**
 * Retorna true quando o pallet está configurado como endereço Dinâmico ('D'),
 * condição em que suas caixas devem ficar invisíveis.
 */
export function isPalletDynamicAddress(props = {}) {
  const normalized = String(props?.addressType || "").trim().toLowerCase();
  const isFixed = normalized === "f" || normalized === "fixo";
  return !isFixed;
}

/**
 * Retorna true quando a Caixa Plástica (Trilho) está configurada como
 * endereço Dinâmico ('D'), condição em que suas caixas devem ficar invisíveis.
 */
export function isBoxRailDynamicAddress(props = {}) {
  const normalized = String(props?.addressType || "").trim().toLowerCase();
  return normalized === "d" || normalized === "dinamico";
}

export function getDefaultAddressCode(projectName) {
  return `${getProjectAddressPrefix(projectName)}A01N1`;
}

export function normalizeAddressFolderName(currentName, nextPrefix, prevPrefix = null) {
  const trimmed = String(currentName || "").trim();
  if (!trimmed) return `${nextPrefix}A01N1`;
  if (trimmed.startsWith(nextPrefix)) return trimmed;
  if (prevPrefix && trimmed.startsWith(prevPrefix)) {
    return `${nextPrefix}${trimmed.slice(prevPrefix.length)}`;
  }
  if (trimmed === "01A01N1" || (/^01[A-Za-z]/.test(trimmed) && nextPrefix !== "01")) {
    return `${nextPrefix}${trimmed.slice(2)}`;
  }
  return `${nextPrefix}${trimmed}`;
}

/**
 * Retorna o código numérico de 3 dígitos cadastrado para o tipo/cor da caixa.
 */
export function getBoxCode({ itemType, boxType, boxColor } = {}) {
  if (itemType === "drawer_g") return BOX_CODES.GAVETA_GG;
  if (boxType === "ulma_m") return BOX_CODES.ULMA_M;
  if (boxType === "ulma_p") return BOX_CODES.ULMA_P;
  if (boxType === "caixa_gancho") return BOX_CODES.CAIXA_GANCHO;

  const upperHex = String(boxColor || DEFAULT_BOX_COLOR).trim().toUpperCase();
  const matched = BOX_PALETTE_COLORS.find((c) => c.hex.toUpperCase() === upperHex);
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
      ? ULMA_M_SPEC.maxBoxes
      : boxType === "ulma_p"
        ? ULMA_P_SPEC.maxBoxes
        : boxType === "caixa_gancho"
          ? limits.caixaGanchoMax ?? MAX_CAIXA_GANCHO_BOXES
          : MAX_PALLET_BOXES;

  const boxesPerTier =
    boxType === "ulma_m" || boxType === "ulma_p"
      ? ULMA_M_SPEC.columns
      : boxType === "caixa_gancho"
        ? limits.caixaGanchoPerLayer ?? CAIXA_GANCHO_PER_LAYER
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
