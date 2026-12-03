import * as THREE from 'three';

export interface DungeonTextureSet {
  wallSideMap: THREE.CanvasTexture;
  wallSideBump: THREE.CanvasTexture;
  wallTopMap: THREE.CanvasTexture;
  floorTileMap: THREE.CanvasTexture;
  floorTileBump: THREE.CanvasTexture;
  stairMap: THREE.CanvasTexture;
  rainbowMap: THREE.CanvasTexture;
  doorMaps: Record<'Y' | 'B' | 'R' | 'G' | 'GOLD', THREE.CanvasTexture>;
  dispose: () => void;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createWallBrickTextures(maxAnisotropy: number) {
  const size = 256;
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);
  const rand = seededRand(4207);

  // Mortar background
  aCtx.fillStyle = '#121720';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, size, size);

  const rows = 4;
  const rowH = size / rows;
  const mortar = 5;

  for (let r = 0; r < rows; r++) {
    const cols = r % 2 === 0 ? 2 : 3;
    const offset = r % 2 === 0 ? 0 : size / 6;
    for (let c = -1; c <= cols; c++) {
      const w = size / (r % 2 === 0 ? 2 : 2);
      const x = c * w + offset;
      const y = r * rowH;

      const shade = 44 + Math.floor(rand() * 20);
      const blueTint = shade + 12 + Math.floor(rand() * 8);
      aCtx.fillStyle = `rgb(${shade}, ${shade + 5}, ${blueTint})`;
      aCtx.fillRect(x + mortar, y + mortar, w - mortar * 2, rowH - mortar * 2);

      // Subtle inner highlight & bevel
      aCtx.fillStyle = `rgba(180, 200, 230, 0.08)`;
      aCtx.fillRect(x + mortar, y + mortar, w - mortar * 2, 4);
      aCtx.fillStyle = `rgba(0, 0, 0, 0.25)`;
      aCtx.fillRect(x + mortar, y + rowH - mortar - 4, w - mortar * 2, 4);

      const bumpVal = 170 + Math.floor(rand() * 55);
      bCtx.fillStyle = `rgb(${bumpVal}, ${bumpVal}, ${bumpVal})`;
      bCtx.fillRect(x + mortar, y + mortar, w - mortar * 2, rowH - mortar * 2);

      // Speckle grain
      for (let i = 0; i < 28; i++) {
        const sx = x + mortar + rand() * (w - mortar * 2);
        const sy = y + mortar + rand() * (rowH - mortar * 2);
        const dark = rand() > 0.5;
        aCtx.fillStyle = dark ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.06)';
        aCtx.fillRect(sx, sy, 3, 2);
        bCtx.fillStyle = dark ? 'rgba(60,60,60,0.4)' : 'rgba(240,240,240,0.3)';
        bCtx.fillRect(sx, sy, 3, 2);
      }
    }
  }

  // Wall top stone cap texture (distinct grid block face for overhead view)
  const [topCanvas, tCtx] = createCanvas(size);
  tCtx.fillStyle = '#141a24';
  tCtx.fillRect(0, 0, size, size);
  tCtx.fillStyle = '#242e3f';
  tCtx.fillRect(10, 10, size - 20, size - 20);
  tCtx.strokeStyle = '#3b4a62';
  tCtx.lineWidth = 6;
  tCtx.strokeRect(16, 16, size - 32, size - 32);
  tCtx.fillStyle = '#1b2331';
  tCtx.fillRect(32, 32, size - 64, size - 64);

  for (let i = 0; i < 120; i++) {
    tCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.16)';
    tCtx.fillRect(16 + rand() * (size - 32), 16 + rand() * (size - 32), 4, 4);
  }

  return {
    wallSideMap: finalizeColorTexture(albedoCanvas, maxAnisotropy),
    wallSideBump: finalizeDataTexture(bumpCanvas, maxAnisotropy),
    wallTopMap: finalizeColorTexture(topCanvas, maxAnisotropy),
  };
}

function createFloorTileTextures(maxAnisotropy: number) {
  const size = 256;
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);
  const rand = seededRand(9103);

  // Dark grout border around each 1x1 cell
  aCtx.fillStyle = '#17202c';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, size, size);

  // Inner slate stone slab
  const pad = 8;
  const grad = aCtx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#3a4a5e');
  grad.addColorStop(1, '#2b3748');
  aCtx.fillStyle = grad;
  aCtx.fillRect(pad, pad, size - pad * 2, size - pad * 2);

  // Inner bevel highlight (top/left) and shadow (bottom/right)
  aCtx.fillStyle = 'rgba(203, 213, 225, 0.14)';
  aCtx.fillRect(pad, pad, size - pad * 2, 5);
  aCtx.fillRect(pad, pad, 5, size - pad * 2);

  aCtx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  aCtx.fillRect(pad, size - pad - 5, size - pad * 2, 5);
  aCtx.fillRect(size - pad - 5, pad, 5, size - pad * 2);

  // Subtle inner sub-tile cross seam (gives classic 2x2 sub-stone dungeon feel)
  aCtx.strokeStyle = 'rgba(15, 23, 42, 0.32)';
  aCtx.lineWidth = 2;
  aCtx.beginPath();
  aCtx.moveTo(size / 2, pad + 4);
  aCtx.lineTo(size / 2, size - pad - 4);
  aCtx.moveTo(pad + 4, size / 2);
  aCtx.lineTo(size - pad - 4, size / 2);
  aCtx.stroke();

  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(pad, pad, size - pad * 2, size - pad * 2);
  bCtx.strokeStyle = '#707070';
  bCtx.lineWidth = 3;
  bCtx.beginPath();
  bCtx.moveTo(size / 2, pad + 4);
  bCtx.lineTo(size / 2, size - pad - 4);
  bCtx.moveTo(pad + 4, size / 2);
  bCtx.lineTo(size - pad - 4, size / 2);
  bCtx.stroke();

  for (let i = 0; i < 160; i++) {
    const x = pad + rand() * (size - pad * 2);
    const y = pad + rand() * (size - pad * 2);
    aCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    aCtx.fillRect(x, y, 3, 3);
    bCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(80,80,80,0.25)';
    bCtx.fillRect(x, y, 3, 3);
  }

  return {
    floorTileMap: finalizeColorTexture(albedoCanvas, maxAnisotropy),
    floorTileBump: finalizeDataTexture(bumpCanvas, maxAnisotropy),
  };
}

