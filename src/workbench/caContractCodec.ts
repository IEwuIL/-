import {
  cellKey,
  computeDeterministicHash,
  CustomBrush,
  ObjectType,
  TowerFloor,
} from '../schema/magicTowerSchema';
import { DEFAULT_BRUSHES } from '../schema/defaultProject';
import {
  AltarArchetype,
  AltarRecord,
  AltarTierConfig,
  BuffRecord,
  CaBandType,
  CaBuffCategory,
  CaChestTier,
  CaContractEnvelopeMeta,
  CaDerivedStats,
  CaDurationSpec,
  CaDurationUnit,
  CaElementType,
  CaFloorEntityType,
  CaItemCategory,
  CaMaterialLine,
  CaMonsterTier,
  CaQualityType,
  CaRoleType,
  CaSlotType,
  CaStartEquipmentEntry,
  CaWeaponType,
  CharacterRecord,
  ClassRecord,
  CthulhuAbyssProject,
  EncounterRecord,
  EquipmentRecord,
  ItemRecord,
  MaterialRecord,
  MonsterRecord,
  QuestRecord,
  ResourceNodeRecord,
  ShopRecord,
  SkillRecord,
  UnknownFieldEntry,
  WorkbenchDatabases,
  WorkbenchValidationIssue,
  WorkbenchValidationReport,
} from './types';
import { isPlainObject } from './unknownFields';
import { WORKBENCH_SCHEMA_VERSION } from './schemaVersion';
import { validateWorkbenchProject } from './projectValidator';
import { CA_CONTRACT_ID_REGEX, DATABASE_COLLECTIONS } from './idRegistry';

export const CA_CONTRACT_SCHEMA_VERSION = '0.1.1';
export const CA_CONTRACT_PROJECT_ID = 'clthulhu-abyss';

