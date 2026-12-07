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

const GRID_DIM = 32;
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

function mirror32(left16: string[]): string[] {
  return left16.map((row) => {
    const half = row.padEnd(16, '.').slice(0, 16);
    return half + half.split('').reverse().join('');
  });
}

// ============================================================================
// High-detail 32x32 Magic Tower Pixel Art Matrices ('.' = transparent)
// Tokens:
//   K = crisp dark outer contour     E = deep shadow / eye cavity
//   H = bright specular highlight    L = light tone (+38%)
//   M = primary tint                 D = dark tone (-35%)
//   S = deep shadow (-58%)           W = pure white (#f8fafc)
//   A = bright steel/bone (#cbd5e1)  Z = mid slate steel (#64748b)
//   V = dark iron (#334155)          G = bright gold (#facc15)
//   Y = warm amber gold (#d97706)    R = crimson eye/ruby (#ef4444)
//   N = dark wood/leather (#78350f)  T = warm tan/bronze (#b45309)
//   C = cyan crystal/arcane (#38bdf8) P = mystic purple (#9333ea)
// ============================================================================

const MATRIX_WALL_STONE: string[] = [
  '33333333333333303333333333333330',
  '22223222222222202222232222222220',
  '22222222322222202222222222322220',
  '22122222222122202212222222222120',
  '11112111211111101111121112111110',
  '11111111111111101111111111111110',
  '01111111111111000111111111111100',
  '00000000000000000000000000000000',
  '33333330333333333333333033333333',
  '22232220222222322222222022223222',
  '22222220222122222223222022222222',
  '21222120222222221222222022122212',
  '11111110111211111111211011111111',
  '11111110111111111111111011111111',
  '01111100011111111111110001111110',
  '00000000000000000000000000000000',
  '33333333333333303333333333333330',
  '22322222223222202223222222223220',
  '22222222222222202222222322222220',
  '22221222212222102212222222122220',
  '11111121111111101111121111111110',
  '11111111111111101111111111111110',
  '01111111111111000111111111111100',
  '00000000000000000000000000000000',
  '33333330333333333333333033333333',
  '22222320222322222223222022322222',
  '22122220222222222222222022222122',
  '22222220222212222212222022222222',
  '11121110111111121111111011121111',
  '11111110111111111111111011111111',
  '01111100011111111111110001111110',
  '00000000000000000000000000000000',
];

const MATRIX_FLOOR_SLATE: string[] = [
  '................................',
  '..aa............bb..............',
  '......b.....................a...',
  '...........a....................',
  '......................b.........',
  '...b.............a..............',
  '................................',
  '.............b..........a.......',
  '.a..............................',
  '.......b............a...........',
  '................................',
  '................b...............',
  '....a.....................b.....',
  '................................',
  '..........a.....................',
  '.......................a........',
  '................................',
  '..b...........a.................',
  '.......................b........',
  '......a.........................',
  '..............b.................',
  '.........................a......',
  '...a............................',
  '..........b.....................',
  '....................a...........',
  '.............................b..',
  '.....b..........................',
  '.............a..................',
  '.......................b........',
  '..a.............................',
  '...........b.............a......',
  '................................',
];

const MATRIX_FLOOR_ROOM: string[] = mirror32([
  '................',
  '.bbbbbbbbbbbbbbb',
  '.baaaaaaaaaaaaaa',
  '.ba.............',
  '.ba..a..........',
  '.ba.............',
  '.ba.............',
  '.ba.......b.....',
  '.ba.............',
  '.ba.............',
  '.ba.............',
  '.ba.............',
  '.ba....a........',
  '.ba.............',
  '.ba.............',
  '.ba.............',
  '.ba.............',
  '.ba.............',
  '.ba....a........',
  '.ba.............',
  '.ba.............',
  '.ba.............',
  '.ba.............',
  '.ba.............',
  '.ba.......b.....',
  '.ba.............',
  '.ba.............',
  '.ba..a..........',
  '.ba.............',
  '.baaaaaaaaaaaaaa',
  '.bbbbbbbbbbbbbbb',
  '................',
]);

const MATRIX_FLOOR_CORRIDOR: string[] = mirror32([
  '................',
  '..aaaaaaaaaaaaaa',
  '................',
  '....bbbbbbbbbbbb',
  '................',
  '..aaaaaaaaaaaaaa',
  '................',
  '....bbbbbbbbbbbb',
  '................',
  '..aaaaaaaaaaaaaa',
  '................',
  '....bbbbbbbbbbbb',
  '................',
  '..aaaaaaaaaaaaaa',
  '................',
  '....bbbbbbbbbbbb',
  '................',
  '..aaaaaaaaaaaaaa',
  '................',
  '....bbbbbbbbbbbb',
  '................',
  '..aaaaaaaaaaaaaa',
  '................',
  '....bbbbbbbbbbbb',
  '................',
  '..aaaaaaaaaaaaaa',
  '................',
  '....bbbbbbbbbbbb',
  '................',
  '..aaaaaaaaaaaaaa',
  '................',
  '................',
]);

const MATRIX_TERRAIN_SPECIAL: string[] = mirror32([
  '................',
  '..K.............',
  '...KP...........',
  '....KP..........',
  '.....KPK........',
  '......KLPK......',
  '.......KLLPK....',
  '....K...KLWLPK..',
  '.....KP..KLLWWWK',
  '......KPKKPLWWWC',
  '.......KLLWWWWWC',
  '........KLWLLCCC',
  '.......KPLLPK...',
  '......KP.KPK....',
  '.....KP.........',
  '....KP....KK....',
  '...KP....KPPK...',
  '....KP...KLLK...',
  '.....KP...KK....',
  '......KP........',
  '.......KP.......',
  '......KPLK......',
  '.....KP.KPK.....',
  '....KP...KPK....',
  '...KP.....KPK...',
  '..K........KPK..',
  '............KPK.',
  '.............KP.',
  '..............K.',
  '................',
  '................',
  '................',
]);

