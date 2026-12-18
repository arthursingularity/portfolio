import { BOX_RAIL_METRICS, getBoxRailColumnCount } from "@/domain/warehouse/crateLayouts";
import {
  isBoxRailDynamicAddress,
  isPalletDynamicAddress,
} from "@/domain/warehouse/addressCodes";
import * as THREE from "three";
import {
  CAIXA_ALTURA,
  CAIXA_COMPRIMENTO,
  CAIXA_LARGURA,
  GAP_Y,
} from "@/domain/warehouse/crateCatalog";
import { DRAWER_G_CONFIG } from "@/domain/warehouse/drawerShelfConfig";
import { computePalletLocalExtents } from "@/domain/warehouse/palletMetrics";
import { computeRackLayout } from "@/domain/warehouse/rackLayout";
import { COMPRIMENTO_GARFO as COUNTERBALANCE_FORK_LENGTH } from "@/features/studio/models/CounterbalanceForkliftModel";
import { ALTURA_CARREGADOR } from "@/features/studio/models/ElectricChargerModel";
import { COMPRIMENTO_GARFO } from "@/features/studio/models/ElectricForkliftModel";
import { computeIndustrialWallMetrics } from "@/features/studio/models/IndustrialWallModel";
import { COUNTERBALANCE_FORKLIFT_DIMENSIONS } from "@/three/geometries/counterbalanceForkliftGeometries";
import { ELECTRIC_CHARGER_DIMENSIONS } from "@/three/geometries/electricChargerGeometries";
import { ELECTRIC_FORKLIFT_DIMENSIONS } from "@/three/geometries/electricForkliftGeometries";
import { GIRAFA_AZUL_DIMENSIONS } from "@/three/geometries/girafaAzulGeometries";

const _scratchMat = new THREE.Matrix4();
const _scratchInv = new THREE.Matrix4();
const _scratchBox = new THREE.Box3();
const _scratchVec = new THREE.Vector3();

function isHelperNode(node, root) {
  let curr = node;
  while (curr && curr !== root) {
    if (
      curr.name?.startsWith("__helper") ||
      curr.name?.startsWith("TransformControls") ||
      curr.userData?.isHelper ||
      curr.userData?.isGizmo ||
      curr.isTransformControls ||
      curr.type === "TransformControlsPlane"
    ) {
      return true;
    }
    curr = curr.parent;
  }
  return false;
}

/**
 * Calcula a BoundingBox local (THREE.Box3) exata e instantânea para qualquer item do cenário,
 * sem precisar percorrer todos os meshes no grafo do Three.js (suporte total a InstancedMesh batching).
 */
