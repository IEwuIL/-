export const SCHEMA_VERSION = '1.0.0' as const;
export const PROJECT_FORMAT_VERSION = '1.1.0' as const;
export const MAX_GRID_DIM = 50;
export const MIN_GRID_DIM = 5;
export const MIN_FLOOR_LEVEL = 0;
export const MAX_FLOOR_LEVEL = 50;
export const RAINBOW_TINT = 'rainbow' as const;

export type ObjectType = 'wall' | 'floor' | 'door' | 'stairs' | 'monster' | 'item';

export type ModelId =
  | 'wall_stone'
  | 'floor_slate'
  | 'floor_corridor'
  | 'floor_room'
  | 'terrain_special'
  | 'door_yellow'
  | 'door_blue'
  | 'door_red'
  | 'door_iron'
  | 'door_gold'
  | 'door_rainbow'
  | 'stairs_down'
  | 'stairs_up'
  | 'slime'
  | 'skeleton'
  | 'bat'
  | 'guard'
  | 'wizard_boss'
  | 'demon_lord'
  | 'key'
  | 'chest'
  | 'spring_isis'
  | 'spring_nut'
  | 'altar_curse'
  | 'altar_blessing'
  | 'altar_demon'
  | 'altar_goddess'
  | 'corpse'
  | 'pouch'
  | 'potion_red'
  | 'potion_blue'
  | 'gem_atk'
  | 'gem_def'
  | 'sword'
  | 'shield';

export type LockType = 'yellow' | 'blue' | 'red' | 'iron' | 'gold' | 'rainbow' | 'none';
export type KeyColor = 'yellow' | 'blue' | 'red' | 'gold' | 'rainbow' | 'none';
export type StairDirection = 'down' | 'up';
export type ChestTier = 'normal' | 'silver' | 'gold' | 'rainbow' | 'boss_red';
export type SpringKind = 'isis' | 'nut';
export type CellZoneTag = 'corridor' | 'room' | 'boss_zone' | 'special_terrain';
export type ItemSubtype =
  | 'key'
  | 'chest'
  | 'spring'
  | 'altar'
  | 'corpse'
  | 'pouch'
  | 'potion'
  | 'gem'
  | 'weapon'
  | 'shield';

export interface DoorProperties {
  lock_type: LockType;
  required_key_id: string;
  locked: boolean;
}

export interface StairsProperties {
  direction: StairDirection;
  target_floor: string;
  target_cell: {
    row: number;
    col: number;
  };
  /** 标记该楼梯是否为塔楼出入口，允许连接至暂未创建的边界外部楼层 */
  is_exit?: boolean;
}

export interface MonsterProperties {
  hp: number;
  atk: number;
  def: number;
  gold: number;
  is_boss?: boolean;
}

export interface ItemProperties {
  item_subtype: ItemSubtype;
  key_color: KeyColor;
  value: number;
  chest_tier?: ChestTier;
  spring_kind?: SpringKind;
}

export interface CustomBrush {
  id: string;
  name: string;
  object_type: ObjectType;
  model_id: ModelId;
  /** Hex color like "#22c55e" or special multi-color keyword "rainbow" */
  tint_color: string;
  builtin: boolean;
  /** Optional stable Workbench DB ID reference (e.g. MON-001, CHEST-001, ALTAR-001) */
  ref_id?: string;
  door_props?: DoorProperties;
  stairs_props?: StairsProperties;
  monster_props?: MonsterProperties;
  item_props?: ItemProperties;
  [extra: string]: unknown;
}

export type GridDirection = 'north' | 'east' | 'south' | 'west' | 'none';

export type MonsterAggroShape = 'none' | 'radius' | 'front_cone' | 'cross' | 'line' | 'custom_cells';

export type MonsterTacticalRelationKind =
  | 'protects'
  | 'protected_by'
  | 'aggro_transfer'
  | 'enrage_on_death'
  | 'phase_trigger'
  | 'custom';

export interface MonsterTacticalRelation {
  id: string;
  target_floor_id: string;
  target_row: number;
  target_col: number;
  relation_kind: MonsterTacticalRelationKind;
  custom_label?: string;
  notes?: string;
}

