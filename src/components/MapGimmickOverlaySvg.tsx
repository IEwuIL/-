import React, { useMemo } from 'react';
import {
  cellKey,
  FloorGimmick,
  GridDirection,
  TowerFloor,
} from '../schema/magicTowerSchema';
import {
  computeGimmickRayCells,
  computeMonsterAggroCells,
  EffectiveFloorView,
} from '../workbench/puzzleDesignOps';
import {
  CthulhuAbyssProject,
  FloorMapStatePreset,
  GimmickLinkEdge,
  HazardZoneWaveSpec,
  MazeRoomRegion,
} from '../workbench/types';

interface MapGimmickOverlaySvgProps {
  floor: TowerFloor;
  project: CthulhuAbyssProject;
  cellSizePx: number;
  gapPx: number;
  effectiveView: EffectiveFloorView;
  activeState: FloorMapStatePreset | undefined;
  roomsOnFloor: MazeRoomRegion[];
  linksOnProject: GimmickLinkEdge[];
  hazardsOnFloor: HazardZoneWaveSpec[];
  activeHazardWaveKey?: { hazardId: string; waveId: string } | null;
  selectedGimmickId: string | null;
  selectedRoomId: string | null;
  showRooms: boolean;
  showTactical: boolean;
  showLinksAndRanges: boolean;
  showHazards: boolean;
}

function getFacingVector(dir: GridDirection | undefined): { dx: number; dy: number } {
  switch (dir) {
    case 'north':
      return { dx: 0, dy: -1 };
    case 'east':
      return { dx: 1, dy: 0 };
    case 'south':
      return { dx: 0, dy: 1 };
    case 'west':
      return { dx: -1, dy: 0 };
    default:
      return { dx: 0, dy: 0 };
  }
}

