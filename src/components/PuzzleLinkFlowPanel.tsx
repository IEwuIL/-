import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  GitBranch,
  Link2,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import { cellKey } from '../schema/magicTowerSchema';
import { formatFloorTag } from '../schema/defaultProject';
import {
  allocatePuzzleId,
  getAllProjectGimmicks,
  getGimmickKindMeta,
  getPuzzleDesignData,
  GIMMICK_LINK_RELATION_LABELS,
  updatePuzzleDesignData,
} from '../workbench/puzzleDesignOps';
import { HistoryChangeMeta } from '../workbench';
import {
  CthulhuAbyssProject,
  GimmickLinkEdge,
  GimmickLinkEndpointKind,
  GimmickLinkRelationType,
} from '../workbench/types';
import { ExternalMapFocusRequest } from './GridEditorView';
import { ConfirmActionModal } from './ConfirmActionModal';

interface FlowNodeRef {
  key: string;
  kind: GimmickLinkEndpointKind;
  floorId: string;
  id: string;
  label: string;
  subLabel: string;
  badgeColor: string;
  row?: number;
  col?: number;
}

const ENDPOINT_KIND_LABELS: Record<GimmickLinkEndpointKind, string> = {
  gimmick: '机关',
  monster_cell: '怪物格',
  room: '特殊房间',
  map_state: '动态地图状态',
  hazard: '危险波次',
  env_state: '环境变量/事件',
};

interface PuzzleLinkFlowPanelProps {
  project: CthulhuAbyssProject;
  initialTargetId?: string;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onJumpToMapFocus: (focus: Omit<ExternalMapFocusRequest, 'nonce'>) => void;
  onNotice: (msg: string) => void;
}

