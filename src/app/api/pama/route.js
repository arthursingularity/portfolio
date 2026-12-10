import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

const MODELOS_EQUALIZACAO = [
  "gemini-4-hydrogen",
  "gemini-3.6-flash",
];

const MODELOS_TREINAMENTO = [
  "gemini-4-hydrogen",
  "gemini-3.6-flash",
];

const BRAIN_PATH = path.join(process.cwd(), "src", "app", "pama", "Brain.txt");

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BRAIN_REDIS_KEY = "pama:brain";

const RULES_SECTION_HEADER = "## 4. REGRAS APRENDIDAS NO TREINAMENTO MANUAL";
const HISTORY_SECTION_HEADER = "## 5. HISTÓRICO DE CORREÇÕES INTERPRETADAS";
const EMPTY_RULES_PLACEHOLDER =
  "(Nenhuma regra adicional registrada ainda. As regras numeradas adicionadas abaixo complementam e têm precedência sobre suposições anteriores.)";

const INITIAL_BRAIN_FALLBACK = `# BRAIN - P.A.M.A (LÓGICA MESTRE DE EQUALIZAÇÃO DE ESTOQUE E MP)
==================================================================

## 1. PAPEL E OBJETIVO
Você é P.A.M.A, um super analista de suprimentos e produção industrial especializado em equalização de estoque e alocação de matéria-prima (MP / bobinas).
Toda a lógica de cálculo, critérios de priorização, restrições e regras de negócio para equalização está centralizada neste arquivo (Brain).

## 2. DADOS DE ENTRADA E REGRAS NUCLEARES DE CÁLCULO
- Entrada via planilha Excel (.xlsx) contendo as seguintes colunas para cada produto do grupo:
  PRODUTO, DESCRICAO, CLASSE, SUBCLASSE, FERRAMENTA, SALDO_ATUAL, DIAS_ATUAL, SALDO_POST, DIAS_POST, SALDO_POST_2, DIAS_POST_2, CONSUMO_DIARIO, EST_MAX, CONSUMO_MP, DEMANDA, PRIORIDADE, SALDO_MP e CLASSE_MP.
- SALDO_MP representa a quantidade total disponível de matéria-prima (Q, em Kg) para o grupo.
- CONSUMO_MP representa o consumo de matéria-prima (Kg por unidade produzida) de cada produto.
- Objetivo principal: equalizar os "Dias final" de todos os produtos elegíveis para que fiquem iguais (ou o mais próximo possível), usando até o limite de SALDO_MP (Q).
- Fórmula exata de equalização (water-filling) para o conjunto de produtos elegíveis A:
  1. Utilize DIAS_ATUAL (ou SALDO_ATUAL_i / CONSUMO_DIARIO_i) para cada produto.
  2. Calcule o alvo comum de dias finais:
     T = (Q + soma(SALDO_ATUAL_i * CONSUMO_MP_i para i em A)) / soma(CONSUMO_DIARIO_i * CONSUMO_MP_i para i em A).
  3. Se algum produto em A já possuir DIAS_ATUAL_i >= T, ele NÃO deve receber MP (MP alocada = 0,00 Kg; Produção sugerida = 0; Dias final = DIAS_ATUAL_i). Remova esses produtos de A e recalcule T com os restantes.
  4. Para cada produto restante em A:
     - MP alocada_i = (T * CONSUMO_DIARIO_i - SALDO_ATUAL_i) * CONSUMO_MP_i
     - Produção sugerida_i = arredondar(MP alocada_i / CONSUMO_MP_i)
     - Dias final_i = (SALDO_ATUAL_i + Produção sugerida_i) / CONSUMO_DIARIO_i
- A soma da "MP alocada" de todos os produtos não pode ultrapassar o "SALDO_MP" disponível (Q).
- Sempre verifique se os "Dias final" resultantes dos produtos que receberam MP estão praticamente idênticos (salvo quando uma regra aprendida abaixo determinar prioridade/limite específico).

## 3. REGRAS OBRIGATÓRIAS DE RESPOSTA E FORMATAÇÃO
- NÃO escreva saudações, introduções, explicações, fórmulas, tabelas Markdown, observações ou conclusões.
- NÃO use negrito (**), títulos (#) ou emojis.
- Retorne EXCLUSIVAMENTE o bloco abaixo repetido para cada produto, sem texto adicional antes ou depois:

[DESCRICAO]:
Produção sugerida: [valor inteiro com separador de milhar]
MP alocada: [valor com 2 casas decimais] Kg
Dias final: [valor com 1 casa decimal] | Dias sugestão: [valor com 1 casa decimal]

${RULES_SECTION_HEADER}
${EMPTY_RULES_PLACEHOLDER}

${HISTORY_SECTION_HEADER}
`;

