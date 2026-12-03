import React from 'react';
import {
  AlertCircle,
  CopyPlus,
  FilePlus2,
  FolderOpen,
  Info,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';
import { CthulhuAbyssProject } from '../workbench';

export type ProjectModalTab = 'recent' | 'new' | 'saveas' | 'info';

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
}

function formatClock(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('zh-CN', { hour12: false });
}

export const WorkbenchProjectBar: React.FC<WorkbenchProjectBarProps> = ({
  project,
  storageId,
  linkedFileName,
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
}) => {
  const savedClock = formatClock(lastSavedAt);
  const draftClock = autoSaveStatus.state === 'saved' ? formatClock(autoSaveStatus.updatedAt) : '';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-1.5 min-h-[42px] bg-[#0a0d14] border-b border-white/10 text-xs shrink-0">
      {/* Left: Project Identity + Storage Location + Dirty & Auto-save Status */}
      <div className="flex flex-wrap items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onOpenModal('info')}
          title="查看或编辑项目基本信息"
          className="flex items-center gap-1.5 text-slate-100 hover:text-amber-300 font-semibold truncate max-w-[240px] cursor-pointer"
        >
          <span className="truncate">{project.meta.name || project.meta.project_id}</span>
        </button>

        <span className="hidden md:inline font-mono-tabular text-[11px] text-slate-400 whitespace-nowrap">
          {project.meta.project_id} · v{project.meta.version} · 存储:{' '}
          {linkedFileName ? `${linkedFileName} (${storageId})` : storageId}
        </span>

        <span className="text-slate-700" aria-hidden="true">
          |
        </span>

        {saveError ? (
          <span className="flex items-center gap-1.5 text-rose-300 font-medium">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
            <span className="truncate max-w-[320px]" title={saveError}>
              保存失败：{saveError}
            </span>
          </span>
        ) : isDirty ? (
          <span className="flex items-center gap-1.5 text-amber-300 font-medium whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
            <span>未保存</span>
            {autoSaveStatus.state === 'saving' && (
              <span className="text-slate-400 font-normal">· 自动保存草稿中...</span>
            )}
            {autoSaveStatus.state === 'saved' && (
              <span className="text-slate-400 font-normal font-mono-tabular">
                · 草稿已自动暂存 {draftClock}
              </span>
            )}
            {autoSaveStatus.state === 'error' && (
              <span className="text-rose-300 font-normal" title={autoSaveStatus.message}>
                · 自动保存失败：{autoSaveStatus.message}
              </span>
            )}
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-emerald-300/90 font-medium whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            <span className="font-mono-tabular">
              {savedClock ? `已保存 (${savedClock})` : '已同步本地库'}
            </span>
          </span>
        )}
      </div>

      {/* Right: Undo/Redo + Project Lifecycle Actions */}
      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        <div className="flex items-center gap-1 mr-1 pr-2 border-r border-white/10">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title={canUndo ? `撤销 (Ctrl+Z)：${undoLabel}` : '无可撤销操作'}
            className="flex items-center gap-1 px-2 py-1 rounded border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed text-slate-200 cursor-pointer whitespace-nowrap"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>撤销{undoCount > 0 ? ` (${undoCount})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title={canRedo ? `重做 (Ctrl+Y)：${redoLabel}` : '无可重做操作'}
            className="flex items-center gap-1 px-2 py-1 rounded border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed text-slate-200 cursor-pointer whitespace-nowrap"
          >
            <Redo2 className="w-3.5 h-3.5" />
            <span>重做{redoCount > 0 ? ` (${redoCount})` : ''}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenModal('new')}
          className="flex items-center gap-1 px-2.5 py-1 rounded border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer whitespace-nowrap"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          <span>新建</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenModal('recent')}
          className="flex items-center gap-1 px-2.5 py-1 rounded border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer whitespace-nowrap"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>打开 / 最近</span>
        </button>

        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          title="保存项目到本地库 (Ctrl+S)"
          className={`flex items-center gap-1 px-2.5 py-1 rounded border font-medium cursor-pointer whitespace-nowrap disabled:opacity-60 ${
            isDirty
              ? 'border-amber-400/60 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200'
              : 'border-white/10 bg-white/5 hover:bg-white/10 text-slate-200'
          }`}
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? '保存中...' : '保存'}</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenModal('saveas')}
          className="flex items-center gap-1 px-2.5 py-1 rounded border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer whitespace-nowrap"
        >
          <CopyPlus className="w-3.5 h-3.5" />
          <span>另存为</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenModal('info')}
          className="flex items-center gap-1 px-2.5 py-1 rounded border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer whitespace-nowrap"
        >
          <Info className="w-3.5 h-3.5" />
          <span>项目信息</span>
        </button>
      </div>
    </div>
  );
};
