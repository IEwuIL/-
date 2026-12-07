import React from 'react';
import {
  ChestTier,
  isRainbowTint,
  ModelId,
  ObjectType,
  SpringKind,
} from '../schema/magicTowerSchema';

interface MagicTowerPixelSpriteProps {
  modelId: ModelId;
  objectType: ObjectType;
  tintColor: string;
  isBoss?: boolean;
  chestTier?: ChestTier;
  springKind?: SpringKind;
  zoneTag?: string;
  sizePx?: number;
  className?: string;
}

const RAINBOW_PALETTE = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#c084fc'];

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function adjustHex(hex: string, factor: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  if (factor >= 0) {
    return rgbToHex(
      rgb[0] + (255 - rgb[0]) * factor,
      rgb[1] + (255 - rgb[1]) * factor,
      rgb[2] + (255 - rgb[2]) * factor
    );
  }
  const keep = 1 + factor;
  return rgbToHex(rgb[0] * keep, rgb[1] * keep, rgb[2] * keep);
}

// 16x16 Magic Tower inspired pixel matrices ('.' = transparent)
// 'K' = soft outer outline, 'E' = deep inner shadow/eyes
const MATRIX_WALL_STONE: string[] = [
  '3333333033333330',
  '2222222022222220',
  '1112211011122110',
  '0000000000000000',
  '3330333333303333',
  '2220222222202222',
  '1110112211101122',
  '0000000000000000',
  '3333333033333330',
  '2222222022222220',
  '1122111011221110',
  '0000000000000000',
  '3330333333303333',
  '2220222222202222',
  '1110112211101122',
  '0000000000000000',
];

const MATRIX_FLOOR_SLATE: string[] = [
  '................',
  '.a.....b......a.',
  '................',
  '....b.......a...',
  '................',
  '.b......a.......',
  '............b...',
  '..a.............',
  '.......b........',
  '...........a....',
  '.a..............',
  '.....b......b...',
  '................',
  '..b......a......',
  '.............a..',
  '................',
];

const MATRIX_FLOOR_ROOM: string[] = [
  '................',
  '.bbbbbbbbbbbbbb.',
  '.b............b.',
  '.b.a........a.b.',
  '.b............b.',
  '.b......a.....b.',
  '.b............b.',
  '.b............b.',
  '.b............b.',
  '.b............b.',
  '.b.....a......b.',
  '.b............b.',
  '.b.a........a.b.',
  '.b............b.',
  '.bbbbbbbbbbbbbb.',
  '................',
];

const MATRIX_FLOOR_CORRIDOR: string[] = [
  '................',
  '..aaaaaaaaaaaa..',
  '................',
  '....bbbbbbbb....',
  '................',
  '..aaaaaaaaaaaa..',
  '................',
  '....bbbbbbbb....',
  '................',
  '..aaaaaaaaaaaa..',
  '................',
  '....bbbbbbbb....',
  '................',
  '..aaaaaaaaaaaa..',
  '................',
  '................',
];

const MATRIX_TERRAIN_SPECIAL: string[] = [
  '................',
  '..K..........K..',
  '...KP......PK...',
  '....KP....PK....',
  '.....KPKKPK.....',
  '....KPLLLLPK....',
  '...KPLWWWWLPK...',
  '..KP.KLWWLK.PK..',
  '.....KPLLPK.....',
  '....KPK..KPK....',
  '...KP......PK...',
  '..KP..KPK...PK..',
  '.K...KPLPK...K..',
  '......KPK.......',
  '................',
  '................',
];

// Full-bleed 16x16 carved double-leaf Magic Tower door
const MATRIX_DOOR_SOLID: string[] = [
  'KLLLLLLLLLLLLLLK',
  'LMMMMMMDEMMMMMMD',
  'LMLLLLMDEMLLLLMD',
  'LMLDDDMDEmLDDDMD'.replace('m', 'M'),
  'LMLDLMmDEmLDLMmD'.replace(/m/g, 'M'),
  'LMLDLMmDEmLDLMmD'.replace(/m/g, 'M'),
  'LMLLLLMDEMLLLLMD',
  'LMMMMMMDEMMMMMMD',
  'LMMMMWGDEGWMMMMD',
  'LMMMMWGDEGWMMMMD',
  'LMLLLLMDEMLLLLMD',
  'LMLDDDMDEMLDDDMD',
  'LMLDLMMDEMLDLMMD',
  'LMLLLLMDEMLLLLMD',
  'LMMMMMMDEMMMMMMD',
  'KDDDDDDDDDDDDDDK',
];

