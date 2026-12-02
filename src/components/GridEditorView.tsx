import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpToLine,
  CheckCircle2,
  Copy,
  FolderOpen,
  MousePointer,
  Paintbrush,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  cellKey,
  CellOverride,
  CustomBrush,
  getActiveFloor,
  getContrastTextColor,
  getSwatchBackgroundStyle,
  isRainbowTint,
  KeyColor,
  LockType,
  MagicTowerProjectSource,
  MAX_GRID_DIM,
  MIN_GRID_DIM,
  MODEL_CATALOG,
  ModelId,
  ObjectType,
  RAINBOW_TINT,
  sanitizeIdentifier,
} from '../schema/magicTowerSchema';
import {
  buildBrushLookup,
  formatFloorTag,
  parseProjectSourceFile,
  updateFloorInProject,
} from '../schema/defaultProject';
import { ValidationReport } from '../schema/validationEngine';

function calcAutoCellPx(rows: number, cols: number): number {
  return Math.max(14, Math.min(44, Math.floor(620 / Math.max(rows, cols))));
}

interface GridEditorViewProps {
  project: MagicTowerProjectSource;
  validation: ValidationReport;
  onUpdateProject: (updater: (prev: MagicTowerProjectSource) => MagicTowerProjectSource) => void;
  onSelectFloor: (floorId: string) => void;
  onAddFloor: (direction: 'above' | 'below') => void;
  onDuplicateFloor: () => void;
  onDeleteFloor: (floorId: string) => void;
  onResizeGrid: (floorId: string, rows: number, cols: number, sealPerimeter: boolean) => void;
  onResetProject: () => void;
  onNotice: (msg: string) => void;
}

type EditorToolMode = 'paint' | 'inspect';

