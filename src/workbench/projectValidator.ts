import { cellKey, MAX_FLOOR_LEVEL, MAX_GRID_DIM, MIN_FLOOR_LEVEL, MIN_GRID_DIM, MODEL_CATALOG, ObjectType } from '../schema/magicTowerSchema';
import { validateMagicTowerProject } from '../schema/validationEngine';
import { buildProjectIdIndex, CA_CONTRACT_ID_REGEX, DATABASE_COLLECTIONS, isValidStableId } from './idRegistry';
import { checkSchemaVersion } from './schemaVersion';
import {
  AltarRecord,
  CharacterRecord,
  CthulhuAbyssProject,
  EncounterRecord,
  EquipmentRecord,
  MonsterRecord,
  ResourceNodeRecord,
  ShopRecord,
  SkillRecord,
  MapCellPlacement,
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
    field: 'exclusive_artifact_id',
    isArray: false,
    targetType: 'database',
    allowedTargetCollections: ['items', 'equipments'],
  },
  {
    sourceCollection: 'characters',
    field: 'artifact_id',
    isArray: false,
    targetType: 'database',
    allowedTargetCollections: ['equipments'],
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
    field: 'trait_skill_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['skills'],
  },
  {
    sourceCollection: 'characters',
    field: 'divine_trait_skill_ids',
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
    sourceCollection: 'monsters',
    field: 'floor_ids',
    isArray: true,
    targetType: 'floor',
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
    field: 'owner_character_id',
    isArray: false,
    targetType: 'database',
    allowedTargetCollections: ['characters'],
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
    sourceCollection: 'items',
    field: 'related_material_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['materials', 'items'],
  },
  {
    sourceCollection: 'items',
    field: 'linked_spring_node_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['chests_and_nodes'],
  },
  {
    sourceCollection: 'materials',
    field: 'related_material_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['materials', 'items'],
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
    field: 'linked_encounter_id',
    isArray: false,
    targetType: 'database',
    allowedTargetCollections: ['encounters'],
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
    field: 'recorded_equipment_id',
    isArray: false,
    targetType: 'database',
    allowedTargetCollections: ['equipments'],
  },
  {
    sourceCollection: 'altars',
    field: 'affected_chest_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['chests_and_nodes'],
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
  {
    sourceCollection: 'encounters',
    field: 'floor_ids',
    isArray: true,
    targetType: 'floor',
  },
  {
    sourceCollection: 'encounters',
    field: 'ally_global_buff_ids',
    isArray: true,
    targetType: 'database',
    allowedTargetCollections: ['buffs'],
  },
  {
    sourceCollection: 'shops',
    field: 'currency_item_id',
    isArray: false,
    targetType: 'database',
    allowedTargetCollections: ['items'],
  },
  {
    sourceCollection: 'shops',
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
            severity: 'info',
            category: 'required_fields',
            path: `${recPath}.name`,
            title: `[未完成设计草稿] ${typedRec.id || `${desc.label}#${idx}`} 尚未填写名称`,
            detail: '草稿记录可以暂未定名并正常保存，不影响 ID 引用稳定性。',
            entity_id: typeof typedRec.id === 'string' ? typedRec.id : undefined,
          });
        }

        // 未完成设计草稿提示（severity='info'，绝不阻止保存）
        const isMarkedDraft = typedRec.draft_status === 'draft';
        const monRec = typedRec as MonsterRecord;
        const hasMonsterGrades =
          typeof monRec.hp_grade === 'number' && typeof monRec.patk_grade === 'number';
        const isMonsterMissingStats =
          desc.key === 'monsters' &&
          !hasMonsterGrades &&
          (typeof monRec.hp !== 'number' || typeof monRec.atk !== 'number');
        const isEquipTbd =
          desc.key === 'equipments' &&
          Array.isArray((typedRec as EquipmentRecord).special_effects) &&
          (typedRec as EquipmentRecord).special_effects!.some((ef) => ef?.status === 'tbd');

        if (isMarkedDraft || isMonsterMissingStats || isEquipTbd) {
          const hints: string[] = [];
          if (isMarkedDraft) hints.push('已标记为待定草稿');
          if (isMonsterMissingStats) hints.push('怪物基础属性（HP/攻击）待定');
          if (isEquipTbd) hints.push('包含待定特殊效果条目');
          issues.push({
            id: `draft_tbd_${desc.key}_${idx}`,
            severity: 'info',
            category: 'required_fields',
            path: recPath,
            title: `[设计草稿待定] ${typedRec.name || typedRec.id}`,
            detail: `${hints.join('；')}。可随时正常保存，后续补全数值即可。`,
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

    // 校验结构化嵌套引用：monsters.drop_configs[].item_id 与 equipments.craft_materials[].material_id
    if (Array.isArray(project.databases.monsters)) {
      project.databases.monsters.forEach((mon, idx) => {
        if (!isPlainObject(mon) || !Array.isArray(mon.drop_configs)) return;
        mon.drop_configs.forEach((cfg, cIdx) => {
          if (!cfg || typeof cfg.item_id !== 'string' || !cfg.item_id.trim()) return;
          const hit = idIndex.databaseRecordsById.get(cfg.item_id.trim());
          if (!hit) {
            issues.push({
              id: `dangling_drop_cfg_${idx}_${cIdx}`,
              severity: 'error',
              category: 'reference_integrity',
              path: `databases.monsters[${idx}].drop_configs[${cIdx}].item_id`,
              title: `怪物掉落引用了不存在的对象：${cfg.item_id}`,
              detail: `怪物「${String(mon.name || mon.id)}」的掉落配置引用了「${cfg.item_id}」，但数据库中不存在。`,
              entity_id: typeof mon.id === 'string' ? mon.id : undefined,
            });
          } else if (!['items', 'equipments', 'materials'].includes(hit.collection)) {
            issues.push({
              id: `wrong_drop_cfg_${idx}_${cIdx}`,
              severity: 'error',
              category: 'reference_integrity',
              path: `databases.monsters[${idx}].drop_configs[${cIdx}].item_id`,
              title: `怪物掉落引用类型不匹配：${cfg.item_id}`,
              detail: `drop_configs[].item_id 期望引用 items/equipments/materials，但「${cfg.item_id}」属于 ${hit.collection}。`,
              entity_id: typeof mon.id === 'string' ? mon.id : undefined,
            });
          }
        });
      });
    }

    if (Array.isArray(project.databases.equipments)) {
      project.databases.equipments.forEach((eqp, idx) => {
        if (!isPlainObject(eqp) || !Array.isArray(eqp.craft_materials)) return;
        eqp.craft_materials.forEach((mat, mIdx) => {
          if (!mat || typeof mat.material_id !== 'string' || !mat.material_id.trim()) return;
          const hit = idIndex.databaseRecordsById.get(mat.material_id.trim());
          if (!hit) {
            issues.push({
              id: `dangling_craft_mat_${idx}_${mIdx}`,
              severity: 'error',
              category: 'reference_integrity',
              path: `databases.equipments[${idx}].craft_materials[${mIdx}].material_id`,
              title: `装备锻造配方引用了不存在的材料：${mat.material_id}`,
              detail: `装备「${String(eqp.name || eqp.id)}」的配方引用了「${mat.material_id}」，但数据库中不存在。`,
              entity_id: typeof eqp.id === 'string' ? eqp.id : undefined,
            });
          } else if (!['materials', 'items'].includes(hit.collection)) {
            issues.push({
              id: `wrong_craft_mat_${idx}_${mIdx}`,
              severity: 'error',
              category: 'reference_integrity',
              path: `databases.equipments[${idx}].craft_materials[${mIdx}].material_id`,
              title: `装备锻造材料类型不匹配：${mat.material_id}`,
              detail: `craft_materials[].material_id 期望引用 materials/items，但「${mat.material_id}」属于 ${hit.collection}。`,
              entity_id: typeof eqp.id === 'string' ? eqp.id : undefined,
            });
          }
        });
      });
    }

    // 校验特殊容器道具（如雪花石膏瓶）引用的节点必须为圣泉 (node_kind === 'spring')
    if (Array.isArray(project.databases.items)) {
      project.databases.items.forEach((it, idx) => {
        if (!isPlainObject(it) || !Array.isArray(it.linked_spring_node_ids)) return;
        it.linked_spring_node_ids.forEach((sid, sIdx) => {
          if (typeof sid !== 'string' || !sid.trim()) return;
          const hit = idIndex.databaseRecordsById.get(sid.trim());
          if (hit && hit.collection === 'chests_and_nodes') {
            const node = hit.record as ResourceNodeRecord;
            if (node.node_kind !== 'spring') {
              issues.push({
                id: `item_spring_wrong_kind_${idx}_${sIdx}`,
                severity: 'error',
                category: 'reference_integrity',
                path: `databases.items[${idx}].linked_spring_node_ids[${sIdx}]`,
                title: `容器道具「${it.name || it.id}」引用的资源点非圣泉`,
                detail: `目标「${sid}」的 node_kind 为 "${node.node_kind || 'chest'}"，应为 "spring"。`,
                entity_id: it.id,
              });
            }
          }
        });
      });
    }

    const floorMap = new Map(
      (Array.isArray(project.map?.floors) ? project.map.floors : []).map((f) => [f.floor_id, f])
    );
    const brushById = new Map(
      (Array.isArray(project.map?.brushes) ? project.map.brushes : []).map((b) => [b.id, b])
    );

    const validateMapPlacement = (
      placement: MapCellPlacement,
      basePath: string,
      ownerId: string,
      ownerLabel: string
    ) => {
      if (!placement || typeof placement.floor_id !== 'string' || !placement.floor_id.trim()) {
        issues.push({
          id: `placement_missing_floor_${basePath}`,
          severity: 'warning',
          category: 'reference_integrity',
          path: basePath,
          title: `${ownerLabel} 地图坐标缺少 floor_id`,
          detail: '请指定有效楼层 ID 或移除空坐标项。',
          entity_id: ownerId,
        });
        return;
      }
      const fl = floorMap.get(placement.floor_id);
      if (!fl) {
        issues.push({
          id: `placement_dangling_floor_${basePath}`,
          severity: 'error',
          category: 'reference_integrity',
          path: basePath,
          title: `${ownerLabel} 地图坐标指向不存在的楼层：${placement.floor_id}`,
          detail: `楼层「${placement.floor_id}」不存在。`,
          entity_id: ownerId,
        });
        return;
      }
      if (
        typeof placement.row !== 'number' ||
        typeof placement.col !== 'number' ||
        placement.row < 0 ||
        placement.row >= fl.grid.rows ||
        placement.col < 0 ||
        placement.col >= fl.grid.cols
      ) {
        issues.push({
          id: `placement_oob_${basePath}`,
          severity: 'error',
          category: 'data_types',
          path: basePath,
          title: `${ownerLabel} 在楼层 ${fl.floor_id} 的坐标越界`,
          detail: `坐标 (${placement.row}, ${placement.col}) 超出网格 ${fl.grid.rows}×${fl.grid.cols} 范围。`,
          entity_id: ownerId,
        });
      }
    };

    // 校验宝箱与圣泉嵌套引用与地图坐标
    if (Array.isArray(project.databases.chests_and_nodes)) {
      project.databases.chests_and_nodes.forEach((rn, idx) => {
        if (!isPlainObject(rn)) return;
        const rnLabel = String(rn.name || rn.id || idx);
        const checkLootItemRef = (itemId: unknown, refPath: string, label: string) => {
          if (typeof itemId !== 'string' || !itemId.trim()) return;
          const hit = idIndex.databaseRecordsById.get(itemId.trim());
          if (!hit) {
            issues.push({
              id: `dangling_${refPath}`,
              severity: 'error',
              category: 'reference_integrity',
              path: refPath,
              title: `${label}引用了不存在的对象：${itemId}`,
              detail: `${rnLabel} 引用了「${itemId}」，但数据库中不存在。`,
              entity_id: rn.id,
            });
          } else if (!['items', 'equipments', 'materials'].includes(hit.collection)) {
            issues.push({
              id: `wrong_${refPath}`,
              severity: 'error',
              category: 'reference_integrity',
              path: refPath,
              title: `${label}引用类型不匹配：${itemId}`,
              detail: `期望引用 items/equipments/materials，但「${itemId}」属于 ${hit.collection}。`,
              entity_id: rn.id,
            });
          }
        };

        rn.fixed_rewards?.forEach((fx, fxIdx) => {
          checkLootItemRef(
            fx?.item_id,
            `databases.chests_and_nodes[${idx}].fixed_rewards[${fxIdx}].item_id`,
            '宝箱固定奖励'
          );
        });
        rn.random_loot_pool?.forEach((rp, rpIdx) => {
          checkLootItemRef(
            rp?.item_id,
            `databases.chests_and_nodes[${idx}].random_loot_pool[${rpIdx}].item_id`,
            '宝箱随机奖池'
          );
        });
        if (rn.trigger_conditions?.required_defeat_encounter_id) {
          const eid = rn.trigger_conditions.required_defeat_encounter_id.trim();
          const hit = idIndex.databaseRecordsById.get(eid);
          if (!hit || hit.collection !== 'encounters') {
            issues.push({
              id: `chest_trigger_enc_${idx}`,
              severity: 'error',
              category: 'reference_integrity',
              path: `databases.chests_and_nodes[${idx}].trigger_conditions.required_defeat_encounter_id`,
              title: `宝箱前置遭遇引用无效：${eid}`,
              detail: `required_defeat_encounter_id 必须引用 encounters 集合，当前未找到或类型不匹配。`,
              entity_id: rn.id,
            });
          }
        }
        if (rn.extra_drink_rule?.boosted_by_altar_id) {
          const aid = rn.extra_drink_rule.boosted_by_altar_id.trim();
          const hit = idIndex.databaseRecordsById.get(aid);
          if (!hit || hit.collection !== 'altars') {
            issues.push({
              id: `spring_altar_ref_${idx}`,
              severity: 'error',
              category: 'reference_integrity',
              path: `databases.chests_and_nodes[${idx}].extra_drink_rule.boosted_by_altar_id`,
              title: `圣泉强化祭坛引用无效：${aid}`,
              detail: `boosted_by_altar_id 必须引用 altars 集合，当前未找到或类型不匹配。`,
              entity_id: rn.id,
            });
          }
        }
        rn.map_positions?.forEach((pos, pIdx) => {
          validateMapPlacement(
            pos,
            `databases.chests_and_nodes[${idx}].map_positions[${pIdx}]`,
            rn.id,
            rnLabel
          );
        });
      });
    }

    // 校验祭坛（8 条规则结构完整性、4 阶结构、可绕过路径检查、嵌套引用）
    if (Array.isArray(project.databases.altars)) {
      project.databases.altars.forEach((alt, idx) => {
        if (!isPlainObject(alt)) return;
        const altLabel = String(alt.name || alt.id || idx);

        if (Array.isArray(alt.tiers)) {
          const tierNums = new Set(alt.tiers.map((t) => t?.tier));
          if ([1, 2, 3, 4].some((n) => !tierNums.has(n as 1 | 2 | 3 | 4))) {
            issues.push({
              id: `altar_tiers_incomplete_${idx}`,
              severity: 'warning',
              category: 'required_fields',
              path: `databases.altars[${idx}].tiers`,
              title: `祭坛「${altLabel}」缺少完整的 1~4 阶梯配置`,
              detail: '祭坛规则按触碰次数第 1/2/3/≥4 次对应 1~4 阶，请补全 4 阶条目。',
              entity_id: alt.id,
            });
          }
          alt.tiers.forEach((tier, tIdx) => {
            tier?.grant_buff_ids?.forEach((bid, bIdx) => {
              const hit = idIndex.databaseRecordsById.get(bid);
              if (!hit || hit.collection !== 'buffs') {
                issues.push({
                  id: `altar_tier_buff_${idx}_${tIdx}_${bIdx}`,
                  severity: 'error',
                  category: 'reference_integrity',
                  path: `databases.altars[${idx}].tiers[${tIdx}].grant_buff_ids[${bIdx}]`,
                  title: `祭坛阶梯 Buff 引用无效：${bid}`,
                  detail: `${altLabel} 第 ${tier.tier} 阶引用了不存在或非 buffs 类型的「${bid}」。`,
                  entity_id: alt.id,
                });
              }
            });
            tier?.effect_item_ids?.forEach((iid, iIdx) => {
              const hit = idIndex.databaseRecordsById.get(iid);
              if (!hit || !['items', 'equipments', 'materials'].includes(hit.collection)) {
                issues.push({
                  id: `altar_tier_item_${idx}_${tIdx}_${iIdx}`,
                  severity: 'error',
                  category: 'reference_integrity',
                  path: `databases.altars[${idx}].tiers[${tIdx}].effect_item_ids[${iIdx}]`,
                  title: `祭坛阶梯道具引用无效：${iid}`,
                  detail: `${altLabel} 第 ${tier.tier} 阶引用了无效物品「${iid}」。`,
                  entity_id: alt.id,
                });
              }
            });
          });
        }

        if (alt.touch_rules) {
          if (alt.touch_rules.reset_on_reenter_pyramid === true) {
            issues.push({
              id: `altar_reset_violation_${idx}`,
              severity: 'error',
              category: 'data_types',
              path: `databases.altars[${idx}].touch_rules.reset_on_reenter_pyramid`,
              title: `祭坛「${altLabel}」违反重新进入金字塔不重置次数规则`,
              detail: '规则规定再次进入金字塔不会重置触碰计数（reset_on_reenter_pyramid 必须为 false）。',
              entity_id: alt.id,
            });
          }
          if (
            typeof alt.touch_rules.max_altar_effects_per_character_per_run === 'number' &&
            alt.touch_rules.max_altar_effects_per_character_per_run !== 1
          ) {
            issues.push({
              id: `altar_max_effects_${idx}`,
              severity: 'warning',
              category: 'data_types',
              path: `databases.altars[${idx}].touch_rules.max_altar_effects_per_character_per_run`,
              title: `祭坛「${altLabel}」单次探索效果上限非 1`,
              detail: '标准规则为单次探索中每个角色最多同时承受 1 个诅咒或祝福。',
              entity_id: alt.id,
            });
          }
        }

        alt.map_positions?.forEach((pos, pIdx) => {
          validateMapPlacement(pos, `databases.altars[${idx}].map_positions[${pIdx}]`, alt.id, altLabel);
        });

        // 检查祭坛在地图上是否可绕过（收集 map_positions 与格位绑定该祭坛的位置）
        const checkBypass = !alt.touch_rules || alt.touch_rules.require_bypassable_path !== false;
        if (checkBypass) {
          const placementsToTest: Array<{ floorId: string; row: number; col: number }> = [];
          (alt.map_positions ?? []).forEach((p) => {
            if (p?.floor_id) placementsToTest.push({ floorId: p.floor_id, row: p.row, col: p.col });
          });
          for (const fl of floorMap.values()) {
            const rows = fl.grid?.rows ?? 0;
            const cols = fl.grid?.cols ?? 0;
            for (let r = 0; r < rows; r++) {
              for (let c = 0; c < cols; c++) {
                const ck = cellKey(r, c);
                const ov = fl.cell_overrides?.[ck];
                const bid = fl.cells?.[r]?.[c];
                const br = bid ? brushById.get(bid) : undefined;
                if (ov?.ref_id === alt.id || (!ov?.ref_id && br?.ref_id === alt.id)) {
                  if (!placementsToTest.some((pt) => pt.floorId === fl.floor_id && pt.row === r && pt.col === c)) {
                    placementsToTest.push({ floorId: fl.floor_id, row: r, col: c });
                  }
                }
              }
            }
          }

          for (const pt of placementsToTest) {
            const fl = floorMap.get(pt.floorId);
            if (!fl || !Array.isArray(fl.cells)) continue;
            const rows = fl.grid.rows;
            const cols = fl.grid.cols;
            if (pt.row < 0 || pt.row >= rows || pt.col < 0 || pt.col >= cols) continue;

            const isPassableWithoutAltar = (r: number, c: number) => {
              if (r === pt.row && c === pt.col) return false;
              const b = brushById.get(fl.cells[r]?.[c]);
              return b ? b.object_type !== 'wall' : true;
            };
            // Find any non-wall anchor & count reachable non-wall cells excluding altar tile vs including
            const walkableTotal: Array<[number, number]> = [];
            for (let r = 0; r < rows; r++) {
              for (let c = 0; c < cols; c++) {
                if (r === pt.row && c === pt.col) continue;
                const b = brushById.get(fl.cells[r]?.[c]);
                if (b && b.object_type !== 'wall') {
                  walkableTotal.push([r, c]);
                }
              }
            }
            if (walkableTotal.length > 1) {
              // Pick stairs_down or first walkable cell as BFS root
              let startCell = walkableTotal[0];
              for (const [r, c] of walkableTotal) {
                const b = brushById.get(fl.cells[r]?.[c]);
                if (b?.object_type === 'stairs') {
                  startCell = [r, c];
                  break;
                }
              }
              const visited = new Set<string>([`${startCell[0]},${startCell[1]}`]);
              const queue: Array<[number, number]> = [startCell];
              while (queue.length > 0) {
                const [cr, cc] = queue.shift()!;
                for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
                  const nr = cr + dr;
                  const nc = cc + dc;
                  if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                  const key = `${nr},${nc}`;
                  if (visited.has(key)) continue;
                  if (isPassableWithoutAltar(nr, nc)) {
                    visited.add(key);
                    queue.push([nr, nc]);
                  }
                }
              }
              // Check if avoiding the altar tile disconnects a stairs tile or leaves walkable regions unreachable around it
              const unreachableStairs = walkableTotal.some(([r, c]) => {
                const b = brushById.get(fl.cells[r]?.[c]);
                return b?.object_type === 'stairs' && !visited.has(`${r},${c}`);
              });
              const adjWalkable = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([dr, dc]) => {
                const nr = pt.row + dr;
                const nc = pt.col + dc;
                return nr >= 0 && nr < rows && nc >= 0 && nc < cols && isPassableWithoutAltar(nr, nc);
              });
              const disconnectsNeighbors =
                adjWalkable.length >= 2 &&
                new Set(adjWalkable.map(([dr, dc]) => visited.has(`${pt.row + dr},${pt.col + dc}`))).size > 1;

              if (unreachableStairs || disconnectsNeighbors) {
                issues.push({
                  id: `altar_blocks_path_${idx}_${fl.floor_id}_${pt.row}_${pt.col}`,
                  severity: 'error',
                  category: 'map_topology',
                  path: `databases.altars[${idx}]`,
                  title: `祭坛「${altLabel}」阻塞了必经通道 (${fl.floor_id} ${pt.row},${pt.col})`,
                  detail: '规则规定祭坛不得堵死必经之路，必须保证玩家可绕过该格通行。请在周围留出绕行通道。',
                  entity_id: alt.id,
                });
              }
            }
          }
        }
      });
    }

    // 校验战斗遭遇 (encounters)
    if (Array.isArray(project.databases.encounters)) {
      project.databases.encounters.forEach((enc, idx) => {
        if (!isPlainObject(enc)) return;
        const encLabel = String(enc.name || enc.id || idx);

        if (enc.map_location?.floor_id) {
          const fid = enc.map_location.floor_id;
          const fl = floorMap.get(fid);
          if (!fl) {
            issues.push({
              id: `enc_dangling_floor_${idx}`,
              severity: 'error',
              category: 'reference_integrity',
              path: `databases.encounters[${idx}].map_location.floor_id`,
              title: `遭遇「${encLabel}」引用了不存在的楼层：${fid}`,
              detail: `map_location.floor_id 指向未找到的楼层「${fid}」。`,
              entity_id: enc.id,
            });
          } else if (enc.map_location.cell_coord) {
            const { row, col } = enc.map_location.cell_coord;
            if (row < 0 || row >= fl.grid.rows || col < 0 || col >= fl.grid.cols) {
              issues.push({
                id: `enc_coord_oob_${idx}`,
                severity: 'error',
                category: 'data_types',
                path: `databases.encounters[${idx}].map_location.cell_coord`,
                title: `遭遇「${encLabel}」触发坐标越界`,
                detail: `坐标 (${row}, ${col}) 超出楼层 ${fl.floor_id} (${fl.grid.rows}×${fl.grid.cols})。`,
                entity_id: enc.id,
              });
            }
          }
        }

        if (Array.isArray(enc.ally_slots)) {
          if (enc.ally_slots.length > 4) {
            issues.push({
              id: `enc_ally_limit_${idx}`,
              severity: 'error',
              category: 'data_types',
              path: `databases.encounters[${idx}].ally_slots`,
              title: `遭遇「${encLabel}」我方编队超过 4 人上限`,
              detail: `当前配置了 ${enc.ally_slots.length} 个我方站位，规则上限为 4 人。`,
              entity_id: enc.id,
            });
          }
          enc.ally_slots.forEach((slot, sIdx) => {
            if (slot?.character_id) {
              const hit = idIndex.databaseRecordsById.get(slot.character_id);
              if (!hit || hit.collection !== 'characters') {
                issues.push({
                  id: `enc_ally_char_${idx}_${sIdx}`,
                  severity: 'error',
                  category: 'reference_integrity',
                  path: `databases.encounters[${idx}].ally_slots[${sIdx}].character_id`,
                  title: `遭遇我方角色引用无效：${slot.character_id}`,
                  detail: `未在 characters 中找到角色「${slot.character_id}」。`,
                  entity_id: enc.id,
                });
              }
            }
            slot?.initial_buff_ids?.forEach((bid, bIdx) => {
              const hit = idIndex.databaseRecordsById.get(bid);
              if (!hit || hit.collection !== 'buffs') {
                issues.push({
                  id: `enc_ally_buff_${idx}_${sIdx}_${bIdx}`,
                  severity: 'error',
                  category: 'reference_integrity',
                  path: `databases.encounters[${idx}].ally_slots[${sIdx}].initial_buff_ids[${bIdx}]`,
                  title: `遭遇我方初始状态 Buff 无效：${bid}`,
                  detail: `未在 buffs 中找到「${bid}」。`,
                  entity_id: enc.id,
                });
              }
            });
          });
        }

        if (Array.isArray(enc.enemy_slots)) {
          enc.enemy_slots.forEach((slot, sIdx) => {
            if (slot?.monster_id) {
              const hit = idIndex.databaseRecordsById.get(slot.monster_id);
              if (!hit || hit.collection !== 'monsters') {
                issues.push({
                  id: `enc_enemy_mon_${idx}_${sIdx}`,
                  severity: 'error',
                  category: 'reference_integrity',
                  path: `databases.encounters[${idx}].enemy_slots[${sIdx}].monster_id`,
                  title: `遭遇敌方怪物引用无效：${slot.monster_id}`,
                  detail: `未在 monsters 中找到怪物「${slot.monster_id}」。`,
                  entity_id: enc.id,
                });
              }
            }
            slot?.initial_buff_ids?.forEach((bid, bIdx) => {
              const hit = idIndex.databaseRecordsById.get(bid);
              if (!hit || hit.collection !== 'buffs') {
                issues.push({
                  id: `enc_enemy_buff_${idx}_${sIdx}_${bIdx}`,
                  severity: 'error',
                  category: 'reference_integrity',
                  path: `databases.encounters[${idx}].enemy_slots[${sIdx}].initial_buff_ids[${bIdx}]`,
                  title: `遭遇敌方初始状态 Buff 无效：${bid}`,
                  detail: `未在 buffs 中找到「${bid}」。`,
                  entity_id: enc.id,
                });
              }
            });
          });
        }

        enc.battle_rules?.environment_buff_ids?.forEach((bid, bIdx) => {
          const hit = idIndex.databaseRecordsById.get(bid);
          if (!hit || hit.collection !== 'buffs') {
            issues.push({
              id: `enc_env_buff_${idx}_${bIdx}`,
              severity: 'error',
              category: 'reference_integrity',
              path: `databases.encounters[${idx}].battle_rules.environment_buff_ids[${bIdx}]`,
              title: `遭遇环境状态 Buff 无效：${bid}`,
              detail: `未在 buffs 中找到「${bid}」。`,
              entity_id: enc.id,
            });
          }
        });

        enc.rewards?.guaranteed_item_ids?.forEach((iid, rIdx) => {
          const hit = idIndex.databaseRecordsById.get(iid);
          if (!hit || !['items', 'equipments', 'materials'].includes(hit.collection)) {
            issues.push({
              id: `enc_reward_guar_${idx}_${rIdx}`,
              severity: 'error',
              category: 'reference_integrity',
              path: `databases.encounters[${idx}].rewards.guaranteed_item_ids[${rIdx}]`,
              title: `遭遇保底奖励引用无效：${iid}`,
              detail: `未在 items/equipments/materials 中找到「${iid}」。`,
              entity_id: enc.id,
            });
          }
        });

        enc.rewards?.random_loot_pool?.forEach((rp, rIdx) => {
          if (!rp?.item_id) return;
          const hit = idIndex.databaseRecordsById.get(rp.item_id);
          if (!hit || !['items', 'equipments', 'materials'].includes(hit.collection)) {
            issues.push({
              id: `enc_reward_rand_${idx}_${rIdx}`,
              severity: 'error',
              category: 'reference_integrity',
              path: `databases.encounters[${idx}].rewards.random_loot_pool[${rIdx}].item_id`,
              title: `遭遇随机奖池引用无效：${rp.item_id}`,
              detail: `未在 items/equipments/materials 中找到「${rp.item_id}」。`,
              entity_id: enc.id,
            });
          }
        });
      });
    }

    // 校验商店 (shops)
    if (Array.isArray(project.databases.shops)) {
      project.databases.shops.forEach((sh, idx) => {
        if (!isPlainObject(sh)) return;
        const shLabel = String(sh.name || sh.id || idx);
        sh.goods?.forEach((g, gIdx) => {
          if (!g?.item_id) return;
          const hit = idIndex.databaseRecordsById.get(g.item_id);
          if (!hit || !['items', 'equipments', 'materials'].includes(hit.collection)) {
            issues.push({
              id: `shop_goods_item_${idx}_${gIdx}`,
              severity: 'error',
              category: 'reference_integrity',
              path: `databases.shops[${idx}].goods[${gIdx}].item_id`,
              title: `商店「${shLabel}」商品引用无效：${g.item_id}`,
              detail: `未在 items/equipments/materials 中找到商品「${g.item_id}」。`,
              entity_id: sh.id,
            });
          }
        });
        sh.map_positions?.forEach((pos, pIdx) => {
          validateMapPlacement(pos, `databases.shops[${idx}].map_positions[${pIdx}]`, sh.id, shLabel);
        });
        if (project.ca_contract && typeof sh.npc_id === 'string' && sh.npc_id.trim()) {
          if (!CA_CONTRACT_ID_REGEX.test(sh.npc_id.trim())) {
            issues.push({
              id: `shop_npc_id_fmt_${idx}`,
              severity: 'warning',
              category: 'data_types',
              path: `databases.shops[${idx}].npc_id`,
              title: `商店「${shLabel}」npc_id 不符合契约格式`,
              detail: `CA 契约要求 npc_id 匹配 ^[a-z0-9_]+$（当前为 ${sh.npc_id}）。`,
              entity_id: sh.id,
            });
          }
        }
      });
    }

    // CA 契约扩展语义校验（monsters 难度分/档位、characters 神器、skills 35级位、quests npc_id 格式）
    const VALID_CA_ELEMENTS = new Set(['fire', 'ice', 'thunder', 'wind', 'earth', 'light', 'dark']);
    if (Array.isArray(project.databases.characters)) {
      project.databases.characters.forEach((ch: CharacterRecord, idx) => {
        if (!isPlainObject(ch)) return;
        if (typeof ch.artifact_id === 'string' && ch.artifact_id.trim()) {
          const hit = idIndex.databaseRecordsById.get(ch.artifact_id.trim());
          if (hit && hit.collection === 'equipments') {
            const eq = hit.record as EquipmentRecord;
            if (eq.quality && eq.quality !== 'artifact') {
              issues.push({
                id: `char_artifact_quality_${idx}`,
                severity: 'error',
                category: 'reference_integrity',
                path: `databases.characters[${idx}].artifact_id`,
                title: `角色「${ch.name || ch.id}」专属神器品质非 artifact`,
                detail: `契约要求 artifact_id 引用的装备 quality 必须为 artifact（当前为 ${eq.quality}）。`,
                entity_id: ch.id,
              });
            }
          }
        }
      });
    }

    if (Array.isArray(project.databases.monsters)) {
      project.databases.monsters.forEach((mon: MonsterRecord, idx) => {
        if (!isPlainObject(mon)) return;
        if (mon.difficulty_band !== undefined && mon.difficulty_band !== null) {
          if (
            typeof mon.difficulty_band !== 'number' ||
            !Number.isInteger(mon.difficulty_band) ||
            mon.difficulty_band < 1 ||
            mon.difficulty_band > 100
          ) {
            issues.push({
              id: `mon_diff_band_${idx}`,
              severity: 'error',
              category: 'data_types',
              path: `databases.monsters[${idx}].difficulty_band`,
              title: `怪物「${mon.name || mon.id}」难度分越界`,
              detail: `difficulty_band 应为 1~100 整数（来源“难度 X 分”），实际为 ${String(mon.difficulty_band)}。`,
              entity_id: mon.id,
            });
          }
        }
        for (const gk of ['hp_grade', 'patk_grade', 'pdef_grade', 'mdef_grade'] as const) {
          const gv = mon[gk];
          if (gv !== undefined && gv !== null && (typeof gv !== 'number' || !Number.isInteger(gv) || gv < 1 || gv > 10)) {
            issues.push({
              id: `mon_grade_${gk}_${idx}`,
              severity: 'error',
              category: 'data_types',
              path: `databases.monsters[${idx}].${gk}`,
              title: `怪物「${mon.name || mon.id}」${gk} 档位无效`,
              detail: `${gk} 应为 1~10 整数，实际为 ${String(gv)}。`,
              entity_id: mon.id,
            });
          }
        }
        if (typeof mon.evasion === 'number' && (mon.evasion < 0 || mon.evasion > 50)) {
          issues.push({
            id: `mon_evasion_${idx}`,
            severity: 'error',
            category: 'data_types',
            path: `databases.monsters[${idx}].evasion`,
            title: `怪物「${mon.name || mon.id}」闪避超出 0~50 上限`,
            detail: `CA 契约要求闪避 ≤ 50，实际为 ${mon.evasion}。`,
            entity_id: mon.id,
          });
        }
        for (const ef of ['affinity', 'resistance'] as const) {
          const obj = mon[ef];
          if (isPlainObject(obj)) {
            const bad = Object.keys(obj).filter((k) => !VALID_CA_ELEMENTS.has(k));
            if (bad.length > 0) {
              issues.push({
                id: `mon_elem_key_${ef}_${idx}`,
                severity: 'error',
                category: 'data_types',
                path: `databases.monsters[${idx}].${ef}`,
                title: `怪物「${mon.name || mon.id}」${ef} 存在非法元素键`,
                detail: `仅允许 7 元素键，发现：${bad.join(', ')}。`,
                entity_id: mon.id,
              });
            }
          }
        }
      });
    }

    if (Array.isArray(project.databases.skills)) {
      project.databases.skills.forEach((sk: SkillRecord, idx) => {
        if (!isPlainObject(sk)) return;
        if (sk.learn_level === 35 && (sk.max_level !== 1 || sk.scarab_compatible !== false)) {
          issues.push({
            id: `skill_lv35_rule_${idx}`,
            severity: 'error',
            category: 'data_types',
            path: `databases.skills[${idx}]`,
            title: `技能「${sk.name || sk.id}」35 级位规则不符`,
            detail: 'CA 契约要求 learn_level=35 时必须 max_level=1 且 scarab_compatible=false。',
            entity_id: sk.id,
          });
        }
      });
    }

    if (project.ca_contract && Array.isArray(project.databases.quests)) {
      project.databases.quests.forEach((q, idx) => {
        if (!isPlainObject(q)) return;
        if (typeof q.giver_npc_id === 'string' && q.giver_npc_id.trim() && !CA_CONTRACT_ID_REGEX.test(q.giver_npc_id.trim())) {
          issues.push({
            id: `quest_npc_id_fmt_${idx}`,
            severity: 'warning',
            category: 'data_types',
            path: `databases.quests[${idx}].giver_npc_id`,
            title: `任务「${q.name || q.id}」giver_npc_id 不符合契约格式`,
            detail: `CA 契约要求 giver_npc_id 匹配 ^[a-z0-9_]+$（当前为 ${q.giver_npc_id}）。`,
            entity_id: q.id,
          });
        }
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
      if (Array.isArray(fl.gimmicks)) {
        const gIds = new Set<string>();
        fl.gimmicks.forEach((gm, gIdx) => {
          if (!gm || typeof gm.id !== 'string') return;
          if (gIds.has(gm.id)) {
            issues.push({
              id: `gimmick_dup_id_${fIdx}_${gIdx}`,
              severity: 'error',
              category: 'duplicate_ids',
              path: `map.floors[${fIdx}].gimmicks[${gIdx}].id`,
              title: `楼层 ${fl.floor_id} 存在重复机关 ID：${gm.id}`,
              detail: `请保证机关 ID 唯一，避免联动与阶段引用冲突。`,
            });
          }
          gIds.add(gm.id);
        });
      }
    });
  }

  if (isPlainObject(project.puzzle_design)) {
    const pd = project.puzzle_design;
    const roomIds = new Set<string>();
    const floorIds = new Set<string>((project.map?.floors ?? []).map((fl) => fl.floor_id));
    const allGimmickIdsByFloor = new Map<string, Set<string>>();
    const allGimmickIds = new Set<string>();
    (project.map?.floors ?? []).forEach((fl) => {
      const s = new Set<string>();
      (fl.gimmicks ?? []).forEach((g) => {
        if (g?.id) {
          s.add(g.id);
          allGimmickIds.add(g.id);
        }
      });
      allGimmickIdsByFloor.set(fl.floor_id, s);
    });

    if (Array.isArray(pd.rooms)) {
      pd.rooms.forEach((rm, rIdx) => {
        if (!rm || typeof rm.id !== 'string') return;
        if (roomIds.has(rm.id)) {
          issues.push({
            id: `room_dup_id_${rIdx}`,
            severity: 'error',
            category: 'duplicate_ids',
            path: `puzzle_design.rooms[${rIdx}].id`,
            title: `特殊房间 ID 重复：${rm.id}`,
            detail: `存在多个相同 ID 的房间定义，请确保房间 ID 唯一。`,
          });
        }
        roomIds.add(rm.id);
        if (rm.floor_id && !floorIds.has(rm.floor_id)) {
          issues.push({
            id: `room_missing_floor_${rIdx}`,
            severity: 'warning',
            category: 'reference_integrity',
            path: `puzzle_design.rooms[${rIdx}].floor_id`,
            title: `房间「${rm.name || rm.id}」所属楼层已不存在：${rm.floor_id}`,
            detail: `请在「迷宫谜题」中重新绑定目标楼层。`,
          });
        }
      });
    }

    if (Array.isArray(pd.room_connections)) {
      pd.room_connections.forEach((conn, cIdx) => {
        if (!conn) return;
        if ((conn.from_room_id && !roomIds.has(conn.from_room_id)) || (conn.to_room_id && !roomIds.has(conn.to_room_id))) {
          issues.push({
            id: `room_conn_dangling_${cIdx}`,
            severity: 'warning',
            category: 'reference_integrity',
            path: `puzzle_design.room_connections[${cIdx}]`,
            title: `房间连线存在已删除房间引用`,
            detail: `通路连线 (${conn.from_room_id} -> ${conn.to_room_id}) 引用了不存在的房间 ID。`,
          });
        }
      });
    }

    if (Array.isArray(pd.gimmick_links)) {
      pd.gimmick_links.forEach((lnk, lIdx) => {
        if (!lnk) return;
        if (lnk.source_kind === 'gimmick' && lnk.source_id && !allGimmickIds.has(lnk.source_id)) {
          issues.push({
            id: `glink_src_missing_${lIdx}`,
            severity: 'warning',
            category: 'reference_integrity',
            path: `puzzle_design.gimmick_links[${lIdx}].source_id`,
            title: `机关联动起点已移除：${lnk.source_id}`,
            detail: `联动关系「${lnk.label || lnk.id}」的源机关 ID 未在任何楼层找到。`,
          });
        }
        if (lnk.target_kind === 'gimmick' && lnk.target_id && !allGimmickIds.has(lnk.target_id)) {
          issues.push({
            id: `glink_dst_missing_${lIdx}`,
            severity: 'warning',
            category: 'reference_integrity',
            path: `puzzle_design.gimmick_links[${lIdx}].target_id`,
            title: `机关联动目标已移除：${lnk.target_id}`,
            detail: `联动关系「${lnk.label || lnk.id}」的目标机关 ID 未在任何楼层找到。`,
          });
        }
      });
    }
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

export interface IncomingReferenceEntry {
  sourceKind: 'database' | 'map_brush' | 'map_cell' | 'map_overlap';
  sourceCollection?: WorkbenchDatabaseCollectionKey;
  sourceCollectionLabel: string;
  sourceId: string;
  sourceName: string;
  field: string;
  floorId?: string;
  cell?: { row: number; col: number };
}

/**
 * 查询全项目中所有引用了目标实体 ID 的位置（数据库跨表引用 + 地图画笔 + 地图格子实例 + 叠放记录）。
 * 用于删除前安全确认、引用关系审计与关联跳转。
 */
export function findIncomingReferences(
  project: CthulhuAbyssProject,
  targetId: string
): IncomingReferenceEntry[] {
  const id = targetId.trim();
  if (!id) return [];
  const results: IncomingReferenceEntry[] = [];
  const colLabelMap = new Map(DATABASE_COLLECTIONS.map((c) => [c.key, c.label]));

  // 1. 数据库规则声明字段
  for (const rule of WORKBENCH_REFERENCE_RULES) {
    if (rule.targetType !== 'database') continue;
    const list = project.databases?.[rule.sourceCollection];
    if (!Array.isArray(list)) continue;
    for (const rec of list) {
      if (!isPlainObject(rec)) continue;
      if (rec.id === id) continue; // ignore self
      const rawVal = rec[rule.field];
      const hit = rule.isArray
        ? Array.isArray(rawVal) && rawVal.includes(id)
        : rawVal === id;
      if (hit) {
        results.push({
          sourceKind: 'database',
          sourceCollection: rule.sourceCollection,
          sourceCollectionLabel: colLabelMap.get(rule.sourceCollection) ?? rule.sourceCollection,
          sourceId: String(rec.id || ''),
          sourceName: String(rec.name || rec.id || ''),
          field: rule.field,
        });
      }
    }
  }

  // 2. 怪物结构化掉落配置 drop_configs[].item_id
  if (Array.isArray(project.databases?.monsters)) {
    for (const mon of project.databases.monsters) {
      if (!mon || mon.id === id || !Array.isArray(mon.drop_configs)) continue;
      if (mon.drop_configs.some((d) => d?.item_id === id)) {
        const already = results.some(
          (r) => r.sourceKind === 'database' && r.sourceId === mon.id && r.field === 'drop_item_ids'
        );
        if (!already) {
          results.push({
            sourceKind: 'database',
            sourceCollection: 'monsters',
            sourceCollectionLabel: '怪物',
            sourceId: mon.id,
            sourceName: mon.name || mon.id,
            field: 'drop_configs',
          });
        }
      }
    }
  }

  // 3. 装备结构化锻造配方 craft_materials[].material_id
  if (Array.isArray(project.databases?.equipments)) {
    for (const eqp of project.databases.equipments) {
      if (!eqp || eqp.id === id || !Array.isArray(eqp.craft_materials)) continue;
      if (eqp.craft_materials.some((m) => m?.material_id === id)) {
        const already = results.some(
          (r) =>
            r.sourceKind === 'database' &&
            r.sourceId === eqp.id &&
            r.field === 'craft_material_ids'
        );
        if (!already) {
          results.push({
            sourceKind: 'database',
            sourceCollection: 'equipments',
            sourceCollectionLabel: '装备 / 武器',
            sourceId: eqp.id,
            sourceName: eqp.name || eqp.id,
            field: 'craft_materials',
          });
        }
      }
    }
  }

  // 3.5. 宝箱/圣泉、祭坛、战斗遭遇、商店嵌套引用
  const pushIncomingOnce = (entry: IncomingReferenceEntry) => {
    const dup = results.some(
      (r) =>
        r.sourceKind === entry.sourceKind &&
        r.sourceId === entry.sourceId &&
        r.field === entry.field
    );
    if (!dup) results.push(entry);
  };

  if (Array.isArray(project.databases?.chests_and_nodes)) {
    for (const rn of project.databases.chests_and_nodes) {
      if (!rn || rn.id === id) continue;
      if (rn.fixed_rewards?.some((r) => r?.item_id === id)) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'chests_and_nodes',
          sourceCollectionLabel: '宝箱与资源点',
          sourceId: rn.id,
          sourceName: rn.name || rn.id,
          field: 'fixed_rewards',
        });
      }
      if (rn.random_loot_pool?.some((r) => r?.item_id === id)) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'chests_and_nodes',
          sourceCollectionLabel: '宝箱与资源点',
          sourceId: rn.id,
          sourceName: rn.name || rn.id,
          field: 'random_loot_pool',
        });
      }
      if (rn.trigger_conditions?.required_defeat_encounter_id === id) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'chests_and_nodes',
          sourceCollectionLabel: '宝箱与资源点',
          sourceId: rn.id,
          sourceName: rn.name || rn.id,
          field: 'trigger_conditions.required_defeat_encounter_id',
        });
      }
      if (rn.extra_drink_rule?.boosted_by_altar_id === id) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'chests_and_nodes',
          sourceCollectionLabel: '宝箱与资源点',
          sourceId: rn.id,
          sourceName: rn.name || rn.id,
          field: 'extra_drink_rule.boosted_by_altar_id',
        });
      }
    }
  }

  if (Array.isArray(project.databases?.altars)) {
    for (const alt of project.databases.altars) {
      if (!alt || alt.id === id) continue;
      if (alt.tiers?.some((t) => t?.grant_buff_ids?.includes(id))) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'altars',
          sourceCollectionLabel: '祭坛',
          sourceId: alt.id,
          sourceName: alt.name || alt.id,
          field: 'tiers.grant_buff_ids',
        });
      }
      if (alt.tiers?.some((t) => t?.effect_item_ids?.includes(id))) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'altars',
          sourceCollectionLabel: '祭坛',
          sourceId: alt.id,
          sourceName: alt.name || alt.id,
          field: 'tiers.effect_item_ids',
        });
      }
    }
  }

  if (Array.isArray(project.databases?.encounters)) {
    for (const enc of project.databases.encounters) {
      if (!enc || enc.id === id) continue;
      if (enc.ally_slots?.some((s) => s?.character_id === id)) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'encounters',
          sourceCollectionLabel: '战斗遭遇',
          sourceId: enc.id,
          sourceName: enc.name || enc.id,
          field: 'ally_slots.character_id',
        });
      }
      if (enc.ally_slots?.some((s) => s?.initial_buff_ids?.includes(id))) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'encounters',
          sourceCollectionLabel: '战斗遭遇',
          sourceId: enc.id,
          sourceName: enc.name || enc.id,
          field: 'ally_slots.initial_buff_ids',
        });
      }
      if (enc.enemy_slots?.some((s) => s?.monster_id === id)) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'encounters',
          sourceCollectionLabel: '战斗遭遇',
          sourceId: enc.id,
          sourceName: enc.name || enc.id,
          field: 'enemy_slots.monster_id',
        });
      }
      if (enc.enemy_slots?.some((s) => s?.initial_buff_ids?.includes(id))) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'encounters',
          sourceCollectionLabel: '战斗遭遇',
          sourceId: enc.id,
          sourceName: enc.name || enc.id,
          field: 'enemy_slots.initial_buff_ids',
        });
      }
      if (enc.battle_rules?.environment_buff_ids?.includes(id)) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'encounters',
          sourceCollectionLabel: '战斗遭遇',
          sourceId: enc.id,
          sourceName: enc.name || enc.id,
          field: 'battle_rules.environment_buff_ids',
        });
      }
      if (enc.rewards?.guaranteed_item_ids?.includes(id)) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'encounters',
          sourceCollectionLabel: '战斗遭遇',
          sourceId: enc.id,
          sourceName: enc.name || enc.id,
          field: 'rewards.guaranteed_item_ids',
        });
      }
      if (enc.rewards?.random_loot_pool?.some((r) => r?.item_id === id)) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'encounters',
          sourceCollectionLabel: '战斗遭遇',
          sourceId: enc.id,
          sourceName: enc.name || enc.id,
          field: 'rewards.random_loot_pool',
        });
      }
    }
  }

  if (Array.isArray(project.databases?.shops)) {
    for (const sh of project.databases.shops) {
      if (!sh || sh.id === id) continue;
      if (sh.goods?.some((g) => g?.item_id === id)) {
        pushIncomingOnce({
          sourceKind: 'database',
          sourceCollection: 'shops',
          sourceCollectionLabel: '商店',
          sourceId: sh.id,
          sourceName: sh.name || sh.id,
          field: 'goods.item_id',
        });
      }
    }
  }

  // 4. 地图画笔 ref_id
  const linkedBrushIds = new Set<string>();
  if (Array.isArray(project.map?.brushes)) {
    for (const br of project.map.brushes) {
      if (br && br.ref_id === id) {
        linkedBrushIds.add(br.id);
        results.push({
          sourceKind: 'map_brush',
          sourceCollectionLabel: '地图画笔',
          sourceId: br.id,
          sourceName: br.name || br.id,
          field: 'ref_id',
        });
      }
    }
  }

  // 5. 地图楼层实际格位放置（含格覆写 ref_id、绑定该实体的画笔格、重叠记录）
  if (Array.isArray(project.map?.floors)) {
    for (const fl of project.map.floors) {
      if (!fl) continue;
      const rows = fl.grid?.rows ?? 0;
      const cols = fl.grid?.cols ?? 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const ck = cellKey(r, c);
          const ov = fl.cell_overrides?.[ck];
          const bid = fl.cells?.[r]?.[c];
          if (ov?.ref_id === id || (bid && linkedBrushIds.has(bid) && !ov?.ref_id)) {
            results.push({
              sourceKind: 'map_cell',
              sourceCollectionLabel: '地图格位',
              sourceId: `${fl.floor_id}:${ck}`,
              sourceName: `${fl.floor_name} (${r},${c})`,
              field: ov?.ref_id === id ? 'cell_overrides.ref_id' : 'cells[brush.ref_id]',
              floorId: fl.floor_id,
              cell: { row: r, col: c },
            });
          }
        }
      }

      if (isPlainObject(fl.extra_placements)) {
        for (const [ck, arr] of Object.entries(fl.extra_placements)) {
          if (!Array.isArray(arr)) continue;
          if (arr.some((p) => p?.ref_id === id)) {
            results.push({
              sourceKind: 'map_overlap',
              sourceCollectionLabel: '地图叠放格',
              sourceId: `${fl.floor_id}:${ck}`,
              sourceName: `${fl.floor_name} (${ck})`,
              field: 'extra_placements',
              floorId: fl.floor_id,
            });
          }
        }
      }
    }
  }

  return results;
}

