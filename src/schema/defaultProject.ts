import {
  buildGlbNodeName,
  cellKey,
  cellToWorld,
  computeDeterministicHash,
  CustomBrush,
  getActiveFloor,
  MagicTowerProjectSource,
  MagicTowerRuntimeExport,
  MAX_FLOOR_LEVEL,
  MAX_GRID_DIM,
  MIN_FLOOR_LEVEL,
  MIN_GRID_DIM,
  normalizeModelId,
  PROJECT_FORMAT_VERSION,
  RAINBOW_TINT,
  RuntimeEntity,
  SCHEMA_VERSION,
  TowerFloor,
} from './magicTowerSchema';
import { resolveCellEffectiveData } from '../workbench/mapEntityResolver';
import type { WorkbenchDatabases } from '../workbench/types';

export const DEFAULT_BRUSHES: CustomBrush[] = [
  {
    id: 'wall_stone',
    name: '石砖墙壁',
    object_type: 'wall',
    model_id: 'wall_stone',
    tint_color: '#334155',
    builtin: true,
  },
  {
    id: 'floor_slate',
    name: '地牢地板',
    object_type: 'floor',
    model_id: 'floor_slate',
    tint_color: '#1e293b',
    builtin: true,
  },
  {
    id: 'floor_corridor',
    name: '通道地面',
    object_type: 'floor',
    model_id: 'floor_corridor',
    tint_color: '#263244',
    builtin: true,
  },
  {
    id: 'floor_room',
    name: '房间地面',
    object_type: 'floor',
    model_id: 'floor_room',
    tint_color: '#3b4252',
    builtin: true,
  },
  {
    id: 'terrain_special',
    name: '特殊地形（深渊裂隙）',
    object_type: 'floor',
    model_id: 'terrain_special',
    tint_color: '#581c87',
    builtin: true,
  },
  {
    id: 'stairs_down',
    name: '下楼楼梯（入口）',
    object_type: 'stairs',
    model_id: 'stairs_down',
    tint_color: '#38bdf8',
    builtin: true,
    stairs_props: {
      direction: 'down',
      target_floor: 'floor_00',
      target_cell: { row: 2, col: 14 },
    },
  },
  {
    id: 'stairs_up',
    name: '上楼楼梯（出口）',
    object_type: 'stairs',
    model_id: 'stairs_up',
    tint_color: '#fde047',
    builtin: true,
    stairs_props: {
      direction: 'up',
      target_floor: 'floor_02',
      target_cell: { row: 27, col: 14 },
    },
  },
  {
    id: 'door_yellow',
    name: '黄门',
    object_type: 'door',
    model_id: 'door_yellow',
    tint_color: '#eab308',
    builtin: true,
    door_props: { lock_type: 'yellow', required_key_id: 'key_yellow', locked: true },
  },
  {
    id: 'door_blue',
    name: '蓝门',
    object_type: 'door',
    model_id: 'door_blue',
    tint_color: '#3b82f6',
    builtin: true,
    door_props: { lock_type: 'blue', required_key_id: 'key_blue', locked: true },
  },
  {
    id: 'door_red',
    name: '红门',
    object_type: 'door',
    model_id: 'door_red',
    tint_color: '#ef4444',
    builtin: true,
    door_props: { lock_type: 'red', required_key_id: 'key_red', locked: true },
  },
  {
    id: 'door_iron',
    name: '铁栅门',
    object_type: 'door',
    model_id: 'door_iron',
    tint_color: '#94a3b8',
    builtin: true,
    door_props: { lock_type: 'iron', required_key_id: '', locked: true },
  },
  {
    id: 'door_gold',
    name: '金门',
    object_type: 'door',
    model_id: 'door_gold',
    tint_color: '#f59e0b',
    builtin: true,
    door_props: { lock_type: 'gold', required_key_id: 'key_gold', locked: true },
  },
  {
    id: 'door_rainbow',
    name: '彩门',
    object_type: 'door',
    model_id: 'door_rainbow',
    tint_color: RAINBOW_TINT,
    builtin: true,
    door_props: { lock_type: 'rainbow', required_key_id: 'key_rainbow', locked: true },
  },
  {
    id: 'slime_green',
    name: '绿史莱姆',
    object_type: 'monster',
    model_id: 'slime',
    tint_color: '#22c55e',
    builtin: true,
    monster_props: { hp: 50, atk: 20, def: 1, gold: 2 },
  },
  {
    id: 'slime_red',
    name: '红史莱姆',
    object_type: 'monster',
    model_id: 'slime',
    tint_color: '#f43f5e',
    builtin: true,
    monster_props: { hp: 70, atk: 25, def: 2, gold: 4 },
  },
  {
    id: 'skeleton',
    name: '骷髅',
    object_type: 'monster',
    model_id: 'skeleton',
    tint_color: '#e2e8f0',
    builtin: true,
    monster_props: { hp: 110, atk: 35, def: 5, gold: 8 },
  },
  {
    id: 'bat',
    name: '蝙蝠',
    object_type: 'monster',
    model_id: 'bat',
    tint_color: '#a855f7',
    builtin: true,
    monster_props: { hp: 100, atk: 30, def: 8, gold: 7 },
  },
  {
    id: 'guard',
    name: '士兵',
    object_type: 'monster',
    model_id: 'guard',
    tint_color: '#cbd5e1',
    builtin: true,
    monster_props: { hp: 450, atk: 120, def: 45, gold: 25 },
  },
  {
    id: 'wizard_boss',
    name: '巫师',
    object_type: 'monster',
    model_id: 'wizard_boss',
    tint_color: '#c084fc',
    builtin: true,
    monster_props: { hp: 1200, atk: 220, def: 80, gold: 150 },
  },
  {
    id: 'demon_lord',
    name: '魔王',
    object_type: 'monster',
    model_id: 'demon_lord',
    tint_color: '#e11d48',
    builtin: true,
    monster_props: { hp: 5000, atk: 520, def: 260, gold: 800, is_boss: true },
  },
  {
    id: 'key_yellow',
    name: '黄钥匙',
    object_type: 'item',
    model_id: 'key',
    tint_color: '#facc15',
    builtin: true,
    item_props: { item_subtype: 'key', key_color: 'yellow', value: 1 },
  },
  {
    id: 'key_blue',
    name: '蓝钥匙',
    object_type: 'item',
    model_id: 'key',
    tint_color: '#60a5fa',
    builtin: true,
    item_props: { item_subtype: 'key', key_color: 'blue', value: 1 },
  },
  {
    id: 'key_red',
    name: '红钥匙',
    object_type: 'item',
    model_id: 'key',
    tint_color: '#f87171',
    builtin: true,
    item_props: { item_subtype: 'key', key_color: 'red', value: 1 },
  },
  {
    id: 'key_gold',
    name: '金钥匙',
    object_type: 'item',
    model_id: 'key',
    tint_color: '#f59e0b',
    builtin: true,
    item_props: { item_subtype: 'key', key_color: 'gold', value: 1 },
  },
  {
    id: 'key_rainbow',
    name: '彩钥匙',
    object_type: 'item',
    model_id: 'key',
    tint_color: RAINBOW_TINT,
    builtin: true,
    item_props: { item_subtype: 'key', key_color: 'rainbow', value: 1 },
  },
  {
    id: 'chest',
    name: '通用宝箱',
    object_type: 'item',
    model_id: 'chest',
    tint_color: '#f59e0b',
    builtin: true,
    item_props: { item_subtype: 'chest', key_color: 'none', value: 100, chest_tier: 'normal' },
  },
  {
    id: 'chest_normal',
    name: '普通宝箱',
    object_type: 'item',
    model_id: 'chest',
    tint_color: '#d97706',
    builtin: true,
    item_props: { item_subtype: 'chest', key_color: 'none', value: 100, chest_tier: 'normal' },
  },
  {
    id: 'chest_silver',
    name: '白银宝箱',
    object_type: 'item',
    model_id: 'chest',
    tint_color: '#cbd5e1',
    builtin: true,
    item_props: { item_subtype: 'chest', key_color: 'none', value: 250, chest_tier: 'silver' },
  },
  {
    id: 'chest_gold',
    name: '黄金宝箱',
    object_type: 'item',
    model_id: 'chest',
    tint_color: '#facc15',
    builtin: true,
    item_props: { item_subtype: 'chest', key_color: 'none', value: 500, chest_tier: 'gold' },
  },
  {
    id: 'chest_rainbow',
    name: '彩虹宝箱',
    object_type: 'item',
    model_id: 'chest',
    tint_color: RAINBOW_TINT,
    builtin: true,
    item_props: { item_subtype: 'chest', key_color: 'none', value: 1000, chest_tier: 'rainbow' },
  },
  {
    id: 'chest_boss_red',
    name: 'Boss红色宝箱',
    object_type: 'item',
    model_id: 'chest',
    tint_color: '#dc2626',
    builtin: true,
    item_props: { item_subtype: 'chest', key_color: 'none', value: 2000, chest_tier: 'boss_red' },
  },
  {
    id: 'spring_isis',
    name: '伊西斯圣泉',
    object_type: 'item',
    model_id: 'spring_isis',
    tint_color: '#22d3ee',
    builtin: true,
    item_props: { item_subtype: 'spring', key_color: 'none', value: 1, spring_kind: 'isis' },
  },
  {
    id: 'spring_nut',
    name: '努特圣泉',
    object_type: 'item',
    model_id: 'spring_nut',
    tint_color: '#818cf8',
    builtin: true,
    item_props: { item_subtype: 'spring', key_color: 'none', value: 1, spring_kind: 'nut' },
  },
  {
    id: 'altar_curse',
    name: '诅咒祭坛',
    object_type: 'item',
    model_id: 'altar_curse',
    tint_color: '#991b1b',
    builtin: true,
    item_props: { item_subtype: 'altar', key_color: 'none', value: 1 },
  },
  {
    id: 'altar_blessing',
    name: '祝福祭坛',
    object_type: 'item',
    model_id: 'altar_blessing',
    tint_color: '#fcd34d',
    builtin: true,
    item_props: { item_subtype: 'altar', key_color: 'none', value: 1 },
  },
  {
    id: 'altar_demon',
    name: '恶魔祭坛',
    object_type: 'item',
    model_id: 'altar_demon',
    tint_color: '#dc2626',
    builtin: true,
    item_props: { item_subtype: 'altar', key_color: 'none', value: 1 },
  },
  {
    id: 'altar_goddess',
    name: '女神祭坛',
    object_type: 'item',
    model_id: 'altar_goddess',
    tint_color: '#38bdf8',
    builtin: true,
    item_props: { item_subtype: 'altar', key_color: 'none', value: 1 },
  },
  {
    id: 'corpse',
    name: '冒险者尸体',
    object_type: 'item',
    model_id: 'corpse',
    tint_color: '#cbd5e1',
    builtin: true,
    item_props: { item_subtype: 'corpse', key_color: 'none', value: 1 },
  },
  {
    id: 'pouch',
    name: '杂物袋子',
    object_type: 'item',
    model_id: 'pouch',
    tint_color: '#d97706',
    builtin: true,
    item_props: { item_subtype: 'pouch', key_color: 'none', value: 1 },
  },
  {
    id: 'potion_red',
    name: '红药水 (+HP)',
    object_type: 'item',
    model_id: 'potion_red',
    tint_color: '#fb7185',
    builtin: true,
    item_props: { item_subtype: 'potion', key_color: 'none', value: 200 },
  },
  {
    id: 'potion_blue',
    name: '蓝药水 (++HP)',
    object_type: 'item',
    model_id: 'potion_blue',
    tint_color: '#38bdf8',
    builtin: true,
    item_props: { item_subtype: 'potion', key_color: 'none', value: 500 },
  },
  {
    id: 'gem_atk',
    name: '攻击红宝石',
    object_type: 'item',
    model_id: 'gem_atk',
    tint_color: '#ef4444',
    builtin: true,
    item_props: { item_subtype: 'gem', key_color: 'none', value: 3 },
  },
  {
    id: 'gem_def',
    name: '防御蓝宝石',
    object_type: 'item',
    model_id: 'gem_def',
    tint_color: '#2563eb',
    builtin: true,
    item_props: { item_subtype: 'gem', key_color: 'none', value: 3 },
  },
  {
    id: 'sword',
    name: '骑士铁剑',
    object_type: 'item',
    model_id: 'sword',
    tint_color: '#e2e8f0',
    builtin: true,
    item_props: { item_subtype: 'weapon', key_color: 'none', value: 10 },
  },
  {
    id: 'shield',
    name: '骑士铁盾',
    object_type: 'item',
    model_id: 'shield',
    tint_color: '#94a3b8',
    builtin: true,
    item_props: { item_subtype: 'shield', key_color: 'none', value: 10 },
  },
];

