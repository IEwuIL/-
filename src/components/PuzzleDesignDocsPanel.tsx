import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Copy,
  FileText,
  Plus,
  Search,
  Swords,
  Trash2,
} from 'lucide-react';
import { formatFloorTag } from '../schema/defaultProject';
import {
  allocatePuzzleId,
  DESIGN_STATUS_LABELS,
  duplicateCombatDocItem,
  duplicateDesignNoteItem,
  getPuzzleDesignData,
  updatePuzzleDesignData,
} from '../workbench/puzzleDesignOps';
import { HistoryChangeMeta } from '../workbench';
import {
  CombatAndSkillDesignDoc,
  CthulhuAbyssProject,
  DesignDocStatus,
  DesignNoteEntry,
} from '../workbench/types';
import { ConfirmActionModal } from './ConfirmActionModal';

const NOTE_CATEGORY_LABELS: Record<DesignNoteEntry['category'], string> = {
  puzzle: '谜题设计文档',
  level: '关卡与空间规划',
  mechanism: '机关机制资料',
  narrative: '剧情与事件备注',
  general: '通用设计资料',
};

const COMBAT_DOC_TYPE_LABELS: Record<CombatAndSkillDesignDoc['doc_kind'], string> = {
  combat_type: '战斗类型与战前/撤退规则',
  skill_spec: '技能机制与效果文字说明',
  presentation_req: '战斗演出/UI/气泡需求记录',
};

const BATTLE_CATEGORY_LABELS: Record<CombatAndSkillDesignDoc['battle_category'], string> = {
  normal: '普通遭遇战',
  puzzle: '解谜型战斗',
  elite: '精英强敌战',
  boss: 'Boss 关键战',
  other: '其他特殊战斗',
};

interface PuzzleDesignDocsPanelProps {
  project: CthulhuAbyssProject;
  initialTargetId?: string;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onNotice: (msg: string) => void;
}

