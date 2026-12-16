import React, { useState } from 'react';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { getSwatchBackgroundStyle, isRainbowTint } from '../schema/magicTowerSchema';
import {
  AltarArchetype,
  AltarRecord,
  AltarTierConfig,
  BuffRecord,
  CaBuffCategory,
  CaDurationUnit,
  CaElementType,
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
  ENTITY_KNOWN_KEYS,
  EquipmentRecord,
  EquipmentStatModifier,
  ExtensibleEffectEntry,
  getEquippableActorsForEquipment,
  ItemRecord,
  MaterialRecord,
  MonsterDropConfig,
  MonsterRecord,
  QuestRecord,
  ResourceNodeRecord,
  ShopRecord,
  SkillRecord,
  WorkbenchDatabaseCollectionKey,
  WorkbenchRecordBase,
} from '../workbench';
import {
  EQUIPMENT_STAT_DISPLAY_LABELS,
  EQUIPMENT_STAT_OPTIONS,
  EquipmentBaseStatsEditor,
  EquipmentForgingBonusesEditor,
  FloorReferencePicker,
  getEquipmentMaxBaseStatCount,
  IdReferencePicker,
  KeyValueMapEditor,
  NullableNumberInput,
  resolveEquipmentStatRows,
  sanitizeStatMagnitudeInput,
  StringListInput,
} from './DatabaseFieldWidgets';

export const ITEM_MATERIAL_CATEGORIES: Array<{ value: string; label: string }> = [
  { value: 'consumable', label: '消耗品' },
  { value: 'material', label: '材料' },
  { value: 'quest', label: '任务道具' },
  { value: 'collectible', label: '收藏品' },
  { value: 'book', label: '书籍文献' },
  { value: 'antiquity', label: '古物/秘宝' },
  { value: 'recovery', label: '回复道具' },
  { value: 'status_cure', label: '解除状态道具' },
  { value: 'status_inflict', label: '施加状态道具' },
  { value: 'special', label: '特殊道具' },
  { value: 'misc', label: '杂物道具' },
  { value: 'quest_item', label: '任务 / 剧情道具' },
  { value: 'key', label: '钥匙 / 通行凭证' },
  { value: 'artifact', label: '角色专属神器 / 信物' },
  { value: 'weapon_material', label: '武器锻造材料' },
  { value: 'arcane_material', label: '秘法 / 仪式材料' },
  { value: 'legendary_material', label: '传说级材料' },
  { value: 'artifact_shard', label: '神器碎片' },
];

export const CA_ROLE_OPTIONS: Array<{ value: CaRoleType; label: string }> = [
  { value: 'ad_melee', label: '物理近战' },
  { value: 'ap_melee', label: '法术近战' },
  { value: 'ad_ranged', label: '物理远程' },
  { value: 'ap_ranged', label: '法术远程' },
  { value: 'ad_tank', label: '物理坦克' },
  { value: 'ap_healer', label: '魔法治疗' },
  { value: 'ad_control', label: '物理控场' },
  { value: 'ap_control', label: '魔法控场' },
];

const LEGACY_CA_ROLE_LABELS: Record<string, string> = {
  melee_dps: '物理近战（旧）',
  magic_melee: '法术近战（旧）',
  ranged_dps: '物理远程（旧）',
  magic_ranged: '法术远程（旧）',
  tank: '物理坦克（旧）',
  healer: '魔法治疗（旧）',
  control: '物理控场（旧）',
};

export const CA_WEAPON_TYPE_OPTIONS: Array<{ value: CaWeaponType; label: string }> = [
  { value: 'melee_weapons', label: '近战兵器' },
  { value: 'ranged_weapons', label: '远程兵器' },
  { value: 'melee_implements', label: '近战法器' },
  { value: 'ranged_implements', label: '远程法器' },
];

const LEGACY_CA_WEAPON_LABELS: Record<string, string> = {
  blade: '刀剑/匕首（旧）',
  bow: '弓弩/远程（旧）',
  holy_weapon: '圣器（旧）',
  holy_tome: '圣典/秘典（旧）',
  heavy: '重武器（旧）',
};

export const CA_QUALITY_OPTIONS: Array<{ value: CaQualityType; label: string }> = [
  { value: 'common', label: '凡品' },
  { value: 'fine', label: '优秀' },
  { value: 'excellent', label: '精良' },
  { value: 'epic', label: '史诗' },
  { value: 'legendary', label: '传说' },
  { value: 'artifact', label: '神器' },
];

export const EQUIPMENT_QUALITY_OPTIONS: Array<{ value: CaQualityType; label: string }> = [
  { value: 'common', label: '凡品' },
  { value: 'fine', label: '优秀' },
  { value: 'excellent', label: '精良' },
  { value: 'epic', label: '史诗' },
  { value: 'artifact', label: '神器' },
];

export const ACCESSORY_QUALITY_OPTIONS: Array<{ value: CaQualityType; label: string }> = [
  { value: 'excellent', label: '精良' },
  { value: 'epic', label: '史诗' },
  { value: 'artifact', label: '神器' },
];

export const CA_SLOT_OPTIONS: Array<{ value: CaSlotType; label: string }> = [
  { value: 'weapon', label: '武器' },
  { value: 'head', label: '头盔' },
  { value: 'top', label: '胸甲' },
  { value: 'bottom', label: '裤腿' },
  { value: 'shoes', label: '靴子' },
  { value: 'amulet', label: '护身符' },
  { value: 'collar', label: '项圈' },
  { value: 'ring', label: '戒指' },
];

const CA_ELEMENT_OPTIONS: Array<{
  value: CaElementType;
  zh: string;
  label: string;
  affinityZh: string;
  resistanceZh: string;
  affinityLabel: string;
  resistanceLabel: string;
}> = [
  {
    value: 'fire',
    zh: '炎',
    label: '炎 (Flame)',
    affinityZh: '炎亲和',
    resistanceZh: '炎抗性',
    affinityLabel: '炎亲和 (Flame Affinity)',
    resistanceLabel: '炎抗性 (Flame Resistance)',
  },
  {
    value: 'ice',
    zh: '冰',
    label: '冰 (Ice)',
    affinityZh: '冰亲和',
    resistanceZh: '冰抗性',
    affinityLabel: '冰亲和 (Ice Affinity)',
    resistanceLabel: '冰抗性 (Ice Resistance)',
  },
  {
    value: 'thunder',
    zh: '雷',
    label: '雷 (Lightning)',
    affinityZh: '雷亲和',
    resistanceZh: '雷抗性',
    affinityLabel: '雷亲和 (Lightning Affinity)',
    resistanceLabel: '雷抗性 (Lightning Resistance)',
  },
  {
    value: 'wind',
    zh: '风',
    label: '风 (Wind)',
    affinityZh: '风亲和',
    resistanceZh: '风抗性',
    affinityLabel: '风亲和 (Wind Affinity)',
    resistanceLabel: '风抗性 (Wind Resistance)',
  },
  {
    value: 'earth',
    zh: '岩',
    label: '岩 (Rock)',
    affinityZh: '岩亲和',
    resistanceZh: '岩抗性',
    affinityLabel: '岩亲和 (Rock Affinity)',
    resistanceLabel: '岩抗性 (Rock Resistance)',
  },
  {
    value: 'light',
    zh: '光',
    label: '光 (Light)',
    affinityZh: '光亲和',
    resistanceZh: '光抗性',
    affinityLabel: '光亲和 (Light Affinity)',
    resistanceLabel: '光抗性 (Light Resistance)',
  },
  {
    value: 'dark',
    zh: '暗',
    label: '暗 (Dark)',
    affinityZh: '暗亲和',
    resistanceZh: '暗抗性',
    affinityLabel: '暗亲和 (Dark Affinity)',
    resistanceLabel: '暗抗性 (Dark Resistance)',
  },
];

const CA_LEARN_LEVELS = [1, 5, 10, 15, 20, 25, 30, 35] as const;

const CA_BUFF_CATEGORY_OPTIONS: Array<{ value: CaBuffCategory; label: string }> = [
  { value: 'buff', label: '增益' },
  { value: 'abnormal_buff', label: '异常增益' },
  { value: 'abnormal_state', label: '异常状态' },
  { value: 'trait', label: '特质/常驻特性' },
  { value: 'artifact_state', label: '神器状态' },
];

const CA_DURATION_UNIT_OPTIONS: Array<{ value: CaDurationUnit; label: string }> = [
  { value: 'turn', label: '回合' },
  { value: 'minute', label: '分钟' },
  { value: 'battle', label: '整场战斗' },
  { value: 'until_leave', label: '离开金字塔前' },
];

export const CA_MATERIAL_LINE_OPTIONS: Array<{ value: CaMaterialLine; label: string }> = [
  { value: 'weapon', label: '常规武器线' },
  { value: 'weapon_special', label: '特殊武器线' },
  { value: 'armor', label: '防具线' },
  { value: 'artifact', label: '神器线' },
];

const CA_ALTAR_ARCHETYPE_OPTIONS: Array<{ value: AltarArchetype; label: string }> = [
  { value: 'ren', label: '抹名祭坛' },
  { value: 'ka', label: '卡祭坛' },
  { value: 'isfet', label: '伊斯菲特祭坛' },
  { value: 'apep', label: '阿佩普祭坛' },
  { value: 'texts', label: '金字塔铭文坛' },
  { value: 'maat', label: '玛阿特祭坛' },
  { value: 'hapi', label: '哈皮祭坛' },
  { value: 'khepri', label: '凯布利祭坛' },
  { value: 'bastet', label: '芭丝特祭坛' },
];

const ElementMapEditor: React.FC<{
  title: string;
  mode?: 'affinity' | 'resistance';
  value: Partial<Record<CaElementType, number>> | undefined;
  min?: number;
  max?: number;
  onChange: (next: Partial<Record<CaElementType, number>>) => void;
}> = ({ title, mode, value, min = 0, max = 100, onChange }) => {
  const obj: Partial<Record<CaElementType, number>> = value ?? {};
  const entries = Object.entries(obj) as Array<[CaElementType, number]>;
  const available = CA_ELEMENT_OPTIONS.filter((opt) => !(opt.value in obj));
  const [pick, setPick] = useState<CaElementType | ''>('');

  const getOptionLabel = (opt: (typeof CA_ELEMENT_OPTIONS)[number]) =>
    mode === 'affinity'
      ? opt.affinityLabel
      : mode === 'resistance'
      ? opt.resistanceLabel
      : opt.label;

  const getSelectOptionLabel = (opt: (typeof CA_ELEMENT_OPTIONS)[number]) =>
    mode === 'affinity'
      ? opt.affinityZh
      : mode === 'resistance'
      ? opt.resistanceZh
      : opt.zh;

  return (
    <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-wb-ink-3 font-medium">{title}</span>
        <span className="text-[11px] text-wb-dim font-mono-tabular">
          {entries.length === 0 ? '空映射 {}' : `${entries.length} 元素`}
        </span>
      </div>
      {entries.length > 0 && (
        <div className="grid grid-cols-1 @[640px]:grid-cols-2 @[1024px]:grid-cols-3 gap-2">
          {entries.map(([el, num]) => {
            const opt = CA_ELEMENT_OPTIONS.find((o) => o.value === el);
            const label = opt ? getOptionLabel(opt) : el;
            return (
              <div
                key={el}
                className="flex items-center gap-1.5 px-2 py-1 rounded bg-wb-well border border-wb-border"
              >
                <span className="text-wb-accent-text font-mono-tabular shrink-0 text-[11px]">{label}</span>
                <input
                  type="number"
                  min={min}
                  max={max}
                  value={Number.isFinite(num) ? num : 0}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    if (!Number.isFinite(parsed)) return;
                    onChange({
                      ...obj,
                      [el]: Math.max(min, Math.min(max, Math.round(parsed))),
                    });
                  }}
                  className="w-full min-w-0 px-1.5 py-0.5 rounded bg-wb-panel border border-wb-border font-mono-tabular text-wb-ink"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...obj };
                    delete next[el];
                    onChange(next);
                  }}
                  className="text-wb-dim hover:text-wb-danger-text cursor-pointer"
                  title="移除该元素"
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}
      {available.length > 0 && (
        <div className="flex items-center gap-1.5">
          <select
            value={pick}
            onChange={(e) => setPick(e.target.value as CaElementType | '')}
            className="flex-1 px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink"
          >
            <option value="">添加元素键...</option>
            {available.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {getSelectOptionLabel(opt)}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!pick}
            onClick={() => {
              if (!pick) return;
              onChange({ ...obj, [pick]: 0 });
              setPick('');
            }}
            className="px-2.5 py-1 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong disabled:opacity-40 text-wb-ink-2 cursor-pointer"
          >
            添加
          </button>
        </div>
      )}
    </div>
  );
};

