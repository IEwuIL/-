import { CustomBrush, GridDirection, MonsterAggroShape, TowerFloor } from '../schema/magicTowerSchema';

export type WorkbenchDatabaseCollectionKey =
  | 'characters'
  | 'classes'
  | 'monsters'
  | 'equipments'
  | 'skills'
  | 'buffs'
  | 'items'
  | 'materials'
  | 'chests_and_nodes'
  | 'altars'
  | 'quests'
  | 'encounters'
  | 'shops';

export type WorkbenchEntityKind =
  | 'character'
  | 'class'
  | 'monster'
  | 'equipment'
  | 'skill'
  | 'buff'
  | 'item'
  | 'material'
  | 'resource_node'
  | 'altar'
  | 'quest'
  | 'encounter'
  | 'shop';

/**
 * 所有工作台实体记录的统一基础结构：
 * - id: 稳定唯一 ID（如 CHAR-001, MON-001），绝不依赖显示名称
 * - name: 人类可读名称，修改 name 不会影响任何引用关系
 * - [extra: string]: 未知字段直接保留在原对象节点上
 */
export type RecordDraftStatus = 'confirmed' | 'draft';

export interface WorkbenchRecordBase {
  id: string;
  name: string;
  name_en?: string;
  description?: string;
  tags?: string[];
  notes?: string;
  draft_status?: RecordDraftStatus;
  [extra: string]: unknown;
}

export interface MapCellPlacement {
  floor_id: string;
  row: number;
  col: number;
  notes?: string;
}

export interface LootPoolEntry {
  item_id: string;
  weight?: number | null;
  drop_rate?: number | null;
  min_qty?: number | null;
  max_qty?: number | null;
  rarity?: string;
  condition?: string;
  reward_source?: string;
}

export interface FixedRewardEntry {
  item_id: string;
  quantity?: number | null;
  notes?: string;
}

export type CaRoleType =
  | 'ad_melee'
  | 'ap_melee'
  | 'ad_ranged'
  | 'ap_ranged'
  | 'ad_tank'
  | 'ap_healer'
  | 'ad_control'
  | 'ap_control'
  // Legacy CA v0.1 values retained for backward compatibility with imported fixtures
  | 'melee_dps'
  | 'ranged_dps'
  | 'magic_melee'
  | 'magic_ranged'
  | 'tank'
  | 'healer'
  | 'control';

export type CaWeaponType =
  | 'melee_weapons'
  | 'ranged_weapons'
  | 'melee_implements'
  | 'ranged_implements'
  // Legacy CA v0.1 values retained for backward compatibility with imported fixtures
  | 'blade'
  | 'bow'
  | 'holy_weapon'
  | 'holy_tome'
  | 'heavy';

export type CaQualityType =
  | 'common'
  | 'fine'
  | 'excellent'
  | 'epic'
  | 'legendary'
  | 'artifact';

export type CaSlotType =
  | 'weapon'
  | 'head'
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'ring'
  | 'amulet'
  | 'collar';

export type CaElementType = 'fire' | 'ice' | 'thunder' | 'wind' | 'earth' | 'light' | 'dark';

export type CaBandType = 'small' | 'medium' | 'large' | 'extreme' | null;

export type CaMonsterTier = 'normal' | 'elite' | 'boss' | null;

export type CaBuffCategory =
  | 'abnormal_buff'
  | 'abnormal_state'
  | 'buff'
  | 'trait'
  | 'artifact_state';

export type CaDurationUnit = 'turn' | 'minute' | 'battle' | 'until_leave';

export interface CaDurationSpec {
  unit: CaDurationUnit;
  value: number | null;
  note?: string;
}

export type CaItemCategory =
  | 'consumable'
  | 'material'
  | 'quest'
  | 'collectible'
  | 'book'
  | 'antiquity';

export type CaMaterialLine = 'weapon' | 'weapon_special' | 'armor' | 'artifact';

export type CaChestTier = 'normal' | 'silver' | 'gold' | 'rainbow' | 'red';

