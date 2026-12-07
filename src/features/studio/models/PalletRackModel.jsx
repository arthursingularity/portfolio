"use client";

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RACK_CONFIG, computeRackLayout } from "@/domain/warehouse/rackLayout";
import { getSharedStandardMaterial } from "@/three/materialCache";

function RackSideFrame({
  xPos,
  halfZ,
  postGeo,
  footplateGeo,
  footplateH,
  braceHGeo,
  braceDiagGeo,
  braces,
  totalHeight,
  postMaterial,
  braceMaterial,
  footplateMaterial,
}) {
  return (
    <group position={[xPos, 0, 0]}>
      <mesh
        position={[0, totalHeight / 2, halfZ]}
        geometry={postGeo}
        material={postMaterial}
        castShadow
        receiveShadow
      />
      <mesh
        position={[0, footplateH / 2, halfZ]}
        geometry={footplateGeo}
        material={footplateMaterial}
        receiveShadow
      />

      <mesh
        position={[0, totalHeight / 2, -halfZ]}
        geometry={postGeo}
        material={postMaterial}
        castShadow
        receiveShadow
      />
      <mesh
        position={[0, footplateH / 2, -halfZ]}
        geometry={footplateGeo}
        material={footplateMaterial}
        receiveShadow
      />

      {braces.map((b) => (
        <mesh
          key={b.key}
          position={b.pos}
          rotation={[b.rotX, 0, 0]}
          geometry={b.isHorizontal ? braceHGeo : braceDiagGeo}
          material={braceMaterial}
          castShadow
        />
      ))}
    </group>
  );
}

