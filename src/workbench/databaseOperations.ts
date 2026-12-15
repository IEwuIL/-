import { CustomBrush } from '../schema/magicTowerSchema';
import {
  allocateNextEntityId,
  buildProjectIdIndex,
  DATABASE_COLLECTIONS,
  isValidStableId,
} from './idRegistry';
import { buildBrushFromDatabaseRecord } from './mapEntityResolver';
import { findIncomingReferences, IncomingReferenceEntry } from './projectValidator';
import {
  AltarRecord,
  BuffRecord,
  CharacterRecord,
  ClassRecord,
  CthulhuAbyssProject,
  EncounterRecord,
  EquipmentRecord,
  ItemRecord,
  MaterialRecord,
  MonsterRecord,
  QuestRecord,
  RecordDraftStatus,
  ResourceNodeRecord,
  ShopRecord,
  SkillRecord,
  WorkbenchDatabaseCollectionKey,
  WorkbenchRecordBase,
} from './types';
import { isPlainObject } from './unknownFields';

function deepCloneValue<T>(val: T): T {
  if (val === null || val === undefined || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map((v) => deepCloneValue(v)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    out[k] = deepCloneValue(v);
  }
  return out as T;
}

export function getCollectionArray(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey
): WorkbenchRecordBase[] {
  const arr = project.databases?.[collection];
  return Array.isArray(arr) ? (arr as WorkbenchRecordBase[]) : [];
}

/**
 * 创建空白实体草稿模板：绝不预填虚构剧情、数值或角色设定，仅提供结构骨架。
 */
export function createBlankRecordTemplate(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey
): WorkbenchRecordBase {
  const id = allocateNextEntityId(project, collection);
  const isCaProject = Boolean(project.ca_contract);
  const base: WorkbenchRecordBase = {
    id,
    name: '',
    ...(isCaProject ? {} : { name_en: '', description: '', tags: [], notes: '' }),
    draft_status: 'draft',
  };

  switch (collection) {
    case 'characters':
      return {
        ...base,
        role: 'ad_melee',
        weapon_type: 'melee_weapons',
        ...(isCaProject
          ? { artifact_id: null, traits: [] }
          : {
              growth_data: {},
              allowed_weapon_types: [],
              exclusive_artifact_id: '',
              background: '',
              starting_equipment_ids: [],
              skill_ids: [],
              trait_skill_ids: [],
              divine_trait_skill_ids: [],
              traits: [],
              divine_traits: [],
              starting_buff_ids: [],
            }),
        six_stats: { str: null, dex: null, con: null, int: null, wis: null, div: null },
      } as CharacterRecord;
    case 'classes':
      return {
        ...base,
        role: 'ad_melee',
        weapon_types: ['melee_weapons'],
        ...(isCaProject
          ? {}
          : {
              role_positioning: 'ad_melee',
              allowed_equipment_tags: ['melee_weapons'],
              weapon_restrictions: [],
              skill_ids: [],
              class_attributes: {},
            }),
      } as ClassRecord;
    case 'monsters':
      return {
        ...base,
        category: 'minion',
        level: null,
        model_id: 'slime',
        tint_color: '#22c55e',
        ...(isCaProject
          ? {
              region: 1,
              difficulty_band: null,
              tier: null,
              hp_grade: 1,
              patk_grade: 1,
              pdef_grade: 1,
              mdef_grade: 1,
              speed: 100,
              accuracy: 100,
              evasion: 0,
              traits: [],
              drop_item_ids: [],
            }
          : {
              hp: null,
              atk: null,
              def: null,
              speed: null,
              gold: null,
              is_boss: false,
              skill_ids: [],
              buff_ids: [],
              drop_item_ids: [],
              drop_configs: [],
              behavior_rules: '',
              codex_info: '',
              power_perception: '',
              region: '',
              floor_ids: [],
            }),
      } as MonsterRecord;
    case 'equipments':
      return isCaProject
        ? ({
            ...base,
            equipment_kind: 'weapon',
            quality: 'common',
            slot: 'weapon',
            weapon_type: 'melee_weapons',
            effects: [],
          } as EquipmentRecord)
        : ({
            ...base,
            equipment_kind: 'weapon',
            slot: 'weapon',
            weapon_type: '',
            rarity: '',
            base_stats: {},
            special_effects: [],
            allowed_weapon_tags: [],
            skill_ids: [],
            buff_ids: [],
            craft_material_ids: [],
            craft_materials: [],
            craft_cost: null,
            sources: [],
          } as EquipmentRecord);
    case 'skills':
      return isCaProject
        ? ({
            ...base,
            owner_character_id: project.databases.characters[0]?.id ?? '',
            learn_level: 1,
            max_level: 1,
            scarab_compatible: true,
            effects: [],
          } as SkillRecord)
        : ({
            ...base,
            pp_cost: null,
            target_type: '',
            area_of_effect: '',
            damage_or_heal: '',
            duration: '',
            trigger_condition: '',
            effect_params: {},
            buff_ids: [],
            required_class_ids: [],
          } as SkillRecord);
    case 'buffs':
      return isCaProject
        ? ({
            ...base,
            category: 'buff',
            polarity: 'buff',
            stacks: null,
            duration_spec: { unit: 'turn', value: null },
            duration: '永久/未定',
            dispellable: true,
            effects: [],
          } as BuffRecord)
        : ({
            ...base,
            polarity: 'buff',
            effect_summary: '',
            duration: '',
            stack_rule: '',
            trigger_condition: '',
            dispel_method: '',
            effect_params: {},
          } as BuffRecord);
    case 'items':
      return isCaProject
        ? ({
            ...base,
            category: 'consumable',
            quality: 'common',
            stack_limit: 1,
            effects: [],
            model_id: 'potion_red',
            tint_color: '#fb7185',
          } as ItemRecord)
        : ({
            ...base,
            category: 'recovery',
            item_subtype: 'potion',
            rarity: '',
            usage: '',
            effect_description: '',
            use_restrictions: '',
            unsellable: false,
            undroppable: false,
            sources: [],
            sell_price: null,
            key_color: 'none',
            value: null,
            tint_color: '#fb7185',
            model_id: 'potion_red',
            buff_ids: [],
            related_material_ids: [],
            custom_attributes: {},
          } as ItemRecord);
    case 'materials':
      return isCaProject
        ? ({
            ...base,
            category: 'material',
            quality: 'common',
            stack_limit: 1,
            material_line: 'weapon',
            effects: [],
          } as MaterialRecord)
        : ({
            ...base,
            category: 'weapon_material',
            tier: null,
            rarity: '',
            usage: '',
            effect_description: '',
            use_restrictions: '',
            unsellable: false,
            undroppable: false,
            sources: [],
            sell_price: null,
            related_material_ids: [],
            custom_attributes: {},
          } as MaterialRecord);
    case 'chests_and_nodes':
      return {
        ...base,
        node_kind: 'chest',
        chest_tier: 'normal',
        fixed: false,
        model_id: 'chest',
        tint_color: '#d97706',
        value: null,
        fixed_gold: null,
        fixed_rewards: [],
        random_loot_pool: [],
        loot_item_ids: [],
        floor_ids: [],
        map_positions: [],
        trigger_conditions: {},
        custom_attributes: {},
      } as ResourceNodeRecord;
    case 'altars':
      return {
        ...base,
        altar_kind: 'blessing',
        altar_archetype: isCaProject ? 'ren' : 'custom',
        region: null,
        model_id: 'altar_blessing',
        tint_color: '#fcd34d',
        cost_hp: null,
        cost_gold: null,
        cost_sanity: null,
        grant_buff_ids: [],
        reward_item_ids: [],
        floor_ids: [],
        map_positions: [],
        tiers: [
          { tier: 1, effect_summary: '', effects: [], effect_params: {}, cost_summary: '', cost_params: {}, grant_buff_ids: [], effect_item_ids: [], duration_turns: null, status: 'tbd' },
          { tier: 2, effect_summary: '', effects: [], effect_params: {}, cost_summary: '', cost_params: {}, grant_buff_ids: [], effect_item_ids: [], duration_turns: null, status: 'tbd' },
          { tier: 3, effect_summary: '', effects: [], effect_params: {}, cost_summary: '', cost_params: {}, grant_buff_ids: [], effect_item_ids: [], duration_turns: null, status: 'tbd' },
          { tier: 4, effect_summary: '', effects: [], effect_params: {}, cost_summary: '', cost_params: {}, grant_buff_ids: [], effect_item_ids: [], duration_turns: null, status: 'tbd' },
        ],
        rules: [],
        touch_rules: {
          globally_unique: true,
          independent_counter: true,
          clamp_at_tier_4: true,
          reset_on_reenter_pyramid: false,
          max_altar_effects_per_character_per_run: 1,
          duration_rule: 'tbd',
          duration_turns: null,
          applicable_scope: 'tbd',
          require_bypassable_path: true,
        },
        on_leave_pyramid_settlement: {
          settle_mode: 'tbd',
          remove_status_on_leave: true,
          reward_formula: '',
          settlement_notes: '',
        },
        custom_attributes: {},
      } as AltarRecord;
    case 'encounters':
      return {
        ...base,
        encounter_kind: 'normal',
        forced: false,
        floor_ids: [],
        map_location: {
          floor_id: project.map.floors[0]?.floor_id ?? '',
          cell_coord: null,
          trigger_type: 'step_on',
          region: '',
        },
        ally_slots: [],
        ally_global_buff_ids: [],
        enemy_slots: [],
        battle_rules: {
          turn_mode: 'speed_order',
          allow_escape: true,
          escape_rule: '',
          environment_tags: [],
          environment_buff_ids: [],
          buff_duration_stagnant: false,
          special_round_mechanics: '',
          rule_params: {},
          rule_notes: '',
        },
        rewards: {
          reuse_monster_drops: true,
          gold: null,
          exp: null,
          guaranteed_item_ids: [],
          random_loot_pool: [],
          notes: '',
        },
      } as EncounterRecord;
    case 'shops':
      return {
        ...base,
        shop_kind: 'merchant',
        npc_id: isCaProject ? 'npc_merchant' : '',
        currency_kind: 'gold',
        currency_item_id: '',
        floor_ids: [],
        map_positions: [],
        goods: [],
      } as ShopRecord;
    case 'quests':
    default:
      return {
        ...base,
        quest_kind: 'quest',
        ...(isCaProject ? { giver_npc_id: 'npc_001', objectives: [] } : {}),
        prerequisite_quest_ids: [],
        target_monster_ids: [],
        reward_item_ids: [],
        floor_ids: [],
      } as QuestRecord;
  }
}

/**
 * 同步已关联到地图画笔（brush.ref_id === record.id）的画笔外观与默认参数，
 * 确保修改数据库记录后 2D 网格、3D 视口和 Godot .runtime.json 实时更新。
 */
export function syncLinkedBrushesForRecord(
  brushes: CustomBrush[],
  collection: WorkbenchDatabaseCollectionKey,
  record: WorkbenchRecordBase
): CustomBrush[] {
  const mapSupported =
    collection === 'monsters' ||
    collection === 'chests_and_nodes' ||
    collection === 'altars' ||
    collection === 'items';
  if (!mapSupported) return brushes;

  let changed = false;
  const template = buildBrushFromDatabaseRecord(collection, record);
  const next = brushes.map((b) => {
    if (b.ref_id !== record.id) return b;
    changed = true;
    return {
      ...b,
      name: template.name,
      model_id: template.model_id,
      tint_color: template.tint_color,
      monster_props: template.monster_props ?? b.monster_props,
      item_props: template.item_props ?? b.item_props,
    };
  });
  return changed ? next : brushes;
}

/**
 * 新增或更新单条数据库记录（自动保留未知扩展字段并同步地图关联画笔）。
 */
export function upsertDatabaseRecord(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey,
  incomingRecord: WorkbenchRecordBase
): { project: CthulhuAbyssProject; record: WorkbenchRecordBase; created: boolean } {
  const list = getCollectionArray(project, collection);
  const existingIdx = list.findIndex((r) => r.id === incomingRecord.id);
  const nowIso = new Date().toISOString();

  let savedRecord: WorkbenchRecordBase;
  let nextList: WorkbenchRecordBase[];
  let created = false;

  if (existingIdx >= 0) {
    const existing = list[existingIdx];
    savedRecord = {
      ...deepCloneValue(existing),
      ...deepCloneValue(incomingRecord),
      id: existing.id,
    };
    nextList = list.map((r, i) => (i === existingIdx ? savedRecord : r));
  } else {
    created = true;
    const assignedId =
      incomingRecord.id && incomingRecord.id.trim()
        ? incomingRecord.id.trim()
        : allocateNextEntityId(project, collection);
    savedRecord = {
      ...deepCloneValue(incomingRecord),
      id: assignedId,
    };
    nextList = [...list, savedRecord];
  }

  const nextBrushes = syncLinkedBrushesForRecord(project.map.brushes, collection, savedRecord);

  return {
    created,
    record: savedRecord,
    project: {
      ...project,
      meta: { ...project.meta, updated_at: nowIso },
      map: { ...project.map, brushes: nextBrushes },
      databases: {
        ...project.databases,
        [collection]: nextList,
      },
    },
  };
}

/**
 * 复制记录：严格分配全新唯一稳定 ID，深拷贝全部允许复用的字段与未知扩展字段，绝不复制原唯一标识。
 */
export function cloneDatabaseRecord(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey,
  sourceId: string
): { project: CthulhuAbyssProject; cloned: WorkbenchRecordBase } | null {
  const list = getCollectionArray(project, collection);
  const source = list.find((r) => r.id === sourceId);
  if (!source) return null;

  const newId = allocateNextEntityId(project, collection);
  const cloned: WorkbenchRecordBase = {
    ...deepCloneValue(source),
    id: newId,
    name: source.name?.trim() ? `${source.name.trim()} (副本)` : `${newId} (副本)`,
  };

  const nowIso = new Date().toISOString();
  return {
    cloned,
    project: {
      ...project,
      meta: { ...project.meta, updated_at: nowIso },
      databases: {
        ...project.databases,
        [collection]: [...list, cloned],
      },
    },
  };
}

export function batchCloneDatabaseRecords(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey,
  sourceIds: string[]
): { project: CthulhuAbyssProject; clonedList: WorkbenchRecordBase[] } {
  let curr = project;
  const clonedList: WorkbenchRecordBase[] = [];
  for (const id of sourceIds) {
    const res = cloneDatabaseRecord(curr, collection, id);
    if (res) {
      curr = res.project;
      clonedList.push(res.cloned);
    }
  }
  return { project: curr, clonedList };
}

export interface BatchPatchPayload {
  category?: string;
  rarity?: string;
  region?: number | string | null;
  draft_status?: RecordDraftStatus;
  equipment_kind?: string;
  slot?: string;
  polarity?: 'buff' | 'debuff' | 'neutral';
  tier?: number | null;
  unsellable?: boolean;
  undroppable?: boolean;
  addTags?: string[];
  removeTags?: string[];
  customFieldKey?: string;
  customFieldValue?: unknown;
}

export function batchPatchDatabaseRecords(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey,
  targetIds: string[],
  patch: BatchPatchPayload
): { project: CthulhuAbyssProject; updatedCount: number } {
  const idSet = new Set(targetIds);
  if (idSet.size === 0) return { project, updatedCount: 0 };

  const list = getCollectionArray(project, collection);
  let updatedCount = 0;
  let brushes = project.map.brushes;

  const nextList = list.map((rec) => {
    if (!idSet.has(rec.id)) return rec;
    updatedCount++;
    const updated: WorkbenchRecordBase = { ...deepCloneValue(rec) };

    if (patch.category !== undefined) updated.category = patch.category;
    if (patch.rarity !== undefined) updated.rarity = patch.rarity;
    if (patch.region !== undefined) updated.region = patch.region;
    if (patch.draft_status !== undefined) updated.draft_status = patch.draft_status;
    if (patch.equipment_kind !== undefined) updated.equipment_kind = patch.equipment_kind;
    if (patch.slot !== undefined) updated.slot = patch.slot;
    if (patch.polarity !== undefined) updated.polarity = patch.polarity;
    if (patch.tier !== undefined) updated.tier = patch.tier;
    if (patch.unsellable !== undefined) updated.unsellable = patch.unsellable;
    if (patch.undroppable !== undefined) updated.undroppable = patch.undroppable;

    if (patch.addTags && patch.addTags.length > 0) {
      const merged = new Set([...(Array.isArray(updated.tags) ? updated.tags : []), ...patch.addTags]);
      updated.tags = Array.from(merged);
    }
    if (patch.removeTags && patch.removeTags.length > 0) {
      const rm = new Set(patch.removeTags);
      updated.tags = (Array.isArray(updated.tags) ? updated.tags : []).filter((t) => !rm.has(t));
    }
    if (patch.customFieldKey && patch.customFieldKey.trim()) {
      const key = patch.customFieldKey.trim();
      if (key !== 'id') {
        updated[key] = patch.customFieldValue;
      }
    }

    brushes = syncLinkedBrushesForRecord(brushes, collection, updated);
    return updated;
  });

  if (updatedCount === 0) return { project, updatedCount: 0 };

  return {
    updatedCount,
    project: {
      ...project,
      meta: { ...project.meta, updated_at: new Date().toISOString() },
      map: { ...project.map, brushes },
      databases: {
        ...project.databases,
        [collection]: nextList,
      },
    },
  };
}

export interface DeleteImpactSummary {
  targetIds: string[];
  references: IncomingReferenceEntry[];
}

export function inspectDeleteImpact(
  project: CthulhuAbyssProject,
  targetIds: string[]
): DeleteImpactSummary {
  const refs: IncomingReferenceEntry[] = [];
  for (const id of targetIds) {
    refs.push(...findIncomingReferences(project, id));
  }
  return { targetIds, references: refs };
}

/**
 * 删除指定 ID 记录；支持选择是否同时清理关联画笔/单格 ref_id/跨表引用。
 */
export function deleteDatabaseRecords(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey,
  targetIds: string[],
  options?: { cleanupReferences?: boolean }
): { project: CthulhuAbyssProject; deletedCount: number } {
  const idSet = new Set(targetIds);
  if (idSet.size === 0) return { project, deletedCount: 0 };

  const list = getCollectionArray(project, collection);
  const nextList = list.filter((r) => !idSet.has(r.id));
  const deletedCount = list.length - nextList.length;
  if (deletedCount === 0) return { project, deletedCount: 0 };

  let nextDatabases = {
    ...project.databases,
    [collection]: nextList,
  };
  let nextBrushes = project.map.brushes;
  let nextFloors = project.map.floors;

  if (options?.cleanupReferences) {
    // Clean array / scalar references in other DB collections
    for (const desc of DATABASE_COLLECTIONS) {
      const arr = nextDatabases[desc.key];
      if (!Array.isArray(arr)) continue;
      nextDatabases = {
        ...nextDatabases,
        [desc.key]: arr.map((rec) => {
          if (!isPlainObject(rec)) return rec;
          const copy: Record<string, unknown> = { ...rec };
          for (const [k, v] of Object.entries(copy)) {
            if (typeof v === 'string' && idSet.has(v) && k !== 'id') {
              copy[k] = '';
            } else if (Array.isArray(v)) {
              if (v.every((item) => typeof item === 'string')) {
                copy[k] = v.filter((item) => !idSet.has(item));
              } else if (k === 'drop_configs') {
                copy[k] = v.filter((d) => !isPlainObject(d) || !idSet.has(String(d.item_id)));
              } else if (k === 'craft_materials') {
                copy[k] = v.filter((m) => !isPlainObject(m) || !idSet.has(String(m.material_id)));
              } else if (k === 'fixed_rewards' || k === 'random_loot_pool' || k === 'goods') {
                copy[k] = v.filter((r) => !isPlainObject(r) || !idSet.has(String(r.item_id)));
              } else if (k === 'ally_slots') {
                copy[k] = v.filter((s) => !isPlainObject(s) || !idSet.has(String(s.character_id)));
              } else if (k === 'enemy_slots') {
                copy[k] = v.filter((s) => !isPlainObject(s) || !idSet.has(String(s.monster_id)));
              } else if (k === 'tiers') {
                copy[k] = v.map((t) => {
                  if (!isPlainObject(t)) return t;
                  return {
                    ...t,
                    grant_buff_ids: Array.isArray(t.grant_buff_ids)
                      ? t.grant_buff_ids.filter((id) => !idSet.has(String(id)))
                      : t.grant_buff_ids,
                    effect_item_ids: Array.isArray(t.effect_item_ids)
                      ? t.effect_item_ids.filter((id) => !idSet.has(String(id)))
                      : t.effect_item_ids,
                  };
                });
              }
            } else if (isPlainObject(v)) {
              if (k === 'rewards') {
                copy[k] = {
                  ...v,
                  guaranteed_item_ids: Array.isArray(v.guaranteed_item_ids)
                    ? v.guaranteed_item_ids.filter((id) => !idSet.has(String(id)))
                    : v.guaranteed_item_ids,
                  random_loot_pool: Array.isArray(v.random_loot_pool)
                    ? v.random_loot_pool.filter(
                        (r) => !isPlainObject(r) || !idSet.has(String(r.item_id))
                      )
                    : v.random_loot_pool,
                };
              } else if (k === 'battle_rules' && Array.isArray(v.environment_buff_ids)) {
                copy[k] = {
                  ...v,
                  environment_buff_ids: v.environment_buff_ids.filter((id) => !idSet.has(String(id))),
                };
              }
            }
          }
          return copy;
        }),
      };
    }

    // Clear ref_id bindings on brushes and floor overrides (preserve grid layout geometry)
    nextBrushes = project.map.brushes.map((b) => {
      if (b.ref_id && idSet.has(b.ref_id)) {
        const copy = { ...b };
        delete copy.ref_id;
        return copy;
      }
      return b;
    });

    nextFloors = project.map.floors.map((fl) => {
      const nextOverrides = { ...fl.cell_overrides };
      let ovChanged = false;
      for (const [ck, ov] of Object.entries(nextOverrides)) {
        if (ov?.ref_id && idSet.has(ov.ref_id)) {
          const copy = { ...ov };
          delete copy.ref_id;
          nextOverrides[ck] = copy;
          ovChanged = true;
        }
      }
      if (!ovChanged) return fl;
      return { ...fl, cell_overrides: nextOverrides };
    });
  }

  return {
    deletedCount,
    project: {
      ...project,
      meta: { ...project.meta, updated_at: new Date().toISOString() },
      map: { ...project.map, brushes: nextBrushes, floors: nextFloors },
      databases: nextDatabases,
    },
  };
}

/**
 * 反查某件装备允许由哪些职业与角色装备，供装备详情页展示。
 */
export function getEquippableActorsForEquipment(
  project: CthulhuAbyssProject,
  equipment: EquipmentRecord
): {
  classes: ClassRecord[];
  characters: CharacterRecord[];
} {
  const classes = project.databases.classes ?? [];
  const characters = project.databases.characters ?? [];
  const reqClassIds = new Set((equipment.required_class_ids ?? []).filter(Boolean));
  const allowedTags = new Set(
    [
      ...(equipment.allowed_weapon_tags ?? []),
      ...(equipment.weapon_type ? [equipment.weapon_type] : []),
    ]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );

  const matchingClasses = classes.filter((cls) => {
    if (reqClassIds.size > 0 && !reqClassIds.has(cls.id)) return false;
    if (allowedTags.size > 0) {
      const clsWeapons = [
        ...(cls.allowed_equipment_tags ?? []),
        ...(cls.weapon_restrictions ?? []),
      ].map((s) => s.trim().toLowerCase());
      if (clsWeapons.length > 0 && !clsWeapons.some((w) => allowedTags.has(w))) {
        return false;
      }
    }
    return true;
  });

  const matchingClassIds = new Set(matchingClasses.map((c) => c.id));
  const matchingCharacters = characters.filter((ch) => {
    if (ch.exclusive_artifact_id === equipment.id) return true;
    if (ch.starting_equipment_ids?.includes(equipment.id)) return true;
    if (reqClassIds.size > 0 && (!ch.class_id || !reqClassIds.has(ch.class_id))) return false;
    if (allowedTags.size > 0) {
      const chWeapons = (ch.allowed_weapon_types ?? []).map((s) => s.trim().toLowerCase());
      if (chWeapons.length > 0) {
        return chWeapons.some((w) => allowedTags.has(w));
      }
      if (ch.class_id) {
        return matchingClassIds.has(ch.class_id);
      }
    }
    return reqClassIds.size === 0 ? true : Boolean(ch.class_id && matchingClassIds.has(ch.class_id));
  });

  return { classes: matchingClasses, characters: matchingCharacters };
}

// ============================================================================
// 批量导入引擎：CSV / TSV (Excel 剪贴板粘贴) / JSON 解析、映射、校验与确认写入
// ============================================================================

export type ImportFieldValueType = 'string' | 'number' | 'boolean' | 'string_array' | 'json';

export interface ImportFieldSpec {
  key: string;
  label: string;
  type: ImportFieldValueType;
  aliases: string[];
}

const COMMON_IMPORT_FIELDS: ImportFieldSpec[] = [
  { key: 'id', label: '唯一 ID', type: 'string', aliases: ['id', '唯一id', '编号', '编码'] },
  { key: 'name', label: '中文名', type: 'string', aliases: ['name', 'name_zh', '名称', '中文名', '中文名称'] },
  { key: 'name_en', label: '英文名', type: 'string', aliases: ['name_en', 'en', 'english', '英文名', '英文名称'] },
  { key: 'description', label: '描述', type: 'string', aliases: ['description', 'desc', '描述', '说明'] },
  { key: 'tags', label: '标签 (|分隔)', type: 'string_array', aliases: ['tags', 'tag', '标签'] },
  { key: 'notes', label: '内部备注', type: 'string', aliases: ['notes', 'note', '备注', '内部备注'] },
  { key: 'draft_status', label: '状态 (confirmed/draft)', type: 'string', aliases: ['draft_status', '状态', '草稿状态'] },
];

export const COLLECTION_IMPORT_FIELDS: Record<WorkbenchDatabaseCollectionKey, ImportFieldSpec[]> = {
  characters: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'class_id', label: '职业 ID', type: 'string', aliases: ['class_id', '职业id', '职业'] },
    { key: 'six_stats', label: '六维属性 (JSON)', type: 'json', aliases: ['six_stats', '六维', '六维属性'] },
    { key: 'growth_data', label: '成长数据 (JSON)', type: 'json', aliases: ['growth_data', '成长', '成长数据'] },
    { key: 'allowed_weapon_types', label: '可装备武器类型', type: 'string_array', aliases: ['allowed_weapon_types', '武器类型', '可装备武器'] },
    { key: 'exclusive_artifact_id', label: '专属神器 ID', type: 'string', aliases: ['exclusive_artifact_id', '专属神器', '神器id'] },
    { key: 'starting_equipment_ids', label: '初始装备 IDs', type: 'string_array', aliases: ['starting_equipment_ids', '初始装备'] },
    { key: 'skill_ids', label: '技能 IDs', type: 'string_array', aliases: ['skill_ids', '技能'] },
    { key: 'starting_buff_ids', label: '初始状态 IDs', type: 'string_array', aliases: ['starting_buff_ids', '初始状态', 'buff'] },
    { key: 'background', label: '背景介绍', type: 'string', aliases: ['background', '背景', '背景介绍'] },
  ],
  classes: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'role_positioning', label: '职业定位', type: 'string', aliases: ['role_positioning', '定位', '职业定位'] },
    { key: 'allowed_equipment_tags', label: '武器/装备许可', type: 'string_array', aliases: ['allowed_equipment_tags', '武器限制', '装备许可'] },
    { key: 'weapon_restrictions', label: '武器限制', type: 'string_array', aliases: ['weapon_restrictions'] },
    { key: 'skill_ids', label: '技能 IDs', type: 'string_array', aliases: ['skill_ids', '技能'] },
    { key: 'class_attributes', label: '扩展职业属性 (JSON)', type: 'json', aliases: ['class_attributes', '职业属性'] },
  ],
  monsters: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'category', label: '分类 (minion/elite/boss)', type: 'string', aliases: ['category', '分类', '级别'] },
    { key: 'level', label: '等级', type: 'number', aliases: ['level', 'lv', '等级'] },
    { key: 'hp', label: '生命值 (HP)', type: 'number', aliases: ['hp', '生命', '生命值', '血量'] },
    { key: 'atk', label: '攻击力 (ATK)', type: 'number', aliases: ['atk', '攻击', '攻击力'] },
    { key: 'def', label: '防御力 (DEF)', type: 'number', aliases: ['def', '防御', '防御力'] },
    { key: 'speed', label: '速度 (SPD)', type: 'number', aliases: ['speed', 'spd', '速度'] },
    { key: 'gold', label: '金币掉落', type: 'number', aliases: ['gold', '金币'] },
    { key: 'is_boss', label: '是否 Boss', type: 'boolean', aliases: ['is_boss', 'boss', '是否boss'] },
    { key: 'model_id', label: '3D 模型 ID', type: 'string', aliases: ['model_id', '模型', '模型id'] },
    { key: 'tint_color', label: '色调', type: 'string', aliases: ['tint_color', '颜色', '色调'] },
    { key: 'skill_ids', label: '技能 IDs', type: 'string_array', aliases: ['skill_ids', '技能'] },
    { key: 'buff_ids', label: '状态 IDs', type: 'string_array', aliases: ['buff_ids', '状态'] },
    { key: 'drop_item_ids', label: '掉落物品 IDs', type: 'string_array', aliases: ['drop_item_ids', '掉落', '掉落物品'] },
    { key: 'behavior_rules', label: '行为规则', type: 'string', aliases: ['behavior_rules', '行为规则', 'ai'] },
    { key: 'codex_info', label: '图鉴信息', type: 'string', aliases: ['codex_info', '图鉴', '图鉴信息'] },
    { key: 'power_perception', label: '实力感知', type: 'string', aliases: ['power_perception', '实力感知'] },
    { key: 'region', label: '所属区域', type: 'string', aliases: ['region', '区域', '所属区域'] },
    { key: 'floor_ids', label: '出现楼层 IDs', type: 'string_array', aliases: ['floor_ids', '楼层', '出现楼层'] },
  ],
  equipments: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'equipment_kind', label: '大类 (weapon/armor/accessory)', type: 'string', aliases: ['equipment_kind', '类型', '装备类型'] },
    { key: 'slot', label: '装备部位', type: 'string', aliases: ['slot', '部位', '装备部位'] },
    { key: 'weapon_type', label: '武器类型', type: 'string', aliases: ['weapon_type', '武器类型'] },
    { key: 'rarity', label: '稀有度', type: 'string', aliases: ['rarity', '稀有度'] },
    { key: 'base_stats', label: '基础属性 (JSON)', type: 'json', aliases: ['base_stats', '基础属性', '属性'] },
    { key: 'special_effects', label: '特殊效果 (JSON)', type: 'json', aliases: ['special_effects', '特殊效果'] },
    { key: 'required_class_ids', label: '限定职业 IDs', type: 'string_array', aliases: ['required_class_ids', '职业限制', '限定职业'] },
    { key: 'allowed_weapon_tags', label: '武器标签限制', type: 'string_array', aliases: ['allowed_weapon_tags'] },
    { key: 'craft_material_ids', label: '锻造材料 IDs', type: 'string_array', aliases: ['craft_material_ids', '锻造材料', '材料'] },
    { key: 'craft_cost', label: '锻造成本', type: 'number', aliases: ['craft_cost', '锻造成本', '成本'] },
    { key: 'sources', label: '装备来源', type: 'string_array', aliases: ['sources', '来源', '装备来源'] },
    { key: 'skill_ids', label: '附带技能 IDs', type: 'string_array', aliases: ['skill_ids', '技能'] },
    { key: 'buff_ids', label: '附带状态 IDs', type: 'string_array', aliases: ['buff_ids', '状态'] },
  ],
  skills: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'pp_cost', label: 'PP 消耗', type: 'number', aliases: ['pp_cost', 'pp', 'pp消耗', '消耗'] },
    { key: 'target_type', label: '目标类型', type: 'string', aliases: ['target_type', '目标', '目标类型'] },
    { key: 'area_of_effect', label: '作用范围', type: 'string', aliases: ['area_of_effect', '范围', '作用范围'] },
    { key: 'damage_or_heal', label: '伤害或治疗效果', type: 'string', aliases: ['damage_or_heal', '效果', '伤害', '治疗'] },
    { key: 'duration', label: '持续时间', type: 'string', aliases: ['duration', '持续时间'] },
    { key: 'trigger_condition', label: '触发条件', type: 'string', aliases: ['trigger_condition', '触发条件'] },
    { key: 'effect_params', label: '扩展效果参数 (JSON)', type: 'json', aliases: ['effect_params', '效果参数'] },
    { key: 'buff_ids', label: '关联 Buff/Debuff IDs', type: 'string_array', aliases: ['buff_ids', '状态', 'buff'] },
    { key: 'required_class_ids', label: '职业限制 IDs', type: 'string_array', aliases: ['required_class_ids', '职业限制'] },
  ],
  buffs: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'polarity', label: '状态类型 (buff/debuff/neutral)', type: 'string', aliases: ['polarity', '状态类型', '极性', '类型'] },
    { key: 'effect_summary', label: '效果说明', type: 'string', aliases: ['effect_summary', '效果', '状态效果'] },
    { key: 'duration', label: '持续时间', type: 'string', aliases: ['duration', '持续时间'] },
    { key: 'stack_rule', label: '叠加规则', type: 'string', aliases: ['stack_rule', '叠加', '叠加规则'] },
    { key: 'trigger_condition', label: '触发条件', type: 'string', aliases: ['trigger_condition', '触发条件'] },
    { key: 'dispel_method', label: '解除方式', type: 'string', aliases: ['dispel_method', '解除方式', '驱散'] },
    { key: 'effect_params', label: '扩展效果参数 (JSON)', type: 'json', aliases: ['effect_params', '效果参数'] },
  ],
  items: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'category', label: '道具分类', type: 'string', aliases: ['category', '分类', '道具分类'] },
    { key: 'item_subtype', label: '子类型/模型用途', type: 'string', aliases: ['item_subtype', '子类型'] },
    { key: 'rarity', label: '稀有度', type: 'string', aliases: ['rarity', '稀有度'] },
    { key: 'usage', label: '用途', type: 'string', aliases: ['usage', '用途'] },
    { key: 'effect_description', label: '效果描述', type: 'string', aliases: ['effect_description', '效果', '效果描述'] },
    { key: 'use_restrictions', label: '使用限制', type: 'string', aliases: ['use_restrictions', '使用限制', '限制'] },
    { key: 'unsellable', label: '不可出售', type: 'boolean', aliases: ['unsellable', '不可出售'] },
    { key: 'undroppable', label: '不可丢弃', type: 'boolean', aliases: ['undroppable', '不可丢弃'] },
    { key: 'sources', label: '来源', type: 'string_array', aliases: ['sources', '来源'] },
    { key: 'sell_price', label: '售价', type: 'number', aliases: ['sell_price', '售价', '价格'] },
    { key: 'value', label: '数值/数量', type: 'number', aliases: ['value', '数值'] },
    { key: 'related_material_ids', label: '关联材料 IDs', type: 'string_array', aliases: ['related_material_ids', '材料关联', '关联材料'] },
    { key: 'buff_ids', label: '关联状态 IDs', type: 'string_array', aliases: ['buff_ids', '状态'] },
    { key: 'key_color', label: '钥匙颜色', type: 'string', aliases: ['key_color', '钥匙颜色'] },
    { key: 'model_id', label: '3D 模型 ID', type: 'string', aliases: ['model_id', '模型'] },
    { key: 'tint_color', label: '色调', type: 'string', aliases: ['tint_color', '色调'] },
  ],
  materials: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'category', label: '材料分类', type: 'string', aliases: ['category', '分类', '材料分类'] },
    { key: 'tier', label: '阶位', type: 'number', aliases: ['tier', '阶位', '品阶'] },
    { key: 'rarity', label: '稀有度', type: 'string', aliases: ['rarity', '稀有度'] },
    { key: 'usage', label: '用途', type: 'string', aliases: ['usage', '用途'] },
    { key: 'effect_description', label: '效果描述', type: 'string', aliases: ['effect_description', '效果'] },
    { key: 'use_restrictions', label: '使用限制', type: 'string', aliases: ['use_restrictions', '限制'] },
    { key: 'unsellable', label: '不可出售', type: 'boolean', aliases: ['unsellable', '不可出售'] },
    { key: 'undroppable', label: '不可丢弃', type: 'boolean', aliases: ['undroppable', '不可丢弃'] },
    { key: 'sources', label: '来源', type: 'string_array', aliases: ['sources', '来源'] },
    { key: 'sell_price', label: '售价', type: 'number', aliases: ['sell_price', '售价'] },
    { key: 'related_material_ids', label: '关联材料 IDs', type: 'string_array', aliases: ['related_material_ids', '材料关联'] },
  ],
  chests_and_nodes: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'node_kind', label: '节点类型 (chest/spring/resource/corpse)', type: 'string', aliases: ['node_kind', '类型'] },
    { key: 'chest_tier', label: '宝箱阶位', type: 'string', aliases: ['chest_tier', '宝箱阶位'] },
    { key: 'spring_kind', label: '圣泉类型 (isis/nut)', type: 'string', aliases: ['spring_kind', '圣泉类型'] },
    { key: 'value', label: '数值', type: 'number', aliases: ['value', '数值'] },
    { key: 'required_key_item_id', label: '所需钥匙 ID', type: 'string', aliases: ['required_key_item_id', '钥匙id'] },
    { key: 'loot_item_ids', label: '掉落物品 IDs', type: 'string_array', aliases: ['loot_item_ids', '掉落'] },
    { key: 'floor_ids', label: '所属楼层 IDs', type: 'string_array', aliases: ['floor_ids', '楼层'] },
  ],
  altars: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'altar_kind', label: '祭坛类型 (curse/blessing/demon/goddess)', type: 'string', aliases: ['altar_kind', '祭坛类型'] },
    { key: 'cost_hp', label: '消耗 HP', type: 'number', aliases: ['cost_hp', '消耗hp'] },
    { key: 'cost_gold', label: '消耗金币', type: 'number', aliases: ['cost_gold', '消耗金币'] },
    { key: 'cost_sanity', label: '消耗理智', type: 'number', aliases: ['cost_sanity', '消耗理智'] },
    { key: 'grant_buff_ids', label: '赋予状态 IDs', type: 'string_array', aliases: ['grant_buff_ids', '状态'] },
    { key: 'reward_item_ids', label: '奖励物品 IDs', type: 'string_array', aliases: ['reward_item_ids', '奖励'] },
    { key: 'floor_ids', label: '所属楼层 IDs', type: 'string_array', aliases: ['floor_ids', '楼层'] },
  ],
  quests: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'quest_kind', label: '类型 (quest/story)', type: 'string', aliases: ['quest_kind', '类型'] },
    { key: 'prerequisite_quest_ids', label: '前置任务 IDs', type: 'string_array', aliases: ['prerequisite_quest_ids'] },
    { key: 'target_monster_ids', label: '目标怪物 IDs', type: 'string_array', aliases: ['target_monster_ids'] },
    { key: 'reward_item_ids', label: '奖励物品 IDs', type: 'string_array', aliases: ['reward_item_ids'] },
    { key: 'floor_ids', label: '所属楼层 IDs', type: 'string_array', aliases: ['floor_ids'] },
  ],
  encounters: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'encounter_kind', label: '遭遇类型 (normal/elite/boss/ambush)', type: 'string', aliases: ['encounter_kind', '遭遇类型'] },
    { key: 'floor_ids', label: '所属楼层 IDs', type: 'string_array', aliases: ['floor_ids', '楼层'] },
    { key: 'map_location', label: '地图位置配置 (JSON)', type: 'json', aliases: ['map_location', '地图位置'] },
    { key: 'ally_slots', label: '我方出战编队 (JSON)', type: 'json', aliases: ['ally_slots', '我方编队'] },
    { key: 'enemy_slots', label: '敌方编队配置 (JSON)', type: 'json', aliases: ['enemy_slots', '敌方编队'] },
    { key: 'battle_rules', label: '战斗规则 (JSON)', type: 'json', aliases: ['battle_rules', '战斗规则'] },
    { key: 'rewards', label: '胜利奖励 (JSON)', type: 'json', aliases: ['rewards', '胜利奖励'] },
  ],
  shops: [
    ...COMMON_IMPORT_FIELDS,
    { key: 'shop_kind', label: '商店类型 (merchant/blacksmith/apothecary)', type: 'string', aliases: ['shop_kind', '商店类型'] },
    { key: 'currency_kind', label: '货币类型 (gold/item)', type: 'string', aliases: ['currency_kind', '货币类型'] },
    { key: 'currency_item_id', label: '代币道具 ID', type: 'string', aliases: ['currency_item_id', '代币id'] },
    { key: 'floor_ids', label: '所属楼层 IDs', type: 'string_array', aliases: ['floor_ids', '楼层'] },
    { key: 'goods', label: '商品清单 (JSON)', type: 'json', aliases: ['goods', '商品'] },
  ],
};

