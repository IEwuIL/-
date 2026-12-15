import { computeDeterministicHash } from '../schema/magicTowerSchema';
import { ENTITY_KNOWN_KEYS, isPlainObject } from './unknownFields';
import {
  AltarArchetype,
  AltarTierConfig,
  CaBuffCategory,
  CaChestTier,
  CaDurationSpec,
  CaDurationUnit,
  WorkbenchDatabaseCollectionKey,
} from './types';

export const CA_CONTRACT_DOMAIN_PROJECT_ID = 'clthulhu-abyss';

export const CA_CONTRACT_COLLECTION_KEYS = [
  'characters',
  'classes',
  'monsters',
  'weapons',
  'armors',
  'accessories',
  'skills',
  'buffs',
  'items',
  'materials',
  'chests',
  'altars',
  'quests',
  'encounters',
  'shops',
  'floors',
] as const;

export type CaContractCollectionKey = (typeof CA_CONTRACT_COLLECTION_KEYS)[number];

export interface CaCollectionResolution {
  ok: boolean;
  isCaFloorsUnsupported?: boolean;
  rawCollection?: string;
  workbenchCollection?: WorkbenchDatabaseCollectionKey;
  mappedFromContractDomain: boolean;
  defaultEquipmentKind?: 'weapon' | 'armor' | 'accessory';
  defaultNodeKind?: 'chest';
  notice?: string;
  error?: string;
}

export interface CaFieldPairSpec {
  contractKey: string;
  workbenchKey: string;
  coupledWorkbenchKeys?: string[];
  aliasWorkbenchKeys?: string[];
}

export const CA_FIELD_PAIRS_BY_COLLECTION: Record<
  WorkbenchDatabaseCollectionKey,
  CaFieldPairSpec[]
