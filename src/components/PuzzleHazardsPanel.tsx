import React, { useMemo, useState } from 'react';
import {
  Copy,
  Crosshair,
  Flame,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { formatFloorTag } from '../schema/defaultProject';
import {
  allocatePuzzleId,
  DESIGN_STATUS_LABELS,
  duplicateHazardSpecItem,
  getAllProjectGimmicks,
  getPuzzleDesignData,
  updatePuzzleDesignData,
} from '../workbench/puzzleDesignOps';
import { HistoryChangeMeta } from '../workbench';
import {
  CthulhuAbyssProject,
  DesignDocStatus,
  HazardWaveEntry,
  HazardZoneWaveSpec,
} from '../workbench/types';
import { ExternalMapFocusRequest } from './GridEditorView';

interface PuzzleHazardsPanelProps {
  project: CthulhuAbyssProject;
  initialTargetId?: string;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onJumpToMapFocus: (focus: Omit<ExternalMapFocusRequest, 'nonce'>) => void;
  onNotice: (msg: string) => void;
}

export const PuzzleHazardsPanel: React.FC<PuzzleHazardsPanelProps> = ({
  project,
  initialTargetId,
  onCommitWorkbenchChange,
  onJumpToMapFocus,
  onNotice,
}) => {
  const pd = getPuzzleDesignData(project);
  const [selectedHazardId, setSelectedHazardId] = useState<string | null>(
    () =>
      initialTargetId && pd.hazards.some((h) => h.id === initialTargetId)
        ? initialTargetId
        : pd.hazards[0]?.id ?? null
  );

  const selectedHazard = pd.hazards.find((h) => h.id === selectedHazardId) ?? null;
  const floorMap = useMemo(
    () => new Map(project.map.floors.map((fl) => [fl.floor_id, fl])),
    [project.map.floors]
  );
  const allGimmicks = useMemo(() => getAllProjectGimmicks(project), [project]);
  const monsters = project.databases.monsters ?? [];

  const handleCreateHazard = () => {
    const newId = allocatePuzzleId(
      pd.hazards.map((h) => h.id),
      'HAZ'
    );
    const waveId = `wave_${Date.now().toString(36)}`;
    const created: HazardZoneWaveSpec = {
      id: newId,
      name: `危险机制 ${newId}`,
      floor_id: project.map.active_floor_id,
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
    };
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          hazards: [...cur.hazards, created],
        })),
      { label: `新建危险波次事件 ${created.name}`, scope: 'project' }
    );
    setSelectedHazardId(created.id);
    onNotice(`已创建危险机制「${created.name}」`);
  };

  const updateHazard = (hazardId: string, patch: Partial<HazardZoneWaveSpec>) => {
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          hazards: cur.hazards.map((h) => (h.id === hazardId ? { ...h, ...patch } : h)),
        })),
      { label: '编辑危险机制配置', scope: 'project', coalesceKey: `haz_${hazardId}` }
    );
  };

  const updateWave = (waveId: string, patch: Partial<HazardWaveEntry>) => {
    if (!selectedHazard) return;
    updateHazard(selectedHazard.id, {
      waves: selectedHazard.waves.map((w) => (w.id === waveId ? { ...w, ...patch } : w)),
    });
  };

  const handleDuplicateHazard = (hz: HazardZoneWaveSpec) => {
    const copy = duplicateHazardSpecItem(project, hz);
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          hazards: [...cur.hazards, copy],
        })),
      { label: `复制危险机制「${hz.name}」`, scope: 'project' }
    );
    setSelectedHazardId(copy.id);
    onNotice(`已复制「${copy.name}」`);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[310px_1fr] gap-4 h-full min-h-0">
      {/* Left: Hazards List */}
      <aside className="bg-[#111622] border border-white/10 rounded-xl p-3.5 flex flex-col gap-3 min-h-0 overflow-y-auto text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">危险区域与波次机制 ({pd.hazards.length})</h2>
          <button
            type="button"
            onClick={handleCreateHazard}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-orange-500 hover:bg-orange-400 text-slate-950 font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新建危险机制</span>
          </button>
        </div>

        {pd.hazards.length === 0 ? (
          <p className="text-slate-500 py-4 leading-relaxed">
            暂无危险区域与多波次事件配置。点击「新建危险机制」后，可在右侧配置预警倒计时、波次内容，并一键跳至地图涂抹每一波的危险区域格。
          </p>
        ) : (
          <div className="space-y-1.5">
            {pd.hazards.map((hz) => {
              const fl = floorMap.get(hz.floor_id);
              const stMeta = DESIGN_STATUS_LABELS[hz.design_status];
              return (
                <button
                  key={hz.id}
                  type="button"
                  onClick={() => setSelectedHazardId(hz.id)}
                  className={`w-full text-left p-2.5 rounded-lg border space-y-1 cursor-pointer ${
                    hz.id === selectedHazardId
                      ? 'bg-orange-500/15 border-orange-400 text-white'
                      : 'bg-[#0a0d14] border-white/8 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{hz.name}</span>
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] ${stMeta.colorClass}`}>
                      {stMeta.label}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>
                      {fl ? formatFloorTag(fl.floor_level) : hz.floor_id} · {hz.waves.length} 个波次
                    </span>
                    <span className="font-mono-tabular">{hz.id}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Right: Full Hazard & Multi-Wave Authoring */}
      <section className="bg-[#111622] border border-white/10 rounded-xl p-4 overflow-y-auto space-y-4 text-xs">
        {!selectedHazard ? (
          <div className="flex flex-col items-center justify-center h-full min-h-[360px] text-slate-500 space-y-2">
            <ShieldAlert className="w-7 h-7 text-slate-600" />
            <p>请在左侧选择或新建一个危险区域/波次机制进行配置。</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h2 className="text-base font-semibold text-white">{selectedHazard.name}</h2>
                <span className="font-mono-tabular text-[11px] text-orange-300">{selectedHazard.id}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDuplicateHazard(selectedHazard)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 hover:bg-white/12 text-slate-300 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>复制</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCommitWorkbenchChange(
                      (prev) =>
                        updatePuzzleDesignData(prev, (cur) => ({
                          ...cur,
                          hazards: cur.hazards.filter((h) => h.id !== selectedHazard.id),
                        })),
                      { label: `删除危险机制 ${selectedHazard.name}`, scope: 'project' }
                    );
                    setSelectedHazardId(null);
                  }}
                  className="p-1.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="text-slate-400 space-y-1">
                <span>机制名称</span>
                <input
                  type="text"
                  value={selectedHazard.name}
                  onChange={(e) => updateHazard(selectedHazard.id, { name: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-white"
                />
              </label>
              <label className="text-slate-400 space-y-1">
                <span>所属楼层</span>
                <select
                  value={selectedHazard.floor_id}
                  onChange={(e) => updateHazard(selectedHazard.id, { floor_id: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-white"
                >
                  {project.map.floors.map((fl) => (
                    <option key={fl.floor_id} value={fl.floor_id}>
                      {formatFloorTag(fl.floor_level)} · {fl.floor_name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-slate-400 space-y-1">
                <span>设计状态</span>
                <select
                  value={selectedHazard.design_status}
                  onChange={(e) =>
                    updateHazard(selectedHazard.id, {
                      design_status: e.target.value as DesignDocStatus,
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-white"
                >
                  {(Object.keys(DESIGN_STATUS_LABELS) as DesignDocStatus[]).map((ds) => (
                    <option key={ds} value={ds}>
                      {DESIGN_STATUS_LABELS[ds].label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <label className="text-slate-400 space-y-1">
                <span>全局预警 / 倒计时说明</span>
                <input
                  type="text"
                  placeholder="例如：踩入房间 3 秒后触发..."
                  value={selectedHazard.countdown_or_warning}
                  onChange={(e) =>
                    updateHazard(selectedHazard.id, { countdown_or_warning: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-white"
                />
              </label>
              <label className="text-slate-400 space-y-1">
                <span>重复规则 / 冷却周期</span>
                <input
                  type="text"
                  value={selectedHazard.repeat_rule}
                  onChange={(e) => updateHazard(selectedHazard.id, { repeat_rule: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-white"
                />
              </label>
              <label className="flex items-center gap-2 text-slate-200 py-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedHazard.repeatable}
                  onChange={(e) => updateHazard(selectedHazard.id, { repeatable: e.target.checked })}
                  className="accent-orange-500"
                />
                <span>可循环/重复触发</span>
              </label>
            </div>

            {/* Waves Editor */}
            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-orange-200 flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-orange-400" />
                  <span>多波次事件列表 ({selectedHazard.waves.length})</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    const idx = selectedHazard.waves.length + 1;
                    const newWave: HazardWaveEntry = {
                      id: `wave_${Date.now().toString(36)}_${idx}`,
                      wave_index: idx,
                      name: `第 ${idx} 波`,
                      warning_time: '',
                      duration: '',
                      danger_cells: [],
                      event_content: '',
                      spawn_monster_ids: [],
                      spawn_cells: [],
                      trigger_gimmick_ids: [],
                    };
                    updateHazard(selectedHazard.id, { waves: [...selectedHazard.waves, newWave] });
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-orange-500/20 hover:bg-orange-500/30 text-orange-200 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新增波次</span>
                </button>
              </div>

              <div className="space-y-3">
                {selectedHazard.waves.map((wave) => (
                  <div
                    key={wave.id}
                    className="bg-[#0a0d14] border border-orange-500/25 rounded-lg p-3 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-orange-500/20 text-orange-200 font-mono-tabular">
                          波次 #{wave.wave_index}
                        </span>
                        <input
                          type="text"
                          value={wave.name}
                          onChange={(e) => updateWave(wave.id, { name: e.target.value })}
                          className="px-2 py-1 rounded bg-[#111622] border border-white/12 text-white font-semibold"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToMapFocus({
                              floorId: selectedHazard.floor_id,
                              areaPaintTarget: {
                                kind: 'hazard_wave',
                                hazardId: selectedHazard.id,
                                waveId: wave.id,
                              },
                              rightTab: 'state',
                            })
                          }
                          className="flex items-center gap-1 px-2.5 py-1 rounded bg-orange-500 hover:bg-orange-400 text-slate-950 font-semibold cursor-pointer"
                        >
                          <Crosshair className="w-3.5 h-3.5" />
                          <span>地图涂抹危险格 ({wave.danger_cells.length}格)</span>
                        </button>
                        {selectedHazard.waves.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateHazard(selectedHazard.id, {
                                waves: selectedHazard.waves
                                  .filter((w) => w.id !== wave.id)
                                  .map((w, i) => ({ ...w, wave_index: i + 1 })),
                              })
                            }
                            className="p-1.5 rounded bg-rose-500/15 text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <label className="text-slate-400 space-y-1">
                        <span>预警时长 (warning_time)</span>
                        <input
                          type="text"
                          placeholder="如 1.5s / 1回合"
                          value={wave.warning_time}
                          onChange={(e) => updateWave(wave.id, { warning_time: e.target.value })}
                          className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
                        />
                      </label>
                      <label className="text-slate-400 space-y-1">
                        <span>持续时间 (duration)</span>
                        <input
                          type="text"
                          placeholder="如 持续到下阶段"
                          value={wave.duration}
                          onChange={(e) => updateWave(wave.id, { duration: e.target.value })}
                          className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
                        />
                      </label>
                      <label className="text-slate-400 space-y-1">
                        <span>事件内容与规则 (event_content)</span>
                        <input
                          type="text"
                          placeholder="落石、毒雾、地刺周期、弩箭齐射..."
                          value={wave.event_content}
                          onChange={(e) => updateWave(wave.id, { event_content: e.target.value })}
                          className="w-full px-2 py-1 rounded bg-[#111622] border border-white/12 text-white"
                        />
                      </label>
                    </div>

                    {monsters.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-slate-400">本波次刷新怪物配置 ({wave.spawn_monster_ids.length})</span>
                        <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                          {monsters.map((m) => {
                            const active = wave.spawn_monster_ids.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  const next = active
                                    ? wave.spawn_monster_ids.filter((id) => id !== m.id)
                                    : [...wave.spawn_monster_ids, m.id];
                                  updateWave(wave.id, { spawn_monster_ids: next });
                                }}
                                className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                                  active
                                    ? 'bg-rose-500/20 border-rose-400 text-rose-100'
                                    : 'bg-[#111622] border-white/10 text-slate-400'
                                }`}
                              >
                                {m.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {allGimmicks.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-slate-400">联动触发机关 ({wave.trigger_gimmick_ids.length})</span>
                        <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                          {allGimmicks.map((item) => {
                            const active = wave.trigger_gimmick_ids.includes(item.gimmick.id);
                            return (
                              <button
                                key={item.gimmick.id}
                                type="button"
                                onClick={() => {
                                  const next = active
                                    ? wave.trigger_gimmick_ids.filter((id) => id !== item.gimmick.id)
                                    : [...wave.trigger_gimmick_ids, item.gimmick.id];
                                  updateWave(wave.id, { trigger_gimmick_ids: next });
                                }}
                                className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                                  active
                                    ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                                    : 'bg-[#111622] border-white/10 text-slate-400'
                                }`}
                              >
                                {item.gimmick.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <label className="block text-slate-400 space-y-1">
              <span>整体备注说明</span>
              <textarea
                rows={3}
                value={selectedHazard.notes}
                onChange={(e) => updateHazard(selectedHazard.id, { notes: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-white"
              />
            </label>
          </>
        )}
      </section>
    </div>
  );
};
