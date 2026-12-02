import React, { useState } from 'react';
import { Download, Image as ImageIcon, CheckCircle2 } from 'lucide-react';
import { computeMapStats, GRID_SIZE, TileCode, TILE_META } from '../data/magicTowerMap';

const REFERENCE_IMAGE_URL = '/src/assets/images/magic_tower_topdown_layout_1796224739656.jpg';

interface ReferenceBlueprintViewProps {
  grid: TileCode[][];
  onSwitchTo3D: () => void;
  onExportGLB: () => void;
  exporting: boolean;
}

export const ReferenceBlueprintView: React.FC<ReferenceBlueprintViewProps> = ({
  grid,
  onSwitchTo3D,
  onExportGLB,
  exporting,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const stats = computeMapStats(grid);

  const handleDownloadRefImage = () => {
    const link = document.createElement('a');
    link.href = REFERENCE_IMAGE_URL;
    link.download = 'magic_tower_30x30_topdown_reference.jpg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-[#0b0e14] px-6 py-8">
      <div className="max-w-[1240px] mx-auto space-y-8">
        {/* Header Summary */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl font-bold tracking-tight text-white text-balance">
              30 × 30 魔塔顶视角布局参考与结构校验
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              左侧为顶视角视觉参考图（确认单格宽走廊、对称宝库、中央 Boss 殿堂与占位布局）；右侧为对应的精确 30×30 网格拓扑数据。确认布局后可直接导出带纹理的 Godot 4 GLB 模型，或下载参考图用于外部工作流。
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 pt-1 font-mono-tabular">
              <span>{GRID_SIZE} × {GRID_SIZE} 网格</span>
              <span aria-hidden="true">·</span>
              <span>墙壁 {stats.walls}</span>
              <span aria-hidden="true">·</span>
              <span>单格走廊 {stats.corridorCells}</span>
              <span aria-hidden="true">·</span>
              <span>门 {stats.doors}</span>
              <span aria-hidden="true">·</span>
              <span>楼梯 {stats.stairs}</span>
              <span aria-hidden="true">·</span>
              <span>怪物 {stats.monsters}</span>
              <span aria-hidden="true">·</span>
              <span>道具 {stats.items}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownloadRefImage}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>下载顶视角参考图</span>
            </button>
            <button
              type="button"
              onClick={onSwitchTo3D}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-semibold text-amber-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>确认布局并查看 3D</span>
            </button>
            <button
              type="button"
              onClick={onExportGLB}
              disabled={exporting}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? '正在导出...' : '直接导出 Godot 4 GLB'}</span>
            </button>
          </div>
        </div>

        {/* 2-Column Balanced Comparison */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          {/* Left: Generated Top-Down Reference Image */}
          <section className="flex flex-col bg-[#111622] border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-100">01. 经典魔塔顶视角视觉参考图</h2>
              <span className="text-xs text-slate-400 font-mono-tabular">1:1 正交顶视</span>
            </div>

            <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-[#0a0d14] border border-white/10 flex items-center justify-center">
              {!imgFailed ? (
                <img
                  src={REFERENCE_IMAGE_URL}
                  alt="30x30 魔塔风格顶视角参考图"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center p-8 text-center text-slate-400">
                  <ImageIcon className="w-10 h-10 mb-3 text-slate-500" />
                  <p className="text-sm font-medium text-slate-200">顶视角布局参考图</p>
                  <p className="text-xs text-slate-500 mt-1">图片资源未能加载，请查看右侧实时 30×30 拓扑矩阵。</p>
                </div>
              )}
            </div>

            <p className="mt-4 text-xs text-slate-400 leading-relaxed">
              注：当前运行环境未接入外部 Meshy 工具接口。若需在 Meshy 平台使用图片生成，可点击上方「下载顶视角参考图」上传；若用于 Godot 4 实际游戏开发，建议直接使用本工坊的程序化带纹理 GLB 导出（自带精确 1×1 格网对齐与分层节点）。
            </p>
          </section>

          {/* Right: Live 30x30 Grid Matrix */}
          <section className="flex flex-col bg-[#111622] border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-100">02. 对应 30 × 30 精确网格坐标图</h2>
              <span className="text-xs text-slate-400 font-mono-tabular">900 单元格 · 可编辑同步</span>
            </div>

            <div
              className="aspect-square w-full bg-[#0a0d14] border border-white/10 rounded-lg p-1.5 grid gap-[1px]"
              style={{ gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0, 1fr))` }}
            >
              {grid.map((row, rIdx) =>
                row.map((code, cIdx) => {
                  const meta = TILE_META[code];
                  const isWall = code === '#';
                  const isFloor = code === '.';
                  return (
                    <div
                      key={`${rIdx}-${cIdx}`}
                      title={`[${rIdx}, ${cIdx}] ${meta.nameZh}`}
                      className="flex items-center justify-center rounded-[1px] text-[8px] font-bold leading-none select-none"
                      style={{
                        backgroundColor: isWall ? '#1e293b' : isFloor ? '#334155' : meta.color,
                        color: isWall || isFloor ? 'transparent' : '#090d16',
                      }}
                    >
                      {!isWall && !isFloor ? meta.shortTag.slice(0, 1) : ''}
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-[#eab308] shrink-0" />
                <span>黄 / 蓝 / 红 / 铁门</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-[#fde047] shrink-0" />
                <span>上楼 / 下楼楼梯</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-[#22c55e] shrink-0" />
                <span>史莱姆 / 骷髅 / Boss</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-[#38bdf8] shrink-0" />
                <span>钥匙 / 药水 / 剑盾</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