const CHAR_TO_BRUSH_ID: Record<string, string> = {
  '#': 'wall_stone',
  '.': 'floor_slate',
  v: 'stairs_down',
  '^': 'stairs_up',
  Y: 'door_yellow',
  B: 'door_blue',
  R: 'door_red',
  G: 'door_iron',
  g: 'slime_green',
  r: 'slime_red',
  s: 'skeleton',
  b: 'bat',
  k: 'guard',
  W: 'wizard_boss',
  '1': 'key_yellow',
  '2': 'key_blue',
  '3': 'key_red',
  p: 'potion_red',
  P: 'potion_blue',
  a: 'gem_atk',
  d: 'gem_def',
  S: 'sword',
  H: 'shield',
};

const DEFAULT_ASCII_30X30: string[] = [
  '##############################',
  '#1.S.#..................#a..d#',
  '#....#..####.^^^^.####..#S..H#',
  '#.p..Y..1..#......#..2..R.p..#',
  '#....#.....#......#.....#....#',
  '###.####.###..##..###.####.###',
  '#1..s..b...#..Y...#...b..s..2#',
  '#.##.###.#.#......#.#.###.##.#',
  '#.#..1.#.#.#k....k#.#.#.2..#.#',
  '#.#.##.#.#.#......#.#.#.##.#.#',
  '#.#.p..#s..#k.WW.k#..s#.P..#.#',
  '#.#.##.###.#......#.###.##.#.#',
  '#...s....#.#k....k#.#....s...#',
  '###.##.###.#......#.###.##.###',
  '#g..g#...#.#..##..#.#...#b..b#',
  '#..g.B.s.#....ss....#.s.B.b..#',
  '#r..r#...###..##..###...#b..b#',
  '#g..r#.#......##......#.#..b.#',
  '######.#.###..##..###.#.######',
  '#s..p..p.#.R..pP..R.#.3..P..s#',
  '#.##.###.#.##....##.#.###.##.#',
  '#3.1.2.#.#....##....#.#.1..2.#',
  '#2...2.#.####.##.####.#....1.#',
  '######.#.#....##....#.#.######',
  '#a..d#...#.##.##.##.#...#a..d#',
  '#.S..Y.2......1......2..R.S..#',
  '#d..a#....####G#####....#d..H#',
  '#....#..###...vv...###..#....#',
  '#1.p.#......#....#......#.p.1#',
  '##############################',
];

