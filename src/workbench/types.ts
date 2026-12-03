import { CustomBrush, TowerFloor } from '../schema/magicTowerSchema';

export type WorkbenchDatabaseCollectionKey =
  | 'characters'
  | 'classes'
  | 'monsters'
  | 'equipments'
  | 'skills'
  | 'buffs'
  | 'items'
  | 'materials'
  | 'chests_and_nodes'
  | 'altars'
  | 'quests';

export type WorkbenchEntityKind =
  | 'character'
  | 'class'
  | 'monster'
  | 'equipment'
  | 'skill'
  | 'buff'
  | 'item'
  | 'material'
  | 'resource_node'
  | 'altar'
  | 'quest';

/**
 * 所有工作台实体记录的统一基础结构：
 * - id: 稳定唯一 ID（如 CHAR-001, MON-001），绝不依赖显示名称
 * - name: 人类可读名称，修改 name 不会影响任何引用关系
 * - [extra: string]: 未知字段直接保留在原对象节点上
 */
export interface WorkbenchRecordBase {
  id: string;
  name: string;
  description?: string;
  tags?: string[];
  notes?: string;
  [extra: string]: unknown;
}

export interface CharacterRecord extends WorkbenchRecordBase {
  class_id?: string;
  starting_equipment_ids?: string[];
  skill_ids?: string[];
  starting_buff_ids?: string[];
}

export interface ClassRecord extends WorkbenchRecordBase {
  skill_ids?: string[];
  allowed_equipment_tags?: string[];
}

export interface MonsterRecord extends WorkbenchRecordBase {
  model_id?: string;
  tint_color?: string;
  hp?: number;
  atk?: number;
  def?: number;
  gold?: number;
  is_boss?: boolean;
  skill_ids?: string[];
  buff_ids?: string[];
  drop_item_ids?: string[];
}

export interface EquipmentRecord extends WorkbenchRecordBase {
  slot?: 'weapon' | 'armor' | 'accessory' | string;
  required_class_ids?: string[];
  skill_ids?: string[];
  buff_ids?: string[];
  craft_material_ids?: string[];
}

export interface SkillRecord extends WorkbenchRecordBase {
  buff_ids?: string[];
  required_class_ids?: string[];
}

export interface BuffRecord extends WorkbenchRecordBase {
  polarity?: 'buff' | 'debuff' | 'neutral';
}

export interface ItemRecord extends WorkbenchRecordBase {
  category?: string;
  item_subtype?: string;
  key_color?: string;
  value?: number;
  tint_color?: string;
  model_id?: string;
  buff_ids?: string[];
}

export interface MaterialRecord extends WorkbenchRecordBase {
  tier?: number;
}

export interface ResourceNodeRecord extends WorkbenchRecordBase {
  node_kind?: 'chest' | 'spring' | 'resource' | 'corpse' | 'other';
  chest_tier?: 'normal' | 'silver' | 'gold' | 'rainbow' | 'boss_red';
  spring_kind?: 'isis' | 'nut';
  tint_color?: string;
  value?: number;
  is_boss_reward?: boolean;
  model_id?: string;
  required_key_item_id?: string;
  loot_item_ids?: string[];
  floor_ids?: string[];
}

export interface AltarRecord extends WorkbenchRecordBase {
  altar_kind?: 'curse' | 'blessing' | 'demon' | 'goddess' | 'other';
  tint_color?: string;
  model_id?: string;
  grant_buff_ids?: string[];
  reward_item_ids?: string[];
  floor_ids?: string[];
}

export interface QuestRecord extends WorkbenchRecordBase {
  quest_kind?: 'quest' | 'story';
  prerequisite_quest_ids?: string[];
  target_monster_ids?: string[];
  reward_item_ids?: string[];
  floor_ids?: string[];
}

export interface WorkbenchDatabases {
  characters: CharacterRecord[];
  classes: ClassRecord[];
  monsters: MonsterRecord[];
  equipments: EquipmentRecord[];
  skills: SkillRecord[];
  buffs: BuffRecord[];
  items: ItemRecord[];
  materials: MaterialRecord[];
  chests_and_nodes: ResourceNodeRecord[];
  altars: AltarRecord[];
  quests: QuestRecord[];
  /** 未来或外部扩展的未知集合原样保留 */
  [extraCollection: string]: unknown;
}

export interface WorkbenchMeta {
  project_id: string;
  name: string;
  game_title: string;
  version: string;
  description?: string;
  author?: string;
  created_at: string;
  updated_at: string;
  [extra: string]: unknown;
}

export interface WorkbenchMapSection {
  map_version: string;
  active_floor_id: string;
  brushes: CustomBrush[];
  floors: TowerFloor[];
  [extra: string]: unknown;
}

/**
 * Cthulhu Abyss Design Workbench 统一项目数据容器（Schema v2.0.0）
 */
export interface CthulhuAbyssProject {
  schema_version: string;
  meta: WorkbenchMeta;
  map: WorkbenchMapSection;
  databases: WorkbenchDatabases;
  /** 顶层未知字段（如 DSH 扩展、Godot 配置或历史保留字段）原样保留 */
  [extra: string]: unknown;
}

export interface UnknownFieldEntry {
  path: string;
  key: string;
  kind: 'unknown_field' | 'unknown_collection';
}

export type WorkbenchValidationSeverity = 'error' | 'warning' | 'info';

export type WorkbenchValidationCategory =
  | 'schema_version'
  | 'required_fields'
  | 'data_types'
  | 'duplicate_ids'
  | 'reference_integrity'
  | 'map_topology';

export interface WorkbenchValidationIssue {
  id: string;
  severity: WorkbenchValidationSeverity;
  category: WorkbenchValidationCategory;
  path: string;
  title: string;
  detail: string;
  entity_id?: string;
}

export interface WorkbenchValidationReport {
  valid: boolean;
  errorCount: number;
  warningCount: number;
  infoCount: number;
  issues: WorkbenchValidationIssue[];
  stats: {
    totalEntities: number;
    totalFloors: number;
    totalBrushes: number;
    unknownFieldCount: number;
    countsByCollection: Record<WorkbenchDatabaseCollectionKey, number>;
  };
}
