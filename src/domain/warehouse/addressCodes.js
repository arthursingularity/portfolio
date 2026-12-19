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
import { isPlacaBase, PLACA_MAX_BOXES } from "./palletMetrics";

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
 * Gera o código completo do Pallet de Madeira ou Placa (ex: 004DPM05, 004DPL01):
 * [Código da caixa (3)] + [F ou D] + [PM | PL] + [Camadas/Andares com 2 dígitos]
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
  const isPlaca = isPlacaBase(props);
  const baseCode = isPlaca ? "PL" : "PM";

  const maxBoxes = isPlaca
    ? PLACA_MAX_BOXES
    : boxType === "ulma_m"
      ? ULMA_M_SPEC.maxBoxes
      : boxType === "ulma_p"
        ? ULMA_P_SPEC.maxBoxes
        : boxType === "caixa_gancho"
          ? limits.caixaGanchoMax ?? MAX_CAIXA_GANCHO_BOXES
          : MAX_PALLET_BOXES;

  const boxesPerTier = isPlaca
    ? PLACA_MAX_BOXES
    : boxType === "ulma_m" || boxType === "ulma_p"
      ? ULMA_M_SPEC.columns
      : boxType === "caixa_gancho"
        ? limits.caixaGanchoPerLayer ?? CAIXA_GANCHO_PER_LAYER
        : BOXES_PER_LAYER;

  const numBoxes = Math.min(
    maxBoxes,
    Math.max(0, parseInt(props.boxCount, 10) || 0)
  );
  const layers = numBoxes > 0 ? Math.ceil(numBoxes / boxesPerTier) : 0;

  return formatDisplayCode({
    boxCode,
    addressType: addrChar,
    structureCode: baseCode,
    layers,
  });
}

const BOX_CODE_METADATA = {
  [BOX_CODES.PLASTICA_BRANCA]: { key: "plastica_branca", label: "Plástica Branca", boxType: "plastica", colorHex: "#E0E0E0" },
  [BOX_CODES.PLASTICA_VERDE]: { key: "plastica_verde", label: "Plástica Verde", boxType: "plastica", colorHex: "#009F5A" },
  [BOX_CODES.PLASTICA_AZUL]: { key: "plastica_azul", label: "Plástica Azul", boxType: "plastica", colorHex: "#4C75B7" },
  [BOX_CODES.PLASTICA_VERMELHA]: { key: "plastica_vermelha", label: "Plástica Vermelha", boxType: "plastica", colorHex: "#B65241" },
  [BOX_CODES.ULMA_M]: { key: "ulma_m", label: "ULMA M", boxType: "ulma_m", colorHex: "#404142" },
  [BOX_CODES.ULMA_P]: { key: "ulma_p", label: "ULMA P", boxType: "ulma_p", colorHex: "#404142" },
  [BOX_CODES.CAIXA_GANCHO]: { key: "caixa_gancho", label: "Caixa Gancho", boxType: "caixa_gancho", colorHex: null },
  [BOX_CODES.GAVETA_GG]: { key: "gaveta_gg", label: "Gaveta GG", boxType: "gaveta_gg", colorHex: null },
};

const STRUCTURE_METADATA = {
  PM: { key: "pallet", label: "Palete de Madeira" },
  PL: { key: "placa", label: "Placa" },
  TR: { key: "box_rail", label: "Trilho de Caixas" },
  "00": { key: "drawer", label: "Gaveta / Sem Base" },
};

/**
 * Formata uma especificação estruturada em código de exibição padronizado:
 * - Palete: `<BOX><F|D>PM<LAYERS>` (ex: `004DPM05`)
 * - Placa: `<BOX><F|D>PL<LAYERS>` (ex: `004DPL01`)
 * - Gaveta: `<BOX><F|D>00<LAYERS>` (ex: `026F0001`)
 * - Trilho: `<BOX><F|D>TR<LAYERS>-<01|02>-<COLS>` (ex: `033DTR06-01-01`, `033DTR06-01-08`, `004FTR06-02-08`)
 */