export function formatFloorTag(level: number): string {
  if (level >= 0) {
    return `F${String(level).padStart(2, '0')}`;
  }
  return `B${Math.abs(level)}`;
}

export function formatFloorDisplayName(level: number): string {
  if (level >= 0) {
    return `${String(level).padStart(2, '0')}层`;
  }
  return `地下 ${Math.abs(level)} 层`;
}

export function makeFloorId(level: number, existingIds: Set<string>): string {
  const base =
    level >= 0
      ? `floor_${String(level).padStart(2, '0')}`
      : `floor_b${Math.abs(level)}`;
  if (!existingIds.has(base)) return base;
  let idx = 2;
  while (existingIds.has(`${base}_${idx}`)) idx++;
  return `${base}_${idx}`;
}

export function createDefaultProject(): MagicTowerProjectSource {
  const cells = DEFAULT_ASCII_30X30.map((row) =>
    Array.from(row).map((ch) => CHAR_TO_BRUSH_ID[ch] ?? 'wall_stone')
  );
  const floor1: TowerFloor = {
    floor_id: 'floor_01',
    floor_name: '01层 · 暗影回廊',
    floor_level: 1,
    grid: {
      rows: 30,
      cols: 30,
      tile_size_m: 2.0,
    },
    cells,
    cell_overrides: {},
  };

  return {
    project_format_version: PROJECT_FORMAT_VERSION,
    project_id: 'mt_classic_tower',
    map_version: '1.0.0',
    active_floor_id: floor1.floor_id,
    brushes: DEFAULT_BRUSHES.map((b) => ({ ...b })),
    floors: [floor1],
    updated_at: '2026-12-02T00:00:00.000Z',
  };
}

function findBestStairLandingCell(
  targetFloor: TowerFloor,
  brushMap: Map<string, CustomBrush>,
  preferredDirection: 'up' | 'down',
  fallbackHint: { row: number; col: number }
): { row: number; col: number } {
  const { rows, cols } = targetFloor.grid;
  // 1. Prefer opposite-direction stair on the target floor
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const b = brushMap.get(targetFloor.cells[r]?.[c]);
      if (b?.object_type !== 'stairs') continue;
      const ov = targetFloor.cell_overrides[cellKey(r, c)];
      const dir = ov?.stairs_props?.direction ?? b.stairs_props?.direction ?? (b.model_id === 'stairs_up' ? 'up' : 'down');
      if (dir === preferredDirection) {
        return { row: r, col: c };
      }
    }
  }
  // 2. Fallback hint clamped inside target floor if walkable
  const clampedR = Math.max(0, Math.min(rows - 1, fallbackHint.row));
  const clampedC = Math.max(0, Math.min(cols - 1, fallbackHint.col));
  const hintBrush = brushMap.get(targetFloor.cells[clampedR]?.[clampedC]);
  if (hintBrush && hintBrush.object_type !== 'wall') {
    return { row: clampedR, col: clampedC };
  }
  // 3. Nearest walkable cell on target floor
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const b = brushMap.get(targetFloor.cells[r]?.[c]);
      if (b && b.object_type !== 'wall') {
        return { row: r, col: c };
      }
    }
  }
  return { row: Math.min(1, rows - 1), col: Math.min(1, cols - 1) };
}

