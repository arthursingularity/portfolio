import { NextResponse } from "next/server";

const MODELOS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
];

const DEFAULT_SYSTEM_INSTRUCTION = `Você é um analista de produção industrial especializado em equalização de estoque e bobinas.

REGRAS OBRIGATÓRIAS:
- Faça os cálculos internamente para equalizar os dias finais em estoque dos produtos usando o saldo de bobina disponível.
- NÃO escreva saudações, introduções, explicações, fórmulas, tabelas Markdown, observações ou conclusões.
- NÃO use negrito (**), títulos (#) ou emojis.
- Retorne EXCLUSIVAMENTE o bloco abaixo repetido para cada produto, sem texto adicional antes ou depois:

[Nome do Produto]:
Produção recomendada: [valor inteiro com separador de milhar]
Bobina alocada: [valor com 2 casas decimais] Kg
Dias final: [valor com 1 casa decimal]`;

const DEFAULT_PROMPT = `Equalize a bobina do grupo abaixo:

GRUPO 001

Produto 1:
Saldo: 1.000
Dias em estoque: 10
Consumo diário: 100
Classe: C
Consumo de bobina: 0.0435

Produto 2:
Saldo: 500
Dias em estoque: 5
Consumo diário: 100
Classe: C
Consumo de bobina: 0.0435

Saldo de bobina: 100 kg`;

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

  const systemInstruction =
    typeof body?.systemInstruction === "string" && body.systemInstruction.trim()
      ? body.systemInstruction
      : DEFAULT_SYSTEM_INSTRUCTION;
  const prompt =
    typeof body?.prompt === "string" && body.prompt.trim()
      ? body.prompt
      : DEFAULT_PROMPT;

  let ultimoErro = "Erro ao consultar a API do Gemini.";
  let ultimoStatus = 502;

  for (const modelo of MODELOS) {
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
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
          },
        }),
      }
    );

    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      const textoFinal =
        data?.candidates?.[0]?.content?.parts
          ?.map((part) => part.text)
          .join("\n") || "Sem resposta retornada.";
      return NextResponse.json({ text: textoFinal });
    }

    ultimoErro = data?.error?.message || ultimoErro;
    ultimoStatus = res.status || 502;

    if (res.status !== 503 && res.status !== 429) {
      break;
    }
  }

  return NextResponse.json({ error: ultimoErro }, { status: ultimoStatus });
}
