import {
  AltarArchetype,
  AltarLeaveSettlement,
  AltarRecord,
  AltarTierConfig,
  AltarTouchRules,
  BuffRecord,
  CharacterRecord,
  CthulhuAbyssProject,
  EncounterRecord,
  EquipmentRecord,
  ItemRecord,
  MaterialRecord,
  MonsterRecord,
  ResourceNodeRecord,
  ShopRecord,
  SkillRecord,
  WorkbenchDatabaseCollectionKey,
} from './types';

// ============================================================================
// 1. 宝箱阶位与圣泉规范常量
// ============================================================================

export const CHEST_TIER_META: Record<
  NonNullable<ResourceNodeRecord['chest_tier']>,
  { label: string; tint: string; roleDescription: string }
> = {
  normal: {
    label: '普通宝箱',
    tint: '#d97706',
    roleDescription: '投放基础锻造材料、少量金币、基础药水与常规消耗品',
  },
  silver: {
    label: '白银宝箱',
    tint: '#cbd5e1',
    roleDescription: '投放初级/中阶装备、进阶材料与探索补给',
  },
  gold: {
    label: '黄金宝箱',
    tint: '#facc15',
    roleDescription: '投放稀有/史诗装备、饰品、高阶锻造材料与秘宝',
  },
  rainbow: {
    label: '彩虹宝箱',
    tint: '#ec4899',
    roleDescription: '投放关键剧情道具、神格/神器碎片与特殊钥匙',
  },
  boss_red: {
    label: 'Boss 红色宝箱',
    tint: '#ef4444',
    roleDescription: 'Boss 战后散布奖励（金币、强化石、回复药水或 Boss 专属遗物）',
  },
};

export interface SpringPresetSpec {
  spring_kind: 'isis' | 'nut';
  name: string;
  name_en: string;
  tint_color: string;
  recovery_type: 'hp_percent' | 'pp_percent';
  recovery_value: number;
  recovery_unit: 'percent';
  summary: string;
}

export const CANON_SPRING_PRESETS: Record<'isis' | 'nut', SpringPresetSpec> = {
  isis: {
    spring_kind: 'isis',
    name: '伊西斯圣泉',
    name_en: 'Spring of Isis',
    tint_color: '#38bdf8',
    recovery_type: 'hp_percent',
    recovery_value: 100,
    recovery_unit: 'percent',
    summary: '饮用后恢复 100% 生命值（HP）；若未枯竭，可受丰饶祝福影响增加饮用次数，亦可用于雪花石膏瓶灌装。',
  },
  nut: {
    spring_kind: 'nut',
    name: '努特圣泉',
    name_en: 'Spring of Nut',
    tint_color: '#a855f7',
    recovery_type: 'pp_percent',
    recovery_value: 100,
    recovery_unit: 'percent',
    summary: '饮用后恢复 100% 技能点数（PP）；若未枯竭，可受丰饶祝福影响增加饮用次数，亦可用于雪花石膏瓶灌装。',
  },
};

// ============================================================================
// 2. 祭坛规范预设骨架（严格保留已确定阶梯数值，待定部分留 null/tbd 不编造）
// ============================================================================

export interface CanonAltarPreset {
  archetype: Exclude<AltarArchetype, 'custom'>;
  name: string;
  name_en: string;
  altar_kind: 'curse' | 'blessing';
  model_id: 'altar_demon' | 'altar_blessing';
  tint_color: string;
  description: string;
  tiers: AltarTierConfig[];
  touch_rules: AltarTouchRules;
  on_leave_pyramid_settlement: AltarLeaveSettlement;
  rule_notes: string;
}

