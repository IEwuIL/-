import {
  computeDeterministicHash,
  CustomBrush,
  MagicTowerProjectSource,
  MAX_GRID_DIM,
  MIN_GRID_DIM,
  PROJECT_FORMAT_VERSION,
  TowerFloor,
} from '../schema/magicTowerSchema';
import { createDefaultProject, DEFAULT_BRUSHES } from '../schema/defaultProject';
import { DATABASE_COLLECTIONS } from './idRegistry';
import { validateWorkbenchProject } from './projectValidator';
import {
  checkSchemaVersion,
  SCHEMA_MIGRATION_HOOKS,
  WORKBENCH_SCHEMA_VERSION,
} from './schemaVersion';
import {
  CthulhuAbyssProject,
  UnknownFieldEntry,
  WorkbenchDatabases,
  WorkbenchValidationIssue,
  WorkbenchValidationReport,
} from './types';
import {
  auditLegacyMapUnknownFields,
  auditUnknownFields,
  isPlainObject,
} from './unknownFields';
import {
  CaContractValidationResult,
  importCaContractToWorkbench,
  isCaContractDocument,
} from './caContractCodec';

export function createEmptyDatabases(): WorkbenchDatabases {
  return {
    characters: [],
    classes: [],
    monsters: [],
    equipments: [],
    skills: [],
    buffs: [],
    items: [],
    materials: [],
    chests_and_nodes: [],
    altars: [],
    quests: [],
    encounters: [],
    shops: [],
  };
}

/**
 * 创建工作台默认项目：保留原有 30×30 魔塔地图编辑器起点，所有数据库集合默认为空数组（不填充假数据）。
 */
export function createDefaultWorkbenchProject(): CthulhuAbyssProject {
  const defaultMap = createDefaultProject();
  return {
    schema_version: WORKBENCH_SCHEMA_VERSION,
    meta: {
      project_id: defaultMap.project_id,
      name: '克苏鲁深渊工作台项目',
      game_title: '克苏鲁深渊',
      version: '0.1.0',
      created_at: defaultMap.updated_at,
      updated_at: defaultMap.updated_at,
    },
    map: {
      map_version: defaultMap.map_version,
      active_floor_id: defaultMap.active_floor_id,
      brushes: defaultMap.brushes,
      floors: defaultMap.floors,
    },
    databases: createEmptyDatabases(),
  };
}

export function createBlankWorkbenchProject(options?: {
  projectId?: string;
  name?: string;
  gameTitle?: string;
  rows?: number;
  cols?: number;
  tileSizeM?: number;
}): CthulhuAbyssProject {
  const nowIso = new Date().toISOString();
  const rows = Math.max(MIN_GRID_DIM, Math.min(MAX_GRID_DIM, Math.round(options?.rows ?? 30)));
  const cols = Math.max(MIN_GRID_DIM, Math.min(MAX_GRID_DIM, Math.round(options?.cols ?? 30)));
  const tileSizeM = Number(options?.tileSizeM ?? 2.0) || 2.0;
  const projectId = (options?.projectId ?? '').trim() || `cthulhu_abyss_${Date.now().toString(36)}`;
  const name = (options?.name ?? '').trim() || '新建深渊设计项目';
  const gameTitle = (options?.gameTitle ?? '').trim() || '克苏鲁深渊';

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
  const downRow = Math.max(1, rows - 2);
  const upRow = Math.min(rows - 2, 1);
  cells[downRow][midCol] = 'stairs_down';
  if (upRow !== downRow) {
    cells[upRow][midCol] = 'stairs_up';
  }

  const floor1: TowerFloor = {
    floor_id: 'floor_01',
    floor_name: '第 1 层 · 初始迷宫',
    floor_level: 1,
    grid: {
      rows,
      cols,
      tile_size_m: tileSizeM,
    },
    cells,
    cell_overrides: {},
  };

  return {
    schema_version: WORKBENCH_SCHEMA_VERSION,
    meta: {
      project_id: projectId,
      name,
      game_title: gameTitle,
      version: '0.1.0',
      created_at: nowIso,
      updated_at: nowIso,
    },
    map: {
      map_version: '1.0.0',
      active_floor_id: floor1.floor_id,
      brushes: DEFAULT_BRUSHES.map((b) => ({ ...b })),
      floors: [floor1],
    },
    databases: createEmptyDatabases(),
  };
}

