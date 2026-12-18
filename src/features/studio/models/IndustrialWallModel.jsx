"use client";

import React, { useMemo } from "react";
import { getSharedStandardMaterial } from "@/three/materialCache";

export const INDUSTRIAL_WALL_FIXED_COLOR = "#BEC8CA";
export const INDUSTRIAL_WALL_GLASS_COLOR = "#8AB7CB";

export const INDUSTRIAL_WALL_DEFAULTS = {
  columns: 1,
  bayWidth: 1.15,
  height: 2.8,
  depth: 0.16,
  frameWidth: 0.12,
  frameHeight: 0.12,
  bottomPanelHeight: 0.42,
  topPanelHeight: 0.42,
  panelDepth: 0.03,
  glassDepth: 0.016,
  showBottomPanel: true,
  showTopPanel: true,
  frameColor: INDUSTRIAL_WALL_FIXED_COLOR,
  panelColor: INDUSTRIAL_WALL_FIXED_COLOR,
  glassColor: INDUSTRIAL_WALL_GLASS_COLOR,
  glassOpacity: 0.55,
};

/**
 * Calcula as dimensões derivadas e posições Y de cada seção da Parede Industrial.
 */
export function computeIndustrialWallMetrics(props = {}) {
  const columns = Math.min(30, Math.max(1, Math.round(Number(props.columns) || INDUSTRIAL_WALL_DEFAULTS.columns)));
  const bayWidth = Math.max(0.2, Number(props.bayWidth) || INDUSTRIAL_WALL_DEFAULTS.bayWidth);
  const height = Math.max(0.6, Number(props.height) || INDUSTRIAL_WALL_DEFAULTS.height);
  const depth = Math.max(0.04, Number(props.depth) || INDUSTRIAL_WALL_DEFAULTS.depth);
  const frameWidth = Math.max(0.02, Math.min(0.6, Number(props.frameWidth) || INDUSTRIAL_WALL_DEFAULTS.frameWidth));
  const frameHeight = Math.max(0.02, Math.min(0.6, Number(props.frameHeight) || INDUSTRIAL_WALL_DEFAULTS.frameHeight));

  const showBottomPanel = props.showBottomPanel !== false;
  const showTopPanel = props.showTopPanel !== false;

  const rawBottomH = Math.max(0, Number(props.bottomPanelHeight ?? INDUSTRIAL_WALL_DEFAULTS.bottomPanelHeight));
  const rawTopH = Math.max(0, Number(props.topPanelHeight ?? INDUSTRIAL_WALL_DEFAULTS.topPanelHeight));

  const bottomPanelHeight = showBottomPanel ? rawBottomH : 0;
  const topPanelHeight = showTopPanel ? rawTopH : 0;

  const panelDepth = Math.max(0.005, Math.min(depth - 0.005, Number(props.panelDepth) || INDUSTRIAL_WALL_DEFAULTS.panelDepth));
  const glassDepth = Math.max(0.004, Math.min(depth - 0.005, Number(props.glassDepth) || INDUSTRIAL_WALL_DEFAULTS.glassDepth));

  const horizontalBarsCount = 2 + (showBottomPanel ? 1 : 0) + (showTopPanel ? 1 : 0);
  const maxInnerHeight = Math.max(0.1, height - horizontalBarsCount * frameHeight);
  const totalRequestedPanels = bottomPanelHeight + topPanelHeight;

  let effBottomH = bottomPanelHeight;
  let effTopH = topPanelHeight;
  let glassHeight = maxInnerHeight - totalRequestedPanels;

  if (glassHeight < 0.1 && totalRequestedPanels > 0) {
    const availableForPanels = Math.max(0, maxInnerHeight - 0.1);
    const scale = availableForPanels / totalRequestedPanels;
    effBottomH = bottomPanelHeight * scale;
    effTopH = topPanelHeight * scale;
    glassHeight = Math.max(0.1, maxInnerHeight - effBottomH - effTopH);
  }

  const totalWidth = columns * bayWidth + (columns + 1) * frameWidth;

  let cursorY = 0;
  const horizontalBarsY = [];
  horizontalBarsY.push(cursorY + frameHeight / 2);
  cursorY += frameHeight;

  let bottomPanelY = null;
  if (showBottomPanel && effBottomH > 0.001) {
    bottomPanelY = cursorY + effBottomH / 2;
    cursorY += effBottomH;
    horizontalBarsY.push(cursorY + frameHeight / 2);
    cursorY += frameHeight;
  }

  const glassY = cursorY + glassHeight / 2;
  cursorY += glassHeight;

  let topPanelY = null;
  if (showTopPanel && effTopH > 0.001) {
    horizontalBarsY.push(cursorY + frameHeight / 2);
    cursorY += frameHeight;
    topPanelY = cursorY + effTopH / 2;
    cursorY += effTopH;
  }

  horizontalBarsY.push(height - frameHeight / 2);

  return {
    columns,
    bayWidth,
    height,
    depth,
    frameWidth,
    frameHeight,
    panelDepth,
    glassDepth,
    totalWidth,
    showBottomPanel: showBottomPanel && effBottomH > 0.001,
    showTopPanel: showTopPanel && effTopH > 0.001,
    bottomPanelHeight: effBottomH,
    topPanelHeight: effTopH,
    glassHeight,
    bottomPanelY,
    glassY,
    topPanelY,
    horizontalBarsY,
  };
}