export function computeItemLocalBox(item, node = null, outBox = new THREE.Box3()) {
  outBox.makeEmpty();

  if (item) {
    const props = item.props || {};
    switch (item.type) {
      case "drawer_g": {
        const cfg = DRAWER_G_CONFIG;
        const scaleFactor = Math.max(0.01, (Number(cfg.tamanho) || 10) / 10);
        const W = Math.max(0.15, Number(cfg.width) || 0.37);
        const D = Math.max(0.2, Number(cfg.depth) || 0.55);
        const H = Math.max(
          0.1,
          (Number(cfg.height) || 0.22) * Math.max(0.1, Number(cfg.escalaAltura) || 1.0)
        );
        const barSize = cfg.barSize || 0.015;
        const plateThickness = cfg.plateThickness || 0.008;
        const sideGap = cfg.sideGap ?? 0.025;
        const depthGap = cfg.depthGap ?? 0.0025;
        const topGap = Math.max(0.002, Number(cfg.topGap) || 0.029);
        const effectiveLegH = cfg.hasFeet ? Math.max(0.005, Number(cfg.legHeight) || 0.14) : 0;

        const cageW = (W + sideGap * 2 + barSize * 2) * scaleFactor;
        const cageD = (Number(cfg.cageDepth) || D + depthGap * 2) * scaleFactor;
        const cageH = (barSize + H + topGap) * scaleFactor;
        const tierStep = cageH + plateThickness * scaleFactor;
        const legScaled = effectiveLegH * scaleFactor;

        let minY = 0;
        let maxY = legScaled + tierStep;
        if (props.tierIndex !== undefined) {
          const tIdx = Number(props.tierIndex) || 0;
          minY = tIdx === 0 ? 0 : legScaled + tIdx * tierStep;
          maxY = legScaled + (tIdx + 1) * tierStep;
        } else {
          const numDrawers = Math.min(5, Math.max(1, Number(props.quantity ?? props.levels) || 5));
          minY = 0;
          maxY = legScaled + numDrawers * tierStep;
        }

        outBox.min.set(-cageW / 2, minY, -cageD / 2);
        outBox.max.set(cageW / 2, maxY, cageD / 2);
        return outBox;
      }

      case "box": {
        const crateW = CAIXA_LARGURA;
        const crateD = CAIXA_COMPRIMENTO;
        const crateH = CAIXA_ALTURA;
        const { railH, postD, tabH, gapAbove6th, gapZ } = BOX_RAIL_METRICS;

        const hasRail = Boolean(props.rail || props.trilho);
        const hasVaral = Boolean(hasRail && (props.varal || props.showVaral));
        const isDoubleRail = Boolean(props.doubleRail || props.trilhoDuplo);
        const hideBoxes = isBoxRailDynamicAddress(props);
        const targetCount = hideBoxes ? 0 : (props.maxHeight ?? props.count ?? 6);
        const safeCount = Math.min(6, Math.max(0, targetCount));
        const columnCount = getBoxRailColumnCount(props);
        const colStep = crateW + GAP_Y;

        const bridgeLeft = columnCount === 1 && props.connectedLeft ? GAP_Y / 2 : 0;
        const bridgeRight = columnCount === 1 && props.connectedRight ? GAP_Y / 2 : 0;
        const baseY = hasRail ? railH : 0;

        const minX = -crateW / 2 - bridgeLeft;
        const maxX = crateW / 2 + bridgeRight + (columnCount - 1) * colStep;
        const minZ = hasVaral ? -crateD / 2 - postD : -crateD / 2;
        const maxZ = isDoubleRail ? crateD / 2 + gapZ + crateD : crateD / 2;

        let maxY = crateH;
        if (hasVaral) {
          const stackTopY = railH + 6 * crateH + 5 * GAP_Y;
          maxY = stackTopY + gapAbove6th + tabH;
        } else if (safeCount > 0) {
          maxY = baseY + safeCount * crateH + (safeCount - 1) * GAP_Y;
        } else if (hasRail) {
          maxY = railH;
        }

        outBox.min.set(minX, 0, minZ);
        outBox.max.set(maxX, maxY, maxZ);
        return outBox;
      }

      case "pallet": {
        const effectiveProps = isPalletDynamicAddress(props)
          ? { ...props, boxCount: 0 }
          : props;
        const ext = computePalletLocalExtents(effectiveProps);
        outBox.min.set(ext.minX, ext.minY, ext.minZ);
        outBox.max.set(ext.maxX, ext.maxY, ext.maxZ);
        return outBox;
      }

      case "floor": {
        const w = Math.max(0.1, Number(props.width) || 10);
        const d = Math.max(0.1, Number(props.depth) || 10);
        outBox.min.set(-w / 2, -0.08, -d / 2);
        outBox.max.set(w / 2, 0, d / 2);
        return outBox;
      }

      case "wall": {
        const w = Math.max(0.01, Number(props.width) || 0.2);
        const h = Math.max(0.01, Number(props.height) || 2.8);
        const d = Math.max(0.01, Number(props.depth) || 4.0);
        outBox.min.set(-w / 2, 0, -d / 2);
        outBox.max.set(w / 2, h, d / 2);
        return outBox;
      }

      case "industrial_wall": {
        const m = computeIndustrialWallMetrics(props);
        outBox.min.set(-m.totalWidth / 2, 0, -m.depth / 2);
        outBox.max.set(m.totalWidth / 2, m.height, m.depth / 2);
        return outBox;
      }

      case "bar": {
        const w = Math.max(0.005, Number(props.width) || 0.05);
        const h = Math.max(0.005, Number(props.height) || 0.05);
        const d = Math.max(0.01, Number(props.depth) || 2.0);
        outBox.min.set(-w / 2, 0, -d / 2);
        outBox.max.set(w / 2, h, d / 2);
        return outBox;
      }

      case "cube": {
        const w = Math.max(0.01, Number(props.width) || 1.0);
        const h = Math.max(0.01, Number(props.height) || 1.0);
        const d = Math.max(0.01, Number(props.depth) || 1.0);
        outBox.min.set(-w / 2, 0, -d / 2);
        outBox.max.set(w / 2, h, d / 2);
        return outBox;
      }

      case "table": {
        const w = Math.max(0.3, Number(props.width) || 1.4);
        const h = Math.max(0.2, Number(props.height) || 0.75);
        const d = Math.max(0.3, Number(props.depth) || 0.75);
        const extraTop = props.showComputer ? 0.4 : 0;
        const maxY = props.showChair ? Math.max(h + extraTop, 0.86) : h + extraTop;
        const minX = props.showChair ? Math.min(-w / 2, -0.26) : -w / 2;
        const maxX = props.showChair ? Math.max(w / 2, 0.26) : w / 2;
        const maxZ = props.showChair ? d / 2 + 0.49 : d / 2;
        outBox.min.set(minX, 0, -d / 2);
        outBox.max.set(maxX, maxY, maxZ);
        return outBox;
      }

      case "rack": {
        if (node) break;
        const layout = computeRackLayout(props);
        outBox.min.set(-layout.totalWidth / 2, 0, -layout.depth / 2);
        outBox.max.set(layout.totalWidth / 2, layout.totalHeight, layout.depth / 2);
        return outBox;
      }

      case "electric_forklift":
      case "forklift": {
        const { halfWidth, halfLength, height, zChassisRear, zMastFront } =
          ELECTRIC_FORKLIFT_DIMENSIONS;
        const safeLift = Math.max(0, Math.min(2.2, Number(props.forkElevation) || 0));
        const innerMastLift = Math.max(0, safeLift - 1.05);
        const platformDeployed = props.platformDeployed !== false;
        const sideArmsDeployed = props.sideArmsDeployed !== false;
        const minZ = platformDeployed || sideArmsDeployed ? -halfLength : zChassisRear - 0.04;
        const maxZ = zMastFront + Math.max(0.5, Number(COMPRIMENTO_GARFO) || 1);
        const maxY = Math.max(height, 2.415 + innerMastLift);
        outBox.min.set(-halfWidth, 0, minZ);
        outBox.max.set(halfWidth, maxY, maxZ);
        return outBox;
      }

      case "counterbalance_forklift": {
        const { halfWidth, height, zCounterweightRear, zForkHeelFront, mastTopHeight } =
          COUNTERBALANCE_FORKLIFT_DIMENSIONS;
        const safeLift = Math.max(0, Math.min(3.3, Number(props.forkElevation) || 0));
        const innerMastLift = Math.max(0, safeLift * 0.5);
        const maxZ =
          zForkHeelFront + Math.max(0.6, Number(COUNTERBALANCE_FORK_LENGTH) || 1.155);
        const maxY = Math.max(height, mastTopHeight + innerMastLift);
        outBox.min.set(-halfWidth, 0, zCounterweightRear);
        outBox.max.set(halfWidth, maxY, maxZ);
        return outBox;
      }

      case "girafa_azul": {
        const { halfWidth, halfLength, height } = GIRAFA_AZUL_DIMENSIONS;
        const safeLift = Math.max(0, Math.min(6.0, Number(props.platformElevation) || 0));
        outBox.min.set(-halfWidth, 0, -halfLength);
        outBox.max.set(halfWidth, height + safeLift, halfLength);
        return outBox;
      }

      case "electric_charger": {
        const { halfWidth, halfLength, height, standHeight } =
          ELECTRIC_CHARGER_DIMENSIONS;
        const showStand = props.showStand !== false;
        const extraHeight = (Math.max(0.4, Number(ALTURA_CARREGADOR) || 1) - 1) * 0.37;
        const baseMaxY = showStand ? height : height - standHeight;
        outBox.min.set(-halfWidth, 0, -halfLength);
        outBox.max.set(halfWidth, baseMaxY + extraHeight, halfLength);
        return outBox;
      }

      default:
        break;
    }
  }

  // Fallback por travessia apenas para modelos compostos ("joined" ou custom)
  if (node) {
    node.updateMatrixWorld(true);
    _scratchInv.copy(node.matrixWorld).invert();
    node.traverse((child) => {
      if (!child.isMesh || !child.geometry || !child.visible) return;
      if (isHelperNode(child, node)) return;
      if (!child.geometry.boundingBox) {
        child.geometry.computeBoundingBox();
      }
      if (child.geometry.boundingBox) {
        _scratchBox.copy(child.geometry.boundingBox);
        child.updateMatrixWorld(true);
        _scratchMat.copy(child.matrixWorld).premultiply(_scratchInv);
        _scratchBox.applyMatrix4(_scratchMat);
        outBox.union(_scratchBox);
      }
    });
  }

  return outBox;
}

/**
 * Calcula o centro local de qualquer modelo instantaneamente.
 */
export function getItemLocalCenterFast(node, item) {
  const box = computeItemLocalBox(item, node, _scratchBox);
  if (!box.isEmpty()) {
    return box.getCenter(_scratchVec).clone();
  }
  return new THREE.Vector3(0, 0.5, 0);
}