export function formatDisplayCode({
  boxCode,
  addressType = "F",
  structureCode,
  layers = 0,
  isDoubleRail = false,
  columnCount = 1,
} = {}) {
  const safeBoxCode = String(boxCode || BOX_CODES.PLASTICA_BRANCA).padStart(3, "0");
  const addrChar =
    String(addressType || "").trim().toUpperCase() === "D" ||
    String(addressType || "").trim().toLowerCase() === "dinamico"
      ? "D"
      : "F";
  const safeStruct = String(structureCode || "00").toUpperCase();
  const safeLayers = Math.max(0, Math.min(99, parseInt(layers, 10) || 0));
  const layersStr = String(safeLayers).padStart(2, "0");

  if (safeStruct === "TR") {
    const railSuffix = isDoubleRail ? "02" : "01";
    const safeCols = Math.max(1, parseInt(columnCount, 10) || 1);
    const colsStr = String(safeCols).padStart(2, "0");
    return `${safeBoxCode}${addrChar}${safeStruct}${layersStr}-${railSuffix}-${colsStr}`;
  }

  return `${safeBoxCode}${addrChar}${safeStruct}${layersStr}`;
}

/**
 * Faz o parse de um código de exibição (novo ou legado) para um objeto JSON estruturado.
 * Retorna `null` caso o código não siga o contrato.
 */
export function parseDisplayCode(code) {
  const clean = String(code || "").trim().toUpperCase();
  const match = clean.match(
    /^(\d{3})([FD])(PM|PL|TR|00)(\d{2})(?:-(0[12])(?:-(\d{2,}))?)?$/
  );
  if (!match) return null;

  const [, boxCode, addrChar, structureCode, layersStr, railCode, colsStr] = match;
  const isRail = structureCode === "TR";

  // Sufixos -01/-02 e -NN só fazem sentido em estruturas de trilho (TR).
  if (!isRail && (railCode || colsStr)) return null;

  const boxMeta = BOX_CODE_METADATA[boxCode] || null;
  const structMeta = STRUCTURE_METADATA[structureCode] || null;
  const layers = parseInt(layersStr, 10);
  const isDoubleRail = isRail ? railCode === "02" : false;
  const columnCount = isRail && colsStr ? Math.max(1, parseInt(colsStr, 10) || 1) : 1;

  return {
    raw: clean,
    boxCode,
    boxType: boxMeta ? boxMeta.boxType : null,
    boxLabel: boxMeta ? boxMeta.label : null,
    colorHex: boxMeta ? boxMeta.colorHex : null,
    addressType: addrChar,
    isDynamic: addrChar === "D",
    structureCode,
    structureType: structMeta ? structMeta.key : null,
    structureLabel: structMeta ? structMeta.label : null,
    layers,
    isDoubleRail,
    columnCount,
    isCanonical: isRail ? Boolean(railCode && colsStr) : true,
  };
}

/**
 * Gera o código completo para Caixas Plásticas no Trilho
 * (ex: 033DTR06-01-01 / 033DTR06-01-08 / 004FTR06-02-08):
 * [Código da cor (3)] + [F|D] + [TR] + [Altura (2)] + [-01 simples | -02 duplo] + [-NN colunas]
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

  const rawHeight =
    props.maxHeight !== undefined && props.maxHeight !== ""
      ? parseInt(props.maxHeight, 10)
      : 6;
  const layers = Math.min(6, Math.max(0, isNaN(rawHeight) ? 6 : rawHeight));
  const isDoubleRail = Boolean(props.doubleRail || props.trilhoDuplo);

  const columnCount =
    props.boxMode === "conjunto"
      ? Math.max(1, parseInt(props.columnCount, 10) || 1)
      : 1;

  return formatDisplayCode({
    boxCode,
    addressType: addrChar,
    structureCode: "TR",
    layers,
    isDoubleRail,
    columnCount,
  });
}

/**
 * Verifica se o nome do objeto segue o padrão de código gerado automaticamente
 * (ex: 004DPM25, 026F0001, 004FTR05-01-01, 033DTR06-01-08, ou legados sem sufixo).
 */
export function isGeneratedObjectCode(name) {
  return parseDisplayCode(name) !== null;
}
