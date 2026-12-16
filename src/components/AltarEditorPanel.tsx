import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  ExternalLink,
  Flame,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AltarArchetype,
  AltarRecord,
  AltarTierConfig,
  applyCanonAltarPreset,
  CANON_ALTAR_PRESETS,
  cloneDatabaseRecord,
  createBlankRecordTemplate,
  CthulhuAbyssProject,
  deleteDatabaseRecords,
  HistoryChangeMeta,
  inspectDeleteImpact,
  upsertDatabaseRecord,
  WorkbenchDatabaseCollectionKey,
  WorkbenchValidationReport,
} from '../workbench';
import { formatFloorTag } from '../schema/defaultProject';
import {
  FloorReferencePicker,
  IdReferencePicker,
  KeyValueMapEditor,
  NullableNumberInput,
} from './DatabaseFieldWidgets';

interface AltarEditorPanelProps {
  project: CthulhuAbyssProject;
  validation: WorkbenchValidationReport;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onJumpToEntity: (collection: WorkbenchDatabaseCollectionKey, id: string) => void;
  onJumpToMapFloor: (floorId: string) => void;
  onNotice: (message: string) => void;
}

const DEFAULT_4_TIERS: AltarTierConfig[] = [
  { tier: 1, effect_summary: '', effect_params: {}, cost_summary: '', grant_buff_ids: [], effect_item_ids: [], duration_turns: null, status: 'tbd' },
  { tier: 2, effect_summary: '', effect_params: {}, cost_summary: '', grant_buff_ids: [], effect_item_ids: [], duration_turns: null, status: 'tbd' },
  { tier: 3, effect_summary: '', effect_params: {}, cost_summary: '', grant_buff_ids: [], effect_item_ids: [], duration_turns: null, status: 'tbd' },
  { tier: 4, effect_summary: '', effect_params: {}, cost_summary: '', grant_buff_ids: [], effect_item_ids: [], duration_turns: null, status: 'tbd' },
];

