"use client";

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  COUNTERBALANCE_FORKLIFT_DIMENSIONS,
  getCachedCounterbalanceForkliftGeometries,
  getDashboardLcdTexture,
  getIndustrialTireTreadTexture,
  getMastYaleCleanDecalTexture,
  getPillar20UXTexture,
  getSeatBackManualTexture,
  getYaleWordmarkTexture,
  getYellowDirectionPedalTexture,
} from "@/three/geometries/counterbalanceForkliftGeometries";
import { getLiftChainTexture } from "@/three/geometries/electricForkliftGeometries";
import { getSharedStandardMaterial } from "@/three/materialCache";

const SIDES = [-1, 1];
const FORK_XS = [-0.265, 0.265];
// Exatamente 6 barras verticais internas branco-creme na grade de carga (Images 1 & 6)
const BACKREST_BAR_XS = [-0.365, -0.219, -0.073, 0.073, 0.219, 0.365];
// Travessas transversais planas do teto ROPS (baia traseira + visor frontal, Images 1, 2, 5, 6)
const ROOF_REAR_SLAT_ZS = [-1.29, -1.17, -1.05, -0.93, -0.81];
const ROOF_FRONT_SLAT_ZS = [-0.55, -0.45, -0.35, -0.26];
const LUG_ANGLES = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI * 2) / 6);

/** Comprimento útil dos garfos em metros (1.155 m => comprimento total exato 3.442 m). */
export const COMPRIMENTO_GARFO = COUNTERBALANCE_FORKLIFT_DIMENSIONS.defaultForkLength;

/**
 * Roda superelástica industrial Yale com carcaça de ombros arredondados (LatheGeometry),
 * aro creme-marfim côncavo rebaixado, flange externa, cubo preto e 6 parafusos (Images 1, 2, 5, 6).
 */