export type CaFloorEntityType =
  | 'start'
  | 'stairs'
  | 'door'
  | 'monster'
  | 'item'
  | 'chest'
  | 'spring'
  | 'altar'
  | 'event'
  | 'marker';

export interface CaDerivedStats {
  hp?: number | null;
  pp?: number | null;
  physical_attack?: number | null;
  physical_defense?: number | null;
  magic_attack?: number | null;
  magic_defense?: number | null;
  element_affinity?: number | null;
  element_resistance?: number | null;
  accuracy?: number | null;
  evasion?: number | null;
  speed?: number | null;
  sacred_scarab?: number | null;
  pyramid_energy?: number | null;
  soul_penetration?: number | null;
  damage_reduction?: number | null;
  critical_damage?: number | null;
}

export interface CaStartEquipmentEntry {
  slot: CaSlotType;
  item_id: string | null;
}

export interface CaContractEnvelopeMeta {
  schema_version: string;
  project_id: string;
  official_version: string | null;
  source: string;
  source_snapshot_hash: string;
  exported_at: string;
  generator?: string;
  /** True if the imported contract explicitly contained real floor definitions; false when contract had floors: [] */
  has_contract_floors?: boolean;
  /** Canonical design digest captured on import to keep unmodified roundtrips identical */
  imported_design_digest?: string;
  /** Preserved explicit presence flags for optional empty arrays/objects when imported */
  optional_presence?: Record<string, Record<string, boolean>>;
  /** Preserved DSH proposal base_fingerprint traceability across approved commits */
  dsh_base_fingerprints?: string[];
  /** Latest DSH approval audit ID applied to this CA contract project */
  last_dsh_audit_id?: string;
}

export interface CharacterSixStats {
  str?: number | null;
  dex?: number | null;
  con?: number | null;
  int?: number | null;
  wis?: number | null;
  div?: number | null;
  /** Legacy read-compatibility field for divinity; new writes go to `div`. */
  cha?: number | null;
  [statKey: string]: number | string | null | undefined;
}

export interface CharacterRecord extends WorkbenchRecordBase {
  class_id?: string;
  role?: CaRoleType;
  weapon_type?: CaWeaponType;
  artifact_id?: string | null;
  six_stats?: CharacterSixStats;
  attribute_points?: number | null;
  flexible_points?: number | null;
  affinity?: Partial<Record<CaElementType, number | null>>;
  resistance?: Partial<Record<CaElementType, number | null>>;
  traits?: string[];
  divine_traits?: string[];
  trait_skill_ids?: string[];
  divine_trait_skill_ids?: string[];
  bio?: string;
  base_stats?: CaDerivedStats;
  start_equipment?: CaStartEquipmentEntry[];
  growth_data?: Record<string, number | string | null>;
  allowed_weapon_types?: string[];
  exclusive_artifact_id?: string;
  background?: string;
  starting_equipment_ids?: string[];
  skill_ids?: string[];
  starting_buff_ids?: string[];
}

export interface ClassRecord extends WorkbenchRecordBase {
  role?: CaRoleType;
  weapon_types?: CaWeaponType[];
  role_positioning?: string;
  skill_ids?: string[];
  allowed_equipment_tags?: string[];
  weapon_restrictions?: string[];
  class_attributes?: Record<string, number | string | boolean | null>;
}

export interface MonsterDropConfig {
  item_id: string;
  drop_rate?: number | string | null;
  quantity?: string;
  condition?: string;
}

export interface MonsterRecord extends WorkbenchRecordBase {
  category?: 'minion' | 'elite' | 'boss' | string;
  level?: number | null;
  /** CA Contract difficulty_band: raw difficulty score (4-95), NOT tier and NOT 1-10 grade */
  difficulty_band?: number | null;
  tier?: CaMonsterTier;
  hp_grade?: number | null;
  patk_grade?: number | null;
  pdef_grade?: number | null;
  mdef_grade?: number | null;
  affinity?: Record<string, number | null>;
  resistance?: Record<string, number | null>;
  accuracy?: number | null;
  evasion?: number | null;
  traits?: string[];
  ai?: string;
  phases?: string[];
  model_id?: string;
  tint_color?: string;
  hp?: number | null;
  atk?: number | null;
  def?: number | null;
  magic_attack?: number | null;
  magic_defense?: number | null;
  pp?: number | null;
  speed?: number | null;
  gold?: number | null;
  is_boss?: boolean;
  skill_ids?: string[];
  buff_ids?: string[];
  drop_item_ids?: string[];
  drop_configs?: MonsterDropConfig[];
  behavior_rules?: string;
  codex_info?: string;
  power_perception?: string;
  region?: number | string | null;
  floor_ids?: string[];
}

