"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

const VERTEX_SHADER = `
  varying vec3 vLocalPosition;
  varying vec4 vWorldPosition;

  uniform vec3 worldCamProjPosition;
  uniform vec3 worldPlanePosition;
  uniform float fadeDistance;

  void main() {
    vec3 pos = position.xzy * (1.0 + fadeDistance);
    vec3 offset = worldCamProjPosition - worldPlanePosition;
    vWorldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPosition.xyz += offset;
    vLocalPosition = pos + offset;

    gl_Position = projectionMatrix * viewMatrix * vWorldPosition;
  }
`;

const FRAGMENT_SHADER = `
  varying vec3 vLocalPosition;
  varying vec4 vWorldPosition;

  uniform vec3 worldCamProjPosition;
  uniform float cellSize;
  uniform float sectionSize;
  uniform vec3 cellColor;
  uniform vec3 sectionColor;
  uniform vec3 xAxisColor;
  uniform vec3 zAxisColor;
  uniform float cellThickness;
  uniform float sectionThickness;
  uniform float axisThickness;
  uniform float fadeDistance;
  uniform float fadeStrength;

  float getGrid(float size, float thickness) {
    vec2 coord = vLocalPosition.xz / size;
    vec2 fw = fwidth(coord);

    vec2 g = abs(fract(coord - 0.5) - 0.5);
    vec2 line = 1.0 - smoothstep(vec2(0.0), fw * max(1.0, thickness * 1.5), g);
    float grid = max(line.x, line.y);

    float maxFw = max(fw.x, fw.y);
    float lodFade = 1.0 - smoothstep(0.15, 0.75, maxFw);
    return grid * lodFade;
  }

  void main() {
    float g1 = getGrid(cellSize, cellThickness);
    float g2 = getGrid(sectionSize, sectionThickness);

    float fz = fwidth(vLocalPosition.z);
    float distZ = abs(vLocalPosition.z);
    float axisX = 1.0 - smoothstep(0.0, max(0.001, fz * axisThickness * 1.6), distZ);

    float fx = fwidth(vLocalPosition.x);
    float distX = abs(vLocalPosition.x);
    float axisZ = 1.0 - smoothstep(0.0, max(0.001, fx * axisThickness * 1.6), distX);

    float gridTotal = g1 + g2;
    float axisTotal = max(axisX, axisZ);
    if (gridTotal <= 0.0005 && axisTotal <= 0.0005) discard;

    float dist = distance(worldCamProjPosition, vWorldPosition.xyz);
    float d = clamp(1.0 - (dist / fadeDistance), 0.0, 1.0);
    float fade = pow(d, fadeStrength);

    if (fade <= 0.0005) discard;

    vec3 color = mix(cellColor, sectionColor, min(1.0, sectionThickness * g2));
    float alpha = gridTotal * fade;
    alpha = mix(0.65 * alpha, alpha, g2);

    if (axisTotal > 0.001) {
      vec3 axisColor = axisX > axisZ ? xAxisColor : zAxisColor;
      if (axisX > 0.0 && axisZ > 0.0) {
        axisColor = mix(zAxisColor, xAxisColor, axisX / (axisX + axisZ));
      }
      color = mix(color, axisColor, axisTotal);
      alpha = max(alpha, axisTotal * fade);
    }

    if (alpha <= 0.0) discard;

    gl_FragColor = vec4(color, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function BlenderUnifiedGrid({
  gridSize = 120,
  cellSize = 1,
  sectionSize = 5,
  fadeDistance = 120,
  fadeStrength = 1.0,
}) {
  const meshRef = useRef(null);
  const materialRef = useRef(null);
  const plane = useMemo(() => new THREE.Plane(), []);
  const upVector = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const zeroVector = useMemo(() => new THREE.Vector3(0, 0, 0), []);

  const initialUniforms = useMemo(
    () => ({
      cellSize: { value: 1 },
      sectionSize: { value: 5 },
      cellColor: { value: new THREE.Color("#4e4e53") },
      sectionColor: { value: new THREE.Color("#686870") },
      xAxisColor: { value: new THREE.Color("#e03535") },
      zAxisColor: { value: new THREE.Color("#52b536") },
      cellThickness: { value: 1.0 },
      sectionThickness: { value: 1.0 },
      axisThickness: { value: 0.9 },
      fadeDistance: { value: 120 },
      fadeStrength: { value: 1.0 },
      worldCamProjPosition: { value: new THREE.Vector3() },
      worldPlanePosition: { value: new THREE.Vector3() },
    }),
    []
  );

  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;
    mat.uniforms.cellSize.value = cellSize;
    mat.uniforms.sectionSize.value = sectionSize;
    mat.uniforms.fadeDistance.value = fadeDistance;
    mat.uniforms.fadeStrength.value = fadeStrength;
  }, [cellSize, sectionSize, fadeDistance, fadeStrength]);

  useFrame((state) => {
    const mat = materialRef.current;
    if (!meshRef.current || !mat) return;
    plane
      .setFromNormalAndCoplanarPoint(upVector, zeroVector)
      .applyMatrix4(meshRef.current.matrixWorld);
    plane.projectPoint(state.camera.position, mat.uniforms.worldCamProjPosition.value);
    mat.uniforms.worldPlanePosition.value
      .set(0, 0, 0)
      .applyMatrix4(meshRef.current.matrixWorld);
  });

  return (
    <mesh
      ref={meshRef}
      frustumCulled={false}
      position={[0, -0.0005, 0]}
      renderOrder={0}
      raycast={() => null}
    >
      <planeGeometry args={[gridSize, gridSize]} />
      <shaderMaterial
        ref={materialRef}
        transparent
        depthTest
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-1.0}
        polygonOffsetUnits={-4.0}
        side={THREE.DoubleSide}
        extensions={{ derivatives: true }}
        uniforms={initialUniforms}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
      />
    </mesh>
  );
}

function BlenderOriginCursor() {
  const crosshairGeo = useMemo(() => {
    const pts = [
      new THREE.Vector3(-0.35, 0, 0),
      new THREE.Vector3(0.35, 0, 0),
      new THREE.Vector3(0, 0, -0.35),
      new THREE.Vector3(0, 0, 0.35),
      new THREE.Vector3(0, -0.35, 0),
      new THREE.Vector3(0, 0.35, 0),
    ];
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, []);

  return (
    <group position={[0, 0.001, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
        <ringGeometry args={[0.22, 0.25, 48]} />
        <meshBasicMaterial color="#ea3838" side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
        <ringGeometry args={[0.25, 0.27, 48]} />
        <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <lineSegments geometry={crosshairGeo} renderOrder={10}>
        <lineBasicMaterial color="#18181b" depthWrite={false} transparent opacity={0.8} />
      </lineSegments>
      <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
        <circleGeometry args={[0.03, 16]} />
        <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

export default function BlenderViewportGrid({
  gridSize = 120,
  cellSize = 1,
  sectionSize = 5,
  fadeDistance = 120,
}) {
  return (
    <group position={[0, 0, 0]}>
      <BlenderUnifiedGrid
        gridSize={gridSize}
        cellSize={cellSize}
        sectionSize={sectionSize}
        fadeDistance={fadeDistance}
        fadeStrength={1.0}
      />
      <BlenderOriginCursor />
    </group>
  );
}
