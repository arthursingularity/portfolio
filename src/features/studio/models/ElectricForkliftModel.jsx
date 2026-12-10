"use client";

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  getBatteryDoorDecalTexture,
  getCachedElectricForkliftGeometries,
  getLiftChainTexture,
  getMastSideDecalTexture,
  getPlatformMatTexture,
  getRearBrandingTexture,
} from "@/three/geometries/electricForkliftGeometries";
import { getSharedStandardMaterial } from "@/three/materialCache";

const FORK_XS = [-0.19, 0.19];
const MAST_SIDES = [-1, 1];
const SIDE_ARM_SIDES = [-1, 1];

/** Comprimento útil dos garfos em metros (a partir da face frontal da torre em Z = +0.148). */
export const COMPRIMENTO_GARFO = 1.15;

/**
 * ElectricForkliftModel
 * Empilhadeira elétrica patolada Jungheinrich ERC 214 com dimensões métricas exatas:
 * Comprimento (Z) = 2.134 m | Largura (X) = 0.814 m | Altura (Y) = 2.450 m
 *
 * Orientação local:
 * - +Z: garfos dianteiros (ponta em Z = +1.067)
 * - -Z: plataforma dobrável e braços laterais do operador (fundo em Z = -1.067)
 * - X: largura centrada em [-0.407 .. +0.407]
 * - Y: piso em Y = 0.000, topo da torre em Y = 2.450
 */