/**
 * 为现有地图编辑器组件提供无损兼容投影（保留楼层、画笔与单格上的未知字段）。
 */
export function toLegacyMapProjectView(project: CthulhuAbyssProject): MagicTowerProjectSource {
  return {
    project_format_version: PROJECT_FORMAT_VERSION,
    project_id: project.meta.project_id,
    map_version: project.map.map_version,
    active_floor_id: project.map.active_floor_id,
    brushes: project.map.brushes,
    floors: project.map.floors,
    updated_at: project.meta.updated_at,
  };
}

/**
 * 将地图编辑器的状态变更回写至统一工作台容器：
 * 严格保留 root、meta、map、databases 上的所有未知字段及其他数据库内容。
 */
export function applyMapProjectUpdate(
  project: CthulhuAbyssProject,
  updater: (prevMapView: MagicTowerProjectSource) => MagicTowerProjectSource
): CthulhuAbyssProject {
  const nextMapView = updater(toLegacyMapProjectView(project));
  const nowIso = nextMapView.updated_at || new Date().toISOString();
  return {
    ...project,
    meta: {
      ...project.meta,
      project_id: nextMapView.project_id,
      updated_at: nowIso,
    },
    map: {
      ...project.map,
      map_version: nextMapView.map_version,
      active_floor_id: nextMapView.active_floor_id,
      brushes: nextMapView.brushes,
      floors: nextMapView.floors,
    },
  };
}

function migrateLegacyAliasModelId(rawId: unknown): CustomBrush['model_id'] {
  const str = typeof rawId === 'string' ? rawId : '';
  if (str === 'slime_green' || str === 'slime_red') return 'slime';
  if (str === 'key_yellow' || str === 'key_blue' || str === 'key_red') return 'key';
  return str as CustomBrush['model_id'];
}

function mergeMissingBuiltinBrushesForLegacyMigration(brushes: unknown[]): CustomBrush[] {
  const normalized = brushes.map((b) => {
    if (!isPlainObject(b)) return b as CustomBrush;
    return {
      ...(b as CustomBrush),
      model_id: migrateLegacyAliasModelId(b.model_id),
    };
  });
  const existingIds = new Set(
    normalized
      .filter((b) => isPlainObject(b) && typeof b.id === 'string')
      .map((b) => b.id)
  );
  const missing = DEFAULT_BRUSHES.filter((db) => !existingIds.has(db.id)).map((b) => ({ ...b }));
  return [...normalized, ...missing];
}

export interface ImportWorkbenchResult {
  ok: boolean;
  project?: CthulhuAbyssProject;
  importedFormat?: 'workbench' | 'legacy_map' | 'ca_contract';
  migratedFromLegacy?: string;
  unknownFields: UnknownFieldEntry[];
  validation?: WorkbenchValidationReport;
  contractValidation?: CaContractValidationResult;
  issues: WorkbenchValidationIssue[];
}