// Full-bleed 16x16 iron prison gate (bars + transparent floor peek-through)
const MATRIX_DOOR_IRON: string[] = [
  'KCCCCCCCCCCCCCCK',
  'CLLLLLLDDLLLLLLC',
  'CKC.KC.CC.CK.CKC',
  'CKC.KC.CC.CK.CKC',
  'CKS.KS.SS.SK.SKC',
  'CCCCCCCCCCCCCCCC',
  'CKC.KCGGGGCK.CKC',
  'CKC.KCGEEGCK.CKC',
  'CKC.KCGGGGCK.CKC',
  'CCCCCCCCCCCCCCCC',
  'CKC.KC.CC.CK.CKC',
  'CKC.KC.CC.CK.CKC',
  'CKC.KC.CC.CK.CKC',
  'CKS.KS.SS.SK.SKC',
  'CDDDDDDDDDDDDDDC',
  'KSSSSSSSSSSSSSSK',
];

// Perspective stairs climbing UP into sunlit golden archway
const MATRIX_STAIRS_UP: string[] = [
  'KCCCCCCCCCCCCCCK',
  'CSSEWWWWWWWWESSC',
  'CSSEWGWWWWGWESSC',
  'CSKLLLLLLLLLLKSC',
  'CSKDDDDDDDDDDKSC',
  'CKLLLLLLLLLLLLKC',
  'CKMMMMMMMMMMMMKC',
  'CKDDDDDDDDDDDDKC',
  'KLLLLLLLLLLLLLLK',
  'KMMMMMMMMMMMMMMK',
  'KDDDDDDDDDDDDDDK',
  'KLLLLLLLLLLLLLLK',
  'KMMMMMMMMMMMMMMK',
  'KDDDDDDDDDDDDDDK',
  'KLLLLLLLLLLLLLLK',
  'KKKKKKKKKKKKKKKK',
];

// Perspective stairs descending DOWN into dark dungeon abyss
const MATRIX_STAIRS_DOWN: string[] = [
  'KCCCCCCCCCCCCCCK',
  'CLLLLLLLLLLLLLLC',
  'CKMMMMMMMMMMMMKC',
  'CKDDDDDDDDDDDDKC',
  'CSKLLLLLLLLLLKSC',
  'CSKMMMMMMMMMMKSC',
  'CSKDDDDDDDDDDKSC',
  'CSSKLLLLLLLLKSSC',
  'CSSKMMMMMMMMKSSC',
  'CSSKDDDDDDDDKSSC',
  'CSSSKLLLLLLKSSSC',
  'CSSSKDDDDDDKSSSC',
  'CSSSSEEEEEEESSSC',
  'CSSSSEEEEEESSSSC',
  'CDDDDEEEEEEDDDDC',
  'KKKKKKKKKKKKKKKK',
];

// Enlarged plump glossy Magic Tower slime
const MATRIX_SLIME: string[] = [
  '................',
  '.....KKKKKK.....',
  '...KKLLLLLLKK...',
  '..KLLWWWWLLLLK..',
  '.KLLWWLLLLLLMMK.',
  '.KLWLLLLLMMMMMK.',
  'KLMMLMMKMMKMMMMK',
  'KMMMMMMWMMWMMMMK',
  'KMMMMMMKMMKMMMMK',
  'KMMMMMMMMMMMMMMK',
  'KMMMDDDDDDDDMMMK',
  '.KMDDDDDDDDDDMK.',
  '.KDDDDDDDDDDDDK.',
  '..KKDDDDDDDDKK..',
  '....KKKKKKKK....',
  '................',
];

// Full-height crisp skeleton warrior
const MATRIX_SKELETON: string[] = [
  '....KKKKKKKK....',
  '...KWWWWWWWWK...',
  '..KWWWWWWWWWWK..',
  '..KWWEEWWEEWWK..',
  '..KWWEKWWKEWWK..',
  '...KWWWWWWWWK...',
  '....KWWEEWWK....',
  '..KKKCCCCCCKKK..',
  '.KC.KWWWWWWK.CK.',
  'KW..KCKEEKCK..WK',
  'K...KWWWWWWK...K',
  '....KCKCCKCK....',
  '....KWK..KWK....',
  '...KWK....KWK...',
  '...KKK....KKK...',
  '................',
];