const EQUALIZATION_JSON_CONTRACT = `
REGRAS DE SAÍDA DA API:
- O cálculo base (water-filling da seção 2) já foi pré-calculado com exatidão no prompt. Use-o como ponto de partida, a menos que uma regra da seção 4 exija mudar a prioridade ou refazer a alocação.
- A seção 4 (REGRAS APRENDIDAS) tem precedência absoluta sobre a seção 2 (mesmo alterando soma de Q ou Dias final).
- Para economizar tokens, retorne APENAS o identificador e os valores calculados de cada item.
- Retorne EXCLUSIVAMENTE JSON válido neste formato (use "calc" com no máximo 2 frases curtas mostrando o ajuste feito):
{"calc":"Ajuste aplicado conforme seção 4","itens":[{"produto":"Código","descricao":"Nome exato","producaoRecomendada":0,"mpAlocada":0.00}]}`;

const TRAINING_SYSTEM_INSTRUCTION = `Curador do Brain da P.A.M.A. Extraia regras determinísticas prontas para virar código de ERP.
- NUNCA cite valores numéricos específicos do teste em "regraAprendida"; extraia apenas a lógica/fórmula geral.
- Compare com as regras da seção 4: se a nova regra corrigir, substituir ou refinar regras anteriores, informe os números delas em "regrasSubstituir" e escreva a regra consolidada em "regraAprendida". Caso contrário, retorne "regrasSubstituir": [].
Retorne EXCLUSIVAMENTE JSON válido:
{"interpretacao":"Resumo técnico em 1 frase curta","regraAprendida":"Regra geral e objetiva em 1 frase","regrasSubstituir":[]}`;

const STATS_PATH = path.join(process.cwd(), "src", "app", "pama", "stats.json");
const STATS_ACERTOS_KEY = "pama:stats:acertos";
const STATS_ERROS_KEY = "pama:stats:erros";

async function readStats() {
  if (getUpstashConfig()) {
    const res = await upstashCommand(["MGET", STATS_ACERTOS_KEY, STATS_ERROS_KEY]);
    return {
      acertos: Number(res?.[0]) || 0,
      erros: Number(res?.[1]) || 0,
    };
  }

  try {
    const raw = await fs.readFile(STATS_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return {
      acertos: Number(parsed?.acertos) || 0,
      erros: Number(parsed?.erros) || 0,
    };
  } catch {
    return { acertos: 0, erros: 0 };
  }
}

async function incrementStat(type) {
  if (getUpstashConfig()) {
    const key = type === "acertos" ? STATS_ACERTOS_KEY : STATS_ERROS_KEY;
    try {
      await upstashCommand(["INCR", key]);
    } catch (err) {
      const msg = String(err?.message || "");
      if (!msg.toLowerCase().includes("not an integer")) {
        throw err;
      }
      const raw = await upstashCommand(["GET", key]);
      const parsed = Number(raw);
      const current = Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
      await upstashCommand(["SET", key, String(current + 1)]);
    }
    return readStats();
  }

  const current = await readStats();
  const next = {
    ...current,
    [type]: current[type] + 1,
  };
  await fs.mkdir(path.dirname(STATS_PATH), { recursive: true });
  await fs.writeFile(STATS_PATH, JSON.stringify(next, null, 2), "utf-8");
  return next;
}

function getUpstashConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url, token };
}

async function upstashCommand(command) {
  const config = getUpstashConfig();
  if (!config) return null;

  const res = await fetch(config.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    throw new Error(data?.error || "Falha ao comunicar com o Upstash Redis.");
  }

  return data?.result ?? null;
}

async function readLocalBrainFallback() {
  try {
    return await fs.readFile(BRAIN_PATH, "utf-8");
  } catch (err) {
    if (err?.code === "ENOENT") {
      return INITIAL_BRAIN_FALLBACK;
    }
    throw err;
  }
}

async function readBrainContent() {
  if (getUpstashConfig()) {
    const stored = await upstashCommand(["GET", BRAIN_REDIS_KEY]);
    if (typeof stored === "string" && stored.trim()) {
      return stored;
    }

    const initialContent = await readLocalBrainFallback();
    await upstashCommand(["SET", BRAIN_REDIS_KEY, initialContent]);
    return initialContent;
  }

  try {
    return await fs.readFile(BRAIN_PATH, "utf-8");
  } catch (err) {
    if (err?.code === "ENOENT") {
      await fs.mkdir(path.dirname(BRAIN_PATH), { recursive: true });
      await fs.writeFile(BRAIN_PATH, INITIAL_BRAIN_FALLBACK, "utf-8");
      return INITIAL_BRAIN_FALLBACK;
    }
    throw err;
  }
}