export interface CellMonsterTactical {
  facing?: GridDirection;
  aggro_shape?: MonsterAggroShape;
  aggro_range?: number;
  aggro_custom_cells?: Array<{ row: number; col: number }>;
  kill_order?: number | null;
  backstab_directions?: GridDirection[];
  relations?: MonsterTacticalRelation[];
  on_defeat_notes?: string;
  on_defeat_target_ids?: string[];
  tactical_notes?: string;
}

export type SpecialWallKind =
  | 'none'
  | 'illusory'
  | 'destructible'
  | 'mechanism_gate'
  | 'rotating_wall'
  | 'quest_barrier'
  | 'water_channel';

export interface CellPassageRules {
  one_way_direction?: GridDirection;
  special_wall_kind?: SpecialWallKind;
  required_key_item_id?: string;
  unlocked_by_gimmick_ids?: string[];
  state_visibility_notes?: string;
}

export type GimmickKind =
  | 'spikes'
  | 'hidden_arrow'
  | 'boulder'
  | 'switch'
  | 'crossbow'
  | 'movable_block'
  | 'rotatable_room_ctrl'
  | 'water_flow'
  | 'pressure_plate'
  | 'barrier_gate'
  | 'hazard_emitter'
  | 'custom';

export interface GimmickKindMeta {
  kind: GimmickKind;
  label: string;
  glyph: string;
  default_color: string;
  supports_directional_ray?: boolean;
}

export const GIMMICK_KIND_CATALOG: GimmickKindMeta[] = [
  { kind: 'spikes', label: '地刺', glyph: '刺', default_color: '#f43f5e' },
  { kind: 'hidden_arrow', label: '暗箭', glyph: '箭', default_color: '#fb923c', supports_directional_ray: true },
  { kind: 'boulder', label: '巨石', glyph: '石', default_color: '#94a3b8', supports_directional_ray: true },
  { kind: 'switch', label: '开关', glyph: '关', default_color: '#38bdf8' },
  { kind: 'crossbow', label: '弩箭机关', glyph: '弩', default_color: '#f59e0b', supports_directional_ray: true },
  { kind: 'movable_block', label: '可移动地块', glyph: '移', default_color: '#a855f7' },
  { kind: 'rotatable_room_ctrl', label: '旋转控制枢', glyph: '旋', default_color: '#2dd4bf' },
  { kind: 'water_flow', label: '流水/环境', glyph: '水', default_color: '#0ea5e9', supports_directional_ray: true },
  { kind: 'pressure_plate', label: '压板', glyph: '压', default_color: '#eab308' },
  { kind: 'barrier_gate', label: '机关门障', glyph: '闸', default_color: '#cbd5e1' },
  { kind: 'hazard_emitter', label: '危险源', glyph: '危', default_color: '#ef4444' },
  { kind: 'custom', label: '自定义机关', glyph: '机', default_color: '#e879f9' },
];

export interface FloorGimmickLinkedRef {
  floor_id: string;
  gimmick_id: string;
  relation_label?: string;
}

export interface FloorGimmick {
  id: string;
  name: string;
  kind: GimmickKind;
  custom_kind_label?: string;
  row: number;
  col: number;
  width?: number;
  height?: number;
  facing: GridDirection;
  room_id?: string;
  tint_color?: string;
  trigger_condition: string;
  target_scope: string;
  affected_cells: Array<{ row: number; col: number }>;
  attack_line_length?: number;
  post_trigger_state: string;
  initial_active: boolean;
  repeatable: boolean;
  linked_gimmick_refs: FloorGimmickLinkedRef[];
  linked_state_ids?: string[];
  notes?: string;
  [extra: string]: unknown;
}

export interface CellOverride {
  custom_name?: string;
  /** Optional per-cell stable Workbench DB ID reference override */
  ref_id?: string;
  /** Optional explicit database collection hint for this cell */
  db_collection?: string;
  /** Optional zone tag override for this coordinate */
  zone_tag?: CellZoneTag;
  /** Marked true by designer when a cell/zone is intentionally isolated/secret */
  intentional_unreachable?: boolean;
  encounter_notes?: string;
  door_props?: DoorProperties;
  stairs_props?: StairsProperties;
  monster_props?: MonsterProperties;
  item_props?: ItemProperties;
  /** 怪物站位、朝向、索敌范围、背刺、击杀顺序与保护/仇恨转移战术信息 */
  monster_tactical?: CellMonsterTactical;
  /** 单格通行规则（单向通路、特殊墙面、钥匙/机关解锁） */
  passage_rules?: CellPassageRules;
  [extra: string]: unknown;
}