function ElectricForkliftModel({
  bodyColor = "#f2b705",
  forkElevation = 0,
  platformDeployed = true,
  sideArmsDeployed = true,
}) {
  const geos = useMemo(() => getCachedElectricForkliftGeometries(), []);

  // Elevação realista de duplo estágio: elevação livre até 1.05m, depois torre interna sobe junto
  const safeLift = Math.max(0, Math.min(2.2, Number(forkElevation) || 0));
  const freeLiftLimit = 1.05;
  const innerMastLift = Math.max(0, safeLift - freeLiftLimit);
  const centralPistonLift = Math.min(freeLiftLimit, safeLift) * 0.5;

  // Materiais sólidos compartilhados em cache
  const yellowBodyMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: bodyColor || "#f2b705",
        roughness: 0.36,
        metalness: 0.12,
      }),
    [bodyColor]
  );

  const mastYellowMat = useMemo(() => {
    const base = new THREE.Color(bodyColor || "#f2b705");
    base.multiplyScalar(0.95);
    return getSharedStandardMaterial({
      color: `#${base.getHexString()}`,
      roughness: 0.4,
      metalness: 0.18,
    });
  }, [bodyColor]);

  const charcoalChassisMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#25272b",
        roughness: 0.62,
        metalness: 0.16,
      }),
    []
  );

  const batteryDoorMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#4c5056",
        roughness: 0.5,
        metalness: 0.28,
      }),
    []
  );

  const brushedSteelMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#adb2b8",
        roughness: 0.3,
        metalness: 0.72,
      }),
    []
  );

  const chromeRodMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#d4d8de",
        roughness: 0.16,
        metalness: 0.88,
      }),
    []
  );

  const darkMetalMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#23262b",
        roughness: 0.44,
        metalness: 0.55,
      }),
    []
  );

  const rubberBlackMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#1b1d20",
        roughness: 0.72,
        metalness: 0.06,
      }),
    []
  );

  const rollerPolyMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#b8bcc2",
        roughness: 0.46,
        metalness: 0.06,
      }),
    []
  );

  const greenThrottleMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#1b9e56",
        roughness: 0.36,
        metalness: 0.06,
      }),
    []
  );

  const redSafetyMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#cc242b",
        roughness: 0.38,
        metalness: 0.06,
      }),
    []
  );

  const screenDarkMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#0b0d10",
        roughness: 0.18,
        metalness: 0.12,
      }),
    []
  );

  const ledGreenMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#22c55e",
        roughness: 0.3,
        metalness: 0.05,
      }),
    []
  );

  const whiteStickerMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#e6e7ea",
        roughness: 0.55,
        metalness: 0.04,
      }),
    []
  );

  // Materiais com textura procedural e transparência (policarbonato + decalques autênticos)
  const {
    polycarbonateMat,
    rearBrandingMat,
    mastDecalMat,
    batteryDecalMat,
    platformMatMaterial,
    liftChainMat,
  } = useMemo(() => {
    const rearTex = getRearBrandingTexture();
    const mastTex = getMastSideDecalTexture();
    const doorTex = getBatteryDoorDecalTexture();
    const matTex = getPlatformMatTexture();
    const chainTex = getLiftChainTexture();

    if (matTex) {
      matTex.wrapS = THREE.RepeatWrapping;
      matTex.wrapT = THREE.RepeatWrapping;
      matTex.repeat.set(3, 2);
    }
    if (chainTex) {
      chainTex.wrapS = THREE.RepeatWrapping;
      chainTex.wrapT = THREE.RepeatWrapping;
      chainTex.repeat.set(1, 3.5);
    }

    return {
      polycarbonateMat: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#dce8f0"),
        transparent: true,
        opacity: 0.24,
        roughness: 0.12,
        metalness: 0.12,
        depthWrite: false,
      }),
      rearBrandingMat: new THREE.MeshStandardMaterial({
        map: rearTex || null,
        transparent: true,
        alphaTest: 0.04,
        roughness: 0.42,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      mastDecalMat: new THREE.MeshStandardMaterial({
        map: mastTex || null,
        transparent: true,
        alphaTest: 0.04,
        roughness: 0.45,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      batteryDecalMat: new THREE.MeshStandardMaterial({
        map: doorTex || null,
        transparent: true,
        alphaTest: 0.04,
        roughness: 0.48,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      platformMatMaterial: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#3b3e44"),
        map: matTex || null,
        roughness: 0.86,
        metalness: 0.04,
      }),
      liftChainMat: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#d0d4da"),
        map: chainTex || null,
        roughness: 0.42,
        metalness: 0.62,
      }),
    };
  }, []);

  useEffect(() => {
    return () => {
      polycarbonateMat.dispose();
      rearBrandingMat.dispose();
      mastDecalMat.dispose();
      batteryDecalMat.dispose();
      platformMatMaterial.dispose();
      liftChainMat.dispose();
    };
  }, [
    polycarbonateMat,
    rearBrandingMat,
    mastDecalMat,
    batteryDecalMat,
    platformMatMaterial,
    liftChainMat,
  ]);

  const platformRotX = platformDeployed ? 0 : Math.PI * 0.47;

  // Geometria paramétrica dos garfos controlada por COMPRIMENTO_GARFO (em metros)
  const safeForkLength = Math.max(0.5, Number(COMPRIMENTO_GARFO) || 1);
  const forkMastFrontZ = 0.148;
  const forkTipStartZ = forkMastFrontZ + safeForkLength - 0.202;
  const forkBridgeCenterZ = forkTipStartZ - 0.0375;
  const forkWindowCenterZ = forkTipStartZ - 0.15;
  const forkRearEndZ = forkWindowCenterZ - 0.075;
  const forkRearLength = Math.max(0.05, forkRearEndZ - forkMastFrontZ);
  const forkRearCenterZ = forkMastFrontZ + forkRearLength / 2;

  return (
    <group position={[0, 0, 0]}>
      {/* ===================================================================== */}
      {/* 1. GARFOS DIANTEIROS + RODAS DE CARGA + PORTA-GARFOS                 */}
      {/* ===================================================================== */}

      {/* Rodas de carga dianteiras em poliuretano cinza apoiadas no piso (Y = 0.000) */}
      {FORK_XS.map((fx, idx) => (
        <group key={`load-roller-${idx}`} position={[fx, 0, forkWindowCenterZ]}>
          {/* Roda de carga principal */}
          <mesh
            position={[0, 0.041, 0]}
            rotation={[0, 0, Math.PI / 2]}
            material={rollerPolyMat}
          >
            <cylinderGeometry args={[0.041, 0.041, 0.078, 22]} />
          </mesh>
          {/* Eixo metálico escuro */}
          <mesh
            position={[0, 0.041, 0]}
            rotation={[0, 0, Math.PI / 2]}
            material={darkMetalMat}
          >
            <cylinderGeometry args={[0.014, 0.014, 0.128, 12]} />
          </mesh>
          {/* Roldana auxiliar de entrada de palete sob a ponta */}
          <mesh
            position={[0, 0.022, 0.13]}
            rotation={[0, 0, Math.PI / 2]}
            material={darkMetalMat}
          >
            <cylinderGeometry args={[0.018, 0.018, 0.072, 12]} />
          </mesh>
        </group>
      ))}

      {/* Conjunto elevatório dos garfos + quadro porta-garfos */}
      <group position={[0, safeLift, 0]}>
        {FORK_XS.map((fx, idx) => (
          <group key={`fork-${idx}`} position={[fx, 0, 0]}>
            {/* Corpo principal traseiro do garfo (laterais amarelas) */}
            <mesh position={[0, 0.0535, forkRearCenterZ]} material={yellowBodyMat}>
              <boxGeometry args={[0.18, 0.057, forkRearLength]} />
            </mesh>
            {/* Chapa superior de desgaste em aço escovado */}
            <mesh position={[0, 0.085, forkRearCenterZ]} material={brushedSteelMat}>
              <boxGeometry args={[0.18, 0.006, forkRearLength]} />
            </mesh>

            {/* Longarinas laterais ao redor da janela da roda de carga */}
            {[-1, 1].map((side) => (
              <React.Fragment key={`cutout-rail-${side}`}>
                <mesh
                  position={[side * 0.0705, 0.0535, forkWindowCenterZ]}
                  material={yellowBodyMat}
                >
                  <boxGeometry args={[0.039, 0.057, 0.15]} />
                </mesh>
                <mesh
                  position={[side * 0.0705, 0.085, forkWindowCenterZ]}
                  material={brushedSteelMat}
                >
                  <boxGeometry args={[0.039, 0.006, 0.15]} />
                </mesh>
              </React.Fragment>
            ))}

            {/* Moldura interna escura da janela da roda de carga para contraste nítido */}
            <mesh position={[0, 0.056, forkWindowCenterZ - 0.072]} material={darkMetalMat}>
              <boxGeometry args={[0.104, 0.054, 0.006]} />
            </mesh>
            <mesh position={[0, 0.056, forkWindowCenterZ + 0.072]} material={darkMetalMat}>
              <boxGeometry args={[0.104, 0.054, 0.006]} />
            </mesh>

            {/* Ponte frontal atrás da ponta afunilada */}
            <mesh position={[0, 0.0535, forkBridgeCenterZ]} material={yellowBodyMat}>
              <boxGeometry args={[0.18, 0.057, 0.075]} />
            </mesh>
            <mesh position={[0, 0.085, forkBridgeCenterZ]} material={brushedSteelMat}>
              <boxGeometry args={[0.18, 0.006, 0.075]} />
            </mesh>

            {/* Ponta afunilada forjada em aço escovado */}
            <mesh
              position={[0, 0, forkTipStartZ]}
              geometry={geos.forkTipGeo}
              material={brushedSteelMat}
            />
          </group>
        ))}

        {/* Base inferior do porta-garfos unindo os dois garfos */}
        <mesh position={[0, 0.074, 0.156]} material={yellowBodyMat}>
          <boxGeometry args={[0.57, 0.098, 0.052]} />
        </mesh>

        {/* Quadro frontal em arco ("U" invertido) do porta-garfos (Image 1 & Image 5) */}
        <mesh
          position={[0, 0.085, 0.156]}
          geometry={geos.carriageArchGeo}
          material={yellowBodyMat}
        />

        {/* Travessa traseira estrutural do carro de elevação + patins guia internos */}
        <mesh position={[0, 0.28, 0.118]} material={darkMetalMat}>
          <boxGeometry args={[0.56, 0.06, 0.026]} />
        </mesh>
        {MAST_SIDES.map((s) => (
          <mesh
            key={`carriage-guide-${s}`}
            position={[s * 0.285, 0.26, 0.085]}
            material={darkMetalMat}
          >
            <boxGeometry args={[0.024, 0.34, 0.048]} />
          </mesh>
        ))}
      </group>

      {/* ===================================================================== */}
      {/* 2. TORRE / MASTRO DUPLEX VERTICAL (Z: +0.003..+0.148, Y: 0.03..2.450) */}
      {/* ===================================================================== */}
      <group>
        {/* Colunas externas fixas em perfil C (Esquerda e Direita) */}
        {MAST_SIDES.map((s) => {
          const xOuter = s * 0.382;
          const xCenter = s * 0.351;
          return (
            <group key={`outer-mast-${s}`}>
              {/* Alma lateral externa da viga C */}
              <mesh position={[xOuter - s * 0.007, 1.092, 0.0755]} material={mastYellowMat}>
                <boxGeometry args={[0.014, 2.124, 0.145]} />
              </mesh>
              {/* Aba frontal da viga C */}
              <mesh position={[xCenter, 1.092, 0.139]} material={mastYellowMat}>
                <boxGeometry args={[0.062, 2.124, 0.018]} />
              </mesh>
              {/* Aba traseira da viga C */}
              <mesh position={[xCenter, 1.092, 0.012]} material={mastYellowMat}>
                <boxGeometry args={[0.062, 2.124, 0.018]} />
              </mesh>
              {/* Fundo interno escuro do trilho para profundidade realista */}
              <mesh position={[xOuter - s * 0.016, 1.092, 0.0755]} material={darkMetalMat}>
                <boxGeometry args={[0.006, 2.08, 0.108]} />
              </mesh>

              {/* Cabeçote protetor superior das roldanas atingindo exatamente Y = 2.450 m */}
              <mesh
                position={[xCenter - s * 0.003, 0, 0]}
                geometry={geos.mastTopHoodGeo}
                material={yellowBodyMat}
              />

              {/* Decalques autênticos na lateral externa (JUNGHEINRICH + QR + EMP 026 + aviso) */}
              <mesh
                position={[xOuter + s * 0.0012, 1.72, 0.075]}
                rotation={[0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
                material={mastDecalMat}
              >
                <planeGeometry args={[0.125, 1.32]} />
              </mesh>
            </group>
          );
        })}

        {/* Travessa inferior da base da torre */}
        <mesh position={[0, 0.064, 0.068]} material={mastYellowMat}>
          <boxGeometry args={[0.64, 0.064, 0.124]} />
        </mesh>

        {/* Travessa intermediária alinhada ao topo do compartimento da bateria */}
        <mesh position={[0, 0.908, 0.042]} material={mastYellowMat}>
          <boxGeometry args={[0.64, 0.074, 0.072]} />
        </mesh>

        {/* Travessa superior externa logo acima da placa transparente de policarbonato */}
        <mesh position={[0, 2.172, 0.036]} material={yellowBodyMat}>
          <boxGeometry args={[0.64, 0.068, 0.062]} />
        </mesh>
        {/* Adesivo técnico branco à esquerda (operador +X) e aviso circular vermelho à direita (-X) na travessa (Image 2 & 3) */}
        <mesh position={[0.255, 2.172, 0.004]} rotation={[0, Math.PI, 0]} material={whiteStickerMat}>
          <planeGeometry args={[0.068, 0.036]} />
        </mesh>
        <mesh position={[-0.262, 2.172, 0.004]} rotation={[0, Math.PI, 0]} material={redSafetyMat}>
          <circleGeometry args={[0.02, 16]} />
        </mesh>

        {/* Colunas internas telescópicas (sobem acima do curso livre) */}
        <group position={[0, innerMastLift, 0]}>
          {MAST_SIDES.map((s) => (
            <group key={`inner-mast-${s}`}>
              {/* Perfil externo da coluna telescópica */}
              <mesh position={[s * 0.291, 1.232, 0.076]} material={yellowBodyMat}>
                <boxGeometry args={[0.048, 2.354, 0.114]} />
              </mesh>
              {/* Friso de sombra vertical entre coluna externa e interna */}
              <mesh position={[s * 0.317, 1.22, 0.135]} material={darkMetalMat}>
                <boxGeometry args={[0.005, 2.32, 0.006]} />
              </mesh>
              {/* Roldana superior lateral dentro do cabeçote */}
              <mesh
                position={[s * 0.285, 2.345, 0.075]}
                rotation={[0, 0, Math.PI / 2]}
                material={darkMetalMat}
              >
                <cylinderGeometry args={[0.042, 0.042, 0.028, 18]} />
              </mesh>
            </group>
          ))}

          {/* Travessa superior da torre interna (Image 1, 2, 5) */}
          <mesh position={[0, 2.33, 0.078]} material={yellowBodyMat}>
            <boxGeometry args={[0.534, 0.068, 0.068]} />
          </mesh>
        </group>

        {/* Cilindro hidráulico central de elevação livre + polia + corrente articulada (Image 1 & 5) */}
        <group position={[0, 0, 0.094]}>
          {/* Camisa cilíndrica preta do pistão central */}
          <mesh position={[0, 0.65, 0]} material={rubberBlackMat}>
            <cylinderGeometry args={[0.036, 0.038, 1.14, 20]} />
          </mesh>
          {/* Base flangeada do cilindro */}
          <mesh position={[0, 0.095, 0]} material={darkMetalMat}>
            <cylinderGeometry args={[0.048, 0.052, 0.045, 16]} />
          </mesh>

          {/* Haste cromada + cabeçote da polia central */}
          <group position={[0, centralPistonLift, 0]}>
            {centralPistonLift > 0.005 && (
              <mesh
                position={[0, 1.22 - centralPistonLift / 2, 0]}
                material={chromeRodMat}
              >
                <cylinderGeometry args={[0.022, 0.022, centralPistonLift + 0.04, 16]} />
              </mesh>
            )}
            {/* Suporte da polia superior */}
            <mesh position={[0, 1.265, 0.006]} material={darkMetalMat}>
              <boxGeometry args={[0.068, 0.115, 0.078]} />
            </mesh>
            {/* Roldana sulcada da corrente */}
            <mesh
              position={[0, 1.275, 0.008]}
              rotation={[0, 0, Math.PI / 2]}
              material={rubberBlackMat}
            >
              <cylinderGeometry args={[0.039, 0.039, 0.036, 18]} />
            </mesh>
            {/* Eixo cinza da polia */}
            <mesh
              position={[0, 1.275, 0.008]}
              rotation={[0, 0, Math.PI / 2]}
              material={brushedSteelMat}
            >
              <cylinderGeometry args={[0.013, 0.013, 0.076, 12]} />
            </mesh>
          </group>

          {/* Corrente articulada frontal de elevação (Image 1 & 5) */}
          <mesh position={[0, 0.72 + centralPistonLift * 0.5, 0.038]} material={liftChainMat}>
            <boxGeometry args={[0.036, 1.14 + centralPistonLift, 0.014]} />
          </mesh>
          {/* Corrente de retorno traseira */}
          <mesh position={[0, 0.72 + centralPistonLift * 0.5, -0.034]} material={liftChainMat}>
            <boxGeometry args={[0.032, 1.1 + centralPistonLift, 0.012]} />
          </mesh>
        </group>

        {/* Mangueira hidráulica dupla vertical + polia guia superior (lado -X, como em Image 1 e Image 3) */}
        <group position={[-0.228, 0, 0.074]}>
          {/* Polia guia superior esquerda-frontal / direita-traseira */}
          <mesh
            position={[0, 2.215, 0]}
            rotation={[0, 0, Math.PI / 2]}
            material={darkMetalMat}
          >
            <cylinderGeometry args={[0.056, 0.056, 0.038, 20]} />
          </mesh>
          <mesh
            position={[0, 2.215, 0]}
            rotation={[0, 0, Math.PI / 2]}
            material={brushedSteelMat}
          >
            <cylinderGeometry args={[0.016, 0.016, 0.052, 12]} />
          </mesh>
          {/* Duas mangueiras hidráulicas pretas descendo ao longo do mastro */}
          <mesh position={[0.01, 1.15, 0.022]} material={rubberBlackMat}>
            <cylinderGeometry args={[0.011, 0.011, 2.12, 10]} />
          </mesh>
          <mesh position={[-0.012, 1.15, -0.018]} material={rubberBlackMat}>
            <cylinderGeometry args={[0.011, 0.011, 2.12, 10]} />
          </mesh>
        </group>

        {/* Visor protetor transparente de policarbonato entre as colunas da torre (Image 1, 2, 3, 5) */}
        <mesh position={[0, 1.542, 0.016]} material={polycarbonateMat}>
          <boxGeometry args={[0.514, 1.186, 0.006]} />
        </mesh>
        {/* Frisos verticais de borracha preta de fixação do policarbonato */}
        {MAST_SIDES.map((s) => (
          <mesh
            key={`glass-trim-${s}`}
            position={[s * 0.26, 1.542, 0.016]}
            material={rubberBlackMat}
          >
            <boxGeometry args={[0.012, 1.188, 0.016]} />
          </mesh>
        ))}
        {/* Presilha/trava preta na lateral superior esquerda do visor (Image 2 & Image 5) */}
        <mesh position={[0.236, 1.98, 0.014]} material={rubberBlackMat}>
          <boxGeometry args={[0.028, 0.068, 0.024]} />
        </mesh>
      </group>

      {/* ===================================================================== */}
      {/* 3. CHASSI, COMPARTIMENTO DE BATERIA E CARENAGEM TRASEIRA (Z: -0.747..0) */}
      {/* ===================================================================== */}
      <group>
        {/* Saia inferior estrutural cinza-carvão com cantos arredondados (largura exata 0.814 m) */}
        <mesh geometry={geos.lowerSkirtGeo} material={charcoalChassisMat} />

        {/* Armação lateral cinza-carvão da bateria com degrau diagonal característico (Image 4) */}
        <mesh geometry={geos.batteryFrameGeo} material={charcoalChassisMat} />

        {/* Carenagem traseira esculpida em amarelo Jungheinrich (Image 2, 3, 4) */}
        <mesh geometry={geos.rearCowlingGeo} material={yellowBodyMat} />

        {/* Friso horizontal discreto de ombro na traseira + emblema JUNGHEINRICH / ERC 214 (Image 2 & 3) */}
        <mesh
          position={[-0.088, 0.806, -0.725]}
          rotation={[-0.08, Math.PI, 0]}
          material={rearBrandingMat}
        >
          <planeGeometry args={[0.38, 0.118]} />
        </mesh>

        {/* Portas laterais metálicas cinza-médio do compartimento de bateria (Ambos os lados) */}
        {MAST_SIDES.map((s) => (
          <group key={`battery-door-${s}`}>
            {/* Recorte / junta escura ao redor da porta */}
            <mesh position={[s * 0.4, 0.468, -0.218]} material={rubberBlackMat}>
              <boxGeometry args={[0.006, 0.722, 0.368]} />
            </mesh>
            {/* Folha plana da porta da bateria */}
            <mesh position={[s * 0.401, 0.468, -0.218]} material={batteryDoorMat}>
              <boxGeometry args={[0.008, 0.706, 0.352]} />
            </mesh>
            {/* Dois furos circulares de pega/trava na parte superior da porta */}
            <mesh
              position={[s * 0.4052, 0.758, -0.295]}
              rotation={[0, 0, Math.PI / 2]}
              material={rubberBlackMat}
            >
              <cylinderGeometry args={[0.012, 0.012, 0.003, 12]} />
            </mesh>
            <mesh
              position={[s * 0.4052, 0.758, -0.145]}
              rotation={[0, 0, Math.PI / 2]}
              material={rubberBlackMat}
            >
              <cylinderGeometry args={[0.012, 0.012, 0.003, 12]} />
            </mesh>
            {/* Placa técnica, código de barras e selo Pb na porta (Image 1, 3, 4) */}
            <mesh
              position={[s * 0.4058, 0.455, -0.218]}
              rotation={[0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
              material={batteryDecalMat}
            >
              <planeGeometry args={[0.32, 0.56]} />
            </mesh>

            {/* Pequeno orifício circular de serviço na saia traseira inferior (Image 4) */}
            <mesh
              position={[s * 0.402, 0.095, -0.605]}
              rotation={[0, 0, Math.PI / 2]}
              material={rubberBlackMat}
            >
              <cylinderGeometry args={[0.018, 0.018, 0.01, 14]} />
            </mesh>
          </group>
        ))}

        {/* Tampa superior da bateria + bandeja organizadora + console de instrumentos (Image 3) */}
        <mesh position={[0, 0.928, -0.215]} material={yellowBodyMat}>
          <boxGeometry args={[0.74, 0.036, 0.41]} />
        </mesh>
        {/* Bandeja organizadora cinza-escura moldada no topo (Image 3) */}
        <mesh position={[0.205, 0.946, -0.23]} material={charcoalChassisMat}>
          <boxGeometry args={[0.26, 0.026, 0.37]} />
        </mesh>
        <mesh position={[0.205, 0.958, -0.23]} material={rubberBlackMat}>
          <boxGeometry args={[0.21, 0.008, 0.31]} />
        </mesh>
        {/* Console central inclinado do painel */}
        <mesh position={[0, 0.948, -0.455]} rotation={[0.14, 0, 0]} material={charcoalChassisMat}>
          <boxGeometry args={[0.32, 0.052, 0.25]} />
        </mesh>
        {/* Visor digital de bateria/horímetro */}
        <mesh position={[-0.065, 0.974, -0.415]} rotation={[0.14, 0, 0]} material={screenDarkMat}>
          <boxGeometry args={[0.075, 0.01, 0.048]} />
        </mesh>
        <mesh position={[-0.065, 0.979, -0.415]} rotation={[0.14, 0, 0]} material={ledGreenMat}>
          <boxGeometry args={[0.045, 0.003, 0.012]} />
        </mesh>
        {/* Botão cogumelo vermelho de Parada de Emergência (E-Stop) */}
        <mesh position={[0.095, 0.972, -0.405]} material={yellowBodyMat}>
          <cylinderGeometry args={[0.026, 0.028, 0.014, 16]} />
        </mesh>
        <mesh position={[0.095, 0.988, -0.405]} material={redSafetyMat}>
          <cylinderGeometry args={[0.022, 0.018, 0.022, 16]} />
        </mesh>
      </group>

      {/* ===================================================================== */}
      {/* 4. RODAS TRASEIRAS SOB O CHASSI (CONTATO EXATO EM Y = 0.000)           */}
      {/* ===================================================================== */}
      <group>
        {/* Roda motriz principal central */}
        <mesh
          position={[0, 0.11, -0.56]}
          rotation={[0, 0, Math.PI / 2]}
          material={rubberBlackMat}
        >
          <cylinderGeometry args={[0.11, 0.11, 0.088, 22]} />
        </mesh>
        <mesh
          position={[0, 0.11, -0.56]}
          rotation={[0, 0, Math.PI / 2]}
          material={darkMetalMat}
        >
          <cylinderGeometry args={[0.056, 0.056, 0.092, 16]} />
        </mesh>

        {/* Duas rodas estabilizadoras giratórias laterais */}
        {[-0.265, 0.265].map((wx, idx) => (
          <group key={`caster-${idx}`} position={[wx, 0, -0.58]}>
            <mesh
              position={[0, 0.068, 0]}
              rotation={[0, 0, Math.PI / 2]}
              material={rubberBlackMat}
            >
              <cylinderGeometry args={[0.068, 0.068, 0.048, 18]} />
            </mesh>
            <mesh
              position={[0, 0.068, 0]}
              rotation={[0, 0, Math.PI / 2]}
              material={darkMetalMat}
            >
              <cylinderGeometry args={[0.032, 0.032, 0.052, 12]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ===================================================================== */}
      {/* 5. PLATAFORMA DOBRÁVEL DO OPERADOR (Z: -1.067 .. -0.747, Image 2,3,4)  */}
      {/* ===================================================================== */}
      <group>
        {/* Coxim / batente traseiro central preto acima da dobradiça (Image 2 & 3) */}
        <mesh position={[0, 0.195, -0.742]} material={rubberBlackMat}>
          <boxGeometry args={[0.33, 0.115, 0.085]} />
        </mesh>
        {/* Dobradiças estruturais laterais amarelas */}
        {[-0.215, 0.215].map((hx, idx) => (
          <mesh
            key={`plat-hinge-${idx}`}
            position={[hx, 0.152, -0.752]}
            rotation={[0.28, 0, 0]}
            material={yellowBodyMat}
          >
            <boxGeometry args={[0.046, 0.095, 0.072]} />
          </mesh>
        ))}

        {/* Prancha articulada da plataforma (pivô em Z = -0.755, Y = 0.102) */}
        <group position={[0, 0.102, -0.755]} rotation={[platformRotX, 0, 0]}>
          {/* Base estrutural de aço amarelo com cantos traseiros arredondados */}
          <mesh geometry={geos.platformBaseGeo} material={yellowBodyMat} />
          {/* Tapete antiderrapante texturizado cinza-escuro no topo */}
          <mesh
            position={[0, 0.036, -0.008]}
            geometry={geos.platformMatGeo}
            material={platformMatMaterial}
          />
        </group>
      </group>

      {/* ===================================================================== */}
      {/* 6. BRAÇOS DE PROTEÇÃO LATERAL (X: ±0.352, Z: -1.067..-0.605, Image 3,4)*/}
      {/* ===================================================================== */}
      {SIDE_ARM_SIDES.map((s) => {
        const stowedRotY = s < 0 ? -Math.PI / 2 : 1.22;
        return (
          <React.Fragment key={`side-arm-${s}`}>
            {/* Mancal escuro fixo alinhado exatamente ao eixo de rotação do braço */}
            <mesh
              position={[s * 0.352, 0.93, -0.605]}
              material={charcoalChassisMat}
            >
              <boxGeometry args={[0.072, 0.09, 0.078]} />
            </mesh>
            <group
              position={[s * 0.352, 0.905, -0.605]}
              rotation={sideArmsDeployed ? [0, 0, 0] : [0, stowedRotY, 0]}
            >
              {/* Corpo estrutural amarelo esculpido */}
              <mesh geometry={geos.sideArmYellowGeo} material={yellowBodyMat} />
              {/* Almofada ergonômica superior/traseira em poliuretano preto */}
              <mesh geometry={geos.sideArmPadGeo} material={rubberBlackMat} />
            </group>
          </React.Fragment>
        );
      })}

      {/* ===================================================================== */}
      {/* 7. TIMÃO DE DIREÇÃO E CABEÇA DE COMANDO ERGONÔMICA (Image 1, 2, 3, 4)  */}
      {/* ===================================================================== */}
      <group position={[0, 0.975, -0.485]}>
        {/* Base articulada cilíndrica do timão */}
        <mesh
          position={[0, 0.045, 0]}
          rotation={[0, 0, Math.PI / 2]}
          material={charcoalChassisMat}
        >
          <cylinderGeometry args={[0.052, 0.052, 0.118, 18]} />
        </mesh>
        <mesh
          position={[0, 0.045, 0]}
          rotation={[0, 0, Math.PI / 2]}
          material={rubberBlackMat}
        >
          <cylinderGeometry args={[0.032, 0.032, 0.126, 14]} />
        </mesh>

        {/* Haste inclinada do timão apontando para trás/cima (Image 4) */}
        <group position={[0, 0.045, 0]} rotation={[-0.56, 0, 0]}>
          <mesh position={[0, 0.185, 0]} material={charcoalChassisMat}>
            <boxGeometry args={[0.082, 0.37, 0.064]} />
          </mesh>
          {/* Tampa superior arredondada da haste */}
          <mesh position={[0, 0.185, -0.028]} material={rubberBlackMat}>
            <boxGeometry args={[0.062, 0.33, 0.014]} />
          </mesh>

          {/* Cabeça de controle ergonômica "butterfly" no topo da haste */}
          <group position={[0, 0.375, -0.025]} rotation={[0.56, 0, 0]}>
            {/* Corpo principal alado da cabeça do timão */}
            <mesh geometry={geos.tillerHeadGeo} material={rubberBlackMat} />

            {/* Botão central vermelho de segurança anti-esmagamento ("belly switch", Image 2,3,4) */}
            <mesh position={[0, 0.008, -0.072]} material={redSafetyMat}>
              <boxGeometry args={[0.068, 0.044, 0.038]} />
            </mesh>
            <mesh position={[0, 0.008, -0.092]} material={redSafetyMat}>
              <boxGeometry args={[0.056, 0.036, 0.012]} />
            </mesh>

            {/* Duas borboletas verdes de aceleração flanqueando o centro (Image 2 & 3) */}
            {[-1, 1].map((side) => (
              <mesh
                key={`green-throttle-${side}`}
                position={[side * 0.058, 0.016, -0.028]}
                rotation={[0.2, side * -0.18, side * -0.22]}
                geometry={geos.throttleWingGeo}
                material={greenThrottleMat}
              />
            ))}

            {/* Botões táteis de elevação/descida e buzina no painel superior da cabeça */}
            <mesh position={[-0.022, 0.034, 0.012]} material={yellowBodyMat}>
              <boxGeometry args={[0.024, 0.012, 0.028]} />
            </mesh>
            <mesh position={[0.022, 0.034, 0.012]} material={yellowBodyMat}>
              <boxGeometry args={[0.024, 0.012, 0.028]} />
            </mesh>
            <mesh position={[0, 0.033, -0.022]} material={charcoalChassisMat}>
              <boxGeometry args={[0.036, 0.01, 0.024]} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

export default React.memo(ElectricForkliftModel);
