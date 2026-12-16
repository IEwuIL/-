import { sanitizeIdentifier } from '../schema/magicTowerSchema';
import {
  CA_CONTRACT_SCHEMA_VERSION,
  CaContractValidationResult,
  exportWorkbenchToCaContract,
} from './caContractCodec';
import type { ApprovalAuditRecord, DshCandidateBatch } from './dshCollaboration';
import {
  buildGodotDatabaseRuntimeExport,
  type GodotAuthorizedIntegrationRecord,
  type GodotStagedExportRecord,
} from './godotExporter';
import { exportWorkbenchProject, importWorkbenchProject } from './projectSerializer';
import { CthulhuAbyssProject, WorkbenchValidationIssue } from './types';

const IDB_NAME = 'cthulhu_abyss_workbench_db';
const IDB_VERSION = 2;
const STORE_PROJECTS = 'projects';
const STORE_DRAFTS = 'drafts';
const STORE_KV = 'kv';
const STORE_DSH_STATE = 'dsh_state';
const ACTIVE_POINTER_KEY = 'active_project_storage_id';

const LS_FALLBACK_PROJECTS_PREFIX = 'cthulhu_abyss_proj_v2_';
const LS_FALLBACK_DRAFTS_PREFIX = 'cthulhu_abyss_draft_v2_';
const LS_FALLBACK_DSH_PREFIX = 'cthulhu_abyss_dsh_v1_';
const LS_FALLBACK_INDEX_KEY = 'cthulhu_abyss_recent_index_v2';
const LS_ACTIVE_POINTER_KEY = 'cthulhu_abyss_active_storage_id_v2';

export interface ProjectCollaborationState {
  storageId: string;
  batches: DshCandidateBatch[];
  auditLogs: ApprovalAuditRecord[];
  stagedExports: GodotStagedExportRecord[];
  authorizedIntegrations: GodotAuthorizedIntegrationRecord[];
  updatedAt: string;
}

export type ProjectSourceKind = 'local' | 'file';

export interface SavedProjectRecord {
  storageId: string;
  project: CthulhuAbyssProject;
  committedFingerprint: string;
  savedAt: string;
  lastOpenedAt: string;
  sourceKind: ProjectSourceKind;
  fileName?: string;
}

export interface RecentProjectSummary {
  storageId: string;
  projectId: string;
  name: string;
  gameTitle: string;
  schemaVersion: string;
  mapVersion: string;
  projectVersion: string;
  floorCount: number;
  entityCount: number;
  sourceKind: ProjectSourceKind;
  fileName?: string;
  lastSavedAt: string;
  lastOpenedAt: string;
}

export interface RecoveryDraftRecord {
  storageId: string;
  project: CthulhuAbyssProject;
  draftFingerprint: string;
  committedFingerprint: string;
  updatedAt: string;
  label: string;
}

export type StorageResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; validationIssues?: WorkbenchValidationIssue[] };

export function createNewStorageId(projectIdHint = 'project'): string {
  const slug = sanitizeIdentifier(projectIdHint).toLowerCase().slice(0, 24);
  const rand = Math.random().toString(36).slice(2, 7);
  return `proj_${slug}_${Date.now().toString(36)}_${rand}`;
}

export function computeWorkbenchFingerprint(project: CthulhuAbyssProject): string {
  return exportWorkbenchProject(project).fingerprint;
}

function countProjectEntities(project: CthulhuAbyssProject): number {
  let total = 0;
  for (const val of Object.values(project.databases ?? {})) {
    if (Array.isArray(val)) total += val.length;
  }
  return total;
}

export function toRecentProjectSummary(record: SavedProjectRecord): RecentProjectSummary {
  return {
    storageId: record.storageId,
    projectId: record.project.meta.project_id,
    name: record.project.meta.name || record.project.meta.project_id,
    gameTitle: record.project.meta.game_title || '克苏鲁深渊',
    schemaVersion: record.project.schema_version,
    mapVersion: record.project.map.map_version,
    projectVersion: record.project.meta.version,
    floorCount: record.project.map.floors.length,
    entityCount: countProjectEntities(record.project),
    sourceKind: record.sourceKind,
    fileName: record.fileName,
    lastSavedAt: record.savedAt,
    lastOpenedAt: record.lastOpenedAt,
  };
}

function openWorkbenchDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'storageId' });
      }
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: 'storageId' });
      }
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_DSH_STATE)) {
        db.createObjectStore(STORE_DSH_STATE, { keyPath: 'storageId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('打开本地数据库 IndexedDB 失败'));
  });
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB 读写操作失败'));
  });
}

function formatStorageError(err: unknown, context: string): string {
  if (err instanceof DOMException) {
    if (err.name === 'QuotaExceededError') {
      return `${context}：浏览器本地存储空间已满 (QuotaExceededError)，请清理旧项目或导出为 .abyss.json 文件。`;
    }
    return `${context}：${err.name} - ${err.message}`;
  }
  if (err instanceof Error) {
    return `${context}：${err.message}`;
  }
  return `${context}：未知存储错误`;
}

// --- Active storage pointer ---

export async function getActiveStorageId(): Promise<string | null> {
  try {
    const db = await openWorkbenchDb();
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const row = (await idbReq(tx.objectStore(STORE_KV).get(ACTIVE_POINTER_KEY))) as
        | { key: string; value: string }
        | undefined;
      if (row?.value) return row.value;
    } finally {
      db.close();
    }
  } catch {
    // Fallback to localStorage below
  }
  try {
    return localStorage.getItem(LS_ACTIVE_POINTER_KEY);
  } catch {
    return null;
  }
}

export async function setActiveStorageId(storageId: string): Promise<StorageResult<void>> {
  try {
    try {
      localStorage.setItem(LS_ACTIVE_POINTER_KEY, storageId);
    } catch {
      // Ignore secondary mirror write failure if IDB succeeds
    }
    const db = await openWorkbenchDb();
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      await idbReq(tx.objectStore(STORE_KV).put({ key: ACTIVE_POINTER_KEY, value: storageId }));
    } finally {
      db.close();
    }
    return { ok: true, data: undefined };
  } catch (err) {
    // If IDB failed, check if localStorage succeeded as fallback
    try {
      localStorage.setItem(LS_ACTIVE_POINTER_KEY, storageId);
      return { ok: true, data: undefined };
    } catch {
      return { ok: false, error: formatStorageError(err, '记录当前活跃项目指针失败') };
    }
  }
}

// --- Saved project CRUD ---

function readFallbackProjectIndex(): string[] {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_INDEX_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeFallbackProjectIndex(ids: string[]): void {
  localStorage.setItem(LS_FALLBACK_INDEX_KEY, JSON.stringify(Array.from(new Set(ids))));
}

export async function saveProjectRecord(params: {
  storageId: string;
  project: CthulhuAbyssProject;
  sourceKind?: ProjectSourceKind;
  fileName?: string;
}): Promise<StorageResult<SavedProjectRecord>> {
  const { storageId, project, sourceKind = 'local', fileName } = params;
  const nowIso = new Date().toISOString();

  // 使用统一序列化出口保证序列化确定性与结构合法性
  let exported;
  try {
    exported = exportWorkbenchProject(project);
    // 验证序列化文本本身可完整反序列化（防止循环引用或非JSON安全异常）
    JSON.parse(exported.jsonText);
  } catch (err) {
    return { ok: false, error: formatStorageError(err, '序列化项目数据失败') };
  }

  const record: SavedProjectRecord = {
    storageId,
    project: JSON.parse(exported.jsonText) as CthulhuAbyssProject,
    committedFingerprint: exported.fingerprint,
    savedAt: nowIso,
    lastOpenedAt: nowIso,
    sourceKind,
    ...(fileName ? { fileName } : {}),
  };

  try {
    const db = await openWorkbenchDb();
    try {
      const tx = db.transaction([STORE_PROJECTS, STORE_DRAFTS, STORE_KV], 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(record);
      // 正式保存成功后清理对应未保存恢复草稿
      tx.objectStore(STORE_DRAFTS).delete(storageId);
      tx.objectStore(STORE_KV).put({ key: ACTIVE_POINTER_KEY, value: storageId });
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('事务提交失败'));
        tx.onabort = () => reject(tx.error ?? new Error('事务被中止'));
      });
    } finally {
      db.close();
    }

    try {
      localStorage.setItem(LS_ACTIVE_POINTER_KEY, storageId);
    } catch {
      // Non-fatal mirror
    }
    return { ok: true, data: record };
  } catch (idbErr) {
    // 若当前运行环境完全不支持 IndexedDB，尝试 localStorage 降级存储；若仍失败则严格报错
    if (typeof indexedDB === 'undefined') {
      try {
        localStorage.setItem(`${LS_FALLBACK_PROJECTS_PREFIX}${storageId}`, JSON.stringify(record));
        localStorage.removeItem(`${LS_FALLBACK_DRAFTS_PREFIX}${storageId}`);
        writeFallbackProjectIndex([...readFallbackProjectIndex(), storageId]);
        localStorage.setItem(LS_ACTIVE_POINTER_KEY, storageId);
        return { ok: true, data: record };
      } catch (lsErr) {
        return { ok: false, error: formatStorageError(lsErr, '保存项目到本地存储失败') };
      }
    }
    return { ok: false, error: formatStorageError(idbErr, '保存项目到本地数据库失败') };
  }
}

