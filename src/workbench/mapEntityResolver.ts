import {
  ChestTier,
  CustomBrush,
  CellOverride,
  ItemProperties,
  ItemSubtype,
  KeyColor,
  ModelId,
  MonsterProperties,
  normalizeModelId,
  ObjectType,
  SpringKind,
} from '../schema/magicTowerSchema';
import {
  AltarRecord,
  CthulhuAbyssProject,
  ItemRecord,
  MonsterRecord,
  ResourceNodeRecord,
  WorkbenchDatabaseCollectionKey,
  WorkbenchDatabases,
  WorkbenchRecordBase,
} from './types';

export interface ResolvedDbReference {
  refId: string;
  collection: WorkbenchDatabaseCollectionKey;
  record: WorkbenchRecordBase;
}

export interface ResolvedCellEffectiveData {
  name: string;
  tintColor: string;
  modelId: ModelId;
  objectType: ObjectType;
  refId?: string;
  dbCollection?: WorkbenchDatabaseCollectionKey;
  dbMissing: boolean;
  isBoss: boolean;
  chestTier?: ChestTier;
  springKind?: SpringKind;
  altarKind?: AltarRecord['altar_kind'];
  monsterProps?: MonsterProperties;
  itemProps?: ItemProperties;
}

export function resolveDbEntityById(
  databases: WorkbenchDatabases | undefined,
  refId: string | undefined
): ResolvedDbReference | null {
  const id = refId?.trim();
  if (!databases || !id) return null;

  const collections: WorkbenchDatabaseCollectionKey[] = [
    'monsters',
    'chests_and_nodes',
    'altars',
    'items',
    'equipments',
    'materials',
    'characters',
    'classes',
    'skills',
    'buffs',
    'quests',
  ];

  for (const col of collections) {
    const list = databases[col];
    if (!Array.isArray(list)) continue;
    for (const rec of list) {
      if (rec && typeof rec === 'object' && (rec as WorkbenchRecordBase).id === id) {
        return {
          refId: id,
          collection: col,
          record: rec as WorkbenchRecordBase,
        };
      }
    }
  }
  return null;
}

export function defaultTintForChestTier(tier: ChestTier | undefined): string {
  switch (tier) {
    case 'silver':
      return '#cbd5e1';
    case 'gold':
      return '#facc15';
    case 'rainbow':
      return 'rainbow';
    case 'boss_red':
      return '#dc2626';
    case 'normal':
    default:
      return '#d97706';
  }
}

export function defaultTintForSpringKind(kind: SpringKind | undefined): string {
  return kind === 'nut' ? '#818cf8' : '#22d3ee';
}

export function defaultModelForAltarKind(kind: AltarRecord['altar_kind']): ModelId {
  switch (kind) {
    case 'curse':
      return 'altar_curse';
    case 'blessing':
      return 'altar_blessing';
    case 'demon':
      return 'altar_demon';
    case 'goddess':
      return 'altar_goddess';
    default:
      return 'altar_blessing';
  }
}

export function defaultTintForAltarKind(kind: AltarRecord['altar_kind']): string {
  switch (kind) {
    case 'curse':
      return '#991b1b';
    case 'blessing':
      return '#fcd34d';
    case 'demon':
      return '#dc2626';
    case 'goddess':
      return '#38bdf8';
    default:
      return '#fcd34d';
  }
}

export function inferItemSubtypeFromModel(modelId: ModelId): ItemSubtype {
  if (modelId === 'key') return 'key';
  if (modelId === 'chest') return 'chest';
  if (modelId === 'spring_isis' || modelId === 'spring_nut') return 'spring';
  if (
    modelId === 'altar_curse' ||
    modelId === 'altar_blessing' ||
    modelId === 'altar_demon' ||
    modelId === 'altar_goddess'
  ) {
    return 'altar';
  }
  if (modelId === 'corpse') return 'corpse';
  if (modelId === 'pouch') return 'pouch';
  if (modelId === 'potion_red' || modelId === 'potion_blue') return 'potion';
  if (modelId === 'gem_atk' || modelId === 'gem_def') return 'gem';
  if (modelId === 'sword') return 'weapon';
  return 'shield';
}

