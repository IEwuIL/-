import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GRID_SIZE, TileCode, TILE_META } from '../data/magicTowerMap';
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

function scalePlaneUvs(geo: THREE.BufferGeometry, uScale: number, vScale: number) {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
  }
  uv.needsUpdate = true;
}

function gridToWorld(row: number, col: number, tileSize: number): [number, number] {
  const half = (GRID_SIZE * tileSize) / 2;
  const x = col * tileSize + tileSize / 2 - half;
  const z = row * tileSize + tileSize / 2 - half;
  return [x, z];
}

function createPlaceholderPlinth(
  tileSize: number,
  ringColor: number,
  matDark: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: (m: THREE.Material) => THREE.Material
): THREE.Mesh[] {
  const baseGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.34, tileSize * 0.38, tileSize * 0.06, 16));
  baseGeo.translate(0, tileSize * 0.03, 0);
  const baseMesh = new THREE.Mesh(baseGeo, matDark);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;

  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: ringColor,
      roughness: 0.35,
      metalness: 0.65,
    })
  );
  const rimGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.31, tileSize * 0.31, tileSize * 0.025, 16));
  rimGeo.translate(0, tileSize * 0.0725, 0);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;

  return [baseMesh, rimMesh];
}

function buildDoorGroup(
  code: 'Y' | 'B' | 'R' | 'G',
  row: number,
  col: number,
  grid: TileCode[][],
  tileSize: number,
  wallHeight: number,
  textures: DungeonTextureSet,
  matStoneTrim: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: (m: THREE.Material) => THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const prefix = TILE_META[code].godotNodePrefix;
  group.name = `${prefix}_r${String(row).padStart(2, '0')}_c${String(col).padStart(2, '0')}`;

  // Determine orientation: if walls are north & south, rotate 90deg so door spans Z
  const nWall = row > 0 && grid[row - 1][col] === '#';
  const sWall = row < GRID_SIZE - 1 && grid[row + 1][col] === '#';
  const wWall = col > 0 && grid[row][col - 1] === '#';
  const eWall = col < GRID_SIZE - 1 && grid[row][col + 1] === '#';
  const verticalCorridor = nWall && sWall && !(wWall && eWall);

  const doorH = wallHeight * 0.88;
  const pillarW = tileSize * 0.14;
  const pillarGeo = trackGeo(new THREE.BoxGeometry(pillarW, wallHeight * 0.94, tileSize * 0.28));

  const leftPillar = new THREE.Mesh(pillarGeo, matStoneTrim);
  leftPillar.position.set(-tileSize * 0.43, wallHeight * 0.47, 0);
  leftPillar.castShadow = true;
  leftPillar.receiveShadow = true;

  const rightPillar = new THREE.Mesh(pillarGeo, matStoneTrim);
  rightPillar.position.set(tileSize * 0.43, wallHeight * 0.47, 0);
  rightPillar.castShadow = true;
  rightPillar.receiveShadow = true;

  const lintelGeo = trackGeo(new THREE.BoxGeometry(tileSize, tileSize * 0.16, tileSize * 0.3));
  const lintel = new THREE.Mesh(lintelGeo, matStoneTrim);
  lintel.position.set(0, wallHeight * 0.94, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;

  const leafMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.doorMaps[code],
      roughness: code === 'G' ? 0.35 : 0.42,
      metalness: code === 'G' ? 0.82 : 0.45,
    })
  );
  const leafGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.72, doorH, tileSize * 0.14));
  const leaf = new THREE.Mesh(leafGeo, leafMat);
  leaf.position.set(0, doorH / 2, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;

  // Threshold sill flush on ground
  const sillGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.96, 0.04, tileSize * 0.32));
  const sill = new THREE.Mesh(sillGeo, matStoneTrim);
  sill.position.set(0, 0.02, 0);
  sill.receiveShadow = true;

  group.add(leftPillar, rightPillar, lintel, leaf, sill);

  if (verticalCorridor) {
    group.rotation.y = Math.PI / 2;
  }

  const [wx, wz] = gridToWorld(row, col, tileSize);
  group.position.set(wx, 0, wz);
  group.userData = { tileCode: code, row, col, label: TILE_META[code].nameZh };
  return group;
}