export const GridEditorView: React.FC<GridEditorViewProps> = ({
  project,
  validation,
  onUpdateProject,
  onSelectFloor,
  onAddFloor,
  onDuplicateFloor,
  onDeleteFloor,
  onResizeGrid,
  onResetProject,
  onNotice,
}) => {
  const activeFloor = getActiveFloor(project);
  const sortedFloorsDesc = useMemo(
    () => [...project.floors].sort((a, b) => b.floor_level - a.floor_level),
    [project.floors]
  );

  const [toolMode, setToolMode] = useState<EditorToolMode>('paint');
  const [activeBrushId, setActiveBrushId] = useState<string>('floor_slate');
  const [painting, setPainting] = useState(false);
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number } | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{ row: number; col: number } | null>(null);
  const [highlightedSet, setHighlightedSet] = useState<Set<string>>(new Set());

  const [draftRows, setDraftRows] = useState<number>(activeFloor.grid.rows);
  const [draftCols, setDraftCols] = useState<number>(activeFloor.grid.cols);
  const [sealPerimeter, setSealPerimeter] = useState<boolean>(true);
  const [pendingResize, setPendingResize] = useState<{
    rows: number;
    cols: number;
    croppedEntities: number;
  } | null>(null);
  const [cellSizePx, setCellSizePx] = useState<number>(() =>
    calcAutoCellPx(activeFloor.grid.rows, activeFloor.grid.cols)
  );

  useEffect(() => {
    setDraftRows(activeFloor.grid.rows);
    setDraftCols(activeFloor.grid.cols);
    setPendingResize(null);
    setCellSizePx(calcAutoCellPx(activeFloor.grid.rows, activeFloor.grid.cols));
    setSelectedCell(null);
    setHighlightedSet(new Set());
  }, [activeFloor.floor_id, activeFloor.grid.rows, activeFloor.grid.cols]);

  // Custom brush creator state
  const [showNewBrush, setShowNewBrush] = useState(false);
  const [newBrushName, setNewBrushName] = useState('');
  const [newBrushModel, setNewBrushModel] = useState<ModelId>('slime');
  const [newBrushColor, setNewBrushColor] = useState('#22c55e');
  const [newBrushLock, setNewBrushLock] = useState<LockType>('yellow');
  const [newBrushKeyColor, setNewBrushKeyColor] = useState<KeyColor>('yellow');
  const [newBrushStairDir, setNewBrushStairDir] = useState<'down' | 'up'>('up');
  const [newBrushTargetFloor, setNewBrushTargetFloor] = useState('floor_02');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const brushMap = useMemo(() => buildBrushLookup(project.brushes), [project.brushes]);
  const activeBrush = brushMap.get(activeBrushId) ?? project.brushes[0];

  const applyCellBrush = (row: number, col: number) => {
    onUpdateProject((prev) =>
      updateFloorInProject(prev, activeFloor.floor_id, (floor) => {
        if (floor.cells[row]?.[col] === activeBrushId) return floor;
        const nextCells = floor.cells.map((r, rIdx) =>
          rIdx === row ? r.map((c, cIdx) => (cIdx === col ? activeBrushId : c)) : r
        );
        const nextOverrides = { ...floor.cell_overrides };
        delete nextOverrides[cellKey(row, col)];
        return {
          ...floor,
          cells: nextCells,
          cell_overrides: nextOverrides,
        };
      })
    );
  };

  const handleCellPointerDown = (row: number, col: number) => {
    if (toolMode === 'inspect') {
      setSelectedCell({ row, col });
      return;
    }
    setPainting(true);
    applyCellBrush(row, col);
  };

  const handleCellEnter = (row: number, col: number) => {
    setHoveredCell({ row, col });
    if (toolMode === 'paint' && painting) {
      applyCellBrush(row, col);
    }
  };

  const requestGridResize = (nextRowsRaw: number, nextColsRaw: number) => {
    const r = Math.max(MIN_GRID_DIM, Math.min(MAX_GRID_DIM, Math.round(nextRowsRaw) || 30));
    const c = Math.max(MIN_GRID_DIM, Math.min(MAX_GRID_DIM, Math.round(nextColsRaw) || 30));
    if (r === activeFloor.grid.rows && c === activeFloor.grid.cols) return;

    const isShrinking = r < activeFloor.grid.rows || c < activeFloor.grid.cols;
    if (isShrinking) {
      let croppedEntities = 0;
      for (let rowIdx = 0; rowIdx < activeFloor.grid.rows; rowIdx++) {
        for (let colIdx = 0; colIdx < activeFloor.grid.cols; colIdx++) {
          const isOutside = rowIdx >= r || colIdx >= c;
          const isNewSealEdge =
            sealPerimeter && (rowIdx === r - 1 || colIdx === c - 1) && rowIdx < r && colIdx < c;
          if (!isOutside && !isNewSealEdge) continue;
          const bid = activeFloor.cells[rowIdx]?.[colIdx];
          if (bid && bid !== 'wall_stone' && bid !== 'floor_slate') {
            croppedEntities++;
          }
        }
      }
      setDraftRows(r);
      setDraftCols(c);
      setPendingResize({ rows: r, cols: c, croppedEntities });
      return;
    }

    setDraftRows(r);
    setDraftCols(c);
    onResizeGrid(activeFloor.floor_id, r, c, sealPerimeter);
    onNotice(`楼层 ${formatFloorTag(activeFloor.floor_level)} 画板已调整为 ${r} × ${c}`);
  };

  const handleConfirmPendingResize = () => {
    if (!pendingResize) return;
    const { rows: r, cols: c } = pendingResize;
    setPendingResize(null);
    setDraftRows(r);
    setDraftCols(c);
    onResizeGrid(activeFloor.floor_id, r, c, sealPerimeter);
    onNotice(`已确认裁剪并调整为 ${r} × ${c}`);
  };

  const handleCancelPendingResize = () => {
    setPendingResize(null);
    setDraftRows(activeFloor.grid.rows);
    setDraftCols(activeFloor.grid.cols);
  };

  const handleApplyResize = () => {
    requestGridResize(draftRows, draftCols);
  };

  const handleCreateBrush = () => {
    const trimmed = newBrushName.trim();
    if (!trimmed) {
      onNotice('请先输入自定义画笔名称');
      return;
    }
    const modelItem = MODEL_CATALOG.find((m) => m.model_id === newBrushModel) ?? MODEL_CATALOG[0];
    const objectType: ObjectType = modelItem.object_type;
    const baseSlug = sanitizeIdentifier(trimmed.toLowerCase());
    const uniqueId = `custom_${baseSlug}_${Date.now().toString(36).slice(-4)}`;

    const created: CustomBrush = {
      id: uniqueId,
      name: trimmed,
      object_type: objectType,
      model_id: modelItem.model_id,
      tint_color: newBrushColor,
      builtin: false,
    };

    if (objectType === 'door') {
      created.door_props = {
        lock_type: newBrushLock,
        required_key_id:
          newBrushLock === 'yellow' || newBrushLock === 'blue' || newBrushLock === 'red'
            ? `key_${newBrushLock}`
            : '',
        locked: newBrushLock !== 'none',
      };
    } else if (objectType === 'stairs') {
      created.stairs_props = {
        direction: newBrushStairDir,
        target_floor: newBrushTargetFloor.trim() || 'floor_02',
        target_cell: { row: 1, col: 1 },
      };
    } else if (objectType === 'monster') {
      created.monster_props = { hp: 100, atk: 30, def: 8, gold: 10 };
    } else if (objectType === 'item') {
      const mId = modelItem.model_id;
      const isKey = mId === 'key';
      const isChest = mId === 'chest';
      const isAltar = mId === 'altar_demon' || mId === 'altar_goddess';
      const isCorpse = mId === 'corpse';
      const isPouch = mId === 'pouch';
      const subtype = isKey
        ? 'key'
        : isChest
        ? 'chest'
        : isAltar
        ? 'altar'
        : isCorpse
        ? 'corpse'
        : isPouch
        ? 'pouch'
        : mId.startsWith('potion_')
        ? 'potion'
        : mId.startsWith('gem_')
        ? 'gem'
        : mId === 'sword'
        ? 'weapon'
        : 'shield';
      created.item_props = {
        item_subtype: subtype,
        key_color: isKey ? newBrushKeyColor : 'none',
        value: isKey ? 1 : isChest ? 100 : isAltar || isCorpse || isPouch ? 1 : 50,
      };
    }

    onUpdateProject((prev) => ({
      ...prev,
      brushes: [...prev.brushes, created],
      updated_at: new Date().toISOString(),
    }));
    setActiveBrushId(created.id);
    setToolMode('paint');
    setNewBrushName('');
    setShowNewBrush(false);
    onNotice(`已创建自定义画笔「${created.name}」`);
  };

  const handleUpdateActiveBrush = (patch: Partial<CustomBrush>) => {
    onUpdateProject((prev) => ({
      ...prev,
      brushes: prev.brushes.map((b) => (b.id === activeBrush.id ? { ...b, ...patch } : b)),
      updated_at: new Date().toISOString(),
    }));
  };

  const handleDeleteCustomBrush = (brushId: string) => {
    onUpdateProject((prev) => ({
      ...prev,
      brushes: prev.brushes.filter((b) => b.id !== brushId),
      floors: prev.floors.map((fl) => ({
        ...fl,
        cells: fl.cells.map((row) => row.map((id) => (id === brushId ? 'floor_slate' : id))),
      })),
      updated_at: new Date().toISOString(),
    }));
    if (activeBrushId === brushId) setActiveBrushId('floor_slate');
    onNotice('已删除自定义画笔，所有楼层原格子已转为地板');
  };

  const handleSaveProjectFile = () => {
    const json = JSON.stringify(project, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sanitizeIdentifier(project.project_id)}.mtproj.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotice(`已保存多楼层项目源文件（共 ${project.floors.length} 层）`);
  };

  const handleImportProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const loaded = parseProjectSourceFile(text);
      onUpdateProject(() => loaded);
      setSelectedCell(null);
      onNotice(`已载入项目源文件（共 ${loaded.floors.length} 层）`);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : '导入项目源文件失败');
    } finally {
      e.target.value = '';
    }
  };

  const updateSelectedOverride = (patch: Partial<CellOverride>) => {
    if (!selectedCell) return;
    const key = cellKey(selectedCell.row, selectedCell.col);
    onUpdateProject((prev) =>
      updateFloorInProject(prev, activeFloor.floor_id, (floor) => ({
        ...floor,
        cell_overrides: {
          ...floor.cell_overrides,
          [key]: {
            ...floor.cell_overrides[key],
            ...patch,
          },
        },
      }))
    );
  };

  const selectedBrush = selectedCell
    ? brushMap.get(activeFloor.cells[selectedCell.row]?.[selectedCell.col] ?? '')
    : undefined;
  const selectedOverride = selectedCell
    ? activeFloor.cell_overrides[cellKey(selectedCell.row, selectedCell.col)]
    : undefined;
  const hoverBrush = hoveredCell
    ? brushMap.get(activeFloor.cells[hoveredCell.row]?.[hoveredCell.col] ?? '')
    : undefined;

  return (
    <div
      className="w-full h-full overflow-y-auto bg-[#0b0e14] px-5 py-4"
      onMouseUp={() => setPainting(false)}
      onMouseLeave={() => setPainting(false)}
    >
      <div className="max-w-[1400px] mx-auto space-y-4">
        {/* Multi-Floor Tower Manager Strip */}
        <section className="bg-[#111622] border border-white/10 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-300 mr-1">塔楼楼层</span>
            <div className="flex flex-wrap items-center gap-1 bg-[#0a0d14] p-1 rounded-lg border border-white/8">
              {sortedFloorsDesc.map((fl) => {
                const isActive = fl.floor_id === activeFloor.floor_id;
                return (
                  <button
                    key={fl.floor_id}
                    type="button"
                    onClick={() => onSelectFloor(fl.floor_id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono-tabular transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {formatFloorTag(fl.floor_level)} · {fl.grid.rows}×{fl.grid.cols}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onAddFloor('above')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-medium text-amber-200 cursor-pointer whitespace-nowrap"
            >
              <ArrowUpToLine className="w-3.5 h-3.5" />
              <span>上方新增一层</span>
            </button>
            <button
              type="button"
              onClick={() => onAddFloor('below')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-xs font-medium text-sky-200 cursor-pointer whitespace-nowrap"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>下方新增一层</span>
            </button>
            <button
              type="button"
              onClick={onDuplicateFloor}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>复制本层</span>
            </button>
            {project.floors.length > 1 && (
              <button
                type="button"
                onClick={() => onDeleteFloor(activeFloor.floor_id)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-xs text-rose-200 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>删除本层</span>
              </button>
            )}
          </div>
        </section>

        {/* Main 3-Column Editor */}
        <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr_300px] gap-5 items-start">
          {/* Left Panel: Project, Floor & Brush Studio */}
          <aside className="bg-[#111622] border border-white/10 rounded-xl p-4 space-y-4">
            <div className="space-y-2.5 border-b border-white/10 pb-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">01. 项目与当前楼层配置</h2>
                <button
                  type="button"
                  onClick={onResetProject}
                  className="flex items-center gap-1 px-2 py-1 rounded border border-white/12 bg-white/5 hover:bg-white/10 text-xs text-slate-300 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>重置</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleSaveProjectFile}
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>保存源文件</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>打开源文件</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.mtproj.json"
                  onChange={handleImportProjectFile}
                  className="hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="text-xs text-slate-400 space-y-1">
                  <span>本层名称</span>
                  <input
                    type="text"
                    value={activeFloor.floor_name}
                    onChange={(e) =>
                      onUpdateProject((prev) =>
                        updateFloorInProject(prev, activeFloor.floor_id, (fl) => ({
                          ...fl,
                          floor_name: e.target.value,
                        }))
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-xs text-slate-100"
                  />
                </label>
                <label className="text-xs text-slate-400 space-y-1">
                  <span>楼层 ID</span>
                  <input
                    type="text"
                    value={activeFloor.floor_id}
                    onChange={(e) => {
                      const nextId = sanitizeIdentifier(e.target.value) || activeFloor.floor_id;
                      onUpdateProject((prev) => ({
                        ...prev,
                        active_floor_id: nextId,
                        floors: prev.floors.map((fl) =>
                          fl.floor_id === activeFloor.floor_id ? { ...fl, floor_id: nextId } : fl
                        ),
                        updated_at: new Date().toISOString(),
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-xs font-mono-tabular text-slate-100"
                  />
                </label>
              </div>

              <div className="bg-[#0a0d14] border border-white/8 rounded-lg p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">本层画板空间（上限 50×50）</span>
                  <span className="font-mono-tabular text-slate-400">
                    {activeFloor.grid.rows} × {activeFloor.grid.cols}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {[15, 21, 30, 40, 50].map((dim) => (
                    <button
                      key={dim}
                      type="button"
                      onClick={() => requestGridResize(dim, dim)}
                      className={`px-2 py-1 rounded text-xs font-mono-tabular cursor-pointer ${
                        activeFloor.grid.rows === dim && activeFloor.grid.cols === dim
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {dim}×{dim}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
                  <label className="text-[11px] text-slate-400">
                    行数 (5-50)
                    <input
                      type="number"
                      min={MIN_GRID_DIM}
                      max={MAX_GRID_DIM}
                      value={draftRows}
                      onChange={(e) => setDraftRows(Number(e.target.value))}
                      className="mt-1 w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-xs font-mono-tabular text-white"
                    />
                  </label>
                  <label className="text-[11px] text-slate-400">
                    列数 (5-50)
                    <input
                      type="number"
                      min={MIN_GRID_DIM}
                      max={MAX_GRID_DIM}
                      value={draftCols}
                      onChange={(e) => setDraftCols(Number(e.target.value))}
                      className="mt-1 w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-xs font-mono-tabular text-white"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleApplyResize}
                    className="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                  >
                    应用
                  </button>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sealPerimeter}
                    onChange={(e) => setSealPerimeter(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>缩放时自动将最外圈封墙</span>
                </label>
              </div>
            </div>

            {/* Brush List + Custom Brush Creator */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">02. 共享画笔库（可自定义名称）</h2>
                <button
                  type="button"
                  onClick={() => setShowNewBrush((v) => !v)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新建画笔</span>
                </button>
              </div>

              {showNewBrush && (
                <div className="bg-[#0a0d14] border border-amber-500/35 rounded-lg p-3 space-y-2.5">
                  <div className="text-xs font-semibold text-amber-300">新建自定义画笔</div>
                  <label className="block text-xs text-slate-400 space-y-1">
                    <span>自定义画笔名称</span>
                    <input
                      type="text"
                      placeholder="例如：黄金史莱姆 / 二层密室红门"
                      value={newBrushName}
                      onChange={(e) => setNewBrushName(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-[#111622] border border-white/12 text-xs text-white"
                    />
                  </label>

                  <div className="space-y-2">
                    <label className="block text-xs text-slate-400 space-y-1">
                      <span>选择默认 3D 模型</span>
                      <select
                        value={newBrushModel}
                        onChange={(e) => {
                          const mId = e.target.value as ModelId;
                          setNewBrushModel(mId);
                          const found = MODEL_CATALOG.find((m) => m.model_id === mId);
                          if (found && !isRainbowTint(newBrushColor)) {
                            setNewBrushColor(found.default_color);
                          }
                        }}
                        className="w-full px-2 py-1.5 rounded bg-[#111622] border border-white/12 text-xs text-white"
                      >
                        {MODEL_CATALOG.map((m) => (
                          <option key={m.model_id} value={m.model_id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-400">画笔与模型色调</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={isRainbowTint(newBrushColor) ? '#f43f5e' : newBrushColor}
                          onChange={(e) => setNewBrushColor(e.target.value)}
                          title="选择单色"
                          className="w-8 h-7 rounded bg-[#111622] border border-white/12 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setNewBrushColor(
                              isRainbowTint(newBrushColor) ? '#22c55e' : RAINBOW_TINT
                            )
                          }
                          className={`px-2.5 py-1 rounded text-xs font-medium border cursor-pointer whitespace-nowrap ${
                            isRainbowTint(newBrushColor)
                              ? 'border-white text-white font-semibold'
                              : 'border-white/15 bg-[#111622] text-slate-300 hover:text-white'
                          }`}
                          style={
                            isRainbowTint(newBrushColor)
                              ? getSwatchBackgroundStyle(RAINBOW_TINT)
                              : undefined
                          }
                        >
                          彩色系列
                        </button>
                      </div>
                    </div>
                  </div>

                  {(() => {
                    const m = MODEL_CATALOG.find((x) => x.model_id === newBrushModel);
                    if (!m) return null;
                    if (m.object_type === 'door') {
                      return (
                        <label className="block text-xs text-slate-400 space-y-1">
                          <span>门锁属性 (lock_type)</span>
                          <select
                            value={newBrushLock}
                            onChange={(e) => setNewBrushLock(e.target.value as LockType)}
                            className="w-full px-2 py-1.5 rounded bg-[#111622] border border-white/12 text-xs text-white"
                          >
                            <option value="yellow">黄锁 (yellow)</option>
                            <option value="blue">蓝锁 (blue)</option>
                            <option value="red">红锁 (red)</option>
                            <option value="iron">铁栅门 (iron)</option>
                            <option value="none">无锁 (none)</option>
                          </select>
                        </label>
                      );
                    }
                    if (m.object_type === 'stairs') {
                      return (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="text-xs text-slate-400 space-y-1">
                            <span>方向</span>
                            <select
                              value={newBrushStairDir}
                              onChange={(e) => setNewBrushStairDir(e.target.value as 'up' | 'down')}
                              className="w-full px-2 py-1.5 rounded bg-[#111622] border border-white/12 text-xs text-white"
                            >
                              <option value="up">上楼 (up)</option>
                              <option value="down">下楼 (down)</option>
                            </select>
                          </label>
                          <label className="text-xs text-slate-400 space-y-1">
                            <span>目标楼层</span>
                            <input
                              type="text"
                              value={newBrushTargetFloor}
                              onChange={(e) => setNewBrushTargetFloor(e.target.value)}
                              className="w-full px-2 py-1.5 rounded bg-[#111622] border border-white/12 text-xs text-white"
                            />
                          </label>
                        </div>
                      );
                    }
                    if (m.model_id === 'key') {
                      return (
                        <label className="block text-xs text-slate-400 space-y-1">
                          <span>钥匙颜色标识 (key_color)</span>
                          <select
                            value={newBrushKeyColor}
                            onChange={(e) => setNewBrushKeyColor(e.target.value as KeyColor)}
                            className="w-full px-2 py-1.5 rounded bg-[#111622] border border-white/12 text-xs text-white"
                          >
                            <option value="yellow">黄钥匙 (yellow)</option>
                            <option value="blue">蓝钥匙 (blue)</option>
                            <option value="red">红钥匙 (red)</option>
                            <option value="none">通用/彩色 (none)</option>
                          </select>
                        </label>
                      );
                    }
                    return null;
                  })()}

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowNewBrush(false)}
                      className="px-2.5 py-1 rounded text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateBrush}
                      className="px-3 py-1 rounded bg-amber-500 text-slate-950 text-xs font-semibold cursor-pointer"
                    >
                      添加到画笔库
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5 max-h-[260px] overflow-y-auto pr-1">
                {project.brushes.map((b) => {
                  const isSelected = b.id === activeBrushId;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setActiveBrushId(b.id);
                        setToolMode('paint');
                      }}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs border transition-colors cursor-pointer ${
                        isSelected && toolMode === 'paint'
                          ? 'bg-amber-500/20 border-amber-400 text-amber-100 font-semibold'
                          : 'bg-[#0b0e14] border-white/8 text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border border-white/20"
                        style={getSwatchBackgroundStyle(b.tint_color)}
                      />
                      <span className="truncate flex-1">{b.name}</span>
                    </button>
                  );
                })}
              </div>

              {activeBrush && (
                <div className="bg-[#0a0d14] border border-white/8 rounded-lg p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>编辑当前画笔名称与色调</span>
                    <span className="font-mono-tabular">{activeBrush.model_id}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={activeBrush.name}
                      onChange={(e) => handleUpdateActiveBrush({ name: e.target.value })}
                      className="flex-1 min-w-0 px-2.5 py-1 rounded bg-[#111622] border border-white/12 text-xs text-white"
                    />
                    <input
                      type="color"
                      value={
                        isRainbowTint(activeBrush.tint_color) ? '#f43f5e' : activeBrush.tint_color
                      }
                      onChange={(e) => handleUpdateActiveBrush({ tint_color: e.target.value })}
                      title="调整单色"
                      className="w-7 h-7 rounded bg-[#111622] border border-white/12 cursor-pointer shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActiveBrush({
                          tint_color: isRainbowTint(activeBrush.tint_color)
                            ? '#22c55e'
                            : RAINBOW_TINT,
                        })
                      }
                      title="切换彩色系列"
                      className={`px-2 py-1 rounded text-[11px] border cursor-pointer whitespace-nowrap shrink-0 ${
                        isRainbowTint(activeBrush.tint_color)
                          ? 'border-white text-white font-semibold'
                          : 'border-white/15 bg-[#111622] text-slate-300 hover:text-white'
                      }`}
                      style={
                        isRainbowTint(activeBrush.tint_color)
                          ? getSwatchBackgroundStyle(RAINBOW_TINT)
                          : undefined
                      }
                    >
                      彩色
                    </button>
                    {!activeBrush.builtin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomBrush(activeBrush.id)}
                        title="删除此自定义画笔"
                        className="p-1.5 rounded bg-red-500/15 hover:bg-red-500/25 text-red-300 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>

          {/* Center Panel: 2D Grid Canvas */}
          <section className="bg-[#111622] border border-white/10 rounded-xl p-4 flex flex-col gap-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-1 bg-[#0a0d14] p-1 rounded-lg border border-white/8">
                <button
                  type="button"
                  onClick={() => setToolMode('paint')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                    toolMode === 'paint'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Paintbrush className="w-3.5 h-3.5" />
                  <span>画笔绘制</span>
                </button>
                <button
                  type="button"
                  onClick={() => setToolMode('inspect')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                    toolMode === 'inspect'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <MousePointer className="w-3.5 h-3.5" />
                  <span>选择 / 单格属性</span>
                </button>
              </div>

              {/* Zoom Slider Bar */}
              <div className="flex items-center gap-2 bg-[#0a0d14] px-2.5 py-1 rounded-lg border border-white/8">
                <span className="text-[11px] text-slate-400 whitespace-nowrap">画布缩放</span>
                <button
                  type="button"
                  onClick={() => setCellSizePx((s) => Math.max(12, s - 4))}
                  className="w-5 h-5 rounded bg-white/5 hover:bg-white/15 text-xs text-slate-200 cursor-pointer flex items-center justify-center"
                >
                  -
                </button>
                <input
                  type="range"
                  min={12}
                  max={56}
                  step={1}
                  value={cellSizePx}
                  onChange={(e) => setCellSizePx(Number(e.target.value))}
                  aria-label="网格缩放滑动条"
                  className="w-24 sm:w-32 accent-amber-500 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setCellSizePx((s) => Math.min(56, s + 4))}
                  className="w-5 h-5 rounded bg-white/5 hover:bg-white/15 text-xs text-slate-200 cursor-pointer flex items-center justify-center"
                >
                  +
                </button>
                <span className="text-[11px] font-mono-tabular text-amber-300 w-9 text-right">
                  {cellSizePx}px
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCellSizePx(calcAutoCellPx(activeFloor.grid.rows, activeFloor.grid.cols))
                  }
                  className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/12 text-[11px] text-slate-300 cursor-pointer whitespace-nowrap"
                >
                  适应
                </button>
              </div>

              <div className="text-xs text-slate-400 font-mono-tabular">
                {hoveredCell && hoverBrush ? (
                  <span>
                    [{String(hoveredCell.row).padStart(2, '0')}, {String(hoveredCell.col).padStart(2, '0')}] ·{' '}
                    {hoverBrush.name} ({hoverBrush.object_type})
                  </span>
                ) : (
                  <span>
                    {formatFloorTag(activeFloor.floor_level)} · {activeFloor.grid.rows} × {activeFloor.grid.cols} ·{' '}
                    {activeFloor.grid.tile_size_m.toFixed(1)}m
                  </span>
                )}
              </div>
            </div>

            <div className="w-full max-h-[72vh] overflow-auto rounded-lg border border-white/10 bg-[#070a0f] p-3">
              <div
                className="mx-auto grid select-none"
                style={{
                  width: 'fit-content',
                  gridTemplateColumns: `repeat(${activeFloor.grid.cols}, ${cellSizePx}px)`,
                  gridTemplateRows: `repeat(${activeFloor.grid.rows}, ${cellSizePx}px)`,
                  gap: cellSizePx >= 24 ? '2px' : '1px',
                }}
              >
                {activeFloor.cells.map((rowArr, rIdx) =>
                  rowArr.map((brushId, cIdx) => {
                    const b = brushMap.get(brushId);
                    const isWall = !b || b.object_type === 'wall';
                    const isFloor = b?.object_type === 'floor';
                    const isSelected = selectedCell?.row === rIdx && selectedCell?.col === cIdx;
                    const isHighlighted = highlightedSet.has(`${rIdx}_${cIdx}`);
                    const ov = activeFloor.cell_overrides[cellKey(rIdx, cIdx)];
                    const label = ov?.custom_name || b?.name || brushId;
                    const fontSizePx = Math.max(7, Math.round(cellSizePx * 0.48));
                    const rainbowCell = !isWall && !isFloor && isRainbowTint(b?.tint_color);
                    const bgStyle = isWall
                      ? { backgroundColor: '#1e293b' }
                      : isFloor
                      ? { backgroundColor: '#334155' }
                      : getSwatchBackgroundStyle(b?.tint_color);

                    return (
                      <button
                        key={`${rIdx}-${cIdx}`}
                        type="button"
                        onMouseDown={() => handleCellPointerDown(rIdx, cIdx)}
                        onMouseEnter={() => handleCellEnter(rIdx, cIdx)}
                        title={`[${rIdx}, ${cIdx}] ${label}`}
                        className={`w-full h-full flex items-center justify-center rounded-[2px] font-bold leading-none transition-opacity hover:opacity-85 ${
                          toolMode === 'inspect' ? 'cursor-pointer' : 'cursor-crosshair'
                        } ${isSelected ? 'ring-2 ring-white z-10' : ''} ${
                          isHighlighted ? 'ring-2 ring-rose-400 z-10' : ''
                        }`}
                        style={{
                          ...bgStyle,
                          color: isWall || isFloor ? 'transparent' : getContrastTextColor(b?.tint_color),
                          fontSize: `${fontSizePx}px`,
                          textShadow: rainbowCell ? '0 1px 2px rgba(0, 0, 0, 0.85)' : undefined,
                        }}
                      >
                        {!isWall && !isFloor ? label.slice(0, 1) : ''}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </section>

          {/* Right Panel: Pre-Export Validation + Selected Cell Inspector */}
          <aside className="space-y-4">
            <div className="bg-[#111622] border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <h2 className="text-sm font-semibold text-white">本层导出前校验</h2>
                <div className="flex items-center gap-1.5 text-xs font-mono-tabular">
                  {validation.valid ? (
                    <span className="flex items-center gap-1 text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>通过</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-rose-400">
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{validation.errorCount} 错误</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="text-xs text-slate-400 space-y-1 font-mono-tabular">
                <div>
                  可达格 {validation.stats.reachableWalkable} / {validation.stats.totalWalkable}
                  <span className="mx-2 text-slate-600">·</span>
                  <span>上楼 {validation.stats.upStairsCount} / 下楼 {validation.stats.downStairsCount}</span>
                </div>
                <div>
                  门 (黄{validation.stats.doorsByLock.yellow} 蓝{validation.stats.doorsByLock.blue} 红
                  {validation.stats.doorsByLock.red})
                  <span className="mx-2 text-slate-600">·</span>
                  <span>
                    钥匙 (黄{validation.stats.keysByColor.yellow} 蓝{validation.stats.keysByColor.blue} 红
                    {validation.stats.keysByColor.red})
                  </span>
                </div>
              </div>

              {validation.issues.length === 0 ? (
                <p className="text-xs text-emerald-300/90 leading-relaxed">
                  连通性、门锁钥匙平衡、楼梯目标与格子合法性全部校验通过。
                </p>
              ) : (
                <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                  {validation.issues.map((issue) => (
                    <button
                      key={issue.id}
                      type="button"
                      onClick={() => {
                        const next = new Set<string>();
                        issue.cells.forEach((c) => next.add(`${c.row}_${c.col}`));
                        setHighlightedSet(next);
                        if (issue.cells[0]) {
                          setSelectedCell(issue.cells[0]);
                        }
                      }}
                      className={`w-full text-left p-2.5 rounded-lg border text-xs space-y-1 cursor-pointer transition-colors ${
                        issue.severity === 'error'
                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-200 hover:bg-rose-500/15'
                          : 'bg-amber-500/10 border-amber-500/30 text-amber-200 hover:bg-amber-500/15'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        {issue.severity === 'error' ? (
                          <XCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                        )}
                        <span>{issue.title}</span>
                      </div>
                      <p className="text-[11px] opacity-85 leading-relaxed">{issue.detail}</p>
                      {issue.cells.length > 0 && (
                        <p className="text-[11px] font-mono-tabular opacity-75">
                          点击定位问题格 ({issue.cells.slice(0, 3).map((c) => `[${c.row},${c.col}]`).join(' ')})
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Single Cell Inspector */}
            <div className="bg-[#111622] border border-white/10 rounded-xl p-4 space-y-3">
              <h2 className="text-sm font-semibold text-white border-b border-white/10 pb-2.5">
                单格实例属性检查器
              </h2>

              {!selectedCell || !selectedBrush ? (
                <p className="text-xs text-slate-400 leading-relaxed">
                  切换至「选择 / 单格属性」模式后，点击画板任意门、楼梯、怪物或道具格，即可单独配置目标楼层、落点、门锁或怪物数值。
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between font-mono-tabular text-slate-300">
                    <span>
                      格子 [{selectedCell.row}, {selectedCell.col}]
                    </span>
                    <span className="text-amber-300">{selectedBrush.object_type}</span>
                  </div>

                  <label className="block text-slate-400 space-y-1">
                    <span>实例显示名称 (custom_name)</span>
                    <input
                      type="text"
                      value={selectedOverride?.custom_name ?? selectedBrush.name}
                      onChange={(e) => updateSelectedOverride({ custom_name: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-white"
                    />
                  </label>

                  {selectedBrush.object_type === 'stairs' && (() => {
                    const sp = selectedOverride?.stairs_props ??
                      selectedBrush.stairs_props ?? {
                        direction: 'up' as const,
                        target_floor: 'floor_02',
                        target_cell: { row: 1, col: 1 },
                      };
                    return (
                      <div className="space-y-2 bg-[#0a0d14] border border-white/8 rounded-lg p-2.5">
                        <label className="block text-slate-400 space-y-1">
                          <span>目标楼层 (target_floor)</span>
                          <select
                            value={sp.target_floor}
                            onChange={(e) =>
                              updateSelectedOverride({
                                stairs_props: { ...sp, target_floor: e.target.value },
                              })
                            }
                            className="w-full px-2 py-1.5 rounded bg-[#111622] border border-white/12 font-mono-tabular text-white"
                          >
                            {project.floors.map((fl) => (
                              <option key={fl.floor_id} value={fl.floor_id}>
                                {formatFloorTag(fl.floor_level)} · {fl.floor_id}
                              </option>
                            ))}
                            {!project.floors.some((fl) => fl.floor_id === sp.target_floor) && (
                              <option value={sp.target_floor}>{sp.target_floor} (未创建层)</option>
                            )}
                          </select>
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="text-slate-400 space-y-1">
                            <span>落点 Row</span>
                            <input
                              type="number"
                              min={0}
                              max={MAX_GRID_DIM - 1}
                              value={sp.target_cell.row}
                              onChange={(e) =>
                                updateSelectedOverride({
                                  stairs_props: {
                                    ...sp,
                                    target_cell: { ...sp.target_cell, row: Number(e.target.value) },
                                  },
                                })
                              }
                              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 font-mono-tabular text-white"
                            />
                          </label>
                          <label className="text-slate-400 space-y-1">
                            <span>落点 Col</span>
                            <input
                              type="number"
                              min={0}
                              max={MAX_GRID_DIM - 1}
                              value={sp.target_cell.col}
                              onChange={(e) =>
                                updateSelectedOverride({
                                  stairs_props: {
                                    ...sp,
                                    target_cell: { ...sp.target_cell, col: Number(e.target.value) },
                                  },
                                })
                              }
                              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 font-mono-tabular text-white"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })()}

                  {selectedBrush.object_type === 'door' && (() => {
                    const dp = selectedOverride?.door_props ??
                      selectedBrush.door_props ?? {
                        lock_type: 'yellow' as const,
                        required_key_id: 'key_yellow',
                        locked: true,
                      };
                    return (
                      <div className="space-y-2 bg-[#0a0d14] border border-white/8 rounded-lg p-2.5">
                        <label className="block text-slate-400 space-y-1">
                          <span>门锁类型 (lock_type)</span>
                          <select
                            value={dp.lock_type}
                            onChange={(e) => {
                              const lt = e.target.value as LockType;
                              updateSelectedOverride({
                                door_props: {
                                  ...dp,
                                  lock_type: lt,
                                  required_key_id:
                                    lt === 'yellow' || lt === 'blue' || lt === 'red' ? `key_${lt}` : '',
                                },
                              });
                            }}
                            className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
                          >
                            <option value="yellow">黄锁 (yellow)</option>
                            <option value="blue">蓝锁 (blue)</option>
                            <option value="red">红锁 (red)</option>
                            <option value="iron">铁栅门 (iron)</option>
                            <option value="none">无锁 (none)</option>
                          </select>
                        </label>
                        <label className="block text-slate-400 space-y-1">
                          <span>所需钥匙 ID (required_key_id)</span>
                          <input
                            type="text"
                            value={dp.required_key_id}
                            onChange={(e) =>
                              updateSelectedOverride({
                                door_props: { ...dp, required_key_id: e.target.value },
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 font-mono-tabular text-white"
                          />
                        </label>
                      </div>
                    );
                  })()}

                  {selectedBrush.object_type === 'monster' && (() => {
                    const mp = selectedOverride?.monster_props ??
                      selectedBrush.monster_props ?? { hp: 50, atk: 20, def: 2, gold: 5 };
                    return (
                      <div className="grid grid-cols-2 gap-2 bg-[#0a0d14] border border-white/8 rounded-lg p-2.5">
                        {(
                          [
                            ['hp', 'HP'],
                            ['atk', '攻击'],
                            ['def', '防御'],
                            ['gold', '金币'],
                          ] as const
                        ).map(([field, label]) => (
                          <label key={field} className="text-slate-400 space-y-1">
                            <span>{label}</span>
                            <input
                              type="number"
                              value={mp[field]}
                              onChange={(e) =>
                                updateSelectedOverride({
                                  monster_props: { ...mp, [field]: Number(e.target.value) },
                                })
                              }
                              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 font-mono-tabular text-white"
                            />
                          </label>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Grid Shrink Confirmation Modal */}
      {pendingResize && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 px-4">
          <div className="w-full max-w-md rounded-xl border border-amber-500/35 bg-[#111622] p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-white">确认缩小画板尺寸？</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  当前画板为{' '}
                  <span className="font-mono-tabular text-white font-semibold">
                    {activeFloor.grid.rows} × {activeFloor.grid.cols}
                  </span>
                  ，即将缩小为{' '}
                  <span className="font-mono-tabular text-amber-300 font-semibold">
                    {pendingResize.rows} × {pendingResize.cols}
                  </span>
                  。超出新边界的地块与单格覆盖属性将被永久裁剪，后续再放大回原尺寸也无法恢复被裁掉的地块。
                </p>
                {pendingResize.croppedEntities > 0 && (
                  <p className="text-xs text-rose-300 font-medium">
                    注意：被裁剪区域内包含 {pendingResize.croppedEntities} 个已放置的门 / 楼梯 / 怪物 / 道具格。
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCancelPendingResize}
                className="px-3.5 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
              >
                取消并保持原尺寸
              </button>
              <button
                type="button"
                onClick={handleConfirmPendingResize}
                className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 cursor-pointer whitespace-nowrap"
              >
                确认裁剪并切换
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
