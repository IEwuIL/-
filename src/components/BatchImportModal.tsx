import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  FileSpreadsheet,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  COLLECTION_IMPORT_FIELDS,
  ColumnMappingTarget,
  commitBatchImportRows,
  CthulhuAbyssProject,
  DATABASE_COLLECTIONS,
  generateCsvTemplate,
  parseBatchImportInput,
  suggestColumnMappings,
  validateBatchImportRows,
  WorkbenchDatabaseCollectionKey,
} from '../workbench';

interface BatchImportModalProps {
  open: boolean;
  collection: WorkbenchDatabaseCollectionKey;
  project: CthulhuAbyssProject;
  onClose: () => void;
  onConfirmImport: (
    nextProject: CthulhuAbyssProject,
    summary: { createdCount: number; updatedCount: number }
  ) => void;
}

export const BatchImportModal: React.FC<BatchImportModalProps> = ({
  open,
  collection,
  project,
  onClose,
  onConfirmImport,
}) => {
  const [rawText, setRawText] = useState('');
  const [mappings, setMappings] = useState<Record<string, ColumnMappingTarget>>({});
  const [autoAllocateMissingIds, setAutoAllocateMissingIds] = useState(true);
  const [duplicateIdPolicy, setDuplicateIdPolicy] = useState<'error' | 'overwrite'>('error');
  const [copiedHeader, setCopiedHeader] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const collectionInfo = useMemo(
    () => DATABASE_COLLECTIONS.find((c) => c.key === collection),
    [collection]
  );
  const fieldSpecs = useMemo(() => COLLECTION_IMPORT_FIELDS[collection], [collection]);

  useEffect(() => {
    if (!open) return;
    setRawText('');
    setMappings({});
    setAutoAllocateMissingIds(true);
    setDuplicateIdPolicy('error');
  }, [open, collection]);

  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseBatchImportInput(rawText, collection);
  }, [rawText, collection]);

  useEffect(() => {
    if (parsed?.ok && parsed.headers.length > 0) {
      setMappings(suggestColumnMappings(parsed.headers, collection));
    } else {
      setMappings({});
    }
  }, [parsed, collection]);

  const validation = useMemo(() => {
    if (!parsed?.ok) return null;
    return validateBatchImportRows(project, collection, parsed.rows, mappings, {
      autoAllocateMissingIds,
      duplicateIdPolicy,
    });
  }, [parsed, project, collection, mappings, autoAllocateMissingIds, duplicateIdPolicy]);

  if (!open) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const txt = await file.text();
    setRawText(txt);
    e.target.value = '';
  };

  const handleDownloadTemplate = () => {
    const csv = generateCsvTemplate(collection);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${collection}_template.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyExcelHeaders = async () => {
    const tsvHeaders = fieldSpecs.map((f) => f.key).join('\t');
    try {
      await navigator.clipboard.writeText(tsvHeaders);
      setCopiedHeader(true);
      setTimeout(() => setCopiedHeader(false), 1800);
    } catch {
      setCopiedHeader(false);
    }
  };

  const handleMappingChange = (header: string, value: string) => {
    setMappings((prev) => {
      if (value === '__skip__') {
        return { ...prev, [header]: { kind: 'skip' } };
      }
      if (value.startsWith('__custom__:')) {
        return { ...prev, [header]: { kind: 'custom', key: value.slice('__custom__:'.length) } };
      }
      return { ...prev, [header]: { kind: 'schema', key: value } };
    });
  };

  const handleConfirm = () => {
    if (!validation || validation.errorCount > 0 || validation.validCount === 0) return;
    const res = commitBatchImportRows(project, collection, validation.rows);
    onConfirmImport(res.project, {
      createdCount: res.createdCount,
      updatedCount: res.updatedCount,
    });
    onClose();
  };

  const canCommit = Boolean(validation && validation.errorCount === 0 && validation.validCount > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl border border-white/15 bg-[#111622] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#0d111a] shrink-0">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-4 h-4 text-amber-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                批量导入：{collectionInfo?.label ?? collection}
              </h3>
              <p className="text-[11px] text-slate-400">
                支持直接从 Excel / WPS / 表格复制多行粘贴（TSV），或上传/粘贴 CSV 与结构化 JSON；确认前可调整字段映射并逐行校验。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Action strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,.json"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>选择 CSV / TSV / JSON 文件</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>下载 CSV 空模板</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyExcelHeaders()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedHeader ? '已复制表头列' : '复制 Excel 表头'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-slate-300">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoAllocateMissingIds}
                  onChange={(e) => setAutoAllocateMissingIds(e.target.checked)}
                />
                <span>缺失 ID 时自动按 {collectionInfo?.defaultPrefix}-001 顺延分配</span>
              </label>
              <label className="flex items-center gap-1.5">
                <span>同 ID 冲突策略：</span>
                <select
                  value={duplicateIdPolicy}
                  onChange={(e) => setDuplicateIdPolicy(e.target.value as 'error' | 'overwrite')}
                  className="px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-slate-100"
                >
                  <option value="error">报错拦截（不覆盖）</option>
                  <option value="overwrite">覆盖更新已有记录</option>
                </select>
              </label>
            </div>
          </div>

          {/* Paste area */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-slate-300">
              <span className="flex items-center gap-1.5 font-medium">
                <ClipboardPaste className="w-3.5 h-3.5 text-slate-400" />
                <span>粘贴表格多行数据（含表头）或 JSON 数组</span>
              </span>
              {parsed?.ok && (
                <span className="font-mono-tabular text-emerald-300">
                  已识别 {parsed.format.toUpperCase()} · {parsed.headers.length} 列 · {parsed.rows.length} 行
                </span>
              )}
            </div>
            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              rows={6}
              placeholder={`示例（直接从 Excel 复制多行粘贴至此，首行为列名，多选引用列用 | 分隔）：\nname\tname_en\tcategory\thp\tatk\tdef\ttags\n深渊食尸鬼\tAbyssal Ghoul\tminion\t\t\t\tabyss|undead`}
              className="w-full px-3 py-2 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100 font-mono-tabular leading-relaxed focus:outline-none focus:border-amber-400"
            />
          </div>

          {parsed && !parsed.ok && (
            <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-200 flex items-start gap-2">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">导入数据解析失败（未写入任何记录）</div>
                <div className="text-[11px] mt-0.5">{parsed.error}</div>
              </div>
            </div>
          )}

          {/* Column mapping */}
          {parsed?.ok && parsed.headers.length > 0 && (
            <div className="space-y-2">
              <div className="font-semibold text-slate-200">
                字段映射配置（未在标准列表中的列可保留为自定义扩展字段，不会丢失）
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {parsed.headers.map((header) => {
                  const current = mappings[header] ?? { kind: 'custom', key: header };
                  const selectVal =
                    current.kind === 'skip'
                      ? '__skip__'
                      : current.kind === 'custom'
                      ? `__custom__:${current.key}`
                      : current.key;

                  return (
                    <div
                      key={header}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#0a0d14] border border-white/10"
                    >
                      <span className="font-mono-tabular text-slate-200 truncate" title={header}>
                        {header}
                      </span>
                      <select
                        value={selectVal}
                        onChange={(e) => handleMappingChange(header, e.target.value)}
                        className="max-w-[190px] px-2 py-1 rounded bg-[#151c2c] border border-white/12 text-[11px] text-slate-100"
                      >
                        <option value={`__custom__:${header}`}>保留为扩展字段 ({header})</option>
                        <option value="__skip__">忽略该列</option>
                        <optgroup label="标准模型字段">
                          {fieldSpecs.map((sp) => (
                            <option key={sp.key} value={sp.key}>
                              {sp.label} ({sp.key})
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Validation & Preview table */}
          {validation && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-slate-200">导入前预览与逐行校验</div>
                <div className="flex items-center gap-3 font-mono-tabular">
                  <span className="text-emerald-300">合法 {validation.validCount} 行</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className={validation.errorCount > 0 ? 'text-rose-400 font-semibold' : 'text-slate-400'}>
                    错误 {validation.errorCount} 行
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className={validation.warningCount > 0 ? 'text-amber-300' : 'text-slate-400'}>
                    提示 {validation.warningCount} 行
                  </span>
                </div>
              </div>

              {validation.errorCount > 0 && (
                <div className="p-2.5 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-200 text-[11px]">
                  存在 {validation.errorCount} 行错误记录。为防止静默跳过造成数据残缺，请先修正上方输入或映射后再确认导入。
                </div>
              )}

              <div className="border border-white/10 rounded-lg overflow-hidden">
                <div className="max-h-[260px] overflow-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-[#0a0d14] text-slate-400 sticky top-0">
                      <tr>
                        <th className="px-2.5 py-2 border-b border-white/10 w-12">行</th>
                        <th className="px-2.5 py-2 border-b border-white/10 w-24">状态</th>
                        <th className="px-2.5 py-2 border-b border-white/10 w-28">分配 ID</th>
                        <th className="px-2.5 py-2 border-b border-white/10 w-36">名称</th>
                        <th className="px-2.5 py-2 border-b border-white/10">校验明细 / 字段异常</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/6 bg-[#0d121c]">
                      {validation.rows.map((r) => (
                        <tr key={r.rowIndex} className={r.valid ? 'hover:bg-white/3' : 'bg-rose-950/25'}>
                          <td className="px-2.5 py-2 font-mono-tabular text-slate-400">{r.rowIndex}</td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            {!r.valid ? (
                              <span className="inline-flex items-center gap-1 text-rose-300 font-semibold">
                                <XCircle className="w-3.5 h-3.5" />
                                <span>失败</span>
                              </span>
                            ) : r.mode === 'update' ? (
                              <span className="inline-flex items-center gap-1 text-amber-300">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>覆盖更新</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-emerald-300">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>新增</span>
                              </span>
                            )}
                          </td>
                          <td className="px-2.5 py-2 font-mono-tabular text-slate-200">{r.parsedRecord.id}</td>
                          <td className="px-2.5 py-2 text-slate-200">
                            {r.parsedRecord.name || <span className="text-slate-500">待定未命名</span>}
                          </td>
                          <td className="px-2.5 py-2">
                            {r.errors.length > 0 ? (
                              <div className="text-rose-300 space-y-0.5">
                                {r.errors.map((err, i) => (
                                  <div key={i}>{err}</div>
                                ))}
                              </div>
                            ) : r.warnings.length > 0 ? (
                              <div className="text-amber-300/90 space-y-0.5">
                                {r.warnings.map((w, i) => (
                                  <div key={i}>{w}</div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-500">字段格式与 ID 检查通过</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-white/10 bg-[#0d111a] shrink-0 text-xs">
          <span className="text-slate-400">
            确认写入将合并为 1 条撤销记录，支持 Ctrl+Z 一键撤销全部导入条目。
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-white/12 text-slate-300 hover:bg-white/5 cursor-pointer whitespace-nowrap"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!canCommit}
              onClick={handleConfirm}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-semibold cursor-pointer whitespace-nowrap"
            >
              确认写入 {validation ? `${validation.validCount} 条` : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
