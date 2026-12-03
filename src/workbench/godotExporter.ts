import { computeDeterministicHash, sanitizeIdentifier } from '../schema/magicTowerSchema';
import { buildRuntimeExport, formatFloorTag } from '../schema/defaultProject';
import { validateMagicTowerProject } from '../schema/validationEngine';
import { DATABASE_COLLECTIONS } from './idRegistry';
import { toLegacyMapProjectView } from './projectSerializer';
import { validateWorkbenchProject } from './projectValidator';
import { WORKBENCH_SCHEMA_VERSION } from './schemaVersion';
import {
  CthulhuAbyssProject,
  WorkbenchDatabaseCollectionKey,
  WorkbenchRecordBase,
} from './types';
import { ENTITY_KNOWN_KEYS, isPlainObject } from './unknownFields';

export interface GodotConversionIssue {
  id: string;
  severity: 'error' | 'warning';
  path: string;
  message: string;
}

export interface GodotTbdFieldEntry {
  path: string;
  field: string;
  reason: 'null' | 'empty_string' | 'tbd_marker';
}

export interface GodotDatabaseRuntimeExport {
  runtime_export_kind: 'cthulhu_abyss_godot_database';
  schema_version: string;
  project_id: string;
  project_name: string;
  game_title: string;
  official_version: string;
  map_version: string;
  counts_by_collection: Record<WorkbenchDatabaseCollectionKey, number>;
  id_index: Record<
    string,
    {
      collection: WorkbenchDatabaseCollectionKey;
      name: string;
    }
  >;
  collections: Record<WorkbenchDatabaseCollectionKey, Array<Record<string, unknown>>>;
  unknown_collections: Record<string, unknown>;
  tbd_fields: GodotTbdFieldEntry[];
  conversion_errors: GodotConversionIssue[];
  conversion_warnings: GodotConversionIssue[];
}

export interface GodotCandidateFloorArtifact {
  floor_id: string;
  floor_level: number;
  floor_tag: string;
  floor_name: string;
  base_name: string;
  glb_rel_path: string;
  runtime_json_rel_path: string;
  runtime_fingerprint: string;
  runtime_json_text: string;
  entity_count: number;
  validation_valid: boolean;
  validation_errors: string[];
}

export interface GodotCandidateManifest {
  manifest_kind: 'cthulhu_abyss_godot_candidate_bundle';
  schema_version: string;
  project_id: string;
  project_name: string;
  game_title: string;
  official_version: string;
  map_version: string;
  staging_root: string;
  target_project_root: 'res://';
  authorized_for_project_integration: false;
  database_file: string;
  database_fingerprint: string;
  floors: Array<{
    floor_id: string;
    floor_level: number;
    floor_tag: string;
    floor_name: string;
    glb_path: string;
    runtime_json_path: string;
    runtime_fingerprint: string;
    entity_count: number;
    validation_valid: boolean;
  }>;
  conversion_errors: GodotConversionIssue[];
  conversion_warnings: GodotConversionIssue[];
}

export interface GodotCandidateBundle {
  slug: string;
  stagingRoot: string;
  manifest: GodotCandidateManifest;
  manifestJsonText: string;
  manifestFingerprint: string;
  databaseExport: GodotDatabaseRuntimeExport;
  databaseJsonText: string;
  databaseFingerprint: string;
  floors: GodotCandidateFloorArtifact[];
  allErrors: GodotConversionIssue[];
  allWarnings: GodotConversionIssue[];
}

export interface GodotStagedExportRecord {
  staging_id: string;
  created_at: string;
  project_id: string;
  official_version: string;
  staging_root: string;
  manifest_fingerprint: string;
  database_fingerprint: string;
  floor_count: number;
  conversion_error_count: number;
  delivery_mode: 'fs_directory' | 'browser_download';
  files: string[];
  note: string;
}