export const CANON_ALTAR_PRESETS: CanonAltarPreset[] = [
  {
    archetype: 'ren',
    name: '抹名祭坛',
    name_en: 'Altar of Ren (Curse)',
    altar_kind: 'curse',
    model_id: 'altar_demon',
    tint_color: '#ef4444',
    description:
      '抹除探索者的真名与感知：失去怪物图鉴查阅、实力感知及新道具/新装备识别，离开金字塔时提高收益。',
    tiers: [
      {
        tier: 1,
        label: '1 阶（第 1 次触碰）',
        effect_summary: '金字塔结算收益 +1；禁用怪物图鉴、实力感知、新道具/新装备识别',
        effect_params: { pyramid_reward_bonus: 1, disable_codex: true, disable_power_perception: true, disable_new_item_inspect: true },
        cost_summary: '失去怪物图鉴、实力感知与新获得道具识别能力',
        cost_params: { cost_type: 'information_lock' },
        status: 'confirmed',
      },
      {
        tier: 2,
        label: '2 阶（第 2 次触碰）',
        effect_summary: '金字塔结算收益 +1；禁用信息感知机制延续',
        effect_params: { pyramid_reward_bonus: 1, disable_codex: true, disable_power_perception: true, disable_new_item_inspect: true },
        cost_summary: '失去怪物图鉴、实力感知与新获得道具识别能力',
        cost_params: { cost_type: 'information_lock' },
        status: 'confirmed',
      },
      {
        tier: 3,
        label: '3 阶（第 3 次触碰）',
        effect_summary: '金字塔结算收益 +2；禁用信息感知机制延续',
        effect_params: { pyramid_reward_bonus: 2, disable_codex: true, disable_power_perception: true, disable_new_item_inspect: true },
        cost_summary: '失去怪物图鉴、实力感知与新获得道具识别能力',
        cost_params: { cost_type: 'information_lock' },
        status: 'confirmed',
      },
      {
        tier: 4,
        label: '4 阶（第 4 次及以上触碰）',
        effect_summary: '金字塔结算收益 +3；禁用信息感知机制延续',
        effect_params: { pyramid_reward_bonus: 3, disable_codex: true, disable_power_perception: true, disable_new_item_inspect: true },
        cost_summary: '失去怪物图鉴、实力感知与新获得道具识别能力',
        cost_params: { cost_type: 'information_lock' },
        status: 'confirmed',
      },
    ],
    touch_rules: {
      globally_unique: true,
      independent_counter: true,
      clamp_at_tier_4: true,
      reset_on_reenter_pyramid: false,
      max_altar_effects_per_character_per_run: 1,
      duration_rule: 'until_leave_pyramid',
      duration_turns: null,
      applicable_scope: 'whole_party',
      require_bypassable_path: true,
    },
    on_leave_pyramid_settlement: {
      settle_mode: 'grant_pyramid_bonus',
      remove_status_on_leave: true,
      reward_formula: 'pyramid_reward_bonus (+1 / +1 / +2 / +3)',
      settlement_notes: '离开金字塔时按所处阶梯发放额外收益并解除诅咒（具体基础收益池引用待最终确认）。',
    },
    rule_notes: '收益增量 +1/+1/+2/+3 已确认；具体金字塔收益结算物品池与晨曦祭坛解除细节可在 tiers/settlement_notes 中关联。',
  },
  {
    archetype: 'ka',
    name: '断供祭坛',
    name_en: 'Altar of Ka (Curse)',
    altar_kind: 'curse',
    model_id: 'altar_demon',
    tint_color: '#dc2626',
    description: '切断现世补给与神恩：探索期间无法使用道具且无法获得祝福，换取战斗经验值加成。',
    tiers: [
      {
        tier: 1,
        label: '1 阶',
        effect_summary: '战斗经验值 +30%；禁止使用道具、禁止获取任何祝福',
        effect_params: { exp_bonus_pct: 30, disable_items: true, disable_blessings: true },
        cost_summary: '无法使用道具，无法接受祝福',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 2,
        label: '2 阶',
        effect_summary: '战斗经验值 +28%；禁止使用道具、禁止获取任何祝福',
        effect_params: { exp_bonus_pct: 28, disable_items: true, disable_blessings: true },
        cost_summary: '无法使用道具，无法接受祝福',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 3,
        label: '3 阶',
        effect_summary: '战斗经验值 +26%；禁止使用道具、禁止获取任何祝福',
        effect_params: { exp_bonus_pct: 26, disable_items: true, disable_blessings: true },
        cost_summary: '无法使用道具，无法接受祝福',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 4,
        label: '4 阶',
        effect_summary: '战斗经验值 +20%；禁止使用道具、禁止获取任何祝福',
        effect_params: { exp_bonus_pct: 20, disable_items: true, disable_blessings: true },
        cost_summary: '无法使用道具，无法接受祝福',
        cost_params: {},
        status: 'confirmed',
      },
    ],
    touch_rules: {
      globally_unique: true,
      independent_counter: true,
      clamp_at_tier_4: true,
      reset_on_reenter_pyramid: false,
      max_altar_effects_per_character_per_run: 1,
      duration_rule: 'until_leave_pyramid',
      duration_turns: null,
      applicable_scope: 'single_character',
      require_bypassable_path: true,
    },
    on_leave_pyramid_settlement: {
      settle_mode: 'remove_only',
      remove_status_on_leave: true,
      reward_formula: '',
      settlement_notes: '经验加成在单次探索内生效，离开金字塔时解除断供限制。',
    },
    rule_notes: '1~4阶经验加成 +30%/+28%/+26%/+20%；禁用道具及祝福。',
  },
  {
    archetype: 'isfet',
    name: '混沌祭坛',
    name_en: 'Altar of Isfet (Curse)',
    altar_kind: 'curse',
    model_id: 'altar_demon',
    tint_color: '#b91c1c',
    description:
      '颠倒生机与毁灭：角色陷入永久易伤并将所有治疗机制反转（药水、再生、吸血、被动回血、生命转移、圣泉），换取攻击力提升。',
    tiers: [
      {
        tier: 1,
        label: '1 阶',
        effect_summary: '攻击力 +30%；常驻易伤并反转全部治疗来源为伤害',
        effect_params: { atk_bonus_pct: 30, permanent_vulnerable: true, reverse_all_healing: true },
        cost_summary: '永久易伤；药水/再生/吸血/被动回血/生命转移/圣泉全部反转为扣血',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 2,
        label: '2 阶',
        effect_summary: '攻击力 +28%；常驻易伤并反转全部治疗来源',
        effect_params: { atk_bonus_pct: 28, permanent_vulnerable: true, reverse_all_healing: true },
        cost_summary: '永久易伤；全治疗来源反转',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 3,
        label: '3 阶',
        effect_summary: '攻击力 +26%；常驻易伤并反转全部治疗来源',
        effect_params: { atk_bonus_pct: 26, permanent_vulnerable: true, reverse_all_healing: true },
        cost_summary: '永久易伤；全治疗来源反转',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 4,
        label: '4 阶',
        effect_summary: '攻击力 +20%；常驻易伤并反转全部治疗来源',
        effect_params: { atk_bonus_pct: 20, permanent_vulnerable: true, reverse_all_healing: true },
        cost_summary: '永久易伤；全治疗来源反转',
        cost_params: {},
        status: 'confirmed',
      },
    ],
    touch_rules: {
      globally_unique: true,
      independent_counter: true,
      clamp_at_tier_4: true,
      reset_on_reenter_pyramid: false,
      max_altar_effects_per_character_per_run: 1,
      duration_rule: 'until_leave_pyramid',
      duration_turns: null,
      applicable_scope: 'single_character',
      require_bypassable_path: true,
    },
    on_leave_pyramid_settlement: {
      settle_mode: 'remove_only',
      remove_status_on_leave: true,
      reward_formula: '',
      settlement_notes: '离开金字塔时解除混沌易伤与治疗反转状态。',
    },
    rule_notes: '请将对应的“易伤”/“治疗反转”Buff ID 挂载到 grant_buff_ids 中以便遭遇战校验。',
  },
  {
    archetype: 'apep',
    name: '日蚀祭坛',
    name_en: 'Altar of Apep (Curse)',
    altar_kind: 'curse',
    model_id: 'altar_demon',
    tint_color: '#7f1d1d',
    description:
      '吞噬光明与时间流逝：降低全队视野与命中率，禁止照明增益，并在战斗内使 Buff 回合倒计时停滞（不附加额外掉落收益）。',
    tiers: [
      {
        tier: 1,
        label: '1 阶',
        effect_summary: '全队视野 -1，命中率 -7%；禁止照明类增益；战斗 Buff 回合停滞；无额外收益加成',
        effect_params: { team_vision_delta: -1, hit_rate_delta_pct: -7, disable_light_buffs: true, buff_turn_stagnant: true, extra_reward_bonus: 0 },
        cost_summary: '视野与命中率下降、照明失效、战斗状态回合停滞',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 2,
        label: '2 阶',
        effect_summary: '全队视野 -1，命中率 -8%；禁止照明类增益；战斗 Buff 回合停滞',
        effect_params: { team_vision_delta: -1, hit_rate_delta_pct: -8, disable_light_buffs: true, buff_turn_stagnant: true, extra_reward_bonus: 0 },
        cost_summary: '视野与命中率下降、照明失效、战斗状态回合停滞',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 3,
        label: '3 阶',
        effect_summary: '全队视野 -1，命中率 -9%；禁止照明类增益；战斗 Buff 回合停滞',
        effect_params: { team_vision_delta: -1, hit_rate_delta_pct: -9, disable_light_buffs: true, buff_turn_stagnant: true, extra_reward_bonus: 0 },
        cost_summary: '视野与命中率下降、照明失效、战斗状态回合停滞',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 4,
        label: '4 阶',
        effect_summary: '全队视野 -2，命中率 -15%；禁止照明类增益；战斗 Buff 回合停滞',
        effect_params: { team_vision_delta: -2, hit_rate_delta_pct: -15, disable_light_buffs: true, buff_turn_stagnant: true, extra_reward_bonus: 0 },
        cost_summary: '视野与命中率下降、照明失效、战斗状态回合停滞',
        cost_params: {},
        status: 'confirmed',
      },
    ],
    touch_rules: {
      globally_unique: true,
      independent_counter: true,
      clamp_at_tier_4: true,
      reset_on_reenter_pyramid: false,
      max_altar_effects_per_character_per_run: 1,
      duration_rule: 'until_leave_pyramid',
      duration_turns: null,
      applicable_scope: 'whole_party',
      require_bypassable_path: true,
    },
    on_leave_pyramid_settlement: {
      settle_mode: 'remove_only',
      remove_status_on_leave: true,
      reward_formula: '',
      settlement_notes: '无额外收益，离开金字塔时解除日蚀全队效果。',
    },
    rule_notes: '该祭坛显式关联战斗遭遇中的 buff_duration_stagnant 规则。',
  },
  {
    archetype: 'texts',
    name: '执行祭坛',
    name_en: 'Altar of Texts (Curse)',
    altar_kind: 'curse',
    model_id: 'altar_demon',
    tint_color: '#991b1b',
    description:
      '锁定并淬炼一件已穿戴装备：将其基础属性清零且不可卸下，每次战斗胜出为该装备累积永久基础属性成长，离开金字塔时统一结算；建议放置于偏前期楼层。',
    tiers: [
      {
        tier: 1,
        label: '1 阶',
        effect_summary: '记录 1 件已装备道具，基础属性归零且不可卸下；每场战斗后 +2% 永久基础属性（离塔结算）',
        effect_params: { per_combat_base_attr_pct: 2, zero_recorded_equip_base_stats: true, lock_unequip: true },
        cost_summary: '探险期间所选装备基础属性归零且锁定栏位',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 2,
        label: '2 阶',
        effect_summary: '记录 1 件已装备道具，基础属性归零且不可卸下；每场战斗后 +2% 永久基础属性',
        effect_params: { per_combat_base_attr_pct: 2, zero_recorded_equip_base_stats: true, lock_unequip: true },
        cost_summary: '探险期间所选装备基础属性归零且锁定栏位',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 3,
        label: '3 阶',
        effect_summary: '记录 1 件已装备道具，基础属性归零且不可卸下；每场战斗后 +1% 永久基础属性',
        effect_params: { per_combat_base_attr_pct: 1, zero_recorded_equip_base_stats: true, lock_unequip: true },
        cost_summary: '探险期间所选装备基础属性归零且锁定栏位',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 4,
        label: '4 阶',
        effect_summary: '记录 1 件已装备道具，基础属性归零且不可卸下；每场战斗后 +1% 永久基础属性',
        effect_params: { per_combat_base_attr_pct: 1, zero_recorded_equip_base_stats: true, lock_unequip: true },
        cost_summary: '探险期间所选装备基础属性归零且锁定栏位',
        cost_params: {},
        status: 'confirmed',
      },
    ],
    touch_rules: {
      globally_unique: true,
      independent_counter: true,
      clamp_at_tier_4: true,
      reset_on_reenter_pyramid: false,
      max_altar_effects_per_character_per_run: 1,
      duration_rule: 'until_leave_pyramid',
      duration_turns: null,
      applicable_scope: 'equipped_item',
      require_bypassable_path: true,
    },
    on_leave_pyramid_settlement: {
      settle_mode: 'convert_recorded_equipment',
      remove_status_on_leave: true,
      reward_formula: 'combat_count * per_combat_base_attr_pct (+2%/+2%/+1%/+1%)',
      settlement_notes: '离开金字塔时解除装备锁定，恢复原基础属性并结算战斗累积的永久属性加成。适合放偏前期楼层。',
    },
    rule_notes: '建议放置于前期楼层，以便积累足够战斗场次。',
  },
  {
    archetype: 'maat',
    name: '秩序祭坛',
    name_en: 'Altar of Maat (Blessing)',
    altar_kind: 'blessing',
    model_id: 'altar_blessing',
    tint_color: '#facc15',
    description: '赋予全队持续 12 回合的专注状态，但相应减少探索期间获取的金币比例。',
    tiers: [
      {
        tier: 1,
        label: '1 阶',
        effect_summary: '赋予专注 Buff（12 回合）；全队金币获取 -5%',
        effect_params: { team_gold_delta_pct: -5, duration_turns: 12, grant_focus_buff: true },
        cost_summary: '全队金币获取 -5%',
        cost_params: {},
        duration_turns: 12,
        status: 'confirmed',
      },
      {
        tier: 2,
        label: '2 阶',
        effect_summary: '赋予专注 Buff（12 回合）；全队金币获取 -15%',
        effect_params: { team_gold_delta_pct: -15, duration_turns: 12, grant_focus_buff: true },
        cost_summary: '全队金币获取 -15%',
        cost_params: {},
        duration_turns: 12,
        status: 'confirmed',
      },
      {
        tier: 3,
        label: '3 阶',
        effect_summary: '赋予专注 Buff（12 回合）；全队金币获取 -20%',
        effect_params: { team_gold_delta_pct: -20, duration_turns: 12, grant_focus_buff: true },
        cost_summary: '全队金币获取 -20%',
        cost_params: {},
        duration_turns: 12,
        status: 'confirmed',
      },
      {
        tier: 4,
        label: '4 阶',
        effect_summary: '赋予专注 Buff（12 回合）；全队金币获取 -30%',
        effect_params: { team_gold_delta_pct: -30, duration_turns: 12, grant_focus_buff: true },
        cost_summary: '全队金币获取 -30%',
        cost_params: {},
        duration_turns: 12,
        status: 'confirmed',
      },
    ],
    touch_rules: {
      globally_unique: true,
      independent_counter: true,
      clamp_at_tier_4: true,
      reset_on_reenter_pyramid: false,
      max_altar_effects_per_character_per_run: 1,
      duration_rule: 'fixed_turns',
      duration_turns: 12,
      applicable_scope: 'whole_party',
      require_bypassable_path: true,
    },
    on_leave_pyramid_settlement: {
      settle_mode: 'remove_only',
      remove_status_on_leave: true,
      reward_formula: '',
      settlement_notes: '持续 12 回合或离开金字塔时清除。',
    },
    rule_notes: '请将“专注”Buff ID 关联至 grant_buff_ids。',
  },
  {
    archetype: 'hapi',
    name: '丰饶祭坛',
    name_en: 'Altar of Hapi (Blessing)',
    altar_kind: 'blessing',
    model_id: 'altar_blessing',
    tint_color: '#34d399',
    description:
      '滋养补给与圣泉：强化药水效果并使每座未枯竭圣泉额外获得 1 次饮用次数，代价为全队攻击力下降，持续 12 回合。',
    tiers: [
      {
        tier: 1,
        label: '1 阶',
        effect_summary: '强化药水效果（具体倍率待定），未枯竭圣泉额外 +1 次饮用；全队 ATK -10%（12 回合）',
        effect_params: { potion_boost_pct: null, spring_extra_drinks: 1, team_atk_delta_pct: -10, duration_turns: 12 },
        cost_summary: '全队攻击力 -10%',
        cost_params: {},
        duration_turns: 12,
        status: 'tbd',
      },
      {
        tier: 2,
        label: '2 阶',
        effect_summary: '强化药水效果（具体倍率待定），未枯竭圣泉额外 +1 次饮用；全队 ATK -12%（12 回合）',
        effect_params: { potion_boost_pct: null, spring_extra_drinks: 1, team_atk_delta_pct: -12, duration_turns: 12 },
        cost_summary: '全队攻击力 -12%',
        cost_params: {},
        duration_turns: 12,
        status: 'tbd',
      },
      {
        tier: 3,
        label: '3 阶',
        effect_summary: '强化药水效果（具体倍率待定），未枯竭圣泉额外 +1 次饮用；全队 ATK -14%（12 回合）',
        effect_params: { potion_boost_pct: null, spring_extra_drinks: 1, team_atk_delta_pct: -14, duration_turns: 12 },
        cost_summary: '全队攻击力 -14%',
        cost_params: {},
        duration_turns: 12,
        status: 'tbd',
      },
      {
        tier: 4,
        label: '4 阶',
        effect_summary: '强化药水效果（具体倍率待定），未枯竭圣泉额外 +1 次饮用；全队 ATK -20%（12 回合）',
        effect_params: { potion_boost_pct: null, spring_extra_drinks: 1, team_atk_delta_pct: -20, duration_turns: 12 },
        cost_summary: '全队攻击力 -20%',
        cost_params: {},
        duration_turns: 12,
        status: 'tbd',
      },
    ],
    touch_rules: {
      globally_unique: true,
      independent_counter: true,
      clamp_at_tier_4: true,
      reset_on_reenter_pyramid: false,
      max_altar_effects_per_character_per_run: 1,
      duration_rule: 'fixed_turns',
      duration_turns: 12,
      applicable_scope: 'whole_party',
      require_bypassable_path: true,
    },
    on_leave_pyramid_settlement: {
      settle_mode: 'remove_only',
      remove_status_on_leave: true,
      reward_formula: '',
      settlement_notes: '圣泉额外饮用次数仅对未枯竭圣泉生效；药水强化具体数值保持待定(null)。',
    },
    rule_notes: '圣泉记录可通过 extra_drink_rule.boosted_by_altar_id 引用本祭坛 ID。',
  },
  {
    archetype: 'khepri',
    name: '晨曦祭坛',
    name_en: 'Altar of Khepri (Blessing)',
    altar_kind: 'blessing',
    model_id: 'altar_blessing',
    tint_color: '#fbbf24',
    description: '破晓净化：解除角色身上的诅咒效果，但被解除的诅咒不发放任何诅咒结算奖励。',
    tiers: [
      {
        tier: 1,
        label: '1 阶',
        effect_summary: '解除角色身上的诅咒，不发放诅咒对应奖励（阶梯差异待定）',
        effect_params: { cleanse_curse: true, grant_curse_reward: false },
        cost_summary: '不获得原诅咒结算收益（具体额外代价待定）',
        cost_params: {},
        status: 'tbd',
      },
      {
        tier: 2,
        label: '2 阶',
        effect_summary: '解除角色身上的诅咒，不发放诅咒对应奖励（阶梯差异待定）',
        effect_params: { cleanse_curse: true, grant_curse_reward: false },
        cost_summary: '不获得原诅咒结算收益',
        cost_params: {},
        status: 'tbd',
      },
      {
        tier: 3,
        label: '3 阶',
        effect_summary: '解除角色身上的诅咒，不发放诅咒对应奖励（阶梯差异待定）',
        effect_params: { cleanse_curse: true, grant_curse_reward: false },
        cost_summary: '不获得原诅咒结算收益',
        cost_params: {},
        status: 'tbd',
      },
      {
        tier: 4,
        label: '4 阶',
        effect_summary: '解除角色身上的诅咒，不发放诅咒对应奖励（阶梯差异待定）',
        effect_params: { cleanse_curse: true, grant_curse_reward: false },
        cost_summary: '不获得原诅咒结算收益',
        cost_params: {},
        status: 'tbd',
      },
    ],
    touch_rules: {
      globally_unique: true,
      independent_counter: true,
      clamp_at_tier_4: true,
      reset_on_reenter_pyramid: false,
      max_altar_effects_per_character_per_run: 1,
      duration_rule: 'instant',
      duration_turns: null,
      applicable_scope: 'single_character',
      require_bypassable_path: true,
    },
    on_leave_pyramid_settlement: {
      settle_mode: 'none',
      remove_status_on_leave: false,
      reward_formula: '',
      settlement_notes: '即时净化诅咒；1~4 阶是否存在次数消耗或额外效果保持待定。',
    },
    rule_notes: '净化后不发放原诅咒任何奖励。',
  },
  {
    archetype: 'bastet',
    name: '守护祭坛',
    name_en: 'Altar of Bastet (Blessing)',
    altar_kind: 'blessing',
    model_id: 'altar_blessing',
    tint_color: '#60a5fa',
    description:
      '猫神庇佑：回合开始赋予巴斯特护佑，使负面状态持续回合 -1，但全队装备全属性降低直至离开金字塔。',
    tiers: [
      {
        tier: 1,
        label: '1 阶',
        effect_summary: '回合开始赋予巴斯特护佑，负面持续回合 -1；装备全属性 -10%（至离开金字塔）',
        effect_params: { grant_bastet_ward_on_turn_start: true, debuff_duration_delta: -1, equip_all_stats_delta_pct: -10 },
        cost_summary: '装备全属性 -10%',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 2,
        label: '2 阶',
        effect_summary: '回合开始赋予巴斯特护佑，负面持续回合 -1；装备全属性 -12%（至离开金字塔）',
        effect_params: { grant_bastet_ward_on_turn_start: true, debuff_duration_delta: -1, equip_all_stats_delta_pct: -12 },
        cost_summary: '装备全属性 -12%',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 3,
        label: '3 阶',
        effect_summary: '回合开始赋予巴斯特护佑，负面持续回合 -1；装备全属性 -14%（至离开金字塔）',
        effect_params: { grant_bastet_ward_on_turn_start: true, debuff_duration_delta: -1, equip_all_stats_delta_pct: -14 },
        cost_summary: '装备全属性 -14%',
        cost_params: {},
        status: 'confirmed',
      },
      {
        tier: 4,
        label: '4 阶',
        effect_summary: '回合开始赋予巴斯特护佑，负面持续回合 -1；装备全属性 -20%（至离开金字塔）',
        effect_params: { grant_bastet_ward_on_turn_start: true, debuff_duration_delta: -1, equip_all_stats_delta_pct: -20 },
        cost_summary: '装备全属性 -20%',
        cost_params: {},
        status: 'confirmed',
      },
    ],
    touch_rules: {
      globally_unique: true,
      independent_counter: true,
      clamp_at_tier_4: true,
      reset_on_reenter_pyramid: false,
      max_altar_effects_per_character_per_run: 1,
      duration_rule: 'until_leave_pyramid',
      duration_turns: null,
      applicable_scope: 'whole_party',
      require_bypassable_path: true,
    },
    on_leave_pyramid_settlement: {
      settle_mode: 'remove_only',
      remove_status_on_leave: true,
      reward_formula: '',
      settlement_notes: '离开金字塔时解除巴斯特护佑与装备属性减成。',
    },
    rule_notes: '请将“巴斯特护佑”Buff ID 关联到 grant_buff_ids。',
  },
];