async function writeBrainContent(content) {
  if (getUpstashConfig()) {
    await upstashCommand(["SET", BRAIN_REDIS_KEY, content]);
    return;
  }

  await fs.mkdir(path.dirname(BRAIN_PATH), { recursive: true });
  await fs.writeFile(BRAIN_PATH, content, "utf-8");
}

function countLearnedRules(brainContent) {
  const matches = brainContent.match(/^\[REGRA #\d+\]/gm);
  return matches ? matches.length : 0;
}

function getNextRuleNumber(brainContent) {
  const matches = [...brainContent.matchAll(/^\[REGRA #(\d+)\]/gm)];
  if (matches.length === 0) return 1;
  const maxNum = Math.max(...matches.map((m) => Number(m[1]) || 0));
  return maxNum + 1;
}

const FORMAT_SECTION_HEADER = "## 3. REGRAS OBRIGATÓRIAS DE RESPOSTA E FORMATAÇÃO";

function stripBrainForModel(brainContent) {
  let clean = brainContent.includes(HISTORY_SECTION_HEADER)
    ? brainContent.split(HISTORY_SECTION_HEADER)[0]
    : brainContent;

  if (clean.includes(FORMAT_SECTION_HEADER) && clean.includes(RULES_SECTION_HEADER)) {
    const beforeFormat = clean.split(FORMAT_SECTION_HEADER)[0].trimEnd();
    const fromRules = clean.slice(clean.indexOf(RULES_SECTION_HEADER));
    clean = `${beforeFormat}\n\n${fromRules}`;
  }

  return clean.trim();
}

function toNonNegNumber(val, fallback = 0) {
  if (val === "" || val === null || val === undefined) return fallback;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : NaN;
}

function validateAndNormalizePayload(body) {
  const rawProdutos = body?.produtos;

  if (!Array.isArray(rawProdutos) || rawProdutos.length < 1) {
    return {
      error: "Importe uma planilha .xlsx com pelo menos 1 produto para equalizar.",
    };
  }

  const rawSaldoMpGroup = Number(body?.saldoMp);
  const firstPositiveRowMp = rawProdutos
    .map((p) => Number(p?.saldoMp))
    .find((n) => Number.isFinite(n) && n > 0);
  const saldoMpDisponivel =
    Number.isFinite(rawSaldoMpGroup) && rawSaldoMpGroup > 0
      ? rawSaldoMpGroup
      : firstPositiveRowMp;

  if (!Number.isFinite(saldoMpDisponivel) || saldoMpDisponivel <= 0) {
    return {
      error: "SALDO_MP inválido ou ausente na planilha (deve ser maior que zero).",
    };
  }

  const produtos = [];
  for (let i = 0; i < rawProdutos.length; i++) {
    const p = rawProdutos[i] || {};
    const produto = String(p.produto ?? "").trim();
    const descricao = String(p.descricao ?? p.descricaoProduto ?? "").trim();
    const classe = String(p.classe ?? "").trim() || "-";
    const subclasse = String(p.subclasse ?? "").trim() || "-";
    const ferramenta = String(p.ferramenta ?? "").trim() || "-";
    const saldoAtual = toNonNegNumber(p.saldoAtual ?? p.saldo, NaN);
    const saldoPost = toNonNegNumber(p.saldoPost ?? p.saldoPosterior, 0);
    const saldoPost2 = toNonNegNumber(p.saldoPost2, 0);
    const consumoDiario = Number(p.consumoDiario);
    const estMax = toNonNegNumber(p.estMax, 0);
    const consumoMp = Number(p.consumoMp ?? p.consumoBobina);
    const demanda = toNonNegNumber(p.demanda, 0);
    const prioridade = String(p.prioridade ?? "-").trim() || "-";
    const classeMp = String(p.classeMp ?? "-").trim() || "-";
    const rawRowSaldoMp = Number(p.saldoMp);
    const saldoMp =
      Number.isFinite(rawRowSaldoMp) && rawRowSaldoMp >= 0
        ? rawRowSaldoMp
        : saldoMpDisponivel;

    if (
      !produto ||
      !descricao ||
      !Number.isFinite(saldoAtual) ||
      saldoAtual < 0 ||
      !Number.isFinite(saldoPost) ||
      saldoPost < 0 ||
      !Number.isFinite(saldoPost2) ||
      saldoPost2 < 0 ||
      !Number.isFinite(consumoDiario) ||
      consumoDiario <= 0 ||
      !Number.isFinite(estMax) ||
      estMax < 0 ||
      !Number.isFinite(consumoMp) ||
      consumoMp <= 0 ||
      !Number.isFinite(demanda) ||
      demanda < 0
    ) {
      return {
        error: `Linha ${i + 1} (${descricao || produto || "sem descrição"}): dados obrigatórios inválidos (PRODUTO, DESCRICAO, SALDO_ATUAL >= 0, CONSUMO_DIARIO > 0 e CONSUMO_MP > 0).`,
      };
    }

    const rawDiasAtual = toNonNegNumber(p.diasAtual, NaN);
    const rawDiasPost = toNonNegNumber(p.diasPost, NaN);
    const rawDiasPost2 = toNonNegNumber(p.diasPost2, NaN);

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

    produtos.push({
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
      saldoMp,
      classeMp
    });
  }

  return {
    saldoMpDisponivel,
    produtos,
  };
}

function buildEqualizationPrompt({ saldoMpDisponivel, produtos }) {
  const linhasProdutos = produtos
    .map(
      (p, idx) =>
        `${idx + 1}) PRODUTO: ${p.produto} | DESCRICAO: ${p.descricao} | CLASSE: ${p.classe} | SUBCLASSE: ${p.subclasse} | FERRAMENTA: ${p.ferramenta} | SALDO_ATUAL: ${p.saldoAtual} | DIAS_ATUAL: ${p.diasAtual} | SALDO_POST: ${p.saldoPost} | DIAS_POST: ${p.diasPost} | SALDO_POST_2: ${p.saldoPost2} | DIAS_POST_2: ${p.diasPost2} | CONSUMO_DIARIO: ${p.consumoDiario} | EST_MAX: ${p.estMax} | CONSUMO_MP: ${p.consumoMp} | DEMANDA: ${p.demanda} | PRIORIDADE: ${p.prioridade} | SALDO_MP: ${p.saldoMp} | CLASSE_MP: ${p.classeMp}`
    )
    .join("\n");

  return `SALDO_MP Disponível (Q): ${saldoMpDisponivel} Kg\nProdutos da Planilha:\n${linhasProdutos}`;
}

function buildBaseCalcContext(baseEqualizacao) {
  const linhas = baseEqualizacao.itens
    .map(
      (it) =>
        `- ${it.produto} (${it.descricao}): ProdBase=${it.qtdProduzir} | MPBase=${it.mpAlocada.toFixed(2)} Kg | DiasFinalBase=${it.diasFinal.toFixed(1)}`
    )
    .join("\n");

  return `Cálculo Base Exato (Seção 2 - Water-filling):\n${linhas}`;
}

function solveWaterFillingEqualization({ saldoMpDisponivel, produtos }) {
  const totalQ = saldoMpDisponivel;
  let active = produtos.map((_, idx) => idx);
  let targetDays = 0;

  while (active.length > 0) {
    let numer = totalQ;
    let denom = 0;
    for (const idx of active) {
      const p = produtos[idx];
      numer += p.saldoAtual * p.consumoMp;
      denom += p.consumoDiario * p.consumoMp;
    }
    targetDays = denom > 0 ? numer / denom : 0;

    const nextActive = active.filter(
      (idx) => produtos[idx].saldoAtual / produtos[idx].consumoDiario < targetDays
    );
    if (nextActive.length === active.length) break;
    active = nextActive;
  }

  const activeSet = new Set(active);
  const rawItens = produtos.map((p, idx) => {
    if (!activeSet.has(idx)) {
      return {
        ...p,
        qtdProduzir: 0,
        mpAlocada: 0,
        diasFinal: p.diasAtual,
        diasSugestao: 0,
      };
    }

    const mpAlocada = Math.max(
      0,
      Math.round((targetDays * p.consumoDiario - p.saldoAtual) * p.consumoMp * 100) / 100
    );
    const qtdProduzir = Math.max(0, Math.round(mpAlocada / p.consumoMp));
    const diasFinal = (p.saldoAtual + qtdProduzir) / p.consumoDiario;
    const diasSugestao = qtdProduzir / p.consumoDiario;
    return {
      ...p,
      qtdProduzir,
      mpAlocada,
      diasFinal,
      diasSugestao,
    };
  });

  // Ajuste fino de centésimos para não ultrapassar a MP disponível
  let totalMpAlocada = rawItens.reduce((acc, it) => acc + it.mpAlocada, 0);
  if (active.length > 0) {
    const diff = Math.round((totalQ - totalMpAlocada) * 100) / 100;
    if (Math.abs(diff) > 0 && Math.abs(diff) <= 0.1) {
      const lastActiveIdx = active[active.length - 1];
      const targetItem = rawItens[lastActiveIdx];
      const p = produtos[lastActiveIdx];
      targetItem.mpAlocada = Math.max(
        0,
        Math.round((targetItem.mpAlocada + diff) * 100) / 100
      );
      targetItem.qtdProduzir = Math.max(
        0,
        Math.round(targetItem.mpAlocada / p.consumoMp)
      );
      targetItem.diasFinal = (p.saldoAtual + targetItem.qtdProduzir) / p.consumoDiario;
      targetItem.diasSugestao = targetItem.qtdProduzir / p.consumoDiario;
      totalMpAlocada = rawItens.reduce((acc, it) => acc + it.mpAlocada, 0);
    }
  }

  return {
    quantidadeDisponivel: totalQ,
    totalMpAlocada,
    itens: rawItens,
  };
}

function stripJsonFences(rawText) {
  return String(rawText || "")
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

function reconcileAiEqualization(
  rawText,
  { saldoMpDisponivel, produtos },
  hasLearnedRules
) {
  try {
    const parsed = JSON.parse(stripJsonFences(rawText));
    const aiItens = Array.isArray(parsed?.itens) ? parsed.itens : null;
    if (!aiItens || aiItens.length !== produtos.length) {
      return solveWaterFillingEqualization({ saldoMpDisponivel, produtos });
    }

    const mapped = produtos.map((prod, idx) => {
      const normCode = prod.produto.toLowerCase();
      const normDesc = prod.descricao.toLowerCase();
      const match =
        aiItens.find(
          (it) =>
            String(it?.produto || "").trim().toLowerCase() === normCode ||
            String(it?.descricao || it?.descricaoProduto || "")
              .trim()
              .toLowerCase() === normDesc
        ) || aiItens[idx];

      const rawMp = Number(match?.mpAlocada ?? match?.bobinaAlocada);
      const rawProd = Number(match?.producaoRecomendada ?? match?.producaoSugerida);

      const hasValidMp = Number.isFinite(rawMp) && rawMp >= 0;
      const hasValidProd = Number.isFinite(rawProd) && rawProd >= 0;
      if (!hasValidMp && !hasValidProd) return null;

      let qtdProduzir;
      let mpAlocada;

      if (hasLearnedRules && hasValidProd) {
        qtdProduzir = Math.round(rawProd);
        const calcMp = Math.round(qtdProduzir * prod.consumoMp * 100) / 100;
        mpAlocada =
          hasValidMp && Math.abs(rawMp - calcMp) <= 0.5
            ? Math.round(rawMp * 100) / 100
            : calcMp;
      } else {
        mpAlocada = hasValidMp
          ? Math.round(rawMp * 100) / 100
          : Math.round(Math.round(rawProd) * prod.consumoMp * 100) / 100;
        const expectedProd = Math.round(mpAlocada / prod.consumoMp);
        qtdProduzir =
          hasValidProd &&
            Math.abs(rawProd - expectedProd) <= Math.max(5, expectedProd * 0.01)
            ? Math.round(rawProd)
            : expectedProd;
      }

      const diasFinal = (prod.saldoAtual + qtdProduzir) / prod.consumoDiario;
      const diasSugestao = qtdProduzir / prod.consumoDiario;

      const pickStr = (aiVal, fallback) => {
        const s = String(aiVal ?? "").trim();
        return s ? s : fallback;
      };
      const pickNum = (aiVal, fallback) => {
        const n = Number(aiVal);
        return Number.isFinite(n) && n >= 0 ? n : fallback;
      };

      return {
        produto: pickStr(match?.produto, prod.produto),
        descricao: pickStr(match?.descricao ?? match?.descricaoProduto, prod.descricao),
        classe: pickStr(match?.classe, prod.classe),
        subclasse: pickStr(match?.subclasse, prod.subclasse),
        ferramenta: pickStr(match?.ferramenta, prod.ferramenta),
        saldoAtual: pickNum(match?.saldoAtual, prod.saldoAtual),
        diasAtual: pickNum(match?.diasAtual, prod.diasAtual),
        saldoPost: pickNum(match?.saldoPost, prod.saldoPost),
        diasPost: pickNum(match?.diasPost, prod.diasPost),
        saldoPost2: pickNum(match?.saldoPost2, prod.saldoPost2),
        diasPost2: pickNum(match?.diasPost2, prod.diasPost2),
        consumoDiario: pickNum(match?.consumoDiario, prod.consumoDiario),
        estMax: pickNum(match?.estMax, prod.estMax),
        consumoMp: pickNum(match?.consumoMp, prod.consumoMp),
        demanda: pickNum(match?.demanda, prod.demanda),
        prioridade: pickStr(match?.prioridade, prod.prioridade),
        saldoMp: pickNum(match?.saldoMp, prod.saldoMp),
        classeMp: pickStr(match?.classeMp, prod.classeMp),
        qtdProduzir,
        mpAlocada,
        diasFinal,
        diasSugestao,
      };
    });

    if (mapped.some((it) => it === null)) {
      return solveWaterFillingEqualization({ saldoMpDisponivel, produtos });
    }

    const totalMpAlocada = mapped.reduce((acc, it) => acc + it.mpAlocada, 0);

    // Trava matemática estrita aplicada apenas quando NÃO há regras aprendidas
    if (!hasLearnedRules) {
      if (totalMpAlocada > saldoMpDisponivel + 0.05) {
        return solveWaterFillingEqualization({ saldoMpDisponivel, produtos });
      }

      const allocatedDays = mapped
        .filter((it) => it.mpAlocada > 0)
        .map((it) => it.diasFinal);
      const maxAlloc = allocatedDays.length > 0 ? Math.max(...allocatedDays) : 0;
      const minAlloc = allocatedDays.length > 0 ? Math.min(...allocatedDays) : 0;
      const anyUnallocatedBelowMax = mapped.some(
        (it) => it.mpAlocada === 0 && it.diasFinal + 0.25 < maxAlloc
      );
      if (
        maxAlloc - minAlloc > 0.35 ||
        anyUnallocatedBelowMax ||
        Math.abs(totalMpAlocada - saldoMpDisponivel) > 1
      ) {
        return solveWaterFillingEqualization({ saldoMpDisponivel, produtos });
      }
    }

    return {
      quantidadeDisponivel: saldoMpDisponivel,
      totalMpAlocada,
      itens: mapped,
    };
  } catch {
    return solveWaterFillingEqualization({ saldoMpDisponivel, produtos });
  }
}

function fmtNum(val, decimals = 0) {
  const num = Number(val);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString("pt-BR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtFlexNum(val, maxDecimals = 2) {
  const num = Number(val);
  if (!Number.isFinite(num)) return "0";
  const isInt = Math.abs(num - Math.round(num)) < 1e-9;
  return num.toLocaleString("pt-BR", {
    minimumFractionDigits: isInt ? 0 : 1,
    maximumFractionDigits: isInt ? 0 : maxDecimals,
  });
}

function formatEqualizationText(equalizacao) {
  return equalizacao.itens
    .map((item) => {
      const diasSugestaoVal =
        item.diasSugestao ??
        (item.consumoDiario > 0 ? item.qtdProduzir / item.consumoDiario : 0);
      return [
        `${item.descricao}:`,
        `Produção sugerida: ${fmtNum(Math.round(item.qtdProduzir), 0)}`,
        `MP alocada: ${fmtNum(item.mpAlocada, 2)} Kg`,
        `Dias final: ${fmtNum(item.diasFinal, 1)} | Dias sugestão: ${fmtNum(diasSugestaoVal, 1)}`,
      ].join("\n");
    })
    .join("\n\n");
}

async function callGemini({
  apiKey,
  modelos = MODELOS_EQUALIZACAO,
  systemInstruction,
  userPrompt,
  temperature = 0.1,
  jsonOutput = false,
  maxOutputTokens = 2048,
  thinkingBudget,
}) {
  let ultimoErro = "Erro ao consultar a API do Gemini.";
  let ultimoStatus = 502;

  for (const modelo of modelos) {
    const generationConfig = { temperature, maxOutputTokens };
    if (jsonOutput) {
      generationConfig.responseMimeType = "application/json";
    }
    if (typeof thinkingBudget === "number") {
      generationConfig.thinkingConfig = { thinkingBudget };
    }

    let res;
    let data = {};
    try {
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemInstruction }],
            },
            contents: [{ parts: [{ text: userPrompt }] }],
            generationConfig,
          }),
        }
      );

      data = await res.json().catch(() => ({}));
    } catch (err) {
      ultimoErro = err?.message || `Falha de conexão ao consultar o modelo ${modelo}.`;
      ultimoStatus = 502;
      continue;
    }

    if (res.ok) {
      const candidate = data?.candidates?.[0];
      const text =
        candidate?.content?.parts
          ?.filter((part) => !part.thought && typeof part.text === "string")
          .map((part) => part.text)
          .join("\n")
          .trim() || "";

      if (text) {
        return { ok: true, text };
      }

      const finishReason = candidate?.finishReason || "EMPTY_RESPONSE";
      ultimoErro = `Resposta vazia do modelo ${modelo} (${finishReason}).`;
      ultimoStatus = 502;
      continue;
    }

    ultimoErro = data?.error?.message || ultimoErro;
    ultimoStatus = res.status || 502;

    if (res.status !== 503 && res.status !== 429) {
      break;
    }
  }

  return { ok: false, error: ultimoErro, status: ultimoStatus };
}

