# 魔塔地图工坊 (Magic Tower 3D Map Studio & Godot 4 Exporter)

一个面向 **经典魔塔（Magic Tower）3D 重制与关卡工程化** 的 Web 可视化地图编辑器与 Godot 4 资产编译工作台。
支持多楼层管理（`5×5` 至 `50×50`）、画板缩放与字体同比放大、自定义画笔名称与单色/彩色系列贴图、实时 Three.js Q 版 3D 预览、导出前拓扑连通性校验，以及**完全可重复的 `.glb` + `.runtime.json` 一键导出**。

> **设计目标**：不仅为人类关卡设计师提供所见即所得的画板与 3D 预览，还为 **AI Coding Agent** 与 **Godot 4 引擎** 提供无歧义、零信息损耗的确定性数据契约与节点树规范。

---

## 目录

1. [给人类开发者：快速上手与核心功能](#1-给人类开发者快速上手与核心功能)
2. [项目目录结构与模块职责](#2-项目目录结构与模块职责)
3. [给 AI 与引擎的“无损理解”数据契约（Lossless Spec）](#3-给-ai-与引擎的无损理解数据契约lossless-spec)
4. [Godot 4 完整导入、校验与可视化占位流程](#4-godot-4-完整导入校验与可视化占位流程)
5. [AI Agent 协作与二次开发检查清单](#5-ai-agent-协作与二次开发检查清单)

---

## 1. 给人类开发者：快速上手与核心功能

### 本地运行

```bash
# 1. 安装依赖
npm install

# 2. 启动开发服务器 (默认端口 3000)
npm run dev

# 3. 类型检查与生产构建
npm run lint
npm run build
```

### 核心工作流

1. **多楼层塔楼管理（地图编辑器顶部楼层栏）**
   - 点击 **上方新增一层** / **下方新增一层** 快速扩展地下层或高层地图，系统自动生成上下楼梯并关联相邻楼层 `target_floor`。
   - 支持 **复制本层**、**删除本层** 以及跨楼层快速切换，同时自动保存至浏览器 `localStorage`，也可随时下载/载入独立的 `.mtproj.json` 项目源文件。
2. **可变画板与无级缩放（最高 50×50）**
   - 支持预设尺寸（`15×15`、`21×21`、`30×30`、`40×40`、`50×50`）或自定义任意 `5~50` 行列，并可勾选自动封墙；**从大画板缩小至小画板前会弹出不可逆裁剪确认提示**，防止误覆盖已绘制地块。
   - 绘制区配备 **画布缩放滑动条（12px ~ 56px/格）** 与 **适应窗口** 按钮；格子内首字标识随格子尺寸**同比放大**，无论是 `15×15` 还是 `50×50` 都能清晰辨认。
3. **自定义画笔与单色 / 彩色系列模型**
   - 玩家可自由命名新画笔，也可随时修改已有画笔的名称与色调。
   - 同款基础模型不再因颜色拆分成冗余模型（例如仅保留统一的 `slime` 史莱姆模型与 `key` 钥匙模型），另内置 **`chest` 宝箱、`altar_demon` 恶魔祭坛、`altar_goddess` 女神祭坛、`corpse` 冒险者尸体、`pouch` 杂物袋子** 等道具/交互模型。
   - 色调支持任意 **单色 Hex（`#RRGGBB`）** 以及 **彩色系列（`rainbow`）**——开启彩色系列后，2D 格子显示多色渐变，3D 模型自动应用嵌入的彩虹渐变 PBR 贴图并随 `.glb` 一同打包导出；底座统一采用固定深石炭+冷灰高对比配色，确保金色、红水晶、蓝药水等主体模型在远景缩小时依然清晰锐利。
4. **导出前严格校验（右侧校验面板）**
   - 合法格子检查（画笔存在性、外圈封墙提示）。
   - BFS 连通性检查（从下楼入口出发是否可到达所有可行走格与上楼出口）。
   - 门锁与钥匙平衡校验 + 单层钥匙模拟通关死锁检测。
   - 跨层楼梯 `target_floor` 与落点 `target_cell` 合法性校验。
5. **实时 3D 预览与 Godot 4 导出**
   - 配备 Q 版高辨识度多部件 3D 模型（史莱姆、骷髅士兵、吸血蝙蝠、重甲守卫、暗黑巫师 Boss、宝箱、恶魔/女神祭坛、冒险者尸体、杂物袋子、钥匙、药水、宝石、剑盾、门、阶梯）。
   - 校验通过后，在顶部或 **Godot 4 导出** 页面可导出当前楼层或批量导出全部楼层的 `.glb` + `.runtime.json`。

---

## 2. 项目目录结构与模块职责

```text
├── README.md
├── package.json
├── index.html
├── metadata.json
└── src
    ├── App.tsx                             # 全局状态管理、多楼层切换、单层/全层导出调度
    ├── schema
    │   ├── magicTowerSchema.ts             # 核心 TS 类型、JSON Schema (Draft 2020-12)、坐标映射与模型目录
    │   ├── defaultProject.ts               # 默认 30×30 地图、楼层增删改逻辑、确定性 runtime.json 编译器、v1.0/v1.1 兼容解析
    │   └── validationEngine.ts             # 连通性 BFS、门锁钥匙平衡、楼梯跨层落点校验引擎
    ├── three
    │   ├── proceduralTextures.ts           # 确定性种子生成的石墙/地砖/门/楼梯/彩虹 Canvas PBR 贴图
    │   └── magicTowerBuilder.ts            # 从项目数据构建确定性 Three.js 场景树并导出二进制 GLB
    └── components
        ├── GridEditorView.tsx              # 多楼层管理栏、2D 缩放画板、画笔工坊、单格属性覆盖器
        ├── MagicTowerViewport.tsx          # 实时 Three.js 3D 预览视口、相机预设、图层开关与射线拾取
        ├── GodotExportView.tsx             # Godot 4 导出面板、res://maps/ 指南、验证/可视化/PostImport 三套 GDScript
        ├── SchemaContractView.tsx          # 数据契约文档、Schema 下载与 JSON 样例实时预览
        └── ReferenceBlueprintView.tsx      # 30×30 顶视参考图与当前楼层网格对照视图
```

---

## 3. 给 AI 与引擎的“无损理解”数据契约（Lossless Spec）

任何 AI Agent 或外部工具只需遵循以下 5 条不可变契约，即可**无损解析**本仓库源码与所有导出资产，无需猜测任何隐含约定。

### 3.1 两类文件职责分离

| 文件类型 | 扩展名 | 版本字段 | 用途 |
| :--- | :--- | :--- | :--- |
| **编辑器项目源文件** | `*.mtproj.json` | `project_format_version: "1.1.0"` | 编辑器持久化载体，保存塔楼全部 `floors[]`、共享 `brushes[]`、单格覆盖 `cell_overrides` |
| **Godot 运行时导出** | `*.runtime.json` | `schema_version: "1.0.0"` | 按楼层编译输出的标准运行时文件，与同名 `.glb` 一一对应 |

> 向后兼容说明：`parseProjectSourceFile()` 可无损读取旧版 `1.0.0` 单层项目文件，并将旧模型 ID（`slime_green`/`slime_red` → `slime`，`key_yellow`/`key_blue`/`key_red` → `key`）自动归一化。

### 3.2 坐标系与单位映射（与 Godot 4 完全对齐）

- **上轴（Up Axis）**：`+Y`
- **坐标系**：右手坐标系（Right-handed）
- **单位**：`1.0` 引擎单位 = `1.0` 米（单格边长由 `grid.tile_size_m` 控制，默认 `2.0` 米）
- **原点位置（`origin: "grid_center_y0"`）**：整个网格几何中心点位于世界坐标 `(0, 0, 0)`，地板上表面严格处于 `Y = 0`

给定行列 `(row, col)`（`0 <= row < rows`，`0 <= col < cols`，`row=0` 对应北方 `-Z`）：

```text
cell_to_world(row, col):
  x = (col + 0.5 - cols / 2) * tile_size_m
  y = 0
  z = (row + 0.5 - rows / 2) * tile_size_m

world_to_cell(x, z):
  col = floor(x / tile_size_m + cols / 2)
  row = floor(z / tile_size_m + rows / 2)
```

### 3.3 GLB 节点树层级与可预测命名规则

`.glb` 内部严格保持以下场景树结构（贴图全部内嵌于 GLB 二进制缓冲区）：

```text
MT_MapRoot                          # 根节点 (原点居中, Y=0 为地板顶面)
├── MT_Static                       # 静态几何层（导入 Godot 4 时应生成 Trimesh 静态碰撞）
│   ├── MT_Static_Floor
│   │   └── Floor_Grid              # 整层地板网格 (BoxGeometry, 顶面 Y=0)
│   └── MT_Static_Walls
│       ├── Walls_Masonry           # 按 (row ASC, col ASC) 确定性合并的石砖墙体
│       └── Walls_Capstone          # 墙顶石冠
└── MT_Placeholders                 # 逻辑实体占位层（Three.js Group -> Godot Node3D）
    ├── MT_Doors
    │   └── Door_<BrushId>_r<RR>_c<CC>
    ├── MT_Stairs
    │   └── Stairs_<BrushId>_r<RR>_c<CC>
    ├── MT_Monsters
    │   └── Monster_<BrushId>_r<RR>_c<CC>
    └── MT_Items
        └── Item_<BrushId>_r<RR>_c<CC>
```

**节点名确定性规则 (`buildGlbNodeName`)**：
- `Prefix`：`door -> Door` | `stairs -> Stairs` | `monster -> Monster` | `item -> Item`
- `SanitizedBrushId`：将 `brush.id` 非 `[a-zA-Z0-9_]` 字符替换为 `_` 并去除首尾 `_`
- `RR` / `CC`：两位零填充行/列索引（例如第 3 行第 14 列的 `chest` 为 `Item_chest_r03_c14`）
- **核心不变量**：`runtime.json` 中每条 `entities[i].glb_node_name` 与 `.glb` 内 `MT_Placeholders` 下的子节点 `.name` **100% 严格相等**。

### 3.4 确定性排序与可重复导出保证

- `entities[]` 严格按 `(cell.row ASC, cell.col ASC, id ASC)` 排序。
- `brush_catalog[]` 严格按 `id ASC` 排序，并保留 `tint_color`（Hex 字符串或 `"rainbow"`）。
- 墙壁合并按 `(row ASC, col ASC)` 遍历，所有程序化贴图使用固定随机种子（`4207`、`9103`）。
- 因此：**同一项目源文件多次导出的 `.runtime.json` 校验哈希与 `.glb` 节点树完全一致。**

### 3.5 模型与画笔色调规范

- 可用模型目录见 `MODEL_CATALOG`（`src/schema/magicTowerSchema.ts`），核心可调色模型包括：`slime`（史莱姆）、`skeleton`、`bat`、`guard`、`wizard_boss`、`key`（钥匙）、`chest`（宝箱）、`altar_demon`（恶魔祭坛）、`altar_goddess`（女神祭坛）、`corpse`（冒险者尸体）、`pouch`（杂物袋子）、`potion_red`、`potion_blue`、`gem_atk`、`gem_def`、`sword`、`shield`、`door_*`、`stairs_*`。
- 实体底座（`Plinth_Base` / `Plinth_AccentRing` / `Plinth_InnerPad`）固定采用中性深石炭与冷灰斜边，不继承画笔色调，以保障主体模型轮廓在任意视角下保持高对比度。
- 当 `tint_color === "rainbow"` 时：
  - 编辑器 UI 使用 `RAINBOW_CSS_GRADIENT` 渲染渐变色块。
  - 3D 场景与导出 `.glb` 使用 `textures.rainbowMap`（嵌入 GLB 的彩虹渐变贴图）作为主体材质的 `map` 与 `emissiveMap`。

---

## 4. Godot 4 完整导入、校验与可视化占位流程

由于浏览器无法直接向本地磁盘写入文件，请按以下标准步骤将导出产物接入 Godot 4：

### 步骤 0：放置文件到 `res://maps/`

1. 在网页端导出当前楼层（或批量导出全部楼层），获得成对文件，例如：
   - `res://maps/mt_classic_tower_floor_01_30x30_v1.0.0.glb`
   - `res://maps/mt_classic_tower_floor_01_30x30_v1.0.0.runtime.json`
2. 将上述成对文件拖入 Godot 4 项目的 `res://maps/` 目录。

### 步骤 1：静态几何自动生成 Trimesh 碰撞 (`EditorScenePostImport`)

在 `res://addons/mt_importer/mt_post_import.gd` 创建导入后处理脚本（编辑器内「Godot 4 导出」页可直接一键复制）：

```gdscript
@tool
extends EditorScenePostImport

func _post_import(scene: Node) -> Object:
	_process_node(scene)
	return scene

func _process_node(node: Node) -> void:
	if node is MeshInstance3D:
		if _is_under_mt_static(node) or node.name == "Floor_Grid" or node.name.begins_with("Walls_"):
			node.create_trimesh_collision()

	if node.name.begins_with("Door_"):
		node.add_to_group("mt_doors")
	elif node.name.begins_with("Stairs_"):
		node.add_to_group("mt_stairs")
	elif node.name.begins_with("Monster_"):
		node.add_to_group("mt_monsters")
	elif node.name.begins_with("Item_"):
		node.add_to_group("mt_items")

	for child in node.get_children():
		_process_node(child)

func _is_under_mt_static(node: Node) -> bool:
	var curr := node.get_parent()
	while curr != null:
		if curr.name == "MT_Static":
			return true
		curr = curr.get_parent()
	return false
```

在 Godot 文件系统选中 `.glb` → **Import（导入）** 面板 → **Import Script** 选择 `mt_post_import.gd` → 点击 **Reimport**。

### 步骤 2：先运行 0 缺失节点校验 (`mt_verify_glb_nodes.gd`)

在运行或实例化逻辑前，先校验 `.runtime.json` 中所有 `entities[].glb_node_name` 是否都能在 GLB 节点树找到；如有任何缺失会触发 `push_warning` 并打印完整缺失列表（绝不静默跳过）：

```gdscript
extends Node3D
class_name MTVerifyGlbNodes

@export_file("*.json") var runtime_json_path: String = "res://maps/mt_classic_tower_floor_01_30x30_v1.0.0.runtime.json"
@export var glb_scene: PackedScene

func _ready() -> void:
	var report := verify_map_nodes()
	if not report["ok"]:
		push_warning("[MT Verify] 校验未通过，缺失节点数: %d" % report["missing"].size())
		for missing_name in report["missing"]:
			print("  - ", missing_name)
	else:
		print("[MT Verify] 校验通过：共检查 %d 个实体，0 缺失！" % report["checked"])

func verify_map_nodes() -> Dictionary:
	var raw := FileAccess.get_file_as_string(runtime_json_path)
	var map_data: Dictionary = JSON.parse_string(raw)
	var map_root := glb_scene.instantiate()
	add_child(map_root)

	var entities: Array = map_data.get("entities", [])
	var missing_nodes: Array[String] = []
	for entity in entities:
		var node_name: String = str(entity.get("glb_node_name", ""))
		if node_name.is_empty() or map_root.find_child(node_name, true, false) == null:
			missing_nodes.append(node_name)

	return {"ok": missing_nodes.is_empty(), "checked": entities.size(), "missing": missing_nodes}
```

### 步骤 3：0 缺失确认后生成彩色可视化占位 (`mt_map_visualizer.gd`)

在「Godot 4 导出」页提供了完整的 `MTMapVisualizer`（`@tool` 脚本）：
- 首先执行全量 `glb_node_name` 校验；若存在任意缺失，立即打印缺失列表并中止生成。
- 确认 **0 缺失** 后，在每个占位 `Node3D` 的位置实例化彩色半透明 `MeshInstance3D`（`BoxMesh`）：
  - `door`（门）= **黄色**
  - `stairs`（楼梯）= **蓝色**
  - `monster`（怪物）= **红色**
  - `item`（道具 / 宝箱 / 钥匙）= **绿色**
- 后续扩展游戏逻辑时，只需按 `entity["object_type"]` 与 `door_props` / `stairs_props` / `monster_props` / `item_props` 将方块替换为正式 Godot 业务场景即可。

---

## 5. AI Agent 协作与二次开发检查清单

如果你是一个正在读取本仓库的 AI 编程助手，请遵守以下约束：

1. **不要破坏 GLB 命名契约**：修改 `buildGlbNodeName()` 或 `MT_MapRoot` / `MT_Static` / `MT_Placeholders` 层级时，必须同步更新 `RUNTIME_JSON_SCHEMA_DOC` 与 `GodotExportView.tsx` 中的 GDScript。
2. **不要破坏坐标居中假设**：`Floor_Grid` 与 `Walls_*` 以及所有实体均围绕 `(0, 0, 0)` 中心对称且地板顶面为 `Y = 0`，修改 `cellToWorld()` 会直接导致碰撞与逻辑坐标错位。
3. **保持确定性**：向 `entities` 或 `brush_catalog` 新增字段时必须保持稳定排序，禁止写入随机 UUID 或当前时间戳到 `.runtime.json`（时间戳仅允许存在于 `.mtproj.json` 的 `updated_at`）。
4. **向后兼容旧存档**：新增 `ModelId` 或楼层字段时，请在 `parseProjectSourceFile()` 与 `normalizeModelId()` 中补充归一化映射，确保旧 `.mtproj.json` 与 `localStorage` 存档可直接升级加载。
