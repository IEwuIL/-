import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  ExternalLink,
  MapPin,
  Plus,
  Shield,
  Swords,
  Trash2,
} from 'lucide-react';
import {
  analyzeEncounterStats,
  cloneDatabaseRecord,
  createBlankRecordTemplate,
  CthulhuAbyssProject,
  deleteDatabaseRecords,
  EncounterAllySlot,
  EncounterEnemySlot,
  EncounterRecord,
  HistoryChangeMeta,
  inspectDeleteImpact,
  LootPoolEntry,
  NumericRangeStats,
  upsertDatabaseRecord,
  WorkbenchDatabaseCollectionKey,
  WorkbenchValidationReport,
} from '../workbench';
import { formatFloorTag } from '../schema/defaultProject';
import {
  IdReferencePicker,
  KeyValueMapEditor,
  NullableNumberInput,
  StringListInput,
} from './DatabaseFieldWidgets';

interface EncounterDesignerPanelProps {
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

function fmtRange(r: NumericRangeStats): string {
  if (r.knownCount === 0) return '待定';
  const suffix = r.knownCount < r.totalCount ? ` (${r.knownCount}/${r.totalCount})` : '';
  return `${r.min} ~ ${r.max} (均 ${r.avg})${suffix}`;
}

export const EncounterDesignerPanel: React.FC<EncounterDesignerPanelProps> = ({
  project,
  validation,
  selectedId,
  onSelectId,
  onCommitWorkbenchChange,
  onJumpToEntity,
  onJumpToMapFloor,
  onNotice,
}) => {
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<string>('all');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const encounters = (project.databases.encounters ?? []) as EncounterRecord[];
  const characters = project.databases.characters ?? [];
  const monsters = project.databases.monsters ?? [];
  const allItemCandidates = useMemo(
    () => [
      ...(project.databases.items ?? []).map((x) => ({ col: '道具', id: x.id, name: x.name || x.id })),
      ...(project.databases.equipments ?? []).map((x) => ({ col: '装备', id: x.id, name: x.name || x.id })),
      ...(project.databases.materials ?? []).map((x) => ({ col: '材料', id: x.id, name: x.name || x.id })),
    ],
    [project.databases.items, project.databases.equipments, project.databases.materials]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return encounters
      .filter((e) => {
        if (kindFilter !== 'all' && (e.encounter_kind || 'normal') !== kindFilter) return false;
        if (q) {
          const text = `${e.id} ${e.name} ${e.name_en || ''} ${e.map_location?.region || ''}`.toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  }, [encounters, search, kindFilter]);

  const active = useMemo(() => {
    if (selectedId) {
      const hit = encounters.find((e) => e.id === selectedId);
      if (hit) return hit;
    }
    return filtered[0] ?? encounters[0] ?? null;
  }, [encounters, filtered, selectedId]);

  const stats = useMemo(
    () => (active ? analyzeEncounterStats(project, active) : null),
    [project, active]
  );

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

  const patchActive = (patch: Partial<EncounterRecord>, actionLabel?: string) => {
    if (!active) return;
    const next: EncounterRecord = { ...active, ...patch, id: active.id };
    onCommitWorkbenchChange(
      (prev) => upsertDatabaseRecord(prev, 'encounters', next).project,
      {
        label: actionLabel || `编辑战斗遭遇「${next.name || next.id}」`,
        scope: 'database',
        coalesceKey: `enc_edit_${active.id}`,
      }
    );
  };

  const handleCreate = () => {
    let newId = '';
    onCommitWorkbenchChange(
      (prev) => {
        const tpl = createBlankRecordTemplate(prev, 'encounters') as EncounterRecord;
        newId = tpl.id;
        return upsertDatabaseRecord(prev, 'encounters', tpl).project;
      },
      { label: '新建战斗遭遇草稿', scope: 'database' }
    );
    if (newId) {
      onSelectId(newId);
      onNotice(`已新建战斗遭遇 ${newId}（未填项保持待定）`);
    }
  };

  const handleClone = (id: string) => {
    let clonedId = '';
    onCommitWorkbenchChange(
      (prev) => {
        const res = cloneDatabaseRecord(prev, 'encounters', id);
        if (!res) return prev;
        clonedId = res.cloned.id;
        return res.project;
      },
      { label: `复制战斗遭遇 (${id})`, scope: 'database' }
    );
    if (clonedId) {
      onSelectId(clonedId);
      onNotice(`已复制遭遇生成 ${clonedId}`);
    }
  };

  const handleConfirmDelete = (cleanupReferences: boolean) => {
    if (!deleteTargetId) return;
    const target = deleteTargetId;
    onCommitWorkbenchChange(
      (prev) => deleteDatabaseRecords(prev, 'encounters', [target], { cleanupReferences }).project,
      { label: `删除战斗遭遇 ${target}`, scope: 'database' }
    );
    setDeleteTargetId(null);
    if (selectedId === target) onSelectId(null);
    onNotice(`已删除战斗遭遇 ${target}`);
  };

  const addAllySlot = () => {
    if (!active) return;
    const current = active.ally_slots ?? [];
    if (current.length >= 4) {
      onNotice('我方出战编队上限为 4 人');
      return;
    }
    const nextIdx = current.length + 1;
    const slot: EncounterAllySlot = {
      slot_index: nextIdx,
      formation_row: nextIdx <= 2 ? 'front' : 'back',
      formation_col: ((nextIdx - 1) % 2) + 1,
      character_id: characters[0]?.id ?? '',
      initial_hp: null,
      initial_pp: null,
      initial_sanity: null,
      initial_buff_ids: [],
    };
    patchActive({ ally_slots: [...current, slot] }, '添加我方出战站位');
  };

  const addEnemySlot = () => {
    if (!active) return;
    const current = active.enemy_slots ?? [];
    const nextIdx = current.length + 1;
    const slot: EncounterEnemySlot = {
      slot_index: nextIdx,
      formation_row: nextIdx <= 2 ? 'front' : 'back',
      formation_col: ((nextIdx - 1) % 2) + 1,
      monster_id: monsters[0]?.id ?? '',
      count: 1,
      initial_buff_ids: [],
      hp_override: null,
      atk_override: null,
    };
    patchActive({ enemy_slots: [...current, slot] }, '添加敌方怪物站位');
  };

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      {/* Left Directory */}
      <aside className="w-72 shrink-0 border-r border-wb-border bg-wb-bar flex flex-col min-h-0">
        <div className="p-3 border-b border-wb-border space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-wb-ink-2">
              固定战斗遭遇 ({encounters.length})
            </span>
            <button
              type="button"
              onClick={handleCreate}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新增遭遇</span>
            </button>
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索 ID / 名称 / 区域..."
            className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-xs text-wb-ink"
          />
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value)}
            className="w-full px-2 py-1 rounded bg-wb-well border border-wb-border text-xs text-wb-ink-2"
          >
            <option value="all">全部遭遇类型</option>
            <option value="normal">常规遭遇 (normal)</option>
            <option value="elite">精英遭遇 (elite)</option>
            <option value="boss">Boss 战 (boss)</option>
            <option value="ambush">伏击战 (ambush)</option>
            <option value="event">事件战 (event)</option>
          </select>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-wb-border-subtle">
          {filtered.length === 0 ? (
            <div className="p-4 text-xs text-wb-dim">
              暂无战斗遭遇数据，点击右上角「新增遭遇」创建第一场固定遭遇。
            </div>
          ) : (
            filtered.map((enc) => {
              const isSelected = active?.id === enc.id;
              const enemyCount = (enc.enemy_slots ?? []).reduce(
                (acc, s) => acc + (typeof s.count === 'number' && s.count > 0 ? s.count : 1),
                0
              );
              return (
                <button
                  key={enc.id}
                  type="button"
                  onClick={() => onSelectId(enc.id)}
                  className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer ${
                    isSelected ? 'bg-wb-accent-soft border-l-2 border-wb-accent-border' : 'hover:bg-wb-hover'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-wb-ink truncate">
                      {enc.name || '（未命名遭遇）'}
                    </span>
                    <span className="text-[10px] font-mono-tabular text-wb-accent-text shrink-0">
                      {enc.id}
                    </span>
                  </div>
                  <div className="text-[11px] text-wb-muted mt-0.5 flex items-center justify-between">
                    <span>
                      {enc.encounter_kind || 'normal'} · {(enc.ally_slots ?? []).length}友 vs {enemyCount}敌
                    </span>
                    {enc.map_location?.floor_id && (
                      <span className="font-mono-tabular text-wb-dim">
                        {enc.map_location.floor_id}
                      </span>
                    )}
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
            <Swords className="w-8 h-8 text-wb-accent-text" />
            <div className="text-sm font-medium text-wb-ink-2">
              尚未创建战斗遭遇
            </div>
            <p className="text-xs max-w-md text-wb-muted">
              在这里配置固定遭遇的地图触发位置、4 人我方小队与敌方阵型站位、战斗规则、胜利掉落，并实时查看基于结构化字段的辅助统计。
            </p>
            <button
              type="button"
              onClick={handleCreate}
              className="px-4 py-2 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg text-xs font-semibold cursor-pointer"
            >
              创建第一场战斗遭遇
            </button>
          </div>
        ) : (
          <>
            {/* Header & Actions */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-wb-border">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-mono-tabular px-2 py-0.5 rounded bg-wb-accent-soft border border-wb-accent-border text-wb-accent-text">
                    {active.id}
                  </span>
                  <h2 className="text-base font-semibold text-wb-ink-strong">
                    {active.name || '（未命名战斗遭遇）'}
                  </h2>
                  <span className="text-[11px] text-wb-muted">
                    [{active.draft_status === 'confirmed' ? '已定稿' : '草稿'}]
                  </span>
                </div>
                <p className="text-xs text-wb-muted">
                  地图世界坐标与战内编队站位严格分离 · 不含自动战斗模拟
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleClone(active.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-xs text-wb-ink-2 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>复制遭遇</span>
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
              <div className="p-3 rounded-lg border border-wb-accent-border bg-wb-accent-soft text-xs space-y-1">
                <div className="font-semibold text-wb-accent-text flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>校验提示 ({activeIssues.length})</span>
                </div>
                {activeIssues.map((iss) => (
                  <div key={iss.id} className="text-wb-ink">
                    [{iss.severity}] {iss.title} — {iss.detail}
                  </div>
                ))}
              </div>
            )}

            {/* Base Metadata + Map Placement (Separated from internal battle positions) */}
            <div className="grid grid-cols-1 @[1240px]:grid-cols-2 gap-4">
              <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
                <div className="font-semibold text-wb-ink-2">基础信息</div>
                <div className="grid grid-cols-1 @[640px]:grid-cols-3 gap-2.5">
                  <label className="space-y-1 block">
                    <span className="text-wb-muted">遭遇名称</span>
                    <input
                      type="text"
                      value={active.name}
                      onChange={(e) => patchActive({ name: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-wb-muted">遭遇类型</span>
                    <select
                      value={active.encounter_kind || 'normal'}
                      onChange={(e) =>
                        patchActive({
                          encounter_kind: e.target.value as EncounterRecord['encounter_kind'],
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                    >
                      <option value="normal">常规遭遇 (normal)</option>
                      <option value="elite">精英遭遇 (elite)</option>
                      <option value="boss">Boss 战 (boss)</option>
                      <option value="ambush">伏击遭遇 (ambush)</option>
                      <option value="event">剧情战 (event)</option>
                      <option value="other">其他 (other)</option>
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
                  <span className="text-wb-muted">设计背景与意图说明</span>
                  <textarea
                    rows={2}
                    value={active.description ?? ''}
                    onChange={(e) => patchActive({ description: e.target.value })}
                    placeholder="遭遇发生背景、机制设计意图..."
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                  />
                </label>
              </section>

              <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-wb-ink-2 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-wb-accent-text" />
                    <span>地图世界触发位置（与战内站位独立）</span>
                  </span>
                  {active.map_location?.floor_id && (
                    <button
                      type="button"
                      onClick={() => onJumpToMapFloor(active.map_location!.floor_id!)}
                      className="inline-flex items-center gap-1 text-[11px] text-wb-accent-text hover:underline cursor-pointer"
                    >
                      <span>去地图编辑器查看楼层</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 @[640px]:grid-cols-4 gap-2.5">
                  <label className="space-y-1 block col-span-2">
                    <span className="text-wb-muted">所在楼层</span>
                    <select
                      value={active.map_location?.floor_id ?? ''}
                      onChange={(e) => {
                        const fid = e.target.value;
                        const nextFloorIds = fid
                          ? Array.from(new Set([...(active.floor_ids ?? []), fid]))
                          : active.floor_ids ?? [];
                        patchActive({
                          floor_ids: nextFloorIds,
                          map_location: {
                            ...(active.map_location ?? {}),
                            floor_id: fid,
                          },
                        });
                      }}
                      className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                    >
                      <option value="">（未指定楼层）</option>
                      {project.map.floors.map((f) => (
                        <option key={f.floor_id} value={f.floor_id}>
                          {formatFloorTag(f.floor_level)} · {f.floor_name} ({f.floor_id})
                        </option>
                      ))}
                    </select>
                  </label>
                  <NullableNumberInput
                    label="网格行 (row)"
                    value={active.map_location?.cell_coord?.row ?? null}
                    onChange={(r) =>
                      patchActive({
                        map_location: {
                          ...(active.map_location ?? {}),
                          cell_coord:
                            r === null && active.map_location?.cell_coord?.col == null
                              ? null
                              : {
                                  row: r ?? 0,
                                  col: active.map_location?.cell_coord?.col ?? 0,
                                },
                        },
                      })
                    }
                  />
                  <NullableNumberInput
                    label="网格列 (col)"
                    value={active.map_location?.cell_coord?.col ?? null}
                    onChange={(c) =>
                      patchActive({
                        map_location: {
                          ...(active.map_location ?? {}),
                          cell_coord:
                            c === null && active.map_location?.cell_coord?.row == null
                              ? null
                              : {
                                  row: active.map_location?.cell_coord?.row ?? 0,
                                  col: c ?? 0,
                                },
                        },
                      })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1 block">
                    <span className="text-wb-muted">触发方式</span>
                    <select
                      value={active.map_location?.trigger_type || 'step_on'}
                      onChange={(e) =>
                        patchActive({
                          map_location: {
                            ...(active.map_location ?? {}),
                            trigger_type: e.target.value,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                    >
                      <option value="step_on">踩中格位触发 (step_on)</option>
                      <option value="interact">交互/对话触发 (interact)</option>
                      <option value="boss_room">Boss 房间进入 (boss_room)</option>
                      <option value="ambush">暗雷/伏击 (ambush)</option>
                      <option value="scripted">剧情脚本触发 (scripted)</option>
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-wb-muted">所属区域备注</span>
                    <input
                      type="text"
                      value={active.map_location?.region ?? ''}
                      onChange={(e) =>
                        patchActive({
                          map_location: {
                            ...(active.map_location ?? {}),
                            region: e.target.value,
                          },
                        })
                      }
                      placeholder="如 中层墓室 / 王座厅"
                      className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                    />
                  </label>
                </div>
              </section>
            </div>

            {/* Visual Battlefield Formation Preview (Static schematic, not a simulator) */}
            <section className="p-4 rounded-lg border border-wb-border bg-wb-bar space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-wb-ink-2 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-wb-info-text" />
                  <span>战斗内阵型与出战单位配置预览（我方最多 4 人 vs 敌方怪物组）</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={addAllySlot}
                    disabled={(active.ally_slots ?? []).length >= 4}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-wb-info-border bg-wb-info-soft hover:bg-wb-info-soft disabled:opacity-40 text-xs text-wb-info-text cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>加入我方站位 ({(active.ally_slots ?? []).length}/4)</span>
                  </button>
                  <button
                    type="button"
                    onClick={addEnemySlot}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-wb-danger-border bg-wb-danger-soft hover:bg-wb-danger-soft text-xs text-wb-danger-text cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>加入敌方怪物组</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 @[1024px]:grid-cols-2 gap-4">
                {/* Ally Side */}
                <div className="p-3 rounded-lg bg-wb-well border border-wb-info-border space-y-2.5">
                  <div className="text-xs font-semibold text-wb-info-text flex items-center justify-between">
                    <span>我方出战小队 ({(active.ally_slots ?? []).length}/4)</span>
                    <span className="text-[11px] font-normal text-wb-muted">引用 characters 表</span>
                  </div>
                  {(active.ally_slots ?? []).length === 0 ? (
                    <div className="p-3 text-xs text-wb-dim border border-dashed border-wb-border rounded">
                      暂未配置我方出战角色。点击上方「加入我方站位」添加（最多 4 名）。
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(active.ally_slots ?? []).map((slot, idx) => {
                        const ch = characters.find((c) => c.id === slot.character_id);
                        return (
                          <div
                            key={idx}
                            className="p-2.5 rounded border border-wb-border bg-wb-panel space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono-tabular text-[11px] text-wb-info-text">
                                站位 #{slot.slot_index}
                              </span>
                              <div className="flex items-center gap-2">
                                {ch && (
                                  <button
                                    type="button"
                                    onClick={() => onJumpToEntity('characters', ch.id)}
                                    className="text-[11px] text-wb-accent-text hover:underline cursor-pointer"
                                  >
                                    查看角色
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchActive({
                                      ally_slots: (active.ally_slots ?? []).filter((_, i) => i !== idx),
                                    })
                                  }
                                  className="text-wb-dim hover:text-wb-danger-text cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 @[640px]:grid-cols-3 gap-2">
                              <select
                                value={slot.character_id}
                                onChange={(e) => {
                                  const next = (active.ally_slots ?? []).map((s, i) =>
                                    i === idx ? { ...s, character_id: e.target.value } : s
                                  );
                                  patchActive({ ally_slots: next });
                                }}
                                className="@[640px]:col-span-2 px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink"
                              >
                                <option value="">选择我方角色...</option>
                                {characters.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name || c.id} ({c.id})
                                  </option>
                                ))}
                              </select>
                              <select
                                value={slot.formation_row || 'front'}
                                onChange={(e) => {
                                  const next = (active.ally_slots ?? []).map((s, i) =>
                                    i === idx ? { ...s, formation_row: e.target.value } : s
                                  );
                                  patchActive({ ally_slots: next });
                                }}
                                className="px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink"
                              >
                                <option value="front">前排 (front)</option>
                                <option value="back">后排 (back)</option>
                              </select>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <NullableNumberInput
                                label="初始 HP 覆盖"
                                value={slot.initial_hp}
                                onChange={(v) => {
                                  const next = (active.ally_slots ?? []).map((s, i) =>
                                    i === idx ? { ...s, initial_hp: v } : s
                                  );
                                  patchActive({ ally_slots: next });
                                }}
                              />
                              <NullableNumberInput
                                label="初始 PP 覆盖"
                                value={slot.initial_pp}
                                onChange={(v) => {
                                  const next = (active.ally_slots ?? []).map((s, i) =>
                                    i === idx ? { ...s, initial_pp: v } : s
                                  );
                                  patchActive({ ally_slots: next });
                                }}
                              />
                              <NullableNumberInput
                                label="初始理智"
                                value={slot.initial_sanity}
                                onChange={(v) => {
                                  const next = (active.ally_slots ?? []).map((s, i) =>
                                    i === idx ? { ...s, initial_sanity: v } : s
                                  );
                                  patchActive({ ally_slots: next });
                                }}
                              />
                            </div>
                            <IdReferencePicker
                              label="槽位初始状态 Buff"
                              project={project}
                              allowedCollections={['buffs']}
                              multiple
                              value={slot.initial_buff_ids}
                              onChange={(v) => {
                                const next = (active.ally_slots ?? []).map((s, i) =>
                                  i === idx ? { ...s, initial_buff_ids: Array.isArray(v) ? v : [] } : s
                                );
                                patchActive({ ally_slots: next });
                              }}
                              onJumpToEntity={onJumpToEntity}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <IdReferencePicker
                    label="我方全队开场状态 (ally_global_buff_ids)"
                    project={project}
                    allowedCollections={['buffs']}
                    multiple
                    value={active.ally_global_buff_ids}
                    onChange={(v) =>
                      patchActive({ ally_global_buff_ids: Array.isArray(v) ? v : [] })
                    }
                    onJumpToEntity={onJumpToEntity}
                  />
                </div>

                {/* Enemy Side */}
                <div className="p-3 rounded-lg bg-wb-well border border-wb-danger-border space-y-2.5">
                  <div className="text-xs font-semibold text-wb-danger-text flex items-center justify-between">
                    <span>敌方遭遇编队 ({(active.enemy_slots ?? []).length} 组)</span>
                    <span className="text-[11px] font-normal text-wb-muted">引用 monsters 表</span>
                  </div>
                  {(active.enemy_slots ?? []).length === 0 ? (
                    <div className="p-3 text-xs text-wb-dim border border-dashed border-wb-border rounded">
                      暂未配置敌方怪物。点击上方「加入敌方怪物组」配置怪物与数量。
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(active.enemy_slots ?? []).map((slot, idx) => {
                        const mon = monsters.find((m) => m.id === slot.monster_id);
                        return (
                          <div
                            key={idx}
                            className="p-2.5 rounded border border-wb-border bg-wb-danger-soft space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono-tabular text-[11px] text-wb-danger-text">
                                敌方组 #{slot.slot_index}
                                {mon
                                  ? ` · HP:${mon.hp ?? '待定'} ATK:${mon.atk ?? '待定'} SPD:${mon.speed ?? '待定'}`
                                  : ''}
                              </span>
                              <div className="flex items-center gap-2">
                                {mon && (
                                  <button
                                    type="button"
                                    onClick={() => onJumpToEntity('monsters', mon.id)}
                                    className="text-[11px] text-wb-accent-text hover:underline cursor-pointer"
                                  >
                                    查看怪物
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchActive({
                                      enemy_slots: (active.enemy_slots ?? []).filter((_, i) => i !== idx),
                                    })
                                  }
                                  className="text-wb-dim hover:text-wb-danger-text cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 @[640px]:grid-cols-4 gap-2">
                              <select
                                value={slot.monster_id}
                                onChange={(e) => {
                                  const next = (active.enemy_slots ?? []).map((s, i) =>
                                    i === idx ? { ...s, monster_id: e.target.value } : s
                                  );
                                  patchActive({ enemy_slots: next });
                                }}
                                className="@[640px]:col-span-2 px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink"
                              >
                                <option value="">选择怪物...</option>
                                {monsters.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name || m.id} ({m.id})
                                  </option>
                                ))}
                              </select>
                              <NullableNumberInput
                                label="数量"
                                value={slot.count ?? 1}
                                min={1}
                                onChange={(v) => {
                                  const next = (active.enemy_slots ?? []).map((s, i) =>
                                    i === idx ? { ...s, count: v ?? 1 } : s
                                  );
                                  patchActive({ enemy_slots: next });
                                }}
                              />
                              <select
                                value={slot.formation_row || 'front'}
                                onChange={(e) => {
                                  const next = (active.enemy_slots ?? []).map((s, i) =>
                                    i === idx ? { ...s, formation_row: e.target.value } : s
                                  );
                                  patchActive({ enemy_slots: next });
                                }}
                                className="px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink"
                              >
                                <option value="front">前排 (front)</option>
                                <option value="back">后排 (back)</option>
                              </select>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <NullableNumberInput
                                label="特化 HP 覆写 (可选)"
                                value={slot.hp_override}
                                onChange={(v) => {
                                  const next = (active.enemy_slots ?? []).map((s, i) =>
                                    i === idx ? { ...s, hp_override: v } : s
                                  );
                                  patchActive({ enemy_slots: next });
                                }}
                              />
                              <NullableNumberInput
                                label="特化 ATK 覆写 (可选)"
                                value={slot.atk_override}
                                onChange={(v) => {
                                  const next = (active.enemy_slots ?? []).map((s, i) =>
                                    i === idx ? { ...s, atk_override: v } : s
                                  );
                                  patchActive({ enemy_slots: next });
                                }}
                              />
                            </div>
                            <IdReferencePicker
                              label="敌方开场附带状态 Buff"
                              project={project}
                              allowedCollections={['buffs']}
                              multiple
                              value={slot.initial_buff_ids}
                              onChange={(v) => {
                                const next = (active.enemy_slots ?? []).map((s, i) =>
                                  i === idx ? { ...s, initial_buff_ids: Array.isArray(v) ? v : [] } : s
                                );
                                patchActive({ enemy_slots: next });
                              }}
                              onJumpToEntity={onJumpToEntity}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Combat Rules & Victory Rewards */}
            <div className="grid grid-cols-1 @[1240px]:grid-cols-2 gap-4">
              <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
                <div className="font-semibold text-wb-ink-2">战斗规则配置 (battle_rules)</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1 block">
                    <span className="text-wb-muted">出手顺序模式</span>
                    <select
                      value={active.battle_rules?.turn_mode || 'speed_order'}
                      onChange={(e) =>
                        patchActive({
                          battle_rules: {
                            ...(active.battle_rules ?? {}),
                            turn_mode: e.target.value,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                    >
                      <option value="speed_order">按速度排序 (speed_order)</option>
                      <option value="ally_first">我方先手 (ally_first)</option>
                      <option value="enemy_first">敌方先手 (enemy_first)</option>
                      <option value="tbd">待定 (tbd)</option>
                    </select>
                  </label>
                  <div className="space-y-1.5 pt-4">
                    <label className="flex items-center gap-2 text-wb-ink-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={active.battle_rules?.allow_escape !== false}
                        onChange={(e) =>
                          patchActive({
                            battle_rules: {
                              ...(active.battle_rules ?? {}),
                              allow_escape: e.target.checked,
                            },
                          })
                        }
                      />
                      <span>允许逃跑 (allow_escape)</span>
                    </label>
                    <label className="flex items-center gap-2 text-wb-ink-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(active.battle_rules?.buff_duration_stagnant)}
                        onChange={(e) =>
                          patchActive({
                            battle_rules: {
                              ...(active.battle_rules ?? {}),
                              buff_duration_stagnant: e.target.checked,
                            },
                          })
                        }
                      />
                      <span>战斗内 Buff 回合停滞（如日蚀效应）</span>
                    </label>
                  </div>
                </div>
                <StringListInput
                  label="环境标签 (environment_tags)"
                  values={active.battle_rules?.environment_tags}
                  placeholder="如 暗黑领域、水下呼吸限制"
                  onChange={(tags) =>
                    patchActive({
                      battle_rules: { ...(active.battle_rules ?? {}), environment_tags: tags },
                    })
                  }
                />
                <IdReferencePicker
                  label="场地环境附加 Buff (environment_buff_ids)"
                  project={project}
                  allowedCollections={['buffs']}
                  multiple
                  value={active.battle_rules?.environment_buff_ids}
                  onChange={(v) =>
                    patchActive({
                      battle_rules: {
                        ...(active.battle_rules ?? {}),
                        environment_buff_ids: Array.isArray(v) ? v : [],
                      },
                    })
                  }
                  onJumpToEntity={onJumpToEntity}
                />
                <label className="space-y-1 block">
                  <span className="text-wb-muted">特殊回合机制说明（原文保留）</span>
                  <textarea
                    rows={2}
                    value={active.battle_rules?.special_round_mechanics ?? ''}
                    onChange={(e) =>
                      patchActive({
                        battle_rules: {
                          ...(active.battle_rules ?? {}),
                          special_round_mechanics: e.target.value,
                        },
                      })
                    }
                    placeholder="如 Boss 每 3 回合召唤触手、狂暴条件..."
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                  />
                </label>
                <KeyValueMapEditor
                  title="结构化规则参数 (rule_params)"
                  mapValue={active.battle_rules?.rule_params}
                  onChange={(next) =>
                    patchActive({
                      battle_rules: {
                        ...(active.battle_rules ?? {}),
                        rule_params: next as Record<string, number | string | boolean | null>,
                      },
                    })
                  }
                />
              </section>

              <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-wb-ink-2">胜利奖励配置 (rewards)</span>
                  <label className="flex items-center gap-1.5 text-wb-ok-text cursor-pointer">
                    <input
                      type="checkbox"
                      checked={active.rewards?.reuse_monster_drops !== false}
                      onChange={(e) =>
                        patchActive({
                          rewards: {
                            ...(active.rewards ?? {}),
                            reuse_monster_drops: e.target.checked,
                          },
                        })
                      }
                    />
                    <span>复用参战怪物 drop_configs 掉落表</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <NullableNumberInput
                    label="额外固定金币奖励 (gold，留空=待定)"
                    value={active.rewards?.gold}
                    onChange={(v) =>
                      patchActive({ rewards: { ...(active.rewards ?? {}), gold: v } })
                    }
                  />
                  <NullableNumberInput
                    label="固定经验值奖励 (exp，留空=待定)"
                    value={active.rewards?.exp}
                    onChange={(v) =>
                      patchActive({ rewards: { ...(active.rewards ?? {}), exp: v } })
                    }
                  />
                </div>

                <IdReferencePicker
                  label="保底奖励物品 (guaranteed_item_ids)"
                  project={project}
                  allowedCollections={['items', 'equipments', 'materials']}
                  multiple
                  value={active.rewards?.guaranteed_item_ids}
                  onChange={(v) =>
                    patchActive({
                      rewards: {
                        ...(active.rewards ?? {}),
                        guaranteed_item_ids: Array.isArray(v) ? v : [],
                      },
                    })
                  }
                  onJumpToEntity={onJumpToEntity}
                />

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-wb-ink-3 font-medium">
                      遭遇专属随机掉落池（概率/权重留空即标记为待定 TBD）
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const pool = active.rewards?.random_loot_pool ?? [];
                        const entry: LootPoolEntry = {
                          item_id: allItemCandidates[0]?.id ?? '',
                          weight: null,
                          drop_rate: null,
                          min_qty: 1,
                          max_qty: 1,
                          condition: '',
                        };
                        patchActive({
                          rewards: {
                            ...(active.rewards ?? {}),
                            random_loot_pool: [...pool, entry],
                          },
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong border border-wb-border text-wb-ink-2 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>添加奖池项</span>
                    </button>
                  </div>
                  {(active.rewards?.random_loot_pool ?? []).map((rp, rIdx) => (
                    <div
                      key={rIdx}
                      className="grid grid-cols-12 gap-1.5 items-center p-1.5 rounded bg-wb-well border border-wb-border"
                    >
                      <select
                        value={rp.item_id}
                        onChange={(e) => {
                          const nextPool = (active.rewards?.random_loot_pool ?? []).map((x, i) =>
                            i === rIdx ? { ...x, item_id: e.target.value } : x
                          );
                          patchActive({
                            rewards: { ...(active.rewards ?? {}), random_loot_pool: nextPool },
                          });
                        }}
                        className="col-span-5 px-1.5 py-1 rounded bg-wb-panel border border-wb-border text-wb-ink"
                      >
                        <option value="">选择物品...</option>
                        {allItemCandidates.map((it) => (
                          <option key={it.id} value={it.id}>
                            [{it.col}] {it.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="any"
                        value={rp.drop_rate ?? ''}
                        placeholder="概率(TBD)"
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          const nextPool = (active.rewards?.random_loot_pool ?? []).map((x, i) =>
                            i === rIdx ? { ...x, drop_rate: raw === '' ? null : Number(raw) } : x
                          );
                          patchActive({
                            rewards: { ...(active.rewards ?? {}), random_loot_pool: nextPool },
                          });
                        }}
                        className="col-span-3 px-1.5 py-1 rounded bg-wb-panel border border-wb-border font-mono-tabular text-wb-ink"
                      />
                      <input
                        type="number"
                        step="any"
                        value={rp.weight ?? ''}
                        placeholder="权重(TBD)"
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          const nextPool = (active.rewards?.random_loot_pool ?? []).map((x, i) =>
                            i === rIdx ? { ...x, weight: raw === '' ? null : Number(raw) } : x
                          );
                          patchActive({
                            rewards: { ...(active.rewards ?? {}), random_loot_pool: nextPool },
                          });
                        }}
                        className="col-span-3 px-1.5 py-1 rounded bg-wb-panel border border-wb-border font-mono-tabular text-wb-ink"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextPool = (active.rewards?.random_loot_pool ?? []).filter(
                            (_, i) => i !== rIdx
                          );
                          patchActive({
                            rewards: { ...(active.rewards ?? {}), random_loot_pool: nextPool },
                          });
                        }}
                        className="col-span-1 flex justify-center text-wb-dim hover:text-wb-danger-text cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Design Reference Statistics Panel */}
            {stats && (
              <section className="p-4 rounded-lg border border-wb-border bg-wb-bar space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-wb-ink-strong">
                    辅助设计参考统计（非自动平衡结论 · 严格来自结构化字段）
                  </div>
                  <span className="text-[11px] font-mono-tabular text-wb-muted">
                    {stats.allyCount} 友军 vs {stats.enemyUnitCount} 敌军单位
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-wb-border text-wb-muted text-left">
                        <th className="py-1.5 pr-3 font-medium">统计维度</th>
                        <th className="py-1.5 pr-3 font-medium text-wb-info-text">我方编队</th>
                        <th className="py-1.5 font-medium text-wb-danger-text">敌方编队</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-wb-border-subtle font-mono-tabular">
                      <tr>
                        <td className="py-2 pr-3 text-wb-ink-3">总生命值 (HP)</td>
                        <td className="py-2 pr-3 text-wb-ink">
                          {stats.allyTotalHp !== null
                            ? `${stats.allyTotalHp} (${stats.allyHpKnownCount}/${stats.allyCount} 已配置)`
                            : '待定 / 缺少数值'}
                        </td>
                        <td className="py-2 text-wb-ink">
                          {stats.enemyTotalHp !== null
                            ? `${stats.enemyTotalHp} (${stats.enemyHpKnownCount}/${stats.enemyUnitCount} 已配置)`
                            : '待定 / 缺少数值'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 text-wb-ink-3">攻击力分布 (ATK)</td>
                        <td className="py-2 pr-3 text-wb-ink">{fmtRange(stats.allyAtk)}</td>
                        <td className="py-2 text-wb-ink">{fmtRange(stats.enemyAtk)}</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 text-wb-ink-3">防御力分布 (DEF)</td>
                        <td className="py-2 pr-3 text-wb-ink">{fmtRange(stats.allyDef)}</td>
                        <td className="py-2 text-wb-ink">{fmtRange(stats.enemyDef)}</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 text-wb-ink-3">速度分布 (SPD)</td>
                        <td className="py-2 pr-3 text-wb-ink">{fmtRange(stats.allySpeed)}</td>
                        <td className="py-2 text-wb-ink">{fmtRange(stats.enemySpeed)}</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 text-wb-ink-3">结构化治疗能力</td>
                        <td className="py-2 pr-3 text-wb-ink">
                          {stats.healingCapabilities.filter((h) => h.side === 'ally').length} 项
                        </td>
                        <td className="py-2 text-wb-ink">
                          {stats.healingCapabilities.filter((h) => h.side === 'enemy').length} 项
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 text-wb-ink-3">结构化控制能力</td>
                        <td className="py-2 pr-3 text-wb-ink">
                          {stats.controlCapabilities.filter((c) => c.side === 'ally').length} 项
                        </td>
                        <td className="py-2 text-wb-ink">
                          {stats.controlCapabilities.filter((c) => c.side === 'enemy').length} 项
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 text-wb-ink-3">关联技能 PP 消耗</td>
                        <td colSpan={2} className="py-2 text-wb-ink-2">
                          {stats.resourceCosts.knownSkillCount > 0
                            ? `已配置 ${stats.resourceCosts.knownSkillCount} 个技能 PP (${stats.resourceCosts.minPpCost}~${stats.resourceCosts.maxPpCost} PP)`
                            : '无结构化数值技能'}
                          {stats.resourceCosts.tbdSkillCount > 0
                            ? ` · 另有 ${stats.resourceCosts.tbdSkillCount} 个技能 PP 为待定`
                            : ''}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {stats.statusCoverage.length > 0 && (
                  <div className="text-xs text-wb-ink-3">
                    <span className="text-wb-muted">状态/Buff 覆盖：</span>
                    {stats.statusCoverage.map((st, i) => (
                      <button
                        key={`${st.side}_${st.buffId}_${i}`}
                        type="button"
                        onClick={() => onJumpToEntity('buffs', st.buffId)}
                        className="inline-block mr-2 mb-1 px-2 py-0.5 rounded bg-wb-well border border-wb-border hover:border-wb-accent-border text-wb-ink-2 cursor-pointer"
                      >
                        [{st.side === 'ally' ? '友' : st.side === 'enemy' ? '敌' : '场'}] {st.buffName} ({st.polarity})
                      </button>
                    ))}
                  </div>
                )}

                {stats.incompleteReasons.length > 0 && (
                  <div className="p-2.5 rounded bg-wb-well border border-wb-accent-border text-[11px] text-wb-accent-text space-y-1">
                    <div className="font-semibold">
                      以下待定或纯文本条目未参与数值汇总（绝不虚构推导）：
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {stats.incompleteReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="text-[11px] text-wb-dim">{stats.disclaimer}</div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTargetId && deleteImpact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-wb-backdrop p-4">
          <div className="w-full max-w-md rounded-xl border border-wb-border-strong bg-wb-panel p-5 space-y-4 text-xs">
            <h3 className="text-sm font-semibold text-wb-ink-strong">
              确认删除战斗遭遇「{deleteTargetId}」？
            </h3>
            {deleteImpact.references.length > 0 ? (
              <div className="p-3 rounded bg-wb-accent-soft border border-wb-accent-border text-wb-accent-text space-y-1 max-h-40 overflow-y-auto">
                <div className="font-semibold">
                  当前有 {deleteImpact.references.length} 处对象引用了该遭遇：
                </div>
                {deleteImpact.references.map((r, idx) => (
                  <div key={idx}>
                    · [{r.sourceCollectionLabel}] {r.sourceName} ({r.sourceId}) · {r.field}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-wb-muted">未检测到其他对象引用此战斗遭遇。</div>
            )}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTargetId(null)}
                className="px-3 py-1.5 rounded border border-wb-border-strong text-wb-ink-3 hover:bg-wb-hover cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDelete(false)}
                className="px-3 py-1.5 rounded border border-wb-danger-border text-wb-danger-text hover:bg-wb-danger-soft cursor-pointer"
              >
                仅删除记录
              </button>
              {deleteImpact.references.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleConfirmDelete(true)}
                  className="px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
                >
                  删除并清理引用
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
