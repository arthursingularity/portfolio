"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Pama from "./components/Pama";
import {
  EXCEL_COLUMNS,
  parseWorkbookSheet,
  readWorkbookFromBuffer,
} from "./lib/excelParser";
import { Icon } from "@iconify/react";

const fmtNum = (valor, decimais = 0) => {
  const num = Number(valor);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString("pt-BR", {
    minimumFractionDigits: decimais,
    maximumFractionDigits: decimais,
  });
};

const fmtFlexNum = (valor, maxDecimais = 2) => {
  const num = Number(valor);
  if (!Number.isFinite(num)) return "0";
  const isInt = Math.abs(num - Math.round(num)) < 1e-9;
  return num.toLocaleString("pt-BR", {
    minimumFractionDigits: isInt ? 0 : 1,
    maximumFractionDigits: isInt ? 0 : maxDecimais,
  });
};

const parseJsonResponse = async (res) => {
  const raw = await res.text();
  if (!raw || !raw.trim()) {
    throw new Error(
      `O servidor retornou uma resposta vazia (HTTP ${res.status}). Tente novamente.`
    );
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(
      `Resposta inválida do servidor (HTTP ${res.status}): ${raw.slice(0, 140)}`
    );
  }
};

const RIGHT_ALIGN_COLS = new Set([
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
  "SALDO_MP",
]);

