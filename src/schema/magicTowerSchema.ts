export const SCHEMA_VERSION = '1.0.0' as const;
export const PROJECT_FORMAT_VERSION = '1.0.0' as const;
export const MAX_GRID_DIM = 50;
export const MIN_GRID_DIM = 5;

export type ObjectType = 'wall' | 'floor' | 'door' | 'stairs' | 'monster' | 'item';

export type ModelId =
  | 'wall_stone'
  | 'floor_slate'
  | 'door_yellow'
  | 'door_blue'
  | 'door_red'
  | 'door_iron'
  | 'stairs_down'
  | 'stairs_up'
  | 'slime_green'
  | 'slime_red'
  | 'skeleton'
  | 'bat'
  | 'guard'
  | 'wizard_boss'
  | 'key_yellow'
  | 'key_blue'
  | 'key_red'
  | 'potion_red'
  | 'potion_blue'
  | 'gem_atk'
  | 'gem_def'
  | 'sword'
  | 'shield';

export type LockType = 'yellow' | 'blue' | 'red' | 'iron' | 'none';
export type KeyColor = 'yellow' | 'blue' | 'red' | 'none';
export type StairDirection = 'down' | 'up';
export type ItemSubtype = 'key' | 'potion' | 'gem' | 'weapon' | 'shield';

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
}

export interface MonsterProperties {
  hp: number;
  atk: number;
  def: number;
  gold: number;
}

export interface ItemProperties {
  item_subtype: ItemSubtype;
  key_color: KeyColor;
  value: number;
}

export interface CustomBrush {
  id: string;
  name: string;
  object_type: ObjectType;
  model_id: ModelId;
  tint_color: string;
  builtin: boolean;
  door_props?: DoorProperties;
  stairs_props?: StairsProperties;
  monster_props?: MonsterProperties;
  item_props?: ItemProperties;
}

export interface CellOverride {
  custom_name?: string;
  door_props?: DoorProperties;
  stairs_props?: StairsProperties;
  monster_props?: MonsterProperties;
  item_props?: ItemProperties;
}

/**
 * 编辑器独立项目源文件格式 (*.mtproj.json)
 * 负责保存编辑器态的自定义画笔、画板尺寸、单元格画笔引用及单格覆盖属性。
 */
export interface MagicTowerProjectSource {
  project_format_version: string;
  project_id: string;
  map_name: string;
  map_version: string;
  floor_id: string;
  grid: {
    rows: number;
    cols: number;
    tile_size_m: number;
  };
  brushes: CustomBrush[];
  /** rows × cols 二维矩阵，每个元素为 brush.id */
  cells: string[][];
  /** key 为 "r{row}_c{col}"，保存针对特定格子的实例属性覆盖（如不同楼梯的目标层/坐标） */
  cell_overrides: Record<string, CellOverride>;
  updated_at: string;
}

/**
 * 导出给 Godot 4 运行时读取的标准化实体定义
 */
