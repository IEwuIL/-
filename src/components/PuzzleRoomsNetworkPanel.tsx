import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Copy,
  Layers,
  Link2,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatFloorTag } from '../schema/defaultProject';
import {
  allocatePuzzleId,
  CAMERA_VIEW_LABELS,
  createBlankRoomRegion,
  DESIGN_STATUS_LABELS,
  duplicateRoomRegion,
  getAllProjectGimmicks,
  getPuzzleDesignData,
  ROOM_CATEGORY_LABELS,
  summarizeRoomEntities,
  updatePuzzleDesignData,
} from '../workbench/puzzleDesignOps';
import { HistoryChangeMeta } from '../workbench';
import {
  CthulhuAbyssProject,
  DesignDocStatus,
  MazeRoomRegion,
  RoomAreaConnection,
  RoomCameraView,
  RoomCategory,
  RoomEntranceExitSpec,
  SpecialAreaGroup,
} from '../workbench/types';
import { ExternalMapFocusRequest } from './GridEditorView';

type RoomConnectionKind = RoomAreaConnection['connection_kind'];

const CONNECTION_KIND_LABELS: Record<RoomConnectionKind, string> = {
  corridor: '相邻走廊/通路',
  door: '房门连接',
  stairs: '跨层楼梯 / 传送阵',
  one_way: '单向通行路径',
  circular_loop: '环形回环通道',
  rotational_align: '旋转房间对位通路',
  gimmick_gate: '机关解锁通道',
  quest_portal: '任务专用传送/屏障',
  custom: '自定义连通方式',
};

interface PuzzleRoomsNetworkPanelProps {
  project: CthulhuAbyssProject;
  initialTargetId?: string;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onJumpToMapFocus: (focus: Omit<ExternalMapFocusRequest, 'nonce'>) => void;
  onNotice: (msg: string) => void;
}

