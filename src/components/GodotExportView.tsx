import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileCode2,
  FolderCheck,
  FolderInput,
  Info,
  Layers,
  ShieldCheck,
  X,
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
import {
  buildGodotCandidateBundle,
  CthulhuAbyssProject,
  DATABASE_COLLECTIONS,
  GodotAuthorizedIntegrationRecord,
  GodotStagedExportRecord,
  GodotWritableFile,
  writeGodotFilesToPickedDirectory,
} from '../workbench';
import { createDungeonTextures } from '../three/proceduralTextures';
import { buildMagicTowerFromProject, buildProjectRootToGLBBuffer } from '../three/magicTowerBuilder';

interface GodotExportViewProps {
  project: MagicTowerProjectSource;
  workbenchProject: CthulhuAbyssProject;
  validation: ValidationReport;
  stagedExports: GodotStagedExportRecord[];
  authorizedIntegrations: GodotAuthorizedIntegrationRecord[];
  onRecordStagedExport: (record: GodotStagedExportRecord) => void;
  onRecordAuthorizedIntegration: (record: GodotAuthorizedIntegrationRecord) => void;
  onExportCurrentFloor: () => void;
  onExportAllFloors: () => void;
  onRequestExportWithCheck?: (
    label: string,
    action: () => Promise<void> | void,
    options?: { includeCaContractCheck?: boolean }
  ) => void;
  onNotice: (msg: string) => void;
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
\t\tif _is_under_mt_static(node) or node.name == "Floor_Grid" or node.name.begins_with("Walls_"):
\t\t\tnode.create_trimesh_collision()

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

function buildDatabaseLoaderScript(slug: string): string {
  return `extends Node
class_name MTDatabaseLoader
# 步骤 3：统一数据库加载器（保存为 res://scripts/mt_database_loader.gd）
# 读取工作台导出的 res://data/${slug}.database.runtime.json，
# 构建以稳定 ID（如 MON-001 / ITEM-001）为键的 O(1) 索引表，并关联地图实体的 ref_id。

@export_file("*.json") var database_json_path: String = "res://data/${slug}.database.runtime.json"

var raw_database: Dictionary = {}
var records_by_id: Dictionary = {}
var id_index: Dictionary = {}

func _ready() -> void:
\tload_database()

func load_database() -> bool:
\tif not FileAccess.file_exists(database_json_path):
\t\tpush_warning("[MT Database] 找不到数据库文件: %s" % database_json_path)
\t\treturn false

\tvar raw := FileAccess.get_file_as_string(database_json_path)
\tvar parsed: Variant = JSON.parse_string(raw)
\tif typeof(parsed) != TYPE_DICTIONARY:
\t\tpush_warning("[MT Database] 数据库 JSON 解析失败: %s" % database_json_path)
\t\treturn false

\traw_database = parsed
\tid_index = raw_database.get("id_index", {})
\trecords_by_id.clear()

\tvar collections: Dictionary = raw_database.get("collections", {})
\tfor col_name in collections.keys():
\t\tvar arr: Array = collections[col_name]
\t\tfor rec in arr:
\t\t\tif typeof(rec) == TYPE_DICTIONARY and rec.has("id"):
\t\t\t\tvar stable_id: String = str(rec["id"])
\t\t\t\trecords_by_id[stable_id] = {
\t\t\t\t\t"collection": col_name,
\t\t\t\t\t"data": rec,
\t\t\t\t\t"extensions": rec.get("extensions", {}),
\t\t\t\t}

\tvar err_list: Array = raw_database.get("conversion_errors", [])
\tif not err_list.is_empty():
\t\tpush_warning("[MT Database] 导出数据时包含 %d 条校验/转换错误，请先审查！" % err_list.size())

\tprint("[MT Database] 已载入 %d 条稳定 ID 实体记录 (official v%s)" % [
\t\trecords_by_id.size(),
\t\tstr(raw_database.get("official_version", "unknown"))
\t])
\treturn true

func resolve_entity_ref(entity: Dictionary) -> Dictionary:
\tvar ref_id: String = str(entity.get("ref_id", ""))
\tif ref_id.is_empty():
\t\treturn {}
\treturn records_by_id.get(ref_id, {})`;
}

function downloadBlob(filename: string, data: BlobPart, mimeType: string) {
  const blob = new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type ScriptTabId = 'verify_nodes' | 'visualizer' | 'post_import' | 'database_loader';
type BundlePreviewTab = 'database' | 'manifest';

export const GodotExportView: React.FC<GodotExportViewProps> = ({
  project,
  workbenchProject,
  validation,
  stagedExports,
  authorizedIntegrations,
  onRecordStagedExport,
  onRecordAuthorizedIntegration,
  onExportCurrentFloor,
  onExportAllFloors,
  onRequestExportWithCheck,
  onNotice,
  exporting,
}) => {
  const [scriptTab, setScriptTab] = useState<ScriptTabId>('verify_nodes');
  const [bundlePreviewTab, setBundlePreviewTab] = useState<BundlePreviewTab>('database');
  const [copied, setCopied] = useState(false);
  const [stagingBusy, setStagingBusy] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authCheckbox, setAuthCheckbox] = useState(false);

  const activeFloor = getActiveFloor(project);
  const { jsonText, fingerprint } = useMemo(
    () => buildRuntimeExport(project, activeFloor.floor_id, workbenchProject.databases),
    [project, activeFloor.floor_id, workbenchProject.databases]
  );

  const candidateBundle = useMemo(
    () => buildGodotCandidateBundle(workbenchProject),
    [workbenchProject]
  );

  const slug = sanitizeIdentifier(project.project_id || 'magic_tower');
  const { rows, cols, tile_size_m: tileSize } = activeFloor.grid;
  const baseName = `${slug}_${activeFloor.floor_id}_${rows}x${cols}_v${project.map_version}`;

  const verifyScript = useMemo(() => buildVerifyNodesScript(baseName), [baseName]);
  const visualizerScript = useMemo(() => buildVisualizerScript(baseName), [baseName]);
  const dbLoaderScript = useMemo(() => buildDatabaseLoaderScript(slug), [slug]);

  const activeScript =
    scriptTab === 'verify_nodes'
      ? verifyScript
      : scriptTab === 'visualizer'
      ? visualizerScript
      : scriptTab === 'post_import'
      ? GODOT_POST_IMPORT_SCRIPT
      : dbLoaderScript;

  const totalDbRecords = useMemo(
    () =>
      Object.values(candidateBundle.databaseExport.counts_by_collection).reduce(
        (acc, n) => acc + n,
        0
      ),
    [candidateBundle]
  );

  const buildCompleteBinaryFiles = async (mode: 'candidate_staging' | 'authorized_integration'): Promise<GodotWritableFile[]> => {
    const files: GodotWritableFile[] = [];
    const prefix = mode === 'candidate_staging' ? ['_candidates', candidateBundle.slug] : [];

    files.push({
      pathSegments: [...prefix, `${candidateBundle.slug}.manifest.runtime.json`],
      content: candidateBundle.manifestJsonText,
    });
    files.push({
      pathSegments: [...prefix, 'data', `${candidateBundle.slug}.database.runtime.json`],
      content: candidateBundle.databaseJsonText,
    });

    const textures = createDungeonTextures(4);
    try {
      for (const fl of candidateBundle.floors) {
        files.push({
          pathSegments: [...prefix, 'maps', `${fl.base_name}.runtime.json`],
          content: fl.runtime_json_text,
        });
        const built = buildMagicTowerFromProject(
          project,
          textures,
          fl.floor_id,
          workbenchProject.databases
        );
        try {
          const glbBuf = await buildProjectRootToGLBBuffer(built.root);
          files.push({
            pathSegments: [...prefix, 'maps', `${fl.base_name}.glb`],
            content: glbBuf,
          });
        } finally {
          built.dispose();
        }
      }
    } finally {
      textures.dispose();
    }
    return files;
  };

  /**
   * 阶段 4：生成 Godot 候选导出成果（res://_candidates/<slug>/），绝不碰正式 res://maps/ 或 res://data/
   */
  const handleGenerateCandidateBundle = async (preferDirectoryPicker: boolean) => {
    if (stagingBusy) return;
    setStagingBusy(true);
    try {
      const files = await buildCompleteBinaryFiles('candidate_staging');

      if (preferDirectoryPicker) {
        const dirRes = await writeGodotFilesToPickedDirectory(files);
        if (dirRes.ok) {
          onRecordStagedExport({
            staging_id: `stg_${Date.now().toString(36)}`,
            created_at: new Date().toISOString(),
            project_id: candidateBundle.manifest.project_id,
            official_version: candidateBundle.manifest.official_version,
            staging_root: `${dirRes.rootName}/_candidates/${candidateBundle.slug}/`,
            manifest_fingerprint: candidateBundle.manifestFingerprint,
            database_fingerprint: candidateBundle.databaseFingerprint,
            floor_count: candidateBundle.floors.length,
            conversion_error_count: candidateBundle.allErrors.length,
            delivery_mode: 'fs_directory',
            files: dirRes.writtenFiles,
            note: `已写入本地候选目录 (${dirRes.writtenFiles.length} 个文件)，尚未写入正式 res://maps/ 或 res://data/`,
          });
          onNotice(`阶段 4 完成：已写入候选目录 ${dirRes.writtenFiles.length} 个文件`);
          return;
        }
        if (dirRes.cancelled) {
          onNotice('已取消本地候选目录选择');
          return;
        }
        onNotice(`目录直写受限 (${dirRes.error})，改以浏览器下载候选 manifest 与数据库包`);
      }

      downloadBlob(
        `${candidateBundle.slug}.candidate_manifest.json`,
        candidateBundle.manifestJsonText,
        'application/json'
      );
      downloadBlob(
        `${candidateBundle.slug}.candidate_database.runtime.json`,
        candidateBundle.databaseJsonText,
        'application/json'
      );

      onRecordStagedExport({
        staging_id: `stg_${Date.now().toString(36)}`,
        created_at: new Date().toISOString(),
        project_id: candidateBundle.manifest.project_id,
        official_version: candidateBundle.manifest.official_version,
        staging_root: candidateBundle.stagingRoot,
        manifest_fingerprint: candidateBundle.manifestFingerprint,
        database_fingerprint: candidateBundle.databaseFingerprint,
        floor_count: candidateBundle.floors.length,
        conversion_error_count: candidateBundle.allErrors.length,
        delivery_mode: 'browser_download',
        files: files.map((f) => f.pathSegments.join('/')),
        note: '已导出候选清单与候选数据库 JSON 至浏览器下载区（正式 Godot 目录尚未改动）',
      });
      onNotice(
        `阶段 4 候选导出已生成（哈希 ${candidateBundle.manifestFingerprint}），请检查无误后再授权接入正式工程`
      );
    } finally {
      setStagingBusy(false);
    }
  };

  /**
   * 阶段 5：仅在用户显式审查并勾选确认后，写入/引导正式 res://maps/ 与 res://data/
   */
  const handleConfirmAuthorizedIntegration = async (preferDirectoryPicker: boolean) => {
    if (!authCheckbox || candidateBundle.allErrors.length > 0 || stagingBusy) return;
    setStagingBusy(true);
    try {
      const files = await buildCompleteBinaryFiles('authorized_integration');
      const stagingId = stagedExports[0]?.staging_id || `direct_${Date.now().toString(36)}`;

      if (preferDirectoryPicker) {
        const dirRes = await writeGodotFilesToPickedDirectory(files);
        if (dirRes.ok) {
          onRecordAuthorizedIntegration({
            integration_id: `auth_${Date.now().toString(36)}`,
            authorized_at: new Date().toISOString(),
            staging_id: stagingId,
            project_id: candidateBundle.manifest.project_id,
            official_version: candidateBundle.manifest.official_version,
            target_root: `${dirRes.rootName}/ (maps/ & data/)`,
            manifest_fingerprint: candidateBundle.manifestFingerprint,
            database_fingerprint: candidateBundle.databaseFingerprint,
            delivery_mode: 'fs_directory',
            files: dirRes.writtenFiles,
            confirmed_by_user: true,
            note: `用户明确授权并直写正式 Godot 目录，共更新 ${dirRes.writtenFiles.length} 个文件`,
          });
          setAuthModalOpen(false);
          setAuthCheckbox(false);
          onNotice(`阶段 5 授权接入完成：已更新正式目录 ${dirRes.writtenFiles.length} 个文件`);
          return;
        }
        if (dirRes.cancelled) {
          onNotice('用户取消了正式 Godot 目录写入');
          return;
        }
        onNotice(`目录直写受限 (${dirRes.error})，改为受控逐个导出正式文件`);
      }

      // Guided download of official maps + database
      downloadBlob(
        `${candidateBundle.slug}.database.runtime.json`,
        candidateBundle.databaseJsonText,
        'application/json'
      );
      for (const f of files) {
        if (f.pathSegments[0] === 'maps') {
          const fname = f.pathSegments[f.pathSegments.length - 1];
          downloadBlob(
            fname,
            f.content,
            fname.endsWith('.glb') ? 'model/gltf-binary' : 'application/json'
          );
          await new Promise((r) => setTimeout(r, 150));
        }
      }

      onRecordAuthorizedIntegration({
        integration_id: `auth_${Date.now().toString(36)}`,
        authorized_at: new Date().toISOString(),
        staging_id: stagingId,
        project_id: candidateBundle.manifest.project_id,
        official_version: candidateBundle.manifest.official_version,
        target_root: 'res://maps/ & res://data/',
        manifest_fingerprint: candidateBundle.manifestFingerprint,
        database_fingerprint: candidateBundle.databaseFingerprint,
        delivery_mode: 'guided_download',
        files: files.map((f) => f.pathSegments.join('/')),
        confirmed_by_user: true,
        note: '用户已完成授权确认并下载正式地图与数据库文件，请放入 res://maps/ 与 res://data/',
      });
      setAuthModalOpen(false);
      setAuthCheckbox(false);
      onNotice('阶段 5 授权接入包已下载，已记录至接入日志');
    } finally {
      setStagingBusy(false);
    }
  };

  const runWithOptionalCheck = (label: string, action: () => Promise<void> | void) => {
    if (onRequestExportWithCheck) {
      onRequestExportWithCheck(label, action);
    } else {
      void action();
    }
  };

  const handleDownloadRuntimeJson = () => {
    runWithOptionalCheck(`下载 ${formatFloorTag(activeFloor.floor_level)} 运行时 JSON`, () => {
      downloadBlob(`${baseName}.runtime.json`, jsonText, 'application/json');
    });
  };

  const handleDownloadDatabaseRuntimeJson = () => {
    runWithOptionalCheck('下载统一数据库运行时 JSON', () => {
      downloadBlob(
        `${candidateBundle.slug}.database.runtime.json`,
        candidateBundle.databaseJsonText,
        'application/json'
      );
      onNotice(`已下载统一数据库运行时 JSON (${candidateBundle.slug}.database.runtime.json)`);
    });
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
    <div className="w-full h-full overflow-y-auto bg-wb-bg px-6 py-8">
      <div className="w-[80%] mx-auto space-y-6">
        {/* Validation Gate & Existing Map Export Actions */}
        <div
          className={`flex flex-col @[1160px]:flex-row @[1160px]:items-center justify-between gap-4 rounded-xl border p-4 ${
            validation.valid
              ? 'bg-wb-ok-soft border-wb-ok-border'
              : 'bg-wb-danger-soft border-wb-danger-border'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            {validation.valid ? (
              <CheckCircle2 className="w-5 h-5 text-wb-ok-text shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-5 h-5 text-wb-danger-text shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 text-xs min-w-0">
              <div className="font-semibold text-sm text-wb-ink-strong break-words">
                {formatFloorTag(activeFloor.floor_level)} · {activeFloor.floor_name} —{' '}
                {validation.valid
                  ? '单层导出前校验通过：连通性、门锁钥匙、楼梯目标与合法格子检查正常'
                  : `发现 ${validation.errorCount} 个阻断性校验错误（建议先在画板编辑器修复）`}
              </div>
              <div className="text-wb-ink-3 font-mono-tabular break-all leading-relaxed">
                schema_version {SCHEMA_VERSION}
                <span className="mx-2 text-wb-dim">·</span>
                <span>
                  可达格 {validation.stats.reachableWalkable}/{validation.stats.totalWalkable}
                </span>
                <span className="mx-2 text-wb-dim">·</span>
                <span>总楼层 {project.floors.length} 层</span>
                <span className="mx-2 text-wb-dim">·</span>
                <span>正式版本 v{workbenchProject.meta.version || '0.1.0'}</span>
                <span className="mx-2 text-wb-dim">·</span>
                <span>本层哈希 {fingerprint}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadRuntimeJson}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-xs font-medium text-wb-ink-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>下载本层 JSON</span>
            </button>
            <button
              type="button"
              onClick={onExportCurrentFloor}
              disabled={exporting}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-wb-accent hover:bg-wb-accent-hover disabled:opacity-60 text-xs font-semibold text-wb-accent-fg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? '打包 GLB 中...' : '导出本层 GLB + JSON'}</span>
            </button>
            {project.floors.length > 1 && (
              <button
                type="button"
                onClick={onExportAllFloors}
                disabled={exporting}
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-wb-accent-border bg-wb-accent-soft hover:bg-wb-accent-soft disabled:opacity-60 text-xs font-semibold text-wb-accent-text transition-colors cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-4 h-4" />
                <span>批量导出全部 {project.floors.length} 层</span>
              </button>
            )}
          </div>
        </div>

        {/* Batch 7: Staged Godot Candidate vs Authorized Integration Gate */}
        <section className="bg-wb-panel border border-wb-border rounded-xl p-5 space-y-5">
          <div className="flex flex-col @[1240px]:flex-row @[1240px]:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-wb-ink-strong font-semibold text-sm">
                <Database className="w-4 h-4 text-wb-info-text shrink-0" />
                <span className="break-words">阶段 4 → 阶段 5：统一游戏数据库与多楼层候选导出隔离流程</span>
              </div>
              <p className="text-xs text-wb-muted leading-relaxed break-words">
                规则强制约束：DSH 批准写入正式版本后<strong>不会自动修改 Godot 工程</strong>。须先输出至候选隔离目录{' '}
                <code className="text-wb-accent-text break-all">{candidateBundle.stagingRoot}</code>，通过转换检查并经人工确认授权后才可接入{' '}
                <code className="text-wb-ok-text">res://maps/</code> 与{' '}
                <code className="text-wb-ok-text">res://data/</code>。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleDownloadDatabaseRuntimeJson}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-xs text-wb-ink-2 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>仅下载数据库 JSON</span>
              </button>
              <button
                type="button"
                disabled={stagingBusy}
                onClick={() =>
                  runWithOptionalCheck('生成 Godot 候选导出成果包', () =>
                    handleGenerateCandidateBundle(false)
                  )
                }
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-wb-accent-border bg-wb-accent-soft hover:bg-wb-accent-soft disabled:opacity-50 text-xs font-semibold text-wb-accent-text cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{stagingBusy ? '生成中...' : '阶段 4：生成候选成果包'}</span>
              </button>
              <button
                type="button"
                disabled={stagingBusy}
                onClick={() =>
                  runWithOptionalCheck('写入本地 Godot _candidates 目录', () =>
                    handleGenerateCandidateBundle(true)
                  )
                }
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-wb-info-border bg-wb-info-soft hover:bg-wb-info-soft disabled:opacity-50 text-xs font-medium text-wb-info-text cursor-pointer whitespace-nowrap"
              >
                <FolderInput className="w-3.5 h-3.5" />
                <span>写入本地 _candidates 目录</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthCheckbox(false);
                  setAuthModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>阶段 5：授权接入正式工程</span>
              </button>
            </div>
          </div>

          {/* Conversion Audit Summary */}
          <div className="grid grid-cols-1 @[1024px]:grid-cols-12 gap-4">
            <div className="@[1024px]:col-span-5 min-w-0 bg-wb-well border border-wb-border-subtle rounded-lg p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-wb-ink-2">转换审计与数据库覆盖情况</span>
                {candidateBundle.allErrors.length === 0 ? (
                  <span className="text-wb-ok-text font-mono-tabular">0 转换错误</span>
                ) : (
                  <span className="text-wb-danger-text font-mono-tabular font-semibold">
                    {candidateBundle.allErrors.length} 转换错误（阻断接入）
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-mono-tabular text-[11px]">
                {DATABASE_COLLECTIONS.map((col) => (
                  <div
                    key={col.key}
                    className="flex items-center justify-between gap-1.5 px-2.5 py-1 rounded bg-wb-panel border border-wb-border-subtle min-w-0"
                  >
                    <span className="text-wb-ink-3 truncate">{col.label}</span>
                    <span className="text-wb-info-text shrink-0">
                      {candidateBundle.databaseExport.counts_by_collection[col.key] ?? 0}
                    </span>
                  </div>
                ))}
              </div>

              <div className="text-[11px] font-mono-tabular text-wb-muted space-y-1 pt-1 border-t border-wb-border-subtle break-all">
                <div>实体总数：{totalDbRecords} 条 · 稳定 ID 索引：{Object.keys(candidateBundle.databaseExport.id_index).length}</div>
                <div>待定空值/TBD 保留：{candidateBundle.databaseExport.tbd_fields.length} 处 · 未知集合：{Object.keys(candidateBundle.databaseExport.unknown_collections).length}</div>
                <div>候选清单哈希：{candidateBundle.manifestFingerprint} · 数据库哈希：{candidateBundle.databaseFingerprint}</div>
              </div>

              {(candidateBundle.allErrors.length > 0 || candidateBundle.allWarnings.length > 0) && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1 border-t border-wb-border-subtle break-words">
                  {candidateBundle.allErrors.map((err) => (
                    <div key={err.id} className="text-[11px] text-wb-danger-text break-words">
                      [错误 {err.path}] {err.message}
                    </div>
                  ))}
                  {candidateBundle.allWarnings.slice(0, 6).map((w) => (
                    <div key={w.id} className="text-[11px] text-wb-accent-text break-words">
                      [提示 {w.path}] {w.message}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="@[1024px]:col-span-7 min-w-0 bg-wb-well border border-wb-border-subtle rounded-lg p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setBundlePreviewTab('database')}
                    className={`px-2.5 py-1 rounded cursor-pointer ${
                      bundlePreviewTab === 'database'
                        ? 'bg-wb-info-solid text-white font-semibold'
                        : 'bg-wb-panel text-wb-ink-3 hover:text-wb-ink-strong'
                    }`}
                  >
                    database.runtime.json 预览
                  </button>
                  <button
                    type="button"
                    onClick={() => setBundlePreviewTab('manifest')}
                    className={`px-2.5 py-1 rounded cursor-pointer ${
                      bundlePreviewTab === 'manifest'
                        ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                        : 'bg-wb-panel text-wb-ink-3 hover:text-wb-ink-strong'
                    }`}
                  >
                    candidate.manifest.json 预览
                  </button>
                </div>
                <span className="text-[11px] font-mono-tabular text-wb-muted break-all">
                  {bundlePreviewTab === 'database'
                    ? `data/${candidateBundle.slug}.database.runtime.json`
                    : `${candidateBundle.stagingRoot}manifest.runtime.json`}
                </span>
              </div>

              <pre className="bg-wb-well border border-wb-border-subtle rounded p-3 text-[11px] font-mono-tabular text-wb-ink-3 overflow-auto max-h-64 leading-relaxed">
                {bundlePreviewTab === 'database'
                  ? candidateBundle.databaseJsonText.slice(0, 4500) +
                    (candidateBundle.databaseJsonText.length > 4500 ? '\n... (下载查看完整 JSON)' : '')
                  : candidateBundle.manifestJsonText}
              </pre>
            </div>
          </div>

          {/* Staging & Authorized Integration History */}
          {(stagedExports.length > 0 || authorizedIntegrations.length > 0) && (
            <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-4 pt-2 border-t border-wb-border-subtle text-xs">
              <div className="bg-wb-well border border-wb-border-subtle rounded-lg p-3 space-y-1.5 min-w-0">
                <div className="font-semibold text-wb-accent-text">
                  阶段 4 · 最近候选导出记录 ({stagedExports.length})
                </div>
                {stagedExports.slice(0, 3).map((rec) => (
                  <div key={rec.staging_id} className="text-[11px] text-wb-ink-3 font-mono-tabular break-all">
                    {new Date(rec.created_at).toLocaleString('zh-CN', { hour12: false })} · v
                    {rec.official_version} · {rec.manifest_fingerprint} ({rec.delivery_mode})
                  </div>
                ))}
              </div>
              <div className="bg-wb-well border border-wb-border-subtle rounded-lg p-3 space-y-1.5 min-w-0">
                <div className="font-semibold text-wb-ok-text">
                  阶段 5 · 用户授权接入记录 ({authorizedIntegrations.length})
                </div>
                {authorizedIntegrations.slice(0, 3).map((rec) => (
                  <div key={rec.integration_id} className="text-[11px] text-wb-ink-3 font-mono-tabular break-all">
                    {new Date(rec.authorized_at).toLocaleString('zh-CN', { hour12: false })} · v
                    {rec.official_version} → {rec.target_root} ({rec.manifest_fingerprint})
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* res://maps/ & res://data/ Placement Clarification */}
        <div className="bg-wb-panel border border-wb-info-border rounded-xl p-4 flex flex-col @[768px]:flex-row @[768px]:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <FolderInput className="w-5 h-5 text-wb-info-text shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs min-w-0">
              <div className="font-semibold text-wb-ink break-words">
                关于 Godot 项目目录 res://maps/ 与 res://data/ 的文件放置说明
              </div>
              <p className="text-wb-ink-3 leading-relaxed break-words">
                在阶段 5 中若浏览器环境支持目录选择器，可直接写入您选定的本地 Godot 工程目录；若在受限沙箱 iframe 中运行，则会安全回退为浏览器下载。请将地图文件放入{' '}
                <code className="text-wb-info-text">res://maps/</code>、将数据库文件放入{' '}
                <code className="text-wb-info-text">res://data/</code> 后挂载右侧脚本：
              </p>
              <div className="font-mono-tabular text-[11px] text-wb-accent-text pt-0.5 break-all">
                res://maps/{baseName}.glb
                <span className="mx-2 text-wb-dim">·</span>
                res://maps/{baseName}.runtime.json
                <span className="mx-2 text-wb-dim">·</span>
                res://data/{slug}.database.runtime.json
              </div>
            </div>
          </div>
        </div>

        {validation.issues.length > 0 && (
          <div className="bg-wb-panel border border-wb-border rounded-xl p-4 space-y-2">
            <div className="text-xs font-semibold text-wb-ink-2">
              本层校验详情 ({validation.issues.length} 项)
            </div>
            <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-2">
              {validation.issues.map((issue) => (
                <div
                  key={issue.id}
                  className="flex items-start gap-2 text-xs p-2.5 rounded-lg bg-wb-well border border-wb-border-subtle text-wb-ink-3 min-w-0"
                >
                  {issue.severity === 'error' ? (
                    <XCircle className="w-3.5 h-3.5 text-wb-danger-text shrink-0 mt-0.5" />
                  ) : issue.severity === 'warning' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-wb-accent-text shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-3.5 h-3.5 text-wb-info-text shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-wb-ink break-words">{issue.title}</div>
                    <div className="text-[11px] text-wb-muted mt-0.5 break-words">{issue.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Hierarchy + Godot 4 GDScripts */}
        <div className="grid grid-cols-1 @[1024px]:grid-cols-12 gap-6">
          <section className="@[1024px]:col-span-5 min-w-0 bg-wb-panel border border-wb-border rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-wb-ink">
              <Layers className="w-4 h-4 text-wb-accent-text shrink-0" />
              <h2 className="text-sm font-semibold">01. GLB 分层与占位颜色约定</h2>
            </div>

            <pre className="bg-wb-well border border-wb-border-subtle rounded-lg p-4 text-xs font-mono-tabular text-wb-ink-3 leading-relaxed overflow-x-auto">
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

            <div className="text-xs text-wb-muted space-y-1.5 leading-relaxed">
              <p>1. 先运行验证脚本确认实体 glb_node_name 为 0 缺失。</p>
              <p>2. 0 缺失确认后，可视化脚本自动在对应节点位置生成黄/蓝/红/绿方块标识。</p>
              <p>3. 使用 PostImport 脚本为 MT_Static 下的地板和墙体生成 Trimesh 静态碰撞。</p>
              <p>4. 使用数据库加载脚本载入 database.runtime.json，按 entity.ref_id 解析怪物/道具定义。</p>
            </div>
          </section>

          <section className="@[1024px]:col-span-7 min-w-0 bg-wb-panel border border-wb-border rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 bg-wb-well p-1 rounded-lg border border-wb-border-subtle">
                <button
                  type="button"
                  onClick={() => setScriptTab('verify_nodes')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                    scriptTab === 'verify_nodes'
                      ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                      : 'text-wb-ink-3 hover:text-wb-ink-strong'
                  }`}
                >
                  1. 节点验证脚本
                </button>
                <button
                  type="button"
                  onClick={() => setScriptTab('visualizer')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                    scriptTab === 'visualizer'
                      ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                      : 'text-wb-ink-3 hover:text-wb-ink-strong'
                  }`}
                >
                  2. 可视化占位脚本
                </button>
                <button
                  type="button"
                  onClick={() => setScriptTab('post_import')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                    scriptTab === 'post_import'
                      ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                      : 'text-wb-ink-3 hover:text-wb-ink-strong'
                  }`}
                >
                  3. 静态碰撞 PostImport
                </button>
                <button
                  type="button"
                  onClick={() => setScriptTab('database_loader')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                    scriptTab === 'database_loader'
                      ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                      : 'text-wb-ink-3 hover:text-wb-ink-strong'
                  }`}
                >
                  4. 数据库加载脚本
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyScript}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-xs text-wb-ink-2 cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-wb-ok-text" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? '已复制' : '复制 GDScript'}</span>
              </button>
            </div>

            <pre className="bg-wb-well border border-wb-border-subtle rounded-lg p-4 text-xs font-mono-tabular text-wb-ink-3 leading-relaxed overflow-auto max-h-[420px]">
              {activeScript}
            </pre>

            <div className="flex items-start gap-2 text-xs text-wb-muted min-w-0">
              <FileCode2 className="w-4 h-4 text-wb-dim shrink-0 mt-0.5" />
              <span className="break-all leading-relaxed">
                脚本已自动预填当前楼层路径 res://maps/{baseName}.glb/.runtime.json 与 res://data/{slug}.database.runtime.json。
              </span>
            </div>
          </section>
        </div>
      </div>

      {/* Stage 5 Explicit Authorization Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-wb-backdrop flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-xl border border-wb-border-strong bg-wb-panel p-5 space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-wb-ink-strong">
                <FolderCheck className="w-4 h-4 text-wb-ok-text" />
                <span>阶段 5：授权写入正式 Godot 工程确认</span>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="text-wb-muted hover:text-wb-ink-strong cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg bg-wb-well border border-wb-border p-3 space-y-1.5 font-mono-tabular text-wb-ink-3">
              <div>正式项目版本：v{candidateBundle.manifest.official_version}（map v{candidateBundle.manifest.map_version}）</div>
              <div>清单指纹：{candidateBundle.manifestFingerprint}</div>
              <div>数据库指纹：{candidateBundle.databaseFingerprint}</div>
              <div>将写入/导出目标：res://data/{candidateBundle.slug}.database.runtime.json + {candidateBundle.floors.length} 层 maps/*.glb &amp; .runtime.json</div>
            </div>

            {candidateBundle.allErrors.length > 0 ? (
              <div className="rounded-lg border border-wb-danger-border bg-wb-danger-soft p-3 text-wb-danger-text space-y-1">
                <div className="font-semibold">
                  检测到 {candidateBundle.allErrors.length} 项转换/校验错误，当前禁止授权接入正式工程：
                </div>
                {candidateBundle.allErrors.slice(0, 4).map((e) => (
                  <div key={e.id} className="text-[11px] text-wb-danger-text">
                    • [{e.path}] {e.message}
                  </div>
                ))}
              </div>
            ) : (
              <label className="flex items-start gap-2 rounded-lg border border-wb-ok-border bg-wb-ok-soft p-3 text-wb-ok-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={authCheckbox}
                  onChange={(e) => setAuthCheckbox(e.target.checked)}
                  className="accent-emerald-500 mt-0.5"
                />
                <span>
                  我已检查本次候选导出结果（0 转换错误，已核对指纹 {candidateBundle.manifestFingerprint}），明确授权更新正式 Godot 工程数据，并知悉受限浏览器环境中将按需降级为受控下载。
                </span>
              </label>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-wb-border-strong text-wb-ink-3 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={!authCheckbox || candidateBundle.allErrors.length > 0 || stagingBusy}
                onClick={() => void handleConfirmAuthorizedIntegration(false)}
                className="px-3.5 py-2 rounded-lg border border-wb-ok-border bg-wb-ok-soft hover:bg-wb-ok-soft disabled:opacity-45 text-wb-ok-text font-medium cursor-pointer"
              >
                授权并下载正式包
              </button>
              <button
                type="button"
                disabled={!authCheckbox || candidateBundle.allErrors.length > 0 || stagingBusy}
                onClick={() => void handleConfirmAuthorizedIntegration(true)}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-semibold cursor-pointer"
              >
                {stagingBusy ? '正在写入...' : '选择 Godot 根目录直写 (res://)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