export interface GodotAuthorizedIntegrationRecord {
  integration_id: string;
  authorized_at: string;
  staging_id: string;
  project_id: string;
  official_version: string;
  target_root: string;
  manifest_fingerprint: string;
  database_fingerprint: string;
  delivery_mode: 'fs_directory' | 'guided_download';
  files: string[];
  confirmed_by_user: true;
  note: string;
}

function deepSanitizeForGodotJson(
  value: unknown,
  path: string,
  errors: GodotConversionIssue[]
): unknown {
  if (value === null) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      errors.push({
        id: `non_finite_${errors.length + 1}`,
        severity: 'error',
        path,
        message: `数值为非有限数 (${String(value)})，无法序列化为合法 Godot JSON。`,
      });
      return null;
    }
    return value;
  }
  if (typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') {
    errors.push({
      id: `unsupported_type_${errors.length + 1}`,
      severity: 'error',
      path,
      message: `包含不受 JSON/Godot 支持的类型 (${typeof value})。`,
    });
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((item, idx) => deepSanitizeForGodotJson(item, `${path}[${idx}]`, errors));
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      out[k] = deepSanitizeForGodotJson(v, `${path}.${k}`, errors);
    }
    return out;
  }
  return null;
}

function collectTbdFields(
  obj: unknown,
  path: string,
  out: GodotTbdFieldEntry[]
): void {
  if (obj === null) {
    out.push({ path, field: path.split('.').pop() || path, reason: 'null' });
    return;
  }
  if (typeof obj === 'string') {
    const trimmed = obj.trim();
    if (trimmed === '待定' || trimmed.toUpperCase() === 'TBD') {
      out.push({ path, field: path.split('.').pop() || path, reason: 'tbd_marker' });
    }
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((v, idx) => collectTbdFields(v, `${path}[${idx}]`, out));
    return;
  }
  if (isPlainObject(obj)) {
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined) continue;
      collectTbdFields(v, `${path}.${k}`, out);
    }
  }
}

/**
 * 将工作台统一游戏数据库转换为 Godot 4 可直接解析的确定性运行时 JSON。
 * - 保持按稳定 ID 升序排列，绝不乱序或改写 ID
 * - 完整保留待定空值 (null) 与未知扩展字段 (extensions)
 * - 显式暴露校验/转换错误，绝不静默丢弃无法转换的数据
 */