const PalletRackModel = React.memo(function PalletRackModel({
  rackId = null,
  rackPosition = [0, 0, 0],
  rackRotation = [0, 0, 0],
  pallets = [],
  levels,
  quantity,
  palletsPerLevel,
  depth: depthProp,
  forkClearance,
}) {
  const layout = useMemo(
    () =>
      computeRackLayout(
        {
          levels,
          quantity,
          palletsPerLevel,
          depth: depthProp,
          forkClearance,
        },
        rackPosition,
        rackRotation,
        pallets,
        rackId
      ),
    [
      levels,
      quantity,
      palletsPerLevel,
      depthProp,
      forkClearance,
      rackPosition,
      rackRotation,
      pallets,
      rackId,
    ]
  );

  const postMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: RACK_CONFIG.postColor,
        roughness: 0.42,
        metalness: 0.45,
      }),
    []
  );

  const beamMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: RACK_CONFIG.beamColor,
        roughness: 0.38,
        metalness: 0.35,
      }),
    []
  );

  const braceMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: RACK_CONFIG.braceColor,
        roughness: 0.4,
        metalness: 0.65,
      }),
    []
  );

  const footplateMaterial = useMemo(
    () =>
      getSharedStandardMaterial({
        color: RACK_CONFIG.footplateColor,
        roughness: 0.5,
        metalness: 0.6,
      }),
    []
  );

  const {
    moduleCount,
    clearWidth,
    moduleStep,
    totalWidth,
    depth,
    postSize,
    beamHeight,
    beamDepth,
    totalHeight,
    levelsData,
  } = layout;

  const halfZ = depth / 2 - postSize / 2;
  const braceSpanZ = Math.max(0.1, halfZ * 2);
  const footplateH = 0.014;
  const footplateSize = postSize + 0.04;
  const connectorW = 0.032;
  const connectorH = beamHeight;

  const usableStart = 0.22;
  const usableEnd = Math.max(usableStart + 0.2, totalHeight - beamHeight / 2);
  const segmentCount = Math.max(2, Math.round((usableEnd - usableStart) / 0.62));
  const stepY = (usableEnd - usableStart) / segmentCount;
  const diagLen = Math.hypot(braceSpanZ, stepY);

  const geometries = useMemo(() => {
    const t = RACK_CONFIG.braceThickness;
    return {
      postGeo: new THREE.BoxGeometry(postSize, totalHeight, postSize),
      footplateGeo: new THREE.BoxGeometry(footplateSize, footplateH, footplateSize),
      braceHGeo: new THREE.BoxGeometry(t, t, braceSpanZ),
      braceDiagGeo: new THREE.BoxGeometry(t, t, diagLen),
      beamGeo: new THREE.BoxGeometry(clearWidth, beamHeight, beamDepth),
      connectorGeo: new THREE.BoxGeometry(connectorW, connectorH, beamDepth + 0.012),
    };
  }, [
    postSize,
    totalHeight,
    footplateSize,
    footplateH,
    braceSpanZ,
    diagLen,
    clearWidth,
    beamHeight,
    beamDepth,
    connectorW,
    connectorH,
  ]);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((geo) => geo.dispose());
    };
  }, [geometries]);

  const braces = useMemo(() => {
    const list = [
      { key: "h-bot", pos: [0, usableStart, 0], rotX: 0, isHorizontal: true },
      { key: "h-top", pos: [0, usableEnd, 0], rotX: 0, isHorizontal: true },
    ];

    levelsData.forEach((lvl) => {
      if (lvl.index === 0 || lvl.index === levelsData.length - 1) return;
      const y = lvl.beamTopY - beamHeight / 2;
      if (y > usableStart + 0.15 && y < usableEnd - 0.15) {
        list.push({
          key: `h-lvl-${lvl.index}`,
          pos: [0, y, 0],
          rotX: 0,
          isHorizontal: true,
        });
      }
    });

    const baseAngle = Math.atan2(stepY, braceSpanZ);
    for (let i = 0; i < segmentCount; i += 1) {
      const yCenter = usableStart + (i + 0.5) * stepY;
      const dir = i % 2 === 0 ? 1 : -1;
      list.push({
        key: `diag-${i}`,
        pos: [0, yCenter, 0],
        rotX: dir * baseAngle,
        isHorizontal: false,
      });
    }

    return list;
  }, [usableStart, usableEnd, levelsData, beamHeight, stepY, braceSpanZ, segmentCount]);

  const frameXPositions = useMemo(() => {
    const positions = [];
    for (let i = 0; i <= moduleCount; i += 1) {
      positions.push(-totalWidth / 2 + postSize / 2 + i * moduleStep);
    }
    return positions;
  }, [moduleCount, totalWidth, postSize, moduleStep]);

  const bayXPositions = useMemo(() => {
    const positions = [];
    for (let m = 0; m < moduleCount; m += 1) {
      positions.push(-totalWidth / 2 + postSize + clearWidth / 2 + m * moduleStep);
    }
    return positions;
  }, [moduleCount, totalWidth, postSize, clearWidth, moduleStep]);

  const beamZ = depth / 2 - beamDepth / 2;

  return (
    <group>
      {frameXPositions.map((fx, idx) => (
        <RackSideFrame
          key={`rack-frame-${idx}`}
          xPos={fx}
          halfZ={halfZ}
          postGeo={geometries.postGeo}
          footplateGeo={geometries.footplateGeo}
          footplateH={footplateH}
          braceHGeo={geometries.braceHGeo}
          braceDiagGeo={geometries.braceDiagGeo}
          braces={braces}
          totalHeight={totalHeight}
          postMaterial={postMaterial}
          braceMaterial={braceMaterial}
          footplateMaterial={footplateMaterial}
        />
      ))}

      {bayXPositions.map((bx, bayIdx) => (
        <group key={`rack-bay-${bayIdx}`} position={[bx, 0, 0]}>
          {levelsData.map((lvl) => {
            if (lvl.index === 0) return null;
            const beamCenterY = lvl.beamTopY - beamHeight / 2;
            return (
              <group key={`rack-lvl-${bayIdx}-${lvl.index}`}>
                <mesh
                  position={[0, beamCenterY, beamZ]}
                  geometry={geometries.beamGeo}
                  material={beamMaterial}
                  castShadow
                  receiveShadow
                />
                <mesh
                  position={[0, beamCenterY, -beamZ]}
                  geometry={geometries.beamGeo}
                  material={beamMaterial}
                  castShadow
                  receiveShadow
                />

                {[-1, 1].map((xSign) =>
                  [-1, 1].map((zSign) => (
                    <mesh
                      key={`conn-${bayIdx}-${lvl.index}-${xSign}-${zSign}`}
                      position={[
                        xSign * (clearWidth / 2 - connectorW / 2),
                        beamCenterY,
                        zSign * beamZ,
                      ]}
                      geometry={geometries.connectorGeo}
                      material={beamMaterial}
                      castShadow
                    />
                  ))
                )}
              </group>
            );
          })}
        </group>
      ))}
    </group>
  );
});

export default PalletRackModel;
