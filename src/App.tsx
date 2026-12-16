/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  getActiveFloor,
  MagicTowerProjectSource,
  MAX_FLOOR_LEVEL,
  MIN_FLOOR_LEVEL,
  sanitizeIdentifier,
} from './schema/magicTowerSchema';
import {
  addFloorAtLevel,
  addFloorRelative,
  buildRuntimeExport,
  deleteFloor,
  duplicateActiveFloor,
  duplicateFloorToLevel,
  formatFloorTag,
  resizeFloorGrid,
  updateFloorInProject,
} from './schema/defaultProject';
import { validateMagicTowerProject } from './schema/validationEngine';
import {
  applyMapProjectUpdate,
  applyThemeToDocument,
  ApprovalAuditRecord,
  auditUnknownFields,
  canRedo,
  canUndo,
  clearRecoveryDraft,
  collectProjectExportIssues,
  computeWorkbenchFingerprint,
  createBlankWorkbenchProject,
  createDefaultWorkbenchProject,
  createEmptyCollaborationState,
  createHistoryState,
  createNewStorageId,
  CthulhuAbyssProject,
  deleteSavedProjectRecord,
  DshCandidateBatch,
  exportWorkbenchProject,
  getActiveStorageId,
  GodotAuthorizedIntegrationRecord,
  GodotStagedExportRecord,
  HistoryChangeMeta,
  importWorkbenchProject,
  listRecentProjects,
  loadProjectCollaborationState,
  loadRecoveryDraft,
  loadSavedProjectRecord,
  loadUiSettings,
  ProjectCollaborationState,
  ProjectExportIssue,
  ProjectSourceKind,
  pushHistoryChange,
  RecentProjectSummary,
  redoHistory,
  replacePresentWithoutHistory,
  resetHistoryState,
  saveDatabaseToDiskFile,
  saveProjectCollaborationState,
  saveProjectRecord,
  saveProjectToDiskFile,
  saveRecoveryDraft,
  saveUiSettings,
  setActiveStorageId,
  toLegacyMapProjectView,
  undoHistory,
  validateWorkbenchProject,
  WorkbenchDatabaseCollectionKey,
  WorkbenchHistoryState,
  WorkbenchUiSettings,
  WorkbenchValidationIssue,
} from './workbench';
import { MagicTowerViewport } from './components/MagicTowerViewport';
import { ExternalMapFocusRequest, GridEditorView } from './components/GridEditorView';
import { GodotExportView } from './components/GodotExportView';
import { SchemaContractView } from './components/SchemaContractView';
import { DatabaseWorkspaceView } from './components/DatabaseWorkspaceView';
import { DshCollaborationView } from './components/DshCollaborationView';
import { SystemsWorkspaceView } from './components/SystemsWorkspaceView';
import { SettingsWorkspaceView } from './components/SettingsWorkspaceView';
import {
  ExternalPuzzleWorkspaceJump,
  MazePuzzleWorkspaceView,
  PuzzleWorkspaceSubTab,
} from './components/MazePuzzleWorkspaceView';
import {
  AutoSaveStatus,
  ProjectModalTab,
  WorkbenchProjectBar,
} from './components/WorkbenchProjectBar';
import { ProjectManagerModal } from './components/ProjectManagerModal';
import { ExportWarningModal } from './components/ExportWarningModal';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import { createDungeonTextures } from './three/proceduralTextures';
import { buildMagicTowerFromProject, exportProjectRootToGLB } from './three/magicTowerBuilder';

type WorkspaceTab =
  | 'editor'
  | 'puzzle'
  | 'database'
  | 'systems'
  | 'dsh'
  | 'viewport3d'
  | 'schema'
  | 'godot'
  | 'settings';

const LEGACY_V2_LS_KEY = 'cthulhu_abyss_workbench_v2';
const LEGACY_V1_LS_KEY = 'magic_tower_editor_project_v1';
const DEFAULT_STORAGE_ID = 'proj_default_workbench';

interface StorageLoadError {
  sourceKey: string;
  issues: WorkbenchValidationIssue[];
}

interface RecoveryBannerState {
  updatedAt: string;
  label: string;
  canRevertToSaved: boolean;
}

const STANDARD_FLOOR_ID_REGEX = /^[a-z][a-z0-9_]*$/;

interface FloorIdValidationIssue {
  floorIndex: number;
  floorLevel: number;
  floorName: string;
  floorId: string;
  kind: 'empty' | 'duplicate' | 'nonstandard';
  reason: string;
}

function findFloorIdIssues(project: CthulhuAbyssProject): FloorIdValidationIssue[] {
  const issues: FloorIdValidationIssue[] = [];
  const counts = new Map<string, number>();
  project.map.floors.forEach((fl) => {
    const trimmed = (fl.floor_id ?? '').trim();
    if (trimmed) counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
  });
  project.map.floors.forEach((fl, idx) => {
    const raw = fl.floor_id ?? '';
    const trimmed = raw.trim();
    if (!trimmed) {
      issues.push({
        floorIndex: idx,
        floorLevel: fl.floor_level,
        floorName: fl.floor_name,
        floorId: raw,
        kind: 'empty',
        reason: '未填写楼层 ID (floor_id)',
      });
    } else if ((counts.get(trimmed) ?? 0) > 1) {
      issues.push({
        floorIndex: idx,
        floorLevel: fl.floor_level,
        floorName: fl.floor_name,
        floorId: raw,
        kind: 'duplicate',
        reason: `楼层 ID「${trimmed}」与其他楼层重复`,
      });
    } else if (!STANDARD_FLOOR_ID_REGEX.test(raw)) {
      issues.push({
        floorIndex: idx,
        floorLevel: fl.floor_level,
        floorName: fl.floor_name,
        floorId: raw,
        kind: 'nonstandard',
        reason: `楼层 ID「${raw}」未按标准格式填写（建议使用小写字母开头，仅含小写字母、数字和下划线，例如 floor_01）`,
      });
    }
  });
  return issues;
}

type FloorIdPromptState =
  | {
      open: true;
      mode: 'switch_tab';
      targetTab: WorkspaceTab;
      issues: FloorIdValidationIssue[];
    }
  | {
      open: true;
      mode: 'save_local';
      issues: FloorIdValidationIssue[];
    }
  | {
      open: true;
      mode: 'save_disk';
      suggestedName: string;
      issues: FloorIdValidationIssue[];
    };

/**
 * 计算与视图导航无关的设计状态指纹，确保单纯切换查看楼层不会误触发未保存标记。
 */
function computeDesignDigest(project: CthulhuAbyssProject): string {
  const normalized: CthulhuAbyssProject = {
    ...project,
    meta: {
      ...project.meta,
      updated_at: '__digest__',
    },
    map: {
      ...project.map,
      active_floor_id: '__view__',
    },
  };
  return exportWorkbenchProject(normalized).fingerprint;
}

