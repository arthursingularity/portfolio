"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveSectorGlb } from "@/services/glb/glbExporter";
import { importProjectFile } from "@/services/glb/glbImporter";

/**
 * Gerencia importação, exportação .glb e drag-and-drop de arquivos no viewport.
 */
export function useProjectFileTransfer({
  exportGroupRef,
  items,
  projectName,
  setProjectName,
  loadProject,
}) {
  const [saveStatus, setSaveStatus] = useState("idle");
  const [saveMessage, setSaveMessage] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const fileInputRef = useRef(null);
  const dragCounterRef = useRef(0);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const scheduleToastReset = useCallback((delayMs) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setSaveStatus("idle");
      setSaveMessage("");
      toastTimerRef.current = null;
    }, delayMs);
  }, []);

  const triggerImportProject = useCallback(() => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  }, []);

  const handleImportFile = useCallback(
    async (file) => {
      if (!file) return;
      try {
        setSaveStatus("saving");
        setSaveMessage(`Carregando ${file.name}...`);
        const result = await importProjectFile(file);
        if (result.success && Array.isArray(result.items)) {
          loadProject({
            projectName: result.projectName,
            items: result.items,
          });
          if (result.projectName) {
            setProjectName(result.projectName);
          }
          setSaveStatus("success");
          setSaveMessage(
            `Projeto '${result.projectName}' carregado com sucesso (${result.items.length} objetos)!`
          );
          scheduleToastReset(3500);
        } else {
          throw new Error(
            result.error || "Não foi possível carregar o projeto do arquivo."
          );
        }
      } catch (err) {
        console.error("Erro na importação:", err);
        setSaveStatus("error");
        setSaveMessage(err.message || "Falha ao importar arquivo.");
        scheduleToastReset(4500);
      }
    },
    [loadProject, scheduleToastReset, setProjectName]
  );

  const handleSaveScene = useCallback(
    async (customFilename) => {
      if (saveStatus === "saving") return;
      try {
        setSaveStatus("saving");
        setSaveMessage("Salvando projeto .glb...");

        const nameToUse = (customFilename || projectName || "33").trim();
        const filename = nameToUse.toLowerCase().endsWith(".glb")
          ? nameToUse
          : `${nameToUse}.glb`;

        const projectData = {
          version: 2,
          format: "sector_studio_project",
          savedAt: new Date().toISOString(),
          projectName: nameToUse.replace(/\.glb$/i, ""),
          items,
        };

        await saveSectorGlb({
          exportGroup: exportGroupRef.current,
          filename,
          projectData,
        });

        setSaveStatus("success");
        setSaveMessage(`Projeto ${filename} salvo com sucesso!`);
        scheduleToastReset(3500);
      } catch (err) {
        console.error("Erro ao salvar cenário:", err);
        setSaveStatus("error");
        setSaveMessage(err.message || "Erro ao salvar projeto .glb");
        scheduleToastReset(4000);
      }
    },
    [exportGroupRef, items, projectName, saveStatus, scheduleToastReset]
  );

  const onDragEnter = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer?.items && e.dataTransfer.items.length > 0) {
      setIsDraggingFile(true);
    }
  }, []);

  const onDragLeave = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDraggingFile(false);
    }
  }, []);

  const onDragOver = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current = 0;
      setIsDraggingFile(false);

      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        handleImportFile(files[0]);
      }
    },
    [handleImportFile]
  );

  return {
    saveStatus,
    saveMessage,
    isDraggingFile,
    fileInputRef,
    triggerImportProject,
    handleImportFile,
    handleSaveScene,
    dragHandlers: {
      onDragEnter,
      onDragLeave,
      onDragOver,
      onDrop,
    },
  };
}