function parseDelimitedMatrix(text: string, delimiter: '\t' | ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

export interface ParsedBatchSource {
  ok: boolean;
  format: 'json' | 'tsv' | 'csv';
  headers: string[];
  rows: Record<string, unknown>[];
  error?: string;
}

/**
 * 解析批量输入：自动识别结构化 JSON、Excel/表格剪贴板 TSV 或标准 CSV。
 */
export function parseBatchImportInput(
  rawText: string,
  collectionHint?: WorkbenchDatabaseCollectionKey
): ParsedBatchSource {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return { ok: false, format: 'csv', headers: [], rows: [], error: '输入内容为空' };
  }

  // 1. JSON array or object wrapper
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      let list: unknown[] | null = null;
      if (Array.isArray(parsed)) {
        list = parsed;
      } else if (isPlainObject(parsed)) {
        if (Array.isArray(parsed.records)) list = parsed.records;
        else if (collectionHint && Array.isArray(parsed[collectionHint])) {
          list = parsed[collectionHint] as unknown[];
        } else {
          const firstArray = Object.values(parsed).find((v) => Array.isArray(v));
          if (Array.isArray(firstArray)) list = firstArray;
        }
      }
      if (!list) {
        return {
          ok: false,
          format: 'json',
          headers: [],
          rows: [],
          error: 'JSON 根节点必须是数组，或包含 records / 目标集合数组属性',
        };
      }
      const badIndex = list.findIndex((item) => !isPlainObject(item));
      if (badIndex >= 0) {
        return {
          ok: false,
          format: 'json',
          headers: [],
          rows: [],
          error: `JSON 第 ${badIndex + 1} 条不是对象，已拒绝静默跳过`,
        };
      }
      const objRows = list as Record<string, unknown>[];
      const headerSet = new Set<string>();
      objRows.forEach((r) => Object.keys(r).forEach((k) => headerSet.add(k)));
      return {
        ok: true,
        format: 'json',
        headers: Array.from(headerSet),
        rows: objRows,
      };
    } catch (err) {
      return {
        ok: false,
        format: 'json',
        headers: [],
        rows: [],
        error: `JSON 解析错误：${err instanceof Error ? err.message : '格式非法'}`,
      };
    }
  }

  // 2. TSV vs CSV detection
  const firstLine = trimmed.split(/\r?\n/)[0] ?? '';
  const delimiter: '\t' | ',' = firstLine.includes('\t') ? '\t' : ',';
  const matrix = parseDelimitedMatrix(trimmed, delimiter);
  if (matrix.length < 2) {
    return {
      ok: false,
      format: delimiter === '\t' ? 'tsv' : 'csv',
      headers: [],
      rows: [],
      error: '表格数据至少需要 1 行表头和 1 行数据记录',
    };
  }

  const headers = matrix[0].map((h, idx) => h.trim() || `column_${idx + 1}`);
  const rows = matrix.slice(1).map((cells) => {
    const rowObj: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      rowObj[h] = cells[i] ?? '';
    });
    return rowObj;
  });

  return {
    ok: true,
    format: delimiter === '\t' ? 'tsv' : 'csv',
    headers,
    rows,
  };
}

