import { MAX_FLOOR_LEVEL, MAX_GRID_DIM, MIN_FLOOR_LEVEL, MIN_GRID_DIM, MODEL_CATALOG, ObjectType } from '../schema/magicTowerSchema';
import { validateMagicTowerProject } from '../schema/validationEngine';
import { buildProjectIdIndex, DATABASE_COLLECTIONS, isValidStableId } from './idRegistry';
import { checkSchemaVersion } from './schemaVersion';
import {
  CthulhuAbyssProject,
  WorkbenchDatabaseCollectionKey,
  WorkbenchRecordBase,
  WorkbenchValidationIssue,
  WorkbenchValidationReport,
} from './types';
import { auditUnknownFields, isPlainObject } from './unknownFields';

const VALID_OBJECT_TYPES = new Set<ObjectType>(['wall', 'floor', 'door', 'stairs', 'monster', 'item']);
const VALID_MODEL_IDS = new Set<string>(MODEL_CATALOG.map((m) => m.model_id));

export interface ReferenceRule {
  sourceCollection: WorkbenchDatabaseCollectionKey;
  field: string;
  isArray: boolean;
  targetType: 'database' | 'floor';
  allowedTargetCollections?: WorkbenchDatabaseCollectionKey[];
  /** 引用悬空时默认是 error；若为可选设计草稿可设为 warning */
  severity?: 'error' | 'warning';
}

/**
 * 可扩展引用校验规则表：后续新增模块字段只需在此追加规则。
 */
export const WORKBENCH_REFERENCE_RULES: ReferenceRule[] = [
  {
    sourceCollection: 'characters',
    field: 'class_id',
    isArray: false,
    targetType: 'database',
    allowedTargetCollections: ['classes'],
  },
  {
    sourceCollection: 'characters',
    field: 'starting_equipment_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['equipments'],
  },
  {
    sourceCollection: 'characters',
    field: 'skill_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['skills'],
  },
  {
    sourceCollection: 'characters',
    field: 'starting_buff_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['buffs'],
  },
  {
    sourceCollection: 'classes',
    field: 'skill_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['skills'],
  },
  {
    sourceCollection: 'monsters',
    field: 'skill_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['skills'],
  },
  {
    sourceCollection: 'monsters',
    field: 'buff_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['buffs'],
  },
  {
    sourceCollection: 'monsters',
    field: 'drop_item_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['items', 'equipments', 'materials'],
  },
  {
    sourceCollection: 'equipments',
    field: 'required_class_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['classes'],
  },
  {
    sourceCollection: 'equipments',
    field: 'skill_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['skills'],
  },
  {
    sourceCollection: 'equipments',
    field: 'buff_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['buffs'],
  },
  {
    sourceCollection: 'equipments',
    field: 'craft_material_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['materials', 'items'],
  },
  {
    sourceCollection: 'skills',
    field: 'buff_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['buffs'],
  },
  {
    sourceCollection: 'skills',
    field: 'required_class_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['classes'],
  },
  {
    sourceCollection: 'items',
    field: 'buff_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['buffs'],
  },
  {
    sourceCollection: 'chests_and_nodes',
    field: 'required_key_item_id',
    isArray: false,
    targetType: 'database',
    allowedTargetCollections: ['items'],
  },
  {
    sourceCollection: 'chests_and_nodes',
    field: 'loot_item_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['items', 'equipments', 'materials'],
  },
  {
    sourceCollection: 'chests_and_nodes',
    field: 'floor_ids',
    isArray: true,
    targetType: 'floor',
  },
  {
    sourceCollection: 'altars',
    field: 'grant_buff_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['buffs'],
  },
  {
    sourceCollection: 'altars',
    field: 'reward_item_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['items', 'equipments', 'materials'],
  },
  {
    sourceCollection: 'altars',
    field: 'floor_ids',
    isArray: true,
    targetType: 'floor',
  },
  {
    sourceCollection: 'quests',
    field: 'prerequisite_quest_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['quests'],
  },
  {
    sourceCollection: 'quests',
    field: 'target_monster_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['monsters'],
  },
  {
    sourceCollection: 'quests',
    field: 'reward_item_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['items', 'equipments', 'materials'],
  },
  {
    sourceCollection: 'quests',
    field: 'floor_ids',
    isArray: true,
    targetType: 'floor',
  },
];

