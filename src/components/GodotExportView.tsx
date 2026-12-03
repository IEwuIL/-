import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FolderInput,
  Info,
  Layers,
  XCircle,
} from 'lucide-react';
import {
  getActiveFloor,
  MagicTowerProjectSource,
  sanitizeIdentifier,
  SCHEMA_VERSION,
} from '../schema/magicTowerSchema';
import { buildRuntimeExport, formatFloorTag } from '../schema/defaultProject';
import { ValidationReport } from '../schema/validationEngine';
import type { WorkbenchDatabases } from '../workbench';

interface GodotExportViewProps {
  project: MagicTowerProjectSource;
  databases?: WorkbenchDatabases;
  validation: ValidationReport;
  onExportCurrentFloor: () => void;
  onExportAllFloors: () => void;
  exporting: boolean;
}

function buildVerifyNodesScript(baseName: string): string {
  return `extends Node3D
class_name MTVerifyGlbNodes
# 步骤 1：验证脚本（保存为 res://scripts/mt_verify_glb_nodes.gd）
# 功能：读取 res://maps/ 下的 .runtime.json，检查所有 entities[].glb_node_name 是否均存在于 GLB 节点树中。
# 若存在缺失节点，会打印 push_warning 并列出全部缺失名称（绝不静默跳过）。

@export_file("*.json") var runtime_json_path: String = "res://maps/${baseName}.runtime.json"
@export var glb_scene: PackedScene = preload("res://maps/${baseName}.glb")

func _ready() -> void:
\tvar report := verify_map_nodes()
\tif not report["ok"]:
\t\tpush_warning("[MT Verify] 校验未通过，缺失节点数量: %d" % report["missing"].size())
\t\tprint("[MT Verify] 缺失的 glb_node_name 列表:")
\t\tfor missing_name in report["missing"]:
\t\t\tprint("  - ", missing_name)
\telse:
\t\tprint("[MT Verify] 校验通过：共检查 %d 个实体节点，0 缺失！" % report["checked"])

func verify_map_nodes() -> Dictionary:
\tif not FileAccess.file_exists(runtime_json_path):
\t\tpush_warning("[MT Verify] 找不到运行时 JSON 文件: %s" % runtime_json_path)
\t\treturn {"ok": false, "checked": 0, "missing": ["<JSON_FILE_NOT_FOUND>"]}

\tif glb_scene == null:
\t\tpush_warning("[MT Verify] 未指定 glb_scene: res://maps/${baseName}.glb")
\t\treturn {"ok": false, "checked": 0, "missing": ["<GLB_SCENE_NULL>"]}

\tvar raw := FileAccess.get_file_as_string(runtime_json_path)
\tvar parsed: Variant = JSON.parse_string(raw)
\tif typeof(parsed) != TYPE_DICTIONARY:
\t\tpush_warning("[MT Verify] JSON 解析失败: %s" % runtime_json_path)
\t\treturn {"ok": false, "checked": 0, "missing": ["<JSON_PARSE_ERROR>"]}

\tvar map_data: Dictionary = parsed
\tvar map_root := glb_scene.instantiate()
\tadd_child(map_root)

\tvar entities: Array = map_data.get("entities", [])
\tvar missing_nodes: Array[String] = []

\tfor entity in entities:
\t\tvar node_name: String = str(entity.get("glb_node_name", ""))
\t\tif node_name.is_empty():
\t\t\tmissing_nodes.append("<EMPTY_GLB_NODE_NAME_AT_%s>" % str(entity.get("id", "unknown")))
\t\t\tcontinue

\t\tvar found := map_root.find_child(node_name, true, false)
\t\tif found == null:
\t\t\tmissing_nodes.append(node_name)

\tif not missing_nodes.is_empty():
\t\tpush_warning("[MT Verify] 发现 %d 个缺失的 GLB 节点: %s" % [missing_nodes.size(), ", ".join(missing_nodes)])

\treturn {
\t\t"ok": missing_nodes.is_empty(),
\t\t"checked": entities.size(),
\t\t"missing": missing_nodes,
\t}`;
}

