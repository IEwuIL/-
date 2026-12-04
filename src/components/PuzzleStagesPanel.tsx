import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Copy,
  GitBranch,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatFloorTag } from '../schema/defaultProject';
import {
  allocatePuzzleId,
  DESIGN_STATUS_LABELS,
  duplicatePuzzleSpecItem,
  getAllProjectGimmicks,
  getPuzzleDesignData,
  updatePuzzleDesignData,
} from '../workbench/puzzleDesignOps';
import { HistoryChangeMeta } from '../workbench';
import {
  CthulhuAbyssProject,
  DesignDocStatus,
  PuzzleDesignSpec,
  PuzzlePhaseBranch,
  PuzzlePhaseNode,
  PuzzlePhaseOperableObject,
} from '../workbench/types';

const BRANCH_KIND_LABELS: Record<PuzzlePhaseBranch['ending_kind'], string> = {
  continue: '进入下一阶段',
  success_ending: '成功结局完成',
  fail_reset: '失败重置/回退',
  alternate_ending: '触发分支结局',
  branch: '旁支/条件分支路线',
};

interface PuzzleStagesPanelProps {
  project: CthulhuAbyssProject;
  initialTargetId?: string;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onNotice: (msg: string) => void;
}

export const PuzzleStagesPanel: React.FC<PuzzleStagesPanelProps> = ({
  project,
  initialTargetId,
  onCommitWorkbenchChange,
  onNotice,
}) => {
  const pd = getPuzzleDesignData(project);
  const [selectedPuzzleId, setSelectedPuzzleId] = useState<string | null>(
    () =>
      initialTargetId && pd.puzzles.some((p) => p.id === initialTargetId)
        ? initialTargetId
        : pd.puzzles[0]?.id ?? null
  );
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null);
  const [inspectorMode, setInspectorMode] = useState<'stages' | 'rules'>('stages');

  const selectedPuzzle = pd.puzzles.find((p) => p.id === selectedPuzzleId) ?? null;
  const activeStage =
    selectedPuzzle?.phases.find((s) => s.id === selectedStageId) ??
    selectedPuzzle?.phases[0] ??
    null;

  const allGimmicks = useMemo(() => getAllProjectGimmicks(project), [project]);

  const handleCreatePuzzle = () => {
    const newId = allocatePuzzleId(
      pd.puzzles.map((p) => p.id),
      'PUZ'
    );
    const stage1Id = `stg_${Date.now().toString(36)}`;
    const created: PuzzleDesignSpec = {
      id: newId,
      name: `未命名谜题 ${newId}`,
      floor_ids: [project.map.active_floor_id],
      room_ids: [],
      design_status: 'to_complete',
      description: '',
      design_purpose: '',
      reference_works: '',
      teaching_goal: '',
      trigger_rules: '',
      completion_conditions: '',
      failure_handling: '',
      reset_rules: '',
      reward_rules: '',
      notes: '',
      initial_phase_id: stage1Id,
      phases: [
        {
          id: stage1Id,
          name: '阶段 1',
          stage_order: 1,
          scene_state_summary: '',
          operable_objects: [],
          triggerable_gimmick_ids: [],
          trigger_condition: '',
          state_changes: '',
          success_condition: '',
          failure_condition: '',
          branches: [],
          notes: '',
        },
      ],
    };
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          puzzles: [...cur.puzzles, created],
        })),
      { label: `新建多阶段谜题「${created.name}」`, scope: 'project' }
    );
    setSelectedPuzzleId(created.id);
    setSelectedStageId(stage1Id);
    onNotice(`已新建谜题 ${created.name}`);
  };

  const handleDuplicatePuzzle = (puz: PuzzleDesignSpec) => {
    const copy = duplicatePuzzleSpecItem(project, puz);
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          puzzles: [...cur.puzzles, copy],
        })),
      { label: `复制谜题「${puz.name}」`, scope: 'project' }
    );
    setSelectedPuzzleId(copy.id);
    setSelectedStageId(copy.phases[0]?.id ?? null);
    onNotice(`已复制谜题「${copy.name}」`);
  };

  const updatePuzzle = (puzzleId: string, patch: Partial<PuzzleDesignSpec>) => {
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          puzzles: cur.puzzles.map((p) => (p.id === puzzleId ? { ...p, ...patch } : p)),
        })),
      { label: '编辑谜题配置', scope: 'project', coalesceKey: `puz_${puzzleId}` }
    );
  };

  const updateStage = (stageId: string, patch: Partial<PuzzlePhaseNode>) => {
    if (!selectedPuzzle) return;
    updatePuzzle(selectedPuzzle.id, {
      phases: selectedPuzzle.phases.map((s) => (s.id === stageId ? { ...s, ...patch } : s)),
    });
  };

  const handleAddStage = () => {
    if (!selectedPuzzle) return;
    const nextIdx = selectedPuzzle.phases.length + 1;
    const newStage: PuzzlePhaseNode = {
      id: `stg_${Date.now().toString(36)}_${nextIdx}`,
      name: `阶段 ${nextIdx}`,
      stage_order: nextIdx,
      scene_state_summary: '',
      operable_objects: [],
      triggerable_gimmick_ids: [],
      trigger_condition: '',
      state_changes: '',
      success_condition: '',
      failure_condition: '',
      branches: [],
      notes: '',
    };
    updatePuzzle(selectedPuzzle.id, {
      phases: [...selectedPuzzle.phases, newStage],
    });
    setSelectedStageId(newStage.id);
    onNotice(`已新增「阶段 ${nextIdx}」`);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[290px_1fr_420px] gap-4 h-full min-h-0">
      {/* Left: Puzzles List */}
      <aside className="bg-[#111622] border border-white/10 rounded-xl p-3.5 flex flex-col gap-3 min-h-0 overflow-y-auto text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">谜题方案 ({pd.puzzles.length})</h2>
          <button
            type="button"
            onClick={handleCreatePuzzle}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新建谜题</span>
          </button>
        </div>

        {pd.puzzles.length === 0 ? (
          <p className="text-slate-500 py-4 leading-relaxed">
            暂无预设谜题（默认不预填任何具体谜题内容）。点击「新建谜题」开始创建多阶段、多分支流程与规则说明。
          </p>
        ) : (
          <div className="space-y-1.5 overflow-y-auto pr-1">
            {pd.puzzles.map((puz) => {
              const stMeta = DESIGN_STATUS_LABELS[puz.design_status];
              return (
                <button
                  key={puz.id}
                  type="button"
                  onClick={() => {
                    setSelectedPuzzleId(puz.id);
                    setSelectedStageId(puz.phases[0]?.id ?? null);
                  }}
                  className={`w-full text-left p-2.5 rounded-lg border space-y-1 cursor-pointer ${
                    puz.id === selectedPuzzleId
                      ? 'bg-amber-500/15 border-amber-400 text-white'
                      : 'bg-[#0a0d14] border-white/8 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{puz.name}</span>
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] ${stMeta.colorClass}`}>
                      {stMeta.label}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>{puz.phases.length} 个阶段</span>
                    <span className="font-mono-tabular">{puz.id}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Center: Visual Multi-Stage & Multi-Branch Flow */}
      <section className="bg-[#111622] border border-white/10 rounded-xl p-4 flex flex-col gap-3 min-h-[480px] overflow-y-auto">
        {!selectedPuzzle ? (
          <div className="flex flex-col items-center justify-center flex-1 text-xs text-slate-500 space-y-2">
            <GitBranch className="w-7 h-7 text-slate-600" />
            <p>请在左侧选择或新建一个谜题，拆分多阶段节点、状态映射与分支走向。</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div>
                <h2 className="text-sm font-semibold text-white">{selectedPuzzle.name} · 阶段与分支流程图</h2>
                <p className="text-[11px] text-slate-400">
                  支持拆分为连续阶段，并在任意阶段挂载分支条件、分支结局或失败重置跳转。
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAddStage}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新增阶段</span>
                </button>
                <button
                  type="button"
                  title="复制谜题"
                  onClick={() => handleDuplicatePuzzle(selectedPuzzle)}
                  className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="删除谜题"
                  onClick={() => {
                    onCommitWorkbenchChange(
                      (prev) =>
                        updatePuzzleDesignData(prev, (cur) => ({
                          ...cur,
                          puzzles: cur.puzzles.filter((p) => p.id !== selectedPuzzle.id),
                        })),
                      { label: `删除谜题 ${selectedPuzzle.name}`, scope: 'project' }
                    );
                    setSelectedPuzzleId(null);
                  }}
                  className="p-1.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {selectedPuzzle.phases.map((stg, idx) => {
                const isSel = activeStage?.id === stg.id;
                const linkedState = pd.map_states.find((s) => s.id === stg.scene_state_id);
                return (
                  <div key={stg.id} className="space-y-1.5">
                    <div
                      onClick={() => {
                        setSelectedStageId(stg.id);
                        setInspectorMode('stages');
                      }}
                      className={`rounded-xl border p-3 cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-[#172136] border-amber-400'
                          : 'bg-[#0a0d14] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-mono-tabular text-[11px] font-semibold">
                            阶段 #{idx + 1}
                          </span>
                          <span className="text-sm font-semibold text-white">{stg.name}</span>
                        </div>
                        {linkedState && (
                          <span className="flex items-center gap-1 text-[11px] text-sky-300">
                            <Layers className="w-3 h-3" />
                            地图状态：{linkedState.name}
                          </span>
                        )}
                      </div>

                      <div className="mt-2 grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
                        <div className="bg-[#111622] rounded p-2 border border-white/5">
                          <div className="text-slate-400">可操作对象 / 机关</div>
                          <div className="text-slate-200 mt-0.5">
                            {stg.operable_objects.length} 个操作对象 · {stg.triggerable_gimmick_ids.length} 个关联机关
                          </div>
                        </div>
                        <div className="bg-[#111622] rounded p-2 border border-white/5">
                          <div className="text-slate-400">触发条件与成功判定</div>
                          <div className="text-slate-200 mt-0.5 truncate">
                            {stg.trigger_condition || stg.success_condition || '（待配置）'}
                          </div>
                        </div>
                        <div className="bg-[#111622] rounded p-2 border border-white/5">
                          <div className="text-slate-400">状态变化 / 失败处理</div>
                          <div className="text-slate-200 mt-0.5 truncate">
                            {stg.state_changes || stg.failure_condition || '（待配置）'}
                          </div>
                        </div>
                      </div>

                      {stg.branches.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {stg.branches.map((br) => {
                            const targetStg = selectedPuzzle.phases.find((x) => x.id === br.target_phase_id);
                            return (
                              <span
                                key={br.id}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] ${
                                  br.ending_kind === 'fail_reset'
                                    ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                                    : br.ending_kind === 'alternate_ending'
                                    ? 'bg-purple-500/15 border-purple-500/35 text-purple-200'
                                    : 'bg-sky-500/15 border-sky-500/35 text-sky-200'
                                }`}
                              >
                                <GitBranch className="w-3 h-3" />
                                <span>{br.label || br.condition || BRANCH_KIND_LABELS[br.ending_kind]}</span>
                                <ArrowRight className="w-3 h-3" />
                                <span>{targetStg ? targetStg.name : br.outcome_notes || '终局'}</span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Right: Stage Inspector or Full Design Rules Document */}
      <aside className="bg-[#111622] border border-white/10 rounded-xl p-4 overflow-y-auto space-y-3 text-xs">
        {!selectedPuzzle ? (
          <p className="text-slate-400">请选择或新建谜题。</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1 bg-[#0a0d14] p-1 rounded-lg border border-white/8">
              <button
                type="button"
                onClick={() => setInspectorMode('stages')}
                className={`py-1.5 rounded font-medium cursor-pointer ${
                  inspectorMode === 'stages' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                }`}
              >
                当前阶段与分支配置
              </button>
              <button
                type="button"
                onClick={() => setInspectorMode('rules')}
                className={`py-1.5 rounded font-medium cursor-pointer ${
                  inspectorMode === 'rules' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                }`}
              >
                谜题设计文档与规则
              </button>
            </div>

            {inspectorMode === 'rules' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-slate-400 space-y-1">
                    <span>谜题名称</span>
                    <input
                      type="text"
                      value={selectedPuzzle.name}
                      onChange={(e) => updatePuzzle(selectedPuzzle.id, { name: e.target.value })}
                      className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                    />
                  </label>
                  <label className="text-slate-400 space-y-1">
                    <span>设计状态</span>
                    <select
                      value={selectedPuzzle.design_status}
                      onChange={(e) =>
                        updatePuzzle(selectedPuzzle.id, {
                          design_status: e.target.value as DesignDocStatus,
                        })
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
                </div>

                <label className="block text-slate-400 space-y-1">
                  <span>初始进入阶段 (initial_phase_id)</span>
                  <select
                    value={selectedPuzzle.initial_phase_id ?? ''}
                    onChange={(e) =>
                      updatePuzzle(selectedPuzzle.id, {
                        initial_phase_id: e.target.value || undefined,
                      })
                    }
                    className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                  >
                    <option value="">默认第一阶段</option>
                    {selectedPuzzle.phases.map((ph) => (
                      <option key={ph.id} value={ph.id}>
                        阶段 #{ph.stage_order}: {ph.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1">
                  <span className="text-slate-400">关联楼层与特殊房间</span>
                  <div className="flex flex-wrap gap-1">
                    {project.map.floors.map((fl) => {
                      const active = selectedPuzzle.floor_ids.includes(fl.floor_id);
                      return (
                        <button
                          key={fl.floor_id}
                          type="button"
                          onClick={() => {
                            const next = active
                              ? selectedPuzzle.floor_ids.filter((id) => id !== fl.floor_id)
                              : [...selectedPuzzle.floor_ids, fl.floor_id];
                            updatePuzzle(selectedPuzzle.id, { floor_ids: next });
                          }}
                          className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                            active
                              ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                              : 'bg-[#0a0d14] border-white/10 text-slate-400'
                          }`}
                        >
                          {formatFloorTag(fl.floor_level)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(
                  [
                    ['description', '机制描述 (description)'],
                    ['design_purpose', '设计目的 (design_purpose)'],
                    ['reference_works', '参考作品/灵感来源 (reference_works)'],
                    ['teaching_goal', '教学目标/玩家认知路径 (teaching_goal)'],
                    ['trigger_rules', '触发规则 (trigger_rules)'],
                    ['completion_conditions', '完成条件 (completion_conditions)'],
                    ['failure_handling', '失败处理 (failure_handling)'],
                    ['reset_rules', '重置规则 (reset_rules)'],
                    ['reward_rules', '奖励规则 (reward_rules)'],
                    ['notes', '其他设计备注 (notes)'],
                  ] as const
                ).map(([fieldKey, label]) => (
                  <label key={fieldKey} className="block text-slate-400 space-y-1">
                    <span>{label}</span>
                    <textarea
                      rows={2}
                      value={selectedPuzzle[fieldKey]}
                      onChange={(e) =>
                        updatePuzzle(selectedPuzzle.id, { [fieldKey]: e.target.value })
                      }
                      className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                    />
                  </label>
                ))}
              </div>
            )}

            {inspectorMode === 'stages' && activeStage && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={activeStage.name}
                    onChange={(e) => updateStage(activeStage.id, { name: e.target.value })}
                    className="flex-1 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white font-semibold"
                  />
                  {selectedPuzzle.phases.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const rem = selectedPuzzle.phases
                          .filter((s) => s.id !== activeStage.id)
                          .map((s, idx) => ({ ...s, stage_order: idx + 1 }));
                        updatePuzzle(selectedPuzzle.id, { phases: rem });
                        setSelectedStageId(rem[0]?.id ?? null);
                      }}
                      className="p-1.5 rounded bg-rose-500/15 text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <label className="block text-slate-400 space-y-1">
                  <span>阶段关联地图状态预设 (scene_state_id)</span>
                  <select
                    value={activeStage.scene_state_id ?? ''}
                    onChange={(e) =>
                      updateStage(activeStage.id, { scene_state_id: e.target.value || undefined })
                    }
                    className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-white"
                  >
                    <option value="">不切换特殊地图状态</option>
                    {pd.map_states.map((st) => (
                      <option key={st.id} value={st.id}>
                        [{st.floor_id}] {st.name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Operable Objects */}
                <div className="bg-[#0a0d14] border border-white/10 rounded-lg p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">
                      本阶段可操作对象 ({activeStage.operable_objects.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const obj: PuzzlePhaseOperableObject = {
                          id: `obj_${Date.now().toString(36)}`,
                          floor_id: project.map.active_floor_id,
                          kind: 'gimmick',
                          target_id: '',
                          label: `操作对象 ${activeStage.operable_objects.length + 1}`,
                        };
                        updateStage(activeStage.id, {
                          operable_objects: [...activeStage.operable_objects, obj],
                        });
                      }}
                      className="text-sky-300 hover:underline cursor-pointer"
                    >
                      + 添加对象
                    </button>
                  </div>
                  {activeStage.operable_objects.map((op) => (
                    <div key={op.id} className="flex items-center gap-1.5 bg-[#111622] p-1.5 rounded">
                      <select
                        value={op.kind}
                        onChange={(e) =>
                          updateStage(activeStage.id, {
                            operable_objects: activeStage.operable_objects.map((x) =>
                              x.id === op.id
                                ? { ...x, kind: e.target.value as PuzzlePhaseOperableObject['kind'] }
                                : x
                            ),
                          })
                        }
                        className="px-1.5 py-0.5 rounded bg-[#0a0d14] border border-white/10 text-sky-300"
                      >
                        <option value="gimmick">机关</option>
                        <option value="cell">格子</option>
                        <option value="room">房间</option>
                      </select>
                      <input
                        type="text"
                        value={op.label}
                        onChange={(e) =>
                          updateStage(activeStage.id, {
                            operable_objects: activeStage.operable_objects.map((x) =>
                              x.id === op.id ? { ...x, label: e.target.value } : x
                            ),
                          })
                        }
                        className="w-24 px-1.5 py-0.5 rounded bg-[#0a0d14] border border-white/10 text-white"
                      />
                      <input
                        type="text"
                        placeholder="目标 ID / 坐标..."
                        value={op.target_id}
                        onChange={(e) =>
                          updateStage(activeStage.id, {
                            operable_objects: activeStage.operable_objects.map((x) =>
                              x.id === op.id ? { ...x, target_id: e.target.value } : x
                            ),
                          })
                        }
                        className="flex-1 px-1.5 py-0.5 rounded bg-[#0a0d14] border border-white/10 text-slate-300 font-mono-tabular"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateStage(activeStage.id, {
                            operable_objects: activeStage.operable_objects.filter(
                              (x) => x.id !== op.id
                            ),
                          })
                        }
                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Triggerable Gimmicks */}
                {allGimmicks.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-slate-400">可触发/关联机关 ({activeStage.triggerable_gimmick_ids.length})</span>
                    <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                      {allGimmicks.map((item) => {
                        const active = activeStage.triggerable_gimmick_ids.includes(item.gimmick.id);
                        return (
                          <button
                            key={item.gimmick.id}
                            type="button"
                            onClick={() => {
                              const next = active
                                ? activeStage.triggerable_gimmick_ids.filter(
                                    (id) => id !== item.gimmick.id
                                  )
                                : [...activeStage.triggerable_gimmick_ids, item.gimmick.id];
                              updateStage(activeStage.id, { triggerable_gimmick_ids: next });
                            }}
                            className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                              active
                                ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                                : 'bg-[#0a0d14] border-white/10 text-slate-400'
                            }`}
                          >
                            [{formatFloorTag(item.floor_level)}] {item.gimmick.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <label className="block text-slate-400 space-y-1">
                  <span>触发条件</span>
                  <input
                    type="text"
                    value={activeStage.trigger_condition}
                    onChange={(e) =>
                      updateStage(activeStage.id, { trigger_condition: e.target.value })
                    }
                    className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                  />
                </label>

                <label className="block text-slate-400 space-y-1">
                  <span>阶段内状态变化</span>
                  <input
                    type="text"
                    value={activeStage.state_changes}
                    onChange={(e) =>
                      updateStage(activeStage.id, { state_changes: e.target.value })
                    }
                    className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-slate-400 space-y-1">
                    <span>阶段成功条件</span>
                    <input
                      type="text"
                      value={activeStage.success_condition}
                      onChange={(e) =>
                        updateStage(activeStage.id, { success_condition: e.target.value })
                      }
                      className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                    />
                  </label>
                  <label className="text-slate-400 space-y-1">
                    <span>失败判定/惩罚</span>
                    <input
                      type="text"
                      value={activeStage.failure_condition}
                      onChange={(e) =>
                        updateStage(activeStage.id, { failure_condition: e.target.value })
                      }
                      className="w-full px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-white"
                    />
                  </label>
                </div>

                {/* Multi-Branch Transitions */}
                <div className="bg-[#0a0d14] border border-sky-500/25 rounded-lg p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sky-300 font-medium">
                      多分支流转与结局条件 ({activeStage.branches.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const br: PuzzlePhaseBranch = {
                          id: `br_${Date.now().toString(36)}`,
                          label: `分支 ${activeStage.branches.length + 1}`,
                          condition: '满足分支条件',
                          ending_kind: 'continue',
                          outcome_notes: '',
                        };
                        updateStage(activeStage.id, { branches: [...activeStage.branches, br] });
                      }}
                      className="text-sky-300 hover:underline cursor-pointer"
                    >
                      + 添加分支
                    </button>
                  </div>
                  {activeStage.branches.map((br) => (
                    <div key={br.id} className="bg-[#111622] border border-white/8 rounded p-2 space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={br.label}
                          placeholder="分支名称..."
                          onChange={(e) =>
                            updateStage(activeStage.id, {
                              branches: activeStage.branches.map((x) =>
                                x.id === br.id ? { ...x, label: e.target.value } : x
                              ),
                            })
                          }
                          className="flex-1 px-1.5 py-0.5 rounded bg-[#0a0d14] border border-white/12 text-white"
                        />
                        <select
                          value={br.ending_kind}
                          onChange={(e) =>
                            updateStage(activeStage.id, {
                              branches: activeStage.branches.map((x) =>
                                x.id === br.id
                                  ? {
                                      ...x,
                                      ending_kind: e.target.value as PuzzlePhaseBranch['ending_kind'],
                                    }
                                  : x
                              ),
                            })
                          }
                          className="px-1.5 py-0.5 rounded bg-[#0a0d14] border border-white/12 text-sky-200"
                        >
                          {(Object.keys(BRANCH_KIND_LABELS) as PuzzlePhaseBranch['ending_kind'][]).map(
                            (bk) => (
                              <option key={bk} value={bk}>
                                {BRANCH_KIND_LABELS[bk]}
                              </option>
                            )
                          )}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            updateStage(activeStage.id, {
                              branches: activeStage.branches.filter((x) => x.id !== br.id),
                            })
                          }
                          className="text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <input
                        type="text"
                        placeholder="触发/跳转条件..."
                        value={br.condition}
                        onChange={(e) =>
                          updateStage(activeStage.id, {
                            branches: activeStage.branches.map((x) =>
                              x.id === br.id ? { ...x, condition: e.target.value } : x
                            ),
                          })
                        }
                        className="w-full px-1.5 py-0.5 rounded bg-[#0a0d14] border border-white/10 text-slate-200"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={br.target_phase_id ?? ''}
                          onChange={(e) =>
                            updateStage(activeStage.id, {
                              branches: activeStage.branches.map((x) =>
                                x.id === br.id
                                  ? { ...x, target_phase_id: e.target.value || undefined }
                                  : x
                              ),
                            })
                          }
                          className="px-1.5 py-0.5 rounded bg-[#0a0d14] border border-white/10 text-slate-300"
                        >
                          <option value="">无后续阶段（结局/终止）</option>
                          {selectedPuzzle.phases.map((st) => (
                            <option key={st.id} value={st.id}>
                              跳转至：{st.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          placeholder="分支结果/结局说明..."
                          value={br.outcome_notes ?? ''}
                          onChange={(e) =>
                            updateStage(activeStage.id, {
                              branches: activeStage.branches.map((x) =>
                                x.id === br.id ? { ...x, outcome_notes: e.target.value } : x
                              ),
                            })
                          }
                          className="px-1.5 py-0.5 rounded bg-[#0a0d14] border border-white/10 text-slate-300"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
};
