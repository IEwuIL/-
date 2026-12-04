import {
  cellKey,
  CellMonsterTactical,
  FloorGimmick,
  GIMMICK_KIND_CATALOG,
  GimmickKind,
  GridDirection,
  MonsterTacticalRelationKind,
  SpecialWallKind,
  TowerFloor,
} from '../schema/magicTowerSchema';
import {
  CombatAndSkillDesignDoc,
  CthulhuAbyssProject,
  DesignDocStatus,
  DesignNoteEntry,
  FloorMapStatePreset,
  GimmickLinkEdge,
  GimmickLinkRelationType,
  HazardZoneWaveSpec,
  MapStateDeltaAction,
  MapStateTileDelta,
  MazeRoomRegion,
  ProjectPuzzleDesignData,
  PuzzleDesignSpec,
  RoomAreaConnection,
  RoomCameraView,
  RoomCategory,
  SpecialAreaGroup,
} from './types';

export const DESIGN_STATUS_LABELS: Record<DesignDocStatus, { label: string; colorClass: string }> = {
  confirmed: { label: '已确定', colorClass: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' },
  to_discuss: { label: '待讨论', colorClass: 'bg-amber-500/15 border-amber-500/40 text-amber-300' },
  to_complete: { label: '待补充', colorClass: 'bg-sky-500/15 border-sky-500/40 text-sky-300' },
  deprecated: { label: '已废弃', colorClass: 'bg-slate-600/20 border-slate-500/40 text-slate-400' },
};

export const ROOM_CATEGORY_LABELS: Record<RoomCategory, string> = {
  normal: '普通房间',
  puzzle: '解谜房间',
  trap: '机关陷阱房',
  combat_puzzle: '解谜战斗房',
  sanctuary: '圣泉/庇护区',
  quest_space: '任务专用空间',
  key_locked: '钥匙锁闭区',
  circular_space: '环形空间',
  boss_chamber: 'Boss 房间',
  secret: '隐藏密室',
  custom: '自定义类型',
};

export const CAMERA_VIEW_LABELS: Record<RoomCameraView, string> = {
  top_down: '俯视 (Top-Down)',
  side_view: '平视 (Side-View)',
  isometric: '等距斜视 (Iso)',
  first_person: '第一人称',
  hybrid: '混合切换视角',
  tbd: '待定',
};

export const GRID_DIRECTION_LABELS: Record<GridDirection, string> = {
  north: '北 (↑ 上)',
  east: '东 (→ 右)',
  south: '南 (↓ 下)',
  west: '西 (← 左)',
  none: '无朝向',
};

export const SPECIAL_WALL_LABELS: Record<SpecialWallKind, string> = {
  none: '标准格（默认）',
  illusory: '幻影伪墙（可穿行）',
  destructible: '可破坏墙面',
  mechanism_gate: '机关封锁墙/门',
  rotating_wall: '可旋转墙面',
  quest_barrier: '任务限制屏障',
  water_channel: '水路墙口/暗渠',
};

export const MONSTER_RELATION_LABELS: Record<MonsterTacticalRelationKind, string> = {
  protects: '保护目标',
  protected_by: '被目标保护',
  aggro_transfer: '仇恨转移目标',
  enrage_on_death: '死亡强化/触发',
  phase_trigger: '击败触发机关/阶段',
  custom: '自定义关系',
};

export const GIMMICK_LINK_RELATION_LABELS: Record<GimmickLinkRelationType, string> = {
  triggers: '单向触发 / 驱动',
  multi_and_gate: '联合触发 (AND 同组全满足)',
  multi_or_gate: '任一触发 (OR 任一满足)',
  toggles_state: '切换 / 反转状态',
  converge_attack: '多机关协同攻击同目标',
  sequence_next: '先后顺序触发',
  env_alters_aggro: '环境改变怪物索敌/区域',
  unlocks_passage: '解锁通路 / 房门 / 区域',
  resets: '重置机关 / 房间',
  custom: '自定义联动',
};

export const MAP_STATE_ACTION_LABELS: Record<MapStateDeltaAction, string> = {
  move_from: '地块移动 (原格->目标格)',
  appear: '地块生成/出现',
  disappear: '地块消失/塌陷',
  rotate_tile: '地块旋转',
  block: '变为阻挡',
  unblock: '解除阻挡',
  open_passage: '通路开放',
  close_passage: '通路关闭',
  replace_brush: '替换为其他地块',
  water_flood: '流水漫灌/激活水路',
  water_drain: '排水退潮',
};

export function createEmptyPuzzleDesignData(): ProjectPuzzleDesignData {
  return {
    rooms: [],
    area_groups: [],
    room_connections: [],
    gimmick_links: [],
    flow_node_positions: {},
    map_states: [],
    puzzles: [],
    hazards: [],
    design_notes: [],
    combat_docs: [],
  };
}

export function getPuzzleDesignData(project: CthulhuAbyssProject): ProjectPuzzleDesignData {
  const raw = project.puzzle_design;
  if (!raw || typeof raw !== 'object') {
    return createEmptyPuzzleDesignData();
  }
  return {
    ...raw,
    rooms: Array.isArray(raw.rooms) ? raw.rooms : [],
    area_groups: Array.isArray(raw.area_groups) ? raw.area_groups : [],
    room_connections: Array.isArray(raw.room_connections) ? raw.room_connections : [],
    gimmick_links: Array.isArray(raw.gimmick_links) ? raw.gimmick_links : [],
    flow_node_positions:
      raw.flow_node_positions && typeof raw.flow_node_positions === 'object'
        ? raw.flow_node_positions
        : {},
    map_states: Array.isArray(raw.map_states) ? raw.map_states : [],
    puzzles: Array.isArray(raw.puzzles) ? raw.puzzles : [],
    hazards: Array.isArray(raw.hazards) ? raw.hazards : [],
    design_notes: Array.isArray(raw.design_notes) ? raw.design_notes : [],
    combat_docs: Array.isArray(raw.combat_docs) ? raw.combat_docs : [],
  };
}

export function updatePuzzleDesignData(
  project: CthulhuAbyssProject,
  updater: (prev: ProjectPuzzleDesignData) => ProjectPuzzleDesignData
): CthulhuAbyssProject {
  const current = getPuzzleDesignData(project);
  const next = updater(current);
  return {
    ...project,
    meta: {
      ...project.meta,
      updated_at: new Date().toISOString(),
    },
    puzzle_design: next,
  };
}

export function allocatePuzzleId(existingIds: Iterable<string>, prefix: string): string {
  const used = new Set(existingIds);
  let num = 1;
  while (num < 99999) {
    const candidate = `${prefix}-${String(num).padStart(3, '0')}`;
    if (!used.has(candidate)) return candidate;
    num++;
  }
  return `${prefix}-${Date.now().toString(36)}`;
}

export function getGimmickKindMeta(kind: GimmickKind) {
  return GIMMICK_KIND_CATALOG.find((g) => g.kind === kind) ?? GIMMICK_KIND_CATALOG[GIMMICK_KIND_CATALOG.length - 1];
}

export function cycleGridDirection(dir: GridDirection): GridDirection {
  const order: GridDirection[] = ['north', 'east', 'south', 'west'];
  const idx = order.indexOf(dir);
  if (idx === -1) return 'east';
  return order[(idx + 1) % order.length];
}

export function directionVector(dir: GridDirection): { dr: number; dc: number } {
  switch (dir) {
    case 'north':
      return { dr: -1, dc: 0 };
    case 'east':
      return { dr: 0, dc: 1 };
    case 'south':
      return { dr: 1, dc: 0 };
    case 'west':
      return { dr: 0, dc: -1 };
    default:
      return { dr: 0, dc: 0 };
  }
}

export function directionArrowGlyph(dir: GridDirection | undefined): string {
  switch (dir) {
    case 'north':
      return '↑';
    case 'east':
      return '→';
    case 'south':
      return '↓';
    case 'west':
      return '←';
    default:
      return '';
  }
}

export function computeGimmickRayCells(
  floor: TowerFloor,
  gimmick: FloorGimmick,
  isWallAt?: (r: number, c: number) => boolean
): Array<{ row: number; col: number }> {
  const vec = directionVector(gimmick.facing);
  const length = Math.max(0, Math.round(gimmick.attack_line_length ?? 0));
  if (length <= 0 || (vec.dr === 0 && vec.dc === 0)) {
    return [];
  }
  const out: Array<{ row: number; col: number }> = [];
  for (let step = 1; step <= length; step++) {
    const nr = gimmick.row + vec.dr * step;
    const nc = gimmick.col + vec.dc * step;
    if (nr < 0 || nr >= floor.grid.rows || nc < 0 || nc >= floor.grid.cols) break;
    if (isWallAt && isWallAt(nr, nc) && gimmick.kind !== 'water_flow') {
      break;
    }
    out.push({ row: nr, col: nc });
  }
  return out;
}

export function computeMonsterAggroCells(
  floor: TowerFloor,
  row: number,
  col: number,
  tactical: CellMonsterTactical | undefined,
  activeState?: FloorMapStatePreset
): Array<{ row: number; col: number }> {
  const envOverride = activeState?.monster_aggro_overrides?.find(
    (o) => o.row === row && o.col === col
  );
  const shape = envOverride?.aggro_shape ?? tactical?.aggro_shape ?? 'none';
  if (shape === 'none') return [];

  if (shape === 'custom_cells') {
    const src = envOverride?.custom_cells ?? tactical?.aggro_custom_cells ?? [];
    return src.filter(
      (pt) => pt.row >= 0 && pt.row < floor.grid.rows && pt.col >= 0 && pt.col < floor.grid.cols
    );
  }

  const range = Math.max(1, Math.min(20, Math.round(envOverride?.aggro_range ?? tactical?.aggro_range ?? 2)));
  const facing = tactical?.facing ?? 'south';
  const result: Array<{ row: number; col: number }> = [];
  const seen = new Set<string>();
  const add = (r: number, c: number) => {
    if (r < 0 || r >= floor.grid.rows || c < 0 || c >= floor.grid.cols) return;
    if (r === row && c === col) return;
    const k = `${r}_${c}`;
    if (!seen.has(k)) {
      seen.add(k);
      result.push({ row: r, col: c });
    }
  };

  if (shape === 'radius') {
    for (let r = row - range; r <= row + range; r++) {
      for (let c = col - range; c <= col + range; c++) {
        if (Math.abs(r - row) + Math.abs(c - col) <= range) {
          add(r, c);
        }
      }
    }
  } else if (shape === 'cross') {
    for (const dir of ['north', 'east', 'south', 'west'] as const) {
      const { dr, dc } = directionVector(dir);
      for (let s = 1; s <= range; s++) add(row + dr * s, col + dc * s);
    }
  } else if (shape === 'line') {
    const { dr, dc } = directionVector(facing === 'none' ? 'south' : facing);
    for (let s = 1; s <= range; s++) add(row + dr * s, col + dc * s);
  } else if (shape === 'front_cone') {
    const dir = facing === 'none' ? 'south' : facing;
    const { dr, dc } = directionVector(dir);
    const perpR = dc !== 0 ? 1 : 0;
    const perpC = dr !== 0 ? 1 : 0;
    for (let s = 1; s <= range; s++) {
      const halfSpan = Math.max(0, s - 1);
      for (let w = -halfSpan; w <= halfSpan; w++) {
        add(row + dr * s + perpR * w, col + dc * s + perpC * w);
      }
    }
  }

  return result;
}

export interface EffectiveFloorView {
  cells: string[][];
  deltasByCell: Map<string, MapStateTileDelta[]>;
  moveArrows: Array<{ fromRow: number; fromCol: number; toRow: number; toCol: number }>;
  disappearedCells: Set<string>;
  appearedCells: Set<string>;
  waterCells: Set<string>;
  blockedOverrideCells: Map<string, boolean>;
  passageStateCells: Map<string, 'open' | 'closed'>;
  rotatedCells: Map<string, number>;
}

export function computeEffectiveFloorView(
  floor: TowerFloor,
  activeState: FloorMapStatePreset | undefined
): EffectiveFloorView {
  const cells = floor.cells.map((r) => [...r]);
  const deltasByCell = new Map<string, MapStateTileDelta[]>();
  const moveArrows: Array<{ fromRow: number; fromCol: number; toRow: number; toCol: number }> = [];
  const disappearedCells = new Set<string>();
  const appearedCells = new Set<string>();
  const waterCells = new Set<string>();
  const blockedOverrideCells = new Map<string, boolean>();
  const passageStateCells = new Map<string, 'open' | 'closed'>();
  const rotatedCells = new Map<string, number>();

  if (!activeState) {
    return {
      cells,
      deltasByCell,
      moveArrows,
      disappearedCells,
      appearedCells,
      waterCells,
      blockedOverrideCells,
      passageStateCells,
      rotatedCells,
    };
  }

  const pushDelta = (r: number, c: number, d: MapStateTileDelta) => {
    const k = cellKey(r, c);
    const arr = deltasByCell.get(k) ?? [];
    arr.push(d);
    deltasByCell.set(k, arr);
  };

  for (const delta of activeState.tile_deltas) {
    const { row, col } = delta;
    if (row < 0 || row >= floor.grid.rows || col < 0 || col >= floor.grid.cols) continue;
    const ck = cellKey(row, col);
    pushDelta(row, col, delta);

    if (delta.action === 'move_from') {
      const sr = delta.source_row;
      const sc = delta.source_col;
      if (
        typeof sr === 'number' &&
        typeof sc === 'number' &&
        sr >= 0 &&
        sr < floor.grid.rows &&
        sc >= 0 &&
        sc < floor.grid.cols
      ) {
        cells[row][col] = delta.brush_id || floor.cells[sr]?.[sc] || cells[row][col];
        moveArrows.push({ fromRow: sr, fromCol: sc, toRow: row, toCol: col });
      } else if (delta.brush_id) {
        cells[row][col] = delta.brush_id;
      }
      if (typeof delta.rotation_deg === 'number') {
        rotatedCells.set(ck, delta.rotation_deg);
      }
    } else if (delta.action === 'appear') {
      if (delta.brush_id) cells[row][col] = delta.brush_id;
      else if (cells[row][col] === 'wall_stone') cells[row][col] = 'floor_slate';
      appearedCells.add(ck);
    } else if (delta.action === 'disappear') {
      disappearedCells.add(ck);
      if (delta.brush_id) cells[row][col] = delta.brush_id;
    } else if (delta.action === 'replace_brush') {
      if (delta.brush_id) cells[row][col] = delta.brush_id;
    } else if (delta.action === 'rotate_tile') {
      if (delta.brush_id) cells[row][col] = delta.brush_id;
      rotatedCells.set(ck, delta.rotation_deg ?? 90);
    } else if (delta.action === 'block') {
      blockedOverrideCells.set(ck, true);
    } else if (delta.action === 'unblock') {
      blockedOverrideCells.set(ck, false);
    } else if (delta.action === 'open_passage') {
      passageStateCells.set(ck, 'open');
      blockedOverrideCells.set(ck, false);
    } else if (delta.action === 'close_passage') {
      passageStateCells.set(ck, 'closed');
      blockedOverrideCells.set(ck, true);
    } else if (delta.action === 'water_flood') {
      waterCells.add(ck);
    } else if (delta.action === 'water_drain') {
      waterCells.delete(ck);
    }
  }

  return {
    cells,
    deltasByCell,
    moveArrows,
    disappearedCells,
    appearedCells,
    waterCells,
    blockedOverrideCells,
    passageStateCells,
    rotatedCells,
  };
}

/**
 * 为选定矩形区域（或可旋转房间正方形区域）生成旋转 90°/180°/270° 后的动态状态地块变更列表。
 */
export function generateRotatedSelectionDeltas(
  floor: TowerFloor,
  bounds: { min_row: number; min_col: number; max_row: number; max_col: number },
  rotationDeg: 90 | 180 | 270
): MapStateTileDelta[] {
  const h = bounds.max_row - bounds.min_row + 1;
  const w = bounds.max_col - bounds.min_col + 1;
  const deltas: MapStateTileDelta[] = [];

  for (let dr = 0; dr < h; dr++) {
    for (let dc = 0; dc < w; dc++) {
      const srcR = bounds.min_row + dr;
      const srcC = bounds.min_col + dc;
      let dstDr = dr;
      let dstDc = dc;
      if (rotationDeg === 90) {
        dstDr = dc;
        dstDc = h - 1 - dr;
      } else if (rotationDeg === 180) {
        dstDr = h - 1 - dr;
        dstDc = w - 1 - dc;
      } else if (rotationDeg === 270) {
        dstDr = w - 1 - dc;
        dstDc = dr;
      }
      const dstR = bounds.min_row + dstDr;
      const dstC = bounds.min_col + dstDc;
      if (dstR < 0 || dstR >= floor.grid.rows || dstC < 0 || dstC >= floor.grid.cols) continue;
      deltas.push({
        id: `rot_${dstR}_${dstC}_${rotationDeg}`,
        row: dstR,
        col: dstC,
        action: 'move_from',
        source_row: srcR,
        source_col: srcC,
        brush_id: floor.cells[srcR]?.[srcC],
        rotation_deg: rotationDeg,
        note: `选区旋转 ${rotationDeg}°`,
      });
    }
  }
  return deltas;
}

export function isCellInRoom(room: MazeRoomRegion, row: number, col: number): boolean {
  if (room.cells.some((c) => c.row === row && c.col === col)) return true;
  if (room.bounds) {
    return (
      row >= room.bounds.min_row &&
      row <= room.bounds.max_row &&
      col >= room.bounds.min_col &&
      col <= room.bounds.max_col
    );
  }
  return false;
}

export function createBlankRoomRegion(
  project: CthulhuAbyssProject,
  floorId: string,
  options?: {
    name?: string;
    bounds?: { min_row: number; min_col: number; max_row: number; max_col: number };
    cells?: Array<{ row: number; col: number }>;
  }
): MazeRoomRegion {
  const data = getPuzzleDesignData(project);
  const id = allocatePuzzleId(
    data.rooms.map((r) => r.id),
    'ROOM'
  );
  const cells = options?.cells ? [...options.cells] : [];
  if (cells.length === 0 && options?.bounds) {
    for (let r = options.bounds.min_row; r <= options.bounds.max_row; r++) {
      for (let c = options.bounds.min_col; c <= options.bounds.max_col; c++) {
        cells.push({ row: r, col: c });
      }
    }
  }
  const idx = data.rooms.length;
  return {
    id,
    name: options?.name?.trim() || `未命名房间 ${id}`,
    floor_id: floorId,
    room_type: 'puzzle',
    camera_view: 'top_down',
    color: '#38bdf8',
    bounds: options?.bounds,
    cells,
    entrances_exits: [],
    completion_condition: '',
    reset_rule: '',
    reward_rule: '',
    first_enter_hint: '',
    quest_ids: [],
    required_key_item_ids: [],
    design_status: 'to_complete',
    notes: '',
    node_pos: {
      x: 90 + (idx % 4) * 210,
      y: 70 + Math.floor(idx / 4) * 140,
    },
  };
}

export function duplicateRoomRegion(
  project: CthulhuAbyssProject,
  source: MazeRoomRegion
): MazeRoomRegion {
  const data = getPuzzleDesignData(project);
  const id = allocatePuzzleId(
    data.rooms.map((r) => r.id),
    'ROOM'
  );
  const cloned = JSON.parse(JSON.stringify(source)) as MazeRoomRegion;
  return {
    ...cloned,
    id,
    name: `${source.name} (副本)`,
    node_pos: cloned.node_pos
      ? { x: cloned.node_pos.x + 36, y: cloned.node_pos.y + 36 }
      : undefined,
  };
}

export function duplicateFloorGimmickItem(
  existingGimmicks: FloorGimmick[],
  source: FloorGimmick,
  targetRow: number,
  targetCol: number
): FloorGimmick {
  const id = allocatePuzzleId(
    existingGimmicks.map((g) => g.id),
    'GMK'
  );
  const cloned = JSON.parse(JSON.stringify(source)) as FloorGimmick;
  const dr = targetRow - source.row;
  const dc = targetCol - source.col;
  return {
    ...cloned,
    id,
    name: `${source.name} (副本)`,
    row: targetRow,
    col: targetCol,
    affected_cells: cloned.affected_cells.map((pt) => ({
      row: pt.row + dr,
      col: pt.col + dc,
    })),
  };
}

export function duplicatePuzzleSpecItem(
  project: CthulhuAbyssProject,
  source: PuzzleDesignSpec
): PuzzleDesignSpec {
  const data = getPuzzleDesignData(project);
  const id = allocatePuzzleId(
    data.puzzles.map((p) => p.id),
    'PUZ'
  );
  const cloned = JSON.parse(JSON.stringify(source)) as PuzzleDesignSpec;
  return {
    ...cloned,
    id,
    name: `${source.name} (副本)`,
  };
}

export function duplicateHazardSpecItem(
  project: CthulhuAbyssProject,
  source: HazardZoneWaveSpec
): HazardZoneWaveSpec {
  const data = getPuzzleDesignData(project);
  const id = allocatePuzzleId(
    data.hazards.map((h) => h.id),
    'HAZ'
  );
  const cloned = JSON.parse(JSON.stringify(source)) as HazardZoneWaveSpec;
  return {
    ...cloned,
    id,
    name: `${source.name} (副本)`,
  };
}

export function duplicateDesignNoteItem(
  project: CthulhuAbyssProject,
  source: DesignNoteEntry
): DesignNoteEntry {
  const data = getPuzzleDesignData(project);
  const id = allocatePuzzleId(
    data.design_notes.map((n) => n.id),
    'DOC'
  );
  return {
    ...(JSON.parse(JSON.stringify(source)) as DesignNoteEntry),
    id,
    title: `${source.title} (副本)`,
    updated_at: new Date().toISOString(),
  };
}

export function duplicateCombatDocItem(
  project: CthulhuAbyssProject,
  source: CombatAndSkillDesignDoc
): CombatAndSkillDesignDoc {
  const data = getPuzzleDesignData(project);
  const id = allocatePuzzleId(
    data.combat_docs.map((c) => c.id),
    'CMB'
  );
  return {
    ...(JSON.parse(JSON.stringify(source)) as CombatAndSkillDesignDoc),
    id,
    title: `${source.title} (副本)`,
    updated_at: new Date().toISOString(),
  };
}

export function getAllProjectGimmicks(
  project: CthulhuAbyssProject
): Array<{ floor_id: string; floor_level: number; floor_name: string; gimmick: FloorGimmick }> {
  const out: Array<{ floor_id: string; floor_level: number; floor_name: string; gimmick: FloorGimmick }> = [];
  for (const fl of project.map.floors) {
    for (const g of fl.gimmicks ?? []) {
      out.push({
        floor_id: fl.floor_id,
        floor_level: fl.floor_level,
        floor_name: fl.floor_name,
        gimmick: g,
      });
    }
  }
  return out;
}

export function summarizeRoomEntities(
  floor: TowerFloor | undefined,
  room: MazeRoomRegion,
  project: CthulhuAbyssProject
): {
  monsters: Array<{ row: number; col: number; name: string; killOrder?: number | null }>;
  gimmicks: FloorGimmick[];
  doorsAndChests: Array<{ row: number; col: number; name: string }>;
} {
  if (!floor) return { monsters: [], gimmicks: [], doorsAndChests: [] };
  const brushMap = new Map(project.map.brushes.map((b) => [b.id, b]));
  const monsters: Array<{ row: number; col: number; name: string; killOrder?: number | null }> = [];
  const doorsAndChests: Array<{ row: number; col: number; name: string }> = [];

  for (let r = 0; r < floor.grid.rows; r++) {
    for (let c = 0; c < floor.grid.cols; c++) {
      if (!isCellInRoom(room, r, c)) continue;
      const b = brushMap.get(floor.cells[r]?.[c]);
      const ov = floor.cell_overrides[cellKey(r, c)];
      if (!b) continue;
      if (b.object_type === 'monster') {
        monsters.push({
          row: r,
          col: c,
          name: ov?.custom_name || b.name,
          killOrder: ov?.monster_tactical?.kill_order ?? null,
        });
      } else if (b.object_type === 'door' || b.object_type === 'stairs' || b.object_type === 'item') {
        doorsAndChests.push({
          row: r,
          col: c,
          name: ov?.custom_name || b.name,
        });
      }
    }
  }

  const gimmicks = (floor.gimmicks ?? []).filter(
    (g) => g.room_id === room.id || isCellInRoom(room, g.row, g.col)
  );
  return { monsters, gimmicks, doorsAndChests };
}

export type PuzzleLinkCreationInput = Omit<GimmickLinkEdge, 'id'>;
export type RoomConnectionCreationInput = Omit<RoomAreaConnection, 'id'>;
export type AreaGroupCreationInput = Omit<SpecialAreaGroup, 'id'>;
export type MapStateCreationInput = Omit<FloorMapStatePreset, 'id'>;