export interface ExtensibleEffectEntry {
  effect_type: string;
  summary: string;
  params?: Record<string, unknown>;
  status?: 'confirmed' | 'tbd';
}

export interface CraftMaterialRequirement {
  material_id: string;
  quantity?: number | null;
}

export interface EquipmentStatModifier {
  stat: string;
  op: 'add' | 'sub';
  value: string;
}

export interface EquipmentForgingBonusRow {
  stat: string;
  op: 'add' | 'sub';
  levels: string[];
}

export interface EquipmentRecord extends WorkbenchRecordBase {
  equipment_kind?: 'weapon' | 'armor' | 'accessory' | string;
  quality?: CaQualityType;
  slot?: CaSlotType | string;
  weapon_type?: CaWeaponType | string;
  effects?: string[];
  patk_band?: CaBandType;
  pdef_band?: CaBandType;
  matk_band?: CaBandType;
  mdef_band?: CaBandType;
  hp?: number | null;
  pp?: number | null;
  accuracy?: number | null;
  evasion?: number | null;
  speed?: number | null;
  affinity?: Record<string, number | null>;
  resistance?: Record<string, number | null>;
  source?: string;
  upgrade_path?: string[];
  rarity?: string;
  base_stats?: Record<string, number | string | null>;
  base_stat_modifiers?: EquipmentStatModifier[];
  forging_bonuses?: EquipmentForgingBonusRow[];
  quenching_stat_modifier?: EquipmentStatModifier | null;
  special_effects?: ExtensibleEffectEntry[];
  required_class_ids?: string[];
  allowed_weapon_tags?: string[];
  skill_ids?: string[];
  buff_ids?: string[];
  craft_material_ids?: string[];
  craft_materials?: CraftMaterialRequirement[];
  craft_cost?: number | string | null;
  sources?: string[];
}

export interface SkillRecord extends WorkbenchRecordBase {
  skill_kind?: 'active' | 'trait' | 'divine_trait' | string;
  owner_character_id?: string;
  learn_level?: 1 | 5 | 10 | 15 | 20 | 25 | 30 | 35 | number;
  max_level?: number;
  scarab_compatible?: boolean;
  element?: CaElementType;
  cost?: Record<string, number | null>;
  target?: string;
  aoe?: boolean;
  effects?: string[];
  pp_cost?: number | string | null;
  target_type?: string;
  area_of_effect?: string;
  damage_or_heal?: string;
  duration?: string;
  trigger_condition?: string;
  effect_params?: Record<string, unknown>;
  buff_ids?: string[];
  required_class_ids?: string[];
}

export interface BuffRecord extends WorkbenchRecordBase {
  category?: CaBuffCategory;
  stacks?: number | null;
  duration_spec?: CaDurationSpec | null;
  dispellable?: boolean;
  effects?: string[];
  trigger?: string;
  polarity?: 'buff' | 'debuff' | 'neutral';
  effect_summary?: string;
  duration?: string;
  stack_rule?: string;
  trigger_condition?: string;
  dispel_method?: string;
  effect_params?: Record<string, unknown>;
}