export const PuzzleRoomsNetworkPanel: React.FC<PuzzleRoomsNetworkPanelProps> = ({
  project,
  initialTargetId,
  onCommitWorkbenchChange,
  onJumpToMapFocus,
  onNotice,
}) => {
  const pd = getPuzzleDesignData(project);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(
    () => initialTargetId && pd.rooms.some((r) => r.id === initialTargetId) ? initialTargetId : pd.rooms[0]?.id ?? null
  );
  const [selectedAreaGroupId, setSelectedAreaGroupId] = useState<string | null>(
    () => pd.area_groups[0]?.id ?? null
  );
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(
    () => pd.room_connections[0]?.id ?? null
  );
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [connectSourceRoomId, setConnectSourceRoomId] = useState<string | null>(null);
  const [draggingNode, setDraggingNode] = useState<{
    roomId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const visibleRooms = useMemo(
    () =>
      floorFilter === 'all'
        ? pd.rooms
        : pd.rooms.filter((r) => r.floor_id === floorFilter),
    [pd.rooms, floorFilter]
  );

  const selectedRoom = pd.rooms.find((r) => r.id === selectedRoomId) ?? null;
  const selectedAreaGroup = pd.area_groups.find((g) => g.id === selectedAreaGroupId) ?? null;
  const selectedConnection = pd.room_connections.find((c) => c.id === selectedConnectionId) ?? null;

  const floorMap = useMemo(
    () => new Map(project.map.floors.map((fl) => [fl.floor_id, fl])),
    [project.map.floors]
  );
  const allGimmicks = useMemo(() => getAllProjectGimmicks(project), [project]);
  const allQuests = project.databases.quests ?? [];
  const keyItems = (project.databases.items ?? []).filter(
    (it) => it.category === 'quest' || it.item_subtype === 'key' || it.key_color
  );

  const updateRoom = (roomId: string, patch: Partial<MazeRoomRegion>, label = '编辑特殊房间') => {
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          rooms: cur.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)),
        })),
      { label, scope: 'project', coalesceKey: `room_edit_${roomId}` }
    );
  };

  const handleCreateRoom = () => {
    const defaultFloorId = floorFilter !== 'all' ? floorFilter : project.map.active_floor_id;
    const newRoom = createBlankRoomRegion(project, defaultFloorId);
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          rooms: [...cur.rooms, newRoom],
        })),
      { label: `新建特殊房间「${newRoom.name}」`, scope: 'project' }
    );
    setSelectedRoomId(newRoom.id);
    onNotice(`已新建房间 ${newRoom.name}`);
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
    setSelectedRoomId(copy.id);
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
          area_groups: cur.area_groups.map((ag) => ({
            ...ag,
            room_ids: ag.room_ids.filter((id) => id !== roomId),
          })),
        })),
      { label: `删除房间 ${roomId}`, scope: 'project' }
    );
    if (selectedRoomId === roomId) setSelectedRoomId(null);
    onNotice(`已删除房间 ${roomId}`);
  };

  const handleCreateAreaGroup = () => {
    const newId = allocatePuzzleId(
      pd.area_groups.map((a) => a.id),
      'AREA'
    );
    const created: SpecialAreaGroup = {
      id: newId,
      name: `特殊区域群 ${newId}`,
      room_ids: [],
      quest_ids: [],
      required_key_item_ids: [],
      is_circular: false,
      traversal_rules: '',
      reachability_notes: '',
      design_status: 'to_complete',
      notes: '',
    };
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          area_groups: [...cur.area_groups, created],
        })),
      { label: `新建连续特殊区域「${created.name}」`, scope: 'project' }
    );
    setSelectedAreaGroupId(created.id);
    onNotice(`已创建连续特殊区域「${created.name}」`);
  };

  const handleConnectRooms = (fromId: string, toId: string) => {
    if (fromId === toId) {
      onNotice('不能将房间连接至自身');
      return;
    }
    const newConnId = allocatePuzzleId(
      pd.room_connections.map((c) => c.id),
      'RCONN'
    );
    const conn: RoomAreaConnection = {
      id: newConnId,
      from_room_id: fromId,
      to_room_id: toId,
      bidirectional: true,
      connection_kind: 'corridor',
      required_gimmick_ids: [],
      required_state_ids: [],
      quest_ids: [],
      reachability_condition: '',
      notes: '',
    };
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          room_connections: [...cur.room_connections, conn],
        })),
      { label: '建立房间连接关系', scope: 'project' }
    );
    setSelectedConnectionId(conn.id);
    setConnectSourceRoomId(null);
    onNotice('已建立房间拓扑连接');
  };

  const getRoomNodePos = (rm: MazeRoomRegion, idx: number) =>
    rm.node_pos ?? { x: 40 + (idx % 3) * 210, y: 40 + Math.floor(idx / 3) * 120 };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!draggingNode) return;
    const dx = e.clientX - draggingNode.startX;
    const dy = e.clientY - draggingNode.startY;
    const nx = Math.max(12, draggingNode.origX + dx);
    const ny = Math.max(12, draggingNode.origY + dy);
    updateRoom(draggingNode.roomId, { node_pos: { x: nx, y: ny } }, '调整房间拓扑节点位置');
  };

  const containedInSelected = selectedRoom
    ? summarizeRoomEntities(floorMap.get(selectedRoom.floor_id), selectedRoom, project)
    : null;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[310px_1fr_410px] gap-4 h-full min-h-0">
      {/* Left: Room List + Multi-Room Special Area Groups */}
      <aside className="bg-[#111622] border border-white/10 rounded-xl p-3.5 flex flex-col gap-3 min-h-0 overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">房间与特殊空间 ({pd.rooms.length})</h2>
          <button
            type="button"
            onClick={handleCreateRoom}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新建房间</span>
          </button>
        </div>

        <select
          value={floorFilter}
          onChange={(e) => setFloorFilter(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-xs text-slate-200"
        >
          <option value="all">显示全部楼层 ({pd.rooms.length})</option>
          {project.map.floors.map((fl) => (
            <option key={fl.floor_id} value={fl.floor_id}>
              {formatFloorTag(fl.floor_level)} · {fl.floor_name}
            </option>
          ))}
        </select>

        {visibleRooms.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            当前筛选范围内暂无特殊房间。可点击「新建房间」或在地图编辑器的「房间」标签直接框选建房。
          </p>
        ) : (
          <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
            {visibleRooms.map((rm) => {
              const fl = floorMap.get(rm.floor_id);
              const isSel = rm.id === selectedRoomId;
              const statusMeta = DESIGN_STATUS_LABELS[rm.design_status];
              return (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => setSelectedRoomId(rm.id)}
                  className={`w-full text-left p-2 rounded-lg border text-xs space-y-1 cursor-pointer ${
                    isSel
                      ? 'bg-sky-500/15 border-sky-400 text-white'
                      : 'bg-[#0a0d14] border-white/8 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{rm.name}</span>
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] ${statusMeta.colorClass}`}>
                      {statusMeta.label}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>
                      {fl ? formatFloorTag(fl.floor_level) : rm.floor_id} · {ROOM_CATEGORY_LABELS[rm.room_type]}
                    </span>
                    <span className="font-mono-tabular">{CAMERA_VIEW_LABELS[rm.camera_view].split(' ')[0]}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Multi-Room Special Area Groups */}
        <div className="pt-3 border-t border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-purple-400" />
              <span>连续特殊区域群 / 任务区 ({pd.area_groups.length})</span>
            </h3>
            <button
              type="button"
              onClick={handleCreateAreaGroup}
              className="px-2 py-0.5 rounded bg-purple-500/20 hover:bg-purple-500/30 text-[11px] text-purple-200 cursor-pointer"
            >
              + 区域群
            </button>
          </div>

          <div className="space-y-1 max-h-[160px] overflow-y-auto pr-1">
            {pd.area_groups.map((ag) => (
              <button
                key={ag.id}
                type="button"
                onClick={() => setSelectedAreaGroupId(ag.id)}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                  ag.id === selectedAreaGroupId
                    ? 'bg-purple-500/18 border-purple-400 text-purple-100'
                    : 'bg-[#0a0d14] border-white/8 text-slate-300 hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium truncate">{ag.name}</span>
                  <span className="text-[10px] text-slate-400">{ag.room_ids.length} 房</span>
                </div>
                <div className="text-[10px] text-slate-400">
                  {ag.is_circular ? '环形回环区域' : '连续特殊区域'} · {ag.quest_ids.length} 任务
                </div>
              </button>
            ))}
          </div>

          {selectedAreaGroup && (
            <div className="bg-[#0a0d14] border border-purple-500/30 rounded-lg p-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={selectedAreaGroup.name}
                  onChange={(e) =>
                    onCommitWorkbenchChange(
                      (prev) =>
                        updatePuzzleDesignData(prev, (cur) => ({
                          ...cur,
                          area_groups: cur.area_groups.map((g) =>
                            g.id === selectedAreaGroup.id ? { ...g, name: e.target.value } : g
                          ),
                        })),
                      { label: '编辑特殊区域群', scope: 'project', coalesceKey: `ag_${selectedAreaGroup.id}` }
                    )
                  }
                  className="flex-1 px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    onCommitWorkbenchChange(
                      (prev) =>
                        updatePuzzleDesignData(prev, (cur) => ({
                          ...cur,
                          area_groups: cur.area_groups.filter((g) => g.id !== selectedAreaGroup.id),
                        })),
                      { label: `删除特殊区域群 ${selectedAreaGroup.id}`, scope: 'project' }
                    );
                    setSelectedAreaGroupId(null);
                  }}
                  className="p-1 rounded bg-rose-500/15 text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedAreaGroup.is_circular}
                  onChange={(e) =>
                    onCommitWorkbenchChange(
                      (prev) =>
                        updatePuzzleDesignData(prev, (cur) => ({
                          ...cur,
                          area_groups: cur.area_groups.map((g) =>
                            g.id === selectedAreaGroup.id
                              ? { ...g, is_circular: e.target.checked }
                              : g
                          ),
                        })),
                      { label: '切换环形区域标记', scope: 'project' }
                    )
                  }
                  className="accent-purple-500"
                />
                <span>环形回环空间 (is_circular)</span>
              </label>
              <input
                type="text"
                placeholder="通行/进入规则（如钥匙、任务阶段限制）..."
                value={selectedAreaGroup.traversal_rules}
                onChange={(e) =>
                  onCommitWorkbenchChange(
                    (prev) =>
                      updatePuzzleDesignData(prev, (cur) => ({
                        ...cur,
                        area_groups: cur.area_groups.map((g) =>
                          g.id === selectedAreaGroup.id
                            ? { ...g, traversal_rules: e.target.value }
                            : g
                        ),
                      })),
                    { label: '编辑区域通行规则', scope: 'project', coalesceKey: `ag_tr_${selectedAreaGroup.id}` }
                  )
                }
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white text-[11px]"
              />
              <textarea
                rows={2}
                placeholder="跨房间/任务条件/环形或状态可达性说明..."
                value={selectedAreaGroup.reachability_notes}
                onChange={(e) =>
                  onCommitWorkbenchChange(
                    (prev) =>
                      updatePuzzleDesignData(prev, (cur) => ({
                        ...cur,
                        area_groups: cur.area_groups.map((g) =>
                          g.id === selectedAreaGroup.id
                            ? { ...g, reachability_notes: e.target.value }
                            : g
                        ),
                      })),
                    { label: '编辑区域群条件说明', scope: 'project', coalesceKey: `ag_n_${selectedAreaGroup.id}` }
                  )
                }
                className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white text-[11px]"
              />
            </div>
          )}
        </div>
      </aside>

      {/* Center: Draggable Interactive Room Topology Network */}
      <section className="bg-[#111622] border border-white/10 rounded-xl p-3.5 flex flex-col gap-3 min-h-[480px]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div>
            <h2 className="text-sm font-semibold text-white">房间连通与跨区拓扑网络</h2>
            <p className="text-[11px] text-slate-400">
              拖拽房间节点排布结构，点击「建立连接」点选起终点建立相邻门、单向路、传送、钥匙锁、状态通路或旋转对位关系。
            </p>
          </div>
          <div className="flex items-center gap-2">
            {connectSourceRoomId ? (
              <button
                type="button"
                onClick={() => setConnectSourceRoomId(null)}
                className="px-3 py-1.5 rounded bg-sky-500 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                取消连接（正在选择目标房间...）
              </button>
            ) : (
              <button
                type="button"
                disabled={!selectedRoom}
                onClick={() => {
                  if (selectedRoom) {
                    setConnectSourceRoomId(selectedRoom.id);
                    onNotice(`已选起点房间「${selectedRoom.name}」，请点击拓扑图中的目标房间`);
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 text-sky-200 text-xs font-medium cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>从当前房间连线</span>
              </button>
            )}
          </div>
        </div>

        <div
          ref={canvasRef}
          onMouseMove={handleCanvasMouseMove}
          onMouseUp={() => setDraggingNode(null)}
          onMouseLeave={() => setDraggingNode(null)}
          className="relative flex-1 min-h-[380px] rounded-lg border border-white/10 bg-[#070a0f] overflow-auto select-none"
        >
          <div className="relative min-w-[920px] min-h-[560px]">
            <svg className="absolute inset-0 w-full h-full pointer-events-none">
              <defs>
                <marker
                  id="room-conn-arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
                </marker>
              </defs>
              {pd.room_connections.map((conn) => {
                const idx1 = pd.rooms.findIndex((r) => r.id === conn.from_room_id);
                const idx2 = pd.rooms.findIndex((r) => r.id === conn.to_room_id);
                if (idx1 < 0 || idx2 < 0) return null;
                const r1 = pd.rooms[idx1];
                const r2 = pd.rooms[idx2];
                const p1 = getRoomNodePos(r1, idx1);
                const p2 = getRoomNodePos(r2, idx2);
                const x1 = p1.x + 88;
                const y1 = p1.y + 34;
                const x2 = p2.x + 88;
                const y2 = p2.y + 34;
                const isSel = conn.id === selectedConnectionId;
                return (
                  <g key={conn.id}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={isSel ? '#f59e0b' : '#38bdf8'}
                      strokeWidth={isSel ? 2.6 : 1.7}
                      strokeDasharray={
                        conn.connection_kind === 'gimmick_gate' || conn.connection_kind === 'rotational_align'
                          ? '5 3'
                          : undefined
                      }
                      markerEnd="url(#room-conn-arrow)"
                    />
                    <text
                      x={(x1 + x2) / 2}
                      y={(y1 + y2) / 2 - 6}
                      textAnchor="middle"
                      fill={isSel ? '#fbbf24' : '#94a3b8'}
                      fontSize={10}
                    >
                      {CONNECTION_KIND_LABELS[conn.connection_kind]}
                    </text>
                  </g>
                );
              })}
            </svg>

            {pd.rooms.map((rm, idx) => {
              const pos = getRoomNodePos(rm, idx);
              const isSel = rm.id === selectedRoomId;
              const isConnectSrc = rm.id === connectSourceRoomId;
              const fl = floorMap.get(rm.floor_id);
              return (
                <div
                  key={rm.id}
                  style={{ left: pos.x, top: pos.y }}
                  onMouseDown={(e) => {
                    if (connectSourceRoomId) {
                      e.stopPropagation();
                      handleConnectRooms(connectSourceRoomId, rm.id);
                      return;
                    }
                    setSelectedRoomId(rm.id);
                    setDraggingNode({
                      roomId: rm.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: pos.x,
                      origY: pos.y,
                    });
                  }}
                  className={`absolute w-[176px] rounded-lg border px-3 py-2 cursor-move transition-colors ${
                    isConnectSrc
                      ? 'bg-sky-500/25 border-sky-300 shadow-lg'
                      : isSel
                      ? 'bg-[#172136] border-amber-400 shadow-lg'
                      : 'bg-[#111622]/95 border-white/15 hover:border-white/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 text-xs">
                    <span className="font-semibold text-white truncate">{rm.name}</span>
                    <span className="font-mono-tabular text-[10px] text-amber-300 shrink-0">
                      {fl ? formatFloorTag(fl.floor_level) : rm.floor_id}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                    <span>{ROOM_CATEGORY_LABELS[rm.room_type]}</span>
                    <span>{rm.camera_view === 'side_view' ? '平视' : rm.camera_view === 'top_down' ? '俯视' : rm.camera_view}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Connections List & Selected Connection Editor */}
        <div className="bg-[#0a0d14] border border-white/10 rounded-lg p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between text-slate-300 font-medium">
            <span>房间连通边清单 ({pd.room_connections.length})</span>
          </div>
          {pd.room_connections.length === 0 ? (
            <p className="text-[11px] text-slate-500">暂无房间连接边，请选中房间后点击「从当前房间连线」。</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div className="space-y-1 max-h-[120px] overflow-y-auto pr-1">
                {pd.room_connections.map((c) => {
                  const rFrom = pd.rooms.find((r) => r.id === c.from_room_id);
                  const rTo = pd.rooms.find((r) => r.id === c.to_room_id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedConnectionId(c.id)}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded border text-left cursor-pointer ${
                        c.id === selectedConnectionId
                          ? 'bg-amber-500/15 border-amber-400 text-amber-100'
                          : 'bg-[#111622] border-white/8 text-slate-300'
                      }`}
                    >
                      <span className="truncate">
                        {rFrom?.name ?? c.from_room_id} <ArrowRight className="w-3 h-3 inline text-sky-400" />{' '}
                        {rTo?.name ?? c.to_room_id}
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {CONNECTION_KIND_LABELS[c.connection_kind]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedConnection && (
                <div className="bg-[#111622] border border-white/10 rounded p-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={selectedConnection.connection_kind}
                      onChange={(e) =>
                        onCommitWorkbenchChange(
                          (prev) =>
                            updatePuzzleDesignData(prev, (cur) => ({
                              ...cur,
                              room_connections: cur.room_connections.map((x) =>
                                x.id === selectedConnection.id
                                  ? { ...x, connection_kind: e.target.value as RoomConnectionKind }
                                  : x
                              ),
                            })),
                          { label: '修改房间连接类型', scope: 'project' }
                        )
                      }
                      className="flex-1 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                    >
                      {(Object.keys(CONNECTION_KIND_LABELS) as RoomConnectionKind[]).map((ck) => (
                        <option key={ck} value={ck}>
                          {CONNECTION_KIND_LABELS[ck]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        onCommitWorkbenchChange(
                          (prev) =>
                            updatePuzzleDesignData(prev, (cur) => ({
                              ...cur,
                              room_connections: cur.room_connections.filter(
                                (x) => x.id !== selectedConnection.id
                              ),
                            })),
                          { label: '删除房间连接', scope: 'project' }
                        );
                        setSelectedConnectionId(null);
                      }}
                      className="p-1 rounded bg-rose-500/15 text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedConnection.bidirectional}
                        onChange={(e) =>
                          onCommitWorkbenchChange(
                            (prev) =>
                              updatePuzzleDesignData(prev, (cur) => ({
                                ...cur,
                                room_connections: cur.room_connections.map((x) =>
                                  x.id === selectedConnection.id
                                    ? { ...x, bidirectional: e.target.checked }
                                    : x
                                ),
                              })),
                            { label: '切换双向通行', scope: 'project' }
                          )
                        }
                        className="accent-amber-500"
                      />
                      <span>双向可通</span>
                    </label>
                    <input
                      type="text"
                      placeholder="开启条件 / 状态依赖 / 旋转角度说明..."
                      value={selectedConnection.reachability_condition}
                      onChange={(e) =>
                        onCommitWorkbenchChange(
                          (prev) =>
                            updatePuzzleDesignData(prev, (cur) => ({
                              ...cur,
                              room_connections: cur.room_connections.map((x) =>
                                x.id === selectedConnection.id
                                  ? { ...x, reachability_condition: e.target.value }
                                  : x
                              ),
                            })),
                          { label: '编辑连接条件', scope: 'project', coalesceKey: `rc_${selectedConnection.id}` }
                        )
                      }
                      className="flex-1 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white text-[11px]"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Right: Full Room Property & Contained Entities & Rules Inspector */}
      <aside className="bg-[#111622] border border-white/10 rounded-xl p-4 overflow-y-auto space-y-3 text-xs">
        {!selectedRoom ? (
          <div className="text-slate-400 space-y-2">
            <Compass className="w-6 h-6 text-slate-500" />
            <p>请在左侧或中间拓扑图选择房间，或点击「新建房间」开始定义特殊空间、视角与规则。</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <h3 className="text-sm font-semibold text-white">{selectedRoom.name}</h3>
                <span className="font-mono-tabular text-[11px] text-sky-300">{selectedRoom.id}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  title="跳至地图查看并涂抹房间边界"
                  onClick={() =>
                    onJumpToMapFocus({
                      floorId: selectedRoom.floor_id,
                      roomId: selectedRoom.id,
                      rightTab: 'room',
                    })
                  }
                  className="flex items-center gap-1 px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>地图定位</span>
                </button>
                <button
                  type="button"
                  title="复制房间"
                  onClick={() => handleDuplicateRoom(selectedRoom)}
                  className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="删除房间"
                  onClick={() => handleDeleteRoom(selectedRoom.id)}
                  className="p-1.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-slate-400 space-y-1">
                <span>房间名称</span>
                <input
                  type="text"
                  value={selectedRoom.name}
                  onChange={(e) => updateRoom(selectedRoom.id, { name: e.target.value })}
                  className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                />
              </label>
              <label className="text-slate-400 space-y-1">
                <span>所在楼层</span>
                <select
                  value={selectedRoom.floor_id}
                  onChange={(e) => updateRoom(selectedRoom.id, { floor_id: e.target.value })}
                  className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                >
                  {project.map.floors.map((fl) => (
                    <option key={fl.floor_id} value={fl.floor_id}>
                      {formatFloorTag(fl.floor_level)} · {fl.floor_name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-slate-400 space-y-1">
                <span>房间类型 (room_type)</span>
                <select
                  value={selectedRoom.room_type}
                  onChange={(e) => updateRoom(selectedRoom.id, { room_type: e.target.value as RoomCategory })}
                  className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                >
                  {(Object.keys(ROOM_CATEGORY_LABELS) as RoomCategory[]).map((rk) => (
                    <option key={rk} value={rk}>
                      {ROOM_CATEGORY_LABELS[rk]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-slate-400 space-y-1">
                <span>视角设置 (camera_view)</span>
                <select
                  value={selectedRoom.camera_view}
                  onChange={(e) =>
                    updateRoom(selectedRoom.id, { camera_view: e.target.value as RoomCameraView })
                  }
                  className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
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
                  className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                >
                  {(Object.keys(DESIGN_STATUS_LABELS) as DesignDocStatus[]).map((ds) => (
                    <option key={ds} value={ds}>
                      {DESIGN_STATUS_LABELS[ds].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-slate-400 space-y-1">
                <span>所属连续区域群</span>
                <select
                  value={selectedRoom.area_group_id ?? ''}
                  onChange={(e) =>
                    updateRoom(selectedRoom.id, { area_group_id: e.target.value || undefined })
                  }
                  className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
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

            {containedInSelected && (
              <div className="bg-[#0a0d14] border border-white/10 rounded-lg p-2.5 space-y-1">
                <div className="text-slate-300 font-medium">包含对象实时读取</div>
                <p className="text-[11px] text-slate-400">
                  怪物 ({containedInSelected.monsters.length}) · 机关 ({containedInSelected.gimmicks.length}) ·
                  门/箱/梯/道具 ({containedInSelected.doorsAndChests.length})
                </p>
              </div>
            )}

            {/* Entrances / Exits / Doors */}
            <div className="bg-[#0a0d14] border border-white/10 rounded-lg p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-medium">
                  出入口与门控 ({selectedRoom.entrances_exits.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const ee: RoomEntranceExitSpec = {
                      id: `ee_${Date.now().toString(36)}`,
                      label: `出入口 ${selectedRoom.entrances_exits.length + 1}`,
                      kind: 'exit',
                      passage_rule: 'open',
                    };
                    updateRoom(selectedRoom.id, {
                      entrances_exits: [...selectedRoom.entrances_exits, ee],
                    });
                  }}
                  className="text-sky-300 hover:underline cursor-pointer"
                >
                  + 新增出入口
                </button>
              </div>
              {selectedRoom.entrances_exits.map((ee) => (
                <div key={ee.id} className="bg-[#111622] border border-white/8 rounded p-2 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={ee.label}
                      onChange={(e) =>
                        updateRoom(selectedRoom.id, {
                          entrances_exits: selectedRoom.entrances_exits.map((x) =>
                            x.id === ee.id ? { ...x, label: e.target.value } : x
                          ),
                        })
                      }
                      className="flex-1 px-2 py-0.5 rounded bg-[#0a0d14] border border-white/12 text-white"
                    />
                    <select
                      value={ee.passage_rule}
                      onChange={(e) =>
                        updateRoom(selectedRoom.id, {
                          entrances_exits: selectedRoom.entrances_exits.map((x) =>
                            x.id === ee.id
                              ? {
                                  ...x,
                                  passage_rule: e.target.value as RoomEntranceExitSpec['passage_rule'],
                                }
                              : x
                          ),
                        })
                      }
                      className="px-1.5 py-0.5 rounded bg-[#0a0d14] border border-white/12 text-sky-200"
                    >
                      <option value="open">自由通行</option>
                      <option value="one_way_in">单向进</option>
                      <option value="one_way_out">单向出</option>
                      <option value="key_locked">钥匙开启</option>
                      <option value="gimmick_locked">机关开启</option>
                      <option value="quest_locked">任务条件开启</option>
                    </select>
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
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={ee.required_key_item_id ?? ''}
                      onChange={(e) =>
                        updateRoom(selectedRoom.id, {
                          entrances_exits: selectedRoom.entrances_exits.map((x) =>
                            x.id === ee.id
                              ? { ...x, required_key_item_id: e.target.value || undefined }
                              : x
                          ),
                        })
                      }
                      className="px-1.5 py-0.5 rounded bg-[#0a0d14] border border-white/10 text-slate-300 text-[11px]"
                    >
                      <option value="">无需钥匙</option>
                      {keyItems.map((it) => (
                        <option key={it.id} value={it.id}>
                          钥匙: {it.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={ee.unlock_gimmick_ids?.[0] ?? ''}
                      onChange={(e) =>
                        updateRoom(selectedRoom.id, {
                          entrances_exits: selectedRoom.entrances_exits.map((x) =>
                            x.id === ee.id
                              ? { ...x, unlock_gimmick_ids: e.target.value ? [e.target.value] : [] }
                              : x
                          ),
                        })
                      }
                      className="px-1.5 py-0.5 rounded bg-[#0a0d14] border border-white/10 text-slate-300 text-[11px]"
                    >
                      <option value="">无解锁机关</option>
                      {allGimmicks.map((item) => (
                        <option key={item.gimmick.id} value={item.gimmick.id}>
                          机关: {item.gimmick.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>

            <label className="block text-slate-400 space-y-1">
              <span>首次进入提示文本 (first_enter_hint)</span>
              <textarea
                rows={2}
                value={selectedRoom.first_enter_hint}
                onChange={(e) => updateRoom(selectedRoom.id, { first_enter_hint: e.target.value })}
                className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
              />
            </label>

            <label className="block text-slate-400 space-y-1">
              <span>完成条件 (completion_condition)</span>
              <input
                type="text"
                value={selectedRoom.completion_condition}
                onChange={(e) => updateRoom(selectedRoom.id, { completion_condition: e.target.value })}
                className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-slate-400 space-y-1">
                <span>重置规则 (reset_rule)</span>
                <input
                  type="text"
                  value={selectedRoom.reset_rule}
                  onChange={(e) => updateRoom(selectedRoom.id, { reset_rule: e.target.value })}
                  className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                />
              </label>
              <label className="text-slate-400 space-y-1">
                <span>奖励规则 (reward_rule)</span>
                <input
                  type="text"
                  value={selectedRoom.reward_rule}
                  onChange={(e) => updateRoom(selectedRoom.id, { reward_rule: e.target.value })}
                  className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                />
              </label>
            </div>

            {allQuests.length > 0 && (
              <div className="space-y-1">
                <span className="text-slate-400">关联剧情/任务 ({selectedRoom.quest_ids.length})</span>
                <div className="flex flex-wrap gap-1">
                  {allQuests.map((q) => {
                    const active = selectedRoom.quest_ids.includes(q.id);
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? selectedRoom.quest_ids.filter((id) => id !== q.id)
                            : [...selectedRoom.quest_ids, q.id];
                          updateRoom(selectedRoom.id, { quest_ids: next });
                        }}
                        className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                          active
                            ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                            : 'bg-[#0a0d14] border-white/10 text-slate-400'
                        }`}
                      >
                        {q.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <label className="block text-slate-400 space-y-1">
              <span>备注说明 (notes)</span>
              <textarea
                rows={3}
                value={selectedRoom.notes}
                onChange={(e) => updateRoom(selectedRoom.id, { notes: e.target.value })}
                className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
              />
            </label>
          </>
        )}
      </aside>
    </div>
  );
};
