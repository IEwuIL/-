import { CthulhuAbyssProject } from './types';

export type HistoryChangeScope = 'map' | 'meta' | 'database' | 'project';

export interface HistoryChangeMeta {
  label: string;
  scope?: HistoryChangeScope;
  /** 同一个 coalesceKey 且在时间窗口内的连续修改会合并成一条历史记录（如单次鼠标拖拽刷格、连续输入标题） */
  coalesceKey?: string;
  coalesceWindowMs?: number;
}

export interface HistoryEntry {
  snapshot: CthulhuAbyssProject;
  label: string;
  scope: HistoryChangeScope;
  timestamp: number;
  coalesceKey?: string;
}

export interface WorkbenchHistoryState {
  past: HistoryEntry[];
  present: CthulhuAbyssProject;
  presentMeta: {
    label: string;
    scope: HistoryChangeScope;
    timestamp: number;
    coalesceKey?: string;
  };
  future: HistoryEntry[];
  maxEntries: number;
}

export const DEFAULT_HISTORY_MAX_ENTRIES = 60;
const DEFAULT_COALESCE_WINDOW_MS = 1200;

export function createHistoryState(
  initialProject: CthulhuAbyssProject,
  label = '初始状态',
  maxEntries = DEFAULT_HISTORY_MAX_ENTRIES
): WorkbenchHistoryState {
  return {
    past: [],
    present: initialProject,
    presentMeta: {
      label,
      scope: 'project',
      timestamp: Date.now(),
    },
    future: [],
    maxEntries,
  };
}

export function resetHistoryState(
  project: CthulhuAbyssProject,
  label = '载入项目',
  maxEntries = DEFAULT_HISTORY_MAX_ENTRIES
): WorkbenchHistoryState {
  return createHistoryState(project, label, maxEntries);
}

/**
 * 仅替换当前状态快照而不产生撤销记录，也不会清空历史栈。
 * 适用于纯视图导航（例如切换当前选中楼层 active_floor_id）。
 */
export function replacePresentWithoutHistory(
  state: WorkbenchHistoryState,
  nextProject: CthulhuAbyssProject
): WorkbenchHistoryState {
  if (nextProject === state.present) return state;
  return {
    ...state,
    present: nextProject,
  };
}

export function pushHistoryChange(
  state: WorkbenchHistoryState,
  nextProject: CthulhuAbyssProject,
  meta: HistoryChangeMeta
): WorkbenchHistoryState {
  if (nextProject === state.present) return state;

  const now = Date.now();
  const scope: HistoryChangeScope = meta.scope ?? 'project';
  const windowMs = meta.coalesceWindowMs ?? DEFAULT_COALESCE_WINDOW_MS;

  const canCoalesce =
    Boolean(meta.coalesceKey) &&
    state.presentMeta.coalesceKey === meta.coalesceKey &&
    now - state.presentMeta.timestamp <= windowMs &&
    state.past.length > 0;

  if (canCoalesce) {
    return {
      ...state,
      present: nextProject,
      presentMeta: {
        label: meta.label,
        scope,
        timestamp: now,
        coalesceKey: meta.coalesceKey,
      },
      future: [],
    };
  }

  const entry: HistoryEntry = {
    snapshot: state.present,
    label: meta.label,
    scope,
    timestamp: state.presentMeta.timestamp,
    coalesceKey: state.presentMeta.coalesceKey,
  };

  const nextPast =
    state.past.length >= state.maxEntries
      ? [...state.past.slice(state.past.length - state.maxEntries + 1), entry]
      : [...state.past, entry];

  return {
    ...state,
    past: nextPast,
    present: nextProject,
    presentMeta: {
      label: meta.label,
      scope,
      timestamp: now,
      coalesceKey: meta.coalesceKey,
    },
    future: [],
  };
}

export function undoHistory(state: WorkbenchHistoryState): WorkbenchHistoryState {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  const remainingPast = state.past.slice(0, -1);

  const redoEntry: HistoryEntry = {
    snapshot: state.present,
    label: state.presentMeta.label,
    scope: state.presentMeta.scope,
    timestamp: state.presentMeta.timestamp,
  };

  return {
    ...state,
    past: remainingPast,
    present: previous.snapshot,
    presentMeta: {
      label: previous.label,
      scope: previous.scope,
      timestamp: previous.timestamp,
    },
    future: [redoEntry, ...state.future].slice(0, state.maxEntries),
  };
}

export function redoHistory(state: WorkbenchHistoryState): WorkbenchHistoryState {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  const remainingFuture = state.future.slice(1);

  const undoEntry: HistoryEntry = {
    snapshot: state.present,
    label: state.presentMeta.label,
    scope: state.presentMeta.scope,
    timestamp: state.presentMeta.timestamp,
  };

  return {
    ...state,
    past: [...state.past, undoEntry].slice(-state.maxEntries),
    present: next.snapshot,
    presentMeta: {
      label: next.label,
      scope: next.scope,
      timestamp: next.timestamp,
    },
    future: remainingFuture,
  };
}

export function canUndo(state: WorkbenchHistoryState): boolean {
  return state.past.length > 0;
}

export function canRedo(state: WorkbenchHistoryState): boolean {
  return state.future.length > 0;
}
