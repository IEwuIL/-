import React, { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  MagicTowerProjectSource,
  RUNTIME_JSON_SCHEMA_DOC,
  SCHEMA_VERSION,
} from '../schema/magicTowerSchema';
import { buildRuntimeExport } from '../schema/defaultProject';

interface SchemaContractViewProps {
  project: MagicTowerProjectSource;
}

export const SchemaContractView: React.FC<SchemaContractViewProps> = ({ project }) => {
  const [sampleMode, setSampleMode] = useState<'runtime' | 'schema' | 'project'>('runtime');
  const [copied, setCopied] = useState(false);

  const { jsonText, fingerprint } = useMemo(() => buildRuntimeExport(project), [project]);
  const schemaText = useMemo(() => JSON.stringify(RUNTIME_JSON_SCHEMA_DOC, null, 2), []);
  const projectText = useMemo(() => JSON.stringify(project, null, 2), [project]);

  const activeCode =
    sampleMode === 'runtime' ? jsonText : sampleMode === 'schema' ? schemaText : projectText;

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

  return (
    <div className="w-full h-full overflow-y-auto bg-[#0b0e14] px-6 py-8">
      <div className="max-w-[1260px] mx-auto space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div className="space-y-1.5 max-w-3xl">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              数据契约、JSON Schema 与可重复导出样例
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              编辑器内部使用独立项目源文件（.mtproj.json）持久化自定义画笔与地图状态；导出时编译生成确定性的运行时 JSON 与层级可预测的 GLB 模型。
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono-tabular pt-1">
              <span>schema_version: {SCHEMA_VERSION}</span>
              <span aria-hidden="true">·</span>
              <span>坐标系: +Y Up / 右手系</span>
              <span aria-hidden="true">·</span>
              <span>原点: 网格几何中心 (Y=0)</span>
              <span aria-hidden="true">·</span>
              <span>确定性校验哈希: {fingerprint}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadSchema}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>下载 JSON Schema (Draft 2020-12)</span>
          </button>
        </div>

        {/* Specification Table + Live Sample */}
        <div className="grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-6 items-start">
          {/* Spec Table */}
          <section className="bg-[#111622] border border-white/10 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white">01. 核心字段与坐标映射契约</h2>

            <div className="divide-y divide-white/8 text-xs">
              {[
                ['schema_version', 'string ("1.0.0")', '运行时契约主版本号，用于 Godot 解析兼容校验'],
                ['grid', '{ rows, cols, tile_size_m }', '画板行列尺寸（5~50）与单格米数（与 GLB 严格一致）'],
                ['coordinate_system', '+Y Up / right-handed', '原点位于整个画板水平中心、地板顶面 Y=0'],
                ['cell_to_world', 'x=(c+0.5-cols/2)*s, z=(r+0.5-rows/2)*s', '格子中心点到 Godot 3D 世界坐标的确定性公式'],
                ['glb_hierarchy', 'MT_MapRoot -> MT_Static / MT_Placeholders', '静态碰撞层与逻辑占位层严格分离，节点名可预测'],
                ['entities[]', '按 (row ASC, col ASC, id ASC) 排序', '包含 glb_node_name、custom_name、model_id、object_type'],
                ['door_props', '{ lock_type, required_key_id, locked }', '门锁类型（yellow/blue/red/iron/none）与钥匙绑定'],
                ['stairs_props', '{ direction, target_floor, target_cell }', '楼梯方向（up/down）与跨层跳转目标楼层及落点'],
              ].map(([field, typeStr, desc]) => (
                <div key={field} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 font-mono-tabular">
                    <span className="text-amber-300 font-semibold">{field}</span>
                    <span className="text-slate-400 text-[11px]">{typeStr}</span>
                  </div>
                  <p className="text-slate-400 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Live Deterministic JSON Preview */}
          <section className="bg-[#111622] border border-white/10 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 bg-[#0a0d14] p-1 rounded-lg border border-white/8">
                {(
                  [
                    ['runtime', '运行时导出 JSON 样例'],
                    ['schema', 'JSON Schema 定义'],
                    ['project', '项目源文件 (.mtproj)'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSampleMode(id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                      sampleMode === id
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/12 bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? '已复制' : '复制 JSON'}</span>
              </button>
            </div>

            <pre className="bg-[#0a0d14] border border-white/8 rounded-lg p-4 text-xs font-mono-tabular text-slate-300 leading-relaxed overflow-auto max-h-[560px]">
              {activeCode}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
};
