import {
  cellKey,
  CellZoneTag,
  getActiveFloor,
  KeyColor,
  LockType,
  MagicTowerProjectSource,
  MAX_FLOOR_LEVEL,
  MAX_GRID_DIM,
  MIN_FLOOR_LEVEL,
  MIN_GRID_DIM,
} from './magicTowerSchema';
import { buildBrushLookup, makeFloorId } from './defaultProject';
import { resolveCellEffectiveData, resolveDbEntityById } from '../workbench/mapEntityResolver';
import type { WorkbenchDatabaseCollectionKey, WorkbenchDatabases } from '../workbench/types';

export type ValidationSeverity = 'error' | 'warning' | 'info';
export type ValidationCategory =
  | 'legal_cells'
  | 'connectivity'
  | 'doors_keys'
  | 'stairs_targets'
  | 'db_references'
  | 'overlaps'
  | 'duplicate_ids';

export interface ValidationIssue {
  id: string;
  severity: ValidationSeverity;
  category: ValidationCategory;
  title: string;
  detail: string;
  cells: Array<{ row: number; col: number }>;
}

export interface ValidationReport {
  valid: boolean;
  errorCount: number;
  warningCount: number;
  infoCount: number;
  issues: ValidationIssue[];
  stats: {
    totalWalkable: number;
    reachableWalkable: number;
    intentionalIsolatedCount: number;
    doorsByLock: Record<LockType, number>;
    keysByColor: Record<KeyColor, number>;
    downStairsCount: number;
    upStairsCount: number;
    dbLinkedCount: number;
    overlapCount: number;
  };
}

function expectedDbCollectionsForObjectType(
  objectType: string
): WorkbenchDatabaseCollectionKey[] | null {
  switch (objectType) {
    case 'monster':
      return ['monsters'];
    case 'item':
      return ['chests_and_nodes', 'altars', 'items', 'equipments', 'materials'];
    default:
      return null;
  }
}