// Full-bleed 32x32 ornate Magic Tower double doors with bevels, recessed panels, brass lockplates
const MATRIX_DOOR_SOLID: string[] = mirror32([
  'KKKKKKKKKKKKKKKK',
  'KHHHHHHHHHHHHHHE',
  'KHLLLLLLLLLLLLDE',
  'KHLMMMMMMMMMMMDE',
  'KHLMLLLLLLLLLMDE',
  'KHLMLDDDDDDLDMDE',
  'KHLMLDSSSSSLDMDE',
  'KHLMLDSMMMSLDMDE',
  'KHLMLDSMLMSLDMDE',
  'KHLMLDSMMMSLDMDE',
  'KHLMLDLLLLLDLMDE',
  'KHLMMMMMMMMMMMDE',
  'KHLMDDDDDDDDDMDE',
  'KHLMMMMMMGGGGYDE',
  'KHLMMMMMMGYEEYDE',
  'KHLMMMMMMGYEEYDE',
  'KHLMMMMMMGYGYYDE',
  'KHLMMMMMMGGGGYDE',
  'KHLMLLLLLLLLLMDE',
  'KHLMMMMMMMMMMMDE',
  'KHLMLDDDDDDLDMDE',
  'KHLMLDSSSSSLDMDE',
  'KHLMLDSMMMSLDMDE',
  'KHLMLDSMLMSLDMDE',
  'KHLMLDSMMMSLDMDE',
  'KHLMLDLLLLLDLMDE',
  'KHLMMMMMMMMMMMDE',
  'KHLMDDDDDDDDDMDE',
  'KHLMMMMMMMMMMMDE',
  'KDDDDDDDDDDDDDDE',
  'KSSSSSSSSSSSSSSE',
  'KKKKKKKKKKKKKKKK',
]);

// Full-bleed 32x32 iron prison portcullis (bars + transparent floor peek-through + heavy padlock)
const MATRIX_DOOR_IRON: string[] = mirror32([
  'KKKKKKKKKKKKKKKK',
  'KWWWWAAAAAAAAAAZ',
  'KAVVVVVVVVVVVVVZ',
  'KAK.KWAZ.KWAZ.KZ',
  'KAK.KAZV.KAZV.KZ',
  'KAK.KAZV.KAZV.KZ',
  'KAK.KAZV.KAZV.KZ',
  'KAK.KAZV.KAZV.KZ',
  'KWWWWWWWWWWWWWWZ',
  'KAAAAAAAAAAAAAAZ',
  'KZZZZZZZZZZZZZZZ',
  'KAK.KAZV.KAZV.KZ',
  'KAK.KAZV.KGGGGKZ',
  'KAK.KAZV.KGYWWKZ',
  'KAK.KAZV.KGYEEKZ',
  'KAK.KAZV.KGYEEKZ',
  'KAK.KAZV.KGYYGKZ',
  'KAK.KAZV.KGGGGKZ',
  'KAK.KAZV.KAZV.KZ',
  'KWWWWWWWWWWWWWWZ',
  'KAAAAAAAAAAAAAAZ',
  'KZZZZZZZZZZZZZZZ',
  'KAK.KAZV.KAZV.KZ',
  'KAK.KAZV.KAZV.KZ',
  'KAK.KAZV.KAZV.KZ',
  'KAK.KAZV.KAZV.KZ',
  'KAK.KAZV.KAZV.KZ',
  'KAK.KAZV.KAZV.KZ',
  'KAAAAAAAAAAAAAAZ',
  'KZZZZZZZZZZZZZZZ',
  'KVVVVVVVVVVVVVVZ',
  'KKKKKKKKKKKKKKKK',
]);

// Full-bleed 32x32 arched perspective stairs climbing UP into sunlit golden archway
const MATRIX_STAIRS_UP: string[] = mirror32([
  'KKKKKKKKKKKKKKKK',
  'KVVVVVVVAAAAAAAA',
  'KVVVVVAAWWWWWWWW',
  'KVVVAAWWGGGGGGGG',
  'KVVAWWGGWWWWWWWW',
  'KVAWGGWWWWWWWWWW',
  'KVAWGGWWWWWWWWWW',
  'KVKWGGWWWWWWWWWW',
  'KVKWLLLLLLLLLLLL',
  'KVKWMMMMMMMMMMMM',
  'KVKWDDDDDDDDDDDD',
  'KVKHHHHHHHHHHHHH',
  'KVKLLLLLLLLLLLLL',
  'KVKKKKKKKKKKKKKK',
  'KVKHHHHHHHHHHHHH',
  'KVKMMMMMMMMMMMMM',
  'KVKDDDDDDDDDDDDD',
  'KKHHHHHHHHHHHHHH',
  'KKLLLLLLLLLLLLLL',
  'KKMMMMMMMMMMMMMM',
  'KKDDDDDDDDDDDDDD',
  'KHHHHHHHHHHHHHHH',
  'KLLLLLLLLLLLLLLL',
  'KMMMMMMMMMMMMMMM',
  'KDDDDDDDDDDDDDDD',
  'KHHHHHHHHHHHHHHH',
  'KLLLLLLLLLLLLLLL',
  'KMMMMMMMMMMMMMMM',
  'KDDDDDDDDDDDDDDD',
  'KSSSSSSSSSSSSSSS',
  'KKKKKKKKKKKKKKKK',
  'KKKKKKKKKKKKKKKK',
]);