export type ColumnMappingTarget =
  | { kind: 'schema'; key: string }
  | { kind: 'custom'; key: string }
  | { kind: 'skip' };

export function suggestColumnMappings(
  headers: string[],
  collection: WorkbenchDatabaseCollectionKey
): Record<string, ColumnMappingTarget> {
  const specs = COLLECTION_IMPORT_FIELDS[collection];
  const mappings: Record<string, ColumnMappingTarget> = {};

  for (const h of headers) {
    const norm = h.trim().toLowerCase().replace(/[\s_-]+/g, '');
    const exact = specs.find((sp) => {
      if (sp.key.toLowerCase().replace(/[\s_-]+/g, '') === norm) return true;
      return sp.aliases.some((al) => al.toLowerCase().replace(/[\s_-]+/g, '') === norm);
    });
    if (exact) {
      mappings[h] = { kind: 'schema', key: exact.key };
    } else {
      mappings[h] = { kind: 'custom', key: h.trim() };
    }
  }
  return mappings;
}

export interface BatchImportPreviewRow {
  rowIndex: number;
  raw: Record<string, unknown>;
  parsedRecord: WorkbenchRecordBase;
  mode: 'create' | 'update';
  errors: string[];
  warnings: string[];
  valid: boolean;
}

export interface BatchImportValidationSummary {
  rows: BatchImportPreviewRow[];
  validCount: number;
  errorCount: number;
  warningCount: number;
}

