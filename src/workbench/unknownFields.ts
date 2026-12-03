import { UnknownFieldEntry, WorkbenchDatabaseCollectionKey } from './types';
import { DATABASE_COLLECTIONS } from './idRegistry';

export function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

const ROOT_KNOWN_KEYS = new Set(['schema_version', 'meta', 'map', 'databases']);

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
]);

const DATABASE_KNOWN_COLLECTIONS = new Set<string>(DATABASE_COLLECTIONS.map((c) => c.key));

const ENTITY_KNOWN_KEYS: Record<WorkbenchDatabaseCollectionKey, Set<string>> = {
  characters: new Set([
    'id',
    'name',
    'description',
    'tags',
    'notes',
    'class_id',
    'starting_equipment_ids',
    'skill_ids',
    'starting_buff_ids',
  ]),
  classes: new Set([
    'id',
    'name',
    'description',
    'tags',
    'notes',
    'skill_ids',
    'allowed_equipment_tags',
  ]),
  monsters: new Set([
    'id',
    'name',
    'description',
    'tags',
    'notes',
    'model_id',
    'tint_color',
    'hp',
    'atk',
    'def',
    'gold',
    'is_boss',
    'skill_ids',
    'buff_ids',
    'drop_item_ids',
  ]),
  equipments: new Set([
    'id',
    'name',
    'description',
    'tags',
    'notes',
    'slot',
    'required_class_ids',
    'skill_ids',
    'buff_ids',
    'craft_material_ids',
  ]),
  skills: new Set([
    'id',
    'name',
    'description',
    'tags',
    'notes',
    'buff_ids',
    'required_class_ids',
  ]),
  buffs: new Set(['id', 'name', 'description', 'tags', 'notes', 'polarity']),
  items: new Set([
    'id',
    'name',
    'description',
    'tags',
    'notes',
    'category',
    'item_subtype',
    'key_color',
    'value',
    'tint_color',
    'model_id',
    'buff_ids',
  ]),
  materials: new Set(['id', 'name', 'description', 'tags', 'notes', 'tier']),
  chests_and_nodes: new Set([
    'id',
    'name',
    'description',
    'tags',
    'notes',
    'node_kind',
    'chest_tier',
    'spring_kind',
    'tint_color',
    'value',
    'is_boss_reward',
    'model_id',
    'required_key_item_id',
    'loot_item_ids',
    'floor_ids',
  ]),
  altars: new Set([
    'id',
    'name',
    'description',
    'tags',
    'notes',
    'altar_kind',
    'tint_color',
    'model_id',
    'grant_buff_ids',
    'reward_item_ids',
    'floor_ids',
  ]),
  quests: new Set([
    'id',
    'name',
    'description',
    'tags',
    'notes',
    'quest_kind',
    'prerequisite_quest_ids',
    'target_monster_ids',
    'reward_item_ids',
    'floor_ids',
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
