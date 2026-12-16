import {
  CustomBrush,
  MAX_GRID_DIM,
  MIN_GRID_DIM,
  TowerFloor,
} from '../schema/magicTowerSchema';
import { isPlainObject } from './unknownFields';
import { WorkbenchValidationIssue } from './types';

export interface SingleFloorDocument {
  format: 'cthulhu_abyss_floor';
  schema_version: string;
  exported_at: string;
  floor: TowerFloor;
  custom_brushes?: CustomBrush[];
}

export function exportSingleFloorToJson(
  floor: TowerFloor,
  allBrushes: CustomBrush[] = []
): { doc: SingleFloorDocument; jsonText: string } {
  const usedBrushIds = new Set<string>();
  for (const row of floor.cells ?? []) {
    for (const bid of row ?? []) {
      if (bid) usedBrushIds.add(bid);
    }
  }
  const customBrushes = allBrushes.filter((b) => !b.builtin && usedBrushIds.has(b.id));

  const floorCopy = JSON.parse(JSON.stringify(floor)) as TowerFloor;
  const doc: SingleFloorDocument = {
    format: 'cthulhu_abyss_floor',
    schema_version: '1.0.0',
    exported_at: new Date().toISOString(),
    floor: floorCopy,
    ...(customBrushes.length > 0
      ? { custom_brushes: JSON.parse(JSON.stringify(customBrushes)) as CustomBrush[] }
      : {}),
  };

  return {
    doc,
    jsonText: JSON.stringify(doc, null, 2),
  };
}

function makeFloorImportError(
  id: string,
  path: string,
  title: string,
  detail: string
): WorkbenchValidationIssue {
  return {
    id,
    severity: 'error',
    category: 'data_types',
    path,
    title,
    detail,
  };
}

export interface ImportSingleFloorResult {
  ok: boolean;
  floor?: TowerFloor;
  customBrushes?: CustomBrush[];
  issues: WorkbenchValidationIssue[];
}

export function importSingleFloorFromJson(
  rawText: string,
  targetFloor: TowerFloor
): ImportSingleFloorResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      ok: false,
      issues: [
        makeFloorImportError(
          'floor_json_parse',
          '$',
          'JSON 语法解析失败',
          err instanceof Error ? err.message : '无法解析单层 JSON 文件'
        ),
      ],
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      issues: [
        makeFloorImportError('floor_not_obj', '$', '根节点不是对象', '单层 JSON 根节点必须为对象。'),
      ],
    };
  }

  let rawFloor: unknown = null;
  let customBrushes: CustomBrush[] = [];

  if (parsed.format === 'cthulhu_abyss_floor' && isPlainObject(parsed.floor)) {
    rawFloor = parsed.floor;
    if (Array.isArray(parsed.custom_brushes)) {
      customBrushes = parsed.custom_brushes.filter(
        (b): b is CustomBrush => isPlainObject(b) && typeof b.id === 'string' && b.id.trim().length > 0
      );
    }
  } else if (isPlainObject(parsed.grid) && Array.isArray(parsed.cells)) {
    rawFloor = parsed;
  } else if (isPlainObject(parsed.floor) && isPlainObject(parsed.floor.grid) && Array.isArray(parsed.floor.cells)) {
    rawFloor = parsed.floor;
  } else {
    return {
      ok: false,
      issues: [
        makeFloorImportError(
          'floor_invalid_shape',
          '$',
          '不是合法的单层 JSON 文件',
          '未检测到有效的 floor / grid / cells 单层结构。'
        ),
      ],
    };
  }

  if (!isPlainObject(rawFloor)) {
    return {
      ok: false,
      issues: [makeFloorImportError('floor_missing', '$.floor', '缺少 floor 对象', 'floor 必须是对象。')],
    };
  }

  const grid = rawFloor.grid;
  if (
    !isPlainObject(grid) ||
    typeof grid.rows !== 'number' ||
    typeof grid.cols !== 'number' ||
    !Number.isInteger(grid.rows) ||
    !Number.isInteger(grid.cols) ||
    grid.rows < MIN_GRID_DIM ||
    grid.rows > MAX_GRID_DIM ||
    grid.cols < MIN_GRID_DIM ||
    grid.cols > MAX_GRID_DIM
  ) {
    return {
      ok: false,
      issues: [
        makeFloorImportError(
          'floor_invalid_grid',
          '$.floor.grid',
          '楼层网格尺寸无效',
          `rows 与 cols 必须为 ${MIN_GRID_DIM}~${MAX_GRID_DIM} 之间的整数。`
        ),
      ],
    };
  }

  if (!Array.isArray(rawFloor.cells) || rawFloor.cells.length !== grid.rows) {
    return {
      ok: false,
      issues: [
        makeFloorImportError(
          'floor_cells_rows',
          '$.floor.cells',
          '网格行数不匹配',
          `期望 ${grid.rows} 行，实际 ${Array.isArray(rawFloor.cells) ? rawFloor.cells.length : 0} 行。`
        ),
      ],
    };
  }

  const normalizedCells: string[][] = [];
  for (let r = 0; r < grid.rows; r++) {
    const row = rawFloor.cells[r];
    if (!Array.isArray(row) || row.length !== grid.cols) {
      return {
        ok: false,
        issues: [
          makeFloorImportError(
            `floor_cells_row_${r}`,
            `$.floor.cells[${r}]`,
            `第 ${r} 行列数不匹配`,
            `期望 ${grid.cols} 列，实际 ${Array.isArray(row) ? row.length : 0} 列。`
          ),
        ],
      };
    }
    normalizedCells.push(row.map((c) => (typeof c === 'string' && c.trim() ? c : 'floor_slate')));
  }

  const tileSizeM =
    typeof grid.tile_size_m === 'number' && Number.isFinite(grid.tile_size_m) && grid.tile_size_m > 0
      ? grid.tile_size_m
      : targetFloor.grid.tile_size_m;

  // Preserve current tower slot's floor_id and floor_level so multi-floor links/levels stay consistent
  const nextFloor: TowerFloor = {
    ...(rawFloor as unknown as TowerFloor),
    floor_id: targetFloor.floor_id,
    floor_level: targetFloor.floor_level,
    floor_name:
      typeof rawFloor.floor_name === 'string' && rawFloor.floor_name.trim()
        ? rawFloor.floor_name
        : targetFloor.floor_name,
    grid: {
      rows: grid.rows,
      cols: grid.cols,
      tile_size_m: tileSizeM,
    },
    cells: normalizedCells,
    cell_overrides: isPlainObject(rawFloor.cell_overrides)
      ? (JSON.parse(JSON.stringify(rawFloor.cell_overrides)) as TowerFloor['cell_overrides'])
      : {},
  };

  return {
    ok: true,
    floor: nextFloor,
    customBrushes,
    issues: [],
  };
}
