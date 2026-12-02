import {
  buildGlbNodeName,
  cellKey,
  cellToWorld,
  computeDeterministicHash,
  CustomBrush,
  getActiveFloor,
  MagicTowerProjectSource,
  MagicTowerRuntimeExport,
  MAX_GRID_DIM,
  MIN_GRID_DIM,
  normalizeModelId,
  PROJECT_FORMAT_VERSION,
  RuntimeEntity,
  SCHEMA_VERSION,
  TowerFloor,
} from './magicTowerSchema';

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
    name: '骷髅士兵',
    object_type: 'monster',
    model_id: 'skeleton',
    tint_color: '#e2e8f0',
    builtin: true,
    monster_props: { hp: 110, atk: 35, def: 5, gold: 8 },
  },
  {
    id: 'bat',
    name: '吸血蝙蝠',
    object_type: 'monster',
    model_id: 'bat',
    tint_color: '#a855f7',
    builtin: true,
    monster_props: { hp: 100, atk: 30, def: 8, gold: 7 },
  },
  {
    id: 'guard',
    name: '重甲守卫',
    object_type: 'monster',
    model_id: 'guard',
    tint_color: '#cbd5e1',
    builtin: true,
    monster_props: { hp: 450, atk: 120, def: 45, gold: 25 },
  },
  {
    id: 'wizard_boss',
    name: '暗黑巫师 (Boss)',
    object_type: 'monster',
    model_id: 'wizard_boss',
    tint_color: '#c084fc',
    builtin: true,
    monster_props: { hp: 1200, atk: 220, def: 80, gold: 150 },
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
    id: 'chest',
    name: '宝箱',
    object_type: 'item',
    model_id: 'chest',
    tint_color: '#f59e0b',
    builtin: true,
    item_props: { item_subtype: 'chest', key_color: 'none', value: 100 },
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
  return level >= 1 ? `F${level}` : `B${Math.abs(level - 1)}`;
}

