"use client";

import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { getSharedStandardMaterial } from "./materialCache";

// =============================================================================
// CONFIGURAÇÃO DIDÁTICA DA CADEIRA DE COMPUTADOR (TODAS AS MEDIDAS EM METROS)
// Altere qualquer constante abaixo para personalizar tamanho e proporções!
// =============================================================================
export const CADEIRA_CONFIG = {
  // Distância da cadeira em relação à borda frontal da mesa
  DISTANCIA_MESA: 0.24,          // 24 cm à frente da mesa

  // Dimensões do Assento (Almofada inferior)
  LARGURA_ALMOFADA: 0.42,        // Largura da almofada (Eixo X) - 42 cm
  COMPRIMENTO_ALMOFADA: 0.39,    // Comprimento/profundidade da almofada (Eixo Z) - 39 cm
  ALTURA_ALMOFADA: 0.030,        // Espessura da almofada - 4.4 cm

  // Dimensões do Encosto (Almofada das costas)
  LARGURA_ENCOSTO: 0.39,         // Largura da almofada do encosto - 39 cm
  ALTURA_ENCOSTO: 0.28,          // Altura da almofada do encosto - 28 cm
  ESPESSURA_ENCOSTO: 0.036,      // Espessura do encosto - 3.6 cm
  ALTURA_HASTE_ENCOSTO: 0.28,    // Altura do centro do encosto acima dos pés/assento
  INCLINACAO_ENCOSTO: 0.08,      // Inclinação leve para trás (em radianos)

  // Dimensões dos Pés, Base Estrela e Rodinhas
  ALTURA_PES: 0.40,              // Altura total do chão até a base do assento (rodinhas + base + pistão)
  COMPRIMENTO_PE_ESTRELA: 0.23,  // Comprimento/abertura de cada um dos 5 pés em estrela - 23 cm
  RAIO_RODINHA: 0.024,           // Raio de cada rodinha no chão (diâmetro = 4.8 cm)
  RAIO_PISTAO: 0.024,            // Espessura do cilindro central (pistão)
};

const chairGeoCache = new Map();

function createRoundedExtrudeGeo(w, h, thickness, radius, bevel = 0.01) {
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(radius, hw * 0.85, hh * 0.85);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 5,
  });
  geo.translate(0, 0, -thickness / 2);
  geo.computeVertexNormals();
  return geo;
}

function getCachedChairGeometries(cfg = CADEIRA_CONFIG) {
  const key = `${cfg.LARGURA_ALMOFADA}_${cfg.COMPRIMENTO_ALMOFADA}_${cfg.ALTURA_ALMOFADA}_${cfg.LARGURA_ENCOSTO}_${cfg.ALTURA_ENCOSTO}_${cfg.ESPESSURA_ENCOSTO}`;
  if (chairGeoCache.has(key)) {
    return chairGeoCache.get(key);
  }

  const seatGeo = createRoundedExtrudeGeo(
    cfg.LARGURA_ALMOFADA,
    cfg.COMPRIMENTO_ALMOFADA,
    cfg.ALTURA_ALMOFADA,
    Math.min(0.085, cfg.LARGURA_ALMOFADA * 0.2),
    0.012
  );
  seatGeo.rotateX(-Math.PI / 2);

  const seatShellGeo = createRoundedExtrudeGeo(
    Math.max(0.1, cfg.LARGURA_ALMOFADA - 0.03),
    Math.max(0.1, cfg.COMPRIMENTO_ALMOFADA - 0.03),
    0.014,
    Math.min(0.075, cfg.LARGURA_ALMOFADA * 0.18),
    0.005
  );
  seatShellGeo.rotateX(-Math.PI / 2);

  const backGeo = createRoundedExtrudeGeo(
    cfg.LARGURA_ENCOSTO,
    cfg.ALTURA_ENCOSTO,
    cfg.ESPESSURA_ENCOSTO,
    Math.min(0.09, cfg.LARGURA_ENCOSTO * 0.23),
    0.012
  );

  const res = { seatGeo, seatShellGeo, backGeo };
  chairGeoCache.set(key, res);
  return res;
}

const CHAIR_STAR_ANGLES = [0, 1, 2, 3, 4].map((i) => (i * Math.PI * 2) / 5);
const CHAIR_BELLOW_COUNT = 7;

/**
 * TableModel (Mesa Industrial Paramétrica)
 * - 4 pés laranjas (#FF6600)
 * - Placa superior branca padrão (#ffffff), com cor e espessura personalizáveis
 * - Computador opcional em cima da mesa (monitor, teclado e mouse pretos)
 * - Cadeira de computador opcional posicionada à frente da mesa
 * - Ambos mantêm tamanho padrão e posição consistente durante redimensionamento via atalho 'S'
 */