function parseTrainingJson(rawText) {
  const cleaned = stripJsonFences(rawText);
  if (!cleaned) return null;

  try {
    const parsed = JSON.parse(cleaned);
    const interpretacao = String(parsed?.interpretacao || "").trim();
    const regraAprendida = String(parsed?.regraAprendida || "").trim();
    const regrasSubstituir = Array.isArray(parsed?.regrasSubstituir)
      ? [
        ...new Set(
          parsed.regrasSubstituir
            .map((n) => Number(n))
            .filter((n) => Number.isInteger(n) && n > 0)
        ),
      ]
      : [];

    if (interpretacao && regraAprendida) {
      return { interpretacao, regraAprendida, regrasSubstituir };
    }
  } catch {
    return null;
  }

  return null;
}

function removeSupersededRulesFromSection(sectionText, supersededSet) {
  if (!supersededSet || supersededSet.size === 0) return sectionText;

  return sectionText
    .split("\n")
    .filter((line) => {
      const match = line.match(/^\[REGRA #(\d+)\]/);
      if (!match) return true;
      const ruleId = Number(match[1]);
      return !supersededSet.has(ruleId);
    })
    .join("\n");
}

function buildUpdatedBrainContent(
  brainContent,
  { userFeedback, interpretacao, regraAprendida, regrasSubstituir = [] }
) {
  let updated = brainContent.replace(EMPTY_RULES_PLACEHOLDER, "").trimEnd();
  const nextNumber = getNextRuleNumber(updated);
  const timestamp = new Date().toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
  });

  const validSuperseded = regrasSubstituir.filter((n) => n !== nextNumber);
  const supersededSet = new Set(validSuperseded);

  const cleanRule = regraAprendida.replace(/\r?\n+/g, " ").trim();
  const cleanInterp = interpretacao.replace(/\r?\n+/g, " ").trim();
  const cleanFeedback = userFeedback.replace(/\r?\n+/g, " ").trim();

  const ruleLine = `[REGRA #${nextNumber}] ${cleanRule}`;
  const replacedTag =
    validSuperseded.length > 0
      ? ` (substitui ${validSuperseded.map((n) => `REGRA #${n}`).join(", ")})`
      : "";

  const historyEntry = [
    `[${timestamp}] REGRA #${nextNumber}${replacedTag}`,
    `- Motivo informado pelo usuário: ${cleanFeedback}`,
    `- Interpretação da IA: ${cleanInterp}`,
    `- Regra registrada: ${cleanRule}`,
  ].join("\n");

  if (updated.includes(HISTORY_SECTION_HEADER)) {
    const [beforeHistory, afterHistory = ""] = updated.split(HISTORY_SECTION_HEADER);
    const cleanedBefore = removeSupersededRulesFromSection(
      beforeHistory,
      supersededSet
    ).trimEnd();
    const normalizedAfter = afterHistory.trim();

    updated = [
      cleanedBefore,
      ruleLine,
      "",
      HISTORY_SECTION_HEADER,
      ...(normalizedAfter ? [normalizedAfter, ""] : []),
      historyEntry,
      "",
    ].join("\n");
  } else {
    const cleanedBody = removeSupersededRulesFromSection(
      updated,
      supersededSet
    ).trimEnd();

    updated = [
      cleanedBody,
      "",
      RULES_SECTION_HEADER,
      ruleLine,
      "",
      HISTORY_SECTION_HEADER,
      historyEntry,
      "",
    ].join("\n");
  }

  return { updated, ruleNumber: nextNumber };
}