function buildStairGroup(
  code: 'v' | '^',
  row: number,
  col: number,
  tileSize: number,
  textures: DungeonTextureSet,
  matStoneTrim: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: (m: THREE.Material) => THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const isUp = code === '^';
  group.name = `${TILE_META[code].godotNodePrefix}_r${String(row).padStart(2, '0')}_c${String(col).padStart(2, '0')}`;

  const stepMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stairMap,
      roughness: 0.78,
      metalness: 0.08,
    })
  );

  // 5 stepped treads
  const steps = 5;
  const width = tileSize * 0.76;
  const depth = (tileSize * 0.84) / steps;
  for (let i = 0; i < steps; i++) {
    const h = isUp ? ((i + 1) / steps) * (tileSize * 0.68) : ((steps - i) / steps) * (tileSize * 0.45);
    const geo = trackGeo(new THREE.BoxGeometry(width, h, depth));
    const mesh = new THREE.Mesh(geo, stepMat);
    const zOffset = -tileSize * 0.42 + depth * (i + 0.5);
    mesh.position.set(0, h / 2, zOffset);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Side stone curbs
  const curbGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.1, tileSize * 0.55, tileSize * 0.88));
  const leftCurb = new THREE.Mesh(curbGeo, matStoneTrim);
  leftCurb.position.set(-tileSize * 0.42, tileSize * 0.275, 0);
  leftCurb.castShadow = true;
  leftCurb.receiveShadow = true;

  const rightCurb = new THREE.Mesh(curbGeo, matStoneTrim);
  rightCurb.position.set(tileSize * 0.42, tileSize * 0.275, 0);
  rightCurb.castShadow = true;
  rightCurb.receiveShadow = true;

  // Directional beacon rim
  const beaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isUp ? 0xfef08a : 0x38bdf8,
      emissive: isUp ? 0xf59e0b : 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.4,
    })
  );
  const beaconGeo = trackGeo(new THREE.BoxGeometry(tileSize * 0.68, tileSize * 0.04, tileSize * 0.12));
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0, isUp ? tileSize * 0.7 : tileSize * 0.04, isUp ? tileSize * 0.34 : -tileSize * 0.34);

  group.add(leftCurb, rightCurb, beacon);

  const [wx, wz] = gridToWorld(row, col, tileSize);
  group.position.set(wx, 0, wz);
  group.userData = { tileCode: code, row, col, label: TILE_META[code].nameZh };
  return group;
}

function buildMonsterGroup(
  code: 'g' | 'r' | 's' | 'b' | 'k' | 'W',
  row: number,
  col: number,
  tileSize: number,
  matDarkPlinth: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: (m: THREE.Material) => THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.name = `${TILE_META[code].godotNodePrefix}_r${String(row).padStart(2, '0')}_c${String(col).padStart(2, '0')}`;

  const ringColor =
    code === 'g'
      ? 0x22c55e
      : code === 'r'
      ? 0xf43f5e
      : code === 's'
      ? 0xe2e8f0
      : code === 'b'
      ? 0xa855f7
      : code === 'k'
      ? 0x94a3b8
      : 0xd946ef;

  const plinth = createPlaceholderPlinth(tileSize, ringColor, matDarkPlinth, trackGeo, trackMat);
  group.add(...plinth);

  const yBase = tileSize * 0.085;
  const eyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: code === 'W' ? 0xf43f5e : 0xfef08a,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    })
  );

  if (code === 'g' || code === 'r') {
    const slimeColor = code === 'g' ? 0x22c55e : 0xef4444;
    const slimeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: slimeColor,
        roughness: 0.28,
        metalness: 0.05,
      })
    );
    const bodyGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.26, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65));
    const body = new THREE.Mesh(bodyGeo, slimeMat);
    body.scale.set(1, 0.88, 1);
    body.position.set(0, yBase + tileSize * 0.04, 0);
    body.castShadow = true;

    const crestGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.1, 10, 8));
    const crest = new THREE.Mesh(crestGeo, slimeMat);
    crest.position.set(0, yBase + tileSize * 0.24, -tileSize * 0.04);

    const eyeGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.036, 8, 8));
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-tileSize * 0.09, yBase + tileSize * 0.14, tileSize * 0.21);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(tileSize * 0.09, yBase + tileSize * 0.14, tileSize * 0.21);

    group.add(body, crest, eyeL, eyeR);
  } else if (code === 'b') {
    const batMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b21a8, roughness: 0.55, metalness: 0.15 }));
    const wingMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.65, metalness: 0.1 }));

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
  } else if (code === 's') {
    const boneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65, metalness: 0.05 }));
    const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.85 }));

    const torsoGeo = trackGeo(new THREE.CylinderGeometry(tileSize * 0.12, tileSize * 0.1, tileSize * 0.32, 8));
    const torso = new THREE.Mesh(torsoGeo, boneMat);
    torso.position.set(0, yBase + tileSize * 0.18, 0);
    torso.castShadow = true;

    const skullGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.12, 12, 10));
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
  } else if (code === 'k') {
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.26, metalness: 0.88 }));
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
    // Dark Wizard Boss ('W')
    const robeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: 0.68, metalness: 0.18 }));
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

    const hoodGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.14, 12, 10));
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

  const [wx, wz] = gridToWorld(row, col, tileSize);
  group.position.set(wx, 0, wz);
  group.userData = { tileCode: code, row, col, label: TILE_META[code].nameZh };
  return group;
}