function makeFloorId(level: number, existingIds: Set<string>): string {
  const base = level >= 1 ? `floor_${String(level).padStart(2, '0')}` : `floor_b${Math.abs(level - 1)}`;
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
    floor_name: '第 1 层 · 暗影回廊',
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

export function addFloorRelative(
  project: MagicTowerProjectSource,
  direction: 'above' | 'below'
): MagicTowerProjectSource {
  const active = getActiveFloor(project);
  const sorted = [...project.floors].sort((a, b) => a.floor_level - b.floor_level);
  const minLevel = sorted[0]?.floor_level ?? 1;
  const maxLevel = sorted[sorted.length - 1]?.floor_level ?? 1;

  const nextLevel = direction === 'above' ? maxLevel + 1 : minLevel - 1;
  const existingIds = new Set(project.floors.map((f) => f.floor_id));
  const newFloorId = makeFloorId(nextLevel, existingIds);

  const { rows, cols, tile_size_m } = active.grid;
  const cells: string[][] = [];
  for (let r = 0; r < rows; r++) {
    const rowArr: string[] = [];
    for (let c = 0; c < cols; c++) {
      const isEdge = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
      rowArr.push(isEdge ? 'wall_stone' : 'floor_slate');
    }
    cells.push(rowArr);
  }

  // Place starter down & up stairs with auto-linked target_floor
  const midCol = Math.floor(cols / 2);
  const downRow = Math.max(1, rows - 3);
  const upRow = Math.min(rows - 2, 2);

  cells[downRow][midCol] = 'stairs_down';
  cells[upRow][midCol] = 'stairs_up';

  const neighborFloor =
    direction === 'above' ? sorted[sorted.length - 1] : sorted[0];

  const newOverrides: Record<string, { stairs_props?: { direction: 'down' | 'up'; target_floor: string; target_cell: { row: number; col: number } } }> = {};

  if (direction === 'above') {
    newOverrides[cellKey(downRow, midCol)] = {
      stairs_props: {
        direction: 'down',
        target_floor: neighborFloor.floor_id,
        target_cell: { row: upRow, col: midCol },
      },
    };
    newOverrides[cellKey(upRow, midCol)] = {
      stairs_props: {
        direction: 'up',
        target_floor: `floor_${String(nextLevel + 1).padStart(2, '0')}`,
        target_cell: { row: downRow, col: midCol },
      },
    };
  } else {
    newOverrides[cellKey(upRow, midCol)] = {
      stairs_props: {
        direction: 'up',
        target_floor: neighborFloor.floor_id,
        target_cell: { row: downRow, col: midCol },
      },
    };
    newOverrides[cellKey(downRow, midCol)] = {
      stairs_props: {
        direction: 'down',
        target_floor: `floor_b${Math.abs(nextLevel - 2)}`,
        target_cell: { row: upRow, col: midCol },
      },
    };
  }

  const labelPrefix = nextLevel >= 1 ? `第 ${nextLevel} 层` : `地下 ${Math.abs(nextLevel - 1)} 层`;
  const newFloor: TowerFloor = {
    floor_id: newFloorId,
    floor_name: `${labelPrefix} · 新建楼层`,
    floor_level: nextLevel,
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

export function duplicateActiveFloor(project: MagicTowerProjectSource): MagicTowerProjectSource {
  const active = getActiveFloor(project);
  const maxLevel = Math.max(...project.floors.map((f) => f.floor_level));
  const nextLevel = maxLevel + 1;
  const existingIds = new Set(project.floors.map((f) => f.floor_id));
  const newFloorId = makeFloorId(nextLevel, existingIds);

  const cloned: TowerFloor = {
    floor_id: newFloorId,
    floor_name: `${active.floor_name} (副本)`,
    floor_level: nextLevel,
    grid: { ...active.grid },
    cells: active.cells.map((r) => [...r]),
    cell_overrides: JSON.parse(JSON.stringify(active.cell_overrides)),
  };

  return {
    ...project,
    floors: [...project.floors, cloned].sort((a, b) => a.floor_level - b.floor_level),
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

  return updateFloorInProject(project, floorId, (floor) => {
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

    const nextOverrides: TowerFloor['cell_overrides'] = {};
    for (const [k, v] of Object.entries(floor.cell_overrides)) {
      const m = /^r(\d+)_c(\d+)$/.exec(k);
      if (!m) continue;
      const r = Number(m[1]);
      const c = Number(m[2]);
      if (r < rows && c < cols) {
        nextOverrides[k] = v;
      }
    }

    return {
      ...floor,
      grid: { ...floor.grid, rows, cols },
      cells,
      cell_overrides: nextOverrides,
    };
  });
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
  targetFloorId?: string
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

      const override = floor.cell_overrides[cellKey(r, c)];
      const customName = override?.custom_name?.trim() || brush.name;
      const glbNodeName = buildGlbNodeName(brush.object_type, brush.id, r, c);
      const id = `${brush.object_type}_r${String(r).padStart(2, '0')}_c${String(c).padStart(2, '0')}`;
      const worldPos = cellToWorld(r, c, rows, cols, tile_size_m);
      const rotationY =
        brush.object_type === 'door'
          ? computeDoorRotationY(floor.cells, brushMap, r, c, rows, cols)
          : 0;

      const entity: RuntimeEntity = {
        id,
        glb_node_name: glbNodeName,
        brush_id: brush.id,
        custom_name: customName,
        model_id: normalizeModelId(brush.model_id),
        object_type: brush.object_type,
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
        entity.monster_props = override?.monster_props ??
          brush.monster_props ?? { hp: 50, atk: 20, def: 2, gold: 5 };
      } else if (brush.object_type === 'item') {
        entity.item_props = override?.item_props ??
          brush.item_props ?? { item_subtype: 'potion', key_color: 'none', value: 100 };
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
        floor_id: f.floor_id || `floor_${String(idx + 1).padStart(2, '0')}`,
        floor_name: f.floor_name || `第 ${idx + 1} 层`,
        floor_level: typeof f.floor_level === 'number' ? f.floor_level : idx + 1,
        grid: {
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