export function buildGodotDatabaseRuntimeExport(project: CthulhuAbyssProject): {
  runtimeExport: GodotDatabaseRuntimeExport;
  jsonText: string;
  fingerprint: string;
} {
  const conversionErrors: GodotConversionIssue[] = [];
  const conversionWarnings: GodotConversionIssue[] = [];
  const tbdFields: GodotTbdFieldEntry[] = [];

  const wbValidation = validateWorkbenchProject(project, { includeMapTopology: false });
  for (const iss of wbValidation.issues) {
    if (iss.severity === 'error') {
      conversionErrors.push({
        id: `wb_err_${iss.id}`,
        severity: 'error',
        path: iss.path,
        message: `${iss.title}: ${iss.detail}`,
      });
    } else if (iss.severity === 'warning') {
      conversionWarnings.push({
        id: `wb_warn_${iss.id}`,
        severity: 'warning',
        path: iss.path,
        message: `${iss.title}: ${iss.detail}`,
      });
    }
  }

  const collections = {} as Record<WorkbenchDatabaseCollectionKey, Array<Record<string, unknown>>>;
  const countsByCollection = {} as Record<WorkbenchDatabaseCollectionKey, number>;
  const idIndexEntries: Array<[string, { collection: WorkbenchDatabaseCollectionKey; name: string }]> = [];

  for (const desc of DATABASE_COLLECTIONS) {
    const rawList = project.databases?.[desc.key];
    if (rawList !== undefined && !Array.isArray(rawList)) {
      conversionErrors.push({
        id: `col_not_array_${desc.key}`,
        severity: 'error',
        path: `databases.${desc.key}`,
        message: `数据库集合 "${desc.key}" 不是数组，无法转换为 Godot 运行时列表。`,
      });
      collections[desc.key] = [];
      countsByCollection[desc.key] = 0;
      continue;
    }

    const list = Array.isArray(rawList) ? (rawList as WorkbenchRecordBase[]) : [];
    const knownKeys = ENTITY_KNOWN_KEYS[desc.key];
    const normalized: Array<Record<string, unknown>> = [];

    const sorted = [...list].sort((a, b) =>
      String(a?.id ?? '').localeCompare(String(b?.id ?? ''))
    );

    sorted.forEach((rec, idx) => {
      if (!isPlainObject(rec)) {
        conversionErrors.push({
          id: `rec_not_obj_${desc.key}_${idx}`,
          severity: 'error',
          path: `databases.${desc.key}[${idx}]`,
          message: '记录不是合法 JSON 对象，已拦截转换。',
        });
        return;
      }
      const id = typeof rec.id === 'string' ? rec.id.trim() : '';
      if (!id) {
        conversionErrors.push({
          id: `rec_missing_id_${desc.key}_${idx}`,
          severity: 'error',
          path: `databases.${desc.key}[${idx}]`,
          message: '记录缺少稳定 ID，无法注册到 Godot id_index。',
        });
        return;
      }

      const name = typeof rec.name === 'string' ? rec.name : id;
      idIndexEntries.push([id, { collection: desc.key, name }]);

      const outRec: Record<string, unknown> = {};
      const extensions: Record<string, unknown> = {};

      for (const [k, v] of Object.entries(rec)) {
        if (v === undefined) continue;
        const cleanVal = deepSanitizeForGodotJson(v, `databases.${desc.key}.${id}.${k}`, conversionErrors);
        if (knownKeys.has(k)) {
          outRec[k] = cleanVal;
        } else {
          extensions[k] = cleanVal;
        }
      }

      if (Object.keys(extensions).length > 0) {
        outRec.extensions = extensions;
      }

      if (rec.draft_status === 'draft') {
        conversionWarnings.push({
          id: `draft_rec_${desc.key}_${id}`,
          severity: 'warning',
          path: `databases.${desc.key}.${id}`,
          message: `记录「${name} (${id})」仍处于草稿状态 (draft)，已保留导出至 Godot，正式接入前请确认数值。`,
        });
      }
      if (desc.key === 'encounters') {
        const enc = rec as Record<string, unknown>;
        if (!Array.isArray(enc.enemy_slots) || enc.enemy_slots.length === 0) {
          conversionWarnings.push({
            id: `enc_no_enemies_${id}`,
            severity: 'warning',
            path: `databases.encounters.${id}.enemy_slots`,
            message: `战斗遭遇「${name} (${id})」尚未配置敌方编队 (enemy_slots)，Godot 侧无法直接开战。`,
          });
        }
      }

      collectTbdFields(outRec, `${desc.key}.${id}`, tbdFields);
      normalized.push(outRec);
    });

    collections[desc.key] = normalized;
    countsByCollection[desc.key] = normalized.length;
  }

  // Preserve unknown database collections under unknown_collections without dropping
  const knownColSet = new Set<string>(DATABASE_COLLECTIONS.map((c) => c.key));
  const unknownCollections: Record<string, unknown> = {};
  if (isPlainObject(project.databases)) {
    for (const key of Object.keys(project.databases).sort()) {
      if (!knownColSet.has(key)) {
        unknownCollections[key] = deepSanitizeForGodotJson(
          project.databases[key],
          `databases.${key}`,
          conversionErrors
        );
        conversionWarnings.push({
          id: `unknown_col_${key}`,
          severity: 'warning',
          path: `databases.${key}`,
          message: `检测到未知扩展集合 "${key}"，已原样保留至 unknown_collections，Godot 侧需自定义解析器。`,
        });
      }
    }
  }

  idIndexEntries.sort((a, b) => a[0].localeCompare(b[0]));
  const idIndex: Record<string, { collection: WorkbenchDatabaseCollectionKey; name: string }> = {};
  for (const [id, info] of idIndexEntries) {
    idIndex[id] = info;
  }

  const runtimeExport: GodotDatabaseRuntimeExport = {
    runtime_export_kind: 'cthulhu_abyss_godot_database',
    schema_version: project.schema_version || WORKBENCH_SCHEMA_VERSION,
    project_id: project.meta.project_id,
    project_name: project.meta.name,
    game_title: project.meta.game_title,
    official_version: project.meta.version || '0.1.0',
    map_version: project.map.map_version,
    counts_by_collection: countsByCollection,
    id_index: idIndex,
    collections,
    unknown_collections: unknownCollections,
    tbd_fields: tbdFields,
    conversion_errors: conversionErrors,
    conversion_warnings: conversionWarnings,
  };

  const jsonText = JSON.stringify(runtimeExport, null, 2);
  const fingerprint = computeDeterministicHash(jsonText);
  return { runtimeExport, jsonText, fingerprint };
}