export interface ItemRecord extends WorkbenchRecordBase {
  category?: string;
  quality?: CaQualityType;
  stack_limit?: number | null;
  effects?: string[];
  gold_value?: number | null;
  source?: string;
  usable_in_battle?: boolean;
  once_per_run?: boolean;
  item_subtype?: string;
  rarity?: string;
  usage?: string;
  effect_description?: string;
  use_restrictions?: string;
  unsellable?: boolean;
  undroppable?: boolean;
  sources?: string[];
  sell_price?: number | null;
  key_color?: string;
  value?: number | null;
  tint_color?: string;
  model_id?: string;
  buff_ids?: string[];
  related_material_ids?: string[];
  /** 特殊容器规则（如雪花石膏瓶）直接引用圣泉规则，不重复写死数值 */
  fillable_from_spring_kinds?: Array<'isis' | 'nut'>;
  linked_spring_node_ids?: string[];
  single_run_use_limit?: number | null;
  reuses_target_recovery_rule?: boolean;
  custom_attributes?: Record<string, unknown>;
}

export interface MaterialRecord extends WorkbenchRecordBase {
  category?: string;
  quality?: CaQualityType;
  stack_limit?: number | null;
  material_line?: CaMaterialLine;
  effects?: string[];
  gold_value?: number | null;
  source?: string;
  tier?: number | null;
  rarity?: string;
  usage?: string;
  effect_description?: string;
  use_restrictions?: string;
  unsellable?: boolean;
  undroppable?: boolean;
  sources?: string[];
  sell_price?: number | null;
  related_material_ids?: string[];
  custom_attributes?: Record<string, unknown>;
}

export interface ChestTriggerConditions {
  require_key_item?: boolean;
  required_defeat_encounter_id?: string;
  post_boss_scatter?: boolean;
  unlock_condition_text?: string;
}

export interface SpringExtraDrinkRule {
  boosted_by_altar_id?: string;
  extra_drinks_when_non_depleted?: number | null;
  rule_notes?: string;
}

export interface ResourceNodeRecord extends WorkbenchRecordBase {
  node_kind?: 'chest' | 'spring' | 'resource' | 'corpse' | 'other';
  chest_tier?: 'normal' | 'silver' | 'gold' | 'rainbow' | 'boss_red';
  fixed?: boolean;
  spring_kind?: 'isis' | 'nut';
  tint_color?: string;
  value?: number | null;
  is_boss_reward?: boolean;
  model_id?: string;
  required_key_item_id?: string;
  loot_item_ids?: string[];
  floor_ids?: string[];
  map_positions?: MapCellPlacement[];
  // 宝箱扩展字段
  rarity?: string;
  reward_source?: string;
  fixed_gold?: number | null;
  fixed_rewards?: FixedRewardEntry[];
  random_loot_pool?: LootPoolEntry[];
  linked_encounter_id?: string;
  trigger_conditions?: ChestTriggerConditions;
  // 圣泉与资源点扩展字段
  recovery_type?: 'hp_percent' | 'pp_percent' | 'hp_flat' | 'pp_flat' | 'mixed' | 'tbd';
  recovery_value?: number | null;
  recovery_unit?: 'percent' | 'flat';
  depleted?: boolean;
  max_drinks?: number | null;
  remaining_drinks?: number | null;
  extra_drink_rule?: SpringExtraDrinkRule;
  custom_attributes?: Record<string, unknown>;
}

export type AltarArchetype =
  | 'ren'
  | 'ka'
  | 'isfet'
  | 'apep'
  | 'texts'
  | 'maat'
  | 'hapi'
  | 'khepri'
  | 'bastet'
  | 'custom';

export interface AltarTierConfig {
  tier: 1 | 2 | 3 | 4;
  label?: string;
  effect_summary: string;
  effects?: string[];
  cost?: string[];
  effect_params?: Record<string, number | string | boolean | null>;
  cost_summary?: string;
  cost_params?: Record<string, number | string | boolean | null>;
  grant_buff_ids?: string[];
  effect_item_ids?: string[];
  duration_turns?: number | null;
  status?: 'confirmed' | 'tbd';
}

export interface AltarTouchRules {
  globally_unique: boolean;
  independent_counter: boolean;
  clamp_at_tier_4: boolean;
  reset_on_reenter_pyramid: boolean;
  max_altar_effects_per_character_per_run: number | null;
  duration_rule: 'until_leave_pyramid' | 'fixed_turns' | 'instant' | 'tbd';
  duration_turns?: number | null;
  applicable_scope: 'single_character' | 'whole_party' | 'equipped_item' | 'tbd';
  require_bypassable_path: boolean;
}