export const CA_COLLECTION_KEYS = [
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

export type CaCollectionKey = (typeof CA_COLLECTION_KEYS)[number];

const CA_ELEMENTS: ReadonlySet<string> = new Set([
  'fire',
  'ice',
  'thunder',
  'wind',
  'earth',
  'light',
  'dark',
]);

const CA_ROLES: ReadonlySet<string> = new Set([
  'ad_melee',
  'ap_melee',
  'ad_ranged',
  'ap_ranged',
  'ad_tank',
  'ap_healer',
  'ad_control',
  'ap_control',
  'melee_dps',
  'ranged_dps',
  'magic_melee',
  'magic_ranged',
  'tank',
  'healer',
  'control',
]);

const CA_WEAPON_TYPES: ReadonlySet<string> = new Set([
  'melee_weapons',
  'ranged_weapons',
  'melee_implements',
  'ranged_implements',
  'blade',
  'bow',
  'holy_weapon',
  'holy_tome',
  'heavy',
]);

const CA_QUALITIES: ReadonlySet<string> = new Set([
  'common',
  'fine',
  'excellent',
  'epic',
  'legendary',
  'artifact',
]);

const CA_SLOTS: ReadonlySet<string> = new Set([
  'weapon',
  'head',
  'top',
  'bottom',
  'shoes',
  'ring',
  'amulet',
  'collar',
]);

const CA_ARMOR_SLOTS: ReadonlySet<string> = new Set(['head', 'top', 'bottom', 'shoes']);
const CA_ACCESSORY_SLOTS: ReadonlySet<string> = new Set(['ring', 'amulet', 'collar']);
const CA_BANDS: ReadonlySet<string | null> = new Set(['small', 'medium', 'large', 'extreme', null]);
const CA_MONSTER_TIERS: ReadonlySet<string | null> = new Set(['normal', 'elite', 'boss', null]);
const CA_BUFF_CATEGORIES: ReadonlySet<string> = new Set([
  'abnormal_buff',
  'abnormal_state',
  'buff',
  'trait',
  'artifact_state',
]);
const CA_DURATION_UNITS: ReadonlySet<string> = new Set(['turn', 'minute', 'battle', 'until_leave']);
const CA_ITEM_CATEGORIES: ReadonlySet<string> = new Set([
  'consumable',
  'material',
  'quest',
  'collectible',
  'book',
  'antiquity',
]);
const CA_MATERIAL_LINES: ReadonlySet<string> = new Set([
  'weapon',
  'weapon_special',
  'armor',
  'artifact',
]);
const CA_CHEST_TIERS: ReadonlySet<string> = new Set([
  'normal',
  'silver',
  'gold',
  'rainbow',
  'red',
]);
const CA_ALTAR_TYPES: ReadonlySet<string> = new Set([
  'ren',
  'ka',
  'isfet',
  'apep',
  'texts',
  'maat',
  'hapi',
  'khepri',
  'bastet',
]);
const CA_ENTITY_TYPES: ReadonlySet<string> = new Set([
  'start',
  'stairs',
  'door',
  'monster',
  'item',
  'chest',
  'spring',
  'altar',
  'event',
  'marker',
]);
const CA_LEARN_LEVELS: ReadonlySet<number> = new Set([1, 5, 10, 15, 20, 25, 30, 35]);

const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const SHA256_RE = /^sha256:[0-9a-f]{64}$/;

export interface CaContractIssue {
  level: 'error' | 'warning';
  code: string;
  path: string;
  message: string;
}

export interface CaContractValidationResult {
  valid: boolean;
  errorCount: number;
  warningCount: number;
  errors: CaContractIssue[];
  warnings: CaContractIssue[];
}

export interface CaContractDocument {
  meta: {
    schema_version: string;
    project_id: string;
    official_version?: string | null;
    source: string;
    source_snapshot_hash: string;
    exported_at: string;
    generator?: string;
  };
  collections: {
    characters: Array<Record<string, unknown>>;
    classes: Array<Record<string, unknown>>;
    monsters: Array<Record<string, unknown>>;
    weapons: Array<Record<string, unknown>>;
    armors: Array<Record<string, unknown>>;
    accessories: Array<Record<string, unknown>>;
    skills: Array<Record<string, unknown>>;
    buffs: Array<Record<string, unknown>>;
    items: Array<Record<string, unknown>>;
    materials: Array<Record<string, unknown>>;
    chests: Array<Record<string, unknown>>;
    altars: Array<Record<string, unknown>>;
    quests: Array<Record<string, unknown>>;
    encounters: Array<Record<string, unknown>>;
    shops: Array<Record<string, unknown>>;
    floors: Array<Record<string, unknown>>;
  };
}

export function isCaContractDocument(raw: unknown): boolean {
  if (!isPlainObject(raw)) return false;
  if (!isPlainObject(raw.meta) || !isPlainObject(raw.collections)) return false;
  if ('schema_version' in raw && 'databases' in raw) return false;
  const sv = raw.meta.schema_version;
  const pid = raw.meta.project_id;
  return (typeof sv === 'string' && /^0\.1\.\d+$/.test(sv)) || pid === CA_CONTRACT_PROJECT_ID;
}

function sha256Hex64(text: string): string {
  // Pure TS synchronous pseudo-SHA256-length deterministic 64-hex digest for synthetic exports
  const parts: string[] = [];
  for (let i = 0; i < 8; i++) {
    parts.push(computeDeterministicHash(`${i}:${text}`).replace(/[^0-9a-f]/g, '0').padStart(8, '0').slice(0, 8));
  }
  return parts.join('').slice(0, 64);
}

function sanitizeCaSlugId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || `${fallbackPrefix}_001`;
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

function inferMonsterModelId(name: string, tier: CaMonsterTier): string {
  if (tier === 'boss' || name.includes('秤') || name.includes('骑士')) return 'boss';
  if (name.includes('祭司') || name.includes('低语') || name.includes('刻碑')) return 'wizard';
  if (name.includes('蝙蝠') || name.includes('狮鹫')) return 'bat';
  if (name.includes('行尸') || name.includes('骷髅') || name.includes('圣骸')) return 'skeleton';
  if (name.includes('蠕虫') || name.includes('苔藓') || name.includes('史莱姆')) return 'slime';
  return 'wizard';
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

function parseCaDurationFromText(durationStr?: string): CaDurationSpec {
  const s = (durationStr ?? '').trim();
  if (!s) return { unit: 'turn', value: null };
  if (s.includes('脱离') || s.includes('until_leave')) return { unit: 'until_leave', value: null };
  const numMatch = s.match(/\d+/);
  const num = numMatch ? Number(numMatch[0]) : null;
  if (s.includes('分钟') || s.includes('minute')) return { unit: 'minute', value: num };
  if (s.includes('场') || s.includes('battle')) return { unit: 'battle', value: num };
  return { unit: 'turn', value: num };
}

function setOptPres(
  map: Record<string, Record<string, boolean>>,
  entityId: string,
  field: string,
  present: boolean
): void {
  if (!present) return;
  if (!map[entityId]) map[entityId] = {};
  map[entityId][field] = true;
}

function hasOptPres(
  meta: CaContractEnvelopeMeta | undefined,
  entityId: string,
  field: string
): boolean {
  return Boolean(meta?.optional_presence?.[entityId]?.[field]);
}

// ============================================================================
// Import: CA Contract JSON -> CthulhuAbyssProject
// ============================================================================

export function importCaContractToWorkbench(rawObj: Record<string, unknown>): {
  ok: boolean;
  project?: CthulhuAbyssProject;
  unknownFields: UnknownFieldEntry[];
  validation?: WorkbenchValidationReport;
  contractValidation: CaContractValidationResult;
  issues: WorkbenchValidationIssue[];
} {
  const contractValidation = validateCaContractDocument(rawObj);
  const rawMeta = isPlainObject(rawObj.meta) ? rawObj.meta : {};
  const rawCols = isPlainObject(rawObj.collections) ? rawObj.collections : {};

  if (!isPlainObject(rawObj.meta) || !isPlainObject(rawObj.collections)) {
    return {
      ok: false,
      unknownFields: [],
      contractValidation,
      issues: contractValidation.errors.map((e, i) => ({
        id: `ca_contract_err_${i}`,
        severity: 'error',
        category: 'required_fields',
        path: e.path,
        title: e.code,
        detail: e.message,
      })),
    };
  }

  const optPresence: Record<string, Record<string, boolean>> = {};
  const nowIso = new Date().toISOString();

  // 1. Classes
  const rawClasses = Array.isArray(rawCols.classes) ? rawCols.classes : [];
  const classes: ClassRecord[] = rawClasses
    .filter((c): c is Record<string, unknown> => isPlainObject(c))
    .map((c) => {
      const wtypes = Array.isArray(c.weapon_types)
        ? c.weapon_types.map((w) => String(w) as CaWeaponType)
        : [];
      const rec: ClassRecord = {
        id: String(c.id ?? ''),
        name: String(c.display_name ?? c.id ?? ''),
        role: c.role as CaRoleType,
        weapon_types: wtypes,
        allowed_equipment_tags: [...wtypes],
        role_positioning: typeof c.role === 'string' ? c.role : '',
        draft_status: 'confirmed',
      };
      if (typeof c.description === 'string') {
        rec.description = c.description;
      }
      return rec;
    });

  // 2. Characters
  const rawCharacters = Array.isArray(rawCols.characters) ? rawCols.characters : [];
  const characters: CharacterRecord[] = rawCharacters
    .filter((c): c is Record<string, unknown> => isPlainObject(c))
    .map((c) => {
      const id = String(c.id ?? '');
      const st = isPlainObject(c.stats) ? c.stats : {};
      const artifactVal =
        c.artifact_id === null ? null : typeof c.artifact_id === 'string' ? c.artifact_id : null;
      const rec: CharacterRecord = {
        id,
        name: String(c.display_name ?? id),
        class_id: typeof c.class_id === 'string' ? c.class_id : '',
        role: c.role as CaRoleType,
        weapon_type: c.weapon_type as CaWeaponType,
        allowed_weapon_types: typeof c.weapon_type === 'string' ? [c.weapon_type] : [],
        artifact_id: artifactVal,
        exclusive_artifact_id: artifactVal ?? '',
        six_stats: {
          str: (st.strength as number | null | undefined) ?? null,
          con: (st.constitution as number | null | undefined) ?? null,
          int: (st.intelligence as number | null | undefined) ?? null,
          dex: (st.agility as number | null | undefined) ?? null,
          wis: (st.perception as number | null | undefined) ?? null,
          div: (st.divinity as number | null | undefined) ?? null,
        },
        traits: Array.isArray(c.traits) ? c.traits.map((t) => String(t)) : [],
        draft_status: 'confirmed',
      };
      if (typeof c.name_en === 'string') rec.name_en = c.name_en;
      if (typeof c.bio === 'string') {
        rec.bio = c.bio;
        rec.background = c.bio;
      }
      if (isPlainObject(c.base_stats)) {
        setOptPres(optPresence, id, 'base_stats', true);
        rec.base_stats = { ...(c.base_stats as CaDerivedStats) };
      }
      if (Array.isArray(c.start_equipment)) {
        setOptPres(optPresence, id, 'start_equipment', true);
        rec.start_equipment = c.start_equipment
          .filter((se): se is Record<string, unknown> => isPlainObject(se))
          .map((se) => ({
            slot: se.slot as CaSlotType,
            item_id: se.item_id === null ? null : String(se.item_id ?? ''),
          }));
        rec.starting_equipment_ids = rec.start_equipment
          .map((se) => se.item_id)
          .filter((v): v is string => typeof v === 'string' && v.length > 0);
      }
      return rec;
    });

  // 3. Monsters
  const rawMonsters = Array.isArray(rawCols.monsters) ? rawCols.monsters : [];
  const monsters: MonsterRecord[] = rawMonsters
    .filter((m): m is Record<string, unknown> => isPlainObject(m))
    .map((m) => {
      const id = String(m.id ?? '');
      const name = String(m.display_name ?? id);
      const tier = (m.tier === null ? null : typeof m.tier === 'string' ? m.tier : null) as CaMonsterTier;
      const drops = Array.isArray(m.drops) ? m.drops.map((d) => String(d)) : [];
      const rec: MonsterRecord = {
        id,
        name,
        region: typeof m.region === 'number' ? m.region : Number(m.region ?? 1),
        difficulty_band: typeof m.difficulty_band === 'number' ? m.difficulty_band : null,
        tier,
        category: tier === 'boss' ? 'boss' : tier === 'elite' ? 'elite' : 'minion',
        is_boss: tier === 'boss',
        model_id: inferMonsterModelId(name, tier),
        tint_color: tier === 'boss' ? '#ef4444' : tier === 'elite' ? '#a855f7' : '#22c55e',
        hp_grade: typeof m.hp_grade === 'number' ? m.hp_grade : null,
        patk_grade: typeof m.patk_grade === 'number' ? m.patk_grade : null,
        pdef_grade: typeof m.pdef_grade === 'number' ? m.pdef_grade : null,
        mdef_grade: typeof m.mdef_grade === 'number' ? m.mdef_grade : null,
        speed: typeof m.speed === 'number' ? m.speed : null,
        accuracy: typeof m.accuracy === 'number' ? m.accuracy : null,
        evasion: typeof m.evasion === 'number' ? m.evasion : null,
        traits: Array.isArray(m.traits) ? m.traits.map((t) => String(t)) : [],
        drop_item_ids: drops,
        draft_status: 'confirmed',
      };
      if (isPlainObject(m.affinity)) {
        setOptPres(optPresence, id, 'affinity', true);
        rec.affinity = { ...(m.affinity as Record<string, number | null>) };
      }
      if (isPlainObject(m.resistance)) {
        setOptPres(optPresence, id, 'resistance', true);
        rec.resistance = { ...(m.resistance as Record<string, number | null>) };
      }
      if (Array.isArray(m.skills)) {
        setOptPres(optPresence, id, 'skills', true);
        rec.skill_ids = m.skills.map((s) => String(s));
      }
      if (typeof m.ai === 'string') {
        rec.ai = m.ai;
        rec.behavior_rules = m.ai;
      }
      if (Array.isArray(m.phases)) {
        setOptPres(optPresence, id, 'phases', true);
        rec.phases = m.phases.map((p) => String(p));
      }
      if (typeof m.notes === 'string') {
        rec.notes = m.notes;
      }
      return rec;
    });

  // 4. Weapons + Armors + Accessories -> equipments
  const convertEquipmentItem = (
    raw: Record<string, unknown>,
    kind: 'weapon' | 'armor' | 'accessory'
  ): EquipmentRecord => {
    const id = String(raw.id ?? '');
    const quality = raw.quality as CaQualityType;
    const rec: EquipmentRecord = {
      id,
      name: String(raw.display_name ?? id),
      equipment_kind: kind,
      quality,
      rarity: qualityToCnLabel(quality),
      slot: String(raw.slot ?? (kind === 'weapon' ? 'weapon' : kind === 'accessory' ? 'ring' : 'top')),
      effects: Array.isArray(raw.effects) ? raw.effects.map((e) => String(e)) : [],
      draft_status: 'confirmed',
    };
    if (typeof raw.weapon_type === 'string') {
      rec.weapon_type = raw.weapon_type;
      rec.allowed_weapon_tags = [raw.weapon_type];
    }
    if ('patk_band' in raw) rec.patk_band = (raw.patk_band ?? null) as CaBandType;
    if ('pdef_band' in raw) rec.pdef_band = (raw.pdef_band ?? null) as CaBandType;
    if ('matk_band' in raw) rec.matk_band = (raw.matk_band ?? null) as CaBandType;
    if ('mdef_band' in raw) rec.mdef_band = (raw.mdef_band ?? null) as CaBandType;
    if ('hp' in raw) rec.hp = (raw.hp ?? null) as number | null;
    if ('pp' in raw) rec.pp = (raw.pp ?? null) as number | null;
    if ('accuracy' in raw) rec.accuracy = (raw.accuracy ?? null) as number | null;
    if ('evasion' in raw) rec.evasion = (raw.evasion ?? null) as number | null;
    if ('speed' in raw) rec.speed = (raw.speed ?? null) as number | null;
    if (isPlainObject(raw.affinity)) {
      setOptPres(optPresence, id, 'affinity', true);
      rec.affinity = { ...(raw.affinity as Record<string, number | null>) };
    }
    if (isPlainObject(raw.resistance)) {
      setOptPres(optPresence, id, 'resistance', true);
      rec.resistance = { ...(raw.resistance as Record<string, number | null>) };
    }
    if (typeof raw.source === 'string') {
      rec.source = raw.source;
      rec.sources = [raw.source];
    }
    if (Array.isArray(raw.upgrade_path)) {
      setOptPres(optPresence, id, 'upgrade_path', true);
      rec.upgrade_path = raw.upgrade_path.map((u) => String(u));
    }
    if (rec.effects && rec.effects.length > 0) {
      rec.special_effects = rec.effects.map((ef) => ({
        effect_type: 'contract_effect',
        summary: ef,
        status: 'confirmed',
      }));
    }
    return rec;
  };

  const equipments: EquipmentRecord[] = [
    ...(Array.isArray(rawCols.weapons) ? rawCols.weapons : [])
      .filter((w): w is Record<string, unknown> => isPlainObject(w))
      .map((w) => convertEquipmentItem(w, 'weapon')),
    ...(Array.isArray(rawCols.armors) ? rawCols.armors : [])
      .filter((a): a is Record<string, unknown> => isPlainObject(a))
      .map((a) => convertEquipmentItem(a, 'armor')),
    ...(Array.isArray(rawCols.accessories) ? rawCols.accessories : [])
      .filter((a): a is Record<string, unknown> => isPlainObject(a))
      .map((a) => convertEquipmentItem(a, 'accessory')),
  ];

  // 5. Skills
  const skills: SkillRecord[] = (Array.isArray(rawCols.skills) ? rawCols.skills : [])
    .filter((s): s is Record<string, unknown> => isPlainObject(s))
    .map((s) => {
      const id = String(s.id ?? '');
      const rec: SkillRecord = {
        id,
        name: String(s.display_name ?? id),
        owner_character_id: String(s.owner_character_id ?? ''),
        learn_level: Number(s.learn_level ?? 1),
        max_level: Number(s.max_level ?? 1),
        scarab_compatible: Boolean(s.scarab_compatible),
        effects: Array.isArray(s.effects) ? s.effects.map((e) => String(e)) : [],
        draft_status: 'confirmed',
      };
      if (typeof s.element === 'string') rec.element = s.element as CaElementType;
      if (isPlainObject(s.cost)) {
        setOptPres(optPresence, id, 'cost', true);
        rec.cost = { ...(s.cost as Record<string, number | null>) };
        if (typeof rec.cost.pp === 'number' || rec.cost.pp === null) {
          rec.pp_cost = rec.cost.pp;
        }
      }
      if (typeof s.target === 'string') {
        rec.target = s.target;
        rec.target_type = s.target;
      }
      if (typeof s.aoe === 'boolean') rec.aoe = s.aoe;
      if (typeof s.description === 'string') rec.description = s.description;
      if (rec.effects && rec.effects.length > 0) {
        rec.damage_or_heal = rec.effects.join('；');
      }
      return rec;
    });

  // 6. Buffs
  const buffs: BuffRecord[] = (Array.isArray(rawCols.buffs) ? rawCols.buffs : [])
    .filter((b): b is Record<string, unknown> => isPlainObject(b))
    .map((b) => {
      const id = String(b.id ?? '');
      const cat = String(b.category ?? 'buff') as CaBuffCategory;
      const dur = isPlainObject(b.duration)
        ? ({
            unit: String(b.duration.unit ?? 'turn') as CaDurationUnit,
            value: b.duration.value === null ? null : Number(b.duration.value ?? 0),
            ...(typeof b.duration.note === 'string' ? { note: b.duration.note } : {}),
          } satisfies CaDurationSpec)
        : { unit: 'turn' as CaDurationUnit, value: null };
      const effects = Array.isArray(b.effects) ? b.effects.map((e) => String(e)) : [];
      const rec: BuffRecord = {
        id,
        name: String(b.display_name ?? id),
        category: cat,
        polarity: cat === 'buff' || cat === 'trait' ? 'buff' : 'debuff',
        stacks: b.stacks === null ? null : Number(b.stacks ?? 0),
        duration_spec: dur,
        duration: formatCaDurationText(dur),
        dispellable: Boolean(b.dispellable),
        effects,
        effect_summary: effects.join('；'),
        draft_status: 'confirmed',
      };
      if (typeof b.trigger === 'string') {
        rec.trigger = b.trigger;
        rec.trigger_condition = b.trigger;
      }
      if (typeof b.notes === 'string') rec.notes = b.notes;
      return rec;
    });

  // 7. Items
  const items: ItemRecord[] = (Array.isArray(rawCols.items) ? rawCols.items : [])
    .filter((it): it is Record<string, unknown> => isPlainObject(it))
    .map((it) => {
      const id = String(it.id ?? '');
      const quality = it.quality as CaQualityType;
      const effects = Array.isArray(it.effects) ? it.effects.map((e) => String(e)) : [];
      const rec: ItemRecord = {
        id,
        name: String(it.display_name ?? id),
        category: String(it.category ?? 'consumable') as CaItemCategory,
        quality,
        rarity: qualityToCnLabel(quality),
        stack_limit: Number(it.stack_limit ?? 1),
        effects,
        effect_description: effects.join('；'),
        draft_status: 'confirmed',
      };
      if ('gold_value' in it) {
        setOptPres(optPresence, id, 'gold_value', true);
        rec.gold_value = it.gold_value === null ? null : Number(it.gold_value);
        rec.sell_price = rec.gold_value;
      }
      if (typeof it.source === 'string') {
        rec.source = it.source;
        rec.sources = [it.source];
      }
      if (typeof it.usable_in_battle === 'boolean') rec.usable_in_battle = it.usable_in_battle;
      if (typeof it.once_per_run === 'boolean') rec.once_per_run = it.once_per_run;
      if (typeof it.description === 'string') rec.description = it.description;
      return rec;
    });

  // 8. Materials
  const materials: MaterialRecord[] = (Array.isArray(rawCols.materials) ? rawCols.materials : [])
    .filter((m): m is Record<string, unknown> => isPlainObject(m))
    .map((m) => {
      const id = String(m.id ?? '');
      const quality = m.quality as CaQualityType;
      const effects = Array.isArray(m.effects) ? m.effects.map((e) => String(e)) : [];
      const rec: MaterialRecord = {
        id,
        name: String(m.display_name ?? id),
        category: 'material',
        quality,
        rarity: qualityToCnLabel(quality),
        stack_limit: Number(m.stack_limit ?? 1),
        material_line: m.material_line as CaMaterialLine,
        effects,
        effect_description: effects.join('；'),
        draft_status: 'confirmed',
      };
      if ('gold_value' in m) {
        setOptPres(optPresence, id, 'gold_value', true);
        rec.gold_value = m.gold_value === null ? null : Number(m.gold_value);
        rec.sell_price = rec.gold_value;
      }
      if (typeof m.source === 'string') {
        rec.source = m.source;
        rec.sources = [m.source];
      }
      if (typeof m.description === 'string') rec.description = m.description;
      return rec;
    });

  // 9. Chests -> chests_and_nodes
  const chests_and_nodes: ResourceNodeRecord[] = (Array.isArray(rawCols.chests) ? rawCols.chests : [])
    .filter((c): c is Record<string, unknown> => isPlainObject(c))
    .map((c) => {
      const id = String(c.id ?? '');
      const rawTier = String(c.tier ?? 'normal') as CaChestTier;
      const wbTier: ResourceNodeRecord['chest_tier'] = rawTier === 'red' ? 'boss_red' : rawTier;
      const rec: ResourceNodeRecord = {
        id,
        name: chestTierCnLabel(rawTier),
        node_kind: 'chest',
        chest_tier: wbTier,
        fixed: Boolean(c.fixed),
        is_boss_reward: rawTier === 'red',
        model_id: 'chest',
        tint_color:
          rawTier === 'red'
            ? '#ef4444'
            : rawTier === 'rainbow'
            ? '#ec4899'
            : rawTier === 'gold'
            ? '#f59e0b'
            : rawTier === 'silver'
            ? '#cbd5e1'
            : '#d97706',
        loot_item_ids: Array.isArray(c.contents) ? c.contents.map((x) => String(x)) : [],
        draft_status: 'confirmed',
      };
      if (typeof c.notes === 'string') rec.notes = c.notes;
      return rec;
    });

  // 10. Altars
  const altars: AltarRecord[] = (Array.isArray(rawCols.altars) ? rawCols.altars : [])
    .filter((a): a is Record<string, unknown> => isPlainObject(a))
    .map((a) => {
      const id = String(a.id ?? '');
      const atype = String(a.type ?? 'ren') as AltarArchetype;
      const isCurse = isCurseAltarType(atype);
      const rawTiers = Array.isArray(a.effects_by_tier) ? a.effects_by_tier : [];
      const tiers: AltarTierConfig[] = rawTiers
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
      const rules = Array.isArray(a.rules) ? a.rules.map((r) => String(r)) : [];
      const rec: AltarRecord = {
        id,
        name: altarTypeCnLabel(atype),
        altar_archetype: atype,
        altar_kind: isCurse ? 'curse' : 'blessing',
        model_id: isCurse ? 'altar_curse' : 'altar_blessing',
        tint_color: isCurse ? '#dc2626' : '#f59e0b',
        region: a.region === null ? null : typeof a.region === 'number' ? a.region : Number(a.region),
        tiers,
        rules,
        rule_notes: rules.join('\n'),
        draft_status: 'confirmed',
      };
      return rec;
    });

  // 11. Quests
  const quests: QuestRecord[] = (Array.isArray(rawCols.quests) ? rawCols.quests : [])
    .filter((q): q is Record<string, unknown> => isPlainObject(q))
    .map((q) => {
      const id = String(q.id ?? '');
      const rec: QuestRecord = {
        id,
        name: String(q.display_name ?? id),
        quest_kind: 'quest',
        giver_npc_id: String(q.giver_npc_id ?? ''),
        objectives: Array.isArray(q.objectives) ? q.objectives.map((o) => String(o)) : [],
        draft_status: 'confirmed',
      };
      if (Array.isArray(q.prerequisites)) {
        setOptPres(optPresence, id, 'prerequisites', true);
        rec.prerequisite_quest_ids = q.prerequisites.map((p) => String(p));
      }
      if (Array.isArray(q.rewards)) {
        setOptPres(optPresence, id, 'rewards', true);
        rec.rewards = q.rewards.map((r) => String(r));
      }
      if (typeof q.region === 'number') rec.region = q.region;
      if (Array.isArray(q.failure_conditions)) {
        setOptPres(optPresence, id, 'failure_conditions', true);
        rec.failure_conditions = q.failure_conditions.map((f) => String(f));
      }
      return rec;
    });

  // 12. Floors -> map.floors (with placeholder if empty)
  const rawFloors = Array.isArray(rawCols.floors) ? rawCols.floors : [];
  const floorHeightMap = new Map<string, number>();
  let hasContractFloors = rawFloors.length > 0;
  let floors: TowerFloor[] = [];

  if (hasContractFloors) {
    floors = rawFloors
      .filter((fl): fl is Record<string, unknown> => isPlainObject(fl))
      .map((fl, fIdx) => {
        const fid = String(fl.id ?? `floor_${fIdx + 1}`);
        const width = Math.max(5, Math.min(50, Number(fl.width ?? 10)));
        const height = Math.max(5, Math.min(50, Number(fl.height ?? 10)));
        const tileSizeM = Number(fl.tile_size_m ?? 2.0) || 2.0;
        const floorNo = Number(fl.floor_no ?? fIdx + 1);
        const regionId = Number(fl.region_id ?? 1);
        floorHeightMap.set(fid, height);

        const rawCells = Array.isArray(fl.cells) ? fl.cells.map((s) => String(s)) : [];
        const cells: string[][] = Array.from({ length: height }, (_, row) => {
          const z = height - 1 - row;
          const rowStr = rawCells[z] ?? '.'.repeat(width);
          return Array.from({ length: width }, (_, x) => (rowStr[x] === '#' ? 'wall_stone' : 'floor_slate'));
        });

        const cell_overrides: TowerFloor['cell_overrides'] = {};
        const entities = Array.isArray(fl.entities) ? fl.entities : [];
        entities.forEach((entRaw) => {
          if (!isPlainObject(entRaw)) return;
          const pos = isPlainObject(entRaw.position) ? entRaw.position : { x: 0, z: 0 };
          const x = Number(pos.x ?? 0);
          const z = Number(pos.z ?? 0);
          const row = height - 1 - z;
          const col = x;
          if (row < 0 || row >= height || col < 0 || col >= width) return;

          const etype = String(entRaw.type ?? 'marker') as CaFloorEntityType;
          const ck = cellKey(row, col);
          if (etype === 'stairs') {
            cells[row][col] = entRaw.target_floor_id ? 'stairs_up' : 'stairs_down';
          } else if (etype === 'door') {
            cells[row][col] = 'door_gold';
          } else if (etype === 'monster') {
            cells[row][col] = 'slime_green';
          } else if (etype === 'item') {
            cells[row][col] = 'potion_red';
          } else if (etype === 'chest') {
            cells[row][col] = 'chest';
          } else if (etype === 'spring') {
            cells[row][col] = 'spring_isis';
          } else if (etype === 'altar') {
            cells[row][col] = 'altar_blessing';
          }

          const refId =
            (typeof entRaw.monster_id === 'string' && entRaw.monster_id) ||
            (typeof entRaw.chest_id === 'string' && entRaw.chest_id) ||
            (typeof entRaw.altar_id === 'string' && entRaw.altar_id) ||
            (typeof entRaw.item_id === 'string' && entRaw.item_id) ||
            undefined;

          cell_overrides[ck] = {
            ...(refId ? { ref_id: refId } : {}),
            ...(typeof entRaw.target_floor_id === 'string'
              ? { target_floor_id: entRaw.target_floor_id }
              : {}),
            ...(typeof entRaw.locked === 'boolean' ? { locked: entRaw.locked } : {}),
            ca_entity_id: String(entRaw.id ?? ''),
            ca_entity_type: etype,
            ...(typeof entRaw.note === 'string' ? { ca_note: entRaw.note, note: entRaw.note } : {}),
            ...('monster_id' in entRaw && entRaw.monster_id === null ? { _ca_null_monster_id: true } : {}),
            ...('chest_id' in entRaw && entRaw.chest_id === null ? { _ca_null_chest_id: true } : {}),
            ...('altar_id' in entRaw && entRaw.altar_id === null ? { _ca_null_altar_id: true } : {}),
            ...('item_id' in entRaw && entRaw.item_id === null ? { _ca_null_item_id: true } : {}),
            ...('target_floor_id' in entRaw && entRaw.target_floor_id === null
              ? { _ca_null_target_floor_id: true }
              : {}),
          };
        });

        return {
          floor_id: fid,
          floor_name: `第 ${floorNo} 层（区域 ${regionId}）`,
          floor_level: floorNo,
          ca_region_id: regionId,
          grid: { rows: height, cols: width, tile_size_m: tileSizeM },
          cells,
          cell_overrides,
        };
      });
  } else {
    hasContractFloors = false;
    const rows = 20;
    const cols = 20;
    const cells = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) =>
        r === 0 || c === 0 || r === rows - 1 || c === cols - 1 ? 'wall_stone' : 'floor_slate'
      )
    );
    floors = [
      {
        floor_id: 'floor_01',
        floor_name: '第 1 层 · 契约空白占位（待规划地图）',
        floor_level: 1,
        grid: { rows, cols, tile_size_m: 2.0 },
        cells,
        cell_overrides: {},
        _contract_placeholder: true,
      },
    ];
  }

  // 13. Encounters
  const encounters: EncounterRecord[] = (Array.isArray(rawCols.encounters) ? rawCols.encounters : [])
    .filter((en): en is Record<string, unknown> => isPlainObject(en))
    .map((en) => {
      const id = String(en.id ?? '');
      const floorId = String(en.floor_id ?? '');
      const mIds = Array.isArray(en.monster_ids) ? en.monster_ids.map((m) => String(m)) : [];
      const flHeight = floorHeightMap.get(floorId) ?? 10;
      const pos = isPlainObject(en.position)
        ? { x: Number(en.position.x ?? 0), z: Number(en.position.z ?? 0) }
        : null;
      const rec: EncounterRecord = {
        id,
        name: `遭遇 (${mIds.join(', ') || id})`,
        encounter_kind: 'normal',
        forced: Boolean(en.forced),
        floor_ids: floorId ? [floorId] : [],
        map_location: {
          floor_id: floorId,
          cell_coord: pos ? { row: flHeight - 1 - pos.z, col: pos.x } : null,
          trigger_type: en.forced ? 'boss_room' : 'step_on',
        },
        enemy_slots: mIds.map((mid, sIdx) => ({
          slot_index: sIdx + 1,
          monster_id: mid,
          count: 1,
        })),
        draft_status: 'confirmed',
      };
      if (pos) {
        setOptPres(optPresence, id, 'position', true);
        rec.ca_position = pos;
      }
      if (Array.isArray(en.rewards)) {
        setOptPres(optPresence, id, 'rewards', true);
        rec.contract_rewards = en.rewards.map((r) => String(r));
        rec.rewards = {
          reuse_monster_drops: true,
          notes: rec.contract_rewards.join('；'),
        };
      }
      return rec;
    });

  // 14. Shops
  const shops: ShopRecord[] = (Array.isArray(rawCols.shops) ? rawCols.shops : [])
    .filter((sh): sh is Record<string, unknown> => isPlainObject(sh))
    .map((sh) => {
      const id = String(sh.id ?? '');
      const npcId = String(sh.npc_id ?? '');
      const rawStock = Array.isArray(sh.stock) ? sh.stock : [];
      return {
        id,
        name: `商店 (${npcId || id})`,
        shop_kind: 'merchant',
        npc_id: npcId,
        currency_kind: 'gold',
        goods: rawStock
          .filter((st): st is Record<string, unknown> => isPlainObject(st))
          .map((st) => ({
            item_id: String(st.item_id ?? ''),
            buy_price: Number(st.price ?? 0),
            stock_limit: Number(st.quantity ?? 0),
          })),
        draft_status: 'confirmed',
      };
    });

  const databases: WorkbenchDatabases = {
    characters,
    classes,
    monsters,
    equipments,
    skills,
    buffs,
    items,
    materials,
    chests_and_nodes,
    altars,
    quests,
    encounters,
    shops,
  };

  const caMeta: CaContractEnvelopeMeta = {
    schema_version: String(rawMeta.schema_version ?? CA_CONTRACT_SCHEMA_VERSION),
    project_id: String(rawMeta.project_id ?? CA_CONTRACT_PROJECT_ID),
    official_version:
      rawMeta.official_version === null
        ? null
        : typeof rawMeta.official_version === 'string'
        ? rawMeta.official_version
        : null,
    source: String(rawMeta.source ?? ''),
    source_snapshot_hash: String(rawMeta.source_snapshot_hash ?? ''),
    exported_at: String(rawMeta.exported_at ?? nowIso),
    ...(typeof rawMeta.generator === 'string' ? { generator: rawMeta.generator } : {}),
    has_contract_floors: hasContractFloors,
    optional_presence: optPresence,
  };

  const projectCandidate: CthulhuAbyssProject = {
    schema_version: WORKBENCH_SCHEMA_VERSION,
    meta: {
      project_id: caMeta.project_id,
      name: `CA 数据契约 v${caMeta.schema_version}`,
      game_title: '克苏鲁深渊',
      version: caMeta.official_version ?? caMeta.schema_version,
      description: caMeta.source,
      created_at: caMeta.exported_at,
      updated_at: caMeta.exported_at,
    },
    map: {
      map_version: '1.0.0',
      active_floor_id: floors[0]?.floor_id ?? 'floor_01',
      brushes: DEFAULT_BRUSHES.map((b) => ({ ...b })),
      floors,
    },
    databases,
    ca_contract: caMeta,
  };

  // Capture canonical digest of reconstructed CA contract collections for unmodified roundtrip detection
  const roundtripPreview = exportWorkbenchToCaContract(projectCandidate);
  projectCandidate.ca_contract = {
    ...caMeta,
    imported_design_digest: computeDeterministicHash(JSON.stringify(roundtripPreview.doc.collections)),
  };

  const validation = validateWorkbenchProject(projectCandidate, { includeMapTopology: false });

  const combinedIssues: WorkbenchValidationIssue[] = [
    ...contractValidation.errors.map((e, i) => ({
      id: `ca_err_${i}_${e.code}`,
      severity: 'error' as const,
      category: 'data_types' as const,
      path: e.path,
      title: `[CA契约] ${e.code}`,
      detail: e.message,
    })),
    ...validation.issues,
  ];

  return {
    ok: contractValidation.valid && validation.valid,
    project: projectCandidate,
    unknownFields: [],
    validation,
    contractValidation,
    issues: combinedIssues,
  };
}