// Wide-winged bat
const MATRIX_BAT: string[] = [
  '................',
  '.KK..........KK.',
  'KMLK........KLMK',
  'KLMLKK....KKLMLK',
  'KMMMLKMMMMKLMMMK',
  'KLLMMKREEKRMMLLK',
  'KMMMMKMMMMKMMMMK',
  'KMMM.KWWWWK.MMMK',
  'KMM..KMDDMK..MMK',
  '.K...KDDDDK...K.',
  '.....KDDDDK.....',
  '......K..K......',
  '................',
  '................',
  '................',
  '................',
];

// Armored guard / knight
const MATRIX_GUARD: string[] = [
  '..K...KKKKKK....',
  '.KCK.KGGGGGGK...',
  '.KCKKCCCCCCCCK..',
  '..KKKCKEEEECKK..',
  '..K.KCRKKRRCK...',
  '..K..KKKKKKKK...',
  '..K.KMMMMMMMMK..',
  '.KKCKMMGGGGMMKK.',
  '.KCCKMMMMMMMMKCK',
  '.KCCKMMDDDDMMKCK',
  '..K.KDDDDDDDDK.K',
  '....KCCCCCCCCK..',
  '....KCKK..KKCK..',
  '....KSK....KSK..',
  '...KKK......KKK.',
  '................',
];

// Hooded cloaked Magic Tower Wizard (inspired by classic reference silhouette)
const MATRIX_WIZARD_BOSS: string[] = [
  '......KKKK......',
  '....KKLLLLKK....',
  '...KLLMMMMMLK...',
  '...KLMEEEEMMK...',
  '..KKMEREEERMKK..',
  '..KLMEEEEEEMMK..',
  '..KLLMMMMMMMMLK.',
  '.KLLMMGGGGGGMMLK',
  'KLLMMLMMMMMMLMMK',
  'KLMMKMMMMMMMMKMK',
  'KDDK.KMMMMMMK.KK',
  '.KK..KMLMMLMK...',
  '....KMLLMMLLMK..',
  '....KMDDMMDDMK..',
  '...KKDDDDDDDDKK.',
  '...KKKKKKKKKKKK.',
];

// Large tilted gleaming Magic Tower key
const MATRIX_KEY: string[] = [
  '................',
  '.........KKKKK..',
  '........KLLLLLK.',
  '.......KLLKKLLLK',
  '.......KLK..KLLK',
  '.......KLLKKLLMK',
  '........KMMMMMK.',
  '.......KMMKKKK..',
  '......KMMK......',
  '.....KMMK.......',
  '....KMMKKKK.....',
  '...KMMKMMMK.....',
  '..KMMKKMMMK.....',
  '..KDK..KKK......',
  '..KK............',
  '................',
];

// Large treasure chest
const MATRIX_CHEST: string[] = [
  '................',
  '..KKKKKKKKKKKK..',
  '.KLLLLLLLLLLLLK.',
  'KLLGGGGGGGGGGLLK',
  'KLMKMMMMMMMMKMML',
  'KKKKKKGGGGKKKKKK',
  'KDDDDKGEEGKDDDDK',
  'KMMMMKGGGGKMMMMK',
  'KMMMMKMMMMKMMMMK',
  'KDDDDDDDDDDDDDDK',
  'KDDDDDDDDDDDDDDK',
  '.KDDDDDDDDDDDDK.',
  '..KKKKKKKKKKKK..',
  '................',
  '................',
  '................',
];

const MATRIX_SPRING: string[] = [
  '.......KK.......',
  '......KWWK......',
  '.....KWLLWK.....',
  '..KK..KLLK..KK..',
  '.KWWKKLLLLKKWWK.',
  '..KKKLLWWLLKKK..',
  '.KKKKKKKKKKKKKK.',
  'KCCCLLLLLLLLCCCK',
  'KCSSMMMMMMMMMSSK',
  'KCSSDDDDDDDDDSSK',
  '.KCCCCCCCCCCCCK.',
  '.KSSSSSSSSSSSSK.',
  '..KKKKKKKKKKKK..',
  '................',
  '................',
  '................',
];

const MATRIX_ALTAR: string[] = [
  '....K......K....',
  '...KLK....KLK...',
  '...KMK....KMK...',
  '..KKLLKKKKLLKK..',
  '..KLLWWWWWWLLK..',
  '...KMMMMMMMMK...',
  '.KKKKKKKKKKKKKK.',
  'KCCCGGGGGGGGCCCK',
  '.KKKSSSSSSSSKKK.',
  '...KCCCCCCCCK...',
  '...KSSSSSSSSK...',
  '..KCCCCCCCCCCK..',
  '.KSSSSSSSSSSSSK.',
  'KKKKKKKKKKKKKKKK',
  '................',
  '................',
];