export interface AltarLeaveSettlement {
  settle_mode:
    | 'none'
    | 'remove_only'
    | 'grant_pyramid_bonus'
    | 'convert_recorded_equipment'
    | 'custom'
    | 'tbd';
  remove_status_on_leave: boolean;
  reward_formula?: string;
  settlement_notes?: string;
}

export interface AltarRecord extends WorkbenchRecordBase {
  altar_kind?: 'curse' | 'blessing' | 'demon' | 'goddess' | 'other';
  altar_archetype?: AltarArchetype;
  region?: number | null;
  rules?: string[];
  tint_color?: string;
  model_id?: string;
  cost_hp?: number | null;
  cost_gold?: number | null;
  cost_sanity?: number | null;
  grant_buff_ids?: string[];
  reward_item_ids?: string[];
  floor_ids?: string[];
  map_positions?: MapCellPlacement[];
  tiers?: AltarTierConfig[];
  touch_rules?: AltarTouchRules;
  on_leave_pyramid_settlement?: AltarLeaveSettlement;
  recorded_equipment_id?: string;
  affected_chest_ids?: string[];
  rule_notes?: string;
  custom_attributes?: Record<string, unknown>;
}

export interface QuestRecord extends WorkbenchRecordBase {
  quest_kind?: 'quest' | 'story';
  giver_npc_id?: string;
  prerequisite_quest_ids?: string[];
  objectives?: string[];
  rewards?: string[];
  region?: number | null;
  failure_conditions?: string[];
  target_monster_ids?: string[];
  reward_item_ids?: string[];
  floor_ids?: string[];
}

export interface EncounterMapLocation {
  floor_id?: string;
  cell_coord?: { row: number; col: number } | null;
  trigger_type?: 'step_on' | 'interact' | 'boss_room' | 'ambush' | 'scripted' | string;
  region?: string;
}

export interface EncounterAllySlot {
  slot_index: number;
  formation_row?: 'front' | 'back' | string;
  formation_col?: number;
  character_id: string;
  initial_hp?: number | null;
  initial_pp?: number | null;
  initial_sanity?: number | null;
  initial_buff_ids?: string[];
  notes?: string;
}

export interface EncounterEnemySlot {
  slot_index: number;
  formation_row?: 'front' | 'back' | string;
  formation_col?: number;
  monster_id: string;
  count?: number | null;
  initial_buff_ids?: string[];
  hp_override?: number | null;
  atk_override?: number | null;
  notes?: string;
}

export interface EncounterBattleRules {
  turn_mode?: 'speed_order' | 'ally_first' | 'enemy_first' | 'tbd' | string;
  allow_escape?: boolean | null;
  escape_rule?: string;
  environment_tags?: string[];
  environment_buff_ids?: string[];
  buff_duration_stagnant?: boolean;
  special_round_mechanics?: string;
  rule_params?: Record<string, number | string | boolean | null>;
  rule_notes?: string;
}

export interface EncounterRewards {
  reuse_monster_drops?: boolean;
  gold?: number | null;
  exp?: number | null;
  guaranteed_item_ids?: string[];
  random_loot_pool?: LootPoolEntry[];
  notes?: string;
}

export interface EncounterRecord extends WorkbenchRecordBase {
  encounter_kind?: 'normal' | 'elite' | 'boss' | 'ambush' | 'event' | 'other';
  forced?: boolean;
  floor_ids?: string[];
  map_location?: EncounterMapLocation;
  ally_slots?: EncounterAllySlot[];
  ally_global_buff_ids?: string[];
  enemy_slots?: EncounterEnemySlot[];
  battle_rules?: EncounterBattleRules;
  rewards?: EncounterRewards;
  contract_rewards?: string[];
}

export interface ShopGoodsEntry {
  item_id: string;
  buy_price?: number | null;
  stock_limit?: number | null;
  unlock_condition?: string;
  notes?: string;
}