/**
 * 构建 Godot 候选导出成果包（阶段 4）。
 * 默认路径落在 res://_candidates/<project_id>/，显式标记 authorized_for_project_integration = false，
 * 与正式工程目录 res://maps/、res://data/ 严格隔离。
 */
export function buildGodotCandidateBundle(project: CthulhuAbyssProject): GodotCandidateBundle {
  const slug = sanitizeIdentifier(project.meta.project_id || 'cthulhu_abyss');
  const stagingRoot = `res://_candidates/${slug}/`;
  const legacyView = toLegacyMapProjectView(project);

  const dbRes = buildGodotDatabaseRuntimeExport(project);
  const allErrors: GodotConversionIssue[] = [...dbRes.runtimeExport.conversion_errors];
  const allWarnings: GodotConversionIssue[] = [...dbRes.runtimeExport.conversion_warnings];

  const sortedFloors = [...project.map.floors].sort((a, b) => a.floor_level - b.floor_level);
  const floorArtifacts: GodotCandidateFloorArtifact[] = sortedFloors.map((fl) => {
    const baseName = `${slug}_${fl.floor_id}_${fl.grid.rows}x${fl.grid.cols}_v${project.map.map_version}`;
    const mapVal = validateMagicTowerProject(legacyView, fl.floor_id, project.databases);
    const { runtime, jsonText, fingerprint } = buildRuntimeExport(
      legacyView,
      fl.floor_id,
      project.databases
    );

    const floorErrMsgs = mapVal.issues
      .filter((i) => i.severity === 'error')
      .map((i) => `${i.title}: ${i.detail}`);

    mapVal.issues.forEach((iss, idx) => {
      if (iss.severity === 'error') {
        allErrors.push({
          id: `floor_${fl.floor_id}_err_${idx}`,
          severity: 'error',
          path: `map.floors.${fl.floor_id}`,
          message: `[${formatFloorTag(fl.floor_level)}] ${iss.title}: ${iss.detail}`,
        });
      } else if (iss.severity === 'warning') {
        allWarnings.push({
          id: `floor_${fl.floor_id}_warn_${idx}`,
          severity: 'warning',
          path: `map.floors.${fl.floor_id}`,
          message: `[${formatFloorTag(fl.floor_level)}] ${iss.title}: ${iss.detail}`,
        });
      }
    });

    return {
      floor_id: fl.floor_id,
      floor_level: fl.floor_level,
      floor_tag: formatFloorTag(fl.floor_level),
      floor_name: fl.floor_name,
      base_name: baseName,
      glb_rel_path: `maps/${baseName}.glb`,
      runtime_json_rel_path: `maps/${baseName}.runtime.json`,
      runtime_fingerprint: fingerprint,
      runtime_json_text: jsonText,
      entity_count: runtime.entities.length,
      validation_valid: mapVal.valid,
      validation_errors: floorErrMsgs,
    };
  });

  const manifest: GodotCandidateManifest = {
    manifest_kind: 'cthulhu_abyss_godot_candidate_bundle',
    schema_version: project.schema_version || WORKBENCH_SCHEMA_VERSION,
    project_id: project.meta.project_id,
    project_name: project.meta.name,
    game_title: project.meta.game_title,
    official_version: project.meta.version || '0.1.0',
    map_version: project.map.map_version,
    staging_root: stagingRoot,
    target_project_root: 'res://',
    authorized_for_project_integration: false,
    database_file: `data/${slug}.database.runtime.json`,
    database_fingerprint: dbRes.fingerprint,
    floors: floorArtifacts.map((f) => ({
      floor_id: f.floor_id,
      floor_level: f.floor_level,
      floor_tag: f.floor_tag,
      floor_name: f.floor_name,
      glb_path: f.glb_rel_path,
      runtime_json_path: f.runtime_json_rel_path,
      runtime_fingerprint: f.runtime_fingerprint,
      entity_count: f.entity_count,
      validation_valid: f.validation_valid,
    })),
    conversion_errors: allErrors,
    conversion_warnings: allWarnings,
  };

  const manifestJsonText = JSON.stringify(manifest, null, 2);
  const manifestFingerprint = computeDeterministicHash(manifestJsonText);

  return {
    slug,
    stagingRoot,
    manifest,
    manifestJsonText,
    manifestFingerprint,
    databaseExport: dbRes.runtimeExport,
    databaseJsonText: dbRes.jsonText,
    databaseFingerprint: dbRes.fingerprint,
    floors: floorArtifacts,
    allErrors,
    allWarnings,
  };
}