> = {
  characters: [
    { contractKey: 'id', workbenchKey: 'id' },
    { contractKey: 'display_name', workbenchKey: 'name' },
    { contractKey: 'name_en', workbenchKey: 'name_en' },
    { contractKey: 'class_id', workbenchKey: 'class_id' },
    { contractKey: 'role', workbenchKey: 'role' },
    {
      contractKey: 'weapon_type',
      workbenchKey: 'weapon_type',
      coupledWorkbenchKeys: ['allowed_weapon_types'],
    },
    {
      contractKey: 'artifact_id',
      workbenchKey: 'artifact_id',
      coupledWorkbenchKeys: ['exclusive_artifact_id'],
      aliasWorkbenchKeys: ['exclusive_artifact_id'],
    },
    { contractKey: 'stats', workbenchKey: 'six_stats' },
    { contractKey: 'traits', workbenchKey: 'traits' },
    {
      contractKey: 'bio',
      workbenchKey: 'bio',
      coupledWorkbenchKeys: ['background'],
      aliasWorkbenchKeys: ['background'],
    },
    { contractKey: 'base_stats', workbenchKey: 'base_stats' },
    {
      contractKey: 'start_equipment',
      workbenchKey: 'start_equipment',
      coupledWorkbenchKeys: ['starting_equipment_ids'],
    },
  ],
  classes: [
    { contractKey: 'id', workbenchKey: 'id' },
    { contractKey: 'display_name', workbenchKey: 'name' },
    {
      contractKey: 'role',
      workbenchKey: 'role',
      coupledWorkbenchKeys: ['role_positioning'],
    },
    {
      contractKey: 'weapon_types',
      workbenchKey: 'weapon_types',
      coupledWorkbenchKeys: ['allowed_equipment_tags'],
    },
    { contractKey: 'description', workbenchKey: 'description' },
  ],
  monsters: [
    { contractKey: 'id', workbenchKey: 'id' },
    { contractKey: 'display_name', workbenchKey: 'name' },
    { contractKey: 'region', workbenchKey: 'region' },
    { contractKey: 'difficulty_band', workbenchKey: 'difficulty_band' },
    {
      contractKey: 'tier',
      workbenchKey: 'tier',
      coupledWorkbenchKeys: ['category', 'is_boss'],
    },
    { contractKey: 'hp_grade', workbenchKey: 'hp_grade' },
    { contractKey: 'patk_grade', workbenchKey: 'patk_grade' },
    { contractKey: 'pdef_grade', workbenchKey: 'pdef_grade' },
    { contractKey: 'mdef_grade', workbenchKey: 'mdef_grade' },
    { contractKey: 'affinity', workbenchKey: 'affinity' },
    { contractKey: 'resistance', workbenchKey: 'resistance' },
    { contractKey: 'speed', workbenchKey: 'speed' },
    { contractKey: 'accuracy', workbenchKey: 'accuracy' },
    { contractKey: 'evasion', workbenchKey: 'evasion' },
    { contractKey: 'traits', workbenchKey: 'traits' },
    { contractKey: 'drops', workbenchKey: 'drop_item_ids' },
    { contractKey: 'skills', workbenchKey: 'skill_ids' },
    {
      contractKey: 'ai',
      workbenchKey: 'ai',
      coupledWorkbenchKeys: ['behavior_rules'],
      aliasWorkbenchKeys: ['behavior_rules'],
    },
    { contractKey: 'phases', workbenchKey: 'phases' },
    { contractKey: 'notes', workbenchKey: 'notes' },
  ],
  equipments: [
    { contractKey: 'id', workbenchKey: 'id' },
    { contractKey: 'display_name', workbenchKey: 'name' },
    {
      contractKey: 'quality',
      workbenchKey: 'quality',
      coupledWorkbenchKeys: ['rarity'],
    },
    { contractKey: 'slot', workbenchKey: 'slot' },
    {
      contractKey: 'weapon_type',
      workbenchKey: 'weapon_type',
      coupledWorkbenchKeys: ['allowed_weapon_tags'],
    },
    {
      contractKey: 'effects',
      workbenchKey: 'effects',
      coupledWorkbenchKeys: ['special_effects'],
    },
    { contractKey: 'patk_band', workbenchKey: 'patk_band' },
    { contractKey: 'pdef_band', workbenchKey: 'pdef_band' },
    { contractKey: 'matk_band', workbenchKey: 'matk_band' },
    { contractKey: 'mdef_band', workbenchKey: 'mdef_band' },
    { contractKey: 'hp', workbenchKey: 'hp' },
    { contractKey: 'pp', workbenchKey: 'pp' },
    { contractKey: 'accuracy', workbenchKey: 'accuracy' },
    { contractKey: 'evasion', workbenchKey: 'evasion' },
    { contractKey: 'speed', workbenchKey: 'speed' },
    { contractKey: 'affinity', workbenchKey: 'affinity' },
    { contractKey: 'resistance', workbenchKey: 'resistance' },
    {
      contractKey: 'source',
      workbenchKey: 'source',
      coupledWorkbenchKeys: ['sources'],
      aliasWorkbenchKeys: ['sources'],
    },
    { contractKey: 'upgrade_path', workbenchKey: 'upgrade_path' },
  ],
  skills: [
    { contractKey: 'id', workbenchKey: 'id' },
    { contractKey: 'display_name', workbenchKey: 'name' },
    { contractKey: 'owner_character_id', workbenchKey: 'owner_character_id' },
    { contractKey: 'learn_level', workbenchKey: 'learn_level' },
    { contractKey: 'max_level', workbenchKey: 'max_level' },
    { contractKey: 'scarab_compatible', workbenchKey: 'scarab_compatible' },
    { contractKey: 'element', workbenchKey: 'element' },
    {
      contractKey: 'cost',
      workbenchKey: 'cost',
      coupledWorkbenchKeys: ['pp_cost'],
    },
    {
      contractKey: 'target',
      workbenchKey: 'target',
      coupledWorkbenchKeys: ['target_type'],
      aliasWorkbenchKeys: ['target_type'],
    },
    { contractKey: 'aoe', workbenchKey: 'aoe' },
    {
      contractKey: 'effects',
      workbenchKey: 'effects',
      coupledWorkbenchKeys: ['damage_or_heal'],
    },
    { contractKey: 'description', workbenchKey: 'description' },
  ],
  buffs: [
    { contractKey: 'id', workbenchKey: 'id' },
    { contractKey: 'display_name', workbenchKey: 'name' },
    {
      contractKey: 'category',
      workbenchKey: 'category',
      coupledWorkbenchKeys: ['polarity'],
    },
    { contractKey: 'stacks', workbenchKey: 'stacks' },
    {
      contractKey: 'duration',
      workbenchKey: 'duration_spec',
      coupledWorkbenchKeys: ['duration'],
    },
    { contractKey: 'dispellable', workbenchKey: 'dispellable' },
    {
      contractKey: 'effects',
      workbenchKey: 'effects',
      coupledWorkbenchKeys: ['effect_summary'],
    },
    {
      contractKey: 'trigger',
      workbenchKey: 'trigger',
      coupledWorkbenchKeys: ['trigger_condition'],
      aliasWorkbenchKeys: ['trigger_condition'],
    },
    { contractKey: 'notes', workbenchKey: 'notes' },
  ],
  items: [
    { contractKey: 'id', workbenchKey: 'id' },
    { contractKey: 'display_name', workbenchKey: 'name' },
    { contractKey: 'category', workbenchKey: 'category' },
    {
      contractKey: 'quality',
      workbenchKey: 'quality',
      coupledWorkbenchKeys: ['rarity'],
    },
    { contractKey: 'stack_limit', workbenchKey: 'stack_limit' },
    {
      contractKey: 'effects',
      workbenchKey: 'effects',
      coupledWorkbenchKeys: ['effect_description'],
    },
    {
      contractKey: 'gold_value',
      workbenchKey: 'gold_value',
      coupledWorkbenchKeys: ['sell_price'],
      aliasWorkbenchKeys: ['sell_price'],
    },
    {
      contractKey: 'source',
      workbenchKey: 'source',
      coupledWorkbenchKeys: ['sources'],
      aliasWorkbenchKeys: ['sources'],
    },
    { contractKey: 'usable_in_battle', workbenchKey: 'usable_in_battle' },
    { contractKey: 'once_per_run', workbenchKey: 'once_per_run' },
    { contractKey: 'description', workbenchKey: 'description' },
  ],
  materials: [
    { contractKey: 'id', workbenchKey: 'id' },
    { contractKey: 'display_name', workbenchKey: 'name' },
    { contractKey: 'category', workbenchKey: 'category' },
    {
      contractKey: 'quality',
      workbenchKey: 'quality',
      coupledWorkbenchKeys: ['rarity'],
    },
    { contractKey: 'stack_limit', workbenchKey: 'stack_limit' },
    { contractKey: 'material_line', workbenchKey: 'material_line' },
    {
      contractKey: 'effects',
      workbenchKey: 'effects',
      coupledWorkbenchKeys: ['effect_description'],
    },
    {
      contractKey: 'gold_value',
      workbenchKey: 'gold_value',
      coupledWorkbenchKeys: ['sell_price'],
      aliasWorkbenchKeys: ['sell_price'],
    },
    {
      contractKey: 'source',
      workbenchKey: 'source',
      coupledWorkbenchKeys: ['sources'],
      aliasWorkbenchKeys: ['sources'],
    },
    { contractKey: 'description', workbenchKey: 'description' },
  ],
  chests_and_nodes: [
    { contractKey: 'id', workbenchKey: 'id' },
    {
      contractKey: 'tier',
      workbenchKey: 'chest_tier',
      coupledWorkbenchKeys: ['is_boss_reward', 'name', 'node_kind', 'tint_color'],
    },
    { contractKey: 'fixed', workbenchKey: 'fixed' },
    { contractKey: 'contents', workbenchKey: 'loot_item_ids' },
    { contractKey: 'notes', workbenchKey: 'notes' },
  ],
  altars: [
    { contractKey: 'id', workbenchKey: 'id' },
    {
      contractKey: 'type',
      workbenchKey: 'altar_archetype',
      coupledWorkbenchKeys: ['altar_kind', 'model_id', 'tint_color', 'name'],
    },
    { contractKey: 'region', workbenchKey: 'region' },
    { contractKey: 'effects_by_tier', workbenchKey: 'tiers' },
    {
      contractKey: 'rules',
      workbenchKey: 'rules',
      coupledWorkbenchKeys: ['rule_notes'],
    },
  ],
  quests: [
    { contractKey: 'id', workbenchKey: 'id' },
    { contractKey: 'display_name', workbenchKey: 'name' },
    { contractKey: 'giver_npc_id', workbenchKey: 'giver_npc_id' },
    { contractKey: 'prerequisites', workbenchKey: 'prerequisite_quest_ids' },
    { contractKey: 'objectives', workbenchKey: 'objectives' },
    { contractKey: 'rewards', workbenchKey: 'rewards' },
    { contractKey: 'region', workbenchKey: 'region' },
    { contractKey: 'failure_conditions', workbenchKey: 'failure_conditions' },
  ],
  encounters: [
    { contractKey: 'id', workbenchKey: 'id' },
    {
      contractKey: 'floor_id',
      workbenchKey: 'floor_ids',
      coupledWorkbenchKeys: ['map_location'],
    },
    {
      contractKey: 'monster_ids',
      workbenchKey: 'enemy_slots',
      coupledWorkbenchKeys: ['name'],
    },
    { contractKey: 'forced', workbenchKey: 'forced' },
    {
      contractKey: 'position',
      workbenchKey: 'ca_position',
      coupledWorkbenchKeys: ['map_location'],
    },
    {
      contractKey: 'rewards',
      workbenchKey: 'contract_rewards',
      coupledWorkbenchKeys: ['rewards'],
    },
  ],
  shops: [
    { contractKey: 'id', workbenchKey: 'id' },
    {
      contractKey: 'npc_id',
      workbenchKey: 'npc_id',
      coupledWorkbenchKeys: ['name'],
    },
    { contractKey: 'stock', workbenchKey: 'goods' },
  ],
};

