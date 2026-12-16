import React from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';

export interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  description: string;
  consequences?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  open,
  title,
  description,
  consequences = [],
  confirmLabel = '确认执行',
  cancelLabel = '取消',
  tone = 'danger',
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  const isDanger = tone === 'danger';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-wb-backdrop p-4">
      <div
        className={`w-full max-w-md rounded-xl border bg-wb-panel p-5 shadow-2xl space-y-4 text-xs ${
          isDanger ? 'border-wb-danger-border' : 'border-wb-accent-border'
        }`}
      >
        <div className="flex items-start gap-3">
          {isDanger ? (
            <Trash2 className="w-5 h-5 text-wb-danger-text shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-wb-accent-text shrink-0 mt-0.5" />
          )}
          <div className="space-y-1.5 min-w-0">
            <h3 className="text-sm font-semibold text-wb-ink-strong">{title}</h3>
            <p className="text-xs text-wb-ink-2 leading-relaxed">{description}</p>
          </div>
        </div>

        {consequences.length > 0 && (
          <div
            className={`rounded-lg border p-3 space-y-1 text-[11px] leading-relaxed ${
              isDanger
                ? 'bg-wb-danger-soft border-wb-danger-border text-wb-danger-text'
                : 'bg-wb-accent-soft border-wb-accent-border text-wb-accent-text'
            }`}
          >
            <div className="font-semibold">操作后果说明：</div>
            <ul className="list-disc pl-4 space-y-0.5">
              {consequences.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-lg border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-xs font-medium text-wb-ink-2 cursor-pointer whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              isDanger
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