export function addFloorAtLevel(
  project: MagicTowerProjectSource,
  targetLevelRaw: number,
  options?: { rows?: number; cols?: number; tileSizeM?: number; floorName?: string }
): MagicTowerProjectSource {
  const targetLevel = Math.max(MIN_FLOOR_LEVEL, Math.min(MAX_FLOOR_LEVEL, Math.round(targetLevelRaw)));
  const usedLevels = new Set(project.floors.map((f) => f.floor_level));
  if (usedLevels.has(targetLevel)) {
    const existing = project.floors.find((f) => f.floor_level === targetLevel);
    if (existing) {
      return {
        ...project,
        active_floor_id: existing.floor_id,
      };
    }
  }

  const active = getActiveFloor(project);
  const rows = Math.max(MIN_GRID_DIM, Math.min(MAX_GRID_DIM, Math.round(options?.rows ?? active.grid.rows)));
  const cols = Math.max(MIN_GRID_DIM, Math.min(MAX_GRID_DIM, Math.round(options?.cols ?? active.grid.cols)));
  const tile_size_m = Number(options?.tileSizeM ?? active.grid.tile_size_m) || 2.0;

  const existingIds = new Set(project.floors.map((f) => f.floor_id));
  const newFloorId = makeFloorId(targetLevel, existingIds);

  const cells: string[][] = [];
  for (let r = 0; r < rows; r++) {
    const rowArr: string[] = [];
    for (let c = 0; c < cols; c++) {
      const isEdge = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
      rowArr.push(isEdge ? 'wall_stone' : 'floor_slate');
    }
    cells.push(rowArr);
  }

  const midCol = Math.floor(cols / 2);
  const downRow = Math.max(1, rows - 3);
  const upRow = Math.min(rows - 2, 2);

  cells[downRow][midCol] = 'stairs_down';
  if (upRow !== downRow) {
    cells[upRow][midCol] = 'stairs_up';
  }

  const sorted = [...project.floors].sort((a, b) => a.floor_level - b.floor_level);
  const lowerNeighbor = [...sorted].reverse().find((f) => f.floor_level < targetLevel);
  const upperNeighbor = sorted.find((f) => f.floor_level > targetLevel);
  const brushMap = buildBrushLookup(project.brushes);

  const newOverrides: TowerFloor['cell_overrides'] = {};
  newOverrides[cellKey(downRow, midCol)] = {
    stairs_props: {
      direction: 'down',
      target_floor: lowerNeighbor
        ? lowerNeighbor.floor_id
        : targetLevel > MIN_FLOOR_LEVEL
        ? makeFloorId(targetLevel - 1, new Set())
        : '',
      target_cell: lowerNeighbor
        ? findBestStairLandingCell(lowerNeighbor, brushMap, 'up', { row: upRow, col: midCol })
        : { row: upRow, col: midCol },
      ...(targetLevel === MIN_FLOOR_LEVEL ? { is_exit: true } : {}),
    },
  };
  if (upRow !== downRow) {
    newOverrides[cellKey(upRow, midCol)] = {
      stairs_props: {
        direction: 'up',
        target_floor: upperNeighbor
          ? upperNeighbor.floor_id
          : targetLevel < MAX_FLOOR_LEVEL
          ? makeFloorId(targetLevel + 1, new Set())
          : '',
        target_cell: upperNeighbor
          ? findBestStairLandingCell(upperNeighbor, brushMap, 'down', { row: downRow, col: midCol })
          : { row: downRow, col: midCol },
        ...(targetLevel === MAX_FLOOR_LEVEL ? { is_exit: true } : {}),
      },
    };
  }

  const newFloor: TowerFloor = {
    floor_id: newFloorId,
    floor_name: options?.floorName?.trim() || `${formatFloorDisplayName(targetLevel)} · 新建楼层`,
    floor_level: targetLevel,
    grid: { rows, cols, tile_size_m },
    cells,
    cell_overrides: newOverrides,
  };

  const nextFloors = [...project.floors, newFloor].sort((a, b) => a.floor_level - b.floor_level);
  return {
    ...project,
    floors: nextFloors,
    active_floor_id: newFloor.floor_id,
    updated_at: new Date().toISOString(),
  };
}

export function addFloorRelative(
  project: MagicTowerProjectSource,
  direction: 'above' | 'below'
): MagicTowerProjectSource {
  const sorted = [...project.floors].sort((a, b) => a.floor_level - b.floor_level);
  const minLevel = sorted[0]?.floor_level ?? 1;
  const maxLevel = sorted[sorted.length - 1]?.floor_level ?? 1;

  const nextLevel = direction === 'above' ? maxLevel + 1 : minLevel - 1;
  if (nextLevel < MIN_FLOOR_LEVEL || nextLevel > MAX_FLOOR_LEVEL) {
    return project;
  }

  return addFloorAtLevel(project, nextLevel);
}

/**
 * 复制当前楼层：
 * 1. 严格限制楼层范围在 00–50 层并保证 floor_id 唯一；
 * 2. 深拷贝全部单格覆盖属性、区域标记、有意隔离区、资源叠加记录与未知字段；
 * 3. 自动重算并修正副本楼梯的 target_floor 与 target_cell，避免指向自身或越级错指原下层；
 *    若原层作为直接相邻下层且存在未创建目标层的上楼楼梯，则同步建立双向安全连接。
 */
