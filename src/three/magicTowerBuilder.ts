import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  buildGlbNodeName,
  cellKey,
  cellToWorld,
  ChestTier,
  CustomBrush,
  getActiveFloor,
  isRainbowTint,
  MagicTowerProjectSource,
  ModelId,
  normalizeModelId,
} from '../schema/magicTowerSchema';
import { buildBrushLookup, computeDoorRotationY } from '../schema/defaultProject';
import { resolveCellEffectiveData } from '../workbench/mapEntityResolver';
import type { WorkbenchDatabases } from '../workbench/types';
import { DungeonTextureSet } from './proceduralTextures';

export interface LayerVisibility {
  walls: boolean;
  floors: boolean;
  doors: boolean;
  stairs: boolean;
  monsters: boolean;
  items: boolean;
}

export interface BuiltTowerScene {
  root: THREE.Group;
  groups: {
    floor: THREE.Group;
    walls: THREE.Group;
    doors: THREE.Group;
    stairs: THREE.Group;
    monsters: THREE.Group;
    items: THREE.Group;
  };
  interactables: THREE.Object3D[];
  dispose: () => void;
}

function resolveColorHex(tint: string | undefined, fallbackHex: number): number {
  if (!tint || isRainbowTint(tint)) return fallbackHex;
  try {
    return new THREE.Color(tint).getHex();
  } catch {
    return fallbackHex;
  }
}

function createTintMaterial(
  tint: string | undefined,
  fallbackHex: number,
  textures: DungeonTextureSet,
  opts: { roughness?: number; metalness?: number; emissiveIntensity?: number },
  trackMat: <T extends THREE.Material>(m: T) => T
): THREE.MeshStandardMaterial {
  if (isRainbowTint(tint)) {
    return trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.rainbowMap,
        emissive: 0xffffff,
        emissiveMap: textures.rainbowMap,
        emissiveIntensity: opts.emissiveIntensity ?? 0.22,
        roughness: opts.roughness ?? 0.28,
        metalness: opts.metalness ?? 0.22,
      })
    );
  }
  const hex = resolveColorHex(tint, fallbackHex);
  return trackMat(
    new THREE.MeshStandardMaterial({
      color: hex,
      emissive: opts.emissiveIntensity ? hex : 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      roughness: opts.roughness ?? 0.45,
      metalness: opts.metalness ?? 0.15,
    })
  );
}

function createPlaceholderPlinth(
  tileSize: number,
  _tint: string | undefined,
  _fallbackHex: number,
  _textures: DungeonTextureSet,
  matDark: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: <T extends THREE.Material>(m: T) => T
): THREE.Mesh[] {
  // 固定中性深石座 + 浅灰斜边环 + 极暗内盘，彻底与上方模型颜色区隔（避免同色融合）
  const baseGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.39, tileSize * 0.43, tileSize * 0.055, 16));
  baseGeo.translate(0, tileSize * 0.0275, 0);
  const baseMesh = new THREE.Mesh(baseGeo, matDark);
  baseMesh.name = 'Plinth_Base';
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;

  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.62,
      metalness: 0.28,
    })
  );
  const rimGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.36, tileSize * 0.375, tileSize * 0.02, 16));
  rimGeo.translate(0, tileSize * 0.065, 0);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.name = 'Plinth_AccentRing';
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;

  const innerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x070b12,
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  const innerGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.31, tileSize * 0.31, tileSize * 0.022, 16));
  innerGeo.translate(0, tileSize * 0.068, 0);
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  innerMesh.name = 'Plinth_InnerPad';
  innerMesh.receiveShadow = true;

  return [baseMesh, rimMesh, innerMesh];
}

function modelToDoorKind(modelId: ModelId): 'Y' | 'B' | 'R' | 'G' | 'GOLD' | 'RAINBOW' {
  if (modelId === 'door_blue') return 'B';
  if (modelId === 'door_red') return 'R';
  if (modelId === 'door_iron') return 'G';
  if (modelId === 'door_gold') return 'GOLD';
  if (modelId === 'door_rainbow') return 'RAINBOW';
  return 'Y';
}

function buildDoorGroup(
  brush: CustomBrush,
  customName: string,
  row: number,
  col: number,
  rows: number,
  cols: number,
  rotationY: number,
  tileSize: number,
  wallHeight: number,
  textures: DungeonTextureSet,
  matStoneTrim: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: <T extends THREE.Material>(m: T) => T,
  nodeBrushId?: string
): THREE.Group {
  const group = new THREE.Group();
  group.name = buildGlbNodeName('door', nodeBrushId ?? brush.id, row, col);

  const kind = modelToDoorKind(brush.model_id);
  const doorH = wallHeight * 0.92;
  const pillarW = tileSize * 0.15;
  const pillarGeo = trackGeo(new THREE.BoxGeometry(pillarW, wallHeight * 0.96, tileSize * 0.3));

  const leftPillar = new THREE.Mesh(pillarGeo, matStoneTrim);
  leftPillar.name = 'Door_Pillar_L';
  leftPillar.position.set(-tileSize * 0.425, wallHeight * 0.48, 0);
  leftPillar.castShadow = true;
  leftPillar.receiveShadow = true;

  const rightPillar = new THREE.Mesh(pillarGeo, matStoneTrim);
  rightPillar.name = 'Door_Pillar_R';
  rightPillar.position.set(tileSize * 0.425, wallHeight * 0.48, 0);
  rightPillar.castShadow = true;
  rightPillar.receiveShadow = true;

  const lintelGeo = trackGeo(new THREE.BoxGeometry(tileSize, tileSize * 0.18, tileSize * 0.34));
  const lintel = new THREE.Mesh(lintelGeo, matStoneTrim);
  lintel.name = 'Door_Lintel';
  lintel.position.set(0, wallHeight * 0.96, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;

  const leafMat =
    kind === 'RAINBOW' || isRainbowTint(brush.tint_color)
      ? createTintMaterial(
          'rainbow',
          0xffffff,
          textures,
          { roughness: 0.32, metalness: 0.45, emissiveIntensity: 0.25 },
          trackMat
        )
      : trackMat(
          new THREE.MeshStandardMaterial({
            map: textures.doorMaps[kind],
            roughness: kind === 'G' ? 0.35 : kind === 'GOLD' ? 0.26 : 0.42,
            metalness: kind === 'G' ? 0.82 : kind === 'GOLD' ? 0.78 : 0.45,
          })
        );
  const leafGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.72, doorH, tileSize * 0.16));
  const leaf = new THREE.Mesh(leafGeo, leafMat);
  leaf.name = 'Door_Leaf';
  leaf.position.set(0, doorH / 2, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;

  const sillGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.96, 0.04, tileSize * 0.34));
  const sill = new THREE.Mesh(sillGeo, matStoneTrim);
  sill.name = 'Door_Sill';
  sill.position.set(0, 0.02, 0);
  sill.receiveShadow = true;

  group.add(leftPillar, rightPillar, lintel, leaf, sill);
  group.rotation.y = rotationY;

  const [wx, , wz] = cellToWorld(row, col, rows, cols, tileSize);
  group.position.set(wx, 0, wz);
  group.userData = { objectType: 'door', brushId: brush.id, row, col, label: customName };
  return group;
}