export interface OutgoingReferenceEntry {
  field: string;
  targetType: 'database' | 'floor';
  targetId: string;
  resolvedCollection?: WorkbenchDatabaseCollectionKey;
  resolvedName?: string;
  missing: boolean;
}

/**
 * 查询某条数据库记录主动引用的全部外部对象（数据库 ID / 楼层 ID）。
 */
export function findOutgoingReferences(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey,
  record: WorkbenchRecordBase
): OutgoingReferenceEntry[] {
  const idIndex = buildProjectIdIndex(project);
  const floorById = new Map((project.map?.floors ?? []).map((f) => [f.floor_id, f]));
  const out: OutgoingReferenceEntry[] = [];
  const seen = new Set<string>();

  const pushUnique = (entry: OutgoingReferenceEntry) => {
    const key = `${entry.field}:${entry.targetType}:${entry.targetId}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(entry);
  };

  const pushDbId = (field: string, targetId: string | undefined) => {
    const tid = targetId?.trim();
    if (!tid) return;
    const hit = idIndex.databaseRecordsById.get(tid);
    pushUnique({
      field,
      targetType: 'database',
      targetId: tid,
      resolvedCollection: hit?.collection,
      resolvedName: hit?.record.name,
      missing: !hit,
    });
  };

  const pushFloorId = (field: string, floorId: string | undefined) => {
    const fid = floorId?.trim();
    if (!fid) return;
    const fl = floorById.get(fid);
    pushUnique({
      field,
      targetType: 'floor',
      targetId: fid,
      resolvedName: fl?.floor_name,
      missing: !fl,
    });
  };

  for (const rule of WORKBENCH_REFERENCE_RULES) {
    if (rule.sourceCollection !== collection) continue;
    const rawVal = record[rule.field];
    const ids = rule.isArray
      ? Array.isArray(rawVal)
        ? rawVal.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        : []
      : typeof rawVal === 'string' && rawVal.trim().length > 0
      ? [rawVal.trim()]
      : [];

    for (const targetId of ids) {
      if (rule.targetType === 'floor') {
        pushFloorId(rule.field, targetId);
      } else {
        pushDbId(rule.field, targetId);
      }
    }
  }

  if (collection === 'monsters') {
    const mon = record as MonsterRecord;
    mon.drop_configs?.forEach((d) => pushDbId('drop_configs', d?.item_id));
  }

  if (collection === 'equipments') {
    const eqp = record as EquipmentRecord;
    eqp.craft_materials?.forEach((m) => pushDbId('craft_materials', m?.material_id));
  }

  if (collection === 'chests_and_nodes') {
    const rn = record as ResourceNodeRecord;
    rn.fixed_rewards?.forEach((f) => pushDbId('fixed_rewards', f?.item_id));
    rn.random_loot_pool?.forEach((r) => pushDbId('random_loot_pool', r?.item_id));
    pushDbId('trigger_conditions.required_defeat_encounter_id', rn.trigger_conditions?.required_defeat_encounter_id);
    pushDbId('extra_drink_rule.boosted_by_altar_id', rn.extra_drink_rule?.boosted_by_altar_id);
    rn.map_positions?.forEach((p) => pushFloorId('map_positions', p?.floor_id));
  }

  if (collection === 'altars') {
    const alt = record as AltarRecord;
    alt.tiers?.forEach((t) => {
      t?.grant_buff_ids?.forEach((bid) => pushDbId(`tiers[${t.tier}].grant_buff_ids`, bid));
      t?.effect_item_ids?.forEach((iid) => pushDbId(`tiers[${t.tier}].effect_item_ids`, iid));
    });
    alt.map_positions?.forEach((p) => pushFloorId('map_positions', p?.floor_id));
  }

  if (collection === 'encounters') {
    const enc = record as EncounterRecord;
    pushFloorId('map_location.floor_id', enc.map_location?.floor_id);
    enc.ally_slots?.forEach((s) => {
      pushDbId('ally_slots.character_id', s?.character_id);
      s?.initial_buff_ids?.forEach((bid) => pushDbId('ally_slots.initial_buff_ids', bid));
    });
    enc.enemy_slots?.forEach((s) => {
      pushDbId('enemy_slots.monster_id', s?.monster_id);
      s?.initial_buff_ids?.forEach((bid) => pushDbId('enemy_slots.initial_buff_ids', bid));
    });
    enc.battle_rules?.environment_buff_ids?.forEach((bid) =>
      pushDbId('battle_rules.environment_buff_ids', bid)
    );
    enc.rewards?.guaranteed_item_ids?.forEach((iid) =>
      pushDbId('rewards.guaranteed_item_ids', iid)
    );
    enc.rewards?.random_loot_pool?.forEach((r) =>
      pushDbId('rewards.random_loot_pool', r?.item_id)
    );
  }

  if (collection === 'shops') {
    const sh = record as ShopRecord;
    sh.goods?.forEach((g) => pushDbId('goods.item_id', g?.item_id));
    sh.map_positions?.forEach((p) => pushFloorId('map_positions', p?.floor_id));
  }

  return out;
}