export interface ShopRecord extends WorkbenchRecordBase {
  shop_kind?: 'merchant' | 'blacksmith' | 'apothecary' | 'pyramid_trader' | 'other';
  npc_id?: string;
  currency_kind?: 'gold' | 'item' | 'tbd';
  currency_item_id?: string;
  floor_ids?: string[];
  map_positions?: MapCellPlacement[];
  goods?: ShopGoodsEntry[];
}

export interface WorkbenchDatabases {
  characters: CharacterRecord[];
  classes: ClassRecord[];
  monsters: MonsterRecord[];
  equipments: EquipmentRecord[];
  skills: SkillRecord[];
  buffs: BuffRecord[];
  items: ItemRecord[];
  materials: MaterialRecord[];
  chests_and_nodes: ResourceNodeRecord[];
  altars: AltarRecord[];
  quests: QuestRecord[];
  encounters: EncounterRecord[];
  shops: ShopRecord[];
  /** 未来或外部扩展的未知集合原样保留 */
  [extraCollection: string]: unknown;
}

export interface WorkbenchMeta {
  project_id: string;
  name: string;
  game_title: string;
  version: string;
  description?: string;
  author?: string;
  created_at: string;
  updated_at: string;
  [extra: string]: unknown;
}

export type DesignDocStatus = 'confirmed' | 'to_discuss' | 'to_complete' | 'deprecated';

export type RoomCategory =
  | 'normal'
  | 'puzzle'
  | 'trap'
  | 'combat_puzzle'
  | 'sanctuary'
  | 'quest_space'
  | 'key_locked'
  | 'circular_space'
  | 'boss_chamber'
  | 'secret'
  | 'custom';

export type RoomCameraView = 'top_down' | 'side_view' | 'isometric' | 'first_person' | 'hybrid' | 'tbd';

export interface RoomEntranceExitSpec {
  id: string;
  label: string;
  kind: 'entrance' | 'exit' | 'door';
  row?: number | null;
  col?: number | null;
  door_brush_id?: string;
  target_room_id?: string;
  target_floor_id?: string;
  target_row?: number | null;
  target_col?: number | null;
  passage_rule: 'open' | 'key_locked' | 'gimmick_unlock' | 'one_way' | 'state_dependent' | 'quest_locked';
  one_way_direction?: GridDirection;
  required_key_item_id?: string;
  unlock_gimmick_ids?: string[];
  unlock_state_id?: string;
  notes?: string;
}

export interface MazeRoomRegion {
  id: string;
  name: string;
  floor_id: string;
  area_group_id?: string;
  region_name?: string;
  room_type: RoomCategory;
  custom_room_type?: string;
  camera_view: RoomCameraView;
  color?: string;
  bounds?: { min_row: number; min_col: number; max_row: number; max_col: number };
  cells: Array<{ row: number; col: number }>;
  entrances_exits: RoomEntranceExitSpec[];
  extra_entity_refs?: string[];
  completion_condition: string;
  reset_rule: string;
  reward_rule: string;
  first_enter_hint: string;
  quest_ids: string[];
  required_key_item_ids: string[];
  is_one_way?: boolean;
  is_circular_loop?: boolean;
  special_wall_notes?: string;
  design_status: DesignDocStatus;
  notes: string;
  node_pos?: { x: number; y: number };
  [extra: string]: unknown;
}

export interface SpecialAreaGroup {
  id: string;
  name: string;
  room_ids: string[];
  quest_ids: string[];
  required_key_item_ids: string[];
  is_circular: boolean;
  traversal_rules: string;
  reachability_notes: string;
  design_status: DesignDocStatus;
  notes: string;
}

export interface RoomAreaConnection {
  id: string;
  from_room_id: string;
  to_room_id: string;
  bidirectional: boolean;
  connection_kind:
    | 'corridor'
    | 'door'
    | 'stairs'
    | 'one_way'
    | 'circular_loop'
    | 'rotational_align'
    | 'gimmick_gate'
    | 'quest_portal'
    | 'custom';
  custom_kind?: string;
  required_key_item_id?: string;
  required_gimmick_ids: string[];
  required_state_ids: string[];
  quest_ids: string[];
  reachability_condition: string;
  notes: string;
}

