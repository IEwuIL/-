import React from 'react';
import {
  ArrowRight,
  Compass,
  Copy,
  Crosshair,
  DoorOpen,
  ExternalLink,
  Flame,
  Layers,
  Link2,
  Move,
  Paintbrush,
  Plus,
  RotateCw,
  ShieldAlert,
  Swords,
  Trash2,
} from 'lucide-react';
import {
  cellKey,
  CellMonsterTactical,
  CellOverride,
  CellPassageRules,
  FloorGimmick,
  GIMMICK_KIND_CATALOG,
  GimmickKind,
  GridDirection,
  MonsterAggroShape,
  MonsterTacticalRelationKind,
  SpecialWallKind,
  TowerFloor,
} from '../schema/magicTowerSchema';
import { formatFloorTag } from '../schema/defaultProject';
import {
  allocatePuzzleId,
  CAMERA_VIEW_LABELS,
  createBlankRoomRegion,
  cycleGridDirection,
  DESIGN_STATUS_LABELS,
  duplicateFloorGimmickItem,
  duplicateRoomRegion,
  generateRotatedSelectionDeltas,
  getAllProjectGimmicks,
  getPuzzleDesignData,
  GRID_DIRECTION_LABELS,
  MAP_STATE_ACTION_LABELS,
  MONSTER_RELATION_LABELS,
  ROOM_CATEGORY_LABELS,
  SPECIAL_WALL_LABELS,
  summarizeRoomEntities,
  updatePuzzleDesignData,
} from '../workbench/puzzleDesignOps';
import { HistoryChangeMeta } from '../workbench';
import {
  CthulhuAbyssProject,
  DesignDocStatus,
  FloorMapStatePreset,
  GimmickLinkEndpointKind,
  MapStateDeltaAction,
  MazeRoomRegion,
  RoomCameraView,
  RoomCategory,
  RoomEntranceExitSpec,
} from '../workbench/types';

export type AreaPaintTarget =
  | { kind: 'gimmick_affected'; gimmickId: string }
  | { kind: 'monster_aggro'; row: number; col: number }
  | { kind: 'room_cells'; roomId: string }
  | { kind: 'hazard_wave'; hazardId: string; waveId: string }
  | { kind: 'state_delta'; stateId: string; action: MapStateDeltaAction };

export interface PendingMapLinkSource {
  sourceKind: GimmickLinkEndpointKind;
  sourceFloorId: string;
  sourceId: string;
  sourceLabel: string;
  mode: 'gimmick_link' | 'monster_relation';
  monsterRelationKind?: MonsterTacticalRelationKind;
}

interface CellTacticalSubPanelProps {
  floor: TowerFloor;
  row: number;
  col: number;
  isMonster: boolean;
  override: CellOverride | undefined;
  project: CthulhuAbyssProject;
  areaPaintTarget: AreaPaintTarget | null;
  pendingLinkSource: PendingMapLinkSource | null;
  onUpdateOverride: (patch: Partial<CellOverride>) => void;
  onSetAreaPaintTarget: (target: AreaPaintTarget | null) => void;
  onStartMapLink: (source: PendingMapLinkSource) => void;
  onJumpToPuzzleWorkspace?: (subTab: 'rooms' | 'links' | 'puzzles' | 'hazards' | 'docs', targetId?: string) => void;
  onNotice: (msg: string) => void;
}

