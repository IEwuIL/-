import React, { useState } from 'react';
import { ExternalLink, Palette, Plus, Trash2 } from 'lucide-react';
import { getSwatchBackgroundStyle, isRainbowTint } from '../schema/magicTowerSchema';
import {
  AltarRecord,
  BuffRecord,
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

      return (
        <div className="space-y-4">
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
              label="专属神器 / 核心装备 (exclusive_artifact_id)"
              project={project}
              allowedCollections={['equipments', 'items']}
              multiple={false}
              value={ch.exclusive_artifact_id}
              onChange={(v) => onPatch({ exclusive_artifact_id: String(v) })}
              onJumpToEntity={onJumpToEntity}
            />
          </div>

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2.5">
            <div className="text-xs font-medium text-slate-300">六维基础属性 (留空 = 待定)</div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {(
                [
                  ['str', '力量 STR'],
                  ['dex', '敏捷 DEX'],
                  ['con', '体质 CON'],
                  ['int', '智力 INT'],
                  ['wis', '感知 WIS'],
                  ['cha', '魅力 CHA'],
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

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10">
            <KeyValueMapEditor
              title="成长率 / 成长数据 (growth_data)"
              mapValue={ch.growth_data as Record<string, unknown> | undefined}
              presetKeys={[
                { key: 'hp_per_lv', label: '生命成长' },
                { key: 'str_growth', label: '力量成长' },
                { key: 'int_growth', label: '智力成长' },
                { key: 'sanity_max', label: '理智上限' },
              ]}
              onChange={(next) =>
                onPatch({ growth_data: next as Record<string, number | string | null> })
              }
            />
          </div>

          <StringListInput
            label="可装备武器类型 (allowed_weapon_types)"
            values={ch.allowed_weapon_types}
            placeholder="输入武器类型（如 匕首、单手剑、秘典）"
            onChange={(next) => onPatch({ allowed_weapon_types: next })}
          />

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

          <IdReferencePicker
            label="初始 Buff / 特性状态 (starting_buff_ids)"
            project={project}
            allowedCollections={['buffs']}
            multiple
            value={ch.starting_buff_ids}
            onChange={(v) => onPatch({ starting_buff_ids: Array.isArray(v) ? v : [] })}
            onJumpToEntity={onJumpToEntity}
          />

          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">背景故事 / 设定摘要 (background)</span>
            <textarea
              rows={3}
              value={ch.background ?? ''}
              placeholder="待补充角色背景设定..."
              onChange={(e) => onPatch({ background: e.target.value })}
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

      return (
        <div className="space-y-4">
          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">职业定位 (role_positioning)</span>
            <input
              type="text"
              value={cls.role_positioning ?? ''}
              placeholder="例如：前排承伤 / 秘术输出 / 辅助侦查（留空即待定）"
              onChange={(e) => onPatch({ role_positioning: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
            />
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <StringListInput
              label="允许装备 / 武器标签 (allowed_equipment_tags)"
              values={cls.allowed_equipment_tags}
              placeholder="输入标签如 重甲、法杖、单手剑"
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">怪物分级 (category)</span>
              <select
                value={mon.category || 'minion'}
                onChange={(e) =>
                  onPatch({
                    category: e.target.value,
                    is_boss: e.target.value === 'boss' ? true : mon.is_boss,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                <option value="minion">普通小怪 (minion)</option>
                <option value="elite">精英怪 (elite)</option>
                <option value="boss">首领 Boss (boss)</option>
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-slate-400">所属区域 (region)</span>
              <input
                type="text"
                value={mon.region ?? ''}
                placeholder="如：浅层地牢 / 拉莱耶深渊"
                onChange={(e) => onPatch({ region: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>

            <label className="flex items-center gap-2 pt-5 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(mon.is_boss)}
                onChange={(e) =>
                  onPatch({
                    is_boss: e.target.checked,
                    category: e.target.checked ? 'boss' : mon.category === 'boss' ? 'elite' : mon.category,
                  })
                }
              />
              <span>标记为区域 Boss (is_boss)</span>
            </label>
          </div>

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 space-y-2.5">
            <div className="text-xs font-medium text-slate-300">核心战斗数值 (留空 = 待定)</div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              <NullableNumberInput label="等级 Lv" value={mon.level} onChange={(v) => onPatch({ level: v })} />
              <NullableNumberInput label="生命 HP" value={mon.hp} onChange={(v) => onPatch({ hp: v })} />
              <NullableNumberInput label="攻击 ATK" value={mon.atk} onChange={(v) => onPatch({ atk: v })} />
              <NullableNumberInput label="防御 DEF" value={mon.def} onChange={(v) => onPatch({ def: v })} />
              <NullableNumberInput label="速度 SPD" value={mon.speed} onChange={(v) => onPatch({ speed: v })} />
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
              <span className="text-slate-400">AI / 行为规则 (behavior_rules)</span>
              <textarea
                rows={2}
                value={mon.behavior_rules ?? ''}
                placeholder="记录行为模式、先手判定或特殊机制..."
                onChange={(e) => onPatch({ behavior_rules: e.target.value })}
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

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">装备大类</span>
              <select
                value={eq.equipment_kind || eq.slot || 'weapon'}
                onChange={(e) =>
                  onPatch({
                    equipment_kind: e.target.value,
                    slot: eq.slot || e.target.value,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              >
                <option value="weapon">武器 (weapon)</option>
                <option value="armor">防具 (armor)</option>
                <option value="accessory">饰品 (accessory)</option>
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">部位 (slot)</span>
              <input
                type="text"
                value={eq.slot ?? ''}
                placeholder="weapon/armor/ring"
                onChange={(e) => onPatch({ slot: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">武器类型</span>
              <input
                type="text"
                value={eq.weapon_type ?? ''}
                placeholder="如 单手剑/秘典"
                onChange={(e) => onPatch({ weapon_type: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">稀有度 (rarity)</span>
              <input
                type="text"
                value={eq.rarity ?? ''}
                placeholder="普通/稀有/传说"
                onChange={(e) => onPatch({ rarity: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
            <NullableNumberInput
              label="锻造成本"
              value={typeof eq.craft_cost === 'number' ? eq.craft_cost : null}
              onChange={(v) => onPatch({ craft_cost: v })}
            />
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
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">PP 消耗 (pp_cost，留空=待定)</span>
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
              <span className="text-slate-400">目标类型 (target_type)</span>
              <input
                type="text"
                value={sk.target_type ?? ''}
                placeholder="单体敌方 / 自身 / 全体友军"
                onChange={(e) => onPatch({ target_type: e.target.value })}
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">伤害 / 治疗说明 (damage_or_heal)</span>
              <input
                type="text"
                value={sk.damage_or_heal ?? ''}
                placeholder="原文公式或效果文本"
                onChange={(e) => onPatch({ damage_or_heal: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">持续时间 (duration)</span>
              <input
                type="text"
                value={sk.duration ?? ''}
                placeholder="瞬发 / 3 回合"
                onChange={(e) => onPatch({ duration: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">触发条件 (trigger_condition)</span>
              <input
                type="text"
                value={sk.trigger_condition ?? ''}
                placeholder="主动释放 / 受击时 / 回合开始"
                onChange={(e) => onPatch({ trigger_condition: e.target.value })}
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
              title="结构化可扩展效果参数 (effect_params — 与自然语言说明分离)"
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
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">极性分类 (polarity)</span>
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
            <label className="space-y-1 block">
              <span className="text-slate-400">持续时间 (duration)</span>
              <input
                type="text"
                value={bf.duration ?? ''}
                placeholder="3 回合 / 永久 / 战斗内"
                onChange={(e) => onPatch({ duration: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">叠加规则 (stack_rule)</span>
              <input
                type="text"
                value={bf.stack_rule ?? ''}
                placeholder="刷新时间 / 最高5层"
                onChange={(e) => onPatch({ stack_rule: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">解除方式 (dispel_method)</span>
              <input
                type="text"
                value={bf.dispel_method ?? ''}
                placeholder="净化药水 / 圣泉 / 不可驱散"
                onChange={(e) => onPatch({ dispel_method: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
          </div>

          <label className="space-y-1 block text-xs">
            <span className="text-slate-400">触发条件 (trigger_condition)</span>
            <input
              type="text"
              value={bf.trigger_condition ?? ''}
              placeholder="回合末 / 受到攻击时 / 理智低于50%"
              onChange={(e) => onPatch({ trigger_condition: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
            />
          </label>

          <label className="space-y-1 block text-xs">
            <span className="text-slate-400">状态效果描述原文 (effect_summary)</span>
            <textarea
              rows={3}
              value={bf.effect_summary ?? ''}
              placeholder="保留完整原始设定文案，不自动改写为程序公式..."
              onChange={(e) => onPatch({ effect_summary: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
            />
          </label>

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10">
            <KeyValueMapEditor
              title="结构化参数 (effect_params)"
              mapValue={bf.effect_params}
              presetKeys={[
                { key: 'max_stacks', label: '最大层数' },
                { key: 'dot_damage', label: '每回合伤害' },
                { key: 'stat_mod', label: '属性修正' },
              ]}
              onChange={(next) => onPatch({ effect_params: next })}
            />
          </div>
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">统一分类 (category)</span>
              <select
                value={categoryVal}
                onChange={(e) => onPatch({ category: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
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
              <span className="text-slate-400">稀有度 (rarity)</span>
              <input
                type="text"
                value={(isItem ? it.rarity : mat.rarity) ?? ''}
                placeholder="普通 / 稀有 / 秘宝 / 传说"
                onChange={(e) => onPatch({ rarity: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>

            {isItem ? (
              <NullableNumberInput
                label="效果/面额数值 (value)"
                value={it.value}
                onChange={(v) => onPatch({ value: v })}
              />
            ) : (
              <NullableNumberInput
                label="材料阶位 (tier)"
                value={mat.tier}
                onChange={(v) => onPatch({ tier: v })}
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end">
            <NullableNumberInput
              label="出售价格 (sell_price)"
              value={isItem ? it.sell_price : mat.sell_price}
              onChange={(v) => onPatch({ sell_price: v })}
            />
            <label className="flex items-center gap-2 py-1.5 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(isItem ? it.unsellable : mat.unsellable)}
                onChange={(e) => onPatch({ unsellable: e.target.checked })}
              />
              <span>不可出售 (unsellable)</span>
            </label>
            <label className="flex items-center gap-2 py-1.5 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(isItem ? it.undroppable : mat.undroppable)}
                onChange={(e) => onPatch({ undroppable: e.target.checked })}
              />
              <span>不可丢弃 (undroppable)</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">用途 (usage)</span>
              <input
                type="text"
                value={(isItem ? it.usage : mat.usage) ?? ''}
                placeholder="如 恢复HP / 武器强化 / 解除剧情锁"
                onChange={(e) => onPatch({ usage: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-400">使用限制 (use_restrictions)</span>
              <input
                type="text"
                value={(isItem ? it.use_restrictions : mat.use_restrictions) ?? ''}
                placeholder="如 仅战斗外可用 / 仅特定角色"
                onChange={(e) => onPatch({ use_restrictions: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
              />
            </label>
          </div>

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

          <StringListInput
            label="获取来源 (sources)"
            values={isItem ? it.sources : mat.sources}
            placeholder="如 宝箱、怪物掉落、商人购买"
            onChange={(next) => onPatch({ sources: next })}
          />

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
            label="掉落物品列表 (loot_item_ids)"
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
                  祭坛类型：{alt.altar_kind || 'blessing'} · 原型：{alt.altar_archetype || 'custom'} · 模型：{alt.model_id || 'altar_blessing'}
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <IdReferencePicker
              label="赋予状态 Buff (grant_buff_ids)"
              project={project}
              allowedCollections={['buffs']}
              multiple
              value={alt.grant_buff_ids}
              onChange={(v) => onPatch({ grant_buff_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
            <IdReferencePicker
              label="奖励物品 (reward_item_ids)"
              project={project}
              allowedCollections={['items', 'equipments', 'materials']}
              multiple
              value={alt.reward_item_ids}
              onChange={(v) => onPatch({ reward_item_ids: Array.isArray(v) ? v : [] })}
              onJumpToEntity={onJumpToEntity}
            />
          </div>

          <div className="p-3 rounded-lg bg-[#0d111a] border border-white/10 text-xs space-y-1.5">
            <div className="text-slate-300 font-medium">
              4 阶梯规则与金字塔机制摘要（完整阶梯矩阵请在顶部「遭遇与资源 → 祭坛规则」编辑）
            </div>
            <div className="text-[11px] text-slate-400">
              已配置阶梯：{(alt.tiers ?? []).length} 阶 · 重进金字塔不重置：{alt.touch_rules?.reset_on_reenter_pyramid ? '异常(开启重置)' : '已锁定不重置'} · 离塔结算：{alt.on_leave_pyramid_settlement?.settle_mode || '未配置'}
            </div>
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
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
          <label className="space-y-1 block text-xs">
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
