import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { GRID_SIZE, TILE_LIST, TILE_META, TileCode } from '../data/magicTowerMap';

interface GridEditorViewProps {
  grid: TileCode[][];
  onChangeCell: (row: number, col: number, code: TileCode) => void;
  onResetGrid: () => void;
}

export const GridEditorView: React.FC<GridEditorViewProps> = ({
  grid,
  onChangeCell,
  onResetGrid,
}) => {
  const [brush, setBrush] = useState<TileCode>('.');
  const [painting, setPainting] = useState(false);
  const [hoveredCoord, setHoveredCoord] = useState<{ row: number; col: number; code: TileCode } | null>(null);

  const handlePaint = (row: number, col: number) => {
    onChangeCell(row, col, brush);
  };

  return (
    <div
      className="w-full h-full overflow-y-auto bg-[#0b0e14] px-6 py-6"
      onMouseUp={() => setPainting(false)}
      onMouseLeave={() => setPainting(false)}
    >
      <div className="max-w-[1280px] mx-auto grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
        {/* Palette Sidebar */}
        <aside className="bg-[#111622] border border-white/10 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-white">图块画笔面板</h2>
              <p className="text-xs text-slate-400 mt-0.5">点击或拖拽绘制 30×30 地图</p>
            </div>
            <button
              type="button"
              onClick={onResetGrid}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-white/12 bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重置默认</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 max-h-[540px] overflow-y-auto pr-1">
            {TILE_LIST.map((item) => {
              const active = brush === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setBrush(item.code)}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs border transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500/20 border-amber-400 text-amber-100 font-semibold'
                      : 'bg-[#0b0e14] border-white/8 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/20"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.nameZh}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-white/10 text-xs text-slate-400 font-mono-tabular">
            {hoveredCoord ? (
              <span>
                坐标 [{String(hoveredCoord.row).padStart(2, '0')}, {String(hoveredCoord.col).padStart(2, '0')}] ·{' '}
                {TILE_META[hoveredCoord.code].nameZh}
              </span>
            ) : (
              <span>当前画笔：{TILE_META[brush].nameZh}</span>
            )}
          </div>
        </aside>

        {/* Interactive 30x30 Grid Canvas */}
        <section className="bg-[#111622] border border-white/10 rounded-xl p-4 flex flex-col items-center">
          <div
            className="w-full max-w-[660px] aspect-square bg-[#080b10] border border-white/12 rounded-lg p-1.5 grid gap-[1px] select-none"
            style={{ gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0, 1fr))` }}
          >
            {grid.map((row, rIdx) =>
              row.map((code, cIdx) => {
                const meta = TILE_META[code];
                const isWall = code === '#';
                const isFloor = code === '.';
                return (
                  <button
                    key={`${rIdx}-${cIdx}`}
                    type="button"
                    onMouseDown={() => {
                      setPainting(true);
                      handlePaint(rIdx, cIdx);
                    }}
                    onMouseEnter={() => {
                      setHoveredCoord({ row: rIdx, col: cIdx, code });
                      if (painting) handlePaint(rIdx, cIdx);
                    }}
                    title={`[${rIdx}, ${cIdx}] ${meta.nameZh}`}
                    className="w-full h-full flex items-center justify-center rounded-[2px] text-[9px] font-bold leading-none transition-opacity hover:opacity-85 cursor-crosshair"
                    style={{
                      backgroundColor: isWall ? '#1e293b' : isFloor ? '#334155' : meta.color,
                      color: isWall || isFloor ? 'transparent' : '#090d16',
                    }}
                  >
                    {!isWall && !isFloor ? meta.shortTag.slice(0, 1) : ''}
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