export async function loadSavedProjectRecord(
  storageId: string
): Promise<StorageResult<SavedProjectRecord | null>> {
  let rawRecord: SavedProjectRecord | null = null;

  try {
    const db = await openWorkbenchDb();
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const res = (await idbReq(tx.objectStore(STORE_PROJECTS).get(storageId))) as
        | SavedProjectRecord
        | undefined;
      rawRecord = res ?? null;
    } finally {
      db.close();
    }
  } catch (err) {
    if (typeof indexedDB === 'undefined') {
      try {
        const raw = localStorage.getItem(`${LS_FALLBACK_PROJECTS_PREFIX}${storageId}`);
        rawRecord = raw ? (JSON.parse(raw) as SavedProjectRecord) : null;
      } catch (lsErr) {
        return { ok: false, error: formatStorageError(lsErr, '读取本地项目失败') };
      }
    } else {
      return { ok: false, error: formatStorageError(err, '从 IndexedDB 读取项目失败') };
    }
  }

  if (!rawRecord) {
    return { ok: true, data: null };
  }

  // 严格通过统一导入器校验已存储数据，绝不掩盖结构损坏
  const imported = importWorkbenchProject(JSON.stringify(rawRecord.project));
  if (!imported.ok || !imported.project) {
    return {
      ok: false,
      error: `已保存的项目「${storageId}」数据校验未通过`,
      validationIssues: imported.issues,
    };
  }

  const nowIso = new Date().toISOString();
  const touched: SavedProjectRecord = {
    ...rawRecord,
    project: imported.project,
    lastOpenedAt: nowIso,
  };

  // 静默更新 lastOpenedAt 失败不影响读取结果，但仍尽量更新
  try {
    const db = await openWorkbenchDb();
    try {
      const tx = db.transaction([STORE_PROJECTS, STORE_KV], 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(touched);
      tx.objectStore(STORE_KV).put({ key: ACTIVE_POINTER_KEY, value: storageId });
    } finally {
      db.close();
    }
  } catch {
    // Non-critical touch
  }

  return { ok: true, data: touched };
}

export async function listRecentProjects(): Promise<StorageResult<RecentProjectSummary[]>> {
  try {
    const db = await openWorkbenchDb();
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const records = (await idbReq(tx.objectStore(STORE_PROJECTS).getAll())) as SavedProjectRecord[];
      const summaries = records
        .filter((r) => r && r.project && r.project.meta && r.project.map)
        .map(toRecentProjectSummary)
        .sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt));
      return { ok: true, data: summaries };
    } finally {
      db.close();
    }
  } catch (err) {
    if (typeof indexedDB === 'undefined') {
      try {
        const ids = readFallbackProjectIndex();
        const list: RecentProjectSummary[] = [];
        for (const id of ids) {
          const raw = localStorage.getItem(`${LS_FALLBACK_PROJECTS_PREFIX}${id}`);
          if (!raw) continue;
          const rec = JSON.parse(raw) as SavedProjectRecord;
          if (rec?.project?.meta && rec?.project?.map) {
            list.push(toRecentProjectSummary(rec));
          }
        }
        list.sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt));
        return { ok: true, data: list };
      } catch (lsErr) {
        return { ok: false, error: formatStorageError(lsErr, '读取最近项目列表失败') };
      }
    }
    return { ok: false, error: formatStorageError(err, '读取最近项目列表失败') };
  }
}