// Full-bleed 32x32 descending stairwell leading DOWN into dark abyss
const MATRIX_STAIRS_DOWN: string[] = mirror32([
  'KKKKKKKKKKKKKKKK',
  'KAAAAAWWWWWWWWWW',
  'KAZZZVHHHHHHHHHH',
  'KAZZZVLLLLLLLLLL',
  'KAZZZVMMMMMMMMMM',
  'KAZZZVDDDDDDDDDD',
  'KAZZZVKHHHHHHHHH',
  'KAZZZVKLLLLLLLLL',
  'KAZZZVKMMMMMMMMM',
  'KAZZZVKDDDDDDDDD',
  'KAZZZVSKHHHHHHHH',
  'KAZZZVSKLLLLLLLL',
  'KAZZZVSKDDDDDDDD',
  'KAZZZVSSKHHHHHHH',
  'KAZZZVSSKLLLLLLL',
  'KAZZZVSSKDDDDDDD',
  'KAZZZVSSSKHHHHHH',
  'KAZZZVSSSKLLLLLL',
  'KAZZZVSSSKDDDDDD',
  'KAZZZVSSSSKHHHHH',
  'KAZZZVSSSSKDDDDD',
  'KAZZZVSSSSKEEEEE',
  'KAZZZVSSSSKEEEEE',
  'KAZZZVSSSSKEEEEE',
  'KAZZZVSSSSEEEEEE',
  'KAZZZVSSSSEEEEEE',
  'KAZZZVVVVVEEEEEE',
  'KAZZZVVVVVEEEEEE',
  'KAZZZVVVVVEEEEEE',
  'KDDDDDEEEEEEEEEE',
  'KKKKKKKKKKKKKKKK',
  'KKKKKKKKKKKKKKKK',
]);

// 32x32 Glossy classic Magic Tower Slime
const MATRIX_SLIME: string[] = [
  '................................',
  '................................',
  '................................',
  '................................',
  '...........KKKKKKKKKK...........',
  '........KKKHHHHHHHHLLKK.........',
  '......KKHHWWWWWHHHHLLLLKK.......',
  '.....KHWWWWWWWHHHLLLLLLLMK......',
  '....KHWWWWWWHHHLLLLLLLMMMMK.....',
  '...KHHWWWWWHHLLLLLLLMMMMMMMK....',
  '...KHHWWWHHLLLLLLLMMMMMMMMMK....',
  '..KLLLLLLLLLLLLLMMMMMMMMMMMMK...',
  '..KLLLLLLLLLLLMMMMMMMMMMMMMMK...',
  '.KLLLLLLLLLLMMMMMMMMMMMMMMMMMK..',
  '.KLLLLLLLLMMMMMMMMMMMMMMMMMMMK..',
  '.KMMMMMMKKMMMMMMMMMMMKKMMMMMMK..',
  '.KMMMMMKEWKMMMMMMMMMKEWKMMMMMK..',
  '.KMMMMMKEEKMMMMMMMMMKEEKMMMMMK..',
  '.KMMMMMKEEKMMMMMMMMMKEEKMMMMMK..',
  '.KMMMMMMKKMMMMMMMMMMMKKMMMMMMK..',
  '.KMMMMMMMMMMMMMMMMMMMMMMMMMMMK..',
  '.KMMMMDDDDDDDDDDDDDDDDDDMMMMMK..',
  '.KMDDDDDDDDDDDDDDDDDDDDDDDDDMK..',
  '..KMDDDDDDDDSSSSSSSSDDDDDDDDK...',
  '..KDDDDDDSSSSSSSSSSSSSSDDDDDK...',
  '...KKDDSSSSSSSSSSSSSSSSSSDDK....',
  '....KKSSSSSSSSSSSSSSSSSSSSKK....',
  '......KKKKKKKKKKKKKKKKKKKK......',
  '................................',
  '................................',
  '................................',
  '................................',
];

// 32x32 Classic RPG Skeleton Warrior (with detailed skull, ribcage, sword, bones)
const MATRIX_SKELETON: string[] = [
  '..........KKKKKKKKKKKK..........',
  '........KKWWWWWWWWWWWWKK........',
  '.......KWWWWWWWWWWWWWWWWK.......',
  '......KWWWWWWWWWWWWWWWWAAK......',
  '......KWWWWWWWWWWWWWWWAAAK......',
  '.....KWWWWEEEEWWWWEEEEWWAAK.....',
  '.....KWWWAEEEEWAAWEEEEWAAAK.....',
  '.....KWWWAEEEEWAAWEEEEWAAAK.....',
  '......KWWWWWWWWEEWWWWAAAAK......',
  '......KWWAAWWWWEEWWWWAAZZK......',
  '.......KKAAWWWWWWWWWWAAKK.......',
  '........KAAWAWWAWWAWWAAK........',
  '........KAAKEKEKEKEKEAAK........',
  '.........KKKKKKKKKKKKKK.........',
  '.....KKKKKKZAAAAAAAAZKKKKKK.....',
  '...KKWWWWK.KWWEEEEWWK.KWWWWKK...',
  '..KWWAAKK..KWWWWWWWWK..KKAAWWK..',
  '.KWAAK.....KZZWWWWZZK.....KAAWK.',
  '.KWAK...KK.KWWWWWWWWK.KK...KAWK.',
  'KWAK...KWWKKZZWWWWZZKKWWK...KAWK',
  'KAAK..KWAK.KAAAAAAAAK.KAWK..KAAK',
  '.KK...KWK..KZZAAAAZZK..KWK...KK.',
  '......KK....KAAAAAAK....KK......',
  '............KAAKKAAK............',
  '...........KAAK..KAAK...........',
  '...........KAAK..KAAK...........',
  '...........KZZK..KZZK...........',
  '..........KAAK....KAAK..........',
  '..........KWAK....KAWK..........',
  '.........KAAWK....KWAAK.........',
  '.........KKKKK....KKKKK.........',
  '................................',
];

