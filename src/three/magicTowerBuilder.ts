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
 * 高辨识度多部件程序化怪物模型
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
      emissive: modelId === 'demon_lord' || modelId === 'wizard_boss' ? 0xf43f5e : rainbow ? 0x38bdf8 : 0xfef08a,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );

  if (modelId === 'slime') {
    // 史莱姆：多层果冻外膜 + 凝实核心 + 悬浮气泡 + 凝胶触角 + 高光灵动眼 + 地面粘液环
    const slimeOuterMat = createTintMaterial(
      brush.tint_color,
      0x22c55e,
      textures,
      {
        roughness: 0.14,
        metalness: 0.04,
        emissiveIntensity: rainbow ? 0.22 : 0.04,
      },
      trackMat
    );
    slimeOuterMat.transparent = true;
    slimeOuterMat.opacity = 0.84;

    const slimeCoreMat = createTintMaterial(
      brush.tint_color,
      0x15803d,
      textures,
      {
        roughness: 0.35,
        metalness: 0.08,
        emissiveIntensity: rainbow ? 0.35 : 0.14,
      },
      trackMat
    );
    const bubbleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.18,
        roughness: 0.1,
        transparent: true,
        opacity: 0.65,
      })
    );

    const puddleGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.36, tileSize * 0.39, tileSize * 0.025, 24));
    const puddle = new THREE.Mesh(puddleGeo, slimeCoreMat);
    puddle.name = 'Slime_Puddle';
    puddle.position.set(0, yBase + tileSize * 0.012, 0);

    // Lathe 钟形软泥身体
    const slimePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(tileSize * 0.36, 0.0),
      new THREE.Vector2(tileSize * 0.37, tileSize * 0.06),
      new THREE.Vector2(tileSize * 0.34, tileSize * 0.16),
      new THREE.Vector2(tileSize * 0.27, tileSize * 0.29),
      new THREE.Vector2(tileSize * 0.17, tileSize * 0.39),
      new THREE.Vector2(tileSize * 0.07, tileSize * 0.44),
      new THREE.Vector2(0.0, tileSize * 0.45),
    ];
    const bodyGeo = trackGeo(new THREE.LatheGeometry(slimePts, 24));
    const body = new THREE.Mesh(bodyGeo, slimeOuterMat);
    body.name = 'Slime_Body';
    body.scale.set(1.04, 1.0, 0.98);
    body.position.set(0, yBase + tileSize * 0.015, 0);
    body.castShadow = true;

    // 内部凝结核
    const nucleusGeo = trackGeo(new THREE.IcosahedronGeometry(tileSize * 0.14, 1));
    const nucleus = new THREE.Mesh(nucleusGeo, slimeCoreMat);
    nucleus.name = 'Slime_Nucleus';
    nucleus.position.set(0, yBase + tileSize * 0.18, -tileSize * 0.02);

    // 内部微气泡
    const bubbleGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.032, 10, 8));
    const bubble1 = new THREE.Mesh(bubbleGeo, bubbleMat);
    bubble1.position.set(-tileSize * 0.14, yBase + tileSize * 0.26, tileSize * 0.08);
    const bubble2 = new THREE.Mesh(bubbleGeo, bubbleMat);
    bubble2.scale.setScalar(0.72);
    bubble2.position.set(tileSize * 0.16, yBase + tileSize * 0.18, -tileSize * 0.08);
    const bubble3 = new THREE.Mesh(bubbleGeo, bubbleMat);
    bubble3.scale.setScalar(0.55);
    bubble3.position.set(tileSize * 0.05, yBase + tileSize * 0.33, tileSize * 0.06);

    // 顶部软泥双触角/波峰
    const tendrilLGeo = trackGeo(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-tileSize * 0.04, yBase + tileSize * 0.41, -tileSize * 0.02),
          new THREE.Vector3(-tileSize * 0.09, yBase + tileSize * 0.51, -tileSize * 0.04),
          new THREE.Vector3(-tileSize * 0.05, yBase + tileSize * 0.57, 0),
        ]),
        10,
        tileSize * 0.032,
        8,
        false
      )
    );
    const tendrilRGeo = trackGeo(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(tileSize * 0.05, yBase + tileSize * 0.4, -tileSize * 0.01),
          new THREE.Vector3(tileSize * 0.12, yBase + tileSize * 0.48, 0.01),
          new THREE.Vector3(tileSize * 0.14, yBase + tileSize * 0.53, tileSize * 0.03),
        ]),
        10,
        tileSize * 0.026,
        8,
        false
      )
    );
    const tendrilL = new THREE.Mesh(tendrilLGeo, slimeOuterMat);
    const tendrilR = new THREE.Mesh(tendrilRGeo, slimeOuterMat);
    const tipGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.038, 10, 8));
    const tipL = new THREE.Mesh(tipGeo, slimeOuterMat);
    tipL.position.set(-tileSize * 0.05, yBase + tileSize * 0.57, 0);
    const tipR = new THREE.Mesh(tipGeo, slimeOuterMat);
    tipR.scale.setScalar(0.82);
    tipR.position.set(tileSize * 0.14, yBase + tileSize * 0.53, tileSize * 0.03);

    // 高光灵动眼
    const eyeGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.054, 12, 10));
    const eyeL = new THREE.Mesh(eyeGeo, darkEyeMat);
    eyeL.scale.set(0.9, 1.2, 0.6);
    eyeL.position.set(-tileSize * 0.11, yBase + tileSize * 0.22, tileSize * 0.28);
    const eyeR = new THREE.Mesh(eyeGeo, darkEyeMat);
    eyeR.scale.set(0.9, 1.2, 0.6);
    eyeR.position.set(tileSize * 0.11, yBase + tileSize * 0.22, tileSize * 0.28);

    const glintGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.018, 8, 6));
    const glintL = new THREE.Mesh(glintGeo, whiteMat);
    glintL.position.set(-tileSize * 0.125, yBase + tileSize * 0.245, tileSize * 0.312);
    const glintR = new THREE.Mesh(glintGeo, whiteMat);
    glintR.position.set(tileSize * 0.095, yBase + tileSize * 0.245, tileSize * 0.312);

    group.add(
      puddle,
      body,
      nucleus,
      bubble1,
      bubble2,
      bubble3,
      tendrilL,
      tendrilR,
      tipL,
      tipR,
      eyeL,
      eyeR,
      glintL,
      glintR
    );
  } else if (modelId === 'bat') {
    // 蝙蝠：流线毛绒身躯 + 尖耳耳廓 + 尖吻獠牙 + 三指扇形骨翼膜 + 利爪倒挂桩影
    const batMat = createTintMaterial(
      brush.tint_color,
      0x6b21a8,
      textures,
      { roughness: 0.62, metalness: 0.12, emissiveIntensity: rainbow ? 0.2 : 0 },
      trackMat
    );
    const wingMembraneMat = rainbow
      ? createTintMaterial(
          brush.tint_color,
          0x3b0764,
          textures,
          { roughness: 0.48, metalness: 0.16, emissiveIntensity: 0.18 },
          trackMat
        )
      : trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x3b0764,
            roughness: 0.56,
            metalness: 0.14,
            side: THREE.DoubleSide,
          })
        );
    const wingBoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.45, metalness: 0.25 }));
    const earInnerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.55 }));

    // 悬空锚定小柱（让模型与底座视觉连贯而不突兀）
    const perchGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.04, tileSize * 0.11, tileSize * 0.14, 10));
    const perch = new THREE.Mesh(perchGeo, wingBoneMat);
    perch.position.set(0, yBase + tileSize * 0.07, -tileSize * 0.04);

    // 躯干 Lathe 梨形轮廓
    const torsoPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(tileSize * 0.11, tileSize * 0.04),
      new THREE.Vector2(tileSize * 0.155, tileSize * 0.16),
      new THREE.Vector2(tileSize * 0.135, tileSize * 0.28),
      new THREE.Vector2(tileSize * 0.08, tileSize * 0.34),
      new THREE.Vector2(0, tileSize * 0.35),
    ];
    const bodyGeo = trackGeo(new THREE.LatheGeometry(torsoPts, 16));
    const body = new THREE.Mesh(bodyGeo, batMat);
    body.name = 'Bat_Body';
    body.position.set(0, yBase + tileSize * 0.2, 0);
    body.rotation.x = 0.22;
    body.castShadow = true;

    // 颈部毛领圈
    const ruffGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.11, tileSize * 0.036, 8, 14));
    ruffGeo.rotateX(Math.PI / 2);
    const ruff = new THREE.Mesh(ruffGeo, wingBoneMat);
    ruff.position.set(0, yBase + tileSize * 0.5, tileSize * 0.05);

    // 头部 + 突吻 + 眉脊
    const headGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.145, 16, 12));
    const head = new THREE.Mesh(headGeo, batMat);
    head.name = 'Bat_Head';
    head.scale.set(1.06, 0.96, 1.0);
    head.position.set(0, yBase + tileSize * 0.59, tileSize * 0.08);
    head.castShadow = true;

    const snoutGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.065, tileSize * 0.1, 8));
    snoutGeo.rotateX(Math.PI / 2);
    const snout = new THREE.Mesh(snoutGeo, batMat);
    snout.position.set(0, yBase + tileSize * 0.56, tileSize * 0.21);

    // 双层尖耳
    const earOuterGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.068, tileSize * 0.21, 6));
    const earInnerGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.042, tileSize * 0.15, 5));
    const earL = new THREE.Mesh(earOuterGeo, batMat);
    earL.position.set(-tileSize * 0.11, yBase + tileSize * 0.77, tileSize * 0.06);
    earL.rotation.z = 0.34;
    const earLIn = new THREE.Mesh(earInnerGeo, earInnerMat);
    earLIn.position.set(-tileSize * 0.11, yBase + tileSize * 0.76, tileSize * 0.085);
    earLIn.rotation.z = 0.34;

    const earR = new THREE.Mesh(earOuterGeo, batMat);
    earR.position.set(tileSize * 0.11, yBase + tileSize * 0.77, tileSize * 0.06);
    earR.rotation.z = -0.34;
    const earRIn = new THREE.Mesh(earInnerGeo, earInnerMat);
    earRIn.position.set(tileSize * 0.11, yBase + tileSize * 0.76, tileSize * 0.085);
    earRIn.rotation.z = -0.34;

    // 发光双眼 + 獠牙
    const eyeGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.032, 10, 8));
    const eyeL = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeL.position.set(-tileSize * 0.065, yBase + tileSize * 0.61, tileSize * 0.2);
    const eyeR = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeR.position.set(tileSize * 0.065, yBase + tileSize * 0.61, tileSize * 0.2);

    const fangGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.016, tileSize * 0.055, 6));
    fangGeo.rotateX(Math.PI);
    const fangL = new THREE.Mesh(fangGeo, whiteMat);
    fangL.position.set(-tileSize * 0.035, yBase + tileSize * 0.515, tileSize * 0.215);
    const fangR = new THREE.Mesh(fangGeo, whiteMat);
    fangR.position.set(tileSize * 0.035, yBase + tileSize * 0.515, tileSize * 0.215);

    // 扇形锯齿蝠翼（ExtrudeGeometry 翅膜 + TubeGeometry 翼骨）
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(tileSize * 0.16, tileSize * 0.18, tileSize * 0.36, tileSize * 0.22);
    wingShape.lineTo(tileSize * 0.44, tileSize * 0.06);
    wingShape.quadraticCurveTo(tileSize * 0.34, tileSize * 0.02, tileSize * 0.3, -tileSize * 0.14);
    wingShape.quadraticCurveTo(tileSize * 0.22, -tileSize * 0.04, tileSize * 0.16, -tileSize * 0.16);
    wingShape.quadraticCurveTo(tileSize * 0.08, -tileSize * 0.06, 0, -tileSize * 0.14);
    wingShape.closePath();

    const wingGeo = trackGeo(
      new THREE.ExtrudeGeometry(wingShape, {
        depth: tileSize * 0.014,
        bevelEnabled: true,
        bevelThickness: tileSize * 0.004,
        bevelSize: tileSize * 0.004,
        bevelSegments: 2,
      })
    );
    const wingBoneCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, tileSize * 0.007),
      new THREE.Vector3(tileSize * 0.16, tileSize * 0.14, tileSize * 0.012),
      new THREE.Vector3(tileSize * 0.36, tileSize * 0.21, tileSize * 0.007),
      new THREE.Vector3(tileSize * 0.44, tileSize * 0.06, tileSize * 0.007),
    ]);
    const wingBoneGeo = trackGeo(new THREE.TubeGeometry(wingBoneCurve, 12, tileSize * 0.018, 6, false));

    const wingRGroup = new THREE.Group();
    wingRGroup.name = 'Bat_Wing_R';
    const wingRMesh = new THREE.Mesh(wingGeo, wingMembraneMat);
    wingRMesh.castShadow = true;
    const wingRBone = new THREE.Mesh(wingBoneGeo, wingBoneMat);
    wingRGroup.add(wingRMesh, wingRBone);
    wingRGroup.position.set(tileSize * 0.08, yBase + tileSize * 0.44, -tileSize * 0.02);
    wingRGroup.rotation.set(0.15, -0.32, 0.08);

    const wingLGroup = new THREE.Group();
    wingLGroup.name = 'Bat_Wing_L';
    const wingLMesh = new THREE.Mesh(wingGeo, wingMembraneMat);
    wingLMesh.castShadow = true;
    const wingLBone = new THREE.Mesh(wingBoneGeo, wingBoneMat);
    wingLGroup.add(wingLMesh, wingLBone);
    wingLGroup.scale.x = -1;
    wingLGroup.position.set(-tileSize * 0.08, yBase + tileSize * 0.44, -tileSize * 0.02);
    wingLGroup.rotation.set(0.15, 0.32, -0.08);

    // 双爪脚
    const talonGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.02, tileSize * 0.075, 5));
    const talonL = new THREE.Mesh(talonGeo, wingBoneMat);
    talonL.position.set(-tileSize * 0.055, yBase + tileSize * 0.17, tileSize * 0.02);
    talonL.rotation.x = Math.PI * 0.85;
    const talonR = new THREE.Mesh(talonGeo, wingBoneMat);
    talonR.position.set(tileSize * 0.055, yBase + tileSize * 0.17, tileSize * 0.02);
    talonR.rotation.x = Math.PI * 0.85;

    group.add(
      perch,
      body,
      ruff,
      head,
      snout,
      earL,
      earLIn,
      earR,
      earRIn,
      eyeL,
      eyeR,
      fangL,
      fangR,
      wingRGroup,
      wingLGroup,
      talonL,
      talonR
    );
  } else if (modelId === 'skeleton') {
    // 骷髅：雕琢颅骨+下颌+脊椎肋笼+关节腿臂+带血槽护手长剑+铁箍木圆盾
    const boneMat = createTintMaterial(
      brush.tint_color,
      0xe2e8f0,
      textures,
      { roughness: 0.56, metalness: 0.08, emissiveIntensity: rainbow ? 0.18 : 0 },
      trackMat
    );
    const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.88 }));
    const brassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.32, metalness: 0.82 }));
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.78 }));

    // 双腿（骨靴 + 胫骨 + 膝关节 + 股骨）
    const bootGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.08, tileSize * 0.045, tileSize * 0.13));
    const shinGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.024, tileSize * 0.022, tileSize * 0.18, 8));
    const jointGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.032, 8, 8));
    for (const side of [-1, 1]) {
      const x = side * tileSize * 0.095;
      const boot = new THREE.Mesh(bootGeo, boneMat);
      boot.position.set(x, yBase + tileSize * 0.022, tileSize * 0.02);
      const leg = new THREE.Mesh(shinGeo, boneMat);
      leg.position.set(x, yBase + tileSize * 0.13, 0);
      leg.castShadow = true;
      const knee = new THREE.Mesh(jointGeo, boneMat);
      knee.position.set(x, yBase + tileSize * 0.13, tileSize * 0.01);
      group.add(boot, leg, knee);
    }

    // 骨盆 + 脊椎 + 弧形肋骨笼
    const pelvisGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.13, tileSize * 0.11, tileSize * 0.065, 10));
    const pelvis = new THREE.Mesh(pelvisGeo, boneMat);
    pelvis.scale.set(1.1, 1.0, 0.75);
    pelvis.position.set(0, yBase + tileSize * 0.24, 0);

    const spineGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.026, tileSize * 0.026, tileSize * 0.28, 8));
    const spine = new THREE.Mesh(spineGeo, boneMat);
    spine.position.set(0, yBase + tileSize * 0.39, -tileSize * 0.02);

    const sternumGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.045, tileSize * 0.16, tileSize * 0.025));
    const sternum = new THREE.Mesh(sternumGeo, boneMat);
    sternum.position.set(0, yBase + tileSize * 0.4, tileSize * 0.065);

    const ribGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.105, tileSize * 0.017, 6, 14));
    ribGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, boneMat);
      rib.scale.set(1.08 - i * 0.08, 1.0, 0.72);
      rib.position.set(0, yBase + tileSize * (0.33 + i * 0.055), tileSize * 0.01);
      rib.castShadow = true;
      group.add(rib);
    }

    // 锁骨与肩关节
    const clavicleGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.02, tileSize * 0.02, tileSize * 0.28, 8));
    clavicleGeo.rotateZ(Math.PI / 2);
    const clavicle = new THREE.Mesh(clavicleGeo, boneMat);
    clavicle.position.set(0, yBase + tileSize * 0.5, 0);

    const shoulderL = new THREE.Mesh(jointGeo, boneMat);
    shoulderL.position.set(-tileSize * 0.15, yBase + tileSize * 0.49, 0);
    const shoulderR = new THREE.Mesh(jointGeo, boneMat);
    shoulderR.position.set(tileSize * 0.15, yBase + tileSize * 0.49, 0);

    // 颅骨（圆顶颅腔 + 颧骨眉脊 + 下颌骨 + 深眼窝发光瞳孔）
    const craniumGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.145, 16, 14));
    const cranium = new THREE.Mesh(craniumGeo, boneMat);
    cranium.name = 'Skeleton_Skull';
    cranium.scale.set(0.96, 1.02, 1.06);
    cranium.position.set(0, yBase + tileSize * 0.67, tileSize * 0.01);
    cranium.castShadow = true;

    const browGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.22, tileSize * 0.04, tileSize * 0.08));
    const brow = new THREE.Mesh(browGeo, boneMat);
    brow.position.set(0, yBase + tileSize * 0.69, tileSize * 0.115);

    const jawGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.15, tileSize * 0.075, tileSize * 0.13));
    const jaw = new THREE.Mesh(jawGeo, boneMat);
    jaw.position.set(0, yBase + tileSize * 0.57, tileSize * 0.06);

    const socketGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.036, tileSize * 0.03, tileSize * 0.04, 8));
    socketGeo.rotateX(Math.PI / 2);
    const socketL = new THREE.Mesh(socketGeo, darkEyeMat);
    socketL.position.set(-tileSize * 0.058, yBase + tileSize * 0.655, tileSize * 0.135);
    const socketR = new THREE.Mesh(socketGeo, darkEyeMat);
    socketR.position.set(tileSize * 0.058, yBase + tileSize * 0.655, tileSize * 0.135);

    const eyeGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.018, 8, 6));
    const eyeL = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeL.position.set(-tileSize * 0.058, yBase + tileSize * 0.655, tileSize * 0.15);
    const eyeR = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeR.position.set(tileSize * 0.058, yBase + tileSize * 0.655, tileSize * 0.15);

    // 右臂 + 精雕长剑
    const armGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.02, tileSize * 0.018, tileSize * 0.18, 8));
    const armR = new THREE.Mesh(armGeo, boneMat);
    armR.position.set(tileSize * 0.2, yBase + tileSize * 0.41, tileSize * 0.06);
    armR.rotation.set(0.35, 0, -0.35);

    const swordGroup = new THREE.Group();
    swordGroup.name = 'Skeleton_Sword';
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-tileSize * 0.026, 0);
    bladeShape.lineTo(tileSize * 0.026, 0);
    bladeShape.lineTo(tileSize * 0.02, tileSize * 0.34);
    bladeShape.lineTo(0, tileSize * 0.42);
    bladeShape.lineTo(-tileSize * 0.02, tileSize * 0.34);
    bladeShape.closePath();
    const bladeGeo = trackGeo(
      new THREE.ExtrudeGeometry(bladeShape, {
        depth: tileSize * 0.014,
        bevelEnabled: true,
        bevelThickness: tileSize * 0.005,
        bevelSize: tileSize * 0.004,
        bevelSegments: 2,
      })
    );
    const swordBlade = new THREE.Mesh(bladeGeo, ironMat);
    swordBlade.castShadow = true;
    const guardGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.14, tileSize * 0.026, tileSize * 0.036));
    const swordGuard = new THREE.Mesh(guardGeo, brassMat);
    swordGuard.position.set(0, 0, tileSize * 0.007);
    const gripGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.015, tileSize * 0.015, tileSize * 0.09, 8));
    const swordGrip = new THREE.Mesh(gripGeo, woodMat);
    swordGrip.position.set(0, -tileSize * 0.05, tileSize * 0.007);
    const pommelGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.022, 8, 8));
    const swordPommel = new THREE.Mesh(pommelGeo, brassMat);
    swordPommel.position.set(0, -tileSize * 0.1, tileSize * 0.007);
    swordGroup.add(swordBlade, swordGuard, swordGrip, swordPommel);
    swordGroup.position.set(tileSize * 0.25, yBase + tileSize * 0.36, tileSize * 0.11);
    swordGroup.rotation.set(0.32, -0.2, -0.15);

    // 左臂 + 铁箍木圆盾
    const armL = new THREE.Mesh(armGeo, boneMat);
    armL.position.set(-tileSize * 0.2, yBase + tileSize * 0.4, tileSize * 0.07);
    armL.rotation.set(0.45, 0, 0.32);

    const shieldGroup = new THREE.Group();
    shieldGroup.name = 'Skeleton_Shield';
    const shieldWoodGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.165, tileSize * 0.165, tileSize * 0.028, 18));
    shieldWoodGeo.rotateX(Math.PI / 2);
    const shieldWood = new THREE.Mesh(shieldWoodGeo, woodMat);
    shieldWood.castShadow = true;
    const shieldRimGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.165, tileSize * 0.016, 8, 20));
    const shieldRim = new THREE.Mesh(shieldRimGeo, ironMat);
    const bossGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.048, 10, 8));
    const shieldBoss = new THREE.Mesh(bossGeo, ironMat);
    shieldBoss.scale.set(1, 1, 0.55);
    shieldBoss.position.set(0, 0, tileSize * 0.015);
    shieldGroup.add(shieldWood, shieldRim, shieldBoss);
    shieldGroup.position.set(-tileSize * 0.24, yBase + tileSize * 0.34, tileSize * 0.14);
    shieldGroup.rotation.y = 0.42;

    group.add(
      pelvis,
      spine,
      sternum,
      clavicle,
      shoulderL,
      shoulderR,
      cranium,
      brow,
      jaw,
      socketL,
      socketR,
      eyeL,
      eyeR,
      armR,
      swordGroup,
      armL,
      shieldGroup
    );
  } else if (modelId === 'guard') {
    // 士兵：板甲胸铠 + 裙甲护腿 + 铆钉层叠肩甲 + 闭面骑士盔羽饰 + 十字鸢盾 + 重型战戟剑
    const steelMat = createTintMaterial(
      brush.tint_color,
      0xcbd5e1,
      textures,
      { roughness: 0.24, metalness: 0.86, emissiveIntensity: rainbow ? 0.2 : 0 },
      trackMat
    );
    const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.82 }));
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.24, metalness: 0.88 }));
    const plumeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.52 }));

    // 护腿 + 铁靴
    const sabatonGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.105, tileSize * 0.06, tileSize * 0.16));
    const greaveGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.055, tileSize * 0.048, tileSize * 0.18, 10));
    for (const side of [-1, 1]) {
      const x = side * tileSize * 0.11;
      const sabaton = new THREE.Mesh(sabatonGeo, darkSteelMat);
      sabaton.position.set(x, yBase + tileSize * 0.03, tileSize * 0.02);
      const greave = new THREE.Mesh(greaveGeo, steelMat);
      greave.position.set(x, yBase + tileSize * 0.14, 0);
      greave.castShadow = true;
      group.add(sabaton, greave);
    }

    // 收腰板甲胸铠 + 下摆甲裙（LatheGeometry）
    const armorPts = [
      new THREE.Vector2(tileSize * 0.23, 0.0),
      new THREE.Vector2(tileSize * 0.24, tileSize * 0.07),
      new THREE.Vector2(tileSize * 0.18, tileSize * 0.15),
      new THREE.Vector2(tileSize * 0.23, tileSize * 0.28),
      new THREE.Vector2(tileSize * 0.19, tileSize * 0.36),
      new THREE.Vector2(tileSize * 0.11, tileSize * 0.39),
      new THREE.Vector2(0, tileSize * 0.39),
    ];
    const cuirassGeo = trackGeo(new THREE.LatheGeometry(armorPts, 16));
    const cuirass = new THREE.Mesh(cuirassGeo, steelMat);
    cuirass.name = 'Guard_Cuirass';
    cuirass.scale.set(1.05, 1.0, 0.86);
    cuirass.position.set(0, yBase + tileSize * 0.18, 0);
    cuirass.castShadow = true;

    // 金色腰带扣与领圈
    const beltGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.195, tileSize * 0.195, tileSize * 0.045, 16));
    const belt = new THREE.Mesh(beltGeo, goldMat);
    belt.scale.set(1.05, 1.0, 0.88);
    belt.position.set(0, yBase + tileSize * 0.32, 0);

    const gorgetGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.125, tileSize * 0.024, 8, 16));
    gorgetGeo.rotateX(Math.PI / 2);
    const gorget = new THREE.Mesh(gorgetGeo, goldMat);
    gorget.position.set(0, yBase + tileSize * 0.56, 0);

    // 层叠肩甲
    const pauldronCapGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.115, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6));
    const pauldronRimGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.11, tileSize * 0.015, 6, 14));
    pauldronRimGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const pCap = new THREE.Mesh(pauldronCapGeo, steelMat);
      pCap.position.set(side * tileSize * 0.24, yBase + tileSize * 0.48, 0);
      pCap.rotation.z = -side * 0.38;
      pCap.castShadow = true;
      const pRim = new THREE.Mesh(pauldronRimGeo, goldMat);
      pRim.position.set(side * tileSize * 0.24, yBase + tileSize * 0.48, 0);
      pRim.rotation.z = -side * 0.38;
      group.add(pCap, pRim);
    }

    // 闭面骑士头盔 + 面甲 + 弧形红羽盔冠
    const helmPts = [
      new THREE.Vector2(tileSize * 0.155, 0),
      new THREE.Vector2(tileSize * 0.165, tileSize * 0.12),
      new THREE.Vector2(tileSize * 0.145, tileSize * 0.22),
      new THREE.Vector2(tileSize * 0.08, tileSize * 0.28),
      new THREE.Vector2(0, tileSize * 0.3),
    ];
    const helmGeo = trackGeo(new THREE.LatheGeometry(helmPts, 16));
    const helm = new THREE.Mesh(helmGeo, steelMat);
    helm.name = 'Guard_Helm';
    helm.position.set(0, yBase + tileSize * 0.57, 0);
    helm.castShadow = true;

    const faceplateGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.13, tileSize * 0.105, tileSize * 0.15, 6, 1, false, -Math.PI * 0.4, Math.PI * 0.8));
    const faceplate = new THREE.Mesh(faceplateGeo, darkSteelMat);
    faceplate.position.set(0, yBase + tileSize * 0.67, tileSize * 0.05);

    const visorSlitGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.17, tileSize * 0.025, tileSize * 0.06));
    const visorSlit = new THREE.Mesh(visorSlitGeo, darkEyeMat);
    visorSlit.position.set(0, yBase + tileSize * 0.71, tileSize * 0.145);

    const plumeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, yBase + tileSize * 0.86, tileSize * 0.06),
      new THREE.Vector3(0, yBase + tileSize * 0.94, -tileSize * 0.02),
      new THREE.Vector3(0, yBase + tileSize * 0.88, -tileSize * 0.16),
      new THREE.Vector3(0, yBase + tileSize * 0.72, -tileSize * 0.22),
    ]);
    const plumeGeo = trackGeo(new THREE.TubeGeometry(plumeCurve, 14, tileSize * 0.036, 8, false));
    const plume = new THREE.Mesh(plumeGeo, plumeMat);
    plume.name = 'Guard_Plume';

    // 左手：金边骑士鸢盾（ExtrudeGeometry）
    const kiteShape = new THREE.Shape();
    kiteShape.moveTo(0, tileSize * 0.22);
    kiteShape.lineTo(tileSize * 0.15, tileSize * 0.18);
    kiteShape.lineTo(tileSize * 0.13, -tileSize * 0.05);
    kiteShape.lineTo(0, -tileSize * 0.24);
    kiteShape.lineTo(-tileSize * 0.13, -tileSize * 0.05);
    kiteShape.lineTo(-tileSize * 0.15, tileSize * 0.18);
    kiteShape.closePath();

    const shieldGeo = trackGeo(
      new THREE.ExtrudeGeometry(kiteShape, {
        depth: tileSize * 0.032,
        bevelEnabled: true,
        bevelThickness: tileSize * 0.008,
        bevelSize: tileSize * 0.008,
        bevelSegments: 2,
      })
    );
    const shieldGroup = new THREE.Group();
    shieldGroup.name = 'Guard_KiteShield';
    const shieldBody = new THREE.Mesh(shieldGeo, steelMat);
    shieldBody.castShadow = true;
    const crossV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tileSize * 0.035, tileSize * 0.34, tileSize * 0.018)), goldMat);
    crossV.position.set(0, -tileSize * 0.01, tileSize * 0.038);
    const crossH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tileSize * 0.2, tileSize * 0.035, tileSize * 0.018)), goldMat);
    crossH.position.set(0, tileSize * 0.06, tileSize * 0.038);
    shieldGroup.add(shieldBody, crossV, crossH);
    shieldGroup.position.set(-tileSize * 0.28, yBase + tileSize * 0.36, tileSize * 0.14);
    shieldGroup.rotation.y = 0.55;

    // 右手：重型战戟
    const halberdGroup = new THREE.Group();
    halberdGroup.name = 'Guard_Halberd';
    const shaftGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.02, tileSize * 0.022, tileSize * 0.92, 8));
    const shaft = new THREE.Mesh(shaftGeo, darkSteelMat);
    shaft.castShadow = true;
    const spearTipGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.042, tileSize * 0.18, 4));
    const spearTip = new THREE.Mesh(spearTipGeo, steelMat);
    spearTip.position.set(0, tileSize * 0.53, 0);
    const axeShape = new THREE.Shape();
    axeShape.moveTo(0, tileSize * 0.08);
    axeShape.quadraticCurveTo(tileSize * 0.13, tileSize * 0.11, tileSize * 0.15, 0);
    axeShape.quadraticCurveTo(tileSize * 0.12, -tileSize * 0.1, 0, -tileSize * 0.07);
    axeShape.closePath();
    const axeBladeGeo = trackGeo(
      new THREE.ExtrudeGeometry(axeShape, {
        depth: tileSize * 0.014,
        bevelEnabled: true,
        bevelThickness: tileSize * 0.004,
        bevelSize: tileSize * 0.004,
        bevelSegments: 2,
      })
    );
    const axeBlade = new THREE.Mesh(axeBladeGeo, goldMat);
    axeBlade.position.set(tileSize * 0.015, tileSize * 0.34, -tileSize * 0.007);
    halberdGroup.add(shaft, spearTip, axeBlade);
    halberdGroup.position.set(tileSize * 0.3, yBase + tileSize * 0.46, tileSize * 0.1);
    halberdGroup.rotation.x = 0.16;

    group.add(cuirass, belt, gorget, helm, faceplate, visorSlit, plume, shieldGroup, halberdGroup);
  } else if (modelId === 'demon_lord') {
    // 魔王 (Boss)：暗黑战甲 + 巨型弯曲魔角 + 猩红王袍披风 + 黄金魔纹胸甲 + 燃烧双眸
    const armorMat = createTintMaterial(
      brush.tint_color,
      0x991b1b,
      textures,
      { roughness: 0.36, metalness: 0.55, emissiveIntensity: rainbow ? 0.22 : 0.08 },
      trackMat
    );
    const darkIronMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.78 }));
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.28, roughness: 0.22, metalness: 0.88 }));
    const crimsonCapeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.65, metalness: 0.12, side: THREE.DoubleSide }));

    const torsoGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.23, tileSize * 0.17, tileSize * 0.44, 10));
    const torso = new THREE.Mesh(torsoGeo, darkIronMat);
    torso.position.set(0, yBase + tileSize * 0.34, 0);
    torso.castShadow = true;

    const chestSigilGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.09, 0));
    const chestSigil = new THREE.Mesh(chestSigilGeo, goldMat);
    chestSigil.position.set(0, yBase + tileSize * 0.39, tileSize * 0.21);

    const capeGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.34, tileSize * 0.58, 12, 1, true, Math.PI * 0.4, Math.PI * 1.2));
    const cape = new THREE.Mesh(capeGeo, crimsonCapeMat);
    cape.position.set(0, yBase + tileSize * 0.3, -tileSize * 0.06);

    const helmGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.16, 14, 12));
    const helm = new THREE.Mesh(helmGeo, darkIronMat);
    helm.position.set(0, yBase + tileSize * 0.68, 0);

    const eyeGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.032, 10, 8));
    const eyeL = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeL.position.set(-tileSize * 0.06, yBase + tileSize * 0.68, tileSize * 0.14);
    const eyeR = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeR.position.set(tileSize * 0.06, yBase + tileSize * 0.68, tileSize * 0.14);

    // 魔王双巨角 + 尖刺肩甲
    for (const side of [-1, 1]) {
      const hornGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.048, tileSize * 0.26, 8));
      const horn = new THREE.Mesh(hornGeo, goldMat);
      horn.position.set(side * tileSize * 0.16, yBase + tileSize * 0.86, 0);
      horn.rotation.z = -side * 0.48;
      horn.rotation.x = -0.15;
      group.add(horn);

      const pauldronGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.125, 10, 8));
      const pauldron = new THREE.Mesh(pauldronGeo, armorMat);
      pauldron.position.set(side * tileSize * 0.27, yBase + tileSize * 0.52, 0);
      group.add(pauldron);
    }

    const legGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.065, tileSize * 0.075, tileSize * 0.22, 8));
    const legL = new THREE.Mesh(legGeo, darkIronMat);
    legL.position.set(-tileSize * 0.1, yBase + tileSize * 0.11, 0);
    const legR = new THREE.Mesh(legGeo, darkIronMat);
    legR.position.set(tileSize * 0.1, yBase + tileSize * 0.11, 0);

    group.add(torso, chestSigil, cape, helm, eyeL, eyeR, legL, legR);
  } else {
    // 巫师：褶皱拖地长袍 + 金符文披肩 + 深邃兜帽荧光眼 + 弯尖巫师帽 + 扭曲星仪法杖 + 悬浮符文碎片
    const robeMat = createTintMaterial(
      brush.tint_color,
      0x9333ea,
      textures,
      { roughness: 0.56, metalness: 0.18, emissiveIntensity: rainbow ? 0.2 : 0 },
      trackMat
    );
    const capeTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b0764, roughness: 0.65, metalness: 0.15 }));
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.88 }));
    const orbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf0abfc,
        emissive: 0xd946ef,
        emissiveIntensity: 1.05,
        roughness: 0.12,
        metalness: 0.18,
      })
    );

    // Lathe 钟形法师长袍
    const robePts = [
      new THREE.Vector2(tileSize * 0.34, 0),
      new THREE.Vector2(tileSize * 0.29, tileSize * 0.12),
      new THREE.Vector2(tileSize * 0.22, tileSize * 0.28),
      new THREE.Vector2(tileSize * 0.17, tileSize * 0.44),
      new THREE.Vector2(tileSize * 0.13, tileSize * 0.54),
      new THREE.Vector2(0, tileSize * 0.55),
    ];
    const robeGeo = trackGeo(new THREE.LatheGeometry(robePts, 20));
    const robe = new THREE.Mesh(robeGeo, robeMat);
    robe.name = 'Wizard_Robe';
    robe.position.set(0, yBase, 0);
    robe.castShadow = true;

    // 披肩斗篷环 + 金线圣带
    const mantleGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.24, tileSize * 0.2, 16, 1, true));
    const mantle = new THREE.Mesh(mantleGeo, capeTrimMat);
    mantle.position.set(0, yBase + tileSize * 0.47, 0);

    const stoleGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.09, tileSize * 0.44, tileSize * 0.03));
    const stole = new THREE.Mesh(stoleGeo, goldMat);
    stole.position.set(0, yBase + tileSize * 0.26, tileSize * 0.2);
    stole.rotation.x = -0.25;

    // 兜帽深影头部 + 发光神秘双眸
    const headGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.145, 16, 12));
    const head = new THREE.Mesh(headGeo, darkEyeMat);
    head.position.set(0, yBase + tileSize * 0.6, tileSize * 0.01);

    const hoodGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.175, 16, 12, Math.PI * 0.2, Math.PI * 1.6));
    const hood = new THREE.Mesh(hoodGeo, capeTrimMat);
    hood.position.set(0, yBase + tileSize * 0.6, -tileSize * 0.02);

    const eyeGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.028, 10, 8));
    const eyeL = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeL.position.set(-tileSize * 0.055, yBase + tileSize * 0.61, tileSize * 0.13);
    const eyeR = new THREE.Mesh(eyeGeo, glowEyeMat);
    eyeR.position.set(tileSize * 0.055, yBase + tileSize * 0.61, tileSize * 0.13);

    // 宽檐弯尖巫师帽（Brim + Gold Band + 弯曲尖锥）
    const brimPts = [
      new THREE.Vector2(tileSize * 0.14, tileSize * 0.02),
      new THREE.Vector2(tileSize * 0.25, tileSize * 0.005),
      new THREE.Vector2(tileSize * 0.34, 0.0),
      new THREE.Vector2(tileSize * 0.36, tileSize * 0.02),
      new THREE.Vector2(tileSize * 0.16, tileSize * 0.045),
    ];
    const brimGeo = trackGeo(new THREE.LatheGeometry(brimPts, 20));
    const brim = new THREE.Mesh(brimGeo, robeMat);
    brim.position.set(0, yBase + tileSize * 0.71, 0);
    brim.rotation.x = -0.08;
    brim.castShadow = true;

    const bandGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.16, tileSize * 0.022, 8, 20));
    bandGeo.rotateX(Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, goldMat);
    band.position.set(0, yBase + tileSize * 0.75, -tileSize * 0.01);
    band.rotation.x = -0.08;

    const hatLowerGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.165, tileSize * 0.24, 16));
    const hatLower = new THREE.Mesh(hatLowerGeo, robeMat);
    hatLower.position.set(0, yBase + tileSize * 0.85, -tileSize * 0.02);
    hatLower.rotation.x = -0.14;
    hatLower.castShadow = true;

    const hatTipGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.09, tileSize * 0.24, 12));
    const hatTip = new THREE.Mesh(hatTipGeo, robeMat);
    hatTip.position.set(tileSize * 0.04, yBase + tileSize * 0.99, -tileSize * 0.09);
    hatTip.rotation.set(-0.55, 0, -0.35);
    hatTip.castShadow = true;

    // 扭曲奥术法杖 + 嵌套星仪金环 + 悬浮紫晶
    const staffCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(tileSize * 0.3, yBase, tileSize * 0.08),
      new THREE.Vector3(tileSize * 0.32, yBase + tileSize * 0.34, tileSize * 0.11),
      new THREE.Vector3(tileSize * 0.28, yBase + tileSize * 0.64, tileSize * 0.09),
      new THREE.Vector3(tileSize * 0.31, yBase + tileSize * 0.84, tileSize * 0.12),
    ]);
    const staffGeo = trackGeo(new THREE.TubeGeometry(staffCurve, 16, tileSize * 0.022, 8, false));
    const staff = new THREE.Mesh(staffGeo, goldMat);
    staff.name = 'Wizard_Staff';
    staff.castShadow = true;

    const astroRing1Geo = trackGeo(new THREE.TorusGeometry(tileSize * 0.105, tileSize * 0.013, 8, 20));
    const astroRing1 = new THREE.Mesh(astroRing1Geo, goldMat);
    astroRing1.position.set(tileSize * 0.31, yBase + tileSize * 0.95, tileSize * 0.12);
    astroRing1.rotation.set(0.45, 0.3, 0);

    const astroRing2Geo = trackGeo(new THREE.TorusGeometry(tileSize * 0.082, tileSize * 0.011, 8, 18));
    const astroRing2 = new THREE.Mesh(astroRing2Geo, goldMat);
    astroRing2.position.set(tileSize * 0.31, yBase + tileSize * 0.95, tileSize * 0.12);
    astroRing2.rotation.set(-0.5, 0.85, 0.3);

    const orbGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.062, 0));
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.name = 'Wizard_Orb';
    orb.position.set(tileSize * 0.31, yBase + tileSize * 0.95, tileSize * 0.12);

    // 左手悬浮奥术符文棱晶
    const shardGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.045, 0));
    const shard = new THREE.Mesh(shardGeo, orbMat);
    shard.scale.set(0.75, 1.45, 0.75);
    shard.position.set(-tileSize * 0.28, yBase + tileSize * 0.56, tileSize * 0.15);
    shard.rotation.z = 0.2;

    group.add(
      robe,
      mantle,
      stole,
      head,
      hood,
      eyeL,
      eyeR,
      brim,
      band,
      hatLower,
      hatTip,
      staff,
      astroRing1,
      astroRing2,
      orb,
      shard
    );
  }

  const isBossMonster = Boolean(isBossOverride || brush.monster_props?.is_boss || modelId === 'demon_lord');
  if (isBossMonster) {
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
