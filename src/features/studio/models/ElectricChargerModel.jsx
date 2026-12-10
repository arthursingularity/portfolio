"use client";

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  getCachedElectricChargerGeometries,
  getChargerControlPanelTexture,
  getChargerFrontLogoTexture,
  getSideLouverVentTexture,
} from "@/three/geometries/electricChargerGeometries";
import { getSharedStandardMaterial } from "@/three/materialCache";

const SIDES = [-1, 1];
const LEG_COORDS = [
  [-0.228, -0.217],
  [0.228, -0.217],
  [-0.228, 0.217],
  [0.228, 0.217],
];

// Inclinação exata do painel de controle frontal (Z: +0.236 -> +0.110, Y: 0.538 -> 0.648)
const PANEL_SLOPE_RAD = -Math.atan2(0.126, 0.11);

/** Fator de altura da caixa amarela do carregador (1 = padrão 0.650 m total; a base cinza permanece fixa). */
export const ALTURA_CARREGADOR = 1.4;

const BASE_YELLOW_BODY_HEIGHT = 0.37; // Y = 0.172 .. 0.542

/**
 * ElectricChargerModel (Carregador Elétrico — Jungheinrich SLT 100 24V 70A)
 * Dimensões métricas exatas:
 * - Comprimento / Profundidade (Z): 0.486 m [-0.243 .. +0.243] (+Z = frente)
 * - Largura (X):                    0.508 m [-0.254 .. +0.254]
 * - Altura (Y):                     0.650 m [ 0.000 .. +0.650]
 */