export const AltarEditorPanel: React.FC<AltarEditorPanelProps> = ({
  project,
  validation,
  selectedId,
  onSelectId,
  onCommitWorkbenchChange,
  onJumpToEntity,
  onJumpToMapFloor,
  onNotice,
}) => {
  const [kindFilter, setKindFilter] = useState<'all' | 'curse' | 'blessing'>('all');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const altars = (project.databases.altars ?? []) as AltarRecord[];
  const filtered = useMemo(() => {
    return altars
      .filter((a) => {
        if (kindFilter === 'curse') return a.altar_kind === 'curse' || a.altar_kind === 'demon';
        if (kindFilter === 'blessing') return a.altar_kind === 'blessing' || a.altar_kind === 'goddess';
        return true;
      })
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  }, [altars, kindFilter]);

  const active = useMemo(() => {
    if (selectedId) {
      const hit = altars.find((a) => a.id === selectedId);
      if (hit) return hit;
    }
    return filtered[0] ?? altars[0] ?? null;
  }, [altars, filtered, selectedId]);

  const activeIssues = useMemo(() => {
    if (!active) return [];
    return validation.issues.filter(
      (i) => i.entity_id === active.id || i.path.includes(active.id)
    );
  }, [validation.issues, active]);

  const deleteImpact = useMemo(
    () => (deleteTargetId ? inspectDeleteImpact(project, [deleteTargetId]) : null),
    [project, deleteTargetId]
  );

  const patchActive = (patch: Partial<AltarRecord>, actionLabel?: string) => {
    if (!active) return;
    const next: AltarRecord = { ...active, ...patch, id: active.id };
    onCommitWorkbenchChange(
      (prev) => upsertDatabaseRecord(prev, 'altars', next).project,
      {
        label: actionLabel || `编辑祭坛「${next.name || next.id}」`,
        scope: 'database',
        coalesceKey: `altar_edit_${active.id}`,
      }
    );
  };

  const handleCreateFromPreset = (archetype?: Exclude<AltarArchetype, 'custom'>) => {
    let newId = '';
    onCommitWorkbenchChange(
      (prev) => {
        const base = createBlankRecordTemplate(prev, 'altars') as AltarRecord;
        const record = archetype ? applyCanonAltarPreset(base, archetype) : base;
        newId = record.id;
        return upsertDatabaseRecord(prev, 'altars', record).project;
      },
      {
        label: archetype ? `从设定骨架创建祭坛 (${archetype})` : '新建空白祭坛',
        scope: 'database',
      }
    );
    if (newId) {
      onSelectId(newId);
      onNotice(
        archetype
          ? `已按设定资料创建祭坛骨架 ${newId}（待定部分保留 null/tbd）`
          : `已创建空白祭坛 ${newId}`
      );
    }
  };

  const handleApplyPresetToCurrent = (archetype: Exclude<AltarArchetype, 'custom'>) => {
    if (!active) return;
    const updated = applyCanonAltarPreset(active, archetype);
    patchActive(updated, `套用祭坛预设骨架 (${archetype})`);
    onNotice(`已将「${updated.name}」的 4 阶与 8 条核心规则骨架填入当前祭坛`);
  };

  const handleClone = (id: string) => {
    let clonedId = '';
    onCommitWorkbenchChange(
      (prev) => {
        const res = cloneDatabaseRecord(prev, 'altars', id);
        if (!res) return prev;
        clonedId = res.cloned.id;
        return res.project;
      },
      { label: `复制祭坛 (${id})`, scope: 'database' }
    );
    if (clonedId) {
      onSelectId(clonedId);
      onNotice(`已复制祭坛生成 ${clonedId}`);
    }
  };

  const handleConfirmDelete = (cleanupReferences: boolean) => {
    if (!deleteTargetId) return;
    const target = deleteTargetId;
    onCommitWorkbenchChange(
      (prev) => deleteDatabaseRecords(prev, 'altars', [target], { cleanupReferences }).project,
      { label: `删除祭坛 ${target}`, scope: 'database' }
    );
    setDeleteTargetId(null);
    if (selectedId === target) onSelectId(null);
    onNotice(`已删除祭坛 ${target}`);
  };

  const tiersList: AltarTierConfig[] = useMemo(() => {
    if (!active) return DEFAULT_4_TIERS;
    const map = new Map((active.tiers ?? []).map((t) => [t.tier, t]));
    return ([1, 2, 3, 4] as const).map(
      (num) =>
        map.get(num) ?? {
          tier: num,
          effect_summary: '',
          effect_params: {},
          cost_summary: '',
          grant_buff_ids: [],
          effect_item_ids: [],
          duration_turns: null,
          status: 'tbd',
        }
    );
  }, [active]);

  const touchRules = active?.touch_rules ?? {
    globally_unique: true,
    independent_counter: true,
    clamp_at_tier_4: true,
    reset_on_reenter_pyramid: false,
    max_altar_effects_per_character_per_run: 1,
    duration_rule: 'tbd' as const,
    duration_turns: null,
    applicable_scope: 'tbd' as const,
    require_bypassable_path: true,
  };

  const leaveSettle = active?.on_leave_pyramid_settlement ?? {
    settle_mode: 'tbd' as const,
    remove_status_on_leave: true,
    reward_formula: '',
    settlement_notes: '',
  };

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      {/* Left Directory */}
      <aside className="w-72 shrink-0 border-r border-wb-border bg-wb-bar flex flex-col min-h-0">
        <div className="p-3 border-b border-wb-border space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-wb-ink-2">
              祭坛列表 ({altars.length})
            </span>
            <button
              type="button"
              onClick={() => handleCreateFromPreset()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新建祭坛</span>
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1 text-[11px]">
            {(
              [
                ['all', '全部'],
                ['curse', '诅咒祭坛'],
                ['blessing', '祝福祭坛'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setKindFilter(val)}
                className={`py-1 rounded border cursor-pointer ${
                  kindFilter === val
                    ? 'bg-wb-accent-soft border-wb-accent-border text-wb-accent-text'
                    : 'bg-wb-well border-wb-border text-wb-muted hover:text-wb-ink-strong'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Preset Skeleton Creator */}
        <div className="p-2.5 border-b border-wb-border bg-wb-well space-y-1.5">
          <div className="text-[11px] font-medium text-wb-muted">
            按设定资料快速创建 9 座祭坛骨架：
          </div>
          <div className="flex flex-wrap gap-1">
            {CANON_ALTAR_PRESETS.map((p) => (
              <button
                key={p.archetype}
                type="button"
                onClick={() => handleCreateFromPreset(p.archetype)}
                className={`px-1.5 py-0.5 rounded text-[11px] border cursor-pointer ${
                  p.altar_kind === 'curse'
                    ? 'border-wb-danger-border bg-wb-danger-soft text-wb-danger-text hover:bg-wb-danger-soft'
                    : 'border-wb-ok-border bg-wb-ok-soft text-wb-ok-text hover:bg-wb-ok-soft'
                }`}
                title={p.name_en}
              >
                +{p.name.replace('祭坛', '')}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-wb-border-subtle">
          {filtered.length === 0 ? (
            <div className="p-4 text-xs text-wb-dim">
              当前筛选下暂无祭坛，可直接点击上方 9 座预设按钮或「新建祭坛」。
            </div>
          ) : (
            filtered.map((alt) => {
              const isSelected = active?.id === alt.id;
              const isCurse = alt.altar_kind === 'curse' || alt.altar_kind === 'demon';
              return (
                <button
                  key={alt.id}
                  type="button"
                  onClick={() => onSelectId(alt.id)}
                  className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer ${
                    isSelected ? 'bg-wb-accent-soft border-l-2 border-wb-accent-border' : 'hover:bg-wb-hover'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-wb-ink truncate flex items-center gap-1.5">
                      {isCurse ? (
                        <Flame className="w-3.5 h-3.5 text-wb-danger-text shrink-0" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-wb-ok-text shrink-0" />
                      )}
                      <span>{alt.name || '（未命名祭坛）'}</span>
                    </span>
                    <span className="text-[10px] font-mono-tabular text-wb-accent-text shrink-0">
                      {alt.id}
                    </span>
                  </div>
                  <div className="text-[11px] text-wb-muted mt-0.5 flex items-center justify-between">
                    <span>
                      {alt.altar_kind || 'blessing'} · {alt.altar_archetype || 'custom'}
                    </span>
                    <span className="font-mono-tabular text-wb-dim">
                      {(alt.tiers ?? []).length} 阶
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Editor */}
      <div className="flex-1 min-w-0 overflow-y-auto p-5 space-y-5">
        {!active ? (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-3 text-wb-muted">
            <Flame className="w-8 h-8 text-wb-accent-text" />
            <div className="text-sm font-medium text-wb-ink-2">
              尚未选择或创建祭坛
            </div>
            <p className="text-xs max-w-md">
              支持诅咒祭坛（抹名/断供/混沌/日蚀/执行）与祝福祭坛（秩序/丰饶/晨曦/守护）的 1~4 阶配置、触碰计数规则、离塔结算与绕行路径校验。
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-wb-border">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-mono-tabular px-2 py-0.5 rounded bg-wb-accent-soft border border-wb-accent-border text-wb-accent-text">
                    {active.id}
                  </span>
                  <h2 className="text-base font-semibold text-wb-ink-strong">
                    {active.name || '（未命名祭坛）'}
                  </h2>
                </div>
                <p className="text-xs text-wb-muted">
                  支持套用设定资料骨架后按实际设计微调，未定参数保持 null/tbd
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) {
                      handleApplyPresetToCurrent(
                        e.target.value as Exclude<AltarArchetype, 'custom'>
                      );
                    }
                  }}
                  className="px-2.5 py-1.5 rounded border border-wb-accent-border bg-wb-accent-soft text-xs text-wb-accent-text cursor-pointer"
                >
                  <option value="">套用规范祭坛骨架...</option>
                  {CANON_ALTAR_PRESETS.map((p) => (
                    <option key={p.archetype} value={p.archetype}>
                      [{p.altar_kind === 'curse' ? '诅咒' : '祝福'}] {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleClone(active.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-xs text-wb-ink-2 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>复制</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTargetId(active.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-wb-danger-border bg-wb-danger-soft hover:bg-wb-danger-soft text-xs text-wb-danger-text cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>删除</span>
                </button>
              </div>
            </div>

            {activeIssues.length > 0 && (
              <div className="p-3 rounded-lg border border-wb-danger-border bg-wb-danger-soft text-xs space-y-1">
                <div className="font-semibold text-wb-danger-text flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>祭坛规则与路径校验 ({activeIssues.length})</span>
                </div>
                {activeIssues.map((iss) => (
                  <div key={iss.id} className="text-wb-danger-text">
                    [{iss.severity}] {iss.title} — {iss.detail}
                  </div>
                ))}
              </div>
            )}

            {/* Base Metadata + Archetype */}
            <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
              <div className="grid grid-cols-1 @[640px]:grid-cols-4 gap-3">
                <label className="space-y-1 block">
                  <span className="text-wb-muted">祭坛名称</span>
                  <input
                    type="text"
                    value={active.name}
                    onChange={(e) => patchActive({ name: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-wb-muted">祭坛分类 (altar_kind)</span>
                  <select
                    value={active.altar_kind || 'blessing'}
                    onChange={(e) =>
                      patchActive({
                        altar_kind: e.target.value as AltarRecord['altar_kind'],
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                  >
                    <option value="curse">诅咒祭坛 (curse)</option>
                    <option value="blessing">祝福祭坛 (blessing)</option>
                    <option value="demon">恶魔祭坛 (legacy demon)</option>
                    <option value="goddess">女神祭坛 (legacy goddess)</option>
                    <option value="other">其他 (other)</option>
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-wb-muted">祭坛原型 (archetype)</span>
                  <select
                    value={active.altar_archetype || 'custom'}
                    onChange={(e) =>
                      patchActive({
                        altar_archetype: e.target.value as AltarArchetype,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                  >
                    <option value="custom">自定义 (custom)</option>
                    <option value="ren">抹名祭坛 (Ren)</option>
                    <option value="ka">断供祭坛 (Ka)</option>
                    <option value="isfet">混沌祭坛 (Isfet)</option>
                    <option value="apep">日蚀祭坛 (Apep)</option>
                    <option value="texts">执行祭坛 (Texts)</option>
                    <option value="maat">秩序祭坛 (Maat)</option>
                    <option value="hapi">丰饶祭坛 (Hapi)</option>
                    <option value="khepri">晨曦祭坛 (Khepri)</option>
                    <option value="bastet">守护祭坛 (Bastet)</option>
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-wb-muted">定稿状态</span>
                  <select
                    value={active.draft_status || 'draft'}
                    onChange={(e) =>
                      patchActive({ draft_status: e.target.value as 'draft' | 'confirmed' })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                  >
                    <option value="draft">草稿 (draft)</option>
                    <option value="confirmed">已确定 (confirmed)</option>
                  </select>
                </label>
              </div>
              <label className="space-y-1 block">
                <span className="text-wb-muted">祭坛背景与效果综述</span>
                <textarea
                  rows={2}
                  value={active.description ?? ''}
                  onChange={(e) => patchActive({ description: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                />
              </label>
            </section>

            {/* 8 Core Rules Configuration */}
            <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
              <div className="font-semibold text-wb-ink-2">
                祭坛 8 条核心系统规则配置 (touch_rules & on_leave_pyramid_settlement)
              </div>
              <div className="grid grid-cols-1 @[640px]:grid-cols-2 @[1024px]:grid-cols-3 gap-2.5">
                <label className="flex items-center gap-2 p-2 rounded bg-wb-well border border-wb-border cursor-pointer">
                  <input
                    type="checkbox"
                    checked={touchRules.globally_unique}
                    onChange={(e) =>
                      patchActive({
                        touch_rules: { ...touchRules, globally_unique: e.target.checked },
                      })
                    }
                  />
                  <span>规则1: 全局唯一且位置固定</span>
                </label>
                <label className="flex items-center gap-2 p-2 rounded bg-wb-well border border-wb-border cursor-pointer">
                  <input
                    type="checkbox"
                    checked={touchRules.independent_counter}
                    onChange={(e) =>
                      patchActive({
                        touch_rules: { ...touchRules, independent_counter: e.target.checked },
                      })
                    }
                  />
                  <span>规则2: 各祭坛独立累计触碰次数</span>
                </label>
                <label className="flex items-center gap-2 p-2 rounded bg-wb-well border border-wb-border cursor-pointer">
                  <input
                    type="checkbox"
                    checked={touchRules.clamp_at_tier_4}
                    onChange={(e) =>
                      patchActive({
                        touch_rules: { ...touchRules, clamp_at_tier_4: e.target.checked },
                      })
                    }
                  />
                  <span>规则3&4: 1/2/3/≥4 次对应 1~4 阶封顶</span>
                </label>
                <label className="flex items-center gap-2 p-2 rounded bg-wb-well border border-wb-border cursor-pointer">
                  <input
                    type="checkbox"
                    checked={touchRules.reset_on_reenter_pyramid}
                    onChange={(e) =>
                      patchActive({
                        touch_rules: {
                          ...touchRules,
                          reset_on_reenter_pyramid: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>规则5: 重进金字塔是否重置（应为否）</span>
                </label>
                <label className="flex items-center gap-2 p-2 rounded bg-wb-well border border-wb-border cursor-pointer">
                  <input
                    type="checkbox"
                    checked={touchRules.require_bypassable_path}
                    onChange={(e) =>
                      patchActive({
                        touch_rules: {
                          ...touchRules,
                          require_bypassable_path: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>规则8: 禁止堵路，强制可绕行校验</span>
                </label>
                <NullableNumberInput
                  label="规则6: 单角色单次上限 (标准=1)"
                  value={touchRules.max_altar_effects_per_character_per_run}
                  onChange={(v) =>
                    patchActive({
                      touch_rules: {
                        ...touchRules,
                        max_altar_effects_per_character_per_run: v,
                      },
                    })
                  }
                />
              </div>

              <div className="grid grid-cols-1 @[640px]:grid-cols-3 gap-2.5">
                <label className="space-y-1 block">
                  <span className="text-wb-muted">持续时间规则 (duration_rule)</span>
                  <select
                    value={touchRules.duration_rule}
                    onChange={(e) =>
                      patchActive({
                        touch_rules: {
                          ...touchRules,
                          duration_rule: e.target.value as AltarRecord['touch_rules'] extends infer T
                            ? T extends { duration_rule: infer D }
                              ? D
                              : never
                            : never,
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                  >
                    <option value="until_leave_pyramid">直至离开金字塔 (until_leave_pyramid)</option>
                    <option value="fixed_turns">固定回合数 (fixed_turns)</option>
                    <option value="instant">即时结算 (instant)</option>
                    <option value="tbd">待定 (tbd)</option>
                  </select>
                </label>
                <NullableNumberInput
                  label="固定回合数 (如 12)"
                  value={touchRules.duration_turns}
                  onChange={(v) =>
                    patchActive({
                      touch_rules: { ...touchRules, duration_turns: v },
                    })
                  }
                />
                <label className="space-y-1 block">
                  <span className="text-wb-muted">作用范围 (applicable_scope)</span>
                  <select
                    value={touchRules.applicable_scope}
                    onChange={(e) =>
                      patchActive({
                        touch_rules: {
                          ...touchRules,
                          applicable_scope: e.target.value as 'single_character' | 'whole_party' | 'equipped_item' | 'tbd',
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                  >
                    <option value="single_character">单个触发角色 (single_character)</option>
                    <option value="whole_party">全队生效 (whole_party)</option>
                    <option value="equipped_item">指定已穿戴装备 (equipped_item)</option>
                    <option value="tbd">待定 (tbd)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 @[640px]:grid-cols-3 gap-2.5 pt-1 border-t border-wb-border">
                <label className="space-y-1 block">
                  <span className="text-wb-muted">规则7: 离开金字塔结算模式</span>
                  <select
                    value={leaveSettle.settle_mode}
                    onChange={(e) =>
                      patchActive({
                        on_leave_pyramid_settlement: {
                          ...leaveSettle,
                          settle_mode: e.target.value as typeof leaveSettle.settle_mode,
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                  >
                    <option value="none">无离塔结算 (none)</option>
                    <option value="remove_only">离塔解除状态 (remove_only)</option>
                    <option value="grant_pyramid_bonus">结算金字塔额外收益 (grant_pyramid_bonus)</option>
                    <option value="convert_recorded_equipment">结算记录装备成长 (convert_recorded_equipment)</option>
                    <option value="custom">自定义 (custom)</option>
                    <option value="tbd">待定 (tbd)</option>
                  </select>
                </label>
                <label className="space-y-1 block @[640px]:col-span-2">
                  <span className="text-wb-muted">离塔结算公式与说明</span>
                  <input
                    type="text"
                    value={leaveSettle.settlement_notes ?? ''}
                    onChange={(e) =>
                      patchActive({
                        on_leave_pyramid_settlement: {
                          ...leaveSettle,
                          settlement_notes: e.target.value,
                        },
                      })
                    }
                    placeholder="如 离开金字塔时解除状态并按阶梯发放对应收益..."
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                  />
                </label>
              </div>
            </section>

            {/* 4-Tier Matrix Editor */}
            <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
              <div className="font-semibold text-wb-ink-2">
                4 阶梯配置矩阵（第 1 / 2 / 3 / ≥4 次触碰）
              </div>
              <div className="space-y-3">
                {tiersList.map((t) => {
                  const updateTier = (patch: Partial<AltarTierConfig>) => {
                    const nextTiers = tiersList.map((row) =>
                      row.tier === t.tier ? { ...row, ...patch } : row
                    );
                    patchActive({ tiers: nextTiers });
                  };
                  return (
                    <div
                      key={t.tier}
                      className="p-3 rounded-lg bg-wb-well border border-wb-border space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-wb-accent-text font-mono-tabular">
                          Tier {t.tier} · {t.tier < 4 ? `第 ${t.tier} 次触碰` : '第 4 次及以上触碰 (封顶)'}
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            value={t.status || 'tbd'}
                            onChange={(e) =>
                              updateTier({ status: e.target.value as 'confirmed' | 'tbd' })
                            }
                            className="px-2 py-1 rounded bg-wb-panel border border-wb-border text-[11px] text-wb-ink-2"
                          >
                            <option value="confirmed">数值已确定</option>
                            <option value="tbd">含待定(TBD)</option>
                          </select>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-2.5">
                        <label className="space-y-1 block">
                          <span className="text-wb-muted">阶梯效果摘要 (effect_summary)</span>
                          <input
                            type="text"
                            value={t.effect_summary}
                            onChange={(e) => updateTier({ effect_summary: e.target.value })}
                            placeholder="如 战斗经验 +30% / 全队视野 -1..."
                            className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-wb-muted">阶梯代价摘要 (cost_summary)</span>
                          <input
                            type="text"
                            value={t.cost_summary ?? ''}
                            onChange={(e) => updateTier({ cost_summary: e.target.value })}
                            placeholder="如 全队金币 -5% / 装备全属性 -10%..."
                            className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-2.5">
                        <IdReferencePicker
                          label="本阶梯授予 Buff"
                          project={project}
                          allowedCollections={['buffs']}
                          multiple
                          value={t.grant_buff_ids}
                          onChange={(v) =>
                            updateTier({ grant_buff_ids: Array.isArray(v) ? v : [] })
                          }
                          onJumpToEntity={onJumpToEntity}
                        />
                        <IdReferencePicker
                          label="本阶梯关联物品"
                          project={project}
                          allowedCollections={['items', 'equipments', 'materials']}
                          multiple
                          value={t.effect_item_ids}
                          onChange={(v) =>
                            updateTier({ effect_item_ids: Array.isArray(v) ? v : [] })
                          }
                          onJumpToEntity={onJumpToEntity}
                        />
                      </div>
                      <KeyValueMapEditor
                        title={`Tier ${t.tier} 结构化参数 (effect_params，待定填 null)`}
                        mapValue={t.effect_params}
                        onChange={(next) =>
                          updateTier({
                            effect_params: next as Record<string, number | string | boolean | null>,
                          })
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Map Placement & Cross-References */}
            <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-wb-ink-2">
                  地图固定放置点与可绕行检测坐标 (map_positions)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const firstFloor = project.map.floors[0];
                    if (!firstFloor) return;
                    const nextPos = [
                      ...(active.map_positions ?? []),
                      { floor_id: firstFloor.floor_id, row: 1, col: 1 },
                    ];
                    const nextFloorIds = Array.from(
                      new Set([...(active.floor_ids ?? []), firstFloor.floor_id])
                    );
                    patchActive({ map_positions: nextPos, floor_ids: nextFloorIds });
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong border border-wb-border text-wb-ink-2 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>添加固定坐标</span>
                </button>
              </div>
              {(active.map_positions ?? []).map((pos, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={pos.floor_id}
                    onChange={(e) => {
                      const next = (active.map_positions ?? []).map((p, i) =>
                        i === idx ? { ...p, floor_id: e.target.value } : p
                      );
                      patchActive({ map_positions: next });
                    }}
                    className="col-span-5 px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                  >
                    {project.map.floors.map((f) => (
                      <option key={f.floor_id} value={f.floor_id}>
                        {formatFloorTag(f.floor_level)} · {f.floor_name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={pos.row}
                    onChange={(e) => {
                      const next = (active.map_positions ?? []).map((p, i) =>
                        i === idx ? { ...p, row: Number(e.target.value) || 0 } : p
                      );
                      patchActive({ map_positions: next });
                    }}
                    className="col-span-2 px-2 py-1.5 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
                    placeholder="行"
                  />
                  <input
                    type="number"
                    value={pos.col}
                    onChange={(e) => {
                      const next = (active.map_positions ?? []).map((p, i) =>
                        i === idx ? { ...p, col: Number(e.target.value) || 0 } : p
                      );
                      patchActive({ map_positions: next });
                    }}
                    className="col-span-2 px-2 py-1.5 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
                    placeholder="列"
                  />
                  <button
                    type="button"
                    onClick={() => onJumpToMapFloor(pos.floor_id)}
                    className="col-span-2 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded border border-wb-border text-wb-accent-text hover:bg-wb-hover cursor-pointer"
                  >
                    <span>看图</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchActive({
                        map_positions: (active.map_positions ?? []).filter((_, i) => i !== idx),
                      })
                    }
                    className="col-span-1 flex justify-center text-wb-dim hover:text-wb-danger-text cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3 pt-2">
                <IdReferencePicker
                  label="祭坛常驻关联 Buff (grant_buff_ids)"
                  project={project}
                  allowedCollections={['buffs']}
                  multiple
                  value={active.grant_buff_ids}
                  onChange={(v) => patchActive({ grant_buff_ids: Array.isArray(v) ? v : [] })}
                  onJumpToEntity={onJumpToEntity}
                />
                <IdReferencePicker
                  label="执行祭坛关联装备样本 (recorded_equipment_id)"
                  project={project}
                  allowedCollections={['equipments']}
                  multiple={false}
                  value={active.recorded_equipment_id}
                  onChange={(v) => patchActive({ recorded_equipment_id: String(v) })}
                  onJumpToEntity={onJumpToEntity}
                />
              </div>
              <FloorReferencePicker
                label="涉及楼层列表 (floor_ids)"
                project={project}
                value={active.floor_ids}
                onChange={(next) => patchActive({ floor_ids: next })}
              />
            </section>
          </>
        )}
      </div>

      {deleteTargetId && deleteImpact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-wb-backdrop p-4">
          <div className="w-full max-w-md rounded-xl border border-wb-border-strong bg-wb-panel p-5 space-y-4 text-xs">
            <h3 className="text-sm font-semibold text-wb-ink-strong">
              确认删除祭坛「{deleteTargetId}」？
            </h3>
            {deleteImpact.references.length > 0 ? (
              <div className="p-3 rounded bg-wb-accent-soft border border-wb-accent-border text-wb-accent-text space-y-1 max-h-40 overflow-y-auto">
                <div>当前有 {deleteImpact.references.length} 处对象引用了该祭坛：</div>
                {deleteImpact.references.map((r, idx) => (
                  <div key={idx}>
                    · [{r.sourceCollectionLabel}] {r.sourceName} ({r.sourceId}) · {r.field}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-wb-muted">未检测到其他对象引用此祭坛。</div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetId(null)}
                className="px-3 py-1.5 rounded border border-wb-border-strong text-wb-ink-3 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDelete(true)}
                className="px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