// 32x32 Wide-winged Dungeon Bat
const MATRIX_BAT: string[] = mirror32([
  '................................'.slice(0, 16),
  '................................'.slice(0, 16),
  '..KK............................',
  '.KMLK...........................',
  'KLMMLKK.........................',
  'KLLMMLLKK.......................',
  'KMMMMMMMLKK.....................',
  'KLLLMMMMMMLKK........KK.........',
  '.KLLMMMMMMMMLKK.....KMLK........',
  '.KLLMMMMMMMMMMLKK..KMMMK........',
  '..KLLMMDDDDMMMMMMKKMMMMK........',
  '..KLLMDSSSDDDDDMMMMMMMMK........',
  '...KLMDS..KDDDDMMMMREEMK........',
  '...KLMDK..KDDMMMMMMREEMK........',
  '....KMKK..KDDMMMMMMWWWWK........',
  '.....K....KDDMMWMMMDDDDK........',
  '..........KDDMMKMMMDDDDK........',
  '...........KDDDDDDDDDDK.........',
  '...........KDDDDDDDDDDK.........',
  '............KDDDDDDDDK..........',
  '.............KDDDDDDK...........',
  '..............KDDDDK............',
  '...............KDDK.............',
  '...............KAK..............',
  '...............KK...............',
  '................................'.slice(0, 16),
  '................................'.slice(0, 16),
  '................................'.slice(0, 16),
  '................................'.slice(0, 16),
  '................................'.slice(0, 16),
  '................................'.slice(0, 16),
  '................................'.slice(0, 16),
]);

// 32x32 Armored Sentinel Guard (plumed helm + shield + halberd)
const MATRIX_GUARD: string[] = [
  '.............KKKKKK........KK...',
  '............KRRRRRRK......KWWK..',
  '...........KRRRRRRRRK.....KWAK..',
  '...........KRRKKKKRRK....KWAAK..',
  '.........KKKWWAAAAWWKKK..KWAAKK.',
  '........KWWWAAAAAAAAZZZK.KWAAYYK',
  '........KWWAAAAAAAAAAZZK..KAAYYK',
  '........KWKKEEEEEEEEKKZK..KZZK..',
  '........KWKAAERWWREAAKZK..KZZK..',
  '.........KKAAEEEEEEAAKK...KZZK..',
  '..........KKKAAAAAAKKK....KZZK..',
  '.....KKKKKKKKGGGGGGKKKK...KZZK..',
  '...KKWWWWWWWKMMMMMMKZZKK..KZZK..',
  '..KWWAAAAAAWKMMGGMMKZZZAK.KZZK..',
  '.KWAAKKKKKAAKMMGGMMKZZAAK.KZZK..',
  '.KWAKKGGGGKAAMMMMMMKZZAAK.KZZK..',
  '.KWAKKGYYGKAAMMGGMMKZZAAKKKZZK..',
  '.KWAKKGGGGKAAMMMMMMKZZAAWWWWZK..',
  '.KWAAKGGGGKAADDDDDDKZZAAK.KZZK..',
  '..KWAAKKKKAAKDDDDDDKZZZK..KZZK..',
  '..KWAAAAAAAAKCCCCCCKZZK...KZZK..',
  '...KWWAAAAWWKZZZZZZKK.....KZZK..',
  '....KKWWWWKKKAAKKAAK......KZZK..',
  '......KKKK..KAAKKAAK......KZZK..',
  '............KZZKKZZK......KZZK..',
  '...........KAAK..KAAK.....KZZK..',
  '...........KZZK..KZZK.....KZZK..',
  '..........KAAAK..KAAAK....KZZK..',
  '..........KZZZK..KZZZK....KZZK..',
  '.........KKKKKK..KKKKKK...KKKK..',
  '................................',
  '................................',
];

// 32x32 Hooded Robed Wizard (ordinary mage monster — NO crown, NO Boss aura)
const MATRIX_WIZARD_BOSS: string[] = [
  '............KKKKKKKK............',
  '..........KKLLLLLLLLKK..........',
  '.........KLLMMMMMMMMLLK.........',
  '........KLLMMMMMMMMMMMLK........',
  '........KLMEEEEEEEEEEEMK........',
  '.......KKMEEEEEEEEEEEEEMK.......',
  '.......KLMMEEREEEEEREEMMK.......',
  '.......KLMMEEREEEEEREEMMK...KK..',
  '.......KLMEEEEEEEEEEEEEEMK.KCCK.',
  '.......KLLMMMMMMMMMMMMMMLK.KCWK.',
  '......KKLLMMGGGGGGGGGGMMLKKKCCK.',
  '.....KLLLMMGGGGYYYYGGGGMMLLKYYK.',
  '....KLLMMMMMGGMMMMMMGGMMMMMKNKK.',
  '...KLLMMMMMLMMMMMMMMMMLMMMMKNK..',
  '..KLLMMMMMLKMMMMMMMMMMKLMMMKNNK.',
  '.KLLMMMMMK.KMMGGGGGGMMK.KMMKNK..',
  '.KLLMMMMK..KMMGMMMMGMMK..KKKNK..',
  '.KDDMMDK...KMMGMMMMGMMK....KNK..',
  '..KKKKK....KMMGMMMMGMMK....KNK..',
  '..........KMMLLMMMMLLMMK...KNK..',
  '..........KMMLLMMMMLLMMK...KNK..',
  '.........KMMMLLMMMMLLMMMK..KNK..',
  '.........KMMMDDMMMMDDMMMK..KNK..',
  '........KMMMMDDMMMMDDMMMMK.KNK..',
  '........KMMMMDDMMMMDDMMMMK.KNK..',
  '.......KDDDDDDDDDDDDDDDDDDKKNK..',
  '.......KSSSSSSSSSSSSSSSSSSKKNK..',
  '......KKDDDDDDDDDDDDDDDDDDKKKK..',
  '......KKKKKKKKKKKKKKKKKKKK......',
  '................................',
  '................................',
  '................................',
];