export const PuzzleLinkFlowPanel: React.FC<PuzzleLinkFlowPanelProps> = ({
  project,
  initialTargetId,
  onCommitWorkbenchChange,
  onJumpToMapFocus,
  onNotice,
}) => {
  const pd = getPuzzleDesignData(project);
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [crossOnly, setCrossOnly] = useState(false);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(
    () => pd.gimmick_links[0]?.id ?? null
  );
  const [linkingFromKey, setLinkingFromKey] = useState<string | null>(null);
  const [selectedNodeKey, setSelectedNodeKey] = useState<string | null>(() => {
    if (!initialTargetId) return null;
    for (const fl of project.map.floors) {
      if ((fl.gimmicks ?? []).some((g) => g.id === initialTargetId)) {
        return `gimmick::${fl.floor_id}::${initialTargetId}`;
      }
    }
    return null;
  });
  const [customEnvName, setCustomEnvName] = useState('');
  const [confirmDeleteLink, setConfirmDeleteLink] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [draggingNode, setDraggingNode] = useState<{
    key: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const floorMap = useMemo(
    () => new Map(project.map.floors.map((fl) => [fl.floor_id, fl])),
    [project.map.floors]
  );

  // Build catalog of all addressable endpoints across the entire project
  const catalogNodes = useMemo<FlowNodeRef[]>(() => {
    const out: FlowNodeRef[] = [];

    for (const item of getAllProjectGimmicks(project)) {
      const meta = getGimmickKindMeta(item.gimmick.kind);
      out.push({
        key: `gimmick::${item.floor_id}::${item.gimmick.id}`,
        kind: 'gimmick',
        floorId: item.floor_id,
        id: item.gimmick.id,
        label: item.gimmick.name,
        subLabel: `${formatFloorTag(item.floor_level)} · ${meta.label} [${item.gimmick.row},${item.gimmick.col}]`,
        badgeColor: item.gimmick.tint_color || meta.default_color,
        row: item.gimmick.row,
        col: item.gimmick.col,
      });
    }

    const brushMap = new Map(project.map.brushes.map((b) => [b.id, b]));
    for (const fl of project.map.floors) {
      for (let r = 0; r < fl.grid.rows; r++) {
        for (let c = 0; c < fl.grid.cols; c++) {
          const b = brushMap.get(fl.cells[r]?.[c] ?? '');
          if (b?.object_type !== 'monster') continue;
          const ck = cellKey(r, c);
          const ov = fl.cell_overrides[ck];
          out.push({
            key: `monster_cell::${fl.floor_id}::${ck}`,
            kind: 'monster_cell',
            floorId: fl.floor_id,
            id: ck,
            label: ov?.custom_name || b.name,
            subLabel: `${formatFloorTag(fl.floor_level)} · 怪物 [${r},${c}]`,
            badgeColor: '#fb7185',
            row: r,
            col: c,
          });
        }
      }
    }

    for (const rm of pd.rooms) {
      const fl = floorMap.get(rm.floor_id);
      out.push({
        key: `room::${rm.floor_id}::${rm.id}`,
        kind: 'room',
        floorId: rm.floor_id,
        id: rm.id,
        label: rm.name,
        subLabel: `${fl ? formatFloorTag(fl.floor_level) : rm.floor_id} · 房间`,
        badgeColor: '#38bdf8',
      });
    }

    for (const st of pd.map_states) {
      const fl = floorMap.get(st.floor_id);
      out.push({
        key: `map_state::${st.floor_id}::${st.id}`,
        kind: 'map_state',
        floorId: st.floor_id,
        id: st.id,
        label: st.name,
        subLabel: `${fl ? formatFloorTag(fl.floor_level) : st.floor_id} · 地图状态`,
        badgeColor: '#a78bfa',
      });
    }

    for (const hz of pd.hazards) {
      const fl = floorMap.get(hz.floor_id);
      out.push({
        key: `hazard::${hz.floor_id}::${hz.id}`,
        kind: 'hazard',
        floorId: hz.floor_id,
        id: hz.id,
        label: hz.name,
        subLabel: `${fl ? formatFloorTag(fl.floor_level) : hz.floor_id} · 危险波次`,
        badgeColor: '#fb923c',
      });
    }

    // Preserve any custom env_state nodes referenced by links or placed manually
    const seenKeys = new Set(out.map((n) => n.key));
    for (const posKey of Object.keys(pd.flow_node_positions ?? {})) {
      if (seenKeys.has(posKey)) continue;
      const [kind, floorId, id] = posKey.split('::');
      if (kind && floorId && id) {
        out.push({
          key: posKey,
          kind: kind as GimmickLinkEndpointKind,
          floorId,
          id,
          label: id,
          subLabel: `${ENDPOINT_KIND_LABELS[kind as GimmickLinkEndpointKind] ?? kind}`,
          badgeColor: '#34d399',
        });
      }
    }

    return out;
  }, [project, pd.rooms, pd.map_states, pd.hazards, pd.flow_node_positions, floorMap]);

  const nodeByKey = useMemo(() => {
    const m = new Map<string, FlowNodeRef>();
    catalogNodes.forEach((n) => m.set(n.key, n));
    return m;
  }, [catalogNodes]);

  // Nodes currently placed on the visual graph (explicitly placed or referenced by an edge)
  const flowNodePositions = pd.flow_node_positions ?? {};
  const canvasNodes = useMemo(() => {
    const activeKeys = new Set<string>(Object.keys(flowNodePositions));
    for (const lnk of pd.gimmick_links) {
      activeKeys.add(`${lnk.source_kind}::${lnk.source_floor_id}::${lnk.source_id}`);
      activeKeys.add(`${lnk.target_kind}::${lnk.target_floor_id}::${lnk.target_id}`);
    }
    const list: FlowNodeRef[] = [];
    for (const k of activeKeys) {
      const found = nodeByKey.get(k);
      if (found) {
        if (floorFilter !== 'all' && found.floorId !== floorFilter && found.floorId !== 'global') {
          continue;
        }
        list.push(found);
      } else {
        const [kind, floorId, id] = k.split('::');
        if (kind && id) {
          list.push({
            key: k,
            kind: kind as GimmickLinkEndpointKind,
            floorId: floorId || 'global',
            id,
            label: id,
            subLabel: ENDPOINT_KIND_LABELS[kind as GimmickLinkEndpointKind] ?? kind,
            badgeColor: '#94a3b8',
          });
        }
      }
    }
    return list;
  }, [flowNodePositions, pd.gimmick_links, nodeByKey, floorFilter]);

  const visibleLinks = useMemo(() => {
    return pd.gimmick_links.filter((lnk) => {
      if (crossOnly && lnk.source_floor_id === lnk.target_floor_id) {
        return false;
      }
      if (floorFilter !== 'all') {
        return lnk.source_floor_id === floorFilter || lnk.target_floor_id === floorFilter;
      }
      return true;
    });
  }, [pd.gimmick_links, crossOnly, floorFilter]);

  const selectedLink = pd.gimmick_links.find((l) => l.id === selectedLinkId) ?? null;

  const getNodePos = (key: string, idx: number) =>
    flowNodePositions[key] ?? { x: 40 + (idx % 4) * 215, y: 40 + Math.floor(idx / 4) * 110 };

  const placeNodeOnCanvas = (nodeKey: string) => {
    if (flowNodePositions[nodeKey]) {
      setSelectedNodeKey(nodeKey);
      return;
    }
    const count = Object.keys(flowNodePositions).length;
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          flow_node_positions: {
            ...cur.flow_node_positions,
            [nodeKey]: { x: 48 + (count % 4) * 215, y: 48 + Math.floor(count / 4) * 110 },
          },
        })),
      { label: '添加联动流节点', scope: 'project' }
    );
    setSelectedNodeKey(nodeKey);
  };

  const addEnvStateNode = () => {
    const trimmed = customEnvName.trim();
    if (!trimmed) {
      onNotice('请先输入环境状态或全局事件名称');
      return;
    }
    const k = `env_state::global::${trimmed}`;
    setCustomEnvName('');
    placeNodeOnCanvas(k);
    onNotice(`已添加环境变量节点「${trimmed}」`);
  };

  const handleFinishLink = (targetNode: FlowNodeRef) => {
    if (!linkingFromKey) return;
    const src = nodeByKey.get(linkingFromKey) ?? (() => {
      const [sk, sf, sid] = linkingFromKey.split('::');
      return {
        key: linkingFromKey,
        kind: sk as GimmickLinkEndpointKind,
        floorId: sf,
        id: sid,
        label: sid,
        subLabel: '',
        badgeColor: '#38bdf8',
      };
    })();
    if (src.key === targetNode.key) {
      onNotice('不能连接节点自身');
      return;
    }
    const nextId = allocatePuzzleId(
      pd.gimmick_links.map((l) => l.id),
      'LNK'
    );
    const created: GimmickLinkEdge = {
      id: nextId,
      label: `${src.label} -> ${targetNode.label}`,
      source_kind: src.kind,
      source_floor_id: src.floorId,
      source_id: src.id,
      target_kind: targetNode.kind,
      target_floor_id: targetNode.floorId,
      target_id: targetNode.id,
      relation_type: src.kind === 'env_state' ? 'env_alters_aggro' : 'triggers',
      condition_text: '',
      notes: '',
    };
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          gimmick_links: [...cur.gimmick_links, created],
        })),
      { label: `连接联动 ${created.label}`, scope: 'project' }
    );
    setSelectedLinkId(created.id);
    setLinkingFromKey(null);
    onNotice(`已建立联动关系：${created.label}`);
  };

  const updateSelectedLink = (patch: Partial<GimmickLinkEdge>) => {
    if (!selectedLink) return;
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          gimmick_links: cur.gimmick_links.map((l) =>
            l.id === selectedLink.id ? { ...l, ...patch } : l
          ),
        })),
      { label: '编辑联动边属性', scope: 'project', coalesceKey: `lnk_${selectedLink.id}` }
    );
  };

  return (
    <div className="grid grid-cols-1 @[1240px]:grid-cols-[290px_1fr_360px] gap-4 h-full min-h-0">
      {/* Left: Available Entities Palette & Edge List */}
      <aside className="bg-wb-panel border border-wb-border rounded-xl p-3.5 flex flex-col gap-3 min-h-0 overflow-y-auto text-xs">
        <div className="space-y-2 border-b border-wb-border pb-3">
          <h2 className="text-sm font-semibold text-wb-ink-strong">节点库 · 点击加入画布</h2>
          <select
            value={floorFilter}
            onChange={(e) => setFloorFilter(e.target.value)}
            className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-2"
          >
            <option value="all">全部楼层对象 ({catalogNodes.length})</option>
            {project.map.floors.map((fl) => (
              <option key={fl.floor_id} value={fl.floor_id}>
                {formatFloorTag(fl.floor_level)} · {fl.floor_name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={customEnvName}
              placeholder="新增环境/事件节点（如：水路漫灌）"
              onChange={(e) => setCustomEnvName(e.target.value)}
              className="flex-1 px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
            />
            <button
              type="button"
              onClick={addEnvStateNode}
              className="px-2 py-1 rounded bg-wb-ok-soft hover:bg-wb-ok-soft text-wb-ok-text cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="max-h-[210px] overflow-y-auto space-y-1 pr-1">
            {catalogNodes
              .filter((n) => floorFilter === 'all' || n.floorId === floorFilter || n.floorId === 'global')
              .map((node) => (
                <button
                  key={node.key}
                  type="button"
                  onClick={() => placeNodeOnCanvas(node.key)}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded border border-wb-border-subtle bg-wb-well hover:border-wb-border-strong text-left cursor-pointer"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: node.badgeColor }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-wb-ink truncate font-medium">{node.label}</div>
                    <div className="text-[10px] text-wb-muted truncate">{node.subLabel}</div>
                  </div>
                </button>
              ))}
          </div>
        </div>

        <div className="space-y-2 flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-wb-ink-2">全部联动连线 ({visibleLinks.length})</span>
            <label className="flex items-center gap-1 text-[11px] text-wb-muted cursor-pointer">
              <input
                type="checkbox"
                checked={crossOnly}
                onChange={(e) => setCrossOnly(e.target.checked)}
                className="accent-amber-500"
              />
              <span>仅看跨层</span>
            </label>
          </div>
          <div className="space-y-1 overflow-y-auto pr-1 flex-1">
            {visibleLinks.map((lnk) => (
              <button
                key={lnk.id}
                type="button"
                onClick={() => setSelectedLinkId(lnk.id)}
                className={`w-full text-left px-2.5 py-1.5 rounded border cursor-pointer ${
                  lnk.id === selectedLinkId
                    ? 'bg-wb-accent-soft border-wb-accent-border text-wb-ink-strong'
                    : 'bg-wb-well border-wb-border-subtle text-wb-ink-3'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-medium">
                  <span className="truncate">{lnk.label || lnk.id}</span>
                  {lnk.and_group_id && (
                    <span className="px-1 rounded bg-wb-accent-soft text-wb-accent-text text-[9px] shrink-0">
                      AND:{lnk.and_group_id}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-wb-muted">
                  {GIMMICK_LINK_RELATION_LABELS[lnk.relation_type]}
                  {lnk.source_floor_id !== lnk.target_floor_id ? ' · 跨楼层' : ''}
                </div>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Center: Interactive Node & Wire Flow Canvas */}
      <section className="bg-wb-panel border border-wb-border rounded-xl p-3.5 flex flex-col gap-3 min-h-[480px]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-wb-border pb-2.5">
          <div>
            <h2 className="text-sm font-semibold text-wb-ink-strong">机关联动逻辑流画布（支持多对一与门、跨层连接、顺序触发）</h2>
            <p className="text-[11px] text-wb-muted">
              拖动节点排布，点击节点右侧「拉线」连到目标节点即可建立触发、AND 门、协同攻击、环境改变索敌等关系。
            </p>
          </div>
          {linkingFromKey && (
            <button
              type="button"
              onClick={() => setLinkingFromKey(null)}
              className="px-3 py-1.5 rounded bg-wb-info-solid text-white text-xs font-semibold cursor-pointer"
            >
              取消连线（请点击目标节点）
            </button>
          )}
        </div>

        <div
          onMouseMove={(e) => {
            if (!draggingNode) return;
            const nx = Math.max(12, draggingNode.origX + (e.clientX - draggingNode.startX));
            const ny = Math.max(12, draggingNode.origY + (e.clientY - draggingNode.startY));
            onCommitWorkbenchChange(
              (prev) =>
                updatePuzzleDesignData(prev, (cur) => ({
                  ...cur,
                  flow_node_positions: {
                    ...cur.flow_node_positions,
                    [draggingNode.key]: { x: nx, y: ny },
                  },
                })),
              { label: '移动联动流节点位置', scope: 'project', coalesceKey: `fpos_${draggingNode.key}` }
            );
          }}
          onMouseUp={() => setDraggingNode(null)}
          onMouseLeave={() => setDraggingNode(null)}
          className="relative flex-1 min-h-[420px] rounded-lg border border-wb-border bg-wb-well overflow-auto select-none"
        >
          <div className="relative min-w-[1000px] min-h-[600px]">
            <svg className="absolute inset-0 w-full h-full pointer-events-none">
              <defs>
                <marker
                  id="flow-arrow-sky"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
                </marker>
                <marker
                  id="flow-arrow-amber"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
                </marker>
              </defs>

              {visibleLinks.map((lnk) => {
                const sKey = `${lnk.source_kind}::${lnk.source_floor_id}::${lnk.source_id}`;
                const tKey = `${lnk.target_kind}::${lnk.target_floor_id}::${lnk.target_id}`;
                const sIdx = canvasNodes.findIndex((n) => n.key === sKey);
                const tIdx = canvasNodes.findIndex((n) => n.key === tKey);
                if (sIdx < 0 || tIdx < 0) return null;
                const p1 = getNodePos(sKey, sIdx);
                const p2 = getNodePos(tKey, tIdx);
                const x1 = p1.x + 178;
                const y1 = p1.y + 32;
                const x2 = p2.x;
                const y2 = p2.y + 32;
                const cx1 = x1 + Math.max(40, Math.abs(x2 - x1) * 0.45);
                const cx2 = x2 - Math.max(40, Math.abs(x2 - x1) * 0.45);
                const isSel = lnk.id === selectedLinkId;
                const isAnd = lnk.relation_type === 'multi_and_gate' || lnk.relation_type === 'converge_attack';
                return (
                  <g key={lnk.id}>
                    <path
                      d={`M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke={isSel ? '#fbbf24' : isAnd ? '#f59e0b' : '#38bdf8'}
                      strokeWidth={isSel ? 2.8 : 1.8}
                      markerEnd={isSel || isAnd ? 'url(#flow-arrow-amber)' : 'url(#flow-arrow-sky)'}
                    />
                    <text
                      x={(x1 + x2) / 2}
                      y={(y1 + y2) / 2 - 7}
                      textAnchor="middle"
                      fill={isSel ? '#fde68a' : '#94a3b8'}
                      fontSize={10}
                    >
                      {typeof lnk.sequence_order === 'number' ? `#${lnk.sequence_order} ` : ''}
                      {lnk.and_group_id ? `[AND:${lnk.and_group_id}] ` : ''}
                      {GIMMICK_LINK_RELATION_LABELS[lnk.relation_type].split(' ')[0]}
                    </text>
                  </g>
                );
              })}
            </svg>

            {canvasNodes.length === 0 ? (
              <div className="flex items-center justify-center h-full min-h-[380px] text-xs text-wb-dim">
                画布为空。请从左侧点击对象加入画布，或在「地图编辑」中使用「联动拉线」连接任意机关/怪物/房间。
              </div>
            ) : (
              canvasNodes.map((node, idx) => {
                const pos = getNodePos(node.key, idx);
                const isSel = node.key === selectedNodeKey;
                const isLinkSrc = node.key === linkingFromKey;
                return (
                  <div
                    key={node.key}
                    style={{ left: pos.x, top: pos.y }}
                    onMouseDown={(e) => {
                      if (linkingFromKey) {
                        e.stopPropagation();
                        handleFinishLink(node);
                        return;
                      }
                      setSelectedNodeKey(node.key);
                      setDraggingNode({
                        key: node.key,
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: pos.x,
                        origY: pos.y,
                      });
                    }}
                    className={`absolute w-[180px] rounded-lg border p-2.5 cursor-move ${
                      isLinkSrc
                        ? 'bg-wb-info-soft border-wb-info-border'
                        : isSel
                        ? 'bg-wb-hover-strong border-wb-accent-border'
                        : 'bg-wb-panel/95 border-wb-border-strong hover:border-wb-border-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: node.badgeColor }}
                      />
                      <span className="font-semibold text-wb-ink-strong truncate flex-1">{node.label}</span>
                    </div>
                    <div className="mt-1 text-[10px] text-wb-muted truncate">{node.subLabel}</div>
                    <div className="mt-1.5 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={() => setLinkingFromKey(node.key)}
                        className="px-2 py-0.5 rounded bg-wb-info-soft hover:bg-wb-info-soft text-wb-info-text text-[10px] cursor-pointer"
                      >
                        <Link2 className="w-2.5 h-2.5 inline mr-0.5" />
                        拉线输出
                      </button>
                      {typeof node.row === 'number' && typeof node.col === 'number' && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={() =>
                            onJumpToMapFocus({
                              floorId: node.floorId,
                              row: node.row,
                              col: node.col,
                              gimmickId: node.kind === 'gimmick' ? node.id : undefined,
                              rightTab: node.kind === 'gimmick' ? 'gimmick' : 'cell',
                            })
                          }
                          className="px-1.5 py-0.5 rounded bg-wb-hover hover:bg-wb-hover-strong text-wb-ink-3 text-[10px] cursor-pointer"
                        >
                          <MapPin className="w-2.5 h-2.5 inline" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Right: Selected Link Edge Inspector */}
      <aside className="bg-wb-panel border border-wb-border rounded-xl p-4 overflow-y-auto space-y-3 text-xs">
        {!selectedLink ? (
          <div className="text-wb-muted space-y-2">
            <GitBranch className="w-6 h-6 text-wb-dim" />
            <p>请在左侧清单选择一条联动关系，或在画布点击节点「拉线输出」创建新联动，再配置 AND/OR 门、触发顺序与条件说明。</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-wb-border pb-2.5">
              <div>
                <h3 className="text-sm font-semibold text-wb-ink-strong">联动关系配置</h3>
                <span className="font-mono-tabular text-[11px] text-wb-accent-text">{selectedLink.id}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setConfirmDeleteLink({
                    id: selectedLink.id,
                    label: selectedLink.label || selectedLink.id,
                  })
                }
                className="p-1.5 rounded bg-wb-danger-soft hover:bg-wb-danger-soft text-wb-danger-text cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="bg-wb-well border border-wb-border rounded-lg p-2.5 space-y-1">
              <div className="text-wb-muted text-[10px]">起点 → 终点</div>
              <div className="text-wb-ink font-medium flex items-center gap-1.5 flex-wrap">
                <span>
                  [{selectedLink.source_floor_id}] {selectedLink.source_id}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-wb-info-text" />
                <span>
                  [{selectedLink.target_floor_id}] {selectedLink.target_id}
                </span>
              </div>
            </div>

            <label className="block text-wb-muted space-y-1">
              <span>联动标题</span>
              <input
                type="text"
                value={selectedLink.label}
                onChange={(e) => updateSelectedLink({ label: e.target.value })}
                className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
              />
            </label>

            <label className="block text-wb-muted space-y-1">
              <span>联动逻辑模式 (relation_type)</span>
              <select
                value={selectedLink.relation_type}
                onChange={(e) =>
                  updateSelectedLink({ relation_type: e.target.value as GimmickLinkRelationType })
                }
                className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
              >
                {(Object.keys(GIMMICK_LINK_RELATION_LABELS) as GimmickLinkRelationType[]).map((rt) => (
                  <option key={rt} value={rt}>
                    {GIMMICK_LINK_RELATION_LABELS[rt]}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-wb-muted space-y-1">
                <span>与门分组 ID (and_group_id)</span>
                <input
                  type="text"
                  placeholder="同组全触发才生效"
                  value={selectedLink.and_group_id ?? ''}
                  onChange={(e) =>
                    updateSelectedLink({ and_group_id: e.target.value || undefined })
                  }
                  className="w-full px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                />
              </label>
              <label className="text-wb-muted space-y-1">
                <span>先后顺序号 (sequence_order)</span>
                <input
                  type="number"
                  min={1}
                  placeholder="1, 2, 3..."
                  value={selectedLink.sequence_order ?? ''}
                  onChange={(e) =>
                    updateSelectedLink({
                      sequence_order: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="w-full px-2 py-1 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                />
              </label>
            </div>

            <label className="block text-wb-muted space-y-1">
              <span>触发条件说明 (condition_text)</span>
              <textarea
                rows={3}
                placeholder="例如：需同时踩下开关A与开关B；或水流漫灌后扩大史莱姆索敌范围..."
                value={selectedLink.condition_text}
                onChange={(e) => updateSelectedLink({ condition_text: e.target.value })}
                className="w-full px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
              />
            </label>

            <label className="block text-wb-muted space-y-1">
              <span>设计师备注 (notes)</span>
              <textarea
                rows={3}
                value={selectedLink.notes}
                onChange={(e) => updateSelectedLink({ notes: e.target.value })}
                className="w-full px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
              />
            </label>
          </>
        )}
      </aside>

      <ConfirmActionModal
        open={Boolean(confirmDeleteLink)}
        title={`删除联动关系「${confirmDeleteLink?.label ?? ''}」`}
        description="即将从机关联动流中删除该条连线关系，是否确认继续？"
        consequences={[
          '起点与终点之间的触发/解除/协同连线及条件备注将被移除。',
          '支持通过 Ctrl+Z 撤销恢复。',
        ]}
        confirmLabel="确认删除联动"
        tone="danger"
        onCancel={() => setConfirmDeleteLink(null)}
        onConfirm={() => {
          if (!confirmDeleteLink) return;
          const targetId = confirmDeleteLink.id;
          onCommitWorkbenchChange(
            (prev) =>
              updatePuzzleDesignData(prev, (cur) => ({
                ...cur,
                gimmick_links: cur.gimmick_links.filter((l) => l.id !== targetId),
              })),
            { label: `删除联动 ${targetId}`, scope: 'project' }
          );
          if (selectedLinkId === targetId) setSelectedLinkId(null);
          setConfirmDeleteLink(null);
          onNotice('已删除联动关系');
        }}
      />
    </div>
  );
};