// ============================================================================
// Export: CthulhuAbyssProject -> CA Contract JSON v0.1.1
// ============================================================================

export function exportWorkbenchToCaContract(project: CthulhuAbyssProject): {
  doc: CaContractDocument;
  jsonText: string;
  fingerprint: string;
  validation: CaContractValidationResult;
} {
  const caMeta = project.ca_contract;
  const db = project.databases ?? ({} as WorkbenchDatabases);
  const floorsList = Array.isArray(project.map?.floors) ? project.map.floors : [];
  const brushesById = new Map<string, CustomBrush>(
    (Array.isArray(project.map?.brushes) ? project.map.brushes : []).map((b) => [b.id, b])
  );
  const floorHeightMap = new Map<string, number>();
  const exportedFloorIdMap = new Map<string, string>();

  // 1. Export real (non-placeholder) floors first so encounters/stairs can resolve sanitized IDs
  const realFloors = floorsList.filter((fl) => !fl?._contract_placeholder);
  realFloors.forEach((fl, idx) => {
    const cid = CA_CONTRACT_ID_REGEX.test(fl.floor_id)
      ? fl.floor_id
      : sanitizeCaSlugId(fl.floor_id, `floor_${idx + 1}`);
    exportedFloorIdMap.set(fl.floor_id, cid);
    floorHeightMap.set(fl.floor_id, fl.grid?.rows ?? 10);
    floorHeightMap.set(cid, fl.grid?.rows ?? 10);
  });

  // Known ID sets for floor entity resolution
  const monsterIdsSet = new Set((db.monsters ?? []).map((m) => m.id));
  const chestIdsSet = new Set(
    (db.chests_and_nodes ?? []).filter((n) => (n.node_kind ?? 'chest') === 'chest').map((n) => n.id)
  );
  const altarIdsSet = new Set((db.altars ?? []).map((a) => a.id));
  const itemLikeIdsSet = new Set([
    ...(db.items ?? []).map((i) => i.id),
    ...(db.materials ?? []).map((m) => m.id),
    ...(db.equipments ?? []).map((e) => e.id),
  ]);

  // Characters
  const characters = (db.characters ?? []).map((ch) => {
    const out: Record<string, unknown> = {
      id: ch.id,
      display_name: ch.name?.trim() || ch.id,
      ...(ch.name_en?.trim() ? { name_en: ch.name_en.trim() } : {}),
      class_id: ch.class_id || 'warrior',
      role: ch.role || 'ad_melee',
      weapon_type: ch.weapon_type || ch.allowed_weapon_types?.[0] || 'melee_weapons',
      artifact_id:
        ch.artifact_id !== undefined
          ? ch.artifact_id || null
          : ch.exclusive_artifact_id?.trim()
          ? ch.exclusive_artifact_id.trim()
          : null,
      stats: {
        strength: ch.six_stats?.str ?? null,
        constitution: ch.six_stats?.con ?? null,
        intelligence: ch.six_stats?.int ?? null,
        agility: ch.six_stats?.dex ?? null,
        perception: ch.six_stats?.wis ?? null,
        divinity: ch.six_stats?.div ?? ch.six_stats?.cha ?? null,
      },
      traits: Array.isArray(ch.traits) ? [...ch.traits] : [],
    };
    const bioVal = ch.bio?.trim() || ch.background?.trim() || '';
    if (bioVal) out.bio = bioVal;
    if (ch.base_stats && (hasOptPres(caMeta, ch.id, 'base_stats') || Object.keys(ch.base_stats).length > 0)) {
      out.base_stats = { ...ch.base_stats };
    }
    if (
      Array.isArray(ch.start_equipment) &&
      (hasOptPres(caMeta, ch.id, 'start_equipment') || ch.start_equipment.length > 0)
    ) {
      out.start_equipment = ch.start_equipment.map((se) => ({
        slot: se.slot,
        item_id: se.item_id || null,
      }));
    }
    return out;
  });

  // Classes
  const classes = (db.classes ?? []).map((cls) => {
    const wt =
      Array.isArray(cls.weapon_types) && cls.weapon_types.length > 0
        ? cls.weapon_types
        : Array.isArray(cls.allowed_equipment_tags) && cls.allowed_equipment_tags.length > 0
        ? (cls.allowed_equipment_tags.filter((t) => CA_WEAPON_TYPES.has(t)) as CaWeaponType[])
        : (['melee_weapons'] as CaWeaponType[]);
    const out: Record<string, unknown> = {
      id: cls.id,
      display_name: cls.name?.trim() || cls.id,
      role: cls.role && CA_ROLES.has(cls.role) ? cls.role : 'ad_melee',
      weapon_types: wt.length > 0 ? wt : ['melee_weapons'],
    };
    if (cls.description?.trim()) out.description = cls.description.trim();
    return out;
  });

  // Monsters
  const monsters = (db.monsters ?? []).map((mon) => {
    const out: Record<string, unknown> = {
      id: mon.id,
      display_name: mon.name?.trim() || mon.id,
      region:
        typeof mon.region === 'number' && Number.isInteger(mon.region)
          ? Math.max(1, Math.min(5, mon.region))
          : Math.max(1, Math.min(5, Number(mon.region) || 1)),
      difficulty_band:
        typeof mon.difficulty_band === 'number' && Number.isFinite(mon.difficulty_band)
          ? Math.max(1, Math.min(100, Math.round(mon.difficulty_band)))
          : 1,
      hp_grade: typeof mon.hp_grade === 'number' ? Math.max(1, Math.min(10, Math.round(mon.hp_grade))) : 1,
      patk_grade:
        typeof mon.patk_grade === 'number' ? Math.max(1, Math.min(10, Math.round(mon.patk_grade))) : 1,
      pdef_grade:
        typeof mon.pdef_grade === 'number' ? Math.max(1, Math.min(10, Math.round(mon.pdef_grade))) : 1,
      mdef_grade:
        typeof mon.mdef_grade === 'number' ? Math.max(1, Math.min(10, Math.round(mon.mdef_grade))) : 1,
      speed: typeof mon.speed === 'number' ? Math.max(0, Math.round(mon.speed)) : 100,
      accuracy: typeof mon.accuracy === 'number' ? Math.max(0, mon.accuracy) : 100,
      evasion: typeof mon.evasion === 'number' ? Math.max(0, Math.min(50, mon.evasion)) : 0,
      tier:
        mon.tier !== undefined
          ? mon.tier
          : mon.is_boss || mon.category === 'boss'
          ? 'boss'
          : mon.category === 'elite'
          ? 'elite'
          : null,
    };

    if (mon.affinity && (hasOptPres(caMeta, mon.id, 'affinity') || Object.keys(mon.affinity).length > 0)) {
      out.affinity = { ...mon.affinity };
    }
    if (mon.resistance && (hasOptPres(caMeta, mon.id, 'resistance') || Object.keys(mon.resistance).length > 0)) {
      out.resistance = { ...mon.resistance };
    }
    out.traits = Array.isArray(mon.traits) ? [...mon.traits] : [];
    out.drops = Array.isArray(mon.drop_item_ids) ? [...mon.drop_item_ids] : [];
    if (Array.isArray(mon.skill_ids) && (mon.skill_ids.length > 0 || hasOptPres(caMeta, mon.id, 'skills'))) {
      out.skills = [...mon.skill_ids];
    }
    const aiText = mon.ai?.trim() || mon.behavior_rules?.trim() || '';
    if (aiText) out.ai = aiText;
    if (Array.isArray(mon.phases) && (mon.phases.length > 0 || hasOptPres(caMeta, mon.id, 'phases'))) {
      out.phases = [...mon.phases];
    }
    if (mon.notes?.trim()) out.notes = mon.notes.trim();
    return out;
  });

  // Weapons / Armors / Accessories
  const weapons: Array<Record<string, unknown>> = [];
  const armors: Array<Record<string, unknown>> = [];
  const accessories: Array<Record<string, unknown>> = [];

  for (const eq of db.equipments ?? []) {
    const slot = eq.slot || (eq.equipment_kind === 'armor' ? 'top' : eq.equipment_kind === 'accessory' ? 'ring' : 'weapon');
    const quality: CaQualityType =
      eq.quality && CA_QUALITIES.has(eq.quality) ? eq.quality : 'common';
    const effects = Array.isArray(eq.effects)
      ? [...eq.effects]
      : Array.isArray(eq.special_effects)
      ? eq.special_effects.map((s) => s.summary).filter(Boolean)
      : [];

    const isAccessory = eq.equipment_kind === 'accessory' || CA_ACCESSORY_SLOTS.has(slot);
    const isWeapon = !isAccessory && (eq.equipment_kind === 'weapon' || slot === 'weapon');

    if (isAccessory) {
      const accOut: Record<string, unknown> = {
        id: eq.id,
        display_name: eq.name?.trim() || eq.id,
        quality,
        slot: CA_ACCESSORY_SLOTS.has(slot) ? slot : 'ring',
        effects,
      };
      const src = eq.source?.trim() || eq.sources?.[0]?.trim() || '';
      if (src) accOut.source = src;
      accessories.push(accOut);
    } else {
      const eqOut: Record<string, unknown> = {
        id: eq.id,
        display_name: eq.name?.trim() || eq.id,
        quality,
        slot: isWeapon ? 'weapon' : CA_ARMOR_SLOTS.has(slot) ? slot : 'top',
        ...(isWeapon
          ? {
              weapon_type:
                eq.weapon_type && CA_WEAPON_TYPES.has(eq.weapon_type)
                  ? eq.weapon_type
                  : eq.allowed_weapon_tags?.find((t) => CA_WEAPON_TYPES.has(t)) || 'blade',
            }
          : {}),
        effects,
      };
      if (eq.patk_band !== undefined) eqOut.patk_band = eq.patk_band;
      if (eq.pdef_band !== undefined) eqOut.pdef_band = eq.pdef_band;
      if (eq.matk_band !== undefined) eqOut.matk_band = eq.matk_band;
      if (eq.mdef_band !== undefined) eqOut.mdef_band = eq.mdef_band;
      if (eq.hp !== undefined) eqOut.hp = eq.hp;
      if (eq.pp !== undefined) eqOut.pp = eq.pp;
      if (eq.accuracy !== undefined) eqOut.accuracy = eq.accuracy;
      if (eq.evasion !== undefined) eqOut.evasion = eq.evasion;
      if (eq.speed !== undefined) eqOut.speed = eq.speed;
      if (eq.affinity && (hasOptPres(caMeta, eq.id, 'affinity') || Object.keys(eq.affinity).length > 0)) {
        eqOut.affinity = { ...eq.affinity };
      }
      if (eq.resistance && (hasOptPres(caMeta, eq.id, 'resistance') || Object.keys(eq.resistance).length > 0)) {
        eqOut.resistance = { ...eq.resistance };
      }
      const src = eq.source?.trim() || eq.sources?.[0]?.trim() || '';
      if (src) eqOut.source = src;
      if (
        Array.isArray(eq.upgrade_path) &&
        (eq.upgrade_path.length > 0 || hasOptPres(caMeta, eq.id, 'upgrade_path'))
      ) {
        eqOut.upgrade_path = [...eq.upgrade_path];
      }
      if (isWeapon) weapons.push(eqOut);
      else armors.push(eqOut);
    }
  }

  // Skills
  const skills = (db.skills ?? []).map((sk) => {
    const learnLv = CA_LEARN_LEVELS.has(Number(sk.learn_level)) ? Number(sk.learn_level) : 1;
    const isLv35 = learnLv === 35;
    const out: Record<string, unknown> = {
      id: sk.id,
      display_name: sk.name?.trim() || sk.id,
      owner_character_id: sk.owner_character_id || characters[0]?.id || 'char_unknown',
      learn_level: learnLv,
      max_level: isLv35 ? 1 : Math.max(1, Math.min(10, Math.round(Number(sk.max_level ?? 1)))),
      scarab_compatible: isLv35 ? false : Boolean(sk.scarab_compatible ?? true),
      effects: Array.isArray(sk.effects)
        ? [...sk.effects]
        : sk.damage_or_heal?.trim()
        ? [sk.damage_or_heal.trim()]
        : [],
    };
    if (sk.element && CA_ELEMENTS.has(sk.element)) out.element = sk.element;
    if (sk.cost && (hasOptPres(caMeta, sk.id, 'cost') || Object.keys(sk.cost).length > 0)) {
      out.cost = { ...sk.cost };
    }
    const targetText = sk.target?.trim() || sk.target_type?.trim() || '';
    if (targetText) out.target = targetText;
    if (typeof sk.aoe === 'boolean') out.aoe = sk.aoe;
    if (sk.description?.trim()) out.description = sk.description.trim();
    return out;
  });

  // Buffs
  const buffs = (db.buffs ?? []).map((bf) => {
    const cat: CaBuffCategory =
      bf.category && CA_BUFF_CATEGORIES.has(bf.category)
        ? bf.category
        : bf.polarity === 'debuff'
        ? 'abnormal_state'
        : 'buff';
    const dur: CaDurationSpec = bf.duration_spec
      ? {
          unit: bf.duration_spec.unit,
          value: bf.duration_spec.value ?? null,
          ...(bf.duration_spec.note?.trim() ? { note: bf.duration_spec.note.trim() } : {}),
        }
      : parseCaDurationFromText(bf.duration);
    const out: Record<string, unknown> = {
      id: bf.id,
      display_name: bf.name?.trim() || bf.id,
      category: cat,
      stacks: bf.stacks !== undefined ? bf.stacks : null,
      duration: dur,
      dispellable: typeof bf.dispellable === 'boolean' ? bf.dispellable : true,
      effects: Array.isArray(bf.effects)
        ? [...bf.effects]
        : bf.effect_summary?.trim()
        ? [bf.effect_summary.trim()]
        : [],
    };
    const triggerText = bf.trigger?.trim() || bf.trigger_condition?.trim() || '';
    if (triggerText) out.trigger = triggerText;
    if (bf.notes?.trim()) out.notes = bf.notes.trim();
    return out;
  });

  // Items
  const items = (db.items ?? []).map((it) => {
    const cat: CaItemCategory =
      it.category && CA_ITEM_CATEGORIES.has(it.category) ? (it.category as CaItemCategory) : 'consumable';
    const out: Record<string, unknown> = {
      id: it.id,
      display_name: it.name?.trim() || it.id,
      category: cat,
      quality: it.quality && CA_QUALITIES.has(it.quality) ? it.quality : 'common',
      stack_limit: Math.max(1, Math.round(Number(it.stack_limit ?? 1))),
      effects: Array.isArray(it.effects)
        ? [...it.effects]
        : it.effect_description?.trim()
        ? [it.effect_description.trim()]
        : [],
    };
    if (it.gold_value !== undefined || hasOptPres(caMeta, it.id, 'gold_value')) {
      out.gold_value = it.gold_value ?? null;
    } else if (typeof it.sell_price === 'number') {
      out.gold_value = it.sell_price;
    }
    const src = it.source?.trim() || it.sources?.[0]?.trim() || '';
    if (src) out.source = src;
    if (typeof it.usable_in_battle === 'boolean') out.usable_in_battle = it.usable_in_battle;
    if (typeof it.once_per_run === 'boolean') out.once_per_run = it.once_per_run;
    if (it.description?.trim()) out.description = it.description.trim();
    return out;
  });

  // Materials
  const materials = (db.materials ?? []).map((mat) => {
    const out: Record<string, unknown> = {
      id: mat.id,
      display_name: mat.name?.trim() || mat.id,
      category: 'material',
      quality: mat.quality && CA_QUALITIES.has(mat.quality) ? mat.quality : 'common',
      stack_limit: Math.max(1, Math.round(Number(mat.stack_limit ?? 1))),
      material_line:
        mat.material_line && CA_MATERIAL_LINES.has(mat.material_line)
          ? mat.material_line
          : 'weapon',
      effects: Array.isArray(mat.effects)
        ? [...mat.effects]
        : mat.effect_description?.trim()
        ? [mat.effect_description.trim()]
        : [],
    };
    if (mat.gold_value !== undefined || hasOptPres(caMeta, mat.id, 'gold_value')) {
      out.gold_value = mat.gold_value ?? null;
    } else if (typeof mat.sell_price === 'number') {
      out.gold_value = mat.sell_price;
    }
    const src = mat.source?.trim() || mat.sources?.[0]?.trim() || '';
    if (src) out.source = src;
    if (mat.description?.trim()) out.description = mat.description.trim();
    return out;
  });

  // Chests (only node_kind === 'chest' or omitted node_kind)
  const chests = (db.chests_and_nodes ?? [])
    .filter((rn) => (rn.node_kind ?? 'chest') === 'chest')
    .map((rn) => {
      const rawTier = rn.chest_tier === 'boss_red' ? 'red' : rn.chest_tier || 'normal';
      const tier: CaChestTier = CA_CHEST_TIERS.has(rawTier) ? (rawTier as CaChestTier) : 'normal';
      const out: Record<string, unknown> = {
        id: rn.id,
        tier,
        fixed: Boolean(rn.fixed),
        contents: Array.isArray(rn.loot_item_ids) ? [...rn.loot_item_ids] : [],
      };
      if (rn.notes?.trim()) out.notes = rn.notes.trim();
      return out;
    });

  // Altars
  const altars = (db.altars ?? []).map((al) => {
    const atype =
      al.altar_archetype && CA_ALTAR_TYPES.has(al.altar_archetype) ? al.altar_archetype : 'ren';
    const rawTiers = Array.isArray(al.tiers) ? al.tiers : [];
    const tiersSorted = [1, 2, 3, 4].map((tNum) => {
      const found = rawTiers.find((t) => t.tier === tNum);
      const effectsArr = found?.effects
        ? [...found.effects]
        : found?.effect_summary?.trim()
        ? [found.effect_summary.trim()]
        : [];
      const itemOut: Record<string, unknown> = {
        tier: tNum,
        effects: effectsArr,
      };
      if (found?.cost !== undefined) {
        itemOut.cost = [...found.cost];
      } else if (found?.cost_summary?.trim()) {
        itemOut.cost = [found.cost_summary.trim()];
      }
      return itemOut;
    });
    const rules = Array.isArray(al.rules)
      ? [...al.rules]
      : al.rule_notes?.trim()
      ? al.rule_notes.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
      : [];
    return {
      id: al.id,
      type: atype,
      region: al.region === undefined ? null : al.region,
      effects_by_tier: tiersSorted,
      rules,
    };
  });

  // Quests
  const quests = (db.quests ?? []).map((q) => {
    const out: Record<string, unknown> = {
      id: q.id,
      display_name: q.name?.trim() || q.id,
      giver_npc_id: q.giver_npc_id?.trim() || 'npc_unknown',
      objectives: Array.isArray(q.objectives) ? [...q.objectives] : [],
    };
    if (
      Array.isArray(q.prerequisite_quest_ids) &&
      (q.prerequisite_quest_ids.length > 0 || hasOptPres(caMeta, q.id, 'prerequisites'))
    ) {
      out.prerequisites = [...q.prerequisite_quest_ids];
    }
    if (Array.isArray(q.rewards) && (q.rewards.length > 0 || hasOptPres(caMeta, q.id, 'rewards'))) {
      out.rewards = [...q.rewards];
    }
    if (typeof q.region === 'number' && Number.isInteger(q.region) && q.region >= 1 && q.region <= 5) {
      out.region = q.region;
    }
    if (
      Array.isArray(q.failure_conditions) &&
      (q.failure_conditions.length > 0 || hasOptPres(caMeta, q.id, 'failure_conditions'))
    ) {
      out.failure_conditions = [...q.failure_conditions];
    }
    return out;
  });

  // Floors
  const floors = realFloors.map((fl, fIdx) => {
    const fid = exportedFloorIdMap.get(fl.floor_id) || `floor_${fIdx + 1}`;
    const width = Math.max(5, Math.min(50, Math.round(fl.grid?.cols ?? 10)));
    const height = Math.max(5, Math.min(50, Math.round(fl.grid?.rows ?? 10)));
    const floorNo = Math.max(1, Math.min(50, Math.round(fl.floor_level || fIdx + 1)));
    const regionId =
      typeof fl.ca_region_id === 'number'
        ? Math.max(1, Math.min(5, Math.round(fl.ca_region_id)))
        : Math.max(1, Math.min(5, Math.ceil(floorNo / 10)));
    const tileSizeM = typeof fl.grid?.tile_size_m === 'number' && fl.grid.tile_size_m > 0 ? fl.grid.tile_size_m : 2.0;

    // Build cells[z][x] from bottom (row = height - 1) to top (row = 0)
    const cells: string[] = [];
    for (let z = 0; z < height; z++) {
      const row = height - 1 - z;
      let rowStr = '';
      for (let x = 0; x < width; x++) {
        const bid = fl.cells?.[row]?.[x];
        const brush = bid ? brushesById.get(bid) : undefined;
        rowStr += brush?.object_type === 'wall' ? '#' : '.';
      }
      cells.push(rowStr);
    }

    const entities: Array<Record<string, unknown>> = [];
    const usedEntityIds = new Set<string>();
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const ck = cellKey(row, col);
        const bid = fl.cells?.[row]?.[col];
        const brush = bid ? brushesById.get(bid) : undefined;
        const ov = fl.cell_overrides?.[ck];
        if (brush?.object_type === 'wall') continue;

        const caTypeOverride =
          typeof ov?.ca_entity_type === 'string' && CA_ENTITY_TYPES.has(ov.ca_entity_type)
            ? (ov.ca_entity_type as CaFloorEntityType)
            : undefined;
        const refId = ov?.ref_id || brush?.ref_id;

        let etype: CaFloorEntityType | undefined = caTypeOverride;
        if (!etype && brush) {
          if (brush.object_type === 'stairs') etype = 'stairs';
          else if (brush.object_type === 'door') etype = 'door';
          else if (brush.object_type === 'monster') etype = 'monster';
          else if (brush.object_type === 'item') {
            if (brush.model_id === 'chest') etype = 'chest';
            else if (brush.model_id?.startsWith('spring')) etype = 'spring';
            else if (brush.model_id?.startsWith('altar')) etype = 'altar';
            else etype = 'item';
          }
        }
        if (!etype && refId) etype = 'marker';
        if (!etype) continue;

        const x = col;
        const z = height - 1 - row;
        let eid =
          typeof ov?.ca_entity_id === 'string' && CA_CONTRACT_ID_REGEX.test(ov.ca_entity_id)
            ? ov.ca_entity_id
            : `${etype}_${x}_${z}`;
        if (usedEntityIds.has(eid)) {
          eid = `${eid}_${entities.length + 1}`;
        }
        usedEntityIds.add(eid);

        const ent: Record<string, unknown> = {
          id: eid,
          type: etype,
          position: { x, z },
        };

        if (etype === 'monster') {
          if (refId && monsterIdsSet.has(refId)) ent.monster_id = refId;
          else if (ov?._ca_null_monster_id) ent.monster_id = null;
        } else if (etype === 'chest') {
          if (refId && chestIdsSet.has(refId)) ent.chest_id = refId;
          else if (ov?._ca_null_chest_id) ent.chest_id = null;
        } else if (etype === 'altar') {
          if (refId && altarIdsSet.has(refId)) ent.altar_id = refId;
          else if (ov?._ca_null_altar_id) ent.altar_id = null;
        } else if (etype === 'item') {
          if (refId && itemLikeIdsSet.has(refId)) ent.item_id = refId;
          else if (ov?._ca_null_item_id) ent.item_id = null;
        } else if (etype === 'stairs') {
          const targetFid = typeof ov?.target_floor_id === 'string' ? ov.target_floor_id : '';
          if (targetFid) {
            ent.target_floor_id = exportedFloorIdMap.get(targetFid) || targetFid;
          } else if (ov?._ca_null_target_floor_id) {
            ent.target_floor_id = null;
          }
        }

        if (typeof ov?.locked === 'boolean') ent.locked = ov.locked;
        const noteText =
          typeof ov?.ca_note === 'string'
            ? ov.ca_note
            : typeof ov?.note === 'string'
            ? ov.note
            : '';
        if (noteText.trim()) ent.note = noteText.trim();

        entities.push(ent);
      }
    }

    return {
      id: fid,
      region_id: regionId,
      floor_no: floorNo,
      width,
      height,
      tile_size_m: tileSizeM,
      coordinate_system: 'origin_bottom_left_x_right_z_up',
      cells,
      entities,
    };
  });

  // Encounters
  const encounters = (db.encounters ?? []).map((en) => {
    const rawFloorId = en.map_location?.floor_id || en.floor_ids?.[0] || realFloors[0]?.floor_id || 'floor_01';
    const mappedFloorId = exportedFloorIdMap.get(rawFloorId) || sanitizeCaSlugId(rawFloorId, 'floor_01');
    const flHeight = floorHeightMap.get(rawFloorId) ?? floorHeightMap.get(mappedFloorId) ?? 10;
    const monsterIds = (en.enemy_slots ?? [])
      .map((s) => s.monster_id)
      .filter((mid): mid is string => typeof mid === 'string' && mid.trim().length > 0);
    const out: Record<string, unknown> = {
      id: en.id,
      floor_id: mappedFloorId,
      monster_ids: monsterIds.length > 0 ? monsterIds : [monsters[0]?.id ?? 'mob_unknown'],
      forced: Boolean(en.forced),
    };
    if (isPlainObject(en.ca_position)) {
      out.position = {
        x: Number(en.ca_position.x ?? 0),
        z: Number(en.ca_position.z ?? 0),
      };
    } else if (en.map_location?.cell_coord) {
      out.position = {
        x: en.map_location.cell_coord.col,
        z: flHeight - 1 - en.map_location.cell_coord.row,
      };
    }
    if (
      Array.isArray(en.contract_rewards) &&
      (en.contract_rewards.length > 0 || hasOptPres(caMeta, en.id, 'rewards'))
    ) {
      out.rewards = [...en.contract_rewards];
    } else if (en.rewards?.notes?.trim()) {
      out.rewards = en.rewards.notes
        .split('；')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return out;
  });

  // Shops
  const shops = (db.shops ?? []).map((sh) => ({
    id: sh.id,
    npc_id: sh.npc_id?.trim() || 'npc_merchant',
    stock: (sh.goods ?? []).map((g) => ({
      item_id: g.item_id,
      price: Math.max(0, Math.round(Number(g.buy_price ?? 0))),
      quantity: Math.max(0, Math.round(Number(g.stock_limit ?? 0))),
    })),
  }));

  const collections: CaContractDocument['collections'] = {
    characters,
    classes,
    monsters,
    weapons,
    armors,
    accessories,
    skills,
    buffs,
    items,
    materials,
    chests,
    altars,
    quests,
    encounters,
    shops,
    floors,
  };

  const currentDigest = computeDeterministicHash(JSON.stringify(collections));
  const isUnmodifiedImport = Boolean(
    caMeta?.imported_design_digest && caMeta.imported_design_digest === currentDigest
  );

  const nowIso = new Date().toISOString();
  const meta: CaContractDocument['meta'] = isUnmodifiedImport && caMeta
    ? {
        schema_version: caMeta.schema_version,
        project_id: caMeta.project_id,
        official_version: caMeta.official_version,
        source: caMeta.source,
        source_snapshot_hash: caMeta.source_snapshot_hash,
        exported_at: caMeta.exported_at,
        ...(caMeta.generator ? { generator: caMeta.generator } : {}),
      }
    : {
        schema_version: CA_CONTRACT_SCHEMA_VERSION,
        project_id: CA_CONTRACT_PROJECT_ID,
        official_version: caMeta?.official_version ?? null,
        source: caMeta?.source || project.meta?.name || 'Cthulhu Abyss Design Workbench',
        source_snapshot_hash:
          caMeta?.source_snapshot_hash && SHA256_RE.test(caMeta.source_snapshot_hash)
            ? caMeta.source_snapshot_hash
            : `sha256:${sha256Hex64(JSON.stringify(collections))}`,
        exported_at: nowIso,
        generator: 'Cthulhu Abyss Design Workbench',
      };

  const doc: CaContractDocument = { meta, collections };
  const jsonText = JSON.stringify(doc, null, 2);
  const fingerprint = computeDeterministicHash(jsonText);
  const validation = validateCaContractDocument(doc);

  return { doc, jsonText, fingerprint, validation };
}