export function resolveCellEffectiveData(
  brush: CustomBrush | undefined,
  override: CellOverride | undefined,
  databases: WorkbenchDatabases | undefined
): ResolvedCellEffectiveData {
  if (!brush) {
    return {
      name: '未定义格',
      tintColor: '#334155',
      modelId: 'wall_stone',
      objectType: 'wall',
      dbMissing: false,
      isBoss: false,
    };
  }

  const refId = override?.ref_id?.trim() || brush.ref_id?.trim() || undefined;
  const resolved = resolveDbEntityById(databases, refId);
  const dbMissing = Boolean(refId && databases && !resolved);

  let name = override?.custom_name?.trim() || brush.name;
  let tintColor = brush.tint_color;
  let modelId = normalizeModelId(brush.model_id);
  let isBoss = Boolean(brush.monster_props?.is_boss || brush.model_id === 'wizard_boss');
  let chestTier = override?.item_props?.chest_tier ?? brush.item_props?.chest_tier;
  let springKind = override?.item_props?.spring_kind ?? brush.item_props?.spring_kind;
  let altarKind: AltarRecord['altar_kind'] =
    modelId === 'altar_curse'
      ? 'curse'
      : modelId === 'altar_blessing'
      ? 'blessing'
      : modelId === 'altar_demon'
      ? 'demon'
      : modelId === 'altar_goddess'
      ? 'goddess'
      : undefined;

  let monsterProps = override?.monster_props ?? brush.monster_props;
  let itemProps = override?.item_props ?? brush.item_props;

  if (resolved) {
    const rec = resolved.record;
    if (!override?.custom_name?.trim() && rec.name.trim()) {
      name = rec.name.trim();
    }

    if (resolved.collection === 'monsters') {
      const m = rec as MonsterRecord;
      if (m.model_id) modelId = normalizeModelId(m.model_id);
      if (m.tint_color) tintColor = m.tint_color;
      isBoss = Boolean(m.is_boss || modelId === 'wizard_boss');
      const baseMp = monsterProps ?? { hp: 80, atk: 25, def: 4, gold: 8 };
      monsterProps = {
        hp: override?.monster_props?.hp ?? (typeof m.hp === 'number' ? m.hp : baseMp.hp),
        atk: override?.monster_props?.atk ?? (typeof m.atk === 'number' ? m.atk : baseMp.atk),
        def: override?.monster_props?.def ?? (typeof m.def === 'number' ? m.def : baseMp.def),
        gold: override?.monster_props?.gold ?? (typeof m.gold === 'number' ? m.gold : baseMp.gold),
        is_boss: isBoss,
      };
    } else if (resolved.collection === 'chests_and_nodes') {
      const node = rec as ResourceNodeRecord;
      if (node.node_kind === 'spring') {
        springKind = node.spring_kind ?? (node.model_id === 'spring_nut' ? 'nut' : 'isis');
        modelId = springKind === 'nut' ? 'spring_nut' : 'spring_isis';
        tintColor = node.tint_color || defaultTintForSpringKind(springKind);
        itemProps = {
          item_subtype: 'spring',
          key_color: 'none',
          value: override?.item_props?.value ?? node.value ?? 1,
          spring_kind: springKind,
        };
      } else if (node.node_kind === 'chest' || node.chest_tier) {
        chestTier = node.chest_tier ?? chestTier ?? 'normal';
        modelId = node.model_id ? normalizeModelId(node.model_id) : 'chest';
        tintColor = node.tint_color || defaultTintForChestTier(chestTier);
        if (chestTier === 'boss_red' || node.is_boss_reward) {
          isBoss = true;
        }
        itemProps = {
          item_subtype: 'chest',
          key_color: 'none',
          value: override?.item_props?.value ?? node.value ?? 100,
          chest_tier: chestTier,
        };
      } else {
        if (node.model_id) modelId = normalizeModelId(node.model_id);
        if (node.tint_color) tintColor = node.tint_color;
        itemProps = {
          item_subtype: inferItemSubtypeFromModel(modelId),
          key_color: 'none',
          value: override?.item_props?.value ?? node.value ?? 1,
        };
      }
    } else if (resolved.collection === 'altars') {
      const altar = rec as AltarRecord;
      altarKind = altar.altar_kind ?? altarKind ?? 'blessing';
      modelId = altar.model_id ? normalizeModelId(altar.model_id) : defaultModelForAltarKind(altarKind);
      tintColor = altar.tint_color || defaultTintForAltarKind(altarKind);
      itemProps = {
        item_subtype: 'altar',
        key_color: 'none',
        value: override?.item_props?.value ?? 1,
      };
    } else if (resolved.collection === 'items') {
      const item = rec as ItemRecord;
      if (item.model_id) modelId = normalizeModelId(item.model_id);
      if (item.tint_color) tintColor = item.tint_color;
      itemProps = {
        item_subtype: (item.item_subtype as ItemSubtype) || inferItemSubtypeFromModel(modelId),
        key_color: (item.key_color as KeyColor) || itemProps?.key_color || 'none',
        value: override?.item_props?.value ?? (typeof item.value === 'number' ? item.value : itemProps?.value ?? 1),
      };
    }
  }

  return {
    name,
    tintColor,
    modelId,
    objectType: brush.object_type,
    refId,
    dbCollection: resolved?.collection,
    dbMissing,
    isBoss,
    chestTier,
    springKind,
    altarKind,
    monsterProps,
    itemProps,
  };
}