export async function GET() {
  try {
    const [brainContent, stats] = await Promise.all([
      readBrainContent(),
      readStats(),
    ]);
    return NextResponse.json({
      brainContent,
      rulesCount: countLearnedRules(brainContent),
      stats,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Falha ao ler o arquivo Brain." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Chave GEMINI_API_KEY não configurada no servidor." },
        { status: 500 }
      );
    }

    let body = {};
    try {
      body = await request.json();
      if (body?.mode === "hit") {
        try {
          const stats = await incrementStat("acertos");
          return NextResponse.json({ success: true, stats });
        } catch (err) {
          return NextResponse.json(
            { error: err?.message || "Falha ao registrar acerto." },
            { status: 500 }
          );
        }
      }
    } catch {
      body = {};
    }

    let brainContent;
    try {
      brainContent = await readBrainContent();
    } catch (err) {
      return NextResponse.json(
        { error: err?.message || "Falha ao acessar o arquivo Brain.txt." },
        { status: 500 }
      );
    }

    if (body?.mode === "updateBrain") {
      const password = String(body?.password || "");
      const nextContent = typeof body?.brainContent === "string" ? body.brainContent : "";

      if (password !== "159357") {
        return NextResponse.json(
          { error: "Senha inválida para alterar o Brain.txt." },
          { status: 401 }
        );
      }

      if (!nextContent.trim()) {
        return NextResponse.json(
          { error: "O conteúdo do Brain.txt não pode ficar vazio." },
          { status: 400 }
        );
      }

      await writeBrainContent(nextContent);

      return NextResponse.json({
        success: true,
        brainContent: nextContent,
        rulesCount: countLearnedRules(nextContent),
      });
    }

    if (body?.mode === "train") {
      const userFeedback = String(body?.userFeedback || "").trim();
      const aiResponse = String(body?.aiResponse || "").trim();
      const promptUsed = String(body?.promptUsed || "").trim();

      if (!userFeedback) {
        return NextResponse.json(
          { error: "Informe o motivo pelo qual a equalização está incorreta." },
          { status: 400 }
        );
      }

      if (!promptUsed) {
        return NextResponse.json(
          { error: "Dados da equalização não informados para o treinamento." },
          { status: 400 }
        );
      }

      const trainingPrompt = [
        "=== BRAIN ATIVO ===",
        stripBrainForModel(brainContent),
        "",
        "=== ENTRADA ===",
        promptUsed,
        "",
        "=== SAÍDA INCORRETA ===",
        aiResponse || "(Sem resposta)",
        "",
        "=== CORREÇÃO DO USUÁRIO ===",
        userFeedback,
      ].join("\n");

      const result = await callGemini({
        apiKey,
        modelos: MODELOS_TREINAMENTO,
        systemInstruction: TRAINING_SYSTEM_INSTRUCTION,
        userPrompt: trainingPrompt,
        temperature: 0.15,
        jsonOutput: true,
        maxOutputTokens: 2048,
        thinkingBudget: 512,
      });

      if (!result.ok) {
        return NextResponse.json(
          { error: result.error },
          { status: result.status }
        );
      }

      const parsedTraining = parseTrainingJson(result.text);
      if (!parsedTraining) {
        return NextResponse.json(
          { error: "A IA não retornou a regra no formato esperado. Tente enviar novamente." },
          { status: 502 }
        );
      }

      const { interpretacao, regraAprendida, regrasSubstituir } = parsedTraining;

      const { updated, ruleNumber } = buildUpdatedBrainContent(brainContent, {
        userFeedback,
        interpretacao,
        regraAprendida,
        regrasSubstituir,
      });

      const [, stats] = await Promise.all([
        writeBrainContent(updated),
        incrementStat("erros").catch(() => readStats().catch(() => ({ acertos: 0, erros: 0 }))),
      ]);

      return NextResponse.json({
        success: true,
        interpretacao,
        regraAprendida,
        regrasSubstituir,
        ruleNumber,
        rulesCount: countLearnedRules(updated),
        brainContent: updated,
        stats,
      });
    }

    const validated = validateAndNormalizePayload(body);
    if (validated.error) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const prompt = buildEqualizationPrompt(validated);
    const rulesCount = countLearnedRules(brainContent);
    const baseEqualizacao = solveWaterFillingEqualization(validated);
    const aiPrompt = `${prompt}\n\n${buildBaseCalcContext(baseEqualizacao)}`;

    const result = await callGemini({
      apiKey,
      modelos: MODELOS_EQUALIZACAO,
      systemInstruction: `${stripBrainForModel(brainContent)}\n${EQUALIZATION_JSON_CONTRACT}`,
      userPrompt: aiPrompt,
      temperature: 0.1,
      jsonOutput: true,
      maxOutputTokens: 8192,
      thinkingBudget: 512,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const equalizacao = reconcileAiEqualization(
      result.text,
      validated,
      rulesCount > 0
    );

    const text = formatEqualizationText(equalizacao);

    return NextResponse.json({
      text,
      equalizacao,
      promptUsed: prompt,
      rulesCount,
    });
  } catch (err) {
    console.error("[/api/pama POST]", err);
    return NextResponse.json(
      { error: err?.message || "Erro interno inesperado ao processar a requisição." },
      { status: 500 }
    );
  }
}