function buildStairGroup(
  brush: CustomBrush,
  customName: string,
  isUp: boolean,
  row: number,
  col: number,
  rows: number,
  cols: number,
  tileSize: number,
  textures: DungeonTextureSet,
  matStoneTrim: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: <T extends THREE.Material>(m: T) => T,
  nodeBrushId?: string
): THREE.Group {
  const group = new THREE.Group();
  group.name = buildGlbNodeName('stairs', nodeBrushId ?? brush.id, row, col);

  const stepMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stairMap,
      roughness: 0.78,
      metalness: 0.08,
    })
  );

  const steps = 5;
  const width = tileSize * 0.8;
  const depth = (tileSize * 0.88) / steps;
  for (let i = 0; i < steps; i++) {
    const h = isUp ? ((i + 1) / steps) * (tileSize * 0.72) : ((steps - i) / steps) * (tileSize * 0.5);
    const geo = trackGeo(new THREE.BoxGeometry(width, h, depth));
    const mesh = new THREE.Mesh(geo, stepMat);
    mesh.name = `Stair_Step_${i + 1}`;
    const zOffset = -tileSize * 0.44 + depth * (i + 0.5);
    mesh.position.set(0, h / 2, zOffset);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const curbGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.1, tileSize * 0.58, tileSize * 0.92));
  const leftCurb = new THREE.Mesh(curbGeo, matStoneTrim);
  leftCurb.name = 'Stair_Curb_L';
  leftCurb.position.set(-tileSize * 0.44, tileSize * 0.29, 0);
  leftCurb.castShadow = true;
  leftCurb.receiveShadow = true;

  const rightCurb = new THREE.Mesh(curbGeo, matStoneTrim);
  rightCurb.name = 'Stair_Curb_R';
  rightCurb.position.set(tileSize * 0.44, tileSize * 0.29, 0);
  rightCurb.castShadow = true;
  rightCurb.receiveShadow = true;

  const beaconMat = createTintMaterial(
    brush.tint_color,
    isUp ? 0xfde047 : 0x38bdf8,
    textures,
    { roughness: 0.25, metalness: 0.4, emissiveIntensity: 0.55 },
    trackMat
  );
  const beaconGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.72, tileSize * 0.05, tileSize * 0.14));
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.name = 'Stair_Beacon';
  beacon.position.set(0, isUp ? tileSize * 0.74 : tileSize * 0.05, isUp ? tileSize * 0.36 : -tileSize * 0.36);

  group.add(leftCurb, rightCurb, beacon);

  const [wx, , wz] = cellToWorld(row, col, rows, cols, tileSize);
  group.position.set(wx, 0, wz);
  group.userData = { objectType: 'stairs', brushId: brush.id, row, col, label: customName };
  return group;
}

/**
 * 更大尺寸、高辨识度的 Q版（Chibi）多部件怪物模型
 */
