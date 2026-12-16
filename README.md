# 克苏鲁深渊可视化设计与 AI 协作工作台 (Cthulhu Abyss Design Workbench)

一个服务于 **《克苏鲁深渊》** 项目与 **Godot 4 正式运行环境** 的可视化设计工作台，集成多楼层迷宫地图编辑、统一核心游戏数据库、迷宫谜题与机关联动设计、实时 3D 预览、项目保存/恢复、DSH 双向候选协作审查，以及受控两阶段 Godot 4 资产与数据库导出。

> **定位说明**：本工具不是独立游戏引擎，而是面向《克苏鲁深渊》设计师、AI（DSH）协作方与 Godot 4 运行时之间的确定性设计工作台。

---

## 目录

1. [本地运行与测试](#1-本地运行与测试)
2. [工作台模块导航与完成度](#2-工作台模块导航与完成度)
3. [五阶段数据治理与安全隔离流程](#3-五阶段数据治理与安全隔离流程)
4. [项目结构与核心模块职责](#4-项目结构与核心模块职责)
5. [统一数据格式与 DSH / Godot 契约说明](#5-统一数据格式与-dsh--godot-契约说明)
6. [Godot 4 接入与 GDScript 工具链](#6-godot-4-接入与-gdscript-工具链)
7. [当前尚未明确与待确认需求清单](#7-当前尚未明确与待确认需求清单)

---

## 1. 本地运行与测试

```bash
# 1. 安装依赖
npm install

# 2. 启动开发服务器 (默认端口 3000)
npm run dev

# 3. TypeScript 类型检查与生产构建
npm run lint
npm run build

# 4. CA 契约 × DSH 协同端到端与拒绝场景测试
npm run test:dsh-ca
```

---

## 2. 工作台模块导航与完成度

顶部工作台按设计流依次排布 9 个模块页签：**地图编辑 → 数据库 → 迷宫谜题 → 3D 预览 → 遭遇与资源 → DSH 协作 → 数据契约 → Godot 导出 → 设置**。

| 模块 / 阶段 | 状态 | 主要能力 |
| :--- | :--- | :--- |
| **1. 地图编辑 (`editor`)** | 已完成 | `00~50` 层独立尺寸画板（支持 `13×13` / `21×21` / `31×31` / `41×41` / `50×50` 预设）、魔塔像素风画布与精绘精灵、绘制地形与实体卡片拖拽排序、同实体再次点击取消摆放、框选与剪贴板快捷键 (`Ctrl+C` / `Ctrl+X` / `Ctrl+V` / `Ctrl+Z` / `Ctrl+Y`)、单格属性与跨层楼梯互通/边界出入口校验、全局门/钥匙/怪物数量统计、导出前非阻断问题提示弹窗 |
| **2. 数据库 (`database`)** | 已完成 | 左侧分组覆盖 **角色、职业 (`classes`)、怪物、装备/武器、技能、Buff、道具、锻造材料、宝箱资源点、祭坛、任务、战斗遭遇、商店** 全部 13 个集合的增删改查、复制、搜索筛选排序、引用检查、装备对比与批量导入导出；支持 CA v0.1 角色六维 `div`（导入/编辑自动将旧字段 `cha` 迁移为 `div` 且不保留双键共存）、扩展衍生属性 (`Base_Stats`)、升级/分配点数、元素亲和/抗性、怪物魔攻/魔防/PP、以及装备/道具/材料的 `quality` 与 `rarity` 独立配置 |
| **3. 迷宫谜题 (`puzzle`)** | 已完成 | 房间与特殊空间网、机关联动逻辑流 (`gimmick_links`)、多阶段与多分支谜题方案、危险区域与波次事件、设计资料与解谜战斗笔记，支持与地图单格/叠层实时跳转联动 |
| **4. 3D 预览 (`viewport3d`)** | 已完成 | 提供「经典（自适应楼层高度俯视）」与「近距平视」双视角 Q 版实时 3D 预览及射线拾取定位（原独立参考图模块已移除） |
| **5. 遭遇与资源 (`systems`)** | 已完成 | 固定遭遇编队与设计参考统计（含地图触发点分离、怪物掉落复用）、9 座祭坛 4 阶/8 规则编辑器（含可绕行 BFS 路径校验）、5 阶宝箱与随机奖池、伊西斯/努特圣泉与雪花石膏瓶规则引用、商店配置与双向资源经济溯源分析 |
| **6. DSH 协作 (`dsh`)** | 已完成 | `.abyss.json` 与 `cthulhu_abyss_dsh_proposal` 双模式导入（兼容 Schema `2.0.0` 与 CA 契约 `0.1.x`，自动映射 `weapons/armors/accessories → equipments`、`chests → chests_and_nodes` 与成对字段名 `display_name ↔ name` 等，`accepted_fields` 双名兼容、未知字段显式提示不静默丢弃）、基线过期冲突检测、字段级差异对比、候选人工修订与审批审计日志 |
| **7. 数据契约 (`schema`)** | 已完成 | 统一 `.abyss.json`、CA 契约 JSON、单层 `.runtime.json` 与 Schema 文档实时浏览、校验状态检查及导出 |
| **8. Godot 导出 (`godot`)** | 已完成 | 单/全层 `.glb` 与 `.runtime.json` 导出、数据库 Godot JSON 转换与阶段 4/5 隔离接入及 4 套 GDScript 工具脚本 |
| **9. 设置 (`settings`)** | 已完成 | 支持 **浅色 / 尼尔 / 深色** 三套皮肤实时切换、自定义工作台窗口尺寸（数值预设与边框拖拽缩放），以及字体与控件随窗口尺寸自动等比适配 |
| **统一底座与持久化** | 已完成 | `.abyss.json` (`2.0.0`) 容器、稳定 ID 注册表、未知字段审计、旧版 `.mtproj.json` 迁移、IndexedDB 持久化与自动保存恢复草稿、`floor_id` 合法性保存/切换提醒、统一撤销/重做历史栈 |

---

## 3. 五阶段数据治理与安全隔离流程

工作台严格隔离 **正式数据**、**DSH 候选数据** 与 **Godot 正式工程文件**：

1. **阶段 1 · 正式设计数据（Official Project）**
   - 唯一真相源保存在当前打开的 `.abyss.json` 项目会话中，带有语义版本号（如 `v0.1.0`）与确定性 SHA/Hash 指纹。
2. **阶段 2 · DSH 候选修改队列（Candidate Queue）**
   - DSH 读取工作台导出的 `.abyss.json` 后提交候选修改时，**绝不直接写入正式数据**。
   - 支持两种输入格式：
     - 结构化提案包：`package_type: "cthulhu_abyss_dsh_proposal"`（包含 `operations[]` 的 `add` / `modify` / `remove`）。
       - **CA 契约 v0.1.x 提案域映射**：自动识别 `project_id = "clthulhu-abyss"` 与 `schema_version = "0.1.x"`，并将 `weapons`/`armors`/`accessories` 映射至 `equipments`、`chests` 映射至 `chests_and_nodes`，在队列与详情中显式提示“已按契约域映射”。
       - **字段名成对对照与 `accepted_fields` 双名兼容**：差异表按 `契约字段名 ↔ 工作台字段名`（如 `display_name ↔ name`、`drops ↔ drop_item_ids`、`contents ↔ loot_item_ids`、`prerequisites ↔ prerequisite_quest_ids`）只读对照展示；`accepted_fields` 同时接受契约字段名与工作台字段名，未知字段名会给出明确告警，绝不静默忽略。
       - **CA `floors` 限制说明（P3 排期）**：当前版本暂不支持通过 CA 契约 DSH 提案增量修改 `floors`（单个格位/实体），遇到此类提案会显式拒绝并提示：**楼层变更请用整份工程导入**（`.abyss.json` 或完整 CA 契约 JSON）；`floors` 格位/实体级增量提案已纳入下一期 P3 排期。
     - 修改后的完整 `.abyss.json` 快照（自动对比当前正式项目生成差异队列）。
   - 系统自动检测基线是否过期（正式端是否在 DSH 读取后发生过人工修改）、识别目标 ID 不存在或候选 ID 与目标 ID 不一致、识别未知扩展字段并原样保留、展示受影响引用，并可在审查时手工修订候选 JSON 或按字段勾选部分接受。
3. **阶段 3 · 已批准的正式设计变更（Approval Audit）**
   - 仅当用户在「DSH 协作」页核对完毕（且组合校验 0 阻断错误）并显式点击 **「批准并写入正式版本」** 后，所选变更才合并进正式项目、递增正式版本号、进入统一撤销/重做栈，并永久记入版本审批日志。
   - **批准写入正式版本后，不会自动覆盖或改写外部 Godot 工程目录。**
4. **阶段 4 · Godot 候选导出成果（Staged Output）**
   - 在「Godot 导出」页生成面向 Godot 的运行包：
     - `res://_candidates/<project_id>/<project_id>.manifest.runtime.json`（显式声明 `authorized_for_project_integration: false`）
     - `res://_candidates/<project_id>/data/<project_id>.database.runtime.json`
     - `res://_candidates/<project_id>/maps/*.glb` 与 `*.runtime.json`
   - 自动汇总并暴露任何转换错误、悬空引用与待定字段清单。
5. **阶段 5 · 用户授权接入正式 Godot 工程（Authorized Integration）**
   - 必须在转换错误为 0 且用户在弹窗中核对指纹后勾选确认，才执行正式写入或受控下载至 `res://maps/` 与 `res://data/`，并生成接入记录。

---

## 4. 项目结构与核心模块职责

```text
├── README.md
├── package.json
├── index.html
├── metadata.json
├── tests
│   ├── fixtures_ca_contract.json                 # CA 契约端到端测试基准数据
│   ├── ca_proposal_fixture_TEST_ONLY.json        # DSH 提案测试夹具
│   └── test_ca_dsh_collaboration.ts              # CA 契约 × DSH 协同端到端测试脚本
└── src
    ├── App.tsx                                   # 全局状态、顶部模块导航、项目会话/撤销重做/导出提醒调度
    ├── main.tsx                                  # 应用挂载入口
    ├── index.css                                 # 全局样式与 Tailwind 入口
    ├── schema
    │   ├── magicTowerSchema.ts                   # 网格坐标契约、GLB 节点命名规则、模型目录、Map JSON Schema
    │   ├── defaultProject.ts                     # 默认 30×30 地图、多楼层增删复制、runtime.json 编译器
    │   └── validationEngine.ts                   # BFS 连通性、门锁/钥匙统计、楼梯跨层与边界校验引擎
    ├── workbench
    │   ├── types.ts                              # v2.0.0 统一工作台类型、13 类数据库与谜题设计结构定义
    │   ├── schemaVersion.ts                      # SemVer 解析、兼容性判定与迁移钩子
    │   ├── idRegistry.ts                         # 稳定 ID (CHAR-001/CLASS-001/MON-001/ITEM-001...) 分配与索引
    │   ├── unknownFields.ts                      # 未知字段与未知集合只读审计器（零静默丢弃）
    │   ├── mapEntityResolver.ts                  # 地图画笔/单格属性与数据库引用统一解析器
    │   ├── projectValidator.ts                   # 全项目完整性、引用规则、祭坛 8 规则、绕行 BFS 与谜题校验
    │   ├── combatAndEconomyAnalyzer.ts           # 战斗遭遇数值汇总参考、9 座祭坛规范骨架、双圣泉预设与经济溯源
    │   ├── databaseOperations.ts                 # 数据库 CRUD、复制、联动画笔同步与 JSON/CSV 批量导入导出
    │   ├── puzzleDesignOps.ts                    # 谜题空间网络、机关联动、多阶段谜题与危险波次 CRUD 辅助
    │   ├── exportIssueChecker.ts                 # 导出前项目逻辑与数据完整性问题汇总器
    │   ├── projectSerializer.ts                  # .abyss.json 统一导入导出、v1.x 迁移与旧字段 cha→div 清理迁移
    │   ├── historyManager.ts                     # 统一撤销/重做历史栈与连续操作合并
    │   ├── projectStorage.ts                     # IndexedDB + 自动保存草稿 + dsh_state 持久化与本地文件写入
    │   ├── dshCollaboration.ts                   # DSH 提案/快照解析、字段级 diff、过期冲突、部分接受提交引擎
    │   ├── caDshMapping.ts                       # CA 契约 ↔ 工作台集合域映射、成对字段对照、accepted_fields 双名兼容解析
    │   ├── caContractCodec.ts                    # CA 设定契约 v0.1.x（16 集合）无损导入/导出与完整校验器
    │   ├── godotExporter.ts                      # 数据库 Godot runtime 导出、阶段 4/5 隔离构建与目录直写封装
    │   ├── uiSettings.ts                         # 3 套主题皮肤、自定义窗口尺寸与自适应缩放比例计算
    │   └── index.ts                              # 工作台模块统一出口
    ├── three
    │   ├── proceduralTextures.ts                 # 确定性程序化贴图与彩虹 PBR 贴图
    │   └── magicTowerBuilder.ts                  # Three.js 场景树构建与二进制 GLB 缓冲/下载导出
    └── components
        ├── WorkbenchProjectBar.tsx               # 顶部项目生命周期状态栏、保存与撤销/重做控制
        ├── ProjectManagerModal.tsx               # 新建/打开/最近项目/另存为/元数据编辑弹窗
        ├── ExportWarningModal.tsx                # 导出前逻辑/数据问题汇总提醒弹窗（支持确认强制导出）
        ├── GridEditorView.tsx                    # 多楼层地图画板、实体绘制库、框选剪贴板、校验与统计面板
        ├── MagicTowerPixelSprite.tsx             # 魔塔像素风地图格位/实体精灵渲染器
        ├── MapGimmickOverlaySvg.tsx              # 地图画板上的房间边界、机关联动连线与危险区域 SVG 叠加层
        ├── MapPuzzleRightInspector.tsx           # 地图右侧单格属性、楼梯互通选择与谜题机关检查器
        ├── DatabaseWorkspaceView.tsx             # 13 类游戏数据库统一工作区（含 classes 职业管理）
        ├── DatabaseEntityDetailSections.tsx      # 各集合实体结构化详情表单
        ├── DatabaseEntityModal.tsx               # 快速新建/编辑地图实体与数据库实体弹窗
        ├── DatabaseFieldWidgets.tsx              # 引用选择器、基础属性/效果列表与标签编辑组件
        ├── BatchImportModal.tsx                  # 批量 JSON 导入校验弹窗
        ├── EquipmentCompareModal.tsx             # 装备/武器横向对比面板
        ├── MazePuzzleWorkspaceView.tsx           # 「迷宫谜题」子工作台主容器
        ├── PuzzleRoomsNetworkPanel.tsx           # 房间与特殊空间网络配置面板
        ├── PuzzleLinkFlowPanel.tsx               # 机关联动逻辑流面板
        ├── PuzzleStagesPanel.tsx                 # 多阶段与多分支谜题面板
        ├── PuzzleHazardsPanel.tsx                # 危险区域与波次事件面板
        ├── PuzzleDesignDocsPanel.tsx             # 迷宫谜题设计资料与战斗笔记面板
        ├── MagicTowerViewport.tsx                # 实时 3D 视口预览（经典俯视 / 近距平视）与射线拾取
        ├── SystemsWorkspaceView.tsx              # 「遭遇与资源」统一子工作台调度
        ├── EncounterDesignerPanel.tsx            # 固定战斗遭遇设计器与设计参考统计面板
        ├── AltarEditorPanel.tsx                  # 诅咒/祝福祭坛 4 阶矩阵与 8 规则编辑器
        ├── ChestAndSpringPanel.tsx               # 5 阶宝箱掉落与伊西斯/努特圣泉+容器绑定编辑器
        ├── ResourceEconomyPanel.tsx              # 资源双向溯源网、商店配置与金币流向台账
        ├── DshCollaborationView.tsx              # DSH 候选队列、字段级 diff、手工修订与审批日志工作台
        ├── SchemaContractView.tsx                # 统一数据契约文档、Schema 与样例浏览器
        ├── GodotExportView.tsx                   # 单/全层导出、阶段 4/5 隔离导出及 4 套 GDScript 工具脚本
        └── SettingsWorkspaceView.tsx             # 皮肤切换（浅色/尼尔/深色）与自定义窗口缩放设置面板
```

---

## 5. 统一数据格式与 DSH / Godot 契约说明

| 产物类型 | 典型文件名 | 版本字段 | 用途说明 |
| :--- | :--- | :--- | :--- |
| **工作台统一项目文件** | `*.abyss.json` | `schema_version: "2.0.0"` | 完整设计与数据交换主格式（`meta` + `map` + `databases` + `puzzle_design` + 未知字段原样保留） |
| **CA 设定契约文件** | `*.json` | `schema_version: "0.1.x"` | 16 集合设定数据交换契约（支持无损往返导出与测试数据集承载） |
| **DSH 结构化候选提案** | `*.dsh_proposal.json` | `package_type: "cthulhu_abyss_dsh_proposal"`, `proposal_version: "1.0.0"` | 携带 `project_id`、`base_fingerprint`、`operations[]` (`add`/`modify`/`remove`、`reason`) |
| **Godot 候选清单** | `*.manifest.runtime.json` | `manifest_kind: "cthulhu_abyss_godot_candidate_bundle"` | 阶段 4 隔离包索引，锁定 `authorized_for_project_integration: false` 与指纹 |
| **Godot 数据库运行时** | `*.database.runtime.json` | `runtime_export_kind: "cthulhu_abyss_godot_database"` | 包含 13 类集合（含职业、遭遇与商店）、`id_index`、保留 `extensions` 与 `tbd_fields`、显式 `conversion_errors` 与 `conversion_warnings` |
| **Godot 单层地图资产** | `*.glb` + `*.runtime.json` | `schema_version: "1.0.0"` | 右手坐标系 `+Y`、网格居中 `Y=0`、`MT_Static` 与 `MT_Placeholders` 严格分层 |

---

## 6. Godot 4 接入与 GDScript 工具链

在「Godot 导出」页内置 4 套开箱即用的 GDScript 脚本（自动随当前项目与楼层预填路径）：

1. **`mt_verify_glb_nodes.gd`（节点校验脚本）**：验证 `.runtime.json` 中每条 `entities[].glb_node_name` 是否存在于 `.glb` 节点树中，缺失必报 `push_warning`。
2. **`mt_map_visualizer.gd`（可视化占位脚本）**：确认 0 缺失后，按类型在占位位置生成半透明指示方块（门=黄、楼梯=蓝、怪物=红、道具/宝箱/祭坛=绿）。
3. **`mt_post_import.gd`（静态碰撞 `EditorScenePostImport`）**：自动为 `MT_Static` 下的地板与墙体创建 Trimesh 静态碰撞体，并为逻辑占位节点按前缀分组。
4. **`mt_database_loader.gd`（数据库加载脚本）**：读取 `res://data/<project_id>.database.runtime.json`，建立按稳定 ID 检索的字典 `records_by_id`，通过 `resolve_entity_ref(entity)` 将地图 `ref_id` 直接映射回完整的数据库定义与自定义 `extensions`。

---

## 7. 当前尚未明确与待确认需求清单

以下设计规则、数值公式与协作协议在当前工作台中以开放扩展字段、可编辑占位或待定标记形式保留，需后续结合《克苏鲁深渊》项目策划与 Godot 4 运行时实现进一步明确：

1. **核心战斗与状态数值公式**
   - 物理/法术/克苏鲁精神伤害、暴击、闪避、护甲减伤、异常状态叠加与回合衰减公式尚未最终定稿（工作台当前提供属性录入与估算参考统计，不代为锁定正式战斗公式）。
   - 怪物 `difficulty_band` / 难度评分与实际 00–50 层属性成长曲线之间的精确映射规则待确认。
   - 理智（SAN）/克苏鲁侵蚀阈值、濒死与战败惩罚机制尚未明确。

2. **50 层全局推进与经济平衡目标**
   - 00–50 层每层推荐战力区间、钥匙/门锁严格消耗预算、金币/材料产出与商店物价曲线尚未给出全塔基准配比。
   - 伊西斯圣泉、努特圣泉与「雪花石膏瓶」的充能上限、跨层携带规则与冷却/次数限制的具体运行时结算逻辑待确认。
   - 9 座祭坛 4 阶献祭数值与「双祭坛可绕行」以外的特殊剧情触发条件待进一步细化。

3. **剧情分支与 50 层全局总览（后续扩展）**
   - 任务（Quests）与多分支剧情对白树的可视化节点编辑器、任务条件与奖励触发时机尚未展开。
   - 50 层全局设计总览仪表盘（跨层路线连通图、全局难度热力图、全塔资源漏斗统计）的展示维度与交互方式待定。

4. **迷宫机关与动态状态的 Godot 4 运行时契约**
   - 弩箭机关连发间隔/阻挡判定、单向通行门触发条件、流水/环境状态改变怪物索敌范围与属性修正的具体 GDScript 执行协议尚待联调定义。
   - 九宫格移动地块谜题、旋转房间与多机关联动时序（`triggers` / `rotates` / `toggles_state` 等）的运行时冲突优先级及失败重置规则待确认。

5. **楼层命名规范与多方协作扩展**
   - `floor_id` 除禁止保存空值/重复值及推荐小写下划线格式外，是否需要强制锁定严格编号正则（如 `floor_00`~`floor_50` 或支线隐藏层命名规范）尚待团队约定。
   - DSH 协作针对 `floors` 格位/实体级别的增量提案协议（P3 排期）的冲突合并粒度与自动校验策略待进一步确定。
   - 若后续需要多人云端协同编辑，跨浏览器/多端实时锁与冲突解决策略尚未接入（当前以本地 IndexedDB + `.abyss.json` 文件为主）。