export function applyCanonAltarPreset(
  existing: AltarRecord,
  archetype: Exclude<AltarArchetype, 'custom'>
): AltarRecord {
  const preset = CANON_ALTAR_PRESETS.find((p) => p.archetype === archetype);
  if (!preset) return existing;
  return {
    ...existing,
    name: existing.name?.trim() ? existing.name : preset.name,
    name_en: existing.name_en?.trim() ? existing.name_en : preset.name_en,
    description: existing.description?.trim() ? existing.description : preset.description,
    altar_kind: preset.altar_kind,
    altar_archetype: preset.archetype,
    model_id: preset.model_id,
    tint_color: preset.tint_color,
    tiers: preset.tiers.map((t) => ({
      ...t,
      effect_params: t.effect_params ? { ...t.effect_params } : {},
      cost_params: t.cost_params ? { ...t.cost_params } : {},
      grant_buff_ids: [...(t.grant_buff_ids ?? [])],
      effect_item_ids: [...(t.effect_item_ids ?? [])],
    })),
    touch_rules: { ...preset.touch_rules },
    on_leave_pyramid_settlement: { ...preset.on_leave_pyramid_settlement },
    rule_notes: preset.rule_notes,
  };
}

// ============================================================================
// 3. 战斗遭遇结构化参考统计引擎（严格仅由结构化字段计算，绝不虚构或从自然语言推算）
// ============================================================================

