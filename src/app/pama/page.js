"use client";

import { useState } from "react";
import Pama from "./components/Pama";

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
            const res = await fetch("/api/pama", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data?.error || "Erro ao consultar a API do Gemini.");
            }

            textoFinal = data?.text || "Sem resposta retornada.";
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