/**
 * 工作台导入 CA 契约时自动合成的辅助渲染/状态字段：
 * 当 DSH 仅按契约格式提交记录时，不应将工作台本地自动合成字段误判为“候选删除该字段”。
 */
export const WORKBENCH_SYNTHESIZED_FIELDS_BY_COLLECTION: Record<
  WorkbenchDatabaseCollectionKey,
  ReadonlySet<string>
> = {
  characters: new Set([
    'draft_status',
    'allowed_weapon_types',
    'exclusive_artifact_id',
    'background',
    'starting_equipment_ids',
  ]),
  classes: new Set(['draft_status', 'allowed_equipment_tags', 'role_positioning']),
  monsters: new Set([
    'draft_status',
    'category',
    'is_boss',
    'model_id',
    'tint_color',
    'behavior_rules',
  ]),
  equipments: new Set([
    'draft_status',
    'equipment_kind',
    'rarity',
    'allowed_weapon_tags',
    'sources',
    'special_effects',
  ]),
  skills: new Set(['draft_status', 'pp_cost', 'target_type', 'damage_or_heal']),
  buffs: new Set(['draft_status', 'polarity', 'duration', 'effect_summary', 'trigger_condition']),
  items: new Set(['draft_status', 'rarity', 'effect_description', 'sell_price', 'sources']),
  materials: new Set(['draft_status', 'rarity', 'effect_description', 'sell_price', 'sources']),
  chests_and_nodes: new Set([
    'draft_status',
    'name',
    'node_kind',
    'is_boss_reward',
    'model_id',
    'tint_color',
  ]),
  altars: new Set(['draft_status', 'name', 'altar_kind', 'model_id', 'tint_color', 'rule_notes']),
  quests: new Set(['draft_status', 'quest_kind']),
  encounters: new Set(['draft_status', 'name', 'encounter_kind', 'map_location', 'rewards']),
  shops: new Set(['draft_status', 'name', 'shop_kind', 'currency_kind']),
};

const WORKBENCH_COLLECTION_SET = new Set<string>(Object.keys(CA_FIELD_PAIRS_BY_COLLECTION));

export function isCaSchemaVersion(version: unknown): boolean {
  return typeof version === 'string' && /^0\.1\.\d+$/.test(version.trim());
}

