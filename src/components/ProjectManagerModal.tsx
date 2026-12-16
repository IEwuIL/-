import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FilePlus2,
  FolderOpen,
  Info,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MAX_GRID_DIM, MIN_GRID_DIM, sanitizeIdentifier } from '../schema/magicTowerSchema';
import {
  CthulhuAbyssProject,
  RecentProjectSummary,
} from '../workbench';
import { ProjectModalTab } from './WorkbenchProjectBar';
import { ConfirmActionModal } from './ConfirmActionModal';

interface ProjectManagerModalProps {
  open: boolean;
  initialTab: ProjectModalTab;
  project: CthulhuAbyssProject;
  storageId: string;
  sourceKind: 'local' | 'file';
  linkedFileName?: string;
  committedFingerprint: string;
  lastSavedAt: string | null;
  isDirty: boolean;
  recentProjects: RecentProjectSummary[];
  recentLoadError: string | null;
  onClose: () => void;
  onCreateNewProject: (params: {
    mode: 'blank' | 'classic_demo';
    name: string;
    gameTitle: string;
    projectId: string;
    rows: number;
    cols: number;
  }) => Promise<void>;
  onOpenRecentProject: (targetStorageId: string) => Promise<void>;
  onDeleteRecentProject: (targetStorageId: string) => Promise<void>;
  onOpenFromDiskText: (rawJson: string, fileName: string) => Promise<boolean>;
  onSaveCurrentBeforeSwitch: () => Promise<boolean>;
  onUpdateProjectMeta: (patch: {
    name: string;
    game_title: string;
    project_id: string;
    version: string;
    author: string;
    description: string;
  }) => void;
}

type PendingLeaveAction =
  | { type: 'new' }
  | { type: 'open_recent'; storageId: string; name: string }
  | { type: 'open_file'; rawJson: string; fileName: string };

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '未保存';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-CN', { hour12: false });
}