export async function deleteSavedProjectRecord(storageId: string): Promise<StorageResult<void>> {
  try {
    const db = await openWorkbenchDb();
    try {
      const tx = db.transaction([STORE_PROJECTS, STORE_DRAFTS, STORE_DSH_STATE], 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(storageId);
      tx.objectStore(STORE_DRAFTS).delete(storageId);
      tx.objectStore(STORE_DSH_STATE).delete(storageId);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('删除事务失败'));
      });
    } finally {
      db.close();
    }
    return { ok: true, data: undefined };
  } catch (err) {
    if (typeof indexedDB === 'undefined') {
      try {
        localStorage.removeItem(`${LS_FALLBACK_PROJECTS_PREFIX}${storageId}`);
        localStorage.removeItem(`${LS_FALLBACK_DRAFTS_PREFIX}${storageId}`);
        localStorage.removeItem(`${LS_FALLBACK_DSH_PREFIX}${storageId}`);
        writeFallbackProjectIndex(readFallbackProjectIndex().filter((id) => id !== storageId));
        return { ok: true, data: undefined };
      } catch (lsErr) {
        return { ok: false, error: formatStorageError(lsErr, '删除本地项目失败') };
      }
    }
    return { ok: false, error: formatStorageError(err, '删除本地项目失败') };
  }
}

// --- Auto-save & Recovery Draft Persistence ---

export async function saveRecoveryDraft(params: {
  storageId: string;
  project: CthulhuAbyssProject;
  committedFingerprint: string;
  label: string;
}): Promise<StorageResult<RecoveryDraftRecord>> {
  const { storageId, project, committedFingerprint, label } = params;
  const nowIso = new Date().toISOString();

  let exported;
  try {
    exported = exportWorkbenchProject(project);
    JSON.parse(exported.jsonText);
  } catch (err) {
    return { ok: false, error: formatStorageError(err, '自动保存序列化失败') };
  }

  const draft: RecoveryDraftRecord = {
    storageId,
    project: JSON.parse(exported.jsonText) as CthulhuAbyssProject,
    draftFingerprint: exported.fingerprint,
    committedFingerprint,
    updatedAt: nowIso,
    label,
  };

  try {
    const db = await openWorkbenchDb();
    try {
      const tx = db.transaction([STORE_DRAFTS, STORE_KV], 'readwrite');
      tx.objectStore(STORE_DRAFTS).put(draft);
      tx.objectStore(STORE_KV).put({ key: ACTIVE_POINTER_KEY, value: storageId });
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('草稿写入事务失败'));
        tx.onabort = () => reject(tx.error ?? new Error('草稿写入事务被中止'));
      });
    } finally {
      db.close();
    }
    return { ok: true, data: draft };
  } catch (err) {
    if (typeof indexedDB === 'undefined') {
      try {
        localStorage.setItem(`${LS_FALLBACK_DRAFTS_PREFIX}${storageId}`, JSON.stringify(draft));
        localStorage.setItem(LS_ACTIVE_POINTER_KEY, storageId);
        return { ok: true, data: draft };
      } catch (lsErr) {
        return { ok: false, error: formatStorageError(lsErr, '自动保存草稿失败') };
      }
    }
    return { ok: false, error: formatStorageError(err, '自动保存草稿失败') };
  }
}

export async function loadRecoveryDraft(
  storageId: string
): Promise<StorageResult<RecoveryDraftRecord | null>> {
  let rawDraft: RecoveryDraftRecord | null = null;
  try {
    const db = await openWorkbenchDb();
    try {
      const tx = db.transaction(STORE_DRAFTS, 'readonly');
      const res = (await idbReq(tx.objectStore(STORE_DRAFTS).get(storageId))) as
        | RecoveryDraftRecord
        | undefined;
      rawDraft = res ?? null;
    } finally {
      db.close();
    }
  } catch (err) {
    if (typeof indexedDB === 'undefined') {
      try {
        const raw = localStorage.getItem(`${LS_FALLBACK_DRAFTS_PREFIX}${storageId}`);
        rawDraft = raw ? (JSON.parse(raw) as RecoveryDraftRecord) : null;
      } catch (lsErr) {
        return { ok: false, error: formatStorageError(lsErr, '读取恢复草稿失败') };
      }
    } else {
      return { ok: false, error: formatStorageError(err, '读取恢复草稿失败') };
    }
  }

  if (!rawDraft) return { ok: true, data: null };

  const imported = importWorkbenchProject(JSON.stringify(rawDraft.project));
  if (!imported.ok || !imported.project) {
    return {
      ok: false,
      error: `自动保存恢复草稿「${storageId}」数据校验未通过`,
      validationIssues: imported.issues,
    };
  }

  return {
    ok: true,
    data: {
      ...rawDraft,
      project: imported.project,
    },
  };
}

