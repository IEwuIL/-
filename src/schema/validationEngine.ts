import {
  cellKey,
  getActiveFloor,
  KeyColor,
  LockType,
  MagicTowerProjectSource,
  MAX_GRID_DIM,
  MIN_GRID_DIM,
} from './magicTowerSchema';
import { buildBrushLookup } from './defaultProject';

export type ValidationSeverity = 'error' | 'warning';
export type ValidationCategory = 'legal_cells' | 'connectivity' | 'doors_keys' | 'stairs_targets';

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
  issues: ValidationIssue[];
  stats: {
    totalWalkable: number;
    reachableWalkable: number;
    doorsByLock: Record<LockType, number>;
    keysByColor: Record<KeyColor, number>;
    downStairsCount: number;
    upStairsCount: number;
  };
}

export function validateMagicTowerProject(
  project: MagicTowerProjectSource,
  targetFloorId?: string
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
    none: 0,
  };
  const keysByColor: Record<KeyColor, number> = {
    yellow: 0,
    blue: 0,
    red: 0,
    none: 0,
  };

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

  const invalidBrushCells: Array<{ row: number; col: number }> = [];
  const openPerimeterCells: Array<{ row: number; col: number }> = [];
  const downStairsCells: Array<{ row: number; col: number }> = [];
  const upStairsCells: Array<{ row: number; col: number }> = [];
  const invalidStairTargets: Array<{ row: number; col: number }> = [];
  const crossFloorMismatchCells: Array<{ row: number; col: number }> = [];
  const doorMissingKeyDefs: Array<{ row: number; col: number }> = [];

  let totalWalkable = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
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

      const override = floor.cell_overrides[cellKey(r, c)];

      if (brush.object_type === 'stairs') {
        const sp = override?.stairs_props ?? brush.stairs_props;
        const dir = sp?.direction ?? (brush.model_id === 'stairs_up' ? 'up' : 'down');
        if (dir === 'down') downStairsCells.push({ row: r, col: c });
        else upStairsCells.push({ row: r, col: c });

        const targetFloorIdStr = sp?.target_floor?.trim() ?? '';
        const tr = sp?.target_cell?.row ?? -1;
        const tc = sp?.target_cell?.col ?? -1;
        if (!targetFloorIdStr || tr < 0 || tr >= MAX_GRID_DIM || tc < 0 || tc >= MAX_GRID_DIM) {
          invalidStairTargets.push({ row: r, col: c });
        } else {
          const targetFloor = floorLookup.get(targetFloorIdStr);
          if (targetFloor) {
            const targetBrushId = targetFloor.cells[tr]?.[tc];
            const targetBrush = brushMap.get(targetBrushId);
            if (!targetBrush || targetBrush.object_type === 'wall') {
              crossFloorMismatchCells.push({ row: r, col: c });
            }
          }
        }
      } else if (brush.object_type === 'door') {
        const dp = override?.door_props ?? brush.door_props;
        const lockType: LockType = dp?.lock_type ?? 'yellow';
        doorsByLock[lockType] = (doorsByLock[lockType] ?? 0) + 1;

        if (
          (lockType === 'yellow' || lockType === 'blue' || lockType === 'red') &&
          dp?.locked !== false &&
          !dp?.required_key_id
        ) {
          doorMissingKeyDefs.push({ row: r, col: c });
        }
      } else if (brush.object_type === 'item') {
        const ip = override?.item_props ?? brush.item_props;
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
      title: '存在未定义画笔的无效格子',
      detail: `${invalidBrushCells.length} 个格子引用了不存在的画笔 ID，请重新刷涂或修复。`,
      cells: invalidBrushCells,
    });
  }

  if (openPerimeterCells.length > 0) {
    issues.push({
      id: 'open_perimeter',
      severity: 'warning',
      category: 'legal_cells',
      title: '外围边界未完全封墙',
      detail: `外圈有 ${openPerimeterCells.length} 个非墙体格子，玩家在 3D 场景中可能走出地图边界。`,
      cells: openPerimeterCells.slice(0, 12),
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
      detail: '魔塔地图需要至少 1 个上楼楼梯指向下一层目标。',
      cells: [],
    });
  }
  if (invalidStairTargets.length > 0) {
    issues.push({
      id: 'invalid_stair_target',
      severity: 'error',
      category: 'stairs_targets',
      title: '楼梯目标楼层或坐标不合法',
      detail: `${invalidStairTargets.length} 个楼梯缺少有效的 target_floor 或越界 target_cell。`,
      cells: invalidStairTargets,
    });
  }
  if (crossFloorMismatchCells.length > 0) {
    issues.push({
      id: 'cross_floor_stair_wall',
      severity: 'warning',
      category: 'stairs_targets',
      title: '跨层楼梯落点指向了墙壁或越界格',
      detail: `${crossFloorMismatchCells.length} 个楼梯在目标楼层的落点不是可行走区域，建议核对目标楼层的 target_cell。`,
      cells: crossFloorMismatchCells,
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
          unreachableWalkable.push({ row: r, col: c });
          if (b.object_type !== 'floor') {
            unreachableImportant.push({ row: r, col: c });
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
      title: '存在与主路径不连通的孤立区域',
      detail: `共有 ${unreachableWalkable.length} 个可行走格（含 ${unreachableImportant.length} 个对象）无法从入口到达，请打通墙壁走廊。`,
      cells: (unreachableImportant.length > 0 ? unreachableImportant : unreachableWalkable).slice(0, 16),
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

  const colorLabels: Record<'yellow' | 'blue' | 'red', string> = {
    yellow: '黄',
    blue: '蓝',
    red: '红',
  };

  (['yellow', 'blue', 'red'] as const).forEach((color) => {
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
    const heldKeys: Record<KeyColor, number> = { yellow: 0, blue: 0, red: 0, none: 0 };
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
        if (b?.object_type === 'item') {
          const ip = ov?.item_props ?? b.item_props;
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
        if (fd.lock === 'yellow' || fd.lock === 'blue' || fd.lock === 'red') {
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

  return {
    valid: errorCount === 0,
    errorCount,
    warningCount,
    issues,
    stats: {
      totalWalkable,
      reachableWalkable,
      doorsByLock,
      keysByColor,
      downStairsCount: downStairsCells.length,
      upStairsCount: upStairsCells.length,
    },
  };
}