export interface FloorOverlapPlacement {
  id: string;
  brush_id: string;
  ref_id?: string;
  custom_name?: string;
  [extra: string]: unknown;
}

export interface TowerFloor {
  floor_id: string;
  floor_name: string;
  floor_level: number;
  /** 所属区域编号 (1~5 对应 A01~A05) */
  ca_region_id?: number;
  grid: {
    rows: number;
    cols: number;
    tile_size_m: number;
    [extra: string]: unknown;
  };
  /** rows × cols 二维矩阵，每个元素为 brush.id */
  cells: string[][];
  /** key 为 "r{row}_c{col}"，保存针对特定格子的实例属性覆盖 */
  cell_overrides: Record<string, CellOverride>;
  /** key 为 "r{row}_c{col}"，标注通道 / 房间 / Boss区域 / 特殊地形 */
  zone_cells?: Record<string, CellZoneTag>;
  /** 设计师显式标记为“有意隔离区”的格子 key 列表 ("r{row}_c{col}") */
  intentional_unreachable_cells?: string[];
  /** 同格叠放资源点记录（用于检测与清理资源点重叠） */
  extra_placements?: Record<string, FloorOverlapPlacement[]>;
  /** 楼层上摆放的可配置机关、陷阱与环境对象 */
  gimmicks?: FloorGimmick[];
  [extra: string]: unknown;
}

/**
 * 编辑器独立项目源文件格式 (*.mtproj.json, v1.1.0 多楼层兼容视图)
 * 负责保存塔楼多楼层地图、共享自定义画笔库与单格属性覆盖。
 */
export interface MagicTowerProjectSource {
  project_format_version: string;
  project_id: string;
  map_version: string;
  active_floor_id: string;
  brushes: CustomBrush[];
  /** 按 floor_level 升序排列（底层 00层 -> 顶层 50层） */
  floors: TowerFloor[];
  updated_at: string;
  [extra: string]: unknown;
}

/**
 * 导出给 Godot 4 运行时读取的标准化实体定义
 */
export interface RuntimeEntity {
  id: string;
  glb_node_name: string;
  brush_id: string;
  ref_id?: string;
  custom_name: string;
  model_id: ModelId;
  object_type: 'door' | 'stairs' | 'monster' | 'item';
  zone_tag?: CellZoneTag;
  cell: {
    row: number;
    col: number;
  };
  world_position: [number, number, number];
  rotation_y_rad: number;
  door_props?: DoorProperties;
  stairs_props?: StairsProperties;
  monster_props?: MonsterProperties;
  item_props?: ItemProperties;
}

/**
 * 导出给 Godot 4 的运行时 JSON 契约 (*.runtime.json)
 */
export interface MagicTowerRuntimeExport {
  schema_version: typeof SCHEMA_VERSION;
  project_id: string;
  map_name: string;
  map_version: string;
  floor_id: string;
  grid: {
    rows: number;
    cols: number;
    tile_size_m: number;
  };
  coordinate_system: {
    up_axis: '+Y';
    handedness: 'right-handed';
    origin: 'grid_center_y0';
    cell_to_world_formula: string;
    world_to_cell_formula: string;
  };
  glb_hierarchy: {
    root_node: 'MT_MapRoot';
    static_group: 'MT_Static';
    static_floor_node: 'MT_Static_Floor';
    static_walls_node: 'MT_Static_Walls';
    placeholders_group: 'MT_Placeholders';
    layer_groups: {
      door: 'MT_Doors';
      stairs: 'MT_Stairs';
      monster: 'MT_Monsters';
      item: 'MT_Items';
    };
  };
  brush_catalog: Array<{
    id: string;
    name: string;
    object_type: ObjectType;
    model_id: ModelId;
    tint_color: string;
  }>;
  layout_matrix: string[][];
  entities: RuntimeEntity[];
}

export interface ModelCatalogItem {
  model_id: ModelId;
  label: string;
  object_type: ObjectType;
  default_color: string;
}