function buildMonsterGroup(
  brush: CustomBrush,
  customName: string,
  row: number,
  col: number,
  rows: number,
  cols: number,
  tileSize: number,
  textures: DungeonTextureSet,
  matDarkPlinth: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: <T extends THREE.Material>(m: T) => T,
  isBossOverride?: boolean,
  nodeBrushId?: string
): THREE.Group {
  const group = new THREE.Group();
  group.name = buildGlbNodeName('monster', nodeBrushId ?? brush.id, row, col);

  const modelId = normalizeModelId(brush.model_id);
  const rainbow = isRainbowTint(brush.tint_color);
  const plinth = createPlaceholderPlinth(
    tileSize,
    brush.tint_color,
    0x22c55e,
    textures,
    matDarkPlinth,
    trackGeo,
    trackMat
  );
  group.add(...plinth);

  const yBase = tileSize * 0.085;
  const whiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.05 }));
  const darkEyeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.1 }));
  const glowEyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: modelId === 'wizard_boss' ? 0xf43f5e : rainbow ? 0x38bdf8 : 0xfef08a,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );

  if (modelId === 'slime') {
    // Q版大史莱姆：肥圆果冻身 + 顶部萌芽触角 + 大圆眼 + 腮红点（支持任意单色与彩色）
    const slimeMat = createTintMaterial(
      brush.tint_color,
      0x22c55e,
      textures,
      { roughness: 0.22, metalness: 0.06, emissiveIntensity: rainbow ? 0.22 : 0 },
      trackMat
    );
    const cheekMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: rainbow ? 0x38bdf8 : resolveColorHex(brush.tint_color, 0x22c55e) === 0xf43f5e ? 0xfde047 : 0xfb7185,
        roughness: 0.4,
      })
    );

    const bodyGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.34, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.68));
    const body = new THREE.Mesh(bodyGeo, slimeMat);
    body.name = 'Slime_Body';
    body.scale.set(1.06, 0.88, 1.02);
    body.position.set(0, yBase + tileSize * 0.08, 0);
    body.castShadow = true;

    const dropGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.09, 10, 8));
    const drop = new THREE.Mesh(dropGeo, slimeMat);
    drop.name = 'Slime_TopDrop';
    drop.scale.set(0.85, 1.35, 0.85);
    drop.position.set(0, yBase + tileSize * 0.4, -tileSize * 0.02);
    drop.castShadow = true;

    const scleraGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.065, 10, 8));
    const scleraL = new THREE.Mesh(scleraGeo, whiteMat);
    scleraL.position.set(-tileSize * 0.12, yBase + tileSize * 0.22, tileSize * 0.27);
    const scleraR = new THREE.Mesh(scleraGeo, whiteMat);
    scleraR.position.set(tileSize * 0.12, yBase + tileSize * 0.22, tileSize * 0.27);

    const pupilGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.036, 8, 8));
    const pupilL = new THREE.Mesh(pupilGeo, darkEyeMat);
    pupilL.position.set(-tileSize * 0.12, yBase + tileSize * 0.22, tileSize * 0.32);
    const pupilR = new THREE.Mesh(pupilGeo, darkEyeMat);
    pupilR.position.set(tileSize * 0.12, yBase + tileSize * 0.22, tileSize * 0.32);

    const cheekGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.042, 8, 8));
    const cheekL = new THREE.Mesh(cheekGeo, cheekMat);
    cheekL.scale.set(1.2, 0.7, 0.6);
    cheekL.position.set(-tileSize * 0.22, yBase + tileSize * 0.15, tileSize * 0.24);
    const cheekR = new THREE.Mesh(cheekGeo, cheekMat);
    cheekR.scale.set(1.2, 0.7, 0.6);
    cheekR.position.set(tileSize * 0.22, yBase + tileSize * 0.15, tileSize * 0.24);

    group.add(body, drop, scleraL, scleraR, pupilL, pupilR, cheekL, cheekR);
  } else if (modelId === 'bat') {
    // Q版吸血蝙蝠：大圆头 + 尖长耳朵 + 虎牙 + 双段展开翼
    const batMat = createTintMaterial(
      brush.tint_color,
      0xa855f7,
      textures,
      { roughness: 0.45, metalness: 0.15, emissiveIntensity: rainbow ? 0.2 : 0 },
      trackMat
    );
    const wingMat = rainbow
      ? createTintMaterial(brush.tint_color, 0x3b0764, textures, { roughness: 0.5, metalness: 0.2, emissiveIntensity: 0.18 }, trackMat)
      : trackMat(new THREE.MeshStandardMaterial({ color: 0x3b0764, roughness: 0.6, metalness: 0.12 }));
    const earInnerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5 }));

    const bodyGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.19, 14, 10));
    const body = new THREE.Mesh(bodyGeo, batMat);
    body.scale.set(1.0, 1.15, 0.9);
    body.position.set(0, yBase + tileSize * 0.32, 0);
    body.castShadow = true;

    const headGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.21, 14, 12));
    const head = new THREE.Mesh(headGeo, batMat);
    head.position.set(0, yBase + tileSize * 0.58, tileSize * 0.04);
    head.castShadow = true;

    const earGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.08, tileSize * 0.22, 6));
    const earL = new THREE.Mesh(earGeo, earInnerMat);
    earL.position.set(-tileSize * 0.14, yBase + tileSize * 0.8, tileSize * 0.02);
    earL.rotation.z = 0.28;
    const earR = new THREE.Mesh(earGeo, earInnerMat);
    earR.position.set(tileSize * 0.14, yBase + tileSize * 0.8, tileSize * 0.02);
    earR.rotation.z = -0.28;

    const wingInnerGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.26, tileSize * 0.2, tileSize * 0.04));
    const wingOuterGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.22, tileSize * 0.16, tileSize * 0.035));

    const wingL1 = new THREE.Mesh(wingInnerGeo, wingMat);
    wingL1.position.set(-tileSize * 0.24, yBase + tileSize * 0.44, -tileSize * 0.04);
    wingL1.rotation.z = 0.28;
    wingL1.castShadow = true;

    const wingL2 = new THREE.Mesh(wingOuterGeo, wingMat);
    wingL2.position.set(-tileSize * 0.4, yBase + tileSize * 0.4, -tileSize * 0.02);
    wingL2.rotation.z = -0.35;

    const wingR1 = new THREE.Mesh(wingInnerGeo, wingMat);
    wingR1.position.set(tileSize * 0.24, yBase + tileSize * 0.44, -tileSize * 0.04);
    wingR1.rotation.z = -0.28;
    wingR1.castShadow = true;

    const wingR2 = new THREE.Mesh(wingOuterGeo, wingMat);
    wingR2.position.set(tileSize * 0.4, yBase + tileSize * 0.4, -tileSize * 0.02);
    wingR2.rotation.z = 0.35;

    const eyeGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.045, 8, 8));
    const eyeL = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeL.position.set(-tileSize * 0.08, yBase + tileSize * 0.6, tileSize * 0.21);
    const eyeR = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeR.position.set(tileSize * 0.08, yBase + tileSize * 0.6, tileSize * 0.21);

    const fangGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.022, tileSize * 0.06, 6));
    fangGeo.rotateX(Math.PI);
    const fangL = new THREE.Mesh(fangGeo, whiteMat);
    fangL.position.set(-tileSize * 0.045, yBase + tileSize * 0.48, tileSize * 0.22);
    const fangR = new THREE.Mesh(fangGeo, whiteMat);
    fangR.position.set(tileSize * 0.045, yBase + tileSize * 0.48, tileSize * 0.22);

    group.add(body, head, earL, earR, wingL1, wingL2, wingR1, wingR2, eyeL, eyeR, fangL, fangR);
  } else if (modelId === 'skeleton') {
    // Q版骷髅士兵：大头颅 + 黑眼眶发光瞳孔 + 宽阔肋骨躯干 + 铁剑圆盾 + 小短靴
    const boneMat = createTintMaterial(
      brush.tint_color,
      0xe2e8f0,
      textures,
      { roughness: 0.55, metalness: 0.08, emissiveIntensity: rainbow ? 0.18 : 0 },
      trackMat
    );
    const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.28, metalness: 0.88 }));
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 }));

    const footGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.11, tileSize * 0.08, tileSize * 0.16));
    const footL = new THREE.Mesh(footGeo, boneMat);
    footL.position.set(-tileSize * 0.1, yBase + tileSize * 0.04, tileSize * 0.02);
    const footR = new THREE.Mesh(footGeo, boneMat);
    footR.position.set(tileSize * 0.1, yBase + tileSize * 0.04, tileSize * 0.02);

    const torsoGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.26, tileSize * 0.24, tileSize * 0.18));
    const torso = new THREE.Mesh(torsoGeo, boneMat);
    torso.position.set(0, yBase + tileSize * 0.22, 0);
    torso.castShadow = true;

    const skullGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.34, tileSize * 0.32, tileSize * 0.32));
    const skull = new THREE.Mesh(skullGeo, boneMat);
    skull.position.set(0, yBase + tileSize * 0.54, 0);
    skull.castShadow = true;

    const socketGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.09, tileSize * 0.09, tileSize * 0.04));
    const socketL = new THREE.Mesh(socketGeo, darkEyeMat);
    socketL.position.set(-tileSize * 0.08, yBase + tileSize * 0.56, tileSize * 0.155);
    const socketR = new THREE.Mesh(socketGeo, darkEyeMat);
    socketR.position.set(tileSize * 0.08, yBase + tileSize * 0.56, tileSize * 0.155);

    const eyeGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.024, 6, 6));
    const eyeL = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeL.position.set(-tileSize * 0.08, yBase + tileSize * 0.56, tileSize * 0.175);
    const eyeR = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeR.position.set(tileSize * 0.08, yBase + tileSize * 0.56, tileSize * 0.175);

    const swordGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.07, tileSize * 0.42, tileSize * 0.035));
    const sword = new THREE.Mesh(swordGeo, ironMat);
    sword.position.set(tileSize * 0.26, yBase + tileSize * 0.34, tileSize * 0.08);
    sword.rotation.x = 0.25;
    sword.castShadow = true;

    const shieldGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.18, tileSize * 0.18, tileSize * 0.05, 14));
    shieldGeo.rotateX(Math.PI / 2);
    const shield = new THREE.Mesh(shieldGeo, woodMat);
    shield.position.set(-tileSize * 0.24, yBase + tileSize * 0.26, tileSize * 0.12);
    shield.castShadow = true;

    group.add(footL, footR, torso, skull, socketL, socketR, eyeL, eyeR, sword, shield);
  } else if (modelId === 'guard') {
    // Q版重甲守卫：大号肩甲 + 罐头重甲身 + 巨型十字盾 + 高冠红金羽盔
    const steelMat = createTintMaterial(
      brush.tint_color,
      0xcbd5e1,
      textures,
      { roughness: 0.26, metalness: 0.84, emissiveIntensity: rainbow ? 0.2 : 0 },
      trackMat
    );
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.84 }));
    const plumeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 }));

    const bodyGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.24, tileSize * 0.28, tileSize * 0.38, 12));
    const body = new THREE.Mesh(bodyGeo, steelMat);
    body.position.set(0, yBase + tileSize * 0.2, 0);
    body.castShadow = true;

    const pauldronGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.13, 10, 8));
    const pauldronL = new THREE.Mesh(pauldronGeo, steelMat);
    pauldronL.position.set(-tileSize * 0.24, yBase + tileSize * 0.34, 0);
    const pauldronR = new THREE.Mesh(pauldronGeo, steelMat);
    pauldronR.position.set(tileSize * 0.24, yBase + tileSize * 0.34, 0);

    const helmGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.21, tileSize * 0.22, tileSize * 0.32, 12));
    const helm = new THREE.Mesh(helmGeo, steelMat);
    helm.position.set(0, yBase + tileSize * 0.56, 0);
    helm.castShadow = true;

    const visorGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.28, tileSize * 0.06, tileSize * 0.08));
    const visor = new THREE.Mesh(visorGeo, darkEyeMat);
    visor.position.set(0, yBase + tileSize * 0.56, tileSize * 0.18);

    const plumeGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.08, tileSize * 0.18, tileSize * 0.26));
    const plume = new THREE.Mesh(plumeGeo, plumeMat);
    plume.position.set(0, yBase + tileSize * 0.78, -tileSize * 0.02);

    const shieldGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.07, tileSize * 0.44, tileSize * 0.32));
    const shield = new THREE.Mesh(shieldGeo, steelMat);
    shield.position.set(-tileSize * 0.32, yBase + tileSize * 0.28, tileSize * 0.1);
    shield.castShadow = true;

    const bladeGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.08, tileSize * 0.58, tileSize * 0.06));
    const blade = new THREE.Mesh(bladeGeo, goldMat);
    blade.position.set(tileSize * 0.32, yBase + tileSize * 0.4, tileSize * 0.1);
    blade.rotation.x = 0.22;
    blade.castShadow = true;

    group.add(body, pauldronL, pauldronR, helm, visor, plume, shield, blade);
  } else {
    // Q版暗黑巫师 Boss：大斗篷 + 黄金法帽环 + 弯尖巫师帽 + 发光魔杖水晶球
    const robeMat = createTintMaterial(
      brush.tint_color,
      0xc084fc,
      textures,
      { roughness: 0.58, metalness: 0.22, emissiveIntensity: rainbow ? 0.2 : 0 },
      trackMat
    );
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.24, metalness: 0.86 }));
    const orbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe879f9,
        emissive: 0xc026d3,
        emissiveIntensity: 0.95,
        roughness: 0.15,
        metalness: 0.2,
      })
    );

    const robeGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.34, tileSize * 0.52, 14));
    const robe = new THREE.Mesh(robeGeo, robeMat);
    robe.position.set(0, yBase + tileSize * 0.26, 0);
    robe.castShadow = true;

    const headGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.21, 14, 12));
    const head = new THREE.Mesh(headGeo, darkEyeMat);
    head.position.set(0, yBase + tileSize * 0.54, 0);

    const eyeGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.04, 8, 8));
    const eyeL = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeL.position.set(-tileSize * 0.08, yBase + tileSize * 0.55, tileSize * 0.18);
    const eyeR = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeR.position.set(tileSize * 0.08, yBase + tileSize * 0.55, tileSize * 0.18);

    const brimGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.36, tileSize * 0.36, tileSize * 0.04, 16));
    const brim = new THREE.Mesh(brimGeo, robeMat);
    brim.position.set(0, yBase + tileSize * 0.68, 0);

    const bandGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.21, tileSize * 0.032, 8, 16));
    bandGeo.rotateX(Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, goldMat);
    band.position.set(0, yBase + tileSize * 0.72, 0);

    const coneGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.22, tileSize * 0.42, 12));
    const hatCone = new THREE.Mesh(coneGeo, robeMat);
    hatCone.position.set(0, yBase + tileSize * 0.9, -tileSize * 0.02);
    hatCone.rotation.x = -0.15;
    hatCone.castShadow = true;

    const staffGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.032, tileSize * 0.032, tileSize * 0.88, 8));
    const staff = new THREE.Mesh(staffGeo, goldMat);
    staff.position.set(tileSize * 0.32, yBase + tileSize * 0.44, tileSize * 0.1);

    const orbGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.115, 0));
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.set(tileSize * 0.32, yBase + tileSize * 0.94, tileSize * 0.1);

    group.add(robe, head, eyeL, eyeR, brim, band, hatCone, staff, orb);
  }

  const isBossMonster = Boolean(isBossOverride || brush.monster_props?.is_boss || modelId === 'wizard_boss');
  if (isBossMonster && modelId !== 'wizard_boss') {
    const crownMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xd97706,
        emissiveIntensity: 0.4,
        roughness: 0.25,
        metalness: 0.85,
      })
    );
    const crownRingGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.22, tileSize * 0.025, 8, 16));
    crownRingGeo.rotateX(Math.PI / 2);
    const crownRing = new THREE.Mesh(crownRingGeo, crownMat);
    crownRing.name = 'Boss_Halo';
    crownRing.position.set(0, yBase + tileSize * 0.96, 0);
    group.add(crownRing);
  }

  const [wx, , wz] = cellToWorld(row, col, rows, cols, tileSize);
  group.position.set(wx, 0, wz);
  group.userData = { objectType: 'monster', brushId: brush.id, row, col, label: customName };
  return group;
}

