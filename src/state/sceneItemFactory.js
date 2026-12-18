import {
  getBoxRailAddressCodeName,
  getDefaultAddressCode,
  getPalletAddressCodeName,
} from "@/domain/warehouse/addressCodes";
import {
  CAIXA_GANCHO_PER_LAYER,
  DEFAULT_BOX_COLOR,
  DRAWER_G_STANDARD_NAME,
  MAX_CAIXA_GANCHO_BOXES,
} from "@/domain/warehouse/crateCatalog";
import { getDrawerGColumnStep } from "@/domain/warehouse/drawerShelfConfig";
import { INDUSTRIAL_WALL_DEFAULTS } from "@/features/studio/models/IndustrialWallModel";
import { isAddressItemType } from "@/domain/warehouse/modelCapabilities";
import {
  PALETE_TOPO_GAP,
  PORTA_PALETE_PROFUNDIDADE,
} from "@/domain/warehouse/rackLayout";

/** Altura padrão de geração dos objetos (eixo Y Three.js) acima do grid. */
export const DEFAULT_SPAWN_Z = 0.145;

/** Cenário padrão inicial: apenas o Piso. */
export const WAREHOUSE_TEMPLATE = [
  {
    id: "floor-main",
    type: "floor",
    name: "Piso",
    position: [0, DEFAULT_SPAWN_Z, 0],
    rotation: [0, 0, 0],
    props: {
      width: 16,
      depth: 14,
      thickness: 0.08,
      showDemarcation: true,
      color: "#b0b4b8",
      paintedCells: {},
    },
  },
];

export function resolvePalletName(props = {}) {
  return getPalletAddressCodeName(props, {
    caixaGanchoMax: MAX_CAIXA_GANCHO_BOXES,
    caixaGanchoPerLayer: CAIXA_GANCHO_PER_LAYER,
  });
}

export function computeSpawnPosition(items) {
  const mainFloor = items.find(
    (it) =>
      it.type === "floor" &&
      !it.hidden &&
      Boolean(it.isMainFloor || it.props?.isMain || it.props?.isMainFloor)
  );
  if (!mainFloor) return [0, DEFAULT_SPAWN_Z, 0];

  const floorTopY = mainFloor.position?.[1] ?? DEFAULT_SPAWN_Z;
  return [
    Math.round((mainFloor.position?.[0] || 0) * 10000) / 10000,
    Math.round(floorTopY * 10000) / 10000,
    Math.round((mainFloor.position?.[2] || 0) * 10000) / 10000,
  ];
}

export function createInitialDrawerShelfItems({ items, spawnPos, projectName }) {
  const timestamp = Date.now();
  const groupId = `drawer_group_${timestamp}`;
  const parentFolderId = `folder_drawer_${timestamp}`;
  const existingParentNames = new Set(
    items
      .map((it) =>
        (
          it.parentFolderName ||
          it.props?.parentFolderName ||
          it.folderName ||
          it.props?.folderName ||
          ""
        ).toUpperCase()
      )
      .filter(Boolean)
  );

  let shelfNum = 1;
  while (existingParentNames.has(`PRATELEIRA G ${shelfNum}`)) {
    shelfNum++;
  }
  const parentFolderName = `PRATELEIRA G ${shelfNum}`;
  const defaultCols = 4;
  const colStep = getDrawerGColumnStep();
  const defaultAddrCode = getDefaultAddressCode(projectName);

  const newItems = [];
  const newIds = [];

  for (let c = 0; c < defaultCols; c++) {
    const colPos = [
      Math.round((spawnPos[0] + c * colStep) * 10000) / 10000,
      spawnPos[1],
      spawnPos[2],
    ];
    for (let i = 0; i < 5; i++) {
      const itemId = `drawer_g-${timestamp}-c${c}-${i + 1}`;
      const fId = `folder_addr_${itemId}`;
      newIds.push(itemId);
      newItems.push({
        id: itemId,
        type: "drawer_g",
        isMultiplied: true,
        groupId,
        parentFolderId,
        parentFolderName,
        folderId: fId,
        folderName: defaultAddrCode,
        name: DRAWER_G_STANDARD_NAME,
        position: colPos,
        rotation: [0, 0, 0],
        props: {
          tierIndex: i,
          colIndex: c,
          isMultiplied: true,
          groupId,
          parentFolderId,
          parentFolderName,
          folderId: fId,
          folderName: defaultAddrCode,
          color: "#26272B",
          cageColor: "#ff6600",
          plateColor: "#DBDBDB",
        },
      });
    }
  }

  return { newItems, newIds };
}