export function duplicateActiveFloor(project: MagicTowerProjectSource): MagicTowerProjectSource {
  const active = getActiveFloor(project);
  const usedLevels = new Set(project.floors.map((f) => f.floor_level));

  let nextLevel: number | null = null;
  if (active.floor_level + 1 <= MAX_FLOOR_LEVEL && !usedLevels.has(active.floor_level + 1)) {
    nextLevel = active.floor_level + 1;
  } else {
    const maxLevel = Math.max(...project.floors.map((f) => f.floor_level));
    if (maxLevel + 1 <= MAX_FLOOR_LEVEL && !usedLevels.has(maxLevel + 1)) {
      nextLevel = maxLevel + 1;
    } else {
      for (let lvl = active.floor_level + 1; lvl <= MAX_FLOOR_LEVEL; lvl++) {
        if (!usedLevels.has(lvl)) {
          nextLevel = lvl;
          break;
        }
      }
      if (nextLevel === null) {
        for (let lvl = active.floor_level - 1; lvl >= MIN_FLOOR_LEVEL; lvl--) {
          if (!usedLevels.has(lvl)) {
            nextLevel = lvl;
            break;
          }
        }
      }
    }
  }

  if (nextLevel === null) {
    return project;
  }

  const existingIds = new Set(project.floors.map((f) => f.floor_id));
  const newFloorId = makeFloorId(nextLevel, existingIds);

  const deepCloned = JSON.parse(JSON.stringify(active)) as TowerFloor;
  const existingGimmickIds = new Set<string>();
  for (const fl of project.floors) {
    for (const g of fl.gimmicks ?? []) existingGimmickIds.add(g.id);
  }
  const gimmickIdRemap = new Map<string, string>();
  const clonedGimmicks = Array.isArray(deepCloned.gimmicks)
    ? deepCloned.gimmicks.map((g, idx) => {
        let nextGid = `GMK-${newFloorId}-${String(idx + 1).padStart(3, '0')}`;
        while (existingGimmickIds.has(nextGid)) {
          nextGid = `GMK-${newFloorId}-${String(idx + 1).padStart(3, '0')}_${Math.random().toString(36).slice(2, 5)}`;
        }
        existingGimmickIds.add(nextGid);
        gimmickIdRemap.set(g.id, nextGid);
        return { ...g, id: nextGid };
      })
    : undefined;

  if (clonedGimmicks) {
    for (const g of clonedGimmicks) {
      g.linked_gimmick_refs = (g.linked_gimmick_refs ?? []).map((ref) =>
        ref.floor_id === active.floor_id
          ? {
              ...ref,
              floor_id: newFloorId,
              gimmick_id: gimmickIdRemap.get(ref.gimmick_id) ?? ref.gimmick_id,
            }
          : ref
      );
    }
  }

  const cloned: TowerFloor = {
    ...deepCloned,
    floor_id: newFloorId,
    floor_name: `${formatFloorDisplayName(nextLevel)} · ${active.floor_name.replace(/^\d+层\s*·\s*/, '')} (副本)`,
    floor_level: nextLevel,
    grid: { ...deepCloned.grid },
    cells: deepCloned.cells.map((r) => [...r]),
    cell_overrides: deepCloned.cell_overrides ?? {},
    ...(clonedGimmicks ? { gimmicks: clonedGimmicks } : {}),
  };

  const brushMap = buildBrushLookup(project.brushes);
  const allWithClone = [...project.floors, cloned].sort((a, b) => a.floor_level - b.floor_level);
  const lowerNeighbor = [...allWithClone].reverse().find((f) => f.floor_level < nextLevel);
  const upperNeighbor = allWithClone.find((f) => f.floor_level > nextLevel);

  let firstClonedDownCell: { row: number; col: number } | null = null;
  const { rows, cols } = cloned.grid;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const b = brushMap.get(cloned.cells[r]?.[c]);
      if (b?.object_type !== 'stairs') continue;
      const ck = cellKey(r, c);
      const existingOv = cloned.cell_overrides[ck] ?? {};
      const baseProps = existingOv.stairs_props ?? b.stairs_props;
      const dir = baseProps?.direction ?? (b.model_id === 'stairs_up' ? 'up' : 'down');

      if (dir === 'down') {
        if (!firstClonedDownCell) firstClonedDownCell = { row: r, col: c };
        const targetFloorId = lowerNeighbor
          ? lowerNeighbor.floor_id
          : nextLevel > MIN_FLOOR_LEVEL
          ? makeFloorId(nextLevel - 1, new Set())
          : '';
        const targetCell = lowerNeighbor
          ? findBestStairLandingCell(lowerNeighbor, brushMap, 'up', baseProps?.target_cell ?? { row: r, col: c })
          : baseProps?.target_cell ?? { row: r, col: c };
        cloned.cell_overrides[ck] = {
          ...existingOv,
          stairs_props: {
            ...baseProps,
            direction: 'down',
            target_floor: targetFloorId,
            target_cell: targetCell,
          },
        };
      } else {
        const targetFloorId = upperNeighbor
          ? upperNeighbor.floor_id
          : nextLevel < MAX_FLOOR_LEVEL
          ? makeFloorId(nextLevel + 1, new Set())
          : '';
        const targetCell = upperNeighbor
          ? findBestStairLandingCell(upperNeighbor, brushMap, 'down', baseProps?.target_cell ?? { row: r, col: c })
          : baseProps?.target_cell ?? { row: r, col: c };
        cloned.cell_overrides[ck] = {
          ...existingOv,
          stairs_props: {
            ...baseProps,
            direction: 'up',
            target_floor: targetFloorId,
            target_cell: targetCell,
          },
        };
      }
    }
  }

  // Update active floor's up-stairs if cloned sits immediately above active and active's up-stair pointed to a placeholder/nonexistent floor
  const existingFloorIdSet = new Set(project.floors.map((f) => f.floor_id));
  const updatedFloors = project.floors.map((fl) => {
    if (fl.floor_id !== active.floor_id || lowerNeighbor?.floor_id !== active.floor_id) {
      return fl;
    }
    let modified = false;
    const nextOverrides = { ...fl.cell_overrides };
    for (let r = 0; r < fl.grid.rows; r++) {
      for (let c = 0; c < fl.grid.cols; c++) {
        const b = brushMap.get(fl.cells[r]?.[c]);
        if (b?.object_type !== 'stairs') continue;
        const ck = cellKey(r, c);
        const ov = nextOverrides[ck];
        const sp = ov?.stairs_props ?? b.stairs_props;
        const dir = sp?.direction ?? (b.model_id === 'stairs_up' ? 'up' : 'down');
        if (dir !== 'up') continue;
        const prevTarget = sp?.target_floor?.trim() ?? '';
        const targetMissing = !prevTarget || !existingFloorIdSet.has(prevTarget) || prevTarget === cloned.floor_id;
        if (targetMissing) {
          modified = true;
          nextOverrides[ck] = {
            ...(ov ?? {}),
            stairs_props: {
              ...(sp ?? { direction: 'up', target_floor: cloned.floor_id, target_cell: { row: r, col: c } }),
              direction: 'up',
              target_floor: cloned.floor_id,
              target_cell: firstClonedDownCell ?? sp?.target_cell ?? { row: r, col: c },
            },
          };
        }
      }
    }
    return modified ? { ...fl, cell_overrides: nextOverrides } : fl;
  });

  return {
    ...project,
    floors: [...updatedFloors, cloned].sort((a, b) => a.floor_level - b.floor_level),
    active_floor_id: cloned.floor_id,
    updated_at: new Date().toISOString(),
  };
}

/**
 * 复制当前楼层到指定目标层号 (00–50)：
 * - 若目标层尚不存在，则在目标层号新建副本并自动维护上下楼梯邻接；
 * - 若目标层已存在，则保留目标层 floor_id（避免已有楼层引用断链）或同步替换内容并切换到目标层。
 */