function triggerJsonDownload(filename: string, jsonText: string) {
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const initialProject = useMemo(() => createDefaultWorkbenchProject(), []);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('editor');
  const [history, setHistory] = useState<WorkbenchHistoryState>(() =>
    createHistoryState(initialProject, '初始化工作台')
  );

  // Project persistence & lifecycle state
  const [hydrated, setHydrated] = useState(false);
  const [storageId, setStorageId] = useState<string>(DEFAULT_STORAGE_ID);
  const [sourceKind, setSourceKind] = useState<ProjectSourceKind>('local');
  const [linkedFileName, setLinkedFileName] = useState<string | undefined>(undefined);
  const [committedDesignDigest, setCommittedDesignDigest] = useState<string>(() =>
    computeDesignDigest(initialProject)
  );
  const [committedFingerprint, setCommittedFingerprint] = useState<string>(() =>
    computeWorkbenchFingerprint(initialProject)
  );
  const [committedBaseline, setCommittedBaseline] = useState<CthulhuAbyssProject | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>({ state: 'idle' });
  const [storageError, setStorageError] = useState<StorageLoadError | null>(null);
  const [recoveryBanner, setRecoveryBanner] = useState<RecoveryBannerState | null>(null);

  // Recent projects & modal state
  const [recentProjects, setRecentProjects] = useState<RecentProjectSummary[]>([]);
  const [recentLoadError, setRecentLoadError] = useState<string | null>(null);
  const [projectModal, setProjectModal] = useState<{ open: boolean; tab: ProjectModalTab }>({
    open: false,
    tab: 'recent',
  });
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [floorIdPrompt, setFloorIdPrompt] = useState<FloorIdPromptState | null>(null);
  const [pendingExportWarning, setPendingExportWarning] = useState<{
    label: string;
    issues: ProjectExportIssue[];
    action: () => Promise<void> | void;
  } | null>(null);
  const [exportWarningBusy, setExportWarningBusy] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [dbJumpTarget, setDbJumpTarget] = useState<{
    collection: WorkbenchDatabaseCollectionKey;
    id: string;
    nonce: number;
  } | null>(null);
  const [mapFocusTarget, setMapFocusTarget] = useState<ExternalMapFocusRequest | null>(null);
  const [puzzleWorkspaceJump, setPuzzleWorkspaceJump] = useState<ExternalPuzzleWorkspaceJump | null>(null);
  const [collabState, setCollabState] = useState<ProjectCollaborationState>(() =>
    createEmptyCollaborationState(DEFAULT_STORAGE_ID)
  );
  const sceneRootRef = useRef<THREE.Group | null>(null);

  // UI skin settings
  const [uiSettings, setUiSettings] = useState<WorkbenchUiSettings>(() => loadUiSettings());

  const handleUpdateUiSettings = useCallback((patch: Partial<WorkbenchUiSettings>) => {
    setUiSettings((prev) => ({
      ...prev,
      ...patch,
    }));
  }, []);

  useEffect(() => {
    applyThemeToDocument(uiSettings.theme);
    saveUiSettings(uiSettings);
  }, [uiSettings]);

  const workbenchProject = history.present;
  const officialFingerprint = useMemo(
    () => exportWorkbenchProject(workbenchProject).fingerprint,
    [workbenchProject]
  );
  const currentDesignDigest = useMemo(
    () => computeDesignDigest(workbenchProject),
    [workbenchProject]
  );
  const isDirty = hydrated ? currentDesignDigest !== committedDesignDigest : false;

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  const refreshRecentList = useCallback(async () => {
    const res = await listRecentProjects();
    if (res.ok) {
      setRecentProjects(res.data);
      setRecentLoadError(null);
    } else {
      setRecentLoadError(res.error);
    }
  }, []);

  // Startup hydration: IndexedDB saved project + crash/refresh recovery draft + legacy migration
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      try {
        const activeId = await getActiveStorageId();
        const targetId = activeId || DEFAULT_STORAGE_ID;

        const savedRes = await loadSavedProjectRecord(targetId);
        const collabRes = await loadProjectCollaborationState(targetId);
        if (cancelled) return;
        if (collabRes.ok) {
          setCollabState(collabRes.data);
        } else {
          setCollabState(createEmptyCollaborationState(targetId));
        }

        if (!savedRes.ok) {
          setStorageError({
            sourceKey: targetId,
            issues: savedRes.validationIssues ?? [
              {
                id: 'idb_load_error',
                severity: 'error',
                category: 'data_types',
                path: targetId,
                title: '加载本地项目失败',
                detail: savedRes.error,
              },
            ],
          });
          await refreshRecentList();
          setHydrated(true);
          return;
        }

        const draftRes = await loadRecoveryDraft(targetId);
        if (cancelled) return;

        if (savedRes.data) {
          const savedRec = savedRes.data;
          setStorageId(savedRec.storageId);
          setSourceKind(savedRec.sourceKind);
          setLinkedFileName(savedRec.fileName);
          setCommittedBaseline(savedRec.project);
          setCommittedFingerprint(savedRec.committedFingerprint);
          setCommittedDesignDigest(computeDesignDigest(savedRec.project));
          setLastSavedAt(savedRec.savedAt);

          if (
            draftRes.ok &&
            draftRes.data &&
            draftRes.data.draftFingerprint !== savedRec.committedFingerprint
          ) {
            // 页面刷新或异常关闭后，自动恢复未保存草稿，同时保留未保存状态
            setHistory(resetHistoryState(draftRes.data.project, '恢复未保存草稿'));
            setRecoveryBanner({
              updatedAt: draftRes.data.updatedAt,
              label: draftRes.data.label,
              canRevertToSaved: true,
            });
          } else {
            setHistory(resetHistoryState(savedRec.project, '载入已保存项目'));
            if (!draftRes.ok) {
              showNotice(`警告：自动保存草稿损坏已跳过 (${draftRes.error})`);
            }
          }
          await refreshRecentList();
          setHydrated(true);
          return;
        }

        // 若目标草稿存在但尚无正式保存记录
        if (draftRes.ok && draftRes.data) {
          setStorageId(targetId);
          setCommittedDesignDigest('');
          setCommittedFingerprint('');
          setCommittedBaseline(null);
          setHistory(resetHistoryState(draftRes.data.project, '恢复未保存草稿'));
          setRecoveryBanner({
            updatedAt: draftRes.data.updatedAt,
            label: draftRes.data.label,
            canRevertToSaved: false,
          });
          await refreshRecentList();
          setHydrated(true);
          return;
        }

        // 首次进入工作台：检查是否有第一批 / v1 localStorage 缓存需要迁移至项目库
        let legacyRaw: string | null = null;
        let legacyKeyName = '';
        try {
          const v2Ls = localStorage.getItem(LEGACY_V2_LS_KEY);
          const v1Ls = localStorage.getItem(LEGACY_V1_LS_KEY);
          if (v2Ls) {
            legacyRaw = v2Ls;
            legacyKeyName = LEGACY_V2_LS_KEY;
          } else if (v1Ls) {
            legacyRaw = v1Ls;
            legacyKeyName = LEGACY_V1_LS_KEY;
          }
        } catch {
          // Ignore localStorage read errors
        }

        if (legacyRaw) {
          const imported = importWorkbenchProject(legacyRaw);
          if (imported.ok && imported.project) {
            const saveInit = await saveProjectRecord({
              storageId: DEFAULT_STORAGE_ID,
              project: imported.project,
              sourceKind: 'local',
            });
            if (cancelled) return;
            if (saveInit.ok) {
              setStorageId(DEFAULT_STORAGE_ID);
              setCommittedBaseline(saveInit.data.project);
              setCommittedFingerprint(saveInit.data.committedFingerprint);
              setCommittedDesignDigest(computeDesignDigest(saveInit.data.project));
              setLastSavedAt(saveInit.data.savedAt);
              setHistory(resetHistoryState(saveInit.data.project, '迁移本地项目'));
              showNotice(`已将原本地缓存 (${legacyKeyName}) 纳入项目库管理`);
            } else {
              setSaveError(saveInit.error);
              setHistory(resetHistoryState(imported.project, '载入缓存'));
            }
            await refreshRecentList();
            setHydrated(true);
            return;
          } else {
            setStorageError({
              sourceKey: legacyKeyName,
              issues: imported.issues,
            });
            await refreshRecentList();
            setHydrated(true);
            return;
          }
        }

        // 全新空环境：创建并保存默认起始项目到本地库
        const freshDefault = createDefaultWorkbenchProject();
        const initSave = await saveProjectRecord({
          storageId: DEFAULT_STORAGE_ID,
          project: freshDefault,
          sourceKind: 'local',
        });
        if (cancelled) return;
        if (initSave.ok) {
          setStorageId(DEFAULT_STORAGE_ID);
          setCommittedBaseline(initSave.data.project);
          setCommittedFingerprint(initSave.data.committedFingerprint);
          setCommittedDesignDigest(computeDesignDigest(initSave.data.project));
          setLastSavedAt(initSave.data.savedAt);
          setHistory(resetHistoryState(initSave.data.project, '初始化默认项目'));
        } else {
          setSaveError(initSave.error);
          setHistory(resetHistoryState(freshDefault, '默认项目'));
        }
        await refreshRecentList();
        setHydrated(true);
      } catch (err) {
        if (cancelled) return;
        setStorageError({
          sourceKey: 'workbench_init',
          issues: [
            {
              id: 'init_exception',
              severity: 'error',
              category: 'data_types',
              path: 'storage',
              title: '工作台本地持久化初始化失败',
              detail: err instanceof Error ? err.message : '未知初始化错误',
            },
          ],
        });
        setHydrated(true);
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [refreshRecentList, showNotice]);

  // Refs for pagehide / visibilitychange immediate auto-save flush
  const latestStateRef = useRef({
    hydrated,
    storageError,
    isDirty,
    storageId,
    workbenchProject,
    committedFingerprint,
    label: history.presentMeta.label,
  });
  latestStateRef.current = {
    hydrated,
    storageError,
    isDirty,
    storageId,
    workbenchProject,
    committedFingerprint,
    label: history.presentMeta.label,
  };

  const performAutoSaveDraft = useCallback(async () => {
    const cur = latestStateRef.current;
    if (!cur.hydrated || cur.storageError || !cur.isDirty) return;

    setAutoSaveStatus({ state: 'saving' });
    const res = await saveRecoveryDraft({
      storageId: cur.storageId,
      project: cur.workbenchProject,
      committedFingerprint: cur.committedFingerprint,
      label: cur.label,
    });
    if (res.ok) {
      setAutoSaveStatus({ state: 'saved', updatedAt: res.data.updatedAt });
    } else {
      setAutoSaveStatus({ state: 'error', message: res.error });
    }
  }, []);

  // Debounced auto-save draft (1200ms after design changes)
  useEffect(() => {
    if (!hydrated || storageError) return;
    if (!isDirty) {
      setAutoSaveStatus({ state: 'idle' });
      return;
    }
    const timer = window.setTimeout(() => {
      void performAutoSaveDraft();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [hydrated, storageError, isDirty, workbenchProject, performAutoSaveDraft]);

  // Flush auto-save draft when tab is hidden or page is unloading
  useEffect(() => {
    const flushNow = () => {
      const cur = latestStateRef.current;
      if (cur.hydrated && !cur.storageError && cur.isDirty) {
        void saveRecoveryDraft({
          storageId: cur.storageId,
          project: cur.workbenchProject,
          committedFingerprint: cur.committedFingerprint,
          label: cur.label,
        });
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Warn before closing if saving failed or auto-save draft failed/pending
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveError || (isDirty && autoSaveStatus.state === 'error')) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [saveError, isDirty, autoSaveStatus.state]);

  const commitWorkbenchChange = useCallback(
    (
      updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
      meta: HistoryChangeMeta
    ) => {
      setSaveError(null);
      setHistory((prev) => {
        const nextProject = updater(prev.present);
        return pushHistoryChange(prev, nextProject, meta);
      });
    },
    []
  );

  const project = useMemo(
    () => toLegacyMapProjectView(workbenchProject),
    [workbenchProject]
  );

  const handleUpdateMapProject = useCallback(
    (
      updater: (prev: MagicTowerProjectSource) => MagicTowerProjectSource,
      historyMeta?: HistoryChangeMeta
    ) => {
      commitWorkbenchChange(
        (prevWb) => {
          const updated = applyMapProjectUpdate(prevWb, updater);
          const prevFloorMap = new Map(prevWb.map.floors.map((f) => [f.floor_id, f]));
          const hasModifiedPlaceholder = updated.map.floors.some((fl) => {
            if (!fl._contract_placeholder) return false;
            const prevFl = prevFloorMap.get(fl.floor_id);
            return (
              !prevFl ||
              prevFl.cells !== fl.cells ||
              prevFl.cell_overrides !== fl.cell_overrides ||
              prevFl.grid !== fl.grid ||
              prevFl.floor_name !== fl.floor_name ||
              prevFl.floor_level !== fl.floor_level
            );
          });
          if (!hasModifiedPlaceholder) return updated;
          return {
            ...updated,
            map: {
              ...updated.map,
              floors: updated.map.floors.map((fl) => {
                if (!fl._contract_placeholder) return fl;
                const prevFl = prevFloorMap.get(fl.floor_id);
                const modified =
                  !prevFl ||
                  prevFl.cells !== fl.cells ||
                  prevFl.cell_overrides !== fl.cell_overrides ||
                  prevFl.grid !== fl.grid ||
                  prevFl.floor_name !== fl.floor_name ||
                  prevFl.floor_level !== fl.floor_level;
                if (!modified) return fl;
                const { _contract_placeholder: _ignored, ...rest } = fl;
                return rest;
              }),
            },
          };
        },
        historyMeta ?? { label: '编辑地图数据', scope: 'map' }
      );
    },
    [commitWorkbenchChange]
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (!canUndo(prev)) return prev;
      const undoneLabel = prev.presentMeta.label;
      const next = undoHistory(prev);
      showNotice(`已撤销：${undoneLabel}`);
      return next;
    });
  }, [showNotice]);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      if (!canRedo(prev)) return prev;
      const nextLabel = prev.future[0]?.label ?? '重做操作';
      const next = redoHistory(prev);
      showNotice(`已重做：${nextLabel}`);
      return next;
    });
  }, [showNotice]);

  // Execute actual save after floor_id prompt/checks
  const executeSaveProjectRecord = useCallback(
    async (projectToSave: CthulhuAbyssProject): Promise<boolean> => {
      if (saving) return false;
      setSaving(true);
      setSaveError(null);
      try {
        const stamped: CthulhuAbyssProject = {
          ...projectToSave,
          meta: {
            ...projectToSave.meta,
            updated_at: new Date().toISOString(),
          },
        };
        const res = await saveProjectRecord({
          storageId,
          project: stamped,
          sourceKind,
          fileName: linkedFileName,
        });
        if (!res.ok) {
          setSaveError(res.error);
          showNotice(`保存失败：${res.error}`);
          return false;
        }

        setHistory((prev) => replacePresentWithoutHistory(prev, res.data.project));
        setCommittedBaseline(res.data.project);
        setCommittedFingerprint(res.data.committedFingerprint);
        setCommittedDesignDigest(computeDesignDigest(res.data.project));
        setLastSavedAt(res.data.savedAt);
        setRecoveryBanner(null);
        setAutoSaveStatus({ state: 'idle' });
        await refreshRecentList();
        showNotice(`已保存项目「${res.data.project.meta.name}」（哈希 ${res.data.committedFingerprint}）`);
        return true;
      } finally {
        setSaving(false);
      }
    },
    [saving, storageId, sourceKind, linkedFileName, refreshRecentList, showNotice]
  );

  // Explicit Save Project (validates floor_id before writing)
  const handleSaveProject = useCallback(async (): Promise<boolean> => {
    if (saving) return false;
    const issues = findFloorIdIssues(workbenchProject);
    if (issues.length > 0) {
      setFloorIdPrompt({ open: true, mode: 'save_local', issues });
      return false;
    }
    return executeSaveProjectRecord(workbenchProject);
  }, [saving, workbenchProject, executeSaveProjectRecord]);

  // Global keyboard shortcuts: Ctrl/Cmd+S, Ctrl/Cmd+Z, Ctrl/Cmd+Y / Ctrl+Shift+Z
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();

      if (key === 's') {
        e.preventDefault();
        void handleSaveProject();
        return;
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isTextInput =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable;
      if (isTextInput) return;

      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveProject, handleUndo, handleRedo]);

  // Switch active project session cleanly
  const activateLoadedProject = useCallback(
    async (params: {
      storageId: string;
      project: CthulhuAbyssProject;
      committedFingerprint: string;
      committedBaseline: CthulhuAbyssProject | null;
      savedAt: string | null;
      sourceKind: ProjectSourceKind;
      fileName?: string;
      historyLabel: string;
    }) => {
      setStorageError(null);
      setSaveError(null);
      setRecoveryBanner(null);
      setAutoSaveStatus({ state: 'idle' });
      setStorageId(params.storageId);
      setSourceKind(params.sourceKind);
      setLinkedFileName(params.fileName);
      setCommittedBaseline(params.committedBaseline);
      setCommittedFingerprint(params.committedFingerprint);
      setCommittedDesignDigest(
        params.committedBaseline ? computeDesignDigest(params.committedBaseline) : ''
      );
      setLastSavedAt(params.savedAt);
      setHistory(resetHistoryState(params.project, params.historyLabel));
      await setActiveStorageId(params.storageId);
      const collabRes = await loadProjectCollaborationState(params.storageId);
      setCollabState(
        collabRes.ok ? collabRes.data : createEmptyCollaborationState(params.storageId)
      );
      await refreshRecentList();
    },
    [refreshRecentList]
  );

  const persistCollabUpdate = useCallback(
    (updater: (prev: ProjectCollaborationState) => ProjectCollaborationState) => {
      setCollabState((prev) => {
        const next = updater({ ...prev, storageId });
        void saveProjectCollaborationState(next).then((res) => {
          if (!res.ok) {
            showNotice(`保存协作状态失败：${res.error}`);
          }
        });
        return next;
      });
    },
    [storageId, showNotice]
  );

  const handleUpdateDshBatches = useCallback(
    (nextBatches: DshCandidateBatch[]) => {
      persistCollabUpdate((prev) => ({
        ...prev,
        batches: nextBatches,
      }));
    },
    [persistCollabUpdate]
  );

  const handleApproveDshCommit = useCallback(
    (params: {
      nextProject: CthulhuAbyssProject;
      nextFingerprint: string;
      remainingBatches: DshCandidateBatch[];
      auditRecord: ApprovalAuditRecord;
    }) => {
      commitWorkbenchChange(() => params.nextProject, {
        label: params.auditRecord.summary,
        scope: 'project',
      });
      persistCollabUpdate((prev) => ({
        ...prev,
        batches: params.remainingBatches,
        auditLogs: [params.auditRecord, ...prev.auditLogs],
      }));
    },
    [commitWorkbenchChange, persistCollabUpdate]
  );

  const handleRecordStagedExport = useCallback(
    (record: GodotStagedExportRecord) => {
      persistCollabUpdate((prev) => ({
        ...prev,
        stagedExports: [record, ...prev.stagedExports].slice(0, 20),
      }));
    },
    [persistCollabUpdate]
  );

  const handleRecordAuthorizedIntegration = useCallback(
    (record: GodotAuthorizedIntegrationRecord) => {
      persistCollabUpdate((prev) => ({
        ...prev,
        authorizedIntegrations: [record, ...prev.authorizedIntegrations].slice(0, 20),
      }));
    },
    [persistCollabUpdate]
  );

  const handleCreateNewProject = useCallback(
    async (params: {
      mode: 'blank' | 'classic_demo';
      name: string;
      gameTitle: string;
      projectId: string;
      rows: number;
      cols: number;
    }) => {
      const nextProj =
        params.mode === 'classic_demo'
          ? {
              ...createDefaultWorkbenchProject(),
              meta: {
                ...createDefaultWorkbenchProject().meta,
                project_id: params.projectId,
                name: params.name,
                game_title: params.gameTitle,
              },
            }
          : createBlankWorkbenchProject({
              projectId: params.projectId,
              name: params.name,
              gameTitle: params.gameTitle,
              rows: params.rows,
              cols: params.cols,
            });

      const nextStorageId = createNewStorageId(params.projectId);
      const saved = await saveProjectRecord({
        storageId: nextStorageId,
        project: nextProj,
        sourceKind: 'local',
      });
      if (!saved.ok) {
        setSaveError(saved.error);
        showNotice(`新建项目保存失败：${saved.error}`);
        return;
      }

      await activateLoadedProject({
        storageId: nextStorageId,
        project: saved.data.project,
        committedFingerprint: saved.data.committedFingerprint,
        committedBaseline: saved.data.project,
        savedAt: saved.data.savedAt,
        sourceKind: 'local',
        historyLabel: `新建项目：${params.name}`,
      });
      showNotice(`已创建并打开新项目「${params.name}」`);
    },
    [activateLoadedProject, showNotice]
  );

  const handleOpenRecentProject = useCallback(
    async (targetStorageId: string) => {
      const loaded = await loadSavedProjectRecord(targetStorageId);
      if (!loaded.ok) {
        setSaveError(loaded.error);
        showNotice(`打开失败：${loaded.error}`);
        return;
      }
      if (!loaded.data) {
        showNotice('未找到该项目记录，可能已被移除');
        await refreshRecentList();
        return;
      }

      const rec = loaded.data;
      const draftRes = await loadRecoveryDraft(targetStorageId);
      const hasNewerDraft =
        draftRes.ok && draftRes.data && draftRes.data.draftFingerprint !== rec.committedFingerprint;

      await activateLoadedProject({
        storageId: rec.storageId,
        project: hasNewerDraft && draftRes.data ? draftRes.data.project : rec.project,
        committedFingerprint: rec.committedFingerprint,
        committedBaseline: rec.project,
        savedAt: rec.savedAt,
        sourceKind: rec.sourceKind,
        fileName: rec.fileName,
        historyLabel: `打开项目：${rec.project.meta.name}`,
      });

      if (hasNewerDraft && draftRes.data) {
        setRecoveryBanner({
          updatedAt: draftRes.data.updatedAt,
          label: draftRes.data.label,
          canRevertToSaved: true,
        });
        showNotice(`已打开「${rec.project.meta.name}」并恢复未保存草稿`);
      } else {
        showNotice(`已打开项目「${rec.project.meta.name}」`);
      }
    },
    [activateLoadedProject, refreshRecentList, showNotice]
  );

  const handleDeleteRecentProject = useCallback(
    async (targetStorageId: string) => {
      const res = await deleteSavedProjectRecord(targetStorageId);
      if (!res.ok) {
        showNotice(`删除失败：${res.error}`);
        return;
      }
      await refreshRecentList();
      showNotice('已从本地项目库移除该项目');
    },
    [refreshRecentList, showNotice]
  );

  // Import from disk JSON into a tracked local project slot (with strict error reporting)
  const handleImportWorkbenchProject = useCallback(
    async (nextProject: CthulhuAbyssProject, fileName?: string) => {
      const nextStorageId = createNewStorageId(nextProject.meta.project_id);
      const saved = await saveProjectRecord({
        storageId: nextStorageId,
        project: nextProject,
        sourceKind: 'file',
        fileName,
      });
      if (!saved.ok) {
        // 即使本地持久化受限，也显式提示错误同时允许当前工作区查看已校验的文件
        setSaveError(saved.error);
        await activateLoadedProject({
          storageId: nextStorageId,
          project: nextProject,
          committedFingerprint: '',
          committedBaseline: null,
          savedAt: null,
          sourceKind: 'file',
          fileName,
          historyLabel: `导入文件：${fileName || nextProject.meta.name}`,
        });
        showNotice(`文件已载入，但同步到本地库失败：${saved.error}`);
        return;
      }

      await activateLoadedProject({
        storageId: nextStorageId,
        project: saved.data.project,
        committedFingerprint: saved.data.committedFingerprint,
        committedBaseline: saved.data.project,
        savedAt: saved.data.savedAt,
        sourceKind: 'file',
        fileName,
        historyLabel: `打开文件：${fileName || nextProject.meta.name}`,
      });
    },
    [activateLoadedProject, showNotice]
  );

  const handleOpenFromDiskText = useCallback(
    async (rawJson: string, fileName: string): Promise<boolean> => {
      const res = importWorkbenchProject(rawJson);
      if (!res.ok || !res.project) {
        setStorageError({
          sourceKey: fileName,
          issues: res.issues,
        });
        showNotice(`打开失败：「${fileName}」存在 ${res.issues.length} 项校验错误`);
        return false;
      }
      await handleImportWorkbenchProject(res.project, fileName);
      if (res.importedFormat === 'ca_contract') {
        const db = res.project.databases;
        const warnCount = res.contractValidation?.warningCount ?? 0;
        const entityTotal =
          (db.characters?.length ?? 0) +
          (db.classes?.length ?? 0) +
          (db.monsters?.length ?? 0) +
          (db.equipments?.length ?? 0) +
          (db.skills?.length ?? 0) +
          (db.buffs?.length ?? 0) +
          (db.items?.length ?? 0) +
          (db.materials?.length ?? 0) +
          (db.chests_and_nodes?.length ?? 0) +
          (db.altars?.length ?? 0) +
          (db.quests?.length ?? 0) +
          (db.encounters?.length ?? 0) +
          (db.shops?.length ?? 0);
        showNotice(
          `已导入 CA 数据契约「${fileName}」：共 ${entityTotal} 条设计数据${
            warnCount > 0 ? `（含 ${warnCount} 条待确认警告，如空宝箱）` : ''
          }`
        );
      } else {
        showNotice(
          `已打开文件「${fileName}」${res.migratedFromLegacy ? `（已从 v${res.migratedFromLegacy} 迁移）` : ''}`
        );
      }
      return true;
    },
    [handleImportWorkbenchProject, showNotice]
  );

  const executeSaveAsDiskFile = useCallback(
    async (projectToSave: CthulhuAbyssProject, suggestedName: string) => {
      const res = await saveProjectToDiskFile(projectToSave, suggestedName);
      if (!res.ok) {
        if (res.cancelled) {
          showNotice('已取消磁盘文件保存');
          return;
        }
        setSaveError(res.error);
        showNotice(`文件保存失败：${res.error}`);
        return;
      }

      // 同步记录关联文件名到本地库
      const saved = await saveProjectRecord({
        storageId,
        project: projectToSave,
        sourceKind: 'file',
        fileName: res.fileName,
      });
      if (saved.ok) {
        setSourceKind('file');
        setLinkedFileName(res.fileName);
        setCommittedBaseline(saved.data.project);
        setCommittedFingerprint(saved.data.committedFingerprint);
        setCommittedDesignDigest(computeDesignDigest(saved.data.project));
        setLastSavedAt(saved.data.savedAt);
        setRecoveryBanner(null);
        await refreshRecentList();
      }
      showNotice(res.note);
    },
    [storageId, refreshRecentList, showNotice]
  );

  const runWithExportWarning = useCallback(
    (
      label: string,
      action: () => Promise<void> | void,
      options?: { includeCaContractCheck?: boolean }
    ) => {
      const issues = collectProjectExportIssues(workbenchProject, options);
      if (issues.length > 0) {
        setPendingExportWarning({ label, issues, action });
        return;
      }
      void action();
    },
    [workbenchProject]
  );

  const handleConfirmForceExport = useCallback(async () => {
    if (!pendingExportWarning || exportWarningBusy) return;
    const { action } = pendingExportWarning;
    setExportWarningBusy(true);
    setPendingExportWarning(null);
    try {
      await action();
    } finally {
      setExportWarningBusy(false);
    }
  }, [pendingExportWarning, exportWarningBusy]);

  const handleSaveAsDiskFile = useCallback(
    async (suggestedName: string) => {
      runWithExportWarning('导出项目文件 (.abyss.json)', () =>
        executeSaveAsDiskFile(workbenchProject, suggestedName)
      );
    },
    [workbenchProject, executeSaveAsDiskFile, runWithExportWarning]
  );

  const handleExportDatabaseJson = useCallback(
    async (suggestedName: string) => {
      runWithExportWarning('导出数据库 JSON', async () => {
        const res = await saveDatabaseToDiskFile(workbenchProject, suggestedName);
        if (!res.ok) {
          if (res.cancelled) {
            showNotice('已取消导出数据库 JSON');
            return;
          }
          showNotice(`数据库 JSON 导出失败：${res.error}`);
          return;
        }
        showNotice(`${res.note}（共 ${res.recordCount ?? 0} 条数据库记录）`);
      });
    },
    [workbenchProject, showNotice, runWithExportWarning]
  );

  const handleUpdateProjectMeta = useCallback(
    (patch: {
      name: string;
      game_title: string;
      project_id: string;
      version: string;
      author: string;
      description: string;
    }) => {
      commitWorkbenchChange(
        (prev) => ({
          ...prev,
          meta: {
            ...prev.meta,
            name: patch.name,
            game_title: patch.game_title,
            project_id: patch.project_id,
            version: patch.version,
            author: patch.author || undefined,
            description: patch.description || undefined,
            updated_at: new Date().toISOString(),
          },
        }),
        { label: '修改项目基本信息', scope: 'meta' }
      );
      showNotice('已更新项目基本信息（未正式保存，支持撤销）');
    },
    [commitWorkbenchChange, showNotice]
  );

  const handleDiscardRecoveryDraft = useCallback(async () => {
    if (!committedBaseline) return;
    await clearRecoveryDraft(storageId);
    setRecoveryBanner(null);
    setAutoSaveStatus({ state: 'idle' });
    setHistory(resetHistoryState(committedBaseline, '还原至上次保存'));
    showNotice('已丢弃未保存草稿并还原至上次正式保存版本');
  }, [committedBaseline, storageId, showNotice]);

  const activeFloor = getActiveFloor(project);
  const validation = useMemo(
    () => validateMagicTowerProject(project, activeFloor.floor_id, workbenchProject.databases),
    [project, activeFloor.floor_id, workbenchProject.databases]
  );

  const workbenchValidation = useMemo(
    () => validateWorkbenchProject(workbenchProject, { includeMapTopology: false }),
    [workbenchProject]
  );

  const unknownFields = useMemo(
    () => auditUnknownFields(workbenchProject),
    [workbenchProject]
  );

  // Pure navigation: switching floor tab does NOT dirty or push undo history
  const handleSelectFloor = (floorId: string) => {
    setHistory((prev) =>
      replacePresentWithoutHistory(prev, {
        ...prev.present,
        map: {
          ...prev.present.map,
          active_floor_id: floorId,
        },
      })
    );
  };

  const handleRequestSwitchTab = useCallback(
    (nextTab: WorkspaceTab) => {
      if (nextTab === activeTab) return;
      if (nextTab !== 'editor' && nextTab !== 'settings') {
        const issues = findFloorIdIssues(workbenchProject);
        if (issues.length > 0) {
          setFloorIdPrompt({
            open: true,
            mode: 'switch_tab',
            targetTab: nextTab,
            issues,
          });
          return;
        }
      }
      setActiveTab(nextTab);
    },
    [activeTab, workbenchProject]
  );

  const handleAutoFixEmptyOrInvalidFloorIds = useCallback(
    (onlyFixInvalidOrEmpty: boolean): CthulhuAbyssProject => {
      const usedIds = new Set<string>();
      const nextFloors = workbenchProject.map.floors.map((fl) => {
        const raw = (fl.floor_id ?? '').trim();
        const isInvalid = !raw || !STANDARD_FLOOR_ID_REGEX.test(raw) || usedIds.has(raw);
        let nextId = raw;
        if (onlyFixInvalidOrEmpty ? isInvalid : !raw || usedIds.has(raw)) {
          const base = `floor_${String(fl.floor_level).padStart(2, '0')}`;
          nextId = base;
          let suffix = 2;
          while (usedIds.has(nextId)) {
            nextId = `${base}_${suffix++}`;
          }
        }
        usedIds.add(nextId);
        return nextId === fl.floor_id ? fl : { ...fl, floor_id: nextId };
      });
      const activeIdx = Math.max(
        0,
        workbenchProject.map.floors.findIndex(
          (f) => f.floor_id === workbenchProject.map.active_floor_id
        )
      );
      const nextProject: CthulhuAbyssProject = {
        ...workbenchProject,
        map: {
          ...workbenchProject.map,
          active_floor_id: nextFloors[activeIdx]?.floor_id ?? nextFloors[0]?.floor_id ?? '',
          floors: nextFloors,
        },
      };
      commitWorkbenchChange(() => nextProject, {
        label: '按层号自动标准化楼层 ID',
        scope: 'map',
      });
      return nextProject;
    },
    [workbenchProject, commitWorkbenchChange]
  );

  const handleAddFloor = (direction: 'above' | 'below') => {
    handleUpdateMapProject(
      (prev) => {
        const next = addFloorRelative(prev, direction);
        const created = getActiveFloor(next);
        showNotice(
          `已在${direction === 'above' ? '上方' : '下方'}新增楼层 ${formatFloorTag(created.floor_level)}（${created.floor_name}）`
        );
        return next;
      },
      { label: direction === 'above' ? '上方新增楼层' : '下方新增楼层', scope: 'map' }
    );
  };

  const handleAddFloorAtLevel = (levelRaw: number) => {
    const level = Math.max(MIN_FLOOR_LEVEL, Math.min(MAX_FLOOR_LEVEL, Math.round(levelRaw)));
    handleUpdateMapProject(
      (prev) => {
        const alreadyExists = prev.floors.some((f) => f.floor_level === level);
        const next = addFloorAtLevel(prev, level);
        const target = getActiveFloor(next);
        showNotice(
          alreadyExists
            ? `已跳转至现有楼层 ${formatFloorTag(target.floor_level)}（${target.floor_name}）`
            : `已新建并切换至 ${formatFloorTag(target.floor_level)}（${target.floor_name}）`
        );
        return next;
      },
      { label: `创建/切换 ${formatFloorTag(level)}`, scope: 'map' }
    );
  };

  const handleDuplicateFloor = () => {
    handleUpdateMapProject(
      (prev) => {
        const next = duplicateActiveFloor(prev);
        const created = getActiveFloor(next);
        showNotice(`已复制生成新楼层 ${formatFloorTag(created.floor_level)}（${created.floor_name}）`);
        return next;
      },
      { label: '复制当前楼层', scope: 'map' }
    );
  };

  const handleDuplicateFloorToLevel = (levelRaw: number) => {
    const level = Math.max(MIN_FLOOR_LEVEL, Math.min(MAX_FLOOR_LEVEL, Math.round(levelRaw)));
    handleUpdateMapProject(
      (prev) => {
        const active = getActiveFloor(prev);
        if (level === active.floor_level) {
          showNotice(`目标层号与当前所在层（${formatFloorTag(level)}）相同`);
          return prev;
        }
        const existed = prev.floors.some((f) => f.floor_level === level);
        const next = duplicateFloorToLevel(prev, level);
        const created = getActiveFloor(next);
        showNotice(
          existed
            ? `已将本层覆盖复制至 ${formatFloorTag(created.floor_level)}（${created.floor_name}）`
            : `已将本层复制并新建至 ${formatFloorTag(created.floor_level)}（${created.floor_name}）`
        );
        return next;
      },
      { label: `复制本层至 ${formatFloorTag(level)}`, scope: 'map' }
    );
  };

  const handleDeleteFloor = (floorId: string) => {
    handleUpdateMapProject(
      (prev) => {
        if (prev.floors.length <= 1) {
          showNotice('至少需保留 1 个楼层，无法继续删除');
          return prev;
        }
        const next = deleteFloor(prev, floorId);
        showNotice('已删除选中楼层并切换至相邻楼层');
        return next;
      },
      { label: '删除楼层', scope: 'map' }
    );
  };

  const handleResizeGrid = (
    floorId: string,
    rows: number,
    cols: number,
    sealPerimeter: boolean
  ) => {
    handleUpdateMapProject(
      (prev) => resizeFloorGrid(prev, floorId, rows, cols, sealPerimeter),
      { label: `调整画板为 ${rows}×${cols}`, scope: 'map' }
    );
  };

  const handleResetProject = async () => {
    const fresh = createDefaultWorkbenchProject();
    const res = await saveProjectRecord({
      storageId,
      project: fresh,
      sourceKind: 'local',
    });
    if (!res.ok) {
      setSaveError(res.error);
      showNotice(`重置保存失败：${res.error}`);
      return;
    }
    await activateLoadedProject({
      storageId,
      project: res.data.project,
      committedFingerprint: res.data.committedFingerprint,
      committedBaseline: res.data.project,
      savedAt: res.data.savedAt,
      sourceKind: 'local',
      historyLabel: '重置默认项目',
    });
    showNotice('已重置为默认工作台项目并保存至本地库');
  };

  const executeExportCurrentFloor = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const floor = getActiveFloor(project);
      const slug = sanitizeIdentifier(project.project_id || 'magic_tower');
      const floorSlug = floor.floor_id || `floor_${floor.floor_level}`;
      const baseName = `${slug}_${floorSlug}_${floor.grid.rows}x${floor.grid.cols}_v${project.map_version}`;

      if (sceneRootRef.current) {
        await exportProjectRootToGLB(sceneRootRef.current, `${baseName}.glb`);
      } else {
        const textures = createDungeonTextures(4);
        const built = buildMagicTowerFromProject(
          project,
          textures,
          floor.floor_id,
          workbenchProject.databases
        );
        try {
          await exportProjectRootToGLB(built.root, `${baseName}.glb`);
        } finally {
          built.dispose();
          textures.dispose();
        }
      }

      const { jsonText, fingerprint } = buildRuntimeExport(
        project,
        floor.floor_id,
        workbenchProject.databases
      );
      triggerJsonDownload(`${baseName}.runtime.json`, jsonText);

      showNotice(
        `已导出 ${formatFloorTag(floor.floor_level)} 的 .glb + .runtime.json（哈希 ${fingerprint}）`
      );
    } finally {
      setExporting(false);
    }
  };

  const handleExportCurrentFloor = () => {
    if (exporting) return;
    const floor = getActiveFloor(project);
    runWithExportWarning(
      `导出 ${formatFloorTag(floor.floor_level)} GLB + JSON`,
      executeExportCurrentFloor
    );
  };

  const executeExportAllFloors = async (customPrefix?: string) => {
    if (exporting) return;
    setExporting(true);
    const textures = createDungeonTextures(4);
    try {
      const slug = sanitizeIdentifier(project.project_id || 'magic_tower');
      const cleanedPrefix = (customPrefix ?? '').trim().replace(/[\\/:*?"<>|]+/g, '_');
      for (const floor of project.floors) {
        const floorSlug = floor.floor_id || `floor_${floor.floor_level}`;
        const baseName = cleanedPrefix
          ? `${cleanedPrefix}_${floorSlug}`
          : `${slug}_${floorSlug}_${floor.grid.rows}x${floor.grid.cols}_v${project.map_version}`;
        const built = buildMagicTowerFromProject(
          project,
          textures,
          floor.floor_id,
          workbenchProject.databases
        );
        try {
          await exportProjectRootToGLB(built.root, `${baseName}.glb`);
        } finally {
          built.dispose();
        }
        const { jsonText } = buildRuntimeExport(
          project,
          floor.floor_id,
          workbenchProject.databases
        );
        triggerJsonDownload(`${baseName}.runtime.json`, jsonText);
        await new Promise((resolve) => setTimeout(resolve, 180));
      }
      showNotice(`已批量导出全部 ${project.floors.length} 层地图的 .glb + .runtime.json`);
    } finally {
      textures.dispose();
      setExporting(false);
    }
  };

  const handleExportAllFloors = () => {
    if (exporting) return;
    runWithExportWarning(
      `批量导出全部 ${project.floors.length} 层 GLB + JSON`,
      () => executeExportAllFloors()
    );
  };

  const handleExportProjectGlbAndJson = (filePrefix: string) => {
    if (exporting) return;
    runWithExportWarning(
      `导出项目 GLB + JSON (${project.floors.length} 层)`,
      () => executeExportAllFloors(filePrefix)
    );
  };

  return (
    <div className="w-full h-screen @container wb-shell flex flex-col bg-wb-bg text-wb-ink overflow-hidden">
        {/* Strict 3-Zone Top Bar Contract */}
        <header className="flex items-center justify-between gap-4 @[1200px]:gap-7 px-4 @[1200px]:px-6 h-14 border-b border-wb-border bg-wb-bar shrink-0">
          <span className="text-base font-bold tracking-tight text-wb-ink-strong whitespace-nowrap shrink-0">
            克苏鲁深渊工作台
          </span>

          <nav className="flex-1 min-w-0 flex items-center gap-3.5 @[1240px]:gap-5 text-[13px] @[1240px]:text-sm font-medium overflow-x-auto">
            {(
              [
                ['editor', '地图编辑'],
                ['database', '数据库'],
                ['viewport3d', '3D 预览'],
                ['puzzle', '迷宫谜题'],
                ['systems', '遭遇与资源'],
                [
                  'dsh',
                  collabState.batches.some((b) => b.items.some((i) => i.decision === 'pending'))
                    ? `DSH 协作 (${collabState.batches.reduce(
                        (acc, b) => acc + b.items.filter((i) => i.decision === 'pending').length,
                        0
                      )})`
                    : 'DSH 协作',
                ],
                ['schema', '数据契约'],
                ['godot', 'Godot 导出'],
                ['settings', '设置'],
              ] as Array<[WorkspaceTab, string]>
            ).map(([id, label]) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleRequestSwitchTab(id)}
                  className={`py-1 transition-colors border-b-2 cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-wb-accent-text border-wb-accent font-semibold'
                      : 'text-wb-muted border-transparent hover:text-wb-ink-strong'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden @[1180px]:inline text-xs font-mono-tabular text-wb-muted whitespace-nowrap shrink-0">
              {formatFloorTag(activeFloor.floor_level)} · {project.floors.length} 层 · v{workbenchProject.schema_version}
            </span>
            <button
              type="button"
              onClick={handleExportCurrentFloor}
              disabled={exporting}
              className="px-3.5 @[1200px]:px-4 py-2 text-xs font-semibold text-wb-accent-fg bg-wb-accent hover:bg-wb-accent-hover disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {exporting ? '正在导出...' : `导出 ${formatFloorTag(activeFloor.floor_level)} GLB + JSON`}
            </button>
          </div>
        </header>

        {/* Batch 2: Unified Project Lifecycle + Undo/Redo Bar */}
        <WorkbenchProjectBar
          project={workbenchProject}
          storageId={storageId}
          linkedFileName={linkedFileName}
          isDirty={isDirty}
          saving={saving}
          lastSavedAt={lastSavedAt}
          saveError={saveError}
          autoSaveStatus={autoSaveStatus}
          canUndo={canUndo(history)}
          canRedo={canRedo(history)}
          undoLabel={history.presentMeta.label}
          redoLabel={history.future[0]?.label}
          undoCount={history.past.length}
          redoCount={history.future.length}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onSave={() => void handleSaveProject()}
          onOpenModal={(tab) => setProjectModal({ open: true, tab })}
          onGoToExportSettings={() => handleRequestSwitchTab('settings')}
        />

        {storageError && (
          <div className="bg-wb-danger-soft border-b border-wb-danger-border px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-wb-danger-text shrink-0">
            <div className="space-y-0.5">
              <div className="font-semibold">
                数据源 ({storageError.sourceKey}) 校验未通过，已暂停自动写入以免覆盖原数据：
              </div>
              <div className="opacity-90 font-mono-tabular">
                {storageError.issues.slice(0, 2).map((i) => `[${i.path}] ${i.title}: ${i.detail}`).join(' ｜ ')}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStorageError(null)}
                className="px-3 py-1.5 rounded border border-wb-danger-border bg-wb-panel hover:bg-wb-hover text-wb-danger-text cursor-pointer whitespace-nowrap"
              >
                关闭提示
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                放弃异常缓存并启用默认项目
              </button>
            </div>
          </div>
        )}

        {recoveryBanner && !storageError && (
          <div className="bg-wb-accent-soft border-b border-wb-accent-border px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-wb-ink shrink-0">
            <div>
              <span className="font-semibold text-wb-accent-text">已恢复上次未保存的工作：</span>
              <span className="text-wb-ink-2">
                草稿保存于 {new Date(recoveryBanner.updatedAt).toLocaleString('zh-CN', { hour12: false })}
                （最后操作：{recoveryBanner.label}）。
              </span>
            </div>
            <div className="flex items-center gap-2">
              {recoveryBanner.canRevertToSaved && (
                <button
                  type="button"
                  onClick={() => void handleDiscardRecoveryDraft()}
                  className="px-2.5 py-1 rounded border border-wb-accent-border bg-wb-panel hover:bg-wb-hover text-wb-ink cursor-pointer whitespace-nowrap"
                >
                  丢弃草稿并还原上次保存
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleSaveProject()}
                className="px-3 py-1 rounded bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg font-semibold cursor-pointer whitespace-nowrap"
              >
                立即正式保存
              </button>
              <button
                type="button"
                onClick={() => setRecoveryBanner(null)}
                className="px-2.5 py-1 rounded text-wb-accent-text hover:text-wb-ink-strong cursor-pointer whitespace-nowrap"
              >
                继续编辑
              </button>
            </div>
          </div>
        )}

        <main className="relative flex-1 min-h-0 overflow-hidden">
          {activeTab === 'editor' && (
            <GridEditorView
              project={project}
              workbenchProject={workbenchProject}
              unknownFieldsCount={unknownFields.length}
              validation={validation}
              externalMapFocus={mapFocusTarget}
              onUpdateProject={handleUpdateMapProject}
              onCommitWorkbenchChange={commitWorkbenchChange}
              onSelectFloor={handleSelectFloor}
              onAddFloor={handleAddFloor}
              onAddFloorAtLevel={handleAddFloorAtLevel}
              onDuplicateFloor={handleDuplicateFloor}
              onDuplicateFloorToLevel={handleDuplicateFloorToLevel}
              onDeleteFloor={handleDeleteFloor}
              onResizeGrid={handleResizeGrid}
              onResetProject={() => setConfirmResetOpen(true)}
              onJumpToPuzzleWorkspace={(subTab: PuzzleWorkspaceSubTab, targetId?: string) => {
                setPuzzleWorkspaceJump({ subTab, targetId, nonce: Date.now() });
                handleRequestSwitchTab('puzzle');
              }}
              onNotice={showNotice}
            />
          )}
          {activeTab === 'puzzle' && (
            <MazePuzzleWorkspaceView
              project={workbenchProject}
              externalJumpTarget={puzzleWorkspaceJump}
              onCommitWorkbenchChange={commitWorkbenchChange}
              onJumpToMapFocus={(focus) => {
                if (focus.floorId) {
                  handleSelectFloor(focus.floorId);
                }
                setMapFocusTarget({ ...focus, nonce: Date.now() });
                setActiveTab('editor');
              }}
              onNotice={showNotice}
            />
          )}
          {activeTab === 'database' && (
            <DatabaseWorkspaceView
              project={workbenchProject}
              validation={workbenchValidation}
              externalJumpTarget={dbJumpTarget}
              onCommitWorkbenchChange={commitWorkbenchChange}
              onJumpToMapFloor={(floorId) => {
                handleSelectFloor(floorId);
                setActiveTab('editor');
              }}
              onNotice={showNotice}
            />
          )}
          {activeTab === 'systems' && (
            <SystemsWorkspaceView
              project={workbenchProject}
              validation={workbenchValidation}
              onCommitWorkbenchChange={commitWorkbenchChange}
              onJumpToDatabaseEntity={(collection, id) => {
                setDbJumpTarget({ collection, id, nonce: Date.now() });
                setActiveTab('database');
              }}
              onJumpToMapFloor={(floorId) => {
                handleSelectFloor(floorId);
                setActiveTab('editor');
              }}
              onNotice={showNotice}
            />
          )}
          {activeTab === 'dsh' && (
            <DshCollaborationView
              project={workbenchProject}
              officialFingerprint={officialFingerprint}
              batches={collabState.batches}
              auditLogs={collabState.auditLogs}
              stagedExports={collabState.stagedExports}
              authorizedIntegrations={collabState.authorizedIntegrations}
              onUpdateBatches={handleUpdateDshBatches}
              onApproveCommit={handleApproveDshCommit}
              onJumpToGodotExport={() => setActiveTab('godot')}
              onRequestExportWithCheck={runWithExportWarning}
              onNotice={showNotice}
            />
          )}
          {activeTab === 'viewport3d' && (
            <MagicTowerViewport
              project={project}
              databases={workbenchProject.databases}
              theme={uiSettings.theme}
              onSelectFloor={handleSelectFloor}
              onExportSuccess={showNotice}
              onRequestExportWithCheck={runWithExportWarning}
              sceneRootRef={sceneRootRef}
            />
          )}
          {activeTab === 'schema' && (
            <SchemaContractView
              project={project}
              workbenchProject={workbenchProject}
              workbenchValidation={workbenchValidation}
              unknownFields={unknownFields}
              onRequestExportWithCheck={runWithExportWarning}
            />
          )}
          {activeTab === 'godot' && (
            <GodotExportView
              project={project}
              workbenchProject={workbenchProject}
              validation={validation}
              stagedExports={collabState.stagedExports}
              authorizedIntegrations={collabState.authorizedIntegrations}
              onRecordStagedExport={handleRecordStagedExport}
              onRecordAuthorizedIntegration={handleRecordAuthorizedIntegration}
              onExportCurrentFloor={handleExportCurrentFloor}
              onExportAllFloors={handleExportAllFloors}
              onRequestExportWithCheck={runWithExportWarning}
              onNotice={showNotice}
              exporting={exporting}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsWorkspaceView
              settings={uiSettings}
              workbenchProject={workbenchProject}
              exporting={exporting}
              onUpdateSettings={handleUpdateUiSettings}
              onExportProjectJson={handleSaveAsDiskFile}
              onExportProjectGlbAndJson={handleExportProjectGlbAndJson}
              onExportDatabaseJson={handleExportDatabaseJson}
            />
          )}

          {notice && (
            <div className="pointer-events-none absolute bottom-6 right-6 z-30 bg-wb-panel border border-wb-accent-border text-wb-ink-strong text-xs font-medium px-4 py-2.5 rounded-lg shadow-xl">
              {notice}
            </div>
          )}
        </main>

        <ProjectManagerModal
          open={projectModal.open}
          initialTab={projectModal.tab}
          project={workbenchProject}
          storageId={storageId}
          sourceKind={sourceKind}
          linkedFileName={linkedFileName}
          committedFingerprint={committedFingerprint}
          lastSavedAt={lastSavedAt}
          isDirty={isDirty}
          recentProjects={recentProjects}
          recentLoadError={recentLoadError}
          onClose={() => setProjectModal((prev) => ({ ...prev, open: false }))}
          onCreateNewProject={handleCreateNewProject}
          onOpenRecentProject={handleOpenRecentProject}
          onDeleteRecentProject={handleDeleteRecentProject}
          onOpenFromDiskText={handleOpenFromDiskText}
          onSaveCurrentBeforeSwitch={handleSaveProject}
          onUpdateProjectMeta={handleUpdateProjectMeta}
        />

        {floorIdPrompt?.open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-wb-backdrop p-4">
            <div className="w-full max-w-lg rounded-xl border border-wb-accent-border bg-wb-panel shadow-2xl overflow-hidden text-xs">
              <div className="px-5 py-3.5 border-b border-wb-border bg-wb-bar flex items-center justify-between">
                <h3 className="text-sm font-semibold text-wb-accent-text">
                  楼层 ID (floor_id) 未填写或格式不标准
                </h3>
                <span className="text-[11px] font-mono-tabular text-wb-muted">
                  {floorIdPrompt.issues.length} 项提示
                </span>
              </div>

              <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
                <p className="text-wb-ink-2 leading-relaxed">
                  {floorIdPrompt.mode === 'switch_tab'
                    ? '检测到以下楼层的 floor_id 为空、重复或未按标准命名（小写字母开头，仅含小写字母、数字和下划线，如 floor_01）。切换模块前建议先填写规范，以免影响跨楼层引用或导出。'
                    : '保存项目时检测到以下楼层的 floor_id 为空、重复或未按标准命名。为空或重复会导致持久化校验与重新载入失败。'}
                </p>

                <div className="space-y-1.5">
                  {floorIdPrompt.issues.map((issue) => (
                    <div
                      key={`${issue.floorIndex}_${issue.floorLevel}`}
                      className="rounded-lg border border-wb-border bg-wb-well px-3 py-2 space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-wb-ink-strong">
                          {formatFloorTag(issue.floorLevel)} · {issue.floorName || '未命名楼层'}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular ${
                            issue.kind === 'nonstandard'
                              ? 'bg-wb-accent-soft text-wb-accent-text'
                              : 'bg-wb-danger-soft text-wb-danger-text'
                          }`}
                        >
                          {issue.kind === 'empty'
                            ? '未填写'
                            : issue.kind === 'duplicate'
                            ? 'ID 重复'
                            : '非标准格式'}
                        </span>
                      </div>
                      <p className="text-[11px] text-wb-muted">{issue.reason}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5 border-t border-wb-border bg-wb-bar">
                <button
                  type="button"
                  onClick={() => {
                    const first = floorIdPrompt.issues[0];
                    if (first) {
                      const targetFloor = workbenchProject.map.floors[first.floorIndex];
                      if (targetFloor) {
                        handleSelectFloor(targetFloor.floor_id);
                      }
                    }
                    setActiveTab('editor');
                    setFloorIdPrompt(null);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg font-semibold cursor-pointer"
                >
                  返回地图编辑填写
                </button>

                {floorIdPrompt.mode === 'switch_tab' && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = floorIdPrompt.targetTab;
                      setFloorIdPrompt(null);
                      setActiveTab(target);
                    }}
                    className="px-3.5 py-1.5 rounded-lg border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-wb-ink cursor-pointer"
                  >
                    暂不修改，继续切换
                  </button>
                )}

                {floorIdPrompt.mode !== 'switch_tab' &&
                  floorIdPrompt.issues.every((i) => i.kind === 'nonstandard') && (
                    <button
                      type="button"
                      onClick={() => {
                        const prompt = floorIdPrompt;
                        setFloorIdPrompt(null);
                        if (prompt.mode === 'save_local') {
                          void executeSaveProjectRecord(workbenchProject);
                        } else if (prompt.mode === 'save_disk') {
                          void executeSaveAsDiskFile(workbenchProject, prompt.suggestedName);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-lg border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-wb-ink cursor-pointer"
                    >
                      仍要保存
                    </button>
                  )}

                {floorIdPrompt.mode !== 'switch_tab' &&
                  floorIdPrompt.issues.some((i) => i.kind === 'empty' || i.kind === 'duplicate') && (
                    <button
                      type="button"
                      onClick={() => {
                        const prompt = floorIdPrompt;
                        const fixed = handleAutoFixEmptyOrInvalidFloorIds(false);
                        setFloorIdPrompt(null);
                        if (prompt.mode === 'save_local') {
                          void executeSaveProjectRecord(fixed);
                        } else if (prompt.mode === 'save_disk') {
                          void executeSaveAsDiskFile(fixed, prompt.suggestedName);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-lg border border-wb-info-border bg-wb-info-soft hover:bg-wb-hover-strong text-wb-info-text cursor-pointer"
                    >
                      按层号填入标准 ID 并保存
                    </button>
                  )}
              </div>
            </div>
          </div>
        )}

        <ExportWarningModal
          open={Boolean(pendingExportWarning)}
          exportLabel={pendingExportWarning?.label ?? ''}
          issues={pendingExportWarning?.issues ?? []}
          busy={exportWarningBusy}
          onCancel={() => {
            setPendingExportWarning(null);
            showNotice('已取消导出，请修正提示问题后重试');
          }}
          onForceExport={() => void handleConfirmForceExport()}
        />

        <ConfirmActionModal
          open={confirmResetOpen}
          title="确认放弃异常缓存并重置为默认项目？"
          description="即将用默认示例项目覆盖当前本地存储中的项目记录。"
          consequences={[
            '当前本地缓存中的所有地图、数据库与未导出改动将被重置。',
            '此操作会立即写入本地项目库并清空当前撤销/重做历史。',
          ]}
          confirmLabel="确认重置默认项目"
          onCancel={() => setConfirmResetOpen(false)}
          onConfirm={() => {
            setConfirmResetOpen(false);
            void handleResetProject();
          }}
        />
    </div>
  );
}