export async function clearRecoveryDraft(storageId: string): Promise<StorageResult<void>> {
  try {
    const db = await openWorkbenchDb();
    try {
      const tx = db.transaction(STORE_DRAFTS, 'readwrite');
      tx.objectStore(STORE_DRAFTS).delete(storageId);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('清理草稿失败'));
      });
    } finally {
      db.close();
    }
    return { ok: true, data: undefined };
  } catch (err) {
    if (typeof indexedDB === 'undefined') {
      try {
        localStorage.removeItem(`${LS_FALLBACK_DRAFTS_PREFIX}${storageId}`);
        return { ok: true, data: undefined };
      } catch (lsErr) {
        return { ok: false, error: formatStorageError(lsErr, '清理本地草稿失败') };
      }
    }
    return { ok: false, error: formatStorageError(err, '清理恢复草稿失败') };
  }
}

// --- Disk File Save / Download Helper (iFrame-safe, explicit failure handling) ---

export type DiskSaveOutcome =
  | { ok: true; fileName: string; mode: 'fs_api' | 'download'; note: string }
  | { ok: false; cancelled?: boolean; error: string };

interface BrowserSavePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FileSystemFileHandle>;
}

async function writeJsonTextToDiskFile(
  jsonText: string,
  fileName: string,
  pickerDescription: string,
  acceptExtensions: string[]
): Promise<DiskSaveOutcome> {
  const pickerWin = typeof window !== 'undefined' ? (window as BrowserSavePickerWindow) : undefined;
  if (pickerWin && typeof pickerWin.showSaveFilePicker === 'function') {
    try {
      const handle = await pickerWin.showSaveFilePicker({
        suggestedName: fileName,
        types: [
          {
            description: pickerDescription,
            accept: { 'application/json': acceptExtensions },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(jsonText);
      await writable.close();
      return {
        ok: true,
        fileName: handle.name || fileName,
        mode: 'fs_api',
        note: `已写入本地文件：${handle.name || fileName}`,
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { ok: false, cancelled: true, error: '用户取消了保存文件选择' };
      }
      // SecurityError 等在 iframe 内会被拦截，继续降级为显式浏览器下载并告知
    }
  }

  try {
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return {
      ok: true,
      fileName,
      mode: 'download',
      note: `已导出下载文件：${fileName}`,
    };
  } catch (err) {
    return {
      ok: false,
      error: formatStorageError(err, '触发文件下载失败'),
    };
  }
}

export async function saveProjectToDiskFile(
  project: CthulhuAbyssProject,
  suggestedFileName?: string
): Promise<DiskSaveOutcome> {
  const fileName =
    suggestedFileName || `${sanitizeIdentifier(project.meta.project_id || 'cthulhu_abyss')}.abyss.json`;

  let jsonText: string;
  try {
    jsonText = exportWorkbenchProject(project).jsonText;
    JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      error: formatStorageError(err, '生成导出文件失败'),
    };
  }

  return writeJsonTextToDiskFile(
    jsonText,
    fileName,
    'Cthulhu Abyss Workbench Project (.abyss.json)',
    ['.abyss.json', '.json']
  );
}

export type CaContractDiskSaveOutcome = DiskSaveOutcome & {
  validation?: CaContractValidationResult;
};

export async function saveCaContractToDiskFile(
  project: CthulhuAbyssProject,
  suggestedFileName?: string
): Promise<CaContractDiskSaveOutcome> {
  const fileName =
    suggestedFileName || `ca_contract_v${CA_CONTRACT_SCHEMA_VERSION}.json`;

  let jsonText: string;
  let validation: CaContractValidationResult;
  try {
    const exported = exportWorkbenchToCaContract(project);
    jsonText = exported.jsonText;
    validation = exported.validation;
    JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      error: formatStorageError(err, '生成 CA 数据契约 JSON 失败'),
    };
  }

  const res = await writeJsonTextToDiskFile(
    jsonText,
    fileName,
    `Cthulhu Abyss CA Data Contract v${CA_CONTRACT_SCHEMA_VERSION} (.json)`,
    ['.json']
  );
  return { ...res, validation };
}

export type DatabaseDiskSaveOutcome = DiskSaveOutcome & {
  recordCount?: number;
};

export async function saveDatabaseToDiskFile(
  project: CthulhuAbyssProject,
  suggestedFileName?: string
): Promise<DatabaseDiskSaveOutcome> {
  const rawName = (suggestedFileName ?? '').trim();
  const baseDefault = `${sanitizeIdentifier(project.meta.project_id || 'cthulhu_abyss')}_database.json`;
  const fileName = rawName
    ? rawName.toLowerCase().endsWith('.json')
      ? rawName
      : `${rawName}.json`
    : baseDefault;

  let jsonText: string;
  let recordCount = 0;
  try {
    const exported = buildGodotDatabaseRuntimeExport(project);
    jsonText = exported.jsonText;
    recordCount = Object.keys(exported.runtimeExport.id_index).length;
    JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      error: formatStorageError(err, '生成数据库 JSON 失败'),
    };
  }

  const res = await writeJsonTextToDiskFile(
    jsonText,
    fileName,
    'Cthulhu Abyss Unified Database (.json)',
    ['.json']
  );
  return { ...res, recordCount };
}

// --- Batch 7: DSH Collaboration Queue, Audit Logs & Godot Integration Records ---

export function createEmptyCollaborationState(storageId: string): ProjectCollaborationState {
  return {
    storageId,
    batches: [],
    auditLogs: [],
    stagedExports: [],
    authorizedIntegrations: [],
    updatedAt: new Date().toISOString(),
  };
}

export async function loadProjectCollaborationState(
  storageId: string
): Promise<StorageResult<ProjectCollaborationState>> {
  const empty = createEmptyCollaborationState(storageId);
  try {
    const db = await openWorkbenchDb();
    try {
      const tx = db.transaction(STORE_DSH_STATE, 'readonly');
      const row = (await idbReq(tx.objectStore(STORE_DSH_STATE).get(storageId))) as
        | Partial<ProjectCollaborationState>
        | undefined;
      if (!row) return { ok: true, data: empty };
      return {
        ok: true,
        data: {
          storageId,
          batches: Array.isArray(row.batches) ? row.batches : [],
          auditLogs: Array.isArray(row.auditLogs) ? row.auditLogs : [],
          stagedExports: Array.isArray(row.stagedExports) ? row.stagedExports : [],
          authorizedIntegrations: Array.isArray(row.authorizedIntegrations)
            ? row.authorizedIntegrations
            : [],
          updatedAt: typeof row.updatedAt === 'string' ? row.updatedAt : empty.updatedAt,
        },
      };
    } finally {
      db.close();
    }
  } catch (err) {
    if (typeof indexedDB === 'undefined') {
      try {
        const raw = localStorage.getItem(`${LS_FALLBACK_DSH_PREFIX}${storageId}`);
        if (!raw) return { ok: true, data: empty };
        const parsed = JSON.parse(raw) as Partial<ProjectCollaborationState>;
        return {
          ok: true,
          data: {
            storageId,
            batches: Array.isArray(parsed.batches) ? parsed.batches : [],
            auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
            stagedExports: Array.isArray(parsed.stagedExports) ? parsed.stagedExports : [],
            authorizedIntegrations: Array.isArray(parsed.authorizedIntegrations)
              ? parsed.authorizedIntegrations
              : [],
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : empty.updatedAt,
          },
        };
      } catch (lsErr) {
        return { ok: false, error: formatStorageError(lsErr, '读取 DSH 协作状态失败') };
      }
    }
    return { ok: false, error: formatStorageError(err, '读取 DSH 协作状态失败') };
  }
}

export async function saveProjectCollaborationState(
  state: ProjectCollaborationState
): Promise<StorageResult<ProjectCollaborationState>> {
  const normalized: ProjectCollaborationState = {
    ...state,
    updatedAt: new Date().toISOString(),
  };
  try {
    const db = await openWorkbenchDb();
    try {
      const tx = db.transaction(STORE_DSH_STATE, 'readwrite');
      tx.objectStore(STORE_DSH_STATE).put(normalized);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('保存协作状态事务失败'));
      });
    } finally {
      db.close();
    }
    return { ok: true, data: normalized };
  } catch (err) {
    if (typeof indexedDB === 'undefined') {
      try {
        localStorage.setItem(
          `${LS_FALLBACK_DSH_PREFIX}${state.storageId}`,
          JSON.stringify(normalized)
        );
        return { ok: true, data: normalized };
      } catch (lsErr) {
        return { ok: false, error: formatStorageError(lsErr, '保存 DSH 协作状态失败') };
      }
    }
    return { ok: false, error: formatStorageError(err, '保存 DSH 协作状态失败') };
  }
}