function parseCellBySpec(
  rawValue: unknown,
  spec: ImportFieldSpec | undefined
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (rawValue === undefined || rawValue === null) {
    return { ok: true, value: undefined };
  }

  if (!spec) {
    // Custom unknown field: preserve JSON structures or strings directly
    return { ok: true, value: rawValue };
  }

  if (typeof rawValue === 'string' && rawValue.trim() === '') {
    return { ok: true, value: undefined };
  }

  switch (spec.type) {
    case 'string': {
      return { ok: true, value: typeof rawValue === 'string' ? rawValue.trim() : String(rawValue) };
    }
    case 'number': {
      if (typeof rawValue === 'number') {
        return Number.isFinite(rawValue)
          ? { ok: true, value: rawValue }
          : { ok: false, error: `字段「${spec.label}」数值无效` };
      }
      const s = String(rawValue).trim();
      if (s === '待定' || s.toUpperCase() === 'TBD' || s === '-') {
        return { ok: true, value: null };
      }
      const n = Number(s);
      if (!Number.isFinite(n)) {
        return { ok: false, error: `字段「${spec.label}」需要数字，收到 "${s}"` };
      }
      return { ok: true, value: n };
    }
    case 'boolean': {
      if (typeof rawValue === 'boolean') return { ok: true, value: rawValue };
      const s = String(rawValue).trim().toLowerCase();
      if (['true', '1', 'yes', 'y', '是'].includes(s)) return { ok: true, value: true };
      if (['false', '0', 'no', 'n', '否'].includes(s)) return { ok: true, value: false };
      return { ok: false, error: `字段「${spec.label}」需要布尔值(true/false/是/否)，收到 "${rawValue}"` };
    }
    case 'string_array': {
      if (Array.isArray(rawValue)) {
        return { ok: true, value: rawValue.map((x) => String(x).trim()).filter(Boolean) };
      }
      const s = String(rawValue).trim();
      if (s.startsWith('[')) {
        try {
          const arr = JSON.parse(s);
          if (Array.isArray(arr)) {
            return { ok: true, value: arr.map((x) => String(x).trim()).filter(Boolean) };
          }
        } catch {
          return { ok: false, error: `字段「${spec.label}」JSON 数组格式错误` };
        }
      }
      return {
        ok: true,
        value: s
          .split(/[|;；,，]/)
          .map((x) => x.trim())
          .filter(Boolean),
      };
    }
    case 'json': {
      if (typeof rawValue === 'object') return { ok: true, value: deepCloneValue(rawValue) };
      const s = String(rawValue).trim();
      try {
        return { ok: true, value: JSON.parse(s) };
      } catch {
        return { ok: false, error: `字段「${spec.label}」JSON 格式错误` };
      }
    }
  }
}