function IndustrialWallModel(props) {
  const {
    glassOpacity = INDUSTRIAL_WALL_DEFAULTS.glassOpacity,
  } = props;

  const m = useMemo(() => computeIndustrialWallMetrics(props), [props]);

  const frameMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: INDUSTRIAL_WALL_FIXED_COLOR,
        roughness: 0.62,
        metalness: 0.12,
      }),
    []
  );

  const panelMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: INDUSTRIAL_WALL_FIXED_COLOR,
        roughness: 0.78,
        metalness: 0.08,
      }),
    []
  );

  const clampedOpacity = Math.max(0.1, Math.min(1, Number(glassOpacity) ?? INDUSTRIAL_WALL_DEFAULTS.glassOpacity));
  const glassMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: INDUSTRIAL_WALL_GLASS_COLOR,
        roughness: 0.12,
        metalness: 0.15,
        transparent: true,
        opacity: clampedOpacity,
        depthWrite: false,
      }),
    [clampedOpacity]
  );

  const verticalPostPositions = useMemo(() => {
    const positions = [];
    for (let i = 0; i <= m.columns; i += 1) {
      positions.push(-m.totalWidth / 2 + m.frameWidth / 2 + i * (m.bayWidth + m.frameWidth));
    }
    return positions;
  }, [m.columns, m.totalWidth, m.frameWidth, m.bayWidth]);

  const bayPositionsX = useMemo(() => {
    const positions = [];
    for (let c = 0; c < m.columns; c += 1) {
      positions.push(-m.totalWidth / 2 + m.frameWidth + m.bayWidth / 2 + c * (m.bayWidth + m.frameWidth));
    }
    return positions;
  }, [m.columns, m.totalWidth, m.frameWidth, m.bayWidth]);

  return (
    <group>
      {/* Montantes verticais (bordas e divisórias entre colunas de vidro) */}
      {verticalPostPositions.map((px, idx) => (
        <mesh
          key={`iw-post-${idx}`}
          position={[px, m.height / 2, 0]}
          material={frameMaterial}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[m.frameWidth, m.height, m.depth]} />
        </mesh>
      ))}

      {/* Travessas horizontais */}
      {m.horizontalBarsY.map((py, idx) => (
        <mesh
          key={`iw-bar-${idx}`}
          position={[0, py, 0]}
          material={frameMaterial}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[m.totalWidth, m.frameHeight, m.depth]} />
        </mesh>
      ))}

      {/* Vãos por coluna: fundo inferior, vidro central e fundo superior */}
      {bayPositionsX.map((bx, idx) => (
        <group key={`iw-bay-${idx}`} position={[bx, 0, 0]}>
          {m.showBottomPanel && m.bottomPanelY !== null && (
            <mesh position={[0, m.bottomPanelY, 0]} material={panelMaterial} castShadow receiveShadow>
              <boxGeometry args={[m.bayWidth, m.bottomPanelHeight, m.panelDepth]} />
            </mesh>
          )}

          <mesh position={[0, m.glassY, 0]} material={glassMaterial} renderOrder={1}>
            <boxGeometry args={[m.bayWidth, m.glassHeight, m.glassDepth]} />
          </mesh>

          {m.showTopPanel && m.topPanelY !== null && (
            <mesh position={[0, m.topPanelY, 0]} material={panelMaterial} castShadow receiveShadow>
              <boxGeometry args={[m.bayWidth, m.topPanelHeight, m.panelDepth]} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

export default React.memo(IndustrialWallModel);