export function duplicateFloorToLevel(
  project: MagicTowerProjectSource,
  targetLevelRaw: number
): MagicTowerProjectSource {
  const active = getActiveFloor(project);
  const targetLevel = Math.max(MIN_FLOOR_LEVEL, Math.min(MAX_FLOOR_LEVEL, Math.round(targetLevelRaw)));
  if (targetLevel === active.floor_level) {
    return project;
  }

  const existingTarget = project.floors.find((f) => f.floor_level === targetLevel);
  const existingIds = new Set(
    project.floors.filter((f) => f.floor_level !== targetLevel).map((f) => f.floor_id)
  );
  const newFloorId = existingTarget ? existingTarget.floor_id : makeFloorId(targetLevel, existingIds);

  const deepCloned = JSON.parse(JSON.stringify(active)) as TowerFloor;
  const existingGimmickIds = new Set<string>();
  for (const fl of project.floors) {
    if (fl.floor_level === targetLevel) continue;
    for (const g of fl.gimmicks ?? []) existingGimmickIds.add(g.id);
  }
  const gimmickIdRemap = new Map<string, string>();
  const clonedGimmicks = Array.isArray(deepCloned.gimmicks)
    ? deepCloned.gimmicks.map((g, idx) => {
        let nextGid = `GMK-${newFloorId}-${String(idx + 1).padStart(3, '0')}`;
        while (existingGimmickIds.has(nextGid)) {
          nextGid = `GMK-${newFloorId}-${String(idx + 1).padStart(3, '0')}_${Math.random().toString(36).slice(2, 5)}`;
        }
        existingGimmickIds.add(nextGid);
        gimmickIdRemap.set(g.id, nextGid);
        return { ...g, id: nextGid };
      })
    : undefined;

  if (clonedGimmicks) {
    for (const g of clonedGimmicks) {
      g.linked_gimmick_refs = (g.linked_gimmick_refs ?? []).map((ref) =>
        ref.floor_id === active.floor_id
          ? {
              ...ref,
              floor_id: newFloorId,
              gimmick_id: gimmickIdRemap.get(ref.gimmick_id) ?? ref.gimmick_id,
            }
          : ref
      );
    }
  }

  const cloned: TowerFloor = {
    ...deepCloned,
    floor_id: newFloorId,
    floor_name: `${formatFloorDisplayName(targetLevel)} · ${active.floor_name.replace(/^\d+层\s*·\s*/, '')} (副本)`,
    floor_level: targetLevel,
    grid: { ...deepCloned.grid },
    cells: deepCloned.cells.map((r) => [...r]),
    cell_overrides: deepCloned.cell_overrides ?? {},
    ...(clonedGimmicks ? { gimmicks: clonedGimmicks } : {}),
  };

  const brushMap = buildBrushLookup(project.brushes);
  const remainingFloors = project.floors.filter((f) => f.floor_level !== targetLevel);
  const allWithClone = [...remainingFloors, cloned].sort((a, b) => a.floor_level - b.floor_level);
  const lowerNeighbor = [...allWithClone].reverse().find((f) => f.floor_level < targetLevel);
  const upperNeighbor = allWithClone.find((f) => f.floor_level > targetLevel);

  let firstClonedDownCell: { row: number; col: number } | null = null;
  const { rows, cols } = cloned.grid;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const b = brushMap.get(cloned.cells[r]?.[c]);
      if (b?.object_type !== 'stairs') continue;
      const ck = cellKey(r, c);
      const existingOv = cloned.cell_overrides[ck] ?? {};
      const baseProps = existingOv.stairs_props ?? b.stairs_props;
      const dir = baseProps?.direction ?? (b.model_id === 'stairs_up' ? 'up' : 'down');

      if (dir === 'down') {
        if (!firstClonedDownCell) firstClonedDownCell = { row: r, col: c };
        const targetFloorId = lowerNeighbor
          ? lowerNeighbor.floor_id
          : targetLevel > MIN_FLOOR_LEVEL
          ? makeFloorId(targetLevel - 1, new Set())
          : '';
        const targetCell = lowerNeighbor
          ? findBestStairLandingCell(lowerNeighbor, brushMap, 'up', baseProps?.target_cell ?? { row: r, col: c })
          : baseProps?.target_cell ?? { row: r, col: c };
        cloned.cell_overrides[ck] = {
          ...existingOv,
          stairs_props: {
            ...baseProps,
            direction: 'down',
            target_floor: targetFloorId,
            target_cell: targetCell,
          },
        };
      } else {
        const targetFloorId = upperNeighbor
          ? upperNeighbor.floor_id
          : targetLevel < MAX_FLOOR_LEVEL
          ? makeFloorId(targetLevel + 1, new Set())
          : '';
        const targetCell = upperNeighbor
          ? findBestStairLandingCell(upperNeighbor, brushMap, 'down', baseProps?.target_cell ?? { row: r, col: c })
          : baseProps?.target_cell ?? { row: r, col: c };
        cloned.cell_overrides[ck] = {
          ...existingOv,
          stairs_props: {
            ...baseProps,
            direction: 'up',
            target_floor: targetFloorId,
            target_cell: targetCell,
          },
        };
      }
    }
  }

  const existingFloorIdSet = new Set(remainingFloors.map((f) => f.floor_id));
  const updatedFloors = remainingFloors.map((fl) => {
    if (fl.floor_id !== active.floor_id || lowerNeighbor?.floor_id !== active.floor_id) {
      return fl;
    }
    let modified = false;
    const nextOverrides = { ...fl.cell_overrides };
    for (let r = 0; r < fl.grid.rows; r++) {
      for (let c = 0; c < fl.grid.cols; c++) {
        const b = brushMap.get(fl.cells[r]?.[c]);
        if (b?.object_type !== 'stairs') continue;
        const ck = cellKey(r, c);
        const ov = nextOverrides[ck];
        const sp = ov?.stairs_props ?? b.stairs_props;
        const dir = sp?.direction ?? (b.model_id === 'stairs_up' ? 'up' : 'down');
        if (dir !== 'up') continue;
        const prevTarget = sp?.target_floor?.trim() ?? '';
        const targetMissing = !prevTarget || !existingFloorIdSet.has(prevTarget) || prevTarget === cloned.floor_id;
        if (targetMissing) {
          modified = true;
          nextOverrides[ck] = {
            ...(ov ?? {}),
            stairs_props: {
              ...(sp ?? { direction: 'up', target_floor: cloned.floor_id, target_cell: { row: r, col: c } }),
              direction: 'up',
              target_floor: cloned.floor_id,
              target_cell: firstClonedDownCell ?? sp?.target_cell ?? { row: r, col: c },
            },
          };
        }
      }
    }
    return modified ? { ...fl, cell_overrides: nextOverrides } : fl;
  });

  return {
    ...project,
    floors: [...updatedFloors, cloned].sort((a, b) => a.floor_level - b.floor_level),
    active_floor_id: cloned.floor_id,
    updated_at: new Date().toISOString(),
  };
}

export function deleteFloor(project: MagicTowerProjectSource, floorId: string): MagicTowerProjectSource {
  if (project.floors.length <= 1) return project;
  const remaining = project.floors.filter((f) => f.floor_id !== floorId);
  const nextActive =
    project.active_floor_id === floorId ? remaining[0].floor_id : project.active_floor_id;
  return {
    ...project,
    floors: remaining,
    active_floor_id: nextActive,
    updated_at: new Date().toISOString(),
  };
}

export function updateFloorInProject(
  project: MagicTowerProjectSource,
  floorId: string,
  updater: (floor: TowerFloor) => TowerFloor
): MagicTowerProjectSource {
  return {
    ...project,
    floors: project.floors.map((f) => (f.floor_id === floorId ? updater(f) : f)),
    updated_at: new Date().toISOString(),
  };
}