export function buildBrushFromDatabaseRecord(
  collection: WorkbenchDatabaseCollectionKey,
  record: WorkbenchRecordBase
): CustomBrush {
  const safeIdSlug = record.id.toLowerCase().replace(/[^a-z0-9_]+/g, '_');

  if (collection === 'monsters') {
    const m = record as MonsterRecord;
    const modelId = normalizeModelId(m.model_id || (m.is_boss ? 'wizard_boss' : 'slime'));
    return {
      id: `db_${safeIdSlug}`,
      name: m.name || m.id,
      object_type: 'monster',
      model_id: modelId,
      tint_color: m.tint_color || (m.is_boss ? '#e11d48' : '#22c55e'),
      builtin: false,
      ref_id: m.id,
      monster_props: {
        hp: typeof m.hp === 'number' ? m.hp : 100,
        atk: typeof m.atk === 'number' ? m.atk : 30,
        def: typeof m.def === 'number' ? m.def : 8,
        gold: typeof m.gold === 'number' ? m.gold : 10,
        is_boss: Boolean(m.is_boss),
      },
    };
  }

  if (collection === 'chests_and_nodes') {
    const node = record as ResourceNodeRecord;
    if (node.node_kind === 'spring') {
      const springKind = node.spring_kind ?? (node.model_id === 'spring_nut' ? 'nut' : 'isis');
      return {
        id: `db_${safeIdSlug}`,
        name: node.name || node.id,
        object_type: 'item',
        model_id: springKind === 'nut' ? 'spring_nut' : 'spring_isis',
        tint_color: node.tint_color || defaultTintForSpringKind(springKind),
        builtin: false,
        ref_id: node.id,
        item_props: {
          item_subtype: 'spring',
          key_color: 'none',
          value: node.value ?? 1,
          spring_kind: springKind,
        },
      };
    }

    const chestTier = node.chest_tier ?? 'normal';
    return {
      id: `db_${safeIdSlug}`,
      name: node.name || node.id,
      object_type: 'item',
      model_id: node.model_id ? normalizeModelId(node.model_id) : 'chest',
      tint_color: node.tint_color || defaultTintForChestTier(chestTier),
      builtin: false,
      ref_id: node.id,
      item_props: {
        item_subtype: node.node_kind === 'corpse' ? 'corpse' : node.node_kind === 'resource' ? 'pouch' : 'chest',
        key_color: 'none',
        value: node.value ?? 100,
        chest_tier: node.node_kind === 'chest' || !node.node_kind ? chestTier : undefined,
      },
    };
  }

  if (collection === 'altars') {
    const altar = record as AltarRecord;
    const altarKind = altar.altar_kind ?? 'blessing';
    return {
      id: `db_${safeIdSlug}`,
      name: altar.name || altar.id,
      object_type: 'item',
      model_id: altar.model_id ? normalizeModelId(altar.model_id) : defaultModelForAltarKind(altarKind),
      tint_color: altar.tint_color || defaultTintForAltarKind(altarKind),
      builtin: false,
      ref_id: altar.id,
      item_props: {
        item_subtype: 'altar',
        key_color: 'none',
        value: 1,
      },
    };
  }

  const item = record as ItemRecord;
  const modelId = normalizeModelId(item.model_id || 'pouch');
  return {
    id: `db_${safeIdSlug}`,
    name: item.name || item.id,
    object_type: 'item',
    model_id: modelId,
    tint_color: item.tint_color || '#facc15',
    builtin: false,
    ref_id: item.id,
    item_props: {
      item_subtype: (item.item_subtype as ItemSubtype) || inferItemSubtypeFromModel(modelId),
      key_color: (item.key_color as KeyColor) || 'none',
      value: typeof item.value === 'number' ? item.value : 1,
    },
  };
}

/**
 * 在项目画笔库中查找或注册与数据库记录关联的画笔，确保用户可直接点击数据库条目绘制到地图上。
 */
export function ensureBrushForDatabaseRecord(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey,
  record: WorkbenchRecordBase
): { project: CthulhuAbyssProject; brush: CustomBrush } {
  const existing = project.map.brushes.find((b) => b.ref_id === record.id);
  const template = buildBrushFromDatabaseRecord(collection, record);

  if (existing) {
    const synced: CustomBrush = {
      ...existing,
      name: template.name,
      model_id: template.model_id,
      tint_color: template.tint_color,
      monster_props: template.monster_props ?? existing.monster_props,
      item_props: template.item_props ?? existing.item_props,
    };
    return {
      brush: synced,
      project: {
        ...project,
        map: {
          ...project.map,
          brushes: project.map.brushes.map((b) => (b.id === existing.id ? synced : b)),
        },
      },
    };
  }

  // Ensure unique brush id
  const existingIds = new Set(project.map.brushes.map((b) => b.id));
  let finalBrushId = template.id;
  let n = 2;
  while (existingIds.has(finalBrushId)) {
    finalBrushId = `${template.id}_${n++}`;
  }
  const created = { ...template, id: finalBrushId };

  return {
    brush: created,
    project: {
      ...project,
      map: {
        ...project.map,
        brushes: [...project.map.brushes, created],
      },
    },
  };
}