function TableModel({
  width = 1.4,
  height = 0.75,
  depth = 0.75,
  topThickness = 0.03,
  color = "#ffffff",
  legColor = "#FF6600",
  showComputer = false,
  showChair = false,
}) {
  const rootRef = useRef(null);
  const topPlateRef = useRef(null);
  const legRefs = useRef([null, null, null, null]);
  const computerRef = useRef(null);
  const chairRef = useRef(null);
  const wasScaledRef = useRef(false);

  const safeW = Math.max(0.3, Number(width) || 1.4);
  const safeH = Math.max(0.2, Number(height) || 0.75);
  const safeD = Math.max(0.3, Number(depth) || 0.75);
  const maxTopH = Math.max(0.01, safeH - 0.05);
  const safeTopH = Math.min(maxTopH, Math.max(0.01, Number(topThickness) || 0.03));
  const legH = Math.max(0.05, safeH - safeTopH);

  const legSize = Math.min(0.045, Math.min(safeW, safeD) * 0.14);
  const insetX = Math.min(0.02, safeW * 0.04);
  const insetZ = Math.min(0.02, safeD * 0.04);
  const offsetX = Math.max(0, safeW / 2 - legSize / 2 - insetX);
  const offsetZ = Math.max(0, safeD / 2 - legSize / 2 - insetZ);

  // Durante transformação em tempo real pelo atalho 'S' (BlenderScaleModal),
  // compensa a escala do grupo pai para manter o computador imóvel em tamanho padrão
  // e preservar a espessura real da placa e dos pés sem distorção.
  useFrame(() => {
    const parentScale = rootRef.current?.parent?.scale;
    if (!parentScale) return;

    const sx = Math.max(0.005, parentScale.x);
    const sy = Math.max(0.005, parentScale.y);
    const sz = Math.max(0.005, parentScale.z);

    const isIdentity =
      Math.abs(sx - 1) < 1e-4 &&
      Math.abs(sy - 1) < 1e-4 &&
      Math.abs(sz - 1) < 1e-4;

    if (isIdentity && !wasScaledRef.current) return;
    wasScaledRef.current = !isIdentity;

    if (isIdentity) {
      if (topPlateRef.current) {
        topPlateRef.current.scale.set(1, 1, 1);
        topPlateRef.current.position.set(0, legH + safeTopH / 2, 0);
      }
      const signs = [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ];
      for (let i = 0; i < 4; i++) {
        const leg = legRefs.current[i];
        if (!leg) continue;
        leg.scale.set(1, 1, 1);
        leg.position.set(signs[i][0] * offsetX, legH / 2, signs[i][1] * offsetZ);
      }
      if (computerRef.current) {
        computerRef.current.scale.set(1, 1, 1);
        computerRef.current.position.set(0, safeH, 0);
      }
      if (chairRef.current) {
        chairRef.current.scale.set(1, 1, 1);
        chairRef.current.position.set(0, 0, safeD / 2 + CADEIRA_CONFIG.DISTANCIA_MESA);
      }
      return;
    }

    const worldW = safeW * sx;
    const worldH = safeH * sy;
    const worldD = safeD * sz;
    const curTopH = Math.min(Math.max(0.005, worldH - 0.02), safeTopH);
    const curLegH = Math.max(0.02, worldH - curTopH);

    if (topPlateRef.current) {
      topPlateRef.current.scale.set(1, curTopH / (safeTopH * sy), 1);
      topPlateRef.current.position.set(0, (curLegH + curTopH / 2) / sy, 0);
    }

    const curInsetX = Math.min(0.02, worldW * 0.04);
    const curInsetZ = Math.min(0.02, worldD * 0.04);
    const curLegSize = Math.min(0.045, Math.min(worldW, worldD) * 0.14);
    const curOffX = Math.max(0, worldW / 2 - curLegSize / 2 - curInsetX);
    const curOffZ = Math.max(0, worldD / 2 - curLegSize / 2 - curInsetZ);
    const signs = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    for (let i = 0; i < 4; i++) {
      const leg = legRefs.current[i];
      if (!leg) continue;
      leg.scale.set(
        curLegSize / (legSize * sx),
        curLegH / (legH * sy),
        curLegSize / (legSize * sz)
      );
      leg.position.set(
        (signs[i][0] * curOffX) / sx,
        curLegH / (2 * sy),
        (signs[i][1] * curOffZ) / sz
      );
    }

    if (computerRef.current) {
      computerRef.current.scale.set(1 / sx, 1 / sy, 1 / sz);
      computerRef.current.position.set(0, safeH, 0);
    }
    if (chairRef.current) {
      chairRef.current.scale.set(1 / sx, 1 / sy, 1 / sz);
      chairRef.current.position.set(0, 0, (worldD / 2 + CADEIRA_CONFIG.DISTANCIA_MESA) / sz);
    }
  });

  const chairGeos = useMemo(() => getCachedChairGeometries(CADEIRA_CONFIG), []);

  // Medidas derivadas automaticamente de CADEIRA_CONFIG
  const cCfg = CADEIRA_CONFIG;
  const casterRadius = Math.max(0.01, cCfg.RAIO_RODINHA);
  const forkHeight = casterRadius * 1.45;
  const hubY = casterRadius * 2 + 0.06;
  const starArmRadius = Math.max(0.08, cCfg.COMPRIMENTO_PE_ESTRELA);
  const pistonBottomY = hubY + 0.02;
  const pistonTopY = Math.max(pistonBottomY + 0.05, cCfg.ALTURA_PES);
  const pistonHeight = pistonTopY - pistonBottomY;
  const pistonCenterY = pistonBottomY + pistonHeight / 2;
  const seatShellY = pistonTopY + 0.01;
  const seatY = seatShellY + 0.01 + cCfg.ALTURA_ALMOFADA / 2;
  const spineZ = cCfg.COMPRIMENTO_ALMOFADA / 2 + 0.02;
  const backCenterY = pistonTopY + cCfg.ALTURA_HASTE_ENCOSTO;
  const spineHeight = Math.max(0.1, backCenterY - seatShellY);

  const chairUpholsteryMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#18181b",
        roughness: 0.56,
        metalness: 0.05,
      }),
    []
  );

  const chairPlasticMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#111113",
        roughness: 0.42,
        metalness: 0.12,
      }),
    []
  );

  const topMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: color || "#ffffff",
        roughness: 0.45,
        metalness: 0.08,
      }),
    [color]
  );

  const legMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: legColor || "#FF6600",
        roughness: 0.38,
        metalness: 0.25,
      }),
    [legColor]
  );

  const hardwareBlackMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#141416",
        roughness: 0.42,
        metalness: 0.12,
      }),
    []
  );

  const screenBlackMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#070709",
        roughness: 0.18,
        metalness: 0.1,
      }),
    []
  );

  const keycapBlackMat = useMemo(
    () =>
      getSharedStandardMaterial({
        color: "#0a0a0c",
        roughness: 0.55,
        metalness: 0.06,
      }),
    []
  );

  const legPositions = [
    [-offsetX, legH / 2, -offsetZ],
    [offsetX, legH / 2, -offsetZ],
    [-offsetX, legH / 2, offsetZ],
    [offsetX, legH / 2, offsetZ],
  ];

  return (
    <group ref={rootRef} position={[0, 0, 0]}>
      {/* 4 Pés Laranjas */}
      {legPositions.map((pos, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            legRefs.current[idx] = el;
          }}
          position={pos}
          material={legMaterial}
        >
          <boxGeometry args={[legSize, legH, legSize]} />
        </mesh>
      ))}

      {/* Placa Superior da Mesa */}
      <mesh
        ref={topPlateRef}
        position={[0, legH + safeTopH / 2, 0]}
        material={topMaterial}
      >
        <boxGeometry args={[safeW, safeTopH, safeD]} />
      </mesh>

      {/* Computador Opcional (Monitor, Teclado e Mouse Pretos - imóvel e tamanho padrão) */}
      {Boolean(showComputer) && (
        <group ref={computerRef} position={[0, safeH, 0]} scale={[1, 1, 1]}>
          {/* Base do Monitor */}
          <mesh position={[0, 0.005, -0.14]} material={hardwareBlackMat}>
            <boxGeometry args={[0.2, 0.01, 0.14]} />
          </mesh>
          {/* Haste do Monitor */}
          <mesh position={[0, 0.065, -0.17]} material={hardwareBlackMat}>
            <boxGeometry args={[0.034, 0.12, 0.024]} />
          </mesh>
          {/* Moldura / Gabinete do Monitor */}
          <mesh position={[0, 0.24, -0.15]} material={hardwareBlackMat}>
            <boxGeometry args={[0.54, 0.32, 0.024]} />
          </mesh>
          {/* Tela Preta do Monitor */}
          <mesh position={[0, 0.24, -0.136]} material={screenBlackMat}>
            <boxGeometry args={[0.51, 0.29, 0.004]} />
          </mesh>

          {/* Teclado Preto */}
          <mesh position={[-0.04, 0.006, 0.05]} material={hardwareBlackMat}>
            <boxGeometry args={[0.38, 0.012, 0.13]} />
          </mesh>
          <mesh position={[-0.04, 0.014, 0.05]} material={keycapBlackMat}>
            <boxGeometry args={[0.355, 0.006, 0.105]} />
          </mesh>

          {/* Mouse Preto */}
          <mesh position={[0.22, 0.012, 0.05]} material={hardwareBlackMat}>
            <boxGeometry args={[0.062, 0.024, 0.102]} />
          </mesh>
          <mesh position={[0.22, 0.023, 0.022]} material={keycapBlackMat}>
            <boxGeometry args={[0.008, 0.008, 0.018]} />
          </mesh>
        </group>
      )}

      {/* Cadeira de Computador Opcional (preta simples, imóvel e tamanho padrão) */}
      {Boolean(showChair) && (
        <group
          ref={chairRef}
          position={[0, 0, safeD / 2 + cCfg.DISTANCIA_MESA]}
          scale={[1, 1, 1]}
        >
          {/* Cubo central da base estrela + Pistão pneumático */}
          <mesh position={[0, hubY, 0]} material={chairPlasticMat}>
            <cylinderGeometry
              args={[cCfg.RAIO_PISTAO * 1.5, cCfg.RAIO_PISTAO * 1.68, 0.055, 16]}
            />
          </mesh>
          <mesh position={[0, pistonCenterY, 0]} material={chairPlasticMat}>
            <cylinderGeometry
              args={[cCfg.RAIO_PISTAO * 0.96, cCfg.RAIO_PISTAO * 1.08, pistonHeight, 14]}
            />
          </mesh>

          {/* 5 Braços da base estrela + 5 Rodízios (rodinhas) no chão (y = 0) */}
          {CHAIR_STAR_ANGLES.map((angle, idx) => (
            <group key={idx} rotation={[0, angle, 0]}>
              <mesh
                position={[0, (hubY + forkHeight) / 2 - 0.01, starArmRadius * 0.54]}
                rotation={[0.2, 0, 0]}
                material={chairPlasticMat}
              >
                <boxGeometry args={[0.034, 0.026, starArmRadius]} />
              </mesh>
              {/* Suporte do rodízio */}
              <mesh
                position={[0, casterRadius * 2, starArmRadius]}
                material={chairPlasticMat}
              >
                <cylinderGeometry args={[0.012, 0.014, forkHeight, 10]} />
              </mesh>
              {/* Rodinha dupla no chão */}
              <mesh
                position={[0, casterRadius, starArmRadius]}
                rotation={[0, 0, Math.PI / 2]}
                material={chairPlasticMat}
              >
                <cylinderGeometry args={[casterRadius, casterRadius, 0.028, 14]} />
              </mesh>
            </group>
          ))}

          {/* Base inferior estrutural de fixação sob o assento (sem alavanca lateral) */}
          <mesh position={[0, pistonTopY, 0.01]} material={chairPlasticMat}>
            <boxGeometry args={[0.14, 0.02, 0.15]} />
          </mesh>

          {/* Concha plástica inferior + Assento estofado arredondado */}
          <mesh
            position={[0, seatShellY, 0]}
            geometry={chairGeos.seatShellGeo}
            material={chairPlasticMat}
          />
          <mesh
            position={[0, seatY, 0]}
            geometry={chairGeos.seatGeo}
            material={chairUpholsteryMat}
          />

          {/* Haste traseira com sanfona (colarinhos estriados) */}
          <mesh
            position={[0, seatShellY, spineZ * 0.55]}
            material={chairPlasticMat}
          >
            <boxGeometry args={[0.055, 0.016, spineZ]} />
          </mesh>
          <mesh
            position={[0, seatShellY + spineHeight / 2, spineZ]}
            rotation={[cCfg.INCLINACAO_ENCOSTO, 0, 0]}
            material={chairPlasticMat}
          >
            <boxGeometry args={[0.042, spineHeight, 0.022]} />
          </mesh>
          {Array.from({ length: CHAIR_BELLOW_COUNT }).map((_, idx) => {
            const dy = (idx / CHAIR_BELLOW_COUNT) * (spineHeight * 0.52);
            return (
              <mesh
                key={idx}
                position={[
                  0,
                  seatY + 0.02 + dy,
                  spineZ - 0.005 + dy * Math.sin(cCfg.INCLINACAO_ENCOSTO),
                ]}
                rotation={[cCfg.INCLINACAO_ENCOSTO, 0, 0]}
                material={chairPlasticMat}
              >
                <boxGeometry args={[0.056, 0.012, 0.036]} />
              </mesh>
            );
          })}

          {/* Encosto estofado arredondado */}
          <mesh
            position={[0, backCenterY, spineZ - 0.01]}
            rotation={[cCfg.INCLINACAO_ENCOSTO, 0, 0]}
            geometry={chairGeos.backGeo}
            material={chairUpholsteryMat}
          />
        </group>
      )}
    </group>
  );
}

export default React.memo(TableModel);
