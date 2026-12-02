import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Copy, Download, FileCode2, Layers, XCircle } from 'lucide-react';
import { MagicTowerProjectSource, sanitizeIdentifier, SCHEMA_VERSION } from '../schema/magicTowerSchema';
import { buildRuntimeExport } from '../schema/defaultProject';
import { ValidationReport } from '../schema/validationEngine';

interface GodotExportViewProps {
  project: MagicTowerProjectSource;
  validation: ValidationReport;
  onExportGLB: () => void;
  exporting: boolean;
}

const GODOT_POST_IMPORT_SCRIPT = `@tool
extends EditorScenePostImport
# 保存为 res://addons/mt_importer/mt_post_import.gd
# 在 Godot 4 导入面板将该脚本指定为 Import Script 后点击 Reimport

func _post_import(scene: Node) -> Object:
\t_process_node(scene)
\treturn scene

func _process_node(node: Node) -> void:
\tif node is MeshInstance3D:
\t\t# 1. 静态地图层：生成精确 Trimesh 静态碰撞体（与单格尺寸严格匹配）
\t\tif node.name == "Floor_Grid" or node.name.begins_with("Walls_"):
\t\t\tnode.create_trimesh_collision()

\t# 2. 逻辑占位层：按预测节点名分组，供运行时 loader 替换或绑定信号
\tif node.name.begins_with("Door_"):
\t\tnode.add_to_group("mt_doors")
\telif node.name.begins_with("Stairs_"):
\t\tnode.add_to_group("mt_stairs")
\telif node.name.begins_with("Monster_"):
\t\tnode.add_to_group("mt_monsters")
\telif node.name.begins_with("Item_"):
\t\tnode.add_to_group("mt_items")

\tfor child in node.get_children():
\t\t_process_node(child)`;

const GODOT_RUNTIME_LOADER_SCRIPT = `extends Node3D
class_name MagicTowerMapLoader
# 挂载到关卡根节点：同时加载导出的 .glb 场景与 .runtime.json (schema_version: 1.0.0)

@export_file("*.json") var runtime_json_path: String
@export var glb_scene: PackedScene
@export var door_logic_scene: PackedScene
@export var monster_logic_scene: PackedScene
@export var item_logic_scene: PackedScene

var map_data: Dictionary = {}

func _ready() -> void:
\tif runtime_json_path.is_empty() or glb_scene == null:
\t\treturn
\tvar raw := FileAccess.get_file_as_string(runtime_json_path)
\tmap_data = JSON.parse_string(raw)
\tassert(map_data.get("schema_version") == "1.0.0", "Unsupported schema version")

\tvar map_root := glb_scene.instantiate()
\tadd_child(map_root)
\t_bind_entities(map_root)

func _bind_entities(map_root: Node) -> void:
\tvar placeholders := map_root.get_node_or_null("MT_Placeholders")
\tif placeholders == null:
\t\treturn

\tfor entity in map_data.get("entities", []):
\t\tvar node_name: String = entity["glb_node_name"]
\t\tvar placeholder := placeholders.find_child(node_name, true, false)
\t\tif placeholder == null:
\t\t\tcontinue

\t\t# 绑定通用元数据（自定义画笔名称、行列坐标、世界坐标）
\t\tplaceholder.set_meta("entity_id", entity["id"])
\t\tplaceholder.set_meta("custom_name", entity["custom_name"])
\t\tplaceholder.set_meta("cell", Vector2i(entity["cell"]["row"], entity["cell"]["col"]))

\t\tmatch entity["object_type"]:
\t\t\t"door":
\t\t\t\tvar dp: Dictionary = entity.get("door_props", {})
\t\t\t\tplaceholder.set_meta("lock_type", dp.get("lock_type", "yellow"))
\t\t\t\tplaceholder.set_meta("required_key_id", dp.get("required_key_id", ""))
\t\t\t"stairs":
\t\t\t\tvar sp: Dictionary = entity.get("stairs_props", {})
\t\t\t\tplaceholder.set_meta("target_floor", sp.get("target_floor", ""))
\t\t\t\tvar tc: Dictionary = sp.get("target_cell", {})
\t\t\t\tplaceholder.set_meta("target_cell", Vector2i(tc.get("row", 0), tc.get("col", 0)))
\t\t\t"monster":
\t\t\t\tplaceholder.set_meta("stats", entity.get("monster_props", {}))
\t\t\t"item":
\t\t\t\tplaceholder.set_meta("item_props", entity.get("item_props", {}))

func cell_to_world(row: int, col: int) -> Vector3:
\tvar g: Dictionary = map_data["grid"]
\tvar s: float = g["tile_size_m"]
\treturn Vector3((col + 0.5 - g["cols"] * 0.5) * s, 0.0, (row + 0.5 - g["rows"] * 0.5) * s)`;

