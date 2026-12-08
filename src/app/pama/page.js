"use client";

import { useEffect, useState } from "react";
import Pama from "./components/Pama";

const criarProdutoVazio = (id) => ({
    id: id || crypto.randomUUID(),
    descricaoProduto: "",
    classe: "",
    saldo: "",
    saldoPosterior: "",
    consumoDiario: "",
    consumoBobina: "",
    demanda: "",
});

const parseNumeroBR = (valor) => {
    if (valor === "" || valor === null || valor === undefined) return NaN;
    const limpo = String(valor).trim().replace(/\./g, "").replace(",", ".");
    if (limpo === "" || limpo === "-") return NaN;
    return Number(limpo);
};

const formatarNumeroMilhar = (valor, valorAnterior = "", permitirDecimal = true) => {
    let str = String(valor ?? "");
    if (!str) return "";

    const pontosAntes = (String(valorAnterior).match(/\./g) || []).length;
    const pontosAgora = (str.match(/\./g) || []).length;

    if (permitirDecimal && pontosAgora > pontosAntes && !str.includes(",")) {
        const ultimoPonto = str.lastIndexOf(".");
        str = `${str.slice(0, ultimoPonto)},${str.slice(ultimoPonto + 1)}`;
    }

    str = str.replace(/\./g, "").replace(/[^\d,]/g, "");

    const partes = str.split(",");
    let parteInteira = partes[0].replace(/^0+(?=\d)/, "");
    const parteDecimal =
        permitirDecimal && partes.length > 1 ? partes.slice(1).join("") : null;

    parteInteira = parteInteira.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

    if (parteDecimal !== null) {
        return `${parteInteira || "0"},${parteDecimal}`;
    }
    return parteInteira;
};

