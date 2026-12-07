"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { getInstancedStandardMaterial } from "@/three/materialCache";

let cachedUnitCellGeo = null;
function getUnitCellGeometry() {
  if (!cachedUnitCellGeo) {
    cachedUnitCellGeo = new THREE.BoxGeometry(1, 0.002, 1);
  }
  return cachedUnitCellGeo;
}

/**
 * Algoritmo de interpolação de linha em grade (Bresenham) para não pular quadradinhos
 * durante arrasto rápido do mouse no modo marcação.
 */
function getLineCells(c0, r0, c1, r1) {
  const cells = [];
  const dx = Math.abs(c1 - c0);
  const dz = Math.abs(r1 - r0);
  const sx = c0 < c1 ? 1 : -1;
  const sz = r0 < r1 ? 1 : -1;
  let err = dx - dz;

  let currX = c0;
  let currZ = r0;

  while (true) {
    cells.push({ col: currX, row: currZ });
    if (currX === c1 && currZ === r1) break;
    const e2 = 2 * err;
    if (e2 > -dz) {
      err -= dz;
      currX += sx;
    }
    if (e2 < dx) {
      err += dx;
      currZ += sz;
    }
  }
  return cells;
}

function WarehouseFloorModel({
  width = 12,
  depth = 12,
  wireframe = false,
  color = "#b0b4b8",
  markingMode = false,
  markingTool = "paint",
  markingGridSize = 0.5,
  markingColor = "#FACC15",
  paintedCells = {},
  itemId,
  onUpdateProps,
  onSetOrbitEnabled,
}) {
  const groupRef = useRef(null);
  const isDraggingRef = useRef(false);
  const lastCellRef = useRef(null);
  const currentCellsRef = useRef(paintedCells || {});

  const [draftCells, setDraftCells] = useState(null);
  const [hoverCell, setHoverCell] = useState(null);

  const displayedCells = useMemo(
    () => draftCells ?? paintedCells ?? {},
    [draftCells, paintedCells]
  );
  const activeHoverCell = markingMode ? hoverCell : null;

  const safeW = Math.max(0.1, Number(width) || 10);
  const safeD = Math.max(0.1, Number(depth) || 10);
  const fixedThickness = 0.08;
  const cellSize = Math.max(0.05, Number(markingGridSize) || 0.5);

  const gridGeometry = useMemo(() => {
    if (!markingMode) return null;
    const pts = [];
    const hw = safeW / 2;
    const hd = safeD / 2;

    const minCol = Math.floor(-hw / cellSize);
    const maxCol = Math.ceil(hw / cellSize);
    for (let c = minCol; c <= maxCol; c++) {
      const x = Math.round(c * cellSize * 1000) / 1000;
      if (x >= -hw - 0.001 && x <= hw + 0.001) {
        pts.push(new THREE.Vector3(x, fixedThickness / 2 + 0.0015, -hd));
        pts.push(new THREE.Vector3(x, fixedThickness / 2 + 0.0015, hd));
      }
    }

    const minRow = Math.floor(-hd / cellSize);
    const maxRow = Math.ceil(hd / cellSize);
    for (let r = minRow; r <= maxRow; r++) {
      const z = Math.round(r * cellSize * 1000) / 1000;
      if (z >= -hd - 0.001 && z <= hd + 0.001) {
        pts.push(new THREE.Vector3(-hw, fixedThickness / 2 + 0.0015, z));
        pts.push(new THREE.Vector3(hw, fixedThickness / 2 + 0.0015, z));
      }
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [markingMode, safeW, safeD, fixedThickness, cellSize]);

  const hoverBoxGeo = useMemo(
    () => new THREE.BoxGeometry(cellSize * 0.99, 0.003, cellSize * 0.99),
    [cellSize]
  );

  const hoverEdgesGeo = useMemo(
    () => new THREE.EdgesGeometry(hoverBoxGeo),
    [hoverBoxGeo]
  );

  const getCellFromWorldPoint = useCallback(
    (worldPoint) => {
      if (!groupRef.current || !worldPoint) return null;
      groupRef.current.updateWorldMatrix(true, false);
      const local = groupRef.current.worldToLocal(worldPoint.clone());
      const px = local.x;
      const pz = local.z;

      const hw = safeW / 2;
      const hd = safeD / 2;
      if (Math.abs(px) > hw + 0.1 || Math.abs(pz) > hd + 0.1) return null;

      const col = Math.floor(px / cellSize);
      const row = Math.floor(pz / cellSize);
      const cx = (col + 0.5) * cellSize;
      const cz = (row + 0.5) * cellSize;

      return {
        col,
        row,
        key: `${col}_${row}`,
        cx: Math.round(cx * 1000) / 1000,
        cz: Math.round(cz * 1000) / 1000,
        size: cellSize,
      };
    },
    [safeW, safeD, cellSize]
  );

  const commitPaint = useCallback(() => {
    if (!onUpdateProps || !itemId) return;
    onUpdateProps(itemId, {
      paintedCells: { ...currentCellsRef.current },
    });
    setDraftCells(null);
  }, [onUpdateProps, itemId]);

  const paintCellsList = useCallback(
    (cellsToPaint) => {
      if (!cellsToPaint || cellsToPaint.length === 0) return;

      const current = { ...currentCellsRef.current };
      const isErase = markingTool === "erase";
      const activeColor = markingColor || "#FACC15";
      let changed = false;

      cellsToPaint.forEach(({ col, row }) => {
        const cx = Math.round((col + 0.5) * cellSize * 1000) / 1000;
        const cz = Math.round((row + 0.5) * cellSize * 1000) / 1000;

        if (Math.abs(cx) > safeW / 2 || Math.abs(cz) > safeD / 2) return;

        const key = `${col}_${row}`;

        if (isErase) {
          if (current[key]) {
            delete current[key];
            changed = true;
          }
        } else if (
          !current[key] ||
          current[key].color !== activeColor ||
          current[key].size !== cellSize
        ) {
          current[key] = {
            x: cx,
            z: cz,
            size: cellSize,
            color: activeColor,
          };
          changed = true;
        }
      });

      if (changed) {
        currentCellsRef.current = current;
        setDraftCells(current);
      }
    },
    [cellSize, safeW, safeD, markingTool, markingColor]
  );

  const handlePointerDown = (e) => {
    if (!markingMode || e.button !== 0) return;
    e.stopPropagation();

    if (e.target && e.target.setPointerCapture) {
      try {
        e.target.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported
      }
    }

    onSetOrbitEnabled?.(false);
    isDraggingRef.current = true;
    currentCellsRef.current = { ...(paintedCells || {}) };

    const cell = getCellFromWorldPoint(e.point);
    if (cell) {
      lastCellRef.current = { col: cell.col, row: cell.row };
      paintCellsList([cell]);
    }
  };

  const handlePointerMove = (e) => {
    if (!markingMode) return;
    e.stopPropagation();

    const cell = getCellFromWorldPoint(e.point);
    setHoverCell(cell);
    if (document.body.style.cursor !== "crosshair") {
      document.body.style.cursor = "crosshair";
    }

    if ((isDraggingRef.current || e.buttons === 1) && cell) {
      if (!isDraggingRef.current) {
        isDraggingRef.current = true;
        currentCellsRef.current = { ...(paintedCells || {}) };
        onSetOrbitEnabled?.(false);
      }

      if (lastCellRef.current) {
        const line = getLineCells(
          lastCellRef.current.col,
          lastCellRef.current.row,
          cell.col,
          cell.row
        );
        paintCellsList(line);
      } else {
        paintCellsList([cell]);
      }
      lastCellRef.current = { col: cell.col, row: cell.row };
    }
  };

  const handlePointerUp = (e) => {
    if (!markingMode) return;
    if (e) e.stopPropagation();

    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      lastCellRef.current = null;
      commitPaint();
    }

    onSetOrbitEnabled?.(true);
  };

  const handlePointerLeave = () => {
    setHoverCell(null);
    document.body.style.cursor = "default";
  };

  useEffect(() => {
    if (!markingMode) {
      document.body.style.cursor = "default";
    }
    return () => {
      document.body.style.cursor = "default";
    };
  }, [markingMode]);

  useEffect(() => {
    const handleGlobalPointerUp = () => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        lastCellRef.current = null;
        onSetOrbitEnabled?.(true);
        commitPaint();
      }
    };

    window.addEventListener("pointerup", handleGlobalPointerUp);
    return () => window.removeEventListener("pointerup", handleGlobalPointerUp);
  }, [commitPaint, onSetOrbitEnabled]);

  const cellList = useMemo(() => Object.entries(displayedCells), [displayedCells]);
  const cellsInstRef = useRef(null);
  const unitCellGeo = useMemo(() => getUnitCellGeometry(), []);
  const cellInstMat = useMemo(
    () =>
      getInstancedStandardMaterial({
        roughness: 0.35,
        metalness: 0.08,
        wireframe: false,
      }),
    []
  );
  const cellCapacity = useMemo(() => {
    const len = Math.max(64, cellList.length);
    return Math.pow(2, Math.ceil(Math.log2(len)));
  }, [cellList.length]);

  useLayoutEffect(() => {
    const mesh = cellsInstRef.current;
    if (!mesh) return;
    if (!mesh.instanceColor || mesh.instanceColor.count < cellCapacity) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(cellCapacity * 3).fill(1),
        3
      );
    }

    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const col = new THREE.Color();
    const yPos = fixedThickness / 2 + 0.0016;

    mesh.count = cellList.length;
    for (let i = 0; i < cellList.length; i++) {
      const [, cell] = cellList[i];
      const sz = (Number(cell.size) || cellSize) * 0.99;
      pos.set(cell.x, yPos, cell.z);
      scl.set(sz, 1, sz);
      mat4.compose(pos, quat, scl);
      mesh.setMatrixAt(i, mat4);
      col.set(cell.color || "#FACC15");
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  }, [cellList, cellSize, fixedThickness, cellCapacity]);

  const hoverVisual = useMemo(() => {
    if (!activeHoverCell) return null;
    const isErase = markingTool === "erase";
    const existing = displayedCells?.[activeHoverCell.key];

    if (isErase) {
      return {
        color: "#EF4444",
        opacity: existing ? 0.92 : 0.45,
        borderColor: "#EF4444",
      };
    }
    if (existing) {
      return {
        color: "#7dd3fc",
        opacity: 0.95,
        borderColor: "#ffffff",
      };
    }
    return {
      color: "#38bdf8",
      opacity: 0.8,
      borderColor: "#bae6fd",
    };
  }, [activeHoverCell, markingTool, displayedCells]);

  return (
    <group
      ref={groupRef}
      position={[0, -fixedThickness / 2, 0]}
      onPointerDown={markingMode ? handlePointerDown : undefined}
      onPointerMove={markingMode ? handlePointerMove : undefined}
      onPointerUp={markingMode ? handlePointerUp : undefined}
      onPointerLeave={markingMode ? handlePointerLeave : undefined}
    >
      <mesh
        onPointerDown={markingMode ? handlePointerDown : undefined}
        onPointerMove={markingMode ? handlePointerMove : undefined}
        onPointerUp={markingMode ? handlePointerUp : undefined}
        onPointerLeave={markingMode ? handlePointerLeave : undefined}
      >
        <boxGeometry args={[safeW, fixedThickness, safeD]} />
        <meshStandardMaterial
          color={color || "#b0b4b8"}
          roughness={0.85}
          metalness={0.05}
          wireframe={wireframe}
        />
      </mesh>

      {cellList.length > 0 && (
        <instancedMesh
          key={`floor-cells-${cellCapacity}`}
          ref={cellsInstRef}
          args={[unitCellGeo, cellInstMat, cellCapacity]}
          frustumCulled={false}
          raycast={() => null}
        />
      )}

      {markingMode && gridGeometry && (
        <lineSegments geometry={gridGeometry} raycast={() => null}>
          <lineBasicMaterial
            color="#ffffff"
            opacity={0.45}
            transparent
            depthWrite={false}
          />
        </lineSegments>
      )}

      {markingMode && activeHoverCell && hoverVisual && (
        <group
          position={[
            activeHoverCell.cx,
            fixedThickness / 2 + 0.0025,
            activeHoverCell.cz,
          ]}
        >
          <mesh geometry={hoverBoxGeo} renderOrder={999} raycast={() => null}>
            <meshBasicMaterial
              color={hoverVisual.color}
              opacity={hoverVisual.opacity}
              transparent
              depthTest={false}
            />
          </mesh>

          <lineSegments geometry={hoverEdgesGeo} renderOrder={1000} raycast={() => null}>
            <lineBasicMaterial color={hoverVisual.borderColor} depthTest={false} />
          </lineSegments>
        </group>
      )}
    </group>
  );
}

export default React.memo(WarehouseFloorModel);
