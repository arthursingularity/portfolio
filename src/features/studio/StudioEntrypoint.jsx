"use client";

import dynamic from "next/dynamic";

const SectorStudioWorkspace = dynamic(
  () => import("./SectorStudioWorkspace"),
  {
    ssr: false,
    loading: () => (
      <div className="w-screen h-screen bg-[#38383c] flex items-center justify-center">
        <div className="flex items-center gap-3 text-xs font-mono text-neutral-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Inicializando Grid 3D...</span>
        </div>
      </div>
    ),
  }
);

/**
 * Entrypoint client-only para carregar o ambiente 3D sem SSR (WebGL/Three.js).
 */
export default function StudioEntrypoint() {
  return <SectorStudioWorkspace />;
}