export const PuzzleDesignDocsPanel: React.FC<PuzzleDesignDocsPanelProps> = ({
  project,
  initialTargetId,
  onCommitWorkbenchChange,
  onNotice,
}) => {
  const pd = getPuzzleDesignData(project);
  const [docSection, setDocSection] = useState<'design_notes' | 'combat_docs'>(() =>
    initialTargetId && pd.combat_docs.some((c) => c.id === initialTargetId)
      ? 'combat_docs'
      : 'design_notes'
  );
  const [statusFilter, setStatusFilter] = useState<DesignDocStatus | 'all'>('all');
  const [searchText, setSearchText] = useState('');

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    () =>
      initialTargetId && pd.design_notes.some((n) => n.id === initialTargetId)
        ? initialTargetId
        : pd.design_notes[0]?.id ?? null
  );
  const [selectedCombatDocId, setSelectedCombatDocId] = useState<string | null>(
    () =>
      initialTargetId && pd.combat_docs.some((c) => c.id === initialTargetId)
        ? initialTargetId
        : pd.combat_docs[0]?.id ?? null
  );
  const [pendingDelete, setPendingDelete] = useState<{
    kind: 'design_note' | 'combat_doc';
    id: string;
    title: string;
  } | null>(null);

  const filteredNotes = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return pd.design_notes.filter((n) => {
      if (statusFilter !== 'all' && n.design_status !== statusFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        NOTE_CATEGORY_LABELS[n.category].toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q) ||
        n.notes.toLowerCase().includes(q)
      );
    });
  }, [pd.design_notes, statusFilter, searchText]);

  const filteredCombatDocs = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return pd.combat_docs.filter((c) => {
      if (statusFilter !== 'all' && c.design_status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.skill_description.toLowerCase().includes(q) ||
        c.skill_effect_text.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q)
      );
    });
  }, [pd.combat_docs, statusFilter, searchText]);

  const selectedNote = pd.design_notes.find((n) => n.id === selectedNoteId) ?? null;
  const selectedCombatDoc = pd.combat_docs.find((c) => c.id === selectedCombatDocId) ?? null;

  const handleCreateDesignNote = () => {
    const newId = allocatePuzzleId(
      pd.design_notes.map((n) => n.id),
      'DOC'
    );
    const created: DesignNoteEntry = {
      id: newId,
      title: `设计资料 ${newId}`,
      category: 'puzzle',
      design_status: 'to_discuss',
      linked_floor_ids: [],
      linked_room_ids: [],
      linked_puzzle_ids: [],
      linked_gimmick_ids: [],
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
      updated_at: new Date().toISOString(),
    };
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          design_notes: [...cur.design_notes, created],
        })),
      { label: `新建设计资料「${created.title}」`, scope: 'project' }
    );
    setSelectedNoteId(created.id);
    onNotice(`已新建设计文档 ${created.title}`);
  };

  const handleCreateCombatDoc = () => {
    const newId = allocatePuzzleId(
      pd.combat_docs.map((c) => c.id),
      'CMB'
    );
    const created: CombatAndSkillDesignDoc = {
      id: newId,
      title: `战斗与技能规范 ${newId}`,
      doc_kind: 'combat_type',
      battle_category: 'normal',
      design_status: 'to_discuss',
      design_goal: '',
      retreat_rule: '',
      reset_rule: '',
      supply_rule: '',
      skill_description: '',
      skill_effect_text: '',
      hp_recovery_rule: '',
      pp_recovery_rule: '',
      combat_ui_requirements: '',
      character_speech_anim_requirements: '',
      notes: '',
      updated_at: new Date().toISOString(),
    };
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          combat_docs: [...cur.combat_docs, created],
        })),
      { label: `新建战斗/技能文档「${created.title}」`, scope: 'project' }
    );
    setSelectedCombatDocId(created.id);
    onNotice(`已新建战斗与技能设计记录 ${created.title}`);
  };

  const updateNote = (id: string, patch: Partial<DesignNoteEntry>) => {
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          design_notes: cur.design_notes.map((n) =>
            n.id === id ? { ...n, ...patch, updated_at: new Date().toISOString() } : n
          ),
        })),
      { label: '编辑设计资料', scope: 'project', coalesceKey: `doc_${id}` }
    );
  };

  const updateCombatDoc = (id: string, patch: Partial<CombatAndSkillDesignDoc>) => {
    onCommitWorkbenchChange(
      (prev) =>
        updatePuzzleDesignData(prev, (cur) => ({
          ...cur,
          combat_docs: cur.combat_docs.map((c) =>
            c.id === id ? { ...c, ...patch, updated_at: new Date().toISOString() } : c
          ),
        })),
      { label: '编辑战斗与技能笔记', scope: 'project', coalesceKey: `cmb_${id}` }
    );
  };

  return (
    <div className="grid grid-cols-1 @[1240px]:grid-cols-[320px_1fr] gap-4 h-full min-h-0">
      {/* Left: Section Switcher, Search/Status Filter, Document List */}
      <aside className="bg-wb-panel border border-wb-border rounded-xl p-3.5 flex flex-col gap-3 min-h-0 overflow-y-auto text-xs">
        <div className="grid grid-cols-2 gap-1 bg-wb-well p-1 rounded-lg border border-wb-border-subtle">
          <button
            type="button"
            onClick={() => setDocSection('design_notes')}
            className={`flex items-center justify-center gap-1 py-1.5 rounded font-medium cursor-pointer ${
              docSection === 'design_notes'
                ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                : 'text-wb-ink-3'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>机制/设计资料 ({pd.design_notes.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setDocSection('combat_docs')}
            className={`flex items-center justify-center gap-1 py-1.5 rounded font-medium cursor-pointer ${
              docSection === 'combat_docs'
                ? 'bg-rose-600 text-white font-semibold'
                : 'text-wb-ink-3'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            <span>战斗/技能笔记 ({pd.combat_docs.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-wb-dim absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder="筛选标题、分类或说明..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as DesignDocStatus | 'all')}
            className="px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-2"
          >
            <option value="all">全部状态</option>
            {(Object.keys(DESIGN_STATUS_LABELS) as DesignDocStatus[]).map((ds) => (
              <option key={ds} value={ds}>
                {DESIGN_STATUS_LABELS[ds].label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={docSection === 'design_notes' ? handleCreateDesignNote : handleCreateCombatDoc}
          className="flex items-center justify-center gap-1 py-1.5 rounded bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{docSection === 'design_notes' ? '新建设计资料文档' : '新建战斗/技能设计记录'}</span>
        </button>

        <div className="space-y-1.5 overflow-y-auto pr-1 flex-1">
          {docSection === 'design_notes' ? (
            filteredNotes.length === 0 ? (
              <p className="text-wb-dim py-3">暂无设计资料记录。</p>
            ) : (
              filteredNotes.map((n) => {
                const stMeta = DESIGN_STATUS_LABELS[n.design_status];
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setSelectedNoteId(n.id)}
                    className={`w-full text-left p-2.5 rounded-lg border space-y-1 cursor-pointer ${
                      n.id === selectedNoteId
                        ? 'bg-wb-accent-soft border-wb-accent-border text-wb-ink-strong'
                        : 'bg-wb-well border-wb-border-subtle text-wb-ink-3'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">{n.title}</span>
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] ${stMeta.colorClass}`}>
                        {stMeta.label}
                      </span>
                    </div>
                    <div className="text-[10px] text-wb-muted flex items-center justify-between">
                      <span>{NOTE_CATEGORY_LABELS[n.category]}</span>
                      <span className="font-mono-tabular">{n.id}</span>
                    </div>
                  </button>
                );
              })
            )
          ) : filteredCombatDocs.length === 0 ? (
            <p className="text-wb-dim py-3">暂无战斗与技能设计记录。</p>
          ) : (
            filteredCombatDocs.map((c) => {
              const stMeta = DESIGN_STATUS_LABELS[c.design_status];
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCombatDocId(c.id)}
                  className={`w-full text-left p-2.5 rounded-lg border space-y-1 cursor-pointer ${
                    c.id === selectedCombatDocId
                      ? 'bg-wb-danger-soft border-wb-danger-border text-wb-danger-text'
                      : 'bg-wb-well border-wb-border-subtle text-wb-ink-3'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{c.title}</span>
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] ${stMeta.colorClass}`}>
                      {stMeta.label}
                    </span>
                  </div>
                  <div className="text-[10px] text-wb-muted flex items-center justify-between">
                    <span>{COMBAT_DOC_TYPE_LABELS[c.doc_kind]}</span>
                    <span className="font-mono-tabular">{c.id}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right: Structured Document Editor */}
      <section className="bg-wb-panel border border-wb-border rounded-xl p-5 overflow-y-auto space-y-4 text-xs">
        {docSection === 'design_notes' ? (
          !selectedNote ? (
            <div className="flex flex-col items-center justify-center h-full min-h-[360px] text-wb-dim space-y-2">
              <FileText className="w-7 h-7 text-wb-dim" />
              <p>选择或新建一篇设计资料文档，沉淀参考作品、设计目的、教学目标、规则与待讨论/待补充状态。</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-wb-border pb-3">
                <div>
                  <h2 className="text-base font-semibold text-wb-ink-strong">{selectedNote.title}</h2>
                  <span className="font-mono-tabular text-[11px] text-wb-accent-text">{selectedNote.id}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const copy = duplicateDesignNoteItem(project, selectedNote);
                      onCommitWorkbenchChange(
                        (prev) =>
                          updatePuzzleDesignData(prev, (cur) => ({
                            ...cur,
                            design_notes: [...cur.design_notes, copy],
                          })),
                        { label: `复制设计资料「${selectedNote.title}」`, scope: 'project' }
                      );
                      setSelectedNoteId(copy.id);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong text-wb-ink-3 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>复制</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingDelete({
                        kind: 'design_note',
                        id: selectedNote.id,
                        title: selectedNote.title,
                      })
                    }
                    className="p-1.5 rounded bg-wb-danger-soft hover:bg-wb-danger-soft text-wb-danger-text cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 @[768px]:grid-cols-3 gap-3">
                <label className="text-wb-muted space-y-1">
                  <span>资料标题</span>
                  <input
                    type="text"
                    value={selectedNote.title}
                    onChange={(e) => updateNote(selectedNote.id, { title: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                  />
                </label>
                <label className="text-wb-muted space-y-1">
                  <span>资料分类 (category)</span>
                  <select
                    value={selectedNote.category}
                    onChange={(e) =>
                      updateNote(selectedNote.id, {
                        category: e.target.value as DesignNoteEntry['category'],
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                  >
                    {(Object.keys(NOTE_CATEGORY_LABELS) as DesignNoteEntry['category'][]).map((cat) => (
                      <option key={cat} value={cat}>
                        {NOTE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-wb-muted space-y-1">
                  <span>状态标记 (design_status)</span>
                  <select
                    value={selectedNote.design_status}
                    onChange={(e) =>
                      updateNote(selectedNote.id, {
                        design_status: e.target.value as DesignDocStatus,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                  >
                    {(Object.keys(DESIGN_STATUS_LABELS) as DesignDocStatus[]).map((ds) => (
                      <option key={ds} value={ds}>
                        {DESIGN_STATUS_LABELS[ds].label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-1">
                <span className="text-wb-muted">关联楼层</span>
                <div className="flex flex-wrap gap-1">
                  {project.map.floors.map((fl) => {
                    const active = selectedNote.linked_floor_ids.includes(fl.floor_id);
                    return (
                      <button
                        key={fl.floor_id}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? selectedNote.linked_floor_ids.filter((id) => id !== fl.floor_id)
                            : [...selectedNote.linked_floor_ids, fl.floor_id];
                          updateNote(selectedNote.id, { linked_floor_ids: next });
                        }}
                        className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                          active
                            ? 'bg-wb-accent-soft border-wb-accent-border text-wb-ink-strong'
                            : 'bg-wb-well border-wb-border text-wb-muted'
                        }`}
                      >
                        {formatFloorTag(fl.floor_level)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
                {(
                  [
                    ['description', '机制描述 (description)'],
                    ['design_purpose', '设计目的 (design_purpose)'],
                    ['reference_works', '参考作品 (reference_works)'],
                    ['teaching_goal', '教学目标 (teaching_goal)'],
                    ['trigger_rules', '触发规则 (trigger_rules)'],
                    ['completion_conditions', '完成条件 (completion_conditions)'],
                    ['failure_handling', '失败处理 (failure_handling)'],
                    ['reset_rules', '重置规则 (reset_rules)'],
                    ['reward_rules', '奖励规则 (reward_rules)'],
                    ['notes', '补充备注 (notes)'],
                  ] as const
                ).map(([fieldKey, label]) => (
                  <label key={fieldKey} className="block text-wb-muted space-y-1">
                    <span>{label}</span>
                    <textarea
                      rows={3}
                      value={selectedNote[fieldKey]}
                      onChange={(e) => updateNote(selectedNote.id, { [fieldKey]: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                    />
                  </label>
                ))}
              </div>
            </>
          )
        ) : !selectedCombatDoc ? (
          <div className="flex flex-col items-center justify-center h-full min-h-[360px] text-wb-dim space-y-2">
            <Swords className="w-7 h-7 text-wb-dim" />
            <p>选择或新建「战斗与技能设计记录」（纯文档梳理，不构建数值战斗演算或替代 Godot 正式系统）。</p>
          </div>
        ) : (
          <>
            <div className="bg-wb-danger-soft border border-wb-danger-border rounded-lg px-3 py-2 text-[11px] text-wb-danger-text">
              本模块仅用于整理《克苏鲁深渊》战斗类型、战前逃跑/补给规则、技能机制文字说明与演出 UI/台词动画需求，不进行伤害公式计算，也不写入正式 Godot 战斗脚本。
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-wb-border pb-3">
              <div>
                <h2 className="text-base font-semibold text-wb-ink-strong">{selectedCombatDoc.title}</h2>
                <span className="font-mono-tabular text-[11px] text-wb-danger-text">
                  {selectedCombatDoc.id}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const copy = duplicateCombatDocItem(project, selectedCombatDoc);
                    onCommitWorkbenchChange(
                      (prev) =>
                        updatePuzzleDesignData(prev, (cur) => ({
                          ...cur,
                          combat_docs: [...cur.combat_docs, copy],
                        })),
                      { label: `复制战斗记录「${selectedCombatDoc.title}」`, scope: 'project' }
                    );
                    setSelectedCombatDocId(copy.id);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong text-wb-ink-3 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>复制</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPendingDelete({
                      kind: 'combat_doc',
                      id: selectedCombatDoc.id,
                      title: selectedCombatDoc.title,
                    })
                  }
                  className="p-1.5 rounded bg-wb-danger-soft hover:bg-wb-danger-soft text-wb-danger-text cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 @[768px]:grid-cols-4 gap-3">
              <label className="text-wb-muted space-y-1 @[768px]:col-span-2">
                <span>记录标题</span>
                <input
                  type="text"
                  value={selectedCombatDoc.title}
                  onChange={(e) =>
                    updateCombatDoc(selectedCombatDoc.id, { title: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                />
              </label>
              <label className="text-wb-muted space-y-1">
                <span>记录类型</span>
                <select
                  value={selectedCombatDoc.doc_kind}
                  onChange={(e) =>
                    updateCombatDoc(selectedCombatDoc.id, {
                      doc_kind: e.target.value as CombatAndSkillDesignDoc['doc_kind'],
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                >
                  {(Object.keys(COMBAT_DOC_TYPE_LABELS) as CombatAndSkillDesignDoc['doc_kind'][]).map(
                    (dt) => (
                      <option key={dt} value={dt}>
                        {COMBAT_DOC_TYPE_LABELS[dt]}
                      </option>
                    )
                  )}
                </select>
              </label>
              <label className="text-wb-muted space-y-1">
                <span>设计状态</span>
                <select
                  value={selectedCombatDoc.design_status}
                  onChange={(e) =>
                    updateCombatDoc(selectedCombatDoc.id, {
                      design_status: e.target.value as DesignDocStatus,
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                >
                  {(Object.keys(DESIGN_STATUS_LABELS) as DesignDocStatus[]).map((ds) => (
                    <option key={ds} value={ds}>
                      {DESIGN_STATUS_LABELS[ds].label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 @[768px]:grid-cols-3 gap-3 items-end bg-wb-well border border-wb-border-subtle rounded-lg p-3">
              <label className="text-wb-muted space-y-1">
                <span>战斗分类 (normal / puzzle / elite / boss / other)</span>
                <select
                  value={selectedCombatDoc.battle_category}
                  onChange={(e) =>
                    updateCombatDoc(selectedCombatDoc.id, {
                      battle_category: e.target.value as CombatAndSkillDesignDoc['battle_category'],
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-wb-panel border border-wb-border text-wb-ink-strong"
                >
                  {(Object.keys(BATTLE_CATEGORY_LABELS) as Array<keyof typeof BATTLE_CATEGORY_LABELS>).map(
                    (bc) => (
                      <option key={bc} value={bc}>
                        {BATTLE_CATEGORY_LABELS[bc]}
                      </option>
                    )
                  )}
                </select>
              </label>
              <label className="text-wb-muted space-y-1">
                <span>撤退 / 脱离战斗规则</span>
                <input
                  type="text"
                  placeholder="如：可撤退、禁止撤退或扣除资源撤退..."
                  value={selectedCombatDoc.retreat_rule}
                  onChange={(e) =>
                    updateCombatDoc(selectedCombatDoc.id, { retreat_rule: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-wb-panel border border-wb-border text-wb-ink-strong"
                />
              </label>
              <label className="text-wb-muted space-y-1">
                <span>战败/脱离重置规则</span>
                <input
                  type="text"
                  value={selectedCombatDoc.reset_rule}
                  onChange={(e) =>
                    updateCombatDoc(selectedCombatDoc.id, { reset_rule: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-wb-panel border border-wb-border text-wb-ink-strong"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
              {(
                [
                  ['design_goal', '设计目标与战斗定位 (design_goal)'],
                  ['supply_rule', '战后补给与状态继承规则 (supply_rule)'],
                  ['skill_description', '技能描述文档 (skill_description)'],
                  ['skill_effect_text', '技能效果文字规则 (skill_effect_text)'],
                  ['hp_recovery_rule', '生命恢复规则 (HP)'],
                  ['pp_recovery_rule', '能量/法力恢复规则 (PP)'],
                  ['combat_ui_requirements', '战斗界面与 UI 表现需求'],
                  ['character_speech_anim_requirements', '角色台词/气泡/动画衔接需求'],
                  ['notes', '其他设计备注'],
                ] as const
              ).map(([fieldKey, label]) => (
                <label key={fieldKey} className="block text-wb-muted space-y-1">
                  <span>{label}</span>
                  <textarea
                    rows={3}
                    value={selectedCombatDoc[fieldKey]}
                    onChange={(e) =>
                      updateCombatDoc(selectedCombatDoc.id, { [fieldKey]: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                  />
                </label>
              ))}
            </div>
          </>
        )}
      </section>

      <ConfirmActionModal
        open={Boolean(pendingDelete)}
        title={
          pendingDelete?.kind === 'design_note'
            ? `删除设计资料「${pendingDelete.title}」`
            : `删除战斗记录「${pendingDelete?.title ?? ''}」`
        }
        description="即将从谜题与关卡文档库中移除该记录，是否确认继续？"
        consequences={[
          pendingDelete?.kind === 'design_note'
            ? '该机制文档的内容与关联标签将被移除。'
            : '该战斗/技能设计笔记及规则文本将被移除。',
          '支持通过 Ctrl+Z 撤销恢复。',
        ]}
        confirmLabel="确认删除"
        tone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.kind === 'design_note') {
            onCommitWorkbenchChange(
              (prev) =>
                updatePuzzleDesignData(prev, (cur) => ({
                  ...cur,
                  design_notes: cur.design_notes.filter((n) => n.id !== pendingDelete.id),
                })),
              { label: `删除设计资料 ${pendingDelete.title}`, scope: 'project' }
            );
            setSelectedNoteId(null);
          } else {
            onCommitWorkbenchChange(
              (prev) =>
                updatePuzzleDesignData(prev, (cur) => ({
                  ...cur,
                  combat_docs: cur.combat_docs.filter((c) => c.id !== pendingDelete.id),
                })),
              { label: `删除战斗记录 ${pendingDelete.title}`, scope: 'project' }
            );
            setSelectedCombatDocId(null);
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
};
