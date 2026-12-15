import { UnknownFieldEntry, WorkbenchDatabaseCollectionKey } from './types';
import { DATABASE_COLLECTIONS } from './idRegistry';

export function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

const ROOT_KNOWN_KEYS = new Set([
  'schema_version',
  'meta',
  'map',
  'databases',
  'puzzle_design',
  'ca_contract',
]);

const META_KNOWN_KEYS = new Set([
  'project_id',
  'name',
  'game_title',
  'version',
  'description',
  'author',
  'created_at',
  'updated_at',
]);

const MAP_KNOWN_KEYS = new Set(['map_version', 'active_floor_id', 'brushes', 'floors']);

const FLOOR_KNOWN_KEYS = new Set([
  'floor_id',
  'floor_name',
  'floor_level',
  'grid',
  'cells',
  'cell_overrides',
  'zone_cells',
  'intentional_unreachable_cells',
  'extra_placements',
  'gimmicks',
  'ca_region_id',
  '_contract_placeholder',
]);

const GRID_KNOWN_KEYS = new Set(['rows', 'cols', 'tile_size_m']);

const BRUSH_KNOWN_KEYS = new Set([
  'id',
  'name',
  'object_type',
  'model_id',
  'tint_color',
  'builtin',
  'ref_id',
  'door_props',
  'stairs_props',
  'monster_props',
  'item_props',
]);

const CELL_OVERRIDE_KNOWN_KEYS = new Set([
  'custom_name',
  'ref_id',
  'db_collection',
  'zone_tag',
  'intentional_unreachable',
  'encounter_notes',
  'door_props',
  'stairs_props',
  'monster_props',
  'item_props',
  'monster_tactical',
  'passage_rules',
  'ca_entity_id',
  'ca_entity_type',
  'ca_note',
]);

const DATABASE_KNOWN_COLLECTIONS = new Set<string>(DATABASE_COLLECTIONS.map((c) => c.key));

const COMMON_RECORD_KEYS = [
  'id',
  'name',
  'name_en',
  'description',
  'tags',
  'notes',
  'draft_status',
];