export interface NumericRangeStats {
  min: number | null;
  max: number | null;
  avg: number | null;
  sum: number | null;
  knownCount: number;
  totalCount: number;
}

export interface EncounterCombatStats {
  allyCount: number;
  enemyUnitCount: number;
  allyTotalHp: number | null;
  allyHpKnownCount: number;
  enemyTotalHp: number | null;
  enemyHpKnownCount: number;
  allyAtk: NumericRangeStats;
  allyDef: NumericRangeStats;
  allySpeed: NumericRangeStats;
  enemyAtk: NumericRangeStats;
  enemyDef: NumericRangeStats;
  enemySpeed: NumericRangeStats;
  turnOrderPreview: Array<{ side: 'ally' | 'enemy'; label: string; speed: number | null }>;
  healingCapabilities: Array<{ side: 'ally' | 'enemy'; sourceName: string; skillName: string; detail: string }>;
  controlCapabilities: Array<{ side: 'ally' | 'enemy'; sourceName: string; detail: string }>;
  statusCoverage: Array<{ side: 'ally' | 'enemy' | 'environment'; buffId: string; buffName: string; polarity: string }>;
  resourceCosts: {
    knownSkillCount: number;
    tbdSkillCount: number;
    minPpCost: number | null;
    maxPpCost: number | null;
    totalPpCost: number | null;
    details: Array<{ skillId: string; skillName: string; ppCost: number | string | null }>;
  };
  incompleteReasons: string[];
  disclaimer: string;
}

