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

const BRAIN_REDIS_KEY = "pama:brain";

const RULES_SECTION_HEADER = "## 4. REGRAS APRENDIDAS NO TREINAMENTO MANUAL";
const HISTORY_SECTION_HEADER = "## 5. HISTÓRICO DE CORREÇÕES INTERPRETADAS";
const EMPTY_RULES_PLACEHOLDER =
  "(Nenhuma regra adicional registrada ainda. As regras numeradas adicionadas abaixo complementam e têm precedência sobre suposições anteriores.)";

const INITIAL_BRAIN_FALLBACK = `# BRAIN - P.A.M.A (LÓGICA MESTRE DE EQUALIZAÇÃO DE ESTOQUE E BOBINAS)
==================================================================

## 1. PAPEL E OBJETIVO
Você é P.A.M.A, um super analista de suprimentos e produção industrial especializado em equalização de estoque e alocação de bobinas.
Toda a lógica de cálculo, critérios de priorização, restrições e regras de negócio para equalização está centralizada neste arquivo (Brain).

## 2. DADOS DE ENTRADA E REGRAS NUCLEARES DE CÁLCULO
- Entrada da bobina principal: Descrição da Bobina e Quantidade Disponível (Q, em Kg).
- Entrada de cada produto do grupo: Descrição do Produto, Classe, Saldo em estoque, Saldo Posterior (saldo em outros setores), Consumo Diário, Dias Atual (Saldo / Consumo Diário), Dias Posterior (Saldo Posterior / Consumo Diário), Consumo Bobina (Kg por unidade) e Demanda.
- Objetivo principal: equalizar os "Dias final" de todos os produtos elegíveis para que fiquem iguais (ou o mais próximo possível), usando até o limite da Quantidade Disponível (Q).
- Fórmula exata de equalização (water-filling) para o conjunto de produtos elegíveis A:
  1. Calcule DiasAtual_i = Saldo_i / ConsumoDiario_i para cada produto.
  2. Calcule o alvo comum de dias finais:
     T = (Q + soma(Saldo_i * ConsumoBobina_i para i em A)) / soma(ConsumoDiario_i * ConsumoBobina_i para i em A).
  3. Se algum produto em A já possuir DiasAtual_i >= T, ele NÃO deve receber bobina (Bobina alocada = 0,00 Kg; Produção recomendada = 0; Dias final = DiasAtual_i). Remova esses produtos de A e recalcule T com os restantes.
  4. Para cada produto restante em A:
     - Bobina alocada_i = (T * ConsumoDiario_i - Saldo_i) * ConsumoBobina_i
     - Produção recomendada_i = arredondar(Bobina alocada_i / ConsumoBobina_i)
     - Dias final_i = (Saldo_i + Produção recomendada_i) / ConsumoDiario_i
- A soma da "Bobina alocada" de todos os produtos não pode ultrapassar a "Quantidade Disponível" (Q).
- Sempre verifique se os "Dias final" resultantes dos produtos que receberam bobina estão praticamente idênticos (salvo quando uma regra aprendida abaixo determinar prioridade/limite específico).

## 3. REGRAS OBRIGATÓRIAS DE RESPOSTA E FORMATAÇÃO
- NÃO escreva saudações, introduções, explicações, fórmulas, tabelas Markdown, observações ou conclusões.
- NÃO use negrito (**), títulos (#) ou emojis.
- Use exatamente a Descrição do Produto informada na entrada como cabeçalho de cada bloco.
- Retorne EXCLUSIVAMENTE o bloco abaixo repetido para cada produto, sem texto adicional antes ou depois:

[Descrição do Produto]:
Classe: [Classe]
Dias Atual: [valor com 1 casa decimal]
Dias Posterior: [valor com 1 casa decimal]
Demanda: [valor inteiro com separador de milhar]
Produção sugerida: [valor inteiro com separador de milhar]
Bobina alocada: [valor com 2 casas decimais] Kg
Dias final: [valor com 1 casa decimal]

${RULES_SECTION_HEADER}
${EMPTY_RULES_PLACEHOLDER}

${HISTORY_SECTION_HEADER}
`;

const EQUALIZATION_JSON_CONTRACT = `
REGRAS DE SAÍDA DA API:
- O cálculo base (water-filling da seção 2) já foi pré-calculado com exatidão no prompt. Use-o como ponto de partida, a menos que uma regra da seção 4 exija mudar a prioridade ou refazer a alocação.
- A seção 4 (REGRAS APRENDIDAS) tem precedência absoluta sobre a seção 2 (mesmo alterando soma de Q ou Dias final).
- Retorne EXCLUSIVAMENTE JSON válido neste formato (use "calc" com no máximo 2 frases curtas mostrando o ajuste feito):
{"calc":"Ajuste aplicado conforme seção 4","itens":[{"descricaoProduto":"Nome exato","producaoRecomendada":0,"bobinaAlocada":0.00}]}`;