export const MODEL_CATALOG: ModelCatalogItem[] = [
  { model_id: 'wall_stone', label: '石砖墙体 (默认)', object_type: 'wall', default_color: '#334155' },
  { model_id: 'floor_slate', label: '地牢石板 (默认)', object_type: 'floor', default_color: '#1e293b' },
  { model_id: 'floor_corridor', label: '通道石砖', object_type: 'floor', default_color: '#263244' },
  { model_id: 'floor_room', label: '房间地砖', object_type: 'floor', default_color: '#3b4252' },
  { model_id: 'terrain_special', label: '特殊地形（深渊/秘境）', object_type: 'floor', default_color: '#581c87' },
  { model_id: 'door_yellow', label: '黄门模型', object_type: 'door', default_color: '#eab308' },
  { model_id: 'door_blue', label: '蓝门模型', object_type: 'door', default_color: '#3b82f6' },
  { model_id: 'door_red', label: '红门模型', object_type: 'door', default_color: '#ef4444' },
  { model_id: 'door_iron', label: '铁栅门模型', object_type: 'door', default_color: '#94a3b8' },
  { model_id: 'door_gold', label: '金门模型', object_type: 'door', default_color: '#f59e0b' },
  { model_id: 'door_rainbow', label: '彩门模型', object_type: 'door', default_color: 'rainbow' },
  { model_id: 'stairs_down', label: '下楼阶梯模型', object_type: 'stairs', default_color: '#38bdf8' },
  { model_id: 'stairs_up', label: '上楼阶梯模型', object_type: 'stairs', default_color: '#fde047' },
  { model_id: 'slime', label: '史莱姆', object_type: 'monster', default_color: '#22c55e' },
  { model_id: 'skeleton', label: '骷髅', object_type: 'monster', default_color: '#e2e8f0' },
  { model_id: 'bat', label: '蝙蝠', object_type: 'monster', default_color: '#a855f7' },
  { model_id: 'guard', label: '士兵', object_type: 'monster', default_color: '#cbd5e1' },
  { model_id: 'wizard_boss', label: '巫师', object_type: 'monster', default_color: '#c084fc' },
  { model_id: 'demon_lord', label: '魔王首领', object_type: 'monster', default_color: '#e11d48' },
  { model_id: 'key', label: '钥匙', object_type: 'item', default_color: '#facc15' },
  { model_id: 'chest', label: '宝箱', object_type: 'item', default_color: '#f59e0b' },
  { model_id: 'spring_isis', label: '伊西斯圣泉', object_type: 'item', default_color: '#22d3ee' },
  { model_id: 'spring_nut', label: '努特圣泉', object_type: 'item', default_color: '#818cf8' },
  { model_id: 'altar_curse', label: '诅咒祭坛', object_type: 'item', default_color: '#991b1b' },
  { model_id: 'altar_blessing', label: '祝福祭坛', object_type: 'item', default_color: '#fcd34d' },
  { model_id: 'altar_demon', label: '恶魔祭坛', object_type: 'item', default_color: '#dc2626' },
  { model_id: 'altar_goddess', label: '女神祭坛', object_type: 'item', default_color: '#38bdf8' },
  { model_id: 'corpse', label: '冒险者尸体', object_type: 'item', default_color: '#cbd5e1' },
  { model_id: 'pouch', label: '杂物袋子', object_type: 'item', default_color: '#d97706' },
  { model_id: 'potion_red', label: '红药水瓶模型', object_type: 'item', default_color: '#fb7185' },
  { model_id: 'potion_blue', label: '蓝药水瓶模型', object_type: 'item', default_color: '#38bdf8' },
  { model_id: 'gem_atk', label: '攻击红宝石模型', object_type: 'item', default_color: '#ef4444' },
  { model_id: 'gem_def', label: '防御蓝宝石模型', object_type: 'item', default_color: '#2563eb' },
  { model_id: 'sword', label: '骑士剑模型', object_type: 'item', default_color: '#e2e8f0' },
  { model_id: 'shield', label: '骑士盾模型', object_type: 'item', default_color: '#94a3b8' },
];

export function normalizeModelId(rawId: string): ModelId {
  if (rawId === 'slime_green' || rawId === 'slime_red') return 'slime';
  if (rawId === 'key_yellow' || rawId === 'key_blue' || rawId === 'key_red') return 'key';
  const valid = MODEL_CATALOG.some((m) => m.model_id === rawId);
  return valid ? (rawId as ModelId) : 'slime';
}

export function isRainbowTint(tint: string | undefined): boolean {
  return tint === RAINBOW_TINT;
}

export const RAINBOW_CSS_GRADIENT =
  'linear-gradient(135deg, #f43f5e 0%, #f59e0b 25%, #22c55e 50%, #38bdf8 75%, #a855f7 100%)';