export function validateBatchImportRows(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey,
  rawRows: Record<string, unknown>[],
  mappings: Record<string, ColumnMappingTarget>,
  options: {
    autoAllocateMissingIds: boolean;
    duplicateIdPolicy: 'error' | 'overwrite';
  }
): BatchImportValidationSummary {
  const specs = COLLECTION_IMPORT_FIELDS[collection];
  const specMap = new Map(specs.map((s) => [s.key, s]));
  const idIndex = buildProjectIdIndex(project);
  const existingInThisCol = new Set(getCollectionArray(project, collection).map((r) => r.id));

  // Track used IDs so auto-allocated IDs never collide with existing or batch IDs
  const batchSeenIds = new Set<string>();
  let shadowProject: CthulhuAbyssProject = {
    ...project,
    databases: {
      ...project.databases,
      [collection]: [...getCollectionArray(project, collection)],
    },
  };

  // Pre-register explicit IDs in shadowProject so auto-allocation skips them
  rawRows.forEach((raw) => {
    for (const [colName, target] of Object.entries(mappings)) {
      if (target.kind === 'schema' && target.key === 'id') {
        const v = raw[colName];
        if (typeof v === 'string' && v.trim()) {
          const id = v.trim();
          if (!idIndex.byId.has(id)) {
            (shadowProject.databases[collection] as WorkbenchRecordBase[]).push({
              id,
              name: id,
            });
          }
        }
      }
    }
  });

  const previewRows: BatchImportPreviewRow[] = rawRows.map((raw, idx) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const draft: Record<string, unknown> = {
      draft_status: 'draft',
    };

    for (const [header, target] of Object.entries(mappings)) {
      if (target.kind === 'skip') continue;
      const rawVal = raw[header];
      if (target.kind === 'schema') {
        const spec = specMap.get(target.key);
        const parsed = parseCellBySpec(rawVal, spec);
        if (!parsed.ok) {
          errors.push(parsed.error);
        } else if (parsed.value !== undefined) {
          draft[target.key] = parsed.value;
        }
      } else if (target.kind === 'custom' && target.key.trim()) {
        if (rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== '') {
          draft[target.key.trim()] = rawVal;
        }
      }
    }

    let finalId = typeof draft.id === 'string' ? draft.id.trim() : '';
    if (!finalId) {
      if (options.autoAllocateMissingIds) {
        finalId = allocateNextEntityId(shadowProject, collection);
        (shadowProject.databases[collection] as WorkbenchRecordBase[]).push({
          id: finalId,
          name: finalId,
        });
      } else {
        errors.push('缺少必填唯一 ID（可开启“自动分配缺失 ID”或补充 id 列）');
      }
    } else if (!isValidStableId(finalId)) {
      warnings.push(`ID「${finalId}」非标准 PREFIX-001 格式，已保留但建议统一前缀`);
    }

    let mode: 'create' | 'update' = 'create';
    if (finalId) {
      if (batchSeenIds.has(finalId)) {
        errors.push(`当前导入批次内存在重复 ID「${finalId}」`);
      } else {
        batchSeenIds.add(finalId);
        const existingHit = idIndex.databaseRecordsById.get(finalId);
        if (existingHit) {
          if (existingHit.collection !== collection) {
            errors.push(
              `ID「${finalId}」已被其他集合（${existingHit.collection}）占用，禁止跨集合冲突`
            );
          } else if (existingInThisCol.has(finalId)) {
            if (options.duplicateIdPolicy === 'overwrite') {
              mode = 'update';
              warnings.push(`将更新已有记录「${finalId}」并保留未覆盖字段`);
            } else {
              errors.push(`ID「${finalId}」已存在于当前数据库（可切换为“覆盖更新已有记录”）`);
            }
          }
        }
      }
    }

    if (typeof draft.name !== 'string' || !draft.name.trim()) {
      draft.name = '';
      warnings.push('名称为空，将作为未完成设计草稿保存');
    }

    const parsedRecord: WorkbenchRecordBase = {
      ...(draft as WorkbenchRecordBase),
      id: finalId || `<ERR_ROW_${idx + 1}>`,
      name: typeof draft.name === 'string' ? draft.name : '',
    };

    return {
      rowIndex: idx + 1,
      raw,
      parsedRecord,
      mode,
      errors,
      warnings,
      valid: errors.length === 0,
    };
  });

  return {
    rows: previewRows,
    validCount: previewRows.filter((r) => r.valid).length,
    errorCount: previewRows.filter((r) => !r.valid).length,
    warningCount: previewRows.filter((r) => r.warnings.length > 0).length,
  };
}

