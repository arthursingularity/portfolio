import * as XLSX from "xlsx";

export const EXCEL_COLUMNS = [
  "PRODUTO",
  "DESCRICAO",
  "CLASSE",
  "SUBCLASSE",
  "FERRAMENTA",
  "SALDO_ATUAL",
  "DIAS_ATUAL",
  "SALDO_POST",
  "DIAS_POST",
  "SALDO_POST_2",
  "DIAS_POST_2",
  "CONSUMO_DIARIO",
  "EST_MAX",
  "CONSUMO_MP",
  "DEMANDA",
  "PRIORIDADE",
  "CLASSE_MP"
];

const OPTIONAL_COLUMNS = new Set(["CLASSE_MP"]);

const HEADER_ALIASES = {
  PRODUTO: "PRODUTO",
  COD_PRODUTO: "PRODUTO",
  CODIGO: "PRODUTO",
  DESCRICAO: "DESCRICAO",
  DESCRICAO_PRODUTO: "DESCRICAO",
  CLASSE: "CLASSE",
  SUBCLASSE: "SUBCLASSE",
  SUB_CLASSE: "SUBCLASSE",
  FERRAMENTA: "FERRAMENTA",
  SALDO_ATUAL: "SALDO_ATUAL",
  DIAS_ATUAL: "DIAS_ATUAL",
  SALDO_POST: "SALDO_POST",
  SALDO_POSTERIOR: "SALDO_POST",
  DIAS_POST: "DIAS_POST",
  DIAS_POSTERIOR: "DIAS_POST",
  SALDO_POST_2: "SALDO_POST_2",
  DIAS_POST_2: "DIAS_POST_2",
  CONSUMO_DIARIO: "CONSUMO_DIARIO",
  EST_MAX: "EST_MAX",
  ESTOQUE_MAXIMO: "EST_MAX",
  CONSUMO_MP: "CONSUMO_MP",
  DEMANDA: "DEMANDA",
  PRIORIDADE: "PRIORIDADE",
  SALDO_MP: "SALDO_MP",
  CLASSE_MP: "CLASSE_MP",
};

function normalizeHeader(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function detectUsNumberFormat(rawMatrix) {
  let dotDecimalHits = 0;
  let commaDecimalHits = 0;

  for (const row of rawMatrix) {
    if (!Array.isArray(row)) continue;
    for (const cell of row) {
      if (typeof cell !== "string") continue;
      const s = cell.trim();
      if (/^-?\d+\.\d{1,2}$/.test(s) || /^-?\d+\.\d{4,}$/.test(s)) {
        dotDecimalHits++;
      } else if (/^-?\d+,\d{1,2}$/.test(s) || /^-?\d+,\d{4,}$/.test(s)) {
        commaDecimalHits++;
      }
    }
  }

  return dotDecimalHits > commaDecimalHits;
}

export function parseExcelNumber(value, preferUsThousands = true) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : NaN;
  }

  const raw = String(value ?? "").trim();
  if (!raw || raw === "-") return NaN;

  const cleaned = raw.replace(/\s+/g, "");
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma > lastDot) {
      // Formato BR: 1.234,56
      return Number(cleaned.replace(/\./g, "").replace(",", "."));
    }
    // Formato US: 1,234.56
    return Number(cleaned.replace(/,/g, ""));
  }

  if (hasComma) {
    if (preferUsThousands && /^-?\d{1,3}(,\d{3})+$/.test(cleaned)) {
      return Number(cleaned.replace(/,/g, ""));
    }
    return Number(cleaned.replace(",", "."));
  }

  if (hasDot) {
    if (!preferUsThousands && /^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      return Number(cleaned.replace(/\./g, ""));
    }
    return Number(cleaned);
  }

  return Number(cleaned);
}

function getCellText(sheet, rowIndex, colIndex, rawVal) {
  if (rawVal === null || rawVal === undefined) return "";
  const addr = XLSX.utils.encode_cell({ r: rowIndex, c: colIndex });
  const cell = sheet?.[addr];
  if (cell && cell.t === "s") {
    return String(cell.v ?? "").trim();
  }
  if (cell && typeof cell.w === "string" && cell.t === "n") {
    // Preserva zeros à esquerda se houver formatação de código no Excel
    const formatted = cell.w.trim();
    if (/^0\d+$/.test(formatted)) {
      return formatted;
    }
  }
  return String(rawVal).trim();
}