function summarizeNumbers(values: Array<number | null>): NumericRangeStats {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) {
    return {
      min: null,
      max: null,
      avg: null,
      sum: null,
      knownCount: 0,
      totalCount: values.length,
    };
  }
  const sum = valid.reduce((a, b) => a + b, 0);
  return {
    min: Math.min(...valid),
    max: Math.max(...valid),
    avg: Math.round((sum / valid.length) * 10) / 10,
    sum,
    knownCount: valid.length,
    totalCount: values.length,
  };
}

function readStructuredNumber(
  obj: Record<string, unknown> | undefined,
  keys: string[]
): number | null {
  if (!obj) return null;
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

function collectActorEquipmentBonus(
  char: CharacterRecord,
  equipById: Map<string, EquipmentRecord>,
  keys: string[]
): number {
  let bonus = 0;
  for (const eqId of char.starting_equipment_ids ?? []) {
    const eq = equipById.get(eqId);
    if (!eq?.base_stats) continue;
    const val = readStructuredNumber(eq.base_stats as Record<string, unknown>, keys);
    if (val !== null) bonus += val;
  }
  return bonus;
}

export function analyzeEncounterStats(
  project: CthulhuAbyssProject,
  encounter: EncounterRecord
): EncounterCombatStats {
  const charById = new Map<string, CharacterRecord>(
    (project.databases.characters ?? []).map((c) => [c.id, c])
  );
  const monById = new Map<string, MonsterRecord>(
    (project.databases.monsters ?? []).map((m) => [m.id, m])
  );
  const equipById = new Map<string, EquipmentRecord>(
    (project.databases.equipments ?? []).map((e) => [e.id, e])
  );
  const skillById = new Map<string, SkillRecord>(
    (project.databases.skills ?? []).map((s) => [s.id, s])
  );
  const buffById = new Map<string, BuffRecord>(
    (project.databases.buffs ?? []).map((b) => [b.id, b])
  );

  const incompleteReasons: string[] = [];
  const allyHps: Array<number | null> = [];
  const allyAtks: Array<number | null> = [];
  const allyDefs: Array<number | null> = [];
  const allySpeeds: Array<number | null> = [];

  const enemyHps: Array<number | null> = [];
  const enemyAtks: Array<number | null> = [];
  const enemyDefs: Array<number | null> = [];
  const enemySpeeds: Array<number | null> = [];

  const turnOrderPreview: Array<{ side: 'ally' | 'enemy'; label: string; speed: number | null }> = [];
  const healingCapabilities: EncounterCombatStats['healingCapabilities'] = [];
  const controlCapabilities: EncounterCombatStats['controlCapabilities'] = [];
  const statusCoverage: EncounterCombatStats['statusCoverage'] = [];
  const seenStatusKey = new Set<string>();
  const skillDetails: EncounterCombatStats['resourceCosts']['details'] = [];
  const seenSkillIds = new Set<string>();

  const inspectSkill = (side: 'ally' | 'enemy', actorName: string, skillId: string) => {
    const sk = skillById.get(skillId);
    if (!sk) {
      incompleteReasons.push(`${actorName} 引用了缺失技能 ${skillId}`);
      return;
    }
    if (!seenSkillIds.has(sk.id)) {
      seenSkillIds.add(sk.id);
      skillDetails.push({
        skillId: sk.id,
        skillName: sk.name || sk.id,
        ppCost: sk.pp_cost ?? null,
      });
    }

    const params = sk.effect_params ?? {};
    const healFlat = readStructuredNumber(params, ['heal_amount', 'heal', 'hp_restore', 'restore_hp']);
    const healPct = readStructuredNumber(params, ['heal_percent', 'heal_pct', 'hp_restore_pct']);
    const effectTypeStr = typeof params.effect_type === 'string' ? params.effect_type.toLowerCase() : '';
    const isStructuredHeal =
      healFlat !== null ||
      healPct !== null ||
      effectTypeStr === 'heal' ||
      params.is_heal === true;

    if (isStructuredHeal) {
      const descParts: string[] = [];
      if (healFlat !== null) descParts.push(`固定治疗 ${healFlat}`);
      if (healPct !== null) descParts.push(`百分比治疗 ${healPct}%`);
      if (descParts.length === 0) descParts.push('结构化标记为治疗技能');
      healingCapabilities.push({
        side,
        sourceName: actorName,
        skillName: sk.name || sk.id,
        detail: descParts.join(' / '),
      });
    } else if (
      (!sk.effect_params || Object.keys(sk.effect_params).length === 0) &&
      typeof sk.damage_or_heal === 'string' &&
      sk.damage_or_heal.trim()
    ) {
      incompleteReasons.push(
        `技能「${sk.name || sk.id}」仅含自然语言说明（damage_or_heal），未配置结构化 effect_params，未计入治疗/控制数值统计`
      );
    }

    const controlTag =
      typeof params.control_type === 'string' && params.control_type.trim()
        ? params.control_type.trim()
        : params.is_control === true
        ? 'control'
        : null;
    if (controlTag) {
      controlCapabilities.push({
        side,
        sourceName: actorName,
        detail: `技能「${sk.name || sk.id}」控制类型: ${controlTag}`,
      });
    }

    for (const bid of sk.buff_ids ?? []) {
      const bf = buffById.get(bid);
      const key = `${side}:${bid}`;
      if (!seenStatusKey.has(key)) {
        seenStatusKey.add(key);
        statusCoverage.push({
          side,
          buffId: bid,
          buffName: bf?.name || bid,
          polarity: bf?.polarity || 'unknown',
        });
      }
      if (bf?.effect_params && (bf.effect_params.is_control === true || typeof bf.effect_params.control_type === 'string')) {
        controlCapabilities.push({
          side,
          sourceName: actorName,
          detail: `附带控制状态「${bf.name || bid}」`,
        });
      }
    }
  };

  const inspectBuffId = (side: 'ally' | 'enemy' | 'environment', buffId: string) => {
    const bf = buffById.get(buffId);
    const key = `${side}:${buffId}`;
    if (!seenStatusKey.has(key)) {
      seenStatusKey.add(key);
      statusCoverage.push({
        side,
        buffId,
        buffName: bf?.name || buffId,
        polarity: bf?.polarity || 'unknown',
      });
    }
  };

  // 1. Analyze Allies (max 4 slots)
  const allySlots = encounter.ally_slots ?? [];
  if (allySlots.length === 0) {
    incompleteReasons.push('未配置我方出战角色编队 (ally_slots)');
  }
  for (const slot of allySlots) {
    const ch = charById.get(slot.character_id);
    if (!ch) {
      incompleteReasons.push(`我方槽位 #${slot.slot_index} 引用了缺失角色 ${slot.character_id || '(空)'}`);
      allyHps.push(slot.initial_hp ?? null);
      allyAtks.push(null);
      allyDefs.push(null);
      allySpeeds.push(null);
      continue;
    }
    const actorLabel = ch.name || ch.id;
    const growth = (ch.growth_data ?? {}) as Record<string, unknown>;
    const six = (ch.six_stats ?? {}) as Record<string, unknown>;

    const baseHp =
      typeof slot.initial_hp === 'number'
        ? slot.initial_hp
        : readStructuredNumber(growth, ['base_hp', 'hp', 'initial_hp']) ??
          readStructuredNumber(six, ['hp']);
    const hpEquip = collectActorEquipmentBonus(ch, equipById, ['hp', 'max_hp']);
    const totalHp = baseHp !== null ? baseHp + hpEquip : null;
    if (totalHp === null) {
      incompleteReasons.push(`我方角色「${actorLabel}」未配置结构化初始 HP（growth_data/slot.initial_hp 为待定）`);
    }
    allyHps.push(totalHp);

    const baseAtk =
      readStructuredNumber(growth, ['base_atk', 'atk']) ?? readStructuredNumber(six, ['atk']);
    const atkEquip = collectActorEquipmentBonus(ch, equipById, ['atk']);
    const finalAtk = baseAtk !== null ? baseAtk + atkEquip : atkEquip > 0 ? atkEquip : null;
    if (baseAtk === null) {
      incompleteReasons.push(`我方角色「${actorLabel}」基础 ATK 未结构化配置（待定）`);
    }
    allyAtks.push(finalAtk);

    const baseDef =
      readStructuredNumber(growth, ['base_def', 'def']) ?? readStructuredNumber(six, ['def']);
    const defEquip = collectActorEquipmentBonus(ch, equipById, ['def']);
    const finalDef = baseDef !== null ? baseDef + defEquip : defEquip > 0 ? defEquip : null;
    if (baseDef === null) {
      incompleteReasons.push(`我方角色「${actorLabel}」基础 DEF 未结构化配置（待定）`);
    }
    allyDefs.push(finalDef);

    const baseSpd =
      readStructuredNumber(growth, ['base_speed', 'speed', 'spd']) ??
      readStructuredNumber(six, ['speed', 'spd']);
    const spdEquip = collectActorEquipmentBonus(ch, equipById, ['speed', 'spd']);
    const finalSpd = baseSpd !== null ? baseSpd + spdEquip : null;
    if (finalSpd === null) {
      incompleteReasons.push(`我方角色「${actorLabel}」基础速度未结构化配置（待定）`);
    }
    allySpeeds.push(finalSpd);
    turnOrderPreview.push({ side: 'ally', label: actorLabel, speed: finalSpd });

    for (const skId of ch.skill_ids ?? []) {
      inspectSkill('ally', actorLabel, skId);
    }
    for (const bid of [...(ch.starting_buff_ids ?? []), ...(slot.initial_buff_ids ?? [])]) {
      inspectBuffId('ally', bid);
    }
  }
  for (const bid of encounter.ally_global_buff_ids ?? []) {
    inspectBuffId('ally', bid);
  }

  // 2. Analyze Enemies
  const enemySlots = encounter.enemy_slots ?? [];
  let enemyUnitCount = 0;
  if (enemySlots.length === 0) {
    incompleteReasons.push('未配置敌方遭遇编队 (enemy_slots)');
  }
  for (const slot of enemySlots) {
    const mon = monById.get(slot.monster_id);
    const count =
      typeof slot.count === 'number' && Number.isFinite(slot.count) && slot.count > 0
        ? Math.floor(slot.count)
        : 1;
    enemyUnitCount += count;

    if (!mon) {
      incompleteReasons.push(`敌方槽位 #${slot.slot_index} 引用了缺失怪物 ${slot.monster_id || '(空)'}`);
      for (let i = 0; i < count; i++) {
        enemyHps.push(slot.hp_override ?? null);
        enemyAtks.push(slot.atk_override ?? null);
        enemyDefs.push(null);
        enemySpeeds.push(null);
      }
      continue;
    }

    const monLabel = `${mon.name || mon.id}${count > 1 ? ` ×${count}` : ''}`;
    const effHp = typeof slot.hp_override === 'number' ? slot.hp_override : mon.hp ?? null;
    const effAtk = typeof slot.atk_override === 'number' ? slot.atk_override : mon.atk ?? null;
    const effDef = mon.def ?? null;
    const effSpd = mon.speed ?? null;

    if (effHp === null) incompleteReasons.push(`怪物「${mon.name || mon.id}」HP 为待定`);
    if (effAtk === null) incompleteReasons.push(`怪物「${mon.name || mon.id}」ATK 为待定`);
    if (effDef === null) incompleteReasons.push(`怪物「${mon.name || mon.id}」DEF 为待定`);
    if (effSpd === null) incompleteReasons.push(`怪物「${mon.name || mon.id}」速度为待定`);

    for (let i = 0; i < count; i++) {
      enemyHps.push(effHp);
      enemyAtks.push(effAtk);
      enemyDefs.push(effDef);
      enemySpeeds.push(effSpd);
    }
    turnOrderPreview.push({ side: 'enemy', label: monLabel, speed: effSpd });

    for (const skId of mon.skill_ids ?? []) {
      inspectSkill('enemy', mon.name || mon.id, skId);
    }
    for (const bid of [...(mon.buff_ids ?? []), ...(slot.initial_buff_ids ?? [])]) {
      inspectBuffId('enemy', bid);
    }
  }

  for (const bid of encounter.battle_rules?.environment_buff_ids ?? []) {
    inspectBuffId('environment', bid);
  }

  // Sort turn order preview descending by speed (nulls at bottom)
  turnOrderPreview.sort((a, b) => {
    if (a.speed === null && b.speed === null) return 0;
    if (a.speed === null) return 1;
    if (b.speed === null) return -1;
    return b.speed - a.speed;
  });

  const numericPpCosts = skillDetails
    .map((d) => d.ppCost)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const tbdSkillCount = skillDetails.length - numericPpCosts.length;

  const allyHpKnownCount = allyHps.filter((v) => typeof v === 'number').length;
  const enemyHpKnownCount = enemyHps.filter((v) => typeof v === 'number').length;
  const allyTotalHp =
    allyHpKnownCount > 0
      ? allyHps.reduce<number>((acc, v) => acc + (typeof v === 'number' ? v : 0), 0)
      : null;
  const enemyTotalHp =
    enemyHpKnownCount > 0
      ? enemyHps.reduce<number>((acc, v) => acc + (typeof v === 'number' ? v : 0), 0)
      : null;

  return {
    allyCount: allySlots.length,
    enemyUnitCount,
    allyTotalHp,
    allyHpKnownCount,
    enemyTotalHp,
    enemyHpKnownCount,
    allyAtk: summarizeNumbers(allyAtks),
    allyDef: summarizeNumbers(allyDefs),
    allySpeed: summarizeNumbers(allySpeeds),
    enemyAtk: summarizeNumbers(enemyAtks),
    enemyDef: summarizeNumbers(enemyDefs),
    enemySpeed: summarizeNumbers(enemySpeeds),
    turnOrderPreview,
    healingCapabilities,
    controlCapabilities,
    statusCoverage,
    resourceCosts: {
      knownSkillCount: numericPpCosts.length,
      tbdSkillCount,
      minPpCost: numericPpCosts.length > 0 ? Math.min(...numericPpCosts) : null,
      maxPpCost: numericPpCosts.length > 0 ? Math.max(...numericPpCosts) : null,
      totalPpCost: numericPpCosts.length > 0 ? numericPpCosts.reduce((a, b) => a + b, 0) : null,
      details: skillDetails,
    },
    incompleteReasons: Array.from(new Set(incompleteReasons)),
    disclaimer:
      '以上数值仅由当前数据库结构化字段汇总得出（辅助设计参考统计，非自动平衡结论）；任何待定(null)或纯文本字段均保持未计入并明确列示。',
  };
}

// ============================================================================
// 4. 资源与经济关系双向溯源引擎
// ============================================================================

export interface EconomyFlowEdge {
  entityCollection: WorkbenchDatabaseCollectionKey;
  entityId: string;
  entityName: string;
  relationLabel: string;
  detail?: string;
}

export interface ResourceProvenanceRow {
  collection: 'materials' | 'equipments' | 'items';
  id: string;
  name: string;
  category: string;
  rarity: string;
  sellPrice: number | null;
  unsellable: boolean;
  undroppable: boolean;
  craftCost: number | string | null;
  sources: EconomyFlowEdge[];
  uses: EconomyFlowEdge[];
  manualSourcesText: string[];
  isOrphanSource: boolean;
  isOrphanUse: boolean;
  economyWarnings: string[];
}

export interface GoldFlowEntry {
  direction: 'inflow' | 'outflow';
  sourceCollection: WorkbenchDatabaseCollectionKey;
  entityId: string;
  entityName: string;
  amount: number | null;
  ruleText: string;
}

export interface ResourceEconomyReport {
  resources: ResourceProvenanceRow[];
  orphanedResources: ResourceProvenanceRow[];
  goldFlows: GoldFlowEntry[];
  totalConfirmedGoldInflowSample: number;
  totalConfirmedGoldOutflowSample: number;
  summary: {
    totalTrackedResources: number;
    noSourceCount: number;
    noUseCount: number;
    shopCount: number;
    chestCount: number;
    springCount: number;
  };
}

export function analyzeResourceEconomy(project: CthulhuAbyssProject): ResourceEconomyReport {
  const rowMap = new Map<string, ResourceProvenanceRow>();

  const registerBase = (
    collection: 'materials' | 'equipments' | 'items',
    rec: MaterialRecord | EquipmentRecord | ItemRecord
  ) => {
    const isEquip = collection === 'equipments';
    const eq = rec as EquipmentRecord;
    const im = rec as ItemRecord | MaterialRecord;
    rowMap.set(rec.id, {
      collection,
      id: rec.id,
      name: rec.name || rec.id,
      category: isEquip ? eq.equipment_kind || 'equipment' : im.category || '',
      rarity: (rec.rarity as string) || '',
      sellPrice: !isEquip && typeof im.sell_price === 'number' ? im.sell_price : null,
      unsellable: Boolean(!isEquip && im.unsellable),
      undroppable: Boolean(!isEquip && im.undroppable),
      craftCost: isEquip ? eq.craft_cost ?? null : null,
      sources: [],
      uses: [],
      manualSourcesText: Array.isArray(rec.sources) ? [...(rec.sources as string[])] : [],
      isOrphanSource: false,
      isOrphanUse: false,
      economyWarnings: [],
    });
  };

  for (const m of project.databases.materials ?? []) registerBase('materials', m);
  for (const e of project.databases.equipments ?? []) registerBase('equipments', e);
  for (const i of project.databases.items ?? []) registerBase('items', i);

  const pushSource = (itemId: string | undefined, edge: EconomyFlowEdge) => {
    if (!itemId) return;
    const row = rowMap.get(itemId);
    if (!row) return;
    if (!row.sources.some((s) => s.entityId === edge.entityId && s.relationLabel === edge.relationLabel)) {
      row.sources.push(edge);
    }
  };

  const pushUse = (itemId: string | undefined, edge: EconomyFlowEdge) => {
    if (!itemId) return;
    const row = rowMap.get(itemId);
    if (!row) return;
    if (!row.uses.some((u) => u.entityId === edge.entityId && u.relationLabel === edge.relationLabel)) {
      row.uses.push(edge);
    }
  };

  const goldFlows: GoldFlowEntry[] = [];

  // 1. Monsters -> drops & gold
  for (const mon of project.databases.monsters ?? []) {
    for (const itemId of mon.drop_item_ids ?? []) {
      pushSource(itemId, {
        entityCollection: 'monsters',
        entityId: mon.id,
        entityName: mon.name || mon.id,
        relationLabel: '怪物常规掉落',
      });
    }
    for (const cfg of mon.drop_configs ?? []) {
      pushSource(cfg.item_id, {
        entityCollection: 'monsters',
        entityId: mon.id,
        entityName: mon.name || mon.id,
        relationLabel: '怪物掉落配置',
        detail: [
          cfg.drop_rate !== undefined && cfg.drop_rate !== null ? `掉率 ${cfg.drop_rate}` : '掉率待定',
          cfg.quantity ? `数量 ${cfg.quantity}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      });
    }
    if (typeof mon.gold === 'number' && mon.gold > 0) {
      goldFlows.push({
        direction: 'inflow',
        sourceCollection: 'monsters',
        entityId: mon.id,
        entityName: mon.name || mon.id,
        amount: mon.gold,
        ruleText: `击杀怪物金币掉落 (+${mon.gold})`,
      });
    }
  }

  // 2. Equipments -> craft recipes (uses of materials) & craft_cost (gold outflow)
  for (const eq of project.databases.equipments ?? []) {
    const mats = eq.craft_materials ?? [];
    if (mats.length > 0) {
      for (const cm of mats) {
        pushUse(cm.material_id, {
          entityCollection: 'equipments',
          entityId: eq.id,
          entityName: eq.name || eq.id,
          relationLabel: '用于锻造装备',
          detail: typeof cm.quantity === 'number' ? `需求 ×${cm.quantity}` : '数量待定',
        });
      }
    } else {
      for (const mid of eq.craft_material_ids ?? []) {
        pushUse(mid, {
          entityCollection: 'equipments',
          entityId: eq.id,
          entityName: eq.name || eq.id,
          relationLabel: '用于锻造装备',
        });
      }
    }
    if (typeof eq.craft_cost === 'number' && eq.craft_cost > 0) {
      goldFlows.push({
        direction: 'outflow',
        sourceCollection: 'equipments',
        entityId: eq.id,
        entityName: eq.name || eq.id,
        amount: eq.craft_cost,
        ruleText: `装备锻造金币消耗 (-${eq.craft_cost})`,
      });
    }
  }

  // 3. Characters -> starting gear & exclusive artifact (uses)
  for (const ch of project.databases.characters ?? []) {
    if (ch.exclusive_artifact_id) {
      pushUse(ch.exclusive_artifact_id, {
        entityCollection: 'characters',
        entityId: ch.id,
        entityName: ch.name || ch.id,
        relationLabel: '角色专属神器绑定',
      });
    }
    for (const eqId of ch.starting_equipment_ids ?? []) {
      pushUse(eqId, {
        entityCollection: 'characters',
        entityId: ch.id,
        entityName: ch.name || ch.id,
        relationLabel: '角色初始装备',
      });
    }
  }

  // 4. Chests & Nodes -> chest fixed/random loot (sources), keys (uses), gold
  let chestCount = 0;
  let springCount = 0;
  for (const node of project.databases.chests_and_nodes ?? []) {
    if (node.node_kind === 'spring') springCount++;
    else if (node.node_kind === 'chest' || !node.node_kind) chestCount++;

    if (node.required_key_item_id) {
      pushUse(node.required_key_item_id, {
        entityCollection: 'chests_and_nodes',
        entityId: node.id,
        entityName: node.name || node.id,
        relationLabel: '开启宝箱/机关钥匙',
      });
    }
    for (const itemId of node.loot_item_ids ?? []) {
      pushSource(itemId, {
        entityCollection: 'chests_and_nodes',
        entityId: node.id,
        entityName: node.name || node.id,
        relationLabel: '宝箱基础掉落',
      });
    }
    for (const fx of node.fixed_rewards ?? []) {
      pushSource(fx.item_id, {
        entityCollection: 'chests_and_nodes',
        entityId: node.id,
        entityName: node.name || node.id,
        relationLabel: '宝箱固定奖励',
        detail: typeof fx.quantity === 'number' ? `×${fx.quantity}` : '数量待定',
      });
    }
    for (const rp of node.random_loot_pool ?? []) {
      pushSource(rp.item_id, {
        entityCollection: 'chests_and_nodes',
        entityId: node.id,
        entityName: node.name || node.id,
        relationLabel: '宝箱随机奖池',
        detail:
          typeof rp.drop_rate === 'number'
            ? `概率 ${rp.drop_rate}`
            : typeof rp.weight === 'number'
            ? `权重 ${rp.weight}`
            : '权重/概率待定',
      });
    }
    const goldVal = typeof node.fixed_gold === 'number' ? node.fixed_gold : node.value;
    if (typeof goldVal === 'number' && goldVal > 0) {
      goldFlows.push({
        direction: 'inflow',
        sourceCollection: 'chests_and_nodes',
        entityId: node.id,
        entityName: node.name || node.id,
        amount: goldVal,
        ruleText: `宝箱/资源点金币产出 (+${goldVal})`,
      });
    }
  }

  // 5. Encounters -> guaranteed & random rewards (sources) + gold
  for (const enc of project.databases.encounters ?? []) {
    for (const itemId of enc.rewards?.guaranteed_item_ids ?? []) {
      pushSource(itemId, {
        entityCollection: 'encounters',
        entityId: enc.id,
        entityName: enc.name || enc.id,
        relationLabel: '战斗遭遇保底奖励',
      });
    }
    for (const rp of enc.rewards?.random_loot_pool ?? []) {
      pushSource(rp.item_id, {
        entityCollection: 'encounters',
        entityId: enc.id,
        entityName: enc.name || enc.id,
        relationLabel: '战斗遭遇随机奖池',
      });
    }
    if (typeof enc.rewards?.gold === 'number' && enc.rewards.gold > 0) {
      goldFlows.push({
        direction: 'inflow',
        sourceCollection: 'encounters',
        entityId: enc.id,
        entityName: enc.name || enc.id,
        amount: enc.rewards.gold,
        ruleText: `遭遇胜利金币奖励 (+${enc.rewards.gold})`,
      });
    }
  }

  // 6. Altars & Quests
  for (const alt of project.databases.altars ?? []) {
    for (const itemId of alt.reward_item_ids ?? []) {
      pushSource(itemId, {
        entityCollection: 'altars',
        entityId: alt.id,
        entityName: alt.name || alt.id,
        relationLabel: '祭坛奖励',
      });
    }
    for (const tier of alt.tiers ?? []) {
      for (const itemId of tier.effect_item_ids ?? []) {
        pushSource(itemId, {
          entityCollection: 'altars',
          entityId: alt.id,
          entityName: alt.name || alt.id,
          relationLabel: `祭坛 ${tier.tier} 阶关联道具`,
        });
      }
    }
    if (alt.recorded_equipment_id) {
      pushUse(alt.recorded_equipment_id, {
        entityCollection: 'altars',
        entityId: alt.id,
        entityName: alt.name || alt.id,
        relationLabel: '祭坛记录淬炼装备',
      });
    }
    if (typeof alt.cost_gold === 'number' && alt.cost_gold > 0) {
      goldFlows.push({
        direction: 'outflow',
        sourceCollection: 'altars',
        entityId: alt.id,
        entityName: alt.name || alt.id,
        amount: alt.cost_gold,
        ruleText: `祭坛献祭金币消耗 (-${alt.cost_gold})`,
      });
    }
  }

  for (const q of project.databases.quests ?? []) {
    for (const itemId of q.reward_item_ids ?? []) {
      pushSource(itemId, {
        entityCollection: 'quests',
        entityId: q.id,
        entityName: q.name || q.id,
        relationLabel: '任务/剧情奖励',
      });
    }
  }

  // 7. Shops -> goods (source) + currency_item_id (use) + gold outflow
  const shops = (project.databases.shops ?? []) as ShopRecord[];
  for (const sh of shops) {
    if (sh.currency_item_id) {
      pushUse(sh.currency_item_id, {
        entityCollection: 'shops',
        entityId: sh.id,
        entityName: sh.name || sh.id,
        relationLabel: '作为商店交易代币',
      });
    }
    for (const g of sh.goods ?? []) {
      pushSource(g.item_id, {
        entityCollection: 'shops',
        entityId: sh.id,
        entityName: sh.name || sh.id,
        relationLabel: '商店可购买商品',
        detail:
          typeof g.buy_price === 'number' ? `售价 ${g.buy_price}` : '价格待定',
      });
      if (sh.currency_kind !== 'item' && typeof g.buy_price === 'number' && g.buy_price > 0) {
        goldFlows.push({
          direction: 'outflow',
          sourceCollection: 'shops',
          entityId: sh.id,
          entityName: `${sh.name || sh.id} · ${rowMap.get(g.item_id)?.name || g.item_id}`,
          amount: g.buy_price,
          ruleText: `商店单次购买金币支出 (-${g.buy_price})`,
        });
      }
    }
  }

  // 8. Items/Materials self relations & sell inflow
  for (const row of rowMap.values()) {
    if (!row.unsellable && typeof row.sellPrice === 'number' && row.sellPrice > 0) {
      pushUse(row.id, {
        entityCollection: row.collection,
        entityId: row.id,
        entityName: row.name,
        relationLabel: '可出售换取金币',
        detail: `卖价 +${row.sellPrice}`,
      });
      goldFlows.push({
        direction: 'inflow',
        sourceCollection: row.collection,
        entityId: row.id,
        entityName: row.name,
        amount: row.sellPrice,
        ruleText: `出售道具/材料换取金币 (+${row.sellPrice})`,
      });
    }

    if (row.unsellable && typeof row.sellPrice === 'number' && row.sellPrice > 0) {
      row.economyWarnings.push(`已勾选不可出售 (unsellable)，但仍填写了 sell_price=${row.sellPrice}`);
    }

    row.isOrphanSource = row.sources.length === 0 && row.manualSourcesText.length === 0;
    row.isOrphanUse = row.uses.length === 0;
  }

  const resources = Array.from(rowMap.values()).sort((a, b) => a.id.localeCompare(b.id));
  const orphanedResources = resources.filter((r) => r.isOrphanSource || r.isOrphanUse);

  const totalConfirmedGoldInflowSample = goldFlows
    .filter((g) => g.direction === 'inflow' && typeof g.amount === 'number')
    .reduce((acc, g) => acc + (g.amount ?? 0), 0);
  const totalConfirmedGoldOutflowSample = goldFlows
    .filter((g) => g.direction === 'outflow' && typeof g.amount === 'number')
    .reduce((acc, g) => acc + (g.amount ?? 0), 0);

  return {
    resources,
    orphanedResources,
    goldFlows,
    totalConfirmedGoldInflowSample,
    totalConfirmedGoldOutflowSample,
    summary: {
      totalTrackedResources: resources.length,
      noSourceCount: resources.filter((r) => r.isOrphanSource).length,
      noUseCount: resources.filter((r) => r.isOrphanUse).length,
      shopCount: shops.length,
      chestCount,
      springCount,
    },
  };
}