export function commitBatchImportRows(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey,
  previewRows: BatchImportPreviewRow[]
): { project: CthulhuAbyssProject; createdCount: number; updatedCount: number } {
  let curr = project;
  let createdCount = 0;
  let updatedCount = 0;

  for (const row of previewRows) {
    if (!row.valid) continue;
    const res = upsertDatabaseRecord(curr, collection, row.parsedRecord);
    curr = res.project;
    if (res.created) createdCount++;
    else updatedCount++;
  }

  return { project: curr, createdCount, updatedCount };
}

function escapeCsvCell(val: unknown): string {
  if (val === undefined || val === null) return '';
  let str: string;
  if (Array.isArray(val)) {
    str = val.join('|');
  } else if (typeof val === 'object') {
    str = JSON.stringify(val);
  } else {
    str = String(val);
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCsvTemplate(collection: WorkbenchDatabaseCollectionKey): string {
  const specs = COLLECTION_IMPORT_FIELDS[collection];
  const headers = specs.map((s) => s.key);
  return `\uFEFF${headers.join(',')}\n`;
}

export function exportCollectionToCsv(
  collection: WorkbenchDatabaseCollectionKey,
  records: WorkbenchRecordBase[]
): string {
  const specs = COLLECTION_IMPORT_FIELDS[collection];
  const headers = specs.map((s) => s.key);
  const lines = [headers.join(',')];
  for (const rec of records) {
    lines.push(headers.map((h) => escapeCsvCell(rec[h])).join(','));
  }
  return `\uFEFF${lines.join('\n')}`;
}