export function validateMagicTowerProject(
  project: MagicTowerProjectSource,
  targetFloorId?: string,
  databases?: WorkbenchDatabases
): ValidationReport {
  const floor =
    (targetFloorId ? project.floors.find((f) => f.floor_id === targetFloorId) : undefined) ??
    getActiveFloor(project);

  const issues: ValidationIssue[] = [];
  const { rows, cols } = floor.grid;
  const brushMap = buildBrushLookup(project.brushes);
  const floorLookup = new Map(project.floors.map((f) => [f.floor_id, f]));

  const doorsByLock: Record<LockType, number> = {
    yellow: 0,
    blue: 0,
    red: 0,
    iron: 0,
    gold: 0,
    rainbow: 0,
    none: 0,
  };
  const keysByColor: Record<KeyColor, number> = {
    yellow: 0,
    blue: 0,
    red: 0,
    gold: 0,
    rainbow: 0,
    none: 0,
  };

  // 1. 画板与楼层边界校验
  if (rows < MIN_GRID_DIM || rows > MAX_GRID_DIM || cols < MIN_GRID_DIM || cols > MAX_GRID_DIM) {
    issues.push({
      id: 'bounds_invalid',
      severity: 'error',
      category: 'legal_cells',
      title: '画板尺寸超出允许范围',
      detail: `当前尺寸 ${rows}×${cols} 超出 ${MIN_GRID_DIM}×${MIN_GRID_DIM} 至 ${MAX_GRID_DIM}×${MAX_GRID_DIM} 的约束。`,
      cells: [],
    });
  }

  if (
    typeof floor.floor_level !== 'number' ||
    !Number.isInteger(floor.floor_level) ||
    floor.floor_level < MIN_FLOOR_LEVEL ||
    floor.floor_level > MAX_FLOOR_LEVEL
  ) {
    issues.push({
      id: 'floor_level_out_of_range',
      severity: 'error',
      category: 'legal_cells',
      title: '楼层编号超出 00–50 允许范围',
      detail: `当前楼层 floor_level=${String(floor.floor_level)}，应在 ${MIN_FLOOR_LEVEL} 至 ${MAX_FLOOR_LEVEL} 之间。`,
      cells: [],
    });
  }

  // 2. 重复楼层 ID / 画笔 ID / 楼层序号检查
  const floorIdCounts = new Map<string, number>();
  const floorLevelCounts = new Map<number, number>();
  project.floors.forEach((f) => {
    floorIdCounts.set(f.floor_id, (floorIdCounts.get(f.floor_id) ?? 0) + 1);
    floorLevelCounts.set(f.floor_level, (floorLevelCounts.get(f.floor_level) ?? 0) + 1);
  });
  const dupFloorIds = Array.from(floorIdCounts.entries())
    .filter(([, cnt]) => cnt > 1)
    .map(([id]) => id);
  if (dupFloorIds.length > 0) {
    issues.push({
      id: 'duplicate_floor_ids',
      severity: 'error',
      category: 'duplicate_ids',
      title: '存在重复的楼层 ID',
      detail: `以下 floor_id 在塔楼中重复出现：${dupFloorIds.join(', ')}。`,
      cells: [],
    });
  }
  const dupFloorLevels = Array.from(floorLevelCounts.entries())
    .filter(([, cnt]) => cnt > 1)
    .map(([lvl]) => `${String(lvl).padStart(2, '0')}层`);
  if (dupFloorLevels.length > 0) {
    issues.push({
      id: 'duplicate_floor_levels',
      severity: 'warning',
      category: 'duplicate_ids',
      title: '存在相同层号的多张地图',
      detail: `以下楼层号存在多个副本：${dupFloorLevels.join(', ')}，建议区分层号以便楼梯自动连接。`,
      cells: [],
    });
  }

  const brushIdCounts = new Map<string, number>();
  project.brushes.forEach((b) => {
    brushIdCounts.set(b.id, (brushIdCounts.get(b.id) ?? 0) + 1);
  });
  const dupBrushIds = Array.from(brushIdCounts.entries())
    .filter(([, cnt]) => cnt > 1)
    .map(([id]) => id);
  if (dupBrushIds.length > 0) {
    issues.push({
      id: 'duplicate_brush_ids',
      severity: 'error',
      category: 'duplicate_ids',
      title: '存在重复的实体 ID',
      detail: `以下实体 ID (brush.id) 在实体库中重复：${dupBrushIds.join(', ')}。`,
      cells: [],
    });
  }

  const invalidBrushCells: Array<{ row: number; col: number }> = [];
  const openPerimeterCells: Array<{ row: number; col: number }> = [];
  const downStairsCells: Array<{ row: number; col: number }> = [];
  const upStairsCells: Array<{ row: number; col: number }> = [];
  const selfLoopStairCells: Array<{ row: number; col: number }> = [];
  const invalidStairTargets: Array<{ row: number; col: number }> = [];
  const nonexistentStairFloorCells: Array<{ row: number; col: number }> = [];
  const boundaryUncreatedStairCells: Array<{ row: number; col: number }> = [];
  const crossFloorMismatchCells: Array<{ row: number; col: number }> = [];
  const doorMissingKeyDefs: Array<{ row: number; col: number }> = [];
  const danglingDbRefCells: Array<{ row: number; col: number }> = [];
  const wrongDbTypeCells: Array<{ row: number; col: number }> = [];
  const overlapCells: Array<{ row: number; col: number }> = [];
  const invalidZoneCells: Array<{ row: number; col: number }> = [];

  const sortedLevels = [...project.floors].map((f) => f.floor_level).sort((a, b) => a - b);
  const minFloorLevelInProject = sortedLevels[0] ?? floor.floor_level;
  const maxFloorLevelInProject = sortedLevels[sortedLevels.length - 1] ?? floor.floor_level;

  let totalWalkable = 0;
  let dbLinkedCount = 0;
  let overlapCount = 0;

  const intentionalSet = new Set<string>(floor.intentional_unreachable_cells ?? []);
  for (const [ck, ov] of Object.entries(floor.cell_overrides)) {
    if (ov?.intentional_unreachable) intentionalSet.add(ck);
  }

  const validZoneTags = new Set<CellZoneTag>(['corridor', 'room', 'boss_zone', 'special_terrain']);
  if (floor.zone_cells) {
    for (const [ck, tag] of Object.entries(floor.zone_cells)) {
      if (!validZoneTags.has(tag)) {
        const m = /^r(\d+)_c(\d+)$/.exec(ck);
        if (m) invalidZoneCells.push({ row: Number(m[1]), col: Number(m[2]) });
      }
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ck = cellKey(r, c);
      const brushId = floor.cells[r]?.[c];
      const brush = brushMap.get(brushId);
      if (!brush) {
        invalidBrushCells.push({ row: r, col: c });
        continue;
      }

      const isEdge = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
      if (isEdge && brush.object_type !== 'wall') {
        openPerimeterCells.push({ row: r, col: c });
      }

      if (brush.object_type !== 'wall') {
        totalWalkable++;
      }

      const override = floor.cell_overrides[ck];
      const resolved = resolveCellEffectiveData(brush, override, databases);

      // 数据库对象引用校验
      const activeRefId = override?.ref_id?.trim() || brush.ref_id?.trim() || '';
      if (activeRefId) {
        dbLinkedCount++;
        if (databases) {
          const hit = resolveDbEntityById(databases, activeRefId);
          if (!hit) {
            danglingDbRefCells.push({ row: r, col: c });
          } else {
            const allowedCols = expectedDbCollectionsForObjectType(brush.object_type);
            if (!allowedCols || !allowedCols.includes(hit.collection)) {
              wrongDbTypeCells.push({ row: r, col: c });
            }
          }
        }
      }

      // 同格资源点重叠校验
      const extrasAtCell = floor.extra_placements?.[ck];
      if (Array.isArray(extrasAtCell) && extrasAtCell.length > 0) {
        overlapCount += extrasAtCell.length;
        overlapCells.push({ row: r, col: c });
        if (databases) {
          extrasAtCell.forEach((ex) => {
            if (ex?.ref_id?.trim() && !resolveDbEntityById(databases, ex.ref_id)) {
              danglingDbRefCells.push({ row: r, col: c });
            }
          });
        }
      }

      if (brush.object_type === 'stairs') {
        const sp = override?.stairs_props ?? brush.stairs_props;
        const dir = sp?.direction ?? (brush.model_id === 'stairs_up' ? 'up' : 'down');
        if (dir === 'down') downStairsCells.push({ row: r, col: c });
        else upStairsCells.push({ row: r, col: c });

        const targetFloorIdStr = sp?.target_floor?.trim() ?? '';
        const tr = sp?.target_cell?.row ?? -1;
        const tc = sp?.target_cell?.col ?? -1;

        if (targetFloorIdStr === floor.floor_id) {
          selfLoopStairCells.push({ row: r, col: c });
        } else if (!targetFloorIdStr) {
          if (!sp?.is_exit) {
            invalidStairTargets.push({ row: r, col: c });
          }
        } else {
          const targetFloor = floorLookup.get(targetFloorIdStr);
          if (targetFloor) {
            if (
              tr < 0 ||
              tc < 0 ||
              tr >= targetFloor.grid.rows ||
              tc >= targetFloor.grid.cols
            ) {
              invalidStairTargets.push({ row: r, col: c });
            } else {
              const targetBrushId = targetFloor.cells[tr]?.[tc];
              const targetBrush = brushMap.get(targetBrushId);
              if (!targetBrush || targetBrush.object_type === 'wall') {
                crossFloorMismatchCells.push({ row: r, col: c });
              }
            }
          } else {
            // Target floor does not exist in project yet
            if (tr < 0 || tr >= MAX_GRID_DIM || tc < 0 || tc >= MAX_GRID_DIM) {
              invalidStairTargets.push({ row: r, col: c });
            } else if (sp?.is_exit) {
              boundaryUncreatedStairCells.push({ row: r, col: c });
            } else {
              const adjacentBelowId = makeFloorId(floor.floor_level - 1, new Set());
              const adjacentAboveId = makeFloorId(floor.floor_level + 1, new Set());
              const isValidTowerBoundary =
                (dir === 'down' &&
                  floor.floor_level === minFloorLevelInProject &&
                  targetFloorIdStr === adjacentBelowId) ||
                (dir === 'up' &&
                  floor.floor_level === maxFloorLevelInProject &&
                  targetFloorIdStr === adjacentAboveId);

              if (isValidTowerBoundary) {
                boundaryUncreatedStairCells.push({ row: r, col: c });
              } else {
                nonexistentStairFloorCells.push({ row: r, col: c });
              }
            }
          }
        }
      } else if (brush.object_type === 'door') {
        const dp = override?.door_props ?? brush.door_props;
        const lockType: LockType = dp?.lock_type ?? 'yellow';
        doorsByLock[lockType] = (doorsByLock[lockType] ?? 0) + 1;

        if (
          (lockType === 'yellow' ||
            lockType === 'blue' ||
            lockType === 'red' ||
            lockType === 'gold' ||
            lockType === 'rainbow') &&
          dp?.locked !== false &&
          !dp?.required_key_id
        ) {
          doorMissingKeyDefs.push({ row: r, col: c });
        }
      } else if (brush.object_type === 'item') {
        const ip = resolved.itemProps;
        if (ip?.item_subtype === 'key') {
          const kc: KeyColor = ip.key_color ?? 'none';
          keysByColor[kc] = (keysByColor[kc] ?? 0) + 1;
        }
      }
    }
  }

  if (invalidBrushCells.length > 0) {
    issues.push({
      id: 'unknown_brushes',
      severity: 'error',
      category: 'legal_cells',
      title: '存在未定义实体的无效格子',
      detail: `${invalidBrushCells.length} 个格子引用了不存在的实体 ID，请重新放置或修复。`,
      cells: invalidBrushCells,
    });
  }

  if (invalidZoneCells.length > 0) {
    issues.push({
      id: 'invalid_zone_tags',
      severity: 'warning',
      category: 'legal_cells',
      title: '存在未识别的区域标签',
      detail: `${invalidZoneCells.length} 个格子的 zone_cells 标签不是标准区域类型。`,
      cells: invalidZoneCells,
    });
  }

  if (openPerimeterCells.length > 0) {
    issues.push({
      id: 'open_perimeter',
      severity: 'warning',
      category: 'legal_cells',
      title: '地图边界异常：外围边界未完全封墙',
      detail: `外圈有 ${openPerimeterCells.length} 个非墙体格子，玩家在 3D 场景中可能走出地图边界。`,
      cells: openPerimeterCells.slice(0, 12),
    });
  }

  if (danglingDbRefCells.length > 0) {
    issues.push({
      id: 'dangling_db_references',
      severity: 'error',
      category: 'db_references',
      title: '地图对象引用了不存在的数据库记录',
      detail: `${danglingDbRefCells.length} 个格子的 ref_id 在项目数据库中未找到对应对象，请重新绑定或创建。`,
      cells: danglingDbRefCells,
    });
  }

  if (wrongDbTypeCells.length > 0) {
    issues.push({
      id: 'mismatched_db_references',
      severity: 'error',
      category: 'db_references',
      title: '地图对象与数据库记录类型不匹配',
      detail: `${wrongDbTypeCells.length} 个格子绑定的数据库条目类型与当前网格对象类型冲突（例如怪物格引用了道具）。`,
      cells: wrongDbTypeCells,
    });
  }

  if (overlapCells.length > 0) {
    issues.push({
      id: 'overlapping_resources',
      severity: 'error',
      category: 'overlaps',
      title: '检测到同格资源点重叠',
      detail: `${overlapCells.length} 个网格坐标存在同格叠放的多余资源记录（共 ${overlapCount} 条冲突），请选中格子清理重叠项。`,
      cells: overlapCells,
    });
  }

  if (downStairsCells.length === 0) {
    issues.push({
      id: 'missing_down_stairs',
      severity: 'error',
      category: 'stairs_targets',
      title: '缺少下楼楼梯（本层出生入口）',
      detail: '魔塔地图至少需要 1 个下楼楼梯作为玩家进入本层的起点与连通性 BFS 源点。',
      cells: [],
    });
  }
  if (upStairsCells.length === 0) {
    issues.push({
      id: 'missing_up_stairs',
      severity: 'error',
      category: 'stairs_targets',
      title: '缺少上楼楼梯（本层通关出口）',
      detail: '魔塔地图需要至少 1 个上楼楼梯指向下一层目标或标记为塔楼出口。',
      cells: [],
    });
  }
  if (selfLoopStairCells.length > 0) {
    issues.push({
      id: 'self_loop_stairs',
      severity: 'error',
      category: 'stairs_targets',
      title: '楼梯错误指向当前楼层自身',
      detail: `${selfLoopStairCells.length} 个楼梯的 target_floor 指向本层 (${floor.floor_id})，请修改为相邻目标楼层。`,
      cells: selfLoopStairCells,
    });
  }
  if (nonexistentStairFloorCells.length > 0) {
    issues.push({
      id: 'nonexistent_stair_floor',
      severity: 'error',
      category: 'stairs_targets',
      title: '楼梯指向了不存在的楼层',
      detail: `${nonexistentStairFloorCells.length} 个楼梯的 target_floor 在当前塔楼中不存在且未标记为塔楼出入口。`,
      cells: nonexistentStairFloorCells,
    });
  }
  if (invalidStairTargets.length > 0) {
    issues.push({
      id: 'invalid_stair_target',
      severity: 'error',
      category: 'stairs_targets',
      title: '楼梯目标楼层或坐标越界',
      detail: `${invalidStairTargets.length} 个楼梯缺少有效的 target_floor 或 target_cell 超出目标楼层尺寸。`,
      cells: invalidStairTargets,
    });
  }
  if (crossFloorMismatchCells.length > 0) {
    issues.push({
      id: 'cross_floor_stair_wall',
      severity: 'warning',
      category: 'stairs_targets',
      title: '跨层楼梯落点指向了墙壁',
      detail: `${crossFloorMismatchCells.length} 个楼梯在目标楼层的落点不是可行走区域，建议核对目标楼层的 target_cell。`,
      cells: crossFloorMismatchCells,
    });
  }
  if (boundaryUncreatedStairCells.length > 0) {
    issues.push({
      id: 'boundary_stair_uncreated',
      severity: 'info',
      category: 'stairs_targets',
      title: '边界楼梯/出入口指向尚未创建的相邻层',
      detail: `${boundaryUncreatedStairCells.length} 个端层/出入口楼梯指向相邻外部楼层，后续新增对应楼层后将自动贯通。`,
      cells: boundaryUncreatedStairCells,
    });
  }

  const startCell = downStairsCells[0] ?? (() => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const b = brushMap.get(floor.cells[r][c]);
        if (b && b.object_type !== 'wall') return { row: r, col: c };
      }
    }
    return null;
  })();

  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  const unreachableWalkable: Array<{ row: number; col: number }> = [];
  const unreachableImportant: Array<{ row: number; col: number }> = [];
  const intentionalIsolated: Array<{ row: number; col: number }> = [];
  let reachableWalkable = 0;

  if (startCell) {
    const queue: Array<{ row: number; col: number }> = [startCell];
    visited[startCell.row][startCell.col] = true;
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      reachableWalkable++;

      for (const [dr, dc] of dirs) {
        const nr = curr.row + dr;
        const nc = curr.col + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (visited[nr][nc]) continue;
        const nb = brushMap.get(floor.cells[nr][nc]);
        if (!nb || nb.object_type === 'wall') continue;
        visited[nr][nc] = true;
        queue.push({ row: nr, col: nc });
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const b = brushMap.get(floor.cells[r][c]);
        if (!b || b.object_type === 'wall') continue;
        if (!visited[r][c]) {
          if (intentionalSet.has(cellKey(r, c))) {
            intentionalIsolated.push({ row: r, col: c });
          } else {
            unreachableWalkable.push({ row: r, col: c });
            if (b.object_type !== 'floor') {
              unreachableImportant.push({ row: r, col: c });
            }
          }
        }
      }
    }
  }

  if (unreachableWalkable.length > 0) {
    issues.push({
      id: 'disconnected_zones',
      severity: 'error',
      category: 'connectivity',
      title: '存在与主路径不连通的不可达区域',
      detail: `共有 ${unreachableWalkable.length} 个未标记为“有意隔离”的可行走格（含 ${unreachableImportant.length} 个对象）无法从入口到达，请打通走廊或标记为有意隔离区。`,
      cells: (unreachableImportant.length > 0 ? unreachableImportant : unreachableWalkable).slice(0, 16),
    });
  }

  if (intentionalIsolated.length > 0) {
    issues.push({
      id: 'intentional_isolated_zones',
      severity: 'info',
      category: 'connectivity',
      title: '包含已标记的有意隔离区域（密室/彩蛋）',
      detail: `共 ${intentionalIsolated.length} 个格子被设计师标记为有意隔离区，导出校验已放行。`,
      cells: intentionalIsolated.slice(0, 12),
    });
  }

  const unreachableUp = upStairsCells.filter((pos) => !visited[pos.row]?.[pos.col]);
  if (unreachableUp.length > 0) {
    issues.push({
      id: 'unreachable_up_stairs',
      severity: 'error',
      category: 'connectivity',
      title: '上楼楼梯不可达',
      detail: '从入口楼梯出发无法到达上楼出口，本层将无法通关。',
      cells: unreachableUp,
    });
  }

  if (doorMissingKeyDefs.length > 0) {
    issues.push({
      id: 'door_missing_key_id',
      severity: 'warning',
      category: 'doors_keys',
      title: '门缺少关联钥匙 ID',
      detail: `${doorMissingKeyDefs.length} 扇锁定门未指定 required_key_id。`,
      cells: doorMissingKeyDefs,
    });
  }

  const colorLabels: Record<'yellow' | 'blue' | 'red' | 'gold' | 'rainbow', string> = {
    yellow: '黄',
    blue: '蓝',
    red: '红',
    gold: '金',
    rainbow: '彩',
  };

  (['yellow', 'blue', 'red', 'gold', 'rainbow'] as const).forEach((color) => {
    const dCount = doorsByLock[color];
    const kCount = keysByColor[color];
    if (dCount > 0 && kCount === 0) {
      issues.push({
        id: `zero_keys_${color}`,
        severity: 'error',
        category: 'doors_keys',
        title: `缺少${colorLabels[color]}钥匙（有${colorLabels[color]}门无对应钥匙）`,
        detail: `本层放置了 ${dCount} 扇${colorLabels[color]}门，但没有任何${colorLabels[color]}钥匙。`,
        cells: [],
      });
    } else if (dCount > kCount) {
      issues.push({
        id: `short_keys_${color}`,
        severity: 'warning',
        category: 'doors_keys',
        title: `${colorLabels[color]}钥匙数量少于${colorLabels[color]}门`,
        detail: `共有 ${dCount} 扇${colorLabels[color]}门，本层仅放置 ${kCount} 把${colorLabels[color]}钥匙（若跨层带钥匙可忽略）。`,
        cells: [],
      });
    }
  });

  if (startCell && upStairsCells.length > 0) {
    const simVisited = Array.from({ length: rows }, () => Array(cols).fill(false));
    const heldKeys: Record<KeyColor, number> = {
      yellow: 0,
      blue: 0,
      red: 0,
      gold: 0,
      rainbow: 0,
      none: 0,
    };
    const frontierDoors: Array<{ row: number; col: number; lock: LockType }> = [];
    const queue: Array<{ row: number; col: number }> = [startCell];
    simVisited[startCell.row][startCell.col] = true;

    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];

    const collectAndExpand = () => {
      while (queue.length > 0) {
        const curr = queue.shift()!;
        const b = brushMap.get(floor.cells[curr.row][curr.col]);
        const ov = floor.cell_overrides[cellKey(curr.row, curr.col)];
        const res = resolveCellEffectiveData(b, ov, databases);
        if (b?.object_type === 'item') {
          const ip = res.itemProps;
          if (ip?.item_subtype === 'key' && ip.key_color !== 'none') {
            heldKeys[ip.key_color] += Math.max(1, ip.value || 1);
          }
        }

        for (const [dr, dc] of dirs) {
          const nr = curr.row + dr;
          const nc = curr.col + dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          if (simVisited[nr][nc]) continue;
          const nb = brushMap.get(floor.cells[nr][nc]);
          if (!nb || nb.object_type === 'wall') continue;

          if (nb.object_type === 'door') {
            const nov = floor.cell_overrides[cellKey(nr, nc)];
            const dp = nov?.door_props ?? nb.door_props;
            const lock = dp?.lock_type ?? 'yellow';
            if (dp?.locked !== false && lock !== 'none' && lock !== 'iron') {
              frontierDoors.push({ row: nr, col: nc, lock });
              simVisited[nr][nc] = true;
              continue;
            }
          }

          simVisited[nr][nc] = true;
          queue.push({ row: nr, col: nc });
        }
      }
    };

    let progress = true;
    while (progress) {
      collectAndExpand();
      progress = false;
      for (let i = frontierDoors.length - 1; i >= 0; i--) {
        const fd = frontierDoors[i];
        if (
          fd.lock === 'yellow' ||
          fd.lock === 'blue' ||
          fd.lock === 'red' ||
          fd.lock === 'gold' ||
          fd.lock === 'rainbow'
        ) {
          if (heldKeys[fd.lock] > 0) {
            heldKeys[fd.lock]--;
            frontierDoors.splice(i, 1);
            queue.push({ row: fd.row, col: fd.col });
            progress = true;
            break;
          }
        }
      }
    }

    const blockedUp = upStairsCells.filter((pos) => !simVisited[pos.row]?.[pos.col]);
    if (blockedUp.length > 0 && unreachableUp.length === 0) {
      issues.push({
        id: 'key_deadlock_stairs',
        severity: 'warning',
        category: 'doors_keys',
        title: '门锁与钥匙顺序可能导致卡关',
        detail: '以当前楼层可用钥匙模拟通关，未能解锁到达上楼楼梯的路径（可能需从其他楼层携带钥匙）。',
        cells: blockedUp,
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;

  return {
    valid: errorCount === 0,
    errorCount,
    warningCount,
    infoCount,
    issues,
    stats: {
      totalWalkable,
      reachableWalkable,
      intentionalIsolatedCount: intentionalIsolated.length,
      doorsByLock,
      keysByColor,
      downStairsCount: downStairsCells.length,
      upStairsCount: upStairsCells.length,
      dbLinkedCount,
      overlapCount,
    },
  };
}
