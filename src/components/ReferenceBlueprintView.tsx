import React, { useMemo, useState } from 'react';
import { Download, Image as ImageIcon, CheckCircle2 } from 'lucide-react';
import {
  getActiveFloor,
  getContrastTextColor,
  getSwatchBackgroundStyle,
  isRainbowTint,
  MagicTowerProjectSource,
} from '../schema/magicTowerSchema';
import { buildBrushLookup, formatFloorTag } from '../schema/defaultProject';

const REFERENCE_IMAGE_URL = '/src/assets/images/magic_tower_topdown_layout_1796224739656.jpg';

interface ReferenceBlueprintViewProps {
  project: MagicTowerProjectSource;
  onSwitchTo3D: () => void;
  onSwitchToEditor: () => void;
}

export const ReferenceBlueprintView: React.FC<ReferenceBlueprintViewProps> = ({
  project,
  onSwitchTo3D,
  onSwitchToEditor,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const brushMap = useMemo(() => buildBrushLookup(project.brushes), [project.brushes]);
  const activeFloor = getActiveFloor(project);
  const { rows, cols } = activeFloor.grid;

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
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl font-bold tracking-tight text-white text-balance">
              顶视角参考图与当前楼层拓扑对照
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              左侧为经典魔塔 30×30 顶视角视觉参考图；右侧同步展示当前楼层（{formatFloorTag(activeFloor.floor_level)} · {rows}×{cols}）的实时网格。
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownloadRefImage}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>下载参考图</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToEditor}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>返回地图编辑</span>
            </button>
            <button
              type="button"
              onClick={onSwitchTo3D}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>查看 3D 效果</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          <section className="flex flex-col bg-[#111622] border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-100">01. 经典魔塔顶视角参考图</h2>
              <span className="text-xs text-slate-400 font-mono-tabular">1:1 正交顶视</span>
            </div>

            <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-[#0a0d14] border border-white/10 flex items-center justify-center">
              {!imgFailed ? (
                <img
                  src={REFERENCE_IMAGE_URL}
                  alt="魔塔风格顶视角参考图"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center p-8 text-center text-slate-400">
                  <ImageIcon className="w-10 h-10 mb-3 text-slate-500" />
                  <p className="text-sm font-medium text-slate-200">顶视角参考图</p>
                </div>
              )}
            </div>
          </section>

          <section className="flex flex-col bg-[#111622] border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-100">
                02. 当前楼层网格 ({formatFloorTag(activeFloor.floor_level)} · {rows} × {cols})
              </h2>
              <span className="text-xs text-slate-400 font-mono-tabular">{activeFloor.floor_name}</span>
            </div>

            <div
              className="aspect-square w-full bg-[#0a0d14] border border-white/10 rounded-lg p-1.5 grid gap-[1px]"
              style={{
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
              }}
            >
              {activeFloor.cells.map((rowArr, rIdx) =>
                rowArr.map((brushId, cIdx) => {
                  const b = brushMap.get(brushId);
                  const isWall = !b || b.object_type === 'wall';
                  const isFloor = b?.object_type === 'floor';
                  const approxCellPx = 560 / Math.max(rows, cols);
                  const fontSizePx = Math.max(7, Math.round(approxCellPx * 0.46));
                  const bgStyle = isWall
                    ? { backgroundColor: '#1e293b' }
                    : isFloor
                    ? { backgroundColor: '#334155' }
                    : getSwatchBackgroundStyle(b?.tint_color);
                  return (
                    <div
                      key={`${rIdx}-${cIdx}`}
                      title={`[${rIdx}, ${cIdx}] ${b?.name ?? brushId}`}
                      className="flex items-center justify-center rounded-[1px] font-bold leading-none select-none"
                      style={{
                        ...bgStyle,
                        color: isWall || isFloor ? 'transparent' : getContrastTextColor(b?.tint_color),
                        fontSize: `${fontSizePx}px`,
                        textShadow:
                          !isWall && !isFloor && isRainbowTint(b?.tint_color)
                            ? '0 1px 2px rgba(0, 0, 0, 0.85)'
                            : undefined,
                      }}
                    >
                      {!isWall && !isFloor ? b.name.slice(0, 1) : ''}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