// ============================================================================
// Validator: Full parity with schema_v0.json + validate_contract.py
// ============================================================================

function checkIdPattern(
  val: unknown,
  path: string,
  errors: CaContractIssue[],
  nullable = false
): void {
  if (nullable && val === null) return;
  if (typeof val !== 'string') {
    errors.push({
      level: 'error',
      code: 'E-SCHEMA-TYPE',
      path,
      message: `ID 应为${nullable ? ' string 或 null' : ' string'}，实际为 ${typeof val}`,
    });
    return;
  }
  if (!val || !CA_CONTRACT_ID_REGEX.test(val)) {
    errors.push({
      level: 'error',
      code: 'E-SCHEMA-PATTERN',
      path,
      message: `ID ${JSON.stringify(val)} 必须匹配 ^[a-z0-9_]+$`,
    });
  }
}

function checkAdditionalProps(
  obj: Record<string, unknown>,
  allowedKeys: ReadonlySet<string>,
  path: string,
  errors: CaContractIssue[]
): void {
  for (const key of Object.keys(obj)) {
    if (!allowedKeys.has(key)) {
      errors.push({
        level: 'error',
        code: 'E-SCHEMA-ADDITIONAL',
        path: `${path}.${key}`,
        message: `不允许的额外字段 ${JSON.stringify(key)}`,
      });
    }
  }
}