function buildItemGroup(
  brush: CustomBrush,
  customName: string,
  row: number,
  col: number,
  rows: number,
  cols: number,
  tileSize: number,
  textures: DungeonTextureSet,
  matDarkPlinth: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: <T extends THREE.Material>(m: T) => T,
  chestTierOverride?: ChestTier,
  nodeBrushId?: string
): THREE.Group {
  const group = new THREE.Group();
  group.name = buildGlbNodeName('item', nodeBrushId ?? brush.id, row, col);

  const modelId = normalizeModelId(brush.model_id);
  const rainbow = isRainbowTint(brush.tint_color);
  const plinth = createPlaceholderPlinth(
    tileSize,
    brush.tint_color,
    0xfacc15,
    textures,
    matDarkPlinth,
    trackGeo,
    trackMat
  );
  group.add(...plinth);

  const yBase = tileSize * 0.085;

  if (modelId === 'key') {
    const keyMat = createTintMaterial(
      brush.tint_color,
      0xfacc15,
      textures,
      { roughness: 0.22, metalness: 0.84, emissiveIntensity: rainbow ? 0.28 : 0 },
      trackMat
    );
    const bowGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.15, tileSize * 0.042, 8, 16));
    const bow = new THREE.Mesh(bowGeo, keyMat);
    bow.position.set(0, yBase + tileSize * 0.44, 0);
    bow.castShadow = true;

    const shaftGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.036, tileSize * 0.036, tileSize * 0.3, 8));
    const shaft = new THREE.Mesh(shaftGeo, keyMat);
    shaft.position.set(0, yBase + tileSize * 0.2, 0);

    const toothGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.12, tileSize * 0.055, tileSize * 0.04));
    const tooth = new THREE.Mesh(toothGeo, keyMat);
    tooth.position.set(tileSize * 0.07, yBase + tileSize * 0.1, 0);

    group.add(bow, shaft, tooth);
  } else if (modelId === 'chest') {
    const tier = chestTierOverride ?? brush.item_props?.chest_tier;
    const isBossRed = tier === 'boss_red';
    const chestBodyMat = createTintMaterial(
      tier === 'rainbow' ? 'rainbow' : brush.tint_color,
      isBossRed ? 0xdc2626 : tier === 'silver' ? 0xcbd5e1 : 0xf59e0b,
      textures,
      { roughness: 0.45, metalness: tier === 'silver' || tier === 'gold' ? 0.55 : 0.28, emissiveIntensity: rainbow || isBossRed ? 0.22 : 0.06 },
      trackMat
    );
    const trimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: tier === 'silver' ? 0xf8fafc : isBossRed ? 0xfbbf24 : 0xfde047,
        roughness: 0.22,
        metalness: 0.88,
      })
    );
    const claspMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isBossRed ? 0xf43f5e : 0x38bdf8,
        emissive: isBossRed ? 0xe11d48 : 0x0ea5e9,
        emissiveIntensity: 0.65,
        roughness: 0.15,
        metalness: 0.3,
      })
    );

    const baseW = tileSize * 0.62;
    const baseH = tileSize * 0.24;
    const baseD = tileSize * 0.44;

    const bodyGeo = trackGeo(new THREE.BoxGeometry(baseW, baseH, baseD));
    const body = new THREE.Mesh(bodyGeo, chestBodyMat);
    body.name = 'Chest_Body';
    body.position.set(0, yBase + baseH / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;

    const lidGeo = trackGeo(
      new THREE.CylinderGeometry(baseD * 0.5, baseD * 0.5, baseW, 14, 1, false, 0, Math.PI)
    );
    lidGeo.rotateZ(Math.PI / 2);
    const lid = new THREE.Mesh(lidGeo, chestBodyMat);
    lid.name = 'Chest_Lid';
    lid.position.set(0, yBase + baseH, 0);
    lid.castShadow = true;

    const bandGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.07, baseH + tileSize * 0.21, baseD * 1.05));
    const bandL = new THREE.Mesh(bandGeo, trimMat);
    bandL.name = 'Chest_Band_L';
    bandL.position.set(-baseW * 0.31, yBase + baseH * 0.62, 0);
    const bandR = new THREE.Mesh(bandGeo, trimMat);
    bandR.name = 'Chest_Band_R';
    bandR.position.set(baseW * 0.31, yBase + baseH * 0.62, 0);

    const rimGeo = trackGeo(new THREE.BoxGeometry(baseW * 1.04, tileSize * 0.045, baseD * 1.06));
    const rim = new THREE.Mesh(rimGeo, trimMat);
    rim.name = 'Chest_Rim';
    rim.position.set(0, yBase + baseH, 0);

    const lockPlateGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.13, tileSize * 0.14, tileSize * 0.05));
    const lockPlate = new THREE.Mesh(lockPlateGeo, trimMat);
    lockPlate.name = 'Chest_LockPlate';
    lockPlate.position.set(0, yBase + baseH * 0.92, baseD * 0.52);

    const gemGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.05, 0));
    const gem = new THREE.Mesh(gemGeo, claspMat);
    gem.name = 'Chest_LockGem';
    gem.position.set(0, yBase + baseH * 0.92, baseD * 0.55);

    group.add(body, lid, bandL, bandR, rim, lockPlate, gem);
  } else if (modelId === 'spring_isis') {
    // 伊西斯圣泉：白金阶梯泉池 + 发光青蓝圣水 + 双圣柱 + 悬浮水灵晶
    const alabasterMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.12 }));
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 }));
    const waterMat = createTintMaterial(
      brush.tint_color,
      0x22d3ee,
      textures,
      { roughness: 0.12, metalness: 0.18, emissiveIntensity: 0.62 },
      trackMat
    );

    const outerBasinGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.38, tileSize * 0.42, tileSize * 0.16, 16));
    const outerBasin = new THREE.Mesh(outerBasinGeo, alabasterMat);
    outerBasin.name = 'IsisSpring_Basin';
    outerBasin.position.set(0, yBase + tileSize * 0.08, 0);
    outerBasin.castShadow = true;

    const rimGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.36, tileSize * 0.035, 8, 20));
    rimGeo.rotateX(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, goldMat);
    rim.name = 'IsisSpring_GoldRim';
    rim.position.set(0, yBase + tileSize * 0.17, 0);

    const poolGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.31, tileSize * 0.31, tileSize * 0.03, 16));
    const pool = new THREE.Mesh(poolGeo, waterMat);
    pool.name = 'IsisSpring_Pool';
    pool.position.set(0, yBase + tileSize * 0.165, 0);

    const pillarGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.045, tileSize * 0.06, tileSize * 0.44, 10));
    const pL = new THREE.Mesh(pillarGeo, alabasterMat);
    pL.position.set(-tileSize * 0.27, yBase + tileSize * 0.36, -tileSize * 0.08);
    const pR = new THREE.Mesh(pillarGeo, alabasterMat);
    pR.position.set(tileSize * 0.27, yBase + tileSize * 0.36, -tileSize * 0.08);

    const gemGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.11, 0));
    const gem = new THREE.Mesh(gemGeo, waterMat);
    gem.name = 'IsisSpring_Crystal';
    gem.scale.set(0.9, 1.4, 0.9);
    gem.position.set(0, yBase + tileSize * 0.48, 0);

    group.add(outerBasin, rim, pool, pL, pR, gem);
  } else if (modelId === 'spring_nut') {
    // 努特圣泉：深靛星穹泉池 + 发光星辉圣水 + 双弯拱肋 + 悬浮星光球
    const indigoStoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.5, metalness: 0.28 }));
    const silverTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.85 }));
    const starWaterMat = createTintMaterial(
      brush.tint_color,
      0x818cf8,
      textures,
      { roughness: 0.14, metalness: 0.24, emissiveIntensity: 0.65 },
      trackMat
    );

    const basinGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.38, tileSize * 0.42, tileSize * 0.16, 8));
    const basin = new THREE.Mesh(basinGeo, indigoStoneMat);
    basin.name = 'NutSpring_Basin';
    basin.position.set(0, yBase + tileSize * 0.08, 0);
    basin.castShadow = true;

    const poolGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.31, tileSize * 0.31, tileSize * 0.03, 16));
    const pool = new THREE.Mesh(poolGeo, starWaterMat);
    pool.name = 'NutSpring_Pool';
    pool.position.set(0, yBase + tileSize * 0.165, 0);

    const archGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.31, tileSize * 0.032, 8, 20, Math.PI));
    const arch = new THREE.Mesh(archGeo, silverTrimMat);
    arch.name = 'NutSpring_StarArch';
    arch.position.set(0, yBase + tileSize * 0.18, 0);

    const orbGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.1, 14, 12));
    const orb = new THREE.Mesh(orbGeo, starWaterMat);
    orb.name = 'NutSpring_StarOrb';
    orb.position.set(0, yBase + tileSize * 0.42, 0);

    const ringGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.16, tileSize * 0.018, 6, 18));
    ringGeo.rotateX(Math.PI / 3);
    const ring = new THREE.Mesh(ringGeo, silverTrimMat);
    ring.position.set(0, yBase + tileSize * 0.42, 0);

    group.add(basin, pool, arch, orb, ring);
  } else if (modelId === 'altar_curse') {
    // 诅咒祭坛：黑曜锯齿基台 + 暗红诅咒法阵板 + 双扭曲尖塔 + 悬浮诅咒晶核
    const darkStoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.72, metalness: 0.25 }));
    const curseMat = createTintMaterial(
      brush.tint_color,
      0x991b1b,
      textures,
      { roughness: 0.26, metalness: 0.3, emissiveIntensity: 0.52 },
      trackMat
    );

    const baseGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.36, tileSize * 0.42, tileSize * 0.16, 6));
    const base = new THREE.Mesh(baseGeo, darkStoneMat);
    base.name = 'CurseAltar_Base';
    base.position.set(0, yBase + tileSize * 0.08, 0);
    base.castShadow = true;

    const slabGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.5, tileSize * 0.16, tileSize * 0.38));
    const slab = new THREE.Mesh(slabGeo, darkStoneMat);
    slab.position.set(0, yBase + tileSize * 0.23, 0);

    const sigilGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.36, tileSize * 0.04, tileSize * 0.24));
    const sigil = new THREE.Mesh(sigilGeo, curseMat);
    sigil.name = 'CurseAltar_Sigil';
    sigil.position.set(0, yBase + tileSize * 0.32, 0);

    const spireGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.075, tileSize * 0.46, 6));
    const spL = new THREE.Mesh(spireGeo, darkStoneMat);
    spL.position.set(-tileSize * 0.27, yBase + tileSize * 0.4, -tileSize * 0.08);
    spL.rotation.z = 0.22;
    const spR = new THREE.Mesh(spireGeo, darkStoneMat);
    spR.position.set(tileSize * 0.27, yBase + tileSize * 0.4, -tileSize * 0.08);
    spR.rotation.z = -0.22;

    const coreGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.12, 0));
    const core = new THREE.Mesh(coreGeo, curseMat);
    core.name = 'CurseAltar_Core';
    core.scale.set(0.95, 1.45, 0.95);
    core.position.set(0, yBase + tileSize * 0.54, 0);

    group.add(base, slab, sigil, spL, spR, core);
  } else if (modelId === 'altar_blessing') {
    // 祝福祭坛：象牙金阶梯祭台 + 双圣柱 + 金色圣光环 + 悬浮祝福圣焰晶
    const ivoryMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38, metalness: 0.1 }));
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.24, metalness: 0.85 }));
    const blessMat = createTintMaterial(
      brush.tint_color,
      0xfcd34d,
      textures,
      { roughness: 0.18, metalness: 0.25, emissiveIntensity: 0.55 },
      trackMat
    );

    const baseGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.35, tileSize * 0.4, tileSize * 0.15, 12));
    const base = new THREE.Mesh(baseGeo, ivoryMat);
    base.name = 'BlessingAltar_Base';
    base.position.set(0, yBase + tileSize * 0.075, 0);
    base.castShadow = true;

    const pedGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.2, tileSize * 0.24, tileSize * 0.22, 12));
    const ped = new THREE.Mesh(pedGeo, ivoryMat);
    ped.position.set(0, yBase + tileSize * 0.25, 0);

    const dishGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.28, tileSize * 0.16, tileSize * 0.07, 12));
    const dish = new THREE.Mesh(dishGeo, goldMat);
    dish.position.set(0, yBase + tileSize * 0.39, 0);

    const haloGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.22, tileSize * 0.025, 8, 22));
    const halo = new THREE.Mesh(haloGeo, goldMat);
    halo.name = 'BlessingAltar_Halo';
    halo.position.set(0, yBase + tileSize * 0.58, -tileSize * 0.04);

    const flameGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.115, 0));
    const flame = new THREE.Mesh(flameGeo, blessMat);
    flame.name = 'BlessingAltar_Flame';
    flame.scale.set(0.95, 1.35, 0.95);
    flame.position.set(0, yBase + tileSize * 0.58, 0.02);

    group.add(base, ped, dish, halo, flame);
  } else if (modelId === 'altar_demon') {
    // 恶魔祭坛：深黑阶梯祭台 + 暗红/定制色祭坛核心台面 + 双尖恶魔角柱 + 悬浮魔能晶核
    const obsidianMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e1b2e, roughness: 0.65, metalness: 0.22 })
    );
    const demonMat = createTintMaterial(
      brush.tint_color,
      0xdc2626,
      textures,
      { roughness: 0.32, metalness: 0.25, emissiveIntensity: 0.38 },
      trackMat
    );
    const hornMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4, metalness: 0.35 })
    );

    const step1Geo = trackGeo(new THREE.BoxGeometry(tileSize * 0.68, tileSize * 0.14, tileSize * 0.56));
    const step1 = new THREE.Mesh(step1Geo, obsidianMat);
    step1.name = 'DemonAltar_Step1';
    step1.position.set(0, yBase + tileSize * 0.07, 0);
    step1.castShadow = true;

    const slabGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.52, tileSize * 0.18, tileSize * 0.4));
    const slab = new THREE.Mesh(slabGeo, obsidianMat);
    slab.name = 'DemonAltar_Slab';
    slab.position.set(0, yBase + tileSize * 0.23, 0);
    slab.castShadow = true;

    const sigilGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.4, tileSize * 0.04, tileSize * 0.28));
    const sigil = new THREE.Mesh(sigilGeo, demonMat);
    sigil.name = 'DemonAltar_Sigil';
    sigil.position.set(0, yBase + tileSize * 0.33, 0);

    const hornGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.08, tileSize * 0.42, 8));
    const hornL = new THREE.Mesh(hornGeo, hornMat);
    hornL.name = 'DemonAltar_Horn_L';
    hornL.position.set(-tileSize * 0.25, yBase + tileSize * 0.46, -tileSize * 0.1);
    hornL.rotation.z = 0.28;
    hornL.castShadow = true;

    const hornR = new THREE.Mesh(hornGeo, hornMat);
    hornR.name = 'DemonAltar_Horn_R';
    hornR.position.set(tileSize * 0.25, yBase + tileSize * 0.46, -tileSize * 0.1);
    hornR.rotation.z = -0.28;
    hornR.castShadow = true;

    const coreGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.12, 0));
    const core = new THREE.Mesh(coreGeo, demonMat);
    core.name = 'DemonAltar_Core';
    core.scale.set(1, 1.35, 1);
    core.position.set(0, yBase + tileSize * 0.54, 0);
    core.castShadow = true;

    group.add(step1, slab, sigil, hornL, hornR, core);
  } else if (modelId === 'altar_goddess') {
    // 女神祭坛：象牙白圣洁石阶 + 双侧天使翼柱 + 圣环光圈 + 发光神圣宝珠
    const marbleMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42, metalness: 0.12 })
    );
    const goldTrimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.26, metalness: 0.84 })
    );
    const divineMat = createTintMaterial(
      brush.tint_color,
      0x38bdf8,
      textures,
      { roughness: 0.18, metalness: 0.2, emissiveIntensity: 0.48 },
      trackMat
    );

    const baseGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.34, tileSize * 0.38, tileSize * 0.14, 12));
    const base = new THREE.Mesh(baseGeo, marbleMat);
    base.name = 'GoddessAltar_Base';
    base.position.set(0, yBase + tileSize * 0.07, 0);
    base.castShadow = true;

    const pillarGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.14, tileSize * 0.19, tileSize * 0.26, 12));
    const pillar = new THREE.Mesh(pillarGeo, marbleMat);
    pillar.name = 'GoddessAltar_Pillar';
    pillar.position.set(0, yBase + tileSize * 0.26, 0);
    pillar.castShadow = true;

    const basinGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.24, tileSize * 0.14, tileSize * 0.08, 12));
    const basin = new THREE.Mesh(basinGeo, goldTrimMat);
    basin.name = 'GoddessAltar_Basin';
    basin.position.set(0, yBase + tileSize * 0.41, 0);

    const wingGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.16, tileSize * 0.32, tileSize * 0.05));
    const wingL = new THREE.Mesh(wingGeo, marbleMat);
    wingL.name = 'GoddessAltar_Wing_L';
    wingL.position.set(-tileSize * 0.24, yBase + tileSize * 0.48, -tileSize * 0.06);
    wingL.rotation.z = 0.35;
    wingL.castShadow = true;

    const wingR = new THREE.Mesh(wingGeo, marbleMat);
    wingR.name = 'GoddessAltar_Wing_R';
    wingR.position.set(tileSize * 0.24, yBase + tileSize * 0.48, -tileSize * 0.06);
    wingR.rotation.z = -0.35;
    wingR.castShadow = true;

    const haloGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.2, tileSize * 0.025, 8, 20));
    const halo = new THREE.Mesh(haloGeo, goldTrimMat);
    halo.name = 'GoddessAltar_Halo';
    halo.position.set(0, yBase + tileSize * 0.62, -tileSize * 0.06);

    const orbGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.11, 12, 10));
    const orb = new THREE.Mesh(orbGeo, divineMat);
    orb.name = 'GoddessAltar_Orb';
    orb.position.set(0, yBase + tileSize * 0.6, 0.01);
    orb.castShadow = true;

    group.add(base, pillar, basin, wingL, wingR, halo, orb);
  } else if (modelId === 'corpse') {
    // 冒险者尸体模型：横卧残破披风/衣甲躯干 + 歪斜白骨头颅 + 散落残剑
    const cloakMat = createTintMaterial(
      brush.tint_color,
      0x94a3b8,
      textures,
      { roughness: 0.72, metalness: 0.08, emissiveIntensity: rainbow ? 0.18 : 0 },
      trackMat
    );
    const boneMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.62, metalness: 0.04 })
    );
    const darkSocketMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 })
    );
    const rustIronMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.75 })
    );

    const cloakGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.44, tileSize * 0.09, tileSize * 0.28));
    const cloak = new THREE.Mesh(cloakGeo, cloakMat);
    cloak.name = 'Corpse_Cloak';
    cloak.position.set(-tileSize * 0.04, yBase + tileSize * 0.045, tileSize * 0.02);
    cloak.rotation.y = 0.22;
    cloak.castShadow = true;

    const ribGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.05, tileSize * 0.11, tileSize * 0.2));
    const rib1 = new THREE.Mesh(ribGeo, boneMat);
    rib1.position.set(-tileSize * 0.08, yBase + tileSize * 0.06, tileSize * 0.02);
    rib1.rotation.y = 0.22;
    const rib2 = new THREE.Mesh(ribGeo, boneMat);
    rib2.position.set(tileSize * 0.02, yBase + tileSize * 0.06, 0);
    rib2.rotation.y = 0.22;

    const skullGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.13, 12, 10));
    const skull = new THREE.Mesh(skullGeo, boneMat);
    skull.name = 'Corpse_Skull';
    skull.scale.set(1.0, 0.9, 1.08);
    skull.position.set(tileSize * 0.22, yBase + tileSize * 0.12, -tileSize * 0.05);
    skull.rotation.z = -0.35;
    skull.castShadow = true;

    const eyeGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.028, 6, 6));
    const eyeL = new THREE.Mesh(eyeGeo, darkSocketMat);
    eyeL.position.set(tileSize * 0.27, yBase + tileSize * 0.14, -tileSize * 0.11);
    const eyeR = new THREE.Mesh(eyeGeo, darkSocketMat);
    eyeR.position.set(tileSize * 0.31, yBase + tileSize * 0.14, -tileSize * 0.02);

    const swordGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.32, tileSize * 0.03, tileSize * 0.05));
    const brokenSword = new THREE.Mesh(swordGeo, rustIronMat);
    brokenSword.name = 'Corpse_DroppedSword';
    brokenSword.position.set(tileSize * 0.04, yBase + tileSize * 0.02, tileSize * 0.22);
    brokenSword.rotation.y = -0.45;

    group.add(cloak, rib1, rib2, skull, eyeL, eyeR, brokenSword);
  } else if (modelId === 'pouch') {
    // 杂物袋子模型：鼓胀布袋身 + 收口麻绳圈 + 褶皱束口袋口 + 侧边标签扣
    const clothMat = createTintMaterial(
      brush.tint_color,
      0xd97706,
      textures,
      { roughness: 0.78, metalness: 0.04, emissiveIntensity: rainbow ? 0.2 : 0 },
      trackMat
    );
    const ropeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.7, metalness: 0.05 })
    );
    const tagMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5, metalness: 0.1 })
    );

    const bellyGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.26, 14, 12));
    const belly = new THREE.Mesh(bellyGeo, clothMat);
    belly.name = 'Pouch_Belly';
    belly.scale.set(1.05, 0.92, 1.0);
    belly.position.set(0, yBase + tileSize * 0.22, 0);
    belly.castShadow = true;

    const neckGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.16, tileSize * 0.09, tileSize * 0.14, 12));
    const neck = new THREE.Mesh(neckGeo, clothMat);
    neck.name = 'Pouch_RuffleTop';
    neck.position.set(0, yBase + tileSize * 0.45, 0);
    neck.castShadow = true;

    const ropeGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.115, tileSize * 0.028, 8, 16));
    ropeGeo.rotateX(Math.PI / 2);
    const rope = new THREE.Mesh(ropeGeo, ropeMat);
    rope.name = 'Pouch_Drawstring';
    rope.position.set(0, yBase + tileSize * 0.39, 0);

    const tagGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.11, tileSize * 0.13, tileSize * 0.04));
    const tag = new THREE.Mesh(tagGeo, tagMat);
    tag.name = 'Pouch_Tag';
    tag.position.set(tileSize * 0.18, yBase + tileSize * 0.25, tileSize * 0.14);
    tag.rotation.y = 0.65;
    tag.rotation.z = -0.15;

    group.add(belly, neck, rope, tag);
  } else if (modelId === 'potion_red' || modelId === 'potion_blue') {
    const fallback = modelId === 'potion_blue' ? 0x38bdf8 : 0xfb7185;
    const flaskMat = createTintMaterial(
      brush.tint_color,
      fallback,
      textures,
      { roughness: 0.16, metalness: 0.12, emissiveIntensity: 0.25 },
      trackMat
    );
    const corkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85, metalness: 0.0 }));

    const bulbGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.22, 14, 12));
    const bulb = new THREE.Mesh(bulbGeo, flaskMat);
    bulb.position.set(0, yBase + tileSize * 0.22, 0);
    bulb.castShadow = true;

    const neckGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.08, tileSize * 0.1, tileSize * 0.15, 10));
    const neck = new THREE.Mesh(neckGeo, flaskMat);
    neck.position.set(0, yBase + tileSize * 0.44, 0);

    const corkGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.07, tileSize * 0.06, tileSize * 0.09, 10));
    const cork = new THREE.Mesh(corkGeo, corkMat);
    cork.position.set(0, yBase + tileSize * 0.54, 0);

    group.add(bulb, neck, cork);
  } else if (modelId === 'gem_atk' || modelId === 'gem_def') {
    const fallback = modelId === 'gem_def' ? 0x2563eb : 0xef4444;
    const gemMat = createTintMaterial(
      brush.tint_color,
      fallback,
      textures,
      { roughness: 0.12, metalness: 0.25, emissiveIntensity: 0.35 },
      trackMat
    );
    const gemGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.24, 0));
    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.scale.set(1, 1.35, 1);
    gem.position.set(0, yBase + tileSize * 0.32, 0);
    gem.castShadow = true;

    group.add(gem);
  } else if (modelId === 'sword') {
    const steelMat = createTintMaterial(
      brush.tint_color,
      0xe2e8f0,
      textures,
      { roughness: 0.2, metalness: 0.88, emissiveIntensity: rainbow ? 0.24 : 0 },
      trackMat
    );
    const hiltMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.85 }));

    const bladeGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.11, tileSize * 0.54, tileSize * 0.04));
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    blade.position.set(0, yBase + tileSize * 0.42, 0);
    blade.castShadow = true;

    const guardGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.36, tileSize * 0.07, tileSize * 0.08));
    const guard = new THREE.Mesh(guardGeo, hiltMat);
    guard.position.set(0, yBase + tileSize * 0.18, 0);

    const gripGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.04, tileSize * 0.04, tileSize * 0.15, 8));
    const grip = new THREE.Mesh(gripGeo, hiltMat);
    grip.position.set(0, yBase + tileSize * 0.08, 0);

    group.add(blade, guard, grip);
  } else {
    const steelMat = createTintMaterial(
      brush.tint_color,
      0x94a3b8,
      textures,
      { roughness: 0.28, metalness: 0.84, emissiveIntensity: rainbow ? 0.22 : 0 },
      trackMat
    );
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.86 }));

    const faceGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.28, tileSize * 0.18, tileSize * 0.06, 6));
    faceGeo.rotateX(Math.PI / 2);
    const face = new THREE.Mesh(faceGeo, steelMat);
    face.position.set(0, yBase + tileSize * 0.32, 0);
    face.castShadow = true;

    const bossGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.08, 10, 8));
    const boss = new THREE.Mesh(bossGeo, goldMat);
    boss.position.set(0, yBase + tileSize * 0.32, tileSize * 0.04);

    group.add(face, boss);
  }

  const [wx, , wz] = cellToWorld(row, col, rows, cols, tileSize);
  group.position.set(wx, 0, wz);
  group.userData = { objectType: 'item', brushId: brush.id, row, col, label: customName };
  return group;
}