// Large rounded alchemist potion flask
const MATRIX_POTION: string[] = [
  '.....KKKKKK.....',
  '.....KNNNNK.....',
  '.....KTTTTK.....',
  '....KCCCCCCK....',
  '.....KWWWWK.....',
  '....KLLLLLLK....',
  '..KKLLWWWWLLKK..',
  '.KLLWWWLLLLMMMK.',
  '.KLLWWLLLLMMMMK.',
  '.KMMMMMMMMMMMMK.',
  '.KMMMMDDDDMMMMK.',
  '.KDDDDDDDDDDDDK.',
  '..KDDDDDDDDDDK..',
  '...KKKKKKKKKK...',
  '................',
  '................',
];

// Large faceted gem crystal
const MATRIX_GEM: string[] = [
  '......KKKK......',
  '....KKLLLLKK....',
  '...KLLWWWWLLK...',
  '..KLLWWLLLLMMK..',
  '.KLLWWLLLLMMMMK.',
  '.KLLWLLLLMMMMMK.',
  '.KMMMMMMMMMMMMK.',
  '.KMMMDDDDDDMMMK.',
  '..KMDDDDDDDDMK..',
  '..KDDDDDDDDDDK..',
  '...KDDDDDDDDK...',
  '....KDDDDDDK....',
  '.....KDDDDK.....',
  '......KDDK......',
  '.......KK.......',
  '................',
];

const MATRIX_SWORD: string[] = [
  '............KKKK',
  '...........KWWWK',
  '..........KWWWCK',
  '.........KWWWCK.',
  '........KWWWCK..',
  '.......KWWWCK...',
  '......KWWWCK....',
  '.KK..KWWWCK.....',
  '.KGGKWWWCK......',
  '..KGGGGCK.......',
  '..KNNKGGK.......',
  '.KNNK..KK.......',
  'KGGK............',
  '.KK.............',
  '................',
  '................',
];

const MATRIX_SHIELD: string[] = [
  '.KKKKKKKKKKKKKK.',
  'KCCCCCCCCCCCCCCK',
  'KCLLLLGGGGLLLLCK',
  'KCLMMMGGGGMMMLCK',
  'KCLMMMGGGGMMMLCK',
  'KCMMMMGGGGMMMMCK',
  'KCMMMMGGGGMMMMCK',
  '.KCMMMGGGGMMMCK.',
  '.KCDDDDDDDDDDCK.',
  '..KCDDDDDDDDCK..',
  '...KCDDDDDDCK...',
  '....KCDDDDCK....',
  '.....KCDDCK.....',
  '......KCCK......',
  '.......KK.......',
  '................',
];

const MATRIX_CORPSE: string[] = [
  '....KKKKKKKK....',
  '...KWWWWWWWWK...',
  '..KWWEEWWEEWWK..',
  '...KWWWWWWWWK...',
  '....KKKKKKKK....',
  '.KKKTTTTTTTTKKK.',
  'KTTTNNNNNNNNTTTK',
  'KTNNNWWEEWWNNNTK',
  'KNNNNNNNNNNNNNNK',
  '.KKKKKKKKKKKKKK.',
  '..KWK......KWK..',
  '..KKK......KKK..',
  '................',
  '................',
  '................',
  '................',
];

