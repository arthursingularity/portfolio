"use client";

import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  CADEIRA_CONFIG,
  getCachedChairGeometries,
} from "@/three/geometries/chairGeometries";
import { getSharedStandardMaterial } from "@/three/materialCache";

const CHAIR_STAR_ANGLES = [0, 1, 2, 3, 4].map((i) => (i * Math.PI * 2) / 5);
const CHAIR_BELLOW_COUNT = 7;

/**
 * WorkstationTableModel (Mesa Industrial Paramétrica com Computador e Cadeira opcionais)
 */
function WorkstationTableModel({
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

  useFrame(() => {
    const parentScale = rootRef.current?.parent?.scale;
    if (!parentScale) return;

    const sx = Math.max(0.005, parentScale.x);
    const sy = Math.max(0.005, parentScale.y);
    const sz = Math.max(0.005, parentScale.z);

    const isIdentity =
      Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4 && Math.abs(sz - 1) < 1e-4;

    if (isIdentity && !wasScaledRef.current) return;
    wasScaledRef.current = !isIdentity;

    const signs = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];

    if (isIdentity) {
      if (topPlateRef.current) {
        topPlateRef.current.scale.set(1, 1, 1);
        topPlateRef.current.position.set(0, legH + safeTopH / 2, 0);
      }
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
      chairRef.current.position.set(
        0,
        0,
        (worldD / 2 + CADEIRA_CONFIG.DISTANCIA_MESA) / sz
      );
    }
  });

  const chairGeos = useMemo(() => getCachedChairGeometries(CADEIRA_CONFIG), []);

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
      getSharedStandardMaterial({ color: "#18181b", roughness: 0.56, metalness: 0.05 }),
    []
  );
  const chairPlasticMat = useMemo(
    () =>
      getSharedStandardMaterial({ color: "#111113", roughness: 0.42, metalness: 0.12 }),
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
      getSharedStandardMaterial({ color: "#141416", roughness: 0.42, metalness: 0.12 }),
    []
  );
  const screenBlackMat = useMemo(
    () =>
      getSharedStandardMaterial({ color: "#070709", roughness: 0.18, metalness: 0.1 }),
    []
  );
  const keycapBlackMat = useMemo(
    () =>
      getSharedStandardMaterial({ color: "#0a0a0c", roughness: 0.55, metalness: 0.06 }),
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

      <mesh
        ref={topPlateRef}
        position={[0, legH + safeTopH / 2, 0]}
        material={topMaterial}
      >
        <boxGeometry args={[safeW, safeTopH, safeD]} />
      </mesh>

      {Boolean(showComputer) && (
        <group ref={computerRef} position={[0, safeH, 0]} scale={[1, 1, 1]}>
          <mesh position={[0, 0.005, -0.14]} material={hardwareBlackMat}>
            <boxGeometry args={[0.2, 0.01, 0.14]} />
          </mesh>
          <mesh position={[0, 0.065, -0.17]} material={hardwareBlackMat}>
            <boxGeometry args={[0.034, 0.12, 0.024]} />
          </mesh>
          <mesh position={[0, 0.24, -0.15]} material={hardwareBlackMat}>
            <boxGeometry args={[0.54, 0.32, 0.024]} />
          </mesh>
          <mesh position={[0, 0.24, -0.136]} material={screenBlackMat}>
            <boxGeometry args={[0.51, 0.29, 0.004]} />
          </mesh>
          <mesh position={[-0.04, 0.006, 0.05]} material={hardwareBlackMat}>
            <boxGeometry args={[0.38, 0.012, 0.13]} />
          </mesh>
          <mesh position={[-0.04, 0.014, 0.05]} material={keycapBlackMat}>
            <boxGeometry args={[0.355, 0.006, 0.105]} />
          </mesh>
          <mesh position={[0.22, 0.012, 0.05]} material={hardwareBlackMat}>
            <boxGeometry args={[0.062, 0.024, 0.102]} />
          </mesh>
          <mesh position={[0.22, 0.023, 0.022]} material={keycapBlackMat}>
            <boxGeometry args={[0.008, 0.008, 0.018]} />
          </mesh>
        </group>
      )}

      {Boolean(showChair) && (
        <group
          ref={chairRef}
          position={[0, 0, safeD / 2 + cCfg.DISTANCIA_MESA]}
          scale={[1, 1, 1]}
        >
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

          {CHAIR_STAR_ANGLES.map((angle, idx) => (
            <group key={idx} rotation={[0, angle, 0]}>
              <mesh
                position={[0, (hubY + forkHeight) / 2 - 0.01, starArmRadius * 0.54]}
                rotation={[0.2, 0, 0]}
                material={chairPlasticMat}
              >
                <boxGeometry args={[0.034, 0.026, starArmRadius]} />
              </mesh>
              <mesh
                position={[0, casterRadius * 2, starArmRadius]}
                material={chairPlasticMat}
              >
                <cylinderGeometry args={[0.012, 0.014, forkHeight, 10]} />
              </mesh>
              <mesh
                position={[0, casterRadius, starArmRadius]}
                rotation={[0, 0, Math.PI / 2]}
                material={chairPlasticMat}
              >
                <cylinderGeometry args={[casterRadius, casterRadius, 0.028, 14]} />
              </mesh>
            </group>
          ))}

          <mesh position={[0, pistonTopY, 0.01]} material={chairPlasticMat}>
            <boxGeometry args={[0.14, 0.02, 0.15]} />
          </mesh>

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

export default React.memo(WorkstationTableModel);