export function buildMagicTowerFromProject(
  project: MagicTowerProjectSource,
  textures: DungeonTextureSet,
  targetFloorId?: string,
  databases?: WorkbenchDatabases
): BuiltTowerScene {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const floor =
    (targetFloorId ? project.floors.find((f) => f.floor_id === targetFloorId) : undefined) ??
    getActiveFloor(project);

  const { rows, cols, tile_size_m: tileSize } = floor.grid;
  const brushMap = buildBrushLookup(project.brushes);

  const root = new THREE.Group();
  root.name = 'MT_MapRoot';

  const staticGroup = new THREE.Group();
  staticGroup.name = 'MT_Static';

  const floorGroup = new THREE.Group();
  floorGroup.name = 'MT_Static_Floor';

  const wallsGroup = new THREE.Group();
  wallsGroup.name = 'MT_Static_Walls';

  staticGroup.add(floorGroup, wallsGroup);

  const placeholdersGroup = new THREE.Group();
  placeholdersGroup.name = 'MT_Placeholders';

  const doorsGroup = new THREE.Group();
  doorsGroup.name = 'MT_Doors';

  const stairsGroup = new THREE.Group();
  stairsGroup.name = 'MT_Stairs';

  const monstersGroup = new THREE.Group();
  monstersGroup.name = 'MT_Monsters';

  const itemsGroup = new THREE.Group();
  itemsGroup.name = 'MT_Items';

  placeholdersGroup.add(doorsGroup, stairsGroup, monstersGroup, itemsGroup);
  root.add(staticGroup, placeholdersGroup);

  const totalWidth = cols * tileSize;
  const totalDepth = rows * tileSize;
  const wallHeight = tileSize * 1.12;

  const floorGeo = trackGeo(new THREE.BoxGeometry(totalWidth, 0.2, totalDepth));
  const floorUv = floorGeo.attributes.uv;
  for (let i = 0; i < floorUv.count; i++) {
    if (i >= 8 && i < 16) {
      floorUv.setXY(i, floorUv.getX(i) * cols, floorUv.getY(i) * rows);
    } else {
      floorUv.setXY(i, floorUv.getX(i) * Math.max(cols, rows), floorUv.getY(i));
    }
  }
  floorUv.needsUpdate = true;

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.floorTileMap,
      bumpMap: textures.floorTileBump,
      bumpScale: 0.03,
      roughness: 0.86,
      metalness: 0.05,
    })
  );
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.name = 'Floor_Grid';
  floorMesh.position.set(0, -0.1, 0);
  floorMesh.receiveShadow = true;
  floorGroup.add(floorMesh);

  const matStoneTrim = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.82,
      metalness: 0.12,
    })
  );
  const matDarkPlinth = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.72,
      metalness: 0.22,
    })
  );

  const wallBodyGeos: THREE.BufferGeometry[] = [];
  const wallCapGeos: THREE.BufferGeometry[] = [];
  const baseWallGeo = new THREE.BoxGeometry(tileSize, wallHeight * 0.88, tileSize);
  const baseCapGeo = new THREE.BoxGeometry(tileSize * 1.02, wallHeight * 0.12, tileSize * 1.02);

  // 区域地砖叠加几何（通道 / 房间 / 特殊地形 / Boss区域）
  const corridorTileGeos: THREE.BufferGeometry[] = [];
  const roomTileGeos: THREE.BufferGeometry[] = [];
  const specialTileGeos: THREE.BufferGeometry[] = [];
  const bossZoneTileGeos: THREE.BufferGeometry[] = [];
  const baseZoneTileGeo = new THREE.BoxGeometry(tileSize * 0.88, 0.016, tileSize * 0.88);

  const interactables: THREE.Object3D[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ck = cellKey(r, c);
      const brushId = floor.cells[r]?.[c];
      const brush = brushMap.get(brushId);
      if (!brush) continue;

      const override = floor.cell_overrides[ck];
      const zoneTag = override?.zone_tag ?? floor.zone_cells?.[ck];

      if (brush.object_type !== 'wall') {
        const [wx, , wz] = cellToWorld(r, c, rows, cols, tileSize);
        if (zoneTag === 'boss_zone') {
          const g = baseZoneTileGeo.clone();
          g.translate(wx, 0.008, wz);
          bossZoneTileGeos.push(g);
        } else if (brush.model_id === 'terrain_special' || zoneTag === 'special_terrain') {
          const g = baseZoneTileGeo.clone();
          g.translate(wx, 0.007, wz);
          specialTileGeos.push(g);
        } else if (brush.model_id === 'floor_room' || zoneTag === 'room') {
          const g = baseZoneTileGeo.clone();
          g.translate(wx, 0.006, wz);
          roomTileGeos.push(g);
        } else if (brush.model_id === 'floor_corridor' || zoneTag === 'corridor') {
          const g = baseZoneTileGeo.clone();
          g.translate(wx, 0.006, wz);
          corridorTileGeos.push(g);
        }
      }

      if (brush.object_type === 'floor') continue;

      const resolved = resolveCellEffectiveData(brush, override, databases);
      const effectiveBrush: CustomBrush = {
        ...brush,
        name: resolved.name,
        tint_color: resolved.tintColor,
        model_id: resolved.modelId,
        monster_props: resolved.monsterProps ?? brush.monster_props,
        item_props: resolved.itemProps ?? brush.item_props,
      };

      if (brush.object_type === 'wall') {
        const [wx, , wz] = cellToWorld(r, c, rows, cols, tileSize);
        const body = baseWallGeo.clone();
        body.translate(wx, (wallHeight * 0.88) / 2, wz);
        wallBodyGeos.push(body);

        const cap = baseCapGeo.clone();
        cap.translate(wx, wallHeight * 0.88 + (wallHeight * 0.12) / 2, wz);
        wallCapGeos.push(cap);
      } else if (brush.object_type === 'door') {
        const rotY = computeDoorRotationY(floor.cells, brushMap, r, c, rows, cols);
        const door = buildDoorGroup(
          effectiveBrush,
          resolved.name,
          r,
          c,
          rows,
          cols,
          rotY,
          tileSize,
          wallHeight,
          textures,
          matStoneTrim,
          trackGeo,
          trackMat,
          brush.id
        );
        doorsGroup.add(door);
        interactables.push(door);
      } else if (brush.object_type === 'stairs') {
        const sp = override?.stairs_props ?? brush.stairs_props;
        const isUp = (sp?.direction ?? (brush.model_id === 'stairs_up' ? 'up' : 'down')) === 'up';
        const stair = buildStairGroup(
          effectiveBrush,
          resolved.name,
          isUp,
          r,
          c,
          rows,
          cols,
          tileSize,
          textures,
          matStoneTrim,
          trackGeo,
          trackMat,
          brush.id
        );
        stairsGroup.add(stair);
        interactables.push(stair);
      } else if (brush.object_type === 'monster') {
        const monster = buildMonsterGroup(
          effectiveBrush,
          resolved.name,
          r,
          c,
          rows,
          cols,
          tileSize,
          textures,
          matDarkPlinth,
          trackGeo,
          trackMat,
          resolved.isBoss,
          brush.id
        );
        monstersGroup.add(monster);
        interactables.push(monster);
      } else if (brush.object_type === 'item') {
        const item = buildItemGroup(
          effectiveBrush,
          resolved.name,
          r,
          c,
          rows,
          cols,
          tileSize,
          textures,
          matDarkPlinth,
          trackGeo,
          trackMat,
          resolved.chestTier,
          brush.id
        );
        itemsGroup.add(item);
        interactables.push(item);
      }
    }
  }

  baseWallGeo.dispose();
  baseCapGeo.dispose();
  baseZoneTileGeo.dispose();

  const attachZoneOverlay = (
    geos: THREE.BufferGeometry[],
    name: string,
    colorHex: number,
    emissiveHex = 0x000000,
    emissiveIntensity = 0
  ) => {
    if (geos.length === 0) return;
    const merged = trackGeo(mergeGeometries(geos, false));
    geos.forEach((g) => g.dispose());
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: emissiveHex,
        emissiveIntensity,
        roughness: 0.78,
        metalness: 0.12,
      })
    );
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.receiveShadow = true;
    floorGroup.add(mesh);
  };

  attachZoneOverlay(corridorTileGeos, 'Floor_Zones_Corridor', 0x1e3a5f);
  attachZoneOverlay(roomTileGeos, 'Floor_Zones_Room', 0x475569);
  attachZoneOverlay(specialTileGeos, 'Floor_Zones_Special', 0x6b21a8, 0x581c87, 0.28);
  attachZoneOverlay(bossZoneTileGeos, 'Floor_Zones_Boss', 0x991b1b, 0xef4444, 0.35);

  if (wallBodyGeos.length > 0) {
    const mergedBodies = trackGeo(mergeGeometries(wallBodyGeos, false));
    wallBodyGeos.forEach((g) => g.dispose());
    const wallSideMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.wallSideMap,
        bumpMap: textures.wallSideBump,
        bumpScale: 0.04,
        roughness: 0.88,
        metalness: 0.06,
      })
    );
    const wallBodiesMesh = new THREE.Mesh(mergedBodies, wallSideMat);
    wallBodiesMesh.name = 'Walls_Masonry';
    wallBodiesMesh.castShadow = true;
    wallBodiesMesh.receiveShadow = true;
    wallsGroup.add(wallBodiesMesh);

    const mergedCaps = trackGeo(mergeGeometries(wallCapGeos, false));
    wallCapGeos.forEach((g) => g.dispose());
    const wallTopMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.wallTopMap,
        roughness: 0.78,
        metalness: 0.1,
      })
    );
    const wallCapsMesh = new THREE.Mesh(mergedCaps, wallTopMat);
    wallCapsMesh.name = 'Walls_Capstone';
    wallCapsMesh.castShadow = true;
    wallCapsMesh.receiveShadow = true;
    wallsGroup.add(wallCapsMesh);
  }

  return {
    root,
    groups: {
      floor: floorGroup,
      walls: wallsGroup,
      doors: doorsGroup,
      stairs: stairsGroup,
      monsters: monstersGroup,
      items: itemsGroup,
    },
    interactables,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export async function buildProjectRootToGLBBuffer(
  root: THREE.Group
): Promise<ArrayBuffer> {
  const exporter = new GLTFExporter();
  const visibilitySnapshot: Array<{ obj: THREE.Object3D; visible: boolean }> = [];

  root.traverse((obj) => {
    visibilitySnapshot.push({ obj, visible: obj.visible });
    obj.visible = true;
  });

  try {
    return await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(
        root,
        (result) => {
          if (result instanceof ArrayBuffer) {
            resolve(result);
          } else {
            resolve(new TextEncoder().encode(JSON.stringify(result)).buffer);
          }
        },
        (error) => reject(error),
        {
          binary: true,
          onlyVisible: false,
          trs: false,
        }
      );
    });
  } finally {
    visibilitySnapshot.forEach(({ obj, visible }) => {
      obj.visible = visible;
    });
  }
}

export async function exportProjectRootToGLB(
  root: THREE.Group,
  filename: string
): Promise<void> {
  const buffer = await buildProjectRootToGLBBuffer(root);
  const blob = new Blob([buffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
