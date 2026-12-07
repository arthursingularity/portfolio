"use client";

import React from "react";
import CubeModel from "./CubeModel";
import MetalBarModel from "./MetalBarModel";
import WallModel from "./WallModel";
import WarehouseFloorModel from "./WarehouseFloorModel";
import WorkstationTableModel from "./WorkstationTableModel";

/**
 * JoinedCompositeModel (Modelo Combinado / União de Peças via Ctrl+J)
 */
function JoinedCompositeModel({ parts = [] }) {
  if (!parts || parts.length === 0) return null;

  return (
    <group>
      {parts.map((part, index) => {
        const key = part.id || `part-${index}`;
        const pos = part.position || [0, 0, 0];
        const rot = part.rotation || [0, 0, 0];
        const scl = part.scale || [1, 1, 1];

        return (
          <group key={key} position={pos} rotation={rot} scale={scl}>
            {part.type === "wall" && <WallModel {...part.props} />}
            {part.type === "bar" && <MetalBarModel {...part.props} />}
            {part.type === "cube" && <CubeModel {...part.props} />}
            {part.type === "table" && <WorkstationTableModel {...part.props} />}
            {part.type === "floor" && <WarehouseFloorModel {...part.props} />}
            {part.type === "joined" && <JoinedCompositeModel {...part.props} />}
          </group>
        );
      })}
    </group>
  );
}

export default React.memo(JoinedCompositeModel);