export function resizeFloorGrid(
  project: MagicTowerProjectSource,
  floorId: string,
  nextRowsRaw: number,
  nextColsRaw: number,
  sealPerimeter: boolean
): MagicTowerProjectSource {
  const rows = Math.max(MIN_GRID_DIM, Math.min(MAX_GRID_DIM, Math.round(nextRowsRaw)));
  const cols = Math.max(MIN_GRID_DIM, Math.min(MAX_GRID_DIM, Math.round(nextColsRaw)));

  const updatedTarget = updateFloorInProject(project, floorId, (floor) => {
    const cells: string[][] = [];
    for (let r = 0; r < rows; r++) {
      const rowArr: string[] = [];
      for (let c = 0; c < cols; c++) {
        const isEdge = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
        if (sealPerimeter && isEdge) {
          rowArr.push('wall_stone');
        } else if (r < floor.grid.rows && c < floor.grid.cols) {
          const existing = floor.cells[r][c];
          if (
            sealPerimeter &&
            existing === 'wall_stone' &&
            (r === floor.grid.rows - 1 || c === floor.grid.cols - 1) &&
            !isEdge
          ) {
            rowArr.push('floor_slate');
          } else {
            rowArr.push(existing);
          }
        } else {
          rowArr.push(isEdge ? 'wall_stone' : 'floor_slate');
        }
      }
      cells.push(rowArr);
    }

    const inBounds = (k: string): boolean => {
      const m = /^r(\d+)_c(\d+)$/.exec(k);
      if (!m) return false;
      return Number(m[1]) < rows && Number(m[2]) < cols;
    };

    const nextOverrides: TowerFloor['cell_overrides'] = {};
    for (const [k, v] of Object.entries(floor.cell_overrides)) {
      if (inBounds(k)) nextOverrides[k] = v;
    }

    const nextZones = floor.zone_cells
      ? Object.fromEntries(Object.entries(floor.zone_cells).filter(([k]) => inBounds(k)))
      : undefined;

    const nextIntentional = floor.intentional_unreachable_cells
      ? floor.intentional_unreachable_cells.filter(inBounds)
      : undefined;

    const nextExtras = floor.extra_placements
      ? Object.fromEntries(Object.entries(floor.extra_placements).filter(([k]) => inBounds(k)))
      : undefined;

    const nextGimmicks = floor.gimmicks
      ? floor.gimmicks
          .filter((g) => g.row >= 0 && g.row < rows && g.col >= 0 && g.col < cols)
          .map((g) => ({
            ...g,
            affected_cells: (g.affected_cells ?? []).filter(
              (pt) => pt.row >= 0 && pt.row < rows && pt.col >= 0 && pt.col < cols
            ),
          }))
      : undefined;

    return {
      ...floor,
      grid: { ...floor.grid, rows, cols },
      cells,
      cell_overrides: nextOverrides,
      ...(nextZones ? { zone_cells: nextZones } : {}),
      ...(nextIntentional ? { intentional_unreachable_cells: nextIntentional } : {}),
      ...(nextExtras ? { extra_placements: nextExtras } : {}),
      ...(nextGimmicks ? { gimmicks: nextGimmicks } : {}),
    };
  });

  // Sync any stairs across all floors pointing into the resized floor if their target_cell is now out of bounds
  const resizedFloor = updatedTarget.floors.find((f) => f.floor_id === floorId);
  if (!resizedFloor) return updatedTarget;
  const brushMap = buildBrushLookup(updatedTarget.brushes);
  return {
    ...updatedTarget,
    floors: updatedTarget.floors.map((fl) => {
      let changed = false;
      const nextOvs = { ...fl.cell_overrides };
      for (let r = 0; r < fl.grid.rows; r++) {
        for (let c = 0; c < fl.grid.cols; c++) {
          const b = brushMap.get(fl.cells[r]?.[c]);
          if (b?.object_type !== 'stairs') continue;
          const ck = cellKey(r, c);
          const ov = nextOvs[ck];
          const sp = ov?.stairs_props ?? b.stairs_props;
          if (!sp || sp.target_floor !== floorId) continue;
          const tr = sp.target_cell?.row ?? -1;
          const tc = sp.target_cell?.col ?? -1;
          if (tr < 0 || tc < 0 || tr >= rows || tc >= cols) {
            const prefDir = sp.direction === 'up' ? 'down' : 'up';
            const snapped = findBestStairLandingCell(resizedFloor, brushMap, prefDir, {
              row: Math.min(r, rows - 1),
              col: Math.min(c, cols - 1),
            });
            changed = true;
            nextOvs[ck] = {
              ...(ov ?? {}),
              stairs_props: {
                ...sp,
                target_cell: snapped,
              },
            };
          }
        }
      }
      return changed ? { ...fl, cell_overrides: nextOvs } : fl;
    }),
  };
}

export function buildBrushLookup(brushes: CustomBrush[]): Map<string, CustomBrush> {
  const map = new Map<string, CustomBrush>();
  for (const b of brushes) {
    map.set(b.id, b);
  }
  return map;
}

export function isWallBrush(brush: CustomBrush | undefined): boolean {
  return !brush || brush.object_type === 'wall';
}

export function computeDoorRotationY(
  cells: string[][],
  brushMap: Map<string, CustomBrush>,
  row: number,
  col: number,
  rows: number,
  cols: number
): number {
  const nWall = row > 0 && isWallBrush(brushMap.get(cells[row - 1][col]));
  const sWall = row < rows - 1 && isWallBrush(brushMap.get(cells[row + 1][col]));
  const wWall = col > 0 && isWallBrush(brushMap.get(cells[row][col - 1]));
  const eWall = col < cols - 1 && isWallBrush(brushMap.get(cells[row][col + 1]));
  const verticalCorridor = nWall && sWall && !(wWall && eWall);
  return verticalCorridor ? Number((Math.PI / 2).toFixed(4)) : 0;
}

export function buildRuntimeExport(
  project: MagicTowerProjectSource,
  targetFloorId?: string,
  databases?: WorkbenchDatabases
): {
  runtime: MagicTowerRuntimeExport;
  jsonText: string;
  fingerprint: string;
} {
  const floor =
    (targetFloorId ? project.floors.find((f) => f.floor_id === targetFloorId) : undefined) ??
    getActiveFloor(project);

  const { rows, cols, tile_size_m } = floor.grid;
  const brushMap = buildBrushLookup(project.brushes);
  const entities: RuntimeEntity[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const brushId = floor.cells[r][c];
      const brush = brushMap.get(brushId);
      if (!brush || brush.object_type === 'wall' || brush.object_type === 'floor') {
        continue;
      }

      const ck = cellKey(r, c);
      const override = floor.cell_overrides[ck];
      const resolved = resolveCellEffectiveData(brush, override, databases);
      const glbNodeName = buildGlbNodeName(brush.object_type, brush.id, r, c);
      const id = `${brush.object_type}_r${String(r).padStart(2, '0')}_c${String(c).padStart(2, '0')}`;
      const worldPos = cellToWorld(r, c, rows, cols, tile_size_m);
      const rotationY =
        brush.object_type === 'door'
          ? computeDoorRotationY(floor.cells, brushMap, r, c, rows, cols)
          : 0;

      const zoneTag = override?.zone_tag ?? floor.zone_cells?.[ck];

      const entity: RuntimeEntity = {
        id,
        glb_node_name: glbNodeName,
        brush_id: brush.id,
        ...(resolved.refId ? { ref_id: resolved.refId } : {}),
        custom_name: resolved.name,
        model_id: resolved.modelId,
        object_type: brush.object_type,
        ...(zoneTag ? { zone_tag: zoneTag } : {}),
        cell: { row: r, col: c },
        world_position: worldPos,
        rotation_y_rad: rotationY,
      };

      if (brush.object_type === 'door') {
        entity.door_props = override?.door_props ??
          brush.door_props ?? { lock_type: 'yellow', required_key_id: 'key_yellow', locked: true };
      } else if (brush.object_type === 'stairs') {
        entity.stairs_props = override?.stairs_props ??
          brush.stairs_props ?? {
            direction: brush.model_id === 'stairs_up' ? 'up' : 'down',
            target_floor: brush.model_id === 'stairs_up' ? 'floor_02' : 'floor_00',
            target_cell: { row: r, col: c },
          };
      } else if (brush.object_type === 'monster') {
        entity.monster_props = resolved.monsterProps ?? { hp: 50, atk: 20, def: 2, gold: 5 };
      } else if (brush.object_type === 'item') {
        entity.item_props = resolved.itemProps ?? { item_subtype: 'potion', key_color: 'none', value: 100 };
      }

      entities.push(entity);
    }
  }

  entities.sort((a, b) => {
    if (a.cell.row !== b.cell.row) return a.cell.row - b.cell.row;
    if (a.cell.col !== b.cell.col) return a.cell.col - b.cell.col;
    return a.id.localeCompare(b.id);
  });

  const brushCatalog = [...project.brushes]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((b) => ({
      id: b.id,
      name: b.name,
      object_type: b.object_type,
      model_id: normalizeModelId(b.model_id),
      tint_color: b.tint_color,
    }));

  const runtime: MagicTowerRuntimeExport = {
    schema_version: SCHEMA_VERSION,
    project_id: project.project_id,
    map_name: floor.floor_name,
    map_version: project.map_version,
    floor_id: floor.floor_id,
    grid: {
      rows,
      cols,
      tile_size_m,
    },
    coordinate_system: {
      up_axis: '+Y',
      handedness: 'right-handed',
      origin: 'grid_center_y0',
      cell_to_world_formula: 'x = (col + 0.5 - cols / 2) * tile_size_m; y = 0; z = (row + 0.5 - rows / 2) * tile_size_m',
      world_to_cell_formula: 'col = floor(x / tile_size_m + cols / 2); row = floor(z / tile_size_m + rows / 2)',
    },
    glb_hierarchy: {
      root_node: 'MT_MapRoot',
      static_group: 'MT_Static',
      static_floor_node: 'MT_Static_Floor',
      static_walls_node: 'MT_Static_Walls',
      placeholders_group: 'MT_Placeholders',
      layer_groups: {
        door: 'MT_Doors',
        stairs: 'MT_Stairs',
        monster: 'MT_Monsters',
        item: 'MT_Items',
      },
    },
    brush_catalog: brushCatalog,
    layout_matrix: floor.cells.map((row) => [...row]),
    entities,
  };

  const jsonText = JSON.stringify(runtime, null, 2);
  const fingerprint = computeDeterministicHash(jsonText);
  return { runtime, jsonText, fingerprint };
}