const TRAINING_SYSTEM_INSTRUCTION = `Curador do Brain da P.A.M.A. Extraia regras determinísticas prontas para virar código de ERP.
- NUNCA cite valores numéricos específicos do teste em "regraAprendida"; extraia apenas a lógica/fórmula geral.
- Compare com as regras da seção 4: se a nova regra corrigir, substituir ou refinar regras anteriores, informe os números delas em "regrasSubstituir" e escreva a regra consolidada em "regraAprendida". Caso contrário, retorne "regrasSubstituir": [].
Retorne EXCLUSIVAMENTE JSON válido:
{"interpretacao":"Resumo técnico em 1 frase curta","regraAprendida":"Regra geral e objetiva em 1 frase","regrasSubstituir":[]}`;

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

function validateAndNormalizePayload(body) {
  const rawBobina = body?.bobina;
  const rawProdutos = body?.produtos;

  const descricaoBobina = String(rawBobina?.descricaoBobina || "").trim();
  const quantidade = Number(rawBobina?.quantidade);

  if (!descricaoBobina || !Number.isFinite(quantidade) || quantidade <= 0) {
    return {
      error: "Informe a descrição e uma quantidade disponível válida para a bobina.",
    };
  }

  if (!Array.isArray(rawProdutos) || rawProdutos.length < 2) {
    return {
      error: "É necessário informar no mínimo 2 produtos no grupo.",
    };
  }

  const produtos = [];
  for (let i = 0; i < rawProdutos.length; i++) {
    const p = rawProdutos[i] || {};
    const descricaoProduto = String(p.descricaoProduto || "").trim();
    const classe = String(p.classe || "").trim();
    const saldo = Number(p.saldo);
    const saldoPosterior =
      p.saldoPosterior === "" || p.saldoPosterior === undefined
        ? 0
        : Number(p.saldoPosterior);
    const consumoDiario = Number(p.consumoDiario);
    const consumoBobina = Number(p.consumoBobina);
    const demanda = p.demanda === "" || p.demanda === undefined ? 0 : Number(p.demanda);

    if (
      !descricaoProduto ||
      !Number.isFinite(saldo) ||
      saldo < 0 ||
      !Number.isFinite(saldoPosterior) ||
      saldoPosterior < 0 ||
      !Number.isFinite(consumoDiario) ||
      consumoDiario <= 0 ||
      !Number.isFinite(consumoBobina) ||
      consumoBobina <= 0 ||
      !Number.isFinite(demanda) ||
      demanda < 0
    ) {
      return {
        error: `Preencha corretamente os dados obrigatórios do Produto ${i + 1} (Descrição, Saldo >= 0, Saldo Posterior >= 0, Consumo Diário > 0 e Consumo de Bobina > 0).`,
      };
    }

    produtos.push({
      descricaoProduto,
      classe: classe || "N/A",
      saldo,
      saldoPosterior,
      consumoDiario,
      diasAtual: saldo / consumoDiario,
      diasPosterior: saldoPosterior / consumoDiario,
      consumoBobina,
      demanda,
    });
  }

  return {
    bobina: { descricaoBobina, quantidade },
    produtos,
  };
}

function buildEqualizationPrompt({ bobina, produtos }) {
  const linhasProdutos = produtos
    .map(
      (p, idx) =>
        `${idx + 1}) ${p.descricaoProduto} | Classe:${p.classe} | Saldo:${p.saldo} | SaldoPost:${p.saldoPosterior} | ConsDiario:${p.consumoDiario} | DiasAtual:${p.diasAtual.toFixed(2)} | DiasPost:${p.diasPosterior.toFixed(2)} | ConsBobina:${p.consumoBobina} | Demanda:${p.demanda}`
    )
    .join("\n");

  return `Bobina: ${bobina.descricaoBobina} | Q: ${bobina.quantidade} Kg\nProdutos:\n${linhasProdutos}`;
}

function buildBaseCalcContext(baseEqualizacao) {
  const linhas = baseEqualizacao.itens
    .map(
      (it) =>
        `- ${it.descricaoProduto}: ProdBase=${it.qtdProduzir} | BobinaBase=${it.bobinaAlocada.toFixed(2)} Kg | DiasFinalBase=${it.diasFinal.toFixed(1)}`
    )
    .join("\n");

  return `Cálculo Base Exato (Seção 2 - Water-filling):\n${linhas}`;
}

