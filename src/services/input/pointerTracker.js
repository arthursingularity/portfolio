"use client";

/**
 * Global Pointer Tracker
 * Mantém o registro das últimas coordenadas conhecidas do cursor do mouse do usuário.
 * Permite que modais acionados via atalhos de teclado (ex: 'S' ou 'G')
 * inicializem suas transformações exatamente na posição atual do ponteiro.
 */
const lastKnownPointer = {
  clientX: null,
  clientY: null,
};

if (typeof window !== "undefined") {
  window.addEventListener(
    "pointermove",
    (e) => {
      lastKnownPointer.clientX = e.clientX;
      lastKnownPointer.clientY = e.clientY;
    },
    { passive: true, capture: true }
  );
}

export function getLastPointerPos() {
  return lastKnownPointer;
}