const MATRIX_POUCH: string[] = [
  '....KKKKKKKK....',
  '...KTTTTTTTTK...',
  '....KKGGGGKK....',
  '...KNNNNNNNNK...',
  '..KTTTTTTTTTTK..',
  '.KTTTWWTTTTTNNK.',
  '.KTTTTTTTTTTNNK.',
  '.KTTTTNNNNNNNNK.',
  '.KNNNNNNNNNNNNK.',
  '.KNNNDDDDDDNNNK.',
  '..KKKKKKKKKKKK..',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const BOSS_CROWN_OVERLAY: Array<[number, number, string]> = [
  [0, 5, '#facc15'],
  [0, 7, '#fef08a'],
  [0, 8, '#fef08a'],
  [0, 10, '#facc15'],
  [1, 5, '#facc15'],
  [1, 6, '#facc15'],
  [1, 7, '#ef4444'],
  [1, 8, '#ef4444'],
  [1, 9, '#facc15'],
  [1, 10, '#facc15'],
];

function selectMatrix(
  modelId: ModelId,
  objectType: ObjectType,
  zoneTag?: string
): string[] {
  if (objectType === 'wall' || modelId === 'wall_stone') return MATRIX_WALL_STONE;
  if (objectType === 'floor') {
    if (modelId === 'terrain_special' || zoneTag === 'special_terrain') return MATRIX_TERRAIN_SPECIAL;
    if (modelId === 'floor_corridor' || zoneTag === 'corridor') return MATRIX_FLOOR_CORRIDOR;
    if (modelId === 'floor_room' || zoneTag === 'room') return MATRIX_FLOOR_ROOM;
    return MATRIX_FLOOR_SLATE;
  }
  if (modelId === 'door_iron') return MATRIX_DOOR_IRON;
  if (objectType === 'door' || modelId.startsWith('door_')) return MATRIX_DOOR_SOLID;
  if (modelId === 'stairs_up') return MATRIX_STAIRS_UP;
  if (modelId === 'stairs_down' || objectType === 'stairs') return MATRIX_STAIRS_DOWN;
  if (modelId === 'slime') return MATRIX_SLIME;
  if (modelId === 'skeleton') return MATRIX_SKELETON;
  if (modelId === 'bat') return MATRIX_BAT;
  if (modelId === 'guard') return MATRIX_GUARD;
  if (modelId === 'wizard_boss') return MATRIX_WIZARD_BOSS;
  if (modelId === 'key') return MATRIX_KEY;
  if (modelId === 'chest') return MATRIX_CHEST;
  if (modelId === 'spring_isis' || modelId === 'spring_nut') return MATRIX_SPRING;
  if (
    modelId === 'altar_curse' ||
    modelId === 'altar_blessing' ||
    modelId === 'altar_demon' ||
    modelId === 'altar_goddess'
  ) {
    return MATRIX_ALTAR;
  }
  if (modelId === 'potion_red' || modelId === 'potion_blue') return MATRIX_POTION;
  if (modelId === 'gem_atk' || modelId === 'gem_def') return MATRIX_GEM;
  if (modelId === 'sword') return MATRIX_SWORD;
  if (modelId === 'shield') return MATRIX_SHIELD;
  if (modelId === 'corpse') return MATRIX_CORPSE;
  if (modelId === 'pouch') return MATRIX_POUCH;
  return MATRIX_POUCH;
}

function buildSvgPathsFromMatrix(
  matrix: string[],
  modelId: ModelId,
  objectType: ObjectType,
  tintColor: string,
  options: { isBoss?: boolean; chestTier?: ChestTier; springKind?: SpringKind }
): Array<{ fill: string; d: string }> {
  const rainbow = isRainbowTint(tintColor);
  const safeTint =
    !rainbow && parseHexRgb(tintColor)
      ? tintColor
      : modelId === 'slime'
      ? '#22c55e'
      : modelId === 'skeleton'
      ? '#e2e8f0'
      : modelId === 'bat'
      ? '#a855f7'
      : modelId === 'guard'
      ? '#cbd5e1'
      : modelId === 'wizard_boss'
      ? '#c084fc'
      : modelId === 'stairs_up'
      ? '#f59e0b'
      : modelId === 'stairs_down'
      ? '#38bdf8'
      : modelId === 'spring_nut'
      ? '#818cf8'
      : modelId === 'spring_isis'
      ? '#22d3ee'
      : '#f59e0b';

  const mainHex = safeTint;
  const lightHex = adjustHex(safeTint, 0.44);
  const darkHex = adjustHex(safeTint, -0.38);

  // Classic warm dungeon masonry for stone walls (clear visual separation from cool stone floor)
  const wallBrick0 = '#2b1b12';
  const wallBrick1 = '#64402b';
  const wallBrick2 = '#7b5138';
  const wallBrick3 = '#946548';

  const floorSubtleA =
    modelId === 'floor_corridor'
      ? 'rgba(56, 189, 248, 0.16)'
      : modelId === 'floor_room'
      ? 'rgba(226, 232, 240, 0.10)'
      : 'rgba(203, 213, 225, 0.13)';
  const floorSubtleB =
    modelId === 'floor_corridor'
      ? 'rgba(56, 189, 248, 0.28)'
      : modelId === 'floor_room'
      ? 'rgba(148, 163, 184, 0.20)'
      : 'rgba(15, 23, 42, 0.30)';

  const colorPathMap = new Map<string, string[]>();
  const pushSpan = (fill: string, x: number, y: number, w: number) => {
    let list = colorPathMap.get(fill);
    if (!list) {
      list = [];
      colorPathMap.set(fill, list);
    }
    list.push(`M${x},${y}h${w}v1h-${w}z`);
  };

  const resolveCharColor = (ch: string, row: number, col: number): string | null => {
    if (ch === '.') return null;
    if (objectType === 'wall' || modelId === 'wall_stone') {
      if (ch === '0') return wallBrick0;
      if (ch === '1') return wallBrick1;
      if (ch === '2') return wallBrick2;
      if (ch === '3') return wallBrick3;
    }
    if (objectType === 'floor' && modelId !== 'terrain_special') {
      if (ch === 'a') return floorSubtleA;
      if (ch === 'b') return floorSubtleB;
    }
    if (rainbow && (ch === 'M' || ch === 'L' || ch === 'D')) {
      const band = RAINBOW_PALETTE[(Math.floor((col + row * 0.5) / 2)) % RAINBOW_PALETTE.length];
      if (ch === 'L') return adjustHex(band, 0.35);
      if (ch === 'D') return adjustHex(band, -0.35);
      return band;
    }
    switch (ch) {
      case 'K':
        // Soft subtle dark outer contour around sprites (no heavy black block)
        return 'rgba(15, 23, 42, 0.78)';
      case 'E':
        return '#0f172a';
      case 'M':
        return mainHex;
      case 'L':
        return lightHex;
      case 'D':
        return darkHex;
      case 'W':
        return '#f8fafc';
      case 'G':
        return options.chestTier === 'silver' ? '#e2e8f0' : '#facc15';
      case 'C':
        return '#cbd5e1';
      case 'S':
        return '#64748b';
      case 'R':
        return '#ef4444';
      case 'B':
        return modelId === 'stairs_up' ? '#78350f' : '#0284c7';
      case 'N':
        return '#78350f';
      case 'T':
        return '#b45309';
      case 'P':
        return '#9333ea';
      default:
        return mainHex;
    }
  };

  for (let y = 0; y < 16; y++) {
    const line = matrix[y] ?? '';
    let x = 0;
    while (x < 16) {
      const ch = line[x] ?? '.';
      const fill = resolveCharColor(ch, y, x);
      if (!fill) {
        x++;
        continue;
      }
      let end = x + 1;
      while (end < 16 && resolveCharColor(line[end] ?? '.', y, end) === fill) {
        end++;
      }
      pushSpan(fill, x, y, end - x);
      x = end;
    }
  }

  // Boss crown / Boss crimson chest badge
  if (
    (objectType === 'monster' && options.isBoss && modelId !== 'wizard_boss') ||
    (modelId === 'chest' && options.chestTier === 'boss_red')
  ) {
    for (const [ry, rx, fill] of BOSS_CROWN_OVERLAY) {
      pushSpan(fill, rx, ry, 1);
    }
  }

  return Array.from(colorPathMap.entries()).map(([fill, parts]) => ({
    fill,
    d: parts.join(''),
  }));
}

export const MagicTowerPixelSprite: React.FC<MagicTowerPixelSpriteProps> = React.memo(
  ({
    modelId,
    objectType,
    tintColor,
    isBoss,
    chestTier,
    springKind,
    zoneTag,
    sizePx,
    className = '',
  }) => {
    const matrix = selectMatrix(modelId, objectType, zoneTag);
    const paths = buildSvgPathsFromMatrix(matrix, modelId, objectType, tintColor, {
      isBoss,
      chestTier,
      springKind,
    });

    const isFullTile =
      objectType === 'wall' ||
      objectType === 'floor' ||
      objectType === 'door' ||
      objectType === 'stairs';

    const pxStyle = sizePx
      ? {
          width: isFullTile ? '100%' : `${Math.max(11, Math.round(sizePx * 0.94))}px`,
          height: isFullTile ? '100%' : `${Math.max(11, Math.round(sizePx * 0.94))}px`,
        }
      : {
          width: '100%',
          height: '100%',
        };

    return (
      <svg
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        aria-hidden="true"
        style={pxStyle}
        className={`block pointer-events-none select-none ${className}`}
      >
        {paths.map((p, idx) => (
          <path key={idx} fill={p.fill} d={p.d} />
        ))}
      </svg>
    );
  }
);

MagicTowerPixelSprite.displayName = 'MagicTowerPixelSprite';