export function validateCaContractDocument(rawDoc: unknown): CaContractValidationResult {
  const errors: CaContractIssue[] = [];
  const warnings: CaContractIssue[] = [];

  if (!isPlainObject(rawDoc)) {
    errors.push({
      level: 'error',
      code: 'E-SCHEMA-TYPE',
      path: '$',
      message: '契约根节点必须是 JSON 对象',
    });
    return { valid: false, errorCount: errors.length, warningCount: 0, errors, warnings };
  }

  checkAdditionalProps(rawDoc, new Set(['meta', 'collections']), '$', errors);

  // Meta
  if (!isPlainObject(rawDoc.meta)) {
    errors.push({ level: 'error', code: 'E-SCHEMA-REQUIRED', path: '$.meta', message: '缺少必填 meta 对象' });
  } else {
    const meta = rawDoc.meta;
    checkAdditionalProps(
      meta,
      new Set([
        'schema_version',
        'project_id',
        'official_version',
        'source',
        'source_snapshot_hash',
        'exported_at',
        'generator',
      ]),
      '$.meta',
      errors
    );
    for (const k of ['schema_version', 'project_id', 'source', 'source_snapshot_hash', 'exported_at']) {
      if (!(k in meta)) {
        errors.push({
          level: 'error',
          code: 'E-SCHEMA-REQUIRED',
          path: '$.meta',
          message: `缺少必填字段 ${k}`,
        });
      }
    }
    if (typeof meta.schema_version !== 'string' || !/^0\.1\.[0-9]+$/.test(meta.schema_version)) {
      errors.push({
        level: 'error',
        code: 'E-SCHEMA-PATTERN',
        path: '$.meta.schema_version',
        message: `schema_version 应匹配 ^0\\.1\\.[0-9]+$，实际 ${JSON.stringify(meta.schema_version)}`,
      });
    }
    if (meta.project_id !== CA_CONTRACT_PROJECT_ID) {
      errors.push({
        level: 'error',
        code: 'E-SCHEMA-CONST',
        path: '$.meta.project_id',
        message: `project_id 必须等于 '${CA_CONTRACT_PROJECT_ID}'`,
      });
    }
    if (
      'official_version' in meta &&
      meta.official_version !== null &&
      typeof meta.official_version !== 'string'
    ) {
      errors.push({
        level: 'error',
        code: 'E-SCHEMA-TYPE',
        path: '$.meta.official_version',
        message: 'official_version 必须为 string 或 null',
      });
    }
    if (typeof meta.source !== 'string' || meta.source.length < 1) {
      errors.push({
        level: 'error',
        code: 'E-SCHEMA-RANGE',
        path: '$.meta.source',
        message: 'source 必须为非空字符串',
      });
    }
    if (typeof meta.source_snapshot_hash !== 'string' || !SHA256_RE.test(meta.source_snapshot_hash)) {
      errors.push({
        level: 'error',
        code: 'E-SCHEMA-PATTERN',
        path: '$.meta.source_snapshot_hash',
        message: 'source_snapshot_hash 必须匹配 ^sha256:[0-9a-f]{64}$',
      });
    }
    if (typeof meta.exported_at !== 'string' || !DATETIME_RE.test(meta.exported_at)) {
      errors.push({
        level: 'error',
        code: 'E-SCHEMA-FORMAT',
        path: '$.meta.exported_at',
        message: `exported_at 不是合法带时区 date-time: ${JSON.stringify(meta.exported_at)}`,
      });
    }
  }

  // Collections container
  if (!isPlainObject(rawDoc.collections)) {
    errors.push({
      level: 'error',
      code: 'E-SCHEMA-REQUIRED',
      path: '$.collections',
      message: '缺少必填 collections 对象',
    });
    return {
      valid: false,
      errorCount: errors.length,
      warningCount: warnings.length,
      errors,
      warnings,
    };
  }

  const cols = rawDoc.collections;
  checkAdditionalProps(cols, new Set(CA_COLLECTION_KEYS), '$.collections', errors);
  for (const key of CA_COLLECTION_KEYS) {
    if (!(key in cols)) {
      errors.push({
        level: 'error',
        code: 'E-SCHEMA-REQUIRED',
        path: '$.collections',
        message: `缺少必填集合 ${key}`,
      });
    } else if (!Array.isArray(cols[key])) {
      errors.push({
        level: 'error',
        code: 'E-SCHEMA-TYPE',
        path: `$.collections.${key}`,
        message: `集合 ${key} 必须是数组`,
      });
    }
  }

  const getList = (key: CaCollectionKey): Array<Record<string, unknown>> =>
    Array.isArray(cols[key])
      ? (cols[key] as unknown[]).filter((x): x is Record<string, unknown> => isPlainObject(x))
      : [];

  // 1) Duplicate IDs (per collection and cross-collection)
  const idToCol = new Map<string, string[]>();
  for (const key of CA_COLLECTION_KEYS) {
    const arr = Array.isArray(cols[key]) ? (cols[key] as unknown[]) : [];
    const seen = new Set<string>();
    arr.forEach((item, i) => {
      if (!isPlainObject(item)) {
        errors.push({
          level: 'error',
          code: 'E-SCHEMA-TYPE',
          path: `$.collections.${key}[${i}]`,
          message: '集合条目必须是对象',
        });
        return;
      }
      const oid = item.id;
      checkIdPattern(oid, `$.collections.${key}[${i}].id`, errors);
      if (typeof oid === 'string' && oid) {
        if (seen.has(oid)) {
          errors.push({
            level: 'error',
            code: 'E-ID-DUP',
            path: `$.collections.${key}[${i}].id`,
            message: `集合 ${key} 内 id 重复：${oid}`,
          });
        }
        seen.add(oid);
        const list = idToCol.get(oid) ?? [];
        list.push(key);
        idToCol.set(oid, list);
      }
    });
  }
  for (const [oid, colNames] of idToCol.entries()) {
    if (colNames.length > 1) {
      errors.push({
        level: 'error',
        code: 'E-ID-CROSS-DUP',
        path: '$',
        message: `id ${oid} 在多个集合重复：${colNames.join(', ')}`,
      });
    }
  }

  const colMap = new Map<CaCollectionKey, Map<string, Record<string, unknown>>>();
  for (const key of CA_COLLECTION_KEYS) {
    const m = new Map<string, Record<string, unknown>>();
    for (const obj of getList(key)) {
      if (typeof obj.id === 'string') m.set(obj.id, obj);
    }
    colMap.set(key, m);
  }

  const resolveRef = (
    oid: unknown,
    targets: CaCollectionKey[],
    code: string,
    path: string
  ) => {
    if (oid === null || oid === undefined) return;
    if (typeof oid !== 'string') return;
    for (const t of targets) {
      if (colMap.get(t)?.has(oid)) return;
    }
    errors.push({
      level: 'error',
      code,
      path,
      message: `引用 ${JSON.stringify(oid)} 在 [${targets.join(', ')}] 中不存在`,
    });
  };

  // Classes
  getList('classes').forEach((cls, i) => {
    const p = `$.collections.classes[${i}]`;
    checkAdditionalProps(cls, new Set(['id', 'display_name', 'role', 'weapon_types', 'description']), p, errors);
    if (typeof cls.display_name !== 'string' || !cls.display_name) {
      errors.push({ level: 'error', code: 'E-SCHEMA-REQUIRED', path: `${p}.display_name`, message: '缺少 display_name' });
    }
    if (!CA_ROLES.has(String(cls.role))) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.role`, message: `非法 role: ${String(cls.role)}` });
    }
    if (!Array.isArray(cls.weapon_types) || cls.weapon_types.length < 1) {
      errors.push({ level: 'error', code: 'E-CLASS-WEAPONS', path: `${p}.weapon_types`, message: '职业至少允许一种武器类型' });
    } else {
      cls.weapon_types.forEach((wt, wIdx) => {
        if (!CA_WEAPON_TYPES.has(String(wt))) {
          errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.weapon_types[${wIdx}]`, message: `非法 weapon_type: ${String(wt)}` });
        }
      });
    }
  });

  // Weapons / Armors / Accessories
  getList('weapons').forEach((w, i) => {
    const p = `$.collections.weapons[${i}]`;
    checkAdditionalProps(
      w,
      new Set([
        'id', 'display_name', 'quality', 'slot', 'weapon_type', 'effects',
        'patk_band', 'pdef_band', 'matk_band', 'mdef_band',
        'hp', 'pp', 'accuracy', 'evasion', 'speed',
        'affinity', 'resistance', 'source', 'upgrade_path',
      ]),
      p,
      errors
    );
    if (w.slot !== 'weapon') {
      errors.push({ level: 'error', code: 'E-WEAPON-SLOT', path: `${p}.slot`, message: 'weapons 的 slot 必须是 weapon' });
    }
    if (!w.weapon_type || !CA_WEAPON_TYPES.has(String(w.weapon_type))) {
      errors.push({ level: 'error', code: 'E-WEAPON-TYPE', path: `${p}.weapon_type`, message: '武器必须给合法 weapon_type' });
    }
    if (!CA_QUALITIES.has(String(w.quality))) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.quality`, message: `非法 quality: ${String(w.quality)}` });
    }
    if (!Array.isArray(w.effects)) {
      errors.push({ level: 'error', code: 'E-SCHEMA-REQUIRED', path: `${p}.effects`, message: '缺少 effects 数组' });
    }
  });

  getList('armors').forEach((a, i) => {
    const p = `$.collections.armors[${i}]`;
    checkAdditionalProps(
      a,
      new Set([
        'id', 'display_name', 'quality', 'slot', 'weapon_type', 'effects',
        'patk_band', 'pdef_band', 'matk_band', 'mdef_band',
        'hp', 'pp', 'accuracy', 'evasion', 'speed',
        'affinity', 'resistance', 'source', 'upgrade_path',
      ]),
      p,
      errors
    );
    if (!CA_ARMOR_SLOTS.has(String(a.slot))) {
      errors.push({ level: 'error', code: 'E-ARMOR-SLOT', path: `${p}.slot`, message: 'armors 的 slot 必须是 head/top/bottom/shoes' });
    }
    if (!CA_QUALITIES.has(String(a.quality))) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.quality`, message: `非法 quality: ${String(a.quality)}` });
    }
    if (!Array.isArray(a.effects)) {
      errors.push({ level: 'error', code: 'E-SCHEMA-REQUIRED', path: `${p}.effects`, message: '缺少 effects 数组' });
    }
  });

  getList('accessories').forEach((a, i) => {
    const p = `$.collections.accessories[${i}]`;
    checkAdditionalProps(a, new Set(['id', 'display_name', 'quality', 'slot', 'effects', 'source']), p, errors);
    if (!CA_ACCESSORY_SLOTS.has(String(a.slot))) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.slot`, message: 'accessories 的 slot 必须是 ring/amulet/collar' });
    }
    if (!CA_QUALITIES.has(String(a.quality))) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.quality`, message: `非法 quality: ${String(a.quality)}` });
    }
    if (!Array.isArray(a.effects)) {
      errors.push({ level: 'error', code: 'E-SCHEMA-REQUIRED', path: `${p}.effects`, message: '缺少 effects 数组' });
    }
  });

  // Characters
  const STAT_KEYS = ['strength', 'constitution', 'intelligence', 'agility', 'perception', 'divinity'];
  getList('characters').forEach((ch, i) => {
    const p = `$.collections.characters[${i}]`;
    checkAdditionalProps(
      ch,
      new Set([
        'id', 'display_name', 'name_en', 'class_id', 'role', 'weapon_type',
        'artifact_id', 'stats', 'traits', 'bio', 'base_stats', 'start_equipment',
      ]),
      p,
      errors
    );
    for (const reqKey of ['id', 'display_name', 'class_id', 'role', 'weapon_type', 'artifact_id', 'stats', 'traits']) {
      if (!(reqKey in ch)) {
        errors.push({ level: 'error', code: 'E-SCHEMA-REQUIRED', path: p, message: `缺少必填字段 ${reqKey}` });
      }
    }
    resolveRef(ch.class_id, ['classes'], 'E-REF-CLASS', `${p}.class_id`);
    if (ch.artifact_id !== null && ch.artifact_id !== undefined) {
      checkIdPattern(ch.artifact_id, `${p}.artifact_id`, errors, true);
      const art = typeof ch.artifact_id === 'string' ? colMap.get('weapons')?.get(ch.artifact_id) : undefined;
      if (!art || art.quality !== 'artifact') {
        errors.push({
          level: 'error',
          code: 'E-REF-ARTIFACT',
          path: `${p}.artifact_id`,
          message: `artifact_id ${JSON.stringify(ch.artifact_id)} 必须是 weapons 中 quality=artifact 的条目`,
        });
      }
    }
    if (isPlainObject(ch.stats)) {
      checkAdditionalProps(ch.stats, new Set(STAT_KEYS), `${p}.stats`, errors);
      for (const sk of STAT_KEYS) {
        if (!(sk in ch.stats)) {
          errors.push({ level: 'error', code: 'E-SCHEMA-REQUIRED', path: `${p}.stats`, message: `缺少必填六维字段 ${sk}` });
        }
      }
    } else {
      errors.push({ level: 'error', code: 'E-SCHEMA-TYPE', path: `${p}.stats`, message: 'stats 必须为对象' });
    }
    if (Array.isArray(ch.start_equipment)) {
      ch.start_equipment.forEach((se, j) => {
        if (isPlainObject(se) && se.item_id !== null && se.item_id !== undefined) {
          resolveRef(se.item_id, ['weapons', 'armors', 'accessories'], 'E-REF-EQUIP', `${p}.start_equipment[${j}].item_id`);
        }
      });
    }
  });

  // Monsters
  getList('monsters').forEach((mon, i) => {
    const p = `$.collections.monsters[${i}]`;
    checkAdditionalProps(
      mon,
      new Set([
        'id', 'display_name', 'region', 'difficulty_band', 'tier',
        'hp_grade', 'patk_grade', 'pdef_grade', 'mdef_grade',
        'affinity', 'resistance', 'speed', 'accuracy', 'evasion',
        'traits', 'drops', 'skills', 'ai', 'phases', 'notes',
      ]),
      p,
      errors
    );
    for (const reqKey of [
      'id', 'display_name', 'region', 'difficulty_band', 'tier',
      'hp_grade', 'patk_grade', 'pdef_grade', 'mdef_grade',
      'speed', 'accuracy', 'evasion', 'traits', 'drops',
    ]) {
      if (!(reqKey in mon)) {
        errors.push({ level: 'error', code: 'E-SCHEMA-REQUIRED', path: p, message: `缺少必填字段 ${reqKey}` });
      }
    }
    if (typeof mon.difficulty_band !== 'number' || !Number.isInteger(mon.difficulty_band) || mon.difficulty_band < 1 || mon.difficulty_band > 100) {
      errors.push({ level: 'error', code: 'E-SCHEMA-RANGE', path: `${p}.difficulty_band`, message: `difficulty_band 应为 1..100 整数` });
    }
    if (!CA_MONSTER_TIERS.has((mon.tier ?? null) as string | null)) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.tier`, message: `非法 monster.tier: ${String(mon.tier)}` });
    }
    for (const gk of ['hp_grade', 'patk_grade', 'pdef_grade', 'mdef_grade']) {
      const gv = mon[gk];
      if (typeof gv !== 'number' || !Number.isInteger(gv) || gv < 1 || gv > 10) {
        errors.push({ level: 'error', code: 'E-SCHEMA-RANGE', path: `${p}.${gk}`, message: `${gk} 应为 1..10 整数` });
      }
    }
    if (typeof mon.evasion !== 'number' || mon.evasion < 0 || mon.evasion > 50) {
      errors.push({ level: 'error', code: 'E-SCHEMA-RANGE', path: `${p}.evasion`, message: `evasion 应为 0..50` });
    }
    for (const field of ['affinity', 'resistance'] as const) {
      const data = mon[field];
      if (isPlainObject(data)) {
        const bad = Object.keys(data).filter((k) => !CA_ELEMENTS.has(k));
        if (bad.length > 0) {
          errors.push({ level: 'error', code: 'E-ENUM-KEY', path: `${p}.${field}`, message: `元素键不合法：${bad.join(', ')}` });
        }
      }
    }
    if (Array.isArray(mon.drops)) {
      mon.drops.forEach((d, j) =>
        resolveRef(d, ['items', 'materials', 'weapons', 'armors', 'accessories'], 'E-REF-DROP', `${p}.drops[${j}]`)
      );
    }
    if (Array.isArray(mon.skills)) {
      mon.skills.forEach((s, j) => resolveRef(s, ['skills'], 'E-REF-SKILL', `${p}.skills[${j}]`));
    }
  });

  // Skills
  getList('skills').forEach((sk, i) => {
    const p = `$.collections.skills[${i}]`;
    checkAdditionalProps(
      sk,
      new Set([
        'id', 'display_name', 'owner_character_id', 'learn_level', 'max_level',
        'scarab_compatible', 'element', 'cost', 'target', 'aoe', 'effects', 'description',
      ]),
      p,
      errors
    );
    resolveRef(sk.owner_character_id, ['characters'], 'E-REF-SKILL-OWNER', `${p}.owner_character_id`);
    if (!CA_LEARN_LEVELS.has(Number(sk.learn_level))) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.learn_level`, message: 'learn_level 必须为 1/5/10/15/20/25/30/35' });
    }
    if (sk.learn_level === 35 && (sk.max_level !== 1 || sk.scarab_compatible !== false)) {
      errors.push({
        level: 'error',
        code: 'E-SKILL-LEVEL',
        path: p,
        message: '35 级技能位必须 max_level=1 且 scarab_compatible=false',
      });
    }
  });

  // Buffs
  getList('buffs').forEach((bf, i) => {
    const p = `$.collections.buffs[${i}]`;
    checkAdditionalProps(
      bf,
      new Set(['id', 'display_name', 'category', 'stacks', 'duration', 'dispellable', 'effects', 'trigger', 'notes']),
      p,
      errors
    );
    if (!CA_BUFF_CATEGORIES.has(String(bf.category))) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.category`, message: `非法 buff.category: ${String(bf.category)}` });
    }
    if (!isPlainObject(bf.duration) || !CA_DURATION_UNITS.has(String(bf.duration.unit)) || !('value' in bf.duration)) {
      errors.push({ level: 'error', code: 'E-SCHEMA-TYPE', path: `${p}.duration`, message: 'duration 必须包含 unit 和 value' });
    }
  });

  // Items & Materials
  getList('items').forEach((it, i) => {
    const p = `$.collections.items[${i}]`;
    checkAdditionalProps(
      it,
      new Set([
        'id', 'display_name', 'category', 'quality', 'stack_limit', 'effects',
        'gold_value', 'source', 'usable_in_battle', 'once_per_run', 'description',
      ]),
      p,
      errors
    );
    if (!CA_ITEM_CATEGORIES.has(String(it.category))) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.category`, message: `非法 item.category: ${String(it.category)}` });
    }
  });
  getList('materials').forEach((mat, i) => {
    const p = `$.collections.materials[${i}]`;
    checkAdditionalProps(
      mat,
      new Set([
        'id', 'display_name', 'category', 'quality', 'stack_limit',
        'material_line', 'effects', 'gold_value', 'source', 'description',
      ]),
      p,
      errors
    );
    if (mat.category !== 'material') {
      errors.push({ level: 'error', code: 'E-SCHEMA-CONST', path: `${p}.category`, message: "materials.category 必须为 'material'" });
    }
    if (!CA_MATERIAL_LINES.has(String(mat.material_line))) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.material_line`, message: `非法 material_line: ${String(mat.material_line)}` });
    }
  });

  // Chests
  getList('chests').forEach((c, i) => {
    const p = `$.collections.chests[${i}]`;
    checkAdditionalProps(c, new Set(['id', 'tier', 'fixed', 'contents', 'notes']), p, errors);
    if (!CA_CHEST_TIERS.has(String(c.tier))) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.tier`, message: `非法 chest.tier: ${String(c.tier)}` });
    }
    const contents = Array.isArray(c.contents) ? c.contents : [];
    if (contents.length === 0) {
      warnings.push({
        level: 'warning',
        code: 'W-CHEST-EMPTY',
        path: p,
        message: 'contents 为空：表示“内容未定”，导出前应由设计确认',
      });
    }
    contents.forEach((iid, j) =>
      resolveRef(iid, ['items', 'materials', 'weapons', 'armors', 'accessories'], 'E-REF-CHEST', `${p}.contents[${j}]`)
    );
  });

  // Altars
  getList('altars').forEach((al, i) => {
    const p = `$.collections.altars[${i}]`;
    checkAdditionalProps(al, new Set(['id', 'type', 'region', 'effects_by_tier', 'rules']), p, errors);
    if (!CA_ALTAR_TYPES.has(String(al.type))) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ENUM', path: `${p}.type`, message: `非法 altar.type: ${String(al.type)}` });
    }
    if (al.region !== null && (typeof al.region !== 'number' || al.region < 1 || al.region > 5)) {
      errors.push({ level: 'error', code: 'E-SCHEMA-RANGE', path: `${p}.region`, message: 'altar.region 应为 1..5 或 null' });
    }
    const tiers = Array.isArray(al.effects_by_tier)
      ? al.effects_by_tier.filter((t): t is Record<string, unknown> => isPlainObject(t)).map((t) => t.tier)
      : [];
    if (JSON.stringify(tiers) !== JSON.stringify([1, 2, 3, 4])) {
      errors.push({
        level: 'error',
        code: 'E-ALTAR-TIERS',
        path: `${p}.effects_by_tier`,
        message: `effects_by_tier 必须按 [1,2,3,4] 给出 4 档，实际 ${JSON.stringify(tiers)}`,
      });
    }
  });

  // Quests
  getList('quests').forEach((q, i) => {
    const p = `$.collections.quests[${i}]`;
    checkAdditionalProps(
      q,
      new Set(['id', 'display_name', 'giver_npc_id', 'prerequisites', 'objectives', 'rewards', 'region', 'failure_conditions']),
      p,
      errors
    );
    checkIdPattern(q.giver_npc_id, `${p}.giver_npc_id`, errors);
  });

  // Encounters
  getList('encounters').forEach((en, i) => {
    const p = `$.collections.encounters[${i}]`;
    checkAdditionalProps(en, new Set(['id', 'floor_id', 'monster_ids', 'forced', 'position', 'rewards']), p, errors);
    resolveRef(en.floor_id, ['floors'], 'E-REF-ENCOUNTER-FLOOR', `${p}.floor_id`);
    if (!Array.isArray(en.monster_ids) || en.monster_ids.length < 1) {
      errors.push({ level: 'error', code: 'E-SCHEMA-ITEMS', path: `${p}.monster_ids`, message: 'encounters.monster_ids 至少需要 1 个怪物' });
    } else {
      en.monster_ids.forEach((mid, j) =>
        resolveRef(mid, ['monsters'], 'E-REF-ENCOUNTER-MONSTER', `${p}.monster_ids[${j}]`)
      );
    }
  });

  // Shops
  getList('shops').forEach((sh, i) => {
    const p = `$.collections.shops[${i}]`;
    checkAdditionalProps(sh, new Set(['id', 'npc_id', 'stock']), p, errors);
    checkIdPattern(sh.npc_id, `${p}.npc_id`, errors);
    if (Array.isArray(sh.stock)) {
      sh.stock.forEach((st, j) => {
        if (isPlainObject(st)) {
          checkAdditionalProps(st, new Set(['item_id', 'price', 'quantity']), `${p}.stock[${j}]`, errors);
          resolveRef(st.item_id, ['items', 'materials', 'weapons', 'armors', 'accessories'], 'E-REF-SHOP', `${p}.stock[${j}].item_id`);
        }
      });
    }
  });

  // Floors
  getList('floors').forEach((fl, i) => {
    const p = `$.collections.floors[${i}]`;
    checkAdditionalProps(
      fl,
      new Set([
        'id', 'region_id', 'floor_no', 'width', 'height', 'tile_size_m',
        'coordinate_system', 'cells', 'entities',
      ]),
      p,
      errors
    );
    const w = fl.width;
    const h = fl.height;
    const cells = Array.isArray(fl.cells) ? fl.cells : [];
    if (typeof w === 'number' && typeof h === 'number') {
      if (cells.length !== h) {
        errors.push({ level: 'error', code: 'E-FLOOR-ROWS', path: `${p}.cells`, message: `行数应等于 height=${h}，实际 ${cells.length}` });
      }
      cells.forEach((row, r) => {
        if (typeof row === 'string' && row.length !== w) {
          errors.push({ level: 'error', code: 'E-FLOOR-ROW-WIDTH', path: `${p}.cells[${r}]`, message: `行宽应等于 width=${w}，实际 ${row.length}` });
        }
      });
    }
    const seenEnt = new Set<string>();
    const entities = Array.isArray(fl.entities) ? fl.entities : [];
    entities.forEach((ent, j) => {
      if (!isPlainObject(ent)) return;
      const ep = `${p}.entities[${j}]`;
      checkAdditionalProps(
        ent,
        new Set([
          'id', 'type', 'position', 'monster_id', 'chest_id',
          'altar_id', 'item_id', 'target_floor_id', 'locked', 'note',
        ]),
        ep,
        errors
      );
      if (typeof ent.id === 'string') {
        if (seenEnt.has(ent.id)) {
          errors.push({ level: 'error', code: 'E-FLOOR-DUP-ENTITY', path: `${ep}.id`, message: `楼层内实体 id 重复：${ent.id}` });
        }
        seenEnt.add(ent.id);
      }
      const pos = isPlainObject(ent.position) ? ent.position : {};
      const x = pos.x;
      const z = pos.z;
      if (typeof x === 'number' && typeof z === 'number' && typeof w === 'number' && typeof h === 'number') {
        if (!(0 <= x && x < w && 0 <= z && z < h)) {
          errors.push({ level: 'error', code: 'E-FLOOR-OOB', path: `${ep}.position`, message: `实体超出地图范围：(${x},${z})，地图 ${w}x${h}` });
        } else if (typeof cells[z] === 'string' && cells[z][x] === '#') {
          errors.push({ level: 'error', code: 'E-FLOOR-WALL', path: `${ep}.position`, message: `实体 (${x},${z}) 落在墙体 '#' 上` });
        }
      }
      if (ent.type === 'monster') resolveRef(ent.monster_id, ['monsters'], 'E-REF-ENTITY', `${ep}.monster_id`);
      else if (ent.type === 'chest') resolveRef(ent.chest_id, ['chests'], 'E-REF-ENTITY', `${ep}.chest_id`);
      else if (ent.type === 'altar') resolveRef(ent.altar_id, ['altars'], 'E-REF-ENTITY', `${ep}.altar_id`);
      else if (ent.type === 'item')
        resolveRef(ent.item_id, ['items', 'materials', 'weapons', 'armors', 'accessories'], 'E-REF-ENTITY', `${ep}.item_id`);
      else if (ent.type === 'stairs') resolveRef(ent.target_floor_id, ['floors'], 'E-REF-ENTITY', `${ep}.target_floor_id`);
    });
  });

  return {
    valid: errors.length === 0,
    errorCount: errors.length,
    warningCount: warnings.length,
    errors,
    warnings,
  };
}