export type WorkbenchValidationRuleFn = (
  project: CthulhuAbyssProject,
  issues: WorkbenchValidationIssue[]
) => void;

const CUSTOM_VALIDATION_RULES: WorkbenchValidationRuleFn[] = [];

export function registerWorkbenchValidationRule(rule: WorkbenchValidationRuleFn): void {
  CUSTOM_VALIDATION_RULES.push(rule);
}

export function validateWorkbenchProject(
  project: CthulhuAbyssProject,
  options?: { includeMapTopology?: boolean }
): WorkbenchValidationReport {
  const issues: WorkbenchValidationIssue[] = [];
  const countsByCollection = {} as Record<WorkbenchDatabaseCollectionKey, number>;
  let totalEntities = 0;

  for (const desc of DATABASE_COLLECTIONS) {
    const arr = project.databases?.[desc.key];
    const count = Array.isArray(arr) ? arr.length : 0;
    countsByCollection[desc.key] = count;
    totalEntities += count;
  }

  // 1. Schema 版本检查
  const versionCheck = checkSchemaVersion(project.schema_version);
  if (versionCheck.status === 'invalid' || versionCheck.status === 'unsupported') {
    issues.push({
      id: 'schema_version_error',
      severity: 'error',
      category: 'schema_version',
      path: 'schema_version',
      title: 'Schema 版本不兼容或格式错误',
      detail: versionCheck.message,
    });
  } else if (versionCheck.status === 'migratable' || versionCheck.status === 'newer_minor') {
    issues.push({
      id: 'schema_version_warning',
      severity: 'warning',
      category: 'schema_version',
      path: 'schema_version',
      title: 'Schema 版本提示',
      detail: versionCheck.message,
    });
  }

  // 2. 必填字段 & 数据类型检查（区分错误与未定草稿警告）
  if (!isPlainObject(project.meta)) {
    issues.push({
      id: 'missing_meta',
      severity: 'error',
      category: 'required_fields',
      path: 'meta',
      title: '缺少项目元数据 (meta)',
      detail: 'project.meta 必须是一个有效对象。',
    });
  } else {
    if (typeof project.meta.project_id !== 'string' || !project.meta.project_id.trim()) {
      issues.push({
        id: 'missing_meta_project_id',
        severity: 'error',
        category: 'required_fields',
        path: 'meta.project_id',
        title: '缺少项目标识符 (meta.project_id)',
        detail: 'meta.project_id 为必填非空字符串。',
      });
    }
    if (typeof project.meta.name !== 'string' || !project.meta.name.trim()) {
      issues.push({
        id: 'missing_meta_name',
        severity: 'warning',
        category: 'required_fields',
        path: 'meta.name',
        title: '项目显示名称尚未填写',
        detail: '建议设置 meta.name 以便工作台与协作者识别。',
      });
    }
  }

  if (!isPlainObject(project.map)) {
    issues.push({
      id: 'missing_map',
      severity: 'error',
      category: 'required_fields',
      path: 'map',
      title: '缺少地图容器 (map)',
      detail: 'project.map 必须是一个有效对象。',
    });
  } else {
    if (!Array.isArray(project.map.brushes)) {
      issues.push({
        id: 'invalid_map_brushes',
        severity: 'error',
        category: 'data_types',
        path: 'map.brushes',
        title: 'map.brushes 类型错误',
        detail: 'map.brushes 必须是数组。',
      });
    } else {
      project.map.brushes.forEach((br, bIdx) => {
        if (!isPlainObject(br)) {
          issues.push({
            id: `invalid_brush_obj_${bIdx}`,
            severity: 'error',
            category: 'data_types',
            path: `map.brushes[${bIdx}]`,
            title: `画笔 #${bIdx} 数据结构无效`,
            detail: '画笔条目必须是对象。',
          });
          return;
        }
        if (typeof br.id !== 'string' || !br.id.trim()) {
          issues.push({
            id: `missing_brush_id_${bIdx}`,
            severity: 'error',
            category: 'required_fields',
            path: `map.brushes[${bIdx}].id`,
            title: `画笔 #${bIdx} 缺少 id`,
            detail: '每个画笔必须具备非空字符串 id。',
          });
        }
        if (typeof br.object_type !== 'string' || !VALID_OBJECT_TYPES.has(br.object_type as ObjectType)) {
          issues.push({
            id: `invalid_brush_object_type_${bIdx}`,
            severity: 'error',
            category: 'data_types',
            path: `map.brushes[${bIdx}].object_type`,
            title: `画笔「${String(br.id || bIdx)}」object_type 无效`,
            detail: `未识别的对象类型 "${String(br.object_type)}"，合法值为 wall/floor/door/stairs/monster/item。`,
          });
        }
        if (typeof br.model_id !== 'string' || !VALID_MODEL_IDS.has(br.model_id)) {
          issues.push({
            id: `invalid_brush_model_id_${bIdx}`,
            severity: 'error',
            category: 'data_types',
            path: `map.brushes[${bIdx}].model_id`,
            title: `画笔「${String(br.id || bIdx)}」model_id 未识别`,
            detail: `模型 ID "${String(br.model_id)}" 不在内置模型目录中，未做静默替换。`,
          });
        }
      });
    }

    const declaredBrushIds = new Set<string>(
      Array.isArray(project.map.brushes)
        ? project.map.brushes
            .filter((b) => isPlainObject(b) && typeof b.id === 'string' && b.id.trim().length > 0)
            .map((b) => b.id)
        : []
    );

    if (!Array.isArray(project.map.floors) || project.map.floors.length === 0) {
      issues.push({
        id: 'invalid_map_floors',
        severity: 'error',
        category: 'required_fields',
        path: 'map.floors',
        title: 'map.floors 缺少有效楼层',
        detail: 'map.floors 必须为至少包含 1 个楼层的数组。',
      });
    } else {
      project.map.floors.forEach((fl, fIdx) => {
        if (!isPlainObject(fl)) {
          issues.push({
            id: `invalid_floor_obj_${fIdx}`,
            severity: 'error',
            category: 'data_types',
            path: `map.floors[${fIdx}]`,
            title: `楼层 #${fIdx} 数据结构无效`,
            detail: '楼层条目必须是对象。',
          });
          return;
        }
        if (typeof fl.floor_id !== 'string' || !fl.floor_id.trim()) {
          issues.push({
            id: `missing_floor_id_${fIdx}`,
            severity: 'error',
            category: 'required_fields',
            path: `map.floors[${fIdx}].floor_id`,
            title: `楼层 #${fIdx} 缺少 floor_id`,
            detail: '每个楼层必须具有唯一非空 floor_id。',
          });
        }
        if (typeof fl.floor_level !== 'number' || Number.isNaN(fl.floor_level)) {
          issues.push({
            id: `invalid_floor_level_${fIdx}`,
            severity: 'error',
            category: 'data_types',
            path: `map.floors[${fIdx}].floor_level`,
            title: `楼层 ${fl.floor_id || fIdx} floor_level 类型错误`,
            detail: 'floor_level 必须为数字。',
          });
        } else if (fl.floor_level < MIN_FLOOR_LEVEL || fl.floor_level > MAX_FLOOR_LEVEL) {
          issues.push({
            id: `out_of_range_floor_level_${fIdx}`,
            severity: 'error',
            category: 'data_types',
            path: `map.floors[${fIdx}].floor_level`,
            title: `楼层 ${fl.floor_id || fIdx} 层号越界`,
            detail: `floor_level=${fl.floor_level} 超出 ${MIN_FLOOR_LEVEL}~${MAX_FLOOR_LEVEL} 允许范围。`,
          });
        }
        if (
          !isPlainObject(fl.grid) ||
          typeof fl.grid.rows !== 'number' ||
          typeof fl.grid.cols !== 'number' ||
          !Number.isInteger(fl.grid.rows) ||
          !Number.isInteger(fl.grid.cols)
        ) {
          issues.push({
            id: `invalid_floor_grid_${fIdx}`,
            severity: 'error',
            category: 'data_types',
            path: `map.floors[${fIdx}].grid`,
            title: `楼层 ${fl.floor_id || fIdx} grid 尺寸类型错误`,
            detail: 'grid.rows 与 grid.cols 必须为整数。',
          });
        } else {
          if (
            typeof fl.grid.tile_size_m !== 'number' ||
            Number.isNaN(fl.grid.tile_size_m) ||
            fl.grid.tile_size_m <= 0
          ) {
            issues.push({
              id: `invalid_floor_tile_size_${fIdx}`,
              severity: 'error',
              category: 'data_types',
              path: `map.floors[${fIdx}].grid.tile_size_m`,
              title: `楼层 ${fl.floor_id || fIdx} tile_size_m 无效`,
              detail: 'grid.tile_size_m 必须为大于 0 的数字。',
            });
          }
          if (
            fl.grid.rows < MIN_GRID_DIM ||
            fl.grid.rows > MAX_GRID_DIM ||
            fl.grid.cols < MIN_GRID_DIM ||
            fl.grid.cols > MAX_GRID_DIM
          ) {
            issues.push({
              id: `floor_grid_range_${fIdx}`,
              severity: 'error',
              category: 'data_types',
              path: `map.floors[${fIdx}].grid`,
              title: `楼层 ${fl.floor_id} 尺寸越界`,
              detail: `网格尺寸 ${fl.grid.rows}×${fl.grid.cols} 超出 ${MIN_GRID_DIM}~${MAX_GRID_DIM} 允许范围。`,
            });
          } else if (
            !Array.isArray(fl.cells) ||
            fl.cells.length !== fl.grid.rows ||
            fl.cells.some((r) => !Array.isArray(r) || r.length !== fl.grid.cols)
          ) {
            issues.push({
              id: `floor_cells_shape_${fIdx}`,
              severity: 'error',
              category: 'data_types',
              path: `map.floors[${fIdx}].cells`,
              title: `楼层 ${fl.floor_id} cells 矩阵维度不匹配`,
              detail: `cells 必须为严格 ${fl.grid.rows} × ${fl.grid.cols} 二维数组。`,
            });
          } else if (declaredBrushIds.size > 0) {
            const unknownCellRefs = new Set<string>();
            for (const rowArr of fl.cells) {
              for (const cellVal of rowArr) {
                if (typeof cellVal !== 'string' || !declaredBrushIds.has(cellVal)) {
                  unknownCellRefs.add(String(cellVal));
                }
              }
            }
            if (unknownCellRefs.size > 0) {
              issues.push({
                id: `floor_unknown_brush_refs_${fIdx}`,
                severity: 'error',
                category: 'reference_integrity',
                path: `map.floors[${fIdx}].cells`,
                title: `楼层 ${fl.floor_id} 引用了未定义的画笔 ID`,
                detail: `cells 中存在未在 map.brushes 中声明的画笔 ID：${Array.from(unknownCellRefs).slice(0, 8).join(', ')}`,
              });
            }
          }
        }
      });
    }
  }

  if (!isPlainObject(project.databases)) {
    issues.push({
      id: 'missing_databases',
      severity: 'error',
      category: 'required_fields',
      path: 'databases',
      title: '缺少统一数据库容器 (databases)',
      detail: 'project.databases 必须是包含各类型集合的对象。',
    });
  } else {
    for (const desc of DATABASE_COLLECTIONS) {
      const list = project.databases[desc.key];
      if (list === undefined) {
        issues.push({
          id: `missing_collection_${desc.key}`,
          severity: 'warning',
          category: 'required_fields',
          path: `databases.${desc.key}`,
          title: `未显式声明 ${desc.label} 集合`,
          detail: `建议保留 databases.${desc.key}: [] 以便后续模块扩展。`,
        });
        continue;
      }
      if (!Array.isArray(list)) {
        issues.push({
          id: `invalid_collection_type_${desc.key}`,
          severity: 'error',
          category: 'data_types',
          path: `databases.${desc.key}`,
          title: `databases.${desc.key} 类型错误`,
          detail: `${desc.label} 集合必须是数组，当前类型为 ${typeof list}。`,
        });
        continue;
      }

      list.forEach((rec, idx) => {
        const recPath = `databases.${desc.key}[${idx}]`;
        if (!isPlainObject(rec)) {
          issues.push({
            id: `invalid_record_${desc.key}_${idx}`,
            severity: 'error',
            category: 'data_types',
            path: recPath,
            title: `${desc.label} 条目 #${idx} 非对象`,
            detail: '数据库记录必须是 JSON 对象。',
          });
          return;
        }
        const typedRec = rec as WorkbenchRecordBase;
        if (typeof typedRec.id !== 'string' || !typedRec.id.trim()) {
          issues.push({
            id: `missing_id_${desc.key}_${idx}`,
            severity: 'error',
            category: 'required_fields',
            path: `${recPath}.id`,
            title: `${desc.label} #${idx} 缺少唯一 ID`,
            detail: `每条记录必须包含非空字符串 id（例如 ${desc.defaultPrefix}-001）。`,
          });
        } else if (!isValidStableId(typedRec.id)) {
          issues.push({
            id: `nonstandard_id_${desc.key}_${idx}`,
            severity: 'warning',
            category: 'required_fields',
            path: `${recPath}.id`,
            title: `ID「${typedRec.id}」未采用推荐格式`,
            detail: `推荐使用「${desc.defaultPrefix}-001」格式的稳定大写前缀 ID，避免与显示名称混淆。`,
            entity_id: typedRec.id,
          });
        }

        if (typeof typedRec.name !== 'string' || !typedRec.name.trim()) {
          issues.push({
            id: `draft_name_${desc.key}_${idx}`,
            severity: 'warning',
            category: 'required_fields',
            path: `${recPath}.name`,
            title: `${typedRec.id || `${desc.label}#${idx}`} 尚未填写显示名称`,
            detail: '草稿记录可以暂未定名，但不影响 ID 引用稳定性。',
            entity_id: typeof typedRec.id === 'string' ? typedRec.id : undefined,
          });
        }

        if (
          typedRec.tags !== undefined &&
          (!Array.isArray(typedRec.tags) || typedRec.tags.some((t) => typeof t !== 'string'))
        ) {
          issues.push({
            id: `invalid_tags_${desc.key}_${idx}`,
            severity: 'error',
            category: 'data_types',
            path: `${recPath}.tags`,
            title: `${typedRec.id || recPath} tags 字段类型错误`,
            detail: 'tags 必须为字符串数组 (string[])。',
            entity_id: typeof typedRec.id === 'string' ? typedRec.id : undefined,
          });
        }
      });
    }
  }

  // 3. ID 重复检查
  const idIndex = buildProjectIdIndex(project);
  for (const [id, locations] of idIndex.byId.entries()) {
    const dbLocs = locations.filter((l) => l.scope === 'database');
    if (dbLocs.length > 1) {
      issues.push({
        id: `duplicate_db_id_${id}`,
        severity: 'error',
        category: 'duplicate_ids',
        path: dbLocs.map((l) => l.path).join(', '),
        title: `检测到重复的实体 ID：${id}`,
        detail: `ID「${id}」在 ${dbLocs.length} 个位置重复出现：${dbLocs.map((l) => l.path).join(' 与 ')}。`,
        entity_id: id,
      });
    }

    const floorLocs = locations.filter((l) => l.scope === 'floor');
    if (floorLocs.length > 1) {
      issues.push({
        id: `duplicate_floor_id_${id}`,
        severity: 'error',
        category: 'duplicate_ids',
        path: floorLocs.map((l) => l.path).join(', '),
        title: `检测到重复的楼层 ID：${id}`,
        detail: `floor_id「${id}」重复出现于 ${floorLocs.map((l) => l.path).join(' 与 ')}。`,
      });
    }

    const brushLocs = locations.filter((l) => l.scope === 'brush');
    if (brushLocs.length > 1) {
      issues.push({
        id: `duplicate_brush_id_${id}`,
        severity: 'error',
        category: 'duplicate_ids',
        path: brushLocs.map((l) => l.path).join(', '),
        title: `检测到重复的画笔 ID：${id}`,
        detail: `brush.id「${id}」重复出现于 ${brushLocs.map((l) => l.path).join(' 与 ')}。`,
      });
    }
  }

  // 4. 引用对象是否存在检查（跨表引用 + 地图画笔/实体引用）
  if (isPlainObject(project.databases)) {
    for (const rule of WORKBENCH_REFERENCE_RULES) {
      const list = project.databases[rule.sourceCollection];
      if (!Array.isArray(list)) continue;

      list.forEach((rec, idx) => {
        if (!isPlainObject(rec)) return;
        const rawVal = rec[rule.field];
        if (rawVal === undefined || rawVal === null || rawVal === '') return;

        const values: unknown[] = rule.isArray ? (Array.isArray(rawVal) ? rawVal : [rawVal]) : [rawVal];
        if (rule.isArray && !Array.isArray(rawVal)) {
          issues.push({
            id: `ref_type_${rule.sourceCollection}_${idx}_${rule.field}`,
            severity: 'error',
            category: 'data_types',
            path: `databases.${rule.sourceCollection}[${idx}].${rule.field}`,
            title: `引用字段 ${rule.field} 应为数组`,
            detail: `字段 ${rule.field} 期望 string[] 引用 ID 列表。`,
            entity_id: typeof rec.id === 'string' ? rec.id : undefined,
          });
          return;
        }

        values.forEach((refId, rIdx) => {
          const refPath = `databases.${rule.sourceCollection}[${idx}].${rule.field}${
            rule.isArray ? `[${rIdx}]` : ''
          }`;
          if (typeof refId !== 'string' || !refId.trim()) {
            issues.push({
              id: `ref_empty_${refPath}`,
              severity: 'warning',
              category: 'reference_integrity',
              path: refPath,
              title: `${String(rec.id || idx)} 包含空引用项`,
              detail: `${rule.field} 中存在空字符串引用。`,
              entity_id: typeof rec.id === 'string' ? rec.id : undefined,
            });
            return;
          }

          if (rule.targetType === 'floor') {
            if (!idIndex.floorIds.has(refId)) {
              issues.push({
                id: `dangling_floor_ref_${refPath}_${refId}`,
                severity: rule.severity ?? 'error',
                category: 'reference_integrity',
                path: refPath,
                title: `引用了不存在的楼层：${refId}`,
                detail: `实体「${String(rec.id || idx)}」的 ${rule.field} 指向未创建的 floor_id「${refId}」。`,
                entity_id: typeof rec.id === 'string' ? rec.id : undefined,
              });
            }
            return;
          }

          const target = idIndex.databaseRecordsById.get(refId);
          if (!target) {
            issues.push({
              id: `dangling_ref_${refPath}_${refId}`,
              severity: rule.severity ?? 'error',
              category: 'reference_integrity',
              path: refPath,
              title: `引用的对象不存在：${refId}`,
              detail: `实体「${String(rec.id || idx)}」的 ${rule.field} 引用了「${refId}」，但数据库中不存在该 ID。`,
              entity_id: typeof rec.id === 'string' ? rec.id : undefined,
            });
          } else if (
            rule.allowedTargetCollections &&
            !rule.allowedTargetCollections.includes(target.collection)
          ) {
            issues.push({
              id: `wrong_ref_type_${refPath}_${refId}`,
              severity: 'error',
              category: 'reference_integrity',
              path: refPath,
              title: `引用对象类型不匹配：${refId}`,
              detail: `${rule.field} 期望引用 ${rule.allowedTargetCollections.join(' / ')}，但「${refId}」属于 ${target.collection}。`,
              entity_id: typeof rec.id === 'string' ? rec.id : undefined,
            });
          }
        });
      });
    }
  }

  // 检查地图画笔或单格覆盖上声明的 ref_id 是否存在
  if (Array.isArray(project.map?.brushes)) {
    project.map.brushes.forEach((br, idx) => {
      if (br && typeof br.ref_id === 'string' && br.ref_id.trim()) {
        if (!idIndex.databaseRecordsById.has(br.ref_id.trim())) {
          issues.push({
            id: `brush_dangling_ref_${idx}`,
            severity: 'error',
            category: 'reference_integrity',
            path: `map.brushes[${idx}].ref_id`,
            title: `画笔「${br.name}」绑定了不存在的实体 ID：${br.ref_id}`,
            detail: `map.brushes[${idx}].ref_id 指向「${br.ref_id}」，但数据库中未找到对应条目。`,
            entity_id: br.ref_id,
          });
        }
      }
    });
  }

  if (Array.isArray(project.map?.floors)) {
    project.map.floors.forEach((fl, fIdx) => {
      if (!fl) return;
      if (isPlainObject(fl.cell_overrides)) {
        for (const [ck, ov] of Object.entries(fl.cell_overrides)) {
          if (ov && typeof ov.ref_id === 'string' && ov.ref_id.trim()) {
            if (!idIndex.databaseRecordsById.has(ov.ref_id.trim())) {
              issues.push({
                id: `cell_dangling_ref_${fIdx}_${ck}`,
                severity: 'error',
                category: 'reference_integrity',
                path: `map.floors[${fIdx}].cell_overrides.${ck}.ref_id`,
                title: `楼层 ${fl.floor_id} 格子 ${ck} 绑定了不存在的实体 ID：${ov.ref_id}`,
                detail: `cell_overrides.${ck}.ref_id 指向「${ov.ref_id}」，但数据库中未找到对应条目。`,
                entity_id: ov.ref_id,
              });
            }
          }
        }
      }
      if (isPlainObject(fl.extra_placements)) {
        for (const [ck, placements] of Object.entries(fl.extra_placements)) {
          if (!Array.isArray(placements) || placements.length === 0) continue;
          issues.push({
            id: `cell_overlap_resource_${fIdx}_${ck}`,
            severity: 'error',
            category: 'data_types',
            path: `map.floors[${fIdx}].extra_placements.${ck}`,
            title: `楼层 ${fl.floor_id} 格子 ${ck} 存在资源点重叠`,
            detail: `格子 ${ck} 存在 ${placements.length} 条重叠放置记录，请清理重叠资源。`,
          });
          placements.forEach((p, pIdx) => {
            if (p && typeof p.ref_id === 'string' && p.ref_id.trim()) {
              if (!idIndex.databaseRecordsById.has(p.ref_id.trim())) {
                issues.push({
                  id: `extra_dangling_ref_${fIdx}_${ck}_${pIdx}`,
                  severity: 'error',
                  category: 'reference_integrity',
                  path: `map.floors[${fIdx}].extra_placements.${ck}[${pIdx}].ref_id`,
                  title: `楼层 ${fl.floor_id} 叠放记录引用了不存在的实体 ID：${p.ref_id}`,
                  detail: `未在数据库中找到 ID「${p.ref_id}」。`,
                  entity_id: p.ref_id,
                });
              }
            }
          });
        }
      }
    });
  }

  // 5. 可选整合地图拓扑校验摘要
  if (options?.includeMapTopology && Array.isArray(project.map?.floors) && project.map.floors.length > 0) {
    const legacyView = {
      project_format_version: '1.1.0',
      project_id: project.meta?.project_id || 'cthulhu_abyss',
      map_version: project.map.map_version || '1.0.0',
      active_floor_id: project.map.active_floor_id || project.map.floors[0].floor_id,
      brushes: project.map.brushes || [],
      floors: project.map.floors,
      updated_at: project.meta?.updated_at || '',
    };
    const mapReport = validateMagicTowerProject(legacyView, undefined, project.databases);
    mapReport.issues.forEach((mi) => {
      issues.push({
        id: `map_topo_${mi.id}`,
        severity: mi.severity,
        category: 'map_topology',
        path: `map.floors(${legacyView.active_floor_id})`,
        title: `[地图拓扑] ${mi.title}`,
        detail: mi.detail,
      });
    });
  }

  // 6. 执行外部注册的扩展校验规则
  for (const ruleFn of CUSTOM_VALIDATION_RULES) {
    ruleFn(project, issues);
  }

  const unknownFields = auditUnknownFields(project);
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
      totalEntities,
      totalFloors: Array.isArray(project.map?.floors) ? project.map.floors.length : 0,
      totalBrushes: Array.isArray(project.map?.brushes) ? project.map.brushes.length : 0,
      unknownFieldCount: unknownFields.length,
      countsByCollection,
    },
  };
}