export function resolveCaCollection(
  rawCollection: unknown,
  scope: string,
  isCaContext: boolean
): CaCollectionResolution {
  const raw = typeof rawCollection === 'string' ? rawCollection.trim() : '';

  if (raw === 'floors' || (isCaContext && scope === 'floor')) {
    return {
      ok: false,
      isCaFloorsUnsupported: true,
      rawCollection: raw || 'floors',
      mappedFromContractDomain: false,
      error:
        '当前版本暂不支持通过 DSH 增量提案修改 CA 契约 floors（地图格位与实体），楼层变更请用整份工程导入（.abyss.json 或完整 CA 契约 JSON）；该能力已列入后续 P3 排期。',
    };
  }

  if (scope !== 'database') {
    return {
      ok: true,
      rawCollection: raw || undefined,
      mappedFromContractDomain: false,
    };
  }

  if (!raw) {
    return {
      ok: false,
      mappedFromContractDomain: false,
      error: 'database 操作缺少 collection 字段，未做静默丢弃。',
    };
  }

  if (raw === 'weapons') {
    return {
      ok: true,
      rawCollection: 'weapons',
      workbenchCollection: 'equipments',
      mappedFromContractDomain: true,
      defaultEquipmentKind: 'weapon',
      notice: '已按契约域映射：weapons → equipments（equipment_kind=weapon）',
    };
  }
  if (raw === 'armors') {
    return {
      ok: true,
      rawCollection: 'armors',
      workbenchCollection: 'equipments',
      mappedFromContractDomain: true,
      defaultEquipmentKind: 'armor',
      notice: '已按契约域映射：armors → equipments（equipment_kind=armor）',
    };
  }
  if (raw === 'accessories') {
    return {
      ok: true,
      rawCollection: 'accessories',
      workbenchCollection: 'equipments',
      mappedFromContractDomain: true,
      defaultEquipmentKind: 'accessory',
      notice: '已按契约域映射：accessories → equipments（equipment_kind=accessory）',
    };
  }
  if (raw === 'chests') {
    return {
      ok: true,
      rawCollection: 'chests',
      workbenchCollection: 'chests_and_nodes',
      mappedFromContractDomain: true,
      defaultNodeKind: 'chest',
      notice: '已按契约域映射：chests → chests_and_nodes（node_kind=chest）',
    };
  }

  if (WORKBENCH_COLLECTION_SET.has(raw)) {
    return {
      ok: true,
      rawCollection: raw,
      workbenchCollection: raw as WorkbenchDatabaseCollectionKey,
      mappedFromContractDomain: false,
    };
  }

  return {
    ok: false,
    rawCollection: raw,
    mappedFromContractDomain: false,
    error: `数据库集合 "${raw}" 未识别，未做静默丢弃。`,
  };
}

export interface CaFieldPairDisplay {
  contractKey?: string;
  workbenchKey: string;
  pairedLabel: string;
  hasDistinctAlias: boolean;
}

export function getFieldPairDisplay(
  collection: WorkbenchDatabaseCollectionKey | undefined,
  fieldKey: string
): CaFieldPairDisplay {
  if (!collection) {
    return {
      workbenchKey: fieldKey,
      pairedLabel: fieldKey,
      hasDistinctAlias: false,
    };
  }
  const specs = CA_FIELD_PAIRS_BY_COLLECTION[collection] ?? [];
  const exact = specs.find(
    (s) =>
      s.workbenchKey === fieldKey ||
      s.contractKey === fieldKey ||
      s.aliasWorkbenchKeys?.includes(fieldKey)
  );
  if (!exact) {
    return {
      workbenchKey: fieldKey,
      pairedLabel: fieldKey,
      hasDistinctAlias: false,
    };
  }
  const wbKey = exact.workbenchKey;
  const hasDistinctAlias = exact.contractKey !== wbKey;
  return {
    contractKey: exact.contractKey,
    workbenchKey: wbKey,
    pairedLabel: hasDistinctAlias ? `${exact.contractKey} ↔ ${wbKey}` : wbKey,
    hasDistinctAlias,
  };
}

export function isKnownCaContractField(
  collection: WorkbenchDatabaseCollectionKey | undefined,
  key: string
): boolean {
  if (!collection) return false;
  return (CA_FIELD_PAIRS_BY_COLLECTION[collection] ?? []).some((s) => s.contractKey === key);
}

export function hasCaContractKeysInRecord(
  obj: Record<string, unknown> | null | undefined,
  collection: WorkbenchDatabaseCollectionKey | undefined
): boolean {
  if (!obj || !collection) return false;
  if ('display_name' in obj) return true;
  if (collection === 'monsters' && ('drops' in obj || 'skills' in obj)) return true;
  if (collection === 'characters' && 'stats' in obj) return true;
  if (collection === 'chests_and_nodes' && ('contents' in obj || 'tier' in obj)) return true;
  if (collection === 'altars' && ('effects_by_tier' in obj || 'type' in obj)) return true;
  if (collection === 'quests' && 'prerequisites' in obj) return true;
  if (collection === 'shops' && 'stock' in obj) return true;
  if (collection === 'buffs' && isPlainObject(obj.duration)) return true;
  if (
    collection === 'encounters' &&
    ('monster_ids' in obj || 'floor_id' in obj || Array.isArray(obj.rewards))
  ) {
    return true;
  }
  return false;
}

function qualityToCnLabel(q?: string): string {
  switch (q) {
    case 'common':
      return '凡品';
    case 'fine':
      return '优秀';
    case 'excellent':
      return '精良';
    case 'epic':
      return '史诗';
    case 'legendary':
      return '传说';
    case 'artifact':
      return '神器';
    default:
      return q ?? '';
  }
}

function chestTierCnLabel(t?: string): string {
  switch (t) {
    case 'normal':
      return '普通宝箱';
    case 'silver':
      return '白银宝箱';
    case 'gold':
      return '黄金宝箱';
    case 'rainbow':
      return '彩虹宝箱';
    case 'red':
    case 'boss_red':
      return 'Boss 红宝箱（掉落散落）';
    default:
      return '宝箱';
  }
}

