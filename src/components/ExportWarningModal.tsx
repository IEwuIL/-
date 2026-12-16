import React from 'react';
import { AlertTriangle, Download, X } from 'lucide-react';
import { ProjectExportIssue } from '../workbench/exportIssueChecker';

interface ExportWarningModalProps {
  open: boolean;
  exportLabel: string;
  issues: ProjectExportIssue[];
  busy?: boolean;
  onCancel: () => void;
  onForceExport: () => void;
}

export const ExportWarningModal: React.FC<ExportWarningModalProps> = ({
  open,
  exportLabel,
  issues,
  busy = false,
  onCancel,
  onForceExport,
}) => {
  if (!open) return null;

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.length - errorCount;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-wb-backdrop p-4">
      <div className="w-full max-w-xl rounded-xl border border-wb-accent-border bg-wb-panel shadow-2xl overflow-hidden text-xs">
        <div className="px-5 py-3.5 border-b border-wb-border bg-wb-bar flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-wb-accent-text shrink-0" />
            <h3 className="text-sm font-semibold text-wb-accent-text">
              导出提醒：当前项目存在逻辑或数据问题
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="关闭导出提醒"
            className="p-1 rounded text-wb-muted hover:text-wb-ink-strong hover:bg-wb-hover-strong cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-wb-ink-2">
            <span>
              即将执行「<strong className="text-wb-ink-strong">{exportLabel}</strong>」，共检测到{' '}
              <strong className="text-wb-accent-text">{issues.length}</strong> 项问题：
            </span>
            <span className="font-mono-tabular text-[11px] text-wb-muted">
              {errorCount} 项冲突 / {warningCount} 项缺损提示
            </span>
          </div>

          <div className="rounded-lg border border-wb-border bg-wb-well divide-y divide-wb-border-subtle max-h-[52vh] overflow-y-auto">
            {issues.map((item, index) => (
              <div
                key={item.id}
                className="flex items-start gap-2.5 px-3.5 py-2.5 leading-relaxed"
              >
                <span className="font-mono-tabular font-semibold text-wb-accent-text shrink-0 min-w-[24px]">
                  {index + 1}.
                </span>
                <span className="flex-1 text-wb-ink">{item.summary}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${
                    item.severity === 'error'
                      ? 'bg-wb-danger-soft text-wb-danger-text border border-wb-danger-border'
                      : 'bg-wb-accent-soft text-wb-accent-text border border-wb-accent-border'
                  }`}
                >
                  {item.severity === 'error' ? '冲突' : '缺损'}
                </span>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-wb-muted">
            提示：您可以取消并返回修正上述问题，也可以选择直接强制导出当前内容。
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-wb-border bg-wb-bar">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-4 py-1.5 rounded-lg border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-wb-ink cursor-pointer"
          >
            取消导出
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onForceExport}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{busy ? '正在导出...' : '强制导出'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
