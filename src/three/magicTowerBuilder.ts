import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  buildGlbNodeName,
  cellKey,
  cellToWorld,
  CustomBrush,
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
  const baseGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.34, tileSize * 0.38, tileSize * 0.06, 14));
  baseGeo.translate(0, tileSize * 0.03, 0);
  const baseMesh = new THREE.Mesh(baseGeo, matDark);
  baseMesh.name = 'Plinth_Base';
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;

  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: ringColor,
      roughness: 0.35,
      metalness: 0.65,
    })
  );
  const rimGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.31, tileSize * 0.31, tileSize * 0.025, 14));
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
  const doorH = wallHeight * 0.88;
  const pillarW = tileSize * 0.14;
  const pillarGeo = trackGeo(new THREE.BoxGeometry(pillarW, wallHeight * 0.94, tileSize * 0.28));

  const leftPillar = new THREE.Mesh(pillarGeo, matStoneTrim);
  leftPillar.name = 'Door_Pillar_L';
  leftPillar.position.set(-tileSize * 0.43, wallHeight * 0.47, 0);
  leftPillar.castShadow = true;
  leftPillar.receiveShadow = true;

  const rightPillar = new THREE.Mesh(pillarGeo, matStoneTrim);
  rightPillar.name = 'Door_Pillar_R';
  rightPillar.position.set(tileSize * 0.43, wallHeight * 0.47, 0);
  rightPillar.castShadow = true;
  rightPillar.receiveShadow = true;

  const lintelGeo = trackGeo(new THREE.BoxGeometry(tileSize, tileSize * 0.16, tileSize * 0.3));
  const lintel = new THREE.Mesh(lintelGeo, matStoneTrim);
  lintel.name = 'Door_Lintel';
  lintel.position.set(0, wallHeight * 0.94, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;

  const leafMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.doorMaps[kind],
      roughness: kind === 'G' ? 0.35 : 0.42,
      metalness: kind === 'G' ? 0.82 : 0.45,
    })
  );
  const leafGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.72, doorH, tileSize * 0.14));
  const leaf = new THREE.Mesh(leafGeo, leafMat);
  leaf.name = 'Door_Leaf';
  leaf.position.set(0, doorH / 2, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;

  const sillGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.96, 0.04, tileSize * 0.32));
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
  const width = tileSize * 0.76;
  const depth = (tileSize * 0.84) / steps;
  for (let i = 0; i < steps; i++) {
    const h = isUp ? ((i + 1) / steps) * (tileSize * 0.68) : ((steps - i) / steps) * (tileSize * 0.45);
    const geo = trackGeo(new THREE.BoxGeometry(width, h, depth));
    const mesh = new THREE.Mesh(geo, stepMat);
    mesh.name = `Stair_Step_${i + 1}`;
    const zOffset = -tileSize * 0.42 + depth * (i + 0.5);
    mesh.position.set(0, h / 2, zOffset);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const curbGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.1, tileSize * 0.55, tileSize * 0.88));
  const leftCurb = new THREE.Mesh(curbGeo, matStoneTrim);
  leftCurb.name = 'Stair_Curb_L';
  leftCurb.position.set(-tileSize * 0.42, tileSize * 0.275, 0);
  leftCurb.castShadow = true;
  leftCurb.receiveShadow = true;

  const rightCurb = new THREE.Mesh(curbGeo, matStoneTrim);
  rightCurb.name = 'Stair_Curb_R';
  rightCurb.position.set(tileSize * 0.42, tileSize * 0.275, 0);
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
  const beaconGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.68, tileSize * 0.04, tileSize * 0.12));
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.name = 'Stair_Beacon';
  beacon.position.set(0, isUp ? tileSize * 0.7 : tileSize * 0.04, isUp ? tileSize * 0.34 : -tileSize * 0.34);

  group.add(leftCurb, rightCurb, beacon);

  const [wx, , wz] = cellToWorld(row, col, rows, cols, tileSize);
  group.position.set(wx, 0, wz);
  group.userData = { objectType: 'stairs', brushId: brush.id, row, col, label: customName };
  return group;
}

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
  const eyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: brush.model_id === 'wizard_boss' ? 0xf43f5e : 0xfef08a,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    })
  );

  if (brush.model_id === 'slime_green' || brush.model_id === 'slime_red') {
    const slimeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: tintColor,
        roughness: 0.28,
        metalness: 0.05,
      })
    );
    const bodyGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.26, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65));
    const body = new THREE.Mesh(bodyGeo, slimeMat);
    body.name = 'Slime_Body';
    body.scale.set(1, 0.88, 1);
    body.position.set(0, yBase + tileSize * 0.04, 0);
    body.castShadow = true;

    const crestGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.1, 10, 8));
    const crest = new THREE.Mesh(crestGeo, slimeMat);
    crest.name = 'Slime_Crest';
    crest.position.set(0, yBase + tileSize * 0.24, -tileSize * 0.04);

    const eyeGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.036, 8, 8));
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-tileSize * 0.09, yBase + tileSize * 0.14, tileSize * 0.21);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(tileSize * 0.09, yBase + tileSize * 0.14, tileSize * 0.21);

    group.add(body, crest, eyeL, eyeR);
  } else if (brush.model_id === 'bat') {
    const batMat = trackMat(new THREE.MeshStandardMaterial({ color: tintColor, roughness: 0.55, metalness: 0.15 }));
    const wingMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b0764, roughness: 0.65, metalness: 0.1 }));

    const torsoGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.14, tileSize * 0.34, 8));
    const torso = new THREE.Mesh(torsoGeo, batMat);
    torso.position.set(0, yBase + tileSize * 0.28, 0);
    torso.castShadow = true;

    const headGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.11, 10, 8));
    const head = new THREE.Mesh(headGeo, batMat);
    head.position.set(0, yBase + tileSize * 0.44, tileSize * 0.03);

    const wingGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.28, tileSize * 0.16, tileSize * 0.03));
    const wingL = new THREE.Mesh(wingGeo, wingMat);
    wingL.position.set(-tileSize * 0.2, yBase + tileSize * 0.34, -tileSize * 0.02);
    wingL.rotation.z = 0.35;
    wingL.castShadow = true;

    const wingR = new THREE.Mesh(wingGeo, wingMat);
    wingR.position.set(tileSize * 0.2, yBase + tileSize * 0.34, -tileSize * 0.02);
    wingR.rotation.z = -0.35;
    wingR.castShadow = true;

    const eyeGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.028, 6, 6));
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-tileSize * 0.045, yBase + tileSize * 0.46, tileSize * 0.12);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(tileSize * 0.045, yBase + tileSize * 0.46, tileSize * 0.12);

    group.add(torso, head, wingL, wingR, eyeL, eyeR);
  } else if (brush.model_id === 'skeleton') {
    const boneMat = trackMat(new THREE.MeshStandardMaterial({ color: tintColor, roughness: 0.65, metalness: 0.05 }));
    const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.85 }));

    const torsoGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.12, tileSize * 0.1, tileSize * 0.32, 8));
    const torso = new THREE.Mesh(torsoGeo, boneMat);
    torso.position.set(0, yBase + tileSize * 0.18, 0);
    torso.castShadow = true;

    const skullGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.12, 10, 8));
    const skull = new THREE.Mesh(skullGeo, boneMat);
    skull.position.set(0, yBase + tileSize * 0.44, 0);
    skull.castShadow = true;

    const swordGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.05, tileSize * 0.36, tileSize * 0.03));
    const sword = new THREE.Mesh(swordGeo, ironMat);
    sword.position.set(tileSize * 0.2, yBase + tileSize * 0.28, tileSize * 0.06);
    sword.rotation.x = 0.25;

    const shieldGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.13, tileSize * 0.13, tileSize * 0.04, 12));
    shieldGeo.rotateX(Math.PI / 2);
    const shield = new THREE.Mesh(shieldGeo, ironMat);
    shield.position.set(-tileSize * 0.18, yBase + tileSize * 0.22, tileSize * 0.1);

    group.add(torso, skull, sword, shield);
  } else if (brush.model_id === 'guard') {
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: tintColor, roughness: 0.26, metalness: 0.88 }));
    const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.82 }));

    const bodyGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.18, tileSize * 0.22, tileSize * 0.42, 10));
    const body = new THREE.Mesh(bodyGeo, steelMat);
    body.position.set(0, yBase + tileSize * 0.21, 0);
    body.castShadow = true;

    const helmGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.13, tileSize * 0.15, tileSize * 0.2, 10));
    const helm = new THREE.Mesh(helmGeo, steelMat);
    helm.position.set(0, yBase + tileSize * 0.51, 0);

    const crestGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.05, tileSize * 0.12, tileSize * 0.2));
    const crest = new THREE.Mesh(crestGeo, trimMat);
    crest.position.set(0, yBase + tileSize * 0.65, 0);

    const shieldGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.06, tileSize * 0.36, tileSize * 0.24));
    const shield = new THREE.Mesh(shieldGeo, steelMat);
    shield.position.set(-tileSize * 0.24, yBase + tileSize * 0.26, tileSize * 0.06);

    const bladeGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.05, tileSize * 0.48, tileSize * 0.06));
    const blade = new THREE.Mesh(bladeGeo, trimMat);
    blade.position.set(tileSize * 0.24, yBase + tileSize * 0.34, tileSize * 0.08);
    blade.rotation.x = 0.2;

    group.add(body, helm, crest, shield, blade);
  } else {
    // wizard_boss or fallback monster silhouette
    const robeMat = trackMat(new THREE.MeshStandardMaterial({ color: tintColor, roughness: 0.68, metalness: 0.18 }));
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 }));
    const orbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe879f9,
        emissive: 0xc026d3,
        emissiveIntensity: 0.9,
        roughness: 0.15,
        metalness: 0.2,
      })
    );

    const robeGeo = trackGeo(new THREE.ConeGeometry(tileSize * 0.28, tileSize * 0.64, 12));
    const robe = new THREE.Mesh(robeGeo, robeMat);
    robe.position.set(0, yBase + tileSize * 0.32, 0);
    robe.castShadow = true;

    const hoodGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.14, 10, 8));
    const hood = new THREE.Mesh(hoodGeo, robeMat);
    hood.position.set(0, yBase + tileSize * 0.66, 0);

    const crownGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.12, tileSize * 0.024, 8, 16));
    crownGeo.rotateX(Math.PI / 2);
    const crown = new THREE.Mesh(crownGeo, goldMat);
    crown.position.set(0, yBase + tileSize * 0.76, 0);

    const staffGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.025, tileSize * 0.025, tileSize * 0.78, 8));
    const staff = new THREE.Mesh(staffGeo, goldMat);
    staff.position.set(tileSize * 0.24, yBase + tileSize * 0.39, tileSize * 0.08);

    const orbGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.085, 0));
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.set(tileSize * 0.24, yBase + tileSize * 0.82, tileSize * 0.08);

    group.add(robe, hood, crown, staff, orb);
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
    const bowGeo = trackGeo(new THREE.TorusGeometry(tileSize * 0.11, tileSize * 0.032, 8, 16));
    const bow = new THREE.Mesh(bowGeo, keyMat);
    bow.position.set(0, yBase + tileSize * 0.34, 0);
    bow.castShadow = true;

    const shaftGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.028, tileSize * 0.028, tileSize * 0.24, 8));
    const shaft = new THREE.Mesh(shaftGeo, keyMat);
    shaft.position.set(0, yBase + tileSize * 0.16, 0);

    const toothGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.09, tileSize * 0.04, tileSize * 0.03));
    const tooth = new THREE.Mesh(toothGeo, keyMat);
    tooth.position.set(tileSize * 0.05, yBase + tileSize * 0.08, 0);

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

    const bulbGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.16, 12, 10));
    const bulb = new THREE.Mesh(bulbGeo, flaskMat);
    bulb.position.set(0, yBase + tileSize * 0.16, 0);
    bulb.castShadow = true;

    const neckGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.06, tileSize * 0.075, tileSize * 0.12, 10));
    const neck = new THREE.Mesh(neckGeo, flaskMat);
    neck.position.set(0, yBase + tileSize * 0.34, 0);

    const corkGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.052, tileSize * 0.045, tileSize * 0.07, 10));
    const cork = new THREE.Mesh(corkGeo, corkMat);
    cork.position.set(0, yBase + tileSize * 0.42, 0);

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
    const gemGeo = trackGeo(new THREE.OctahedronGeometry(tileSize * 0.18, 0));
    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.scale.set(1, 1.35, 1);
    gem.position.set(0, yBase + tileSize * 0.24, 0);
    gem.castShadow = true;

    group.add(gem);
  } else if (brush.model_id === 'sword') {
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: tintColor, roughness: 0.2, metalness: 0.92 }));
    const hiltMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.85 }));

    const bladeGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.08, tileSize * 0.44, tileSize * 0.03));
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    blade.position.set(0, yBase + tileSize * 0.34, 0);
    blade.castShadow = true;

    const guardGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.28, tileSize * 0.05, tileSize * 0.06));
    const guard = new THREE.Mesh(guardGeo, hiltMat);
    guard.position.set(0, yBase + tileSize * 0.14, 0);

    const gripGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.03, tileSize * 0.03, tileSize * 0.12, 8));
    const grip = new THREE.Mesh(gripGeo, hiltMat);
    grip.position.set(0, yBase + tileSize * 0.06, 0);

    group.add(blade, guard, grip);
  } else {
    // Shield or fallback item
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: tintColor, roughness: 0.28, metalness: 0.88 }));
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.86 }));

    const faceGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.22, tileSize * 0.14, tileSize * 0.05, 6));
    faceGeo.rotateX(Math.PI / 2);
    const face = new THREE.Mesh(faceGeo, steelMat);
    face.position.set(0, yBase + tileSize * 0.25, 0);
    face.castShadow = true;

    const bossGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.06, 10, 8));
    const boss = new THREE.Mesh(bossGeo, goldMat);
    boss.position.set(0, yBase + tileSize * 0.25, tileSize * 0.03);

    group.add(face, boss);
  }

  const [wx, , wz] = cellToWorld(row, col, rows, cols, tileSize);
  group.position.set(wx, 0, wz);
  group.userData = { objectType: 'item', brushId: brush.id, row, col, label: customName };
  return group;
}

export function buildMagicTowerFromProject(
  project: MagicTowerProjectSource,
  textures: DungeonTextureSet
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

  const { rows, cols, tile_size_m: tileSize } = project.grid;
  const brushMap = buildBrushLookup(project.brushes);

  // Strict predictable Godot 4 Node Hierarchy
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

  // Floor Slab with direct UV scaling (cols x rows) for universal Godot 4 tiling
  const floorGeo = trackGeo(new THREE.BoxGeometry(totalWidth, 0.2, totalDepth));
  const floorUv = floorGeo.attributes.uv;
  // Top face (+Y) vertices are 8..11, bottom (-Y) 12..15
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

  // Strict deterministic row-major traversal (row ASC, col ASC)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const brushId = project.cells[r]?.[c];
      const brush = brushMap.get(brushId);
      if (!brush || brush.object_type === 'floor') continue;

      const override = project.cell_overrides[cellKey(r, c)];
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
        const rotY = computeDoorRotationY(project.cells, brushMap, r, c, rows, cols);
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

  // Ensure every layer is visible during export so Godot 4 always receives complete static + placeholder hierarchy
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