export const ENTITY_KNOWN_KEYS: Record<WorkbenchDatabaseCollectionKey, Set<string>> = {
  characters: new Set([
    ...COMMON_RECORD_KEYS,
    'class_id',
    'role',
    'weapon_type',
    'artifact_id',
    'traits',
    'divine_traits',
    'trait_skill_ids',
    'divine_trait_skill_ids',
    'bio',
    'base_stats',
    'start_equipment',
    'six_stats',
    'attribute_points',
    'flexible_points',
    'affinity',
    'resistance',
    'growth_data',
    'allowed_weapon_types',
    'exclusive_artifact_id',
    'background',
    'starting_equipment_ids',
    'skill_ids',
    'starting_buff_ids',
  ]),
  classes: new Set([
    ...COMMON_RECORD_KEYS,
    'role',
    'weapon_types',
    'role_positioning',
    'skill_ids',
    'allowed_equipment_tags',
    'weapon_restrictions',
    'class_attributes',
  ]),
  monsters: new Set([
    ...COMMON_RECORD_KEYS,
    'category',
    'level',
    'difficulty_band',
    'tier',
    'hp_grade',
    'patk_grade',
    'pdef_grade',
    'mdef_grade',
    'affinity',
    'resistance',
    'accuracy',
    'evasion',
    'traits',
    'ai',
    'phases',
    'model_id',
    'tint_color',
    'hp',
    'atk',
    'def',
    'magic_attack',
    'magic_defense',
    'pp',
    'speed',
    'gold',
    'is_boss',
    'skill_ids',
    'buff_ids',
    'drop_item_ids',
    'drop_configs',
    'behavior_rules',
    'codex_info',
    'power_perception',
    'region',
    'floor_ids',
  ]),
  equipments: new Set([
    ...COMMON_RECORD_KEYS,
    'equipment_kind',
    'quality',
    'slot',
    'weapon_type',
    'effects',
    'patk_band',
    'pdef_band',
    'matk_band',
    'mdef_band',
    'hp',
    'pp',
    'accuracy',
    'evasion',
    'speed',
    'affinity',
    'resistance',
    'source',
    'upgrade_path',
    'rarity',
    'base_stats',
    'base_stat_modifiers',
    'forging_bonuses',
    'quenching_stat_modifier',
    'special_effects',
    'required_class_ids',
    'allowed_weapon_tags',
    'skill_ids',
    'buff_ids',
    'craft_material_ids',
    'craft_materials',
    'craft_cost',
    'sources',
  ]),
  skills: new Set([
    ...COMMON_RECORD_KEYS,
    'skill_kind',
    'owner_character_id',
    'learn_level',
    'max_level',
    'scarab_compatible',
    'element',
    'cost',
    'target',
    'aoe',
    'effects',
    'pp_cost',
    'target_type',
    'area_of_effect',
    'damage_or_heal',
    'duration',
    'trigger_condition',
    'effect_params',
    'buff_ids',
    'required_class_ids',
  ]),
  buffs: new Set([
    ...COMMON_RECORD_KEYS,
    'category',
    'stacks',
    'duration_spec',
    'dispellable',
    'effects',
    'trigger',
    'polarity',
    'effect_summary',
    'duration',
    'stack_rule',
    'trigger_condition',
    'dispel_method',
    'effect_params',
  ]),
  items: new Set([
    ...COMMON_RECORD_KEYS,
    'category',
    'quality',
    'stack_limit',
    'effects',
    'gold_value',
    'source',
    'usable_in_battle',
    'once_per_run',
    'item_subtype',
    'rarity',
    'usage',
    'effect_description',
    'use_restrictions',
    'unsellable',
    'undroppable',
    'sources',
    'sell_price',
    'key_color',
    'value',
    'tint_color',
    'model_id',
    'buff_ids',
    'related_material_ids',
    'fillable_from_spring_kinds',
    'linked_spring_node_ids',
    'single_run_use_limit',
    'reuses_target_recovery_rule',
    'custom_attributes',
  ]),
  materials: new Set([
    ...COMMON_RECORD_KEYS,
    'category',
    'quality',
    'stack_limit',
    'material_line',
    'effects',
    'gold_value',
    'source',
    'tier',
    'rarity',
    'usage',
    'effect_description',
    'use_restrictions',
    'unsellable',
    'undroppable',
    'sources',
    'sell_price',
    'related_material_ids',
    'custom_attributes',
  ]),
  chests_and_nodes: new Set([
    ...COMMON_RECORD_KEYS,
    'node_kind',
    'chest_tier',
    'fixed',
    'spring_kind',
    'tint_color',
    'value',
    'is_boss_reward',
    'model_id',
    'required_key_item_id',
    'loot_item_ids',
    'floor_ids',
    'map_positions',
    'rarity',
    'reward_source',
    'fixed_gold',
    'fixed_rewards',
    'random_loot_pool',
    'linked_encounter_id',
    'trigger_conditions',
    'recovery_type',
    'recovery_value',
    'recovery_unit',
    'depleted',
    'max_drinks',
    'remaining_drinks',
    'extra_drink_rule',
    'custom_attributes',
  ]),
  altars: new Set([
    ...COMMON_RECORD_KEYS,
    'altar_kind',
    'altar_archetype',
    'region',
    'rules',
    'tint_color',
    'model_id',
    'cost_hp',
    'cost_gold',
    'cost_sanity',
    'grant_buff_ids',
    'reward_item_ids',
    'floor_ids',
    'map_positions',
    'tiers',
    'touch_rules',
    'on_leave_pyramid_settlement',
    'recorded_equipment_id',
    'affected_chest_ids',
    'rule_notes',
    'custom_attributes',
  ]),
  quests: new Set([
    ...COMMON_RECORD_KEYS,
    'quest_kind',
    'giver_npc_id',
    'objectives',
    'rewards',
    'region',
    'failure_conditions',
    'prerequisite_quest_ids',
    'target_monster_ids',
    'reward_item_ids',
    'floor_ids',
  ]),
  encounters: new Set([
    ...COMMON_RECORD_KEYS,
    'encounter_kind',
    'forced',
    'contract_rewards',
    'floor_ids',
    'map_location',
    'ally_slots',
    'ally_global_buff_ids',
    'enemy_slots',
    'battle_rules',
    'rewards',
  ]),
  shops: new Set([
    ...COMMON_RECORD_KEYS,
    'shop_kind',
    'npc_id',
    'currency_kind',
    'currency_item_id',
    'floor_ids',
    'map_positions',
    'goods',
  ]),
};