function altarTypeCnLabel(t?: string): string {
  switch (t) {
    case 'ren':
      return '抹名祭坛 (Ren)';
    case 'ka':
      return '卡祭坛 (Ka)';
    case 'isfet':
      return '伊斯菲特祭坛 (Isfet)';
    case 'apep':
      return '阿佩普祭坛 (Apep)';
    case 'texts':
      return '典籍祭坛 (Texts)';
    case 'maat':
      return "玛阿特祭坛 (Ma'at)";
    case 'hapi':
      return '哈庇祭坛 (Hapi)';
    case 'khepri':
      return '凯布利祭坛 (Khepri)';
    case 'bastet':
      return '芭丝特祭坛 (Bastet)';
    default:
      return t ? `祭坛 (${t})` : '祭坛';
  }
}

function isCurseAltarType(t?: string): boolean {
  return t === 'ren' || t === 'ka' || t === 'isfet' || t === 'apep' || t === 'texts';
}

function formatCaDurationText(d?: CaDurationSpec | null): string {
  if (!d) return '';
  const unitMap: Record<CaDurationUnit, string> = {
    turn: '回合',
    minute: '分钟',
    battle: '场战斗',
    until_leave: '脱离金字塔后',
  };
  const unitLabel = unitMap[d.unit] ?? d.unit;
  const valStr = d.value === null ? '永久/未定' : `${d.value} ${unitLabel}`;
  return d.note ? `${valStr} (${d.note})` : valStr;
}