export const CellTacticalSubPanel: React.FC<CellTacticalSubPanelProps> = ({
  floor,
  row,
  col,
  isMonster,
  override,
  project,
  areaPaintTarget,
  pendingLinkSource,
  onUpdateOverride,
  onSetAreaPaintTarget,
  onStartMapLink,
  onJumpToPuzzleWorkspace,
  onNotice,
}) => {
  const tac: CellMonsterTactical = override?.monster_tactical ?? {};
  const passage: CellPassageRules = override?.passage_rules ?? {};
  const allGimmicks = getAllProjectGimmicks(project);
  const keyItems = (project.databases.items ?? []).filter(
    (it) => it.category === 'quest' || it.item_subtype === 'key' || it.key_color
  );

  const updateTac = (patch: Partial<CellMonsterTactical>) => {
    onUpdateOverride({
      monster_tactical: {
        ...tac,
        ...patch,
      },
    });
  };

  const updatePassage = (patch: Partial<CellPassageRules>) => {
    onUpdateOverride({
      passage_rules: {
        ...passage,
        ...patch,
      },
    });
  };

  const isPaintingAggro =
    areaPaintTarget?.kind === 'monster_aggro' &&
    areaPaintTarget.row === row &&
    areaPaintTarget.col === col;

  const isLinkingFromThisMonster =
    pendingLinkSource?.mode === 'monster_relation' &&
    pendingLinkSource.sourceFloorId === floor.floor_id &&
    pendingLinkSource.sourceId === cellKey(row, col);

  const toggleBackstabDir = (dir: GridDirection) => {
    const cur = new Set<GridDirection>(tac.backstab_directions ?? []);
    if (cur.has(dir)) cur.delete(dir);
    else cur.add(dir);
    updateTac({ backstab_directions: Array.from(cur) });
  };

  return (
    <div className="space-y-2.5 pt-2 border-t border-white/10">
      {isMonster && (
        <div className="bg-[#0a0d14] border border-rose-500/25 rounded-lg p-2.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-rose-300 font-semibold flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5" />
              <span>怪物站位与战术编辑</span>
            </span>
            {typeof tac.kill_order === 'number' && (
              <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 font-mono-tabular text-[10px]">
                击杀顺位 #{tac.kill_order}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-slate-400 space-y-1">
              <span>面朝方向</span>
              <select
                value={tac.facing ?? 'south'}
                onChange={(e) => updateTac({ facing: e.target.value as GridDirection })}
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              >
                {(Object.keys(GRID_DIRECTION_LABELS) as GridDirection[]).map((d) => (
                  <option key={d} value={d}>
                    {GRID_DIRECTION_LABELS[d]}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-slate-400 space-y-1">
              <span>推荐击杀顺序</span>
              <input
                type="number"
                min={1}
                max={99}
                placeholder="留空=未指定"
                value={tac.kill_order ?? ''}
                onChange={(e) =>
                  updateTac({
                    kill_order: e.target.value === '' ? null : Math.max(1, Number(e.target.value)),
                  })
                }
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 font-mono-tabular text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-slate-400 space-y-1">
              <span>索敌范围形状</span>
              <select
                value={tac.aggro_shape ?? 'none'}
                onChange={(e) => updateTac({ aggro_shape: e.target.value as MonsterAggroShape })}
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              >
                <option value="none">不显示索敌</option>
                <option value="radius">菱形半径 (radius)</option>
                <option value="front_cone">前方扇形 (front_cone)</option>
                <option value="cross">十字方向 (cross)</option>
                <option value="line">正前方直线 (line)</option>
                <option value="custom_cells">自定义涂抹格</option>
              </select>
            </label>

            <label className="text-slate-400 space-y-1">
              <span>索敌距离 (格)</span>
              <input
                type="number"
                min={1}
                max={20}
                value={tac.aggro_range ?? 2}
                disabled={tac.aggro_shape === 'none' || tac.aggro_shape === 'custom_cells'}
                onChange={(e) => updateTac({ aggro_range: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })}
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 font-mono-tabular text-white disabled:opacity-40"
              />
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (isPaintingAggro) {
                  onSetAreaPaintTarget(null);
                } else {
                  updateTac({ aggro_shape: 'custom_cells' });
                  onSetAreaPaintTarget({ kind: 'monster_aggro', row, col });
                  onNotice('请在画板上点击或拖拽格位，涂抹该怪物的自定义索敌范围');
                }
              }}
              className={`flex-1 flex items-center justify-center gap-1 py-1 rounded border cursor-pointer ${
                isPaintingAggro
                  ? 'bg-rose-500 text-slate-950 border-rose-400 font-semibold'
                  : 'bg-white/5 hover:bg-white/10 border-white/12 text-slate-200'
              }`}
            >
              <Crosshair className="w-3 h-3" />
              <span>{isPaintingAggro ? '完成索敌涂抹' : `地图涂抹索敌 (${tac.aggro_custom_cells?.length ?? 0}格)`}</span>
            </button>
          </div>

          <div className="space-y-1">
            <span className="text-slate-400 block">背刺位置与可背刺攻击方向</span>
            <div className="grid grid-cols-4 gap-1">
              {(['north', 'east', 'south', 'west'] as const).map((dir) => {
                const active = (tac.backstab_directions ?? []).includes(dir);
                return (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => toggleBackstabDir(dir)}
                    className={`py-1 rounded border text-[11px] cursor-pointer ${
                      active
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-semibold'
                        : 'bg-[#111622] border-white/10 text-slate-400'
                    }`}
                  >
                    {dir === 'north' ? '北侧' : dir === 'east' ? '东侧' : dir === 'south' ? '南侧' : '西侧'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Monster Relations */}
          <div className="space-y-1.5 pt-1 border-t border-white/8">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">保护 / 仇恨转移 / 联携关系</span>
              <button
                type="button"
                onClick={() => {
                  onStartMapLink({
                    sourceKind: 'monster_cell',
                    sourceFloorId: floor.floor_id,
                    sourceId: cellKey(row, col),
                    sourceLabel: `怪物 [${row},${col}]`,
                    mode: 'monster_relation',
                    monsterRelationKind: 'protects',
                  });
                  onNotice('请在地图上点击目标怪物格，建立保护/仇恨转移连线');
                }}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] cursor-pointer ${
                  isLinkingFromThisMonster
                    ? 'bg-rose-500 text-slate-950 font-semibold'
                    : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-200'
                }`}
              >
                <Link2 className="w-3 h-3" />
                <span>{isLinkingFromThisMonster ? '等待点选目标...' : '地图连线怪物'}</span>
              </button>
            </div>
            {(tac.relations ?? []).length > 0 && (
              <div className="space-y-1">
                {(tac.relations ?? []).map((rel) => (
                  <div
                    key={rel.id}
                    className="flex items-center gap-1.5 bg-[#111622] border border-white/10 rounded px-2 py-1 text-[11px]"
                  >
                    <select
                      value={rel.relation_kind}
                      onChange={(e) => {
                        const next = (tac.relations ?? []).map((r) =>
                          r.id === rel.id
                            ? { ...r, relation_kind: e.target.value as MonsterTacticalRelationKind }
                            : r
                        );
                        updateTac({ relations: next });
                      }}
                      className="bg-[#0a0d14] border border-white/10 rounded px-1 py-0.5 text-rose-200"
                    >
                      {(Object.keys(MONSTER_RELATION_LABELS) as MonsterTacticalRelationKind[]).map((rk) => (
                        <option key={rk} value={rk}>
                          {MONSTER_RELATION_LABELS[rk]}
                        </option>
                      ))}
                    </select>
                    <span className="font-mono-tabular text-slate-300 flex-1 truncate">
                      {rel.target_floor_id === floor.floor_id ? '' : `${rel.target_floor_id}:`}
                      [{rel.target_row},{rel.target_col}]
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateTac({
                          relations: (tac.relations ?? []).filter((r) => r.id !== rel.id),
                        })
                      }
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className="block text-slate-400 space-y-1">
            <span>被击败后位置/状态/机关变化说明</span>
            <textarea
              rows={2}
              value={tac.on_defeat_notes ?? ''}
              placeholder="记录击败该怪物后其他对象的位置、状态或门障变化..."
              onChange={(e) => updateTac({ on_defeat_notes: e.target.value })}
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white text-[11px]"
            />
          </label>

          {onJumpToPuzzleWorkspace && (
            <button
              type="button"
              onClick={() => onJumpToPuzzleWorkspace('links')}
              className="w-full flex items-center justify-center gap-1 py-1 rounded bg-white/5 hover:bg-white/10 text-[11px] text-sky-300 cursor-pointer"
            >
              <ExternalLink className="w-3 h-3" />
              <span>在机关联动流中建立跨房触发</span>
            </button>
          )}
        </div>
      )}

      {/* Passage & Special Wall Rules */}
      <div className="bg-[#0a0d14] border border-white/10 rounded-lg p-2.5 space-y-2">
        <div className="text-slate-300 font-semibold flex items-center gap-1.5">
          <DoorOpen className="w-3.5 h-3.5 text-sky-400" />
          <span>单格通行与特殊墙体规则</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-slate-400 space-y-1">
            <span>单向通行方向</span>
            <select
              value={passage.one_way_direction ?? 'none'}
              onChange={(e) => updatePassage({ one_way_direction: e.target.value as GridDirection })}
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
            >
              <option value="none">双向/默认</option>
              <option value="north">仅限向北 (↑)</option>
              <option value="east">仅限向东 (→)</option>
              <option value="south">仅限向南 (↓)</option>
              <option value="west">仅限向西 (←)</option>
            </select>
          </label>

          <label className="text-slate-400 space-y-1">
            <span>特殊墙面类型</span>
            <select
              value={passage.special_wall_kind ?? 'none'}
              onChange={(e) => updatePassage({ special_wall_kind: e.target.value as SpecialWallKind })}
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
            >
              {(Object.keys(SPECIAL_WALL_LABELS) as SpecialWallKind[]).map((sk) => (
                <option key={sk} value={sk}>
                  {SPECIAL_WALL_LABELS[sk]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="text-slate-400 space-y-1">
            <span>解锁所需钥匙/道具</span>
            <select
              value={passage.required_key_item_id ?? ''}
              onChange={(e) => updatePassage({ required_key_item_id: e.target.value || undefined })}
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
            >
              <option value="">无要求</option>
              {keyItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} ({it.id})
                </option>
              ))}
            </select>
          </label>

          <label className="text-slate-400 space-y-1">
            <span>关联解锁机关</span>
            <select
              value={passage.unlocked_by_gimmick_ids?.[0] ?? ''}
              onChange={(e) =>
                updatePassage({
                  unlocked_by_gimmick_ids: e.target.value ? [e.target.value] : undefined,
                })
              }
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
            >
              <option value="">无绑定机关</option>
              {allGimmicks.map((item) => (
                <option key={item.gimmick.id} value={item.gimmick.id}>
                  [{formatFloorTag(item.floor_level)}] {item.gimmick.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <input
          type="text"
          value={passage.state_visibility_notes ?? ''}
          placeholder="状态可达性或通行条件补充说明..."
          onChange={(e) => updatePassage({ state_visibility_notes: e.target.value })}
          className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white text-[11px]"
        />
      </div>
    </div>
  );
};

interface GimmickInspectorTabProps {
  floor: TowerFloor;
  project: CthulhuAbyssProject;
  selectedGimmickId: string | null;
  activeGimmickKind: GimmickKind;
  movingGimmickId: string | null;
  areaPaintTarget: AreaPaintTarget | null;
  pendingLinkSource: PendingMapLinkSource | null;
  onSelectGimmickId: (id: string | null) => void;
  onSelectGimmickKind: (kind: GimmickKind) => void;
  onArmGimmickPlaceMode: () => void;
  onSetMovingGimmickId: (id: string | null) => void;
  onSetAreaPaintTarget: (target: AreaPaintTarget | null) => void;
  onStartMapLink: (source: PendingMapLinkSource) => void;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onJumpToPuzzleWorkspace?: (subTab: 'rooms' | 'links' | 'puzzles' | 'hazards' | 'docs', targetId?: string) => void;
  onNotice: (msg: string) => void;
}

export const GimmickInspectorTab: React.FC<GimmickInspectorTabProps> = ({
  floor,
  project,
  selectedGimmickId,
  activeGimmickKind,
  movingGimmickId,
  areaPaintTarget,
  pendingLinkSource,
  onSelectGimmickId,
  onSelectGimmickKind,
  onArmGimmickPlaceMode,
  onSetMovingGimmickId,
  onSetAreaPaintTarget,
  onStartMapLink,
  onCommitWorkbenchChange,
  onJumpToPuzzleWorkspace,
  onNotice,
}) => {
  const puzzleData = getPuzzleDesignData(project);
  const floorGimmicks = floor.gimmicks ?? [];
  const selectedGimmick = floorGimmicks.find((g) => g.id === selectedGimmickId) ?? null;
  const roomsOnFloor = puzzleData.rooms.filter((r) => r.floor_id === floor.floor_id);
  const allProjectGimmicks = getAllProjectGimmicks(project);

  const updateGimmick = (gimmickId: string, patch: Partial<FloorGimmick>, label = '编辑机关属性') => {
    onCommitWorkbenchChange(
      (prev) => ({
        ...prev,
        meta: { ...prev.meta, updated_at: new Date().toISOString() },
        map: {
          ...prev.map,
          floors: prev.map.floors.map((fl) => {
            if (fl.floor_id !== floor.floor_id) return fl;
            return {
              ...fl,
              gimmicks: (fl.gimmicks ?? []).map((g) =>
                g.id === gimmickId ? { ...g, ...patch } : g
              ),
            };
          }),
        },
      }),
      { label, scope: 'map', coalesceKey: `gimmick_${gimmickId}` }
    );
  };

  const deleteGimmick = (gimmickId: string) => {
    onCommitWorkbenchChange(
      (prev) => ({
        ...prev,
        map: {
          ...prev.map,
          floors: prev.map.floors.map((fl) =>
            fl.floor_id === floor.floor_id
              ? { ...fl, gimmicks: (fl.gimmicks ?? []).filter((g) => g.id !== gimmickId) }
              : fl
          ),
        },
      }),
      { label: `删除机关 ${gimmickId}`, scope: 'map' }
    );
    if (selectedGimmickId === gimmickId) onSelectGimmickId(null);
    onNotice(`已删除机关 ${gimmickId}`);
  };

  const handleDuplicateGimmick = (gm: FloorGimmick) => {
    const targetRow = Math.min(floor.grid.rows - 1, gm.row + 1);
    const targetCol = Math.min(floor.grid.cols - 1, gm.col + 1);
    const dup = duplicateFloorGimmickItem(floorGimmicks, gm, targetRow, targetCol);
    onCommitWorkbenchChange(
      (prev) => ({
        ...prev,
        map: {
          ...prev.map,
          floors: prev.map.floors.map((fl) =>
            fl.floor_id === floor.floor_id
              ? { ...fl, gimmicks: [...(fl.gimmicks ?? []), dup] }
              : fl
          ),
        },
      }),
      { label: `复制机关「${gm.name}」`, scope: 'map' }
    );
    onSelectGimmickId(dup.id);
    onNotice(`已复制生成「${dup.name}」，可点击「地图移动」调整站位`);
  };

  const connectedLinks = selectedGimmick
    ? puzzleData.gimmick_links.filter(
        (lnk) =>
          (lnk.source_kind === 'gimmick' && lnk.source_id === selectedGimmick.id) ||
          (lnk.target_kind === 'gimmick' && lnk.target_id === selectedGimmick.id)
      )
    : [];

  return (
    <div className="space-y-3 text-xs">
      {/* Extensible Gimmick Placement Palette */}
      <div className="bg-[#0a0d14] border border-white/10 rounded-lg p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-slate-300 font-semibold">摆放机关模板（点击地图放置）</span>
          <button
            type="button"
            onClick={onArmGimmickPlaceMode}
            className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-semibold cursor-pointer"
          >
            切至机关放置模式
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {GIMMICK_KIND_CATALOG.map((meta) => {
            const active = activeGimmickKind === meta.kind;
            return (
              <button
                key={meta.kind}
                type="button"
                onClick={() => {
                  onSelectGimmickKind(meta.kind);
                  onArmGimmickPlaceMode();
                }}
                className={`flex items-center gap-1 px-1.5 py-1 rounded border text-[11px] cursor-pointer ${
                  active
                    ? 'bg-amber-500/20 border-amber-400 text-amber-100 font-semibold'
                    : 'bg-[#111622] border-white/8 text-slate-300 hover:border-white/20'
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-sm text-[9px] font-bold flex items-center justify-center text-slate-950 shrink-0"
                  style={{ backgroundColor: meta.default_color }}
                >
                  {meta.glyph}
                </span>
                <span className="truncate">{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Floor Gimmicks List */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-slate-400">
          <span>本层已摆放机关 ({floorGimmicks.length})</span>
        </div>
        {floorGimmicks.length === 0 ? (
          <p className="text-[11px] text-slate-500 leading-relaxed">
            本层暂无机关。在上方选择机关类型后，直接点击地图格子即可摆放；点击已有机关格可选中配置。
          </p>
        ) : (
          <div className="max-h-[150px] overflow-y-auto space-y-1 pr-1">
            {floorGimmicks.map((gm) => {
              const isSel = gm.id === selectedGimmickId;
              return (
                <button
                  key={gm.id}
                  type="button"
                  onClick={() => onSelectGimmickId(gm.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-left cursor-pointer ${
                    isSel
                      ? 'bg-amber-500/18 border-amber-400 text-amber-100'
                      : 'bg-[#0a0d14] border-white/8 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: gm.tint_color || '#f59e0b' }}
                    />
                    <span className="truncate font-medium">{gm.name}</span>
                  </div>
                  <span className="font-mono-tabular text-[10px] text-slate-400 shrink-0">
                    [{gm.row},{gm.col}]
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Gimmick Editor */}
      {selectedGimmick && (
        <div className="bg-[#0a0d14] border border-amber-500/30 rounded-lg p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-tabular text-[11px] text-amber-300 font-semibold">
              {selectedGimmick.id} · [{selectedGimmick.row},{selectedGimmick.col}]
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="复制此机关"
                onClick={() => handleDuplicateGimmick(selectedGimmick)}
                className="p-1 rounded bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="删除此机关"
                onClick={() => deleteGimmick(selectedGimmick.id)}
                className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-slate-400 space-y-1">
              <span>机关名称</span>
              <input
                type="text"
                value={selectedGimmick.name}
                onChange={(e) => updateGimmick(selectedGimmick.id, { name: e.target.value })}
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              />
            </label>
            <label className="text-slate-400 space-y-1">
              <span>机关类型</span>
              <select
                value={selectedGimmick.kind}
                onChange={(e) => updateGimmick(selectedGimmick.id, { kind: e.target.value as GimmickKind })}
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              >
                {GIMMICK_KIND_CATALOG.map((k) => (
                  <option key={k.kind} value={k.kind}>
                    {k.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {selectedGimmick.kind === 'custom' && (
            <label className="block text-slate-400 space-y-1">
              <span>自定义机关类型名</span>
              <input
                type="text"
                placeholder="输入扩展机关类型..."
                value={selectedGimmick.custom_kind_label ?? ''}
                onChange={(e) =>
                  updateGimmick(selectedGimmick.id, { custom_kind_label: e.target.value })
                }
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              />
            </label>
          )}

          {/* Direct Map Interactions: Move, Rotate, Footprint, Attack Ray, Affected Area Paint */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (movingGimmickId === selectedGimmick.id) {
                  onSetMovingGimmickId(null);
                } else {
                  onSetMovingGimmickId(selectedGimmick.id);
                  onNotice('请在地图上点击新的目标格子完成机关移动');
                }
              }}
              className={`flex items-center justify-center gap-1 py-1.5 rounded border cursor-pointer ${
                movingGimmickId === selectedGimmick.id
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                  : 'bg-white/5 hover:bg-white/10 border-white/12 text-slate-200'
              }`}
            >
              <Move className="w-3.5 h-3.5" />
              <span>{movingGimmickId === selectedGimmick.id ? '点目标格移动...' : '地图移动位置'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                updateGimmick(
                  selectedGimmick.id,
                  { facing: cycleGridDirection(selectedGimmick.facing) },
                  '旋转机关朝向'
                )
              }
              className="flex items-center justify-center gap-1 py-1.5 rounded border bg-white/5 hover:bg-white/10 border-white/12 text-slate-200 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>朝向：{GRID_DIRECTION_LABELS[selectedGimmick.facing]}</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="text-slate-400 space-y-1">
              <span>占格宽 W</span>
              <input
                type="number"
                min={1}
                max={10}
                value={selectedGimmick.width ?? 1}
                onChange={(e) =>
                  updateGimmick(selectedGimmick.id, {
                    width: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                  })
                }
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 font-mono-tabular text-white"
              />
            </label>
            <label className="text-slate-400 space-y-1">
              <span>占格高 H</span>
              <input
                type="number"
                min={1}
                max={10}
                value={selectedGimmick.height ?? 1}
                onChange={(e) =>
                  updateGimmick(selectedGimmick.id, {
                    height: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                  })
                }
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 font-mono-tabular text-white"
              />
            </label>
            <label className="text-slate-400 space-y-1">
              <span>射线/攻击长</span>
              <input
                type="number"
                min={0}
                max={30}
                value={selectedGimmick.attack_line_length ?? 0}
                onChange={(e) =>
                  updateGimmick(selectedGimmick.id, {
                    attack_line_length: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                  })
                }
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 font-mono-tabular text-white"
              />
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const isSame =
                  areaPaintTarget?.kind === 'gimmick_affected' &&
                  areaPaintTarget.gimmickId === selectedGimmick.id;
                if (isSame) {
                  onSetAreaPaintTarget(null);
                } else {
                  onSetAreaPaintTarget({ kind: 'gimmick_affected', gimmickId: selectedGimmick.id });
                  onNotice('请在地图上点击或拖拽格位，标记该机关的影响范围格');
                }
              }}
              className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded border cursor-pointer ${
                areaPaintTarget?.kind === 'gimmick_affected' &&
                areaPaintTarget.gimmickId === selectedGimmick.id
                  ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                  : 'bg-white/5 hover:bg-white/10 border-white/12 text-slate-200'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>
                {areaPaintTarget?.kind === 'gimmick_affected' &&
                areaPaintTarget.gimmickId === selectedGimmick.id
                  ? '完成影响格涂抹'
                  : `地图涂抹影响格 (${selectedGimmick.affected_cells?.length ?? 0})`}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-slate-300">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedGimmick.initial_active}
                onChange={(e) => updateGimmick(selectedGimmick.id, { initial_active: e.target.checked })}
                className="accent-amber-500"
              />
              <span>初始激活</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedGimmick.repeatable}
                onChange={(e) => updateGimmick(selectedGimmick.id, { repeatable: e.target.checked })}
                className="accent-amber-500"
              />
              <span>可重复触发</span>
            </label>
          </div>

          <label className="block text-slate-400 space-y-1">
            <span>所属房间</span>
            <select
              value={selectedGimmick.room_id ?? ''}
              onChange={(e) =>
                updateGimmick(selectedGimmick.id, { room_id: e.target.value || undefined })
              }
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
            >
              <option value="">未绑定特殊房间</option>
              {roomsOnFloor.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.id})
                </option>
              ))}
            </select>
          </label>

          <label className="block text-slate-400 space-y-1">
            <span>触发条件 (trigger_condition)</span>
            <input
              type="text"
              value={selectedGimmick.trigger_condition}
              placeholder="踩踏、拉动、同组全亮、受击等..."
              onChange={(e) =>
                updateGimmick(selectedGimmick.id, { trigger_condition: e.target.value })
              }
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
            />
          </label>

          <label className="block text-slate-400 space-y-1">
            <span>作用对象 (target_scope)</span>
            <input
              type="text"
              value={selectedGimmick.target_scope}
              placeholder="玩家 / 怪物 / 指定地块 / 房门..."
              onChange={(e) => updateGimmick(selectedGimmick.id, { target_scope: e.target.value })}
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
            />
          </label>

          <label className="block text-slate-400 space-y-1">
            <span>触发后状态变化 (post_trigger_state)</span>
            <input
              type="text"
              value={selectedGimmick.post_trigger_state}
              placeholder="门开、水路流向切换、地面下沉..."
              onChange={(e) =>
                updateGimmick(selectedGimmick.id, { post_trigger_state: e.target.value })
              }
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
            />
          </label>

          {/* Direct Linking + Cross-Floor Ref */}
          <div className="pt-1.5 border-t border-white/10 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-medium">机关联动关系 ({connectedLinks.length})</span>
              <button
                type="button"
                onClick={() => {
                  onStartMapLink({
                    sourceKind: 'gimmick',
                    sourceFloorId: floor.floor_id,
                    sourceId: selectedGimmick.id,
                    sourceLabel: selectedGimmick.name,
                    mode: 'gimmick_link',
                  });
                  onNotice('请在地图（可切换楼层）点击目标机关/怪物/房间以建立联动');
                }}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] cursor-pointer ${
                  pendingLinkSource?.sourceId === selectedGimmick.id
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-200'
                }`}
              >
                <Link2 className="w-3 h-3" />
                <span>{pendingLinkSource?.sourceId === selectedGimmick.id ? '点击目标...' : '地图拉线联动'}</span>
              </button>
            </div>

            {connectedLinks.slice(0, 4).map((lnk) => (
              <div
                key={lnk.id}
                className="flex items-center justify-between gap-1 bg-[#111622] border border-white/10 rounded px-2 py-1 text-[10px]"
              >
                <span className="truncate text-slate-300">
                  {lnk.source_id} <ArrowRight className="w-2.5 h-2.5 inline text-sky-400" /> {lnk.target_id}
                </span>
                <span className="text-sky-300 shrink-0">{lnk.relation_type}</span>
              </div>
            ))}

            {/* Quick cross-floor target picker */}
            <select
              value=""
              onChange={(e) => {
                const targetVal = e.target.value;
                if (!targetVal) return;
                const [tFloorId, tGid] = targetVal.split('::');
                const foundTarget = allProjectGimmicks.find(
                  (x) => x.floor_id === tFloorId && x.gimmick.id === tGid
                );
                if (!foundTarget) return;
                onCommitWorkbenchChange(
                  (prev) =>
                    updatePuzzleDesignData(prev, (pd) => {
                      const nextId = allocatePuzzleId(
                        pd.gimmick_links.map((l) => l.id),
                        'LNK'
                      );
                      return {
                        ...pd,
                        gimmick_links: [
                          ...pd.gimmick_links,
                          {
                            id: nextId,
                            label: `${selectedGimmick.name} -> ${foundTarget.gimmick.name}`,
                            source_kind: 'gimmick',
                            source_floor_id: floor.floor_id,
                            source_id: selectedGimmick.id,
                            target_kind: 'gimmick',
                            target_floor_id: tFloorId,
                            target_id: tGid,
                            relation_type: 'triggers',
                            condition_text: '',
                            notes: '',
                          },
                        ],
                      };
                    }),
                  { label: `建立跨层/跨房联动到 ${foundTarget.gimmick.name}`, scope: 'project' }
                );
                onNotice(`已建立联动：${selectedGimmick.name} -> ${foundTarget.gimmick.name}`);
              }}
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-slate-300 text-[11px]"
            >
              <option value="">+ 下拉直连任意楼层/房间机关...</option>
              {allProjectGimmicks
                .filter((x) => x.gimmick.id !== selectedGimmick.id)
                .map((x) => (
                  <option key={`${x.floor_id}::${x.gimmick.id}`} value={`${x.floor_id}::${x.gimmick.id}`}>
                    [{formatFloorTag(x.floor_level)}] {x.gimmick.name} ({x.gimmick.id})
                  </option>
                ))}
            </select>

            {onJumpToPuzzleWorkspace && (
              <button
                type="button"
                onClick={() => onJumpToPuzzleWorkspace('links', selectedGimmick.id)}
                className="w-full flex items-center justify-center gap-1 py-1 rounded bg-white/5 hover:bg-white/10 text-[11px] text-sky-300 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                <span>在「机关联动流」节点图中编辑全网关系</span>
              </button>
            )}
          </div>

          <label className="block text-slate-400 space-y-1">
            <span>设计备注</span>
            <textarea
              rows={2}
              value={selectedGimmick.notes ?? ''}
              onChange={(e) => updateGimmick(selectedGimmick.id, { notes: e.target.value })}
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white text-[11px]"
            />
          </label>
        </div>
      )}
    </div>
  );
};

interface RoomInspectorTabProps {
  floor: TowerFloor;
  project: CthulhuAbyssProject;
  selectedRoomId: string | null;
  selectionBounds: { minR: number; maxR: number; minC: number; maxC: number } | null;
  areaPaintTarget: AreaPaintTarget | null;
  onSelectRoomId: (id: string | null) => void;
  onSetAreaPaintTarget: (target: AreaPaintTarget | null) => void;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onJumpToPuzzleWorkspace?: (subTab: 'rooms' | 'links' | 'puzzles' | 'hazards' | 'docs', targetId?: string) => void;
  onNotice: (msg: string) => void;
}

export const RoomInspectorTab: React.FC<RoomInspectorTabProps> = ({
  floor,
  project,
  selectedRoomId,
  selectionBounds,
  areaPaintTarget,
  onSelectRoomId,
  onSetAreaPaintTarget,
  onCommitWorkbenchChange,
  onJumpToPuzzleWorkspace,
  onNotice,
}) => {
  const pd = getPuzzleDesignData(project);
  const roomsOnFloor = pd.rooms.filter((r) => r.floor_id === floor.floor_id);
  const selectedRoom = roomsOnFloor.find((r) => r.id === selectedRoomId) ?? null;

  const createRoom = (fromSelection: boolean) => {
    const newRoom = createBlankRoomRegion(project, floor.floor_id, {
      bounds:
        fromSelection && selectionBounds
          ? {
              min_row: selectionBounds.minR,
              min_col: selectionBounds.minC,
              max_row: selectionBounds.maxR,
              max_col: selectionBounds.maxC,
            }
          : undefined,
    });
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          rooms: [...cur.rooms, newRoom],
        })),
      { label: `新建特殊房间「${newRoom.name}」`, scope: 'project' }
    );
    onSelectRoomId(newRoom.id);
    onNotice(`已创建房间 ${newRoom.name} (${newRoom.id})`);
  };

  const updateRoom = (roomId: string, patch: Partial<MazeRoomRegion>) => {
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          rooms: cur.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)),
        })),
      { label: '编辑房间属性', scope: 'project', coalesceKey: `room_${roomId}` }
    );
  };

  const handleDuplicateRoom = (room: MazeRoomRegion) => {
    const copy = duplicateRoomRegion(project, room);
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          rooms: [...cur.rooms, copy],
        })),
      { label: `复制房间「${room.name}」`, scope: 'project' }
    );
    onSelectRoomId(copy.id);
    onNotice(`已复制房间「${copy.name}」`);
  };

  const handleDeleteRoom = (roomId: string) => {
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          rooms: cur.rooms.filter((r) => r.id !== roomId),
          room_connections: cur.room_connections.filter(
            (c) => c.from_room_id !== roomId && c.to_room_id !== roomId
          ),
        })),
      { label: `删除房间 ${roomId}`, scope: 'project' }
    );
    if (selectedRoomId === roomId) onSelectRoomId(null);
    onNotice(`已删除房间 ${roomId}`);
  };

  const contained = selectedRoom ? summarizeRoomEntities(floor, selectedRoom, project) : null;

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => createRoom(false)}
          className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>新建房间</span>
        </button>
        {selectionBounds && (
          <button
            type="button"
            onClick={() => createRoom(true)}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>从框选区建房</span>
          </button>
        )}
      </div>

      {roomsOnFloor.length === 0 ? (
        <p className="text-[11px] text-slate-500 leading-relaxed">
          本层尚未定义特殊房间。可用「框选/移动」框选范围后点「从框选区建房」，或直接新建房间后涂抹区域格。
        </p>
      ) : (
        <div className="max-h-[140px] overflow-y-auto space-y-1 pr-1">
          {roomsOnFloor.map((rm) => (
            <button
              key={rm.id}
              type="button"
              onClick={() => onSelectRoomId(rm.id)}
              className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-left cursor-pointer ${
                rm.id === selectedRoomId
                  ? 'bg-sky-500/18 border-sky-400 text-sky-100'
                  : 'bg-[#0a0d14] border-white/8 text-slate-300 hover:border-white/20'
              }`}
            >
              <span className="truncate font-medium">{rm.name}</span>
              <span className="text-[10px] text-slate-400 shrink-0">
                {ROOM_CATEGORY_LABELS[rm.room_type]} · {rm.cells.length}格
              </span>
            </button>
          ))}
        </div>
      )}

      {selectedRoom && (
        <div className="bg-[#0a0d14] border border-sky-500/30 rounded-lg p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono-tabular text-[11px] text-sky-300 font-semibold">
              {selectedRoom.id}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="复制房间"
                onClick={() => handleDuplicateRoom(selectedRoom)}
                className="p-1 rounded bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="删除房间"
                onClick={() => handleDeleteRoom(selectedRoom.id)}
                className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <label className="block text-slate-400 space-y-1">
            <span>房间名称</span>
            <input
              type="text"
              value={selectedRoom.name}
              onChange={(e) => updateRoom(selectedRoom.id, { name: e.target.value })}
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-slate-400 space-y-1">
              <span>房间类型</span>
              <select
                value={selectedRoom.room_type}
                onChange={(e) => updateRoom(selectedRoom.id, { room_type: e.target.value as RoomCategory })}
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              >
                {(Object.keys(ROOM_CATEGORY_LABELS) as RoomCategory[]).map((rc) => (
                  <option key={rc} value={rc}>
                    {ROOM_CATEGORY_LABELS[rc]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-slate-400 space-y-1">
              <span>视角类型</span>
              <select
                value={selectedRoom.camera_view}
                onChange={(e) =>
                  updateRoom(selectedRoom.id, { camera_view: e.target.value as RoomCameraView })
                }
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              >
                {(Object.keys(CAMERA_VIEW_LABELS) as RoomCameraView[]).map((cv) => (
                  <option key={cv} value={cv}>
                    {CAMERA_VIEW_LABELS[cv]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-slate-400 space-y-1">
              <span>设计状态</span>
              <select
                value={selectedRoom.design_status}
                onChange={(e) =>
                  updateRoom(selectedRoom.id, { design_status: e.target.value as DesignDocStatus })
                }
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              >
                {(Object.keys(DESIGN_STATUS_LABELS) as DesignDocStatus[]).map((ds) => (
                  <option key={ds} value={ds}>
                    {DESIGN_STATUS_LABELS[ds].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-slate-400 space-y-1">
              <span>所属连续特殊区域</span>
              <select
                value={selectedRoom.area_group_id ?? ''}
                onChange={(e) =>
                  updateRoom(selectedRoom.id, { area_group_id: e.target.value || undefined })
                }
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              >
                <option value="">独立房间</option>
                {pd.area_groups.map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() => {
              const isSame =
                areaPaintTarget?.kind === 'room_cells' &&
                areaPaintTarget.roomId === selectedRoom.id;
              if (isSame) {
                onSetAreaPaintTarget(null);
              } else {
                onSetAreaPaintTarget({ kind: 'room_cells', roomId: selectedRoom.id });
                onNotice('请在地图上点击或拖拽，增减属于该房间的格子');
              }
            }}
            className={`w-full flex items-center justify-center gap-1 py-1.5 rounded border cursor-pointer ${
              areaPaintTarget?.kind === 'room_cells' && areaPaintTarget.roomId === selectedRoom.id
                ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                : 'bg-white/5 hover:bg-white/10 border-white/12 text-slate-200'
            }`}
          >
            <Paintbrush className="w-3.5 h-3.5" />
            <span>
              {areaPaintTarget?.kind === 'room_cells' && areaPaintTarget.roomId === selectedRoom.id
                ? '完成房间区域涂抹'
                : `地图涂抹房间格 (${selectedRoom.cells.length}格)`}
            </span>
          </button>

          {contained && (
            <div className="bg-[#111622] border border-white/8 rounded px-2.5 py-1.5 text-[11px] text-slate-400">
              <span>
                房间内自动识别：怪物 {contained.monsters.length} · 机关 {contained.gimmicks.length} · 门/箱/道具{' '}
                {contained.doorsAndChests.length}
              </span>
            </div>
          )}

          {/* Quick Entrances / Exits */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span>入口 / 出口 / 门 ({selectedRoom.entrances_exits.length})</span>
              <button
                type="button"
                onClick={() => {
                  const nextEe: RoomEntranceExitSpec = {
                    id: `ee_${Date.now().toString(36)}`,
                    label: `出入口 ${selectedRoom.entrances_exits.length + 1}`,
                    kind: 'exit',
                    passage_rule: 'open',
                  };
                  updateRoom(selectedRoom.id, {
                    entrances_exits: [...selectedRoom.entrances_exits, nextEe],
                  });
                }}
                className="text-sky-300 hover:underline cursor-pointer"
              >
                + 添加出入口
              </button>
            </div>
            {selectedRoom.entrances_exits.map((ee) => (
              <div key={ee.id} className="flex items-center gap-1 bg-[#111622] px-2 py-1 rounded text-[11px]">
                <span className="truncate flex-1 text-slate-200">{ee.label}</span>
                <span className="text-slate-400">{ee.passage_rule}</span>
                <button
                  type="button"
                  onClick={() =>
                    updateRoom(selectedRoom.id, {
                      entrances_exits: selectedRoom.entrances_exits.filter((x) => x.id !== ee.id),
                    })
                  }
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          <label className="block text-slate-400 space-y-1">
            <span>首次进入提示文本 (first_enter_hint)</span>
            <input
              type="text"
              value={selectedRoom.first_enter_hint}
              placeholder="玩家首次踏入该房间时的提示文案..."
              onChange={(e) => updateRoom(selectedRoom.id, { first_enter_hint: e.target.value })}
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
            />
          </label>

          <label className="block text-slate-400 space-y-1">
            <span>完成条件</span>
            <input
              type="text"
              value={selectedRoom.completion_condition}
              onChange={(e) => updateRoom(selectedRoom.id, { completion_condition: e.target.value })}
              className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-slate-400 space-y-1">
              <span>重置规则</span>
              <input
                type="text"
                value={selectedRoom.reset_rule}
                onChange={(e) => updateRoom(selectedRoom.id, { reset_rule: e.target.value })}
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              />
            </label>
            <label className="text-slate-400 space-y-1">
              <span>奖励规则</span>
              <input
                type="text"
                value={selectedRoom.reward_rule}
                onChange={(e) => updateRoom(selectedRoom.id, { reward_rule: e.target.value })}
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              />
            </label>
          </div>

          {onJumpToPuzzleWorkspace && (
            <button
              type="button"
              onClick={() => onJumpToPuzzleWorkspace('rooms', selectedRoom.id)}
              className="w-full flex items-center justify-center gap-1 py-1.5 rounded bg-sky-500/15 hover:bg-sky-500/25 text-[11px] text-sky-200 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>在「房间与区域网」展开完整配置与连线</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface StatesAndHazardsTabProps {
  floor: TowerFloor;
  project: CthulhuAbyssProject;
  activeMapStateId: string | null;
  selectionBounds: { minR: number; maxR: number; minC: number; maxC: number } | null;
  areaPaintTarget: AreaPaintTarget | null;
  activeHazardWaveKey: { hazardId: string; waveId: string } | null;
  onSelectMapStateId: (id: string | null) => void;
  onSetAreaPaintTarget: (target: AreaPaintTarget | null) => void;
  onSelectHazardWaveKey: (key: { hazardId: string; waveId: string } | null) => void;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onJumpToPuzzleWorkspace?: (subTab: 'rooms' | 'links' | 'puzzles' | 'hazards' | 'docs', targetId?: string) => void;
  onNotice: (msg: string) => void;
}

export const StatesAndHazardsTab: React.FC<StatesAndHazardsTabProps> = ({
  floor,
  project,
  activeMapStateId,
  selectionBounds,
  areaPaintTarget,
  activeHazardWaveKey,
  onSelectMapStateId,
  onSetAreaPaintTarget,
  onSelectHazardWaveKey,
  onCommitWorkbenchChange,
  onJumpToPuzzleWorkspace,
  onNotice,
}) => {
  const [deltaAction, setDeltaAction] = React.useState<MapStateDeltaAction>('appear');
  const pd = getPuzzleDesignData(project);
  const statesOnFloor = pd.map_states
    .filter((s) => s.floor_id === floor.floor_id)
    .sort((a, b) => a.order_index - b.order_index);
  const activeState = statesOnFloor.find((s) => s.id === activeMapStateId) ?? null;
  const hazardsOnFloor = pd.hazards.filter((h) => h.floor_id === floor.floor_id);

  const handleCreateMapState = () => {
    const newId = allocatePuzzleId(
      pd.map_states.map((s) => s.id),
      'STATE'
    );
    const created: FloorMapStatePreset = {
      id: newId,
      name: `状态 ${statesOnFloor.length + 1} (${newId})`,
      floor_id: floor.floor_id,
      order_index: statesOnFloor.length + 1,
      trigger_summary: '',
      linked_gimmick_ids: [],
      tile_deltas: [],
      room_transforms: [],
      monster_aggro_overrides: [],
      notes: '',
    };
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          map_states: [...cur.map_states, created],
        })),
      { label: `新建动态地图状态「${created.name}」`, scope: 'project' }
    );
    onSelectMapStateId(created.id);
    onNotice(`已创建并切换至动态地图状态：${created.name}`);
  };

  const handleRotateSelectionIntoState = (deg: 90 | 180 | 270) => {
    if (!activeState || !selectionBounds) return;
    const generated = generateRotatedSelectionDeltas(
      floor,
      {
        min_row: selectionBounds.minR,
        min_col: selectionBounds.minC,
        max_row: selectionBounds.maxR,
        max_col: selectionBounds.maxC,
      },
      deg
    );
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          map_states: cur.map_states.map((s) =>
            s.id === activeState.id
              ? { ...s, tile_deltas: [...s.tile_deltas, ...generated] }
              : s
          ),
        })),
      { label: `将选区旋转 ${deg}° 写入状态「${activeState.name}」`, scope: 'project' }
    );
    onNotice(`已将选区顺时针旋转 ${deg}°（${generated.length} 格变动）写入状态「${activeState.name}」`);
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Dynamic Map States Section */}
      <div className="bg-[#0a0d14] border border-white/10 rounded-lg p-2.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-slate-200 font-semibold flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            <span>本层动态地图状态 ({statesOnFloor.length})</span>
          </span>
          <button
            type="button"
            onClick={handleCreateMapState}
            className="px-2 py-0.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold cursor-pointer"
          >
            + 新建状态
          </button>
        </div>

        <select
          value={activeMapStateId ?? ''}
          onChange={(e) => onSelectMapStateId(e.target.value || null)}
          className="w-full px-2 py-1.5 rounded bg-[#111622] border border-white/12 text-white"
        >
          <option value="">基础默认状态 (Base)</option>
          {statesOnFloor.map((st) => (
            <option key={st.id} value={st.id}>
              #{st.order_index} {st.name} ({st.tile_deltas.length} 格变动)
            </option>
          ))}
        </select>

        {activeState && (
          <div className="space-y-2 pt-1.5 border-t border-white/10">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={activeState.name}
                onChange={(e) =>
                  onCommitWorkbenchChange(
                    (prev) =>
                      updatePuzzleDesignData(prev, (cur) => ({
                        ...cur,
                        map_states: cur.map_states.map((s) =>
                          s.id === activeState.id ? { ...s, name: e.target.value } : s
                        ),
                      })),
                    { label: '重命名地图状态', scope: 'project', coalesceKey: `st_name_${activeState.id}` }
                  )
                }
                className="flex-1 px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              />
              <button
                type="button"
                title="删除当前状态"
                onClick={() => {
                  onCommitWorkbenchChange(
                    (prev) =>
                      updatePuzzleDesignData(prev, (cur) => ({
                        ...cur,
                        map_states: cur.map_states.filter((s) => s.id !== activeState.id),
                      })),
                    { label: `删除地图状态 ${activeState.name}`, scope: 'project' }
                  );
                  onSelectMapStateId(null);
                }}
                className="p-1.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <label className="block text-slate-400 space-y-1">
              <span>选择格变动操作并点击画板录制</span>
              <select
                value={deltaAction}
                onChange={(e) => {
                  const act = e.target.value as MapStateDeltaAction;
                  setDeltaAction(act);
                  if (areaPaintTarget?.kind === 'state_delta') {
                    onSetAreaPaintTarget({ kind: 'state_delta', stateId: activeState.id, action: act });
                  }
                }}
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
              >
                {(Object.keys(MAP_STATE_ACTION_LABELS) as MapStateDeltaAction[]).map((act) => (
                  <option key={act} value={act}>
                    {MAP_STATE_ACTION_LABELS[act]}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => {
                const isActive =
                  areaPaintTarget?.kind === 'state_delta' &&
                  areaPaintTarget.stateId === activeState.id;
                if (isActive) {
                  onSetAreaPaintTarget(null);
                } else {
                  onSetAreaPaintTarget({
                    kind: 'state_delta',
                    stateId: activeState.id,
                    action: deltaAction,
                  });
                  onNotice(`已开启状态格录制 (${MAP_STATE_ACTION_LABELS[deltaAction]})：点击画板格即可写入状态变化`);
                }
              }}
              className={`w-full py-1.5 rounded border font-medium cursor-pointer ${
                areaPaintTarget?.kind === 'state_delta' &&
                areaPaintTarget.stateId === activeState.id
                  ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                  : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-200'
              }`}
            >
              {areaPaintTarget?.kind === 'state_delta' && areaPaintTarget.stateId === activeState.id
                ? '退出状态格点击录制'
                : '开始点击画板录制地块变化'}
            </button>

            {selectionBounds && (
              <div className="grid grid-cols-3 gap-1">
                {([90, 180, 270] as const).map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => handleRotateSelectionIntoState(deg)}
                    className="py-1 rounded bg-white/5 hover:bg-white/12 border border-white/10 text-[11px] text-amber-200 cursor-pointer"
                  >
                    选区旋{deg}°
                  </button>
                ))}
              </div>
            )}

            {activeState.tile_deltas.length > 0 && (
              <div className="max-h-[120px] overflow-y-auto space-y-1 pr-1">
                {activeState.tile_deltas.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-1 bg-[#111622] border border-white/8 rounded px-2 py-1 text-[10px]"
                  >
                    <span className="font-mono-tabular text-slate-300 truncate">
                      [{d.row},{d.col}] {d.action}
                      {typeof d.source_row === 'number' ? ` <-[${d.source_row},${d.source_col}]` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onCommitWorkbenchChange(
                          (prev) =>
                            updatePuzzleDesignData(prev, (cur) => ({
                              ...cur,
                              map_states: cur.map_states.map((s) =>
                                s.id === activeState.id
                                  ? {
                                      ...s,
                                      tile_deltas: s.tile_deltas.filter((x) => x.id !== d.id),
                                    }
                                  : s
                              ),
                            })),
                          { label: '移除状态单格变更', scope: 'project' }
                        )
                      }
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hazard Zone Waves Quick Painter */}
      <div className="bg-[#0a0d14] border border-white/10 rounded-lg p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-slate-200 font-semibold flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-orange-400" />
            <span>本层危险区域与波次 ({hazardsOnFloor.length})</span>
          </span>
          {onJumpToPuzzleWorkspace && (
            <button
              type="button"
              onClick={() => onJumpToPuzzleWorkspace('hazards')}
              className="text-[11px] text-orange-300 hover:underline cursor-pointer"
            >
              打开波次编辑器
            </button>
          )}
        </div>

        {hazardsOnFloor.length === 0 ? (
          <button
            type="button"
            onClick={() => {
              const newId = allocatePuzzleId(
                pd.hazards.map((h) => h.id),
                'HAZ'
              );
              const waveId = `wave_${Date.now().toString(36)}`;
              onCommitWorkbenchChange(
                (prev) =>
                  updatePuzzleDesignData(prev, (cur) => ({
                    ...cur,
                    hazards: [
                      ...cur.hazards,
                      {
                        id: newId,
                        name: `危险机制 ${newId}`,
                        floor_id: floor.floor_id,
                        countdown_or_warning: '',
                        repeatable: false,
                        repeat_rule: '',
                        design_status: 'to_complete',
                        notes: '',
                        waves: [
                          {
                            id: waveId,
                            wave_index: 1,
                            name: '第 1 波',
                            warning_time: '',
                            duration: '',
                            danger_cells: [],
                            event_content: '',
                            spawn_monster_ids: [],
                            spawn_cells: [],
                            trigger_gimmick_ids: [],
                          },
                        ],
                      },
                    ],
                  })),
                { label: `新建危险波次配置 ${newId}`, scope: 'project' }
              );
              onSelectHazardWaveKey({ hazardId: newId, waveId });
            }}
            className="w-full py-1.5 rounded bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/35 text-orange-200 font-medium cursor-pointer"
          >
            + 新建本层危险区域波次组
          </button>
        ) : (
          <div className="space-y-1.5">
            {hazardsOnFloor.map((hz) => (
              <div key={hz.id} className="bg-[#111622] border border-white/8 rounded p-2 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-200">
                  <span>{hz.name}</span>
                  <span className="text-orange-300 font-mono-tabular">{hz.waves.length} 波</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {hz.waves.map((w) => {
                    const isFocused =
                      activeHazardWaveKey?.hazardId === hz.id && activeHazardWaveKey?.waveId === w.id;
                    const isPainting =
                      areaPaintTarget?.kind === 'hazard_wave' &&
                      areaPaintTarget.hazardId === hz.id &&
                      areaPaintTarget.waveId === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          onSelectHazardWaveKey({ hazardId: hz.id, waveId: w.id });
                          if (isPainting) {
                            onSetAreaPaintTarget(null);
                          } else {
                            onSetAreaPaintTarget({
                              kind: 'hazard_wave',
                              hazardId: hz.id,
                              waveId: w.id,
                            });
                            onNotice(`已选中「${hz.name} - ${w.name}」，请在地图点击或拖拽涂抹危险格`);
                          }
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer ${
                          isPainting
                            ? 'bg-orange-500 text-slate-950 border-orange-400 font-semibold'
                            : isFocused
                            ? 'bg-orange-500/25 border-orange-400 text-orange-100'
                            : 'bg-white/5 border-white/10 text-slate-300'
                        }`}
                      >
                        <Flame className="w-2.5 h-2.5 inline mr-1" />
                        {w.name} ({w.danger_cells.length})
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