export interface GodotWritableFile {
  /** 相对于所选目录根目录的层级路径，例如 ['maps', 'foo.runtime.json'] */
  pathSegments: string[];
  content: string | ArrayBuffer;
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
}

export type DirectoryWriteOutcome =
  | { ok: true; writtenFiles: string[]; rootName: string }
  | { ok: false; cancelled?: boolean; unsupported?: boolean; error: string };

/**
 * 尝试通过浏览器 File System Access API (`showDirectoryPicker`) 将文件组写入用户选定的 Godot 目录。
 * 若在受限 iframe 中不支持或被拦截，明确返回 unsupported: true，绝不伪造成功写入。
 */
export async function writeGodotFilesToPickedDirectory(
  files: GodotWritableFile[]
): Promise<DirectoryWriteOutcome> {
  const pickerWin = typeof window !== 'undefined' ? (window as DirectoryPickerWindow) : undefined;
  if (!pickerWin || typeof pickerWin.showDirectoryPicker !== 'function') {
    return {
      ok: false,
      unsupported: true,
      error: '当前浏览器或沙箱 iframe 不支持 showDirectoryPicker 目录直写接口。',
    };
  }

  let rootHandle: FileSystemDirectoryHandle;
  try {
    rootHandle = await pickerWin.showDirectoryPicker({ mode: 'readwrite' });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, cancelled: true, error: '用户取消了 Godot 目录选择' };
    }
    return {
      ok: false,
      unsupported: true,
      error: err instanceof Error ? err.message : '无法打开本地目录选择器',
    };
  }

  try {
    const writtenFiles: string[] = [];
    for (const file of files) {
      if (file.pathSegments.length === 0) continue;
      let dir = rootHandle;
      for (let i = 0; i < file.pathSegments.length - 1; i++) {
        dir = await dir.getDirectoryHandle(file.pathSegments[i], { create: true });
      }
      const leafName = file.pathSegments[file.pathSegments.length - 1];
      const fileHandle = await dir.getFileHandle(leafName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(file.content);
      await writable.close();
      writtenFiles.push(file.pathSegments.join('/'));
    }
    return {
      ok: true,
      writtenFiles,
      rootName: rootHandle.name || 'selected_directory',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '写入 Godot 目录文件失败',
    };
  }
}