function makeImportError(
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

function migrateLegacyMapToWorkbench(
  raw: Record<string, unknown>,
  legacyVersion: string
): { ok: true; project: CthulhuAbyssProject; unknownFields: UnknownFieldEntry[] } | { ok: false; issues: WorkbenchValidationIssue[] } {
  const issues: WorkbenchValidationIssue[] = [];

  if (!Array.isArray(raw.brushes) || raw.brushes.length === 0) {
    issues.push(
      makeImportError('legacy_missing_brushes', 'brushes', '旧版项目缺少 brushes', 'brushes 必须为非空数组。')
    );
  }

  const unknownFields = auditLegacyMapUnknownFields(raw);

  // Extract top-level unknown fields so they survive migration on the root object
  const legacyKnownTop = new Set([
    'project_format_version',
    'project_id',
    'map_version',
    'active_floor_id',
    'brushes',
    'floors',
    'updated_at',
    'floor_id',
    'map_name',
    'grid',
    'cells',
    'cell_overrides',
  ]);
  const rootExtras: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!legacyKnownTop.has(k)) {
      rootExtras[k] = v;
    }
  }

  let floors: TowerFloor[] = [];
  if (Array.isArray(raw.floors) && raw.floors.length > 0) {
    raw.floors.forEach((flRaw, idx) => {
      if (!isPlainObject(flRaw)) {
        issues.push(
          makeImportError(`legacy_floor_${idx}`, `floors[${idx}]`, '楼层条目无效', '必须是对象。')
        );
        return;
      }
      const gridRaw = flRaw.grid;
      if (
        !isPlainObject(gridRaw) ||
        typeof gridRaw.rows !== 'number' ||
        typeof gridRaw.cols !== 'number' ||
        gridRaw.rows < MIN_GRID_DIM ||
        gridRaw.rows > MAX_GRID_DIM ||
        gridRaw.cols < MIN_GRID_DIM ||
        gridRaw.cols > MAX_GRID_DIM
      ) {
        issues.push(
          makeImportError(
            `legacy_floor_grid_${idx}`,
            `floors[${idx}].grid`,
            '楼层网格尺寸无效',
            `rows/cols 必须为 ${MIN_GRID_DIM}~${MAX_GRID_DIM} 的整数。`
          )
        );
        return;
      }
      if (!Array.isArray(flRaw.cells) || flRaw.cells.length !== gridRaw.rows) {
        issues.push(
          makeImportError(
            `legacy_floor_cells_${idx}`,
            `floors[${idx}].cells`,
            '楼层 cells 行数不匹配',
            `期望 ${gridRaw.rows} 行。`
          )
        );
        return;
      }
      floors.push({
        ...flRaw,
        floor_id: typeof flRaw.floor_id === 'string' && flRaw.floor_id ? flRaw.floor_id : `floor_${String(idx + 1).padStart(2, '0')}`,
        floor_name: typeof flRaw.floor_name === 'string' && flRaw.floor_name ? flRaw.floor_name : `第 ${idx + 1} 层`,
        floor_level: typeof flRaw.floor_level === 'number' ? flRaw.floor_level : idx + 1,
        grid: {
          ...gridRaw,
          rows: gridRaw.rows,
          cols: gridRaw.cols,
          tile_size_m: typeof gridRaw.tile_size_m === 'number' ? gridRaw.tile_size_m : 2.0,
        },
        cells: flRaw.cells as string[][],
        cell_overrides: isPlainObject(flRaw.cell_overrides)
          ? (flRaw.cell_overrides as TowerFloor['cell_overrides'])
          : {},
      });
    });
  } else if (isPlainObject(raw.grid)) {
    const g = raw.grid;
    if (
      typeof g.rows !== 'number' ||
      typeof g.cols !== 'number' ||
      !Array.isArray(raw.cells) ||
      raw.cells.length !== g.rows
    ) {
      issues.push(
        makeImportError('legacy_single_grid', 'grid', '旧版单层地图尺寸或 cells 无效', 'grid 与 cells 不匹配。')
      );
    } else {
      floors = [
        {
          floor_id: typeof raw.floor_id === 'string' && raw.floor_id ? raw.floor_id : 'floor_01',
          floor_name: typeof raw.map_name === 'string' && raw.map_name ? raw.map_name : '第 1 层',
          floor_level: 1,
          grid: {
            ...g,
            rows: g.rows,
            cols: g.cols,
            tile_size_m: typeof g.tile_size_m === 'number' ? g.tile_size_m : 2.0,
          },
          cells: raw.cells as string[][],
          cell_overrides: isPlainObject(raw.cell_overrides)
            ? (raw.cell_overrides as TowerFloor['cell_overrides'])
            : {},
        },
      ];
    }
  } else {
    issues.push(
      makeImportError('legacy_no_floors', 'floors', '旧版项目缺少 floors 或 grid', '无法识别地图结构。')
    );
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const brushes = mergeMissingBuiltinBrushesForLegacyMigration(raw.brushes as unknown[]);
  const sortedFloors = floors.sort((a, b) => a.floor_level - b.floor_level);
  const updatedAt = typeof raw.updated_at === 'string' ? raw.updated_at : new Date().toISOString();

  const migrated: CthulhuAbyssProject = {
    ...rootExtras,
    schema_version: WORKBENCH_SCHEMA_VERSION,
    meta: {
      project_id: typeof raw.project_id === 'string' && raw.project_id ? raw.project_id : 'cthulhu_abyss_tower',
      name: '克苏鲁深渊工作台项目',
      game_title: '克苏鲁深渊',
      version: '0.1.0',
      created_at: updatedAt,
      updated_at: updatedAt,
      legacy_source_format: legacyVersion,
    },
    map: {
      map_version: typeof raw.map_version === 'string' ? raw.map_version : '1.0.0',
      active_floor_id:
        typeof raw.active_floor_id === 'string' && sortedFloors.some((f) => f.floor_id === raw.active_floor_id)
          ? raw.active_floor_id
          : sortedFloors[0].floor_id,
      brushes,
      floors: sortedFloors,
    },
    databases: createEmptyDatabases(),
  };

  return { ok: true, project: migrated, unknownFields };
}