export function readWorkbookFromBuffer(arrayBuffer) {
  const workbook = XLSX.read(arrayBuffer, { type: "array" });
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error("O arquivo Excel não possui nenhuma planilha.");
  }
  return workbook;
}

export function parseWorkbookSheet(workbook, sheetName) {
  const targetSheetName = sheetName || workbook.SheetNames[0];
  const sheet = workbook.Sheets[targetSheetName];
  if (!sheet) {
    throw new Error(`Planilha "${targetSheetName}" não encontrada no arquivo.`);
  }

  const matrix = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: true,
    defval: "",
  });

  if (!Array.isArray(matrix) || matrix.length === 0) {
    throw new Error(`A planilha "${targetSheetName}" está vazia.`);
  }

  let headerRowIndex = -1;
  let colMap = {};
  let bestMatchCount = 0;

  const maxScan = Math.min(matrix.length, 15);
  for (let r = 0; r < maxScan; r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;

    const candidateMap = {};
    let hits = 0;
    for (let c = 0; c < row.length; c++) {
      const normalized = normalizeHeader(row[c]);
      const canonical = HEADER_ALIASES[normalized];
      if (canonical && candidateMap[canonical] === undefined) {
        candidateMap[canonical] = c;
        hits++;
      }
    }

    if (hits > bestMatchCount) {
      bestMatchCount = hits;
      headerRowIndex = r;
      colMap = candidateMap;
    }
  }

  if (headerRowIndex === -1 || bestMatchCount < 4) {
    throw new Error(
      "Cabeçalho da tabela não reconhecido. Verifique se a planilha contém as colunas padrão (PRODUTO, DESCRICAO, SALDO_ATUAL, CONSUMO_DIARIO, CONSUMO_MP, SALDO_MP, etc.)."
    );
  }

  const missingColumns = EXCEL_COLUMNS.filter(
    (col) => !OPTIONAL_COLUMNS.has(col) && colMap[col] === undefined
  );
  if (missingColumns.length > 0) {
    throw new Error(
      `Colunas ausentes na planilha: ${missingColumns.join(", ")}.`
    );
  }

  const preferUsThousands = detectUsNumberFormat(matrix.slice(headerRowIndex + 1));
  const rows = [];
  const errors = [];

  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;

    const isEmptyRow = EXCEL_COLUMNS.every((col) => {
      const idx = colMap[col];
      if (idx === undefined) return true;
      const val = row[idx];
      return val === "" || val === null || val === undefined;
    });
    if (isEmptyRow) continue;

    const linhaExcel = r + 1;
    const produto = getCellText(sheet, r, colMap.PRODUTO, row[colMap.PRODUTO]);
    const descricao = getCellText(
      sheet,
      r,
      colMap.DESCRICAO,
      row[colMap.DESCRICAO]
    );
    const classe =
      getCellText(sheet, r, colMap.CLASSE, row[colMap.CLASSE]) || "-";
    const subclasse =
      getCellText(sheet, r, colMap.SUBCLASSE, row[colMap.SUBCLASSE]) || "-";
    const ferramenta =
      getCellText(sheet, r, colMap.FERRAMENTA, row[colMap.FERRAMENTA]) || "-";
    const prioridade =
      getCellText(sheet, r, colMap.PRIORIDADE, row[colMap.PRIORIDADE]) || "-";
    const classeMp =
      colMap.CLASSE_MP !== undefined
        ? getCellText(sheet, r, colMap.CLASSE_MP, row[colMap.CLASSE_MP]) || "-"
        : "-";

    const parseCol = (colName, fallback = NaN) => {
      const rawVal = row[colMap[colName]];
      if (rawVal === "" || rawVal === null || rawVal === undefined) {
        return fallback;
      }
      return parseExcelNumber(rawVal, preferUsThousands);
    };

    const saldoAtual = parseCol("SALDO_ATUAL", NaN);
    const consumoDiario = parseCol("CONSUMO_DIARIO", NaN);
    const consumoMp = parseCol("CONSUMO_MP", NaN);
    const saldoPost = parseCol("SALDO_POST", 0);
    const saldoPost2 = parseCol("SALDO_POST_2", 0);
    const estMax = parseCol("EST_MAX", 0);
    const demanda = parseCol("DEMANDA", 0);
    const saldoMp = parseCol("SALDO_MP", NaN);

    const rawDiasAtual = parseCol("DIAS_ATUAL", NaN);
    const rawDiasPost = parseCol("DIAS_POST", NaN);
    const rawDiasPost2 = parseCol("DIAS_POST_2", NaN);

    if (!produto) {
      errors.push(`Linha ${linhaExcel}: coluna PRODUTO vazia.`);
      continue;
    }
    if (!descricao) {
      errors.push(`Linha ${linhaExcel} (${produto}): coluna DESCRICAO vazia.`);
      continue;
    }
    if (!Number.isFinite(saldoAtual) || saldoAtual < 0) {
      errors.push(
        `Linha ${linhaExcel} (${descricao}): SALDO_ATUAL inválido.`
      );
      continue;
    }
    if (!Number.isFinite(consumoDiario) || consumoDiario <= 0) {
      errors.push(
        `Linha ${linhaExcel} (${descricao}): CONSUMO_DIARIO deve ser maior que zero.`
      );
      continue;
    }
    if (!Number.isFinite(consumoMp) || consumoMp <= 0) {
      errors.push(
        `Linha ${linhaExcel} (${descricao}): CONSUMO_MP deve ser maior que zero.`
      );
      continue;
    }
    if (
      !Number.isFinite(saldoPost) ||
      saldoPost < 0 ||
      !Number.isFinite(saldoPost2) ||
      saldoPost2 < 0 ||
      !Number.isFinite(estMax) ||
      estMax < 0 ||
      !Number.isFinite(demanda) ||
      demanda < 0
    ) {
      errors.push(
        `Linha ${linhaExcel} (${descricao}): valores numéricos inválidos em SALDO_POST, SALDO_POST_2, EST_MAX ou DEMANDA.`
      );
      continue;
    }

    const diasAtual = Number.isFinite(rawDiasAtual)
      ? rawDiasAtual
      : saldoAtual / consumoDiario;
    const diasPost = Number.isFinite(rawDiasPost)
      ? rawDiasPost
      : saldoPost / consumoDiario;
    const diasPost2 = Number.isFinite(rawDiasPost2)
      ? rawDiasPost2
      : saldoPost2 === 0
      ? 0
      : saldoPost2 / consumoDiario;

    rows.push({
      id: `${produto}-${r}`,
      linhaExcel,
      produto,
      descricao,
      classe,
      subclasse,
      ferramenta,
      saldoAtual,
      diasAtual,
      saldoPost,
      diasPost,
      saldoPost2,
      diasPost2,
      consumoDiario,
      estMax,
      consumoMp,
      demanda,
      prioridade,
      saldoMp: Number.isFinite(saldoMp) && saldoMp >= 0 ? saldoMp : null,
      classeMp
    });
  }

  if (errors.length > 0) {
    throw new Error(errors.slice(0, 3).join(" "));
  }

  if (rows.length === 0) {
    throw new Error(
      `Nenhuma linha de produto válida encontrada na planilha "${targetSheetName}".`
    );
  }

  const firstPositiveMp = rows.find((r) => r.saldoMp !== null && r.saldoMp > 0);
  if (!firstPositiveMp) {
    throw new Error(
      "Nenhum valor válido (> 0) encontrado na coluna SALDO_MP."
    );
  }

  const saldoMpDisponivel = firstPositiveMp.saldoMp;
  const distinctMpValues = [
    ...new Set(
      rows
        .map((r) => r.saldoMp)
        .filter((v) => v !== null && Number.isFinite(v) && v > 0)
    ),
  ];

  const normalizedRows = rows.map((r) => ({
    ...r,
    saldoMp: r.saldoMp ?? saldoMpDisponivel,
  }));

  return {
    sheetName: targetSheetName,
    rows: normalizedRows,
    saldoMpDisponivel,
    hasMixedSaldoMp: distinctMpValues.length > 1,
  };
}
