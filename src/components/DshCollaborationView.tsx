import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Download,
  Edit3,
  FileJson,
  GitCompare,
  History,
  Info,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { sanitizeIdentifier } from '../schema/magicTowerSchema';
import {
  ApprovalAuditRecord,
  buildDshProposalTemplate,
  bumpPatchVersion,
  computeDshBatchDigest,
  CthulhuAbyssProject,
  DshCandidateBatch,
  DshCandidateItem,
  DshOperationKind,
  evaluateDshCandidateItem,
  exportWorkbenchProject,
  finalizeApprovedDshCommit,
  GodotAuthorizedIntegrationRecord,
  GodotStagedExportRecord,
  parseDshSubmission,
  previewAcceptedCommit,
} from '../workbench';
import { ConfirmActionModal } from './ConfirmActionModal';

interface DshCollaborationViewProps {
  project: CthulhuAbyssProject;
  officialFingerprint: string;
  batches: DshCandidateBatch[];
  auditLogs: ApprovalAuditRecord[];
  stagedExports: GodotStagedExportRecord[];
  authorizedIntegrations: GodotAuthorizedIntegrationRecord[];
  onUpdateBatches: (nextBatches: DshCandidateBatch[]) => void;
  onApproveCommit: (params: {
    nextProject: CthulhuAbyssProject;
    nextFingerprint: string;
    remainingBatches: DshCandidateBatch[];
    auditRecord: ApprovalAuditRecord;
  }) => void;
  onJumpToGodotExport: () => void;
  onRequestExportWithCheck?: (
    label: string,
    action: () => Promise<void> | void,
    options?: { includeCaContractCheck?: boolean }
  ) => void;
  onNotice: (msg: string) => void;
}

type QueueFilter = 'all' | 'pending' | 'accepted' | 'rejected' | 'stale';
type ViewSection = 'queue' | 'audit';