export type GimmickLinkEndpointKind =
  | 'gimmick'
  | 'monster_cell'
  | 'room'
  | 'map_state'
  | 'env_state'
  | 'hazard';

export type GimmickLinkRelationType =
  | 'triggers'
  | 'multi_and_gate'
  | 'multi_or_gate'
  | 'toggles_state'
  | 'converge_attack'
  | 'sequence_next'
  | 'env_alters_aggro'
  | 'unlocks_passage'
  | 'resets'
  | 'custom';

export interface GimmickLinkEdge {
  id: string;
  label: string;
  source_kind: GimmickLinkEndpointKind;
  source_floor_id: string;
  source_id: string;
  target_kind: GimmickLinkEndpointKind;
  target_floor_id: string;
  target_id: string;
  relation_type: GimmickLinkRelationType;
  custom_relation?: string;
  sequence_order?: number | null;
  and_group_id?: string;
  condition_text: string;
  notes: string;
}

export interface GimmickFlowNodePosition {
  key: string;
  x: number;
  y: number;
}

export type MapStateDeltaAction =
  | 'move_from'
  | 'appear'
  | 'disappear'
  | 'rotate_tile'
  | 'block'
  | 'unblock'
  | 'open_passage'
  | 'close_passage'
  | 'replace_brush'
  | 'water_flood'
  | 'water_drain';

export interface MapStateTileDelta {
  id: string;
  row: number;
  col: number;
  action: MapStateDeltaAction;
  brush_id?: string;
  source_row?: number;
  source_col?: number;
  rotation_deg?: 0 | 90 | 180 | 270;
  blocked?: boolean | null;
  note?: string;
}

export interface RoomRotationTransform {
  room_id: string;
  rotation_deg: 0 | 90 | 180 | 270;
  passage_changes: string;
  notes?: string;
}

export interface EnvMonsterAggroOverride {
  id: string;
  row: number;
  col: number;
  aggro_shape?: MonsterAggroShape;
  aggro_range?: number;
  custom_cells?: Array<{ row: number; col: number }>;
  notes?: string;
}

export interface FloorMapStatePreset {
  id: string;
  name: string;
  floor_id: string;
  order_index: number;
  trigger_summary: string;
  linked_gimmick_ids: string[];
  tile_deltas: MapStateTileDelta[];
  room_transforms: RoomRotationTransform[];
  monster_aggro_overrides: EnvMonsterAggroOverride[];
  notes: string;
}

export interface PuzzlePhaseOperableObject {
  id: string;
  floor_id: string;
  kind: 'gimmick' | 'cell' | 'room';
  target_id: string;
  label: string;
}

export interface PuzzlePhaseBranch {
  id: string;
  label: string;
  condition: string;
  target_phase_id?: string;
  ending_kind: 'continue' | 'success_ending' | 'fail_reset' | 'alternate_ending' | 'branch';
  outcome_notes?: string;
}

export interface PuzzlePhaseNode {
  id: string;
  name: string;
  stage_order: number;
  scene_state_id?: string;
  scene_state_summary: string;
  operable_objects: PuzzlePhaseOperableObject[];
  triggerable_gimmick_ids: string[];
  trigger_condition: string;
  state_changes: string;
  success_condition: string;
  failure_condition: string;
  branches: PuzzlePhaseBranch[];
  notes?: string;
}

export interface PuzzleDesignSpec {
  id: string;
  name: string;
  floor_ids: string[];
  room_ids: string[];
  design_status: DesignDocStatus;
  description: string;
  design_purpose: string;
  reference_works: string;
  teaching_goal: string;
  trigger_rules: string;
  completion_conditions: string;
  failure_handling: string;
  reset_rules: string;
  reward_rules: string;
  notes: string;
  initial_phase_id?: string;
  phases: PuzzlePhaseNode[];
}

export interface HazardWaveEntry {
  id: string;
  wave_index: number;
  name: string;
  warning_time: string;
  duration: string;
  danger_cells: Array<{ row: number; col: number }>;
  event_content: string;
  spawn_monster_ids: string[];
  spawn_cells: Array<{ row: number; col: number }>;
  trigger_gimmick_ids: string[];
  notes?: string;
}

