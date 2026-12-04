import React, { useState } from 'react';
import { ExternalLink, Palette, Plus, Trash2 } from 'lucide-react';
import { getSwatchBackgroundStyle, isRainbowTint } from '../schema/magicTowerSchema';
import {
  AltarArchetype,
  AltarRecord,
  AltarTierConfig,
  BuffRecord,
  CaBandType,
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
  CraftMaterialRequirement,
  CthulhuAbyssProject,
  EncounterRecord,
  ENTITY_KNOWN_KEYS,
  EquipmentRecord,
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
  FloorReferencePicker,
  IdReferencePicker,
  KeyValueMapEditor,
  NullableNumberInput,
  StringListInput,
} from './DatabaseFieldWidgets';

export const ITEM_MATERIAL_CATEGORIES: Array<{ value: string; label: string }> = [
  { value: 'consumable', label: '消耗品 (consumable)' },
  { value: 'material', label: '材料 (material)' },
  { value: 'quest', label: '任务道具 (quest)' },
  { value: 'collectible', label: '收藏品 (collectible)' },
  { value: 'book', label: '书籍文献 (book)' },
  { value: 'antiquity', label: '古物/秘宝 (antiquity)' },
  { value: 'recovery', label: '回复道具 (recovery)' },
  { value: 'status_cure', label: '解除状态道具 (status_cure)' },
  { value: 'status_inflict', label: '施加状态道具 (status_inflict)' },
  { value: 'special', label: '特殊道具 (special)' },
  { value: 'misc', label: '杂物道具 (misc)' },
  { value: 'quest_item', label: '任务 / 剧情道具 (quest_item)' },
  { value: 'key', label: '钥匙 / 通行凭证 (key)' },
  { value: 'artifact', label: '角色专属神器 / 信物 (artifact)' },
  { value: 'weapon_material', label: '武器锻造材料 (weapon_material)' },
  { value: 'arcane_material', label: '秘法 / 仪式材料 (arcane_material)' },
  { value: 'legendary_material', label: '传说级材料 (legendary_material)' },
  { value: 'artifact_shard', label: '神器碎片 (artifact_shard)' },
];

const CA_ROLE_OPTIONS: Array<{ value: CaRoleType; label: string }> = [
  { value: 'melee_dps', label: '近战输出 (melee_dps)' },
  { value: 'ranged_dps', label: '远程输出 (ranged_dps)' },
  { value: 'magic_melee', label: '魔武近战 (magic_melee)' },
  { value: 'magic_ranged', label: '法术远程 (magic_ranged)' },
  { value: 'tank', label: '前排承伤 (tank)' },
  { value: 'healer', label: '治疗辅助 (healer)' },
  { value: 'control', label: '控制干扰 (control)' },
];

const CA_WEAPON_TYPE_OPTIONS: Array<{ value: CaWeaponType; label: string }> = [
  { value: 'blade', label: '刀剑/匕首 (blade)' },
  { value: 'bow', label: '弓弩/远程 (bow)' },
  { value: 'holy_weapon', label: '圣器 (holy_weapon)' },
  { value: 'holy_tome', label: '圣典/秘典 (holy_tome)' },
  { value: 'heavy', label: '重武器 (heavy)' },
];

const CA_QUALITY_OPTIONS: Array<{ value: CaQualityType; label: string }> = [
  { value: 'common', label: '凡品 (common)' },
  { value: 'fine', label: '优秀 (fine)' },
  { value: 'excellent', label: '精良 (excellent)' },
  { value: 'epic', label: '史诗 (epic)' },
  { value: 'legendary', label: '传说 (legendary)' },
  { value: 'artifact', label: '神器 (artifact)' },
];

const CA_SLOT_OPTIONS: Array<{ value: CaSlotType; label: string }> = [
  { value: 'weapon', label: '武器 (weapon)' },
  { value: 'head', label: '头部 (head)' },
  { value: 'top', label: '上衣 (top)' },
  { value: 'bottom', label: '下装 (bottom)' },
  { value: 'shoes', label: '鞋子 (shoes)' },
  { value: 'ring', label: '戒指 (ring)' },
  { value: 'amulet', label: '护符 (amulet)' },
  { value: 'collar', label: '项圈 (collar)' },
];

const CA_BAND_OPTIONS: Array<{ value: '' | NonNullable<CaBandType>; label: string }> = [
  { value: '', label: '未配置 / null' },
  { value: 'small', label: '小 (small)' },
  { value: 'medium', label: '中 (medium)' },
  { value: 'large', label: '大 (large)' },
  { value: 'extreme', label: '极大 (extreme)' },
];

const CA_ELEMENT_OPTIONS: Array<{ value: CaElementType; label: string }> = [
  { value: 'fire', label: '火 (fire)' },
  { value: 'ice', label: '冰 (ice)' },
  { value: 'thunder', label: '雷 (thunder)' },
  { value: 'wind', label: '风 (wind)' },
  { value: 'earth', label: '土 (earth)' },
  { value: 'light', label: '光 (light)' },
  { value: 'dark', label: '暗 (dark)' },
];

const CA_LEARN_LEVELS = [1, 5, 10, 15, 20, 25, 30, 35] as const;

const CA_BUFF_CATEGORY_OPTIONS: Array<{ value: CaBuffCategory; label: string }> = [
  { value: 'buff', label: '增益 (buff)' },
  { value: 'abnormal_buff', label: '异常增益 (abnormal_buff)' },
  { value: 'abnormal_state', label: '异常状态 (abnormal_state)' },
  { value: 'trait', label: '特质/常驻特性 (trait)' },
  { value: 'artifact_state', label: '神器状态 (artifact_state)' },
];

const CA_DURATION_UNIT_OPTIONS: Array<{ value: CaDurationUnit; label: string }> = [
  { value: 'turn', label: '回合 (turn)' },
  { value: 'minute', label: '分钟 (minute)' },
  { value: 'battle', label: '整场战斗 (battle)' },
  { value: 'until_leave', label: '离开金字塔前 (until_leave)' },
];

const CA_MATERIAL_LINE_OPTIONS: Array<{ value: CaMaterialLine; label: string }> = [
  { value: 'weapon', label: '常规武器线 (weapon)' },
  { value: 'weapon_special', label: '特殊武器线 (weapon_special)' },
  { value: 'armor', label: '防具线 (armor)' },
  { value: 'artifact', label: '神器线 (artifact)' },
];

