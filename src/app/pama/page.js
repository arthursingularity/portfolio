"use client";

import { useState } from "react";
import Pama from "./components/Pama";

const MODELOS = [
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash",
];

const GEMINI_API_KEY = "AIzaSyDgYKeoaA0oKFpVgimpZexLR8kWxh3kahU";

const SYSTEM_INSTRUCTION = `Você é um analista de produção industrial especializado em equalização de estoque e bobinas.

REGRAS OBRIGATÓRIAS:
- Faça os cálculos internamente para equalizar os dias finais em estoque dos produtos usando o saldo de bobina disponível.
- NÃO escreva saudações, introduções, explicações, fórmulas, tabelas Markdown, observações ou conclusões.
- NÃO use negrito (**), títulos (#) ou emojis.
- Retorne EXCLUSIVAMENTE o bloco abaixo repetido para cada produto, sem texto adicional antes ou depois:

[Nome do Produto]:
Produção recomendada: [valor inteiro com separador de milhar]
Bobina alocada: [valor com 2 casas decimais] Kg
Dias final: [valor com 1 casa decimal]`;

const PROMPT = `Equalize a bobina do grupo abaixo:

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

export default function Page() {
    const [loading, setLoading] = useState(false);
    const [resposta, setResposta] = useState("");
    const [erro, setErro] = useState("");
    const [opStatus, setOpStatus] = useState("idle"); // "idle" | "loading" | "success"

    const handleConsultarPama = async () => {
        if (loading) return;

        setLoading(true);
        setErro("");
        setResposta("");

        const inicio = Date.now();
        let textoFinal = "";
        let erroFinal = "";

        try {
            let ultimoErro = "Erro ao consultar a API do Gemini.";
            let sucesso = false;

            for (const modelo of MODELOS) {
                const res = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${GEMINI_API_KEY}`,
                    {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            systemInstruction: {
                                parts: [{ text: SYSTEM_INSTRUCTION }],
                            },
                            contents: [{ parts: [{ text: PROMPT }] }],
                            generationConfig: {
                                temperature: 0.1,
                            },
                        }),
                    }
                );

                const data = await res.json();

                if (res.ok) {
                    textoFinal =
                        data?.candidates?.[0]?.content?.parts
                            ?.map((part) => part.text)
                            .join("\n") || "Sem resposta retornada.";
                    sucesso = true;
                    break;
                }

                ultimoErro = data?.error?.message || ultimoErro;

                if (res.status !== 503 && res.status !== 429) {
                    break;
                }
            }

            if (!sucesso) {
                throw new Error(ultimoErro);
            }
        } catch (err) {
            erroFinal = err.message || "Falha na requisição.";
        } finally {
            const tempoRestante = 2500 - (Date.now() - inicio);
            if (tempoRestante > 0) {
                await new Promise((resolve) => setTimeout(resolve, tempoRestante));
            }

            if (erroFinal) setErro(erroFinal);
            if (textoFinal) setResposta(textoFinal);
            setLoading(false);
        }
    };

    const handleGerarOPs = async () => {
        if (opStatus !== "idle") return;

        setOpStatus("loading");
        await new Promise((resolve) => setTimeout(resolve, 2500));

        setOpStatus("success");
        await new Promise((resolve) => setTimeout(resolve, 1500));

        setResposta("");
        setOpStatus("idle");
    };

    return (
        <div className="p-5 flex space-x-3">
            <Pama size={65} isTyping={loading} onClick={handleConsultarPama} />

            {erro && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-400">
                    {erro}
                </div>
            )}

            {resposta && (
                <div className="w-[240px] whitespace-pre-wrap rounded-2xl border border-white/10 bg-white/5 p-3 text-sm leading-relaxed text-zinc-200">
                    <span>
                        {resposta}
                    </span>
                    <button
                        type="button"
                        onClick={handleGerarOPs}
                        disabled={opStatus !== "idle"}
                        className={`mt-2.5 flex w-full items-center justify-center gap-2 rounded-md px-2 h-[33px] font-medium transition-colors duration-300 ${opStatus === "success"
                                ? "bg-emerald-500 text-black"
                                : "bg-[#FF6600] text-black buttonHover"
                            } ${opStatus !== "idle" ? "cursor-default" : "cursor-pointer"}`}
                    >
                        {opStatus === "loading" && (
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/30 border-t-black" />
                        )}
                        {opStatus === "success" && "OPs geradas!"}
                        {opStatus === "idle" && "Confirmar e Gerar OPs"}
                    </button>
                </div>
            )}
        </div>
    );
}