const calcularDiasAtual = (saldo, consumoDiario) => {
    if (saldo === "" || consumoDiario === "") return "—";
    const s = parseNumeroBR(saldo);
    const c = parseNumeroBR(consumoDiario);
    if (!Number.isFinite(s) || !Number.isFinite(c) || s < 0 || c <= 0) return "—";
    return (s / c).toLocaleString("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
};

export default function Page() {
    const [bobina, setBobina] = useState({
        descricaoBobina: "",
        quantidade: "",
    });

    const [produtos, setProdutos] = useState(() => [
        criarProdutoVazio("prod-1"),
        criarProdutoVazio("prod-2"),
    ]);

    const [loading, setLoading] = useState(false);
    const [resposta, setResposta] = useState("");
    const [revealedChars, setRevealedChars] = useState(0);
    const [resultado, setResultado] = useState(null);
    const [promptUsed, setPromptUsed] = useState("");
    const [erro, setErro] = useState("");

    const [confirmStatus, setConfirmStatus] = useState("idle"); // "idle" | "loading" | "success"
    const [showErrorInput, setShowErrorInput] = useState(false);
    const [errorReason, setErrorReason] = useState("");
    const [trainingLoading, setTrainingLoading] = useState(false);
    const [trainingResult, setTrainingResult] = useState(null);

    const [rulesCount, setRulesCount] = useState(0);
    const [brainPreview, setBrainPreview] = useState("");
    const [showBrain, setShowBrain] = useState(false);
    const [brainDraft, setBrainDraft] = useState("");
    const [showBrainPassword, setShowBrainPassword] = useState(false);
    const [brainPassword, setBrainPassword] = useState("");
    const [brainSaving, setBrainSaving] = useState(false);
    const [brainFeedback, setBrainFeedback] = useState({ type: "", text: "" });

    useEffect(() => {
        let active = true;
        fetch("/api/pama")
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!active || !data) return;
                if (typeof data.rulesCount === "number") setRulesCount(data.rulesCount);
                if (typeof data.brainContent === "string") {
                    setBrainPreview(data.brainContent);
                    setBrainDraft(data.brainContent);
                }
            })
            .catch(() => { });
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        if (!showBrain) return;
        const handleKeyDown = (e) => {
            if (e.key === "Escape" && !brainSaving) {
                setShowBrain(false);
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [showBrain, brainSaving]);

    useEffect(() => {
        if (!resposta) {
            setRevealedChars(0);
            return;
        }

        setRevealedChars(0);
        const total = resposta.length;
        const step = Math.max(2, Math.ceil(total / 55));

        const interval = setInterval(() => {
            setRevealedChars((prev) => {
                if (prev + step >= total) {
                    clearInterval(interval);
                    return total;
                }
                return prev + step;
            });
        }, 16);

        return () => clearInterval(interval);
    }, [resposta]);

    const handleBobinaChange = (campo, valor) => {
        if (campo === "descricaoBobina") {
            setBobina((prev) => ({
                ...prev,
                descricaoBobina: valor.toUpperCase().slice(0, 70),
            }));
            return;
        }

        if (campo === "quantidade") {
            setBobina((prev) => ({
                ...prev,
                quantidade: formatarNumeroMilhar(valor, prev.quantidade, true),
            }));
            return;
        }

        setBobina((prev) => ({ ...prev, [campo]: valor }));
    };

    const handleProdutoChange = (id, campo, valor) => {
        setProdutos((prev) =>
            prev.map((prod) => {
                if (prod.id !== id) return prod;

                if (campo === "descricaoProduto") {
                    return { ...prod, descricaoProduto: valor.toUpperCase().slice(0, 70) };
                }

                if (campo === "classe") {
                    return { ...prod, classe: valor.toUpperCase().slice(0, 2) };
                }

                if (
                    campo === "saldo" ||
                    campo === "saldoPosterior" ||
                    campo === "consumoDiario" ||
                    campo === "consumoBobina" ||
                    campo === "demanda"
                ) {
                    const formatado = formatarNumeroMilhar(valor, prod[campo], true);
                    if (
                        campo === "saldo" ||
                        campo === "saldoPosterior" ||
                        campo === "demanda"
                    ) {
                        const [intPart] = formatado.split(",");
                        if (intPart && intPart.replace(/\./g, "").length > 7) {
                            return prod;
                        }
                    }
                    return { ...prod, [campo]: formatado };
                }

                return { ...prod, [campo]: valor };
            })
        );
    };

    const handleAdicionarProduto = () => {
        setProdutos((prev) => [...prev, criarProdutoVazio()]);
    };

    const handleRemoverProduto = (id) => {
        if (produtos.length <= 2) return;
        setProdutos((prev) => prev.filter((prod) => prod.id !== id));
    };

    const handleEqualizar = async (e) => {
        e?.preventDefault();
        if (loading || trainingLoading) return;

        const bobinaDesc = bobina.descricaoBobina.trim().toUpperCase();
        const bobinaQtd = parseNumeroBR(bobina.quantidade);
        if (!bobinaDesc || !Number.isFinite(bobinaQtd) || bobinaQtd <= 0) {
            setErro("Informe a descrição e uma quantidade válida para a bobina.");
            return;
        }

        if (produtos.length < 2) {
            setErro("É necessário informar no mínimo 2 produtos no grupo.");
            return;
        }

        for (let i = 0; i < produtos.length; i++) {
            const p = produtos[i];
            const saldoNum = parseNumeroBR(p.saldo);
            const saldoPosteriorNum =
                p.saldoPosterior === "" ? 0 : parseNumeroBR(p.saldoPosterior);
            const consumoDiarioNum = parseNumeroBR(p.consumoDiario);
            const consumoBobinaNum = parseNumeroBR(p.consumoBobina);
            if (
                !p.descricaoProduto.trim() ||
                p.saldo === "" ||
                !Number.isFinite(saldoNum) ||
                saldoNum < 0 ||
                !Number.isFinite(saldoPosteriorNum) ||
                saldoPosteriorNum < 0 ||
                !Number.isFinite(consumoDiarioNum) ||
                consumoDiarioNum <= 0 ||
                !Number.isFinite(consumoBobinaNum) ||
                consumoBobinaNum <= 0
            ) {
                setErro(
                    `Preencha corretamente os dados obrigatórios do Produto ${i + 1} (Descrição, Saldo >= 0, Saldo Posterior >= 0, Consumo Diário e Consumo de Bobina maiores que zero).`
                );
                return;
            }
        }

        setLoading(true);
        setErro("");
        setResposta("");
        setResultado(null);
        setConfirmStatus("idle");
        setShowErrorInput(false);
        setErrorReason("");
        setTrainingResult(null);

        const inicio = Date.now();
        let textoFinal = "";
        let resultadoFinal = null;
        let promptFinal = "";
        let erroFinal = "";

        try {
            const payload = {
                bobina: {
                    descricaoBobina: bobinaDesc,
                    quantidade: bobinaQtd,
                },
                produtos: produtos.map((p) => ({
                    descricaoProduto: p.descricaoProduto.trim().toUpperCase(),
                    classe: p.classe.trim().toUpperCase(),
                    saldo: parseNumeroBR(p.saldo),
                    saldoPosterior:
                        p.saldoPosterior === "" ? 0 : parseNumeroBR(p.saldoPosterior),
                    consumoDiario: parseNumeroBR(p.consumoDiario),
                    consumoBobina: parseNumeroBR(p.consumoBobina),
                    demanda: p.demanda === "" ? 0 : parseNumeroBR(p.demanda),
                })),
            };

            const res = await fetch("/api/pama", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data?.error || "Erro ao consultar a API do Gemini.");
            }

            textoFinal = data?.text || "Sem resposta retornada.";
            resultadoFinal = data?.equalizacao || null;
            promptFinal = data?.promptUsed || "";
            if (typeof data?.rulesCount === "number") {
                setRulesCount(data.rulesCount);
            }
        } catch (err) {
            erroFinal = err.message || "Falha na requisição.";
        } finally {
            const tempoRestante = 2500 - (Date.now() - inicio);
            if (tempoRestante > 0) {
                await new Promise((resolve) => setTimeout(resolve, tempoRestante));
            }

            if (erroFinal) setErro(erroFinal);
            if (textoFinal) {
                setResposta(textoFinal);
                setPromptUsed(promptFinal);
            }
            if (resultadoFinal) setResultado(resultadoFinal);
            setLoading(false);
        }
    };

    const handleAcertou = async () => {
        if (confirmStatus !== "idle" || trainingLoading) return;

        setShowErrorInput(false);
        setConfirmStatus("loading");
        await new Promise((resolve) => setTimeout(resolve, 900));

        setConfirmStatus("success");
        await new Promise((resolve) => setTimeout(resolve, 1300));

        setResposta("");
        setResultado(null);
        setPromptUsed("");
        setConfirmStatus("idle");
    };

    const handleEnviarErro = async (e) => {
        e?.preventDefault();
        const reason = errorReason.trim();
        if (!reason || trainingLoading) return;

        setTrainingLoading(true);
        setErro("");

        try {
            const res = await fetch("/api/pama", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    mode: "train",
                    promptUsed,
                    aiResponse: resposta,
                    userFeedback: reason,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data?.error || "Falha ao registrar treinamento no Brain.");
            }

            setTrainingResult({
                ruleNumber: data.ruleNumber,
                interpretacao: data.interpretacao,
                regraAprendida: data.regraAprendida,
            });
            if (typeof data.rulesCount === "number") setRulesCount(data.rulesCount);
            if (typeof data.brainContent === "string") {
                setBrainPreview(data.brainContent);
                setBrainDraft(data.brainContent);
            }

            setBrainDraft(data.brainContent);
            setShowErrorInput(false);
            setErrorReason("");
        } catch (err) {
            setErro(err.message || "Erro ao enviar motivo para o Brain.");
        } finally {
            setTrainingLoading(false);
        }
    };

    const handleToggleBrain = async () => {
        const next = !showBrain;
        setShowBrain(next);
        setShowBrainPassword(false);
        setBrainPassword("");
        setBrainFeedback({ type: "", text: "" });

        if (next) {
            try {
                const res = await fetch("/api/pama");
                if (res.ok) {
                    const data = await res.json();
                    if (typeof data.brainContent === "string") {
                        setBrainPreview(data.brainContent);
                        setBrainDraft(data.brainContent);
                    }
                    if (typeof data.rulesCount === "number") setRulesCount(data.rulesCount);
                }
            } catch {
                // ignore read error
            }
        }
    };

    const handleSalvarBrain = async (e) => {
        e?.preventDefault();
        if (brainSaving) return;

        if (brainPassword !== "159357") {
            setBrainFeedback({ type: "error", text: "Senha incorreta." });
            return;
        }

        setBrainSaving(true);
        setBrainFeedback({ type: "", text: "" });

        try {
            const res = await fetch("/api/pama", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    mode: "updateBrain",
                    brainContent: brainDraft,
                    password: brainPassword,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data?.error || "Falha ao atualizar Brain.txt.");
            }

            setBrainPreview(data.brainContent);
            setBrainDraft(data.brainContent);
            if (typeof data.rulesCount === "number") setRulesCount(data.rulesCount);

            setShowBrainPassword(false);
            setBrainPassword("");
            setBrainFeedback({
                type: "success",
                text: "Brain.txt atualizado com sucesso.",
            });
        } catch (err) {
            setBrainFeedback({
                type: "error",
                text: err.message || "Erro ao salvar Brain.txt.",
            });
        } finally {
            setBrainSaving(false);
        }
    };

    const inputClass =
        "w-full h-8 rounded-md border border-[#1f1f1f] bg-[#111111] px-2 text-[12px] text-[#fafafa] placeholder:text-[#71717a] focus:border-[#2f2f2f] focus:outline-none ";
    const labelClass = "mb-1 block text-[11px] font-medium text-[#a1a1aa] truncate";

    return (
        <div className="min-h-screen bg-black text-[#fafafa] px-5 py-4">
            <div className="mx-auto max-w-[840px] flex flex-col gap-4">
                <header className="flex items-center justify-between border-b border-[#1f1f1f] pb-2.5">
                    <div className="flex items-center gap-3">
                        <span className="text-[14px] font-semibold tracking-tight text-[#fafafa]">
                            P.A.M.A
                        </span>
                        <span className="text-[13px] text-neutral-300">
                            Treinamento de Equalização de Bobinas
                        </span>
                    </div>

                    <button
                        type="button"
                        onClick={handleToggleBrain}
                        className="h-7 px-2.5 rounded-md border border-[#1f1f1f] bg-[#0a0a0a] hover:bg-[#111111] text-[12px] font-mono text-[#a1a1aa] hover:text-[#fafafa]  cursor-pointer flex items-center gap-2"
                    >
                        <span>Brain.txt</span>
                        <span className="text-[11px] text-[#71717a] tabular-nums">
                            {rulesCount} {rulesCount === 1 ? "regra" : "regras"}
                        </span>
                    </button>
                </header>

                {showBrain && (
                    <div
                        onMouseDown={(e) => {
                            if (e.target === e.currentTarget && !brainSaving) {
                                setShowBrain(false);
                            }
                        }}
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4 sm:p-6"
                    >
                        <section
                            role="dialog"
                            aria-modal="true"
                            aria-label="Editor do arquivo Brain.txt"
                            className="w-full max-w-[860px] h-[85vh] rounded-2xl border border-[#1f1f1f] bg-[#0a0a0a] p-4 flex flex-col gap-3 shadow-2xl"
                        >
                            <div className="flex items-center justify-between border-b border-[#1f1f1f] pb-2.5">
                                <div className="flex items-center gap-2.5">
                                    <span className="text-[13px] font-semibold text-[#fafafa] font-mono">
                                        src/app/pama/Brain.txt
                                    </span>
                                    <span className="rounded-md border border-[#1f1f1f] bg-[#111111] px-2 py-0.5 text-[11px] text-neutral-400 font-mono">
                                        Edição manual do arquivo-fonte
                                    </span>
                                </div>

                                <button
                                    type="button"
                                    disabled={brainSaving}
                                    onClick={() => setShowBrain(false)}
                                    className="h-7 px-2.5 rounded-md border border-[#1f1f1f] bg-transparent hover:bg-[#111111] text-[11px] font-mono text-[#a1a1aa] hover:text-[#fafafa] cursor-pointer disabled:opacity-40"
                                >
                                    Fechar (ESC)
                                </button>
                            </div>

                            <textarea
                                value={brainDraft}
                                onChange={(e) => {
                                    setBrainDraft(e.target.value);
                                    if (brainFeedback.text) setBrainFeedback({ type: "", text: "" });
                                }}
                                placeholder="Carregando Brain.txt..."
                                disabled={brainSaving}
                                className="flex-1 min-h-0 w-full rounded-xl border border-[#1a1a1a] bg-black p-3.5 text-[13px] leading-relaxed text-[#fafafa] font-mono focus:border-[#2f2f2f] focus:outline-none resize-none"
                            />

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="min-h-[18px]">
                                    {brainFeedback.text && (
                                        <span
                                            className={`text-[11px] font-mono ${
                                                brainFeedback.type === "error"
                                                    ? "text-red-400"
                                                    : "text-emerald-400"
                                            }`}
                                        >
                                            {brainFeedback.text}
                                        </span>
                                    )}
                                </div>

                                {!showBrainPassword ? (
                                    <div className="flex items-center gap-2 ml-auto">
                                        {brainDraft !== brainPreview && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setBrainDraft(brainPreview);
                                                    setBrainFeedback({ type: "", text: "" });
                                                }}
                                                className="h-8 px-3 rounded-md border border-[#1f1f1f] bg-transparent hover:bg-[#111111] text-[12px] text-[#a1a1aa] hover:text-[#fafafa] cursor-pointer"
                                            >
                                                Descartar
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            disabled={brainDraft === brainPreview || !brainDraft.trim()}
                                            onClick={() => {
                                                setShowBrainPassword(true);
                                                setBrainFeedback({ type: "", text: "" });
                                            }}
                                            className="h-8 px-3.5 rounded-md bg-[#FF6600] buttonHover text-[12px] font-semibold text-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                        >
                                            Confirmar alteração
                                        </button>
                                    </div>
                                ) : (
                                    <form
                                        onSubmit={handleSalvarBrain}
                                        className="flex flex-wrap items-center justify-end gap-2 ml-auto"
                                    >
                                        <input
                                            type="password"
                                            autoFocus
                                            value={brainPassword}
                                            onChange={(e) => setBrainPassword(e.target.value)}
                                            placeholder="Digite a senha para salvar"
                                            disabled={brainSaving}
                                            className="h-8 w-56 rounded-md border border-[#1f1f1f] bg-[#111111] px-2.5 text-[12px] font-mono text-[#fafafa] placeholder:text-[#71717a] focus:border-[#2f2f2f] focus:outline-none"
                                        />

                                        <button
                                            type="submit"
                                            disabled={!brainPassword || brainSaving}
                                            className="h-8 px-3.5 rounded-md bg-[#FF6600] text-black buttonHover text-[12px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                        >
                                            {brainSaving ? "Salvando..." : "Salvar Brain.txt"}
                                        </button>

                                        <button
                                            type="button"
                                            disabled={brainSaving}
                                            onClick={() => {
                                                setShowBrainPassword(false);
                                                setBrainPassword("");
                                                setBrainFeedback({ type: "", text: "" });
                                            }}
                                            className="h-8 px-3 rounded-md border border-[#1f1f1f] bg-transparent hover:bg-[#111111] text-[12px] text-[#a1a1aa] hover:text-[#fafafa] cursor-pointer"
                                        >
                                            Cancelar
                                        </button>
                                    </form>
                                )}
                            </div>
                        </section>
                    </div>
                )}

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]">
                    <form onSubmit={handleEqualizar} className="space-y-3">
                        <section className="rounded-xl border border-[#1f1f1f] bg-[#0a0a0a] p-3 shadow-[0_0_0_1px_rgba(255,255,255,0.04)]">
                            <div className="mb-2 flex items-center justify-between">
                                <h2 className="text-[12px] font-semibold tracking-tight text-[#fafafa]">
                                    Bobina Principal
                                </h2>
                                <span className="text-[11px] font-mono text-[#71717a]">
                                    Obrigatório
                                </span>
                            </div>

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_160px]">
                                <div>
                                    <label className={labelClass}>Descrição da Bobina *</label>
                                    <input
                                        type="text"
                                        maxLength={70}
                                        value={bobina.descricaoBobina}
                                        onChange={(e) =>
                                            handleBobinaChange("descricaoBobina", e.target.value)
                                        }
                                        placeholder="Ex: BOBINA 1.50 X 35MM AÇO INOX 430"
                                        className={`${inputClass} uppercase placeholder:normal-case`}
                                        required
                                    />
                                </div>

                                <div>
                                    <label className={labelClass}>Quantidade (Kg) *</label>
                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        value={bobina.quantidade}
                                        onChange={(e) => handleBobinaChange("quantidade", e.target.value)}
                                        placeholder="2.503"
                                        className={`${inputClass} font-mono`}
                                        required
                                    />
                                </div>
                            </div>
                        </section>

                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                                <h2 className="text-[12px] font-semibold tracking-tight text-[#fafafa]">
                                    Produtos do Grupo ({produtos.length})
                                </h2>
                                <button
                                    type="button"
                                    onClick={handleAdicionarProduto}
                                    className="h-7 px-2.5 rounded-md border border-[#1f1f1f] bg-[#0a0a0a] hover:bg-[#111111] text-[11px] font-medium text-[#fafafa]  cursor-pointer"
                                >
                                    + Adicionar Produto
                                </button>
                            </div>

                            {produtos.map((prod, index) => (
                                <section
                                    key={prod.id}
                                    className="rounded-xl border border-[#1f1f1f] bg-[#0a0a0a] p-3 shadow-[0_0_0_1px_rgba(255,255,255,0.04)]"
                                >
                                    <div className="mb-2 flex items-center justify-between">
                                        <span className="text-[11px] font-mono font-medium text-[#a1a1aa]">
                                            Produto {index + 1}
                                        </span>

                                        {produtos.length > 2 && (
                                            <button
                                                type="button"
                                                onClick={() => handleRemoverProduto(prod.id)}
                                                className="text-[11px] text-red-400 hover:text-red-300 transition-colors duration-150 cursor-pointer"
                                            >
                                                Remover
                                            </button>
                                        )}
                                    </div>

                                    <div className="space-y-2">
                                        <div className="grid grid-cols-[1fr_68px] gap-2">
                                            <div>
                                                <label className={labelClass}>Descrição do Produto *</label>
                                                <input
                                                    type="text"
                                                    maxLength={70}
                                                    value={prod.descricaoProduto}
                                                    onChange={(e) =>
                                                        handleProdutoChange(
                                                            prod.id,
                                                            "descricaoProduto",
                                                            e.target.value
                                                        )
                                                    }
                                                    placeholder="Ex: CAIXA 803"
                                                    className={`${inputClass} uppercase placeholder:normal-case`}
                                                    required
                                                />
                                            </div>

                                            <div>
                                                <label className={labelClass}>Classe</label>
                                                <input
                                                    type="text"
                                                    maxLength={2}
                                                    value={prod.classe}
                                                    onChange={(e) =>
                                                        handleProdutoChange(prod.id, "classe", e.target.value)
                                                    }
                                                    placeholder="A1"
                                                    className={`${inputClass} text-center font-mono uppercase placeholder:normal-case`}
                                                />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                            <div>
                                                <label className={labelClass}>Saldo *</label>
                                                <input
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={prod.saldo}
                                                    onChange={(e) =>
                                                        handleProdutoChange(prod.id, "saldo", e.target.value)
                                                    }
                                                    placeholder="13.456"
                                                    className={`${inputClass} font-mono`}
                                                    required
                                                />
                                            </div>

                                            <div>
                                                <label className={labelClass}>Saldo Posterior</label>
                                                <input
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={prod.saldoPosterior}
                                                    onChange={(e) =>
                                                        handleProdutoChange(
                                                            prod.id,
                                                            "saldoPosterior",
                                                            e.target.value
                                                        )
                                                    }
                                                    placeholder="0"
                                                    className={`${inputClass} font-mono`}
                                                />
                                            </div>

                                            <div>
                                                <label className={labelClass}>Cons. Diário *</label>
                                                <input
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={prod.consumoDiario}
                                                    onChange={(e) =>
                                                        handleProdutoChange(
                                                            prod.id,
                                                            "consumoDiario",
                                                            e.target.value
                                                        )
                                                    }
                                                    placeholder="4.000"
                                                    className={`${inputClass} font-mono`}
                                                    required
                                                />
                                            </div>

                                            <div>
                                                <label className={labelClass}>Cons. Bobina *</label>
                                                <input
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={prod.consumoBobina}
                                                    onChange={(e) =>
                                                        handleProdutoChange(
                                                            prod.id,
                                                            "consumoBobina",
                                                            e.target.value
                                                        )
                                                    }
                                                    placeholder="0,0452"
                                                    className={`${inputClass} font-mono`}
                                                    required
                                                />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-3 gap-2">
                                            <div>
                                                <label className={labelClass}>Dias Atual</label>
                                                <input
                                                    type="text"
                                                    readOnly
                                                    value={calcularDiasAtual(prod.saldo, prod.consumoDiario)}
                                                    className="w-full h-8 cursor-not-allowed rounded-md border border-[#161616] bg-[#0a0a0a] px-2 text-center text-[12px] font-mono text-[#71717a] focus:outline-none"
                                                />
                                            </div>

                                            <div>
                                                <label className={labelClass}>Dias Posterior</label>
                                                <input
                                                    type="text"
                                                    readOnly
                                                    value={calcularDiasAtual(
                                                        prod.saldoPosterior,
                                                        prod.consumoDiario
                                                    )}
                                                    className="w-full h-8 cursor-not-allowed rounded-md border border-[#161616] bg-[#0a0a0a] px-2 text-center text-[12px] font-mono text-[#71717a] focus:outline-none"
                                                />
                                            </div>

                                            <div>
                                                <label className={labelClass}>Demanda</label>
                                                <input
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={prod.demanda}
                                                    onChange={(e) =>
                                                        handleProdutoChange(prod.id, "demanda", e.target.value)
                                                    }
                                                    placeholder="130.301"
                                                    className={`${inputClass} font-mono`}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </section>
                            ))}
                        </div>

                        <button
                            type="submit"
                            disabled={loading || trainingLoading}
                            className="flex h-9 w-full cursor-pointer items-center justify-center rounded-lg bg-[#FF6600] buttonHover px-4 text-[12px] font-semibold text-black  disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {loading ? "Equalizando..." : "Equalizar"}
                        </button>
                    </form>

                    <div className="flex flex-col items-start gap-3">
                        <div className="flex items-start gap-3 w-full">
                            <Pama size={65} isTyping={loading || trainingLoading} />

                            <div className="flex-1 min-w-0 flex flex-col gap-3">
                                {erro && (
                                    <div className="rounded-xl border border-red-500/30 bg-[#0a0a0a] p-3 text-[12px] text-red-400">
                                        {erro}
                                    </div>
                                )}

                                {resposta && (() => {
                                    const isRevealing = revealedChars < resposta.length;
                                    let charBudget = revealedChars;

                                    const takeText = (str) => {
                                        if (charBudget <= 0) return "";
                                        const slice = str.slice(0, charBudget);
                                        charBudget -= str.length;
                                        return slice;
                                    };

                                    return (
                                        <div className="rounded-2xl border border-[#1f1f1f] bg-[#0a0a0a] p-3.5 flex flex-col gap-3 shadow-[0_0_0_1px_rgba(255,255,255,0.04)]">
                                            {resultado?.itens?.length > 0 ? (
                                                <div className="flex flex-col gap-4 text-[13px] leading-relaxed text-[#fafafa] font-mono">
                                                    {resultado.itens.map((item, idx) => {
                                                        if (idx > 0) charBudget -= 2; // quebra de linha entre blocos

                                                        const diasAtualFmt = Number(item.diasAtual).toLocaleString("pt-BR", {
                                                            minimumFractionDigits: 1,
                                                            maximumFractionDigits: 1,
                                                        });
                                                        const diasPostFmt = Number(item.diasPosterior).toLocaleString("pt-BR", {
                                                            minimumFractionDigits: 1,
                                                            maximumFractionDigits: 1,
                                                        });
                                                        const demandaFmt = Math.round(Number(item.demanda)).toLocaleString("pt-BR");
                                                        const prodFmt = Math.round(Number(item.qtdProduzir)).toLocaleString("pt-BR");
                                                        const bobFmt = Number(item.bobinaAlocada).toLocaleString("pt-BR", {
                                                            minimumFractionDigits: 2,
                                                            maximumFractionDigits: 2,
                                                        });
                                                        const diasFmt = Number(item.diasFinal).toLocaleString("pt-BR", {
                                                            minimumFractionDigits: 1,
                                                            maximumFractionDigits: 1,
                                                        });

                                                        const l1 = takeText(`${item.descricaoProduto}:`);
                                                        charBudget -= 1;
                                                        const l2 = takeText(`Classe: ${item.classe}`);
                                                        charBudget -= 1;
                                                        const l3 = takeText(`Dias Atual: ${diasAtualFmt}`);
                                                        charBudget -= 1;
                                                        const l4 = takeText(`Dias Posterior: ${diasPostFmt}`);
                                                        charBudget -= 1;
                                                        const l5 = takeText(`Demanda: ${demandaFmt}`);
                                                        charBudget -= 1;
                                                        const l6Label = takeText("Produção sugerida: ");
                                                        const l6Val = takeText(prodFmt);
                                                        charBudget -= 1;
                                                        const l7 = takeText(`Bobina alocada: ${bobFmt} Kg`);
                                                        charBudget -= 1;
                                                        const l8Label = takeText("Dias final: ");
                                                        const l8Val = takeText(diasFmt);

                                                        if (!l1) return null;

                                                        return (
                                                            <div key={`${item.descricaoProduto}-${idx}`}>
                                                                <div className="text-[#FF6600]">{l1}</div>
                                                                {l2 && <div>{l2}</div>}
                                                                {l3 && <div>{l3}</div>}
                                                                {l4 && <div>{l4}</div>}
                                                                {l5 && <div>{l5}</div>}
                                                                {(l6Label || l6Val) && (
                                                                    <div>
                                                                        {l6Label}
                                                                        {l6Val && (
                                                                            <span className="text-[#FF6600]">{l6Val}</span>
                                                                        )}
                                                                    </div>
                                                                )}
                                                                {l7 && <div>{l7}</div>}
                                                                {(l8Label || l8Val) && (
                                                                    <div>
                                                                        {l8Label}
                                                                        {l8Val && (
                                                                            <span className="text-[#FF6600]">{l8Val}</span>
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <div className="whitespace-pre-wrap text-[13px] leading-relaxed text-[#fafafa] font-mono">
                                                    {resposta.slice(0, revealedChars)}
                                                </div>
                                            )}

                                            {!isRevealing && (
                                                <>
                                                    <div className="h-px bg-[#161616]" />

                                                    {trainingResult ? (
                                                        <div className="flex flex-col gap-2.5 text-[12px]">
                                                            <div className="flex items-center gap-2 text-emerald-400 font-medium">
                                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                                                <span>
                                                                    Regra #{trainingResult.ruleNumber} registrada no Brain.txt
                                                                </span>
                                                            </div>

                                                            <div className="rounded-lg border border-[#1f1f1f] bg-[#111111] p-2.5 flex flex-col gap-1.5">
                                                                <div>
                                                                    <span className="text-[11px] text-[#71717a] block">
                                                                        Interpretação do erro
                                                                    </span>
                                                                    <span className="text-[12px] text-[#a1a1aa] leading-snug">
                                                                        {trainingResult.interpretacao}
                                                                    </span>
                                                                </div>
                                                                <div className="h-px bg-[#1f1f1f]" />
                                                                <div>
                                                                    <span className="text-[11px] text-[#71717a] block">
                                                                        Regra incorporada ao Brain
                                                                    </span>
                                                                    <span className="text-[12px] text-[#fafafa] leading-snug">
                                                                        {trainingResult.regraAprendida}
                                                                    </span>
                                                                </div>
                                                            </div>

                                                            <button
                                                                type="button"
                                                                onClick={handleEqualizar}
                                                                className="h-8 w-full rounded-md bg-[#FF6600] text-black buttonHover text-[12px] font-medium  cursor-pointer"
                                                            >
                                                                Testar equalização novamente
                                                            </button>
                                                        </div>
                                                    ) : !showErrorInput ? (
                                                        <div className="flex flex-col gap-2">
                                                            <span className="text-[11px] text-neutral-300">
                                                                A equalização está correta?
                                                            </span>
                                                            <div className="grid grid-cols-2 gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setShowErrorInput(true)}
                                                                    disabled={confirmStatus !== "idle"}
                                                                    className="h-8 rounded-md border border-[#1f1f1f] bg-transparent hover:bg-red-500 hover:text-black text-[12px] font-medium text-[#a1a1aa] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                                                >
                                                                    Errou
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={handleAcertou}
                                                                    disabled={confirmStatus !== "idle"}
                                                                    className={`h-8 rounded-md text-[12px] font-medium flex items-center justify-center gap-1.5 ${confirmStatus === "success"
                                                                        ? "bg-emerald-500/15 border border-emerald-500/40 text-emerald-400"
                                                                        : "bg-[#FF6600] text-black buttonHover"
                                                                        } ${confirmStatus !== "idle" ? "cursor-default" : "cursor-pointer"}`}
                                                                >
                                                                    {confirmStatus === "loading" && (
                                                                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-black/25 border-t-black" />
                                                                    )}
                                                                    {confirmStatus === "success" && "Confirmado"}
                                                                    {confirmStatus === "idle" && "Acertou"}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <form onSubmit={handleEnviarErro} className="flex flex-col gap-2.5">
                                                            <label
                                                                htmlFor="pama-error-reason"
                                                                className="text-[12px] font-medium text-[#a1a1aa]"
                                                            >
                                                                Motivo do erro na equalização
                                                            </label>
                                                            <textarea
                                                                id="pama-error-reason"
                                                                rows={3}
                                                                autoFocus
                                                                value={errorReason}
                                                                onChange={(e) => setErrorReason(e.target.value)}
                                                                placeholder="Descreva por que a equalização está incorreta..."
                                                                disabled={trainingLoading}
                                                                className="w-full rounded-lg border border-[#1f1f1f] bg-[#111111] focus:border-[#2f2f2f] px-2.5 py-2 text-[13px] text-[#fafafa] placeholder:text-[#71717a] outline-none resize-none "
                                                            />
                                                            <div className="flex items-center gap-2">
                                                                <button
                                                                    type="submit"
                                                                    disabled={!errorReason.trim() || trainingLoading}
                                                                    className="flex-1 h-8 rounded-md bg-[#FF6600] text-black buttonHover text-[12px] font-medium  cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                                                                >
                                                                    {trainingLoading ? (
                                                                        <>
                                                                            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-black/25 border-t-black" />
                                                                            <span>Interpretando...</span>
                                                                        </>
                                                                    ) : (
                                                                        "Enviar e treinar Brain"
                                                                    )}
                                                                </button>

                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setShowErrorInput(false);
                                                                        setErrorReason("");
                                                                    }}
                                                                    disabled={trainingLoading}
                                                                    className="h-8 px-3 rounded-md border border-[#1f1f1f] bg-transparent hover:bg-[#111111] text-[12px] text-[#a1a1aa] hover:text-[#fafafa]  cursor-pointer disabled:opacity-40"
                                                                >
                                                                    Cancelar
                                                                </button>
                                                            </div>
                                                        </form>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