export function getSwatchBackgroundStyle(tint: string | undefined): {
  background?: string;
  backgroundColor?: string;
} {
  if (isRainbowTint(tint)) {
    return { background: RAINBOW_CSS_GRADIENT };
  }
  return { backgroundColor: tint || '#eab308' };
}

export function getContrastTextColor(tint: string | undefined): string {
  if (isRainbowTint(tint)) return '#ffffff';
  const hex = (tint || '#ffffff').replace('#', '');
  if (hex.length !== 6) return '#090d16';
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.48 ? '#f8fafc' : '#090d16';
}

export function cellKey(row: number, col: number): string {
  return `r${row}_c${col}`;
}

export function sanitizeIdentifier(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'custom';
}

export function buildGlbNodeName(
  objectType: 'door' | 'stairs' | 'monster' | 'item',
  brushId: string,
  row: number,
  col: number
): string {
  const prefixMap: Record<'door' | 'stairs' | 'monster' | 'item', string> = {
    door: 'Door',
    stairs: 'Stairs',
    monster: 'Monster',
    item: 'Item',
  };
  const safeId = sanitizeIdentifier(brushId);
  const rStr = String(row).padStart(2, '0');
  const cStr = String(col).padStart(2, '0');
  return `${prefixMap[objectType]}_${safeId}_r${rStr}_c${cStr}`;
}

export function cellToWorld(
  row: number,
  col: number,
  rows: number,
  cols: number,
  tileSizeM: number
): [number, number, number] {
  const x = Number(((col + 0.5 - cols / 2) * tileSizeM).toFixed(4));
  const z = Number(((row + 0.5 - rows / 2) * tileSizeM).toFixed(4));
  return [x, 0, z];
}

export function computeDeterministicHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function getActiveFloor(project: MagicTowerProjectSource): TowerFloor {
  return (
    project.floors.find((f) => f.floor_id === project.active_floor_id) ?? project.floors[0]
  );
}

export const RUNTIME_JSON_SCHEMA_DOC = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://magic-tower-studio.local/schemas/magic-tower-runtime-v1.json',
  title: 'MagicTowerRuntimeExport',
  description: '魔塔 3D 地图运行时数据契约（与 GLB 节点树一一对应，适配 Godot 4）',
  type: 'object',
  required: [
    'schema_version',
    'project_id',
    'map_name',
    'map_version',
    'floor_id',
    'grid',
    'coordinate_system',
    'glb_hierarchy',
    'brush_catalog',
    'layout_matrix',
    'entities',
  ],
  properties: {
    schema_version: { type: 'string', const: '1.0.0' },
    project_id: { type: 'string', minLength: 1 },
    map_name: { type: 'string', minLength: 1 },
    map_version: { type: 'string', pattern: '^\\d+\\.\\d+\\.\\d+$' },
    floor_id: { type: 'string', minLength: 1 },
    grid: {
      type: 'object',
      required: ['rows', 'cols', 'tile_size_m'],
      properties: {
        rows: { type: 'integer', minimum: 5, maximum: 50 },
        cols: { type: 'integer', minimum: 5, maximum: 50 },
        tile_size_m: { type: 'number', minimum: 0.5, maximum: 10 },
      },
    },
    coordinate_system: {
      type: 'object',
      required: ['up_axis', 'handedness', 'origin', 'cell_to_world_formula', 'world_to_cell_formula'],
      properties: {
        up_axis: { type: 'string', const: '+Y' },
        handedness: { type: 'string', const: 'right-handed' },
        origin: { type: 'string', const: 'grid_center_y0' },
        cell_to_world_formula: { type: 'string' },
        world_to_cell_formula: { type: 'string' },
      },
    },
    glb_hierarchy: {
      type: 'object',
      required: ['root_node', 'static_group', 'static_floor_node', 'static_walls_node', 'placeholders_group', 'layer_groups'],
    },
    brush_catalog: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'name', 'object_type', 'model_id', 'tint_color'],
      },
    },
    layout_matrix: {
      type: 'array',
      items: { type: 'array', items: { type: 'string' } },
    },
    entities: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'id',
          'glb_node_name',
          'brush_id',
          'custom_name',
          'model_id',
          'object_type',
          'cell',
          'world_position',
          'rotation_y_rad',
        ],
      },
    },
  },
} as const;