function solveWaterFillingEqualization({ bobina, produtos }) {
  const totalQ = bobina.quantidade;
  let active = produtos.map((_, idx) => idx);
  let targetDays = 0;

  while (active.length > 0) {
    let numer = totalQ;
    let denom = 0;
    for (const idx of active) {
      const p = produtos[idx];
      numer += p.saldo * p.consumoBobina;
      denom += p.consumoDiario * p.consumoBobina;
    }
    targetDays = denom > 0 ? numer / denom : 0;

    const nextActive = active.filter((idx) => produtos[idx].diasAtual < targetDays);
    if (nextActive.length === active.length) break;
    active = nextActive;
  }

  const activeSet = new Set(active);
  const rawItens = produtos.map((p, idx) => {
    if (!activeSet.has(idx)) {
      return {
        descricaoProduto: p.descricaoProduto,
        classe: p.classe,
        qtdProduzir: 0,
        bobinaAlocada: 0,
        diasAtual: p.diasAtual,
        diasPosterior: p.diasPosterior,
        demanda: p.demanda,
        diasFinal: p.diasAtual,
      };
    }

    const bobinaAlocada = Math.max(
      0,
      Math.round((targetDays * p.consumoDiario - p.saldo) * p.consumoBobina * 100) / 100
    );
    const qtdProduzir = Math.max(0, Math.round(bobinaAlocada / p.consumoBobina));
    const diasFinal = (p.saldo + qtdProduzir) / p.consumoDiario;
    return {
      descricaoProduto: p.descricaoProduto,
      classe: p.classe,
      qtdProduzir,
      bobinaAlocada,
      diasAtual: p.diasAtual,
      diasPosterior: p.diasPosterior,
      demanda: p.demanda,
      diasFinal,
    };
  });

  // Ajuste fino de centésimos para não ultrapassar a bobina disponível
  let totalBobinaAlocada = rawItens.reduce((acc, it) => acc + it.bobinaAlocada, 0);
  if (active.length > 0) {
    const diff = Math.round((totalQ - totalBobinaAlocada) * 100) / 100;
    if (Math.abs(diff) > 0 && Math.abs(diff) <= 0.1) {
      const lastActiveIdx = active[active.length - 1];
      const targetItem = rawItens[lastActiveIdx];
      const p = produtos[lastActiveIdx];
      targetItem.bobinaAlocada = Math.max(
        0,
        Math.round((targetItem.bobinaAlocada + diff) * 100) / 100
      );
      targetItem.qtdProduzir = Math.max(
        0,
        Math.round(targetItem.bobinaAlocada / p.consumoBobina)
      );
      targetItem.diasFinal = (p.saldo + targetItem.qtdProduzir) / p.consumoDiario;
      totalBobinaAlocada = rawItens.reduce((acc, it) => acc + it.bobinaAlocada, 0);
    }
  }

  return {
    quantidadeDisponivel: totalQ,
    totalBobinaAlocada,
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

function reconcileAiEqualization(rawText, { bobina, produtos }, hasLearnedRules) {
  try {
    const parsed = JSON.parse(stripJsonFences(rawText));
    const aiItens = Array.isArray(parsed?.itens) ? parsed.itens : null;
    if (!aiItens || aiItens.length !== produtos.length) {
      return solveWaterFillingEqualization({ bobina, produtos });
    }

    const mapped = produtos.map((prod, idx) => {
      const norm = prod.descricaoProduto.toLowerCase();
      const match =
        aiItens.find(
          (it) => String(it?.descricaoProduto || "").trim().toLowerCase() === norm
        ) || aiItens[idx];

      const rawBob = Number(match?.bobinaAlocada);
      const rawProd = Number(match?.producaoRecomendada ?? match?.producaoSugerida);

      const hasValidBob = Number.isFinite(rawBob) && rawBob >= 0;
      const hasValidProd = Number.isFinite(rawProd) && rawProd >= 0;
      if (!hasValidBob && !hasValidProd) return null;

      let qtdProduzir;
      let bobinaAlocada;

      if (hasLearnedRules && hasValidProd) {
        qtdProduzir = Math.round(rawProd);
        const calcBob = Math.round(qtdProduzir * prod.consumoBobina * 100) / 100;
        bobinaAlocada =
          hasValidBob && Math.abs(rawBob - calcBob) <= 0.5
            ? Math.round(rawBob * 100) / 100
            : calcBob;
      } else {
        bobinaAlocada = hasValidBob
          ? Math.round(rawBob * 100) / 100
          : Math.round(Math.round(rawProd) * prod.consumoBobina * 100) / 100;
        const expectedProd = Math.round(bobinaAlocada / prod.consumoBobina);
        qtdProduzir =
          hasValidProd &&
            Math.abs(rawProd - expectedProd) <= Math.max(5, expectedProd * 0.01)
            ? Math.round(rawProd)
            : expectedProd;
      }

      const diasFinal = (prod.saldo + qtdProduzir) / prod.consumoDiario;

      return {
        descricaoProduto: prod.descricaoProduto,
        classe: prod.classe,
        qtdProduzir,
        bobinaAlocada,
        diasAtual: prod.diasAtual,
        diasPosterior: prod.diasPosterior,
        demanda: prod.demanda,
        diasFinal,
      };
    });

    if (mapped.some((it) => it === null)) {
      return solveWaterFillingEqualization({ bobina, produtos });
    }

    const totalBobinaAlocada = mapped.reduce((acc, it) => acc + it.bobinaAlocada, 0);

    // Trava matemática estrita aplicada apenas quando NÃO há regras aprendidas
    if (!hasLearnedRules) {
      if (totalBobinaAlocada > bobina.quantidade + 0.05) {
        return solveWaterFillingEqualization({ bobina, produtos });
      }

      const allocatedDays = mapped
        .filter((it) => it.bobinaAlocada > 0)
        .map((it) => it.diasFinal);
      const maxAlloc = allocatedDays.length > 0 ? Math.max(...allocatedDays) : 0;
      const minAlloc = allocatedDays.length > 0 ? Math.min(...allocatedDays) : 0;
      const anyUnallocatedBelowMax = mapped.some(
        (it) => it.bobinaAlocada === 0 && it.diasFinal + 0.25 < maxAlloc
      );
      if (
        maxAlloc - minAlloc > 0.35 ||
        anyUnallocatedBelowMax ||
        Math.abs(totalBobinaAlocada - bobina.quantidade) > 1
      ) {
        return solveWaterFillingEqualization({ bobina, produtos });
      }
    }

    return {
      quantidadeDisponivel: bobina.quantidade,
      totalBobinaAlocada,
      itens: mapped,
    };
  } catch {
    return solveWaterFillingEqualization({ bobina, produtos });
  }
}

function formatEqualizationText(equalizacao) {
  return equalizacao.itens
    .map((item) => {
      const diasAtualFmt = item.diasAtual.toLocaleString("pt-BR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });
      const diasPostFmt = item.diasPosterior.toLocaleString("pt-BR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });
      const demandaFmt = Math.round(item.demanda).toLocaleString("pt-BR");
      const prodFmt = Math.round(item.qtdProduzir).toLocaleString("pt-BR");
      const bobFmt = item.bobinaAlocada.toLocaleString("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const diasFmt = item.diasFinal.toLocaleString("pt-BR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });
      return [
        `${item.descricaoProduto}:`,
        `Classe: ${item.classe}`,
        `Dias Atual: ${diasAtualFmt}`,
        `Dias Posterior: ${diasPostFmt}`,
        `Demanda: ${demandaFmt}`,
        `Produção sugerida: ${prodFmt}`,
        `Bobina alocada: ${bobFmt} Kg`,
        `Dias final: ${diasFmt}`,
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

    const res = await fetch(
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

    const data = await res.json().catch(() => ({}));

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
    const brainContent = await readBrainContent();
    return NextResponse.json({
      brainContent,
      rulesCount: countLearnedRules(brainContent),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Falha ao ler o arquivo Brain." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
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

    const latestBrainContent = await readBrainContent();
    const { updated, ruleNumber } = buildUpdatedBrainContent(latestBrainContent, {
      userFeedback,
      interpretacao,
      regraAprendida,
      regrasSubstituir,
    });

    await writeBrainContent(updated);

    return NextResponse.json({
      success: true,
      interpretacao,
      regraAprendida,
      regrasSubstituir,
      ruleNumber,
      rulesCount: countLearnedRules(updated),
      brainContent: updated,
    });
  }

  const validated = validateAndNormalizePayload(body);
  if (validated.error) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const prompt = buildEqualizationPrompt(validated);
  const rulesCount = countLearnedRules(brainContent);
  const baseEqualizacao = solveWaterFillingEqualization(validated);
  let equalizacao;

  if (rulesCount === 0) {
    equalizacao = baseEqualizacao;
  } else {
    const aiPrompt = `${prompt}\n\n${buildBaseCalcContext(baseEqualizacao)}`;

    const result = await callGemini({
      apiKey,
      modelos: MODELOS_EQUALIZACAO,
      systemInstruction: `${stripBrainForModel(brainContent)}\n${EQUALIZATION_JSON_CONTRACT}`,
      userPrompt: aiPrompt,
      temperature: 0.1,
      jsonOutput: true,
      maxOutputTokens: 2048,
      thinkingBudget: 512,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    equalizacao = reconcileAiEqualization(
      result.text,
      validated,
      true
    );
  }

  const text = formatEqualizationText(equalizacao);

  return NextResponse.json({
    text,
    equalizacao,
    promptUsed: prompt,
    rulesCount,
  });
}