export function createSceneItem({ type, items, spawnPos, projectName }) {
  const timestamp = Date.now();
  const isAddressType = isAddressItemType(type);
  const defaultAddrCode = getDefaultAddressCode(projectName);
  const folderId = isAddressType ? `folder_addr_${type}-${timestamp}` : undefined;
  const folderName = isAddressType ? defaultAddrCode : undefined;

  const newItem = {
    id: `${type}-${timestamp}`,
    type,
    name: `${type.toUpperCase()} #${Math.floor(Math.random() * 900 + 100)}`,
    folderId,
    folderName,
    position: type === "floor" ? [0, DEFAULT_SPAWN_Z, 0] : [...spawnPos],
    rotation: [0, 0, 0],
    props: isAddressType ? { folderId, folderName } : {},
  };

  switch (type) {
    case "rack": {
      const rackCount = items.filter((it) => it.type === "rack").length + 1;
      newItem.name = `Porta-Paletes ${rackCount}`;
      newItem.props = {
        levels: 3,
        quantity: 1,
        palletsPerLevel: 2,
        depth: PORTA_PALETE_PROFUNDIDADE,
        forkClearance: PALETE_TOPO_GAP,
      };
      break;
    }
    case "pallet": {
      const initialPalletProps = {
        boxCount: 0,
        boxType: "plastica",
        boxColor: DEFAULT_BOX_COLOR,
        addressType: "D",
      };
      newItem.name = resolvePalletName(initialPalletProps);
      newItem.props = { ...newItem.props, ...initialPalletProps };
      break;
    }
    case "cargo_red":
      newItem.name = "Carga Vermelha";
      newItem.props = { layers: 3 };
      break;
    case "cargo_gray":
      newItem.name = "Carga Cinza";
      newItem.props = { layers: 4 };
      break;
    case "floor":
      newItem.name = "Piso";
      newItem.props = {
        width: 10,
        depth: 10,
        thickness: 0.1,
        showDemarcation: true,
        color: "#b0b4b8",
        paintedCells: {},
      };
      break;
    case "electric_forklift":
    case "forklift": {
      const count =
        items.filter(
          (it) => it.type === "electric_forklift" || it.type === "forklift"
        ).length + 1;
      newItem.name = count === 1 ? "Electric Forklift" : `Electric Forklift ${count}`;
      newItem.props = {
        bodyColor: "#f2b705",
        forkElevation: 0,
        platformDeployed: true,
        sideArmsDeployed: true,
      };
      break;
    }
    case "counterbalance_forklift": {
      const count =
        items.filter((it) => it.type === "counterbalance_forklift").length + 1;
      newItem.name =
        count === 1
          ? "Empilhadeira Contrabalançada"
          : `Empilhadeira Contrabalançada ${count}`;
      newItem.props = {
        bodyColor: "#f0aa1e",
        forkElevation: 0,
      };
      break;
    }
    case "girafa_azul": {
      const count = items.filter((it) => it.type === "girafa_azul").length + 1;
      newItem.name = count === 1 ? "Girafa Azul" : `Girafa Azul ${count}`;
      newItem.props = {
        bodyColor: "#0088e0",
        platformElevation: 0,
      };
      break;
    }
    case "electric_charger": {
      const count =
        items.filter((it) => it.type === "electric_charger").length + 1;
      newItem.name =
        count === 1 ? "Carregador Elétrico" : `Carregador Elétrico ${count}`;
      newItem.props = {
        bodyColor: "#f4ae00",
        showStand: true,
      };
      break;
    }
    case "column":
      newItem.name = "Coluna Estrutural";
      newItem.props = { height: 4.5, size: 0.5 };
      break;
    case "box": {
      const initialBoxProps = {
        columns: 1,
        maxHeight: 6,
        addressType: "F",
        rail: false,
        trilho: false,
        varal: false,
        doubleRail: false,
        trilhoDuplo: false,
        colorSeed: Math.random(),
        boxColor: "#E0E0E0",
        selectedColors: ["#E0E0E0"],
        boxColors: [
          "#E0E0E0",
          "#E0E0E0",
          "#E0E0E0",
          "#E0E0E0",
          "#E0E0E0",
          "#E0E0E0",
        ],
      };
      newItem.name = getBoxRailAddressCodeName(initialBoxProps);
      newItem.props = { ...newItem.props, ...initialBoxProps };
      break;
    }
    case "wall":
      newItem.name = `Parede ${items.filter((it) => it.type === "wall").length + 1}`;
      newItem.props = { width: 0.2, height: 2.8, depth: 4.0, color: "#d1d5db" };
      break;
    case "industrial_wall":
      newItem.name = `Parede Industrial ${items.filter((it) => it.type === "industrial_wall").length + 1}`;
      newItem.props = { ...INDUSTRIAL_WALL_DEFAULTS };
      break;
    case "bar":
      newItem.name = `Barra ${items.filter((it) => it.type === "bar").length + 1}`;
      newItem.props = { width: 0.05, height: 0.05, depth: 2.0, color: "#383d42" };
      break;
    case "cube":
      newItem.name = `Cubo ${items.filter((it) => it.type === "cube").length + 1}`;
      newItem.props = { width: 1.0, height: 1.0, depth: 1.0, color: "#3b82f6" };
      break;
    case "table":
      newItem.name = `Mesa ${items.filter((it) => it.type === "table").length + 1}`;
      newItem.props = {
        width: 1.4,
        height: 0.75,
        depth: 0.75,
        topThickness: 0.03,
        color: "#ffffff",
        legColor: "#FF6600",
        showComputer: false,
        showChair: false,
      };
      break;
    default:
      break;
  }

  return newItem;
}