export const GodotExportView: React.FC<GodotExportViewProps> = ({
  project,
  validation,
  onExportGLB,
  exporting,
}) => {
  const [scriptTab, setScriptTab] = useState<'post_import' | 'runtime_loader'>('post_import');
  const [copied, setCopied] = useState(false);

  const { jsonText, fingerprint } = useMemo(() => buildRuntimeExport(project), [project]);
  const slug = sanitizeIdentifier(project.project_id || 'magic_tower');
  const { rows, cols, tile_size_m: tileSize } = project.grid;

  const activeScript =
    scriptTab === 'post_import' ? GODOT_POST_IMPORT_SCRIPT : GODOT_RUNTIME_LOADER_SCRIPT;

  const handleDownloadRuntimeJson = () => {
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug}_${rows}x${cols}_v${project.map_version}.runtime.json`;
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
      <div className="max-w-[1200px] mx-auto space-y-6">
        {/* Validation Gate Banner */}
        <div
          className={`flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border p-4 ${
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
                {validation.valid
                  ? '导出前校验通过：连通性、门锁钥匙、楼梯目标与合法格子检查正常'
                  : `发现 ${validation.errorCount} 个阻断性校验错误（建议先在画板编辑器修复）`}
              </div>
              <div className="text-slate-300 font-mono-tabular">
                schema_version {SCHEMA_VERSION}
                <span className="mx-2 text-slate-500">·</span>
                <span>可达格 {validation.stats.reachableWalkable}/{validation.stats.totalWalkable}</span>
                <span className="mx-2 text-slate-500">·</span>
                <span>重复性哈希 {fingerprint}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownloadRuntimeJson}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>导出运行时 JSON</span>
            </button>
            <button
              type="button"
              onClick={onExportGLB}
              disabled={exporting}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? '打包 GLB 中...' : '导出 Godot 4 GLB'}</span>
            </button>
          </div>
        </div>

        {validation.issues.length > 0 && (
          <div className="bg-[#111622] border border-white/10 rounded-xl p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-200">校验详情 ({validation.issues.length} 项)</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {validation.issues.map((issue) => (
                <div
                  key={issue.id}
                  className="flex items-start gap-2 text-xs p-2.5 rounded-lg bg-[#0a0d14] border border-white/8 text-slate-300"
                >
                  {issue.severity === 'error' ? (
                    <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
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

        {/* Hierarchy + Godot 4 Scripts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-[#111622] border border-white/10 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-slate-100">
              <Layers className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold">01. GLB 静态与占位分层契约</h2>
            </div>

            <pre className="bg-[#0a0d14] border border-white/8 rounded-lg p-4 text-xs font-mono-tabular text-slate-300 leading-relaxed overflow-x-auto">
{`MT_MapRoot (原点居中, Y=0 为地板表面)
├── MT_Static                   # 静态几何层（自动生成 Trimesh 碰撞）
│   ├── MT_Static_Floor
│   │   └── Floor_Grid          # ${(cols * tileSize).toFixed(1)}m × ${(rows * tileSize).toFixed(1)}m 打包贴图网格
│   └── MT_Static_Walls
│       ├── Walls_Masonry       # 按行列序确定性合并石墙
│       └── Walls_Capstone      # 墙顶石冠
└── MT_Placeholders             # 逻辑占位层（节点名与 runtime.json 一一对应）
    ├── MT_Doors
    │   └── Door_<BrushId>_r<RR>_c<CC>
    ├── MT_Stairs
    │   └── Stairs_<BrushId>_r<RR>_c<CC>
    ├── MT_Monsters
    │   └── Monster_<BrushId>_r<RR>_c<CC>
    └── MT_Items
        └── Item_<BrushId>_r<RR>_c<CC>`}
            </pre>

            <div className="text-xs text-slate-400 space-y-1.5 leading-relaxed">
              <p>可重复性保证：按行列升序遍历格子并打包全部 Canvas PBR 贴图，同一项目源文件多次导出的节点树与运行时 JSON 完全一致。</p>
            </div>
          </section>

          <section className="bg-[#111622] border border-white/10 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-[#0a0d14] p-1 rounded-lg border border-white/8">
                <button
                  type="button"
                  onClick={() => setScriptTab('post_import')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                    scriptTab === 'post_import'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  导入碰撞脚本 (PostImport)
                </button>
                <button
                  type="button"
                  onClick={() => setScriptTab('runtime_loader')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                    scriptTab === 'runtime_loader'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  运行时逻辑绑定 (Loader)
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

            <pre className="bg-[#0a0d14] border border-white/8 rounded-lg p-4 text-xs font-mono-tabular text-slate-300 leading-relaxed overflow-auto max-h-[340px]">
              {activeScript}
            </pre>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              <FileCode2 className="w-4 h-4 text-slate-500 shrink-0" />
              <span>同时导入 `.glb` 与 `.runtime.json`，即可在 Godot 4 中自动生成墙体碰撞并读取每个自定义画笔实例属性。</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
