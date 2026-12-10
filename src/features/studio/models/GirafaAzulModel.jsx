"use client";

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  GIRAFA_AZUL_DIMENSIONS,
  getCachedGirafaAzulGeometries,
  getCapacity227DecalTexture,
  getDiamondDeckTexture,
  getHazardStripeTexture,
  getLeftChassisDecalTexture,
  getNonMarkingTireTexture,
  getPlatformBadgeTexture,
  getRightChassisDecalTexture,
} from "@/three/geometries/girafaAzulGeometries";
import { getSharedStandardMaterial } from "@/three/materialCache";

const SIDES = [-1, 1];
const SCISSOR_TIERS = [0, 1, 2, 3, 4];
const SCISSOR_ARM_XS = [-0.355, -0.215, 0.215, 0.355];
const LADDER_RUNG_YS = [0.46, 0.7, 0.94, 1.18];
const WHEEL_BOLT_ANGLES = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2 + Math.PI / 4);

/**
 * Roda sólida não-marcante cinza-clara com disco metálico plano branco-cinza (Images 1, 2, 3).
 */
function ScissorLiftWheel({ position, side, tireGeo, tireMat, rimMat, hubMat }) {
  const halfW = GIRAFA_AZUL_DIMENSIONS.wheelWidth / 2;
  const rimR = GIRAFA_AZUL_DIMENSIONS.wheelRadius * 0.8;

  return (
    <group position={position}>
      {/* Banda de rodagem maciça cinza não-marcante */}
      <mesh geometry={tireGeo} material={tireMat} />
      {/* Prato metálico liso branco-acinzentado (externo e interno) */}
      <mesh
        position={[side * (halfW - 0.018), 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={rimMat}
      >
        <cylinderGeometry args={[rimR, rimR, 0.022, 24]} />
      </mesh>
      <mesh
        position={[-side * (halfW - 0.02), 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={rimMat}
      >
        <cylinderGeometry args={[rimR * 0.94, rimR * 0.94, 0.018, 20]} />
      </mesh>
      {/* Cubo central pequeno + 4 furos/parafusos de fixação */}
      <mesh
        position={[side * (halfW - 0.008), 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={hubMat}
      >
        <cylinderGeometry args={[0.028, 0.032, 0.014, 14]} />
      </mesh>
      {WHEEL_BOLT_ANGLES.map((ang, idx) => (
        <mesh
          key={`wb-${idx}`}
          position={[
            side * (halfW - 0.008),
            Math.sin(ang) * 0.115,
            Math.cos(ang) * 0.115,
          ]}
          rotation={[0, 0, Math.PI / 2]}
          material={hubMat}
        >
          <cylinderGeometry args={[0.008, 0.008, 0.01, 8]} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * GirafaAzulModel (Plataforma Elevatória Tesoura Elétrica — "Girafa Azul")
 * Dimensões métricas exatas calibradas das 3 fotografias:
 * - Comprimento (Z): 2.884 m  [-1.442 .. +1.442] (+Z = frente / comando, -Z = traseira / escada)
 * - Largura (X):     1.251 m  [-0.6255 .. +0.6255]
 * - Altura (Y):      2.735 m  [ 0.000 .. +2.735] (guarda-corpo em 2.678 m + olhais em 2.735 m)
 */
function GirafaAzulModel({
  bodyColor = "#0088e0",
  platformElevation = 0,
}) {
  const geos = useMemo(() => getCachedGirafaAzulGeometries(), []);

  // Elevação opcional da tesoura pantográfica (0 = posição fechada 1:1 das fotos)
  const safeLift = Math.max(0, Math.min(6.0, Number(platformElevation) || 0));
  const tierLiftStep = safeLift / SCISSOR_TIERS.length;
  const scissorTilt = Math.asin(Math.min(0.75, tierLiftStep / 1.92));

  // Materiais sólidos compartilhados calibrados das amostras de cor
  const genieBlueMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: bodyColor || "#0088e0",
        roughness: 0.34,
        metalness: 0.22,
      }),
    [bodyColor]
  );

  const genieBlueDarkMat = useMemo(() => {
    const c = new THREE.Color(bodyColor || "#0088e0");
    c.multiplyScalar(0.72);
    return getSharedStandardMaterial({
      color: `#${c.getHexString()}`,
      roughness: 0.44,
      metalness: 0.24,
    });
  }, [bodyColor]);

  const scissorGreyMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#c4c7cc",
        roughness: 0.44,
        metalness: 0.32,
      }),
    []
  );

  const rimWhiteMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#d9d8d5",
        roughness: 0.38,
        metalness: 0.24,
      }),
    []
  );

  const darkMetalMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#222529",
        roughness: 0.48,
        metalness: 0.45,
      }),
    []
  );

  const rubberBlackMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#181a1d",
        roughness: 0.78,
        metalness: 0.06,
      }),
    []
  );

  const steelPinMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#71767d",
        roughness: 0.36,
        metalness: 0.72,
      }),
    []
  );

  const safetyYellowMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#facc15",
        roughness: 0.42,
        metalness: 0.05,
      }),
    []
  );

  const fireRedMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#c82328",
        roughness: 0.32,
        metalness: 0.14,
      }),
    []
  );

  const amberBeaconMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#ea580c",
        roughness: 0.22,
        metalness: 0.06,
      }),
    []
  );

  const whiteIconMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#e5e7eb",
        roughness: 0.5,
        metalness: 0.04,
      }),
    []
  );

  // Materiais texturizados procedurais
  const {
    hazardHorizSideMat,
    hazardHorizEndMat,
    hazardVertMat,
    rightChassisDecalMat,
    leftChassisDecalMat,
    platformBadgeMat,
    cap227Mat,
    deckFloorMat,
    nonMarkingTireMat,
  } = useMemo(() => {
    const hzSide = getHazardStripeTexture("horiz");
    const hzEnd = getHazardStripeTexture("horiz");
    const hzVert = getHazardStripeTexture("vert");
    const rDecal = getRightChassisDecalTexture();
    const lDecal = getLeftChassisDecalTexture();
    const badge = getPlatformBadgeTexture();
    const cap227 = getCapacity227DecalTexture();
    const deck = getDiamondDeckTexture();
    const tire = getNonMarkingTireTexture();

    const cloneRepeat = (tex, rx, ry, rot = 0) => {
      if (!tex) return null;
      const t = tex.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      if (rot) {
        t.center.set(0.5, 0.5);
        t.rotation = rot;
      }
      t.needsUpdate = true;
      return t;
    };

    return {
      hazardHorizSideMat: new THREE.MeshStandardMaterial({
        map: cloneRepeat(hzSide, 11, 0.65),
        roughness: 0.42,
        metalness: 0.08,
      }),
      hazardHorizEndMat: new THREE.MeshStandardMaterial({
        map: cloneRepeat(hzEnd, 5.5, 0.65),
        roughness: 0.42,
        metalness: 0.08,
      }),
      hazardVertMat: new THREE.MeshStandardMaterial({
        map: cloneRepeat(hzVert, 0.45, 4.2),
        roughness: 0.42,
        metalness: 0.08,
      }),
      rightChassisDecalMat: new THREE.MeshStandardMaterial({
        map: rDecal || null,
        transparent: true,
        alphaTest: 0.04,
        roughness: 0.45,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      leftChassisDecalMat: new THREE.MeshStandardMaterial({
        map: lDecal || null,
        transparent: true,
        alphaTest: 0.04,
        roughness: 0.45,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      platformBadgeMat: new THREE.MeshStandardMaterial({
        map: badge || null,
        transparent: true,
        alphaTest: 0.04,
        roughness: 0.4,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      cap227Mat: new THREE.MeshStandardMaterial({
        map: cap227 || null,
        roughness: 0.42,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      deckFloorMat: new THREE.MeshStandardMaterial({
        map: cloneRepeat(deck, 5, 9),
        roughness: 0.68,
        metalness: 0.35,
      }),
      nonMarkingTireMat: new THREE.MeshStandardMaterial({
        map: cloneRepeat(tire, 1, 1.5, Math.PI / 2),
        roughness: 0.86,
        metalness: 0.04,
      }),
    };
  }, []);

  useEffect(() => {
    return () => {
      [
        hazardHorizSideMat,
        hazardHorizEndMat,
        hazardVertMat,
        rightChassisDecalMat,
        leftChassisDecalMat,
        platformBadgeMat,
        cap227Mat,
        deckFloorMat,
        nonMarkingTireMat,
      ].forEach((m) => {
        if (m.map && [hazardHorizSideMat, hazardHorizEndMat, hazardVertMat, deckFloorMat, nonMarkingTireMat].includes(m)) {
          m.map.dispose();
        }
        m.dispose();
      });
    };
  }, [
    hazardHorizSideMat,
    hazardHorizEndMat,
    hazardVertMat,
    rightChassisDecalMat,
    leftChassisDecalMat,
    platformBadgeMat,
    cap227Mat,
    deckFloorMat,
    nonMarkingTireMat,
  ]);

  const { zRearWheel, zFrontWheel, wheelRadius } = GIRAFA_AZUL_DIMENSIONS;
  const platCenterZ = -0.03; // -1.210 .. +1.151 (comprimento 2.361 m)
  const platLength = 2.361;
  const platWidth = 1.15;

  return (
    <group position={[0, 0, 0]}>
      {/* ===================================================================== */}
      {/* 1. QUATRO RODAS NÃO-MARCANTES + MOTORES DE TRAÇÃO DIANTEIROS (Y = 0)  */}
      {/* ===================================================================== */}
      <group>
        {/* Rodas dianteiras direcionais (+Z = +0.904) com motores hidráulicos azuis internos (Image 1) */}
        {SIDES.map((s) => (
          <group key={`front-wheel-unit-${s}`}>
            <ScissorLiftWheel
              position={[s * 0.495, wheelRadius, zFrontWheel]}
              side={s}
              tireGeo={geos.tireGeo}
              tireMat={nonMarkingTireMat}
              rimMat={rimWhiteMat}
              hubMat={steelPinMat}
            />
            {/* Garfo de direção + carcaça cilíndrica azul do motor hidráulico de tração (Image 1!) */}
            <mesh position={[s * 0.31, 0.22, zFrontWheel + 0.04]} rotation={[0, s * 0.25, 0]} material={genieBlueMat}>
              <boxGeometry args={[0.175, 0.16, 0.19]} />
            </mesh>
            <mesh
              position={[s * 0.23, 0.21, zFrontWheel + 0.05]}
              rotation={[0, 0, Math.PI / 2]}
              material={genieBlueDarkMat}
            >
              <cylinderGeometry args={[0.072, 0.072, 0.11, 16]} />
            </mesh>
            {/* Pequeno selo circular de advertência na carcaça azul do motor (Image 1) */}
            <mesh position={[s * 0.31, 0.24, zFrontWheel + 0.138]} material={whiteIconMat}>
              <circleGeometry args={[0.028, 14]} />
            </mesh>
          </group>
        ))}

        {/* Rodas traseiras fixas (-Z = -0.943) */}
        {SIDES.map((s) => (
          <ScissorLiftWheel
            key={`rear-wheel-unit-${s}`}
            position={[s * 0.495, wheelRadius, zRearWheel]}
            side={s}
            tireGeo={geos.tireGeo}
            tireMat={nonMarkingTireMat}
            rimMat={rimWhiteMat}
            hubMat={steelPinMat}
          />
        ))}
        {/* Eixo estrutural traseiro */}
        <mesh position={[0, wheelRadius, zRearWheel]} rotation={[0, 0, Math.PI / 2]} material={genieBlueDarkMat}>
          <cylinderGeometry args={[0.048, 0.048, 0.84, 14]} />
        </mesh>
      </group>

      {/* ===================================================================== */}
      {/* 2. CHASSI AZUL INFERIOR, LONGARINAS 2.884m, PORTAS E ESCADA TRASEIRA  */}
      {/*    Largura externa exata = 1.251 m (±0.6255), Comp. = 2.884 m         */}
      {/* ===================================================================== */}
      <group>
        {/* Bloco superior do chassi (ponte sobre as caixas de roda, Y = 0.47 .. 0.67) */}
        <mesh position={[0, 0.57, -0.005]} material={genieBlueMat}>
          <boxGeometry args={[1.13, 0.2, 2.31]} />
        </mesh>
        {/* Caixa central inferior entre os eixos dianteiro e traseiro (Y = 0.145 .. 0.49) */}
        <mesh position={[0, 0.32, -0.02]} material={genieBlueMat}>
          <boxGeometry args={[1.08, 0.35, 1.38]} />
        </mesh>
        {/* Barra protetora inferior (pothole guard) sob os compartimentos laterais */}
        {SIDES.map((s) => (
          <mesh key={`pothole-${s}`} position={[s * 0.52, 0.148, -0.02]} material={genieBlueDarkMat}>
            <boxGeometry args={[0.06, 0.032, 1.34]} />
          </mesh>
        ))}

        {/* Portas laterais basculantes dos compartimentos de bateria e hidráulico */}
        {SIDES.map((s) => (
          <group key={`chassis-door-${s}`}>
            <mesh position={[s * 0.545, 0.34, -0.05]} material={genieBlueMat}>
              <boxGeometry args={[0.03, 0.355, 1.28]} />
            </mesh>
            {/* Fecho/trava escura na borda superior da porta */}
            <mesh position={[s * 0.562, 0.45, -0.62]} material={rubberBlackMat}>
              <boxGeometry args={[0.012, 0.045, 0.038]} />
            </mesh>
            {/* Bolsos retangulares de transporte para garfos de empilhadeira nos extremos (Image 2) */}
            {[-1.08, 1.08].map((pz, idx) => (
              <mesh key={`fork-pocket-${idx}`} position={[s * 0.567, 0.575, pz]} material={rubberBlackMat}>
                <boxGeometry args={[0.01, 0.075, 0.095]} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Decalques do lado direito (-X, Image 2: NR 18 + avisos amarelos) */}
        <mesh
          position={[-0.563, 0.37, -0.05]}
          rotation={[0, -Math.PI / 2, 0]}
          material={rightChassisDecalMat}
        >
          <planeGeometry args={[1.26, 0.46]} />
        </mesh>
        {/* Adesivo amarelo quadrado extra acima da porta direita (Image 2) */}
        <mesh position={[-0.567, 0.6, -0.58]} rotation={[0, -Math.PI / 2, 0]} material={safetyYellowMat}>
          <planeGeometry args={[0.09, 0.11]} />
        </mesh>

        {/* Decalques do lado esquerdo (+X, Image 3: bloco amarelo + painel de solo zebrado) */}
        <mesh
          position={[0.563, 0.37, -0.05]}
          rotation={[0, Math.PI / 2, 0]}
          material={leftChassisDecalMat}
        >
          <planeGeometry args={[1.26, 0.46]} />
        </mesh>

        {/* Duas longarinas/para-choques laterais azuis de 2.884 m exatos (outer X = ±0.6255 exato!) */}
        {SIDES.map((s) => (
          <mesh
            key={`bumper-rail-${s}`}
            position={[s * 0.568, 0, 0]}
            geometry={geos.sideBumperRailGeo}
            material={genieBlueMat}
          />
        ))}

        {/* Travessa dianteira cilíndrica azul ligando as longarinas (Image 1) */}
        <mesh position={[0, 0.705, 1.12]} rotation={[0, 0, Math.PI / 2]} material={genieBlueMat}>
          <cylinderGeometry args={[0.036, 0.036, 1.06, 16]} />
        </mesh>
        {/* Travessa traseira estrutural + degrau inferior escuro da escada (Image 3) */}
        <mesh position={[0, 0.42, -1.14]} material={genieBlueMat}>
          <boxGeometry args={[1.08, 0.48, 0.08]} />
        </mesh>
        <mesh position={[0, 0.25, -1.21]} material={rubberBlackMat}>
          <boxGeometry args={[0.38, 0.025, 0.12]} />
        </mesh>
        {/* Adesivos amarelos verticais no canto traseiro esquerdo do chassi (Image 3) */}
        <mesh position={[0.42, 0.45, -1.182]} rotation={[0, Math.PI, 0]} material={safetyYellowMat}>
          <planeGeometry args={[0.1, 0.24]} />
        </mesh>

        {/* Sinalizador giroflex âmbar montado sobre a longarina lateral esquerda (+X, Image 1 & 3!) */}
        <group position={[0.54, 0.79, 0.26]}>
          <mesh position={[0, 0.015, 0]} material={rubberBlackMat}>
            <cylinderGeometry args={[0.034, 0.038, 0.03, 14]} />
          </mesh>
          <mesh position={[0, 0.068, 0]} material={amberBeaconMat}>
            <cylinderGeometry args={[0.028, 0.033, 0.078, 16]} />
          </mesh>
        </group>

        {/* Escada traseira integrada azul de 4 degraus com tarjas zebradas superiores (Image 2 & 3!) */}
        <group position={[0, 0, -1.21]}>
          {[-0.19, 0.19].map((lx, idx) => (
            <group key={`ladder-stile-${idx}`} position={[lx, 0, 0]}>
              <mesh position={[0, 0.72, 0]} material={genieBlueMat}>
                <boxGeometry args={[0.038, 1.04, 0.056]} />
              </mesh>
              {/* Faixa zebrada amarelo-preta na face externa superior dos montantes da escada (Image 2 & 3) */}
              <mesh position={[0, 1.04, -0.029]} rotation={[0, Math.PI, 0]} material={hazardVertMat}>
                <planeGeometry args={[0.036, 0.36]} />
              </mesh>
              <mesh
                position={[idx === 0 ? -0.02 : 0.02, 1.04, 0]}
                rotation={[0, idx === 0 ? -Math.PI / 2 : Math.PI / 2, 0]}
                material={hazardVertMat}
              >
                <planeGeometry args={[0.054, 0.36]} />
              </mesh>
            </group>
          ))}
          {LADDER_RUNG_YS.map((ry, idx) => (
            <mesh key={`ladder-rung-${idx}`} position={[0, ry, 0]} material={genieBlueMat}>
              <boxGeometry args={[0.35, 0.036, 0.048]} />
            </mesh>
          ))}
        </group>
      </group>

      {/* ===================================================================== */}
      {/* 3. PILHA DE TESOURA CINZA-CLARO DE 5 ESTÁGIOS EM TUBO QUADRADO OCO    */}
      {/*    20 pontas ocas visíveis (4 colunas × 5 andares, Images 1, 2, 3!)   */}
      {/* ===================================================================== */}
      <group>
        {SCISSOR_TIERS.map((tier) => {
          const baseY = 0.838 + tier * (0.091 + tierLiftStep);
          const dir = tier % 2 === 0 ? 1 : -1;
          return (
            <group key={`scissor-tier-${tier}`} position={[0, baseY, 0.01]}>
              {/* 4 braços longitudinais ocos cinza-claro (pares aninhados esq/dir) */}
              {SCISSOR_ARM_XS.map((ax, idx) => {
                const armRot = (idx === 0 || idx === 3 ? dir : -dir) * scissorTilt;
                return (
                  <mesh
                    key={`arm-${idx}`}
                    position={[ax, 0, 0]}
                    rotation={[armRot, 0, 0]}
                    geometry={geos.hollowScissorArmGeo}
                    material={scissorGreyMat}
                  />
                );
              })}

              {/* Travessas cilíndricas/estruturais centrais ligando os pares internos (Image 1 & 3) */}
              <mesh position={[0, 0, 0.84]} rotation={[0, 0, Math.PI / 2]} material={scissorGreyMat}>
                <cylinderGeometry args={[0.038, 0.038, 0.36, 14]} />
              </mesh>
              <mesh position={[0, 0, -0.84]} rotation={[0, 0, Math.PI / 2]} material={scissorGreyMat}>
                <cylinderGeometry args={[0.038, 0.038, 0.36, 14]} />
              </mesh>
              <mesh position={[0, 0, 0]} material={scissorGreyMat}>
                <boxGeometry args={[0.36, 0.068, 0.14]} />
              </mesh>

              {/* Pinos/buchas metálicas de articulação visíveis nas laterais (meio e pontas, Image 2!) */}
              {[-0.93, 0, 0.93].map((pz, idx) =>
                SIDES.map((s) => (
                  <mesh
                    key={`pin-${idx}-${s}`}
                    position={[s * 0.405, 0, pz]}
                    rotation={[0, 0, Math.PI / 2]}
                    material={steelPinMat}
                  >
                    <cylinderGeometry args={[0.022, 0.022, 0.014, 12]} />
                  </mesh>
                ))
              )}
            </group>
          );
        })}

        {/* Cilindro hidráulico central interno entre os braços da tesoura */}
        <mesh
          position={[0, 1.0 + safeLift * 0.45, 0.02]}
          rotation={[0.22 + scissorTilt * 0.5, 0, 0]}
          material={darkMetalMat}
        >
          <cylinderGeometry args={[0.055, 0.058, 1.35 + safeLift * 0.55, 16]} />
        </mesh>

        {/* Barra lateral de trava de manutenção (safety prop arm com ponta em garra, Image 2!) */}
        <mesh position={[-0.412, 0.99 + safeLift * 0.35, -0.22]} material={rimWhiteMat}>
          <boxGeometry args={[0.014, 0.044, 0.48]} />
        </mesh>
        {/* Adesivos amarelos de risco de esmagamento nos braços e frente da tesoura (Image 1 & 2) */}
        <mesh position={[0, 0.93 + safeLift * 0.2, 0.882]} material={safetyYellowMat}>
          <planeGeometry args={[0.09, 0.1]} />
        </mesh>
        <mesh position={[-0.406, 1.07 + safeLift * 0.5, -0.18]} rotation={[0, -Math.PI / 2, 0]} material={safetyYellowMat}>
          <planeGeometry args={[0.11, 0.055]} />
        </mesh>
        <mesh position={[-0.406, 0.99 + safeLift * 0.35, 0.22]} rotation={[0, -Math.PI / 2, 0]} material={safetyYellowMat}>
          <planeGeometry args={[0.11, 0.055]} />
        </mesh>

        {/* Laços de mangueiras hidráulicas pretas na frente e traseira da pilha de tesoura (Image 1 & 3!) */}
        <mesh
          position={[-0.2, 0.92 + safeLift * 0.2, 0.94]}
          geometry={geos.scissorHoseLoopGeo}
          material={rubberBlackMat}
        />
        <mesh
          position={[-0.2, 1.12 + safeLift * 0.55, 0.94]}
          geometry={geos.scissorHoseLoopGeo}
          material={rubberBlackMat}
        />
        <mesh
          position={[0.2, 1.0 + safeLift * 0.35, -0.94]}
          rotation={[0, Math.PI, 0]}
          geometry={geos.scissorHoseLoopGeo}
          material={rubberBlackMat}
        />
      </group>

      {/* ===================================================================== */}
      {/* 4. PLATAFORMA SUPERIOR AZUL, DUPLA FAIXA ZEBRADA E GUARDA-CORPO       */}
      {/*    Eleva suavemente com safeLift; fechada = 1:1 com Images 1, 2, 3    */}
      {/* ===================================================================== */}
      <group position={[0, safeLift, 0]}>
        {/* Faixa zebrada INFERIOR amarelo-preta contornando os 4 lados (Y = 1.253 .. 1.322) */}
        {SIDES.map((s) => (
          <mesh
            key={`hz-low-side-${s}`}
            position={[s * (platWidth / 2), 1.2875, platCenterZ]}
            rotation={[0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
            material={hazardHorizSideMat}
          >
            <planeGeometry args={[platLength, 0.069]} />
          </mesh>
        ))}
        <mesh position={[0, 1.2875, 1.151]} material={hazardHorizEndMat}>
          <planeGeometry args={[platWidth, 0.069]} />
        </mesh>
        <mesh position={[0, 1.2875, -1.21]} rotation={[0, Math.PI, 0]} material={hazardHorizEndMat}>
          <planeGeometry args={[platWidth, 0.069]} />
        </mesh>
        {/* Fundo sólido estrutural da bandeja inferior da plataforma */}
        <mesh position={[0, 1.2875, platCenterZ]} material={darkMetalMat}>
          <boxGeometry args={[platWidth - 0.004, 0.068, platLength - 0.004]} />
        </mesh>

        {/* Saia azul principal intermediária da plataforma (Y = 1.322 .. 1.445) */}
        <mesh position={[0, 1.3835, platCenterZ]} material={genieBlueMat}>
          <boxGeometry args={[platWidth, 0.123, platLength]} />
        </mesh>
        {/* Fenda horizontal escura separando a base do deck extensível superior (Y = 1.445 .. 1.454) */}
        <mesh position={[0, 1.4495, platCenterZ]} material={rubberBlackMat}>
          <boxGeometry args={[platWidth - 0.025, 0.012, platLength - 0.025]} />
        </mesh>

        {/* Plaquetas vermelha/prata na frente e atrás + selo 227 kg (Images 1, 2, 3) */}
        <mesh position={[0, 1.385, 1.153]} material={platformBadgeMat}>
          <planeGeometry args={[0.31, 0.085]} />
        </mesh>
        <mesh position={[0.04, 1.385, -1.2135]} rotation={[0, Math.PI, 0]} material={platformBadgeMat}>
          <planeGeometry args={[0.31, 0.085]} />
        </mesh>
        <mesh position={[-0.31, 1.375, -1.214]} rotation={[0, Math.PI, 0]} material={cap227Mat}>
          <planeGeometry args={[0.24, 0.13]} />
        </mesh>
        <mesh position={[-0.577, 1.345, 0.99]} rotation={[0, -Math.PI / 2, 0]} material={safetyYellowMat}>
          <planeGeometry args={[0.22, 0.11]} />
        </mesh>

        {/* Faixa zebrada SUPERIOR amarelo-preta contornando os 4 lados (Y = 1.454 .. 1.523) */}
        {SIDES.map((s) => (
          <mesh
            key={`hz-top-side-${s}`}
            position={[s * (platWidth / 2), 1.4885, platCenterZ]}
            rotation={[0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
            material={hazardHorizSideMat}
          >
            <planeGeometry args={[platLength, 0.069]} />
          </mesh>
        ))}
        <mesh position={[0, 1.4885, 1.151]} material={hazardHorizEndMat}>
          <planeGeometry args={[platWidth, 0.069]} />
        </mesh>
        <mesh position={[0, 1.4885, -1.21]} rotation={[0, Math.PI, 0]} material={hazardHorizEndMat}>
          <planeGeometry args={[platWidth, 0.069]} />
        </mesh>
        <mesh position={[0, 1.4885, platCenterZ]} material={genieBlueMat}>
          <boxGeometry args={[platWidth - 0.004, 0.068, platLength - 0.004]} />
        </mesh>

        {/* Piso metálico antiderrapante da plataforma (Y = 1.526) */}
        <mesh position={[0, 1.526, platCenterZ]} rotation={[-Math.PI / 2, 0, 0]} material={deckFloorMat}>
          <planeGeometry args={[platWidth - 0.04, platLength - 0.04]} />
        </mesh>

        {/* Rodapé azul sólido perimetral (toeboard, Y = 1.528 .. 1.656, aberto no portão traseiro!) */}
        {SIDES.map((s) => (
          <mesh key={`toe-side-${s}`} position={[s * 0.562, 1.592, platCenterZ]} material={genieBlueMat}>
            <boxGeometry args={[0.022, 0.128, platLength]} />
          </mesh>
        ))}
        {/* Rodapé dianteiro completo */}
        <mesh position={[0, 1.592, 1.138]} material={genieBlueMat}>
          <boxGeometry args={[platWidth, 0.128, 0.022]} />
        </mesh>
        {/* Rodapé traseiro dividido nas laterais para entrada da escada (X = ±0.415) */}
        {SIDES.map((s) => (
          <mesh key={`toe-rear-${s}`} position={[s * 0.415, 1.592, -1.198]} material={genieBlueMat}>
            <boxGeometry args={[0.31, 0.128, 0.022]} />
          </mesh>
        ))}

        {/* Caixa elétrica amarela/branca interna junto ao rodapé traseiro direito (Image 2 & 3) */}
        <mesh position={[-0.48, 1.71, -0.78]} material={safetyYellowMat}>
          <boxGeometry args={[0.11, 0.12, 0.13]} />
        </mesh>

        {/* =================================================================== */}
        {/* 5. GUARDA-CORPO TUBULAR AZUL, EXTENSÃO INTERNA, CONTROLE E EXTINTOR */}
        {/* =================================================================== */}
        <group>
          {/* 4 colunas verticais de canto + 4 olhais circulares no topo (Y = 2.735 m!) */}
          {SIDES.map((sx) =>
            [-1.195, 1.135].map((pz, zIdx) => (
              <group key={`corner-post-${sx}-${zIdx}`} position={[sx * 0.56, 0, pz]}>
                <mesh position={[0, 2.167, 0]} material={genieBlueMat}>
                  <boxGeometry args={[0.032, 1.05, 0.032]} />
                </mesh>
                {/* Olhal circular de içamento / trava no topo de cada canto (Image 1, 2, 3) */}
                <mesh position={[0, 2.712, 0]} rotation={[0, Math.PI / 2, 0]} material={genieBlueMat}>
                  <torusGeometry args={[0.017, 0.006, 8, 14]} />
                </mesh>
              </group>
            ))
          )}

          {/* Colunas verticais intermediárias nas laterais */}
          {SIDES.map((sx) =>
            [-0.45, 0.34].map((pz, idx) => (
              <mesh key={`mid-post-${sx}-${idx}`} position={[sx * 0.56, 2.167, pz]} material={genieBlueMat}>
                <boxGeometry args={[0.028, 1.03, 0.028]} />
              </mesh>
            ))
          )}

          {/* Longarinas horizontais laterais (meio em Y = 2.167, topo em Y = 2.678) */}
          {SIDES.map((sx) =>
            [2.167, 2.678].map((ry, idx) => (
              <mesh key={`side-rail-${sx}-${idx}`} position={[sx * 0.56, ry, platCenterZ]} material={genieBlueMat}>
                <boxGeometry args={[0.032, 0.032, platLength - 0.01]} />
              </mesh>
            ))
          )}

          {/* Travessas horizontais DIANTEIRAS (meio e topo, Z = +1.135) */}
          {[2.167, 2.678].map((ry, idx) => (
            <mesh key={`front-rail-${idx}`} position={[0, ry, 1.135]} material={genieBlueMat}>
              <boxGeometry args={[1.15, 0.032, 0.032]} />
            </mesh>
          ))}

          {/* Travessas horizontais TRASEIRAS com abertura central para entrada + corrente (Image 3!) */}
          <mesh position={[0, 2.678, -1.195]} material={genieBlueMat}>
            <boxGeometry args={[1.15, 0.032, 0.032]} />
          </mesh>
          {SIDES.map((sx) => (
            <mesh key={`rear-mid-${sx}`} position={[sx * 0.41, 2.167, -1.195]} material={genieBlueMat}>
              <boxGeometry args={[0.31, 0.032, 0.032]} />
            </mesh>
          ))}

          {/* 2 colunas verticais do portão traseiro totalmente revestidas com faixa zebrada (Image 3!) */}
          {SIDES.map((sx) => (
            <group key={`rear-gate-post-${sx}`} position={[sx * 0.26, 2.167, -1.195]}>
              <mesh material={hazardVertMat}>
                <boxGeometry args={[0.038, 1.03, 0.038]} />
              </mesh>
            </group>
          ))}
          {/* Corrente metálica escura pendente no portão traseiro (Image 3) */}
          {[-0.22, -0.15, -0.07, 0, 0.07, 0.15, 0.22].map((cx, idx) => {
            const sag = Math.cos((cx / 0.26) * (Math.PI / 2)) * 0.075;
            return (
              <mesh key={`chain-link-${idx}`} position={[cx, 2.15 - sag, -1.195]} material={darkMetalMat}>
                <torusGeometry args={[0.016, 0.0045, 6, 10]} />
              </mesh>
            );
          })}

          {/* Sub-estrutura interna do guarda-corpo do deck extensível (aninhada dentro da grade principal, Images 1 & 2!) */}
          {SIDES.map((sx) => (
            <group key={`ext-rail-${sx}`} position={[sx * 0.505, 0, 0]}>
              <mesh position={[0, 2.08, 0.18]} material={genieBlueMat}>
                <boxGeometry args={[0.024, 0.9, 0.024]} />
              </mesh>
              <mesh position={[0, 2.08, -0.96]} material={genieBlueMat}>
                <boxGeometry args={[0.024, 0.9, 0.024]} />
              </mesh>
              <mesh position={[0, 2.52, -0.39]} material={genieBlueMat}>
                <boxGeometry args={[0.024, 0.024, 1.16]} />
              </mesh>
              <mesh position={[0, 2.08, -0.39]} material={genieBlueMat}>
                <boxGeometry args={[0.024, 0.024, 1.16]} />
              </mesh>
            </group>
          ))}

          {/* Enrolamento protetor preto na coluna vertical dianteira esquerda inferior (+X, Image 1 & 2!) */}
          <mesh position={[0.56, 1.91, 1.135]} material={rubberBlackMat}>
            <cylinderGeometry args={[0.026, 0.026, 0.48, 12]} />
          </mesh>

          {/* 4 barras verticais zebradas superiores dianteiras (enquadrando manual e comando, Image 1!) */}
          {[0.43, 0.21, 0.11, -0.17].map((zx, idx) => (
            <mesh key={`front-zebra-${idx}`} position={[zx, 2.42, 1.135]} material={hazardVertMat}>
              <boxGeometry args={[0.044, 0.49, 0.026]} />
            </mesh>
          ))}

          {/* Caixa preta de manuais montada na grade superior dianteira esquerda (Image 1, 2, 3!) */}
          <group position={[0.32, 2.43, 1.09]}>
            <mesh material={rubberBlackMat}>
              <boxGeometry args={[0.22, 0.35, 0.095]} />
            </mesh>
            {/* Pequeno triângulo de aviso amarelo na face interna da caixa de manuais (Image 2 & 3) */}
            <mesh position={[0, 0.06, -0.049]} rotation={[0, Math.PI, 0]} material={safetyYellowMat}>
              <circleGeometry args={[0.028, 3]} />
            </mesh>
          </group>

          {/* Caixa de Comando Superior (Joystick + E-Stop vermelho + Cabo curvo, Image 1 & 2!) */}
          <group position={[-0.03, 2.24, 1.11]}>
            {/* Suporte azul dobrado da caixa de controle */}
            <mesh position={[0, -0.015, 0.01]} material={genieBlueMat}>
              <boxGeometry args={[0.27, 0.095, 0.14]} />
            </mesh>
            {/* Carcaça preta da caixa de comando */}
            <mesh position={[0, 0.03, -0.01]} material={rubberBlackMat}>
              <boxGeometry args={[0.23, 0.105, 0.15]} />
            </mesh>
            {/* Joystick ergonômico preto vertical no lado esquerdo da caixa (Image 1 & 2) */}
            <mesh position={[0.072, 0.14, 0]} rotation={[0.12, 0, 0]} material={rubberBlackMat}>
              <cylinderGeometry args={[0.015, 0.018, 0.16, 12]} />
            </mesh>
            <mesh position={[0.072, 0.23, 0.012]} material={rubberBlackMat}>
              <cylinderGeometry args={[0.028, 0.02, 0.055, 14]} />
            </mesh>
            {/* Botão cogumelo VERMELHO de Parada de Emergência (E-Stop) no canto direito */}
            <mesh position={[-0.078, 0.095, 0.01]} material={fireRedMat}>
              <cylinderGeometry args={[0.022, 0.018, 0.024, 14]} />
            </mesh>
          </group>
          {/* Cabo de controle curvo saindo por baixo da caixa de comando (Image 1 & 2) */}
          <mesh geometry={geos.controlCableGeo} material={rubberBlackMat} />

          {/* Extintor de Incêndio Vermelho fixado no canto dianteiro direito (-X, Images 1, 2, 3!) */}
          <group position={[-0.495, 1.84, 1.07]}>
            {/* Cilindro vermelho do extintor */}
            <mesh position={[0, 0, 0]} material={fireRedMat}>
              <cylinderGeometry args={[0.058, 0.058, 0.31, 18]} />
            </mesh>
            {/* Cúpula superior arredondada */}
            <mesh position={[0, 0.155, 0]} material={fireRedMat}>
              <sphereGeometry args={[0.058, 16, 10]} />
            </mesh>
            {/* Válvula e gatilho preto superior */}
            <mesh position={[0, 0.225, 0]} material={rubberBlackMat}>
              <cylinderGeometry args={[0.018, 0.022, 0.05, 12]} />
            </mesh>
            <mesh position={[0.028, 0.242, 0]} rotation={[0, 0, -0.25]} material={rubberBlackMat}>
              <boxGeometry args={[0.068, 0.014, 0.016]} />
            </mesh>
            {/* Duas abraçadeiras azuis de fixação do extintor na grade */}
            {[-0.08, 0.08].map((sy, idx) => (
              <mesh key={`ext-strap-${idx}`} position={[0, sy, 0]} material={genieBlueMat}>
                <cylinderGeometry args={[0.063, 0.063, 0.016, 16, 1, true]} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </group>
  );
}

export default React.memo(GirafaAzulModel);