const CA_ALTAR_ARCHETYPE_OPTIONS: Array<{ value: AltarArchetype; label: string }> = [
  { value: 'ren', label: '抹名祭坛 (ren)' },
  { value: 'ka', label: '卡祭坛 (ka)' },
  { value: 'isfet', label: '伊斯菲特祭坛 (isfet)' },
  { value: 'apep', label: '阿佩普祭坛 (apep)' },
  { value: 'texts', label: '金字塔铭文坛 (texts)' },
  { value: 'maat', label: '玛阿特祭坛 (maat)' },
  { value: 'hapi', label: '哈皮祭坛 (hapi)' },
  { value: 'khepri', label: '凯布利祭坛 (khepri)' },
  { value: 'bastet', label: '芭丝特祭坛 (bastet)' },
];

const ElementMapEditor: React.FC<{
  title: string;
  value: Partial<Record<CaElementType, number>> | undefined;
  min?: number;
  max?: number;
  onChange: (next: Partial<Record<CaElementType, number>>) => void;
}> = ({ title, value, min = 0, max = 100, onChange }) => {
  const obj: Partial<Record<CaElementType, number>> = value ?? {};
  const entries = Object.entries(obj) as Array<[CaElementType, number]>;
  const available = CA_ELEMENT_OPTIONS.filter((opt) => !(opt.value in obj));
  const [pick, setPick] = useState<CaElementType | ''>('');

  return (
    <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-slate-300 font-medium">{title}</span>
        <span className="text-[11px] text-slate-500 font-mono-tabular">
          {entries.length === 0 ? '空映射 {}' : `${entries.length} 元素`}
        </span>
      </div>
      {entries.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {entries.map(([el, num]) => {
            const label = CA_ELEMENT_OPTIONS.find((o) => o.value === el)?.label ?? el;
            return (
              <div
                key={el}
                className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#0a0d14] border border-white/12"
              >
                <span className="text-amber-300 font-mono-tabular shrink-0">{label}</span>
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
                  className="w-full min-w-0 px-1.5 py-0.5 rounded bg-[#111622] border border-white/10 font-mono-tabular text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...obj };
                    delete next[el];
                    onChange(next);
                  }}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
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
            className="flex-1 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-slate-100"
          >
            <option value="">添加元素键...</option>
            {available.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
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
            className="px-2.5 py-1 rounded border border-white/12 bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-200 cursor-pointer"
          >
            添加
          </button>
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
  onOpenQuick3DModal?: () => void;
}

export const DatabaseEntityDetailSections: React.FC<DetailSectionProps> = ({
  collection,
  record,
  project,
  onPatch,
  onJumpToEntity,
  onOpenQuick3DModal,
}) => {
  switch (collection) {
    case 'characters': {
      const ch = record as CharacterRecord;
      const stats = ch.six_stats ?? {};
      const patchSixStat = (key: string, val: number | null) => {
        onPatch({
          six_stats: {
            str: stats.str ?? null,
            dex: stats.dex ?? null,
            con: stats.con ?? null,
            int: stats.int ?? null,
            wis: stats.wis ?? null,
            cha: stats.cha ?? null,
            ...stats,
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

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">英文名 / 代称 (name_en)</span>
              <input
                type="text"
                value={ch.name_en ?? ''}
                placeholder="可选，如 Amara"
                onChange={(e) => onPatch({ name_en: e.target.value || undefined })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">CA 职能定位 (role)</span>
              <select
                value={ch.role || 'melee_dps'}
                onChange={(e) => onPatch({ role: e.target.value as CaRoleType })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                {CA_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">主武器类型 (weapon_type)</span>
              <select
                value={ch.weapon_type || 'blade'}
                onChange={(e) => {
                  const wt = e.target.value as CaWeaponType;
                  onPatch({ weapon_type: wt });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                {CA_WEAPON_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <IdReferencePicker
              label="所属职业 (class_id)"
              project={project}
              allowedCollections={['classes']}
              multiple={false}
              value={ch.class_id}
              onChange={(v) => onPatch({ class_id: String(v) })}
              onJumpToEntity={onJumpToEntity}
            />
            <IdReferencePicker
              label="专属神器 (artifact_id · 须为 weapons 中 quality=artifact)"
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

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2.5">
            <div className="text-xs font-medium text-slate-300">
              六维基础属性 stats (留空 = null 待定；dex 对应敏捷 agility，wis 对应感知 perception，cha 对应神性 divinity)
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {(
                [
                  ['str', '力量 strength'],
                  ['con', '体质 constitution'],
                  ['int', '智力 intelligence'],
                  ['dex', '敏捷 agility'],
                  ['wis', '感知 perception'],
                  ['cha', '神性 divinity'],
                ] as const
              ).map(([k, label]) => (
                <NullableNumberInput
                  key={k}
                  label={label}
                  value={typeof stats[k] === 'number' ? (stats[k] as number) : null}
                  onChange={(v) => patchSixStat(k, v)}
                />
              ))}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                初始衍生面板 (base_stats · 可选对象，留空项为 null)
              </span>
              {ch.base_stats && (
                <button
                  type="button"
                  onClick={() => onPatch({ base_stats: undefined })}
                  className="text-[11px] text-slate-400 hover:text-rose-300 cursor-pointer"
                >
                  移除 base_stats 对象
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {(
                [
                  ['physical_attack', '物攻 physical_attack'],
                  ['physical_defense', '物防 physical_defense'],
                  ['magic_attack', '魔攻 magic_attack'],
                  ['magic_defense', '魔防 magic_defense'],
                  ['element_affinity', '元素亲和 affinity'],
                  ['element_resistance', '元素抗性 resistance'],
                  ['accuracy', '命中 accuracy'],
                  ['evasion', '闪避 evasion'],
                  ['speed', '速度 speed'],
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

          <StringListInput
            label="角色特性标签 (traits)"
            values={ch.traits}
            placeholder="输入特性词条，如：先手暗杀、理智护盾"
            onChange={(next) => onPatch({ traits: next })}
          />

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-medium">
                初始槽位装备 (start_equipment，支持 item_id=null 占位)
              </span>
              <button
                type="button"
                onClick={() =>
                  onPatch({
                    start_equipment: [...startEquip, { slot: 'weapon', item_id: null }],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 border border-white/12 text-slate-200 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>添加初始槽位</span>
              </button>
            </div>
            {startEquip.length === 0 ? (
              <div className="text-[11px] text-slate-500">未配置 start_equipment（导出将省略该字段）</div>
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
                      className="col-span-4 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-slate-100"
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
                      className="col-span-7 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-slate-100"
                    >
                      <option value="">（null / 待分配装备）</option>
                      {(project.databases.equipments ?? []).map((eq) => (
                        <option key={eq.id} value={eq.id}>
                          {eq.name || eq.id} ({eq.id})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const next = startEquip.filter((_, i) => i !== idx);
                        onPatch({ start_equipment: next.length > 0 ? next : undefined });
                      }}
                      className="col-span-1 flex justify-center p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
            <span className="text-slate-400">背景故事 / 简介 (bio · 与 background 同步)</span>
            <textarea
              rows={3}
              value={ch.bio ?? ch.background ?? ''}
              placeholder="待补充角色背景设定..."
              onChange={(e) => onPatch({ bio: e.target.value, background: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100 resize-y"
            />
          </label>
        </div>
      );
    }

    case 'classes': {
      const cls = record as ClassRecord;
      const memberCharacters = (project.databases.characters ?? []).filter(
        (c) => c.class_id === cls.id
      );
      const selectedWeapons: CaWeaponType[] = Array.isArray(cls.weapon_types)
        ? cls.weapon_types
        : [];

      const toggleWeaponType = (wt: CaWeaponType) => {
        const has = selectedWeapons.includes(wt);
        const next = has
          ? selectedWeapons.filter((x) => x !== wt)
          : [...selectedWeapons, wt];
        onPatch({
          weapon_types: next,
          allowed_equipment_tags: next,
        });
      };

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="block space-y-1">
              <span className="text-slate-400">CA 职能定位 (role)</span>
              <select
                value={cls.role || 'melee_dps'}
                onChange={(e) =>
                  onPatch({
                    role: e.target.value as CaRoleType,
                    role_positioning: e.target.value,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                {CA_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">职业定位补充说明 (role_positioning)</span>
              <input
                type="text"
                value={cls.role_positioning ?? ''}
                placeholder="例如：前排承伤 / 秘术输出"
                onChange={(e) => onPatch({ role_positioning: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
          </div>

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2 text-xs">
            <div className="text-slate-300 font-medium">
              允许武器类型 (weapon_types · 契约要求至少选择 1 种)
            </div>
            <div className="flex flex-wrap gap-3">
              {CA_WEAPON_TYPE_OPTIONS.map((opt) => (
                <label key={opt.value} className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedWeapons.includes(opt.value)}
                    onChange={() => toggleWeaponType(opt.value)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <StringListInput
              label="允许装备 / 武器标签 (allowed_equipment_tags)"
              values={cls.allowed_equipment_tags}
              placeholder="输入标签"
              onChange={(next) => onPatch({ allowed_equipment_tags: next })}
            />
            <StringListInput
              label="武器限制说明 / 禁用标签 (weapon_restrictions)"
              values={cls.weapon_restrictions}
              placeholder="输入武器限制规则或类型"
              onChange={(next) => onPatch({ weapon_restrictions: next })}
            />
          </div>

          <IdReferencePicker
            label="职业技能树 / 绑定技能 (skill_ids)"
            project={project}
            allowedCollections={['skills']}
            multiple
            value={cls.skill_ids}
            onChange={(v) => onPatch({ skill_ids: Array.isArray(v) ? v : [] })}
            onJumpToEntity={onJumpToEntity}
          />

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10">
            <KeyValueMapEditor
              title="职业扩展属性 (class_attributes)"
              mapValue={cls.class_attributes as Record<string, unknown> | undefined}
              presetKeys={[
                { key: 'base_pp', label: '基础 PP' },
                { key: 'hit_die', label: '生命骰' },
                { key: 'primary_stat', label: '主属性' },
              ]}
              onChange={(next) =>
                onPatch({
                  class_attributes: next as Record<string, number | string | boolean | null>,
                })
              }
            />
          </div>

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2 text-xs">
            <div className="text-slate-300 font-medium">
              属于该职业的角色（{memberCharacters.length}）
            </div>
            {memberCharacters.length === 0 ? (
              <div className="text-slate-500 text-[11px]">暂无角色绑定到此职业 ID</div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {memberCharacters.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onJumpToEntity('characters', ch.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0a0d14] border border-white/12 hover:border-amber-400/50 text-slate-200 cursor-pointer"
                  >
                    <span>{ch.name || '未命名角色'}</span>
                    <span className="font-mono-tabular text-slate-400">({ch.id})</span>
                    <ExternalLink className="w-3 h-3 text-amber-400" />
                  </button>
                ))}
              </div>
            )}
          </div>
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
          {/* 3D 表现联动入口（复用第三批 DatabaseEntityModal） */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-[#0d111a] border border-white/10 text-xs">
            <div className="flex items-center gap-2.5">
              <span
                className="w-5 h-5 rounded border border-white/25 shrink-0"
                style={getSwatchBackgroundStyle(mon.tint_color || '#22c55e')}
              />
              <div>
                <div className="text-slate-200 font-medium">
                  3D 模型：{mon.model_id || 'slime'}
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-400">
                  色调：{isRainbowTint(mon.tint_color || '') ? '彩色 (rainbow)' : mon.tint_color || '#22c55e'}
                  {' · '}地图放置后将自动引用此配置
                </div>
              </div>
            </div>
            {onOpenQuick3DModal && (
              <button
                type="button"
                onClick={onOpenQuick3DModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>快速配置 3D 模型与色调</span>
              </button>
            )}
          </div>

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-amber-300 font-semibold">
                CA 数据契约数值与分级（difficulty_band 为 4–95 难度评分，非 tier 也非 1–10 档位）
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="space-y-1 block">
                <span className="text-slate-400">CA 区域编号 (region 1–5)</span>
                <select
                  value={typeof mon.region === 'number' ? String(mon.region) : '1'}
                  onChange={(e) => onPatch({ region: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100 font-mono-tabular"
                >
                  {[1, 2, 3, 4, 5].map((r) => (
                    <option key={r} value={String(r)}>
                      第 {r} 区域
                    </option>
                  ))}
                </select>
              </label>

              <NullableNumberInput
                label="难度评分 difficulty_band (4–95)"
                min={1}
                value={typeof mon.difficulty_band === 'number' ? mon.difficulty_band : null}
                onChange={(v) =>
                  onPatch({
                    difficulty_band: v === null ? undefined : Math.max(1, Math.min(100, Math.round(v))),
                  })
                }
              />

              <label className="space-y-1 block">
                <span className="text-slate-400">CA 怪物阶级 (tier)</span>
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
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
                >
                  <option value="">（null / 未区分常规怪）</option>
                  <option value="normal">普通 (normal)</option>
                  <option value="elite">精英 (elite)</option>
                  <option value="boss">首领 (boss)</option>
                </select>
              </label>

              <label className="flex items-center gap-2 pt-5 text-slate-200 cursor-pointer">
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
                <span>标记为区域 Boss (is_boss)</span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
              <NullableNumberInput
                label="HP 档位 (1–10)"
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
                label="速度 speed"
                min={0}
                value={mon.speed}
                onChange={(v) => onPatch({ speed: v })}
              />
              <NullableNumberInput
                label="命中 accuracy"
                min={0}
                value={mon.accuracy}
                onChange={(v) => onPatch({ accuracy: v === null ? undefined : v })}
              />
              <NullableNumberInput
                label="闪避 evasion (0–50)"
                min={0}
                value={mon.evasion}
                onChange={(v) =>
                  onPatch({ evasion: v === null ? undefined : Math.max(0, Math.min(50, v)) })
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <ElementMapEditor
              title="元素亲和 affinity (0–10)"
              value={mon.affinity}
              min={0}
              max={10}
              onChange={(next) => onPatch({ affinity: next })}
            />
            <ElementMapEditor
              title="元素抗性 resistance (0–100)"
              value={mon.resistance}
              min={0}
              max={100}
              onChange={(next) => onPatch({ resistance: next })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <StringListInput
              label="怪物特质标签 (traits)"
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

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2.5">
            <div className="text-xs font-medium text-slate-300">旧版直填战斗数值 (可选，留空 = 待定)</div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              <NullableNumberInput label="等级 Lv" value={mon.level} onChange={(v) => onPatch({ level: v })} />
              <NullableNumberInput label="生命 HP" value={mon.hp} onChange={(v) => onPatch({ hp: v })} />
              <NullableNumberInput label="攻击 ATK" value={mon.atk} onChange={(v) => onPatch({ atk: v })} />
              <NullableNumberInput label="防御 DEF" value={mon.def} onChange={(v) => onPatch({ def: v })} />
              <NullableNumberInput label="金币 Gold" value={mon.gold} onChange={(v) => onPatch({ gold: v })} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
              label="常驻 Buff / 状态 (buff_ids)"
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
          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-medium">结构化掉落配置 (drop_configs)</span>
              <button
                type="button"
                onClick={addDropConfig}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 border border-white/12 text-slate-200 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>添加掉落条</span>
              </button>
            </div>
            {dropConfigs.length === 0 ? (
              <div className="text-[11px] text-slate-500">暂无概率/条件级掉落明细</div>
            ) : (
              <div className="space-y-1.5">
                {dropConfigs.map((cfg, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <select
                      value={cfg.item_id}
                      onChange={(e) => updateDropConfig(idx, { item_id: e.target.value })}
                      className="col-span-5 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-slate-100"
                    >
                      <option value="">选择掉落物...</option>
                      {lootOptions.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name || it.id} ({it.id})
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
                      className="col-span-3 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-slate-100"
                    />
                    <input
                      type="text"
                      value={cfg.quantity ?? ''}
                      placeholder="数量(如 1~2)"
                      onChange={(e) => updateDropConfig(idx, { quantity: e.target.value })}
                      className="col-span-2 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-slate-100"
                    />
                    <input
                      type="text"
                      value={cfg.condition ?? ''}
                      placeholder="条件"
                      onChange={(e) => updateDropConfig(idx, { condition: e.target.value })}
                      className="col-span-1 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => removeDropConfig(idx)}
                      className="col-span-1 flex justify-center p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">AI / 行为规则 (ai · 与 behavior_rules 同步)</span>
              <textarea
                rows={2}
                value={mon.ai ?? mon.behavior_rules ?? ''}
                placeholder="记录行为模式、先手判定或特殊机制..."
                onChange={(e) => onPatch({ ai: e.target.value, behavior_rules: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">实力感知 / 威胁提示 (power_perception)</span>
              <textarea
                rows={2}
                value={mon.power_perception ?? ''}
                placeholder="记录显血/实力感知提示语或威胁等级..."
                onChange={(e) => onPatch({ power_perception: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
          </div>

          <label className="space-y-1 block text-xs">
            <span className="text-slate-400">图鉴档案 (codex_info)</span>
            <textarea
              rows={2}
              value={mon.codex_info ?? ''}
              placeholder="怪物图鉴文案（未定可留空）..."
              onChange={(e) => onPatch({ codex_info: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
            />
          </label>
        </div>
      );
    }

    case 'equipments': {
      const eq = record as EquipmentRecord;
      const effects = Array.isArray(eq.special_effects) ? eq.special_effects : [];
      const craftList = Array.isArray(eq.craft_materials) ? eq.craft_materials : [];
      const materialCandidates = [
        ...(project.databases.materials ?? []),
        ...(project.databases.items ?? []),
      ];
      const equippable = getEquippableActorsForEquipment(project, eq);

      const updateEffect = (idx: number, patch: Partial<ExtensibleEffectEntry>) => {
        const next = effects.map((ef, i) => (i === idx ? { ...ef, ...patch } : ef));
        onPatch({ special_effects: next });
      };

      const syncCraftMaterials = (next: CraftMaterialRequirement[]) => {
        const nextIds = Array.from(new Set(next.map((m) => m.material_id).filter(Boolean)));
        onPatch({ craft_materials: next, craft_material_ids: nextIds });
      };

      const isAccessory =
        eq.equipment_kind === 'accessory' ||
        eq.slot === 'ring' ||
        eq.slot === 'amulet' ||
        eq.slot === 'collar';
      const isWeapon = !isAccessory && (eq.equipment_kind === 'weapon' || eq.slot === 'weapon');

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">装备大类</span>
              <select
                value={eq.equipment_kind || (isAccessory ? 'accessory' : isWeapon ? 'weapon' : 'armor')}
                onChange={(e) => {
                  const kind = e.target.value;
                  onPatch({
                    equipment_kind: kind,
                    slot:
                      kind === 'weapon'
                        ? 'weapon'
                        : kind === 'accessory'
                        ? 'ring'
                        : 'top',
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                <option value="weapon">武器 (weapon)</option>
                <option value="armor">防具 (armor)</option>
                <option value="accessory">饰品 (accessory)</option>
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">部位槽位 (slot)</span>
              <select
                value={eq.slot ?? 'weapon'}
                onChange={(e) => {
                  const sl = e.target.value as CaSlotType;
                  onPatch({
                    slot: sl,
                    equipment_kind:
                      sl === 'weapon'
                        ? 'weapon'
                        : sl === 'ring' || sl === 'amulet' || sl === 'collar'
                        ? 'accessory'
                        : 'armor',
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                {CA_SLOT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">武器类型 (weapon_type)</span>
              <select
                disabled={!isWeapon}
                value={eq.weapon_type ?? ''}
                onChange={(e) =>
                  onPatch({ weapon_type: (e.target.value || undefined) as CaWeaponType | undefined })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100 disabled:opacity-40"
              >
                <option value="">（非武器/未定）</option>
                {CA_WEAPON_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">CA 品质 (quality)</span>
              <select
                value={eq.quality || 'common'}
                onChange={(e) =>
                  onPatch({
                    quality: e.target.value as CaQualityType,
                    rarity: e.target.value,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                {CA_QUALITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <NullableNumberInput
              label="锻造成本"
              value={typeof eq.craft_cost === 'number' ? eq.craft_cost : null}
              onChange={(v) => onPatch({ craft_cost: v })}
            />
          </div>

          {!isAccessory && (
            <>
              <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-3 text-xs">
                <div className="text-slate-300 font-medium">CA 装备属性档位 (bands) 与固定数值</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      ['patk_band', '物攻档 patk_band'],
                      ['pdef_band', '物防档 pdef_band'],
                      ['matk_band', '魔攻档 matk_band'],
                      ['mdef_band', '魔防档 mdef_band'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="space-y-1 block">
                      <span className="text-slate-400">{label}</span>
                      <select
                        value={eq[field] ?? ''}
                        onChange={(e) => {
                          const v = e.target.value;
                          onPatch({ [field]: v === '' ? undefined : (v as CaBandType) });
                        }}
                        className="w-full px-2 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
                      >
                        {CA_BAND_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <NullableNumberInput
                    label="HP 加成"
                    value={eq.hp}
                    onChange={(v) => onPatch({ hp: v === null ? undefined : v })}
                  />
                  <NullableNumberInput
                    label="PP 加成"
                    value={eq.pp}
                    onChange={(v) => onPatch({ pp: v === null ? undefined : v })}
                  />
                  <NullableNumberInput
                    label="命中 accuracy"
                    value={eq.accuracy}
                    onChange={(v) => onPatch({ accuracy: v === null ? undefined : v })}
                  />
                  <NullableNumberInput
                    label="闪避 evasion"
                    value={eq.evasion}
                    onChange={(v) => onPatch({ evasion: v === null ? undefined : v })}
                  />
                  <NullableNumberInput
                    label="速度 speed"
                    value={eq.speed}
                    onChange={(v) => onPatch({ speed: v === null ? undefined : v })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <ElementMapEditor
                  title="元素亲和 affinity"
                  value={eq.affinity}
                  min={0}
                  max={10}
                  onChange={(next) => onPatch({ affinity: next })}
                />
                <ElementMapEditor
                  title="元素抗性 resistance"
                  value={eq.resistance}
                  min={0}
                  max={100}
                  onChange={(next) => onPatch({ resistance: next })}
                />
              </div>
            </>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <StringListInput
              label="CA 效果词条列表 (effects)"
              values={eq.effects}
              placeholder="输入效果描述词条"
              onChange={(next) => onPatch({ effects: next })}
            />
            <div className="space-y-3">
              <label className="space-y-1 block">
                <span className="text-slate-400">获取来源文本 (source · 与 sources 同步)</span>
                <input
                  type="text"
                  value={eq.source ?? eq.sources?.[0] ?? ''}
                  placeholder="如：主线赠送 / 铁匠锻造 / 深渊掉落"
                  onChange={(e) =>
                    onPatch({
                      source: e.target.value,
                      sources: e.target.value.trim() ? [e.target.value.trim()] : [],
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
                />
              </label>
              {!isAccessory && (
                <StringListInput
                  label="升级路径 (upgrade_path)"
                  values={eq.upgrade_path}
                  placeholder="输入升级材料或阶段说明"
                  onChange={(next) => onPatch({ upgrade_path: next })}
                />
              )}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10">
            <KeyValueMapEditor
              title="基础属性加成 (base_stats)"
              mapValue={eq.base_stats as Record<string, unknown> | undefined}
              presetKeys={[
                { key: 'atk', label: 'ATK' },
                { key: 'def', label: 'DEF' },
                { key: 'hp', label: 'HP' },
                { key: 'speed', label: '速度' },
                { key: 'str', label: '力量' },
                { key: 'int', label: '智力' },
              ]}
              onChange={(next) =>
                onPatch({ base_stats: next as Record<string, number | string | null> })
              }
            />
          </div>

          {/* 可扩展特殊效果条目 */}
          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-medium">
                可扩展特殊效果 (special_effects，支持保留待定机制)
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
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 border border-white/12 text-slate-200 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>新增效果</span>
              </button>
            </div>
            {effects.length === 0 ? (
              <div className="text-[11px] text-slate-500">暂无特殊效果条目</div>
            ) : (
              <div className="space-y-2">
                {effects.map((ef, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-1.5 items-center p-2 rounded bg-[#0a0d14] border border-white/10"
                  >
                    <input
                      type="text"
                      value={ef.effect_type}
                      placeholder="效果类型键名"
                      onChange={(e) => updateEffect(idx, { effect_type: e.target.value })}
                      className="col-span-3 px-2 py-1 rounded bg-[#111622] border border-white/12 font-mono-tabular text-amber-300"
                    />
                    <input
                      type="text"
                      value={ef.summary}
                      placeholder="效果描述（可待定）"
                      onChange={(e) => updateEffect(idx, { summary: e.target.value })}
                      className="col-span-6 px-2 py-1 rounded bg-[#111622] border border-white/12 text-slate-100"
                    />
                    <select
                      value={ef.status ?? 'confirmed'}
                      onChange={(e) =>
                        updateEffect(idx, { status: e.target.value as 'confirmed' | 'tbd' })
                      }
                      className="col-span-2 px-1.5 py-1 rounded bg-[#111622] border border-white/12 text-slate-200"
                    >
                      <option value="confirmed">已确定</option>
                      <option value="tbd">待定</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onPatch({ special_effects: effects.filter((_, i) => i !== idx) })
                      }
                      className="col-span-1 flex justify-center p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 锻造材料明细 */}
          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-medium">
                锻造材料配方 (craft_materials，自动同步 craft_material_ids)
              </span>
              <button
                type="button"
                onClick={() =>
                  syncCraftMaterials([...craftList, { material_id: '', quantity: 1 }])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 border border-white/12 text-slate-200 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>添加材料</span>
              </button>
            </div>
            {craftList.length === 0 ? (
              <div className="text-[11px] text-slate-500">暂无锻造材料配置</div>
            ) : (
              <div className="space-y-1.5">
                {craftList.map((cm, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <select
                      value={cm.material_id}
                      onChange={(e) =>
                        syncCraftMaterials(
                          craftList.map((row, i) =>
                            i === idx ? { ...row, material_id: e.target.value } : row
                          )
                        )
                      }
                      className="col-span-8 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-slate-100"
                    >
                      <option value="">选择锻造材料...</option>
                      {materialCandidates.map((mat) => (
                        <option key={mat.id} value={mat.id}>
                          {mat.name || mat.id} ({mat.id})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={cm.quantity ?? ''}
                      placeholder="数量"
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        syncCraftMaterials(
                          craftList.map((row, i) =>
                            i === idx
                              ? { ...row, quantity: raw === '' ? null : Number(raw) }
                              : row
                          )
                        );
                      }}
                      className="col-span-3 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        syncCraftMaterials(craftList.filter((_, i) => i !== idx))
                      }
                      className="col-span-1 flex justify-center p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <StringListInput
              label="装备获取来源 (sources)"
              values={eq.sources}
              placeholder="如 铁匠铺锻造、Boss宝箱、事件奖励"
              onChange={(next) => onPatch({ sources: next })}
            />
            <StringListInput
              label="武器 / 装备标签限制 (allowed_weapon_tags)"
              values={eq.allowed_weapon_tags}
              placeholder="匹配职业/角色可装备武器标签"
              onChange={(next) => onPatch({ allowed_weapon_tags: next })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <IdReferencePicker
              label="限定职业 (required_class_ids)"
              project={project}
              allowedCollections={['classes']}
              multiple
              value={eq.required_class_ids}
              onChange={(v) => onPatch({ required_class_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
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
              label="附带 Buff (buff_ids)"
              project={project}
              allowedCollections={['buffs']}
              multiple
              value={eq.buff_ids}
              onChange={(v) => onPatch({ buff_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
          </div>

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2 text-xs">
            <div className="text-slate-300 font-medium">
              当前可装备该装备的职业与角色（基于职业限制、武器标签与专属绑定计算）
            </div>
            <div className="flex flex-wrap gap-1.5">
              {equippable.classes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onJumpToEntity('classes', c.id)}
                  className="px-2 py-0.5 rounded bg-[#0a0d14] border border-white/12 hover:border-amber-400/50 text-slate-200 cursor-pointer"
                >
                  职业: {c.name || c.id}
                </button>
              ))}
              {equippable.characters.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onJumpToEntity('characters', c.id)}
                  className="px-2 py-0.5 rounded bg-[#0a0d14] border border-emerald-500/30 hover:border-emerald-400 text-emerald-200 cursor-pointer"
                >
                  角色: {c.name || c.id}
                </button>
              ))}
              {equippable.classes.length === 0 && equippable.characters.length === 0 && (
                <span className="text-[11px] text-slate-500">暂无匹配的可装备职业或角色</span>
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <IdReferencePicker
              label="所属角色 (owner_character_id · 必填)"
              project={project}
              allowedCollections={['characters']}
              multiple={false}
              value={sk.owner_character_id ?? ''}
              onChange={(v) => onPatch({ owner_character_id: String(v) })}
              onJumpToEntity={onJumpToEntity}
            />
            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="space-y-1 block">
                <span className="text-slate-400">习得等级 (learn_level)</span>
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
                  className="w-full px-2 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100 font-mono-tabular"
                >
                  {CA_LEARN_LEVELS.map((lv) => (
                    <option key={lv} value={String(lv)}>
                      Lv.{lv}
                    </option>
                  ))}
                </select>
              </label>
              <NullableNumberInput
                label="最大等级 (1–10)"
                min={1}
                value={isLv35 ? 1 : sk.max_level ?? 1}
                onChange={(v) =>
                  onPatch({
                    max_level: isLv35 ? 1 : v === null ? 1 : Math.max(1, Math.min(10, Math.round(v))),
                  })
                }
              />
              <label className="space-y-1 block">
                <span className="text-slate-400">元素 (element)</span>
                <select
                  value={sk.element ?? ''}
                  onChange={(e) =>
                    onPatch({ element: (e.target.value || undefined) as CaElementType | undefined })
                  }
                  className="w-full px-2 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
                >
                  <option value="">（无元素 / 省略）</option>
                  {CA_ELEMENT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 p-3 rounded-lg bg-[#0d111a] border border-white/10 text-xs">
            <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                disabled={isLv35}
                checked={isLv35 ? false : Boolean(sk.scarab_compatible ?? true)}
                onChange={(e) => onPatch({ scarab_compatible: e.target.checked })}
              />
              <span>支持圣甲虫强化 (scarab_compatible{isLv35 ? ' · 35级强制关闭' : ''})</span>
            </label>
            <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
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

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10">
            <KeyValueMapEditor
              title="技能消耗映射 (cost，如 pp / hp / sanity)"
              mapValue={sk.cost as Record<string, unknown> | undefined}
              presetKeys={[
                { key: 'pp', label: 'PP 消耗' },
                { key: 'hp', label: 'HP 消耗' },
                { key: 'sanity', label: '理智消耗' },
              ]}
              onChange={(next) => onPatch({ cost: next as Record<string, number | string | null> })}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">PP 消耗摘要 (pp_cost)</span>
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
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 font-mono-tabular text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">目标类型 (target · 与 target_type 同步)</span>
              <input
                type="text"
                value={sk.target ?? sk.target_type ?? ''}
                placeholder="单体敌方 / 自身 / 全体友军"
                onChange={(e) => onPatch({ target: e.target.value, target_type: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">作用范围 (area_of_effect)</span>
              <input
                type="text"
                value={sk.area_of_effect ?? ''}
                placeholder="单格 / 十字 / 全场"
                onChange={(e) => onPatch({ area_of_effect: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <IdReferencePicker
              label="关联施加的 Buff / Debuff (buff_ids)"
              project={project}
              allowedCollections={['buffs']}
              multiple
              value={sk.buff_ids}
              onChange={(v) => onPatch({ buff_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
            <IdReferencePicker
              label="限制职业 (required_class_ids)"
              project={project}
              allowedCollections={['classes']}
              multiple
              value={sk.required_class_ids}
              onChange={(v) => onPatch({ required_class_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
          </div>

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10">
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
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">CA 状态类别 (category)</span>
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
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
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
            <label className="flex items-center gap-2 pt-5 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={bf.dispellable ?? true}
                onChange={(e) => onPatch({ dispellable: e.target.checked })}
              />
              <span>可驱散 (dispellable)</span>
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">极性 (polarity)</span>
              <select
                value={bf.polarity || 'buff'}
                onChange={(e) =>
                  onPatch({ polarity: e.target.value as 'buff' | 'debuff' | 'neutral' })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                <option value="buff">增益 (Buff)</option>
                <option value="debuff">减益 (Debuff)</option>
                <option value="neutral">中性机制 (Neutral)</option>
              </select>
            </label>
          </div>

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2 text-xs">
            <div className="text-slate-300 font-medium">结构化持续时间 (duration_spec)</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="space-y-1 block">
                <span className="text-slate-400">计时单位 (unit)</span>
                <select
                  value={dur.unit}
                  onChange={(e) => updateDur({ unit: e.target.value as CaDurationUnit })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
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
                <span className="text-slate-400">持续补充说明 (note)</span>
                <input
                  type="text"
                  value={dur.note ?? ''}
                  placeholder="可选备注，如：离开房间消失"
                  onChange={(e) => updateDur({ note: e.target.value || undefined })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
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
            <span className="text-slate-400">触发条件 (trigger · 与 trigger_condition 同步)</span>
            <input
              type="text"
              value={bf.trigger ?? bf.trigger_condition ?? ''}
              placeholder="回合末 / 受到攻击时 / 理智低于50%"
              onChange={(e) => onPatch({ trigger: e.target.value, trigger_condition: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
            />
          </label>

          <label className="space-y-1 block text-xs">
            <span className="text-slate-400">状态效果描述原文 (effect_summary)</span>
            <textarea
              rows={2}
              value={bf.effect_summary ?? ''}
              placeholder="保留完整原始设定文案..."
              onChange={(e) => onPatch({ effect_summary: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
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
          {isItem && onOpenQuick3DModal && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-[#0d111a] border border-white/10 text-xs">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-5 h-5 rounded border border-white/25 shrink-0"
                  style={getSwatchBackgroundStyle(it.tint_color || '#facc15')}
                />
                <div>
                  <div className="text-slate-200 font-medium">
                    3D 模型：{it.model_id || 'pouch'} · 子类型：{it.item_subtype || 'misc'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    修改将同步关联到地图上的道具画笔与实体格子
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenQuick3DModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>快速配置 3D 模型与色调</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">统一分类 (category)</span>
              <select
                value={isItem ? categoryVal : 'material'}
                disabled={!isItem}
                onChange={(e) => onPatch({ category: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100 disabled:opacity-60"
              >
                <option value="">（待定分类）</option>
                {!hasKnownCategory && categoryVal && (
                  <option value={categoryVal}>{categoryVal} (自定义)</option>
                )}
                {ITEM_MATERIAL_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-slate-400">CA 品质 (quality)</span>
              <select
                value={(isItem ? it.quality : mat.quality) || 'common'}
                onChange={(e) =>
                  onPatch({ quality: e.target.value as CaQualityType, rarity: e.target.value })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                {CA_QUALITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <NullableNumberInput
              label="堆叠上限 (stack_limit)"
              min={1}
              value={isItem ? it.stack_limit ?? 1 : mat.stack_limit ?? 1}
              onChange={(v) => onPatch({ stack_limit: v === null ? 1 : Math.max(1, Math.round(v)) })}
            />

            {!isItem ? (
              <label className="space-y-1 block">
                <span className="text-slate-400">锻造材料线 (material_line)</span>
                <select
                  value={mat.material_line || 'weapon'}
                  onChange={(e) => onPatch({ material_line: e.target.value as CaMaterialLine })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end">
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
                <label className="flex items-center gap-2 py-1.5 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(it.usable_in_battle)}
                    onChange={(e) => onPatch({ usable_in_battle: e.target.checked })}
                  />
                  <span>战斗中可用 (usable_in_battle)</span>
                </label>
                <label className="flex items-center gap-2 py-1.5 text-slate-200 cursor-pointer">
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
              <span className="text-slate-400">获取来源文本 (source · 与 sources 同步)</span>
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
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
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
            <span className="text-slate-400">效果描述 (effect_description)</span>
            <textarea
              rows={2}
              value={(isItem ? it.effect_description : mat.effect_description) ?? ''}
              placeholder="详细效果与机制说明..."
              onChange={(e) => onPatch({ effect_description: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
            />
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
                label="触发 Buff / 状态 (buff_ids)"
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
            <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-3 text-xs">
              <div className="text-slate-300 font-medium">
                圣泉灌装与特殊容器规则关联（如雪花石膏瓶，直接引用圣泉，不重复写死恢复公式）
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
                  <label className="flex items-center gap-2 py-1.5 text-slate-200 cursor-pointer">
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

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10">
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
          {onOpenQuick3DModal && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-[#0d111a] border border-white/10 text-xs">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-5 h-5 rounded border border-white/25 shrink-0"
                  style={getSwatchBackgroundStyle(rn.tint_color || '#d97706')}
                />
                <div className="text-slate-200">
                  类型：{rn.node_kind || 'chest'} · 模型：{rn.model_id || 'chest'}
                  {rn.node_kind === 'spring'
                    ? ` · 圣泉类型：${rn.spring_kind || '未定'} · 恢复 ${rn.recovery_value ?? '待定'}${rn.recovery_unit === 'percent' ? '%' : ''}`
                    : ` · 阶位：${rn.chest_tier || 'normal'}`}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenQuick3DModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>快速配置资源点外观与品阶</span>
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-[#0d111a] border border-white/10 text-xs">
            <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(rn.fixed)}
                onChange={(e) => onPatch({ fixed: e.target.checked })}
              />
              <span>固定内容宝箱 (fixed · 否则为随机掉落池)</span>
            </label>
            <label className="space-x-2 flex items-center text-slate-200">
              <span className="text-slate-400">宝箱品阶 (tier):</span>
              <select
                value={rn.chest_tier || 'normal'}
                onChange={(e) =>
                  onPatch({
                    chest_tier: e.target.value as ResourceNodeRecord['chest_tier'],
                    is_boss_reward: e.target.value === 'boss_red' || e.target.value === 'red',
                  })
                }
                className="px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                <option value="normal">普通 (normal)</option>
                <option value="silver">白银 (silver)</option>
                <option value="gold">黄金 (gold)</option>
                <option value="rainbow">彩虹 (rainbow)</option>
                <option value="boss_red">Boss 红箱 (red)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 text-xs text-slate-300 space-y-1">
            <div>
              结构化固定奖励：{(rn.fixed_rewards ?? []).length} 项 · 随机奖池：{(rn.random_loot_pool ?? []).length} 项 · 地图坐标点：{(rn.map_positions ?? []).length} 处
            </div>
            <div className="text-[11px] text-slate-400">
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
          {onOpenQuick3DModal && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-[#0d111a] border border-white/10 text-xs">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-5 h-5 rounded border border-white/25 shrink-0"
                  style={getSwatchBackgroundStyle(alt.tint_color || '#fcd34d')}
                />
                <div className="text-slate-200">
                  祭坛类型：{alt.altar_kind || 'blessing'} · 原型：{alt.altar_archetype || 'ren'} · 模型：{alt.model_id || 'altar_blessing'}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenQuick3DModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>快速配置祭坛样式</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">CA 祭坛原型 (type / altar_archetype)</span>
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
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                {CA_ALTAR_ARCHETYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">CA 出现区域 (region 1–5 或 null)</span>
              <select
                value={alt.region === null || alt.region === undefined ? '' : String(alt.region)}
                onChange={(e) =>
                  onPatch({ region: e.target.value === '' ? null : Number(e.target.value) })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100 font-mono-tabular"
              >
                <option value="">（null / 跨区域或无固定区域）</option>
                {[1, 2, 3, 4, 5].map((r) => (
                  <option key={r} value={String(r)}>
                    第 {r} 区域
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* CA 4-tier matrix editor */}
          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-3 text-xs">
            <div className="text-slate-300 font-medium">
              4 阶梯效果与代价 (effects_by_tier[1..4])
            </div>
            <div className="space-y-2.5">
              {tiersList.map((row) => (
                <div
                  key={row.tier}
                  className="p-2.5 rounded-lg bg-[#0a0d14] border border-white/10 space-y-2"
                >
                  <div className="font-mono-tabular text-amber-300 font-semibold">
                    Tier {row.tier}
                  </div>
                  <StringListInput
                    label={`Tier ${row.tier} 效果列表 (effects)`}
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
                    label={`Tier ${row.tier} 代价列表 (cost · 可选)`}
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
            label="CA 祭坛规则说明 (rules · 与 rule_notes 同步)"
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">遭遇类别 (encounter_kind)</span>
              <select
                value={enc.encounter_kind || 'normal'}
                onChange={(e) =>
                  onPatch({
                    encounter_kind: e.target.value as EncounterRecord['encounter_kind'],
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                <option value="normal">常规遭遇 (normal)</option>
                <option value="elite">精英遭遇 (elite)</option>
                <option value="boss">Boss 战 (boss)</option>
                <option value="ambush">伏击遭遇 (ambush)</option>
                <option value="event">剧情/事件战 (event)</option>
                <option value="other">其他 (other)</option>
              </select>
            </label>
            <div className="p-2.5 rounded-lg bg-[#0d111a] border border-white/10">
              <div className="text-[11px] text-slate-400">我方编队 / 敌方编队</div>
              <div className="text-slate-200 font-mono-tabular mt-0.5">
                {(enc.ally_slots ?? []).length} 名我方 / {(enc.enemy_slots ?? []).length} 组敌方
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#0d111a] border border-white/10">
              <div className="text-[11px] text-slate-400">地图触发位置</div>
              <div className="text-slate-200 font-mono-tabular mt-0.5">
                {enc.map_location?.floor_id || '未指定楼层'}
                {enc.map_location?.cell_coord
                  ? ` (${enc.map_location.cell_coord.row}, ${enc.map_location.cell_coord.col})`
                  : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-[#0d111a] border border-white/10 text-xs">
            <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(enc.forced)}
                onChange={(e) => onPatch({ forced: e.target.checked })}
              />
              <span>强制触发战斗遭遇 (forced)</span>
            </label>
          </div>

          <StringListInput
            label="CA 战后奖励说明 (rewards)"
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <IdReferencePicker
              label="我方全局初始 Buff (ally_global_buff_ids)"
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

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 text-xs text-slate-400">
            请前往顶部「遭遇与资源 → 战斗遭遇设计器」可视化配置 4 人站位、敌方编队、战斗规则、胜利奖励与结构化参考统计。
          </div>
        </div>
      );
    }

    case 'shops': {
      const sh = record as ShopRecord;
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">关联店主 NPC 标识 (npc_id · ^[a-z0-9_]+$)</span>
              <input
                type="text"
                value={sh.npc_id ?? ''}
                placeholder="如 npc_khepri_merchant"
                onChange={(e) => onPatch({ npc_id: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 font-mono-tabular text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">商店类型 (shop_kind)</span>
              <select
                value={sh.shop_kind || 'merchant'}
                onChange={(e) =>
                  onPatch({ shop_kind: e.target.value as ShopRecord['shop_kind'] })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                <option value="merchant">常规商人 (merchant)</option>
                <option value="blacksmith">锻造铁匠 (blacksmith)</option>
                <option value="apothecary">炼金药剂商 (apothecary)</option>
                <option value="pyramid_trader">金字塔秘商 (pyramid_trader)</option>
                <option value="other">其他 (other)</option>
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">结算货币 (currency_kind)</span>
              <select
                value={sh.currency_kind || 'gold'}
                onChange={(e) =>
                  onPatch({
                    currency_kind: e.target.value as ShopRecord['currency_kind'],
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                <option value="gold">金币 (gold)</option>
                <option value="item">指定道具代币 (item)</option>
                <option value="tbd">待定 (tbd)</option>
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

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 text-xs text-slate-400">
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">任务发布者标识 (giver_npc_id · ^[a-z0-9_]+$)</span>
              <input
                type="text"
                value={q.giver_npc_id ?? ''}
                placeholder="如 npc_scholar"
                onChange={(e) => onPatch({ giver_npc_id: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 font-mono-tabular text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">CA 区域编号 (region 1–5 可选)</span>
              <select
                value={q.region === null || q.region === undefined ? '' : String(q.region)}
                onChange={(e) =>
                  onPatch({ region: e.target.value === '' ? null : Number(e.target.value) })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100 font-mono-tabular"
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
              <span className="text-slate-400">任务 / 剧情分类 (quest_kind)</span>
              <select
                value={q.quest_kind || 'quest'}
                onChange={(e) => onPatch({ quest_kind: e.target.value as 'quest' | 'story' })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                <option value="quest">任务 (quest)</option>
                <option value="story">剧情事件 (story)</option>
              </select>
            </label>
          </div>

          <StringListInput
            label="任务目标 (objectives)"
            values={q.objectives}
            placeholder="输入任务目标说明"
            onChange={(next) => onPatch({ objectives: next })}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
    <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-slate-300 font-medium">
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
                  className="flex-1 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => onPatchUnknown(k, undefined, true)}
                  className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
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
          className="w-36 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-slate-100"
        />
        <input
          type="text"
          value={newVal}
          placeholder="扩展值（文本或 JSON）"
          onChange={(e) => setNewVal(e.target.value)}
          className="flex-1 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-slate-100"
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
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-white/12 bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-200 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3 h-3" />
          <span>添加扩展键</span>
        </button>
      </div>
    </div>
  );
};