function buildItemGroup(
  code: '1' | '2' | '3' | 'p' | 'P' | 'a' | 'd' | 'S' | 'H',
  row: number,
  col: number,
  tileSize: number,
  matDarkPlinth: THREE.Material,
  trackGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  trackMat: (m: THREE.Material) => THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.name = `${TILE_META[code].godotNodePrefix}_r${String(row).padStart(2, '0')}_c${String(col).padStart(2, '0')}`;

  const ringColor =
    code === '1'
      ? 0xfacc15
      : code === '2' || code === 'P' || code === 'd'
      ? 0x3b82f6
      : code === '3' || code === 'p' || code === 'a'
      ? 0xef4444
      : 0xcbd5e1;

  const plinth = createPlaceholderPlinth(tileSize, ringColor, matDarkPlinth, trackGeo, trackMat);
  group.add(...plinth);

  const yBase = tileSize * 0.085;

  if (code === '1' || code === '2' || code === '3') {
    const keyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: ringColor,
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
  } else if (code === 'p' || code === 'P') {
    const liquidColor = code === 'p' ? 0xf43f5e : 0x38bdf8;
    const flaskMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: liquidColor,
        emissive: liquidColor,
        emissiveIntensity: 0.25,
        roughness: 0.16,
        metalness: 0.1,
      })
    );
    const corkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85, metalness: 0.0 }));

    const bulbGeo = trackGeo(new THREE.SphereGeometry(tileSize * 0.16, 14, 12));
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
  } else if (code === 'a' || code === 'd') {
    const gemColor = code === 'a' ? 0xef4444 : 0x3b82f6;
    const gemMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: gemColor,
        emissive: gemColor,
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
  } else if (code === 'S') {
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.92 }));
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
    // Shield ('H')
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.88 }));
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

  const [wx, wz] = gridToWorld(row, col, tileSize);
  group.position.set(wx, 0, wz);
  group.userData = { tileCode: code, row, col, label: TILE_META[code].nameZh };
  return group;
}

