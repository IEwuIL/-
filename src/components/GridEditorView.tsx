import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpToLine,
  CheckCircle2,
  ClipboardCopy,
  ClipboardPaste,
  Compass,
  Copy,
  Crosshair,
  Eraser,
  FolderOpen,
  GripVertical,
  Hand,
  Info,
  Layers,
  Link2,
  MousePointer,
  PaintBucket,
  Paintbrush,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  Search,
  SlidersHorizontal,
  Sparkles,
  SquareDashed,
  Trash2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  cellKey,
  CellOverride,
  CellZoneTag,
  CustomBrush,
  FloorGimmick,
  FloorOverlapPlacement,
  getActiveFloor,
  getContrastTextColor,
  getSwatchBackgroundStyle,
  GIMMICK_KIND_CATALOG,
  GimmickKind,
  isRainbowTint,
  KeyColor,
  LockType,
  MagicTowerProjectSource,
  MAX_FLOOR_LEVEL,
  MAX_GRID_DIM,
  MIN_FLOOR_LEVEL,
  MIN_GRID_DIM,
  MODEL_CATALOG,
  ModelId,
  MonsterTacticalRelation,
  ObjectType,
  RAINBOW_TINT,
  sanitizeIdentifier,
} from '../schema/magicTowerSchema';
import {
  buildBrushLookup,
  formatFloorTag,
  updateFloorInProject,
} from '../schema/defaultProject';
import { ValidationReport } from '../schema/validationEngine';
import {
  AltarRecord,
  CthulhuAbyssProject,
  GimmickLinkEndpointKind,
  GimmickLinkRelationType,
  HistoryChangeMeta,
  importWorkbenchProject,
  ItemRecord,
  MapStateTileDelta,
  MonsterRecord,
  ResourceNodeRecord,
  upsertDatabaseRecord,
  WorkbenchRecordBase,
  WorkbenchValidationIssue,
} from '../workbench';
import {
  allocatePuzzleId,
  computeEffectiveFloorView,
  cycleGridDirection,
  directionArrowGlyph,
  getGimmickKindMeta,
  getPuzzleDesignData,
  GRID_DIRECTION_LABELS,
  isCellInRoom,
  MAP_STATE_ACTION_LABELS,
  updatePuzzleDesignData,
} from '../workbench/puzzleDesignOps';
import {
  ensureBrushForDatabaseRecord,
  resolveCellEffectiveData,
  ResolvedCellEffectiveData,
} from '../workbench/mapEntityResolver';
import {
  DatabaseEntityModal,
  EditableEntityCollection,
  seedStandardAbyssTemplateToProject,
} from './DatabaseEntityModal';
import { MapGimmickOverlaySvg } from './MapGimmickOverlaySvg';
import {
  AreaPaintTarget,
  CellTacticalSubPanel,
  GimmickInspectorTab,
  PendingMapLinkSource,
  RoomInspectorTab,
  StatesAndHazardsTab,
} from './MapPuzzleRightInspector';

function calcAutoCellPx(rows: number, cols: number): number {
  return Math.max(14, Math.min(44, Math.floor(620 / Math.max(rows, cols))));
}

type EditorToolMode =
  | 'paint'
  | 'erase'
  | 'fill'
  | 'room_rect'
  | 'select'
  | 'inspect'
  | 'gimmick'
  | 'area_paint'
  | 'link'
  | 'pan';

export interface ExternalMapFocusRequest {
  floorId: string;
  row?: number;
  col?: number;
  roomId?: string;
  gimmickId?: string;
  areaPaintTarget?: AreaPaintTarget;
  rightTab?: 'cell' | 'gimmick' | 'room' | 'state';
  nonce: number;
}

type PaletteCategory = 'all' | 'terrain' | 'doors_stairs' | 'monsters' | 'chests_springs' | 'altars_items';

interface CellCoord {
  row: number;
  col: number;
}

interface SelectionRect {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

interface CopiedCellItem {
  dr: number;
  dc: number;
  brushId: string;
  override?: CellOverride;
  zoneTag?: CellZoneTag;
  intentional?: boolean;
}

interface CopiedGimmickItem {
  dr: number;
  dc: number;
  gimmick: FloorGimmick;
}

interface CellClipboard {
  rows: number;
  cols: number;
  items: CopiedCellItem[];
  gimmicks: CopiedGimmickItem[];
}

interface CopiedEncounterConfig {
  brushId: string;
  override?: CellOverride;
  zoneTag?: CellZoneTag;
}

function normalizeRect(rect: SelectionRect) {
  return {
    minR: Math.min(rect.r1, rect.r2),
    maxR: Math.max(rect.r1, rect.r2),
    minC: Math.min(rect.c1, rect.c2),
    maxC: Math.max(rect.c1, rect.c2),
  };
}

function getBrushCategory(b: CustomBrush): PaletteCategory {
  if (b.object_type === 'wall' || b.object_type === 'floor') return 'terrain';
  if (b.object_type === 'door' || b.object_type === 'stairs') return 'doors_stairs';
  if (b.object_type === 'monster') return 'monsters';
  if (
    b.model_id === 'chest' ||
    b.model_id === 'spring_isis' ||
    b.model_id === 'spring_nut' ||
    b.item_props?.item_subtype === 'chest' ||
    b.item_props?.item_subtype === 'spring'
  ) {
    return 'chests_springs';
  }
  return 'altars_items';
}

function fuzzyMatchEntityQuery(
  rawQuery: string,
  brush: CustomBrush,
  modelLabel: string
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const haystack = `${brush.name} ${brush.id} ${modelLabel} ${brush.object_type} ${brush.ref_id ?? ''}`.toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.every((t) => haystack.includes(t))) return true;
  const compactTarget = `${brush.name}${brush.id}${modelLabel}`.toLowerCase();
  const compactQuery = q.replace(/\s+/g, '');
  if (!compactQuery) return true;
  let qi = 0;
  for (let i = 0; i < compactTarget.length && qi < compactQuery.length; i++) {
    if (compactTarget[i] === compactQuery[qi]) qi++;
  }
  return qi === compactQuery.length;
}

function applyBrushZoneTagToMap(
  nextZones: Record<string, CellZoneTag>,
  ck: string,
  targetBrush: CustomBrush | undefined
) {
  if (targetBrush?.model_id === 'floor_corridor') {
    nextZones[ck] = 'corridor';
  } else if (targetBrush?.model_id === 'floor_room') {
    nextZones[ck] = 'room';
  } else if (targetBrush?.model_id === 'terrain_special') {
    nextZones[ck] = 'special_terrain';
  } else if (targetBrush?.object_type === 'wall') {
    delete nextZones[ck];
  } else if (targetBrush?.object_type === 'floor') {
    const existing = nextZones[ck];
    if (existing === 'corridor' || existing === 'room' || existing === 'special_terrain') {
      delete nextZones[ck];
    }
  }
}

function getCellGlyph(
  b: CustomBrush | undefined,
  resolved: ResolvedCellEffectiveData
): string {
  if (!b) return '?';
  if (b.object_type === 'wall') return '';
  if (b.object_type === 'floor') {
    if (b.model_id === 'terrain_special') return '特';
    if (b.model_id === 'floor_corridor') return '道';
    return '';
  }
  if (b.object_type === 'stairs') {
    const dir = b.stairs_props?.direction ?? (b.model_id === 'stairs_up' ? 'up' : 'down');
    return dir === 'up' ? '上' : '下';
  }
  if (b.object_type === 'door') return '门';
  if (b.object_type === 'monster') {
    return resolved.isBoss ? '王' : '怪';
  }
  const m = resolved.modelId;
  if (m === 'chest' || resolved.itemProps?.item_subtype === 'chest') return '箱';
  if (m === 'spring_isis' || m === 'spring_nut' || resolved.itemProps?.item_subtype === 'spring') return '泉';
  if (
    m === 'altar_curse' ||
    m === 'altar_blessing' ||
    m === 'altar_demon' ||
    m === 'altar_goddess' ||
    resolved.itemProps?.item_subtype === 'altar'
  ) {
    return '坛';
  }
  if (m === 'key' || resolved.itemProps?.item_subtype === 'key') return '钥';
  if (m === 'potion_red' || m === 'potion_blue') return '药';
  if (m === 'gem_atk' || m === 'gem_def') return '晶';
  if (m === 'sword') return '剑';
  if (m === 'shield') return '盾';
  if (m === 'corpse') return '尸';
  if (m === 'pouch') return '袋';
  return resolved.name.slice(0, 1);
}

interface GridEditorViewProps {
  project: MagicTowerProjectSource;
  workbenchProject: CthulhuAbyssProject;
  unknownFieldsCount: number;
  validation: ValidationReport;
  externalMapFocus?: ExternalMapFocusRequest | null;
  onJumpToPuzzleWorkspace?: (subTab: 'rooms' | 'links' | 'puzzles' | 'hazards' | 'docs', targetId?: string) => void;
  onUpdateProject: (
    updater: (prev: MagicTowerProjectSource) => MagicTowerProjectSource,
    historyMeta?: HistoryChangeMeta
  ) => void;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onImportWorkbenchProject: (project: CthulhuAbyssProject, fileName?: string) => void;
  onSaveDiskFile: () => void;
  onSelectFloor: (floorId: string) => void;
  onAddFloor: (direction: 'above' | 'below') => void;
  onAddFloorAtLevel: (level: number) => void;
  onChangeFloorLevel: (floorId: string, nextLevel: number) => void;
  onDuplicateFloor: () => void;
  onDeleteFloor: (floorId: string) => void;
  onResizeGrid: (floorId: string, rows: number, cols: number, sealPerimeter: boolean) => void;
  onResetProject: () => void;
  onNotice: (msg: string) => void;
}