function mergeMissingBuiltinBrushes(brushes: CustomBrush[]): CustomBrush[] {
  const existingIds = new Set(brushes.map((b) => b.id));
  const missing = DEFAULT_BRUSHES.filter((db) => !existingIds.has(db.id)).map((b) => ({ ...b }));
  return [...brushes, ...missing];
}

export function parseProjectSourceFile(rawJson: string): MagicTowerProjectSource {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('项目文件格式无效：根节点必须是 JSON 对象');
  }
  if (!Array.isArray(parsed.brushes) || parsed.brushes.length === 0) {
    throw new Error('项目文件缺少 brushes 画笔定义');
  }

  // v1.1.0 multi-floor format
  if (Array.isArray(parsed.floors) && parsed.floors.length > 0) {
    const floors = (parsed.floors as TowerFloor[]).map((f, idx) => {
      if (
        !f.grid ||
        f.grid.rows < MIN_GRID_DIM ||
        f.grid.rows > MAX_GRID_DIM ||
        f.grid.cols < MIN_GRID_DIM ||
        f.grid.cols > MAX_GRID_DIM
      ) {
        throw new Error(`楼层 ${f.floor_id || idx} 尺寸超出 ${MIN_GRID_DIM}×${MIN_GRID_DIM} 至 ${MAX_GRID_DIM}×${MAX_GRID_DIM} 范围`);
      }
      return {
        ...f,
        floor_id: f.floor_id || `floor_${String(idx + 1).padStart(2, '0')}`,
        floor_name: f.floor_name || `第 ${idx + 1} 层`,
        floor_level: typeof f.floor_level === 'number' ? f.floor_level : idx + 1,
        grid: {
          ...f.grid,
          rows: f.grid.rows,
          cols: f.grid.cols,
          tile_size_m: Number(f.grid.tile_size_m) || 2.0,
        },
        cells: f.cells,
        cell_overrides: f.cell_overrides ?? {},
      };
    });

    const normalizedBrushes = mergeMissingBuiltinBrushes(
      (parsed.brushes as CustomBrush[]).map((b) => ({
        ...b,
        model_id: normalizeModelId(String(b.model_id)),
      }))
    );

    return {
      ...parsed,
      project_format_version: String(parsed.project_format_version ?? PROJECT_FORMAT_VERSION),
      project_id: String(parsed.project_id ?? 'mt_imported_tower'),
      map_version: String(parsed.map_version ?? '1.0.0'),
      active_floor_id: String(parsed.active_floor_id ?? floors[0].floor_id),
      brushes: normalizedBrushes,
      floors: floors.sort((a, b) => a.floor_level - b.floor_level),
      updated_at: String(parsed.updated_at ?? new Date().toISOString()),
    };
  }

  // Backward compatibility: v1.0.0 single-floor format
  const legacyGrid = parsed.grid as { rows: number; cols: number; tile_size_m?: number } | undefined;
  if (!legacyGrid || typeof legacyGrid.rows !== 'number' || typeof legacyGrid.cols !== 'number') {
    throw new Error('项目文件缺少有效的 grid 或 floors 配置');
  }
  if (!Array.isArray(parsed.cells) || parsed.cells.length !== legacyGrid.rows) {
    throw new Error('项目文件 cells 行数与 grid.rows 不匹配');
  }

  const singleFloor: TowerFloor = {
    floor_id: String(parsed.floor_id ?? 'floor_01'),
    floor_name: String(parsed.map_name ?? '第 1 层'),
    floor_level: 1,
    grid: {
      rows: legacyGrid.rows,
      cols: legacyGrid.cols,
      tile_size_m: Number(legacyGrid.tile_size_m) || 2.0,
    },
    cells: parsed.cells as string[][],
    cell_overrides: (parsed.cell_overrides as TowerFloor['cell_overrides']) ?? {},
  };

  const normalizedLegacyBrushes = mergeMissingBuiltinBrushes(
    (parsed.brushes as CustomBrush[]).map((b) => ({
      ...b,
      model_id: normalizeModelId(String(b.model_id)),
    }))
  );

  return {
    project_format_version: PROJECT_FORMAT_VERSION,
    project_id: String(parsed.project_id ?? 'mt_imported_tower'),
    map_version: String(parsed.map_version ?? '1.0.0'),
    active_floor_id: singleFloor.floor_id,
    brushes: normalizedLegacyBrushes,
    floors: [singleFloor],
    updated_at: String(parsed.updated_at ?? new Date().toISOString()),
  };
}
