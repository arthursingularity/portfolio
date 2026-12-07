import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  BASE_DIMENSIONS,
  DRAWER_G_CONFIG,
} from "@/domain/warehouse/drawerShelfConfig";

const geometryCache = new Map();

/**
 * Constrói e funde todas as partes da GAVETA GG em geometrias compactas baseadas em DRAWER_G_CONFIG.
 */
export function getDrawerGeometries(customDivDims = {}) {
  const cfg = DRAWER_G_CONFIG;
  const W = Math.max(0.15, Number(cfg.width) || BASE_DIMENSIONS.width);
  const D = Math.max(0.2, Number(cfg.depth) || BASE_DIMENSIONS.depth);
  const H = Math.max(
    0.1,
    (Number(cfg.height) || BASE_DIMENSIONS.height) *
      Math.max(0.1, Number(cfg.escalaAltura) || 1.0)
  );
  const topGap = cfg.topGap;
  const effectiveLegH = cfg.hasFeet ? Math.max(0.005, Number(cfg.legHeight) || 0.04) : 0;

  const divDims = { ...cfg.divisoria, ...customDivDims };
  const divW = Number(divDims.width) || W - 0.012;
  const divD = Number(divDims.depth) || D - 0.012;
  const divH = Number(divDims.height) || H * 0.42;
  const divThick = Number(divDims.thickness) || 0.007;

  const cacheKey = `${W.toFixed(4)}_${D.toFixed(4)}_${H.toFixed(4)}_${Number(topGap).toFixed(4)}_${effectiveLegH.toFixed(4)}_${divW.toFixed(4)}_${divD.toFixed(4)}_${divH.toFixed(4)}_${divThick.toFixed(4)}_${cfg.barSize.toFixed(4)}_${cfg.plateThickness.toFixed(4)}_${cfg.sideGap.toFixed(4)}_${Number(cfg.cageDepth || 0).toFixed(4)}_${Number(cfg.depthGap || 0).toFixed(4)}`;
  if (geometryCache.has(cacheKey)) {
    return geometryCache.get(cacheKey);
  }

  const t = cfg.wallThickness || 0.006;
  const Hf = H * 0.42;
  const bottomCurveH = H * 0.3;
  const bottomCurveZ = D * 0.16;
  const innerW = W - t * 2;
  const div3XOffset = (innerW + divThick) / 6;

  const barSize = cfg.barSize || 0.015;
  const plateThickness = cfg.plateThickness || 0.008;
  const sideGap = cfg.sideGap ?? 0.025;
  const depthGap = cfg.depthGap ?? 0.0025;
  const clearanceTop = Math.max(0.002, Number(topGap) || 0.029);

  const cageW = W + sideGap * 2 + barSize * 2;
  const cageD = Number(cfg.cageDepth) || D + depthGap * 2;
  const cageH = barSize + H + clearanceTop;

  const zFront = -D / 2;
  const zRear = D / 2;
  const zSlopeStart = zFront + D * 0.25;
  const zSlopeTop = zFront + D * 0.2;
  const Z = (z) => -z;

  // 1. Parede Lateral Esquerda
  const shapeSide = new THREE.Shape();
  shapeSide.moveTo(Z(zFront + bottomCurveZ), 0);
  shapeSide.lineTo(Z(zRear), 0);
  shapeSide.lineTo(Z(zRear), H);
  shapeSide.lineTo(Z(zSlopeStart), H);
  shapeSide.quadraticCurveTo(Z(zSlopeStart - 0.012), H, Z(zSlopeTop), H - 0.014);
  shapeSide.lineTo(Z(zFront + 0.01), Hf + 0.008);
  shapeSide.quadraticCurveTo(Z(zFront), Hf + 0.002, Z(zFront), Hf - 0.006);
  shapeSide.lineTo(Z(zFront), bottomCurveH);
  shapeSide.quadraticCurveTo(Z(zFront + 0.006), 0.004, Z(zFront + bottomCurveZ), 0);
  shapeSide.closePath();

  const sideWallLeft = new THREE.ExtrudeGeometry(shapeSide, {
    steps: 1,
    depth: t,
    curveSegments: 4,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.001,
    bevelThickness: 0.001,
  });
  sideWallLeft.translate(0, 0, -t / 2);
  sideWallLeft.rotateY(Math.PI / 2);
  sideWallLeft.translate(-W / 2 + t / 2, 0, 0);

  // 2. Parede Lateral Direita
  const sideWallRight = sideWallLeft.clone();
  sideWallRight.translate(W - t, 0, 0);

  // 3. Frente e Fundo Curvado
  const shapeFront = new THREE.Shape();
  shapeFront.moveTo(Z(zFront), Hf);
  shapeFront.lineTo(Z(zFront), bottomCurveH);
  shapeFront.quadraticCurveTo(Z(zFront + 0.006), 0.004, Z(zFront + bottomCurveZ), 0);
  shapeFront.lineTo(Z(zRear), 0);
  shapeFront.lineTo(Z(zRear), t);
  shapeFront.lineTo(Z(zFront + bottomCurveZ), t);
  shapeFront.quadraticCurveTo(Z(zFront + t + 0.006), t + 0.004, Z(zFront + t), bottomCurveH);
  shapeFront.lineTo(Z(zFront + t), Hf);
  shapeFront.closePath();

  const frontBottomCurve = new THREE.ExtrudeGeometry(shapeFront, {
    steps: 1,
    depth: innerW,
    curveSegments: 4,
    bevelEnabled: false,
  });
  frontBottomCurve.translate(0, 0, -innerW / 2);
  frontBottomCurve.rotateY(Math.PI / 2);

  // 4. Friso Frontal da Borda
  const lipThickness = 0.007;
  const lipDepth = lipThickness * 1.4;
  const frontLip = new THREE.BoxGeometry(W, lipThickness, lipDepth);
  frontLip.translate(0, Hf - 0.002, zFront + lipDepth / 2);

  // 5. Parede Traseira
  const backWall = new THREE.BoxGeometry(W - t * 2, H, t);
  backWall.translate(0, H / 2, zRear - t / 2);

  const drawerParts = [
    sideWallLeft,
    sideWallRight,
    frontBottomCurve,
    frontLip,
    backWall,
  ].map((g) => (g.index ? g.toNonIndexed() : g));

  const rawDrawer = mergeGeometries(drawerParts, false);
  rawDrawer.computeVertexNormals();
  const drawerBodyGeo = mergeVertices(rawDrawer);

  sideWallLeft.dispose();
  sideWallRight.dispose();
  frontBottomCurve.dispose();
  frontLip.dispose();
  backWall.dispose();
  rawDrawer.dispose();

  // 6. Gaiola Estrutural Completa
  const xCageEdge = cageW / 2 - barSize / 2;
  const zCageEdge = cageD / 2 - barSize / 2;

  const cageParts = [];
  [
    [-xCageEdge, -zCageEdge],
    [xCageEdge, -zCageEdge],
    [-xCageEdge, zCageEdge],
    [xCageEdge, zCageEdge],
  ].forEach(([px, pz]) => {
    const post = new THREE.BoxGeometry(barSize, cageH, barSize);
    post.translate(px, cageH / 2, pz);
    cageParts.push(post);
  });

  [-zCageEdge, zCageEdge].forEach((pz) => {
    const beam = new THREE.BoxGeometry(cageW - barSize * 2, barSize, barSize);
    beam.translate(0, barSize / 2, pz);
    cageParts.push(beam);
  });

  [-xCageEdge, xCageEdge].forEach((px) => {
    const beam = new THREE.BoxGeometry(barSize, barSize, cageD - barSize * 2);
    beam.translate(px, barSize / 2, 0);
    cageParts.push(beam);
  });

  const rawCage = mergeGeometries(
    cageParts.map((g) => (g.index ? g.toNonIndexed() : g)),
    false
  );
  rawCage.computeVertexNormals();
  const cageFrameGeo = mergeVertices(rawCage);
  cageParts.forEach((g) => g.dispose());
  rawCage.dispose();

  // 7. Placa do Teto / Piso intermediário
  const ceilingPlateGeo = new THREE.BoxGeometry(cageW, plateThickness, cageD);

  // 8. Pés da Base (Tier 0)
  let legsGeo = null;
  if (effectiveLegH > 0) {
    const legParts = [
      [-xCageEdge, -zCageEdge],
      [xCageEdge, -zCageEdge],
      [-xCageEdge, zCageEdge],
      [xCageEdge, zCageEdge],
    ].map(([px, pz]) => {
      const leg = new THREE.BoxGeometry(barSize, effectiveLegH, barSize);
      leg.translate(px, effectiveLegH / 2, pz);
      return leg;
    });

    const rawLegs = mergeGeometries(
      legParts.map((g) => (g.index ? g.toNonIndexed() : g)),
      false
    );
    rawLegs.computeVertexNormals();
    legsGeo = mergeVertices(rawLegs);
    legParts.forEach((g) => g.dispose());
    rawLegs.dispose();
  }

  // 9. Placa da Base (Tier 0)
  const basePlateGeo = new THREE.BoxGeometry(
    cageW - barSize * 2,
    plateThickness,
    cageD - barSize * 2
  );

  // 10. Divisória Longitudinal
  const zFrontIn = zFront + t;
  const zBackIn = Math.min(zRear - t, zFrontIn + divD);
  const yMaxDiv = Math.min(H - 0.004, t + divH);

  const yRampBottom = Hf - 0.004;
  const yRampTop = H - 0.014;
  const zRampBottom = zFrontIn;
  const zRampTop = zSlopeTop;

  const shapeDivLong = new THREE.Shape();
  shapeDivLong.moveTo(Z(zBackIn), t);
  const zCurveStart = Math.min(zBackIn, zFront + bottomCurveZ);
  shapeDivLong.lineTo(Z(zCurveStart), t);
  shapeDivLong.quadraticCurveTo(
    Z(zFront + t + 0.006),
    t + 0.004,
    Z(zFrontIn),
    Math.min(yMaxDiv, bottomCurveH)
  );
  if (yMaxDiv > bottomCurveH) {
    shapeDivLong.lineTo(Z(zFrontIn), Math.min(yMaxDiv, yRampBottom));
  }
  if (yMaxDiv > yRampBottom) {
    if (yMaxDiv < yRampTop) {
      const rampFrac = (yMaxDiv - yRampBottom) / (yRampTop - yRampBottom);
      const zIntersect = zRampBottom + rampFrac * (zRampTop - zRampBottom);
      shapeDivLong.lineTo(Z(zIntersect), yMaxDiv);
    } else {
      shapeDivLong.lineTo(Z(zRampTop), yRampTop);
      shapeDivLong.quadraticCurveTo(
        Z(zSlopeStart - 0.012),
        yMaxDiv,
        Z(zSlopeStart),
        yMaxDiv
      );
    }
  }
  shapeDivLong.lineTo(Z(zBackIn), yMaxDiv);
  shapeDivLong.lineTo(Z(zBackIn), t);
  shapeDivLong.closePath();

  const divider1Raw = new THREE.ExtrudeGeometry(shapeDivLong, {
    steps: 1,
    depth: divThick,
    curveSegments: 4,
    bevelEnabled: false,
  });
  divider1Raw.translate(0, 0, -divThick / 2);
  divider1Raw.rotateY(Math.PI / 2);
  divider1Raw.computeVertexNormals();
  const dividerLongGeo = mergeVertices(divider1Raw);
  divider1Raw.dispose();

  // 11. Divisória Transversal
  const divider2Raw = new THREE.BoxGeometry(divW, divH, divThick);
  divider2Raw.translate(0, t + divH / 2, 0);
  divider2Raw.computeVertexNormals();
  const dividerTransGeo = mergeVertices(divider2Raw);
  divider2Raw.dispose();

  const result = {
    drawerBodyGeo,
    cageFrameGeo,
    ceilingPlateGeo,
    legsGeo,
    basePlateGeo,
    dividerLongGeo,
    dividerTransGeo,
    div3XOffset,
    barSize,
    cageH,
    plateThickness,
    tierStep: cageH + plateThickness,
  };

  geometryCache.set(cacheKey, result);
  return result;
}