function scanUnknownKeys(
  obj: unknown,
  knownKeys: Set<string>,
  basePath: string,
  kind: UnknownFieldEntry['kind'],
  out: UnknownFieldEntry[]
): void {
  if (!isPlainObject(obj)) return;
  for (const key of Object.keys(obj)) {
    if (!knownKeys.has(key)) {
      out.push({
        path: basePath ? `${basePath}.${key}` : key,
        key,
        kind,
      });
    }
  }
}

/**
 * 审计项目树中存在的全部未知字段与未知扩展集合。
 * 该函数只做只读检查与报告，绝不删除或改写任何字段。
 */
export function auditUnknownFields(project: unknown): UnknownFieldEntry[] {
  const out: UnknownFieldEntry[] = [];
  if (!isPlainObject(project)) return out;

  scanUnknownKeys(project, ROOT_KNOWN_KEYS, '', 'unknown_field', out);

  if (isPlainObject(project.meta)) {
    scanUnknownKeys(project.meta, META_KNOWN_KEYS, 'meta', 'unknown_field', out);
  }

  if (isPlainObject(project.map)) {
    scanUnknownKeys(project.map, MAP_KNOWN_KEYS, 'map', 'unknown_field', out);

    if (Array.isArray(project.map.brushes)) {
      project.map.brushes.forEach((brush, i) => {
        scanUnknownKeys(brush, BRUSH_KNOWN_KEYS, `map.brushes[${i}]`, 'unknown_field', out);
      });
    }

    if (Array.isArray(project.map.floors)) {
      project.map.floors.forEach((floor, i) => {
        scanUnknownKeys(floor, FLOOR_KNOWN_KEYS, `map.floors[${i}]`, 'unknown_field', out);
        if (isPlainObject(floor) && isPlainObject(floor.grid)) {
          scanUnknownKeys(floor.grid, GRID_KNOWN_KEYS, `map.floors[${i}].grid`, 'unknown_field', out);
        }
        if (isPlainObject(floor) && isPlainObject(floor.cell_overrides)) {
          for (const [ck, ov] of Object.entries(floor.cell_overrides)) {
            scanUnknownKeys(
              ov,
              CELL_OVERRIDE_KNOWN_KEYS,
              `map.floors[${i}].cell_overrides.${ck}`,
              'unknown_field',
              out
            );
          }
        }
      });
    }
  }

  if (isPlainObject(project.databases)) {
    scanUnknownKeys(
      project.databases,
      DATABASE_KNOWN_COLLECTIONS,
      'databases',
      'unknown_collection',
      out
    );

    for (const desc of DATABASE_COLLECTIONS) {
      const arr = project.databases[desc.key];
      if (!Array.isArray(arr)) continue;
      const known = ENTITY_KNOWN_KEYS[desc.key];
      arr.forEach((rec, i) => {
        scanUnknownKeys(rec, known, `databases.${desc.key}[${i}]`, 'unknown_field', out);
      });
    }
  }

  return out;
}

export function auditLegacyMapUnknownFields(rawLegacy: unknown): UnknownFieldEntry[] {
  const out: UnknownFieldEntry[] = [];
  if (!isPlainObject(rawLegacy)) return out;

  const legacyRootKnown = new Set([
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
  scanUnknownKeys(rawLegacy, legacyRootKnown, '', 'unknown_field', out);

  if (Array.isArray(rawLegacy.brushes)) {
    rawLegacy.brushes.forEach((b, i) =>
      scanUnknownKeys(b, BRUSH_KNOWN_KEYS, `brushes[${i}]`, 'unknown_field', out)
    );
  }
  if (Array.isArray(rawLegacy.floors)) {
    rawLegacy.floors.forEach((fl, i) => {
      scanUnknownKeys(fl, FLOOR_KNOWN_KEYS, `floors[${i}]`, 'unknown_field', out);
      if (isPlainObject(fl) && isPlainObject(fl.grid)) {
        scanUnknownKeys(fl.grid, GRID_KNOWN_KEYS, `floors[${i}].grid`, 'unknown_field', out);
      }
      if (isPlainObject(fl) && isPlainObject(fl.cell_overrides)) {
        for (const [ck, ov] of Object.entries(fl.cell_overrides)) {
          scanUnknownKeys(
            ov,
            CELL_OVERRIDE_KNOWN_KEYS,
            `floors[${i}].cell_overrides.${ck}`,
            'unknown_field',
            out
          );
        }
      }
    });
  }
  return out;
}