export interface RuntimeEntity {
  id: string;
  glb_node_name: string;
  brush_id: string;
  custom_name: string;
  model_id: ModelId;
  object_type: 'door' | 'stairs' | 'monster' | 'item';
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
  }>;
  /** rows 行刷子ID矩阵（用于快速二维寻路/小地图），与 entities 严格同步 */
  layout_matrix: string[][];
  /** 按 (row ASC, col ASC, id ASC) 稳定排序 */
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
  { model_id: 'door_yellow', label: '黄门模型', object_type: 'door', default_color: '#eab308' },
  { model_id: 'door_blue', label: '蓝门模型', object_type: 'door', default_color: '#3b82f6' },
  { model_id: 'door_red', label: '红门模型', object_type: 'door', default_color: '#ef4444' },
  { model_id: 'door_iron', label: '铁栅门模型', object_type: 'door', default_color: '#94a3b8' },
  { model_id: 'stairs_down', label: '下楼阶梯模型', object_type: 'stairs', default_color: '#38bdf8' },
  { model_id: 'stairs_up', label: '上楼阶梯模型', object_type: 'stairs', default_color: '#fde047' },
  { model_id: 'slime_green', label: '绿史莱姆模型', object_type: 'monster', default_color: '#22c55e' },
  { model_id: 'slime_red', label: '红史莱姆模型', object_type: 'monster', default_color: '#f43f5e' },
  { model_id: 'skeleton', label: '骷髅士兵模型', object_type: 'monster', default_color: '#e2e8f0' },
  { model_id: 'bat', label: '吸血蝙蝠模型', object_type: 'monster', default_color: '#a855f7' },
  { model_id: 'guard', label: '重甲守卫模型', object_type: 'monster', default_color: '#cbd5e1' },
  { model_id: 'wizard_boss', label: '暗黑巫师 Boss 模型', object_type: 'monster', default_color: '#c084fc' },
  { model_id: 'key_yellow', label: '黄钥匙模型', object_type: 'item', default_color: '#facc15' },
  { model_id: 'key_blue', label: '蓝钥匙模型', object_type: 'item', default_color: '#60a5fa' },
  { model_id: 'key_red', label: '红钥匙模型', object_type: 'item', default_color: '#f87171' },
  { model_id: 'potion_red', label: '红药水瓶模型', object_type: 'item', default_color: '#fb7185' },
  { model_id: 'potion_blue', label: '蓝药水瓶模型', object_type: 'item', default_color: '#38bdf8' },
  { model_id: 'gem_atk', label: '攻击红宝石模型', object_type: 'item', default_color: '#ef4444' },
  { model_id: 'gem_def', label: '防御蓝宝石模型', object_type: 'item', default_color: '#2563eb' },
  { model_id: 'sword', label: '骑士剑模型', object_type: 'item', default_color: '#e2e8f0' },
  { model_id: 'shield', label: '骑士盾模型', object_type: 'item', default_color: '#94a3b8' },
];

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

/**
 * 标准 JSON Schema Draft 2020-12 文档对象（可在页面查看与下载）
 */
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
        required: ['id', 'name', 'object_type', 'model_id'],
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
        properties: {
          id: { type: 'string' },
          glb_node_name: { type: 'string' },
          brush_id: { type: 'string' },
          custom_name: { type: 'string' },
          model_id: { type: 'string' },
          object_type: { type: 'string', enum: ['door', 'stairs', 'monster', 'item'] },
          cell: {
            type: 'object',
            required: ['row', 'col'],
            properties: {
              row: { type: 'integer', minimum: 0, maximum: 49 },
              col: { type: 'integer', minimum: 0, maximum: 49 },
            },
          },
          world_position: {
            type: 'array',
            items: { type: 'number' },
            minItems: 3,
            maxItems: 3,
          },
          rotation_y_rad: { type: 'number' },
          door_props: {
            type: 'object',
            required: ['lock_type', 'required_key_id', 'locked'],
            properties: {
              lock_type: { type: 'string', enum: ['yellow', 'blue', 'red', 'iron', 'none'] },
              required_key_id: { type: 'string' },
              locked: { type: 'boolean' },
            },
          },
          stairs_props: {
            type: 'object',
            required: ['direction', 'target_floor', 'target_cell'],
            properties: {
              direction: { type: 'string', enum: ['down', 'up'] },
              target_floor: { type: 'string' },
              target_cell: {
                type: 'object',
                required: ['row', 'col'],
                properties: {
                  row: { type: 'integer', minimum: 0, maximum: 49 },
                  col: { type: 'integer', minimum: 0, maximum: 49 },
                },
              },
            },
          },
          monster_props: {
            type: 'object',
            required: ['hp', 'atk', 'def', 'gold'],
          },
          item_props: {
            type: 'object',
            required: ['item_subtype', 'key_color', 'value'],
          },
        },
      },
    },
  },
} as const;