function downloadJsonFile(filename: string, jsonText: string) {
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatJsonInline(val: unknown): string {
  if (val === undefined) return '<未设置>';
  if (val === null) return 'null';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

function getOpBadgeClass(op: DshOperationKind): string {
  if (op === 'add') return 'text-wb-ok-text bg-wb-ok-soft border-wb-ok-border';
  if (op === 'remove') return 'text-wb-danger-text bg-wb-danger-soft border-wb-danger-border';
  return 'text-wb-accent-text bg-wb-accent-soft border-wb-accent-border';
}

function getOpLabel(op: DshOperationKind): string {
  if (op === 'add') return '新增';
  if (op === 'remove') return '删除';
  return '修改';
}

export const DshCollaborationView: React.FC<DshCollaborationViewProps> = ({
  project,
  officialFingerprint,
  batches,
  auditLogs,
  stagedExports,
  authorizedIntegrations,
  onUpdateBatches,
  onApproveCommit,
  onJumpToGodotExport,
  onRequestExportWithCheck,
  onNotice,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [section, setSection] = useState<ViewSection>('queue');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // Paste DSH submission modal
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteJsonText, setPasteJsonText] = useState('');
  const [importIssues, setImportIssues] = useState<{ errors: string[]; warnings: string[] } | null>(
    null
  );

  // Manual candidate value edit state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editCandidateText, setEditCandidateText] = useState('');
  const [editCandidateError, setEditCandidateError] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'clear_all_batches' }
    | { kind: 'reset_item'; itemId: string; label: string }
    | null
  >(null);

  // Commit approval inputs
  const [nextVersionInput, setNextVersionInput] = useState('');
  const [approvalSummaryInput, setApprovalSummaryInput] = useState('');
  const [allowStaleOverride, setAllowStaleOverride] = useState(false);

  const allItems = useMemo(() => batches.flatMap((b) => b.items), [batches]);

  const evaluatedById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateDshCandidateItem>>();
    for (const item of allItems) {
      map.set(item.item_id, evaluateDshCandidateItem(item, project));
    }
    return map;
  }, [allItems, project]);

  const counts = useMemo(() => {
    let pending = 0;
    let accepted = 0;
    let rejected = 0;
    let stale = 0;
    for (const item of allItems) {
      if (item.decision === 'pending') pending++;
      else if (item.decision === 'accepted') accepted++;
      else if (item.decision === 'rejected') rejected++;
      if (evaluatedById.get(item.item_id)?.staleConflict) stale++;
    }
    return { total: allItems.length, pending, accepted, rejected, stale };
  }, [allItems, evaluatedById]);

  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      if (queueFilter === 'pending') return item.decision === 'pending';
      if (queueFilter === 'accepted') return item.decision === 'accepted';
      if (queueFilter === 'rejected') return item.decision === 'rejected';
      if (queueFilter === 'stale') return Boolean(evaluatedById.get(item.item_id)?.staleConflict);
      return true;
    });
  }, [allItems, queueFilter, evaluatedById]);

  const activeItem = useMemo(() => {
    if (selectedItemId) {
      const exact = allItems.find((i) => i.item_id === selectedItemId);
      if (exact) return exact;
    }
    return filteredItems[0] ?? allItems[0] ?? null;
  }, [allItems, filteredItems, selectedItemId]);

  const activeEval = activeItem ? evaluatedById.get(activeItem.item_id) ?? null : null;

  const commitPreview = useMemo(
    () => previewAcceptedCommit(project, batches),
    [project, batches]
  );

  const suggestedNextVersion = useMemo(
    () => bumpPatchVersion(project.meta.version || '0.1.0'),
    [project.meta.version]
  );

  const latestStaged = stagedExports[0] ?? null;
  const latestAuthorized = authorizedIntegrations[0] ?? null;

  const handleExportOfficialForDsh = () => {
    const execute = () => {
      const { jsonText, fingerprint } = exportWorkbenchProject(project);
      const slug = sanitizeIdentifier(project.meta.project_id || 'cthulhu_abyss');
      const filename = `${slug}_v${project.meta.version || '0.1.0'}.abyss.json`;
      downloadJsonFile(filename, jsonText);
      onNotice(`已导出完整正式数据 ${filename} 供 DSH 读取（哈希 ${fingerprint}）`);
    };
    if (onRequestExportWithCheck) {
      onRequestExportWithCheck('导出完整正式数据供 DSH 读取 (.abyss.json)', execute);
    } else {
      execute();
    }
  };

  const handleDownloadProposalTemplate = () => {
    const tpl = buildDshProposalTemplate(project, officialFingerprint);
    const slug = sanitizeIdentifier(project.meta.project_id || 'cthulhu_abyss');
    downloadJsonFile(`${slug}.dsh_proposal.template.json`, JSON.stringify(tpl, null, 2));
    onNotice('已下载标准 DSH 候选提案包模板（基于当前项目真实基线）');
  };

  const ingestDshJson = (rawText: string, originLabel: string) => {
    const res = parseDshSubmission(rawText, project, officialFingerprint);
    if (!res.ok || !res.batch) {
      setImportIssues({ errors: res.errors, warnings: res.warnings });
      onNotice(`DSH 数据解析失败（${originLabel}）：${res.errors[0] || '格式无效'}`);
      return false;
    }

    // Deduplicate identical batch digest if re-imported untouched
    const digest = computeDshBatchDigest(res.batch);
    const duplicate = batches.find((b) => computeDshBatchDigest(b) === digest);
    if (duplicate) {
      setImportIssues({
        errors: [],
        warnings: [`该候选数据包与队列中的批次 (${duplicate.batch_id}) 完全一致，未重复追加。`],
      });
      onNotice('该候选数据包已在待审队列中');
      return true;
    }

    const combinedWarnings = [
      ...res.warnings,
      ...(res.batch.unsupported_or_extra_notices ?? []),
    ];
    const nextBatches = [res.batch, ...batches];
    onUpdateBatches(nextBatches);
    setImportIssues(
      combinedWarnings.length > 0 ? { errors: [], warnings: combinedWarnings } : null
    );
    setSection('queue');
    if (res.batch.items[0]) {
      setSelectedItemId(res.batch.items[0].item_id);
    }
    onNotice(
      `已接收 ${res.batch.items.length} 条 DSH 候选变更至待审队列（尚未修改正式数据）`
    );
    return true;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    ingestDshJson(text, file.name);
  };

  const updateSingleItem = (
    itemId: string,
    updater: (prev: DshCandidateItem) => DshCandidateItem
  ) => {
    const next = batches.map((batch) => ({
      ...batch,
      items: batch.items.map((item) => (item.item_id === itemId ? updater(item) : item)),
    }));
    onUpdateBatches(next);
  };

  const handleBatchDecisionAll = (decision: 'accepted' | 'rejected' | 'pending') => {
    const next = batches.map((batch) => ({
      ...batch,
      items: batch.items.map((item) => ({
        ...item,
        decision,
        ...(decision !== 'accepted' ? { accepted_fields: undefined } : {}),
      })),
    }));
    onUpdateBatches(next);
    onNotice(
      decision === 'accepted'
        ? '已将当前全部候选项标为「待批准接受」'
        : decision === 'rejected'
        ? '已将当前全部候选项标为「拒绝」'
        : '已重置全部候选项为「待审查」'
    );
  };

  const handleClearReviewedOrEmpty = () => {
    const next = batches
      .map((b) => ({
        ...b,
        items: b.items.filter((it) => it.decision === 'pending'),
      }))
      .filter((b) => b.items.length > 0);
    onUpdateBatches(next);
    setSelectedItemId(null);
    onNotice('已清理所有已标记决定（接受/拒绝）的候选项，保留未审查项');
  };

  const handleClearAllBatches = () => {
    onUpdateBatches([]);
    setSelectedItemId(null);
    onNotice('已清空 DSH 候选队列');
  };

  const handleToggleFieldPick = (
    item: DshCandidateItem,
    fieldKey: string,
    allDiffKeys: string[],
    resolvedCurrentKeys?: string[]
  ) => {
    const basePicked =
      resolvedCurrentKeys && resolvedCurrentKeys.length > 0
        ? resolvedCurrentKeys
        : item.accepted_fields && item.accepted_fields.length > 0
        ? item.accepted_fields
        : allDiffKeys;
    const currentSet = new Set(basePicked);
    if (currentSet.has(fieldKey)) {
      currentSet.delete(fieldKey);
    } else {
      currentSet.add(fieldKey);
    }
    const nextArr = Array.from(currentSet);
    updateSingleItem(item.item_id, (prev) => ({
      ...prev,
      accepted_fields: nextArr.length === allDiffKeys.length ? undefined : nextArr,
    }));
  };

  const openCandidateEditor = (item: DshCandidateItem) => {
    setEditingItemId(item.item_id);
    setEditCandidateError(null);
    setEditCandidateText(
      JSON.stringify(item.candidate_value ?? item.original_value ?? {}, null, 2)
    );
  };

  const saveCandidateEdit = (item: DshCandidateItem) => {
    try {
      const parsed = JSON.parse(editCandidateText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setEditCandidateError('候选数据必须是 JSON 对象');
        return;
      }
      const nextCand = parsed as Record<string, unknown>;
      // Preserve ID stability on database/brush records unless editing meta
      if (item.scope === 'database' || item.scope === 'brush') {
        nextCand.id = item.target_id;
      } else if (item.scope === 'floor') {
        nextCand.floor_id = item.target_id;
      }
      updateSingleItem(item.item_id, (prev) => ({
        ...prev,
        candidate_value: nextCand,
        accepted_fields: undefined,
      }));
      setEditingItemId(null);
      setEditCandidateError(null);
      onNotice(`已手工修订候选项「${item.target_label}」并重新评估差异与校验`);
    } catch (err) {
      setEditCandidateError(err instanceof Error ? err.message : 'JSON 语法错误');
    }
  };

  const canCommitAccepted =
    commitPreview.acceptedItems.length > 0 &&
    commitPreview.blockingErrors.length === 0 &&
    (commitPreview.staleConflicts.length === 0 || allowStaleOverride);

  const handleConfirmCommit = () => {
    if (!canCommitAccepted) return;
    const result = finalizeApprovedDshCommit({
      officialProject: project,
      officialFingerprintBefore: officialFingerprint,
      batches,
      nextVersion: nextVersionInput.trim() || suggestedNextVersion,
      approvalSummary: approvalSummaryInput.trim() || undefined,
    });
    onApproveCommit(result);
    setNextVersionInput('');
    setApprovalSummaryInput('');
    setAllowStaleOverride(false);
    setSelectedItemId(null);
    onNotice(
      `正式版本已升至 v${result.nextProject.meta.version}（已进入撤销栈，尚未自动导出或覆盖 Godot 工程）`
    );
  };

  return (
    <div className="w-full h-full flex flex-col bg-wb-bg text-wb-ink overflow-hidden">
      {/* 5-Stage Design Governance Strip */}
      <div className="px-6 py-2.5 bg-wb-bar border-b border-wb-border flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular text-wb-ink-3">
          <span className="text-wb-ok-text font-semibold">
            1. 正式设计: v{project.meta.version || '0.1.0'} ({officialFingerprint})
          </span>
          <span className="text-wb-dim">·</span>
          <span className={counts.total > 0 ? 'text-wb-accent-text font-semibold' : 'text-wb-muted'}>
            2. DSH 候选队列: {counts.total} 项 (待审 {counts.pending} / 拟接受 {counts.accepted})
          </span>
          <span className="text-wb-dim">·</span>
          <span className="text-wb-info-text">3. 正式审批记录: {auditLogs.length} 次</span>
          <span className="text-wb-dim">·</span>
          <span className={latestStaged ? 'text-wb-accent-text' : 'text-wb-dim'}>
            4. Godot 候选导出:{' '}
            {latestStaged
              ? `v${latestStaged.official_version} (${latestStaged.manifest_fingerprint})`
              : '未生成'}
          </span>
          <span className="text-wb-dim">·</span>
          <span className={latestAuthorized ? 'text-wb-ok-text' : 'text-wb-dim'}>
            5. 授权接入 Godot:{' '}
            {latestAuthorized
              ? `v${latestAuthorized.official_version} (${latestAuthorized.manifest_fingerprint})`
              : '未授权接入'}
          </span>
        </div>

        <button
          type="button"
          onClick={onJumpToGodotExport}
          className="px-2.5 py-1 rounded border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-[11px] text-wb-ink-2 cursor-pointer whitespace-nowrap"
        >
          前往阶段 4/5：Godot 候选导出与工程接入
        </button>
      </div>

      {/* Action Toolbar */}
      <div className="px-6 py-3 bg-wb-panel border-b border-wb-border flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportOfficialForDsh}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-wb-info-border bg-wb-info-soft hover:bg-wb-info-soft text-xs font-medium text-wb-info-text cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>导出正式 .abyss.json 给 DSH</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-xs font-semibold text-wb-accent-fg cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>导入 DSH 候选文件 (.json)</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.abyss.json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              setPasteJsonText('');
              setPasteModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-xs font-medium text-wb-ink-2 cursor-pointer whitespace-nowrap"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>粘贴 DSH 候选 JSON</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadProposalTemplate}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-wb-border bg-wb-well hover:bg-wb-hover-strong text-xs text-wb-ink-3 cursor-pointer whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>下载提案格式模板</span>
          </button>
        </div>

        <div className="flex items-center gap-1 bg-wb-well p-1 rounded-lg border border-wb-border">
          <button
            type="button"
            onClick={() => setSection('queue')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
              section === 'queue'
                ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                : 'text-wb-ink-3 hover:text-wb-ink-strong'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>候选队列与差异审查 ({counts.total})</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('audit')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
              section === 'audit'
                ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                : 'text-wb-ink-3 hover:text-wb-ink-strong'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>正式审批日志 ({auditLogs.length})</span>
          </button>
        </div>
      </div>

      {/* Parse Warnings / Errors Banner */}
      {importIssues && (importIssues.errors.length > 0 || importIssues.warnings.length > 0) && (
        <div
          className={`px-6 py-2.5 border-b text-xs flex items-start justify-between gap-4 shrink-0 ${
            importIssues.errors.length > 0
              ? 'bg-wb-danger-soft border-wb-danger-border text-wb-danger-text'
              : 'bg-wb-accent-soft border-wb-accent-border text-wb-ink-strong'
          }`}
        >
          <div className="space-y-1">
            {importIssues.errors.map((err, i) => (
              <div key={`e_${i}`} className="flex items-center gap-2">
                <XCircle className="w-3.5 h-3.5 text-wb-danger-text shrink-0" />
                <span>{err}</span>
              </div>
            ))}
            {importIssues.warnings.map((w, i) => (
              <div key={`w_${i}`} className="flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-wb-accent-text shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setImportIssues(null)}
            className="text-wb-muted hover:text-wb-ink-strong cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Content */}
      {section === 'audit' ? (
        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="max-w-[1160px] mx-auto space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-wb-ink-strong">
                已批准的正式设计变更记录（版本审计日志）
              </h2>
              <span className="text-xs text-wb-muted">
                仅人工点击「批准并写入正式版本」后的合并会记入正式版本演化历史
              </span>
            </div>

            {auditLogs.length === 0 ? (
              <div className="rounded-xl border border-wb-border bg-wb-panel p-10 text-center text-xs text-wb-muted space-y-2">
                <History className="w-7 h-7 text-wb-dim mx-auto" />
                <div>尚无已批准的 DSH 正式合并记录。所有 DSH 提交必须先经过右侧差异审查与显式批准。</div>
              </div>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.audit_id}
                  className="rounded-xl border border-wb-border bg-wb-panel p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-wb-ok-text" />
                      <span className="text-sm font-semibold text-wb-ink-strong">{log.summary}</span>
                    </div>
                    <div className="text-xs font-mono-tabular text-wb-muted">
                      {new Date(log.approved_at).toLocaleString('zh-CN', { hour12: false })}
                      <span className="mx-2 text-wb-dim">·</span>
                      来源: {log.source}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular text-wb-ink-3 bg-wb-well px-3 py-2 rounded-lg border border-wb-border-subtle">
                    <span>
                      版本: v{log.official_version_before} →{' '}
                      <strong className="text-wb-ok-text">v{log.official_version_after}</strong>
                    </span>
                    <span className="text-wb-dim">|</span>
                    <span>
                      哈希: {log.base_fingerprint_before} →{' '}
                      <strong className="text-wb-info-text">{log.resulting_fingerprint}</strong>
                    </span>
                    {log.proposal_base_fingerprints && log.proposal_base_fingerprints.length > 0 && (
                      <>
                        <span className="text-wb-dim">|</span>
                        <span className="text-wb-accent-text">
                          提案基线指纹: {log.proposal_base_fingerprints.join(', ')}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-2">
                    {log.decisions.map((dec, idx) => (
                      <div
                        key={`${log.audit_id}_${idx}`}
                        className="flex items-start justify-between gap-2 px-3 py-2 rounded-lg bg-wb-well border border-wb-border-subtle text-xs"
                      >
                        <div>
                          <div className="font-medium text-wb-ink">
                            [{getOpLabel(dec.op)}] {dec.target_label}
                            {dec.source_collection && dec.collection && (
                              <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-wb-info-soft text-wb-info-text">
                                已按契约域映射 {dec.source_collection} → {dec.collection}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-wb-muted mt-0.5">{dec.reason}</div>
                          {dec.accepted_fields && (
                            <div className="text-[11px] text-wb-accent-text mt-0.5 font-mono-tabular">
                              仅采纳字段: {dec.accepted_fields.join(', ')}
                            </div>
                          )}
                          {dec.unknown_accepted_fields && dec.unknown_accepted_fields.length > 0 && (
                            <div className="text-[11px] text-wb-danger-text mt-0.5 font-mono-tabular">
                              未识别 accepted_fields: {dec.unknown_accepted_fields.join(', ')}
                            </div>
                          )}
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium shrink-0 ${
                            dec.decision === 'accepted'
                              ? 'bg-wb-ok-soft text-wb-ok-text'
                              : 'bg-wb-hover-strong/60 text-wb-muted'
                          }`}
                        >
                          {dec.decision === 'accepted' ? '已批准' : '已拒绝'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col @[1024px]:flex-row overflow-hidden">
          {/* Left Queue Column */}
          <aside className="w-full @[1024px]:w-[340px] @[1240px]:w-[380px] border-r border-wb-border bg-wb-bar flex flex-col shrink-0">
            <div className="p-3 border-b border-wb-border space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-wb-ink-2">候选变更队列</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={counts.total === 0}
                    onClick={() => handleBatchDecisionAll('accepted')}
                    className="px-2 py-1 rounded bg-wb-ok-soft hover:bg-wb-ok-soft disabled:opacity-40 text-[11px] text-wb-ok-text cursor-pointer"
                  >
                    全选接受
                  </button>
                  <button
                    type="button"
                    disabled={counts.total === 0}
                    onClick={() => handleBatchDecisionAll('rejected')}
                    className="px-2 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong disabled:opacity-40 text-[11px] text-wb-ink-3 cursor-pointer"
                  >
                    全拒
                  </button>
                  <button
                    type="button"
                    disabled={counts.total === 0}
                    onClick={() => setPendingConfirm({ kind: 'clear_all_batches' })}
                    title="清空当前候选队列"
                    className="p-1 rounded hover:bg-wb-danger-soft disabled:opacity-40 text-wb-muted hover:text-wb-danger-text cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['all', `全部 ${counts.total}`],
                    ['pending', `待审 ${counts.pending}`],
                    ['accepted', `拟接受 ${counts.accepted}`],
                    ['rejected', `已拒 ${counts.rejected}`],
                    ['stale', `过期冲突 ${counts.stale}`],
                  ] as Array<[QueueFilter, string]>
                ).map(([fid, label]) => (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => setQueueFilter(fid)}
                    className={`px-2 py-1 rounded text-[11px] font-mono-tabular cursor-pointer ${
                      queueFilter === fid
                        ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                        : 'bg-wb-well text-wb-ink-3 hover:bg-wb-hover-strong'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {batches.some((b) => b.unsupported_or_extra_notices.length > 0) && (
              <div className="px-3 py-2 bg-wb-accent-soft border-b border-wb-accent-border text-[11px] text-wb-accent-text space-y-0.5 max-h-36 overflow-y-auto">
                <div className="font-semibold text-wb-accent-text mb-0.5">
                  映射与扩展字段提示（无静默丢弃）：
                </div>
                {batches
                  .flatMap((b) => b.unsupported_or_extra_notices)
                  .map((n, idx) => (
                    <div key={idx}>• {n}</div>
                  ))}
              </div>
            )}

            <div className="px-3 py-1.5 bg-wb-info-soft border-b border-wb-info-border text-[11px] text-wb-info-text">
              CA 契约提示：支持 15 类数据库集合（自动按契约域映射 weapons/armors/accessories → equipments、chests → chests_and_nodes）；暂不支持 floors 增量提案，<strong>楼层变更请用整份工程导入</strong>。
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {filteredItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-wb-dim space-y-2">
                  <div>当前筛选下暂无候选修改。</div>
                  <div>点击上方「导入 DSH 候选文件」或「粘贴 DSH 候选 JSON」开始审查。</div>
                </div>
              ) : (
                filteredItems.map((item) => {
                  const ev = evaluatedById.get(item.item_id);
                  const isSelected = activeItem?.item_id === item.item_id;
                  const errCount = ev?.itemValidation.errorCount ?? 0;

                  return (
                    <button
                      key={item.item_id}
                      type="button"
                      onClick={() => {
                        setSelectedItemId(item.item_id);
                        setEditingItemId(null);
                      }}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer space-y-1 ${
                        isSelected
                          ? 'bg-wb-hover-strong border-wb-accent-border'
                          : 'bg-wb-panel border-wb-border-subtle hover:border-wb-border-strong'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${getOpBadgeClass(
                              item.op
                            )}`}
                          >
                            {getOpLabel(item.op)}
                          </span>
                          {(item.source_collection || item.is_ca_contract) && (
                            <span className="px-1.5 py-0.5 rounded bg-wb-info-soft border border-wb-info-border text-wb-info-text text-[10px]">
                              {item.source_collection
                                ? `已按契约域映射 (${item.source_collection})`
                                : 'CA契约'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular">
                          {ev?.missingTarget && (
                            <span className="text-wb-danger-text font-semibold">目标ID不存在</span>
                          )}
                          {ev?.staleConflict && !ev?.missingTarget && (
                            <span className="text-wb-accent-text font-semibold">基线已过期</span>
                          )}
                          {errCount > 0 && (
                            <span className="text-wb-danger-text font-semibold">{errCount} 校验错误</span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded ${
                              item.decision === 'accepted'
                                ? 'bg-wb-ok-soft text-wb-ok-text'
                                : item.decision === 'rejected'
                                ? 'bg-wb-hover-strong text-wb-muted'
                                : 'bg-wb-info-soft text-wb-info-text'
                            }`}
                          >
                            {item.decision === 'accepted'
                              ? '拟接受'
                              : item.decision === 'rejected'
                              ? '已拒绝'
                              : '待审'}
                          </span>
                        </div>
                      </div>

                      <div className="text-xs font-semibold text-wb-ink truncate">
                        {item.target_label}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-wb-muted truncate">
                        ID: {item.target_id}
                        {item.accepted_fields ? ` · 选 ${item.accepted_fields.length} 字段` : ''}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {counts.accepted + counts.rejected > 0 && (
              <div className="p-2 border-t border-wb-border">
                <button
                  type="button"
                  onClick={handleClearReviewedOrEmpty}
                  className="w-full py-1.5 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-[11px] text-wb-ink-3 cursor-pointer"
                >
                  清理已标定项（保留待审）
                </button>
              </div>
            )}
          </aside>

          {/* Right Diff Inspector + Commit Gate */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {!activeItem || !activeEval ? (
                <div className="max-w-xl mx-auto mt-10 rounded-xl border border-wb-border bg-wb-panel p-8 text-center space-y-3 text-xs text-wb-muted">
                  <GitCompare className="w-8 h-8 text-wb-accent-text mx-auto" />
                  <div className="text-sm font-semibold text-wb-ink-2">
                    DSH 候选修改隔离审查台
                  </div>
                  <p className="leading-relaxed">
                    所有来自 DSH 的候选提案或修改版 <code className="text-wb-info-text">.abyss.json</code>{' '}
                    都不会直接改写当前正式版本，而是先进入左侧候选队列逐项审查。支持按整条或按字段（兼容契约字段名与工作台字段名）勾选接受；涉及 CA 契约{' '}
                    <code className="text-wb-accent-text">floors</code> 的<strong>楼层变更请用整份工程导入</strong>。
                  </p>
                </div>
              ) : (
                <>
                  {/* Item Header + Decision Actions */}
                  <div className="rounded-xl border border-wb-border bg-wb-panel p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded border text-xs font-semibold ${getOpBadgeClass(
                              activeItem.op
                            )}`}
                          >
                            {getOpLabel(activeItem.op)}
                          </span>
                          <h3 className="text-base font-bold text-wb-ink-strong">
                            {activeItem.target_label}
                          </h3>
                          {activeItem.source_collection && activeItem.collection && (
                            <span className="px-2 py-0.5 rounded bg-wb-info-soft border border-wb-info-border text-wb-info-text text-[11px] font-medium">
                              已按契约域映射：{activeItem.source_collection} → {activeItem.collection}
                            </span>
                          )}
                          {!activeItem.source_collection && activeItem.is_ca_contract && (
                            <span className="px-2 py-0.5 rounded bg-wb-info-soft border border-wb-info-border text-wb-info-text text-[11px] font-medium">
                              CA 契约提案
                            </span>
                          )}
                          <span className="text-xs font-mono-tabular text-wb-muted">
                            {activeItem.target_id}
                          </span>
                        </div>
                        <div className="text-xs text-wb-ink-3">
                          修改原因：{activeItem.reason}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-wb-muted">
                          来源：{activeItem.source} · 提交时间：
                          {new Date(activeItem.submitted_at).toLocaleString('zh-CN', { hour12: false })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openCandidateEditor(activeItem)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-xs text-wb-ink-2 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>编辑候选数据</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateSingleItem(activeItem.item_id, (prev) => ({
                              ...prev,
                              decision: 'accepted',
                              accepted_fields: undefined,
                            }));
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            activeItem.decision === 'accepted' && !activeItem.accepted_fields
                              ? 'bg-emerald-600 text-white'
                              : 'border border-wb-ok-border bg-wb-ok-soft hover:bg-wb-ok-soft text-wb-ok-text'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>整条接受</span>
                        </button>
                        {activeItem.op === 'modify' &&
                          activeItem.accepted_fields &&
                          activeItem.accepted_fields.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSingleItem(activeItem.item_id, (prev) => ({
                                  ...prev,
                                  decision: 'accepted',
                                }))
                              }
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                activeItem.decision === 'accepted'
                                  ? 'bg-wb-accent text-wb-accent-fg'
                                  : 'border border-wb-accent-border bg-wb-accent-soft text-wb-accent-text'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>部分字段接受 ({activeItem.accepted_fields.length})</span>
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() =>
                            updateSingleItem(activeItem.item_id, (prev) => ({
                              ...prev,
                              decision: 'rejected',
                              accepted_fields: undefined,
                            }))
                          }
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                            activeItem.decision === 'rejected'
                              ? 'bg-rose-600 text-white font-semibold'
                              : 'border border-wb-danger-border bg-wb-danger-soft hover:bg-wb-danger-soft text-wb-danger-text'
                          }`}
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>拒绝</span>
                        </button>
                        {activeItem.decision !== 'pending' && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                kind: 'reset_item',
                                itemId: activeItem.item_id,
                                label: activeItem.target_label,
                              })
                            }
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-wb-border text-xs text-wb-muted hover:text-wb-ink-strong cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>重置</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Mapping notices, preserved extra fields & accepted_fields warnings */}
                    {activeItem.mapping_notices && activeItem.mapping_notices.length > 0 && (
                      <div className="rounded-lg border border-wb-info-border bg-wb-info-soft px-3.5 py-2 text-xs text-wb-info-text space-y-1">
                        <div className="font-semibold text-wb-info-text flex items-center gap-1.5">
                          <Info className="w-3.5 h-3.5 shrink-0" />
                          <span>契约映射与保留字段说明</span>
                        </div>
                        {activeItem.mapping_notices.map((notice, nIdx) => (
                          <div key={nIdx} className="text-[11px] text-wb-info-text pl-5">
                            • {notice}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Unknown accepted_fields explicit alert */}
                    {activeEval.acceptedFieldResolution &&
                      activeEval.acceptedFieldResolution.unknownFields.length > 0 && (
                        <div className="rounded-lg border border-wb-danger-border bg-wb-danger-soft px-3.5 py-2 text-xs text-wb-danger-text space-y-1">
                          <div className="font-semibold text-wb-danger-text flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              accepted_fields 包含未知字段（未做静默忽略）：
                              {activeEval.acceptedFieldResolution.unknownFields.join(', ')}
                            </span>
                          </div>
                          {activeEval.acceptedFieldResolution.warnings.map((w, wIdx) => (
                            <div key={wIdx} className="text-[11px] text-wb-danger-text pl-5">
                              • {w}
                            </div>
                          ))}
                        </div>
                      )}

                    {/* Stale conflict alert */}
                    {activeEval.staleConflict && (
                      <div className="rounded-lg border border-wb-accent-border bg-wb-accent-soft px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-wb-ink-strong">
                        <AlertTriangle className="w-4 h-4 text-wb-accent-text shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold">
                            {activeEval.missingTarget
                              ? '目标 ID 不存在（已阻断提交）'
                              : '检测到基线冲突（正式数据已变化 / 原值已过期）'}
                          </div>
                          <div className="text-wb-accent-text mt-0.5">{activeEval.staleReason}</div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Inline Manual Candidate Editor */}
                  {editingItemId === activeItem.item_id && (
                    <div className="rounded-xl border border-wb-info-border bg-wb-panel p-4 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-wb-info-text">
                          在批准前手工修订候选数据 JSON（保留稳定 ID：{activeItem.target_id}）
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingItemId(null)}
                          className="text-wb-muted hover:text-wb-ink-strong cursor-pointer"
                        >
                          取消
                        </button>
                      </div>
                      <textarea
                        value={editCandidateText}
                        onChange={(e) => setEditCandidateText(e.target.value)}
                        rows={10}
                        className="w-full bg-wb-well border border-wb-border-strong rounded-lg p-3 text-xs font-mono-tabular text-wb-ink-2 focus:outline-none focus:border-wb-info-border"
                      />
                      {editCandidateError && (
                        <div className="text-xs text-wb-danger-text">格式错误：{editCandidateError}</div>
                      )}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingItemId(null)}
                          className="px-3 py-1.5 rounded border border-wb-border-strong text-xs text-wb-ink-3 cursor-pointer"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={() => saveCandidateEdit(activeItem)}
                          className="px-3.5 py-1.5 rounded bg-wb-info-solid hover:opacity-90 text-xs font-semibold text-white cursor-pointer"
                        >
                          应用修订并重算差异
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Field-Level Diff Table */}
                  <div className="rounded-xl border border-wb-border bg-wb-panel overflow-hidden">
                    <div className="px-4 py-3 border-b border-wb-border flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-wb-ink">
                        字段级差异对比（{activeEval.fieldDiffs.length} 项变更字段）
                      </div>
                      {activeItem.op === 'modify' && activeEval.fieldDiffs.length > 0 && (
                        <div className="text-[11px] text-wb-muted">
                          勾选需要采纳的字段后点击「部分字段接受」即可局部合并
                        </div>
                      )}
                    </div>

                    {activeEval.fieldDiffs.length === 0 ? (
                      <div className="p-6 text-center text-xs text-wb-muted">
                        当前正式数据与候选数据在所有字段上完全一致，无净差异。
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-wb-well text-wb-muted border-b border-wb-border">
                              {activeItem.op === 'modify' && (
                                <th className="py-2 px-3 w-10 text-center">采纳</th>
                              )}
                              <th className="py-2 px-3">
                                字段键
                                {activeEval.fieldDiffs.some((d) => d.contractKey) && (
                                  <span className="ml-1 text-[10px] text-wb-info-text font-normal">
                                    （契约字段名 ↔ 工作台字段名）
                                  </span>
                                )}
                              </th>
                              <th className="py-2 px-3">DSH 基线 (Original)</th>
                              <th className="py-2 px-3">当前正式值 (Official)</th>
                              <th className="py-2 px-3">候选新值 (Candidate)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-wb-border-subtle font-mono-tabular">
                            {activeEval.fieldDiffs.map((diff) => {
                              const allDiffKeys = activeEval.fieldDiffs.map((d) => d.key);
                              const resolvedPicked =
                                activeEval.acceptedFieldResolution?.resolvedWorkbenchFields;
                              const isPicked =
                                !activeItem.accepted_fields ||
                                (resolvedPicked
                                  ? resolvedPicked.includes(diff.key)
                                  : activeItem.accepted_fields.includes(diff.key));

                              return (
                                <tr key={diff.key} className="hover:bg-wb-hover align-top">
                                  {activeItem.op === 'modify' && (
                                    <td className="py-2 px-3 text-center">
                                      <input
                                        type="checkbox"
                                        checked={isPicked}
                                        disabled={diff.key === 'id'}
                                        onChange={() =>
                                          handleToggleFieldPick(
                                            activeItem,
                                            diff.key,
                                            allDiffKeys,
                                            resolvedPicked
                                          )
                                        }
                                        className="accent-amber-500 cursor-pointer"
                                      />
                                    </td>
                                  )}
                                  <td className="py-2 px-3 text-wb-ink-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {diff.contractKey && diff.contractKey !== diff.key ? (
                                        <span className="inline-flex items-center gap-1">
                                          <span className="text-wb-info-text font-semibold">
                                            {diff.contractKey}
                                          </span>
                                          <span className="text-wb-dim">↔</span>
                                          <span className="text-wb-ink">
                                            {diff.workbenchKey ?? diff.key}
                                          </span>
                                        </span>
                                      ) : (
                                        <span>{diff.key}</span>
                                      )}
                                      {diff.contractKey && diff.contractKey !== diff.key && (
                                        <span className="px-1 py-0.5 rounded bg-wb-info-soft border border-wb-info-border text-wb-info-text text-[10px]">
                                          契约对照
                                        </span>
                                      )}
                                      {diff.isUnknownField && (
                                        <span className="px-1 py-0.5 rounded bg-wb-info-soft text-wb-info-text text-[10px]">
                                          扩展字段（保留）
                                        </span>
                                      )}
                                      {diff.officialDrifted && (
                                        <span className="px-1 py-0.5 rounded bg-wb-accent-soft text-wb-accent-text text-[10px]">
                                          正式端已改
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 text-wb-muted break-all max-w-[240px]">
                                    {formatJsonInline(diff.originalValue)}
                                  </td>
                                  <td className="py-2 px-3 text-wb-ink-3 break-all max-w-[240px]">
                                    {formatJsonInline(diff.officialValue)}
                                  </td>
                                  <td
                                    className={`py-2 px-3 break-all max-w-[260px] ${
                                      diff.kind === 'removed'
                                        ? 'text-wb-danger-text line-through'
                                        : 'text-wb-ok-text'
                                    }`}
                                  >
                                    {diff.kind === 'removed'
                                      ? '<删除该字段>'
                                      : formatJsonInline(diff.candidateValue)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Impacted References & Per-Item Validation */}
                  <div className="grid grid-cols-1 @[1240px]:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-wb-border bg-wb-panel p-4 space-y-2.5 text-xs">
                      <div className="font-semibold text-wb-ink-2">
                        受影响关联对象（引用关系分析）
                      </div>
                      {activeEval.incomingRefs.length === 0 && activeEval.outgoingRefs.length === 0 ? (
                        <div className="text-wb-dim">当前对象暂无跨表或地图格子引用关系。</div>
                      ) : (
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {activeEval.incomingRefs.map((ref, idx) => (
                            <div
                              key={`in_${idx}`}
                              className="px-2.5 py-1.5 rounded bg-wb-well border border-wb-border-subtle text-wb-ink-3"
                            >
                              <span className="text-wb-accent-text">被引用：</span>
                              {ref.sourceCollectionLabel} · {ref.sourceName}（{ref.sourceId} · 字段{' '}
                              {ref.field}
                              {ref.floorId ? ` · 楼层 ${ref.floorId}` : ''}
                              {ref.cell ? ` · R${ref.cell.row}C${ref.cell.col}` : ''}）
                            </div>
                          ))}
                          {activeEval.outgoingRefs.map((ref, idx) => (
                            <div
                              key={`out_${idx}`}
                              className="px-2.5 py-1.5 rounded bg-wb-well border border-wb-border-subtle text-wb-ink-3"
                            >
                              <span className="text-wb-info-text">依赖外部：</span>
                              {ref.targetId}（字段 {ref.field}
                              {ref.resolvedName ? ` · ${ref.resolvedName}` : ' · 当前未解析到目标'}）
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-wb-border bg-wb-panel p-4 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-wb-ink-2">
                          单独应用该项后的校验检查
                        </span>
                        {activeEval.itemValidation.valid ? (
                          <span className="flex items-center gap-1 text-wb-ok-text">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>无阻断错误</span>
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-wb-danger-text">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{activeEval.itemValidation.errorCount} 项错误</span>
                          </span>
                        )}
                      </div>

                      {activeEval.itemValidation.issues.length === 0 ? (
                        <div className="text-wb-dim">
                          ID 唯一性、必填字段与引用完整性校验全部通过。
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {activeEval.itemValidation.issues.slice(0, 8).map((iss) => (
                            <div
                              key={iss.id}
                              className="flex items-start gap-2 px-2.5 py-1.5 rounded bg-wb-well border border-wb-border-subtle text-wb-ink-3"
                            >
                              {iss.severity === 'error' ? (
                                <XCircle className="w-3.5 h-3.5 text-wb-danger-text shrink-0 mt-0.5" />
                              ) : iss.severity === 'warning' ? (
                                <AlertTriangle className="w-3.5 h-3.5 text-wb-accent-text shrink-0 mt-0.5" />
                              ) : (
                                <Info className="w-3.5 h-3.5 text-wb-info-text shrink-0 mt-0.5" />
                              )}
                              <div>
                                <div className="font-medium text-wb-ink">{iss.title}</div>
                                <div className="text-[11px] text-wb-muted">{iss.detail}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Bottom Commit Gate */}
            <div className="border-t border-wb-border bg-wb-panel px-6 py-4 space-y-3 shrink-0">
              {commitPreview.blockingErrors.length > 0 && (
                <div className="rounded-lg border border-wb-danger-border bg-wb-danger-soft px-3.5 py-2.5 text-xs text-wb-danger-text space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <XCircle className="w-4 h-4 text-wb-danger-text" />
                    <span>
                      当前「部分接受 / 组合提交」会导致 {commitPreview.blockingErrors.length}{' '}
                      项完整性错误，已阻止写入正式版本：
                    </span>
                  </div>
                  {commitPreview.blockingErrors.slice(0, 3).map((err) => (
                    <div key={err.id} className="text-wb-danger-text pl-5">
                      • [{err.path}] {err.title}: {err.detail}
                    </div>
                  ))}
                </div>
              )}

              {commitPreview.staleConflicts.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-wb-accent-border bg-wb-accent-soft px-3.5 py-2 text-xs text-wb-ink-strong">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-wb-accent-text shrink-0" />
                    <span>
                      拟接受项中包含 {commitPreview.staleConflicts.length}{' '}
                      条基线冲突项（正式端在 DSH 提交后又改过），请勾选确认覆写后才可提交。
                    </span>
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={allowStaleOverride}
                      onChange={(e) => setAllowStaleOverride(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>我已核对并确认覆盖过期冲突项</span>
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span className="text-wb-ink-3">
                    拟提交 <strong className="text-wb-ok-text">{commitPreview.acceptedItems.length}</strong>{' '}
                    项已接受变更
                  </span>
                  <input
                    type="text"
                    value={nextVersionInput}
                    onChange={(e) => setNextVersionInput(e.target.value)}
                    placeholder={`新版本号 (默认 ${suggestedNextVersion})`}
                    className="w-44 bg-wb-well border border-wb-border-strong rounded-lg px-2.5 py-1.5 text-xs font-mono-tabular text-wb-ink-2 focus:outline-none focus:border-wb-accent-border"
                  />
                  <input
                    type="text"
                    value={approvalSummaryInput}
                    onChange={(e) => setApprovalSummaryInput(e.target.value)}
                    placeholder="审批备注（可选，写入版本审批日志）"
                    className="w-64 bg-wb-well border border-wb-border-strong rounded-lg px-2.5 py-1.5 text-xs text-wb-ink-2 focus:outline-none focus:border-wb-accent-border"
                  />
                </div>

                <button
                  type="button"
                  disabled={!canCommitAccepted}
                  onClick={handleConfirmCommit}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>批准并写入正式版本（进入撤销栈）</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Paste JSON Modal */}
      {pasteModalOpen && (
        <div className="fixed inset-0 z-50 bg-wb-backdrop flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-xl border border-wb-border-strong bg-wb-panel p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-wb-ink-strong">
                  粘贴 DSH 候选提案包 (cthulhu_abyss_dsh_proposal) 或修改版 .abyss.json
                </h3>
                <p className="text-[11px] text-wb-muted mt-0.5">
                  兼容 CA 契约 Schema 0.1.1 与工作台 Schema 2.0.0；暂不支持 CA 契约 floors 增量提案，楼层变更请用整份工程导入。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="text-wb-muted hover:text-wb-ink-strong cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              value={pasteJsonText}
              onChange={(e) => setPasteJsonText(e.target.value)}
              rows={12}
              placeholder="在此粘贴 DSH 输出的 JSON 文本..."
              className="w-full bg-wb-well border border-wb-border-strong rounded-lg p-3 text-xs font-mono-tabular text-wb-ink-2 focus:outline-none focus:border-wb-accent-border"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-wb-border-strong text-xs text-wb-ink-3 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  const ok = ingestDshJson(pasteJsonText, '粘贴文本');
                  if (ok) setPasteModalOpen(false);
                }}
                className="px-4 py-1.5 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-xs font-semibold text-wb-accent-fg cursor-pointer"
              >
                解析并加入候选审查队列
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(pendingConfirm)}
        title={
          pendingConfirm?.kind === 'clear_all_batches'
            ? '清空 DSH 候选审查队列'
            : `重置候选项「${pendingConfirm?.label ?? ''}」的审核状态`
        }
        description={
          pendingConfirm?.kind === 'clear_all_batches'
            ? `即将清空当前队列中的全部 ${counts.total} 条候选提案记录，确定继续吗？`
            : '即将将该候选项恢复为「待审查」状态，确定继续吗？'
        }
        consequences={
          pendingConfirm?.kind === 'clear_all_batches'
            ? [
                '队列中所有待审、拟接受（含部分字段勾选）与已拒绝的提案批次都将被移除。',
                '已提交并批准入库的正式版本历史审计记录不受影响；清空后如需恢复需重新导入提案 JSON。',
              ]
            : [
                '该条目的「拟接受 / 已拒绝」标记与部分字段勾选状态将被清空并恢复为待审。',
              ]
        }
        confirmLabel={pendingConfirm?.kind === 'clear_all_batches' ? '确认清空队列' : '确认重置'}
        tone={pendingConfirm?.kind === 'clear_all_batches' ? 'danger' : 'warning'}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          if (!pendingConfirm) return;
          if (pendingConfirm.kind === 'clear_all_batches') {
            handleClearAllBatches();
          } else {
            updateSingleItem(pendingConfirm.itemId, (prev) => ({
              ...prev,
              decision: 'pending',
              accepted_fields: undefined,
            }));
          }
          setPendingConfirm(null);
        }}
      />
    </div>
  );
};