export const ProjectManagerModal: React.FC<ProjectManagerModalProps> = ({
  open,
  initialTab,
  project,
  storageId,
  sourceKind,
  linkedFileName,
  committedFingerprint,
  lastSavedAt,
  isDirty,
  recentProjects,
  recentLoadError,
  onClose,
  onCreateNewProject,
  onOpenRecentProject,
  onDeleteRecentProject,
  onOpenFromDiskText,
  onSaveCurrentBeforeSwitch,
  onUpdateProjectMeta,
}) => {
  const [tab, setTab] = useState<ProjectModalTab>(initialTab);
  const [pendingAction, setPendingAction] = useState<PendingLeaveAction | null>(null);
  const [confirmDeleteRecent, setConfirmDeleteRecent] = useState<{
    storageId: string;
    name: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  // New project form
  const [newName, setNewName] = useState('克苏鲁深渊 · 新迷宫');
  const [newGameTitle, setNewGameTitle] = useState('克苏鲁深渊');
  const [newProjectId, setNewProjectId] = useState('cthulhu_abyss_new');
  const [newMode, setNewMode] = useState<'blank' | 'classic_demo'>('blank');
  const [newDim, setNewDim] = useState<number>(30);

  // Project Info form
  const [metaName, setMetaName] = useState(project.meta.name);
  const [metaGameTitle, setMetaGameTitle] = useState(project.meta.game_title);
  const [metaProjectId, setMetaProjectId] = useState(project.meta.project_id);
  const [metaVersion, setMetaVersion] = useState(project.meta.version);
  const [metaAuthor, setMetaAuthor] = useState(project.meta.author ?? '');
  const [metaDescription, setMetaDescription] = useState(project.meta.description ?? '');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setPendingAction(null);
    setMetaName(project.meta.name || '');
    setMetaGameTitle(project.meta.game_title || '');
    setMetaProjectId(project.meta.project_id || '');
    setMetaVersion(project.meta.version || '0.1.0');
    setMetaAuthor(project.meta.author ?? '');
    setMetaDescription(project.meta.description ?? '');
  }, [open, initialTab, project.meta]);

  if (!open) return null;

  const executeLeaveAction = async (action: PendingLeaveAction) => {
    setBusy(true);
    try {
      if (action.type === 'new') {
        await onCreateNewProject({
          mode: newMode,
          name: newName,
          gameTitle: newGameTitle,
          projectId: sanitizeIdentifier(newProjectId),
          rows: Math.max(MIN_GRID_DIM, Math.min(MAX_GRID_DIM, newDim)),
          cols: Math.max(MIN_GRID_DIM, Math.min(MAX_GRID_DIM, newDim)),
        });
        onClose();
      } else if (action.type === 'open_recent') {
        await onOpenRecentProject(action.storageId);
        onClose();
      } else if (action.type === 'open_file') {
        const ok = await onOpenFromDiskText(action.rawJson, action.fileName);
        if (ok) onClose();
      }
    } finally {
      setBusy(false);
      setPendingAction(null);
    }
  };

  const guardDirtyAndRun = (action: PendingLeaveAction) => {
    if (isDirty) {
      setPendingAction(action);
      return;
    }
    void executeLeaveAction(action);
  };

  const handleDiskFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      guardDirtyAndRun({ type: 'open_file', rawJson: text, fileName: file.name });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-wb-backdrop px-4 py-6">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl border border-wb-border-strong bg-wb-panel shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-wb-border bg-wb-bar">
          <div className="flex items-center gap-4">
            <h2 className="text-sm font-semibold text-wb-ink-strong">项目管理工作台</h2>
            <div className="flex items-center gap-1 bg-wb-well p-1 rounded-lg border border-wb-border-subtle text-xs">
              {(
                [
                  ['new', '新建项目', FilePlus2],
                  ['recent', '打开/最近', FolderOpen],
                  ['info', '项目信息', Info],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-md cursor-pointer whitespace-nowrap ${
                    tab === id
                      ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                      : 'text-wb-ink-3 hover:text-wb-ink-strong'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭项目管理弹窗"
            className="p-1.5 rounded-lg text-wb-muted hover:text-wb-ink-strong hover:bg-wb-hover-strong cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {pendingAction && (
            <div className="rounded-lg border border-wb-accent-border bg-wb-accent-soft p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-wb-accent-text shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold text-wb-ink-strong">
                    当前项目「{project.meta.name}」有未保存修改
                  </div>
                  <p className="text-wb-accent-text leading-relaxed">
                    即将
                    {pendingAction.type === 'new'
                      ? '创建新项目'
                      : pendingAction.type === 'open_recent'
                      ? `切换打开「${pendingAction.name}」`
                      : `导入文件「${pendingAction.fileName}」`}
                    。请先选择如何处理当前修改：
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPendingAction(null)}
                  className="px-3 py-1.5 rounded border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-wb-ink-2 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void executeLeaveAction(pendingAction)}
                  className="px-3 py-1.5 rounded border border-wb-danger-border bg-wb-danger-soft hover:bg-wb-danger-soft text-wb-danger-text cursor-pointer"
                >
                  丢弃未保存更改并继续
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    const savedOk = await onSaveCurrentBeforeSwitch();
                    setBusy(false);
                    if (savedOk) {
                      await executeLeaveAction(pendingAction);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg font-semibold cursor-pointer"
                >
                  先保存当前项目并继续
                </button>
              </div>
            </div>
          )}

          {tab === 'recent' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-wb-well border border-wb-border rounded-lg p-3.5">
                <div className="space-y-0.5">
                  <div className="text-wb-ink font-semibold">从磁盘文件打开项目 / 数据契约</div>
                  <div className="text-wb-muted">
                    支持统一工作台源文件 (.abyss.json)、CA 数据契约 JSON (v0.1.x) 与旧版地图源文件 (.mtproj.json v1.0/v1.1)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>选择本地 JSON 文件...</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.abyss.json,.mtproj.json"
                  onChange={handleDiskFileSelected}
                  className="hidden"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-wb-ink-2">
                    最近打开与本地项目库 ({recentProjects.length})
                  </span>
                  <span className="font-mono-tabular text-[11px] text-wb-muted">
                    持久化引擎：浏览器 IndexedDB 本地工作区
                  </span>
                </div>

                {recentLoadError && (
                  <div className="p-3 rounded-lg border border-wb-danger-border bg-wb-danger-soft text-wb-danger-text">
                    读取最近项目列表失败：{recentLoadError}
                  </div>
                )}

                {recentProjects.length === 0 ? (
                  <div className="p-6 text-center rounded-lg border border-wb-border-subtle bg-wb-well text-wb-muted">
                    本地项目库暂无已保存项目。点击顶部「保存」后将自动登记至最近项目列表。
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                    {recentProjects.map((item) => {
                      const isCurrent = item.storageId === storageId;
                      return (
                        <div
                          key={item.storageId}
                          className={`flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border ${
                            isCurrent
                              ? 'border-wb-accent-border bg-wb-accent-soft'
                              : 'border-wb-border bg-wb-well'
                          }`}
                        >
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-wb-ink-strong truncate">{item.name}</span>
                              {isCurrent && (
                                <span className="text-[11px] font-mono-tabular text-wb-accent-text">
                                  [当前打开]
                                </span>
                              )}
                            </div>
                            <div className="font-mono-tabular text-[11px] text-wb-muted flex flex-wrap gap-x-3 gap-y-0.5">
                              <span>代号: {item.projectId}</span>
                              <span>Schema v{item.schemaVersion}</span>
                              <span>{item.floorCount} 层 · {item.entityCount} 实体</span>
                              <span>
                                位置: {item.fileName ? `${item.fileName} · ` : ''}
                                {item.storageId}
                              </span>
                            </div>
                            <div className="text-[11px] text-wb-dim font-mono-tabular">
                              保存于 {formatTimestamp(item.lastSavedAt)} · 最近打开{' '}
                              {formatTimestamp(item.lastOpenedAt)}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {!isCurrent && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  guardDirtyAndRun({
                                    type: 'open_recent',
                                    storageId: item.storageId,
                                    name: item.name,
                                  })
                                }
                                className="px-3 py-1.5 rounded bg-wb-hover-strong hover:bg-wb-hover-strong text-wb-ink font-medium cursor-pointer"
                              >
                                打开
                              </button>
                            )}
                            {!isCurrent && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  setConfirmDeleteRecent({
                                    storageId: item.storageId,
                                    name: item.name,
                                  })
                                }
                                title="从本地项目库删除"
                                className="p-1.5 rounded bg-wb-danger-soft hover:bg-wb-danger-soft text-wb-danger-text cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'new' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-3">
                <label className="space-y-1 text-wb-ink-3">
                  <span>项目名称</span>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  />
                </label>
                <label className="space-y-1 text-wb-ink-3">
                  <span>游戏标题</span>
                  <input
                    type="text"
                    value={newGameTitle}
                    onChange={(e) => setNewGameTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  />
                </label>
                <label className="space-y-1 text-wb-ink-3">
                  <span>项目代号 (project_id)</span>
                  <input
                    type="text"
                    value={newProjectId}
                    onChange={(e) => setNewProjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                  />
                </label>
                <label className="space-y-1 text-wb-ink-3">
                  <span>初始迷宫尺寸</span>
                  <select
                    value={newDim}
                    disabled={newMode === 'classic_demo'}
                    onChange={(e) => setNewDim(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong disabled:opacity-50"
                  >
                    <option value={15}>15 × 15（紧凑试验层）</option>
                    <option value={21}>21 × 21（标准小层）</option>
                    <option value={30}>30 × 30（标准魔塔）</option>
                    <option value={40}>40 × 40（大型迷宫）</option>
                    <option value={50}>50 × 50（最大画板）</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setNewMode('blank')}
                  className={`p-3 rounded-lg border text-left space-y-1 cursor-pointer ${
                    newMode === 'blank'
                      ? 'border-wb-accent-border bg-wb-accent-soft text-wb-ink-strong'
                      : 'border-wb-border bg-wb-well text-wb-ink-3'
                  }`}
                >
                  <div className="font-semibold">空白迷宫模板（推荐）</div>
                  <div className="text-[11px] text-wb-muted">
                    自动封外墙并放置上下楼梯起点，11 类数据库为空数组，适合从零设计。
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setNewMode('classic_demo')}
                  className={`p-3 rounded-lg border text-left space-y-1 cursor-pointer ${
                    newMode === 'classic_demo'
                      ? 'border-wb-accent-border bg-wb-accent-soft text-wb-ink-strong'
                      : 'border-wb-border bg-wb-well text-wb-ink-3'
                  }`}
                >
                  <div className="font-semibold">30×30 经典魔塔示例地图</div>
                  <div className="text-[11px] text-wb-muted">
                    基于默认 30×30 经典地牢布局创建新项目，包含门锁、楼梯与参考实体。
                  </div>
                </button>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => guardDirtyAndRun({ type: 'new' })}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg font-semibold cursor-pointer"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>创建并打开新项目</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'info' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-3">
                <label className="space-y-1 text-wb-ink-3">
                  <span>项目名称 (meta.name)</span>
                  <input
                    type="text"
                    value={metaName}
                    onChange={(e) => setMetaName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  />
                </label>
                <label className="space-y-1 text-wb-ink-3">
                  <span>游戏标题 (meta.game_title)</span>
                  <input
                    type="text"
                    value={metaGameTitle}
                    onChange={(e) => setMetaGameTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  />
                </label>
                <label className="space-y-1 text-wb-ink-3">
                  <span>项目代号 (meta.project_id)</span>
                  <input
                    type="text"
                    value={metaProjectId}
                    onChange={(e) => setMetaProjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                  />
                </label>
                <label className="space-y-1 text-wb-ink-3">
                  <span>项目版本号 (meta.version)</span>
                  <input
                    type="text"
                    value={metaVersion}
                    onChange={(e) => setMetaVersion(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                  />
                </label>
                <label className="space-y-1 text-wb-ink-3 @[640px]:col-span-2">
                  <span>作者 / 策划负责人 (meta.author)</span>
                  <input
                    type="text"
                    value={metaAuthor}
                    onChange={(e) => setMetaAuthor(e.target.value)}
                    placeholder="可选"
                    className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  />
                </label>
                <label className="space-y-1 text-wb-ink-3 @[640px]:col-span-2">
                  <span>项目备注说明 (meta.description)</span>
                  <textarea
                    rows={2}
                    value={metaDescription}
                    onChange={(e) => setMetaDescription(e.target.value)}
                    placeholder="可选设计说明"
                    className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  />
                </label>
              </div>

              <div className="rounded-lg border border-wb-border bg-wb-well p-3.5 grid grid-cols-1 @[640px]:grid-cols-2 gap-2 font-mono-tabular text-[11px] text-wb-muted">
                <div>Schema 版本：v{project.schema_version}</div>
                <div>地图版本：v{project.map.map_version}</div>
                <div>本地存储标识：{storageId}</div>
                <div>
                  关联来源：{sourceKind === 'file' && linkedFileName ? `文件 (${linkedFileName})` : '本地项目库'}
                </div>
                <div>最近保存：{formatTimestamp(lastSavedAt)}</div>
                <div>基准指纹：{committedFingerprint || '尚未正式保存'}</div>
                {project.ca_contract && (
                  <>
                    <div className="text-wb-ok-text">
                      CA 契约版本：v{project.ca_contract.schema_version} ({project.ca_contract.project_id})
                    </div>
                    <div className="text-wb-ok-text truncate" title={project.ca_contract.source_snapshot_hash}>
                      契约源快照：{project.ca_contract.source_snapshot_hash.slice(0, 22)}...
                    </div>
                  </>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateProjectMeta({
                      name: metaName.trim() || project.meta.name,
                      game_title: metaGameTitle.trim() || project.meta.game_title,
                      project_id: sanitizeIdentifier(metaProjectId || project.meta.project_id),
                      version: metaVersion.trim() || project.meta.version,
                      author: metaAuthor,
                      description: metaDescription,
                    });
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>应用项目信息修改（支持撤销）</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmActionModal
        open={Boolean(confirmDeleteRecent)}
        title={`删除本地项目「${confirmDeleteRecent?.name ?? ''}」`}
        description="即将从浏览器本地项目库中永久移除该项目记录，确定继续吗？"
        consequences={[
          '该项目的所有楼层地图、数据库实体与谜题配置将从本地 IndexedDB 工作区中永久清除。',
          '此操作不可撤销（除非您此前已将该项目导出为本地 .abyss.json 文件）。',
        ]}
        confirmLabel="确认删除项目"
        tone="danger"
        onCancel={() => setConfirmDeleteRecent(null)}
        onConfirm={() => {
          if (!confirmDeleteRecent) return;
          const targetId = confirmDeleteRecent.storageId;
          setConfirmDeleteRecent(null);
          void onDeleteRecentProject(targetId);
        }}
      />
    </div>
  );
};