function buildVisualizerScript(baseName: string): string {
  return `@tool
extends Node3D
class_name MTMapVisualizer
# 步骤 2：可视化占位脚本（保存为 res://scripts/mt_map_visualizer.gd）
# 在 _ready() 中读取 JSON -> 先执行 100% 节点存在性校验 -> 确认 0 缺失后，
# 在每个 glb_node_name 对应的 Node3D 位置生成彩色 MeshInstance3D 方块占位：
#   门 (door) = 黄色 | 楼梯 (stairs) = 蓝色 | 怪物 (monster) = 红色 | 道具 (item) = 绿色
# 暂不包含门锁、楼梯传送、怪物战斗、玩家移动逻辑。

@export_file("*.json") var runtime_json_path: String = "res://maps/${baseName}.runtime.json"
@export var glb_scene: PackedScene = preload("res://maps/${baseName}.glb")
@export var marker_scale: float = 0.72

const TYPE_COLORS := {
\t"door": Color(0.918, 0.702, 0.031, 1.0),    # 黄色
\t"stairs": Color(0.231, 0.510, 0.965, 1.0),  # 蓝色
\t"monster": Color(0.937, 0.267, 0.267, 1.0), # 红色
\t"item": Color(0.133, 0.773, 0.369, 1.0),    # 绿色
}

func _ready() -> void:
\t_clear_previous_preview()

\tif not FileAccess.file_exists(runtime_json_path):
\t\tpush_warning("[MT Visualizer] 找不到运行时 JSON: %s，请先将导出文件放入 res://maps/" % runtime_json_path)
\t\treturn

\tif glb_scene == null:
\t\tpush_warning("[MT Visualizer] 未绑定 glb_scene，请确认 res://maps/${baseName}.glb 存在")
\t\treturn

\tvar raw := FileAccess.get_file_as_string(runtime_json_path)
\tvar parsed: Variant = JSON.parse_string(raw)
\tif typeof(parsed) != TYPE_DICTIONARY:
\t\tpush_warning("[MT Visualizer] JSON 解析失败: %s" % runtime_json_path)
\t\treturn

\tvar map_data: Dictionary = parsed
\tvar map_root := glb_scene.instantiate()
\tmap_root.name = "LoadedMapRoot"
\tadd_child(map_root)

\tvar entities: Array = map_data.get("entities", [])
\tvar resolved_nodes: Array[Dictionary] = []
\tvar missing_nodes: Array[String] = []

\t# 先完整校验所有 glb_node_name，不静默跳过任何缺失项
\tfor entity in entities:
\t\tvar node_name: String = str(entity.get("glb_node_name", ""))
\t\tvar found := map_root.find_child(node_name, true, false) if not node_name.is_empty() else null
\t\tif found == null or not (found is Node3D):
\t\t\tmissing_nodes.append(node_name if not node_name.is_empty() else "<EMPTY_NODE_NAME>")
\t\telse:
\t\t\tresolved_nodes.append({"entity": entity, "node": found})

\tif not missing_nodes.is_empty():
\t\tpush_warning("[MT Visualizer] 校验失败！发现 %d 个缺失节点，已中止生成可视化占位。" % missing_nodes.size())
\t\tprint("[MT Visualizer] 缺失节点列表:")
\t\tfor m in missing_nodes:
\t\t\tprint("  - ", m)
\t\treturn

\tprint("[MT Visualizer] 节点校验通过（0 缺失，共 %d 个实体），开始生成可视化占位方块。" % resolved_nodes.size())

\tvar grid: Dictionary = map_data.get("grid", {})
\tvar tile_size: float = float(grid.get("tile_size_m", 2.0))
\tvar box_size := tile_size * marker_scale

\tvar markers_root := Node3D.new()
\tmarkers_root.name = "MT_VisualMarkers"
\tadd_child(markers_root)

\tvar shared_mats: Dictionary = {}
\tfor obj_type in TYPE_COLORS.keys():
\t\tvar mat := StandardMaterial3D.new()
\t\tmat.albedo_color = TYPE_COLORS[obj_type]
\t\tmat.roughness = 0.35
\t\tmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
\t\tmat.albedo_color.a = 0.82
\t\tshared_mats[obj_type] = mat

\tfor item in resolved_nodes:
\t\tvar entity: Dictionary = item["entity"]
\t\tvar target_node: Node3D = item["node"]
\t\tvar obj_type: String = str(entity.get("object_type", "item"))

\t\tvar marker := MeshInstance3D.new()
\t\tmarker.name = "Marker_%s" % target_node.name

\t\tvar box := BoxMesh.new()
\t\tvar h := box_size * 1.15 if obj_type == "door" else (box_size * 0.45 if obj_type == "stairs" else box_size * 0.78)
\t\tbox.size = Vector3(box_size, h, box_size)
\t\tmarker.mesh = box
\t\tmarker.material_override = shared_mats.get(obj_type, shared_mats["item"])

\t\tmarkers_root.add_child(marker)
\t\tmarker.global_position = target_node.global_position + Vector3(0.0, h * 0.5 + 0.1, 0.0)

func _clear_previous_preview() -> void:
\tfor child in get_children():
\t\tif child.name == "LoadedMapRoot" or child.name == "MT_VisualMarkers":
\t\t\tchild.queue_free()`;
}

