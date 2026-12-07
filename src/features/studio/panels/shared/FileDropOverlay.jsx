"use client";

import React from "react";
import { Icon } from "@iconify/react";

export default function FileDropOverlay({ visible }) {
  if (!visible) return null;

  return (
    <div className="absolute inset-0 z-[100] bg-black/80 backdrop-blur-sm border-2 border-dashed border-blue-400/80 m-3 rounded-xl flex flex-col items-center justify-center gap-2.5 pointer-events-none select-none">
      <Icon icon="carbon:cloud-upload" className="text-blue-400 text-5xl animate-bounce" />
      <div className="text-white text-sm font-medium">
        Solte o arquivo do projeto (.glb) aqui
      </div>
      <div className="text-white/50 text-[11px]">
        O cenário e todas as configurações dos modelos serão restaurados.
      </div>
    </div>
  );
}
