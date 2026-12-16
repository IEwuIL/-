import React from 'react';
import {
  AlertCircle,
  Download,
  FilePlus2,
  FolderOpen,
  Info,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';
import { CthulhuAbyssProject } from '../workbench';

export type ProjectModalTab = 'new' | 'recent' | 'info';

export type AutoSaveStatus =
  | { state: 'idle' }
  | { state: 'saving' }
  | { state: 'saved'; updatedAt: string }
  | { state: 'error'; message: string };

interface WorkbenchProjectBarProps {
  project: CthulhuAbyssProject;
  storageId: string;
  linkedFileName?: string;
  isDirty: boolean;
  saving: boolean;
  lastSavedAt: string | null;
  saveError: string | null;
  autoSaveStatus: AutoSaveStatus;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string;
  redoLabel?: string;
  undoCount: number;
  redoCount: number;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onOpenModal: (tab: ProjectModalTab) => void;
  onGoToExportSettings: () => void;
}

function formatClock(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('zh-CN', { hour12: false });
}

export const WorkbenchProjectBar: React.FC<WorkbenchProjectBarProps> = ({
  project,
  isDirty,
  saving,
  lastSavedAt,
  saveError,
  autoSaveStatus,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  undoCount,
  redoCount,
  onUndo,
  onRedo,
  onSave,
  onOpenModal,
  onGoToExportSettings,
}) => {
  const savedClock = formatClock(lastSavedAt);
  const draftClock = autoSaveStatus.state === 'saved' ? formatClock(autoSaveStatus.updatedAt) : '';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 @[1200px]:px-6 py-1.5 min-h-[2.625rem] bg-wb-well border-b border-wb-border text-xs shrink-0">
      {/* Left: Project Identity + Dirty & Auto-save Status */}
      <div className="flex flex-wrap items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onOpenModal('info')}
          title="查看或编辑项目基本信息"
          className="flex items-center gap-1.5 text-wb-ink-strong hover:text-wb-accent-text font-semibold truncate max-w-[15rem] cursor-pointer"
        >
          <span className="truncate">{project.meta.name || project.meta.project_id}</span>
        </button>

        <span className="hidden @[900px]:inline font-mono-tabular text-[11px] text-wb-muted whitespace-nowrap">
          {project.meta.project_id} · v{project.meta.version}
        </span>

        <span className="text-wb-border-strong" aria-hidden="true">
          |
        </span>

        {saveError ? (
          <span className="flex items-center gap-1.5 text-wb-danger-text font-medium">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-wb-danger-text" />
            <span className="truncate max-w-[20rem]" title={saveError}>
              保存失败：{saveError}
            </span>
          </span>
        ) : isDirty ? (
          <span className="flex items-center gap-1.5 text-wb-accent-text font-medium whitespace-nowrap">
            <span className="w-2 h-2 rounded-sm bg-wb-accent shrink-0" />
            <span>未保存</span>
            {autoSaveStatus.state === 'saving' && (
              <span className="text-wb-muted font-normal">· 自动保存草稿中...</span>
            )}
            {autoSaveStatus.state === 'saved' && (
              <span className="text-wb-muted font-normal font-mono-tabular">
                · 草稿已自动暂存 {draftClock}
              </span>
            )}
            {autoSaveStatus.state === 'error' && (
              <span className="text-wb-danger-text font-normal" title={autoSaveStatus.message}>
                · 自动保存失败：{autoSaveStatus.message}
              </span>
            )}
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-wb-ok-text font-medium whitespace-nowrap">
            <span className="w-2 h-2 rounded-sm bg-emerald-600 shrink-0" />
            <span className="font-mono-tabular">
              {savedClock ? `已保存 (${savedClock})` : '已同步本地库'}
            </span>
          </span>
        )}
      </div>

      {/* Right: Undo/Redo + Project Lifecycle Actions */}
      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        <div className="flex items-center gap-1 mr-1 pr-2 border-r border-wb-border">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title={canUndo ? `撤销 (Ctrl+Z)：${undoLabel}` : '无可撤销操作'}
            className="flex items-center gap-1 px-2 py-1 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong disabled:opacity-35 disabled:cursor-not-allowed text-wb-ink cursor-pointer whitespace-nowrap"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>撤销{undoCount > 0 ? ` (${undoCount})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title={canRedo ? `重做 (Ctrl+Y)：${redoLabel}` : '无可重做操作'}
            className="flex items-center gap-1 px-2 py-1 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong disabled:opacity-35 disabled:cursor-not-allowed text-wb-ink cursor-pointer whitespace-nowrap"
          >
            <Redo2 className="w-3.5 h-3.5" />
            <span>重做{redoCount > 0 ? ` (${redoCount})` : ''}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenModal('new')}
          className="flex items-center gap-1 px-2.5 py-1 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-wb-ink cursor-pointer whitespace-nowrap"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          <span>新建项目</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenModal('recent')}
          className="flex items-center gap-1 px-2.5 py-1 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-wb-ink cursor-pointer whitespace-nowrap"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>打开/最近</span>
        </button>

        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          title="保存项目到本地库 (Ctrl+S)"
          className={`flex items-center gap-1 px-2.5 py-1 rounded border font-medium cursor-pointer whitespace-nowrap disabled:opacity-60 ${
            isDirty
              ? 'border-wb-accent-border bg-wb-accent-soft hover:bg-wb-hover-strong text-wb-accent-text'
              : 'border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-wb-ink'
          }`}
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? '保存中...' : '保存'}</span>
        </button>

        <button
          type="button"
          onClick={onGoToExportSettings}
          className="flex items-center gap-1 px-2.5 py-1 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-wb-ink cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>导出</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenModal('info')}
          className="flex items-center gap-1 px-2.5 py-1 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-wb-ink cursor-pointer whitespace-nowrap"
        >
          <Info className="w-3.5 h-3.5" />
          <span>项目信息</span>
        </button>
      </div>
    </div>
  );
};
