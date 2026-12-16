import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Copy, Download, Info, XCircle } from 'lucide-react';
import {
  getActiveFloor,
  MagicTowerProjectSource,
  RUNTIME_JSON_SCHEMA_DOC,
  SCHEMA_VERSION,
} from '../schema/magicTowerSchema';
import { buildRuntimeExport, formatFloorTag } from '../schema/defaultProject';
import {
  CA_CONTRACT_SCHEMA_VERSION,
  CthulhuAbyssProject,
  DATABASE_COLLECTIONS,
  exportWorkbenchProject,
  exportWorkbenchToCaContract,
  UnknownFieldEntry,
  WORKBENCH_SCHEMA_VERSION,
  WorkbenchValidationReport,
} from '../workbench';

interface SchemaContractViewProps {
  project: MagicTowerProjectSource;
  workbenchProject: CthulhuAbyssProject;
  workbenchValidation: WorkbenchValidationReport;
  unknownFields: UnknownFieldEntry[];
  onRequestExportWithCheck?: (
    label: string,
    action: () => Promise<void> | void,
    options?: { includeCaContractCheck?: boolean }
  ) => void;
}

export const SchemaContractView: React.FC<SchemaContractViewProps> = ({
  project,
  workbenchProject,
  workbenchValidation,
  unknownFields,
  onRequestExportWithCheck,
}) => {
  const [sampleMode, setSampleMode] = useState<'workbench' | 'ca_contract' | 'runtime' | 'schema' | 'project'>(
    'workbench'
  );
  const [copied, setCopied] = useState(false);

  const activeFloor = getActiveFloor(project);
  const { jsonText, fingerprint } = useMemo(
    () => buildRuntimeExport(project, activeFloor.floor_id, workbenchProject.databases),
    [project, activeFloor.floor_id, workbenchProject.databases]
  );
  const { jsonText: workbenchText, fingerprint: workbenchFingerprint } = useMemo(
    () => exportWorkbenchProject(workbenchProject),
    [workbenchProject]
  );
  const {
    jsonText: caContractText,
    fingerprint: caContractFingerprint,
    validation: caContractValidation,
  } = useMemo(() => exportWorkbenchToCaContract(workbenchProject), [workbenchProject]);
  const schemaText = useMemo(() => JSON.stringify(RUNTIME_JSON_SCHEMA_DOC, null, 2), []);
  const projectText = useMemo(() => JSON.stringify(project, null, 2), [project]);

  const activeCode =
    sampleMode === 'workbench'
      ? workbenchText
      : sampleMode === 'ca_contract'
      ? caContractText
      : sampleMode === 'runtime'
      ? jsonText
      : sampleMode === 'schema'
      ? schemaText
      : projectText;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadSchema = () => {
    const blob = new Blob([schemaText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `magic_tower_runtime_schema_v${SCHEMA_VERSION}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadWorkbench = () => {
    const run = () => {
      const blob = new Blob([workbenchText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${workbenchProject.meta.project_id || 'cthulhu_abyss'}.abyss.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    if (onRequestExportWithCheck) {
      onRequestExportWithCheck('导出统一项目 (.abyss.json)', run);
    } else {
      run();
    }
  };

  const handleDownloadCaContract = () => {
    const run = () => {
      const blob = new Blob([caContractText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ca_contract_v${CA_CONTRACT_SCHEMA_VERSION}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    if (onRequestExportWithCheck) {
      onRequestExportWithCheck('导出 CA 数据契约 (.json)', run, { includeCaContractCheck: true });
    } else {
      run();
    }
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-wb-bg px-6 py-8">
      <div className="max-w-[1260px] mx-auto space-y-8">
        <div className="flex flex-col @[768px]:flex-row @[768px]:items-end justify-between gap-4 border-b border-wb-border pb-6">
          <div className="space-y-1.5 max-w-3xl">
            <h1 className="text-2xl font-bold tracking-tight text-wb-ink-strong">
              统一数据底座、Schema 版本管理与契约样例
            </h1>
            <p className="text-sm text-wb-muted leading-relaxed">
              工作台统一使用 CthulhuAbyssProject（Schema v{WORKBENCH_SCHEMA_VERSION}）承载元信息、多楼层地图与 13 类可扩展数据库集合，并支持与 CA 数据契约 v{CA_CONTRACT_SCHEMA_VERSION}（16 集合）双向无损互通。
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-wb-muted font-mono-tabular pt-1">
              <span>工作台 Schema: v{workbenchProject.schema_version}</span>
              <span aria-hidden="true">·</span>
              <span>工作台哈希: {workbenchFingerprint}</span>
              <span aria-hidden="true">·</span>
              <span className={caContractValidation.valid ? 'text-wb-ok-text' : 'text-wb-danger-text'}>
                CA契约校验: {caContractValidation.errorCount}错 / {caContractValidation.warningCount}警 ({caContractFingerprint})
              </span>
              <span aria-hidden="true">·</span>
              <span>当前楼层: {formatFloorTag(activeFloor.floor_level)} ({activeFloor.floor_id})</span>
              <span aria-hidden="true">·</span>
              <span>运行时哈希: {fingerprint}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadCaContract}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-wb-ok-border bg-wb-ok-soft hover:bg-wb-ok-soft text-xs font-semibold text-wb-ok-text cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>导出 CA 数据契约 (.json)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadWorkbench}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-xs font-semibold text-wb-accent-fg cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>导出统一项目 (.abyss.json)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSchema}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-xs font-medium text-wb-ink-2 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>下载运行时 JSON Schema</span>
            </button>
          </div>
        </div>

        {/* Batch 1 Unified Data Foundation Status Grid */}
        <div className="grid grid-cols-1 @[1024px]:grid-cols-3 gap-5">
          <section className="bg-wb-panel border border-wb-border rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-wb-border pb-2.5">
              <h2 className="text-sm font-semibold text-wb-ink-strong">01. 统一数据库容器（11 类）</h2>
              <span className="text-xs font-mono-tabular text-wb-muted">
                共 {workbenchValidation.stats.totalEntities} 条
              </span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              {DATABASE_COLLECTIONS.map((col) => (
                <div
                  key={col.key}
                  className="flex items-center justify-between py-1 border-b border-wb-border-subtle"
                >
                  <span className="text-wb-ink-3 truncate">{col.label}</span>
                  <span className="font-mono-tabular text-wb-muted">
                    {col.defaultPrefix} · {workbenchValidation.stats.countsByCollection[col.key] ?? 0}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-wb-panel border border-wb-border rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-wb-border pb-2.5">
              <h2 className="text-sm font-semibold text-wb-ink-strong">02. 数据底座校验状态</h2>
              {workbenchValidation.valid ? (
                <span className="flex items-center gap-1 text-xs font-mono-tabular text-wb-ok-text">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>0 错误 · {workbenchValidation.warningCount} 警告</span>
                </span>
              ) : (
                <span className="flex items-center gap-1 text-xs font-mono-tabular text-wb-danger-text">
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{workbenchValidation.errorCount} 错误 · {workbenchValidation.warningCount} 警告</span>
                </span>
              )}
            </div>

            {workbenchValidation.issues.length === 0 ? (
              <p className="text-xs text-wb-ok-text leading-relaxed">
                Schema 版本、必填字段、数据类型、全局唯一 ID 与跨表引用完整性全部通过；未填入实体的空数据库集合保持纯净空数组。
              </p>
            ) : (
              <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                {workbenchValidation.issues.map((iss) => (
                  <div
                    key={iss.id}
                    className={`p-2.5 rounded-lg border text-xs space-y-0.5 ${
                      iss.severity === 'error'
                        ? 'bg-wb-danger-soft border-wb-danger-border text-wb-danger-text'
                        : iss.severity === 'warning'
                        ? 'bg-wb-accent-soft border-wb-accent-border text-wb-accent-text'
                        : 'bg-wb-info-soft border-wb-info-border text-wb-info-text'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      {iss.severity === 'error' ? (
                        <XCircle className="w-3.5 h-3.5 shrink-0" />
                      ) : iss.severity === 'warning' ? (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Info className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{iss.title}</span>
                    </div>
                    <div className="text-[11px] font-mono-tabular opacity-75">{iss.path}</div>
                    <p className="text-[11px] opacity-90">{iss.detail}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-wb-panel border border-wb-border rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-wb-border pb-2.5">
              <h2 className="text-sm font-semibold text-wb-ink-strong">03. 未知字段无损保留审计</h2>
              <span className="text-xs font-mono-tabular text-wb-info-text">
                {unknownFields.length} 项
              </span>
            </div>
            {unknownFields.length === 0 ? (
              <p className="text-xs text-wb-muted leading-relaxed">
                当前项目无额外未知字段。若后续外部协作脚本或未来版本向根节点、meta、map、floors、brushes、databases 或实体条目写入扩展字段，工作台将原位保留并在重新导出时完整输出。
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-1">
                {unknownFields.map((uf, i) => (
                  <div
                    key={`${uf.path}-${i}`}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-wb-well border border-wb-border-subtle text-xs font-mono-tabular"
                  >
                    <span className="text-wb-info-text truncate">{uf.path}</span>
                    <span className="text-wb-dim shrink-0">
                      {uf.kind === 'unknown_collection' ? '未知集合' : '未知字段'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="grid grid-cols-1 @[1024px]:grid-cols-[440px_1fr] gap-6 items-start">
          <section className="bg-wb-panel border border-wb-border rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-wb-ink-strong">04. 核心字段与坐标映射契约</h2>

            <div className="divide-y divide-wb-border-subtle text-xs">
              {[
                ['schema_version', `string ("${WORKBENCH_SCHEMA_VERSION}")`, '工作台统一容器主版本号；兼容迁移 v1.0.0 / v1.1.0 地图文件'],
                ['稳定 ID 机制', 'PREFIX-001 (不依赖 name)', '如 CHAR-001 / MON-001 / WPN-001 / SKL-001 / ITEM-001，改名不断引用'],
                ['grid', '{ rows, cols, tile_size_m }', '画板行列尺寸（5~50）与单格米数（与 GLB 严格一致）'],
                ['coordinate_system', '+Y Up / right-handed', '原点位于整个画板水平中心、地板顶面 Y=0'],
                ['cell_to_world', 'x=(c+0.5-cols/2)*s, z=(r+0.5-rows/2)*s', '格子中心点到 Godot 3D 世界坐标的确定性公式'],
                ['glb_hierarchy', 'MT_MapRoot -> MT_Static / MT_Placeholders', '静态碰撞层与逻辑占位层严格分离，节点名可预测'],
                ['entities[]', '按 (row ASC, col ASC, id ASC) 排序', '包含 glb_node_name、custom_name、model_id、object_type、可选 ref_id'],
                ['未知字段保留', 'In-place Preservation', '所有节点允许附加未知字段，不清理不改写，导出原样输出'],
              ].map(([field, typeStr, desc]) => (
                <div key={field} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 font-mono-tabular">
                    <span className="text-wb-accent-text font-semibold">{field}</span>
                    <span className="text-wb-muted text-[11px]">{typeStr}</span>
                  </div>
                  <p className="text-wb-muted leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-wb-panel border border-wb-border rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 bg-wb-well p-1 rounded-lg border border-wb-border-subtle">
                {(
                  [
                    ['workbench', '统一项目容器 (.abyss v2)'],
                    ['ca_contract', `CA 数据契约 (v${CA_CONTRACT_SCHEMA_VERSION})`],
                    ['runtime', '运行时导出 (.runtime v1)'],
                    ['schema', '运行时 JSON Schema'],
                    ['project', '地图兼容视图 (.mtproj)'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSampleMode(id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                      sampleMode === id
                        ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                        : 'text-wb-ink-3 hover:text-wb-ink-strong'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-xs text-wb-ink-2 cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-wb-ok-text" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? '已复制' : '复制 JSON'}</span>
              </button>
            </div>

            <pre className="bg-wb-well border border-wb-border-subtle rounded-lg p-4 text-xs font-mono-tabular text-wb-ink-3 leading-relaxed overflow-auto max-h-[560px]">
              {activeCode}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
};