export default function Page() {
  const fileInputRef = useRef(null);
  const workbookRef = useRef(null);
  const pamaRef = useRef(null);
  const pendingFlipRectRef = useRef(null);

  const [isDragging, setIsDragging] = useState(false);
  const [arquivoNome, setArquivoNome] = useState("");
  const [sheetNames, setSheetNames] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState("");
  const [importedData, setImportedData] = useState(null);
  const [importErro, setImportErro] = useState("");
  const [activeTab, setActiveTab] = useState("response"); // "response" | "preview"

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
  const [stats, setStats] = useState({ acertos: 0, erros: 0 });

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
        if (data.stats) setStats(data.stats);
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
    const step = Math.max(4, Math.ceil(total / 60));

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

  const capturePamaPosition = () => {
    if (pamaRef.current) {
      pendingFlipRectRef.current = pamaRef.current.getBoundingClientRect();
    }
  };

  const resetResponseState = () => {
    setErro("");
    setResposta("");
    setResultado(null);
    setPromptUsed("");
    setConfirmStatus("idle");
    setShowErrorInput(false);
    setErrorReason("");
    setTrainingResult(null);
    setActiveTab("response");
  };

  const handleLimparImportacao = () => {
    capturePamaPosition();
    workbookRef.current = null;
    setArquivoNome("");
    setSheetNames([]);
    setSelectedSheet("");
    setImportedData(null);
    setImportErro("");
    resetResponseState();
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const processExcelFile = async (file) => {
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".xlsx") && !lowerName.endsWith(".xls")) {
      setImportErro("Formato inválido. Selecione um arquivo .xlsx ou .xls.");
      return;
    }

    setImportErro("");
    resetResponseState();

    try {
      const buffer = await file.arrayBuffer();
      const workbook = readWorkbookFromBuffer(buffer);
      const sheets = workbook.SheetNames;
      const firstSheet = sheets[0];
      const parsed = parseWorkbookSheet(workbook, firstSheet);

      capturePamaPosition();
      workbookRef.current = workbook;
      setArquivoNome(file.name);
      setSheetNames(sheets);
      setSelectedSheet(firstSheet);
      setImportedData(parsed);
    } catch (err) {
      workbookRef.current = null;
      setArquivoNome("");
      setSheetNames([]);
      setSelectedSheet("");
      setImportedData(null);
      setImportErro(err?.message || "Não foi possível ler o arquivo Excel.");
    }
  };

  const handleSelectSheet = (sheetName) => {
    if (!workbookRef.current) return;
    setSelectedSheet(sheetName);
    setImportErro("");
    resetResponseState();

    try {
      const parsed = parseWorkbookSheet(workbookRef.current, sheetName);
      setImportedData(parsed);
    } catch (err) {
      setImportedData(null);
      setImportErro(err?.message || "Não foi possível ler esta aba da planilha.");
    }
  };

  const handleFileInputChange = async (e) => {
    const file = e.target.files?.[0];
    await processExcelFile(file);
    e.target.value = "";
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (loading || trainingLoading) return;
    const file = e.dataTransfer.files?.[0];
    await processExcelFile(file);
  };

  const handleEqualizar = async () => {
    if (loading || trainingLoading || !importedData?.rows?.length) return;

    capturePamaPosition();
    setLoading(true);
    setErro("");
    setResposta("");
    setResultado(null);
    setConfirmStatus("idle");
    setShowErrorInput(false);
    setErrorReason("");
    setTrainingResult(null);
    setActiveTab("response");

    const inicio = Date.now();
    let textoFinal = "";
    let resultadoFinal = null;
    let promptFinal = "";
    let erroFinal = "";

    try {
      const payload = {
        saldoMp: importedData.saldoMpDisponivel,
        produtos: importedData.rows.map((r) => ({
          produto: r.produto,
          descricao: r.descricao,
          classe: r.classe,
          subclasse: r.subclasse,
          ferramenta: r.ferramenta,
          saldoAtual: r.saldoAtual,
          diasAtual: r.diasAtual,
          saldoPost: r.saldoPost,
          diasPost: r.diasPost,
          saldoPost2: r.saldoPost2,
          diasPost2: r.diasPost2,
          consumoDiario: r.consumoDiario,
          estMax: r.estMax,
          consumoMp: r.consumoMp,
          demanda: r.demanda,
          prioridade: r.prioridade,
          saldoMp: r.saldoMp,
          classeMp: r.classeMp
        })),
      };

      const res = await fetch("/api/pama", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await parseJsonResponse(res);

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
      const tempoRestante = 1800 - (Date.now() - inicio);
      if (tempoRestante > 0) {
        await new Promise((resolve) => setTimeout(resolve, tempoRestante));
      }

      capturePamaPosition();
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

    const hitPromise = fetch("/api/pama", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "hit" }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.stats) setStats(data.stats);
      })
      .catch(() => { });

    await Promise.all([
      hitPromise,
      new Promise((resolve) => setTimeout(resolve, 900)),
    ]);

    setConfirmStatus("success");
    await new Promise((resolve) => setTimeout(resolve, 1300));

    handleLimparImportacao();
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

      const data = await parseJsonResponse(res);
      if (!res.ok) {
        throw new Error(data?.error || "Falha ao registrar treinamento no Brain.");
      }

      setTrainingResult({
        ruleNumber: data.ruleNumber,
      });
      if (typeof data.rulesCount === "number") setRulesCount(data.rulesCount);
      if (typeof data.brainContent === "string") {
        setBrainPreview(data.brainContent);
        setBrainDraft(data.brainContent);
      }
      if (data.stats) setStats(data.stats);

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

      const data = await parseJsonResponse(res);
      if (!res.ok) {
        throw new Error(data?.error || "Falha ao atualizar memória.");
      }

      setBrainPreview(data.brainContent);
      setBrainDraft(data.brainContent);
      if (typeof data.rulesCount === "number") setRulesCount(data.rulesCount);

      setShowBrainPassword(false);
      setBrainPassword("");
      setBrainFeedback({
        type: "success",
        text: "Memória atualizada com sucesso.",
      });
    } catch (err) {
      setBrainFeedback({
        type: "error",
        text: err.message || "Erro ao salvar memória.",
      });
    } finally {
      setBrainSaving(false);
    }
  };

  const renderPreviewTable = () => (
    <div className="w-full overflow-x-auto max-h-[55vh] rounded-2xl border border-[#222222] bg-[#0a0a0a]">
      <table className="w-full border-collapse text-left  text-[12px]">
        <thead className="sticky top-0 z-10 bg-[#0d0d0d]">
          <tr className="border-b border-[#222222]">
            {EXCEL_COLUMNS.map((col) => (
              <th
                key={col}
                className={`whitespace-nowrap px-3 py-2.5 text-[11px] font-medium tracking-tight text-[#a1a1aa] ${RIGHT_ALIGN_COLS.has(col) ? "text-right" : "text-left"
                  }`}
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {importedData.rows.map((row) => (
            <tr
              key={row.id}
              className="border-b border-[#161616] last:border-b-0 hover:bg-[#141414] "
            >
              <td className="whitespace-nowrap px-3 py-2 text-[#a1a1aa] tabular-nums">
                {row.produto}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-[#fafafa] font-sans font-medium">
                {row.descricao}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-[#a1a1aa]">
                {row.classe}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-[#a1a1aa]">
                {row.subclasse}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-[#a1a1aa]">
                {row.ferramenta}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right text-[#fafafa] tabular-nums">
                {fmtFlexNum(row.saldoAtual)}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right text-[#a1a1aa] tabular-nums">
                {fmtNum(row.diasAtual, 1)}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right text-[#fafafa] tabular-nums">
                {fmtFlexNum(row.saldoPost)}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right text-[#a1a1aa] tabular-nums">
                {fmtNum(row.diasPost, 1)}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right text-[#fafafa] tabular-nums">
                {fmtFlexNum(row.saldoPost2)}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right text-[#a1a1aa] tabular-nums">
                {fmtNum(row.diasPost2, 1)}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right text-[#fafafa] tabular-nums">
                {fmtFlexNum(row.consumoDiario)}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right text-[#a1a1aa] tabular-nums">
                {fmtFlexNum(row.estMax)}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right text-[#fafafa] tabular-nums">
                {fmtNum(row.consumoMp, 4)}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right text-[#fafafa] tabular-nums">
                {fmtFlexNum(row.demanda)}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-[#a1a1aa]">
                {row.prioridade}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-[#a1a1aa]">
                {row.classeMp}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const hasSideCard = Boolean(!loading && (importedData || erro || resposta));

  useLayoutEffect(() => {
    const first = pendingFlipRectRef.current;
    pendingFlipRectRef.current = null;
    const el = pamaRef.current;
    if (!first || !el) return;

    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const last = el.getBoundingClientRect();
    const dx = first.left + first.width / 2 - (last.left + last.width / 2);
    const dy = first.top + first.height / 2 - (last.top + last.height / 2);
    const scale = last.width > 0 ? first.width / last.width : 1;

    if (
      Math.abs(dx) < 1 &&
      Math.abs(dy) < 1 &&
      Math.abs(scale - 1) < 0.01
    ) {
      return;
    }

    el.style.transition = "none";
    el.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;
    el.style.transformOrigin = "center center";
    el.style.willChange = "transform";

    el.getBoundingClientRect();

    let rafId = 0;
    let cleanupTimer = 0;

    const clearStyles = () => {
      el.style.transition = "";
      el.style.transform = "";
      el.style.transformOrigin = "";
      el.style.willChange = "";
    };

    rafId = requestAnimationFrame(() => {
      el.style.transition = "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.transform = "translate3d(0, 0, 0) scale(1)";
      cleanupTimer = window.setTimeout(clearStyles, 560);
    });

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(cleanupTimer);
      clearStyles();
    };
  }, [hasSideCard]);

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); if (!loading && !trainingLoading) setIsDragging(true); }}
      onDragLeave={(e) => { if (e.currentTarget.contains(e.relatedTarget)) return; setIsDragging(false); }}
      onDrop={handleDrop}
      className="relative min-h-screen bg-black text-[#fafafa] flex flex-col"
    >
      {/* Barra flutuante superior: Memória.txt + Placar de Acertos/Erros */}
      <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2">
        <button
          onClick={handleToggleBrain}
          className="flex items-center space-x-2 text-neutral-400 border border-neutral-700/70 bg-black/80 backdrop-blur-sm rounded-lg px-2.5 py-1 hover:bg-neutral-700/70 cursor-pointer hover:text-white transition-colors"
        >
          <Icon icon={"cil:memory"} className="text-[18px]" />
          <span className="text-[13px]">Memória.txt</span>
        </button>

        {(() => {
          const total = stats.acertos + stats.erros;
          const taxaAcerto = total > 0 ? Math.round((stats.acertos / total) * 100) : 0;

          const getRateColor = (rate) => {
            if (total === 0) return "text-neutral-500";
            if (rate < 20) return "text-red-400";      // Vermelho (0% – 19%)
            if (rate < 40) return "text-orange-400";   // Laranja (20% – 39%)
            if (rate < 60) return "text-yellow-400";   // Amarelo (40% – 59%)
            if (rate < 80) return "text-lime-400";     // Verde limão (60% – 79%)
            return "text-emerald-400";                 // Verde (80% – 100%)
          };

          return (
            <div
              title={`${stats.acertos} acertos · ${stats.erros} erros · ${taxaAcerto}% de assertividade`}
              className="flex items-center gap-2.5 border border-neutral-700/70 bg-black/80 backdrop-blur-sm rounded-lg px-2.5 py-1 text-[13px] tabular-nums select-none"
            >
              <span className="flex items-center gap-1 text-emerald-400">
                <Icon icon="lucide:check" className="text-[14px]" />
                <span>{stats.acertos}</span>
              </span>

              <span className="h-3 w-px bg-neutral-700/70" />

              <span className="flex items-center gap-1 text-red-400">
                <Icon icon="lucide:x" className="text-[14px]" />
                <span>{stats.erros}</span>
              </span>

              <span className="h-3 w-px bg-neutral-700/70" />

              <span className={`font-medium transition-colors duration-300 ${getRateColor(taxaAcerto)}`}>
                {total > 0 ? `${taxaAcerto}%` : "—"}
              </span>
            </div>
          );
        })()}
      </div>

      {/* Modal do editor Brain.txt */}
      {showBrain && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !brainSaving) {
              setShowBrain(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 sm:p-6"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Editor do arquivo Brain.txt"
            className="w-full max-w-[860px] h-[85vh] rounded-3xl border border-[#262626] bg-[#0f0f0f] p-5 flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#1f1f1f] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="text-[14px]">
                  Arquivo-fonte de memória
                </span>
              </div>

              <button
                type="button"
                disabled={brainSaving}
                onClick={() => setShowBrain(false)}
                className="h-7 px-3 rounded-lg border border-[#262626] bg-transparent hover:bg-[#1a1a1a] text-[11px]  text-[#a1a1aa] hover:text-[#fafafa] cursor-pointer disabled:opacity-40"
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
              placeholder="Carregando arquivo de memória..."
              disabled={brainSaving}
              className="flex-1 min-h-0 w-full rounded-2xl border border-[#1f1f1f] bg-black p-4 text-[13px] leading-relaxed text-[#fafafa]  focus:border-[#2f2f2f] focus:outline-none resize-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="min-h-[18px]">
                {brainFeedback.text && (
                  <span
                    className={`text-[11px]  ${brainFeedback.type === "error"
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
                      className="h-8 px-3.5 rounded-lg border border-[#262626] bg-transparent hover:bg-[#1a1a1a] text-[12px] text-[#a1a1aa] hover:text-[#fafafa] cursor-pointer"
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
                    className="h-8 px-4 rounded-lg bg-[#FF6600] buttonHover text-[12px] font-semibold text-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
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
                    className="h-8 w-56 rounded-lg border border-[#262626] bg-[#141414] px-3.5 text-[12px]  text-[#fafafa] placeholder:text-[#71717a] focus:border-[#383838] focus:outline-none"
                  />

                  <button
                    type="submit"
                    disabled={!brainPassword || brainSaving}
                    className="h-8 px-4 rounded-lg bg-[#FF6600] text-black buttonHover text-[12px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {brainSaving ? "Salvando..." : "Salvar memória"}
                  </button>

                  <button
                    type="button"
                    disabled={brainSaving}
                    onClick={() => {
                      setShowBrainPassword(false);
                      setBrainPassword("");
                      setBrainFeedback({ type: "", text: "" });
                    }}
                    className="h-8 px-3.5 rounded-lg border border-[#262626] bg-transparent hover:bg-[#1a1a1a] text-[12px] text-[#a1a1aa] hover:text-[#fafafa] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls"
        onChange={handleFileInputChange}
        className="hidden"
      />

      <main
        className={`flex-1 flex items-center justify-center px-6 ${hasSideCard ? "py-16" : "py-12"
          }`}
      >
        <div
          className={`w-full flex ${hasSideCard
            ? "max-w-[1100px] flex-col sm:flex-row items-start gap-5"
            : "max-w-[520px] flex-col items-center gap-16"
            }`}
        >
          <div
            ref={pamaRef}
            className={hasSideCard ? "shrink-0 pt-1" : "shrink-0"}
          >
            <Pama
              size={hasSideCard ? 66 : 92}
              isTyping={loading || trainingLoading || isDragging}
            />
          </div>

          {!hasSideCard && !loading && (
            /* Tela inicial — Imagem 2: pill de importação abaixo do Pama centralizado */
            <div className="flex flex-col items-center gap-5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`h-11 px-6 rounded-xl border text-[13px] font-medium tracking-tight cursor-pointer ${isDragging
                  ? "border-[#FF6600] bg-[#1a1a1a] text-[#fafafa]"
                  : "border-[#2a2a2a] bg-[#141414] hover:bg-[#1c1c1c] hover:border-[#3a3a3a] text-[#e5e5e5]"
                  }`}
              >
                {isDragging
                  ? "Solte a planilha .xlsx aqui"
                  : "Importar dados de equalização .xlsx"}
              </button>

              {importErro && (
                <div className="max-w-md rounded-2xl border border-red-500/30 bg-[#121212] px-4 py-2.5 text-center text-[12px] text-red-400">
                  {importErro}
                </div>
              )}
            </div>
          )}

          {loading && (
            /* Estado de Loading — tabela oculta e Pama centralizado com loading */
            <div className="flex flex-col items-center gap-2 text-center animate-[fade-in_0.3s_ease_0.15s_both]">
              <div className="flex items-center gap-2 text-[13px] font-medium text-[#fafafa]">
                <span className="h-3.5 w-3.5 animate-spin rounded-lg border-2 border-[#2a2a2a] border-t-[#FF6600]" />
                <span>Equalizando dados...</span>
              </div>
              <p className="text-[13px] text-neutral-300 tabular-nums">
                {importedData?.rows?.length || 0} produtos ·{" "}
                {fmtFlexNum(importedData?.saldoMpDisponivel)} Kg de MP
              </p>
            </div>
          )}

          {hasSideCard && (
            /* Tela de Prévia / Resposta — Imagem 3: card arredondado à direita do Pama */
            <div className="flex-1 min-w-0 w-full rounded-[24px] border border-[#262626] bg-[#141414] p-4 sm:p-5 flex flex-col gap-3.5 shadow-[0_0_0_1px_rgba(255,255,255,0.03)] animate-[fade-in_0.28s_ease_0.12s_both]">
              {/* Barra superior do container */}
              {importedData && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222222] pb-3.5">
                  <div className="flex">
                    <div className="flex flex-col gap-y-1">
                      <span className="text-[13px] font-medium text-[#fafafa]">
                        {resposta
                          ? "Equalização de Bobinas"
                          : "Prévia dos dados importados"}
                      </span>
                      <span className="text-[12px] text-neutral-300">
                        {arquivoNome}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col space-y-1 text-[13px]">
                    <span> QTD_MP: {fmtFlexNum(importedData.saldoMpDisponivel)} Kg</span>
                    {resultado?.itens?.length > 0 && (
                      <div className="text-[13px]">
                        TOTAL_ALOCADA:{" "} <span>{fmtFlexNum(resultado.totalMpAlocada)} Kg</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {resposta && (
                      <div className="flex items-center rounded-xl border border-[#262626] bg-[#0c0c0c] p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setActiveTab("response")}
                          className={`px-3 py-1 rounded-lg cursor-pointer  ${activeTab === "response"
                            ? "bg-[#242424] text-[#fafafa] font-medium"
                            : "text-[#a1a1aa] hover:text-[#fafafa]"
                            }`}
                        >
                          Resposta
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab("preview")}
                          className={`px-3 py-1 rounded-lg cursor-pointer  ${activeTab === "preview"
                            ? "bg-[#242424] text-[#fafafa] font-medium"
                            : "text-[#a1a1aa] hover:text-[#fafafa]"
                            }`}
                        >
                          Prévia .xlsx
                        </button>
                      </div>
                    )}

                    {sheetNames.length > 1 && !trainingLoading && (
                      <select
                        value={selectedSheet}
                        onChange={(e) => handleSelectSheet(e.target.value)}
                        aria-label="Selecionar aba da planilha"
                        className="h-8 rounded-lg border border-[#262626] bg-[#0c0c0c] px-3 text-[11px]  text-[#fafafa] focus:border-[#3a3a3a] focus:outline-none"
                      >
                        {sheetNames.map((name) => (
                          <option key={name} value={name}>
                            Aba: {name}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      disabled={trainingLoading}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-8 px-3 rounded-lg border border-[#262626] bg-transparent hover:bg-[#1e1e1e] text-[12px] text-[#a1a1aa] hover:text-[#fafafa] cursor-pointer disabled:opacity-40 "
                    >
                      Trocar .xlsx
                    </button>

                    <button
                      type="button"
                      disabled={trainingLoading}
                      onClick={handleLimparImportacao}
                      className="h-8 px-3 rounded-lg border border-[#262626] bg-transparent hover:bg-[#1e1e1e] text-[12px] text-[#a1a1aa] hover:text-[#fafafa] cursor-pointer disabled:opacity-40 "
                    >
                      Limpar
                    </button>
                  </div>
                </div>
              )}

              {importErro && (
                <div className="rounded-xl border border-red-500/30 bg-[#0c0c0c] p-3 text-[12px] text-red-400">
                  {importErro}
                </div>
              )}

              {erro && (
                <div className="rounded-xl border border-red-500/30 bg-[#0c0c0c] p-3 text-[12px] text-red-400">
                  {erro}
                </div>
              )}

              {/* Modo Prévia (antes de confirmar ou quando alternado na aba) */}
              {importedData && (!resposta || activeTab === "preview") && (
                <>
                  {importedData.hasMixedSaldoMp && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-3.5 py-2 text-[12px] text-amber-300">
                      Atenção: a planilha possui valores distintos na coluna SALDO_MP. Será utilizado{" "}
                      <span className=" font-semibold">
                        {fmtFlexNum(importedData.saldoMpDisponivel)} Kg
                      </span>{" "}
                      como disponibilidade total do grupo.
                    </div>
                  )}

                  {renderPreviewTable()}

                  {!resposta && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <span className="text-[12px] text-[#71717a]">
                        Revise todos os campos importados e confirme para gerar a equalização.
                      </span>

                      <button
                        type="button"
                        disabled={trainingLoading}
                        onClick={handleEqualizar}
                        className="h-9 px-5 rounded-lg bg-[#FF6600] buttonHover text-[12px] font-semibold text-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Confirmar e Equalizar
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* Modo Resposta da IA */}
              {resposta &&
                activeTab === "response" &&
                (() => {
                  const isRevealing = revealedChars < resposta.length;
                  let charBudget = revealedChars;

                  const takeText = (str) => {
                    if (charBudget <= 0) return "";
                    const slice = str.slice(0, charBudget);
                    charBudget -= str.length;
                    return slice;
                  };

                  return (
                    <div className="flex flex-col gap-4">
                      {resultado?.itens?.length > 0 ? (
                        <div className="max-h-[60vh] overflow-y-auto pr-1 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] auto-rows-fr gap-2.5 text-[11.5px] leading-snug text-[#fafafa]">
                          {resultado.itens.map((item, idx) => {
                            if (idx > 0) charBudget -= 2;

                            const diasSugestaoVal =
                              item.diasSugestao ??
                              (item.consumoDiario > 0
                                ? item.qtdProduzir / item.consumoDiario
                                : 0);
                            const hasProducao = Number(item.qtdProduzir) > 0;

                            const lHeader = takeText(`${item.descricao}`);
                            charBudget -= 1;
                            const lProdLabel = takeText("Produção sugerida: ");
                            const lProdVal = takeText(
                              fmtNum(Math.round(item.qtdProduzir), 0)
                            );
                            charBudget -= 1;
                            const lMp = takeText(
                              `MP alocada: ${fmtNum(item.mpAlocada, 2)} Kg`
                            );
                            charBudget -= 1;
                            const lDiasLabel = takeText("Dias final: ");
                            const lDiasVal = takeText(fmtNum(item.diasFinal, 1));
                            const lDiasSep = takeText(" | ");
                            const lDiasSugLabel = takeText("Dias sugestão: ");
                            const lDiasSugVal = takeText(fmtNum(diasSugestaoVal, 1));

                            if (!lHeader) return null;

                            return (
                              <div
                                key={`${item.produto}-${item.descricao}-${idx}`}
                                className="rounded-xl border border-[#222222] bg-[#0a0a0a] p-3 flex flex-col gap-1"
                              >
                                <div className="text-white font-medium text-[14px] leading-tight break-words mb-0.5">
                                  {lHeader}
                                </div>
                                {lMp && (
                                  <div className="text-[#d4d4d8] tabular-nums">
                                    {lMp}
                                  </div>
                                )}
                                {(lProdLabel || lProdVal) && (
                                  <div className="text-[#d4d4d8]">
                                    {lProdLabel}
                                    {lProdVal && (
                                      <span className={`${hasProducao ? 'text-[#FF6600]' : ''} font-medium tabular-nums`}>
                                        {lProdVal}
                                      </span>
                                    )}
                                  </div>
                                )}
                                {(lDiasLabel || lDiasVal || lDiasSugLabel || lDiasSugVal) && (
                                  <div className="flex justify-between items-center gap-x-2 text-[#d4d4d8]">
                                    {(lDiasLabel || lDiasVal) && (
                                      <span>
                                        {lDiasLabel}
                                        {lDiasVal && (
                                          <span className={`${hasProducao ? 'text-[#FF6600]' : ''} font-medium tabular-nums`}>
                                            {lDiasVal}
                                          </span>
                                        )}
                                      </span>
                                    )}
                                    {(lDiasSugLabel || lDiasSugVal) && (
                                      <span>
                                        {lDiasSugLabel}
                                        {lDiasSugVal && (
                                          <span className={`${hasProducao ? 'text-blue-400' : ''} font-medium tabular-nums`}>
                                            {lDiasSugVal}
                                          </span>
                                        )}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="whitespace-pre-wrap text-[13px] leading-relaxed text-[#fafafa] ">
                          {resposta.slice(0, revealedChars)}
                        </div>
                      )}

                      {!isRevealing && (
                        <>
                          <div className="h-px bg-[#222222]" />

                          {trainingResult ? (
                            <div className="flex flex-wrap items-center justify-between gap-3 text-[12px]">
                              <div className="flex items-center gap-2 text-emerald-400 font-medium">
                                <span className="w-1.5 h-1.5 rounded-lg bg-emerald-400" />
                                <span>Correção registrada na memória.</span>
                              </div>

                              <button
                                type="button"
                                onClick={handleEqualizar}
                                className="h-8 px-4 rounded-lg bg-[#FF6600] text-black buttonHover text-[12px] font-semibold cursor-pointer"
                              >
                                Testar equalização novamente
                              </button>
                            </div>
                          ) : !showErrorInput ? (
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <span className="text-[12px] text-neutral-300">
                                A equalização está correta?
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setShowErrorInput(true)}
                                  disabled={confirmStatus !== "idle"}
                                  className="h-8 px-4 rounded-lg border border-neutral-600 bg-transparent hover:bg-red-500 hover:text-black hover:border-red-500 text-[12px] font-medium text-neutral-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed "
                                >
                                  Errou
                                </button>
                                <button
                                  type="button"
                                  onClick={handleAcertou}
                                  disabled={confirmStatus !== "idle"}
                                  className={`h-8 px-4 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 ${confirmStatus === "success"
                                    ? "bg-emerald-500/15 border border-emerald-500/40 text-emerald-400"
                                    : "bg-[#FF6600] text-black buttonHover"
                                    } ${confirmStatus !== "idle"
                                      ? "cursor-default"
                                      : "cursor-pointer"
                                    }`}
                                >
                                  {confirmStatus === "loading" && (
                                    <span className="h-3.5 w-3.5 animate-spin rounded-lg border-2 border-black/25 border-t-black" />
                                  )}
                                  {confirmStatus === "success" && "Confirmado"}
                                  {confirmStatus === "idle" && "Acertou"}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <form
                              onSubmit={handleEnviarErro}
                              className="flex flex-col gap-2.5"
                            >
                              <label
                                htmlFor="pama-error-reason"
                                className="text-[12px] font-medium text-neutral-400"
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
                                className="w-full h-[130px] rounded-2xl border border-neutral-700 bg-[#0a0a0a] px-3.5 py-2.5 text-[13px] text-[#fafafa] placeholder:text-[#71717a] outline-none resize-none"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="submit"
                                  disabled={!errorReason.trim() || trainingLoading}
                                  className="h-8 px-4 rounded-lg bg-[#FF6600] text-black buttonHover text-[12px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                                >
                                  {trainingLoading ? (
                                    <>
                                      <span className="h-3.5 w-3.5 animate-spin rounded-lg border-2 border-black/25 border-t-black" />
                                      <span>Interpretando...</span>
                                    </>
                                  ) : (
                                    "Enviar e atualizar memória"
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowErrorInput(false);
                                    setErrorReason("");
                                  }}
                                  disabled={trainingLoading}
                                  className="h-8 px-3.5 rounded-lg border border-[#262626] bg-transparent hover:bg-[#1e1e1e] text-[12px] text-[#a1a1aa] hover:text-[#fafafa] cursor-pointer disabled:opacity-40"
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
          )}
        </div>
      </main>
    </div>
  );
}