export interface HazardZoneWaveSpec {
  id: string;
  name: string;
  floor_id: string;
  room_id?: string;
  puzzle_id?: string;
  puzzle_phase_id?: string;
  countdown_or_warning: string;
  repeatable: boolean;
  repeat_rule: string;
  design_status: DesignDocStatus;
  notes: string;
  waves: HazardWaveEntry[];
}

export interface DesignNoteEntry {
  id: string;
  title: string;
  category: 'puzzle' | 'level' | 'mechanism' | 'narrative' | 'general';
  design_status: DesignDocStatus;
  linked_floor_ids: string[];
  linked_room_ids: string[];
  linked_puzzle_ids: string[];
  linked_gimmick_ids: string[];
  description: string;
  design_purpose: string;
  reference_works: string;
  teaching_goal: string;
  trigger_rules: string;
  completion_conditions: string;
  failure_handling: string;
  reset_rules: string;
  reward_rules: string;
  notes: string;
  updated_at: string;
}

export interface CombatAndSkillDesignDoc {
  id: string;
  title: string;
  doc_kind: 'combat_type' | 'skill_spec' | 'presentation_req';
  battle_category: 'normal' | 'puzzle' | 'elite' | 'boss' | 'other';
  linked_skill_id?: string;
  linked_encounter_id?: string;
  design_status: DesignDocStatus;
  design_goal: string;
  retreat_rule: string;
  reset_rule: string;
  supply_rule: string;
  skill_description: string;
  skill_effect_text: string;
  hp_recovery_rule: string;
  pp_recovery_rule: string;
  combat_ui_requirements: string;
  character_speech_anim_requirements: string;
  notes: string;
  updated_at: string;
}

export interface ProjectPuzzleDesignData {
  rooms: MazeRoomRegion[];
  area_groups: SpecialAreaGroup[];
  room_connections: RoomAreaConnection[];
  gimmick_links: GimmickLinkEdge[];
  flow_node_positions?: Record<string, { x: number; y: number }>;
  map_states: FloorMapStatePreset[];
  puzzles: PuzzleDesignSpec[];
  hazards: HazardZoneWaveSpec[];
  design_notes: DesignNoteEntry[];
  combat_docs: CombatAndSkillDesignDoc[];
  [extra: string]: unknown;
}

export interface WorkbenchMapSection {
  map_version: string;
  active_floor_id: string;
  brushes: CustomBrush[];
  floors: TowerFloor[];
  [extra: string]: unknown;
}

/**
 * Cthulhu Abyss Design Workbench 统一项目数据容器（Schema v2.0.0）
 */
export interface CthulhuAbyssProject {
  schema_version: string;
  meta: WorkbenchMeta;
  map: WorkbenchMapSection;
  databases: WorkbenchDatabases;
  puzzle_design?: ProjectPuzzleDesignData;
  ca_contract?: CaContractEnvelopeMeta;
  /** 顶层未知字段（如 DSH 扩展、Godot 配置或历史保留字段）原样保留 */
  [extra: string]: unknown;
}

export interface UnknownFieldEntry {
  path: string;
  key: string;
  kind: 'unknown_field' | 'unknown_collection';
}

export type WorkbenchValidationSeverity = 'error' | 'warning' | 'info';

export type WorkbenchValidationCategory =
  | 'schema_version'
  | 'required_fields'
  | 'data_types'
  | 'duplicate_ids'
  | 'reference_integrity'
  | 'map_topology';

export interface WorkbenchValidationIssue {
  id: string;
  severity: WorkbenchValidationSeverity;
  category: WorkbenchValidationCategory;
  path: string;
  title: string;
  detail: string;
  entity_id?: string;
}

export interface WorkbenchValidationReport {
  valid: boolean;
  errorCount: number;
  warningCount: number;
  infoCount: number;
  issues: WorkbenchValidationIssue[];
  stats: {
    totalEntities: number;
    totalFloors: number;
    totalBrushes: number;
    unknownFieldCount: number;
    countsByCollection: Record<WorkbenchDatabaseCollectionKey, number>;
  };
}
