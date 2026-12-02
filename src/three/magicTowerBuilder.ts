import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  buildGlbNodeName,
  cellKey,
  cellToWorld,
  CustomBrush,
  getActiveFloor,
  MagicTowerProjectSource,
  ModelId,
} from '../schema/magicTowerSchema';
import { buildBrushLookup, computeDoorRotationY } from '../schema/defaultProject';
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

function createPlaceholderPlinth(
  tileSize: number,
  ringColor: number,
  matDark: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: (m: THREE.Material) => THREE.Material
): THREE.Mesh[] {
  const baseGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.38, tileSize * 0.42, tileSize * 0.06, 16));
  baseGeo.translate(0, tileSize * 0.03, 0);
  const baseMesh = new THREE.Mesh(baseGeo, matDark);
  baseMesh.name = 'Plinth_Base';
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;

  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: ringColor,
      roughness: 0.32,
      metalness: 0.65,
    })
  );
  const rimGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.35, tileSize * 0.35, tileSize * 0.025, 16));
  rimGeo.translate(0, tileSize * 0.0725, 0);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.name = 'Plinth_AccentRing';
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;

  return [baseMesh, rimMesh];
}

function modelToDoorKind(modelId: ModelId): 'Y' | 'B' | 'R' | 'G' {
  if (modelId === 'door_blue') return 'B';
  if (modelId === 'door_red') return 'R';
  if (modelId === 'door_iron') return 'G';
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
  trackMat: (m: THREE.Material) => THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.name = buildGlbNodeName('door', brush.id, row, col);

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

  const leafMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.doorMaps[kind],
      roughness: kind === 'G' ? 0.35 : 0.42,
      metalness: kind === 'G' ? 0.82 : 0.45,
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
  trackMat: (m: THREE.Material) => THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.name = buildGlbNodeName('stairs', brush.id, row, col);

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

  const tintHex = new THREE.Color(brush.tint_color || (isUp ? '#fde047' : '#38bdf8')).getHex();
  const beaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: tintHex,
      emissive: tintHex,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.4,
    })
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
  matDarkPlinth: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: (m: THREE.Material) => THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.name = buildGlbNodeName('monster', brush.id, row, col);

  const tintColor = new THREE.Color(brush.tint_color || '#22c55e').getHex();
  const plinth = createPlaceholderPlinth(tileSize, tintColor, matDarkPlinth, trackGeo, trackMat);
  group.add(...plinth);

  const yBase = tileSize * 0.085;
  const whiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.05 }));
  const darkEyeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.1 }));
  const glowEyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: brush.model_id === 'wizard_boss' ? 0xf43f5e : 0xfef08a,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );

  if (brush.model_id === 'slime_green' || brush.model_id === 'slime_red') {
    // Q版大史莱姆：肥圆果冻身 + 顶部萌芽触角 + 大圆眼 + 腮红点
    const slimeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: tintColor,
        roughness: 0.22,
        metalness: 0.06,
      })
    );
    const cheekMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: brush.model_id === 'slime_red' ? 0xfde047 : 0xfb7185,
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
  } else if (brush.model_id === 'bat') {
    // Q版吸血蝙蝠：大圆头 + 尖长耳朵 + 虎牙 + 双段展开翼
    const batMat = trackMat(new THREE.MeshStandardMaterial({ color: tintColor, roughness: 0.48, metalness: 0.15 }));
    const wingMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b0764, roughness: 0.6, metalness: 0.12 }));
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
  } else if (brush.model_id === 'skeleton') {
    // Q版骷髅士兵：大头颅 + 黑眼眶发光瞳孔 + 宽阔肋骨躯干 + 铁剑圆盾 + 小短靴
    const boneMat = trackMat(new THREE.MeshStandardMaterial({ color: tintColor, roughness: 0.6, metalness: 0.06 }));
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
  } else if (brush.model_id === 'guard') {
    // Q版重甲守卫：大号肩甲 + 罐头重甲身 + 巨型十字盾 + 高冠红金羽盔
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: tintColor, roughness: 0.26, metalness: 0.88 }));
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
    const robeMat = trackMat(new THREE.MeshStandardMaterial({ color: tintColor, roughness: 0.62, metalness: 0.2 }));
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
  matDarkPlinth: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: (m: THREE.Material) => THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.name = buildGlbNodeName('item', brush.id, row, col);

  const tintColor = new THREE.Color(brush.tint_color || '#facc15').getHex();
  const plinth = createPlaceholderPlinth(tileSize, tintColor, matDarkPlinth, trackGeo, trackMat);
  group.add(...plinth);

  const yBase = tileSize * 0.085;

  if (brush.model_id === 'key_yellow' || brush.model_id === 'key_blue' || brush.model_id === 'key_red') {
    const keyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: tintColor,
        roughness: 0.22,
        metalness: 0.88,
      })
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
  } else if (brush.model_id === 'potion_red' || brush.model_id === 'potion_blue') {
    const flaskMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: tintColor,
        emissive: tintColor,
        emissiveIntensity: 0.25,
        roughness: 0.16,
        metalness: 0.1,
      })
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
  } else if (brush.model_id === 'gem_atk' || brush.model_id === 'gem_def') {
    const gemMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: tintColor,
        emissive: tintColor,
        emissiveIntensity: 0.35,
        roughness: 0.12,
        metalness: 0.25,
      })
    );
    const gemGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.24, 0));
    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.scale.set(1, 1.35, 1);
    gem.position.set(0, yBase + tileSize * 0.32, 0);
    gem.castShadow = true;

    group.add(gem);
  } else if (brush.model_id === 'sword') {
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: tintColor, roughness: 0.2, metalness: 0.92 }));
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
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: tintColor, roughness: 0.28, metalness: 0.88 }));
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
  targetFloorId?: string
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

  const interactables: THREE.Object3D[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const brushId = floor.cells[r]?.[c];
      const brush = brushMap.get(brushId);
      if (!brush || brush.object_type === 'floor') continue;

      const override = floor.cell_overrides[cellKey(r, c)];
      const customName = override?.custom_name?.trim() || brush.name;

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
          brush,
          customName,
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
          trackMat
        );
        doorsGroup.add(door);
        interactables.push(door);
      } else if (brush.object_type === 'stairs') {
        const sp = override?.stairs_props ?? brush.stairs_props;
        const isUp = (sp?.direction ?? (brush.model_id === 'stairs_up' ? 'up' : 'down')) === 'up';
        const stair = buildStairGroup(
          brush,
          customName,
          isUp,
          r,
          c,
          rows,
          cols,
          tileSize,
          textures,
          matStoneTrim,
          trackGeo,
          trackMat
        );
        stairsGroup.add(stair);
        interactables.push(stair);
      } else if (brush.object_type === 'monster') {
        const monster = buildMonsterGroup(
          brush,
          customName,
          r,
          c,
          rows,
          cols,
          tileSize,
          matDarkPlinth,
          trackGeo,
          trackMat
        );
        monstersGroup.add(monster);
        interactables.push(monster);
      } else if (brush.object_type === 'item') {
        const item = buildItemGroup(
          brush,
          customName,
          r,
          c,
          rows,
          cols,
          tileSize,
          matDarkPlinth,
          trackGeo,
          trackMat
        );
        itemsGroup.add(item);
        interactables.push(item);
      }
    }
  }

  baseWallGeo.dispose();
  baseCapGeo.dispose();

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

export async function exportProjectRootToGLB(
  root: THREE.Group,
  filename: string
): Promise<void> {
  const exporter = new GLTFExporter();
  const visibilitySnapshot: Array<{ obj: THREE.Object3D; visible: boolean }> = [];

  root.traverse((obj) => {
    visibilitySnapshot.push({ obj, visible: obj.visible });
    obj.visible = true;
  });

  try {
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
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

    const blob = new Blob([buffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } finally {
    visibilitySnapshot.forEach(({ obj, visible }) => {
      obj.visible = visible;
    });
  }
}