const GODOT_POST_IMPORT_SCRIPT = `@tool
extends EditorScenePostImport
# 步骤 0：静态碰撞导入脚本（保存为 res://addons/mt_importer/mt_post_import.gd）
# 在 Godot 4 文件系统中选中 res://maps/*.glb -> Import 面板 -> Import Script 选择本脚本 -> 点击 Reimport

func _post_import(scene: Node) -> Object:
\t_process_node(scene)
\treturn scene

func _process_node(node: Node) -> void:
\tif node is MeshInstance3D:
\t\t# 静态几何层（MT_Static 下的地板与墙体）：自动生成 Trimesh 静态碰撞体
\t\tif _is_under_mt_static(node) or node.name == "Floor_Grid" or node.name.begins_with("Walls_"):
\t\t\tnode.create_trimesh_collision()

\t# 逻辑占位层：保持 Node3D 节点名稳定并按类别分组
\tif node.name.begins_with("Door_"):
\t\tnode.add_to_group("mt_doors")
\telif node.name.begins_with("Stairs_"):
\t\tnode.add_to_group("mt_stairs")
\telif node.name.begins_with("Monster_"):
\t\tnode.add_to_group("mt_monsters")
\telif node.name.begins_with("Item_"):
\t\tnode.add_to_group("mt_items")

\tfor child in node.get_children():
\t\t_process_node(child)

func _is_under_mt_static(node: Node) -> bool:
\tvar curr := node.get_parent()
\twhile curr != null:
\t\tif curr.name == "MT_Static":
\t\t\treturn true
\t\tcurr = curr.get_parent()
\treturn false`;

type ScriptTabId = 'verify_nodes' | 'visualizer' | 'post_import';