export function buildMagicTowerScene(
  grid: TileCode[][],
  tileSize: number,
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

  const root = new THREE.Group();
  root.name = 'MagicTower_30x30';

  const floorGroup = new THREE.Group();
  floorGroup.name = 'Environment_Floor';
  const wallsGroup = new THREE.Group();
  wallsGroup.name = 'Architecture_Walls';
  const doorsGroup = new THREE.Group();
  doorsGroup.name = 'Interactables_Doors';
  const stairsGroup = new THREE.Group();
  stairsGroup.name = 'Interactables_Stairs';
  const monstersGroup = new THREE.Group();
  monstersGroup.name = 'Actors_Monsters';
  const itemsGroup = new THREE.Group();
  itemsGroup.name = 'Pickups_Items';

  const totalSpan = GRID_SIZE * tileSize;
  const wallHeight = tileSize * 1.12;

  // 1. Floor Base Mesh (UV scaled directly so Godot 4 tiles 30x30 cleanly without KHR_texture_transform)
  const floorGeo = trackGeo(new THREE.BoxGeometry(totalSpan, 0.2, totalSpan));
  // Scale UVs on top & bottom faces
  const floorUv = floorGeo.attributes.uv;
  for (let i = 0; i < floorUv.count; i++) {
    floorUv.setXY(i, floorUv.getX(i) * GRID_SIZE, floorUv.getY(i) * GRID_SIZE);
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
  floorMesh.name = 'Floor_Grid_30x30';
  floorMesh.position.set(0, -0.1, 0);
  floorMesh.receiveShadow = true;
  floorGroup.add(floorMesh);

  // Shared architectural trim & plinth materials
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

  // 2. Merged Walls Structure (Bodies + Top Caps for clean Godot 4 static collision & draw calls)
  const wallBodyGeos: THREE.BufferGeometry[] = [];
  const wallCapGeos: THREE.BufferGeometry[] = [];
  const baseWallGeo = new THREE.BoxGeometry(tileSize, wallHeight * 0.88, tileSize);
  const baseCapGeo = new THREE.BoxGeometry(tileSize * 1.02, wallHeight * 0.12, tileSize * 1.02);
  scalePlaneUvs(baseCapGeo, 1, 1);

  const interactables: THREE.Object3D[] = [];

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const code = grid[r][c];
      const [wx, wz] = gridToWorld(r, c, tileSize);

      if (code === '#') {
        const body = baseWallGeo.clone();
        body.translate(wx, (wallHeight * 0.88) / 2, wz);
        wallBodyGeos.push(body);

        const cap = baseCapGeo.clone();
        cap.translate(wx, wallHeight * 0.88 + (wallHeight * 0.12) / 2, wz);
        wallCapGeos.push(cap);
      } else if (code === 'Y' || code === 'B' || code === 'R' || code === 'G') {
        const door = buildDoorGroup(code, r, c, grid, tileSize, wallHeight, textures, matStoneTrim, trackGeo, trackMat);
        doorsGroup.add(door);
        interactables.push(door);
      } else if (code === 'v' || code === '^') {
        const stair = buildStairGroup(code, r, c, tileSize, textures, matStoneTrim, trackGeo, trackMat);
        stairsGroup.add(stair);
        interactables.push(stair);
      } else if (code === 'g' || code === 'r' || code === 's' || code === 'b' || code === 'k' || code === 'W') {
        const monster = buildMonsterGroup(code, r, c, tileSize, matDarkPlinth, trackGeo, trackMat);
        monstersGroup.add(monster);
        interactables.push(monster);
      } else if (
        code === '1' ||
        code === '2' ||
        code === '3' ||
        code === 'p' ||
        code === 'P' ||
        code === 'a' ||
        code === 'd' ||
        code === 'S' ||
        code === 'H'
      ) {
        const item = buildItemGroup(code, r, c, tileSize, matDarkPlinth, trackGeo, trackMat);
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

  root.add(floorGroup, wallsGroup, doorsGroup, stairsGroup, monstersGroup, itemsGroup);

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

export async function exportSceneToGLB(root: THREE.Group, filename = 'magic_tower_30x30_godot4.glb'): Promise<void> {
  const exporter = new GLTFExporter();
  const prevVisibility: boolean[] = [];

  // Export all children cleanly
  root.children.forEach((child, idx) => {
    prevVisibility[idx] = child.visible;
  });

  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const json = JSON.stringify(result);
          resolve(new TextEncoder().encode(json).buffer);
        }
      },
      (error) => reject(error),
      {
        binary: true,
        onlyVisible: true,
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
}

export function buildGodot4ManifestJson(grid: TileCode[][], tileSize: number): string {
  const entities: Array<{
    name: string;
    code: TileCode;
    category: string;
    gridRow: number;
    gridCol: number;
    godotPosition: [number, number, number];
  }> = [];

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const code = grid[r][c];
      if (code === '#' || code === '.') continue;
      const meta = TILE_META[code];
      const [wx, wz] = gridToWorld(r, c, tileSize);
      entities.push({
        name: `${meta.godotNodePrefix}_r${String(r).padStart(2, '0')}_c${String(c).padStart(2, '0')}`,
        code,
        category: meta.category,
        gridRow: r,
        gridCol: c,
        godotPosition: [Number(wx.toFixed(3)), 0, Number(wz.toFixed(3))],
      });
    }
  }

  return JSON.stringify(
    {
      format: 'magic_tower_godot4_manifest_v1',
      gridSize: GRID_SIZE,
      tileSizeMeters: tileSize,
      coordinateSystem: 'Godot4_Y_Up_RightHanded_Metric',
      asciiGrid: grid.map((row) => row.join('')),
      entities,
    },
    null,
    2
  );
}
