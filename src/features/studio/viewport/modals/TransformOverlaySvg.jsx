"use client";

import React from "react";

function getAxisColor(axisLock, fallback = "#ffffff") {
  if (axisLock === "x") return "#f87171";
  if (axisLock === "y") return "#4ade80";
  if (axisLock === "z") return "#60a5fa";
  return fallback;
}

/**
 * TransformOverlaySvg
 * Renderiza indicadores 2D estilo Blender (cursor virtual e linha tracejada de escala).
 */
export default function TransformOverlaySvg({ scaleInfo, grabInfo }) {
  return (
    <svg
      className={`absolute inset-0 pointer-events-none z-20 w-full h-full overflow-hidden transition-opacity duration-100 ${
        scaleInfo || grabInfo ? "opacity-100 visible" : "opacity-0 invisible"
      }`}
    >
      {scaleInfo && (() => {
        const strokeColor = getAxisColor(scaleInfo.axisLock, "#facc15");
        return (
          <>
            <line
              x1={scaleInfo.centerPos.x}
              y1={scaleInfo.centerPos.y}
              x2={scaleInfo.mousePos.x}
              y2={scaleInfo.mousePos.y}
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeDasharray="4 4"
              opacity="0.85"
            />
            <circle
              cx={scaleInfo.centerPos.x}
              cy={scaleInfo.centerPos.y}
              r="7"
              fill="none"
              stroke={strokeColor}
              strokeWidth="1"
              opacity="0.35"
            />
            <circle
              cx={scaleInfo.centerPos.x}
              cy={scaleInfo.centerPos.y}
              r="3.5"
              fill={strokeColor}
            />
            <g transform={`translate(${scaleInfo.mousePos.x}, ${scaleInfo.mousePos.y})`}>
              <circle
                r="10"
                fill="rgba(0,0,0,0.55)"
                stroke="rgba(255,255,255,0.25)"
                strokeWidth="1"
              />
              <line
                x1="-5.5"
                y1="5.5"
                x2="5.5"
                y2="-5.5"
                stroke={strokeColor}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <polyline
                points="2,-5.5 5.5,-5.5 5.5,-2"
                fill="none"
                stroke={strokeColor}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polyline
                points="-2,5.5 -5.5,5.5 -5.5,2"
                fill="none"
                stroke={strokeColor}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle r="2" fill={strokeColor} />
            </g>
          </>
        );
      })()}

      {grabInfo && (() => {
        const strokeColor = getAxisColor(grabInfo.axisLock, "#ffffff");
        return (
          <g transform={`translate(${grabInfo.mousePos.x}, ${grabInfo.mousePos.y})`}>
            <circle
              r="10"
              fill="rgba(0,0,0,0.55)"
              stroke="rgba(255,255,255,0.25)"
              strokeWidth="1"
            />
            <line
              x1="-8"
              y1="0"
              x2="-3.5"
              y2="0"
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="3.5"
              y1="0"
              x2="8"
              y2="0"
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="0"
              y1="-8"
              x2="0"
              y2="-3.5"
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="0"
              y1="3.5"
              x2="0"
              y2="8"
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <circle r="2" fill={strokeColor} />
          </g>
        );
      })()}
    </svg>
  );
}