function createDoorTexture(
  kind: 'Y' | 'B' | 'R' | 'G' | 'GOLD',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  const palette = {
    Y: { base: '#b45309', panel: '#eab308', trim: '#fef08a', dark: '#713f12' },
    B: { base: '#1d4ed8', panel: '#3b82f6', trim: '#bfdbfe', dark: '#1e3a8a' },
    R: { base: '#b91c1c', panel: '#ef4444', trim: '#fecaca', dark: '#7f1d1d' },
    G: { base: '#334155', panel: '#64748b', trim: '#cbd5e1', dark: '#0f172a' },
    GOLD: { base: '#92400e', panel: '#f59e0b', trim: '#fde68a', dark: '#451a03' },
  }[kind];

  ctx.fillStyle = palette.dark;
  ctx.fillRect(0, 0, size, size);

  // Outer door frame
  ctx.strokeStyle = palette.trim;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  if (kind === 'G') {
    // Iron bars
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(22, 22, size - 44, size - 44);
    ctx.fillStyle = palette.panel;
    for (let x = 36; x <= size - 44; x += 36) {
      ctx.fillRect(x, 20, 12, size - 40);
      ctx.fillStyle = palette.trim;
      ctx.fillRect(x + 2, 20, 3, size - 40);
      ctx.fillStyle = palette.panel;
    }
    // Crossbar
    ctx.fillStyle = palette.panel;
    ctx.fillRect(20, size / 2 - 12, size - 40, 24);
  } else {
    // Solid armored door panels
    ctx.fillStyle = palette.base;
    ctx.fillRect(20, 20, size - 40, size - 40);

    ctx.fillStyle = palette.panel;
    ctx.fillRect(34, 34, size - 68, 76);
    ctx.fillRect(34, 146, size - 68, 76);

    // Center lock plate
    ctx.fillStyle = palette.dark;
    ctx.fillRect(size / 2 - 26, size / 2 - 26, 52, 52);
    ctx.strokeStyle = palette.trim;
    ctx.lineWidth = 4;
    ctx.strokeRect(size / 2 - 26, size / 2 - 26, 52, 52);

    // Keyhole
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2 - 6, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(size / 2 - 4, size / 2 - 4, 8, 18);
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function createStairTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, size, size);

  const steps = 6;
  const stepH = size / steps;
  for (let i = 0; i < steps; i++) {
    const shade = 52 + i * 16;
    ctx.fillStyle = `rgb(${shade}, ${shade + 10}, ${shade + 22})`;
    ctx.fillRect(10, i * stepH + 2, size - 20, stepH - 4);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(10, i * stepH + 2, size - 20, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(10, (i + 1) * stepH - 5, size - 20, 3);
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function createRainbowTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0.0, '#f43f5e');
  grad.addColorStop(0.18, '#f59e0b');
  grad.addColorStop(0.36, '#fde047');
  grad.addColorStop(0.54, '#22c55e');
  grad.addColorStop(0.72, '#38bdf8');
  grad.addColorStop(0.9, '#a855f7');
  grad.addColorStop(1.0, '#f43f5e');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const shimmer = ctx.createRadialGradient(size * 0.35, size * 0.35, 10, size * 0.5, size * 0.5, size * 0.7);
  shimmer.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  shimmer.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = shimmer;
  ctx.fillRect(0, 0, size, size);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createDungeonTextures(maxAnisotropy: number): DungeonTextureSet {
  const wall = createWallBrickTextures(maxAnisotropy);
  const floor = createFloorTileTextures(maxAnisotropy);
  const stairMap = createStairTexture(maxAnisotropy);
  const rainbowMap = createRainbowTexture(maxAnisotropy);
  const doorMaps = {
    Y: createDoorTexture('Y', maxAnisotropy),
    B: createDoorTexture('B', maxAnisotropy),
    R: createDoorTexture('R', maxAnisotropy),
    G: createDoorTexture('G', maxAnisotropy),
    GOLD: createDoorTexture('GOLD', maxAnisotropy),
  };

  return {
    ...wall,
    ...floor,
    stairMap,
    rainbowMap,
    doorMaps,
    dispose: () => {
      wall.wallSideMap.dispose();
      wall.wallSideBump.dispose();
      wall.wallTopMap.dispose();
      floor.floorTileMap.dispose();
      floor.floorTileBump.dispose();
      stairMap.dispose();
      rainbowMap.dispose();
      doorMaps.Y.dispose();
      doorMaps.B.dispose();
      doorMaps.R.dispose();
      doorMaps.G.dispose();
      doorMaps.GOLD.dispose();
    },
  };
}