export const GridEditorView: React.FC<GridEditorViewProps> = ({
  project,
  workbenchProject,
  unknownFieldsCount,
  validation,
  externalMapFocus,
  onJumpToPuzzleWorkspace,
  onUpdateProject,
  onCommitWorkbenchChange,
  onImportWorkbenchProject,
  onSaveDiskFile,
  onSelectFloor,
  onAddFloor,
  onAddFloorAtLevel,
  onChangeFloorLevel,
  onDuplicateFloor,
  onDeleteFloor,
  onResizeGrid,
  onResetProject,
  onNotice,
}) => {
  const activeFloor = getActiveFloor(project);
  const activeFloorIndex = useMemo(
    () => Math.max(0, project.floors.findIndex((f) => f === activeFloor)),
    [project.floors, activeFloor]
  );
  const sortedFloorsDesc = useMemo(
    () => [...project.floors].sort((a, b) => b.floor_level - a.floor_level),
    [project.floors]
  );

  const [toolMode, setToolMode] = useState<EditorToolMode>('paint');
  const [roomStampKind, setRoomStampKind] = useState<'room' | 'corridor'>('room');
  const [paletteCategory, setPaletteCategory] = useState<PaletteCategory>('all');
  const [brushSearchQuery, setBrushSearchQuery] = useState('');
  const [draggingBrushId, setDraggingBrushId] = useState<string | null>(null);
  const [dragOverBrushId, setDragOverBrushId] = useState<string | null>(null);
  const [activeBrushId, setActiveBrushId] = useState<string>('floor_slate');
  const [painting, setPainting] = useState(false);
  const [selectedCell, setSelectedCell] = useState<CellCoord | null>(null);
  const [hoveredCell, setHoveredCell] = useState<CellCoord | null>(null);
  const [highlightedSet, setHighlightedSet] = useState<Set<string>>(new Set());

  // Selection / Clipboard / Room drag state
  const [selectionRect, setSelectionRect] = useState<SelectionRect | null>(null);
  const [draggingSelection, setDraggingSelection] = useState(false);
  const [draggingRoomRect, setDraggingRoomRect] = useState(false);
  const [clipboard, setClipboard] = useState<CellClipboard | null>(null);
  const [copiedEncounter, setCopiedEncounter] = useState<CopiedEncounterConfig | null>(null);

  // Pan & Wheel zoom state
  const [spacePressed, setSpacePressed] = useState(false);
  const [wheelZoomEnabled, setWheelZoomEnabled] = useState(true);
  const [panningState, setPanningState] = useState<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });
  const canvasScrollRef = useRef<HTMLDivElement | null>(null);

  // Target floor quick jump/create (00..50)
  const [jumpFloorInput, setJumpFloorInput] = useState<number>(2);

  // Grid resize state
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

  // Database entity modal state
  const [dbModal, setDbModal] = useState<{
    open: boolean;
    collection: EditableEntityCollection;
    editingRecord: WorkbenchRecordBase | null;
    bindToSelectedCell?: boolean;
  }>({ open: false, collection: 'monsters', editingRecord: null });

  // Puzzle / Mechanism / Room / Dynamic Map State interactive controls
  const [rightInspectorTab, setRightInspectorTab] = useState<'cell' | 'gimmick' | 'room' | 'state'>('cell');
  const [selectedGimmickId, setSelectedGimmickId] = useState<string | null>(null);
  const [activeGimmickKind, setActiveGimmickKind] = useState<GimmickKind>('switch');
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [activeMapStateId, setActiveMapStateId] = useState<string | null>(null);
  const [movingGimmickId, setMovingGimmickId] = useState<string | null>(null);
  const [areaPaintTarget, setAreaPaintTarget] = useState<AreaPaintTarget | null>(null);
  const [pendingLinkSource, setPendingLinkSource] = useState<PendingMapLinkSource | null>(null);
  const [pendingStateMoveFrom, setPendingStateMoveFrom] = useState<CellCoord | null>(null);
  const [activeHazardWaveKey, setActiveHazardWaveKey] = useState<{ hazardId: string; waveId: string } | null>(null);
  const [draggingAreaPaint, setDraggingAreaPaint] = useState(false);

  // Map visual overlay layers
  const [showRoomsLayer, setShowRoomsLayer] = useState(true);
  const [showTacticalLayer, setShowTacticalLayer] = useState(true);
  const [showLinksAndRangesLayer, setShowLinksAndRangesLayer] = useState(true);
  const [showHazardsLayer, setShowHazardsLayer] = useState(true);

  const lastHandledFocusNonceRef = useRef<number>(0);

  useEffect(() => {
    setDraftRows(activeFloor.grid.rows);
    setDraftCols(activeFloor.grid.cols);
    setPendingResize(null);
    setCellSizePx(calcAutoCellPx(activeFloor.grid.rows, activeFloor.grid.cols));
    setSelectedCell(null);
    setSelectionRect(null);
    setHighlightedSet(new Set());
    setSelectedGimmickId(null);
    setSelectedRoomId(null);
    setActiveMapStateId(null);
    setMovingGimmickId(null);
    setPendingStateMoveFrom(null);
    setActiveHazardWaveKey(null);
  }, [activeFloor.floor_id, activeFloor.grid.rows, activeFloor.grid.cols]);

  // Apply external jump/focus requests (from MazePuzzleWorkspaceView)
  useEffect(() => {
    if (!externalMapFocus || externalMapFocus.nonce === lastHandledFocusNonceRef.current) return;
    if (externalMapFocus.floorId && externalMapFocus.floorId !== activeFloor.floor_id) {
      onSelectFloor(externalMapFocus.floorId);
      return;
    }
    lastHandledFocusNonceRef.current = externalMapFocus.nonce;
    if (typeof externalMapFocus.row === 'number' && typeof externalMapFocus.col === 'number') {
      setSelectedCell({ row: externalMapFocus.row, col: externalMapFocus.col });
      setHighlightedSet(new Set([`${externalMapFocus.row}_${externalMapFocus.col}`]));
    }
    if (externalMapFocus.gimmickId) {
      setSelectedGimmickId(externalMapFocus.gimmickId);
    }
    if (externalMapFocus.roomId) {
      setSelectedRoomId(externalMapFocus.roomId);
    }
    if (externalMapFocus.areaPaintTarget) {
      setAreaPaintTarget(externalMapFocus.areaPaintTarget);
      setToolMode('area_paint');
      if (externalMapFocus.areaPaintTarget.kind === 'hazard_wave') {
        setActiveHazardWaveKey({
          hazardId: externalMapFocus.areaPaintTarget.hazardId,
          waveId: externalMapFocus.areaPaintTarget.waveId,
        });
      }
    }
    if (externalMapFocus.rightTab) {
      setRightInspectorTab(externalMapFocus.rightTab);
    }
  }, [externalMapFocus, activeFloor.floor_id, onSelectFloor]);

  // Spacebar pan + R key rotation shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        setSpacePressed(true);
      } else if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (selectedGimmickId) {
          const gm = (activeFloor.gimmicks ?? []).find((g) => g.id === selectedGimmickId);
          if (gm) {
            e.preventDefault();
            const nextDir = cycleGridDirection(gm.facing);
            onCommitWorkbenchChange(
              (prev) => ({
                ...prev,
                map: {
                  ...prev.map,
                  floors: prev.map.floors.map((fl) =>
                    fl.floor_id === activeFloor.floor_id
                      ? {
                          ...fl,
                          gimmicks: (fl.gimmicks ?? []).map((item) =>
                            item.id === gm.id ? { ...item, facing: nextDir } : item
                          ),
                        }
                      : fl
                  ),
                },
              }),
              { label: `旋转机关「${gm.name}」朝向`, scope: 'map', coalesceKey: `gmk_rot_${gm.id}` }
            );
            onNotice(`已旋转「${gm.name}」朝向为 ${GRID_DIRECTION_LABELS[nextDir]}`);
          }
        } else if (selectedCell) {
          const bId = activeFloor.cells[selectedCell.row]?.[selectedCell.col] ?? '';
          const b = project.brushes.find((item) => item.id === bId);
          if (b?.object_type === 'monster') {
            e.preventDefault();
            const ck = cellKey(selectedCell.row, selectedCell.col);
            const curDir = activeFloor.cell_overrides[ck]?.monster_tactical?.facing ?? 'south';
            const nextDir = cycleGridDirection(curDir);
            onUpdateProject(
              (prev) =>
                updateFloorInProject(prev, activeFloor.floor_id, (fl) => ({
                  ...fl,
                  cell_overrides: {
                    ...fl.cell_overrides,
                    [ck]: {
                      ...(fl.cell_overrides[ck] ?? {}),
                      monster_tactical: {
                        ...(fl.cell_overrides[ck]?.monster_tactical ?? {}),
                        facing: nextDir,
                      },
                    },
                  },
                })),
              { label: '旋转怪物朝向', scope: 'map', coalesceKey: `mon_rot_${ck}` }
            );
            onNotice(`已旋转怪物朝向为 ${GRID_DIRECTION_LABELS[nextDir]}`);
          }
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
        setPanningState((p) => (p.active ? { ...p, active: false } : p));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    selectedGimmickId,
    selectedCell,
    activeFloor.floor_id,
    activeFloor.gimmicks,
    activeFloor.cells,
    activeFloor.cell_overrides,
    project.brushes,
    onCommitWorkbenchChange,
    onUpdateProject,
    onNotice,
  ]);

  // Custom brush creator state
  const [showNewBrush, setShowNewBrush] = useState(false);
  const [newBrushName, setNewBrushName] = useState('');
  const [newBrushModel, setNewBrushModel] = useState<ModelId>('slime');
  const [newBrushColor, setNewBrushColor] = useState('#22c55e');
  const [newBrushLock, setNewBrushLock] = useState<LockType>('yellow');
  const [newBrushKeyColor, setNewBrushKeyColor] = useState<KeyColor>('yellow');
  const [newBrushStairDir, setNewBrushStairDir] = useState<'down' | 'up'>('up');
  const [newBrushTargetFloor, setNewBrushTargetFloor] = useState('floor_02');
  const [importDiagnostics, setImportDiagnostics] = useState<{
    filename: string;
    ok: boolean;
    migratedFromLegacy?: string;
    unknownCount: number;
    issues: WorkbenchValidationIssue[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const paintStrokeIdRef = useRef<number>(1);
  const paintStrokeModeRef = useRef<'paint' | 'toggle_erase'>('paint');
  const brushMap = useMemo(() => buildBrushLookup(project.brushes), [project.brushes]);
  const modelLabelMap = useMemo(
    () => new Map(MODEL_CATALOG.map((m) => [m.model_id, m.label])),
    []
  );
  const activeBrush = brushMap.get(activeBrushId) ?? project.brushes[0];

  const intentionalSet = useMemo(() => {
    const set = new Set<string>(activeFloor.intentional_unreachable_cells ?? []);
    for (const [ck, ov] of Object.entries(activeFloor.cell_overrides)) {
      if (ov?.intentional_unreachable) set.add(ck);
    }
    return set;
  }, [activeFloor.intentional_unreachable_cells, activeFloor.cell_overrides]);

  const filteredBrushes = useMemo(() => {
    return project.brushes.filter((b) => {
      if (paletteCategory !== 'all' && getBrushCategory(b) !== paletteCategory) return false;
      return fuzzyMatchEntityQuery(brushSearchQuery, b, modelLabelMap.get(b.model_id) ?? '');
    });
  }, [project.brushes, paletteCategory, brushSearchQuery, modelLabelMap]);

  const puzzleData = useMemo(() => getPuzzleDesignData(workbenchProject), [workbenchProject]);
  const floorGimmicks = activeFloor.gimmicks ?? [];
  const gimmickAtCellMap = useMemo(() => {
    const map = new Map<string, FloorGimmick>();
    floorGimmicks.forEach((g) => map.set(cellKey(g.row, g.col), g));
    return map;
  }, [floorGimmicks]);
  const roomsOnFloor = useMemo(
    () => puzzleData.rooms.filter((r) => r.floor_id === activeFloor.floor_id),
    [puzzleData.rooms, activeFloor.floor_id]
  );
  const statesOnFloor = useMemo(
    () =>
      puzzleData.map_states
        .filter((s) => s.floor_id === activeFloor.floor_id)
        .sort((a, b) => a.order_index - b.order_index),
    [puzzleData.map_states, activeFloor.floor_id]
  );
  const activeMapState = useMemo(
    () => statesOnFloor.find((s) => s.id === activeMapStateId),
    [statesOnFloor, activeMapStateId]
  );
  const hazardsOnFloor = useMemo(
    () => puzzleData.hazards.filter((h) => h.floor_id === activeFloor.floor_id),
    [puzzleData.hazards, activeFloor.floor_id]
  );
  const effectiveView = useMemo(
    () => computeEffectiveFloorView(activeFloor, activeMapState),
    [activeFloor, activeMapState]
  );

  const dbEntities = useMemo(() => {
    const dbs = workbenchProject.databases;
    const list: Array<{
      collection: EditableEntityCollection;
      categoryLabel: string;
      record: WorkbenchRecordBase;
    }> = [];
    dbs.monsters.forEach((m) => list.push({ collection: 'monsters', categoryLabel: m.is_boss ? 'Boss' : '怪物', record: m }));
    dbs.chests_and_nodes.forEach((n) =>
      list.push({
        collection: 'chests_and_nodes',
        categoryLabel: n.node_kind === 'spring' ? '圣泉' : n.node_kind === 'chest' ? '宝箱' : '资源',
        record: n,
      })
    );
    dbs.altars.forEach((a) => list.push({ collection: 'altars', categoryLabel: '祭坛', record: a }));
    dbs.items.forEach((it) => list.push({ collection: 'items', categoryLabel: '道具', record: it }));
    return list;
  }, [workbenchProject.databases]);

  const setAreaPaintWithTool = (target: AreaPaintTarget | null) => {
    setAreaPaintTarget(target);
    setPendingStateMoveFrom(null);
    if (target) {
      setToolMode('area_paint');
    } else if (toolMode === 'area_paint') {
      setToolMode('inspect');
    }
  };

  const applyAreaPaintCell = (row: number, col: number, forceAdd = false) => {
    if (!areaPaintTarget) return;

    if (areaPaintTarget.kind === 'gimmick_affected') {
      onCommitWorkbenchChange(
        (prev) => ({
          ...prev,
          map: {
            ...prev.map,
            floors: prev.map.floors.map((fl) => {
              if (fl.floor_id !== activeFloor.floor_id) return fl;
              return {
                ...fl,
                gimmicks: (fl.gimmicks ?? []).map((gm) => {
                  if (gm.id !== areaPaintTarget.gimmickId) return gm;
                  const exists = gm.affected_cells.some((p) => p.row === row && p.col === col);
                  const nextCells = exists
                    ? forceAdd
                      ? gm.affected_cells
                      : gm.affected_cells.filter((p) => !(p.row === row && p.col === col))
                    : [...gm.affected_cells, { row, col }];
                  return { ...gm, affected_cells: nextCells };
                }),
              };
            }),
          },
        }),
        { label: '涂抹机关影响格', scope: 'map', coalesceKey: `area_gmk_${areaPaintTarget.gimmickId}` }
      );
      return;
    }

    if (areaPaintTarget.kind === 'monster_aggro') {
      const targetCk = cellKey(areaPaintTarget.row, areaPaintTarget.col);
      onUpdateProject(
        (prev) =>
          updateFloorInProject(prev, activeFloor.floor_id, (fl) => {
            const ov = fl.cell_overrides[targetCk] ?? {};
            const tac = ov.monster_tactical ?? {};
            const cur = tac.aggro_custom_cells ?? [];
            const exists = cur.some((p) => p.row === row && p.col === col);
            const next = exists
              ? forceAdd
                ? cur
                : cur.filter((p) => !(p.row === row && p.col === col))
              : [...cur, { row, col }];
            return {
              ...fl,
              cell_overrides: {
                ...fl.cell_overrides,
                [targetCk]: {
                  ...ov,
                  monster_tactical: {
                    ...tac,
                    aggro_shape: 'custom_cells',
                    aggro_custom_cells: next,
                  },
                },
              },
            };
          }),
        { label: '涂抹怪物索敌范围', scope: 'map', coalesceKey: `area_aggro_${targetCk}` }
      );
      return;
    }

    if (areaPaintTarget.kind === 'room_cells') {
      onCommitWorkbenchChange(
        (prev) =>
          updatePuzzleDesignData(prev, (cur) => ({
            ...cur,
            rooms: cur.rooms.map((rm) => {
              if (rm.id !== areaPaintTarget.roomId) return rm;
              const exists = rm.cells.some((p) => p.row === row && p.col === col);
              const nextCells = exists
                ? forceAdd
                  ? rm.cells
                  : rm.cells.filter((p) => !(p.row === row && p.col === col))
                : [...rm.cells, { row, col }];
              return { ...rm, cells: nextCells };
            }),
          })),
        { label: '涂抹房间格子区域', scope: 'project', coalesceKey: `area_room_${areaPaintTarget.roomId}` }
      );
      return;
    }

    if (areaPaintTarget.kind === 'hazard_wave') {
      onCommitWorkbenchChange(
        (prev) =>
          updatePuzzleDesignData(prev, (cur) => ({
            ...cur,
            hazards: cur.hazards.map((hz) => {
              if (hz.id !== areaPaintTarget.hazardId) return hz;
              return {
                ...hz,
                waves: hz.waves.map((w) => {
                  if (w.id !== areaPaintTarget.waveId) return w;
                  const exists = w.danger_cells.some((p) => p.row === row && p.col === col);
                  const nextCells = exists
                    ? forceAdd
                      ? w.danger_cells
                      : w.danger_cells.filter((p) => !(p.row === row && p.col === col))
                    : [...w.danger_cells, { row, col }];
                  return { ...w, danger_cells: nextCells };
                }),
              };
            }),
          })),
        { label: '涂抹危险区域波次格', scope: 'project', coalesceKey: `area_haz_${areaPaintTarget.waveId}` }
      );
      return;
    }

    if (areaPaintTarget.kind === 'state_delta') {
      if (areaPaintTarget.action === 'move_from') {
        if (!pendingStateMoveFrom) {
          setPendingStateMoveFrom({ row, col });
          onNotice(`已选定地块移动起点 [${row},${col}]，请点击目标移动落点格`);
          return;
        }
        const fromPt = pendingStateMoveFrom;
        setPendingStateMoveFrom(null);
        const delta: MapStateTileDelta = {
          id: `d_${Date.now().toString(36)}_${row}_${col}`,
          row,
          col,
          action: 'move_from',
          source_row: fromPt.row,
          source_col: fromPt.col,
          brush_id: activeFloor.cells[fromPt.row]?.[fromPt.col],
        };
        onCommitWorkbenchChange(
          (prev) =>
            updatePuzzleDesignData(prev, (cur) => ({
              ...cur,
              map_states: cur.map_states.map((st) =>
                st.id === areaPaintTarget.stateId
                  ? { ...st, tile_deltas: [...st.tile_deltas, delta] }
                  : st
              ),
            })),
          { label: '录制动态状态地块移动', scope: 'project' }
        );
        onNotice(`已录制地块移动：[${fromPt.row},${fromPt.col}] -> [${row},${col}]`);
        return;
      }

      onCommitWorkbenchChange(
        (prev) =>
          updatePuzzleDesignData(prev, (cur) => ({
            ...cur,
            map_states: cur.map_states.map((st) => {
              if (st.id !== areaPaintTarget.stateId) return st;
              const existingIdx = st.tile_deltas.findIndex(
                (d) => d.row === row && d.col === col && d.action === areaPaintTarget.action
              );
              if (existingIdx >= 0 && !forceAdd) {
                return {
                  ...st,
                  tile_deltas: st.tile_deltas.filter((_, i) => i !== existingIdx),
                };
              }
              if (existingIdx >= 0 && forceAdd) return st;
              const delta: MapStateTileDelta = {
                id: `d_${Date.now().toString(36)}_${row}_${col}`,
                row,
                col,
                action: areaPaintTarget.action,
                brush_id:
                  areaPaintTarget.action === 'appear' || areaPaintTarget.action === 'replace_brush'
                    ? activeBrushId
                    : undefined,
                rotation_deg: areaPaintTarget.action === 'rotate_tile' ? 90 : undefined,
              };
              return { ...st, tile_deltas: [...st.tile_deltas, delta] };
            }),
          })),
        {
          label: `录制动态状态 (${MAP_STATE_ACTION_LABELS[areaPaintTarget.action]})`,
          scope: 'project',
          coalesceKey: `st_delta_${areaPaintTarget.stateId}`,
        }
      );
    }
  };

  const handleCompletePendingLinkAtCell = (row: number, col: number) => {
    if (!pendingLinkSource) return;
    const ck = cellKey(row, col);
    const targetBrush = brushMap.get(activeFloor.cells[row]?.[col] ?? '');
    const targetGimmick = gimmickAtCellMap.get(ck);
    const targetRoom = roomsOnFloor.find((rm) => isCellInRoom(rm, row, col));

    if (pendingLinkSource.mode === 'monster_relation') {
      if (targetBrush?.object_type !== 'monster') {
        onNotice('请点击一个放置了怪物的格子，以建立怪物保护/仇恨转移关系');
        return;
      }
      if (
        pendingLinkSource.sourceFloorId === activeFloor.floor_id &&
        pendingLinkSource.sourceId === ck
      ) {
        onNotice('不能将怪物自身设为关系目标，请点击另一只怪物');
        return;
      }
      const newRel: MonsterTacticalRelation = {
        id: `mrel_${Date.now().toString(36)}`,
        target_floor_id: activeFloor.floor_id,
        target_row: row,
        target_col: col,
        relation_kind: pendingLinkSource.monsterRelationKind ?? 'protects',
        notes: '',
      };
      onUpdateProject(
        (prev) =>
          updateFloorInProject(prev, pendingLinkSource.sourceFloorId, (fl) => {
            const ov = fl.cell_overrides[pendingLinkSource.sourceId] ?? {};
            const tac = ov.monster_tactical ?? {};
            return {
              ...fl,
              cell_overrides: {
                ...fl.cell_overrides,
                [pendingLinkSource.sourceId]: {
                  ...ov,
                  monster_tactical: {
                    ...tac,
                    relations: [...(tac.relations ?? []), newRel],
                  },
                },
              },
            };
          }),
        { label: `建立怪物战术关系 -> [${row},${col}]`, scope: 'map' }
      );
      setPendingLinkSource(null);
      onNotice(`已建立怪物关系：${pendingLinkSource.sourceLabel} -> [${row},${col}]`);
      return;
    }

    let targetKind: GimmickLinkEndpointKind | null = null;
    let targetId = '';
    let targetLabel = '';

    if (targetGimmick) {
      targetKind = 'gimmick';
      targetId = targetGimmick.id;
      targetLabel = targetGimmick.name;
    } else if (targetBrush?.object_type === 'monster') {
      targetKind = 'monster_cell';
      targetId = ck;
      targetLabel = `怪物 [${row},${col}]`;
    } else if (targetRoom) {
      targetKind = 'room';
      targetId = targetRoom.id;
      targetLabel = targetRoom.name;
    }

    if (!targetKind || !targetId) {
      onNotice('当前格没有机关、怪物或特殊房间，请点击有效目标格建立联动');
      return;
    }
    if (
      targetKind === pendingLinkSource.sourceKind &&
      targetId === pendingLinkSource.sourceId &&
      activeFloor.floor_id === pendingLinkSource.sourceFloorId
    ) {
      onNotice('不能连接对象自身，请点击目标对象');
      return;
    }

    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => {
          const nextId = allocatePuzzleId(
            cur.gimmick_links.map((l) => l.id),
            'LNK'
          );
          return {
            ...cur,
            gimmick_links: [
              ...cur.gimmick_links,
              {
                id: nextId,
                label: `${pendingLinkSource.sourceLabel} -> ${targetLabel}`,
                source_kind: pendingLinkSource.sourceKind,
                source_floor_id: pendingLinkSource.sourceFloorId,
                source_id: pendingLinkSource.sourceId,
                target_kind: targetKind!,
                target_floor_id: activeFloor.floor_id,
                target_id: targetId,
                relation_type: 'triggers' as GimmickLinkRelationType,
                condition_text: '',
                notes: '',
              },
            ],
          };
        }),
      { label: `建立联动 ${pendingLinkSource.sourceLabel} -> ${targetLabel}`, scope: 'project' }
    );
    setPendingLinkSource(null);
    onNotice(`已建立联动：${pendingLinkSource.sourceLabel} -> ${targetLabel}`);
  };

  const applyCellBrush = (row: number, col: number, strokeId: number, brushOverrideId?: string) => {
    const targetBrushId = brushOverrideId ?? activeBrushId;
    const targetBrush = brushMap.get(targetBrushId);
    onUpdateProject(
      (prev) =>
        updateFloorInProject(prev, activeFloor.floor_id, (floor) => {
          const ck = cellKey(row, col);
          const nextCells = floor.cells.map((r, rIdx) =>
            rIdx === row ? r.map((c, cIdx) => (cIdx === col ? targetBrushId : c)) : r
          );
          const nextOverrides = { ...floor.cell_overrides };
          delete nextOverrides[ck];

          const nextExtras = floor.extra_placements ? { ...floor.extra_placements } : undefined;
          if (nextExtras && ck in nextExtras) {
            delete nextExtras[ck];
          }

          const nextZones = { ...(floor.zone_cells ?? {}) };
          applyBrushZoneTagToMap(nextZones, ck, targetBrush);

          return {
            ...floor,
            cells: nextCells,
            cell_overrides: nextOverrides,
            zone_cells: nextZones,
            ...(nextExtras ? { extra_placements: nextExtras } : {}),
          };
        }),
      {
        label: `绘制格子 (${targetBrush?.name || targetBrushId})`,
        scope: 'map',
        coalesceKey: `paint_stroke_${strokeId}`,
        coalesceWindowMs: 15000,
      }
    );
  };

  const eraseCell = (row: number, col: number, strokeId: number) => {
    const ck = cellKey(row, col);
    onUpdateProject(
      (prev) =>
        updateFloorInProject(prev, activeFloor.floor_id, (floor) => {
          const nextCells = floor.cells.map((r, rIdx) =>
            rIdx === row ? r.map((c, cIdx) => (cIdx === col ? 'floor_slate' : c)) : r
          );
          const nextOverrides = { ...floor.cell_overrides };
          delete nextOverrides[ck];
          const nextZones = floor.zone_cells ? { ...floor.zone_cells } : undefined;
          if (nextZones) delete nextZones[ck];
          const nextExtras = floor.extra_placements ? { ...floor.extra_placements } : undefined;
          if (nextExtras) delete nextExtras[ck];
          const nextIntentional = floor.intentional_unreachable_cells
            ? floor.intentional_unreachable_cells.filter((k) => k !== ck)
            : undefined;
          return {
            ...floor,
            cells: nextCells,
            cell_overrides: nextOverrides,
            ...(nextZones ? { zone_cells: nextZones } : {}),
            ...(nextExtras ? { extra_placements: nextExtras } : {}),
            ...(nextIntentional ? { intentional_unreachable_cells: nextIntentional } : {}),
          };
        }),
      {
        label: '擦除格子',
        scope: 'map',
        coalesceKey: `erase_stroke_${strokeId}`,
        coalesceWindowMs: 15000,
      }
    );
  };

  const runFloodFill = (startRow: number, startCol: number) => {
    const { rows, cols } = activeFloor.grid;
    const sourceId = activeFloor.cells[startRow]?.[startCol];
    if (!sourceId || sourceId === activeBrushId) return;

    const queue: CellCoord[] = [{ row: startRow, col: startCol }];
    const visited = new Set<string>([`${startRow}_${startCol}`]);
    const targets: CellCoord[] = [];
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      targets.push(curr);
      for (const [dr, dc] of dirs) {
        const nr = curr.row + dr;
        const nc = curr.col + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const vk = `${nr}_${nc}`;
        if (visited.has(vk)) continue;
        if (activeFloor.cells[nr][nc] !== sourceId) continue;
        visited.add(vk);
        queue.push({ row: nr, col: nc });
      }
    }

    onUpdateProject(
      (prev) =>
        updateFloorInProject(prev, activeFloor.floor_id, (floor) => {
          const nextCells = floor.cells.map((r) => [...r]);
          const nextOverrides = { ...floor.cell_overrides };
          const nextZones = { ...(floor.zone_cells ?? {}) };
          for (const pt of targets) {
            const ck = cellKey(pt.row, pt.col);
            nextCells[pt.row][pt.col] = activeBrushId;
            delete nextOverrides[ck];
            applyBrushZoneTagToMap(nextZones, ck, activeBrush);
          }
          return {
            ...floor,
            cells: nextCells,
            cell_overrides: nextOverrides,
            zone_cells: nextZones,
          };
        }),
      { label: `区域填充 (${targets.length} 格)`, scope: 'map' }
    );
    onNotice(`已填充 ${targets.length} 个连续格子为「${activeBrush?.name || activeBrushId}」`);
  };

  const applyRoomOrCorridorRect = (rect: SelectionRect, kind: 'room' | 'corridor') => {
    const { minR, maxR, minC, maxC } = normalizeRect(rect);
    const h = maxR - minR + 1;
    const w = maxC - minC + 1;

    onUpdateProject(
      (prev) =>
        updateFloorInProject(prev, activeFloor.floor_id, (floor) => {
          const nextCells = floor.cells.map((r) => [...r]);
          const nextOverrides = { ...floor.cell_overrides };
          const nextZones = { ...(floor.zone_cells ?? {}) };

          for (let r = minR; r <= maxR; r++) {
            for (let c = minC; c <= maxC; c++) {
              const ck = cellKey(r, c);
              delete nextOverrides[ck];
              if (kind === 'room' && h >= 3 && w >= 3) {
                const isPerimeter = r === minR || r === maxR || c === minC || c === maxC;
                if (isPerimeter) {
                  nextCells[r][c] = 'wall_stone';
                  delete nextZones[ck];
                } else {
                  nextCells[r][c] = brushMap.has('floor_room') ? 'floor_room' : 'floor_slate';
                  nextZones[ck] = 'room';
                }
              } else if (kind === 'room') {
                nextCells[r][c] = brushMap.has('floor_room') ? 'floor_room' : 'floor_slate';
                nextZones[ck] = 'room';
              } else {
                nextCells[r][c] = brushMap.has('floor_corridor') ? 'floor_corridor' : 'floor_slate';
                nextZones[ck] = 'corridor';
              }
            }
          }
          return {
            ...floor,
            cells: nextCells,
            cell_overrides: nextOverrides,
            zone_cells: nextZones,
          };
        }),
      {
        label: kind === 'room' ? `绘制房间 (${h}×${w})` : `绘制通道 (${h}×${w})`,
        scope: 'map',
      }
    );
    onNotice(
      kind === 'room'
        ? `已生成 ${h}×${w} 房间区域`
        : `已铺设 ${h}×${w} 通道区域`
    );
  };

  const handleCanvasContainerMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button === 1 || spacePressed || toolMode === 'pan') {
      const container = canvasScrollRef.current;
      if (!container) return;
      e.preventDefault();
      setPanningState({
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        scrollLeft: container.scrollLeft,
        scrollTop: container.scrollTop,
      });
    }
  };

  const handleCanvasContainerMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!panningState.active) return;
    const container = canvasScrollRef.current;
    if (!container) return;
    container.scrollLeft = panningState.scrollLeft - (e.clientX - panningState.startX);
    container.scrollTop = panningState.scrollTop - (e.clientY - panningState.startY);
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!wheelZoomEnabled && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 3 : -3;
    setCellSizePx((s) => Math.max(12, Math.min(56, s + delta)));
  };

  const handleCellPointerDown = (row: number, col: number, e: React.MouseEvent) => {
    if (e.button === 1 || spacePressed || toolMode === 'pan') return;
    const ck = cellKey(row, col);

    if (movingGimmickId) {
      const gm = floorGimmicks.find((g) => g.id === movingGimmickId);
      if (gm) {
        onCommitWorkbenchChange(
          (prev) => ({
            ...prev,
            map: {
              ...prev.map,
              floors: prev.map.floors.map((fl) =>
                fl.floor_id === activeFloor.floor_id
                  ? {
                      ...fl,
                      gimmicks: (fl.gimmicks ?? []).map((item) =>
                        item.id === movingGimmickId ? { ...item, row, col } : item
                      ),
                    }
                  : fl
              ),
            },
          }),
          { label: `移动机关「${gm.name}」至 [${row},${col}]`, scope: 'map' }
        );
        setSelectedGimmickId(movingGimmickId);
        setSelectedCell({ row, col });
        onNotice(`已将机关「${gm.name}」移动到 [${row},${col}]`);
      }
      setMovingGimmickId(null);
      return;
    }

    if (pendingLinkSource) {
      handleCompletePendingLinkAtCell(row, col);
      return;
    }

    if (toolMode === 'area_paint' && areaPaintTarget) {
      setDraggingAreaPaint(areaPaintTarget.kind !== 'state_delta' || areaPaintTarget.action !== 'move_from');
      applyAreaPaintCell(row, col, false);
      return;
    }

    if (toolMode === 'link') {
      const existingGimmick = gimmickAtCellMap.get(ck);
      const cellBrush = brushMap.get(activeFloor.cells[row]?.[col] ?? '');
      const containingRoom = roomsOnFloor.find((rm) => isCellInRoom(rm, row, col));
      if (existingGimmick) {
        setPendingLinkSource({
          sourceKind: 'gimmick',
          sourceFloorId: activeFloor.floor_id,
          sourceId: existingGimmick.id,
          sourceLabel: existingGimmick.name,
          mode: 'gimmick_link',
        });
        onNotice(`已选中联动起点「${existingGimmick.name}」，请继续点击目标机关/怪物/房间（支持切换楼层）`);
      } else if (cellBrush?.object_type === 'monster') {
        setPendingLinkSource({
          sourceKind: 'monster_cell',
          sourceFloorId: activeFloor.floor_id,
          sourceId: ck,
          sourceLabel: `怪物 [${row},${col}]`,
          mode: 'gimmick_link',
        });
        onNotice(`已选中怪物 [${row},${col}] 作为触发起点，请点击目标机关/房间`);
      } else if (containingRoom) {
        setPendingLinkSource({
          sourceKind: 'room',
          sourceFloorId: activeFloor.floor_id,
          sourceId: containingRoom.id,
          sourceLabel: containingRoom.name,
          mode: 'gimmick_link',
        });
        onNotice(`已选中房间「${containingRoom.name}」作为起点，请点击目标对象`);
      } else {
        onNotice('请先在画板放置机关、怪物或定义房间，再点选作为联动起点');
      }
      return;
    }

    if (toolMode === 'gimmick') {
      const existing = gimmickAtCellMap.get(ck);
      if (existing) {
        setSelectedGimmickId(existing.id);
        setSelectedCell({ row, col });
        setRightInspectorTab('gimmick');
        if (e.shiftKey) {
          const nextDir = cycleGridDirection(existing.facing);
          onCommitWorkbenchChange(
            (prev) => ({
              ...prev,
              map: {
                ...prev.map,
                floors: prev.map.floors.map((fl) =>
                  fl.floor_id === activeFloor.floor_id
                    ? {
                        ...fl,
                        gimmicks: (fl.gimmicks ?? []).map((g) =>
                          g.id === existing.id ? { ...g, facing: nextDir } : g
                        ),
                      }
                    : fl
                ),
              },
            }),
            { label: `旋转机关朝向 ${existing.name}`, scope: 'map' }
          );
          onNotice(`已旋转「${existing.name}」朝向为 ${GRID_DIRECTION_LABELS[nextDir]}`);
        }
        return;
      }

      const kindMeta = getGimmickKindMeta(activeGimmickKind);
      const allIds = workbenchProject.map.floors.flatMap((fl) => (fl.gimmicks ?? []).map((g) => g.id));
      const newId = allocatePuzzleId(allIds, 'GMK');
      const containingRoom = roomsOnFloor.find((rm) => isCellInRoom(rm, row, col));
      const newGimmick: FloorGimmick = {
        id: newId,
        name: `${kindMeta.label} ${newId}`,
        kind: activeGimmickKind,
        row,
        col,
        width: 1,
        height: 1,
        facing: 'south',
        attack_line_length:
          activeGimmickKind === 'crossbow' || activeGimmickKind === 'hidden_arrow' ? 4 : 0,
        trigger_condition: '',
        target_scope: '',
        affected_cells: [],
        post_trigger_state: '',
        linked_gimmick_refs: [],
        initial_active: true,
        repeatable: true,
        room_id: containingRoom?.id,
        tint_color: kindMeta.default_color,
        notes: '',
      };
      onCommitWorkbenchChange(
        (prev) => ({
          ...prev,
          map: {
            ...prev.map,
            floors: prev.map.floors.map((fl) =>
              fl.floor_id === activeFloor.floor_id
                ? { ...fl, gimmicks: [...(fl.gimmicks ?? []), newGimmick] }
                : fl
            ),
          },
        }),
        { label: `放置机关「${newGimmick.name}」`, scope: 'map' }
      );
      setSelectedGimmickId(newId);
      setSelectedCell({ row, col });
      setRightInspectorTab('gimmick');
      onNotice(`已在 [${row},${col}] 放置机关「${newGimmick.name}」（按 R 键可快速旋转朝向）`);
      return;
    }

    if (toolMode === 'inspect') {
      setSelectedCell({ row, col });
      const gm = gimmickAtCellMap.get(ck);
      const rm = roomsOnFloor.find((r) => isCellInRoom(r, row, col));
      if (gm) {
        setSelectedGimmickId(gm.id);
        setRightInspectorTab('gimmick');
      } else {
        setRightInspectorTab('cell');
      }
      if (rm) setSelectedRoomId(rm.id);
      return;
    }
    if (toolMode === 'fill') {
      runFloodFill(row, col);
      return;
    }
    if (toolMode === 'select') {
      setSelectionRect({ r1: row, c1: col, r2: row, c2: col });
      setSelectedCell({ row, col });
      const gm = gimmickAtCellMap.get(ck);
      if (gm) setSelectedGimmickId(gm.id);
      setDraggingSelection(true);
      return;
    }
    if (toolMode === 'room_rect') {
      setSelectionRect({ r1: row, c1: col, r2: row, c2: col });
      setDraggingRoomRect(true);
      return;
    }

    const nextStroke = paintStrokeIdRef.current + 1;
    paintStrokeIdRef.current = nextStroke;
    setPainting(true);
    if (toolMode === 'erase') {
      paintStrokeModeRef.current = 'toggle_erase';
      eraseCell(row, col, nextStroke);
    } else {
      const currentCellBrushId = activeFloor.cells[row]?.[col];
      const currentOvRef = activeFloor.cell_overrides[ck]?.ref_id?.trim() ?? '';
      const activeBrushRef = activeBrush?.ref_id?.trim() ?? '';
      const isSameEntity =
        currentCellBrushId === activeBrushId &&
        activeBrushId !== 'floor_slate' &&
        (!currentOvRef || currentOvRef === activeBrushRef);
      if (isSameEntity) {
        paintStrokeModeRef.current = 'toggle_erase';
        eraseCell(row, col, nextStroke);
      } else {
        paintStrokeModeRef.current = 'paint';
        applyCellBrush(row, col, nextStroke);
      }
    }
  };

  const handleCellEnter = (row: number, col: number) => {
    setHoveredCell({ row, col });
    if (panningState.active) return;
    if (draggingAreaPaint && toolMode === 'area_paint' && areaPaintTarget) {
      applyAreaPaintCell(row, col, true);
      return;
    }
    if (draggingSelection && selectionRect) {
      setSelectionRect((prev) => (prev ? { ...prev, r2: row, c2: col } : null));
      return;
    }
    if (draggingRoomRect && selectionRect) {
      setSelectionRect((prev) => (prev ? { ...prev, r2: row, c2: col } : null));
      return;
    }
    if (painting) {
      if (toolMode === 'erase') {
        eraseCell(row, col, paintStrokeIdRef.current);
      } else if (toolMode === 'paint') {
        if (paintStrokeModeRef.current === 'toggle_erase') {
          if (activeFloor.cells[row]?.[col] === activeBrushId) {
            eraseCell(row, col, paintStrokeIdRef.current);
          }
        } else {
          applyCellBrush(row, col, paintStrokeIdRef.current);
        }
      }
    }
  };

  const handlePointerRelease = () => {
    if (draggingRoomRect && selectionRect) {
      applyRoomOrCorridorRect(selectionRect, roomStampKind);
      setSelectionRect(null);
    }
    setPainting(false);
    setDraggingAreaPaint(false);
    setDraggingSelection(false);
    setDraggingRoomRect(false);
    setPanningState((p) => (p.active ? { ...p, active: false } : p));
  };

  // Selection operations: Copy / Cut / Paste / Clear / Batch Paint / Zone Tag / Intentional Isolate
  const copyCurrentSelection = (cutAfter = false) => {
    if (!selectionRect) return;
    const { minR, maxR, minC, maxC } = normalizeRect(selectionRect);
    const items: CopiedCellItem[] = [];
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const ck = cellKey(r, c);
        const ov = activeFloor.cell_overrides[ck];
        items.push({
          dr: r - minR,
          dc: c - minC,
          brushId: activeFloor.cells[r][c],
          override: ov ? (JSON.parse(JSON.stringify(ov)) as CellOverride) : undefined,
          zoneTag: activeFloor.zone_cells?.[ck],
          intentional: intentionalSet.has(ck),
        });
      }
    }
    const gimmicksInRect: CopiedGimmickItem[] = (activeFloor.gimmicks ?? [])
      .filter((gm) => gm.row >= minR && gm.row <= maxR && gm.col >= minC && gm.col <= maxC)
      .map((gm) => ({
        dr: gm.row - minR,
        dc: gm.col - minC,
        gimmick: JSON.parse(JSON.stringify(gm)) as FloorGimmick,
      }));
    setClipboard({ rows: maxR - minR + 1, cols: maxC - minC + 1, items, gimmicks: gimmicksInRect });

    if (cutAfter) {
      onUpdateProject(
        (prev) =>
          updateFloorInProject(prev, activeFloor.floor_id, (floor) => {
            const nextCells = floor.cells.map((r) => [...r]);
            const nextOverrides = { ...floor.cell_overrides };
            const nextZones = floor.zone_cells ? { ...floor.zone_cells } : undefined;
            for (let r = minR; r <= maxR; r++) {
              for (let c = minC; c <= maxC; c++) {
                const ck = cellKey(r, c);
                nextCells[r][c] = 'floor_slate';
                delete nextOverrides[ck];
                if (nextZones) delete nextZones[ck];
              }
            }
            const nextGimmicks = (floor.gimmicks ?? []).filter(
              (gm) => !(gm.row >= minR && gm.row <= maxR && gm.col >= minC && gm.col <= maxC)
            );
            return {
              ...floor,
              cells: nextCells,
              cell_overrides: nextOverrides,
              ...(nextZones ? { zone_cells: nextZones } : {}),
              gimmicks: nextGimmicks,
            };
          }),
        { label: `剪切选区 (${items.length} 格)`, scope: 'map' }
      );
      onNotice(`已剪切 ${items.length} 格${gimmicksInRect.length > 0 ? `及 ${gimmicksInRect.length} 个机关` : ''}，点击目标起点格后点「粘贴」完成移动`);
    } else {
      onNotice(`已复制 ${maxR - minR + 1}×${maxC - minC + 1} 选区（${items.length} 格${gimmicksInRect.length > 0 ? ` + ${gimmicksInRect.length} 机关` : ''}）`);
    }
  };

  const pasteClipboardAtSelection = () => {
    if (!clipboard) return;
    const anchor = selectionRect
      ? { row: Math.min(selectionRect.r1, selectionRect.r2), col: Math.min(selectionRect.c1, selectionRect.c2) }
      : selectedCell ?? { row: 1, col: 1 };

    let pastedCount = 0;
    const allExistingGmkIds = new Set<string>(
      workbenchProject.map.floors.flatMap((fl) => (fl.gimmicks ?? []).map((g) => g.id))
    );
    onUpdateProject(
      (prev) =>
        updateFloorInProject(prev, activeFloor.floor_id, (floor) => {
          const nextCells = floor.cells.map((r) => [...r]);
          const nextOverrides = { ...floor.cell_overrides };
          const nextZones = { ...(floor.zone_cells ?? {}) };
          const intentionalList = new Set(floor.intentional_unreachable_cells ?? []);

          for (const item of clipboard.items) {
            const tr = anchor.row + item.dr;
            const tc = anchor.col + item.dc;
            if (tr < 0 || tr >= floor.grid.rows || tc < 0 || tc >= floor.grid.cols) continue;
            const ck = cellKey(tr, tc);
            nextCells[tr][tc] = item.brushId;
            if (item.override) nextOverrides[ck] = JSON.parse(JSON.stringify(item.override));
            else delete nextOverrides[ck];
            if (item.zoneTag) nextZones[ck] = item.zoneTag;
            else delete nextZones[ck];
            if (item.intentional) intentionalList.add(ck);
            pastedCount++;
          }

          const pastedGimmicks: FloorGimmick[] = [...(floor.gimmicks ?? [])];
          for (const cg of clipboard.gimmicks ?? []) {
            const tr = anchor.row + cg.dr;
            const tc = anchor.col + cg.dc;
            if (tr < 0 || tr >= floor.grid.rows || tc < 0 || tc >= floor.grid.cols) continue;
            const newId = allocatePuzzleId(allExistingGmkIds, 'GMK');
            allExistingGmkIds.add(newId);
            const drShift = tr - cg.gimmick.row;
            const dcShift = tc - cg.gimmick.col;
            pastedGimmicks.push({
              ...JSON.parse(JSON.stringify(cg.gimmick)),
              id: newId,
              row: tr,
              col: tc,
              affected_cells: (cg.gimmick.affected_cells ?? []).map((pt) => ({
                row: pt.row + drShift,
                col: pt.col + dcShift,
              })),
            });
          }

          return {
            ...floor,
            cells: nextCells,
            cell_overrides: nextOverrides,
            zone_cells: nextZones,
            intentional_unreachable_cells: Array.from(intentionalList),
            gimmicks: pastedGimmicks,
          };
        }),
      { label: `粘贴选区到 [${anchor.row}, ${anchor.col}]`, scope: 'map' }
    );
    setSelectionRect({
      r1: anchor.row,
      c1: anchor.col,
      r2: Math.min(activeFloor.grid.rows - 1, anchor.row + clipboard.rows - 1),
      c2: Math.min(activeFloor.grid.cols - 1, anchor.col + clipboard.cols - 1),
    });
    onNotice(`已粘贴 ${pastedCount} 格到 [${anchor.row}, ${anchor.col}]`);
  };

  const batchPaintSelection = () => {
    if (!selectionRect) return;
    const { minR, maxR, minC, maxC } = normalizeRect(selectionRect);
    const count = (maxR - minR + 1) * (maxC - minC + 1);
    onUpdateProject(
      (prev) =>
        updateFloorInProject(prev, activeFloor.floor_id, (floor) => {
          const nextCells = floor.cells.map((r) => [...r]);
          const nextOverrides = { ...floor.cell_overrides };
          const nextZones = { ...(floor.zone_cells ?? {}) };
          for (let r = minR; r <= maxR; r++) {
            for (let c = minC; c <= maxC; c++) {
              const ck = cellKey(r, c);
              nextCells[r][c] = activeBrushId;
              delete nextOverrides[ck];
              applyBrushZoneTagToMap(nextZones, ck, activeBrush);
            }
          }
          return {
            ...floor,
            cells: nextCells,
            cell_overrides: nextOverrides,
            zone_cells: nextZones,
          };
        }),
      { label: `批量放置「${activeBrush?.name || activeBrushId}」(${count} 格)`, scope: 'map' }
    );
    onNotice(`已在选区批量放置 ${count} 个「${activeBrush?.name || activeBrushId}」`);
  };

  const applyZoneTagToSelection = (tag: CellZoneTag | 'clear') => {
    if (!selectionRect) return;
    const { minR, maxR, minC, maxC } = normalizeRect(selectionRect);
    onUpdateProject(
      (prev) =>
        updateFloorInProject(prev, activeFloor.floor_id, (floor) => {
          const nextZones = { ...(floor.zone_cells ?? {}) };
          for (let r = minR; r <= maxR; r++) {
            for (let c = minC; c <= maxC; c++) {
              const ck = cellKey(r, c);
              if (tag === 'clear') delete nextZones[ck];
              else nextZones[ck] = tag;
            }
          }
          return { ...floor, zone_cells: nextZones };
        }),
      { label: tag === 'clear' ? '清除选区标签' : `标记区域 (${tag})`, scope: 'map' }
    );
    onNotice(tag === 'clear' ? '已清除选区区域标签' : `已标记选区为 ${tag}`);
  };

  const toggleIntentionalSelection = (mark: boolean) => {
    if (!selectionRect) return;
    const { minR, maxR, minC, maxC } = normalizeRect(selectionRect);
    onUpdateProject(
      (prev) =>
        updateFloorInProject(prev, activeFloor.floor_id, (floor) => {
          const set = new Set<string>(floor.intentional_unreachable_cells ?? []);
          const nextOverrides = { ...floor.cell_overrides };
          for (let r = minR; r <= maxR; r++) {
            for (let c = minC; c <= maxC; c++) {
              const ck = cellKey(r, c);
              if (mark) {
                set.add(ck);
              } else {
                set.delete(ck);
                if (nextOverrides[ck]?.intentional_unreachable) {
                  nextOverrides[ck] = { ...nextOverrides[ck], intentional_unreachable: false };
                }
              }
            }
          }
          return {
            ...floor,
            intentional_unreachable_cells: Array.from(set),
            cell_overrides: nextOverrides,
          };
        }),
      { label: mark ? '标记有意隔离区' : '取消有意隔离区', scope: 'map' }
    );
    onNotice(mark ? '已将该区域标记为「有意隔离区（密室/彩蛋）」，校验将放行' : '已取消有意隔离区标记');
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

  const handleCreateBrush = () => {
    const trimmed = newBrushName.trim();
    if (!trimmed) {
      onNotice('请先输入自定义实体名称');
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
          newBrushLock === 'yellow' ||
          newBrushLock === 'blue' ||
          newBrushLock === 'red' ||
          newBrushLock === 'gold' ||
          newBrushLock === 'rainbow'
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
      created.monster_props = {
        hp: 100,
        atk: 30,
        def: 8,
        gold: 10,
        is_boss: modelItem.model_id === 'wizard_boss',
      };
    } else if (objectType === 'item') {
      const mId = modelItem.model_id;
      const isKey = mId === 'key';
      const isChest = mId === 'chest';
      const isSpring = mId === 'spring_isis' || mId === 'spring_nut';
      const isAltar =
        mId === 'altar_curse' ||
        mId === 'altar_blessing' ||
        mId === 'altar_demon' ||
        mId === 'altar_goddess';
      const isCorpse = mId === 'corpse';
      const isPouch = mId === 'pouch';
      const subtype = isKey
        ? 'key'
        : isChest
        ? 'chest'
        : isSpring
        ? 'spring'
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
        value: isKey ? 1 : isChest ? 100 : isAltar || isCorpse || isPouch || isSpring ? 1 : 50,
        ...(isSpring ? { spring_kind: mId === 'spring_nut' ? 'nut' : 'isis' } : {}),
        ...(isChest ? { chest_tier: 'normal' } : {}),
      };
    }

    onUpdateProject(
      (prev) => ({
        ...prev,
        brushes: [...prev.brushes, created],
        updated_at: new Date().toISOString(),
      }),
      { label: `新建实体「${created.name}」`, scope: 'map' }
    );
    setActiveBrushId(created.id);
    setToolMode('paint');
    setNewBrushName('');
    setShowNewBrush(false);
    onNotice(`已创建自定义实体「${created.name}」`);
  };

  const handleUpdateActiveBrush = (patch: Partial<CustomBrush>) => {
    onUpdateProject(
      (prev) => ({
        ...prev,
        brushes: prev.brushes.map((b) => (b.id === activeBrush.id ? { ...b, ...patch } : b)),
        updated_at: new Date().toISOString(),
      }),
      {
        label: `编辑实体「${activeBrush.name}」`,
        scope: 'map',
        coalesceKey: `brush_edit_${activeBrush.id}`,
      }
    );
  };

  const handleReorderEntityCards = (fromBrushId: string, toBrushId: string) => {
    if (!fromBrushId || !toBrushId || fromBrushId === toBrushId) return;
    onUpdateProject(
      (prev) => {
        const fromIdx = prev.brushes.findIndex((b) => b.id === fromBrushId);
        const toIdx = prev.brushes.findIndex((b) => b.id === toBrushId);
        if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
        const nextBrushes = [...prev.brushes];
        const [moved] = nextBrushes.splice(fromIdx, 1);
        nextBrushes.splice(toIdx, 0, moved);
        return {
          ...prev,
          brushes: nextBrushes,
          updated_at: new Date().toISOString(),
        };
      },
      { label: '调整实体卡片位置', scope: 'map' }
    );
  };

  const handleDeleteCustomBrush = (brushId: string) => {
    onUpdateProject(
      (prev) => ({
        ...prev,
        brushes: prev.brushes.filter((b) => b.id !== brushId),
        floors: prev.floors.map((fl) => ({
          ...fl,
          cells: fl.cells.map((row) => row.map((id) => (id === brushId ? 'floor_slate' : id))),
        })),
        updated_at: new Date().toISOString(),
      }),
      { label: '删除自定义实体', scope: 'map' }
    );
    if (activeBrushId === brushId) setActiveBrushId('floor_slate');
    onNotice('已删除自定义实体，所有楼层原格子已转为地板');
  };

  const handleSelectDbEntityForPaint = (
    collection: EditableEntityCollection,
    record: WorkbenchRecordBase
  ) => {
    let selectedBrushId = '';
    onCommitWorkbenchChange(
      (prev) => {
        const ensured = ensureBrushForDatabaseRecord(prev, collection, record);
        selectedBrushId = ensured.brush.id;
        return ensured.project;
      },
      { label: `绑定数据库实体「${record.name}」`, scope: 'map', coalesceKey: `ensure_db_brush_${record.id}` }
    );
    if (selectedBrushId) {
      setActiveBrushId(selectedBrushId);
      setToolMode('paint');
    }
  };

  const handleSaveDatabaseEntity = (
    collection: EditableEntityCollection,
    record: WorkbenchRecordBase,
    isNew: boolean
  ) => {
    let syncedBrushId = '';
    const bindTargetCell = dbModal.bindToSelectedCell ? selectedCell : null;

    onCommitWorkbenchChange(
      (prev) => {
        const upserted = upsertDatabaseRecord(prev, collection, record);
        const ensured = ensureBrushForDatabaseRecord(upserted.project, collection, upserted.record);
        syncedBrushId = ensured.brush.id;

        if (bindTargetCell) {
          const ck = cellKey(bindTargetCell.row, bindTargetCell.col);
          return {
            ...ensured.project,
            map: {
              ...ensured.project.map,
              floors: ensured.project.map.floors.map((fl) => {
                if (fl.floor_id !== activeFloor.floor_id) return fl;
                const nextCells = fl.cells.map((rowArr, rIdx) =>
                  rIdx === bindTargetCell.row
                    ? rowArr.map((cid, cIdx) => (cIdx === bindTargetCell.col ? ensured.brush.id : cid))
                    : rowArr
                );
                return {
                  ...fl,
                  cells: nextCells,
                  cell_overrides: {
                    ...fl.cell_overrides,
                    [ck]: {
                      ...(fl.cell_overrides[ck] ?? {}),
                      ref_id: record.id,
                      db_collection: collection,
                    },
                  },
                };
              }),
            },
          };
        }

        return ensured.project;
      },
      {
        label: isNew ? `新建数据库对象「${record.name}」` : `更新数据库对象「${record.name}」`,
        scope: 'database',
      }
    );

    if (syncedBrushId && !bindTargetCell) {
      setActiveBrushId(syncedBrushId);
      setToolMode('paint');
    }
    onNotice(
      isNew
        ? `已创建「${record.name} (${record.id})」并同步至实体库`
        : `已更新「${record.name} (${record.id})」，所有关联地图格已实时同步`
    );
  };

  const handleSeedStandardTemplate = () => {
    onCommitWorkbenchChange(
      (prev) => {
        const res = seedStandardAbyssTemplateToProject(prev);
        let nextProj = res.project;
        res.project.databases.monsters.forEach((m) => {
          nextProj = ensureBrushForDatabaseRecord(nextProj, 'monsters', m).project;
        });
        res.project.databases.chests_and_nodes.forEach((n) => {
          nextProj = ensureBrushForDatabaseRecord(nextProj, 'chests_and_nodes', n).project;
        });
        res.project.databases.altars.forEach((a) => {
          nextProj = ensureBrushForDatabaseRecord(nextProj, 'altars', a).project;
        });
        res.project.databases.items.forEach((it) => {
          nextProj = ensureBrushForDatabaseRecord(nextProj, 'items', it).project;
        });
        return nextProj;
      },
      { label: '导入深渊标准图鉴模板', scope: 'database' }
    );
    onNotice('已按需导入克苏鲁深渊标准图鉴条目（怪物/5阶宝箱/双圣泉/双祭坛）');
  };

  const handleImportProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = importWorkbenchProject(text);
      if (!res.ok || !res.project) {
        setImportDiagnostics({
          filename: file.name,
          ok: false,
          unknownCount: res.unknownFields.length,
          issues: res.issues,
        });
        onNotice(`导入失败：发现 ${res.issues.length} 项错误，未覆盖当前项目`);
        return;
      }

      onImportWorkbenchProject(res.project, file.name);
      setSelectedCell(null);
      if (res.issues.length > 0) {
        setImportDiagnostics({
          filename: file.name,
          ok: true,
          migratedFromLegacy: res.migratedFromLegacy,
          unknownCount: res.unknownFields.length,
          issues: res.issues,
        });
      }
      const migMsg = res.migratedFromLegacy ? `（已从旧版 ${res.migratedFromLegacy} 迁移）` : '';
      const unkMsg =
        res.unknownFields.length > 0 ? `，无损保留 ${res.unknownFields.length} 项扩展字段` : '';
      onNotice(
        `已载入项目源文件${migMsg}（共 ${res.project.map.floors.length} 层${unkMsg}）`
      );
    } catch (err) {
      setImportDiagnostics({
        filename: file.name,
        ok: false,
        unknownCount: 0,
        issues: [
          {
            id: 'file_read_error',
            severity: 'error',
            category: 'data_types',
            path: '$',
            title: '文件读取异常',
            detail: err instanceof Error ? err.message : '导入项目源文件失败',
          },
        ],
      });
      onNotice(err instanceof Error ? err.message : '导入项目源文件失败');
    } finally {
      e.target.value = '';
    }
  };

  const updateSelectedOverride = (patch: Partial<CellOverride>) => {
    if (!selectedCell) return;
    const key = cellKey(selectedCell.row, selectedCell.col);
    onUpdateProject(
      (prev) =>
        updateFloorInProject(prev, activeFloor.floor_id, (floor) => ({
          ...floor,
          cell_overrides: {
            ...floor.cell_overrides,
            [key]: {
              ...floor.cell_overrides[key],
              ...patch,
            },
          },
        })),
      {
        label: `编辑单格属性 [${selectedCell.row}, ${selectedCell.col}]`,
        scope: 'map',
        coalesceKey: `cell_override_${activeFloor.floor_id}_${key}`,
      }
    );
  };

  const selectedKey = selectedCell ? cellKey(selectedCell.row, selectedCell.col) : '';
  const selectedBrush = selectedCell
    ? brushMap.get(activeFloor.cells[selectedCell.row]?.[selectedCell.col] ?? '')
    : undefined;
  const selectedOverride = selectedCell ? activeFloor.cell_overrides[selectedKey] : undefined;
  const selectedResolved = selectedCell
    ? resolveCellEffectiveData(selectedBrush, selectedOverride, workbenchProject.databases)
    : undefined;
  const selectedOverlaps: FloorOverlapPlacement[] = selectedCell
    ? activeFloor.extra_placements?.[selectedKey] ?? []
    : [];
  const hoverBrush = hoveredCell
    ? brushMap.get(activeFloor.cells[hoveredCell.row]?.[hoveredCell.col] ?? '')
    : undefined;
  const hoverOverride = hoveredCell
    ? activeFloor.cell_overrides[cellKey(hoveredCell.row, hoveredCell.col)]
    : undefined;
  const hoverResolved = hoveredCell
    ? resolveCellEffectiveData(hoverBrush, hoverOverride, workbenchProject.databases)
    : undefined;

  const compatibleDbCandidates = useMemo(() => {
    if (!selectedBrush) return [];
    const dbs = workbenchProject.databases;
    if (selectedBrush.object_type === 'monster') {
      return dbs.monsters.map((m) => ({
        collection: 'monsters' as EditableEntityCollection,
        record: m as WorkbenchRecordBase,
      }));
    }
    if (selectedBrush.object_type === 'item') {
      return [
        ...dbs.chests_and_nodes.map((n) => ({
          collection: 'chests_and_nodes' as EditableEntityCollection,
          record: n as WorkbenchRecordBase,
        })),
        ...dbs.altars.map((a) => ({
          collection: 'altars' as EditableEntityCollection,
          record: a as WorkbenchRecordBase,
        })),
        ...dbs.items.map((it) => ({
          collection: 'items' as EditableEntityCollection,
          record: it as WorkbenchRecordBase,
        })),
      ];
    }
    return [];
  }, [selectedBrush, workbenchProject.databases]);

  const clearCellOverlaps = (ck: string) => {
    onUpdateProject(
      (prev) =>
        updateFloorInProject(prev, activeFloor.floor_id, (floor) => {
          const nextExtras = { ...(floor.extra_placements ?? {}) };
          delete nextExtras[ck];
          return {
            ...floor,
            extra_placements: nextExtras,
          };
        }),
      { label: `清理重叠资源 (${ck})`, scope: 'map' }
    );
    onNotice('已清理当前格子的重叠资源记录');
  };

  const applyCopiedEncounterToTarget = () => {
    if (!copiedEncounter || !selectedCell) return;
    const ck = cellKey(selectedCell.row, selectedCell.col);
    onUpdateProject(
      (prev) =>
        updateFloorInProject(prev, activeFloor.floor_id, (floor) => {
          const nextCells = floor.cells.map((r, rIdx) =>
            rIdx === selectedCell.row
              ? r.map((c, cIdx) => (cIdx === selectedCell.col ? copiedEncounter.brushId : c))
              : r
          );
          const nextOverrides = { ...floor.cell_overrides };
          if (copiedEncounter.override) {
            nextOverrides[ck] = JSON.parse(JSON.stringify(copiedEncounter.override));
          } else {
            delete nextOverrides[ck];
          }
          const nextZones = { ...(floor.zone_cells ?? {}) };
          if (copiedEncounter.zoneTag) nextZones[ck] = copiedEncounter.zoneTag;
          return {
            ...floor,
            cells: nextCells,
            cell_overrides: nextOverrides,
            zone_cells: nextZones,
          };
        }),
      { label: `应用配置到 [${selectedCell.row}, ${selectedCell.col}]`, scope: 'map' }
    );
    onNotice(`已将已复制配置应用到 [${selectedCell.row}, ${selectedCell.col}]`);
  };

  const selectionBounds = selectionRect ? normalizeRect(selectionRect) : null;

  return (
    <div
      className="w-full h-full overflow-y-auto bg-[#0b0e14] px-5 py-4"
      onMouseUp={handlePointerRelease}
      onMouseLeave={handlePointerRelease}
    >
      <div className="max-w-[1460px] mx-auto space-y-4">
        {/* Multi-Floor Tower Manager Strip (00..50) */}
        <section className="bg-[#111622] border border-white/10 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-xs font-semibold text-slate-300 mr-1 whitespace-nowrap">
              深渊楼层 (00–50)
            </span>
            <div className="flex flex-wrap items-center gap-1 bg-[#0a0d14] p-1 rounded-lg border border-white/8 max-w-[680px] max-h-24 overflow-y-auto">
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
            <div className="flex items-center gap-1 bg-[#0a0d14] border border-white/10 rounded-lg px-2 py-1">
              <span className="text-[11px] text-slate-400 whitespace-nowrap">指定层</span>
              <input
                type="number"
                min={MIN_FLOOR_LEVEL}
                max={MAX_FLOOR_LEVEL}
                value={jumpFloorInput}
                onChange={(e) => setJumpFloorInput(Number(e.target.value))}
                className="w-12 px-1.5 py-0.5 rounded bg-[#111622] border border-white/10 text-xs font-mono-tabular text-white text-center"
              />
              <button
                type="button"
                onClick={() => onAddFloorAtLevel(jumpFloorInput)}
                className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[11px] text-slate-100 cursor-pointer whitespace-nowrap"
              >
                新建/跳转
              </button>
            </div>

            <button
              type="button"
              onClick={() => onAddFloor('above')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-medium text-amber-200 cursor-pointer whitespace-nowrap"
            >
              <ArrowUpToLine className="w-3.5 h-3.5" />
              <span>上方新增</span>
            </button>
            <button
              type="button"
              onClick={() => onAddFloor('below')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-xs font-medium text-sky-200 cursor-pointer whitespace-nowrap"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>下方新增</span>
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
        <div className="grid grid-cols-1 xl:grid-cols-[350px_1fr_320px] gap-5 items-start">
          {/* Left Panel: Floor Config + DB Entities + Shared Brushes */}
          <aside className="bg-[#111622] border border-white/10 rounded-xl p-4 space-y-4">
            <div className="space-y-2.5 border-b border-white/10 pb-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">01. 楼层参数与空间</h2>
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
                  onClick={onSaveDiskFile}
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>导出项目文件</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>导入项目文件</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.abyss.json,.mtproj.json"
                  onChange={handleImportProjectFile}
                  className="hidden"
                />
              </div>
              {unknownFieldsCount > 0 && (
                <p className="text-[11px] font-mono-tabular text-sky-300/90">
                  已无损挂载 {unknownFieldsCount} 项未知扩展字段，编辑保存不会丢失。
                </p>
              )}

              <div className="grid grid-cols-[1fr_76px] gap-2 pt-1">
                <label className="text-xs text-slate-400 space-y-1">
                  <span>本层名称</span>
                  <input
                    type="text"
                    value={activeFloor.floor_name}
                    onChange={(e) =>
                      onUpdateProject(
                        (prev) =>
                          updateFloorInProject(prev, activeFloor.floor_id, (fl) => ({
                            ...fl,
                            floor_name: e.target.value,
                          })),
                        {
                          label: '修改楼层名称',
                          scope: 'map',
                          coalesceKey: `floor_name_${activeFloor.floor_id}`,
                        }
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-xs text-slate-100"
                  />
                </label>
                <label className="text-xs text-slate-400 space-y-1">
                  <span>层号 (00-50)</span>
                  <input
                    type="number"
                    min={MIN_FLOOR_LEVEL}
                    max={MAX_FLOOR_LEVEL}
                    value={activeFloor.floor_level}
                    onChange={(e) => onChangeFloorLevel(activeFloor.floor_id, Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-xs font-mono-tabular text-slate-100 text-center"
                  />
                </label>
              </div>

              <div className="space-y-1">
                <label className="block text-xs text-slate-400 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span>楼层 ID (floor_id)</span>
                    {(!activeFloor.floor_id.trim() ||
                      !/^[a-z][a-z0-9_]*$/.test(activeFloor.floor_id)) && (
                      <button
                        type="button"
                        onClick={() => {
                          const suggested = `floor_${String(activeFloor.floor_level).padStart(2, '0')}`;
                          onUpdateProject(
                            (prev) => ({
                              ...prev,
                              active_floor_id: suggested,
                              floors: prev.floors.map((fl, idx) =>
                                idx === activeFloorIndex ? { ...fl, floor_id: suggested } : fl
                              ),
                              updated_at: new Date().toISOString(),
                            }),
                            {
                              label: '按层号填入标准 floor_id',
                              scope: 'map',
                            }
                          );
                        }}
                        className="text-[11px] text-amber-300 hover:text-amber-200 underline cursor-pointer"
                      >
                        按层号填入 (floor_{String(activeFloor.floor_level).padStart(2, '0')})
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={activeFloor.floor_id}
                    placeholder={`例如 floor_${String(activeFloor.floor_level).padStart(2, '0')}`}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const targetIdx = activeFloorIndex;
                      onUpdateProject(
                        (prev) => ({
                          ...prev,
                          active_floor_id: nextId,
                          floors: prev.floors.map((fl, idx) =>
                            idx === targetIdx ? { ...fl, floor_id: nextId } : fl
                          ),
                          updated_at: new Date().toISOString(),
                        }),
                        {
                          label: '修改楼层 ID',
                          scope: 'map',
                          coalesceKey: `floor_id_edit_${targetIdx}`,
                        }
                      );
                    }}
                    className={`w-full px-2.5 py-1.5 rounded bg-[#0a0d14] border text-xs font-mono-tabular text-slate-100 ${
                      !activeFloor.floor_id.trim() ||
                      !/^[a-z][a-z0-9_]*$/.test(activeFloor.floor_id) ||
                      project.floors.filter((f) => f.floor_id === activeFloor.floor_id).length > 1
                        ? 'border-amber-500/60'
                        : 'border-white/12'
                    }`}
                  />
                </label>
                {!activeFloor.floor_id.trim() ? (
                  <p className="text-[11px] text-amber-300">
                    尚未填写楼层 ID；保存或切换其他模块时会提示确认。
                  </p>
                ) : project.floors.filter((f) => f.floor_id === activeFloor.floor_id).length > 1 ? (
                  <p className="text-[11px] text-rose-300">
                    当前楼层 ID 与其他楼层重复，保存或切换模块时会弹出提醒。
                  </p>
                ) : !/^[a-z][a-z0-9_]*$/.test(activeFloor.floor_id) ? (
                  <p className="text-[11px] text-amber-300/90">
                    建议使用小写字母、数字和下划线（如 floor_01）；保存或切换模块时会提示。
                  </p>
                ) : null}
              </div>

              <div className="bg-[#0a0d14] border border-white/8 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">本层网格尺寸 (5~50)</span>
                  <span className="font-mono-tabular text-slate-400">
                    {activeFloor.grid.rows} × {activeFloor.grid.cols}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {[12, 21, 31, 41, 50].map((dim) => (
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
                    行数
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
                    列数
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
                    onClick={() => requestGridResize(draftRows, draftCols)}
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

            {/* Unified Database Objects Section */}
            <div className="space-y-2.5 border-b border-white/10 pb-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">02. 项目数据库对象 · 点击绘制</h2>
                <span className="text-[11px] font-mono-tabular text-slate-400">
                  {dbEntities.length} 项
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['monsters', '+ 怪物'],
                    ['chests_and_nodes', '+ 箱/泉'],
                    ['altars', '+ 祭坛'],
                    ['items', '+ 道具'],
                  ] as Array<[EditableEntityCollection, string]>
                ).map(([col, btnLabel]) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() =>
                      setDbModal({
                        open: true,
                        collection: col,
                        editingRecord: null,
                        bindToSelectedCell: false,
                      })
                    }
                    className="px-1.5 py-1 rounded bg-white/5 hover:bg-white/12 border border-white/10 text-[11px] text-slate-200 cursor-pointer whitespace-nowrap text-center"
                  >
                    {btnLabel}
                  </button>
                ))}
              </div>

              {dbEntities.length === 0 ? (
                <div className="bg-[#0a0d14] border border-white/8 rounded-lg p-3 space-y-2">
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    当前项目数据库为空（默认不预填充假数据）。你可以点击上方按钮新建怪物/宝箱/圣泉/祭坛，或按需导入标准模板：
                  </p>
                  <button
                    type="button"
                    onClick={handleSeedStandardTemplate}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-xs font-medium text-sky-200 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>导入克苏鲁深渊标准图鉴模板</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-1 max-h-[180px] overflow-y-auto pr-1">
                  {dbEntities.map(({ collection, categoryLabel, record }) => {
                    const linkedBrush = project.brushes.find((b) => b.ref_id === record.id);
                    const isSelected = Boolean(linkedBrush && linkedBrush.id === activeBrushId && toolMode === 'paint');
                    const swatchColor =
                      (record as MonsterRecord).tint_color ||
                      (record as ResourceNodeRecord).tint_color ||
                      (record as AltarRecord).tint_color ||
                      (record as ItemRecord).tint_color ||
                      '#f59e0b';
                    return (
                      <div
                        key={record.id}
                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-xs ${
                          isSelected
                            ? 'bg-amber-500/18 border-amber-400 text-amber-100'
                            : 'bg-[#0b0e14] border-white/8 text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectDbEntityForPaint(collection, record)}
                          className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <span
                            className="w-3 h-3 rounded-sm shrink-0 border border-white/25"
                            style={getSwatchBackgroundStyle(swatchColor)}
                          />
                          <span className="text-[10px] font-mono-tabular text-slate-400 shrink-0">
                            [{categoryLabel}]
                          </span>
                          <span className="truncate font-medium">{record.name}</span>
                        </button>
                        <button
                          type="button"
                          title="编辑此数据库条目"
                          onClick={() =>
                            setDbModal({
                              open: true,
                              collection,
                              editingRecord: record,
                              bindToSelectedCell: false,
                            })
                          }
                          className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Entity List + Custom Entity Creator */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">03. 地形与实体</h2>
                <button
                  type="button"
                  onClick={() => setShowNewBrush((v) => !v)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新建实体</span>
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={brushSearchQuery}
                  onChange={(e) => setBrushSearchQuery(e.target.value)}
                  placeholder="模糊搜索实体名称 / ID / 模型..."
                  className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-[#0a0d14] border border-white/10 focus:border-amber-400/60 outline-none text-xs text-slate-100 placeholder:text-slate-500"
                />
                {brushSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setBrushSearchQuery('')}
                    title="清空搜索"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1 bg-[#0a0d14] p-1 rounded-lg border border-white/8">
                {(
                  [
                    ['all', '全部'],
                    ['terrain', '地形'],
                    ['doors_stairs', '门梯'],
                    ['monsters', '怪物'],
                    ['chests_springs', '箱泉'],
                    ['altars_items', '坛道具'],
                  ] as Array<[PaletteCategory, string]>
                ).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPaletteCategory(cat)}
                    className={`px-2 py-1 rounded text-[11px] cursor-pointer whitespace-nowrap ${
                      paletteCategory === cat
                        ? 'bg-slate-700 text-white font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {showNewBrush && (
                <div className="bg-[#0a0d14] border border-amber-500/35 rounded-lg p-3 space-y-2.5">
                  <div className="text-xs font-semibold text-amber-300">新建自定义实体</div>
                  <label className="block text-xs text-slate-400 space-y-1">
                    <span>自定义实体名称</span>
                    <input
                      type="text"
                      placeholder="例如：黄金史莱姆 / 二层彩门"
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
                          if (found) {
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
                      <span className="text-xs text-slate-400">实体与模型色调</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={isRainbowTint(newBrushColor) ? '#f43f5e' : newBrushColor}
                          onChange={(e) => setNewBrushColor(e.target.value)}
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
                            <option value="gold">金锁 (gold)</option>
                            <option value="rainbow">彩锁 (rainbow)</option>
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
                            <option value="gold">金钥匙 (gold)</option>
                            <option value="rainbow">彩钥匙 (rainbow)</option>
                            <option value="none">通用 (none)</option>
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
                      添加到实体库
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
                <span>拖拽卡片可自定义摆放顺序（{filteredBrushes.length} 项）</span>
                {brushSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setBrushSearchQuery('')}
                    className="text-amber-300 hover:text-amber-200 cursor-pointer"
                  >
                    重置搜索
                  </button>
                )}
              </div>

              {filteredBrushes.length === 0 ? (
                <div className="rounded-lg border border-white/8 bg-[#0a0d14] px-3 py-4 text-center text-xs text-slate-400">
                  没有匹配的实体，请更换关键词或切换分类。
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 max-h-[240px] overflow-y-auto pr-1">
                  {filteredBrushes.map((b) => {
                    const isSelected = b.id === activeBrushId;
                    const isDragging = draggingBrushId === b.id;
                    const isDragTarget = dragOverBrushId === b.id && draggingBrushId !== b.id;
                    return (
                      <div
                        key={b.id}
                        role="button"
                        tabIndex={0}
                        draggable
                        onDragStart={(e) => {
                          setDraggingBrushId(b.id);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', b.id);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverBrushId !== b.id) setDragOverBrushId(b.id);
                        }}
                        onDragLeave={() => {
                          if (dragOverBrushId === b.id) setDragOverBrushId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const sourceId = e.dataTransfer.getData('text/plain') || draggingBrushId;
                          if (sourceId) handleReorderEntityCards(sourceId, b.id);
                          setDraggingBrushId(null);
                          setDragOverBrushId(null);
                        }}
                        onDragEnd={() => {
                          setDraggingBrushId(null);
                          setDragOverBrushId(null);
                        }}
                        onClick={() => {
                          setActiveBrushId(b.id);
                          if (toolMode !== 'fill' && toolMode !== 'paint') {
                            setToolMode('paint');
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveBrushId(b.id);
                            if (toolMode !== 'fill' && toolMode !== 'paint') {
                              setToolMode('paint');
                            }
                          }
                        }}
                        title={`${b.name} (${b.id}) · 可拖拽卡片调整位置`}
                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-left text-xs border transition-all cursor-pointer select-none ${
                          isSelected && (toolMode === 'paint' || toolMode === 'fill')
                            ? 'bg-amber-500/20 border-amber-400 text-amber-100 font-semibold'
                            : 'bg-[#0b0e14] border-white/8 text-slate-300 hover:border-white/20'
                        } ${isDragging ? 'opacity-45 scale-[0.98]' : ''} ${
                          isDragTarget ? 'ring-2 ring-sky-400 bg-sky-500/15' : ''
                        }`}
                      >
                        <GripVertical className="w-3 h-3 text-slate-500 shrink-0 cursor-grab" />
                        <span
                          className="w-3 h-3 rounded-sm shrink-0 border border-white/20"
                          style={getSwatchBackgroundStyle(b.tint_color)}
                        />
                        <span className="truncate flex-1">{b.name}</span>
                        {b.ref_id && (
                          <span className="text-[9px] font-mono-tabular text-sky-300 shrink-0">
                            DB
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {activeBrush && (
                <div className="bg-[#0a0d14] border border-white/8 rounded-lg p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>当前实体属性</span>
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
                        title="删除此自定义实体"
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

          {/* Center Panel: Toolbar + 2D Grid Canvas */}
          <section className="bg-[#111622] border border-white/10 rounded-xl p-4 flex flex-col gap-3 min-w-0">
            {/* Editing Modes & Zoom Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-3">
              <div className="flex flex-wrap items-center gap-1 bg-[#0a0d14] p-1 rounded-lg border border-white/8">
                {(
                  [
                    ['paint', '绘制', Paintbrush],
                    ['erase', '擦除', Eraser],
                    ['fill', '填充', PaintBucket],
                    ['room_rect', '房间/通道', SquareDashed],
                    ['select', '框选/移动', MousePointer],
                    ['gimmick', '放置机关', Zap],
                    ['area_paint', '区域涂抹', Crosshair],
                    ['link', '联动拉线', Link2],
                    ['inspect', '属性', SlidersHorizontal],
                    ['pan', '平移', Hand],
                  ] as Array<[EditorToolMode, string, React.ComponentType<{ className?: string }>]>
                ).map(([mode, label, Icon]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setToolMode(mode);
                      if (mode === 'gimmick') setRightInspectorTab('gimmick');
                      if (mode === 'inspect') setRightInspectorTab('cell');
                    }}
                    className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                      toolMode === mode
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {/* Zoom + Pan Controls */}
              <div className="flex flex-wrap items-center gap-2 bg-[#0a0d14] px-2.5 py-1 rounded-lg border border-white/8">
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
                  className="w-20 sm:w-24 accent-amber-500 cursor-pointer"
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
                <button
                  type="button"
                  onClick={() => setWheelZoomEnabled((v) => !v)}
                  className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer whitespace-nowrap ${
                    wheelZoomEnabled
                      ? 'bg-sky-500/15 border-sky-500/40 text-sky-200'
                      : 'bg-white/5 border-white/10 text-slate-400'
                  }`}
                >
                  滚轮缩放
                </button>
              </div>
            </div>

            {/* Dynamic Map States + Overlay Layers Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#0a0d14] border border-white/8 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-400 flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-sky-400" />
                  <span>地图状态：</span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveMapStateId(null)}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    !activeMapStateId
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  默认 (Base)
                </button>
                {statesOnFloor.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setActiveMapStateId(st.id)}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      activeMapStateId === st.id
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    #{st.order_index} {st.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setRightInspectorTab('state')}
                  className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/12 text-sky-300 cursor-pointer"
                >
                  管理状态
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-500">叠加图层：</span>
                {(
                  [
                    ['房间', showRoomsLayer, setShowRoomsLayer],
                    ['战术/索敌', showTacticalLayer, setShowTacticalLayer],
                    ['机关/联动', showLinksAndRangesLayer, setShowLinksAndRangesLayer],
                    ['危险波次', showHazardsLayer, setShowHazardsLayer],
                  ] as const
                ).map(([label, checked, setter]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setter((v) => !v)}
                    className={`px-2 py-0.5 rounded border cursor-pointer ${
                      checked
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                        : 'bg-white/5 border-white/10 text-slate-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Interactive Action Banner (Move Gimmick / Link Source / Area Paint / Gimmick Kind Picker) */}
            {(movingGimmickId || pendingLinkSource || areaPaintTarget || toolMode === 'gimmick') && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/35 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {movingGimmickId && (
                    <span className="text-sky-200 font-medium">
                      正在移动机关 {movingGimmickId}：请直接点击画板上的目标新位置格
                    </span>
                  )}
                  {pendingLinkSource && (
                    <span className="text-sky-200 font-medium">
                      已选起点「{pendingLinkSource.sourceLabel}」（可切换任意楼层），请点击画板目标建立关联
                    </span>
                  )}
                  {toolMode === 'area_paint' && areaPaintTarget && (
                    <span className="text-amber-200 font-medium">
                      正在涂抹：
                      {areaPaintTarget.kind === 'gimmick_affected'
                        ? `机关 ${areaPaintTarget.gimmickId} 影响格`
                        : areaPaintTarget.kind === 'monster_aggro'
                        ? `怪物 [${areaPaintTarget.row},${areaPaintTarget.col}] 自定义索敌格`
                        : areaPaintTarget.kind === 'room_cells'
                        ? `房间 ${areaPaintTarget.roomId} 格子边界`
                        : areaPaintTarget.kind === 'hazard_wave'
                        ? `危险区域 ${areaPaintTarget.hazardId} 波次格子`
                        : pendingStateMoveFrom
                        ? `状态地块移动：已选起点 [${pendingStateMoveFrom.row},${pendingStateMoveFrom.col}]，请点落点`
                        : `动态状态 ${areaPaintTarget.stateId} (${MAP_STATE_ACTION_LABELS[areaPaintTarget.action]})`}
                    </span>
                  )}
                  {toolMode === 'gimmick' && !movingGimmickId && !pendingLinkSource && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-amber-300 font-medium mr-1">点击画板放置机关：</span>
                      {GIMMICK_KIND_CATALOG.slice(0, 7).map((meta) => (
                        <button
                          key={meta.kind}
                          type="button"
                          onClick={() => setActiveGimmickKind(meta.kind)}
                          className={`px-2 py-0.5 rounded text-[11px] cursor-pointer ${
                            activeGimmickKind === meta.kind
                              ? 'bg-amber-500 text-slate-950 font-semibold'
                              : 'bg-white/8 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          {meta.glyph} {meta.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setRightInspectorTab('gimmick')}
                        className="px-2 py-0.5 rounded text-[11px] bg-white/5 text-sky-300 hover:underline cursor-pointer"
                      >
                        全部类型/按R旋转
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {movingGimmickId && (
                    <button
                      type="button"
                      onClick={() => setMovingGimmickId(null)}
                      className="px-2 py-0.5 rounded bg-white/10 text-slate-200 cursor-pointer"
                    >
                      取消移动
                    </button>
                  )}
                  {pendingLinkSource && (
                    <button
                      type="button"
                      onClick={() => setPendingLinkSource(null)}
                      className="px-2 py-0.5 rounded bg-white/10 text-slate-200 cursor-pointer"
                    >
                      取消拉线
                    </button>
                  )}
                  {areaPaintTarget && (
                    <button
                      type="button"
                      onClick={() => setAreaPaintWithTool(null)}
                      className="px-2.5 py-0.5 rounded bg-amber-500 text-slate-950 font-semibold cursor-pointer"
                    >
                      完成涂抹
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Contextual Sub-Toolbar for Room/Corridor or Selection Copy/Move/Zones */}
            {(toolMode === 'room_rect' || toolMode === 'select' || clipboard) && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0a0d14] border border-white/10 text-xs">
                {toolMode === 'room_rect' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-400">拖拽框选生成：</span>
                    <button
                      type="button"
                      onClick={() => setRoomStampKind('room')}
                      className={`px-2.5 py-1 rounded cursor-pointer ${
                        roomStampKind === 'room'
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'bg-white/5 text-slate-300'
                      }`}
                    >
                      墙体围合房间 (Room)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoomStampKind('corridor')}
                      className={`px-2.5 py-1 rounded cursor-pointer ${
                        roomStampKind === 'corridor'
                          ? 'bg-sky-500 text-slate-950 font-semibold'
                          : 'bg-white/5 text-slate-300'
                      }`}
                    >
                      通道走廊 (Corridor)
                    </button>
                  </div>
                )}

                {(toolMode === 'select' || clipboard) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectionBounds && (
                      <span className="font-mono-tabular text-amber-300 mr-1">
                        选区 {selectionBounds.maxR - selectionBounds.minR + 1}×
                        {selectionBounds.maxC - selectionBounds.minC + 1}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={!selectionBounds}
                      onClick={() => copyCurrentSelection(false)}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-white/5 hover:bg-white/12 disabled:opacity-40 text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      <ClipboardCopy className="w-3.5 h-3.5" />
                      <span>复制</span>
                    </button>
                    <button
                      type="button"
                      disabled={!selectionBounds}
                      onClick={() => copyCurrentSelection(true)}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-white/5 hover:bg-white/12 disabled:opacity-40 text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      <span>剪切移动</span>
                    </button>
                    <button
                      type="button"
                      disabled={!clipboard}
                      onClick={pasteClipboardAtSelection}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 text-sky-200 cursor-pointer whitespace-nowrap"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span>粘贴{clipboard ? ` (${clipboard.rows}×${clipboard.cols})` : ''}</span>
                    </button>
                    {selectionBounds && (
                      <>
                        <button
                          type="button"
                          onClick={batchPaintSelection}
                          className="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 cursor-pointer whitespace-nowrap"
                        >
                          批量放置当前实体
                        </button>
                        <button
                          type="button"
                          onClick={() => applyZoneTagToSelection('boss_zone')}
                          className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 cursor-pointer whitespace-nowrap"
                        >
                          标记 Boss区域
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleIntentionalSelection(true)}
                          className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 cursor-pointer whitespace-nowrap"
                        >
                          标为有意隔离区
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            applyZoneTagToSelection('clear');
                            toggleIntentionalSelection(false);
                          }}
                          className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-slate-400 cursor-pointer whitespace-nowrap"
                        >
                          清区域标
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Status & Legend Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <div className="font-mono-tabular">
                {hoveredCell && hoverBrush && hoverResolved ? (
                  <span>
                    [{String(hoveredCell.row).padStart(2, '0')}, {String(hoveredCell.col).padStart(2, '0')}] ·{' '}
                    <span className="text-slate-100">{hoverResolved.name}</span> ({hoverBrush.object_type})
                    {hoverResolved.refId ? ` · DB:${hoverResolved.refId}` : ''}
                    {gimmickAtCellMap.get(cellKey(hoveredCell.row, hoveredCell.col))
                      ? ` · 机关:${gimmickAtCellMap.get(cellKey(hoveredCell.row, hoveredCell.col))?.name}`
                      : ''}
                  </span>
                ) : (
                  <span>
                    {formatFloorTag(activeFloor.floor_level)} · {activeFloor.grid.rows} × {activeFloor.grid.cols} ·{' '}
                    按住空格或中键可拖动画布平移 · 按 R 可旋转选定机关/怪物朝向
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px]">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm border-2 border-rose-500 inline-block" /> Boss区
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm border border-dashed border-sky-400 inline-block" /> 有意隔离区
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" /> 机关 ({floorGimmicks.length})
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-900 inline-block" /> 房间 ({roomsOnFloor.length})
                </span>
              </div>
            </div>

            {/* Interactive Scroll + Zoom + Pan Grid Canvas */}
            <div
              ref={canvasScrollRef}
              onMouseDown={handleCanvasContainerMouseDown}
              onMouseMove={handleCanvasContainerMouseMove}
              onWheel={handleCanvasWheel}
              className={`w-full max-h-[72vh] overflow-auto rounded-lg border border-white/10 bg-[#070a0f] p-3 ${
                panningState.active
                  ? 'cursor-grabbing'
                  : spacePressed || toolMode === 'pan'
                  ? 'cursor-grab'
                  : ''
              }`}
            >
              <div className="relative mx-auto" style={{ width: 'fit-content' }}>
                <div
                  className="grid select-none"
                  style={{
                    width: 'fit-content',
                    gridTemplateColumns: `repeat(${activeFloor.grid.cols}, ${cellSizePx}px)`,
                    gridTemplateRows: `repeat(${activeFloor.grid.rows}, ${cellSizePx}px)`,
                    gap: cellSizePx >= 24 ? '2px' : '1px',
                  }}
                >
                  {effectiveView.cells.map((rowArr, rIdx) =>
                    rowArr.map((brushId, cIdx) => {
                      const ck = cellKey(rIdx, cIdx);
                      const b = brushMap.get(brushId);
                      const ov = activeFloor.cell_overrides[ck];
                      const resolved = resolveCellEffectiveData(b, ov, workbenchProject.databases);

                      const isWall = !b || b.object_type === 'wall';
                      const isFloor = b?.object_type === 'floor';
                      const zoneTag = ov?.zone_tag ?? activeFloor.zone_cells?.[ck];
                      const isBossZone = zoneTag === 'boss_zone';
                      const isIntentional = intentionalSet.has(ck);
                      const hasOverlap = (activeFloor.extra_placements?.[ck]?.length ?? 0) > 0;

                      const gimmickAtCell = gimmickAtCellMap.get(ck);
                      const gimmickMeta = gimmickAtCell ? getGimmickKindMeta(gimmickAtCell.kind) : null;
                      const killOrder = ov?.monster_tactical?.kill_order;
                      const oneWayDir = ov?.passage_rules?.one_way_direction;
                      const specialWallKind = ov?.passage_rules?.special_wall_kind;

                      const isDisappeared = effectiveView.disappearedCells.has(ck);
                      const isAppeared = effectiveView.appearedCells.has(ck);
                      const isWaterFlooded = effectiveView.waterCells.has(ck);
                      const rotDeg = effectiveView.rotatedCells.get(ck);

                      const isSelected = selectedCell?.row === rIdx && selectedCell?.col === cIdx;
                      const isSelectedGimmick = Boolean(gimmickAtCell && gimmickAtCell.id === selectedGimmickId);
                      const inSelectionBox = Boolean(
                        selectionBounds &&
                          rIdx >= selectionBounds.minR &&
                          rIdx <= selectionBounds.maxR &&
                          cIdx >= selectionBounds.minC &&
                          cIdx <= selectionBounds.maxC
                      );
                      const isHighlighted = highlightedSet.has(`${rIdx}_${cIdx}`);

                      const fontSizePx = Math.max(7, Math.round(cellSizePx * 0.46));
                      const rainbowCell = !isWall && !isFloor && isRainbowTint(resolved.tintColor);

                      let bgStyle: { background?: string; backgroundColor?: string };
                      if (isWaterFlooded) {
                        bgStyle = { backgroundColor: '#0c4a6e' };
                      } else if (isWall) {
                        bgStyle = { backgroundColor: '#1e293b' };
                      } else if (isFloor) {
                        if (b?.model_id === 'terrain_special' || zoneTag === 'special_terrain') {
                          bgStyle = { backgroundColor: '#581c87' };
                        } else if (b?.model_id === 'floor_corridor' || zoneTag === 'corridor') {
                          bgStyle = { backgroundColor: '#1e3a5f' };
                        } else if (b?.model_id === 'floor_room' || zoneTag === 'room') {
                          bgStyle = { backgroundColor: '#3b4252' };
                        } else {
                          bgStyle = { backgroundColor: '#334155' };
                        }
                      } else {
                        bgStyle = getSwatchBackgroundStyle(resolved.tintColor);
                      }

                      const glyph = getCellGlyph(b, resolved);
                      const showFloorGlyph =
                        isFloor && (b?.model_id === 'terrain_special' || b?.model_id === 'floor_corridor');

                      let boxShadow = '';
                      if (isBossZone) boxShadow = 'inset 0 0 0 2px #ef4444';
                      else if (resolved.isBoss) boxShadow = 'inset 0 0 0 2px #facc15';
                      else if (isAppeared) boxShadow = 'inset 0 0 0 2px #38bdf8';
                      else if (isIntentional) boxShadow = 'inset 0 0 0 1px #38bdf8';

                      return (
                        <button
                          key={`${rIdx}-${cIdx}`}
                          type="button"
                          onMouseDown={(e) => handleCellPointerDown(rIdx, cIdx, e)}
                          onMouseEnter={() => handleCellEnter(rIdx, cIdx)}
                          title={`[${rIdx}, ${cIdx}] ${resolved.name}${resolved.refId ? ` (${resolved.refId})` : ''}${
                            gimmickAtCell ? ` | 机关:${gimmickAtCell.name}` : ''
                          }${zoneTag ? ` [${zoneTag}]` : ''}${hasOverlap ? ' [资源重叠]' : ''}`}
                          className={`relative w-full h-full flex items-center justify-center rounded-[2px] font-bold leading-none transition-opacity hover:opacity-90 ${
                            isDisappeared ? 'opacity-25' : ''
                          } ${
                            spacePressed || toolMode === 'pan'
                              ? 'cursor-grab'
                              : toolMode === 'inspect' || toolMode === 'select' || toolMode === 'link'
                              ? 'cursor-pointer'
                              : 'cursor-crosshair'
                          } ${isSelected || isSelectedGimmick ? 'ring-2 ring-white z-10' : ''} ${
                            inSelectionBox ? 'ring-2 ring-sky-400/90 z-10' : ''
                          } ${isHighlighted || hasOverlap ? 'ring-2 ring-rose-500 z-10' : ''}`}
                          style={{
                            ...bgStyle,
                            boxShadow: boxShadow || undefined,
                            color: isWall
                              ? 'transparent'
                              : isFloor
                              ? showFloorGlyph
                                ? 'rgba(226, 232, 240, 0.45)'
                                : 'transparent'
                              : getContrastTextColor(resolved.tintColor),
                            fontSize: `${fontSizePx}px`,
                            textShadow: rainbowCell ? '0 1px 2px rgba(0, 0, 0, 0.85)' : undefined,
                          }}
                        >
                          {glyph}
                          {gimmickAtCell && gimmickMeta && (
                            <span
                              className="absolute bottom-0 right-0 px-0.5 rounded-[2px] font-bold leading-none shadow-sm"
                              style={{
                                backgroundColor: gimmickAtCell.tint_color || gimmickMeta.default_color,
                                color: '#090d16',
                                fontSize: `${Math.max(7, Math.round(cellSizePx * 0.34))}px`,
                              }}
                            >
                              {gimmickMeta.glyph}
                              {directionArrowGlyph(gimmickAtCell.facing)}
                            </span>
                          )}
                          {typeof killOrder === 'number' && b?.object_type === 'monster' && (
                            <span
                              className="absolute top-0 left-0 px-0.5 rounded-[2px] bg-rose-600 text-white font-mono-tabular leading-none"
                              style={{ fontSize: `${Math.max(7, Math.round(cellSizePx * 0.3))}px` }}
                            >
                              #{killOrder}
                            </span>
                          )}
                          {oneWayDir && oneWayDir !== 'none' && (
                            <span
                              className="absolute top-0 right-0 px-0.5 rounded-[2px] bg-sky-500 text-slate-950 font-bold leading-none"
                              style={{ fontSize: `${Math.max(7, Math.round(cellSizePx * 0.3))}px` }}
                            >
                              {directionArrowGlyph(oneWayDir)}
                            </span>
                          )}
                          {specialWallKind && specialWallKind !== 'none' && (!oneWayDir || oneWayDir === 'none') && (
                            <span
                              className="absolute top-0 right-0 px-0.5 rounded-[2px] bg-purple-400 text-slate-950 font-bold leading-none"
                              style={{ fontSize: `${Math.max(6, Math.round(cellSizePx * 0.28))}px` }}
                            >
                              墙
                            </span>
                          )}
                          {typeof rotDeg === 'number' && (
                            <span
                              className="absolute bottom-0 left-0 px-0.5 rounded-[2px] bg-amber-400 text-slate-950 font-mono-tabular leading-none"
                              style={{ fontSize: `${Math.max(6, Math.round(cellSizePx * 0.28))}px` }}
                            >
                              ↻
                            </span>
                          )}
                          {hasOverlap && (
                            <span className="absolute -top-0.5 -right-0.5 text-[8px] px-0.5 rounded bg-rose-600 text-white leading-tight">
                              !
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                <MapGimmickOverlaySvg
                  floor={activeFloor}
                  project={workbenchProject}
                  cellSizePx={cellSizePx}
                  gapPx={cellSizePx >= 24 ? 2 : 1}
                  effectiveView={effectiveView}
                  activeState={activeMapState}
                  roomsOnFloor={roomsOnFloor}
                  linksOnProject={puzzleData.gimmick_links}
                  hazardsOnFloor={hazardsOnFloor}
                  activeHazardWaveKey={activeHazardWaveKey}
                  selectedGimmickId={selectedGimmickId}
                  selectedRoomId={selectedRoomId}
                  showRooms={showRoomsLayer}
                  showTactical={showTacticalLayer}
                  showLinksAndRanges={showLinksAndRangesLayer}
                  showHazards={showHazardsLayer}
                />
              </div>
            </div>
          </section>

          {/* Right Panel: Pre-Export Validation + Selected Cell Inspector */}
          <aside className="space-y-4">
            <div className="bg-[#111622] border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <h2 className="text-sm font-semibold text-white">本层地图实时校验</h2>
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
                  可达 {validation.stats.reachableWalkable}/{validation.stats.totalWalkable}
                  {validation.stats.intentionalIsolatedCount > 0 && (
                    <span className="text-sky-300">
                      {' '}(+隔离 {validation.stats.intentionalIsolatedCount})
                    </span>
                  )}
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span>DB关联 {validation.stats.dbLinkedCount}</span>
                </div>
                <div>
                  门 (黄{validation.stats.doorsByLock.yellow} 蓝{validation.stats.doorsByLock.blue} 红
                  {validation.stats.doorsByLock.red} 金{validation.stats.doorsByLock.gold} 彩
                  {validation.stats.doorsByLock.rainbow})
                </div>
              </div>

              {validation.issues.length === 0 ? (
                <p className="text-xs text-emerald-300/90 leading-relaxed">
                  连通性、数据库引用、门锁钥匙平衡、楼梯目标与合法格子全部通过。
                </p>
              ) : (
                <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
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
                          : issue.severity === 'warning'
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-200 hover:bg-amber-500/15'
                          : 'bg-sky-500/10 border-sky-500/30 text-sky-200 hover:bg-sky-500/15'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        {issue.severity === 'error' ? (
                          <XCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                        ) : issue.severity === 'warning' ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                        ) : (
                          <Info className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                        )}
                        <span>{issue.title}</span>
                      </div>
                      <p className="text-[11px] opacity-85 leading-relaxed">{issue.detail}</p>
                      {issue.cells.length > 0 && (
                        <p className="text-[11px] font-mono-tabular opacity-75">
                          点击高亮问题格 ({issue.cells.slice(0, 3).map((c) => `[${c.row},${c.col}]`).join(' ')})
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Tabbed Right Inspector: Cell/Tactical, Gimmick, Room, Dynamic State & Hazard */}
            <div className="bg-[#111622] border border-white/10 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-4 gap-1 bg-[#0a0d14] p-1 rounded-lg border border-white/8 text-[11px]">
                {(
                  [
                    ['cell', '格子/战术'],
                    ['gimmick', `机关(${floorGimmicks.length})`],
                    ['room', `房间(${roomsOnFloor.length})`],
                    ['state', `状态(${statesOnFloor.length})`],
                  ] as const
                ).map(([tabKey, tabLabel]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setRightInspectorTab(tabKey)}
                    className={`py-1.5 px-1 rounded font-medium cursor-pointer truncate ${
                      rightInspectorTab === tabKey
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tabLabel}
                  </button>
                ))}
              </div>

              {rightInspectorTab === 'gimmick' && (
                <GimmickInspectorTab
                  floor={activeFloor}
                  project={workbenchProject}
                  selectedGimmickId={selectedGimmickId}
                  activeGimmickKind={activeGimmickKind}
                  movingGimmickId={movingGimmickId}
                  areaPaintTarget={areaPaintTarget}
                  pendingLinkSource={pendingLinkSource}
                  onSelectGimmickId={setSelectedGimmickId}
                  onSelectGimmickKind={setActiveGimmickKind}
                  onArmGimmickPlaceMode={() => setToolMode('gimmick')}
                  onSetMovingGimmickId={setMovingGimmickId}
                  onSetAreaPaintTarget={setAreaPaintWithTool}
                  onStartMapLink={(src) => {
                    setPendingLinkSource(src);
                    setToolMode('link');
                  }}
                  onCommitWorkbenchChange={onCommitWorkbenchChange}
                  onJumpToPuzzleWorkspace={onJumpToPuzzleWorkspace}
                  onNotice={onNotice}
                />
              )}

              {rightInspectorTab === 'room' && (
                <RoomInspectorTab
                  floor={activeFloor}
                  project={workbenchProject}
                  selectedRoomId={selectedRoomId}
                  selectionBounds={selectionBounds}
                  areaPaintTarget={areaPaintTarget}
                  onSelectRoomId={setSelectedRoomId}
                  onSetAreaPaintTarget={setAreaPaintWithTool}
                  onCommitWorkbenchChange={onCommitWorkbenchChange}
                  onJumpToPuzzleWorkspace={onJumpToPuzzleWorkspace}
                  onNotice={onNotice}
                />
              )}

              {rightInspectorTab === 'state' && (
                <StatesAndHazardsTab
                  floor={activeFloor}
                  project={workbenchProject}
                  activeMapStateId={activeMapStateId}
                  selectionBounds={selectionBounds}
                  areaPaintTarget={areaPaintTarget}
                  activeHazardWaveKey={activeHazardWaveKey}
                  onSelectMapStateId={setActiveMapStateId}
                  onSetAreaPaintTarget={setAreaPaintWithTool}
                  onSelectHazardWaveKey={setActiveHazardWaveKey}
                  onCommitWorkbenchChange={onCommitWorkbenchChange}
                  onJumpToPuzzleWorkspace={onJumpToPuzzleWorkspace}
                  onNotice={onNotice}
                />
              )}

              {rightInspectorTab === 'cell' && (
                <>
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <h2 className="text-sm font-semibold text-white">单格属性、战术与通道规则</h2>
                    {selectedCell && selectedBrush && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setCopiedEncounter({
                              brushId: selectedBrush.id,
                              override: selectedOverride
                                ? (JSON.parse(JSON.stringify(selectedOverride)) as CellOverride)
                                : undefined,
                              zoneTag:
                                selectedOverride?.zone_tag ?? activeFloor.zone_cells?.[selectedKey],
                            });
                            onNotice('已复制当前格遭遇/资源配置');
                          }}
                          className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/12 text-[11px] text-slate-300 cursor-pointer"
                        >
                          复制配置
                        </button>
                        {copiedEncounter && (
                          <button
                            type="button"
                            onClick={applyCopiedEncounterToTarget}
                            className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/30 text-[11px] text-sky-200 cursor-pointer"
                          >
                            应用
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {!selectedCell || !selectedBrush || !selectedResolved ? (
                    <p className="text-xs text-slate-400 leading-relaxed">
                      使用「框选/移动」或「属性」模式点击画板任意格子，即可配置单格数据库关联、怪物站位与索敌范围、背刺方向、击杀顺序、单向通道或特殊墙体规则。
                    </p>
                  ) : (
                    <div className="space-y-3 text-xs">
                      <div className="flex items-center justify-between font-mono-tabular text-slate-300">
                        <span>
                          格子 [{selectedCell.row}, {selectedCell.col}]
                        </span>
                        <span className="text-amber-300">{selectedBrush.object_type}</span>
                      </div>

                      {selectedOverlaps.length > 0 && (
                        <div className="bg-rose-500/12 border border-rose-500/35 rounded-lg p-2.5 space-y-2">
                          <div className="text-rose-200 font-semibold">
                            检测到 {selectedOverlaps.length} 条重叠放置资源
                          </div>
                          <button
                            type="button"
                            onClick={() => clearCellOverlaps(selectedKey)}
                            className="w-full py-1 rounded bg-rose-500 hover:bg-rose-400 text-slate-950 font-semibold cursor-pointer"
                          >
                            清理本格重叠资源
                          </button>
                        </div>
                      )}

                      {(selectedBrush.object_type === 'monster' || selectedBrush.object_type === 'item') && (
                        <div className="bg-[#0a0d14] border border-sky-500/25 rounded-lg p-2.5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-sky-300 font-semibold">关联项目数据库对象</span>
                            {selectedResolved.refId && (
                              <span className="font-mono-tabular text-[11px] text-slate-400">
                                {selectedResolved.refId}
                              </span>
                            )}
                          </div>

                          <select
                            value={selectedResolved.refId ?? ''}
                            onChange={(e) => {
                              const chosenId = e.target.value;
                              if (!chosenId) {
                                updateSelectedOverride({ ref_id: undefined, db_collection: undefined });
                                return;
                              }
                              const found = compatibleDbCandidates.find((c) => c.record.id === chosenId);
                              updateSelectedOverride({
                                ref_id: chosenId,
                                db_collection: found?.collection,
                              });
                            }}
                            className="w-full px-2 py-1.5 rounded bg-[#111622] border border-white/12 text-white"
                          >
                            <option value="">（未绑定数据库 · 使用实体本地属性）</option>
                            {compatibleDbCandidates.map((c) => (
                              <option key={c.record.id} value={c.record.id}>
                                {c.record.name} ({c.record.id})
                              </option>
                            ))}
                          </select>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setDbModal({
                                  open: true,
                                  collection:
                                    selectedBrush.object_type === 'monster'
                                      ? 'monsters'
                                      : selectedBrush.model_id === 'altar_curse' ||
                                        selectedBrush.model_id === 'altar_blessing' ||
                                        selectedBrush.model_id === 'altar_demon' ||
                                        selectedBrush.model_id === 'altar_goddess'
                                      ? 'altars'
                                      : 'chests_and_nodes',
                                  editingRecord: null,
                                  bindToSelectedCell: true,
                                })
                              }
                              className="flex-1 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 cursor-pointer"
                            >
                              + 新建并绑定至此格
                            </button>
                            {selectedResolved.refId && !selectedResolved.dbMissing && (
                              <button
                                type="button"
                                onClick={() => {
                                  const found = compatibleDbCandidates.find(
                                    (c) => c.record.id === selectedResolved.refId
                                  );
                                  if (found) {
                                    setDbModal({
                                      open: true,
                                      collection: found.collection,
                                      editingRecord: found.record,
                                      bindToSelectedCell: false,
                                    });
                                  }
                                }}
                                className="px-2.5 py-1 rounded bg-white/8 hover:bg-white/15 text-slate-200 cursor-pointer"
                              >
                                编辑对象
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="bg-[#0a0d14] border border-white/8 rounded-lg p-2.5 space-y-2">
                        <label className="block text-slate-400 space-y-1">
                          <span>区域分类 (zone_tag)</span>
                          <select
                            value={
                              selectedOverride?.zone_tag ??
                              activeFloor.zone_cells?.[selectedKey] ??
                              ''
                            }
                            onChange={(e) => {
                              const val = e.target.value as CellZoneTag | '';
                              onUpdateProject(
                                (prev) =>
                                  updateFloorInProject(prev, activeFloor.floor_id, (fl) => {
                                    const nextZones = { ...(fl.zone_cells ?? {}) };
                                    if (!val) delete nextZones[selectedKey];
                                    else nextZones[selectedKey] = val;
                                    return {
                                      ...fl,
                                      zone_cells: nextZones,
                                      cell_overrides: {
                                        ...fl.cell_overrides,
                                        [selectedKey]: {
                                          ...(fl.cell_overrides[selectedKey] ?? {}),
                                          zone_tag: val || undefined,
                                        },
                                      },
                                    };
                                  }),
                                { label: `设置区域标签 [${selectedCell.row},${selectedCell.col}]`, scope: 'map' }
                              );
                            }}
                            className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
                          >
                            <option value="">默认</option>
                            <option value="corridor">通道走廊 (corridor)</option>
                            <option value="room">房间内部 (room)</option>
                            <option value="boss_zone">Boss 区域 (boss_zone)</option>
                            <option value="special_terrain">特殊地形 (special_terrain)</option>
                          </select>
                        </label>

                        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={intentionalSet.has(selectedKey)}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              onUpdateProject(
                                (prev) =>
                                  updateFloorInProject(prev, activeFloor.floor_id, (fl) => {
                                    const set = new Set(fl.intentional_unreachable_cells ?? []);
                                    if (checked) set.add(selectedKey);
                                    else set.delete(selectedKey);
                                    return {
                                      ...fl,
                                      intentional_unreachable_cells: Array.from(set),
                                      cell_overrides: {
                                        ...fl.cell_overrides,
                                        [selectedKey]: {
                                          ...(fl.cell_overrides[selectedKey] ?? {}),
                                          intentional_unreachable: checked,
                                        },
                                      },
                                    };
                                  }),
                                { label: '切换有意隔离区标记', scope: 'map' }
                              );
                            }}
                            className="accent-sky-500"
                          />
                          <span>标记为有意隔离区域（密室/彩蛋）</span>
                        </label>
                      </div>

                      <label className="block text-slate-400 space-y-1">
                        <span>实例显示名称覆盖 (custom_name)</span>
                        <input
                          type="text"
                          value={selectedOverride?.custom_name ?? selectedResolved.name}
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
                            <label className="flex items-center gap-2 text-slate-300 cursor-pointer pt-0.5">
                              <input
                                type="checkbox"
                                checked={Boolean(sp.is_exit)}
                                onChange={(e) =>
                                  updateSelectedOverride({
                                    stairs_props: { ...sp, is_exit: e.target.checked },
                                  })
                                }
                                className="accent-amber-500"
                              />
                              <span>标记为塔楼边界出入口 (is_exit)</span>
                            </label>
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
                                        lt === 'yellow' ||
                                        lt === 'blue' ||
                                        lt === 'red' ||
                                        lt === 'gold' ||
                                        lt === 'rainbow'
                                          ? `key_${lt}`
                                          : '',
                                    },
                                  });
                                }}
                                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
                              >
                                <option value="yellow">黄门 (yellow)</option>
                                <option value="blue">蓝门 (blue)</option>
                                <option value="red">红门 (red)</option>
                                <option value="gold">金门 (gold)</option>
                                <option value="rainbow">彩门 (rainbow)</option>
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
                        const mp = selectedResolved.monsterProps ?? { hp: 50, atk: 20, def: 2, gold: 5 };
                        return (
                          <div className="space-y-2 bg-[#0a0d14] border border-white/8 rounded-lg p-2.5">
                            <div className="grid grid-cols-2 gap-2">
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
                            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(mp.is_boss)}
                                onChange={(e) =>
                                  updateSelectedOverride({
                                    monster_props: { ...mp, is_boss: e.target.checked },
                                  })
                                }
                                className="accent-amber-500"
                              />
                              <span>标记为 Boss 遭遇</span>
                            </label>
                          </div>
                        );
                      })()}

                      {/* Monster Tactical & Passage / Special Wall Sub-Panel */}
                      <CellTacticalSubPanel
                        floor={activeFloor}
                        row={selectedCell.row}
                        col={selectedCell.col}
                        isMonster={selectedBrush.object_type === 'monster'}
                        override={selectedOverride}
                        project={workbenchProject}
                        areaPaintTarget={areaPaintTarget}
                        pendingLinkSource={pendingLinkSource}
                        onUpdateOverride={updateSelectedOverride}
                        onSetAreaPaintTarget={setAreaPaintWithTool}
                        onStartMapLink={(src) => {
                          setPendingLinkSource(src);
                          setToolMode('link');
                        }}
                        onJumpToPuzzleWorkspace={onJumpToPuzzleWorkspace}
                        onNotice={onNotice}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Database Entity Quick Create / Edit Modal */}
      <DatabaseEntityModal
        open={dbModal.open}
        collection={dbModal.collection}
        editingRecord={dbModal.editingRecord}
        project={workbenchProject}
        onClose={() => setDbModal((prev) => ({ ...prev, open: false }))}
        onSave={handleSaveDatabaseEntity}
      />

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
                  。超出新边界的地块与单格覆盖属性将被永久裁剪。
                </p>
                {pendingResize.croppedEntities > 0 && (
                  <p className="text-xs text-rose-300 font-medium">
                    注意：被裁剪区域内包含 {pendingResize.croppedEntities} 个已放置的实体格。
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

      {/* Import Diagnostics Modal */}
      {importDiagnostics && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 px-4">
          <div className="w-full max-w-xl rounded-xl border border-white/15 bg-[#111622] p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              {importDiagnostics.ok ? (
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-white">
                  {importDiagnostics.ok
                    ? `已载入「${importDiagnostics.filename}」（含提示/警告）`
                    : `导入被拦截：「${importDiagnostics.filename}」存在结构或校验错误`}
                </h3>
                <p className="text-xs text-slate-400">
                  {importDiagnostics.ok
                    ? '项目已成功载入，请检查以下非阻塞提示。'
                    : '工作台拒绝静默覆盖损坏字段，当前编辑中的项目未被修改。'}
                  {importDiagnostics.unknownCount > 0 &&
                    `（已无损识别 ${importDiagnostics.unknownCount} 项未知扩展字段）`}
                </p>
              </div>
            </div>

            <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
              {importDiagnostics.issues.map((issue) => (
                <div
                  key={issue.id}
                  className={`p-3 rounded-lg border text-xs space-y-1 ${
                    issue.severity === 'error'
                      ? 'bg-rose-500/10 border-rose-500/35 text-rose-100'
                      : 'bg-amber-500/10 border-amber-500/35 text-amber-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{issue.title}</span>
                    <span className="font-mono-tabular text-[11px] opacity-80">{issue.category}</span>
                  </div>
                  <div className="font-mono-tabular text-[11px] opacity-75">路径：{issue.path}</div>
                  <p className="opacity-90 leading-relaxed">{issue.detail}</p>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setImportDiagnostics(null)}
                className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 cursor-pointer"
              >
                关闭报告
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
