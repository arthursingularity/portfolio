import * as THREE from "three";
import {
  CAIXA_ALTURA,
  CAIXA_COMPRIMENTO,
  CAIXA_LARGURA,
  GAP_Y,
} from "@/domain/warehouse/crateCatalog";
import { BOX_RAIL_METRICS } from "@/domain/warehouse/crateLayouts";
import { DRAWER_G_CONFIG } from "@/domain/warehouse/drawerShelfConfig";
import { computePalletLocalExtents } from "@/domain/warehouse/palletMetrics";
import { computeRackLayout } from "@/domain/warehouse/rackLayout";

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
        const targetCount = props.maxHeight ?? props.count ?? 6;
        const safeCount = Math.min(6, Math.max(0, targetCount));

        const bridgeLeft = props.connectedLeft ? GAP_Y / 2 : 0;
        const bridgeRight = props.connectedRight ? GAP_Y / 2 : 0;
        const baseY = hasRail ? railH : 0;

        const minX = -crateW / 2 - bridgeLeft;
        const maxX = crateW / 2 + bridgeRight;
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
        const ext = computePalletLocalExtents(props);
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