export const MapGimmickOverlaySvg: React.FC<MapGimmickOverlaySvgProps> = ({
  floor,
  project,
  cellSizePx,
  gapPx,
  effectiveView,
  activeState,
  roomsOnFloor,
  linksOnProject,
  hazardsOnFloor,
  activeHazardWaveKey,
  selectedGimmickId,
  selectedRoomId,
  showRooms,
  showTactical,
  showLinksAndRanges,
  showHazards,
}) => {
  const { rows, cols } = floor.grid;
  const stride = cellSizePx + gapPx;
  const svgWidth = cols * cellSizePx + Math.max(0, cols - 1) * gapPx;
  const svgHeight = rows * cellSizePx + Math.max(0, rows - 1) * gapPx;

  const cellCenter = (r: number, c: number) => ({
    x: c * stride + cellSizePx / 2,
    y: r * stride + cellSizePx / 2,
  });

  const brushMap = useMemo(
    () => new Map(project.map.brushes.map((b) => [b.id, b])),
    [project.map.brushes]
  );

  const gimmicksOnFloor = floor.gimmicks ?? [];
  const gimmickById = useMemo(() => {
    const m = new Map<string, FloorGimmick>();
    gimmicksOnFloor.forEach((g) => m.set(g.id, g));
    return m;
  }, [gimmicksOnFloor]);

  const monsterAggroHighlights = useMemo(() => {
    if (!showTactical) return [];
    const list: Array<{
      sourceRow: number;
      sourceCol: number;
      facing?: GridDirection;
      killOrder?: number | null;
      backstabDirs: GridDirection[];
      aggroCells: Array<{ row: number; col: number }>;
      relations: Array<{ toRow: number; toCol: number; kind: string }>;
    }> = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const b = brushMap.get(effectiveView.cells[r]?.[c] ?? '');
        if (!b || b.object_type !== 'monster') continue;
        const ov = floor.cell_overrides[cellKey(r, c)];
        const tac = ov?.monster_tactical;
        if (!tac && !activeState?.monster_aggro_overrides?.some((o) => o.row === r && o.col === c)) {
          continue;
        }
        const aggroCells = computeMonsterAggroCells(floor, r, c, tac, activeState);
        const rels = (tac?.relations ?? [])
          .filter((rel) => rel.target_floor_id === floor.floor_id)
          .map((rel) => ({
            toRow: rel.target_row,
            toCol: rel.target_col,
            kind: rel.relation_kind,
          }));
        list.push({
          sourceRow: r,
          sourceCol: c,
          facing: tac?.facing,
          killOrder: tac?.kill_order ?? null,
          backstabDirs: tac?.backstab_directions ?? [],
          aggroCells,
          relations: rels,
        });
      }
    }
    return list;
  }, [showTactical, rows, cols, brushMap, effectiveView.cells, floor, activeState]);

  const gimmickImpactShapes = useMemo(() => {
    if (!showLinksAndRanges) return [];
    const isWallAt = (r: number, c: number) => {
      const b = brushMap.get(effectiveView.cells[r]?.[c] ?? '');
      return !b || b.object_type === 'wall';
    };
    return gimmicksOnFloor.map((gm) => {
      const rayCells = computeGimmickRayCells(floor, gm, isWallAt);
      const mergedMap = new Map<string, { row: number; col: number }>();
      for (const pt of gm.affected_cells ?? []) {
        mergedMap.set(`${pt.row}_${pt.col}`, pt);
      }
      for (const pt of rayCells) {
        mergedMap.set(`${pt.row}_${pt.col}`, pt);
      }
      return {
        gimmick: gm,
        rayCells,
        allImpactCells: Array.from(mergedMap.values()),
      };
    });
  }, [showLinksAndRanges, gimmicksOnFloor, floor, brushMap, effectiveView.cells]);

  const hazardCellOverlays = useMemo(() => {
    if (!showHazards) return [];
    const cells: Array<{ row: number; col: number; waveIdx: number; isFocused: boolean }> = [];
    for (const hz of hazardsOnFloor) {
      for (const w of hz.waves) {
        const isFocused =
          activeHazardWaveKey?.hazardId === hz.id && activeHazardWaveKey?.waveId === w.id;
        if (activeHazardWaveKey && !isFocused) continue;
        for (const pt of w.danger_cells) {
          if (pt.row >= 0 && pt.row < rows && pt.col >= 0 && pt.col < cols) {
            cells.push({ row: pt.row, col: pt.col, waveIdx: w.wave_index, isFocused });
          }
        }
      }
    }
    return cells;
  }, [showHazards, hazardsOnFloor, activeHazardWaveKey, rows, cols]);

  const sameFloorGimmickLinks = useMemo(() => {
    if (!showLinksAndRanges) return [];
    return linksOnProject.filter(
      (lnk) =>
        lnk.source_floor_id === floor.floor_id &&
        lnk.target_floor_id === floor.floor_id
    );
  }, [showLinksAndRanges, linksOnProject, floor.floor_id]);

  const resolveEndpointCenter = (
    kind: GimmickLinkEdge['source_kind'],
    id: string
  ): { x: number; y: number } | null => {
    if (kind === 'gimmick') {
      const gm = gimmickById.get(id);
      if (!gm) return null;
      return cellCenter(gm.row, gm.col);
    }
    if (kind === 'monster_cell') {
      const m = /^r(\d+)_c(\d+)$/.exec(id);
      if (!m) return null;
      return cellCenter(Number(m[1]), Number(m[2]));
    }
    if (kind === 'room') {
      const rm = roomsOnFloor.find((r) => r.id === id);
      if (!rm) return null;
      if (rm.bounds) {
        const mr = (rm.bounds.min_row + rm.bounds.max_row) / 2;
        const mc = (rm.bounds.min_col + rm.bounds.max_col) / 2;
        return cellCenter(mr, mc);
      }
      if (rm.cells[0]) return cellCenter(rm.cells[0].row, rm.cells[0].col);
    }
    return null;
  };

  return (
    <svg
      width={svgWidth}
      height={svgHeight}
      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
      className="pointer-events-none absolute inset-0 z-20 overflow-visible"
    >
      <defs>
        <marker
          id="mt-arrow-cyan"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
        </marker>
        <marker
          id="mt-arrow-amber"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
        </marker>
        <marker
          id="mt-arrow-rose"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#fb7185" />
        </marker>
        <marker
          id="mt-arrow-emerald"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
        </marker>
        <pattern
          id="mt-hazard-hatch"
          width="6"
          height="6"
          patternTransform="rotate(45 0 0)"
          patternUnits="userSpaceOnUse"
        >
          <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(249, 115, 22, 0.55)" strokeWidth="2" />
        </pattern>
      </defs>

      {/* 1. Special Rooms Outlines */}
      {showRooms &&
        roomsOnFloor.map((rm) => {
          const isSel = rm.id === selectedRoomId;
          const color = rm.color || '#38bdf8';
          if (rm.bounds && rm.cells.length === 0) {
            const x = rm.bounds.min_col * stride - 1;
            const y = rm.bounds.min_row * stride - 1;
            const w = (rm.bounds.max_col - rm.bounds.min_col + 1) * stride - gapPx + 2;
            const h = (rm.bounds.max_row - rm.bounds.min_row + 1) * stride - gapPx + 2;
            return (
              <g key={rm.id}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx={3}
                  fill="none"
                  stroke={color}
                  strokeWidth={isSel ? 2.5 : 1.5}
                  strokeDasharray={isSel ? undefined : '5 3'}
                />
                <text
                  x={x + 4}
                  y={Math.max(10, y - 3)}
                  fill={color}
                  fontSize={10}
                  fontWeight={700}
                >
                  {rm.name} ({rm.camera_view === 'side_view' ? '平视' : rm.camera_view === 'top_down' ? '俯视' : rm.camera_view})
                </text>
              </g>
            );
          }
          const topLeftCell = rm.cells[0] ?? (rm.bounds ? { row: rm.bounds.min_row, col: rm.bounds.min_col } : null);
          return (
            <g key={rm.id}>
              {rm.bounds && (
                <rect
                  x={rm.bounds.min_col * stride - 1}
                  y={rm.bounds.min_row * stride - 1}
                  width={(rm.bounds.max_col - rm.bounds.min_col + 1) * stride - gapPx + 2}
                  height={(rm.bounds.max_row - rm.bounds.min_row + 1) * stride - gapPx + 2}
                  rx={3}
                  fill="none"
                  stroke={color}
                  strokeOpacity={0.65}
                  strokeWidth={isSel ? 2.5 : 1.3}
                  strokeDasharray={isSel ? undefined : '4 3'}
                />
              )}
              {rm.cells.map((pt) => (
                <rect
                  key={`${rm.id}_${pt.row}_${pt.col}`}
                  x={pt.col * stride + 0.5}
                  y={pt.row * stride + 0.5}
                  width={cellSizePx - 1}
                  height={cellSizePx - 1}
                  fill={color}
                  fillOpacity={isSel ? 0.14 : 0.06}
                  stroke={color}
                  strokeOpacity={isSel ? 0.8 : 0.35}
                  strokeWidth={1}
                />
              ))}
              {topLeftCell && (
                <text
                  x={topLeftCell.col * stride + 3}
                  y={Math.max(10, topLeftCell.row * stride - 3)}
                  fill={color}
                  fontSize={10}
                  fontWeight={700}
                >
                  {rm.name} · {rm.camera_view === 'side_view' ? '平视' : rm.camera_view === 'top_down' ? '俯视' : rm.camera_view}
                </text>
              )}
            </g>
          );
        })}

      {/* 2. Hazard Wave Cells */}
      {showHazards &&
        hazardCellOverlays.map((hc, idx) => (
          <g key={`hz_${idx}_${hc.row}_${hc.col}`}>
            <rect
              x={hc.col * stride}
              y={hc.row * stride}
              width={cellSizePx}
              height={cellSizePx}
              fill="url(#mt-hazard-hatch)"
              stroke={hc.isFocused ? '#fb923c' : '#ef4444'}
              strokeWidth={hc.isFocused ? 1.8 : 1}
            />
          </g>
        ))}

      {/* 3. Monster Aggro Range & Backstab Sides & Relations */}
      {showTactical &&
        monsterAggroHighlights.map((m) => {
          const src = cellCenter(m.sourceRow, m.sourceCol);
          const fVec = getFacingVector(m.facing);
          const x0 = m.sourceCol * stride;
          const y0 = m.sourceRow * stride;
          return (
            <g key={`tac_${m.sourceRow}_${m.sourceCol}`}>
              {m.aggroCells.map((ac) => (
                <rect
                  key={`agg_${m.sourceRow}_${m.sourceCol}_${ac.row}_${ac.col}`}
                  x={ac.col * stride + 1}
                  y={ac.row * stride + 1}
                  width={Math.max(2, cellSizePx - 2)}
                  height={Math.max(2, cellSizePx - 2)}
                  fill="rgba(239, 68, 68, 0.22)"
                  stroke="rgba(248, 113, 113, 0.72)"
                  strokeWidth={1}
                />
              ))}
              {/* Backstab safe/bonus direction bars in bright emerald */}
              {m.backstabDirs.map((bd) => {
                if (bd === 'north') {
                  return <line key={bd} x1={x0 + 2} y1={y0 + 1} x2={x0 + cellSizePx - 2} y2={y0 + 1} stroke="#34d399" strokeWidth={2.5} />;
                }
                if (bd === 'south') {
                  return <line key={bd} x1={x0 + 2} y1={y0 + cellSizePx - 1} x2={x0 + cellSizePx - 2} y2={y0 + cellSizePx - 1} stroke="#34d399" strokeWidth={2.5} />;
                }
                if (bd === 'west') {
                  return <line key={bd} x1={x0 + 1} y1={y0 + 2} x2={x0 + 1} y2={y0 + cellSizePx - 2} stroke="#34d399" strokeWidth={2.5} />;
                }
                if (bd === 'east') {
                  return <line key={bd} x1={x0 + cellSizePx - 1} y1={y0 + 2} x2={x0 + cellSizePx - 1} y2={y0 + cellSizePx - 2} stroke="#34d399" strokeWidth={2.5} />;
                }
                return null;
              })}
              {/* Facing indicator ray */}
              {(fVec.dx !== 0 || fVec.dy !== 0) && (
                <line
                  x1={src.x}
                  y1={src.y}
                  x2={src.x + fVec.dx * (cellSizePx * 0.48)}
                  y2={src.y + fVec.dy * (cellSizePx * 0.48)}
                  stroke="#fde047"
                  strokeWidth={2}
                  markerEnd="url(#mt-arrow-amber)"
                />
              )}
              {/* Relations to other monsters on same floor */}
              {m.relations.map((rel, rIdx) => {
                const dst = cellCenter(rel.toRow, rel.toCol);
                const mx = (src.x + dst.x) / 2;
                const my = (src.y + dst.y) / 2 - 14;
                return (
                  <path
                    key={`mrel_${rIdx}`}
                    d={`M ${src.x} ${src.y} Q ${mx} ${my} ${dst.x} ${dst.y}`}
                    fill="none"
                    stroke="#fb7185"
                    strokeWidth={1.6}
                    strokeDasharray="4 3"
                    markerEnd="url(#mt-arrow-rose)"
                  />
                );
              })}
            </g>
          );
        })}

      {/* 4. Gimmick Affected Cells, Directional Attack Lines & Multi-Cell Frames */}
      {showLinksAndRanges &&
        gimmickImpactShapes.map(({ gimmick, rayCells, allImpactCells }) => {
          const isSel = gimmick.id === selectedGimmickId;
          const color = gimmick.tint_color || '#f59e0b';
          const origin = cellCenter(gimmick.row, gimmick.col);
          const lastRay = rayCells[rayCells.length - 1];
          const gw = Math.max(1, gimmick.width ?? 1);
          const gh = Math.max(1, gimmick.height ?? 1);
          return (
            <g key={`gimp_${gimmick.id}`}>
              {(gw > 1 || gh > 1) && (
                <rect
                  x={gimmick.col * stride + 1}
                  y={gimmick.row * stride + 1}
                  width={gw * stride - gapPx - 2}
                  height={gh * stride - gapPx - 2}
                  rx={3}
                  fill={color}
                  fillOpacity={0.18}
                  stroke={color}
                  strokeWidth={isSel ? 2.4 : 1.5}
                />
              )}
              {allImpactCells.map((pt) => (
                <rect
                  key={`gcell_${gimmick.id}_${pt.row}_${pt.col}`}
                  x={pt.col * stride + 2}
                  y={pt.row * stride + 2}
                  width={Math.max(2, cellSizePx - 4)}
                  height={Math.max(2, cellSizePx - 4)}
                  rx={2}
                  fill={color}
                  fillOpacity={isSel ? 0.25 : 0.14}
                  stroke={color}
                  strokeOpacity={isSel ? 0.95 : 0.65}
                  strokeWidth={isSel ? 1.5 : 1}
                  strokeDasharray="3 2"
                />
              ))}
              {lastRay && (
                <line
                  x1={origin.x}
                  y1={origin.y}
                  x2={cellCenter(lastRay.row, lastRay.col).x}
                  y2={cellCenter(lastRay.row, lastRay.col).y}
                  stroke={color}
                  strokeWidth={isSel ? 2.4 : 1.6}
                  markerEnd="url(#mt-arrow-amber)"
                />
              )}
            </g>
          );
        })}

      {/* 5. Same-Floor Mechanism / Event / State Link Arrows */}
      {showLinksAndRanges &&
        sameFloorGimmickLinks.map((lnk) => {
          const p1 = resolveEndpointCenter(lnk.source_kind, lnk.source_id);
          const p2 = resolveEndpointCenter(lnk.target_kind, lnk.target_id);
          if (!p1 || !p2) return null;
          const mx = (p1.x + p2.x) / 2;
          const my = (p1.y + p2.y) / 2 - 18;
          const stroke =
            lnk.relation_type === 'unlocks_passage'
              ? '#34d399'
              : lnk.relation_type === 'converge_attack' || lnk.relation_type === 'multi_and_gate'
              ? '#f59e0b'
              : '#38bdf8';
          const marker =
            lnk.relation_type === 'unlocks_passage'
              ? 'url(#mt-arrow-emerald)'
              : lnk.relation_type === 'converge_attack' || lnk.relation_type === 'multi_and_gate'
              ? 'url(#mt-arrow-amber)'
              : 'url(#mt-arrow-cyan)';
          return (
            <g key={`glnk_${lnk.id}`}>
              <path
                d={`M ${p1.x} ${p1.y} Q ${mx} ${my} ${p2.x} ${p2.y}`}
                fill="none"
                stroke={stroke}
                strokeWidth={1.8}
                markerEnd={marker}
              />
            </g>
          );
        })}

      {/* 6. Dynamic Map State Movement Arrows */}
      {effectiveView.moveArrows.map((mv, idx) => {
        const p1 = cellCenter(mv.fromRow, mv.fromCol);
        const p2 = cellCenter(mv.toRow, mv.toCol);
        return (
          <line
            key={`mv_${idx}`}
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke="#38bdf8"
            strokeWidth={2}
            strokeDasharray="4 2"
            markerEnd="url(#mt-arrow-cyan)"
          />
        );
      })}
    </svg>
  );
};