export const GodotExportView: React.FC<GodotExportViewProps> = ({
  project,
  databases,
  validation,
  onExportCurrentFloor,
  onExportAllFloors,
  exporting,
}) => {
  const [scriptTab, setScriptTab] = useState<ScriptTabId>('verify_nodes');
  const [copied, setCopied] = useState(false);

  const activeFloor = getActiveFloor(project);
  const { jsonText, fingerprint } = useMemo(
    () => buildRuntimeExport(project, activeFloor.floor_id, databases),
    [project, activeFloor.floor_id, databases]
  );

  const slug = sanitizeIdentifier(project.project_id || 'magic_tower');
  const { rows, cols, tile_size_m: tileSize } = activeFloor.grid;
  const baseName = `${slug}_${activeFloor.floor_id}_${rows}x${cols}_v${project.map_version}`;

  const verifyScript = useMemo(() => buildVerifyNodesScript(baseName), [baseName]);
  const visualizerScript = useMemo(() => buildVisualizerScript(baseName), [baseName]);

  const activeScript =
    scriptTab === 'verify_nodes'
      ? verifyScript
      : scriptTab === 'visualizer'
      ? visualizerScript
      : GODOT_POST_IMPORT_SCRIPT;

  const handleDownloadRuntimeJson = () => {
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${baseName}.runtime.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(activeScript);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-[#0b0e14] px-6 py-8">
      <div className="max-w-[1240px] mx-auto space-y-6">
        {/* Validation Gate & Export Actions */}
        <div
          className={`flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl border p-4 ${
            validation.valid
              ? 'bg-emerald-500/8 border-emerald-500/30'
              : 'bg-rose-500/10 border-rose-500/35'
          }`}
        >
          <div className="flex items-start gap-3">
            {validation.valid ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 text-xs">
              <div className="font-semibold text-sm text-white">
                {formatFloorTag(activeFloor.floor_level)} · {activeFloor.floor_name} —{' '}
                {validation.valid
                  ? '导出前校验通过：连通性、门锁钥匙、楼梯目标与合法格子检查正常'
                  : `发现 ${validation.errorCount} 个阻断性校验错误（建议先在画板编辑器修复）`}
              </div>
              <div className="text-slate-300 font-mono-tabular">
                schema_version {SCHEMA_VERSION}
                <span className="mx-2 text-slate-500">·</span>
                <span>
                  可达格 {validation.stats.reachableWalkable}/{validation.stats.totalWalkable}
                </span>
                <span className="mx-2 text-slate-500">·</span>
                <span>总楼层 {project.floors.length} 层</span>
                <span className="mx-2 text-slate-500">·</span>
                <span>哈希 {fingerprint}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadRuntimeJson}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>下载本层 JSON</span>
            </button>
            <button
              type="button"
              onClick={onExportCurrentFloor}
              disabled={exporting}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? '打包 GLB 中...' : '导出本层 GLB + JSON'}</span>
            </button>
            {project.floors.length > 1 && (
              <button
                type="button"
                onClick={onExportAllFloors}
                disabled={exporting}
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-amber-500/40 bg-amber-500/12 hover:bg-amber-500/20 disabled:opacity-60 text-xs font-semibold text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-4 h-4" />
                <span>批量导出全部 {project.floors.length} 层</span>
              </button>
            )}
          </div>
        </div>

        {/* res://maps/ Manual Placement Clarification */}
        <div className="bg-[#111622] border border-sky-500/25 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <FolderInput className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="font-semibold text-slate-100">
                关于 Godot 项目目录 res://maps/ 的文件放置说明
              </div>
              <p className="text-slate-300 leading-relaxed">
                网页端无法直接写入您本地电脑的 Godot 工程目录，因此导出的文件默认保存在浏览器下载目录中，尚未自动放入{' '}
                <code className="text-sky-300">res://maps/</code>。请将下载的两个文件手动拖入 Godot 项目的{' '}
                <code className="text-sky-300">res://maps/</code> 文件夹后，再挂载右侧脚本：
              </p>
              <div className="font-mono-tabular text-[11px] text-amber-300 pt-0.5">
                res://maps/{baseName}.glb
                <span className="mx-2 text-slate-500">·</span>
                res://maps/{baseName}.runtime.json
              </div>
            </div>
          </div>
        </div>

        {validation.issues.length > 0 && (
          <div className="bg-[#111622] border border-white/10 rounded-xl p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-200">
              本层校验详情 ({validation.issues.length} 项)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {validation.issues.map((issue) => (
                <div
                  key={issue.id}
                  className="flex items-start gap-2 text-xs p-2.5 rounded-lg bg-[#0a0d14] border border-white/8 text-slate-300"
                >
                  {issue.severity === 'error' ? (
                    <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  ) : issue.severity === 'warning' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-semibold text-slate-100">{issue.title}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{issue.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Hierarchy + Godot 4 GDScripts */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 bg-[#111622] border border-white/10 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-slate-100">
              <Layers className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold">01. GLB 分层与占位颜色约定</h2>
            </div>

            <pre className="bg-[#0a0d14] border border-white/8 rounded-lg p-4 text-xs font-mono-tabular text-slate-300 leading-relaxed overflow-x-auto">
{`MT_MapRoot (原点居中, Y=0 为地板表面)
├── MT_Static                   # EditorScenePostImport 自动生成 Trimesh 碰撞
│   ├── MT_Static_Floor
│   │   └── Floor_Grid          # ${(cols * tileSize).toFixed(1)}m × ${(rows * tileSize).toFixed(1)}m 打包贴图网格
│   └── MT_Static_Walls
│       ├── Walls_Masonry       # 按行列序确定性合并石墙
│       └── Walls_Capstone      # 墙顶石冠
└── MT_Placeholders             # 节点名与 runtime.json 一一对应
    ├── MT_Doors                # 占位方块 = 黄色
    │   └── Door_<BrushId>_r<RR>_c<CC>
    ├── MT_Stairs               # 占位方块 = 蓝色
    │   └── Stairs_<BrushId>_r<RR>_c<CC>
    ├── MT_Monsters             # 占位方块 = 红色
    │   └── Monster_<BrushId>_r<RR>_c<CC>
    └── MT_Items                # 占位方块 = 绿色
        └── Item_<BrushId>_r<RR>_c<CC>`}
            </pre>

            <div className="text-xs text-slate-400 space-y-1.5 leading-relaxed">
              <p>1. 先运行验证脚本确认实体 glb_node_name 为 0 缺失。</p>
              <p>2. 0 缺失确认后，可视化脚本自动在对应节点位置生成黄/蓝/红/绿方块标识。</p>
              <p>3. 使用 PostImport 脚本为 MT_Static 下的地板和墙体生成 Trimesh 静态碰撞。</p>
            </div>
          </section>

          <section className="lg:col-span-7 bg-[#111622] border border-white/10 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 bg-[#0a0d14] p-1 rounded-lg border border-white/8">
                <button
                  type="button"
                  onClick={() => setScriptTab('verify_nodes')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                    scriptTab === 'verify_nodes'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  1. 节点验证脚本
                </button>
                <button
                  type="button"
                  onClick={() => setScriptTab('visualizer')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                    scriptTab === 'visualizer'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  2. 可视化占位脚本
                </button>
                <button
                  type="button"
                  onClick={() => setScriptTab('post_import')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                    scriptTab === 'post_import'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  3. 静态碰撞 PostImport
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyScript}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-white/12 bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? '已复制' : '复制 GDScript'}</span>
              </button>
            </div>

            <pre className="bg-[#0a0d14] border border-white/8 rounded-lg p-4 text-xs font-mono-tabular text-slate-300 leading-relaxed overflow-auto max-h-[420px]">
              {activeScript}
            </pre>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              <FileCode2 className="w-4 h-4 text-slate-500 shrink-0" />
              <span>
                脚本已自动预填当前楼层路径 res://maps/{baseName}.glb 与 .runtime.json；切换楼层后路径会同步更新。
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
