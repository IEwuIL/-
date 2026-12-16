import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Droplets,
  ExternalLink,
  FlaskConical,
  Package,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  allocateNextEntityId,
  CANON_SPRING_PRESETS,
  CHEST_TIER_META,
  cloneDatabaseRecord,
  createBlankRecordTemplate,
  CthulhuAbyssProject,
  deleteDatabaseRecords,
  FixedRewardEntry,
  HistoryChangeMeta,
  inspectDeleteImpact,
  ItemRecord,
  LootPoolEntry,
  ResourceNodeRecord,
  upsertDatabaseRecord,
  WorkbenchDatabaseCollectionKey,
  WorkbenchValidationReport,
} from '../workbench';
import { formatFloorTag } from '../schema/defaultProject';
import {
  FloorReferencePicker,
  IdReferencePicker,
  NullableNumberInput,
} from './DatabaseFieldWidgets';

interface ChestAndSpringPanelProps {
  mode: 'chests' | 'springs';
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

const CHEST_TIERS: Array<NonNullable<ResourceNodeRecord['chest_tier']>> = [
  'normal',
  'silver',
  'gold',
  'rainbow',
  'boss_red',
];

export const ChestAndSpringPanel: React.FC<ChestAndSpringPanelProps> = ({
  mode,
  project,
  validation,
  selectedId,
  onSelectId,
  onCommitWorkbenchChange,
  onJumpToEntity,
  onJumpToMapFloor,
  onNotice,
}) => {
  const [tierFilter, setTierFilter] = useState<'all' | NonNullable<ResourceNodeRecord['chest_tier']>>('all');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [itemToLinkId, setItemToLinkId] = useState('');

  const allNodes = (project.databases.chests_and_nodes ?? []) as ResourceNodeRecord[];
  const allItems = (project.databases.items ?? []) as ItemRecord[];

  const filtered = useMemo(() => {
    return allNodes
      .filter((node) => {
        if (mode === 'springs') return node.node_kind === 'spring';
        if (node.node_kind === 'spring') return false;
        if (tierFilter !== 'all') {
          return (node.chest_tier || 'normal') === tierFilter;
        }
        return true;
      })
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  }, [allNodes, mode, tierFilter]);

  const active = useMemo(() => {
    if (selectedId) {
      const hit = filtered.find((n) => n.id === selectedId);
      if (hit) return hit;
    }
    return filtered[0] ?? null;
  }, [filtered, selectedId]);

  const activeIssues = useMemo(() => {
    if (!active) return [];
    return validation.issues.filter(
      (i) => i.entity_id === active.id || i.path.includes(active.id)
    );
  }, [validation.issues, active]);

  const linkedFlaskItems = useMemo(() => {
    if (!active || mode !== 'springs') return [];
    return allItems.filter(
      (it) =>
        (it.linked_spring_node_ids ?? []).includes(active.id) ||
        (active.spring_kind && (it.fillable_from_spring_kinds ?? []).includes(active.spring_kind))
    );
  }, [allItems, active, mode]);

  const unlinkedCandidateItems = useMemo(() => {
    if (!active || mode !== 'springs') return [];
    return allItems.filter((it) => !(it.linked_spring_node_ids ?? []).includes(active.id));
  }, [allItems, active, mode]);

  const deleteImpact = useMemo(
    () => (deleteTargetId ? inspectDeleteImpact(project, [deleteTargetId]) : null),
    [project, deleteTargetId]
  );

  const patchActive = (patch: Partial<ResourceNodeRecord>, actionLabel?: string) => {
    if (!active) return;
    const next: ResourceNodeRecord = { ...active, ...patch, id: active.id };
    onCommitWorkbenchChange(
      (prev) => upsertDatabaseRecord(prev, 'chests_and_nodes', next).project,
      {
        label: actionLabel || `编辑${mode === 'springs' ? '圣泉' : '宝箱'}「${next.name || next.id}」`,
        scope: 'database',
        coalesceKey: `node_edit_${active.id}`,
      }
    );
  };

  const handleCreateChest = (tier: NonNullable<ResourceNodeRecord['chest_tier']> = 'normal') => {
    let createdId = '';
    const meta = CHEST_TIER_META[tier];
    onCommitWorkbenchChange(
      (prev) => {
        const blank = createBlankRecordTemplate(prev, 'chests_and_nodes') as ResourceNodeRecord;
        createdId = blank.id;
        const record: ResourceNodeRecord = {
          ...blank,
          name: `${meta.label}`,
          node_kind: 'chest',
          chest_tier: tier,
          tint_color: meta.tint,
          is_boss_reward: tier === 'boss_red',
          model_id: 'chest',
          reward_source: meta.roleDescription,
          trigger_conditions: {
            require_key_item: tier === 'gold' || tier === 'rainbow',
            post_boss_scatter: tier === 'boss_red',
            unlock_condition_text: '',
          },
        };
        return upsertDatabaseRecord(prev, 'chests_and_nodes', record).project;
      },
      { label: `新建${meta.label}`, scope: 'database' }
    );
    if (createdId) {
      onSelectId(createdId);
      onNotice(`已新建 ${meta.label} (${createdId})`);
    }
  };

  const handleCreateSpring = (springKind: 'isis' | 'nut') => {
    let createdId = '';
    const spec = CANON_SPRING_PRESETS[springKind];
    onCommitWorkbenchChange(
      (prev) => {
        const resId = allocateNextEntityId(prev, 'chests_and_nodes', 'RES');
        createdId = resId;
        const record: ResourceNodeRecord = {
          id: resId,
          name: spec.name,
          name_en: spec.name_en,
          description: spec.summary,
          tags: ['圣泉', springKind],
          notes: '',
          draft_status: 'confirmed',
          node_kind: 'spring',
          spring_kind: spec.spring_kind,
          tint_color: spec.tint_color,
          model_id: 'fountain_goddess',
          recovery_type: spec.recovery_type,
          recovery_value: spec.recovery_value,
          recovery_unit: spec.recovery_unit,
          depleted: false,
          max_drinks: null,
          remaining_drinks: null,
          extra_drink_rule: {
            boosted_by_altar_id: '',
            extra_drinks_when_non_depleted: null,
            rule_notes: '未枯竭状态下可关联丰饶祭坛增加额外饮用次数（具体次数可按层配置或留空待定）',
          },
          floor_ids: [],
          map_positions: [],
          custom_attributes: {},
        };
        return upsertDatabaseRecord(prev, 'chests_and_nodes', record).project;
      },
      { label: `按设定创建${spec.name}`, scope: 'database' }
    );
    if (createdId) {
      onSelectId(createdId);
      onNotice(`已创建 ${spec.name} (${createdId})，默认恢复 100% ${springKind === 'isis' ? 'HP' : 'PP'}`);
    }
  };

  const handleCreateLinkedFlask = () => {
    if (!active || mode !== 'springs') return;
    let itemId = '';
    onCommitWorkbenchChange(
      (prev) => {
        const blank = createBlankRecordTemplate(prev, 'items') as ItemRecord;
        itemId = blank.id;
        const flask: ItemRecord = {
          ...blank,
          name: '雪花石膏瓶',
          name_en: 'Alabaster Flask',
          category: 'container',
          item_subtype: 'spring_flask',
          rarity: 'special',
          usage: '从圣泉灌装泉水并带走一次恢复效果',
          effect_description: '可从伊西斯/努特圣泉灌装泉水；饮用恢复效果直接复用目标圣泉规则（100% HP 或 100% PP）。',
          use_restrictions: '每次进出金字塔或单次探索最多使用 1 次',
          fillable_from_spring_kinds: ['isis', 'nut'],
          linked_spring_node_ids: [active.id],
          single_run_use_limit: 1,
          reuses_target_recovery_rule: true,
          draft_status: 'confirmed',
        };
        return upsertDatabaseRecord(prev, 'items', flask).project;
      },
      { label: '创建雪花石膏瓶并关联圣泉', scope: 'database' }
    );
    if (itemId) {
      onNotice(`已创建容器道具「雪花石膏瓶 (${itemId})」并绑定当前圣泉`);
    }
  };

  const handleLinkExistingItem = () => {
    if (!active || !itemToLinkId) return;
    const targetItem = allItems.find((i) => i.id === itemToLinkId);
    if (!targetItem) return;
    const nextIds = Array.from(
      new Set([...(targetItem.linked_spring_node_ids ?? []), active.id])
    );
    const nextKinds = active.spring_kind
      ? Array.from(new Set([...(targetItem.fillable_from_spring_kinds ?? []), active.spring_kind]))
      : targetItem.fillable_from_spring_kinds;
    onCommitWorkbenchChange(
      (prev) =>
        upsertDatabaseRecord(prev, 'items', {
          ...targetItem,
          linked_spring_node_ids: nextIds,
          fillable_from_spring_kinds: nextKinds,
          reuses_target_recovery_rule: true,
        }).project,
      { label: `将道具「${targetItem.name || targetItem.id}」关联至圣泉`, scope: 'database' }
    );
    setItemToLinkId('');
    onNotice(`已将 ${targetItem.name || targetItem.id} 关联到 ${active.name || active.id}`);
  };

  const handleUnlinkItem = (item: ItemRecord) => {
    if (!active) return;
    const nextIds = (item.linked_spring_node_ids ?? []).filter((id) => id !== active.id);
    onCommitWorkbenchChange(
      (prev) =>
        upsertDatabaseRecord(prev, 'items', {
          ...item,
          linked_spring_node_ids: nextIds,
        }).project,
      { label: `解除道具「${item.name || item.id}」圣泉关联`, scope: 'database' }
    );
  };

  const handleClone = (id: string) => {
    let clonedId = '';
    onCommitWorkbenchChange(
      (prev) => {
        const res = cloneDatabaseRecord(prev, 'chests_and_nodes', id);
        if (!res) return prev;
        clonedId = res.cloned.id;
        return res.project;
      },
      { label: `复制节点 (${id})`, scope: 'database' }
    );
    if (clonedId) {
      onSelectId(clonedId);
      onNotice(`已复制生成 ${clonedId}`);
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTargetId) return;
    const target = deleteTargetId;
    onCommitWorkbenchChange(
      (prev) =>
        deleteDatabaseRecords(prev, 'chests_and_nodes', [target], {
          cleanupReferences: true,
        }).project,
      { label: `删除节点 ${target}`, scope: 'database' }
    );
    setDeleteTargetId(null);
    if (selectedId === target) onSelectId(null);
    onNotice(`已删除节点 ${target}`);
  };

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      {/* Left List */}
      <aside className="w-72 shrink-0 border-r border-wb-border bg-wb-bar flex flex-col min-h-0">
        <div className="p-3 border-b border-wb-border space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-wb-ink-2">
              {mode === 'springs'
                ? `圣泉节点 (${filtered.length})`
                : `宝箱与节点 (${filtered.length})`}
            </span>
            {mode === 'chests' ? (
              <button
                type="button"
                onClick={() => handleCreateChest('normal')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>新建宝箱</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleCreateSpring('isis')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-wb-info-solid hover:opacity-90 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>新建圣泉</span>
              </button>
            )}
          </div>

          {mode === 'chests' ? (
            <>
              <div className="flex flex-wrap gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setTierFilter('all')}
                  className={`px-2 py-0.5 rounded border cursor-pointer ${
                    tierFilter === 'all'
                      ? 'bg-wb-accent-soft border-wb-accent-border text-wb-accent-text'
                      : 'bg-wb-well border-wb-border text-wb-muted'
                  }`}
                >
                  全部
                </button>
                {CHEST_TIERS.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setTierFilter(tier)}
                    className={`px-2 py-0.5 rounded border cursor-pointer ${
                      tierFilter === tier
                        ? 'bg-wb-accent-soft border-wb-accent-border text-wb-accent-text'
                        : 'bg-wb-well border-wb-border text-wb-muted'
                    }`}
                  >
                    {CHEST_TIER_META[tier].label.replace('宝箱', '')}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1 pt-0.5">
                {CHEST_TIERS.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => handleCreateChest(tier)}
                    className="px-1.5 py-0.5 rounded border border-wb-border bg-wb-well hover:bg-wb-hover text-[11px] text-wb-ink-3 cursor-pointer"
                  >
                    +{CHEST_TIER_META[tier].label.replace('宝箱', '')}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleCreateSpring('isis')}
                className="px-2 py-1.5 rounded border border-wb-info-border bg-wb-info-soft hover:bg-wb-info-soft text-[11px] text-wb-info-text cursor-pointer"
              >
                +伊西斯圣泉 (HP)
              </button>
              <button
                type="button"
                onClick={() => handleCreateSpring('nut')}
                className="px-2 py-1.5 rounded border border-wb-purple-border bg-wb-purple-soft hover:bg-wb-purple-soft text-[11px] text-wb-purple-text cursor-pointer"
              >
                +努特圣泉 (PP)
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-wb-border-subtle">
          {filtered.length === 0 ? (
            <div className="p-4 text-xs text-wb-dim">
              {mode === 'springs'
                ? '暂无圣泉节点，请点击上方快捷创建「伊西斯圣泉」或「努特圣泉」。'
                : '暂无匹配宝箱或节点，请点击上方按钮创建。'}
            </div>
          ) : (
            filtered.map((node) => {
              const isSelected = active?.id === node.id;
              const tierLabel =
                node.node_kind === 'spring'
                  ? node.spring_kind === 'nut'
                    ? '努特圣泉 · 100% PP'
                    : '伊西斯圣泉 · 100% HP'
                  : CHEST_TIER_META[node.chest_tier || 'normal']?.label || node.node_kind || '宝箱';
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => onSelectId(node.id)}
                  className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-wb-accent-soft border-l-2 border-wb-accent-border'
                      : 'hover:bg-wb-hover'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-wb-ink truncate flex items-center gap-1.5">
                      {mode === 'springs' ? (
                        <Droplets className="w-3.5 h-3.5 text-wb-info-text shrink-0" />
                      ) : (
                        <Package className="w-3.5 h-3.5 text-wb-accent-text shrink-0" />
                      )}
                      <span>{node.name || '（未命名）'}</span>
                    </span>
                    <span className="text-[10px] font-mono-tabular text-wb-accent-text shrink-0">
                      {node.id}
                    </span>
                  </div>
                  <div className="text-[11px] text-wb-muted mt-0.5 flex items-center justify-between">
                    <span>{tierLabel}</span>
                    {mode === 'springs' ? (
                      <span className={node.depleted ? 'text-wb-danger-text' : 'text-wb-ok-text'}>
                        {node.depleted ? '已枯竭' : '可用'}
                      </span>
                    ) : (
                      <span className="font-mono-tabular text-wb-dim">
                        固定 {(node.fixed_rewards ?? []).length} · 奖池 {(node.random_loot_pool ?? []).length}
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
            {mode === 'springs' ? (
              <Droplets className="w-8 h-8 text-wb-info-text" />
            ) : (
              <Package className="w-8 h-8 text-wb-accent-text" />
            )}
            <div className="text-sm font-medium text-wb-ink-2">
              {mode === 'springs' ? '尚未选择或创建圣泉' : '尚未选择或创建宝箱'}
            </div>
            <p className="text-xs max-w-md">
              {mode === 'springs'
                ? '圣泉配置伊西斯 (100% HP) 与努特 (100% PP)、枯竭与丰饶额外饮用规则，并可被雪花石膏瓶等容器道具引用复用规则。'
                : '支持普通/白银/黄金/彩虹/Boss红 5 种宝箱阶位、开启钥匙、关联遭遇条件、固定金币与奖励及可待定的随机奖池。'}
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
                    {active.name || '（未命名）'}
                  </h2>
                </div>
                <p className="text-xs text-wb-muted">
                  {mode === 'springs'
                    ? CANON_SPRING_PRESETS[active.spring_kind === 'nut' ? 'nut' : 'isis'].summary
                    : CHEST_TIER_META[active.chest_tier || 'normal']?.roleDescription ||
                      '宝箱与资源掉落配置'}
                </p>
              </div>
              <div className="flex items-center gap-2">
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
                  <span>规则与引用校验 ({activeIssues.length})</span>
                </div>
                {activeIssues.map((iss) => (
                  <div key={iss.id} className="text-wb-danger-text">
                    [{iss.severity}] {iss.title} — {iss.detail}
                  </div>
                ))}
              </div>
            )}

            {/* Common Base Fields */}
            <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
              <div className="grid grid-cols-1 @[640px]:grid-cols-4 gap-3">
                <label className="space-y-1 block">
                  <span className="text-wb-muted">名称</span>
                  <input
                    type="text"
                    value={active.name}
                    onChange={(e) => patchActive({ name: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                  />
                </label>

                {mode === 'chests' ? (
                  <>
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">节点类型 (node_kind)</span>
                      <select
                        value={active.node_kind || 'chest'}
                        onChange={(e) =>
                          patchActive({
                            node_kind: e.target.value as ResourceNodeRecord['node_kind'],
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                      >
                        <option value="chest">宝箱 (chest)</option>
                        <option value="resource">资源点 (resource)</option>
                        <option value="corpse">探索尸体 (corpse)</option>
                        <option value="other">其他节点 (other)</option>
                      </select>
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">宝箱阶位 (chest_tier)</span>
                      <select
                        value={active.chest_tier || 'normal'}
                        onChange={(e) => {
                          const nextTier = e.target.value as NonNullable<
                            ResourceNodeRecord['chest_tier']
                          >;
                          const meta = CHEST_TIER_META[nextTier];
                          patchActive({
                            chest_tier: nextTier,
                            tint_color: meta.tint,
                            is_boss_reward: nextTier === 'boss_red',
                          });
                        }}
                        className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                      >
                        {CHEST_TIERS.map((tier) => (
                          <option key={tier} value={tier}>
                            {CHEST_TIER_META[tier].label} ({tier})
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                ) : (
                  <>
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">圣泉神系 (spring_kind)</span>
                      <select
                        value={active.spring_kind || 'isis'}
                        onChange={(e) => {
                          const kind = e.target.value as 'isis' | 'nut';
                          const spec = CANON_SPRING_PRESETS[kind];
                          patchActive({
                            spring_kind: kind,
                            name: active.name || spec.name,
                            recovery_type: spec.recovery_type,
                            recovery_value: spec.recovery_value,
                            recovery_unit: spec.recovery_unit,
                            tint_color: spec.tint_color,
                          });
                        }}
                        className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                      >
                        <option value="isis">伊西斯圣泉 (HP 100%)</option>
                        <option value="nut">努特圣泉 (PP 100%)</option>
                      </select>
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">恢复类型 (recovery_type)</span>
                      <select
                        value={active.recovery_type || 'hp_percent'}
                        onChange={(e) =>
                          patchActive({
                            recovery_type: e.target.value as ResourceNodeRecord['recovery_type'],
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                      >
                        <option value="hp_percent">按百分比恢复 HP (hp_percent)</option>
                        <option value="pp_percent">按百分比恢复 PP (pp_percent)</option>
                        <option value="hp_flat">固定值恢复 HP (hp_flat)</option>
                        <option value="pp_flat">固定值恢复 PP (pp_flat)</option>
                        <option value="mixed">混合恢复 (mixed)</option>
                        <option value="tbd">待定 (tbd)</option>
                      </select>
                    </label>
                  </>
                )}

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
                <span className="text-wb-muted">说明与投放备注</span>
                <textarea
                  rows={2}
                  value={active.description ?? ''}
                  onChange={(e) => patchActive({ description: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                />
              </label>
            </section>

            {/* Chest Specific Sections */}
            {mode === 'chests' && (
              <>
                <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
                  <div className="font-semibold text-wb-ink-2">
                    开启条件、关联遭遇与阶位属性
                  </div>
                  <div className="grid grid-cols-1 @[768px]:grid-cols-2 gap-3">
                    <IdReferencePicker
                      label="开启所需钥匙道具 (required_key_item_id)"
                      project={project}
                      allowedCollections={['items']}
                      multiple={false}
                      value={active.required_key_item_id}
                      onChange={(v) => patchActive({ required_key_item_id: String(v) })}
                      onJumpToEntity={onJumpToEntity}
                    />
                    <IdReferencePicker
                      label="关联战斗遭遇 (linked_encounter_id)"
                      project={project}
                      allowedCollections={['encounters']}
                      multiple={false}
                      value={active.linked_encounter_id}
                      onChange={(v) => patchActive({ linked_encounter_id: String(v) })}
                      onJumpToEntity={onJumpToEntity}
                    />
                  </div>
                  <div className="grid grid-cols-1 @[768px]:grid-cols-3 gap-3">
                    <IdReferencePicker
                      label="前置击败遭遇 (required_defeat_encounter_id)"
                      project={project}
                      allowedCollections={['encounters']}
                      multiple={false}
                      value={active.trigger_conditions?.required_defeat_encounter_id}
                      onChange={(v) =>
                        patchActive({
                          trigger_conditions: {
                            ...(active.trigger_conditions ?? {}),
                            required_defeat_encounter_id: String(v),
                          },
                        })
                      }
                      onJumpToEntity={onJumpToEntity}
                    />
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">奖励稀有度定位 (rarity)</span>
                      <input
                        type="text"
                        value={active.rarity ?? ''}
                        onChange={(e) => patchActive({ rarity: e.target.value })}
                        placeholder="如 common / rare / epic / artifact"
                        className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">开启解锁文本条件</span>
                      <input
                        type="text"
                        value={active.trigger_conditions?.unlock_condition_text ?? ''}
                        onChange={(e) =>
                          patchActive({
                            trigger_conditions: {
                              ...(active.trigger_conditions ?? {}),
                              unlock_condition_text: e.target.value,
                            },
                          })
                        }
                        placeholder="如 Boss 战后散布 / 持有彩匙..."
                        className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-4 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(active.is_boss_reward)}
                        onChange={(e) => patchActive({ is_boss_reward: e.target.checked })}
                      />
                      <span>标记为 Boss 战后奖励</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(active.trigger_conditions?.post_boss_scatter)}
                        onChange={(e) =>
                          patchActive({
                            trigger_conditions: {
                              ...(active.trigger_conditions ?? {}),
                              post_boss_scatter: e.target.checked,
                            },
                          })
                        }
                      />
                      <span>Boss 战后地图散布触发 (post_boss_scatter)</span>
                    </label>
                  </div>
                </section>

                {/* Fixed Gold + Fixed Rewards */}
                <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-wb-ink-2">
                      固定金币与固定奖励 (fixed_gold & fixed_rewards)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next: FixedRewardEntry[] = [
                          ...(active.fixed_rewards ?? []),
                          { item_id: '', quantity: 1, notes: '' },
                        ];
                        patchActive({ fixed_rewards: next });
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-wb-accent-soft hover:bg-wb-accent-soft border border-wb-accent-border text-wb-accent-text cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>添加固定物品</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-3">
                    <NullableNumberInput
                      label="固定金币 (fixed_gold，待定留空)"
                      value={active.fixed_gold}
                      min={0}
                      onChange={(v) => patchActive({ fixed_gold: v })}
                    />
                    <IdReferencePicker
                      label="基础关联道具简表 (loot_item_ids)"
                      project={project}
                      allowedCollections={['items', 'equipments', 'materials']}
                      multiple
                      value={active.loot_item_ids}
                      onChange={(v) =>
                        patchActive({ loot_item_ids: Array.isArray(v) ? v : [] })
                      }
                      onJumpToEntity={onJumpToEntity}
                    />
                  </div>

                  {(active.fixed_rewards ?? []).map((fx, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded bg-wb-well border border-wb-border grid grid-cols-1 @[768px]:grid-cols-12 gap-2 items-end"
                    >
                      <div className="@[768px]:col-span-6">
                        <IdReferencePicker
                          label="奖励物品 (item / equipment / material)"
                          project={project}
                          allowedCollections={['items', 'equipments', 'materials']}
                          multiple={false}
                          value={fx.item_id}
                          onChange={(v) => {
                            const next = (active.fixed_rewards ?? []).map((row, i) =>
                              i === idx ? { ...row, item_id: String(v) } : row
                            );
                            patchActive({ fixed_rewards: next });
                          }}
                          onJumpToEntity={onJumpToEntity}
                        />
                      </div>
                      <div className="@[768px]:col-span-2">
                        <NullableNumberInput
                          label="数量"
                          value={fx.quantity}
                          min={1}
                          onChange={(v) => {
                            const next = (active.fixed_rewards ?? []).map((row, i) =>
                              i === idx ? { ...row, quantity: v } : row
                            );
                            patchActive({ fixed_rewards: next });
                          }}
                        />
                      </div>
                      <label className="@[768px]:col-span-3 space-y-1 block">
                        <span className="text-wb-muted">备注</span>
                        <input
                          type="text"
                          value={fx.notes ?? ''}
                          onChange={(e) => {
                            const next = (active.fixed_rewards ?? []).map((row, i) =>
                              i === idx ? { ...row, notes: e.target.value } : row
                            );
                            patchActive({ fixed_rewards: next });
                          }}
                          className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                        />
                      </label>
                      <div className="@[768px]:col-span-1 flex justify-end pb-1">
                        <button
                          type="button"
                          onClick={() =>
                            patchActive({
                              fixed_rewards: (active.fixed_rewards ?? []).filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="p-1 text-wb-dim hover:text-wb-danger-text cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </section>

                {/* Random Loot Pool */}
                <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-wb-ink-2">
                      随机奖池 (random_loot_pool · 未定概率/权重保留 null)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next: LootPoolEntry[] = [
                          ...(active.random_loot_pool ?? []),
                          {
                            item_id: '',
                            weight: null,
                            drop_rate: null,
                            min_qty: null,
                            max_qty: null,
                            rarity: '',
                            condition: '',
                          },
                        ];
                        patchActive({ random_loot_pool: next });
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong border border-wb-border text-wb-ink-2 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>添加奖池条目</span>
                    </button>
                  </div>
                  {(active.random_loot_pool ?? []).length === 0 ? (
                    <div className="text-wb-dim">
                      暂无随机奖池条目（需要随机掉落时可点击右侧添加，权重和概率支持留空待定）。
                    </div>
                  ) : (
                    (active.random_loot_pool ?? []).map((lp, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded bg-wb-well border border-wb-border space-y-2"
                      >
                        <div className="grid grid-cols-1 @[768px]:grid-cols-12 gap-2 items-end">
                          <div className="@[768px]:col-span-5">
                            <IdReferencePicker
                              label="奖池物品"
                              project={project}
                              allowedCollections={['items', 'equipments', 'materials']}
                              multiple={false}
                              value={lp.item_id}
                              onChange={(v) => {
                                const next = (active.random_loot_pool ?? []).map((row, i) =>
                                  i === idx ? { ...row, item_id: String(v) } : row
                                );
                                patchActive({ random_loot_pool: next });
                              }}
                              onJumpToEntity={onJumpToEntity}
                            />
                          </div>
                          <div className="@[768px]:col-span-2">
                            <NullableNumberInput
                              label="权重 (weight)"
                              value={lp.weight}
                              min={0}
                              onChange={(v) => {
                                const next = (active.random_loot_pool ?? []).map((row, i) =>
                                  i === idx ? { ...row, weight: v } : row
                                );
                                patchActive({ random_loot_pool: next });
                              }}
                            />
                          </div>
                          <div className="@[768px]:col-span-2">
                            <NullableNumberInput
                              label="掉率 (0~1)"
                              value={lp.drop_rate}
                              step={0.01}
                              min={0}
                              onChange={(v) => {
                                const next = (active.random_loot_pool ?? []).map((row, i) =>
                                  i === idx ? { ...row, drop_rate: v } : row
                                );
                                patchActive({ random_loot_pool: next });
                              }}
                            />
                          </div>
                          <div className="@[768px]:col-span-1">
                            <NullableNumberInput
                              label="最少"
                              value={lp.min_qty}
                              min={1}
                              onChange={(v) => {
                                const next = (active.random_loot_pool ?? []).map((row, i) =>
                                  i === idx ? { ...row, min_qty: v } : row
                                );
                                patchActive({ random_loot_pool: next });
                              }}
                            />
                          </div>
                          <div className="@[768px]:col-span-1">
                            <NullableNumberInput
                              label="最多"
                              value={lp.max_qty}
                              min={1}
                              onChange={(v) => {
                                const next = (active.random_loot_pool ?? []).map((row, i) =>
                                  i === idx ? { ...row, max_qty: v } : row
                                );
                                patchActive({ random_loot_pool: next });
                              }}
                            />
                          </div>
                          <div className="@[768px]:col-span-1 flex justify-end pb-1">
                            <button
                              type="button"
                              onClick={() =>
                                patchActive({
                                  random_loot_pool: (active.random_loot_pool ?? []).filter(
                                    (_, i) => i !== idx
                                  ),
                                })
                              }
                              className="p-1 text-wb-dim hover:text-wb-danger-text cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={lp.condition ?? ''}
                          onChange={(e) => {
                            const next = (active.random_loot_pool ?? []).map((row, i) =>
                              i === idx ? { ...row, condition: e.target.value } : row
                            );
                            patchActive({ random_loot_pool: next });
                          }}
                          placeholder="抽取前提条件（可选，如 仅高阶层出现）"
                          className="w-full px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink-2"
                        />
                      </div>
                    ))
                  )}
                </section>
              </>
            )}

            {/* Spring Specific Sections */}
            {mode === 'springs' && (
              <>
                <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
                  <div className="font-semibold text-wb-ink-2">
                    圣泉恢复规则、枯竭状态与丰饶额外饮用次数
                  </div>
                  <div className="grid grid-cols-1 @[640px]:grid-cols-4 gap-3">
                    <NullableNumberInput
                      label="恢复数值 (如 100)"
                      value={active.recovery_value}
                      min={0}
                      onChange={(v) => patchActive({ recovery_value: v })}
                    />
                    <NullableNumberInput
                      label="基础饮用次数上限 (待定留空)"
                      value={active.max_drinks}
                      min={0}
                      onChange={(v) => patchActive({ max_drinks: v })}
                    />
                    <NullableNumberInput
                      label="初始剩余次数 (待定留空)"
                      value={active.remaining_drinks}
                      min={0}
                      onChange={(v) => patchActive({ remaining_drinks: v })}
                    />
                    <label className="flex items-center gap-2 p-2.5 rounded bg-wb-well border border-wb-border cursor-pointer self-end">
                      <input
                        type="checkbox"
                        checked={Boolean(active.depleted)}
                        onChange={(e) => patchActive({ depleted: e.target.checked })}
                      />
                      <span>已枯竭 (depleted，不再触发额外次数)</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 @[768px]:grid-cols-3 gap-3 pt-2 border-t border-wb-border">
                    <IdReferencePicker
                      label="关联增益祭坛 (如 丰饶祭坛 Hapi)"
                      project={project}
                      allowedCollections={['altars']}
                      multiple={false}
                      value={active.extra_drink_rule?.boosted_by_altar_id}
                      onChange={(v) =>
                        patchActive({
                          extra_drink_rule: {
                            ...(active.extra_drink_rule ?? {}),
                            boosted_by_altar_id: String(v),
                          },
                        })
                      }
                      onJumpToEntity={onJumpToEntity}
                    />
                    <NullableNumberInput
                      label="未枯竭额外次数 (待定留空)"
                      value={active.extra_drink_rule?.extra_drinks_when_non_depleted}
                      min={0}
                      onChange={(v) =>
                        patchActive({
                          extra_drink_rule: {
                            ...(active.extra_drink_rule ?? {}),
                            extra_drinks_when_non_depleted: v,
                          },
                        })
                      }
                    />
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">额外次数规则备注</span>
                      <input
                        type="text"
                        value={active.extra_drink_rule?.rule_notes ?? ''}
                        onChange={(e) =>
                          patchActive({
                            extra_drink_rule: {
                              ...(active.extra_drink_rule ?? {}),
                              rule_notes: e.target.value,
                            },
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                      />
                    </label>
                  </div>
                </section>

                {/* Alabaster Flask & Container Linkage */}
                <section className="p-3.5 rounded-lg border border-wb-info-border bg-wb-bar space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-wb-info-text">
                      <FlaskConical className="w-4 h-4 text-wb-info-text" />
                      <span>关联容器道具（如 雪花石膏瓶 · 直接引用圣泉规则，不重复写死数值）</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateLinkedFlask}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-wb-info-soft hover:bg-wb-info-soft border border-wb-info-border text-wb-info-text cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>快速创建「雪花石膏瓶」并关联</span>
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <select
                      value={itemToLinkId}
                      onChange={(e) => setItemToLinkId(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                    >
                      <option value="">选择已有道具关联到此圣泉...</option>
                      {unlinkedCandidateItems.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name || '未命名'} ({it.id})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!itemToLinkId}
                      onClick={handleLinkExistingItem}
                      className="px-3 py-1.5 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong disabled:opacity-40 text-wb-ink-2 cursor-pointer"
                    >
                      建立引用
                    </button>
                  </div>

                  {linkedFlaskItems.length === 0 ? (
                    <div className="text-wb-dim">
                      暂无道具引用此圣泉。你可以从上方选择「雪花石膏瓶」或快捷新建。
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {linkedFlaskItems.map((it) => {
                        const isDirect = (it.linked_spring_node_ids ?? []).includes(active.id);
                        return (
                          <div
                            key={it.id}
                            className="p-2.5 rounded bg-wb-well border border-wb-border flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onJumpToEntity('items', it.id)}
                                  className="font-medium text-wb-accent-text hover:text-wb-accent-text cursor-pointer inline-flex items-center gap-1"
                                >
                                  <span>{it.name || it.id}</span>
                                  <span className="font-mono-tabular text-wb-muted">
                                    ({it.id})
                                  </span>
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                                <span className="px-1.5 py-0.5 rounded bg-wb-info-soft text-wb-info-text text-[10px]">
                                  {isDirect ? '直接绑定节点 ID' : '按圣泉类型匹配'}
                                </span>
                                {it.reuses_target_recovery_rule && (
                                  <span className="px-1.5 py-0.5 rounded bg-wb-ok-soft text-wb-ok-text text-[10px]">
                                    复用目标圣泉恢复规则
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-wb-muted">
                                单次探索上限:{' '}
                                <span className="font-mono-tabular text-wb-ink-2">
                                  {it.single_run_use_limit ?? '待定'}
                                </span>{' '}
                                · {it.effect_description || it.usage || '无说明'}
                              </div>
                            </div>
                            {isDirect && (
                              <button
                                type="button"
                                onClick={() => handleUnlinkItem(it)}
                                className="px-2 py-1 rounded border border-wb-border text-wb-muted hover:text-wb-danger-text cursor-pointer"
                              >
                                解除绑定
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* Shared Map Positions */}
            <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-wb-ink-2">
                  地图固定放置坐标 (map_positions) 与涉及楼层
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const first = project.map.floors[0];
                    if (!first) return;
                    const nextPos = [
                      ...(active.map_positions ?? []),
                      { floor_id: first.floor_id, row: 1, col: 1 },
                    ];
                    const nextFloors = Array.from(
                      new Set([...(active.floor_ids ?? []), first.floor_id])
                    );
                    patchActive({ map_positions: nextPos, floor_ids: nextFloors });
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong border border-wb-border text-wb-ink-2 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>添加坐标</span>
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
              确认删除「{deleteTargetId}」？
            </h3>
            {deleteImpact.references.length > 0 ? (
              <div className="p-3 rounded bg-wb-accent-soft border border-wb-accent-border text-wb-accent-text space-y-1 max-h-40 overflow-y-auto">
                <div>当前有 {deleteImpact.references.length} 处对象引用了该节点：</div>
                {deleteImpact.references.map((r, idx) => (
                  <div key={idx}>
                    · [{r.sourceCollectionLabel}] {r.sourceName} ({r.sourceId}) · {r.field}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-wb-muted">未检测到其他对象引用此节点。</div>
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
                onClick={handleConfirmDelete}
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