// 32x32 Classic Magic Tower Demon Lord (魔王 BOSS — horned crown, spiked armor, crimson royal cloak)
const MATRIX_DEMON_LORD: string[] = [
  '.KK..........................KK.',
  'KGGK........................KGGK',
  'KGYGK.......KKKKKKKK.......KGYGK',
  'KGYWWK....KKMMMMMMMMKK....KWWYGK',
  '.KGYGGKK.KLLMMMMMMMMLLK.KKGGYGK.',
  '..KGYGGGKLMMMMMMMMMMMMLKGGGYGK..',
  '...KKGGGGMMEEEEEEEEEEMMGGGGKK...',
  '.....KKKKMEERWEEEEWRREEMKKKK....',
  '........KMEEREEEEEEEREEMK.......',
  '.......KKMEEEWEEEEWEEEEMKK......',
  '...KKKKVVKMMEEEEEEEEEEMMKVVKKKK.',
  '..KWWWWVVKKMMGGGGGGGGMMKKVVWWWWK',
  '.KVVAAAAAVKMMMGGGGGGMMMKVAAAAAVK',
  'KVVAAKKKAVKDDDDGGGGDDDDKVAKKKAAV',
  'KVVAK..KAKDDDDDGGGGDDDDDKAK..KAV',
  'KDDK...KAKDDDDDDDDDDDDDDKAK...KD',
  'KDK...KMMKDDDDGGGGGGDDDDKMMK...K',
  'KK....KMMKDDDGGGGGGGGDDDKMMK....',
  '.....KMMMKDDGGSSSSSSGGDDKMMMK...',
  '....KMMMMKDDGGSSSSSSGGDDKMMMMK..',
  '...KMMMMDKDDDDDDDDDDDDDDKDMMMMK.',
  '..KMMMMDDKDDDDDDDDDDDDDDKDDMMMMK',
  '.KMMMMDDDKSSDDDDDDDDDDSSKDDDMMMM',
  '.KDDDSSSSKSSDDDDDDDDDDSSKSSSSDDD',
  '..KKKSSKKKSSDDDDDDDDDDSSKKKSSKKK',
  '......KVVVKSSSSSSSSSSSSKVVVK....',
  '......KAAVKSSSSSSSSSSSSKVAAK....',
  '.....KAAAVKDDDDDDDDDDDDKVAAAK...',
  '.....KVVVK..KKKKKKKKKK..KVVVK...',
  '....KKKKK................KKKKK..',
  '................................',
  '................................',
];