function ElectricChargerModel({
  bodyColor = "#f4ae00",
  showStand = true,
}) {
  const geos = useMemo(() => getCachedElectricChargerGeometries(), []);

  const yellowShellMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: bodyColor || "#f4ae00",
        roughness: 0.3,
        metalness: 0.14,
      }),
    [bodyColor]
  );

  const standGreyMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#a1a49c",
        roughness: 0.58,
        metalness: 0.42,
      }),
    []
  );

  const darkChassisMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#1e2024",
        roughness: 0.56,
        metalness: 0.34,
      }),
    []
  );

  const panelGreyMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#3f4449",
        roughness: 0.48,
        metalness: 0.16,
      }),
    []
  );

  const rubberCableMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#15171a",
        roughness: 0.78,
        metalness: 0.06,
      }),
    []
  );

  const { controlPanelMat, frontLogoMat, sideLouverMat } = useMemo(() => {
    const panelTex = getChargerControlPanelTexture();
    const logoTex = getChargerFrontLogoTexture();
    const louverTex = getSideLouverVentTexture();

    return {
      controlPanelMat: new THREE.MeshStandardMaterial({
        map: panelTex || null,
        roughness: 0.44,
        metalness: 0.12,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      frontLogoMat: new THREE.MeshStandardMaterial({
        map: logoTex || null,
        transparent: true,
        alphaTest: 0.04,
        roughness: 0.36,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      sideLouverMat: new THREE.MeshStandardMaterial({
        map: louverTex || null,
        roughness: 0.55,
        metalness: 0.28,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    };
  }, []);

  useEffect(() => {
    return () => {
      controlPanelMat.dispose();
      frontLogoMat.dispose();
      sideLouverMat.dispose();
    };
  }, [controlPanelMat, frontLogoMat, sideLouverMat]);

  const cabinetOffsetY = showStand ? 0 : -0.15;
  const heightScale = Math.max(0.4, Number(ALTURA_CARREGADOR) || 1);
  const extraHeight = (heightScale - 1) * BASE_YELLOW_BODY_HEIGHT;
  const rearHousingHeight = 0.478 + extraHeight;
  const rearHousingCenterY = 0.172 + rearHousingHeight / 2;

  return (
    <group position={[0, 0, 0]}>
      {/* ===================================================================== */}
      {/* 1. SUPORTE METÁLICO CINZA DE 4 PÉS EM TUBO QUADRADO (Y: 0.000..0.150) */}
      {/* ===================================================================== */}
      {Boolean(showStand) && (
        <group>
          {/* 4 pés verticais em tubo quadrado cinza apoiados em Y = 0.000 */}
          {LEG_COORDS.map(([lx, lz], idx) => (
            <mesh key={`stand-leg-${idx}`} position={[lx, 0.075, lz]} material={standGreyMat}>
              <boxGeometry args={[0.032, 0.15, 0.032]} />
            </mesh>
          ))}
          {/* Travessas horizontais superiores dianteira e traseira */}
          {[-0.217, 0.217].map((lz, idx) => (
            <mesh key={`stand-bar-z-${idx}`} position={[0, 0.133, lz]} material={standGreyMat}>
              <boxGeometry args={[0.488, 0.034, 0.026]} />
            </mesh>
          ))}
          {/* Travessas horizontais superiores esquerda e direita */}
          {[-0.228, 0.228].map((lx, idx) => (
            <mesh key={`stand-bar-x-${idx}`} position={[lx, 0.133, 0]} material={standGreyMat}>
              <boxGeometry args={[0.026, 0.034, 0.466]} />
            </mesh>
          ))}
        </group>
      )}

      {/* ===================================================================== */}
      {/* 2. GABINETE DO CARREGADOR JUNGHEINRICH SLT 100                        */}
      {/* ===================================================================== */}
      <group position={[0, cabinetOffsetY, 0]}>
        {/* Rodapé / base estrutural preta sob a carenagem amarela (Y = 0.150 .. 0.172) */}
        <mesh position={[0, 0.161, 0]} material={darkChassisMat}>
          <boxGeometry args={[0.494, 0.022, 0.474]} />
        </mesh>

        {/* Carenagem frontal/lateral envolvente amarela escalada a partir da base Y = 0.172 */}
        <group position={[0, 0.172, 0]} scale={[1, heightScale, 1]}>
          <mesh
            position={[0, -0.172, 0]}
            geometry={geos.yellowShellGeo}
            material={yellowShellMat}
          />
        </group>

        {/* Logo frontal inferior direito "JUNGHEINRICH / SLT 100" sem distorção */}
        <mesh position={[0.095, 0.215, 0.2445]} material={frontLogoMat}>
          <planeGeometry args={[0.245, 0.068]} />
        </mesh>

        {/* Fecho inferior lateral da carenagem amarela */}
        {SIDES.map((s) => (
          <mesh
            key={`latch-low-${s}`}
            position={[s * 0.2545, 0.28, -0.082]}
            material={rubberCableMat}
          >
            <boxGeometry args={[0.004, 0.018, 0.008]} />
          </mesh>
        ))}

        {/* Seção superior inclinada (abas amarelas + painel 24V 70A + tampa) sobe intacta com extraHeight */}
        <group position={[0, extraHeight, 0]}>
          {SIDES.map((s) => (
            <group key={`side-cheek-${s}`}>
              <mesh
                position={[s * 0.246, 0, 0]}
                geometry={geos.sideCheekGeo}
                material={yellowShellMat}
              />
              {/* Fecho superior lateral da carenagem amarela */}
              <mesh
                position={[s * 0.2545, 0.53, -0.082]}
                material={rubberCableMat}
              >
                <boxGeometry args={[0.004, 0.018, 0.008]} />
              </mesh>
            </group>
          ))}

          {/* Corpo interno cinza-antracite do painel inclinado superior */}
          <mesh geometry={geos.slopedPanelGeo} material={panelGreyMat} />

          {/* Película gráfica frontal inclinada: "24V 70A" + 3 blocos indicadores + LED ativo + botão */}
          <mesh
            position={[0, 0.5942, 0.1742]}
            rotation={[PANEL_SLOPE_RAD, 0, 0]}
            material={controlPanelMat}
          >
            <planeGeometry args={[0.472, 0.162]} />
          </mesh>

          {/* Tampa superior horizontal entre o painel inclinado e a caixa traseira */}
          <mesh position={[0, 0.648, 0.008]} material={darkChassisMat}>
            <boxGeometry args={[0.478, 0.004, 0.205]} />
          </mesh>
        </group>

        {/* Gabinete traseiro preto fosco acompanha a altura da caixa amarela */}
        <mesh position={[0, rearHousingCenterY, -0.169]} material={darkChassisMat}>
          <boxGeometry args={[0.5, rearHousingHeight, 0.148]} />
        </mesh>

        {/* Aletas horizontais de ventilação nas duas laterais traseiras pretas */}
        {SIDES.map((s) => (
          <mesh
            key={`vent-side-${s}`}
            position={[s * 0.2512, rearHousingCenterY, -0.169]}
            rotation={[0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
            material={sideLouverMat}
          >
            <planeGeometry args={[0.142, rearHousingHeight - 0.01]} />
          </mesh>
        ))}

        {/* Prensa-cabos traseiros e cabos pretos de alimentação/recarga */}
        {[-0.14, 0.14].map((gx, idx) => (
          <mesh
            key={`gland-${idx}`}
            position={[gx, 0.25, -0.24]}
            rotation={[Math.PI / 2, 0, 0]}
            material={rubberCableMat}
          >
            <cylinderGeometry args={[0.014, 0.016, 0.012, 12]} />
          </mesh>
        ))}
        <group position={[0, 0.172, 0]} scale={[1, (0.478 + extraHeight) / 0.478, 1]}>
          <mesh position={[0, -0.172, 0]} geometry={geos.cableGeo} material={rubberCableMat} />
        </group>
      </group>
    </group>
  );
}

export default React.memo(ElectricChargerModel);