function deepCloneSimple<T>(val: T): T {
  if (val === null || val === undefined || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map((x) => deepCloneSimple(x)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    out[k] = deepCloneSimple(v);
  }
  return out as T;
}

export interface NormalizeCaRecordResult {
  normalized: Record<string, unknown>;
  mappedFields: Array<{ contractKey: string; workbenchKey: string }>;
  preservedUnknownFields: string[];
  rawKeys: string[];
}

/**
 * 将 CA 契约字段规范化映射到工作台记录结构：
 * - 仅转换实际存在于 raw 中的字段，确保局部 modify 不会误覆写未提及字段；
 * - 所有未知/扩展字段原样保留在返回值上，不发生静默丢弃。
 */
export function normalizeCaRecordToWorkbench(
  raw: Record<string, unknown>,
  collection: WorkbenchDatabaseCollectionKey,
  options?: {
    defaultEquipmentKind?: 'weapon' | 'armor' | 'accessory';
    defaultNodeKind?: 'chest';
  }
): NormalizeCaRecordResult {
  const out: Record<string, unknown> = {};
  const mappedFields: Array<{ contractKey: string; workbenchKey: string }> = [];
  const preservedUnknownFields: string[] = [];
  const rawKeys = Object.keys(raw);
  const specs = CA_FIELD_PAIRS_BY_COLLECTION[collection] ?? [];
  const contractKeySet = new Set(specs.map((s) => s.contractKey));
  const workbenchKnownSet = ENTITY_KNOWN_KEYS[collection] ?? new Set<string>();
  const handledRawKeys = new Set<string>();

  const recordMapping = (contractKey: string, workbenchKey: string) => {
    if (contractKey !== workbenchKey) {
      mappedFields.push({ contractKey, workbenchKey });
    }
  };

  if ('id' in raw) {
    out.id = raw.id;
    handledRawKeys.add('id');
  }

  if ('display_name' in raw) {
    out.name = typeof raw.display_name === 'string' ? raw.display_name : String(raw.display_name ?? '');
    handledRawKeys.add('display_name');
    recordMapping('display_name', 'name');
  } else if ('name' in raw) {
    out.name = raw.name;
    handledRawKeys.add('name');
  }

  if (collection === 'characters') {
    if ('weapon_type' in raw) {
      out.weapon_type = raw.weapon_type;
      if (typeof raw.weapon_type === 'string' && raw.weapon_type) {
        out.allowed_weapon_types = [raw.weapon_type];
      }
      handledRawKeys.add('weapon_type');
    }
    if ('artifact_id' in raw) {
      const av = raw.artifact_id === null ? null : typeof raw.artifact_id === 'string' ? raw.artifact_id : null;
      out.artifact_id = av;
      out.exclusive_artifact_id = av ?? '';
      handledRawKeys.add('artifact_id');
    }
    if ('stats' in raw && isPlainObject(raw.stats)) {
      const st = raw.stats;
      out.six_stats = {
        str: (st.strength as number | null | undefined) ?? null,
        con: (st.constitution as number | null | undefined) ?? null,
        int: (st.intelligence as number | null | undefined) ?? null,
        dex: (st.agility as number | null | undefined) ?? null,
        wis: (st.perception as number | null | undefined) ?? null,
        div:
          ((st.divinity !== undefined
            ? st.divinity
            : st.div !== undefined
            ? st.div
            : st.cha) as number | null | undefined) ?? null,
      };
      handledRawKeys.add('stats');
      recordMapping('stats', 'six_stats');
    }
    if ('bio' in raw && typeof raw.bio === 'string') {
      out.bio = raw.bio;
      out.background = raw.bio;
      handledRawKeys.add('bio');
    }
    if ('start_equipment' in raw && Array.isArray(raw.start_equipment)) {
      const seList = raw.start_equipment
        .filter((se): se is Record<string, unknown> => isPlainObject(se))
        .map((se) => ({
          slot: se.slot,
          item_id: se.item_id === null ? null : String(se.item_id ?? ''),
        }));
      out.start_equipment = seList;
      out.starting_equipment_ids = seList
        .map((se) => se.item_id)
        .filter((v): v is string => typeof v === 'string' && v.length > 0);
      handledRawKeys.add('start_equipment');
    }
  } else if (collection === 'classes') {
    if ('role' in raw) {
      out.role = raw.role;
      if (typeof raw.role === 'string') out.role_positioning = raw.role;
      handledRawKeys.add('role');
    }
    if ('weapon_types' in raw && Array.isArray(raw.weapon_types)) {
      const wt = raw.weapon_types.map((w) => String(w));
      out.weapon_types = wt;
      out.allowed_equipment_tags = [...wt];
      handledRawKeys.add('weapon_types');
    }
  } else if (collection === 'monsters') {
    if ('tier' in raw) {
      const tier = raw.tier === null ? null : typeof raw.tier === 'string' ? raw.tier : null;
      out.tier = tier;
      out.category = tier === 'boss' ? 'boss' : tier === 'elite' ? 'elite' : 'minion';
      out.is_boss = tier === 'boss';
      handledRawKeys.add('tier');
    }
    if ('drops' in raw && Array.isArray(raw.drops)) {
      out.drop_item_ids = raw.drops.map((d) => String(d));
      handledRawKeys.add('drops');
      recordMapping('drops', 'drop_item_ids');
    }
    if ('skills' in raw && Array.isArray(raw.skills)) {
      out.skill_ids = raw.skills.map((s) => String(s));
      handledRawKeys.add('skills');
      recordMapping('skills', 'skill_ids');
    }
    if ('ai' in raw && typeof raw.ai === 'string') {
      out.ai = raw.ai;
      out.behavior_rules = raw.ai;
      handledRawKeys.add('ai');
    }
  } else if (collection === 'equipments') {
    if (options?.defaultEquipmentKind && !('equipment_kind' in raw)) {
      out.equipment_kind = options.defaultEquipmentKind;
    }
    if ('quality' in raw && typeof raw.quality === 'string') {
      out.quality = raw.quality;
      if (!('rarity' in raw)) {
        out.rarity = qualityToCnLabel(raw.quality);
      }
      handledRawKeys.add('quality');
    }
    if ('weapon_type' in raw && typeof raw.weapon_type === 'string') {
      out.weapon_type = raw.weapon_type;
      out.allowed_weapon_tags = [raw.weapon_type];
      handledRawKeys.add('weapon_type');
    }
    if ('effects' in raw && Array.isArray(raw.effects)) {
      const effs = raw.effects.map((e) => String(e));
      out.effects = effs;
      out.special_effects = effs.map((ef) => ({
        effect_type: 'contract_effect',
        summary: ef,
        status: 'confirmed',
      }));
      handledRawKeys.add('effects');
    }
    if ('source' in raw && typeof raw.source === 'string') {
      out.source = raw.source;
      out.sources = [raw.source];
      handledRawKeys.add('source');
    }
  } else if (collection === 'skills') {
    if ('cost' in raw && isPlainObject(raw.cost)) {
      out.cost = deepCloneSimple(raw.cost);
      if ('pp' in raw.cost) out.pp_cost = raw.cost.pp;
      handledRawKeys.add('cost');
    }
    if ('target' in raw && typeof raw.target === 'string') {
      out.target = raw.target;
      out.target_type = raw.target;
      handledRawKeys.add('target');
    }
    if ('effects' in raw && Array.isArray(raw.effects)) {
      const effs = raw.effects.map((e) => String(e));
      out.effects = effs;
      if (effs.length > 0) out.damage_or_heal = effs.join('；');
      handledRawKeys.add('effects');
    }
  } else if (collection === 'buffs') {
    if ('category' in raw && typeof raw.category === 'string') {
      const cat = raw.category as CaBuffCategory;
      out.category = cat;
      out.polarity = cat === 'buff' || cat === 'trait' ? 'buff' : 'debuff';
      handledRawKeys.add('category');
    }
    if ('duration' in raw && isPlainObject(raw.duration)) {
      const dur: CaDurationSpec = {
        unit: String(raw.duration.unit ?? 'turn') as CaDurationUnit,
        value: raw.duration.value === null ? null : Number(raw.duration.value ?? 0),
        ...(typeof raw.duration.note === 'string' ? { note: raw.duration.note } : {}),
      };
      out.duration_spec = dur;
      out.duration = formatCaDurationText(dur);
      handledRawKeys.add('duration');
      recordMapping('duration', 'duration_spec');
    }
    if ('effects' in raw && Array.isArray(raw.effects)) {
      const effs = raw.effects.map((e) => String(e));
      out.effects = effs;
      out.effect_summary = effs.join('；');
      handledRawKeys.add('effects');
    }
    if ('trigger' in raw && typeof raw.trigger === 'string') {
      out.trigger = raw.trigger;
      out.trigger_condition = raw.trigger;
      handledRawKeys.add('trigger');
    }
  } else if (collection === 'items' || collection === 'materials') {
    if ('quality' in raw && typeof raw.quality === 'string') {
      out.quality = raw.quality;
      if (!('rarity' in raw)) {
        out.rarity = qualityToCnLabel(raw.quality);
      }
      handledRawKeys.add('quality');
    }
    if ('effects' in raw && Array.isArray(raw.effects)) {
      const effs = raw.effects.map((e) => String(e));
      out.effects = effs;
      out.effect_description = effs.join('；');
      handledRawKeys.add('effects');
    }
    if ('gold_value' in raw) {
      const gv = raw.gold_value === null ? null : Number(raw.gold_value);
      out.gold_value = gv;
      out.sell_price = gv;
      handledRawKeys.add('gold_value');
    }
    if ('source' in raw && typeof raw.source === 'string') {
      out.source = raw.source;
      out.sources = [raw.source];
      handledRawKeys.add('source');
    }
  } else if (collection === 'chests_and_nodes') {
    if (options?.defaultNodeKind && !('node_kind' in raw)) {
      out.node_kind = options.defaultNodeKind;
    }
    if ('tier' in raw && typeof raw.tier === 'string') {
      const rawTier = raw.tier as CaChestTier;
      out.chest_tier = rawTier === 'red' ? 'boss_red' : rawTier;
      out.is_boss_reward = rawTier === 'red';
      out.node_kind = 'chest';
      out.name = chestTierCnLabel(rawTier);
      out.model_id = 'chest';
      out.tint_color =
        rawTier === 'red'
          ? '#ef4444'
          : rawTier === 'rainbow'
          ? '#ec4899'
          : rawTier === 'gold'
          ? '#f59e0b'
          : rawTier === 'silver'
          ? '#cbd5e1'
          : '#d97706';
      handledRawKeys.add('tier');
      recordMapping('tier', 'chest_tier');
    }
    if ('contents' in raw && Array.isArray(raw.contents)) {
      out.loot_item_ids = raw.contents.map((x) => String(x));
      handledRawKeys.add('contents');
      recordMapping('contents', 'loot_item_ids');
    }
  } else if (collection === 'altars') {
    if ('type' in raw && typeof raw.type === 'string') {
      const atype = raw.type as AltarArchetype;
      const isCurse = isCurseAltarType(atype);
      out.altar_archetype = atype;
      out.altar_kind = isCurse ? 'curse' : 'blessing';
      out.model_id = isCurse ? 'altar_curse' : 'altar_blessing';
      out.tint_color = isCurse ? '#dc2626' : '#f59e0b';
      out.name = altarTypeCnLabel(atype);
      handledRawKeys.add('type');
      recordMapping('type', 'altar_archetype');
    }
    if ('effects_by_tier' in raw && Array.isArray(raw.effects_by_tier)) {
      const tiers: AltarTierConfig[] = raw.effects_by_tier
        .filter((t): t is Record<string, unknown> => isPlainObject(t))
        .map((t) => {
          const tierNum = Number(t.tier ?? 1) as 1 | 2 | 3 | 4;
          const effectsArr = Array.isArray(t.effects) ? t.effects.map((x) => String(x)) : [];
          const tierCfg: AltarTierConfig = {
            tier: tierNum,
            effects: effectsArr,
            effect_summary: effectsArr.join('；'),
            status: 'confirmed',
          };
          if (Array.isArray(t.cost)) {
            tierCfg.cost = t.cost.map((x) => String(x));
            tierCfg.cost_summary = tierCfg.cost.join('；');
          }
          return tierCfg;
        });
      out.tiers = tiers;
      handledRawKeys.add('effects_by_tier');
      recordMapping('effects_by_tier', 'tiers');
    }
    if ('rules' in raw && Array.isArray(raw.rules)) {
      const rules = raw.rules.map((r) => String(r));
      out.rules = rules;
      out.rule_notes = rules.join('\n');
      handledRawKeys.add('rules');
    }
  } else if (collection === 'quests') {
    if ('prerequisites' in raw && Array.isArray(raw.prerequisites)) {
      out.prerequisite_quest_ids = raw.prerequisites.map((p) => String(p));
      handledRawKeys.add('prerequisites');
      recordMapping('prerequisites', 'prerequisite_quest_ids');
    }
  } else if (collection === 'encounters') {
    if ('floor_id' in raw && typeof raw.floor_id === 'string') {
      out.floor_ids = raw.floor_id ? [raw.floor_id] : [];
      handledRawKeys.add('floor_id');
      recordMapping('floor_id', 'floor_ids');
    }
    if ('monster_ids' in raw && Array.isArray(raw.monster_ids)) {
      const mIds = raw.monster_ids.map((m) => String(m));
      out.enemy_slots = mIds.map((mid, sIdx) => ({
        slot_index: sIdx + 1,
        monster_id: mid,
        count: 1,
      }));
      out.name = `遭遇 (${mIds.join(', ') || String(raw.id ?? '')})`;
      handledRawKeys.add('monster_ids');
      recordMapping('monster_ids', 'enemy_slots');
    }
    if ('position' in raw && isPlainObject(raw.position)) {
      out.ca_position = {
        x: Number(raw.position.x ?? 0),
        z: Number(raw.position.z ?? 0),
      };
      handledRawKeys.add('position');
      recordMapping('position', 'ca_position');
    }
    if ('rewards' in raw && Array.isArray(raw.rewards)) {
      const cr = raw.rewards.map((r) => String(r));
      out.contract_rewards = cr;
      out.rewards = {
        reuse_monster_drops: true,
        notes: cr.join('；'),
      };
      handledRawKeys.add('rewards');
      recordMapping('rewards', 'contract_rewards');
    }
  } else if (collection === 'shops') {
    if ('npc_id' in raw && typeof raw.npc_id === 'string') {
      out.npc_id = raw.npc_id;
      out.name = `商店 (${raw.npc_id || String(raw.id ?? '')})`;
      handledRawKeys.add('npc_id');
    }
    if ('stock' in raw && Array.isArray(raw.stock)) {
      out.goods = raw.stock
        .filter((st): st is Record<string, unknown> => isPlainObject(st))
        .map((st) => ({
          item_id: String(st.item_id ?? ''),
          buy_price: Number(st.price ?? 0),
          stock_limit: Number(st.quantity ?? 0),
        }));
      handledRawKeys.add('stock');
      recordMapping('stock', 'goods');
    }
  }

  // Copy remaining fields (both shared contract/workbench keys AND unknown extension fields)
  for (const [k, v] of Object.entries(raw)) {
    if (handledRawKeys.has(k)) continue;
    out[k] = deepCloneSimple(v);
    if (!contractKeySet.has(k) && !workbenchKnownSet.has(k)) {
      preservedUnknownFields.push(k);
    }
  }

  return {
    normalized: out,
    mappedFields,
    preservedUnknownFields,
    rawKeys,
  };
}

export interface AcceptedFieldMatch {
  inputKey: string;
  workbenchKey: string;
  contractKey?: string;
  coupledKeys: string[];
  kind: 'contract_mapped' | 'workbench_key' | 'extension_field' | 'unknown';
}

export interface ResolveAcceptedFieldsResult {
  inputKeys: string[];
  resolvedWorkbenchFields: string[];
  /** 包含耦合辅助键的完整生效字段列表 */
  effectiveApplyKeys: string[];
  matches: AcceptedFieldMatch[];
  unknownFields: string[];
  warnings: string[];
}

export function resolveAcceptedFields(params: {
  acceptedFields: string[] | undefined;
  scope: string;
  collection?: WorkbenchDatabaseCollectionKey;
  candidateValue?: Record<string, unknown> | null;
  originalValue?: Record<string, unknown> | null;
  officialValue?: Record<string, unknown> | null;
}): ResolveAcceptedFieldsResult {
  const { acceptedFields, scope, collection, candidateValue, originalValue, officialValue } = params;
  if (!acceptedFields || acceptedFields.length === 0) {
    return {
      inputKeys: [],
      resolvedWorkbenchFields: [],
      effectiveApplyKeys: [],
      matches: [],
      unknownFields: [],
      warnings: [],
    };
  }

  const specs = scope === 'database' && collection ? CA_FIELD_PAIRS_BY_COLLECTION[collection] ?? [] : [];
  const wbKnown = scope === 'database' && collection ? ENTITY_KNOWN_KEYS[collection] ?? new Set<string>() : null;

  const resolvedSet = new Set<string>();
  const applySet = new Set<string>();
  const matches: AcceptedFieldMatch[] = [];
  const unknownFields: string[] = [];
  const warnings: string[] = [];

  for (const rawKey of acceptedFields) {
    const key = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!key) continue;

    if (scope === 'database' && collection) {
      const byContract = specs.find((s) => s.contractKey === key);
      if (byContract) {
        const coupled = byContract.coupledWorkbenchKeys ?? [];
        resolvedSet.add(byContract.workbenchKey);
        applySet.add(byContract.workbenchKey);
        coupled.forEach((ck) => applySet.add(ck));
        matches.push({
          inputKey: key,
          workbenchKey: byContract.workbenchKey,
          contractKey: byContract.contractKey,
          coupledKeys: coupled,
          kind: byContract.contractKey !== byContract.workbenchKey ? 'contract_mapped' : 'workbench_key',
        });
        continue;
      }

      const byWorkbench = specs.find(
        (s) => s.workbenchKey === key || s.aliasWorkbenchKeys?.includes(key)
      );
      if (byWorkbench) {
        const coupled = [
          ...(byWorkbench.coupledWorkbenchKeys ?? []),
          ...(key !== byWorkbench.workbenchKey ? [byWorkbench.workbenchKey] : []),
        ];
        resolvedSet.add(key);
        applySet.add(key);
        coupled.forEach((ck) => applySet.add(ck));
        matches.push({
          inputKey: key,
          workbenchKey: key,
          contractKey: byWorkbench.contractKey,
          coupledKeys: coupled,
          kind: 'workbench_key',
        });
        continue;
      }

      if (wbKnown?.has(key)) {
        resolvedSet.add(key);
        applySet.add(key);
        matches.push({
          inputKey: key,
          workbenchKey: key,
          coupledKeys: [],
          kind: 'workbench_key',
        });
        continue;
      }

      const existsOnData =
        (candidateValue && key in candidateValue) ||
        (originalValue && key in originalValue) ||
        (officialValue && key in officialValue);
      if (existsOnData) {
        resolvedSet.add(key);
        applySet.add(key);
        matches.push({
          inputKey: key,
          workbenchKey: key,
          coupledKeys: [],
          kind: 'extension_field',
        });
        continue;
      }

      unknownFields.push(key);
      warnings.push(
        `accepted_fields 包含未知字段「${key}」（在集合 ${collection} 的契约与工作台定义中均不存在，且候选项无此字段），已明确提示，未做静默忽略。`
      );
      matches.push({
        inputKey: key,
        workbenchKey: key,
        coupledKeys: [],
        kind: 'unknown',
      });
    } else {
      // Non-database scopes (meta, brush, floor): validate against present keys or known meta/brush keys
      const existsOnData =
        (candidateValue && key in candidateValue) ||
        (originalValue && key in originalValue) ||
        (officialValue && key in officialValue);
      if (existsOnData) {
        resolvedSet.add(key);
        applySet.add(key);
        matches.push({
          inputKey: key,
          workbenchKey: key,
          coupledKeys: [],
          kind: 'workbench_key',
        });
      } else {
        unknownFields.push(key);
        warnings.push(
          `accepted_fields 包含未知字段「${key}」（scope=${scope} 的候选项与当前对象中均不存在），已明确提示，未做静默忽略。`
        );
        matches.push({
          inputKey: key,
          workbenchKey: key,
          coupledKeys: [],
          kind: 'unknown',
        });
      }
    }
  }

  return {
    inputKeys: acceptedFields,
    resolvedWorkbenchFields: Array.from(resolvedSet),
    effectiveApplyKeys: Array.from(applySet),
    matches,
    unknownFields,
    warnings,
  };
}

export function computeCaBaseMatchDigest(val: unknown): string {
  return computeDeterministicHash(JSON.stringify(val));
}