// 32x32 Ornate Magic Tower Key
const MATRIX_KEY: string[] = [
  '................................',
  '..................KKKKKKKK......',
  '.................KHHHHHHHHK.....',
  '................KHHLLWWLLHHK....',
  '...............KHHLLKKKKLLHHK...',
  '...............KHLKK....KKLMK...',
  '...............KHLK......KLMK...',
  '...............KHLKK....KKMDK...',
  '...............KHMLLKKKKLLMDK...',
  '................KHMMMMMMMMDK....',
  '.................KMMMMDDDDK.....',
  '................KMMMKKKKKK......',
  '...............KMMMK............',
  '..............KMMMK.............',
  '.............KMMMK..............',
  '............KMMMK...............',
  '...........KMMMK................',
  '..........KMMMK.................',
  '.........KMMMK..................',
  '........KMMMK...................',
  '.......KMMMK.KKKKK..............',
  '......KMMMK.KMMMMMK.............',
  '.....KMMMK..KDDDDDK.............',
  '....KMMMK.KKKKKK................',
  '...KMMMK.KMMMMMK................',
  '...KDDK..KDDDDDK................',
  '...KKK....KKKKK.................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

// 32x32 Ornate Treasure Chest
const MATRIX_CHEST: string[] = mirror32([
  '................',
  '................',
  '................',
  '.....KKKKKKKKKKK',
  '...KKHHHHHHHHHHH',
  '..KHHGGGGGGGGGGH',
  '.KHLLGGGGGGGGGGH',
  '.KLMMGGGGGGGGGGM',
  'KKLMMGGMMMMMMGGM',
  'KGGMMGGMMMMMMGGM',
  'KGGMMGGDDDDDDGGM',
  'KGGGGGGGGGGGGGGG',
  'KKKKKKKKKKKKKKKK',
  'KDDDDDDGGGGGGGGG',
  'KDDDDDDGGEEEEGGG',
  'KMMMMMMGGEEEEGGG',
  'KMMMMMMGGEEEEGGG',
  'KMMMMMMGGGGGGGGG',
  'KDDDDDDGGGGGGGGG',
  'KDDDDDDMMDDDDDDD',
  'KDDDDDDMMDDDDDDD',
  'KSSSSSSDDSSSSSSS',
  'KSSSSSSDDSSSSSSS',
  '.KSSSSSSSSSSSSSS',
  '..KKKKKKKKKKKKKK',
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
]);

// 32x32 Alchemist Potion Bottle
const MATRIX_POTION: string[] = [
  '................................',
  '...........KKKKKKKKKK...........',
  '...........KNNNNNNNNK...........',
  '...........KNTTTTTTNK...........',
  '...........KTTTTTTTTK...........',
  '..........KKAAAAAAAAKK..........',
  '.........KWWAAAAAAAAWWK.........',
  '..........KKAAAAAAAAKK..........',
  '...........KAAWWWWAAK...........',
  '...........KAAAAAAAAK...........',
  '..........KAAHHHHHHAAK..........',
  '........KKKHHHHHHHHHHKKK........',
  '......KKHHHHHHHHLLLLLLLLKK......',
  '.....KHHHWWWHHHLLLLLLLLLLMK.....',
  '....KHHHWWWHHLLLLLLLLLLMMMMK....',
  '...KHHHWWWHHLLLLLLLLLMMMMMMMK...',
  '...KHHWWWHHLLLLLLLLMMMMMMMMMK...',
  '..KHHWWLLLLLLLLLLMMMMMMMMMMMMK..',
  '..KLLLLLLLLLLLMMMMMMMMMMMMMMMK..',
  '..KLLLLLLLLLMMMMMMMMMMMMMMMMMK..',
  '..KMMMMMMMMMMMMMMMMMMMMMMMMMMK..',
  '..KMMMMDDDDDDDDDDDDDDDDDDMMMMK..',
  '..KMDDDDDDDDDDDDDDDDDDDDDDDDMK..',
  '...KDDDDDDDSSSSSSSSSSDDDDDDDK...',
  '...KKDDDDSSSSSSSSSSSSSSDDDDKK...',
  '....KKDDSSSSSSSSSSSSSSSSDDKK....',
  '......KKKKKKKKKKKKKKKKKKKK......',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

// 32x32 Faceted Cut Gem
const MATRIX_GEM: string[] = [
  '................................',
  '.............KKKKKK.............',
  '..........KKKHHHHHHKKK..........',
  '........KKHHHHHHHHHHHHKK........',
  '......KKHHHHWWWWWWWWLLLLKK......',
  '.....KHHHWWWWWWLLLLLLLLMMMK.....',
  '....KHHWWWWWLLLLLLLLLLMMMMMK....',
  '...KHHWWWLLLLLLLLLLLMMMMMMMMK...',
  '...KHHWLLLLLLLLLLLMMMMMMMMMMK...',
  '..KHHLLLLLLLLLLLMMMMMMMMMMMMMK..',
  '..KHLLLLLLLLLLMMMMMMMMMMMMMMMK..',
  '..KLLLLLLLLLMMMMMMMMMMMMMMMMMK..',
  '..KLLLLLLLMMMMMMMMMMMMDDDDMMMK..',
  '..KMMMMMKKKKKKKKKKKKDDDDDDDDMK..',
  '..KMMMMKLLLLLLLLLLMMKDDDDDDDMK..',
  '...KMMMKLLLLLLLLMMMMKDDDDDDDK...',
  '...KMMMKLLLLLLMMMMMMKDDDDDDK....',
  '....KMMKLLLLMMMMMMMMKDDDDDK.....',
  '.....KMKLLMMMMMMMMMMKDDDDK......',
  '......KKMMMMMMMMMMMMKDDDK.......',
  '.......KMMMMMMMMDDDDKDDK........',
  '........KMMMMDDDDDDDDDK.........',
  '.........KMMDDDDDDDDDK..........',
  '..........KMDDDDDDDDK...........',
  '...........KDDDDDDDK............',
  '............KDDDDDK.............',
  '.............KDDDK..............',
  '..............KDK...............',
  '...............K................',
  '................................',
  '................................',
  '................................',
];

// 32x32 Knight Longsword
const MATRIX_SWORD: string[] = [
  '........................KKKKKKKK',
  '.......................KWWWWWWWK',
  '......................KWWWWWWAAK',
  '.....................KWWWWWWAAZK',
  '....................KWWWWWWAAZK.',
  '...................KWWWWWWAAZK..',
  '..................KWWWWWWAAZK...',
  '.................KWWWWWWAAZK....',
  '................KWWWWWWAAZK.....',
  '...............KWWWWWWAAZK......',
  '..............KWWWWWWAAZK.......',
  '.............KWWWWWWAAZK........',
  '............KWWWWWWAAZK.........',
  '...........KWWWWWWAAZK..........',
  '..........KWWWWWWAAZK...........',
  '....KK...KWWWWWWAAZK............',
  '...KGGK.KWWWWWWAAZK.............',
  '...KGYGKWWWWWWAAZK..............',
  '....KGGWWWWWAAZZK...............',
  '.....KGGGGGGZZKK................',
  '......KYYYYGGGGK................',
  '......KNNKYYYYGGK...............',
  '.....KNNNNK..KGGGK..............',
  '....KNNTNK....KKK...............',
  '...KGGGGK.......................',
  '..KGRRGK........................',
  '..KGGGGK........................',
  '...KKKK.........................',
  '................................',
  '................................',
  '................................',
  '................................',
];

// 32x32 Heraldic Heater Shield
const MATRIX_SHIELD: string[] = mirror32([
  '................................'.slice(0, 16),
  '..KKKKKKKKKKKKKK',
  '.KWWWWWWWWWWWWWW',
  '.KWAAAAAAAAAAAAA',
  '.KWAHHHHHHHHHHHH',
  '.KWALLGGGGGGGGGG',
  '.KWAHLGGGGGGGGGG',
  '.KWAMLGGGGGGGGGG',
  '.KWAMMGGGGGGGGGG',
  '.KWAMMGGGMMMMMGG',
  '.KWAMMGGGMMMMMGG',
  '.KWAMMGGGGGGGGGG',
  '.KWAMMGGGGGGGGGG',
  '.KWAMMGGGGGGGGGG',
  '.KWAMMGGGGGGGGGG',
  '.KWADDGGGGGGGGGG',
  '..KWADDDDDGGGGGG',
  '..KWADDDDDGGGGGG',
  '...KWADDDDGGGGGG',
  '...KWADDDDGGGGGG',
  '....KWADDDGGGGGG',
  '....KWADDDDDDDDD',
  '.....KWADDDDDDDD',
  '......KWADDDDDDD',
  '.......KWADDDDDD',
  '........KWADDDDD',
  '.........KWADDDD',
  '..........KWADDD',
  '...........KWADD',
  '............KWAD',
  '.............KWW',
  '..............KK',
]);

// 32x32 Mystic Fountain / Spring
const MATRIX_SPRING: string[] = mirror32([
  '..............KK',
  '.............KWW',
  '............KWWL',
  '...........KWWLL',
  '.....KK....KWLMM',
  '....KWWK...KWLMM',
  '....KWLWK.KKWLMM',
  '.....KLLKKLLWWWW',
  '......KKLLLWWWWW',
  '....KKKKKKKKKKKK',
  '..KKWWWWWWWWWWWW',
  '.KWWLLLLLLLLLLLL',
  'KWLLMMMMMMMMMMMM',
  'KAAAAAAAAAAAAAAA',
  'KAAZZZZZZZZZZZZZ',
  'KZZZZZZZZZZZZZZZ',
  'KZZVVVVVVVVVVVVV',
  '.KAAZZZZZZZZZZZZ',
  '.KAAZZZZZZZZZZZZ',
  '..KAAAAAAAAAAAAA',
  '..KZZZZZZZZZZZZZ',
  '...KKKKKKKKKKKKK',
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
]);

// 32x32 Ritual Altar with Twin Braziers
const MATRIX_ALTAR: string[] = mirror32([
  '......K.........',
  '.....KRK........',
  '....KRYRK.......',
  '....KRYWK.......',
  '.....KGYK.......',
  '....KAAAK....KKK',
  '....KZZZK...KGGG',
  '...KZZZZZK..KGWW',
  '...KVVVVVK..KGYY',
  '..KKKKKKKKKKKKKK',
  '.KWWWWWWWWWWWWWW',
  '.KAAAAAAAAAAAAAA',
  'KZZZZZZZZZZZZZZZ',
  'KVVVLLLLLLLLLLLL',
  '.KKKMMMMMMMMMMMM',
  '....KMMGGGGGGGGG',
  '....KMMGWWWWGGGG',
  '....KMMGGGGGGGGG',
  '....KDDDDDDDDDDD',
  '....KDDDDDDDDDDD',
  '....KSSSSSSSSSSS',
  '...KAAAAAAAAAAAA',
  '...KZZZZZZZZZZZZ',
  '..KAAAAAAAAAAAAA',
  '..KZZZZZZZZZZZZZ',
  '.KVVVVVVVVVVVVVV',
  '.KKKKKKKKKKKKKKK',
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
  '................'.slice(0, 16),
]);

// 32x32 Fallen Adventurer Corpse
const MATRIX_CORPSE: string[] = [
  '................................',
  '........KKKKKKKKKK..............',
  '......KKWWWWWWWWWWKK............',
  '.....KWWWWWWWWWWWWWWK...........',
  '.....KWWWEEEWWWWEEEWK...........',
  '.....KWWWEEEWWWWEEEWK...........',
  '......KWWWWWWEEWWWWK............',
  '.......KKWWWWWWWWKK.............',
  '........KAAWAWAWAK..............',
  '.........KKKKKKKK...............',
  '....KKKKKTTTTTTTTKKKKK..........',
  '..KKTTTTNNNNNNNNNNTTTTKK........',
  '.KTTTNNNNWWWWWWNNNNNNTTTK.......',
  '.KTNNNNWWAWWWWWAWWNNNNNNK.......',
  '.KNNNNNNWWWWWWWWNNNNNNNNK.......',
  '..KKKKKKKKKKKKKKKKKKKKKK........',
  '....KAAK..........KAAK......KKK.',
  '...KAAK............KAAK....KWWWK',
  '...KKK..............KKK...KWWAAK',
  '.........................KWWAAK.',
  '........................KGGAAK..',
  '.......................KGYGGK...',
  '......................KNNKK.....',
  '.....................KNNK.......',
  '....................KGGK........',
  '.....................KK.........',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

// 32x32 Leather Supply Pouch
const MATRIX_POUCH: string[] = [
  '................................',
  '................................',
  '.........KKKKKKKKKKKK...........',
  '........KTTTTTTTTTTTTK..........',
  '.......KTTTWWWWTTTTTTTK.........',
  '........KTTTTTTTTTTTTK..........',
  '.........KKGGGGGGGGKK...........',
  '.........KYYYYYYYYYYK...........',
  '........KKKTTTTTTTTKKK..........',
  '......KKTTTTTTTTTTTTTTKK........',
  '.....KTTTTWWWWTTTTTTTNNNK.......',
  '....KTTTTWWTTTTTTTTTTTNNNK......',
  '...KTTTTWTTTTTTTTTTTTTTNNNK.....',
  '...KTTTTTTTTTTTTTTTTTTTTNNK.....',
  '..KTTTTTTTNNNNNNNNTTTTTTNNNK....',
  '..KTTTTTTNNNNNNNNNNTTTTTNNNK....',
  '..KTTTTTTNNNNNNNNNNTTTTTNNNK....',
  '..KTTTTTTTTNNNNNNTTTTTTTNNNK....',
  '..KNNNNNNTTTTTTTTTTTTTTNNNNK....',
  '...KNNNNNNNNNNNNNNNNNNNNNNK.....',
  '...KNNNNNNNDDDDDDDDNNNNNNNK.....',
  '....KNNNNDDDDDDDDDDDDNNNNK......',
  '.....KKKKKKKKKKKKKKKKKKKK.......',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

// Gold Boss Crown overlay (placed only for Boss monsters or boss_red chests, NEVER ordinary wizard)
const BOSS_CROWN_OVERLAY: Array<[number, number, string]> = [
  [0, 10, '#facc15'], [0, 11, '#facc15'],
  [0, 15, '#fef08a'], [0, 16, '#fef08a'],
  [0, 20, '#facc15'], [0, 21, '#facc15'],
  [1, 10, '#facc15'], [1, 11, '#facc15'], [1, 12, '#d97706'],
  [1, 15, '#fef08a'], [1, 16, '#fef08a'],
  [1, 19, '#d97706'], [1, 20, '#facc15'], [1, 21, '#facc15'],
  [2, 10, '#facc15'], [2, 11, '#facc15'], [2, 12, '#facc15'], [2, 13, '#ef4444'],
  [2, 14, '#facc15'], [2, 15, '#ef4444'], [2, 16, '#ef4444'], [2, 17, '#facc15'],
  [2, 18, '#ef4444'], [2, 19, '#facc15'], [2, 20, '#facc15'], [2, 21, '#facc15'],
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
  if (modelId === 'demon_lord') return MATRIX_DEMON_LORD;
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
      : modelId === 'demon_lord'
      ? '#e11d48'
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
  const highlightHex = adjustHex(safeTint, 0.65);
  const lightHex = adjustHex(safeTint, 0.36);
  const darkHex = adjustHex(safeTint, -0.35);
  const deepShadowHex = adjustHex(safeTint, -0.58);

  const wallBrick0 = '#2b1b12';
  const wallBrick1 = '#64402b';
  const wallBrick2 = '#7b5138';
  const wallBrick3 = '#946548';

  const floorSubtleA =
    modelId === 'floor_corridor'
      ? 'rgba(56, 189, 248, 0.14)'
      : modelId === 'floor_room'
      ? 'rgba(226, 232, 240, 0.09)'
      : 'rgba(203, 213, 225, 0.11)';
  const floorSubtleB =
    modelId === 'floor_corridor'
      ? 'rgba(56, 189, 248, 0.24)'
      : modelId === 'floor_room'
      ? 'rgba(148, 163, 184, 0.18)'
      : 'rgba(15, 23, 42, 0.28)';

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
    if (rainbow && (ch === 'M' || ch === 'L' || ch === 'H' || ch === 'D' || ch === 'S')) {
      const band = RAINBOW_PALETTE[Math.floor((col + row * 0.5) / 4) % RAINBOW_PALETTE.length];
      if (ch === 'H') return adjustHex(band, 0.58);
      if (ch === 'L') return adjustHex(band, 0.34);
      if (ch === 'D') return adjustHex(band, -0.34);
      if (ch === 'S') return adjustHex(band, -0.55);
      return band;
    }
    switch (ch) {
      case 'K':
        return 'rgba(15, 23, 42, 0.84)';
      case 'E':
        return '#090d16';
      case 'M':
        return mainHex;
      case 'H':
        return highlightHex;
      case 'L':
        return lightHex;
      case 'D':
        return darkHex;
      case 'S':
        return deepShadowHex;
      case 'W':
        return '#f8fafc';
      case 'A':
        return '#cbd5e1';
      case 'Z':
        return '#64748b';
      case 'V':
        return '#334155';
      case 'G':
        return options.chestTier === 'silver' ? '#e2e8f0' : '#facc15';
      case 'Y':
        return options.chestTier === 'silver' ? '#94a3b8' : '#d97706';
      case 'R':
        return '#ef4444';
      case 'C':
        return '#38bdf8';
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

  for (let y = 0; y < GRID_DIM; y++) {
    const line = (matrix[y] ?? '').padEnd(GRID_DIM, '.');
    let x = 0;
    while (x < GRID_DIM) {
      const ch = line[x] ?? '.';
      const fill = resolveCharColor(ch, y, x);
      if (!fill) {
        x++;
        continue;
      }
      let end = x + 1;
      while (end < GRID_DIM && resolveCharColor(line[end] ?? '.', y, end) === fill) {
        end++;
      }
      pushSpan(fill, x, y, end - x);
      x = end;
    }
  }

  // Boss crown / crimson chest badge (NEVER applied to ordinary wizard_boss; demon_lord has built-in horns)
  if (
    (objectType === 'monster' && options.isBoss && modelId !== 'wizard_boss' && modelId !== 'demon_lord') ||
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
          width: isFullTile ? '100%' : `${Math.max(12, Math.round(sizePx * 0.96))}px`,
          height: isFullTile ? '100%' : `${Math.max(12, Math.round(sizePx * 0.96))}px`,
        }
      : {
          width: '100%',
          height: '100%',
        };

    return (
      <svg
        viewBox={`0 0 ${GRID_DIM} ${GRID_DIM}`}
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
