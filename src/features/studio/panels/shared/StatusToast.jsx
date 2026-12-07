"use client";

import React from "react";
import { Icon } from "@iconify/react";

export default function StatusToast({ status, message }) {
  if (status === "idle" || !message) return null;

  return (
    <div className="absolute bottom-5 right-5 z-50 flex items-center gap-2 px-3 py-2 rounded-md bg-[#18181b]/95 border border-white/[0.12] text-xs shadow-2xl backdrop-blur-md select-none animate-in fade-in slide-in-from-bottom-2 duration-150">
      {status === "saving" && (
        <Icon icon="carbon:progress-bar-round" className="animate-spin text-blue-400 text-sm" />
      )}
      {status === "success" && (
        <Icon icon="carbon:checkmark-filled" className="text-emerald-400 text-sm" />
      )}
      {status === "error" && (
        <Icon icon="carbon:warning-filled" className="text-red-400 text-sm" />
      )}
      <span className="text-white/90 font-medium">{message}</span>
    </div>
  );
}