const CharacterTraitSkillPicker: React.FC<{
  label: string;
  kind: 'trait' | 'divine_trait';
  project: CthulhuAbyssProject;
  skillIds: string[] | undefined;
  legacyTextTags?: string[];
  onChangeSkillIds: (nextSkillIds: string[], selectedSkillNames: string[]) => void;
  onRemoveLegacyTag?: (tag: string) => void;
  onJumpToEntity: (collection: WorkbenchDatabaseCollectionKey, id: string) => void;
}> = ({
  label,
  kind,
  project,
  skillIds,
  legacyTextTags,
  onChangeSkillIds,
  onRemoveLegacyTag,
  onJumpToEntity,
}) => {
  const [selectedToAdd, setSelectedToAdd] = useState('');
  const allSkills = project.databases.skills ?? [];
  const selectedIds = Array.isArray(skillIds) ? skillIds : [];
  const skillById = new Map(allSkills.map((sk) => [sk.id, sk]));

  const availableSkills = allSkills.filter((sk) => !selectedIds.includes(sk.id));
  const preferredSkills = availableSkills.filter((sk) => sk.skill_kind === kind);
  const otherSkills = availableSkills.filter((sk) => sk.skill_kind !== kind);

  const selectedNamesSet = new Set(
    selectedIds
      .map((id) => skillById.get(id))
      .filter((sk): sk is SkillRecord => Boolean(sk))
      .map((sk) => (sk.name || sk.id).trim())
  );
  const strayLegacyTags = (legacyTextTags ?? []).filter(
    (tag) => tag.trim() && !selectedNamesSet.has(tag.trim()) && !selectedIds.includes(tag.trim())
  );

  const commitIds = (nextIds: string[]) => {
    const names = nextIds
      .map((id) => skillById.get(id))
      .filter((sk): sk is SkillRecord => Boolean(sk))
      .map((sk) => sk.name || sk.id);
    onChangeSkillIds(nextIds, names);
  };

  return (
    <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-2 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-wb-ink-3 font-medium">{label}</span>
        <span className="text-[11px] text-wb-dim">对接技能板块 (skills)</span>
      </div>
      <div className="flex gap-1.5">
        <select
          value={selectedToAdd}
          onChange={(e) => setSelectedToAdd(e.target.value)}
          className="flex-1 px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
        >
          <option value="">
            {availableSkills.length > 0
              ? `选择技能库中的${kind === 'divine_trait' ? '神性' : '特性'}...`
              : '技能库暂无更多可关联技能'}
          </option>
          {preferredSkills.length > 0 && (
            <optgroup label={kind === 'divine_trait' ? '神性' : '特性'}>
              {preferredSkills.map((sk) => (
                <option key={sk.id} value={sk.id}>
                  {sk.name || '未命名技能'}
                </option>
              ))}
            </optgroup>
          )}
          {otherSkills.length > 0 && (
            <optgroup label={preferredSkills.length > 0 ? '其他技能条目' : '技能库条目'}>
              {otherSkills.map((sk) => (
                <option key={sk.id} value={sk.id}>
                  {sk.name || '未命名技能'}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <button
          type="button"
          disabled={!selectedToAdd}
          onClick={() => {
            if (!selectedToAdd) return;
            commitIds([...selectedIds, selectedToAdd]);
            setSelectedToAdd('');
          }}
          className="px-2.5 py-1.5 rounded-lg border border-wb-border bg-wb-hover hover:bg-wb-hover-strong disabled:opacity-40 text-wb-ink-2 cursor-pointer whitespace-nowrap"
        >
          关联
        </button>
      </div>

      {(selectedIds.length > 0 || strayLegacyTags.length > 0) && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {selectedIds.map((id) => {
            const sk = skillById.get(id);
            return (
              <span
                key={id}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] ${
                  sk
                    ? 'bg-wb-well border-wb-border text-wb-ink-2'
                    : 'bg-wb-danger-soft border-wb-danger-border text-wb-danger-text'
                }`}
              >
                {sk ? (
                  <button
                    type="button"
                    onClick={() => onJumpToEntity('skills', sk.id)}
                    className="inline-flex items-center gap-1 hover:text-wb-accent-text cursor-pointer"
                  >
                    <span>{sk.name || sk.id}</span>
                    <span className="font-mono-tabular text-wb-muted">({id})</span>
                    <ExternalLink className="w-3 h-3 text-wb-accent-text" />
                  </button>
                ) : (
                  <span>{id} [缺失技能]</span>
                )}
                <button
                  type="button"
                  onClick={() => commitIds(selectedIds.filter((x) => x !== id))}
                  className="text-wb-muted hover:text-wb-danger-text cursor-pointer"
                  title="移除"
                >
                  ×
                </button>
              </span>
            );
          })}

          {strayLegacyTags.map((tag) => (
            <span
              key={`legacy_${tag}`}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-wb-accent-border bg-wb-accent-soft text-[11px] text-wb-accent-text"
            >
              <span>{tag}</span>
              {onRemoveLegacyTag && (
                <button
                  type="button"
                  onClick={() => onRemoveLegacyTag(tag)}
                  className="text-wb-accent-text hover:text-wb-danger-text cursor-pointer"
                  title="移除旧词条"
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

interface DetailSectionProps {
  collection: WorkbenchDatabaseCollectionKey;
  record: WorkbenchRecordBase;
  project: CthulhuAbyssProject;
  onPatch: (patch: Partial<WorkbenchRecordBase>) => void;
  onJumpToEntity: (collection: WorkbenchDatabaseCollectionKey, id: string) => void;
}

export const DatabaseEntityDetailSections: React.FC<DetailSectionProps> = ({
  collection,
  record,
  project,
  onPatch,
  onJumpToEntity,
}) => {
  switch (collection) {
    case 'characters': {
      const ch = record as CharacterRecord;
      const stats = ch.six_stats ?? {};
      const patchSixStat = (key: string, val: number | null) => {
        const { cha: legacyCha, ...restStats } = stats;
        const currentDiv = stats.div ?? legacyCha ?? null;
        onPatch({
          six_stats: {
            str: stats.str ?? null,
            dex: stats.dex ?? null,
            con: stats.con ?? null,
            int: stats.int ?? null,
            wis: stats.wis ?? null,
            ...restStats,
            div: currentDiv,
            [key]: val,
          },
        });
      };
      const startEquip = Array.isArray(ch.start_equipment) ? ch.start_equipment : [];
      const derivedStats = ch.base_stats ?? {};
      const patchDerivedStat = (
        k: keyof NonNullable<CharacterRecord['base_stats']>,
        v: number | null
      ) => {
        onPatch({
          base_stats: {
            ...derivedStats,
            [k]: v,
          },
        });
      };

      const roleVal = ch.role || 'ad_melee';
      const isLegacyRole = Boolean(ch.role && LEGACY_CA_ROLE_LABELS[ch.role]);
      const weaponVal = ch.weapon_type || 'melee_weapons';
      const isLegacyWeapon = Boolean(ch.weapon_type && LEGACY_CA_WEAPON_LABELS[ch.weapon_type]);
      const charAffinity = ch.affinity ?? {};
      const charResistance = ch.resistance ?? {};

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 @[768px]:grid-cols-3 gap-3 text-xs items-start">
            <label className="space-y-1 block">
              <span className="text-wb-muted">职能定位 (role)</span>
              <select
                value={roleVal}
                onChange={(e) => onPatch({ role: e.target.value as CaRoleType })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                {isLegacyRole && ch.role && (
                  <option value={ch.role}>{LEGACY_CA_ROLE_LABELS[ch.role]}</option>
                )}
                {CA_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">武器类型 (weapon_type)</span>
              <select
                value={weaponVal}
                onChange={(e) => {
                  const wt = e.target.value as CaWeaponType;
                  onPatch({ weapon_type: wt });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                {isLegacyWeapon && ch.weapon_type && (
                  <option value={ch.weapon_type}>{LEGACY_CA_WEAPON_LABELS[ch.weapon_type]}</option>
                )}
                {CA_WEAPON_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <IdReferencePicker
              label="专属神器 (artifact_id)"
              project={project}
              allowedCollections={['equipments']}
              multiple={false}
              value={ch.artifact_id ?? ch.exclusive_artifact_id ?? ''}
              onChange={(v) => {
                const str = String(v);
                onPatch({
                  artifact_id: str ? str : null,
                  exclusive_artifact_id: str,
                });
              }}
              onJumpToEntity={onJumpToEntity}
            />
          </div>

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-2.5">
            <div className="text-xs font-medium text-wb-ink-3">初始六维属性 (Stats)</div>
            <div className="grid grid-cols-2 @[640px]:grid-cols-6 gap-2">
              {(
                [
                  ['str', '力量 (STR / Strength)'],
                  ['con', '体质 (CON / Constitution)'],
                  ['int', '智力 (INT / Intelligence)'],
                  ['dex', '敏捷 (DEX / Dexterity)'],
                  ['wis', '智慧 (WIS / Wisdom)'],
                  ['div', '神眷 (DIV / Divinity)'],
                ] as const
              ).map(([k, label]) => (
                <NullableNumberInput
                  key={k}
                  label={label}
                  value={
                    k === 'div'
                      ? typeof stats.div === 'number'
                        ? stats.div
                        : typeof stats.cha === 'number'
                        ? stats.cha
                        : null
                      : typeof stats[k] === 'number'
                      ? (stats[k] as number)
                      : null
                  }
                  onChange={(v) => patchSixStat(k, v)}
                />
              ))}
            </div>
            <div className="grid grid-cols-2 @[640px]:grid-cols-6 gap-2 pt-2 border-t border-wb-border-subtle">
              <NullableNumberInput
                label="升级点数 (Attribute Points)"
                value={typeof ch.attribute_points === 'number' ? ch.attribute_points : null}
                onChange={(v) => onPatch({ attribute_points: v })}
              />
              <NullableNumberInput
                label="分配点数 (Flexible Points)"
                value={typeof ch.flexible_points === 'number' ? ch.flexible_points : null}
                onChange={(v) => onPatch({ flexible_points: v })}
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-wb-ink-3">基础属性 (Base_Stats)</span>
              {ch.base_stats && (
                <button
                  type="button"
                  onClick={() => onPatch({ base_stats: undefined })}
                  className="text-[11px] text-wb-muted hover:text-wb-danger-text cursor-pointer"
                >
                  移除基础属性对象 (Base_Stats)
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 @[640px]:grid-cols-4 gap-2">
              {(
                [
                  ['hp', '生命 (HP / Hit Points)'],
                  ['pp', '池量 (PP / Power Points)'],
                  ['physical_attack', '物理攻击 (Weapon Attack)'],
                  ['physical_defense', '物理防御 (Weapon Defense)'],
                  ['magic_attack', '魔法攻击 (Magic Attack)'],
                  ['magic_defense', '魔法防御 (Magic Defense)'],
                  ['element_affinity', '元素亲和 (Element Affinity)'],
                  ['element_resistance', '元素抗性 (Element Resistance)'],
                  ['accuracy', '命中 (Hit Rate)'],
                  ['evasion', '闪避 (Agility)'],
                  ['speed', '速度 (Speed)'],
                  ['sacred_scarab', '圣甲虫 (Sacred Scarab)'],
                  ['pyramid_energy', '金字塔能 (Pyramid Energy)'],
                  ['soul_penetration', '穿透伤害 (Soul Penetration)'],
                  ['damage_reduction', '伤害减免 (Damage Reduction)'],
                  ['critical_damage', '暴击伤害 (Critical Damage)'],
                ] as const
              ).map(([k, label]) => (
                <NullableNumberInput
                  key={k}
                  label={label}
                  value={typeof derivedStats[k] === 'number' ? derivedStats[k] : null}
                  onChange={(v) => patchDerivedStat(k, v)}
                />
              ))}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-3">
            <div className="space-y-2">
              <div className="text-xs font-medium text-wb-ink-3">亲和 (Affinity)</div>
              <div className="grid grid-cols-2 @[640px]:grid-cols-4 @[1024px]:grid-cols-7 gap-2">
                {CA_ELEMENT_OPTIONS.map((opt) => (
                  <NullableNumberInput
                    key={`char_aff_${opt.value}`}
                    label={opt.label}
                    value={typeof charAffinity[opt.value] === 'number' ? (charAffinity[opt.value] as number) : null}
                    onChange={(v) =>
                      onPatch({
                        affinity: {
                          ...charAffinity,
                          [opt.value]: v,
                        },
                      })
                    }
                  />
                ))}
              </div>
            </div>
            <div className="space-y-2 pt-1 border-t border-wb-border-subtle">
              <div className="text-xs font-medium text-wb-ink-3">抗性 (Resistance)</div>
              <div className="grid grid-cols-2 @[640px]:grid-cols-4 @[1024px]:grid-cols-7 gap-2">
                {CA_ELEMENT_OPTIONS.map((opt) => (
                  <NullableNumberInput
                    key={`char_res_${opt.value}`}
                    label={opt.label}
                    value={typeof charResistance[opt.value] === 'number' ? (charResistance[opt.value] as number) : null}
                    onChange={(v) =>
                      onPatch({
                        resistance: {
                          ...charResistance,
                          [opt.value]: v,
                        },
                      })
                    }
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
            <CharacterTraitSkillPicker
              label="角色特性 (Trait)"
              kind="trait"
              project={project}
              skillIds={ch.trait_skill_ids}
              legacyTextTags={ch.traits}
              onChangeSkillIds={(nextIds, names) => {
                onPatch({
                  trait_skill_ids: nextIds,
                  traits: names,
                });
              }}
              onRemoveLegacyTag={(tag) =>
                onPatch({
                  traits: (ch.traits ?? []).filter((t) => t !== tag),
                })
              }
              onJumpToEntity={onJumpToEntity}
            />
            <CharacterTraitSkillPicker
              label="角色神性 (Divine Trait)"
              kind="divine_trait"
              project={project}
              skillIds={ch.divine_trait_skill_ids}
              legacyTextTags={ch.divine_traits}
              onChangeSkillIds={(nextIds, names) => {
                onPatch({
                  divine_trait_skill_ids: nextIds,
                  divine_traits: names,
                });
              }}
              onRemoveLegacyTag={(tag) =>
                onPatch({
                  divine_traits: (ch.divine_traits ?? []).filter((t) => t !== tag),
                })
              }
              onJumpToEntity={onJumpToEntity}
            />
          </div>

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-wb-ink-3 font-medium">
                初始槽位装备 (start_equipment，支持空槽占位)
              </span>
              <button
                type="button"
                onClick={() =>
                  onPatch({
                    start_equipment: [...startEquip, { slot: 'weapon', item_id: null }],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong border border-wb-border text-wb-ink-2 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>添加初始槽位</span>
              </button>
            </div>
            {startEquip.length === 0 ? (
              <div className="text-[11px] text-wb-dim">未配置初始槽位装备 (start_equipment)</div>
            ) : (
              <div className="space-y-1.5">
                {startEquip.map((se, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <select
                      value={se.slot}
                      onChange={(e) => {
                        const next = startEquip.map((row, i) =>
                          i === idx ? { ...row, slot: e.target.value as CaSlotType } : row
                        );
                        onPatch({ start_equipment: next });
                      }}
                      className="col-span-4 px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink"
                    >
                      {CA_SLOT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={se.item_id ?? ''}
                      onChange={(e) => {
                        const val = e.target.value || null;
                        const next: CaStartEquipmentEntry[] = startEquip.map((row, i) =>
                          i === idx ? { ...row, item_id: val } : row
                        );
                        onPatch({
                          start_equipment: next,
                          starting_equipment_ids: next
                            .map((r) => r.item_id)
                            .filter((x): x is string => Boolean(x)),
                        });
                      }}
                      className="col-span-7 px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink"
                    >
                      <option value="">（待分配装备）</option>
                      {(project.databases.equipments ?? []).map((eq) => (
                        <option key={eq.id} value={eq.id}>
                          {eq.name || '未命名装备'}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const next = startEquip.filter((_, i) => i !== idx);
                        onPatch({ start_equipment: next.length > 0 ? next : undefined });
                      }}
                      className="col-span-1 flex justify-center p-1 text-wb-dim hover:text-wb-danger-text cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
            <IdReferencePicker
              label="初始携带装备 (starting_equipment_ids)"
              project={project}
              allowedCollections={['equipments']}
              multiple
              value={ch.starting_equipment_ids}
              onChange={(v) => onPatch({ starting_equipment_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
            <IdReferencePicker
              label="角色技能 (skill_ids)"
              project={project}
              allowedCollections={['skills']}
              multiple
              value={ch.skill_ids}
              onChange={(v) => onPatch({ skill_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-wb-muted">背景故事 / 简介 (bio · 与 background 同步)</span>
            <textarea
              rows={3}
              value={ch.bio ?? ch.background ?? ''}
              placeholder="待补充角色背景设定..."
              onChange={(e) => onPatch({ bio: e.target.value, background: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border text-wb-ink resize-y"
            />
          </label>
        </div>
      );
    }

    case 'classes': {
      const cls = record as ClassRecord;
      const roleVal = cls.role || 'ad_melee';
      const isLegacyRole = Boolean(cls.role && LEGACY_CA_ROLE_LABELS[cls.role]);
      const weaponTypes = Array.isArray(cls.weapon_types) ? cls.weapon_types : [];
      const knownWeaponValues = new Set(CA_WEAPON_TYPE_OPTIONS.map((o) => o.value));
      const legacyWeapons = weaponTypes.filter((wt) => !knownWeaponValues.has(wt));

      const toggleWeaponType = (wt: CaWeaponType) => {
        const exists = weaponTypes.includes(wt);
        const next = exists ? weaponTypes.filter((x) => x !== wt) : [...weaponTypes, wt];
        onPatch({
          weapon_types: next,
          allowed_equipment_tags: [...next],
        });
      };

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3 text-xs items-start">
            <label className="space-y-1 block">
              <span className="text-wb-muted">职能定位 (role)</span>
              <select
                value={roleVal}
                onChange={(e) => {
                  const nextRole = e.target.value as CaRoleType;
                  onPatch({
                    role: nextRole,
                    role_positioning: nextRole,
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                {isLegacyRole && cls.role && (
                  <option value={cls.role}>{LEGACY_CA_ROLE_LABELS[cls.role]}</option>
                )}
                {CA_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">职业定位标识 (role_positioning)</span>
              <input
                type="text"
                value={cls.role_positioning ?? ''}
                placeholder="例如：物理近战 / 前排承伤"
                onChange={(e) => onPatch({ role_positioning: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              />
            </label>
          </div>

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-wb-ink-3 font-medium">
                可用武器类型 (weapon_types，至少 1 项)
              </span>
              <span className="text-[11px] font-mono-tabular text-wb-dim">
                已选 {weaponTypes.length} 项
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {CA_WEAPON_TYPE_OPTIONS.map((opt) => {
                const active = weaponTypes.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleWeaponType(opt.value)}
                    className={`px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-wb-accent-soft border-wb-accent-border text-wb-accent-text font-medium'
                        : 'bg-wb-well border-wb-border text-wb-ink-3 hover:border-wb-border-strong'
                    }`}
                  >
                    {opt.label} ({opt.value})
                  </button>
                );
              })}
              {legacyWeapons.map((wt) => (
                <button
                  key={wt}
                  type="button"
                  onClick={() => toggleWeaponType(wt)}
                  className="px-3 py-1.5 rounded-lg border border-wb-accent-border bg-wb-accent-soft text-wb-accent-text text-xs cursor-pointer"
                  title="点击移除旧版武器类型标记"
                >
                  {LEGACY_CA_WEAPON_LABELS[wt] ?? wt} ({wt}) ×
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
            <IdReferencePicker
              label="职业技能 (skill_ids)"
              project={project}
              allowedCollections={['skills']}
              multiple
              value={cls.skill_ids}
              onChange={(v) => onPatch({ skill_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
            <StringListInput
              label="武器限制补充说明 (weapon_restrictions)"
              values={cls.weapon_restrictions}
              placeholder="输入限制说明后按回车添加"
              onChange={(vals) => onPatch({ weapon_restrictions: vals })}
            />
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-wb-muted">职业描述 (description)</span>
            <textarea
              rows={3}
              value={cls.description ?? ''}
              placeholder="填写职业特性、战斗定位与玩法说明..."
              onChange={(e) => onPatch({ description: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border text-wb-ink resize-y"
            />
          </label>
        </div>
      );
    }

    case 'monsters': {
      const mon = record as MonsterRecord;
      const dropConfigs = Array.isArray(mon.drop_configs) ? mon.drop_configs : [];
      const lootOptions = [
        ...(project.databases.items ?? []),
        ...(project.databases.equipments ?? []),
        ...(project.databases.materials ?? []),
      ];

      const updateDropConfig = (idx: number, patch: Partial<MonsterDropConfig>) => {
        const next = dropConfigs.map((d, i) => (i === idx ? { ...d, ...patch } : d));
        const idsFromCfg = next.map((d) => d.item_id).filter(Boolean);
        const mergedIds = Array.from(new Set([...(mon.drop_item_ids ?? []), ...idsFromCfg]));
        onPatch({ drop_configs: next, drop_item_ids: mergedIds });
      };

      const addDropConfig = () => {
        const next: MonsterDropConfig[] = [
          ...dropConfigs,
          { item_id: '', drop_rate: null, quantity: '1', condition: '' },
        ];
        onPatch({ drop_configs: next });
      };

      const removeDropConfig = (idx: number) => {
        onPatch({ drop_configs: dropConfigs.filter((_, i) => i !== idx) });
      };

      return (
        <div className="space-y-4">
          {/* 3D 模型与色调纯显示行 */}
          <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-lg bg-wb-bar border border-wb-border text-xs">
            <span
              className="w-5 h-5 rounded border border-wb-border-strong shrink-0"
              style={getSwatchBackgroundStyle(mon.tint_color || '#22c55e')}
            />
            <div>
              <div className="text-wb-ink-2 font-medium">
                3D 模型：{mon.model_id || 'slime'}
              </div>
              <div className="text-[11px] font-mono-tabular text-wb-muted">
                色调：{isRainbowTint(mon.tint_color || '') ? '彩色 (rainbow)' : mon.tint_color || '#22c55e'}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-wb-accent-text font-semibold">
                CA 数据契约数值与分级（difficulty_band 为 4–95 难度评分，非 tier 也非 1–10 档位）
              </span>
            </div>

            <div className="grid grid-cols-2 @[640px]:grid-cols-4 gap-3">
              <label className="space-y-1 block">
                <span className="text-wb-muted">区域编号 (region · 1–5)</span>
                <select
                  value={typeof mon.region === 'number' ? String(mon.region) : '1'}
                  onChange={(e) => onPatch({ region: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink font-mono-tabular"
                >
                  {[1, 2, 3, 4, 5].map((r) => (
                    <option key={r} value={String(r)}>
                      第 {r} 区域
                    </option>
                  ))}
                </select>
              </label>

              <NullableNumberInput
                label="难度评分 (difficulty_band · 4–95)"
                min={1}
                value={typeof mon.difficulty_band === 'number' ? mon.difficulty_band : null}
                onChange={(v) =>
                  onPatch({
                    difficulty_band: v === null ? undefined : Math.max(1, Math.min(100, Math.round(v))),
                  })
                }
              />

              <label className="space-y-1 block">
                <span className="text-wb-muted">怪物阶级 (tier)</span>
                <select
                  value={mon.tier ?? ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    const nextTier: CaMonsterTier =
                      v === 'normal' || v === 'elite' || v === 'boss' ? v : null;
                    onPatch({
                      tier: nextTier,
                      category: nextTier === 'boss' ? 'boss' : nextTier === 'elite' ? 'elite' : 'minion',
                      is_boss: nextTier === 'boss',
                    });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
                >
                  <option value="">（未区分常规怪）</option>
                  <option value="normal">普通</option>
                  <option value="elite">精英</option>
                  <option value="boss">首领</option>
                </select>
              </label>

              <label className="flex items-center gap-2 pt-5 text-wb-ink-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(mon.is_boss)}
                  onChange={(e) =>
                    onPatch({
                      is_boss: e.target.checked,
                      tier: e.target.checked ? 'boss' : mon.tier === 'boss' ? 'elite' : mon.tier,
                      category: e.target.checked ? 'boss' : mon.category === 'boss' ? 'elite' : mon.category,
                    })
                  }
                />
                <span>标记为区域首领 (is_boss)</span>
              </label>
            </div>

            <div className="grid grid-cols-2 @[640px]:grid-cols-7 gap-2">
              <NullableNumberInput
                label="生命档位 (HP · 1–10)"
                min={1}
                value={mon.hp_grade}
                onChange={(v) =>
                  onPatch({ hp_grade: v === null ? undefined : Math.max(1, Math.min(10, Math.round(v))) })
                }
              />
              <NullableNumberInput
                label="物攻档 (1–10)"
                min={1}
                value={mon.patk_grade}
                onChange={(v) =>
                  onPatch({ patk_grade: v === null ? undefined : Math.max(1, Math.min(10, Math.round(v))) })
                }
              />
              <NullableNumberInput
                label="物防档 (1–10)"
                min={1}
                value={mon.pdef_grade}
                onChange={(v) =>
                  onPatch({ pdef_grade: v === null ? undefined : Math.max(1, Math.min(10, Math.round(v))) })
                }
              />
              <NullableNumberInput
                label="魔防档 (1–10)"
                min={1}
                value={mon.mdef_grade}
                onChange={(v) =>
                  onPatch({ mdef_grade: v === null ? undefined : Math.max(1, Math.min(10, Math.round(v))) })
                }
              />
              <NullableNumberInput
                label="速度 (Speed)"
                min={0}
                value={mon.speed}
                onChange={(v) => onPatch({ speed: v })}
              />
              <NullableNumberInput
                label="命中 (Hit Rate)"
                min={0}
                value={mon.accuracy}
                onChange={(v) => onPatch({ accuracy: v === null ? undefined : v })}
              />
              <NullableNumberInput
                label="闪避 (Agility · 0–50)"
                min={0}
                value={mon.evasion}
                onChange={(v) =>
                  onPatch({ evasion: v === null ? undefined : Math.max(0, Math.min(50, v)) })
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
            <ElementMapEditor
              title="元素亲和 (Element Affinity · 0–10)"
              mode="affinity"
              value={mon.affinity}
              min={0}
              max={10}
              onChange={(next) => onPatch({ affinity: next })}
            />
            <ElementMapEditor
              title="元素抗性 (Element Resistance · 0–100)"
              mode="resistance"
              value={mon.resistance}
              min={0}
              max={100}
              onChange={(next) => onPatch({ resistance: next })}
            />
          </div>

          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
            <StringListInput
              label="怪物特质标签 (Trait)"
              values={mon.traits}
              placeholder="如：无心、多段攻击、免疫毒"
              onChange={(next) => onPatch({ traits: next })}
            />
            <StringListInput
              label="阶段机制说明 (phases)"
              values={mon.phases}
              placeholder="如：P1 50%以上正常 / P2 狂暴"
              onChange={(next) => onPatch({ phases: next })}
            />
          </div>

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-2.5">
            <div className="text-xs font-medium text-wb-ink-3">旧版直填战斗数值 (可选，留空 = 待定)</div>
            <div className="grid grid-cols-2 @[640px]:grid-cols-4 gap-2">
              <NullableNumberInput label="等级 (Lv)" value={mon.level} onChange={(v) => onPatch({ level: v })} />
              <NullableNumberInput label="生命 (HP / Hit Points)" value={mon.hp} onChange={(v) => onPatch({ hp: v })} />
              <NullableNumberInput label="池量 (PP)" value={mon.pp} onChange={(v) => onPatch({ pp: v })} />
              <NullableNumberInput label="物理攻击 (Weapon Attack)" value={mon.atk} onChange={(v) => onPatch({ atk: v })} />
              <NullableNumberInput label="物理防御 (Weapon Defense)" value={mon.def} onChange={(v) => onPatch({ def: v })} />
              <NullableNumberInput label="魔法攻击 (Magic Attack)" value={mon.magic_attack} onChange={(v) => onPatch({ magic_attack: v })} />
              <NullableNumberInput label="魔法防御 (Magic Defense)" value={mon.magic_defense} onChange={(v) => onPatch({ magic_defense: v })} />
              <NullableNumberInput label="金币 (Gold)" value={mon.gold} onChange={(v) => onPatch({ gold: v })} />
            </div>
          </div>

          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
            <IdReferencePicker
              label="怪物技能 (skill_ids)"
              project={project}
              allowedCollections={['skills']}
              multiple
              value={mon.skill_ids}
              onChange={(v) => onPatch({ skill_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
            <IdReferencePicker
              label="常驻状态 (buff_ids)"
              project={project}
              allowedCollections={['buffs']}
              multiple
              value={mon.buff_ids}
              onChange={(v) => onPatch({ buff_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
          </div>

          <IdReferencePicker
            label="掉落物快捷引用 (drop_item_ids)"
            project={project}
            allowedCollections={['items', 'equipments', 'materials']}
            multiple
            value={mon.drop_item_ids}
            onChange={(v) => onPatch({ drop_item_ids: Array.isArray(v) ? v : [] })}
            onJumpToEntity={onJumpToEntity}
          />

          {/* 结构化掉落率与数量配置 */}
          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-wb-ink-3 font-medium">结构化掉落配置 (drop_configs)</span>
              <button
                type="button"
                onClick={addDropConfig}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong border border-wb-border text-wb-ink-2 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>添加掉落条</span>
              </button>
            </div>
            {dropConfigs.length === 0 ? (
              <div className="text-[11px] text-wb-dim">暂无概率/条件级掉落明细</div>
            ) : (
              <div className="space-y-1.5">
                {dropConfigs.map((cfg, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <select
                      value={cfg.item_id}
                      onChange={(e) => updateDropConfig(idx, { item_id: e.target.value })}
                      className="col-span-5 px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink"
                    >
                      <option value="">选择掉落物...</option>
                      {lootOptions.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name || '未命名物品'}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={cfg.drop_rate ?? ''}
                      placeholder="掉率(如 0.25/待定)"
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        const num = Number(raw);
                        updateDropConfig(idx, {
                          drop_rate: raw === '' ? null : Number.isFinite(num) ? num : raw,
                        });
                      }}
                      className="col-span-3 px-2 py-1 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
                    />
                    <input
                      type="text"
                      value={cfg.quantity ?? ''}
                      placeholder="数量(如 1~2)"
                      onChange={(e) => updateDropConfig(idx, { quantity: e.target.value })}
                      className="col-span-2 px-2 py-1 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
                    />
                    <input
                      type="text"
                      value={cfg.condition ?? ''}
                      placeholder="条件"
                      onChange={(e) => updateDropConfig(idx, { condition: e.target.value })}
                      className="col-span-1 px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink"
                    />
                    <button
                      type="button"
                      onClick={() => removeDropConfig(idx)}
                      className="col-span-1 flex justify-center p-1 text-wb-dim hover:text-wb-danger-text cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <FloorReferencePicker
            label="设计出现楼层 (floor_ids)"
            project={project}
            value={mon.floor_ids}
            onChange={(next) => onPatch({ floor_ids: next })}
          />

          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-wb-muted">AI / 行为规则 (ai · 与 behavior_rules 同步)</span>
              <textarea
                rows={2}
                value={mon.ai ?? mon.behavior_rules ?? ''}
                placeholder="记录行为模式、先手判定或特殊机制..."
                onChange={(e) => onPatch({ ai: e.target.value, behavior_rules: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">实力感知 / 威胁提示 (power_perception)</span>
              <textarea
                rows={2}
                value={mon.power_perception ?? ''}
                placeholder="记录显血/实力感知提示语或威胁等级..."
                onChange={(e) => onPatch({ power_perception: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              />
            </label>
          </div>

          <label className="space-y-1 block text-xs">
            <span className="text-wb-muted">图鉴档案 (codex_info)</span>
            <textarea
              rows={2}
              value={mon.codex_info ?? ''}
              placeholder="怪物图鉴文案（未定可留空）..."
              onChange={(e) => onPatch({ codex_info: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
            />
          </label>
        </div>
      );
    }

    case 'equipments': {
      const eq = record as EquipmentRecord;
      const effects = Array.isArray(eq.special_effects) ? eq.special_effects : [];
      const equippable = getEquippableActorsForEquipment(project, eq);

      const updateEffect = (idx: number, patch: Partial<ExtensibleEffectEntry>) => {
        const next = effects.map((ef, i) => (i === idx ? { ...ef, ...patch } : ef));
        onPatch({ special_effects: next });
      };

      const isAccessory =
        eq.equipment_kind === 'accessory' ||
        eq.slot === 'ring' ||
        eq.slot === 'amulet' ||
        eq.slot === 'collar';
      const isWeapon = !isAccessory && (eq.equipment_kind === 'weapon' || eq.slot === 'weapon');

      const qualityOptions = isAccessory ? ACCESSORY_QUALITY_OPTIONS : EQUIPMENT_QUALITY_OPTIONS;
      const resolvedQuality: CaQualityType = isAccessory
        ? eq.quality === 'excellent' || eq.quality === 'epic' || eq.quality === 'artifact'
          ? eq.quality
          : 'excellent'
        : eq.quality || 'common';
      const isEpic = resolvedQuality === 'epic';
      const baseRows = resolveEquipmentStatRows(eq.base_stat_modifiers, eq.base_stats);
      const quenchingMod = isEpic ? eq.quenching_stat_modifier ?? null : null;
      const quenchingExternalUsed = quenchingMod?.stat ? [quenchingMod.stat] : [];
      const baseUsedSet = new Set(baseRows.map((r) => r.stat));
      const quenchingSelectableStats = EQUIPMENT_STAT_OPTIONS.filter(
        (stat) => (quenchingMod && stat === quenchingMod.stat) || !baseUsedSet.has(stat)
      );

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 @[640px]:grid-cols-5 gap-2.5 text-xs">
            <label className="space-y-1 block">
              <span className="text-wb-muted">装备大类 (equipment_kind)</span>
              <select
                value={eq.equipment_kind || (isAccessory ? 'accessory' : isWeapon ? 'weapon' : 'armor')}
                onChange={(e) => {
                  const kind = e.target.value;
                  const nextQuality =
                    kind === 'accessory' &&
                    eq.quality !== 'excellent' &&
                    eq.quality !== 'epic' &&
                    eq.quality !== 'artifact'
                      ? ('excellent' as CaQualityType)
                      : eq.quality;
                  onPatch({
                    equipment_kind: kind,
                    slot:
                      kind === 'weapon'
                        ? 'weapon'
                        : kind === 'accessory'
                        ? 'ring'
                        : 'top',
                    ...(nextQuality ? { quality: nextQuality } : {}),
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                <option value="weapon">武器</option>
                <option value="armor">防具</option>
                <option value="accessory">饰品</option>
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">部位槽位 (slot)</span>
              <select
                value={eq.slot ?? 'weapon'}
                onChange={(e) => {
                  const sl = e.target.value as CaSlotType;
                  const nextKind =
                    sl === 'weapon'
                      ? 'weapon'
                      : sl === 'ring' || sl === 'amulet' || sl === 'collar'
                      ? 'accessory'
                      : 'armor';
                  const nextQuality =
                    nextKind === 'accessory' &&
                    eq.quality !== 'excellent' &&
                    eq.quality !== 'epic' &&
                    eq.quality !== 'artifact'
                      ? ('excellent' as CaQualityType)
                      : eq.quality;
                  onPatch({
                    slot: sl,
                    equipment_kind: nextKind,
                    ...(nextQuality ? { quality: nextQuality } : {}),
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                {CA_SLOT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">武器类型 (weapon_type)</span>
              <select
                disabled={!isWeapon}
                value={eq.weapon_type ?? ''}
                onChange={(e) =>
                  onPatch({ weapon_type: (e.target.value || undefined) as CaWeaponType | undefined })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink disabled:opacity-40"
              >
                <option value="">（非武器/未定）</option>
                {eq.weapon_type && LEGACY_CA_WEAPON_LABELS[eq.weapon_type] && (
                  <option value={eq.weapon_type}>
                    {LEGACY_CA_WEAPON_LABELS[eq.weapon_type]}
                  </option>
                )}
                {CA_WEAPON_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">品质 (quality)</span>
              <select
                value={resolvedQuality}
                onChange={(e) =>
                  onPatch({
                    quality: e.target.value as CaQualityType,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                {eq.quality === 'legendary' && !isAccessory && (
                  <option value="legendary">传说（旧）</option>
                )}
                {qualityOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">颜色稀有度 (rarity)</span>
              <input
                type="text"
                value={eq.rarity ?? ''}
                placeholder="如 灰/绿/蓝/紫/金/彩"
                onChange={(e) => onPatch({ rarity: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              />
            </label>
          </div>

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border">
            <EquipmentBaseStatsEditor
              title="基础属性 (Base_Stats)"
              modifiers={eq.base_stat_modifiers}
              legacyBaseStats={eq.base_stats}
              maxRows={getEquipmentMaxBaseStatCount(resolvedQuality)}
              externalUsedStats={quenchingExternalUsed}
              onChange={(nextModifiers, nextBaseStats) =>
                onPatch({
                  base_stat_modifiers: nextModifiers,
                  base_stats: nextBaseStats,
                })
              }
            />
          </div>

          {/* 可扩展特殊效果条目 */}
          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-wb-ink-3 font-medium">
                可扩展特殊效果 (special_effects)
              </span>
              <button
                type="button"
                onClick={() =>
                  onPatch({
                    special_effects: [
                      ...effects,
                      { effect_type: '', summary: '', status: 'tbd' },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong border border-wb-border text-wb-ink-2 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>新增效果</span>
              </button>
            </div>
            {effects.length === 0 ? (
              <div className="text-[11px] text-wb-dim">暂无特殊效果条目</div>
            ) : (
              <div className="space-y-2">
                {effects.map((ef, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-1.5 items-center p-2 rounded bg-wb-well border border-wb-border"
                  >
                    <input
                      type="text"
                      value={ef.effect_type}
                      placeholder="效果类型键名"
                      onChange={(e) => updateEffect(idx, { effect_type: e.target.value })}
                      className="col-span-3 px-2 py-1 rounded bg-wb-panel border border-wb-border font-mono-tabular text-wb-accent-text"
                    />
                    <input
                      type="text"
                      value={ef.summary}
                      placeholder="效果描述（可待定）"
                      onChange={(e) => updateEffect(idx, { summary: e.target.value })}
                      className="col-span-6 px-2 py-1 rounded bg-wb-panel border border-wb-border text-wb-ink"
                    />
                    <select
                      value={ef.status ?? 'confirmed'}
                      onChange={(e) =>
                        updateEffect(idx, { status: e.target.value as 'confirmed' | 'tbd' })
                      }
                      className="col-span-2 px-1.5 py-1 rounded bg-wb-panel border border-wb-border text-wb-ink-2"
                    >
                      <option value="confirmed">已确定</option>
                      <option value="tbd">待定</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onPatch({ special_effects: effects.filter((_, i) => i !== idx) })
                      }
                      className="col-span-1 flex justify-center p-1 text-wb-dim hover:text-wb-danger-text cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border">
            <EquipmentForgingBonusesEditor
              quality={resolvedQuality}
              baseStatRows={baseRows}
              forgingBonuses={eq.forging_bonuses}
              onChange={(next) => onPatch({ forging_bonuses: next })}
            />
          </div>

          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
            <IdReferencePicker
              label="附带技能 (skill_ids)"
              project={project}
              allowedCollections={['skills']}
              multiple
              value={eq.skill_ids}
              onChange={(v) => onPatch({ skill_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
            <IdReferencePicker
              label="附带状态 (buff_ids)"
              project={project}
              allowedCollections={['buffs']}
              multiple
              value={eq.buff_ids}
              onChange={(v) => onPatch({ buff_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
          </div>

          {isEpic && (
            <div className="p-3 rounded-lg bg-wb-bar border border-wb-accent-border space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-wb-accent-text font-medium">
                  龙脉淬火-覆星烧刃 (quenching_stat_modifier)
                </span>
                <button
                  type="button"
                  disabled={Boolean(quenchingMod) || quenchingSelectableStats.length === 0}
                  onClick={() => {
                    if (quenchingMod) return;
                    const firstFree = quenchingSelectableStats[0];
                    if (!firstFree) return;
                    onPatch({
                      quenching_stat_modifier: {
                        stat: firstFree,
                        op: 'add',
                        value: '',
                      },
                    });
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded bg-wb-accent-soft hover:bg-wb-accent-soft disabled:opacity-45 border border-wb-accent-border text-wb-accent-text cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>龙脉淬火-覆星烧刃</span>
                </button>
              </div>

              {quenchingMod && (
                <div className="flex flex-wrap @[640px]:flex-nowrap items-center gap-1.5 p-1.5 rounded-lg bg-wb-well border border-wb-border">
                  <select
                    value={quenchingMod.stat}
                    onChange={(e) =>
                      onPatch({
                        quenching_stat_modifier: { ...quenchingMod, stat: e.target.value },
                      })
                    }
                    className="w-40 shrink-0 px-2 py-1 rounded bg-wb-panel border border-wb-border text-wb-accent-text font-medium"
                  >
                    {!(EQUIPMENT_STAT_OPTIONS as readonly string[]).includes(quenchingMod.stat) && (
                      <option value={quenchingMod.stat}>
                        {EQUIPMENT_STAT_DISPLAY_LABELS[quenchingMod.stat]?.zh ?? quenchingMod.stat}
                      </option>
                    )}
                    {quenchingSelectableStats.map((stat) => (
                      <option key={stat} value={stat}>
                        {EQUIPMENT_STAT_DISPLAY_LABELS[stat]?.zh ?? stat}
                      </option>
                    ))}
                  </select>

                  <select
                    value={quenchingMod.op}
                    onChange={(e) =>
                      onPatch({
                        quenching_stat_modifier: {
                          ...quenchingMod,
                          op: e.target.value === 'sub' ? 'sub' : 'add',
                        },
                      })
                    }
                    className={`w-20 shrink-0 px-2 py-1 rounded bg-wb-panel border border-wb-border font-medium ${
                      quenchingMod.op === 'sub' ? 'text-wb-danger-text' : 'text-wb-ok-text'
                    }`}
                  >
                    <option value="add">增加</option>
                    <option value="sub">减少</option>
                  </select>

                  <input
                    type="text"
                    value={quenchingMod.value}
                    placeholder="数值或百分比，如 45 或 5%"
                    onChange={(e) =>
                      onPatch({
                        quenching_stat_modifier: {
                          ...quenchingMod,
                          value: sanitizeStatMagnitudeInput(e.target.value),
                        },
                      })
                    }
                    className="flex-1 min-w-[110px] px-2 py-1 rounded bg-wb-panel border border-wb-border text-wb-ink font-mono-tabular focus:outline-none focus:border-wb-accent-border"
                  />

                  <button
                    type="button"
                    onClick={() => onPatch({ quenching_stat_modifier: null })}
                    title="移除淬火词条"
                    className="p-1 text-wb-dim hover:text-wb-danger-text cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-2 text-xs">
            <div className="text-wb-ink-3 font-medium">
              当前可装备该装备的角色（基于武器标签与专属绑定计算）
            </div>
            <div className="flex flex-wrap gap-1.5">
              {equippable.characters.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onJumpToEntity('characters', c.id)}
                  className="px-2 py-0.5 rounded bg-wb-well border border-wb-ok-border hover:border-wb-ok-border text-wb-ok-text cursor-pointer"
                >
                  角色: {c.name || c.id}
                </button>
              ))}
              {equippable.characters.length === 0 && (
                <span className="text-[11px] text-wb-dim">暂无匹配的可装备角色</span>
              )}
            </div>
          </div>
        </div>
      );
    }

    case 'skills': {
      const sk = record as SkillRecord;
      const isLv35 = Number(sk.learn_level) === 35;

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 @[768px]:grid-cols-3 gap-3">
            <label className="space-y-1 block text-xs">
              <span className="text-wb-muted">技能分类 (skill_kind)</span>
              <select
                value={sk.skill_kind || 'active'}
                onChange={(e) => onPatch({ skill_kind: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                <option value="active">常规技能</option>
                <option value="trait">特性</option>
                <option value="divine_trait">神性</option>
              </select>
            </label>
            <IdReferencePicker
              label="所属角色 (owner_character_id)"
              project={project}
              allowedCollections={['characters']}
              multiple={false}
              value={sk.owner_character_id ?? ''}
              onChange={(v) => onPatch({ owner_character_id: String(v) })}
              onJumpToEntity={onJumpToEntity}
            />
            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="space-y-1 block">
                <span className="text-wb-muted">习得等级 (learn_level)</span>
                <select
                  value={String(sk.learn_level ?? 1)}
                  onChange={(e) => {
                    const lv = Number(e.target.value);
                    if (lv === 35) {
                      onPatch({ learn_level: 35, max_level: 1, scarab_compatible: false });
                    } else {
                      onPatch({ learn_level: lv });
                    }
                  }}
                  className="w-full px-2 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink font-mono-tabular"
                >
                  {CA_LEARN_LEVELS.map((lv) => (
                    <option key={lv} value={String(lv)}>
                      第 {lv} 级
                    </option>
                  ))}
                </select>
              </label>
              <NullableNumberInput
                label="最大等级 (max_level · 1–10)"
                min={1}
                value={isLv35 ? 1 : sk.max_level ?? 1}
                onChange={(v) =>
                  onPatch({
                    max_level: isLv35 ? 1 : v === null ? 1 : Math.max(1, Math.min(10, Math.round(v))),
                  })
                }
              />
              <label className="space-y-1 block">
                <span className="text-wb-muted">元素 (element)</span>
                <select
                  value={sk.element ?? ''}
                  onChange={(e) =>
                    onPatch({ element: (e.target.value || undefined) as CaElementType | undefined })
                  }
                  className="w-full px-2 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
                >
                  <option value="">（无元素 / 省略）</option>
                  {CA_ELEMENT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.zh}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 p-3 rounded-lg bg-wb-bar border border-wb-border text-xs">
            <label className="flex items-center gap-2 text-wb-ink-2 cursor-pointer">
              <input
                type="checkbox"
                disabled={isLv35}
                checked={isLv35 ? false : Boolean(sk.scarab_compatible ?? true)}
                onChange={(e) => onPatch({ scarab_compatible: e.target.checked })}
              />
              <span>
                支持圣甲虫强化 (Sacred Scarab · scarab_compatible{isLv35 ? ' · 35级强制关闭' : ''})
              </span>
            </label>
            <label className="flex items-center gap-2 text-wb-ink-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(sk.aoe)}
                onChange={(e) => onPatch({ aoe: e.target.checked })}
              />
              <span>范围技能 (aoe)</span>
            </label>
          </div>

          <StringListInput
            label="CA 技能效果列表 (effects · 与 damage_or_heal 同步)"
            values={sk.effects}
            placeholder="输入技能机制或效果描述"
            onChange={(next) => onPatch({ effects: next, damage_or_heal: next.join('；') })}
          />

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border">
            <KeyValueMapEditor
              title="技能消耗映射 (cost，如 池量 (PP) / 生命 (HP) / 金字塔能 (Pyramid Energy))"
              mapValue={sk.cost as Record<string, unknown> | undefined}
              presetKeys={[
                { key: 'pp', label: '池量 (PP / Power Points)' },
                { key: 'hp', label: '生命 (HP / Hit Points)' },
                { key: 'pyramid_energy', label: '金字塔能 (Pyramid Energy)' },
                { key: 'sacred_scarab', label: '圣甲虫 (Sacred Scarab)' },
                { key: 'sanity', label: '理智消耗 (Sanity)' },
              ]}
              onChange={(next) => onPatch({ cost: next as Record<string, number | string | null> })}
            />
          </div>

          <div className="grid grid-cols-2 @[640px]:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-wb-muted">池量消耗摘要 (PP / pp_cost)</span>
              <input
                type="text"
                value={sk.pp_cost ?? ''}
                placeholder="数字或待定"
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === '') {
                    onPatch({ pp_cost: null });
                    return;
                  }
                  const n = Number(raw);
                  onPatch({ pp_cost: Number.isFinite(n) ? n : raw });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">目标类型 (target · 与 target_type 同步)</span>
              <input
                type="text"
                value={sk.target ?? sk.target_type ?? ''}
                placeholder="单体敌方 / 自身 / 全体友军"
                onChange={(e) => onPatch({ target: e.target.value, target_type: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">作用范围 (area_of_effect)</span>
              <input
                type="text"
                value={sk.area_of_effect ?? ''}
                placeholder="单格 / 十字 / 全场"
                onChange={(e) => onPatch({ area_of_effect: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              />
            </label>
          </div>

          <IdReferencePicker
            label="关联施加的状态 (Buff / Debuff / buff_ids)"
            project={project}
            allowedCollections={['buffs']}
            multiple
            value={sk.buff_ids}
            onChange={(v) => onPatch({ buff_ids: Array.isArray(v) ? v : [] })}
            onJumpToEntity={onJumpToEntity}
          />

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border">
            <KeyValueMapEditor
              title="结构化可扩展效果参数 (effect_params)"
              mapValue={sk.effect_params}
              presetKeys={[
                { key: 'multiplier', label: '倍率' },
                { key: 'cooldown', label: '冷却' },
                { key: 'element', label: '属性' },
              ]}
              onChange={(next) => onPatch({ effect_params: next })}
            />
          </div>
        </div>
      );
    }

    case 'buffs': {
      const bf = record as BuffRecord;
      const dur = bf.duration_spec ?? { unit: 'turn' as CaDurationUnit, value: null };
      const updateDur = (patch: Partial<NonNullable<BuffRecord['duration_spec']>>) => {
        const nextDur = { ...dur, ...patch };
        const disp = nextDur.note?.trim()
          ? `${nextDur.value ?? ''}${nextDur.unit} (${nextDur.note.trim()})`
          : nextDur.value === null
          ? nextDur.unit
          : `${nextDur.value} ${nextDur.unit}`;
        onPatch({ duration_spec: nextDur, duration: disp });
      };

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 @[640px]:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-wb-muted">状态类别 (category)</span>
              <select
                value={bf.category || 'buff'}
                onChange={(e) => {
                  const cat = e.target.value as CaBuffCategory;
                  onPatch({
                    category: cat,
                    polarity:
                      cat === 'abnormal_state'
                        ? 'debuff'
                        : cat === 'buff' || cat === 'abnormal_buff'
                        ? 'buff'
                        : 'neutral',
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                {CA_BUFF_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <NullableNumberInput
              label="层数上限 (stacks · null=不限)"
              min={1}
              value={bf.stacks ?? null}
              onChange={(v) => onPatch({ stacks: v })}
            />
            <label className="flex items-center gap-2 pt-5 text-wb-ink-2 cursor-pointer">
              <input
                type="checkbox"
                checked={bf.dispellable ?? true}
                onChange={(e) => onPatch({ dispellable: e.target.checked })}
              />
              <span>可驱散 (dispellable)</span>
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">极性 (polarity)</span>
              <select
                value={bf.polarity || 'buff'}
                onChange={(e) =>
                  onPatch({ polarity: e.target.value as 'buff' | 'debuff' | 'neutral' })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                <option value="buff">增益</option>
                <option value="debuff">减益</option>
                <option value="neutral">中性机制</option>
              </select>
            </label>
          </div>

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-2 text-xs">
            <div className="text-wb-ink-3 font-medium">结构化持续时间 (duration_spec)</div>
            <div className="grid grid-cols-1 @[640px]:grid-cols-3 gap-2.5">
              <label className="space-y-1 block">
                <span className="text-wb-muted">计时单位 (unit)</span>
                <select
                  value={dur.unit}
                  onChange={(e) => updateDur({ unit: e.target.value as CaDurationUnit })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
                >
                  {CA_DURATION_UNIT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <NullableNumberInput
                label="持续数值 (value · null=不固定)"
                min={0}
                value={dur.value ?? null}
                onChange={(v) => updateDur({ value: v })}
              />
              <label className="space-y-1 block">
                <span className="text-wb-muted">持续补充说明 (note)</span>
                <input
                  type="text"
                  value={dur.note ?? ''}
                  placeholder="可选备注，如：离开房间消失"
                  onChange={(e) => updateDur({ note: e.target.value || undefined })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
                />
              </label>
            </div>
          </div>

          <StringListInput
            label="CA 状态效果词条 (effects · 与 effect_summary 同步)"
            values={bf.effects}
            placeholder="输入每条效果文本"
            onChange={(next) => onPatch({ effects: next, effect_summary: next.join('；') })}
          />

          <label className="space-y-1 block text-xs">
            <span className="text-wb-muted">触发条件 (trigger · 与 trigger_condition 同步)</span>
            <input
              type="text"
              value={bf.trigger ?? bf.trigger_condition ?? ''}
              placeholder="回合末 / 受到攻击时 / 理智低于50%"
              onChange={(e) => onPatch({ trigger: e.target.value, trigger_condition: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
            />
          </label>

          <label className="space-y-1 block text-xs">
            <span className="text-wb-muted">状态效果描述原文 (effect_summary)</span>
            <textarea
              rows={2}
              value={bf.effect_summary ?? ''}
              placeholder="保留完整原始设定文案..."
              onChange={(e) => onPatch({ effect_summary: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
            />
          </label>
        </div>
      );
    }

    case 'items':
    case 'materials': {
      const isItem = collection === 'items';
      const it = record as ItemRecord;
      const mat = record as MaterialRecord;
      const categoryVal = (isItem ? it.category : mat.category) ?? '';
      const hasKnownCategory = ITEM_MATERIAL_CATEGORIES.some((c) => c.value === categoryVal);

      return (
        <div className="space-y-4">
          {isItem && (
            <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-lg bg-wb-bar border border-wb-border text-xs">
              <span
                className="w-5 h-5 rounded border border-wb-border-strong shrink-0"
                style={getSwatchBackgroundStyle(it.tint_color || '#facc15')}
              />
              <div>
                <div className="text-wb-ink-2 font-medium">
                  3D 模型：{it.model_id || 'pouch'} · 子类型：{it.item_subtype || 'misc'}
                </div>
                <div className="text-[11px] font-mono-tabular text-wb-muted">
                  色调：{isRainbowTint(it.tint_color || '') ? '彩色 (rainbow)' : it.tint_color || '#facc15'}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 @[640px]:grid-cols-5 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-wb-muted">统一分类 (category)</span>
              <select
                value={isItem ? categoryVal : 'material'}
                disabled={!isItem}
                onChange={(e) => onPatch({ category: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink disabled:opacity-60"
              >
                <option value="">（待定分类）</option>
                {!hasKnownCategory && categoryVal && (
                  <option value={categoryVal}>自定义分类</option>
                )}
                {ITEM_MATERIAL_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-wb-muted">品质 (quality)</span>
              <select
                value={(isItem ? it.quality : mat.quality) || 'common'}
                onChange={(e) =>
                  onPatch({ quality: e.target.value as CaQualityType })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                {CA_QUALITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-wb-muted">颜色稀有度 (rarity)</span>
              <input
                type="text"
                value={(isItem ? it.rarity : mat.rarity) ?? ''}
                placeholder="如 灰/绿/蓝/紫/金/彩"
                onChange={(e) => onPatch({ rarity: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              />
            </label>

            <NullableNumberInput
              label="堆叠上限 (stack_limit)"
              min={1}
              value={isItem ? it.stack_limit ?? 1 : mat.stack_limit ?? 1}
              onChange={(v) => onPatch({ stack_limit: v === null ? 1 : Math.max(1, Math.round(v)) })}
            />

            {!isItem ? (
              <label className="space-y-1 block">
                <span className="text-wb-muted">锻造材料线 (material_line)</span>
                <select
                  value={mat.material_line || 'weapon'}
                  onChange={(e) => onPatch({ material_line: e.target.value as CaMaterialLine })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
                >
                  {CA_MATERIAL_LINE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <NullableNumberInput
                label="金币价值 (gold_value)"
                min={0}
                value={it.gold_value ?? it.sell_price}
                onChange={(v) => onPatch({ gold_value: v, sell_price: v })}
              />
            )}
          </div>

          <div className="grid grid-cols-1 @[640px]:grid-cols-3 gap-3 text-xs items-end">
            {!isItem && (
              <NullableNumberInput
                label="金币价值 (gold_value)"
                min={0}
                value={mat.gold_value ?? mat.sell_price}
                onChange={(v) => onPatch({ gold_value: v, sell_price: v })}
              />
            )}
            {isItem && (
              <>
                <label className="flex items-center gap-2 py-1.5 text-wb-ink-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(it.usable_in_battle)}
                    onChange={(e) => onPatch({ usable_in_battle: e.target.checked })}
                  />
                  <span>战斗中可用 (usable_in_battle)</span>
                </label>
                <label className="flex items-center gap-2 py-1.5 text-wb-ink-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(it.once_per_run)}
                    onChange={(e) => onPatch({ once_per_run: e.target.checked })}
                  />
                  <span>单次探索限用一次 (once_per_run)</span>
                </label>
              </>
            )}
            <label className="space-y-1 block">
              <span className="text-wb-muted">获取来源文本 (source · 与 sources 同步)</span>
              <input
                type="text"
                value={(isItem ? it.source ?? it.sources?.[0] : mat.source ?? mat.sources?.[0]) ?? ''}
                placeholder="如 宝箱、怪物掉落、商人购买"
                onChange={(e) =>
                  onPatch({
                    source: e.target.value,
                    sources: e.target.value.trim() ? [e.target.value.trim()] : [],
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              />
            </label>
          </div>

          <StringListInput
            label="CA 效果词条列表 (effects · 与 effect_description 同步)"
            values={isItem ? it.effects : mat.effects}
            placeholder="输入效果描述词条"
            onChange={(next) => onPatch({ effects: next, effect_description: next.join('；') })}
          />

          <label className="space-y-1 block text-xs">
            <span className="text-wb-muted">效果描述 (effect_description)</span>
            <textarea
              rows={2}
              value={(isItem ? it.effect_description : mat.effect_description) ?? ''}
              placeholder="详细效果与机制说明..."
              onChange={(e) => onPatch({ effect_description: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
            />
          </label>

          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
            <IdReferencePicker
              label="关联材料 / 合成前置 (related_material_ids)"
              project={project}
              allowedCollections={['materials', 'items']}
              multiple
              value={isItem ? it.related_material_ids : mat.related_material_ids}
              excludeId={record.id}
              onChange={(v) => onPatch({ related_material_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
            {isItem && (
              <IdReferencePicker
                label="触发状态 (Buff / buff_ids)"
                project={project}
                allowedCollections={['buffs']}
                multiple
                value={it.buff_ids}
                onChange={(v) => onPatch({ buff_ids: Array.isArray(v) ? v : [] })}
                onJumpToEntity={onJumpToEntity}
              />
            )}
          </div>

          {isItem && (
            <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-3 text-xs">
              <div className="text-wb-ink-3 font-medium">
                圣泉灌装与特殊容器规则关联（如雪花石膏瓶，直接引用圣泉，不重复写死恢复公式）
              </div>
              <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
                <IdReferencePicker
                  label="关联圣泉节点 (linked_spring_node_ids)"
                  project={project}
                  allowedCollections={['chests_and_nodes']}
                  multiple
                  value={it.linked_spring_node_ids}
                  onChange={(v) =>
                    onPatch({ linked_spring_node_ids: Array.isArray(v) ? v : [] })
                  }
                  onJumpToEntity={onJumpToEntity}
                />
                <div className="grid grid-cols-2 gap-2.5 items-end">
                  <NullableNumberInput
                    label="单次探索使用上限"
                    value={it.single_run_use_limit}
                    onChange={(v) => onPatch({ single_run_use_limit: v })}
                  />
                  <label className="flex items-center gap-2 py-1.5 text-wb-ink-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(it.reuses_target_recovery_rule)}
                      onChange={(e) =>
                        onPatch({ reuses_target_recovery_rule: e.target.checked })
                      }
                    />
                    <span>复用目标圣泉恢复规则</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border">
            <KeyValueMapEditor
              title="自定义扩展属性 (custom_attributes)"
              mapValue={isItem ? it.custom_attributes : mat.custom_attributes}
              onChange={(next) => onPatch({ custom_attributes: next })}
            />
          </div>
        </div>
      );
    }

    case 'chests_and_nodes': {
      const rn = record as ResourceNodeRecord;
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-lg bg-wb-bar border border-wb-border text-xs">
            <span
              className="w-5 h-5 rounded border border-wb-border-strong shrink-0"
              style={getSwatchBackgroundStyle(rn.tint_color || '#d97706')}
            />
            <div className="text-wb-ink-2">
              类型：{rn.node_kind || 'chest'} · 模型：{rn.model_id || 'chest'} · 色调：
              {isRainbowTint(rn.tint_color || '') ? '彩色 (rainbow)' : rn.tint_color || '#d97706'}
              {rn.node_kind === 'spring'
                ? ` · 圣泉类型：${rn.spring_kind || '未定'} · 恢复 ${rn.recovery_value ?? '待定'}${rn.recovery_unit === 'percent' ? '%' : ''}`
                : ` · 阶位：${rn.chest_tier || 'normal'}`}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-wb-bar border border-wb-border text-xs">
            <label className="flex items-center gap-2 text-wb-ink-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(rn.fixed)}
                onChange={(e) => onPatch({ fixed: e.target.checked })}
              />
              <span>固定内容宝箱 (fixed · 否则为随机掉落池)</span>
            </label>
            <label className="space-x-2 flex items-center text-wb-ink-2">
              <span className="text-wb-muted">宝箱品阶 (tier):</span>
              <select
                value={rn.chest_tier || 'normal'}
                onChange={(e) =>
                  onPatch({
                    chest_tier: e.target.value as ResourceNodeRecord['chest_tier'],
                    is_boss_reward: e.target.value === 'boss_red' || e.target.value === 'red',
                  })
                }
                className="px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink"
              >
                <option value="normal">普通</option>
                <option value="silver">白银</option>
                <option value="gold">黄金</option>
                <option value="rainbow">彩虹</option>
                <option value="boss_red">首领红箱</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 @[640px]:grid-cols-3 gap-3">
            <IdReferencePicker
              label="开启所需钥匙 (required_key_item_id)"
              project={project}
              allowedCollections={['items']}
              multiple={false}
              value={rn.required_key_item_id}
              onChange={(v) => onPatch({ required_key_item_id: String(v) })}
              onJumpToEntity={onJumpToEntity}
            />
            <NullableNumberInput
              label="固定金币 (fixed_gold)"
              value={rn.fixed_gold ?? rn.value}
              onChange={(v) => onPatch({ fixed_gold: v, value: v })}
            />
            <IdReferencePicker
              label="关联前置战斗遭遇 (linked_encounter_id)"
              project={project}
              allowedCollections={['encounters']}
              multiple={false}
              value={rn.linked_encounter_id}
              onChange={(v) => onPatch({ linked_encounter_id: String(v) })}
              onJumpToEntity={onJumpToEntity}
            />
          </div>

          <IdReferencePicker
            label="宝箱掉落物品列表 (contents / loot_item_ids)"
            project={project}
            allowedCollections={['items', 'equipments', 'materials']}
            multiple
            value={rn.loot_item_ids}
            onChange={(v) => onPatch({ loot_item_ids: Array.isArray(v) ? v : [] })}
            onJumpToEntity={onJumpToEntity}
          />

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border text-xs text-wb-ink-3 space-y-1">
            <div>
              结构化固定奖励：{(rn.fixed_rewards ?? []).length} 项 · 随机奖池：{(rn.random_loot_pool ?? []).length} 项 · 地图坐标点：{(rn.map_positions ?? []).length} 处
            </div>
            <div className="text-[11px] text-wb-muted">
              完整的 5 阶宝箱配置、随机奖池与伊西斯/努特圣泉规则可在顶部「遭遇与资源」工作台编辑。
            </div>
          </div>

          <FloorReferencePicker
            label="所属楼层 (floor_ids)"
            project={project}
            value={rn.floor_ids}
            onChange={(next) => onPatch({ floor_ids: next })}
          />
        </div>
      );
    }

    case 'altars': {
      const alt = record as AltarRecord;
      const tiersList: AltarTierConfig[] = [1, 2, 3, 4].map((tNum) => {
        const hit = (alt.tiers ?? []).find((t) => t.tier === tNum);
        return (
          hit ?? {
            tier: tNum as 1 | 2 | 3 | 4,
            effects: [],
            effect_summary: '',
            status: 'tbd',
          }
        );
      });
      const updateAltarTier = (tNum: 1 | 2 | 3 | 4, patch: Partial<AltarTierConfig>) => {
        const next = tiersList.map((row) => (row.tier === tNum ? { ...row, ...patch } : row));
        onPatch({ tiers: next });
      };

      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-lg bg-wb-bar border border-wb-border text-xs">
            <span
              className="w-5 h-5 rounded border border-wb-border-strong shrink-0"
              style={getSwatchBackgroundStyle(alt.tint_color || '#fcd34d')}
            />
            <div className="text-wb-ink-2">
              祭坛类型：{alt.altar_kind || 'blessing'} · 原型：{alt.altar_archetype || 'ren'} · 模型：{alt.model_id || 'altar_blessing'} · 色调：
              {isRainbowTint(alt.tint_color || '') ? '彩色 (rainbow)' : alt.tint_color || '#fcd34d'}
            </div>
          </div>

          <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-wb-muted">祭坛原型 (type / altar_archetype)</span>
              <select
                value={alt.altar_archetype || 'ren'}
                onChange={(e) => {
                  const arch = e.target.value as AltarArchetype;
                  const isCurse =
                    arch === 'ren' || arch === 'ka' || arch === 'isfet' || arch === 'apep';
                  onPatch({
                    altar_archetype: arch,
                    altar_kind: isCurse ? 'curse' : 'blessing',
                    model_id: isCurse ? 'altar_curse' : 'altar_blessing',
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                {CA_ALTAR_ARCHETYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">出现区域 (region 1–5 或 null)</span>
              <select
                value={alt.region === null || alt.region === undefined ? '' : String(alt.region)}
                onChange={(e) =>
                  onPatch({ region: e.target.value === '' ? null : Number(e.target.value) })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink font-mono-tabular"
              >
                <option value="">（跨区域或无固定区域）</option>
                {[1, 2, 3, 4, 5].map((r) => (
                  <option key={r} value={String(r)}>
                    第 {r} 区域
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* CA 4-tier matrix editor */}
          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-3 text-xs">
            <div className="text-wb-ink-3 font-medium">
              4 阶梯效果与代价 (effects_by_tier[1..4])
            </div>
            <div className="space-y-2.5">
              {tiersList.map((row) => (
                <div
                  key={row.tier}
                  className="p-2.5 rounded-lg bg-wb-well border border-wb-border space-y-2"
                >
                  <div className="font-mono-tabular text-wb-accent-text font-semibold">
                    第 {row.tier} 阶 (Tier {row.tier})
                  </div>
                  <StringListInput
                    label={`第 ${row.tier} 阶效果列表 (Tier ${row.tier} · effects)`}
                    values={row.effects}
                    placeholder="输入该阶梯祭坛效果"
                    onChange={(next) =>
                      updateAltarTier(row.tier, {
                        effects: next,
                        effect_summary: next.join('；'),
                      })
                    }
                  />
                  <StringListInput
                    label={`第 ${row.tier} 阶代价列表 (Tier ${row.tier} · cost · 可选)`}
                    values={row.cost}
                    placeholder="输入该阶梯祭坛代价（留空则可选省略）"
                    onChange={(next) =>
                      updateAltarTier(row.tier, {
                        cost: next.length > 0 ? next : undefined,
                        cost_summary: next.join('；'),
                      })
                    }
                  />
                </div>
              ))}
            </div>
          </div>

          <StringListInput
            label="祭坛规则说明 (rules · 与 rule_notes 同步)"
            values={alt.rules}
            placeholder="输入补充规则条文"
            onChange={(next) => onPatch({ rules: next, rule_notes: next.join('\n') })}
          />

          <div className="grid grid-cols-3 gap-2.5">
            <NullableNumberInput
              label="消耗金币 (cost_gold)"
              value={alt.cost_gold}
              onChange={(v) => onPatch({ cost_gold: v })}
            />
            <NullableNumberInput
              label="消耗生命 (cost_hp)"
              value={alt.cost_hp}
              onChange={(v) => onPatch({ cost_hp: v })}
            />
            <NullableNumberInput
              label="消耗理智 (cost_sanity)"
              value={alt.cost_sanity}
              onChange={(v) => onPatch({ cost_sanity: v })}
            />
          </div>

          <FloorReferencePicker
            label="出现楼层 (floor_ids)"
            project={project}
            value={alt.floor_ids}
            onChange={(next) => onPatch({ floor_ids: next })}
          />
        </div>
      );
    }

    case 'encounters': {
      const enc = record as EncounterRecord;
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 @[640px]:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-wb-muted">遭遇类别 (encounter_kind)</span>
              <select
                value={enc.encounter_kind || 'normal'}
                onChange={(e) =>
                  onPatch({
                    encounter_kind: e.target.value as EncounterRecord['encounter_kind'],
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                <option value="normal">常规遭遇</option>
                <option value="elite">精英遭遇</option>
                <option value="boss">首领战</option>
                <option value="ambush">伏击遭遇</option>
                <option value="event">剧情/事件战</option>
                <option value="other">其他</option>
              </select>
            </label>
            <div className="p-2.5 rounded-lg bg-wb-bar border border-wb-border">
              <div className="text-[11px] text-wb-muted">我方编队 / 敌方编队</div>
              <div className="text-wb-ink-2 font-mono-tabular mt-0.5">
                {(enc.ally_slots ?? []).length} 名我方 / {(enc.enemy_slots ?? []).length} 组敌方
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-wb-bar border border-wb-border">
              <div className="text-[11px] text-wb-muted">地图触发位置</div>
              <div className="text-wb-ink-2 font-mono-tabular mt-0.5">
                {enc.map_location?.floor_id || '未指定楼层'}
                {enc.map_location?.cell_coord
                  ? ` (${enc.map_location.cell_coord.row}, ${enc.map_location.cell_coord.col})`
                  : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-wb-bar border border-wb-border text-xs">
            <label className="flex items-center gap-2 text-wb-ink-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(enc.forced)}
                onChange={(e) => onPatch({ forced: e.target.checked })}
              />
              <span>强制触发战斗遭遇 (forced)</span>
            </label>
          </div>

          <StringListInput
            label="战后奖励说明 (rewards)"
            values={enc.contract_rewards}
            placeholder="输入奖励文本条目"
            onChange={(next) =>
              onPatch({
                contract_rewards: next,
                rewards: {
                  ...(enc.rewards ?? { reuse_monster_drops: true }),
                  notes: next.join('；'),
                },
              })
            }
          />

          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
            <IdReferencePicker
              label="我方全局初始状态 (Buff / ally_global_buff_ids)"
              project={project}
              allowedCollections={['buffs']}
              multiple
              value={enc.ally_global_buff_ids}
              onChange={(v) =>
                onPatch({ ally_global_buff_ids: Array.isArray(v) ? v : [] })
              }
              onJumpToEntity={onJumpToEntity}
            />
            <FloorReferencePicker
              label="关联楼层 (floor_ids)"
              project={project}
              value={enc.floor_ids}
              onChange={(next) => onPatch({ floor_ids: next })}
            />
          </div>

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border text-xs text-wb-muted">
            请前往顶部「遭遇与资源 → 战斗遭遇设计器」可视化配置 4 人站位、敌方编队、战斗规则、胜利奖励与结构化参考统计。
          </div>
        </div>
      );
    }

    case 'shops': {
      const sh = record as ShopRecord;
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-wb-muted">关联店主标识 (NPC / npc_id · ^[a-z0-9_]+$)</span>
              <input
                type="text"
                value={sh.npc_id ?? ''}
                placeholder="如 npc_khepri_merchant"
                onChange={(e) => onPatch({ npc_id: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">商店类型 (shop_kind)</span>
              <select
                value={sh.shop_kind || 'merchant'}
                onChange={(e) =>
                  onPatch({ shop_kind: e.target.value as ShopRecord['shop_kind'] })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                <option value="merchant">常规商人</option>
                <option value="blacksmith">锻造铁匠</option>
                <option value="apothecary">炼金药剂商</option>
                <option value="pyramid_trader">金字塔秘商</option>
                <option value="other">其他</option>
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">结算货币 (currency_kind)</span>
              <select
                value={sh.currency_kind || 'gold'}
                onChange={(e) =>
                  onPatch({
                    currency_kind: e.target.value as ShopRecord['currency_kind'],
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                <option value="gold">金币</option>
                <option value="item">指定道具代币</option>
                <option value="tbd">待定</option>
              </select>
            </label>
            <IdReferencePicker
              label="代币道具 (currency_item_id)"
              project={project}
              allowedCollections={['items']}
              multiple={false}
              value={sh.currency_item_id}
              onChange={(v) => onPatch({ currency_item_id: String(v) })}
              onJumpToEntity={onJumpToEntity}
            />
          </div>

          <FloorReferencePicker
            label="出现楼层 (floor_ids)"
            project={project}
            value={sh.floor_ids}
            onChange={(next) => onPatch({ floor_ids: next })}
          />

          <div className="p-3 rounded-lg bg-wb-bar border border-wb-border text-xs text-wb-muted">
            当前共上架 {(sh.goods ?? []).length} 件商品，可在「遭遇与资源 → 资源经济与商店」中编辑售价、限购与经济溯源关系。
          </div>
        </div>
      );
    }

    case 'quests':
    default: {
      const q = record as QuestRecord;
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 @[640px]:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-wb-muted">任务发布者标识 (giver_npc_id · ^[a-z0-9_]+$)</span>
              <input
                type="text"
                value={q.giver_npc_id ?? ''}
                placeholder="如 npc_scholar"
                onChange={(e) => onPatch({ giver_npc_id: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">出现区域 (region 1–5 可选)</span>
              <select
                value={q.region === null || q.region === undefined ? '' : String(q.region)}
                onChange={(e) =>
                  onPatch({ region: e.target.value === '' ? null : Number(e.target.value) })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink font-mono-tabular"
              >
                <option value="">（省略 / 未限定区域）</option>
                {[1, 2, 3, 4, 5].map((r) => (
                  <option key={r} value={String(r)}>
                    第 {r} 区域
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-wb-muted">任务 / 剧情分类 (quest_kind)</span>
              <select
                value={q.quest_kind || 'quest'}
                onChange={(e) => onPatch({ quest_kind: e.target.value as 'quest' | 'story' })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
              >
                <option value="quest">任务</option>
                <option value="story">剧情事件</option>
              </select>
            </label>
          </div>

          <StringListInput
            label="任务目标 (objectives)"
            values={q.objectives}
            placeholder="输入任务目标说明"
            onChange={(next) => onPatch({ objectives: next })}
          />

          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
            <StringListInput
              label="任务奖励文本 (rewards)"
              values={q.rewards}
              placeholder="输入奖励描述"
              onChange={(next) => onPatch({ rewards: next })}
            />
            <StringListInput
              label="失败条件 (failure_conditions)"
              values={q.failure_conditions}
              placeholder="输入失败条件"
              onChange={(next) => onPatch({ failure_conditions: next })}
            />
          </div>

          <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
            <IdReferencePicker
              label="前置任务 (prerequisite_quest_ids)"
              project={project}
              allowedCollections={['quests']}
              multiple
              excludeId={q.id}
              value={q.prerequisite_quest_ids}
              onChange={(v) => onPatch({ prerequisite_quest_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
            <IdReferencePicker
              label="目标怪物 (target_monster_ids)"
              project={project}
              allowedCollections={['monsters']}
              multiple
              value={q.target_monster_ids}
              onChange={(v) => onPatch({ target_monster_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
          </div>

          <IdReferencePicker
            label="奖励物品 (reward_item_ids)"
            project={project}
            allowedCollections={['items', 'equipments', 'materials']}
            multiple
            value={q.reward_item_ids}
            onChange={(v) => onPatch({ reward_item_ids: Array.isArray(v) ? v : [] })}
            onJumpToEntity={onJumpToEntity}
          />

          <FloorReferencePicker
            label="涉及楼层 (floor_ids)"
            project={project}
            value={q.floor_ids}
            onChange={(next) => onPatch({ floor_ids: next })}
          />
        </div>
      );
    }
  }
};

export const UnknownExtrasPanel: React.FC<{
  collection: WorkbenchDatabaseCollectionKey;
  record: WorkbenchRecordBase;
  onPatchUnknown: (key: string, val: unknown, remove?: boolean) => void;
}> = ({ collection, record, onPatchUnknown }) => {
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');
  const known = ENTITY_KNOWN_KEYS[collection];

  const extraEntries = Object.entries(record).filter(([k]) => !known.has(k));

  return (
    <div className="p-3 rounded-lg bg-wb-bar border border-wb-border space-y-2 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-wb-ink-3 font-medium">
          未知 / 自定义扩展字段保留区（{extraEntries.length} 个字段，导入导出原样无损保留）
        </span>
      </div>

      {extraEntries.length > 0 && (
        <div className="space-y-1.5">
          {extraEntries.map(([k, v]) => {
            const display =
              v === null || v === undefined
                ? ''
                : typeof v === 'object'
                ? JSON.stringify(v)
                : String(v);
            return (
              <div key={k} className="flex items-center gap-1.5">
                <span
                  className="w-36 shrink-0 font-mono-tabular text-[11px] text-cyan-300 truncate"
                  title={k}
                >
                  {k}
                </span>
                <input
                  type="text"
                  value={display}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (
                      (raw.startsWith('{') && raw.endsWith('}')) ||
                      (raw.startsWith('[') && raw.endsWith(']'))
                    ) {
                      try {
                        onPatchUnknown(k, JSON.parse(raw));
                        return;
                      } catch {
                        // fallback to string
                      }
                    }
                    onPatchUnknown(k, raw);
                  }}
                  className="flex-1 px-2 py-1 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
                />
                <button
                  type="button"
                  onClick={() => onPatchUnknown(k, undefined, true)}
                  className="p-1 text-wb-dim hover:text-wb-danger-text cursor-pointer"
                  title="移除该扩展键"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-1.5 pt-1">
        <input
          type="text"
          value={newKey}
          placeholder="新增扩展字段 key"
          onChange={(e) => setNewKey(e.target.value)}
          className="w-36 px-2 py-1 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
        />
        <input
          type="text"
          value={newVal}
          placeholder="扩展值（文本或 JSON）"
          onChange={(e) => setNewVal(e.target.value)}
          className="flex-1 px-2 py-1 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
        />
        <button
          type="button"
          disabled={!newKey.trim() || known.has(newKey.trim())}
          onClick={() => {
            const k = newKey.trim();
            if (!k || known.has(k)) return;
            onPatchUnknown(k, newVal);
            setNewKey('');
            setNewVal('');
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong disabled:opacity-40 text-wb-ink-2 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3 h-3" />
          <span>添加扩展键</span>
        </button>
      </div>
    </div>
  );
};