function IndustrialWheel({
  position,
  side,
  tireGeo,
  width,
  rimRadius,
  hubRadius,
  tireMat,
  rimMat,
  rimShadeMat,
  hubMat,
  lugMat,
}) {
  const halfW = width / 2;
  const lugRingR = (rimRadius * 0.8 + hubRadius) * 0.5;

  return (
    <group position={position}>
      {/* Carcaça arredondada sulcada do pneu maciço (largura externa exata = width) */}
      <mesh geometry={tireGeo} material={tireMat} />

      {/* Aro externo creme-marfim (friso perimetral) */}
      <mesh
        position={[side * (halfW - 0.024), 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={rimMat}
      >
        <cylinderGeometry args={[rimRadius, rimRadius, 0.022, 28]} />
      </mesh>
      {/* Fundo levemente rebaixado do prato côncavo do aro */}
      <mesh
        position={[side * (halfW - 0.02), 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={rimShadeMat}
      >
        <cylinderGeometry args={[rimRadius * 0.8, rimRadius * 0.8, 0.018, 24]} />
      </mesh>
      {/* Face traseira/interna do aro */}
      <mesh
        position={[-side * (halfW - 0.024), 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={rimMat}
      >
        <cylinderGeometry args={[rimRadius * 0.94, rimRadius * 0.94, 0.018, 20]} />
      </mesh>
      {/* Flange e cubo central planetário preto */}
      <mesh
        position={[side * (halfW - 0.014), 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={hubMat}
      >
        <cylinderGeometry args={[hubRadius * 1.12, hubRadius * 1.18, 0.018, 20]} />
      </mesh>
      <mesh
        position={[side * (halfW - 0.01), 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={hubMat}
      >
        <cylinderGeometry args={[hubRadius * 0.8, hubRadius * 0.98, 0.016, 20]} />
      </mesh>
      {/* 6 parafusos/porcas de fixação em anel ao redor do cubo */}
      {LUG_ANGLES.map((angle, idx) => (
        <mesh
          key={`lug-${idx}`}
          position={[
            side * (halfW - 0.01),
            Math.sin(angle) * lugRingR,
            Math.cos(angle) * lugRingR,
          ]}
          rotation={[0, 0, Math.PI / 2]}
          material={lugMat}
        >
          <cylinderGeometry args={[0.01, 0.01, 0.012, 8]} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * CounterbalanceForkliftModel (Empilhadeira Contrabalançada — Yale ERP20UX / 20UX)
 * Calibrada 1:1 com as 6 fotografias de estúdio:
 * Comprimento (Z) = 3.442 m [-1.721 .. +1.721]
 * Largura (X)     = 1.251 m [-0.6255 .. +0.6255]
 * Altura (Y)      = 2.500 m [ 0.000 .. +2.500]
 */
function CounterbalanceForkliftModel({
  bodyColor = "#f0aa1e",
  forkElevation = 0,
}) {
  const geos = useMemo(() => getCachedCounterbalanceForkliftGeometries(), []);

  // Elevação realista de 2 estágios (curso livre inicial + subida da torre interna)
  const safeLift = Math.max(0, Math.min(3.3, Number(forkElevation) || 0));
  const innerMastLift = Math.max(0, safeLift * 0.5);

  // Comprimento paramétrico dos garfos creme-brancos a partir do calcanhar (Z = +0.566)
  const safeForkLength = Math.max(0.6, Number(COMPRIMENTO_GARFO) || 1.155);
  const forkHeelZ = COUNTERBALANCE_FORKLIFT_DIMENSIONS.zForkHeelFront;
  const forkTipLen = 0.42;
  const forkStraightLen = Math.max(0.15, safeForkLength - forkTipLen);
  const forkStraightCenterZ = forkHeelZ + forkStraightLen / 2;
  const forkTipStartZ = forkHeelZ + forkStraightLen;

  // Materiais sólidos calibrados pelas amostras de cor das fotografias
  const yellowBodyMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: bodyColor || "#f0aa1e",
        roughness: 0.28,
        metalness: 0.12,
      }),
    [bodyColor]
  );

  const yellowSeamMat = useMemo(() => {
    const c = new THREE.Color(bodyColor || "#f0aa1e");
    c.multiplyScalar(0.55);
    return getSharedStandardMaterial({
      color: `#${c.getHexString()}`,
      roughness: 0.55,
      metalness: 0.08,
    });
  }, [bodyColor]);

  const knobYellowMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#f4bd18",
        roughness: 0.48,
        metalness: 0.04,
      }),
    []
  );

  const satinBlackMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#17191a",
        roughness: 0.42,
        metalness: 0.32,
      }),
    []
  );

  const dashCharcoalMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#2b2f34",
        roughness: 0.56,
        metalness: 0.14,
      }),
    []
  );

  const rubberMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#1a1c1f",
        roughness: 0.84,
        metalness: 0.04,
      }),
    []
  );

  const seatVinylMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#1e2024",
        roughness: 0.48,
        metalness: 0.06,
      }),
    []
  );

  const greyAccentMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#6b7280",
        roughness: 0.46,
        metalness: 0.28,
      }),
    []
  );

  const creamIvoryMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#e6dfd0",
        roughness: 0.34,
        metalness: 0.16,
      }),
    []
  );

  const creamShadeMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#d8d0be",
        roughness: 0.42,
        metalness: 0.16,
      }),
    []
  );

  const chromeMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#d8dce2",
        roughness: 0.14,
        metalness: 0.9,
      }),
    []
  );

  const redLensMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#d12026",
        roughness: 0.22,
        metalness: 0.08,
      }),
    []
  );

  const amberLensMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#ea6a12",
        roughness: 0.22,
        metalness: 0.06,
      }),
    []
  );

  const usbGreenMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#16a34a",
        roughness: 0.3,
        metalness: 0.05,
      }),
    []
  );

  const clearLensMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#eef2f6",
        roughness: 0.14,
        metalness: 0.14,
      }),
    []
  );

  const mirrorGlassMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#c6d2df",
        roughness: 0.06,
        metalness: 0.94,
      }),
    []
  );

  // Materiais com CanvasTexture procedural
  const {
    tireTreadMat,
    yaleWordmarkMat,
    mastYaleMat,
    pillar20UXMat,
    seatManualMat,
    dashLcdMat,
    yellowPedalMat,
    liftChainMat,
  } = useMemo(() => {
    const treadTex = getIndustrialTireTreadTexture();
    const yaleTex = getYaleWordmarkTexture();
    const mastTex = getMastYaleCleanDecalTexture();
    const uxTex = getPillar20UXTexture();
    const manualTex = getSeatBackManualTexture();
    const lcdTex = getDashboardLcdTexture();
    const pedalTex = getYellowDirectionPedalTexture();
    const chainTex = getLiftChainTexture();

    if (treadTex) {
      treadTex.wrapS = THREE.RepeatWrapping;
      treadTex.wrapT = THREE.RepeatWrapping;
      treadTex.center.set(0.5, 0.5);
      treadTex.rotation = Math.PI / 2;
      treadTex.repeat.set(1, 1.7);
    }
    if (chainTex) {
      chainTex.wrapS = THREE.RepeatWrapping;
      chainTex.wrapT = THREE.RepeatWrapping;
      chainTex.repeat.set(1, 5.5);
    }

    return {
      tireTreadMat: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#cfd3d8"),
        map: treadTex || null,
        roughness: 0.84,
        metalness: 0.05,
      }),
      yaleWordmarkMat: new THREE.MeshStandardMaterial({
        map: yaleTex || null,
        transparent: true,
        alphaTest: 0.04,
        roughness: 0.34,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      mastYaleMat: new THREE.MeshStandardMaterial({
        map: mastTex || null,
        transparent: true,
        alphaTest: 0.04,
        roughness: 0.38,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      pillar20UXMat: new THREE.MeshStandardMaterial({
        map: uxTex || null,
        transparent: true,
        alphaTest: 0.04,
        roughness: 0.38,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      seatManualMat: new THREE.MeshStandardMaterial({
        map: manualTex || null,
        roughness: 0.56,
        metalness: 0.04,
      }),
      dashLcdMat: new THREE.MeshStandardMaterial({
        map: lcdTex || null,
        roughness: 0.25,
        metalness: 0.08,
      }),
      yellowPedalMat: new THREE.MeshStandardMaterial({
        map: pedalTex || null,
        roughness: 0.45,
        metalness: 0.06,
      }),
      liftChainMat: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#c8cdd4"),
        map: chainTex || null,
        roughness: 0.42,
        metalness: 0.66,
      }),
    };
  }, []);

  useEffect(() => {
    return () => {
      tireTreadMat.dispose();
      yaleWordmarkMat.dispose();
      mastYaleMat.dispose();
      pillar20UXMat.dispose();
      seatManualMat.dispose();
      dashLcdMat.dispose();
      yellowPedalMat.dispose();
      liftChainMat.dispose();
    };
  }, [
    tireTreadMat,
    yaleWordmarkMat,
    mastYaleMat,
    pillar20UXMat,
    seatManualMat,
    dashLcdMat,
    yellowPedalMat,
    liftChainMat,
  ]);

  return (
    <group position={[0, 0, 0]}>
      {/* ===================================================================== */}
      {/* 1. QUATRO RODAS SUPERELÁSTICAS + EIXOS (Y = 0, LARGURA EXATA 1.251 m) */}
      {/* ===================================================================== */}
      <group>
        {/* Rodas dianteiras motrizes (R = 0.348, W = 0.220, outer X = ±0.6255 exato!) */}
        {SIDES.map((s) => (
          <IndustrialWheel
            key={`front-wheel-${s}`}
            position={[s * 0.5155, 0.348, 0.16]}
            side={s}
            tireGeo={geos.frontTireGeo}
            width={0.22}
            rimRadius={0.194}
            hubRadius={0.088}
            tireMat={tireTreadMat}
            rimMat={creamIvoryMat}
            rimShadeMat={creamShadeMat}
            hubMat={satinBlackMat}
            lugMat={chromeMat}
          />
        ))}
        {/* Eixo motriz dianteiro */}
        <mesh
          position={[0, 0.348, 0.16]}
          rotation={[0, 0, Math.PI / 2]}
          material={satinBlackMat}
        >
          <cylinderGeometry args={[0.082, 0.082, 0.86, 16]} />
        </mesh>

        {/* Rodas traseiras direcionais (R = 0.275, W = 0.195, Z = -1.405 conforme Image 2!) */}
        {SIDES.map((s) => (
          <IndustrialWheel
            key={`rear-wheel-${s}`}
            position={[s * 0.46, 0.275, -1.405]}
            side={s}
            tireGeo={geos.rearTireGeo}
            width={0.195}
            rimRadius={0.152}
            hubRadius={0.068}
            tireMat={tireTreadMat}
            rimMat={creamIvoryMat}
            rimShadeMat={creamShadeMat}
            hubMat={satinBlackMat}
            lugMat={chromeMat}
          />
        ))}
        {/* Eixo traseiro direcional + mangas de eixo visíveis por baixo (Image 5) */}
        <mesh
          position={[0, 0.275, -1.405]}
          rotation={[0, 0, Math.PI / 2]}
          material={satinBlackMat}
        >
          <cylinderGeometry args={[0.062, 0.062, 0.78, 14]} />
        </mesh>
        <mesh
          position={[0, 0.245, -1.455]}
          rotation={[0, 0, Math.PI / 2]}
          material={greyAccentMat}
        >
          <cylinderGeometry args={[0.018, 0.018, 0.76, 10]} />
        </mesh>
      </group>

      {/* ===================================================================== */}
      {/* 2. CONTRAPESO TRASEIRO, CHASSI AMARELO, VINCOS, VENTILAÇÃO E DEGRAUS  */}
      {/* ===================================================================== */}
      <group>
        {/* Contrapeso traseiro amarelo esculpido Yale (Z traseiro = -1.721 exato, Image 5) */}
        <mesh geometry={geos.counterweightGeo} material={yellowBodyMat} />

        {/* Painel trapezoidal superior traseiro: moldura + fresta + logo "Yale" + refletores vermelhos */}
        <group position={[0, 0.965, -1.701]} rotation={[0.12, Math.PI, 0]}>
          {/* Moldura trapezoidal esculpida (face externa em localZ = +0.015) */}
          <mesh geometry={geos.rearFasciaBezelGeo} material={yellowBodyMat} />

          {/* Fresta horizontal escura acima do logo "Yale" */}
          <mesh position={[0, 0.112, 0.014]} material={rubberMat}>
            <boxGeometry args={[0.5, 0.014, 0.006]} />
          </mesh>

          {/* Logo traseiro preto limpo "Yale" 4mm à frente da moldura (sempre visível em qualquer ângulo) */}
          <mesh position={[0, -0.008, 0.019]} material={yaleWordmarkMat}>
            <planeGeometry args={[0.35, 0.135]} />
          </mesh>

          {/* Refletores/lanternas vermelhas trapezoidais nos dois cantos superiores da moldura */}
          <mesh
            position={[0.342, 0.052, 0.016]}
            geometry={geos.rearReflectorPosGeo}
            material={redLensMat}
          />
          <mesh
            position={[-0.342, 0.052, 0.016]}
            geometry={geos.rearReflectorNegGeo}
            material={redLensMat}
          />
        </group>

        {/* Relevo vertical em "T" do pino de reboque traseiro (Image 5) */}
        <group position={[0, 0.43, -1.714]}>
          {/* Ressalto superior ao redor do pino hexagonal */}
          <mesh position={[0, 0.135, 0.008]} material={yellowBodyMat}>
            <boxGeometry args={[0.26, 0.13, 0.022]} />
          </mesh>
          <mesh position={[0, 0.0, 0.008]} material={yellowBodyMat}>
            <boxGeometry args={[0.11, 0.22, 0.02]} />
          </mesh>
          {/* Rebaixo circular + parafuso hexagonal prateado central (Image 5) */}
          <mesh
            position={[0, 0.135, -0.004]}
            rotation={[Math.PI / 2, 0, 0]}
            material={yellowSeamMat}
          >
            <cylinderGeometry args={[0.044, 0.044, 0.012, 18]} />
          </mesh>
          <mesh
            position={[0, 0.135, -0.012]}
            rotation={[Math.PI / 2, 0, 0]}
            material={chromeMat}
          >
            <cylinderGeometry args={[0.032, 0.032, 0.018, 6]} />
          </mesh>
          {/* Abertura inferior retangular escura com duas orelhas internas de engate */}
          <mesh position={[0, -0.145, 0.018]} material={rubberMat}>
            <boxGeometry args={[0.185, 0.068, 0.042]} />
          </mesh>
          <mesh position={[0, -0.145, 0.0]} material={yellowBodyMat}>
            <boxGeometry args={[0.032, 0.064, 0.028]} />
          </mesh>
          {/* Pequeno selo triangular branco/preto abaixo da abertura (Image 5) */}
          <mesh position={[0, -0.205, 0.012]} rotation={[0, Math.PI, 0]} material={clearLensMat}>
            <circleGeometry args={[0.018, 3]} />
          </mesh>
        </group>

        {/* Painéis laterais amarelos esculpidos com caixas de roda, soleira e ressalto (Images 1, 2, 6) */}
        {SIDES.map((s) => (
          <group key={`side-body-${s}`}>
            <mesh
              position={[s * 0.455, 0, 0]}
              geometry={geos.sideChassisGeo}
              material={yellowBodyMat}
            />
            {/* Ressalto estilizado da porta lateral da bateria */}
            <mesh
              position={[s * 0.532, 0, 0]}
              geometry={geos.sideDoorBulgeGeo}
              material={yellowBodyMat}
            />

            {/* Vinco diagonal característico subindo do degrau (-0.50, 0.51) até a traseira (-1.43, 0.80) */}
            <mesh
              position={[s * 0.54, 0.655, -0.97]}
              rotation={[0.315, 0, 0]}
              material={yellowSeamMat}
            >
              <boxGeometry args={[0.005, 0.01, 0.96]} />
            </mesh>
            {/* Vinco vertical dianteiro da porta da bateria */}
            <mesh position={[s * 0.538, 0.78, -0.508]} material={yellowSeamMat}>
              <boxGeometry args={[0.005, 0.56, 0.008]} />
            </mesh>
            {/* Vinco vertical traseiro dividindo bateria e contrapeso */}
            <mesh position={[s * 0.539, 0.87, -1.43]} material={yellowSeamMat}>
              <boxGeometry args={[0.005, 0.6, 0.008]} />
            </mesh>

            {/* 3 ranhuras inclinadas pretas subindo na direção da traseira (Images 1, 2, 6!) */}
            {[0, 1, 2].map((lIdx) => (
              <mesh
                key={`louver-${lIdx}`}
                position={[s * 0.545, 0.77 + lIdx * 0.036, -1.26]}
                rotation={[0.42, 0, 0]}
                material={rubberMat}
              >
                <boxGeometry args={[0.006, 0.013, 0.135]} />
              </mesh>
            ))}

            {/* Logo lateral preto limpo "Yale" na soleira inferior entre as rodas (Images 1, 2, 6) */}
            <mesh
              position={[s * 0.539, 0.34, -0.84]}
              rotation={[0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
              material={yaleWordmarkMat}
            >
              <planeGeometry args={[0.31, 0.12]} />
            </mesh>

            {/* Tampão circular preto de borracha no para-lama dianteiro lateral (Images 2 & 6!) */}
            <mesh
              position={[s * 0.539, 0.715, -0.115]}
              rotation={[0, 0, Math.PI / 2]}
              material={rubberMat}
            >
              <cylinderGeometry args={[0.028, 0.028, 0.008, 16]} />
            </mesh>

            {/* Tapete preto antiderrapante saliente do degrau de embarque (Images 1, 2, 6) */}
            <mesh position={[s * 0.452, 0.504, -0.345]} material={rubberMat}>
              <boxGeometry args={[0.18, 0.022, 0.31]} />
            </mesh>
          </group>
        ))}

        {/* Corpo central amarelo da bateria sob o banco + rebaixo do assento (Image 3) */}
        <mesh geometry={geos.centerHoodGeo} material={yellowBodyMat} />
        <mesh position={[0, 1.21, -1.04]} material={yellowSeamMat}>
          <boxGeometry args={[0.62, 0.012, 0.58]} />
        </mesh>
        {/* Parafusos/dobradiça prateada no canto traseiro do capô (Image 3) */}
        {SIDES.map((s) => (
          <mesh
            key={`hood-bolt-${s}`}
            position={[s * 0.36, 1.212, -1.35]}
            material={chromeMat}
          >
            <boxGeometry args={[0.055, 0.012, 0.042]} />
          </mesh>
        ))}

        {/* Longarina inferior do chassi + assoalho estriado preto do operador */}
        <mesh position={[0, 0.27, -0.62]} material={satinBlackMat}>
          <boxGeometry args={[0.84, 0.18, 1.72]} />
        </mesh>
        <mesh position={[0, 0.525, -0.2]} rotation={[-0.14, 0, 0]} material={rubberMat}>
          <boxGeometry args={[0.8, 0.028, 0.64]} />
        </mesh>
        {/* Frisos antiderrapantes no tapete do assoalho (Image 2) */}
        {[-0.4, -0.32, -0.24, -0.16, -0.08].map((mz, idx) => (
          <mesh key={`mat-rib-${idx}`} position={[0, 0.54 + (mz + 0.4) * 0.14, mz]} material={dashCharcoalMat}>
            <boxGeometry args={[0.76, 0.01, 0.022]} />
          </mesh>
        ))}

        {/* Antepara frontal preta vertical/inclinada atrás da torre (Images 1 & 6) */}
        <mesh position={[0, 1.03, 0.085]} material={satinBlackMat}>
          <boxGeometry args={[0.84, 0.6, 0.24]} />
        </mesh>
        {/* Ponte amarela inferior entre os para-lamas dianteiros */}
        <mesh position={[0, 0.725, 0.22]} material={yellowBodyMat}>
          <boxGeometry args={[0.92, 0.1, 0.36]} />
        </mesh>

        {/* Cilindros hidráulicos de inclinação com hastes cromadas expostas (Images 1, 2, 6) */}
        {SIDES.map((s) => (
          <group key={`tilt-cyl-${s}`} position={[s * 0.355, 0.805, 0.2]}>
            {/* Camisa preta saindo do chassi */}
            <mesh position={[0, -0.02, -0.05]} rotation={[Math.PI / 2 - 0.16, 0, 0]} material={satinBlackMat}>
              <cylinderGeometry args={[0.036, 0.036, 0.18, 14]} />
            </mesh>
            {/* Haste cromada brilhante exposta */}
            <mesh position={[0, 0.008, 0.1]} rotation={[Math.PI / 2 - 0.16, 0, 0]} material={chromeMat}>
              <cylinderGeometry args={[0.018, 0.018, 0.2, 14]} />
            </mesh>
            {/* Olhal / manilha preta aparafusada na lateral da torre */}
            <mesh position={[0, 0.022, 0.195]} material={satinBlackMat}>
              <boxGeometry args={[0.052, 0.086, 0.072]} />
            </mesh>
            <mesh
              position={[0, 0.022, 0.205]}
              rotation={[0, 0, Math.PI / 2]}
              material={chromeMat}
            >
              <cylinderGeometry args={[0.016, 0.016, 0.06, 12]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ===================================================================== */}
      {/* 3. ASSENTO DE SUSPENSÃO ANATÔMICO DETALHADO (1:1 DA IMAGE 3 & 5)      */}
      {/* ===================================================================== */}
      <group position={[0, 1.21, -0.96]}>
        {/* Trilhos metálicos inferiores de deslizamento */}
        {SIDES.map((s) => (
          <mesh key={`seat-rail-${s}`} position={[s * 0.18, 0.015, 0]} material={satinBlackMat}>
            <boxGeometry args={[0.032, 0.028, 0.44]} />
          </mesh>
        ))}
        {/* Alavanca frontal em arco de ajuste longitudinal (Image 3) */}
        <mesh position={[0.08, 0.025, 0.25]} rotation={[0, 0, Math.PI / 2]} material={satinBlackMat}>
          <cylinderGeometry args={[0.008, 0.008, 0.28, 10]} />
        </mesh>

        {/* Sanfona de suspensão em borracha preta com 3 gomos escalonados (Image 3) */}
        {[0, 1, 2].map((pIdx) => (
          <mesh
            key={`pleat-${pIdx}`}
            position={[0, 0.048 + pIdx * 0.034, -0.01]}
            scale={[1 - pIdx * 0.025, 1, 1 - pIdx * 0.02]}
            geometry={geos.bootPleatGeo}
            material={rubberMat}
          />
        ))}

        {/* Manípulo frontal redondo de ajuste de peso do operador (Image 3) */}
        <mesh position={[0, 0.145, 0.235]} rotation={[Math.PI / 2, 0, 0]} material={satinBlackMat}>
          <cylinderGeometry args={[0.032, 0.028, 0.055, 16]} />
        </mesh>
        <mesh position={[0, 0.145, 0.264]} material={clearLensMat}>
          <circleGeometry args={[0.008, 12]} />
        </mesh>

        {/* Almofada anatômica plump em vinil preto */}
        <mesh position={[0, 0.175, 0.01]} geometry={geos.seatCushionGeo} material={seatVinylMat} />

        {/* Tambores articulados laterais do encosto + fivela VERMELHA do cinto + alavanca reclinar */}
        {SIDES.map((s) => (
          <mesh
            key={`seat-drum-${s}`}
            position={[s * 0.248, 0.225, -0.155]}
            rotation={[0, 0, Math.PI / 2]}
            material={seatVinylMat}
          >
            <cylinderGeometry args={[0.068, 0.068, 0.052, 16]} />
          </mesh>
        ))}
        {/* Botão vermelho brilhante da fivela do cinto de segurança no lado esquerdo (Image 3!) */}
        <mesh position={[0.255, 0.238, -0.105]} rotation={[0.35, 0, 0]} material={redLensMat}>
          <boxGeometry args={[0.028, 0.048, 0.022]} />
        </mesh>
        {/* Alavanca preta de reclinação do encosto logo abaixo da fivela */}
        <mesh position={[0.255, 0.132, -0.085]} rotation={[0.45, 0, 0]} material={dashCharcoalMat}>
          <boxGeometry args={[0.022, 0.028, 0.095]} />
        </mesh>

        {/* Encosto anatômico trapezoidal (topo em Y = 1.21 + 0.40 + 0.24 = 1.85 m, Image 2, 3, 5) */}
        <mesh
          position={[0, 0.415, -0.205]}
          rotation={[-0.2, 0, 0]}
          geometry={geos.seatBackGeo}
          material={seatVinylMat}
        />
        {/* Bolso/placa preta limpa do manual do operador nas costas do encosto (Image 5) */}
        <mesh
          position={[0, 0.43, -0.264]}
          rotation={[-0.2, Math.PI, 0]}
          material={seatManualMat}
        >
          <planeGeometry args={[0.21, 0.26]} />
        </mesh>

        {/* Apoios de braço horizontais espessos acolchoados com regulador cinza inferior (Image 3!) */}
        {SIDES.map((s) => (
          <group key={`thick-armrest-${s}`} position={[s * 0.268, 0.365, -0.165]}>
            <mesh geometry={geos.armrestGeo} material={seatVinylMat} />
            {/* Roda/barra cinza texturizada de regulagem sob a ponta externa do apoio */}
            <mesh position={[s * 0.015, -0.028, 0.13]} material={greyAccentMat}>
              <boxGeometry args={[0.036, 0.02, 0.095]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ===================================================================== */}
      {/* 4. PAINEL, VOLANTE 2 RAIOS, ALAVANCAS, E-STOP, LCD E PEDAIS (IMAGE 4) */}
      {/* ===================================================================== */}
      <group>
        {/* Ponte horizontal cinza-carvão do painel de instrumentos de coluna a coluna (Image 4) */}
        <mesh position={[0, 1.32, 0.04]} rotation={[-0.26, 0, 0]} material={dashCharcoalMat}>
          <boxGeometry args={[0.84, 0.135, 0.22]} />
        </mesh>

        {/* Extrema esquerda (+X): tampa do porta-objetos/fusíveis + freio de mão vertical (Image 4) */}
        <mesh position={[0.355, 1.385, 0.025]} rotation={[-0.26, 0, 0]} material={rubberMat}>
          <boxGeometry args={[0.1, 0.018, 0.11]} />
        </mesh>
        <mesh position={[0.355, 1.396, 0.02]} rotation={[-0.26, 0, 0]} material={knobYellowMat}>
          <boxGeometry args={[0.038, 0.004, 0.024]} />
        </mesh>
        {/* Moldura em U e alavanca vertical do freio de estacionamento */}
        <mesh position={[0.265, 1.405, 0.01]} rotation={[-0.22, 0, 0]} material={satinBlackMat}>
          <boxGeometry args={[0.078, 0.055, 0.145]} />
        </mesh>
        <mesh position={[0.265, 1.545, -0.005]} rotation={[-0.1, 0, 0]} material={rubberMat}>
          <cylinderGeometry args={[0.018, 0.016, 0.22, 12]} />
        </mesh>
        <mesh position={[0.265, 1.658, -0.016]} material={satinBlackMat}>
          <cylinderGeometry args={[0.009, 0.009, 0.016, 10]} />
        </mesh>

        {/* Centro-direita (-X): banco de 4 interruptores (USB verde), E-Stop vermelho, 12V, LCD e porta-copos */}
        {/* Moldura dos 4 rockers voltada para cima e para o operador (-Z) */}
        <mesh position={[-0.075, 1.392, 0.015]} rotation={[0.72, Math.PI, 0]} material={satinBlackMat}>
          <boxGeometry args={[0.102, 0.052, 0.012]} />
        </mesh>
        {/* Tecla USB verde iluminada (mais à esquerda do bloco na visão do operador = +X relativo) */}
        <mesh position={[-0.038, 1.396, 0.01]} rotation={[0.72, Math.PI, 0]} material={usbGreenMat}>
          <boxGeometry args={[0.02, 0.038, 0.014]} />
        </mesh>
        {/* 3 teclas cegas cinza-escuras */}
        {[-0.063, -0.088, -0.113].map((rx, idx) => (
          <mesh
            key={`rocker-${idx}`}
            position={[rx, 1.394, 0.011]}
            rotation={[0.72, Math.PI, 0]}
            material={dashCharcoalMat}
          >
            <boxGeometry args={[0.02, 0.038, 0.01]} />
          </mesh>
        ))}

        {/* Botão cogumelo VERMELHO redondo de parada de emergência (E-Stop, Image 4!) */}
        <mesh position={[-0.048, 1.352, -0.038]} rotation={[-0.72, 0, 0]} material={redLensMat}>
          <cylinderGeometry args={[0.024, 0.02, 0.026, 18]} />
        </mesh>
        {/* Tomada auxiliar 12V com tampa preta ao lado do E-Stop */}
        <mesh position={[-0.1, 1.35, -0.038]} rotation={[-0.72, 0, 0]} material={satinBlackMat}>
          <cylinderGeometry args={[0.019, 0.019, 0.016, 14]} />
        </mesh>

        {/* Display LCD multifuncional azul-prata voltado diretamente para o operador (-Z, +Y) */}
        <mesh position={[-0.22, 1.375, -0.018]} rotation={[0.85, Math.PI, 0]} material={dashLcdMat}>
          <planeGeometry args={[0.155, 0.09]} />
        </mesh>

        {/* Porta-copos cilíndrico moldado na extrema direita do painel (Image 4!) */}
        <mesh position={[-0.355, 1.402, 0.01]} material={dashCharcoalMat}>
          <cylinderGeometry args={[0.048, 0.044, 0.065, 18]} />
        </mesh>
        <mesh position={[-0.355, 1.432, 0.01]} material={rubberMat}>
          <cylinderGeometry args={[0.038, 0.036, 0.012, 16]} />
        </mesh>

        {/* Coluna de direção inclinada + chave + haste de farol + VOLANTE 2 RAIOS (Image 4!) */}
        <group position={[0.1, 0.62, 0.06]}>
          {/* Carena cônica da coluna */}
          <mesh position={[0, 0.44, -0.22]} rotation={[-0.5, 0, 0]} material={dashCharcoalMat}>
            <boxGeometry args={[0.175, 0.88, 0.165]} />
          </mesh>
          {/* Cilindro de ignição + chave pendurada no lado direito da coluna (Image 2 & 4) */}
          <mesh position={[-0.095, 0.68, -0.31]} rotation={[0, 0, Math.PI / 2]} material={greyAccentMat}>
            <cylinderGeometry args={[0.014, 0.014, 0.025, 12]} />
          </mesh>
          <mesh position={[-0.112, 0.648, -0.315]} rotation={[0.15, 0, 0.2]} material={rubberMat}>
            <boxGeometry args={[0.012, 0.048, 0.028]} />
          </mesh>
          {/* Haste de seta / faróis saindo para a direita */}
          <mesh position={[-0.115, 0.83, -0.34]} rotation={[0, 0, -1.25]} material={rubberMat}>
            <cylinderGeometry args={[0.011, 0.008, 0.145, 10]} />
          </mesh>

          {/* Volante de direção de 2 RAIOS trapezoidais + cubo escudo + manípulo 2h (Image 4!) */}
          <group position={[0, 0.91, -0.45]} rotation={[1.04, 0, 0]}>
            <mesh material={rubberMat}>
              <torusGeometry args={[0.168, 0.02, 14, 32]} />
            </mesh>
            {/* Cubo escudo largo central */}
            <mesh position={[0, -0.01, 0.012]} material={dashCharcoalMat}>
              <boxGeometry args={[0.115, 0.098, 0.056]} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.028]} material={dashCharcoalMat}>
              <cylinderGeometry args={[0.046, 0.05, 0.024, 18]} />
            </mesh>
            {/* 2 raios horizontais largos levemente elevados (estilo exato da Image 4) */}
            {SIDES.map((s) => (
              <mesh
                key={`spoke2-${s}`}
                position={[s * 0.098, 0.022, 0.004]}
                rotation={[0, 0, s * 0.34]}
                material={rubberMat}
              >
                <boxGeometry args={[0.125, 0.042, 0.022]} />
              </mesh>
            ))}
            {/* Manípulo giratório preto brilhante (posição 2 horas visto pelo operador = -X) */}
            <mesh position={[-0.115, 0.118, 0.045]} rotation={[Math.PI / 2, 0, 0]} material={satinBlackMat}>
              <sphereGeometry args={[0.028, 14, 14]} />
            </mesh>
            <mesh position={[-0.115, 0.118, 0.02]} rotation={[Math.PI / 2, 0, 0]} material={satinBlackMat}>
              <cylinderGeometry args={[0.013, 0.015, 0.036, 10]} />
            </mesh>
          </group>
        </group>

        {/* 3 alavancas hidráulicas pretas com manoplas pretas + pastilhas AMARELAS (Images 2, 3, 4!) */}
        <group position={[-0.31, 0.92, -0.42]}>
          {/* Coifa preta na base das alavancas */}
          <mesh position={[0, 0.06, 0]} material={rubberMat}>
            <boxGeometry args={[0.155, 0.14, 0.12]} />
          </mesh>
          {[0.048, 0, -0.048].map((lx, idx) => (
            <group
              key={`hyd-lever-${idx}`}
              position={[lx, 0.12, 0]}
              rotation={[0.42 + idx * 0.04, 0, -0.06]}
            >
              <mesh position={[0, 0.24, 0]} material={satinBlackMat}>
                <cylinderGeometry args={[0.0075, 0.0085, 0.48, 10]} />
              </mesh>
              {/* Corpo preto cilíndrico anatômico da manopla */}
              <mesh position={[0, 0.495, -0.006]} rotation={[0.25, 0, 0]} material={rubberMat}>
                <cylinderGeometry args={[0.019, 0.016, 0.068, 12]} />
              </mesh>
              {/* Pastilha/tampa circular amarela texturizada característica (Image 3 & 4!) */}
              <mesh position={[0, 0.51, -0.022]} rotation={[Math.PI / 2 + 0.25, 0, 0]} material={knobYellowMat}>
                <cylinderGeometry args={[0.015, 0.015, 0.01, 12]} />
              </mesh>
              <mesh position={[0, 0.531, 0.002]} rotation={[0.25, 0, 0]} material={knobYellowMat}>
                <cylinderGeometry args={[0.015, 0.015, 0.008, 12]} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Pedais do assoalho: freio largo preto ("STOP") + pedal duplo AMARELO com setas (Image 4!) */}
        <mesh position={[0.06, 0.615, -0.03]} rotation={[-0.62, 0, 0]} material={rubberMat}>
          <boxGeometry args={[0.125, 0.024, 0.11]} />
        </mesh>
        <group position={[-0.095, 0.61, -0.04]} rotation={[-0.64, 0, 0]}>
          <mesh material={knobYellowMat}>
            <boxGeometry args={[0.135, 0.022, 0.105]} />
          </mesh>
          <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, Math.PI]} material={yellowPedalMat}>
            <planeGeometry args={[0.13, 0.1]} />
          </mesh>
        </group>
      </group>

      {/* ===================================================================== */}
      {/* 5. GRADE SUPERIOR (ROPS), VISOR FRONTAL EM BALANÇO, 3 ESPELHOS E LUZES*/}
      {/*    Topo das setas dianteiras e giroflex traseiro = 2.500 m EXATO!     */}
      {/* ===================================================================== */}
      <group>
        {/* Arcos tubulares contínuos pretos ROPS (Image 1, 2, 5, 6) */}
        {SIDES.map((s) => (
          <group key={`rops-arch-${s}`}>
            <mesh
              position={[s * 0.435, 0, 0]}
              geometry={geos.ropsArchGeo}
              material={satinBlackMat}
            />
            {/* Aba lateral em chapa preta do visor frontal em balanço (Image 2 & 6!) */}
            <mesh
              position={[s * 0.432, 0, 0]}
              geometry={geos.ropsVisorCheekGeo}
              material={satinBlackMat}
            />
            {/* Reforço retangular plano da coluna traseira vertical + letreiro amarelo "20UX" */}
            <mesh position={[s * 0.435, 1.77, -1.39]} material={satinBlackMat}>
              <boxGeometry args={[0.068, 1.24, 0.072]} />
            </mesh>
            <mesh
              position={[s * 0.471, 1.88, -1.39]}
              rotation={[0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
              material={pillar20UXMat}
            >
              <planeGeometry args={[0.06, 0.22]} />
            </mesh>

            {/* Conjunto óptico frontal na ponta do visor em balanço (Image 1, 2, 6!) */}
            <group position={[s * 0.425, 2.38, -0.145]}>
              {/* Seta âmbar superior (topo em 2.38 + 0.075 + 0.045 = 2.500 m exato!) */}
              <mesh position={[0, 0.075, -0.008]} material={satinBlackMat}>
                <boxGeometry args={[0.056, 0.09, 0.048]} />
              </mesh>
              <mesh position={[0, 0.075, 0.018]} material={amberLensMat}>
                <boxGeometry args={[0.048, 0.078, 0.014]} />
              </mesh>
              {/* Farol LED quadrado pendurado abaixo com grade tubular protetora */}
              <mesh position={[0, -0.072, 0.0]} material={satinBlackMat}>
                <boxGeometry args={[0.088, 0.092, 0.058]} />
              </mesh>
              <mesh position={[0, -0.072, 0.032]} material={clearLensMat}>
                <boxGeometry args={[0.072, 0.074, 0.008]} />
              </mesh>
              {/* Gaiola fina de proteção do farol */}
              {[-0.052, 0.052].map((cx, idx) => (
                <mesh key={`cage-v-${idx}`} position={[cx, -0.072, 0.01]} material={satinBlackMat}>
                  <boxGeometry args={[0.007, 0.118, 0.078]} />
                </mesh>
              ))}
              <mesh position={[0, -0.13, 0.01]} material={satinBlackMat}>
                <boxGeometry args={[0.112, 0.007, 0.078]} />
              </mesh>
            </group>

            {/* Espelhos retrovisores laterais (esquerdo E direito, visíveis em Image 1, 2, 5, 6!) */}
            <group position={[s * 0.42, 2.02, -0.275]} rotation={[0.08, s * 0.28, 0]}>
              <mesh material={satinBlackMat}>
                <boxGeometry args={[0.105, 0.175, 0.034]} />
              </mesh>
              <mesh position={[0, 0, -0.019]} material={mirrorGlassMat}>
                <boxGeometry args={[0.092, 0.16, 0.005]} />
              </mesh>
              {/* Haste de fixação na coluna ROPS */}
              <mesh position={[s * 0.025, 0.085, 0.045]} rotation={[0.7, 0, 0]} material={satinBlackMat}>
                <cylinderGeometry args={[0.007, 0.007, 0.12, 8]} />
              </mesh>
            </group>
          </group>
        ))}

        {/* Espelho convexo panorâmico meia-lua suspenso sob o teto (Image 1, 5, 6!) */}
        <group position={[-0.17, 2.22, -0.38]}>
          <mesh position={[0, 0.11, 0]} material={chromeMat}>
            <cylinderGeometry args={[0.006, 0.006, 0.18, 8]} />
          </mesh>
          <mesh rotation={[0.45, Math.PI, 0]} scale={[1.35, 0.72, 0.45]} material={satinBlackMat}>
            <sphereGeometry args={[0.095, 18, 12]} />
          </mesh>
          <mesh position={[0, -0.005, -0.028]} rotation={[0.45, Math.PI, 0]} scale={[1.25, 0.65, 0.25]} material={mirrorGlassMat}>
            <sphereGeometry args={[0.092, 18, 12]} />
          </mesh>
        </group>

        {/* Alça ergonômica curva de embarque na coluna dianteira esquerda (+X, Image 2 & 6!) */}
        <mesh position={[0.435, 1.76, -0.17]} geometry={geos.grabHandleGeo} material={rubberMat} />

        {/* Travessas transversais principais do teto ROPS */}
        <mesh position={[0, 2.405, -1.405]} material={satinBlackMat}>
          <boxGeometry args={[0.93, 0.06, 0.072]} />
        </mesh>
        <mesh position={[0, 2.385, -0.68]} material={satinBlackMat}>
          <boxGeometry args={[0.88, 0.055, 0.065]} />
        </mesh>
        <mesh position={[0, 2.405, -0.195]} material={satinBlackMat}>
          <boxGeometry args={[0.88, 0.056, 0.048]} />
        </mesh>

        {/* Longarinas laterais internas e aletas TRANSVERSAIS da grade do teto (Image 1, 2, 5, 6!) */}
        {ROOF_REAR_SLAT_ZS.map((sz, idx) => (
          <mesh key={`roof-r-${idx}`} position={[0, 2.39, sz]} rotation={[0.18, 0, 0]} material={satinBlackMat}>
            <boxGeometry args={[0.84, 0.042, 0.012]} />
          </mesh>
        ))}
        {ROOF_FRONT_SLAT_ZS.map((sz, idx) => (
          <mesh key={`roof-f-${idx}`} position={[0, 2.385, sz]} rotation={[-0.28, 0, 0]} material={satinBlackMat}>
            <boxGeometry args={[0.84, 0.046, 0.012]} />
          </mesh>
        ))}

        {/* Lanternas traseiras LED tri-color: Âmbar externo | Vermelho meio | Branco interno (Image 5!) */}
        {SIDES.map((s) => (
          <group key={`tail-light-${s}`} position={[s * 0.285, 2.455, -1.415]}>
            <mesh material={satinBlackMat}>
              <boxGeometry args={[0.255, 0.056, 0.048]} />
            </mesh>
            {/* Ré branca (interna, mais perto do centro) */}
            <mesh position={[-s * 0.078, 0, -0.025]} material={clearLensMat}>
              <boxGeometry args={[0.076, 0.042, 0.006]} />
            </mesh>
            {/* Freio vermelho (meio) */}
            <mesh position={[0, 0, -0.025]} material={redLensMat}>
              <boxGeometry args={[0.078, 0.042, 0.006]} />
            </mesh>
            {/* Seta âmbar (externa, na ponta) */}
            <mesh position={[s * 0.078, 0, -0.025]} material={amberLensMat}>
              <boxGeometry args={[0.076, 0.042, 0.006]} />
            </mesh>
          </group>
        ))}

        {/* Giroflex compacto âmbar central traseiro (topo em Y = 2.500 m EXATO, Image 5!) */}
        <group position={[0, 2.405, -1.42]}>
          <mesh position={[0, 0.026, 0]} material={satinBlackMat}>
            <cylinderGeometry args={[0.04, 0.044, 0.052, 18]} />
          </mesh>
          <mesh position={[0, 0.073, 0]} material={amberLensMat}>
            <cylinderGeometry args={[0.036, 0.04, 0.044, 18]} />
          </mesh>
        </group>
      </group>

      {/* ===================================================================== */}
      {/* 6. TORRE PRETA WIDE-VIEW DUPLEX (Y = 2.285 m, 91.4% DA ALTURA, IMG 2) */}
      {/* ===================================================================== */}
      <group>
        {/* Colunas externas fixas (X = ±0.34, Z = +0.28 .. +0.46) */}
        {SIDES.map((s) => (
          <group key={`mast-outer-${s}`}>
            {/* Alma lateral externa */}
            <mesh position={[s * 0.345, 1.24, 0.37]} material={satinBlackMat}>
              <boxGeometry args={[0.024, 2.09, 0.18]} />
            </mesh>
            {/* Aba frontal */}
            <mesh position={[s * 0.318, 1.24, 0.448]} material={satinBlackMat}>
              <boxGeometry args={[0.072, 2.09, 0.024]} />
            </mesh>
            {/* Aba traseira */}
            <mesh position={[s * 0.318, 1.24, 0.292]} material={satinBlackMat}>
              <boxGeometry args={[0.072, 2.09, 0.024]} />
            </mesh>
            {/* Suporte / braço superior traseiro dos cilindros hidráulicos (Image 2) */}
            <mesh position={[s * 0.31, 2.13, 0.22]} material={satinBlackMat}>
              <boxGeometry args={[0.052, 0.24, 0.12]} />
            </mesh>
            {/* Cilindro hidráulico vertical traseiro esquerdo/direito (visão ampla central, Image 4 & 5!) */}
            <mesh position={[s * 0.24, 1.18, 0.235]} material={satinBlackMat}>
              <cylinderGeometry args={[0.034, 0.036, 1.92, 16]} />
            </mesh>
            {/* Decalque vertical amarelo limpo "Yale" + triângulo superior + aviso vermelho (Images 1, 2, 6!) */}
            <mesh
              position={[s * 0.359, 1.48, 0.375]}
              rotation={[0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
              material={mastYaleMat}
            >
              <planeGeometry args={[0.165, 1.56]} />
            </mesh>
          </group>
        ))}

        {/* Colar / abraçadeira retangular envolvente intermediária da torre (Images 2 & 6) */}
        <mesh position={[0, 1.02, 0.34]} material={satinBlackMat}>
          <boxGeometry args={[0.72, 0.105, 0.25]} />
        </mesh>
        {/* Travessa base inferior da torre */}
        <mesh position={[0, 0.32, 0.36]} material={satinBlackMat}>
          <boxGeometry args={[0.64, 0.11, 0.16]} />
        </mesh>
        {/* Travessa superior chanfrada traseira + pequeno selo de aviso central (Image 5) */}
        <mesh position={[0, 2.24, 0.34]} material={satinBlackMat}>
          <boxGeometry args={[0.69, 0.088, 0.13]} />
        </mesh>
        <mesh position={[0, 2.24, 0.273]} rotation={[0, Math.PI, 0]} material={clearLensMat}>
          <planeGeometry args={[0.085, 0.036]} />
        </mesh>
        <mesh position={[0.02, 2.24, 0.272]} rotation={[0, Math.PI, 0]} material={redLensMat}>
          <circleGeometry args={[0.012, 3]} />
        </mesh>

        {/* Estágio interno telescópico + roldanas superiores + correntes duplas articuladas */}
        <group position={[0, innerMastLift, 0]}>
          {SIDES.map((s) => (
            <group key={`mast-inner-${s}`}>
              <mesh position={[s * 0.268, 1.24, 0.385]} material={dashCharcoalMat}>
                <boxGeometry args={[0.048, 2.02, 0.135]} />
              </mesh>
              {/* Roldana superior sulcada da corrente */}
              <mesh
                position={[s * 0.215, 2.13, 0.405]}
                rotation={[0, 0, Math.PI / 2]}
                material={satinBlackMat}
              >
                <cylinderGeometry args={[0.056, 0.056, 0.038, 18]} />
              </mesh>
              {/* Corrente de elos pesada visível nas laterais da janela (Images 1 & 4!) */}
              <mesh position={[s * 0.215, 1.19, 0.438]} material={liftChainMat}>
                <boxGeometry args={[0.036, 1.88, 0.016]} />
              </mesh>
            </group>
          ))}
          {/* Travessa superior da torre interna */}
          <mesh position={[0, 2.19, 0.38]} material={satinBlackMat}>
            <boxGeometry args={[0.51, 0.072, 0.088]} />
          </mesh>
        </group>
      </group>

      {/* ===================================================================== */}
      {/* 7. PORTA-GARFOS PRETO, GRADE 6 BARRAS E GARFOS TOTALMENTE CREME-MARFIM*/}
      {/*    Ponta dos garfos em Z = +1.721 m EXATO (Images 1, 2, 6!)           */}
      {/* ===================================================================== */}
      <group position={[0, safeLift, 0]}>
        {/* Quadro preto ITA do porta-garfos */}
        <mesh position={[0, 0.565, 0.505]} material={satinBlackMat}>
          <boxGeometry args={[1.03, 0.11, 0.048]} />
        </mesh>
        <mesh position={[0, 0.215, 0.505]} material={satinBlackMat}>
          <boxGeometry args={[1.03, 0.092, 0.048]} />
        </mesh>
        {SIDES.map((s) => (
          <group key={`carriage-side-${s}`}>
            <mesh position={[s * 0.455, 0.39, 0.505]} material={satinBlackMat}>
              <boxGeometry args={[0.115, 0.28, 0.048]} />
            </mesh>
            {/* Flange lateral creme da grade de carga descendo com 3 parafusos prateados (Images 2 & 6!) */}
            <mesh position={[s * 0.525, 0.41, 0.528]} material={creamIvoryMat}>
              <boxGeometry args={[0.028, 0.49, 0.042]} />
            </mesh>
            {[0.25, 0.39, 0.52].map((by, idx) => (
              <mesh
                key={`cb-bolt-${idx}`}
                position={[s * 0.541, by, 0.532]}
                rotation={[0, 0, Math.PI / 2]}
                material={chromeMat}
              >
                <cylinderGeometry args={[0.008, 0.008, 0.01, 8]} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Conexão hidráulica cromada central atrás do porta-garfos (Image 1) */}
        <mesh position={[-0.08, 0.3, 0.465]} material={chromeMat}>
          <cylinderGeometry args={[0.018, 0.018, 0.16, 12]} />
        </mesh>
        <mesh position={[-0.02, 0.58, 0.47]} rotation={[0, 0, Math.PI / 2]} material={rubberMat}>
          <cylinderGeometry args={[0.011, 0.011, 0.28, 8]} />
        </mesh>

        {/* Grade de carga branco-creme em "U" invertido (topo em Y = 1.220 m, nivelado com capô!) */}
        <mesh
          position={[0, 0.655, 0.528]}
          geometry={geos.loadBackrestGeo}
          material={creamIvoryMat}
        />
        {/* 6 barras verticais internas planas e largas branco-creme (contadas em Images 1 & 6!) */}
        {BACKREST_BAR_XS.map((bx, idx) => (
          <mesh key={`backrest-bar-${idx}`} position={[bx, 0.965, 0.528]} material={creamIvoryMat}>
            <boxGeometry args={[0.036, 0.475, 0.018]} />
          </mesh>
        ))}

        {/* Dois garfos forjados 100% em creme-marfim (haste + calcanhar + lâmina + ponta, Images 1, 2, 6!) */}
        {FORK_XS.map((fx, idx) => (
          <group key={`cb-fork-${idx}`} position={[fx, 0, 0]}>
            {/* Haste vertical creme-marfim */}
            <mesh position={[0, 0.34, forkHeelZ]} material={creamIvoryMat}>
              <boxGeometry args={[0.122, 0.58, 0.042]} />
            </mesh>
            {/* Pino/trava superior do garfo */}
            <mesh position={[0, 0.642, forkHeelZ - 0.008]} material={greyAccentMat}>
              <cylinderGeometry args={[0.012, 0.012, 0.028, 10]} />
            </mesh>
            {/* Gancho traseiro acoplado à barra ITA */}
            <mesh position={[0, 0.59, forkHeelZ - 0.025]} material={creamIvoryMat}>
              <boxGeometry args={[0.122, 0.046, 0.048]} />
            </mesh>
            {/* Calcanhar sólido creme-marfim */}
            <mesh position={[0, 0.044, forkHeelZ + 0.008]} material={creamIvoryMat}>
              <boxGeometry args={[0.122, 0.052, 0.054]} />
            </mesh>
            {/* Lâmina reta creme-marfim */}
            <mesh position={[0, 0.039, forkStraightCenterZ]} material={creamIvoryMat}>
              <boxGeometry args={[0.122, 0.042, forkStraightLen]} />
            </mesh>
            {/* Ponta forjada afunilada creme-marfim atingindo Z = +1.721 m EXATO */}
            <mesh
              position={[0, 0, forkTipStartZ]}
              geometry={geos.forkTipGeo}
              material={creamIvoryMat}
            />
          </group>
        ))}
      </group>
    </group>
  );
}

export default React.memo(CounterbalanceForkliftModel);