function migrateLegacyCharacterSixStats(ch: unknown): unknown {
  if (!isPlainObject(ch) || !isPlainObject(ch.six_stats)) return ch;
  if (!('cha' in ch.six_stats)) return ch;
  const { cha, ...restStats } = ch.six_stats;
  const div =
    restStats.div !== undefined && restStats.div !== null
      ? restStats.div
      : cha !== undefined
      ? cha
      : null;
  return {
    ...ch,
    six_stats: {
      ...restStats,
      div,
    },
  };
}

/**
 * 统一项目数据导入入口：
 * 1. 严格解析 JSON 与 Schema 版本，绝不通过静默回退掩盖错误；
 * 2. 原样保留所有未知字段、未知扩展集合与未知实体属性；
 * 3. 保留稳定 ID 与引用关系，并返回完整校验报告与未知字段审计列表。
 */
export function importWorkbenchProject(rawJson: string): ImportWorkbenchResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      unknownFields: [],
      issues: [
        makeImportError(
          'json_syntax_error',
          '$',
          'JSON 语法解析失败',
          err instanceof Error ? err.message : '文件内容不是合法的 JSON 格式。'
        ),
      ],
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      unknownFields: [],
      issues: [
        makeImportError('root_not_object', '$', '根节点类型错误', '项目文件根节点必须是 JSON 对象。'),
      ],
    };
  }

  // 检查是否属于 CA 数据契约 JSON (v0.1.x, 含 meta + 16 collections)
  if (isCaContractDocument(parsed)) {
    const caRes = importCaContractToWorkbench(parsed);
    return {
      ok: caRes.ok,
      project: caRes.project,
      importedFormat: 'ca_contract',
      unknownFields: caRes.unknownFields,
      validation: caRes.validation,
      contractValidation: caRes.contractValidation,
      issues: caRes.issues,
    };
  }

  // 检查是否属于旧版地图项目源文件 (*.mtproj.json v1.0.0 / v1.1.0)
  if (!('schema_version' in parsed) && typeof parsed.project_format_version === 'string') {
    const legacyCheck = checkSchemaVersion(parsed.project_format_version, {
      isLegacyMapFormat: true,
    });
    if (legacyCheck.status !== 'migratable') {
      return {
        ok: false,
        unknownFields: [],
        issues: [
          {
            id: 'legacy_version_unsupported',
            severity: 'error',
            category: 'schema_version',
            path: 'project_format_version',
            title: '不支持的旧版项目版本号',
            detail: legacyCheck.message,
          },
        ],
      };
    }

    const migratedRes = migrateLegacyMapToWorkbench(parsed, legacyCheck.version);
    if (!migratedRes.ok) {
      return {
        ok: false,
        unknownFields: [],
        issues: migratedRes.issues,
      };
    }

    const validation = validateWorkbenchProject(migratedRes.project, { includeMapTopology: false });
    return {
      ok: validation.valid,
      project: migratedRes.project,
      importedFormat: 'legacy_map',
      migratedFromLegacy: legacyCheck.version,
      unknownFields: auditUnknownFields(migratedRes.project),
      validation,
      issues: validation.issues,
    };
  }

  // 检查统一工作台 Schema 版本
  if (!('schema_version' in parsed)) {
    return {
      ok: false,
      unknownFields: [],
      issues: [
        {
          id: 'missing_schema_version',
          severity: 'error',
          category: 'schema_version',
          path: 'schema_version',
          title: '缺少 schema_version 字段',
          detail: `导入数据未声明 schema_version（当前工作台版本为 ${WORKBENCH_SCHEMA_VERSION}），已拒绝静默假设。`,
        },
      ],
    };
  }

  const versionCheck = checkSchemaVersion(parsed.schema_version);
  if (versionCheck.status === 'invalid' || versionCheck.status === 'unsupported') {
    return {
      ok: false,
      unknownFields: auditUnknownFields(parsed),
      issues: [
        {
          id: 'unsupported_schema_version',
          severity: 'error',
          category: 'schema_version',
          path: 'schema_version',
          title: 'Schema 版本不兼容',
          detail: versionCheck.message,
        },
      ],
    };
  }

  // 执行已注册的同主版本迁移钩子（如有）
  let workingObj: Record<string, unknown> = { ...parsed };
  for (const hook of SCHEMA_MIGRATION_HOOKS) {
    if (workingObj.schema_version === hook.fromVersion) {
      workingObj = hook.migrate(workingObj);
    }
  }

  // 严格校验核心容器结构，绝不静默丢弃或静默覆盖损坏字段
  const structuralIssues: WorkbenchValidationIssue[] = [];
  if (!isPlainObject(workingObj.meta)) {
    structuralIssues.push(
      makeImportError('missing_meta', 'meta', '缺少或损坏的 meta 对象', 'meta 必须是 JSON 对象。')
    );
  }
  if (!isPlainObject(workingObj.map)) {
    structuralIssues.push(
      makeImportError('missing_map', 'map', '缺少或损坏的 map 对象', 'map 必须是 JSON 对象。')
    );
  }
  if (!isPlainObject(workingObj.databases)) {
    structuralIssues.push(
      makeImportError(
        'missing_databases',
        'databases',
        '缺少或损坏的 databases 对象',
        'databases 必须是 JSON 对象。'
      )
    );
  }

  if (structuralIssues.length > 0) {
    return {
      ok: false,
      unknownFields: auditUnknownFields(workingObj),
      issues: structuralIssues,
    };
  }

  // 确保缺失的可选数据库空集合键补全，同时完整保留所有已有数据和未知集合/字段
  const rawDatabases = workingObj.databases as Record<string, unknown>;
  const preservedDatabases: WorkbenchDatabases = {
    ...rawDatabases,
  } as WorkbenchDatabases;
  for (const desc of DATABASE_COLLECTIONS) {
    if (preservedDatabases[desc.key] === undefined) {
      preservedDatabases[desc.key] = [];
    }
  }
  if (Array.isArray(preservedDatabases.characters)) {
    preservedDatabases.characters = preservedDatabases.characters.map(
      migrateLegacyCharacterSixStats
    ) as WorkbenchDatabases['characters'];
  }

  const rawMap = workingObj.map as Record<string, unknown>;
  const preservedBrushes = Array.isArray(rawMap.brushes)
    ? mergeMissingBuiltinBrushesForLegacyMigration(rawMap.brushes as unknown[])
    : (rawMap.brushes as CustomBrush[]);

  const projectCandidate: CthulhuAbyssProject = {
    ...workingObj,
    schema_version: String(workingObj.schema_version),
    meta: { ...(workingObj.meta as CthulhuAbyssProject['meta']) },
    map: {
      ...rawMap,
      brushes: preservedBrushes,
    } as CthulhuAbyssProject['map'],
    databases: preservedDatabases,
  };

  const unknownFields = auditUnknownFields(projectCandidate);
  const validation = validateWorkbenchProject(projectCandidate, { includeMapTopology: false });

  return {
    ok: validation.valid,
    project: projectCandidate,
    importedFormat: 'workbench',
    unknownFields,
    validation,
    issues: validation.issues,
  };
}

/**
 * 统一项目数据导出入口：
 * 保持顶层契约顺序稳定，保留全部扩展字段、未知集合、稳定 ID 与引用关系。
 */
export function exportWorkbenchProject(project: CthulhuAbyssProject): {
  jsonText: string;
  fingerprint: string;
  unknownFields: UnknownFieldEntry[];
} {
  // 按规范字段顺序重建顶层键顺序，同时把未知顶层字段原样追加在末尾
  const { schema_version, meta, map, databases, ...rootUnknown } = project;
  const ordered: Record<string, unknown> = {
    schema_version,
    meta,
    map,
    databases,
    ...rootUnknown,
  };

  const jsonText = JSON.stringify(ordered, null, 2);
  const fingerprint = computeDeterministicHash(jsonText);
  const unknownFields = auditUnknownFields(ordered);
  return { jsonText, fingerprint, unknownFields };
}
