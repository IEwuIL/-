import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  Filter,
  GitBranch,
  Layers,
  Palette,
  Plus,
  Scale,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { getSwatchBackgroundStyle } from '../schema/magicTowerSchema';
import {
  batchCloneDatabaseRecords,
  batchPatchDatabaseRecords,
  BatchPatchPayload,
  cloneDatabaseRecord,
  CthulhuAbyssProject,
  DATABASE_COLLECTIONS,
  deleteDatabaseRecords,
  exportCollectionToCsv,
  findIncomingReferences,
  findOutgoingReferences,
  getCollectionArray,
  HistoryChangeMeta,
  inspectDeleteImpact,
  RecordDraftStatus,
  upsertDatabaseRecord,
  WorkbenchDatabaseCollectionKey,
  WorkbenchRecordBase,
  WorkbenchValidationReport,
} from '../workbench';
import { BatchImportModal } from './BatchImportModal';
import { StringListInput } from './DatabaseFieldWidgets';
import {
  DatabaseEntityDetailSections,
  ITEM_MATERIAL_CATEGORIES,
  UnknownExtrasPanel,
} from './DatabaseEntityDetailSections';
import { DatabaseEntityModal } from './DatabaseEntityModal';
import { EquipmentCompareModal } from './EquipmentCompareModal';

interface DatabaseWorkspaceViewProps {
  project: CthulhuAbyssProject;
  validation: WorkbenchValidationReport;
  externalJumpTarget?: { collection: WorkbenchDatabaseCollectionKey; id: string; nonce: number } | null;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onJumpToMapFloor: (floorId: string) => void;
  onNotice: (message: string) => void;
}

const COLLECTION_GROUPS: Array<{
  title: string;
  keys: WorkbenchDatabaseCollectionKey[];
}> = [
  {
    title: '核心数值与构筑',
    keys: ['monsters', 'characters', 'classes', 'equipments', 'skills', 'buffs'],
  },
  {
    title: '道具与材料',
    keys: ['items', 'materials'],
  },
  {
    title: '遭遇、祭坛与资源交互',
    keys: ['encounters', 'chests_and_nodes', 'altars', 'shops', 'quests'],
  },
];

const SUB_FILTER_LABELS: Record<string, string> = {
  weapon: '武器',
  armor: '防具',
  accessory: '饰品',
  buff: '增益',
  debuff: '减益',
  neutral: '中性机制',
  abnormal_buff: '异常增益',
  abnormal_state: '异常状态',
  trait: '特质/常驻特性',
  artifact_state: '神器状态',
  chest: '宝箱',
  spring: '圣泉',
  corpse: '遗骸',
  resource: '资源点',
  blessing: '祝福祭坛',
  curse: '诅咒祭坛',
  demon: '恶魔祭坛',
  goddess: '女神祭坛',
  minion: '普通',
  normal: '普通',
  elite: '精英',
  boss: '首领',
  ad_melee: '物理近战',
  ap_melee: '法术近战',
  ad_ranged: '物理远程',
  ap_ranged: '法术远程',
  ad_tank: '物理坦克',
  ap_healer: '魔法治疗',
  ad_control: '物理控场',
  ap_control: '魔法控场',
  melee_dps: '物理近战（旧）',
  magic_melee: '法术近战（旧）',
  ranged_dps: '物理远程（旧）',
  magic_ranged: '法术远程（旧）',
  tank: '物理坦克（旧）',
  healer: '魔法治疗（旧）',
  control: '物理控场（旧）',
  ...Object.fromEntries(ITEM_MATERIAL_CATEGORIES.map((c) => [c.value, c.label])),
};

function triggerCsvDownload(filename: string, csvText: string) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function summarizeRecord(
  collection: WorkbenchDatabaseCollectionKey,
  rec: WorkbenchRecordBase
): string {
  const parts: string[] = [];
  if (typeof rec.name_en === 'string' && rec.name_en.trim()) {
    parts.push(rec.name_en.trim());
  }
  switch (collection) {
    case 'monsters': {
      if (rec.tier === 'boss') parts.push('boss');
      else if (rec.tier === 'elite') parts.push('elite');
      else if (typeof rec.category === 'string' && rec.category) parts.push(rec.category);
      if (typeof rec.difficulty_band === 'number') {
        parts.push(`难度 ${rec.difficulty_band} 分`);
      }
      if (typeof rec.hp_grade === 'number' || typeof rec.patk_grade === 'number') {
        parts.push(
          `档位 HP${rec.hp_grade ?? '-'}/攻${rec.patk_grade ?? '-'}/物防${rec.pdef_grade ?? '-'}/魔防${rec.mdef_grade ?? '-'}`
        );
      } else {
        parts.push(
          `HP ${typeof rec.hp === 'number' ? rec.hp : '待定'} / ATK ${
            typeof rec.atk === 'number' ? rec.atk : '待定'
          }`
        );
      }
      if (typeof rec.region === 'number') parts.push(`第${rec.region}区`);
      else if (typeof rec.region === 'string' && rec.region.trim()) parts.push(rec.region.trim());
      break;
    }
    case 'characters': {
      if (typeof rec.role === 'string' && rec.role) parts.push(rec.role);
      if (typeof rec.weapon_type === 'string' && rec.weapon_type) parts.push(rec.weapon_type);
      const art = typeof rec.artifact_id === 'string' ? rec.artifact_id : rec.exclusive_artifact_id;
      if (typeof art === 'string' && art) parts.push(`神器 ${art}`);
      break;
    }
    case 'classes': {
      if (typeof rec.role === 'string' && rec.role) parts.push(rec.role);
      else if (typeof rec.role_positioning === 'string' && rec.role_positioning.trim()) {
        parts.push(rec.role_positioning.trim());
      }
      if (Array.isArray(rec.weapon_types) && rec.weapon_types.length > 0) {
        parts.push(rec.weapon_types.join('/'));
      }
      break;
    }
    case 'equipments': {
      if (typeof rec.equipment_kind === 'string' && rec.equipment_kind) {
        parts.push(rec.equipment_kind);
      }
      if (typeof rec.slot === 'string' && rec.slot) parts.push(rec.slot);
      if (typeof rec.quality === 'string' && rec.quality) parts.push(rec.quality);
      else if (typeof rec.rarity === 'string' && rec.rarity.trim()) parts.push(rec.rarity.trim());
      if (typeof rec.craft_cost === 'number') parts.push(`造价 ${rec.craft_cost}`);
      break;
    }
    case 'skills': {
      if (typeof rec.owner_character_id === 'string' && rec.owner_character_id) {
        parts.push(rec.owner_character_id);
      }
      if (typeof rec.learn_level === 'number') {
        parts.push(`Lv.${rec.learn_level}`);
      } else {
        parts.push(`PP ${rec.pp_cost ?? '待定'}`);
      }
      if (typeof rec.target === 'string' && rec.target.trim()) parts.push(rec.target.trim());
      else if (typeof rec.target_type === 'string' && rec.target_type.trim()) {
        parts.push(rec.target_type.trim());
      }
      break;
    }
    case 'buffs': {
      if (typeof rec.category === 'string' && rec.category) parts.push(rec.category);
      else if (typeof rec.polarity === 'string' && rec.polarity) parts.push(rec.polarity);
      if (typeof rec.duration === 'string' && rec.duration.trim()) parts.push(rec.duration.trim());
      break;
    }
    case 'items':
    case 'materials': {
      if (typeof rec.category === 'string' && rec.category) parts.push(rec.category);
      if (typeof rec.quality === 'string' && rec.quality) parts.push(rec.quality);
      else if (typeof rec.rarity === 'string' && rec.rarity.trim()) parts.push(rec.rarity.trim());
      if (typeof rec.material_line === 'string' && rec.material_line) parts.push(rec.material_line);
      if (rec.unsellable) parts.push('不可售');
      if (rec.undroppable) parts.push('不可弃');
      break;
    }
    case 'chests_and_nodes': {
      if (typeof rec.node_kind === 'string') parts.push(rec.node_kind);
      if (typeof rec.chest_tier === 'string') parts.push(rec.chest_tier);
      if (typeof rec.fixed === 'boolean') parts.push(rec.fixed ? '固定内容' : '非固定');
      break;
    }
    case 'altars': {
      if (typeof rec.altar_archetype === 'string' && rec.altar_archetype) parts.push(rec.altar_archetype);
      if (typeof rec.altar_kind === 'string') parts.push(rec.altar_kind);
      parts.push(typeof rec.region === 'number' ? `区域 ${rec.region}` : '区域未定');
      break;
    }
    case 'encounters': {
      if (typeof rec.encounter_kind === 'string') parts.push(rec.encounter_kind);
      if (rec.forced) parts.push('强制');
      const allies = Array.isArray(rec.ally_slots) ? rec.ally_slots.length : 0;
      const enemies = Array.isArray(rec.enemy_slots) ? rec.enemy_slots.length : 0;
      parts.push(`${allies}友/${enemies}敌组`);
      break;
    }
    case 'shops': {
      if (typeof rec.npc_id === 'string' && rec.npc_id) parts.push(rec.npc_id);
      else if (typeof rec.shop_kind === 'string') parts.push(rec.shop_kind);
      const goods = Array.isArray(rec.goods) ? rec.goods.length : 0;
      parts.push(`${goods} 件商品`);
      break;
    }
    case 'quests': {
      if (typeof rec.giver_npc_id === 'string' && rec.giver_npc_id) parts.push(rec.giver_npc_id);
      else if (typeof rec.quest_kind === 'string') parts.push(rec.quest_kind);
      break;
    }
  }
  return parts.join(' · ') || '待完善设计字段';
}

export const DatabaseWorkspaceView: React.FC<DatabaseWorkspaceViewProps> = ({
  project,
  validation,
  externalJumpTarget,
  onCommitWorkbenchChange,
  onJumpToMapFloor,
  onNotice,
}) => {
  const [activeCollection, setActiveCollection] =
    useState<WorkbenchDatabaseCollectionKey>('monsters');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  React.useEffect(() => {
    if (!externalJumpTarget) return;
    setActiveCollection(externalJumpTarget.collection);
    setSelectedId(externalJumpTarget.id);
    setCheckedIds([]);
  }, [externalJumpTarget]);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RecordDraftStatus>('all');
  const [subFilter, setSubFilter] = useState<string>('all');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [sortBy, setSortBy] = useState<'id' | 'name' | 'status'>('id');

  // Modals & Auto-focus refs
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [quick3DModalOpen, setQuick3DModalOpen] = useState(false);
  const [createEntityModalOpen, setCreateEntityModalOpen] = useState(false);
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const [deleteDialogIds, setDeleteDialogIds] = useState<string[] | null>(null);
  const [batchEditOpen, setBatchEditOpen] = useState(false);
  const recordRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const detailScrollRef = useRef<HTMLDivElement | null>(null);

  // Batch edit form draft
  const [batchDraftStatus, setBatchDraftStatus] = useState<'' | RecordDraftStatus>('');
  const [batchCategory, setBatchCategory] = useState('');
  const [batchRarity, setBatchRarity] = useState('');
  const [batchRegion, setBatchRegion] = useState('');
  const [batchUnsellable, setBatchUnsellable] = useState<'' | 'true' | 'false'>('');
  const [batchUndroppable, setBatchUndroppable] = useState<'' | 'true' | 'false'>('');
  const [batchAddTags, setBatchAddTags] = useState<string[]>([]);
  const [batchCustomKey, setBatchCustomKey] = useState('');
  const [batchCustomValue, setBatchCustomValue] = useState('');

  const collectionMap = useMemo(
    () => new Map(DATABASE_COLLECTIONS.map((c) => [c.key, c])),
    []
  );
  const activeColDesc = collectionMap.get(activeCollection)!;

  // Index validation issues by entity_id and collection prefix
  const issuesByEntityId = useMemo(() => {
    const map = new Map<string, typeof validation.issues>();
    for (const issue of validation.issues) {
      if (!issue.entity_id) continue;
      const arr = map.get(issue.entity_id) ?? [];
      arr.push(issue);
      map.set(issue.entity_id, arr);
    }
    return map;
  }, [validation.issues]);

  const errorCountByCollection = useMemo(() => {
    const counts = new Map<WorkbenchDatabaseCollectionKey, number>();
    for (const col of DATABASE_COLLECTIONS) {
      const list = getCollectionArray(project, col.key);
      let cnt = 0;
      for (const rec of list) {
        const listIssues = issuesByEntityId.get(rec.id) ?? [];
        if (listIssues.some((i) => i.severity === 'error')) cnt++;
      }
      counts.set(col.key, cnt);
    }
    return counts;
  }, [project, issuesByEntityId]);

  const records = useMemo(
    () => getCollectionArray(project, activeCollection),
    [project, activeCollection]
  );

  // Dynamic subfilter options from existing collection records
  const subFilterOptions = useMemo(() => {
    const opts = new Set<string>();
    records.forEach((r) => {
      if (activeCollection === 'equipments' && typeof r.equipment_kind === 'string' && r.equipment_kind) {
        opts.add(r.equipment_kind);
      } else if (activeCollection === 'classes' && typeof r.role === 'string' && r.role) {
        opts.add(r.role);
      } else if (activeCollection === 'buffs' && typeof r.polarity === 'string' && r.polarity) {
        opts.add(r.polarity);
      } else if (typeof r.category === 'string' && r.category) {
        opts.add(r.category);
      } else if (typeof r.node_kind === 'string' && r.node_kind) {
        opts.add(r.node_kind);
      } else if (typeof r.altar_kind === 'string' && r.altar_kind) {
        opts.add(r.altar_kind);
      }
    });
    return Array.from(opts);
  }, [records, activeCollection]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = records.filter((rec) => {
      if (statusFilter !== 'all') {
        const st: RecordDraftStatus = rec.draft_status === 'draft' ? 'draft' : 'confirmed';
        if (st !== statusFilter) return false;
      }
      if (subFilter !== 'all') {
        const val =
          activeCollection === 'equipments'
            ? rec.equipment_kind
            : activeCollection === 'classes'
            ? rec.role
            : activeCollection === 'buffs'
            ? rec.polarity
            : rec.category ?? rec.node_kind ?? rec.altar_kind;
        if (val !== subFilter) return false;
      }
      if (onlyIssues) {
        const entIssues = issuesByEntityId.get(rec.id) ?? [];
        if (entIssues.length === 0) return false;
      }
      if (q) {
        const hay = [
          rec.id,
          rec.name,
          typeof rec.name_en === 'string' ? rec.name_en : '',
          typeof rec.description === 'string' ? rec.description : '',
          typeof rec.region === 'number' || typeof rec.region === 'string' ? String(rec.region) : '',
          typeof rec.quality === 'string' ? rec.quality : '',
          typeof rec.rarity === 'string' ? rec.rarity : '',
          typeof rec.category === 'string' ? rec.category : '',
          typeof rec.role === 'string' ? rec.role : '',
          typeof rec.notes === 'string' ? rec.notes : '',
          Array.isArray(rec.tags) ? rec.tags.join(' ') : '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') {
        return (a.name || a.id).localeCompare(b.name || b.id, 'zh-Hans-CN');
      }
      if (sortBy === 'status') {
        const sa = a.draft_status === 'draft' ? 1 : 0;
        const sb = b.draft_status === 'draft' ? 1 : 0;
        return sa !== sb ? sb - sa : a.id.localeCompare(b.id);
      }
      return a.id.localeCompare(b.id, undefined, { numeric: true });
    });
  }, [records, searchQuery, statusFilter, subFilter, onlyIssues, sortBy, activeCollection, issuesByEntityId]);

  const activeRecord = useMemo(() => {
    if (selectedId) {
      const found = records.find((r) => r.id === selectedId);
      if (found) return found;
    }
    return filteredRecords[0] ?? records[0] ?? null;
  }, [records, filteredRecords, selectedId]);

  const switchCollection = (col: WorkbenchDatabaseCollectionKey) => {
    setActiveCollection(col);
    setSelectedId(null);
    setCheckedIds([]);
    setSubFilter('all');
  };

  const handleJumpToEntity = (targetCollection: WorkbenchDatabaseCollectionKey, id: string) => {
    setActiveCollection(targetCollection);
    setSelectedId(id);
    setCheckedIds([]);
    setSubFilter('all');
    setSearchQuery('');
  };

  useEffect(() => {
    if (!pendingFocusId || activeRecord?.id !== pendingFocusId) return;
    const rafId = requestAnimationFrame(() => {
      recordRowRefs.current
        .get(pendingFocusId)
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      detailScrollRef.current?.scrollTo({ top: 0 });
      nameInputRef.current?.focus();
      setPendingFocusId(null);
    });
    return () => cancelAnimationFrame(rafId);
  }, [pendingFocusId, activeRecord?.id]);

  const handleOpenCreateEntity = () => {
    setCreateEntityModalOpen(true);
  };

  const handleCloneSingle = (sourceId: string) => {
    let newId = '';
    onCommitWorkbenchChange(
      (prev) => {
        const res = cloneDatabaseRecord(prev, activeCollection, sourceId);
        if (!res) return prev;
        newId = res.cloned.id;
        return res.project;
      },
      { label: `复制${activeColDesc.label} (${sourceId})`, scope: 'database' }
    );
    if (newId) {
      setSelectedId(newId);
      onNotice(`已复制生成新记录 ${newId}（已分配全新唯一 ID）`);
    }
  };

  const handleBatchClone = () => {
    if (checkedIds.length === 0) return;
    let count = 0;
    let firstId = '';
    onCommitWorkbenchChange(
      (prev) => {
        const res = batchCloneDatabaseRecords(prev, activeCollection, checkedIds);
        count = res.clonedList.length;
        firstId = res.clonedList[0]?.id ?? '';
        return res.project;
      },
      { label: `批量复制 ${checkedIds.length} 条${activeColDesc.label}`, scope: 'database' }
    );
    if (count > 0) {
      if (firstId) setSelectedId(firstId);
      setCheckedIds([]);
      onNotice(`已批量复制 ${count} 条记录并分配独立唯一 ID`);
    }
  };

  const handlePatchActiveRecord = (patch: Partial<WorkbenchRecordBase>) => {
    if (!activeRecord) return;
    const nextRec: WorkbenchRecordBase = {
      ...activeRecord,
      ...patch,
      id: activeRecord.id,
    };
    onCommitWorkbenchChange(
      (prev) => upsertDatabaseRecord(prev, activeCollection, nextRec).project,
      {
        label: `编辑${activeColDesc.label}「${nextRec.name || nextRec.id}」`,
        scope: 'database',
        coalesceKey: `db_edit_${activeCollection}_${activeRecord.id}`,
      }
    );
  };

  const handlePatchUnknownField = (key: string, val: unknown, remove?: boolean) => {
    if (!activeRecord) return;
    const nextRec: WorkbenchRecordBase = { ...activeRecord };
    if (remove) {
      delete nextRec[key];
    } else {
      nextRec[key] = val;
    }
    onCommitWorkbenchChange(
      (prev) => upsertDatabaseRecord(prev, activeCollection, nextRec).project,
      {
        label: `更新扩展字段 ${activeRecord.id}.${key}`,
        scope: 'database',
        coalesceKey: `db_extra_${activeRecord.id}_${key}`,
      }
    );
  };

  const handleApplyBatchEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (checkedIds.length === 0) return;
    const patch: BatchPatchPayload = {};
    if (batchDraftStatus) patch.draft_status = batchDraftStatus;
    if (batchCategory.trim()) patch.category = batchCategory.trim();
    if (batchRarity.trim()) patch.rarity = batchRarity.trim();
    if (batchRegion.trim()) {
      const regNum = Number(batchRegion.trim());
      patch.region =
        project.ca_contract && Number.isInteger(regNum) && regNum >= 1 && regNum <= 5
          ? regNum
          : batchRegion.trim();
    }
    if (batchUnsellable === 'true') patch.unsellable = true;
    else if (batchUnsellable === 'false') patch.unsellable = false;
    if (batchUndroppable === 'true') patch.undroppable = true;
    else if (batchUndroppable === 'false') patch.undroppable = false;
    if (batchAddTags.length > 0) patch.addTags = batchAddTags;
    if (batchCustomKey.trim()) {
      patch.customFieldKey = batchCustomKey.trim();
      patch.customFieldValue = batchCustomValue;
    }

    let updated = 0;
    onCommitWorkbenchChange(
      (prev) => {
        const res = batchPatchDatabaseRecords(prev, activeCollection, checkedIds, patch);
        updated = res.updatedCount;
        return res.project;
      },
      { label: `批量编辑 ${checkedIds.length} 条${activeColDesc.label}`, scope: 'database' }
    );
    setBatchEditOpen(false);
    setBatchDraftStatus('');
    setBatchCategory('');
    setBatchRarity('');
    setBatchRegion('');
    setBatchUnsellable('');
    setBatchUndroppable('');
    setBatchAddTags([]);
    setBatchCustomKey('');
    setBatchCustomValue('');
    onNotice(`已批量更新 ${updated} 条${activeColDesc.label}记录`);
  };

  const deleteImpact = useMemo(
    () => (deleteDialogIds ? inspectDeleteImpact(project, deleteDialogIds) : null),
    [project, deleteDialogIds]
  );

  const handleConfirmDelete = (cleanupReferences: boolean) => {
    if (!deleteDialogIds || deleteDialogIds.length === 0) return;
    const targets = deleteDialogIds;
    let deleted = 0;
    onCommitWorkbenchChange(
      (prev) => {
        const res = deleteDatabaseRecords(prev, activeCollection, targets, { cleanupReferences });
        deleted = res.deletedCount;
        return res.project;
      },
      {
        label: `删除 ${targets.length} 条${activeColDesc.label}${cleanupReferences ? '（并清理引用）' : ''}`,
        scope: 'database',
      }
    );
    setDeleteDialogIds(null);
    setCheckedIds((prev) => prev.filter((id) => !targets.includes(id)));
    if (selectedId && targets.includes(selectedId)) {
      setSelectedId(null);
    }
    onNotice(
      `已删除 ${deleted} 条记录${cleanupReferences ? '并同步清理关联引用' : '（保留悬空引用用于后续排查）'}`
    );
  };

  const activeIncomingRefs = useMemo(
    () => (activeRecord ? findIncomingReferences(project, activeRecord.id) : []),
    [project, activeRecord]
  );

  const activeOutgoingRefs = useMemo(
    () =>
      activeRecord
        ? findOutgoingReferences(project, activeCollection, activeRecord)
        : [],
    [project, activeCollection, activeRecord]
  );

  const activeRecordIssues = useMemo(
    () => (activeRecord ? issuesByEntityId.get(activeRecord.id) ?? [] : []),
    [activeRecord, issuesByEntityId]
  );

  const supportsQuick3DModal =
    activeCollection === 'monsters' ||
    activeCollection === 'chests_and_nodes' ||
    activeCollection === 'altars' ||
    activeCollection === 'items';

  const compareEquipments = useMemo(() => {
    if (activeCollection !== 'equipments') return [];
    const checkedSet = new Set(checkedIds);
    return records.filter((r) => checkedSet.has(r.id));
  }, [activeCollection, checkedIds, records]);

  const allVisibleChecked =
    filteredRecords.length > 0 && filteredRecords.every((r) => checkedIds.includes(r.id));

  return (
    <div className="flex h-full min-h-0 bg-wb-bg text-wb-ink">
      {/* Left Sidebar: Collection Selector */}
      <aside className="w-44 @[1100px]:w-56 shrink-0 border-r border-wb-border bg-wb-bar flex flex-col min-h-0">
        <div className="px-4 py-3 border-b border-wb-border">
          <div className="text-xs font-semibold text-wb-ink-strong">核心游戏数据库</div>
          <div className="text-[11px] font-mono-tabular text-wb-muted mt-0.5">
            {validation.stats.totalEntities} 条实体 · {validation.errorCount} 错误 ·{' '}
            {validation.warningCount} 警告
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-4">
          {COLLECTION_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-2 text-[11px] font-medium text-wb-dim">{group.title}</div>
              {group.keys.map((key) => {
                const desc = collectionMap.get(key);
                if (!desc) return null;
                const count = getCollectionArray(project, key).length;
                const errCount = errorCountByCollection.get(key) ?? 0;
                const isActive = activeCollection === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => switchCollection(key)}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-wb-accent-soft text-wb-accent-text border border-wb-accent-border'
                        : 'text-wb-ink-3 border border-transparent hover:bg-wb-hover hover:text-wb-ink-strong'
                    }`}
                  >
                    <span className="truncate">{desc.label}</span>
                    <span className="flex items-center gap-1.5 font-mono-tabular text-[11px]">
                      {errCount > 0 && (
                        <span className="text-wb-danger-text" title={`${errCount} 条存在校验错误`}>
                          !{errCount}
                        </span>
                      )}
                      <span className="text-wb-muted">{count}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="p-3 border-t border-wb-border space-y-1.5 text-xs">
          <button
            type="button"
            onClick={() => {
              const csv = exportCollectionToCsv(activeCollection, records);
              triggerCsvDownload(`${activeCollection}_${project.meta.project_id}.csv`, csv);
              onNotice(`已导出「${activeColDesc.label}」为 CSV 表格`);
            }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-wb-ink-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-wb-accent-text" />
            <span>导出当前大类CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-wb-border bg-wb-well hover:bg-wb-hover text-wb-ink-3 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>导入当前大类CSV</span>
          </button>
        </div>
      </aside>

      {/* Middle Column: Search, Filters, Batch Actions, and Record Table */}
      <section className="w-[17rem] @[1120px]:w-[20.5rem] @[1280px]:w-[25rem] shrink-0 border-r border-wb-border bg-wb-bar flex flex-col min-h-0">
        <div className="p-3 border-b border-wb-border space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-wb-ink-strong">
                {activeColDesc.label}
                <span className="ml-2 text-xs font-mono-tabular text-wb-muted">
                  ({filteredRecords.length}/{records.length})
                </span>
              </h2>
              <div className="text-[11px] font-mono-tabular text-wb-dim">
                标识前缀 (ID): {activeColDesc.defaultPrefix}-001
              </div>
            </div>
            <button
              type="button"
              onClick={handleOpenCreateEntity}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-xs font-semibold text-wb-accent-fg cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新建实体</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-wb-dim absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              placeholder="搜索 ID / 中文名 / 英文名 / 标签 / 区域..."
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-wb-well border border-wb-border text-xs text-wb-ink focus:outline-none focus:border-wb-accent-border"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | RecordDraftStatus)}
              className="px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink-2"
            >
              <option value="all">全部状态</option>
              <option value="confirmed">已定稿</option>
              <option value="draft">待定草稿</option>
            </select>

            {subFilterOptions.length > 0 && (
              <select
                value={subFilter}
                onChange={(e) => setSubFilter(e.target.value)}
                className="px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink-2 max-w-[130px]"
              >
                <option value="all">全部分类</option>
                {subFilterOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {SUB_FILTER_LABELS[opt] ?? '自定义分类'}
                  </option>
                ))}
              </select>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'id' | 'name' | 'status')}
              className="px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink-2"
            >
              <option value="id">按编号排序</option>
              <option value="name">按名称排序</option>
              <option value="status">草稿优先</option>
            </select>

            <label className="inline-flex items-center gap-1 px-2 py-1 rounded border border-wb-border bg-wb-well text-wb-ink-3 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyIssues}
                onChange={(e) => setOnlyIssues(e.target.checked)}
              />
              <Filter className="w-3 h-3 text-wb-accent-text" />
              <span>仅看问题</span>
            </label>
          </div>

          {/* Multi-select & Batch Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
            <label className="inline-flex items-center gap-1.5 text-wb-ink-3 cursor-pointer">
              <input
                type="checkbox"
                checked={allVisibleChecked}
                onChange={(e) => {
                  if (e.target.checked) {
                    setCheckedIds(filteredRecords.map((r) => r.id));
                  } else {
                    setCheckedIds([]);
                  }
                }}
              />
              <span>全选当前列表 ({checkedIds.length})</span>
            </label>

            {checkedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={handleBatchClone}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong border border-wb-border text-wb-ink-2 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>批量复制</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBatchEditOpen(true)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong border border-wb-border text-wb-ink-2 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>批量改字段</span>
                </button>
                {activeCollection === 'equipments' && (
                  <button
                    type="button"
                    disabled={compareEquipments.length < 2 || compareEquipments.length > 4}
                    onClick={() => setCompareModalOpen(true)}
                    title="勾选 2~4 件装备即可横向对比"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-wb-accent-soft hover:bg-wb-accent-soft border border-wb-accent-border disabled:opacity-40 text-wb-accent-text cursor-pointer"
                  >
                    <Scale className="w-3 h-3" />
                    <span>对比({compareEquipments.length})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDeleteDialogIds([...checkedIds])}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-wb-danger-soft hover:bg-wb-danger-soft border border-wb-danger-border text-wb-danger-text cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>批量删除</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Record List */}
        <div className="flex-1 overflow-y-auto divide-y divide-wb-border-subtle">
          {filteredRecords.length === 0 ? (
            <div className="p-8 text-center space-y-2 text-xs text-wb-muted">
              <div>当前条件下暂无{activeColDesc.label}记录</div>
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleOpenCreateEntity}
                  className="px-3 py-1.5 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg font-semibold cursor-pointer"
                >
                  + 新建实体
                </button>
                <button
                  type="button"
                  onClick={() => setImportModalOpen(true)}
                  className="px-3 py-1.5 rounded-lg border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-wb-ink-2 cursor-pointer"
                >
                  批量粘贴 / 导入
                </button>
              </div>
            </div>
          ) : (
            filteredRecords.map((rec) => {
              const isSelected = activeRecord?.id === rec.id;
              const isChecked = checkedIds.includes(rec.id);
              const entIssues = issuesByEntityId.get(rec.id) ?? [];
              const hasErr = entIssues.some((i) => i.severity === 'error');
              const isDraft = rec.draft_status === 'draft';
              const tint = typeof rec.tint_color === 'string' ? rec.tint_color : undefined;

              return (
                <div
                  key={rec.id}
                  ref={(el) => {
                    if (el) recordRowRefs.current.set(rec.id, el);
                    else recordRowRefs.current.delete(rec.id);
                  }}
                  onClick={() => setSelectedId(rec.id)}
                  className={`flex items-start gap-2.5 px-3 py-2.5 cursor-pointer transition-colors ${
                    isSelected ? 'bg-wb-accent-soft' : 'hover:bg-wb-hover'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      setCheckedIds((prev) =>
                        e.target.checked
                          ? [...prev, rec.id]
                          : prev.filter((id) => id !== rec.id)
                      );
                    }}
                    className="mt-1 shrink-0"
                  />

                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {tint && (
                          <span
                            className="w-2.5 h-2.5 rounded-sm border border-wb-border-strong shrink-0"
                            style={getSwatchBackgroundStyle(tint)}
                          />
                        )}
                        <span className="text-xs font-medium text-wb-ink-strong truncate">
                          {rec.name?.trim() || '（未命名草稿）'}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono-tabular text-wb-accent-text shrink-0">
                        {rec.id}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-wb-muted">
                      <span className="truncate">{summarizeRecord(activeCollection, rec)}</span>
                      <span className="shrink-0 flex items-center gap-1.5 font-mono-tabular">
                        {isDraft && <span className="text-wb-dim">草稿</span>}
                        {hasErr && <span className="text-wb-danger-text">错误</span>}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Right Column: Unified Detail Inspector */}
      <section className="flex-1 min-w-0 flex flex-col bg-wb-bg min-h-0">
        {!activeRecord ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <FileSpreadsheet className="w-10 h-10 text-wb-dim" />
            <div className="text-sm font-medium text-wb-ink-3">
              当前集合（{activeColDesc.label}）尚无记录
            </div>
            <p className="text-xs text-wb-dim max-w-md">
              可以新建空白设计草稿（未定字段可保留空值），或从 Excel / 飞书表格 / CSV / JSON 批量粘贴导入。
            </p>
            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleOpenCreateEntity}
                className="px-4 py-2 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-xs font-semibold text-wb-accent-fg cursor-pointer"
              >
                + 新建实体
              </button>
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="px-4 py-2 rounded-lg border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-xs text-wb-ink-2 cursor-pointer"
              >
                批量导入表格 / JSON
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Inspector Sticky Header */}
            <div className="px-6 py-3.5 border-b border-wb-border bg-wb-bar flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-tabular text-xs font-semibold text-wb-accent-text">
                    {activeRecord.id}
                  </span>
                  <span className="text-wb-dim">·</span>
                  <h3 className="text-sm font-semibold text-wb-ink-strong truncate">
                    {activeRecord.name?.trim() || '未命名设计草稿'}
                  </h3>
                  <span className="text-wb-dim">·</span>
                  <button
                    type="button"
                    onClick={() =>
                      handlePatchActiveRecord({
                        draft_status:
                          activeRecord.draft_status === 'draft' ? 'confirmed' : 'draft',
                      })
                    }
                    className={`text-xs cursor-pointer ${
                      activeRecord.draft_status === 'draft'
                        ? 'text-wb-accent-text hover:text-wb-accent-text'
                        : 'text-wb-ok-text hover:text-wb-ok-text'
                    }`}
                    title="点击切换定稿 / 草稿状态"
                  >
                    {activeRecord.draft_status === 'draft' ? '状态: 设计草稿（待定）' : '状态: 已定稿'}
                  </button>
                </div>
                <div className="text-[11px] text-wb-muted mt-0.5">
                  稳定唯一 ID 锁定不可改 · 修改显示名称不会破坏任何引用关系
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCloneSingle(activeRecord.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-xs text-wb-ink-2 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>复制此记录</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteDialogIds([activeRecord.id])}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-wb-danger-border bg-wb-danger-soft hover:bg-wb-danger-soft text-xs text-wb-danger-text cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>删除</span>
                </button>
              </div>
            </div>

            {/* Scrollable Detail Content */}
            <div ref={detailScrollRef} className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Record-level validation feedback (info/warning/error) */}
              {activeRecordIssues.length > 0 && (
                <div className="space-y-1.5">
                  {activeRecordIssues.map((issue) => (
                    <div
                      key={issue.id}
                      className={`px-3.5 py-2 rounded-lg border text-xs flex items-start gap-2 ${
                        issue.severity === 'error'
                          ? 'bg-wb-danger-soft border-wb-danger-border text-wb-danger-text'
                          : issue.severity === 'warning'
                          ? 'bg-wb-accent-soft border-wb-accent-border text-wb-ink-strong'
                          : 'bg-wb-well border-wb-border text-wb-ink-3'
                      }`}
                    >
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          issue.severity === 'error'
                            ? 'text-wb-danger-text'
                            : issue.severity === 'warning'
                            ? 'text-wb-accent-text'
                            : 'text-wb-info-text'
                        }`}
                      />
                      <div>
                        <div className="font-medium">{issue.title}</div>
                        <div className="text-[11px] opacity-85">{issue.detail}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Common Identity & Notes Block */}
              <div className="p-4 rounded-xl bg-wb-panel border border-wb-border space-y-3 text-xs">
                {supportsQuick3DModal && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-wb-border">
                    <button
                      type="button"
                      onClick={() => setQuick3DModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-wb-accent-border bg-wb-accent-soft hover:bg-wb-accent-soft text-wb-accent-text cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>快速配置与3D模型</span>
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="text-wb-muted">中文名 (name_zh)</span>
                    <input
                      ref={nameInputRef}
                      type="text"
                      value={activeRecord.name ?? ''}
                      placeholder="填写名称（草稿可暂留空）"
                      onChange={(e) => handlePatchActiveRecord({ name: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong focus:outline-none focus:border-wb-accent-border"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-wb-muted">英文名 (name_en)</span>
                    <input
                      type="text"
                      value={typeof activeRecord.name_en === 'string' ? activeRecord.name_en : ''}
                      placeholder="可选英文名"
                      onChange={(e) => handlePatchActiveRecord({ name_en: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
                    />
                  </label>
                </div>

                <label className="space-y-1 block">
                  <span className="text-wb-muted">内部备注 (notes)</span>
                  <textarea
                    rows={4}
                    value={
                      activeRecord.notes !== undefined
                        ? activeRecord.notes
                        : [
                            typeof activeRecord.description === 'string'
                              ? activeRecord.description.trim()
                              : '',
                            Array.isArray(activeRecord.tags) && activeRecord.tags.length > 0
                              ? activeRecord.tags.join('、')
                              : '',
                          ]
                            .filter(Boolean)
                            .join('\n')
                    }
                    placeholder="填写内部备注、标签、条目设定说明或协作注释..."
                    onChange={(e) => handlePatchActiveRecord({ notes: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-wb-well border border-wb-border text-wb-ink resize-y"
                  />
                </label>
              </div>

              {/* Collection-specific detail section */}
              <div className="p-4 rounded-xl bg-wb-panel border border-wb-border">
                <DatabaseEntityDetailSections
                  collection={activeCollection}
                  record={activeRecord}
                  project={project}
                  onPatch={handlePatchActiveRecord}
                  onJumpToEntity={handleJumpToEntity}
                />
              </div>

              {/* Reference & Impact Inspector */}
              <div className="grid grid-cols-1 @[1024px]:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-wb-panel border border-wb-border space-y-2.5">
                  <div className="flex items-center gap-2 text-wb-ink-2 font-medium">
                    <GitBranch className="w-3.5 h-3.5 text-wb-accent-text" />
                    <span>本条主动引用 ({activeOutgoingRefs.length})</span>
                  </div>
                  {activeOutgoingRefs.length === 0 ? (
                    <div className="text-[11px] text-wb-dim">尚未关联其他数据库记录或楼层</div>
                  ) : (
                    <div className="space-y-1.5">
                      {activeOutgoingRefs.map((ref, idx) => (
                        <div
                          key={`${ref.field}_${ref.targetId}_${idx}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-wb-well border border-wb-border"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-mono-tabular text-wb-dim mr-2">
                              {ref.field}
                            </span>
                            <span className={ref.missing ? 'text-wb-danger-text' : 'text-wb-ink-2'}>
                              {ref.resolvedName || (ref.missing ? '缺失对象' : ref.targetId)}
                            </span>
                            <span className="ml-1.5 font-mono-tabular text-wb-muted">
                              ({ref.targetId})
                            </span>
                          </div>
                          {!ref.missing && ref.targetType === 'database' && ref.resolvedCollection && (
                            <button
                              type="button"
                              onClick={() =>
                                handleJumpToEntity(ref.resolvedCollection!, ref.targetId)
                              }
                              className="inline-flex items-center gap-0.5 text-[11px] text-wb-accent-text hover:text-wb-accent-text cursor-pointer shrink-0"
                            >
                              <span>查看</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          )}
                          {!ref.missing && ref.targetType === 'floor' && (
                            <button
                              type="button"
                              onClick={() => onJumpToMapFloor(ref.targetId)}
                              className="inline-flex items-center gap-0.5 text-[11px] text-wb-accent-text hover:text-wb-accent-text cursor-pointer shrink-0"
                            >
                              <span>前往楼层</span>
                              <Layers className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-wb-panel border border-wb-border space-y-2.5">
                  <div className="flex items-center gap-2 text-wb-ink-2 font-medium">
                    <GitBranch className="w-3.5 h-3.5 text-wb-ok-text" />
                    <span>被全项目引用 ({activeIncomingRefs.length})</span>
                  </div>
                  {activeIncomingRefs.length === 0 ? (
                    <div className="text-[11px] text-wb-dim">
                      当前无其他数据表或地图格位引用该记录
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto">
                      {activeIncomingRefs.map((ref, idx) => (
                        <div
                          key={`${ref.sourceKind}_${ref.sourceId}_${ref.field}_${idx}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-wb-well border border-wb-border"
                        >
                          <div className="min-w-0 truncate">
                            <span className="text-wb-muted mr-1.5">
                              [{ref.sourceCollectionLabel}]
                            </span>
                            <span className="text-wb-ink">{ref.sourceName}</span>
                            <span className="ml-1.5 font-mono-tabular text-wb-dim">
                              · {ref.field}
                            </span>
                          </div>
                          {ref.sourceKind === 'database' && ref.sourceCollection && (
                            <button
                              type="button"
                              onClick={() =>
                                handleJumpToEntity(ref.sourceCollection!, ref.sourceId)
                              }
                              className="inline-flex items-center gap-0.5 text-[11px] text-wb-accent-text hover:text-wb-accent-text cursor-pointer shrink-0"
                            >
                              <span>跳转</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          )}
                          {(ref.sourceKind === 'map_cell' || ref.sourceKind === 'map_overlap') &&
                            ref.floorId && (
                              <button
                                type="button"
                                onClick={() => onJumpToMapFloor(ref.floorId!)}
                                className="inline-flex items-center gap-0.5 text-[11px] text-wb-ok-text hover:text-wb-ok-text cursor-pointer shrink-0"
                              >
                                <span>去地图查看</span>
                                <Layers className="w-3 h-3" />
                              </button>
                            )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Unknown Extension Fields Panel */}
              <UnknownExtrasPanel
                collection={activeCollection}
                record={activeRecord}
                onPatchUnknown={handlePatchUnknownField}
              />
            </div>
          </>
        )}
      </section>

      {/* Batch Import Modal */}
      <BatchImportModal
        open={importModalOpen}
        collection={activeCollection}
        project={project}
        onClose={() => setImportModalOpen(false)}
        onConfirmImport={(nextProject, summary) => {
          onCommitWorkbenchChange(() => nextProject, {
            label: `批量导入${activeColDesc.label} (+${summary.createdCount}/~${summary.updatedCount})`,
            scope: 'database',
          });
          onNotice(
            `批量导入完成：新增 ${summary.createdCount} 条，覆盖更新 ${summary.updatedCount} 条（支持撤销）`
          );
        }}
      />

      {/* Equipment Comparison Modal */}
      <EquipmentCompareModal
        open={compareModalOpen}
        equipments={compareEquipments}
        project={project}
        onClose={() => setCompareModalOpen(false)}
      />

      {/* Unified Create Entity Modal + Quick 3D Modal */}
      <DatabaseEntityModal
        open={createEntityModalOpen || (quick3DModalOpen && Boolean(supportsQuick3DModal && activeRecord))}
        collection={activeCollection}
        editingRecord={createEntityModalOpen ? null : activeRecord}
        allowBlankName={createEntityModalOpen}
        project={project}
        onClose={() => {
          setCreateEntityModalOpen(false);
          setQuick3DModalOpen(false);
        }}
        onSave={(col, rec, isNewRec) => {
          onCommitWorkbenchChange(
            (prev) => upsertDatabaseRecord(prev, col, rec).project,
            {
              label: isNewRec
                ? `新建${activeColDesc.label}「${rec.name || rec.id}」`
                : `更新${activeColDesc.label} 3D 外观「${rec.name || rec.id}」`,
              scope: 'database',
            }
          );
          if (isNewRec) {
            setSearchQuery('');
            setSubFilter('all');
            setOnlyIssues(false);
            const recStatus: RecordDraftStatus = rec.draft_status === 'draft' ? 'draft' : 'confirmed';
            if (statusFilter !== 'all' && statusFilter !== recStatus) {
              setStatusFilter('all');
            }
            setSelectedId(rec.id);
            setPendingFocusId(rec.id);
            onNotice(`已新建实体「${rec.name || rec.id}」并聚焦`);
          } else {
            onNotice(`已同步「${rec.name || rec.id}」到数据库与关联地图实体`);
          }
        }}
      />

      {/* Batch Edit Field Modal */}
      {batchEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-wb-backdrop p-4">
          <form
            onSubmit={handleApplyBatchEdit}
            className="w-full max-w-lg rounded-xl border border-wb-border-strong bg-wb-panel shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-wb-border bg-wb-bar">
              <h3 className="text-sm font-semibold text-wb-ink-strong">
                批量修改字段（已选 {checkedIds.length} 条{activeColDesc.label}）
              </h3>
              <p className="text-[11px] text-wb-muted mt-0.5">
                仅填写需要统一修改的字段；留空的字段将保持原值不变。操作支持单步撤销。
              </p>
            </div>
            <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="text-wb-muted">草稿状态 (draft_status)</span>
                  <select
                    value={batchDraftStatus}
                    onChange={(e) =>
                      setBatchDraftStatus(e.target.value as '' | RecordDraftStatus)
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
                  >
                    <option value="">（保持原值）</option>
                    <option value="confirmed">已定稿</option>
                    <option value="draft">设计草稿</option>
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-wb-muted">稀有度 (rarity)</span>
                  <input
                    type="text"
                    value={batchRarity}
                    placeholder="留空不修改"
                    onChange={(e) => setBatchRarity(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
                  />
                </label>
              </div>

              {(activeCollection === 'items' || activeCollection === 'materials') && (
                <>
                  <label className="space-y-1 block">
                    <span className="text-wb-muted">统一分类 (category)</span>
                    <select
                      value={batchCategory}
                      onChange={(e) => setBatchCategory(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
                    >
                      <option value="">（保持原值）</option>
                      {ITEM_MATERIAL_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">不可出售 (unsellable)</span>
                      <select
                        value={batchUnsellable}
                        onChange={(e) =>
                          setBatchUnsellable(e.target.value as '' | 'true' | 'false')
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
                      >
                        <option value="">（保持原值）</option>
                        <option value="true">设为不可出售</option>
                        <option value="false">允许出售</option>
                      </select>
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">不可丢弃 (undroppable)</span>
                      <select
                        value={batchUndroppable}
                        onChange={(e) =>
                          setBatchUndroppable(e.target.value as '' | 'true' | 'false')
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
                      >
                        <option value="">（保持原值）</option>
                        <option value="true">设为不可丢弃</option>
                        <option value="false">允许丢弃</option>
                      </select>
                    </label>
                  </div>
                </>
              )}

              {activeCollection === 'monsters' && (
                <label className="space-y-1 block">
                  <span className="text-wb-muted">所属区域 (region)</span>
                  <input
                    type="text"
                    value={batchRegion}
                    placeholder="留空不修改"
                    onChange={(e) => setBatchRegion(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
                  />
                </label>
              )}

              <StringListInput
                label="批量追加标签 (tags)"
                values={batchAddTags}
                onChange={setBatchAddTags}
              />

              <div className="grid grid-cols-2 gap-2 pt-1">
                <input
                  type="text"
                  value={batchCustomKey}
                  placeholder="自定义扩展字段键名 (key，可选)"
                  onChange={(e) => setBatchCustomKey(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
                />
                <input
                  type="text"
                  value={batchCustomValue}
                  placeholder="自定义字段值"
                  onChange={(e) => setBatchCustomValue(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-wb-border bg-wb-bar flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBatchEditOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-wb-ink-2 cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-wb-accent hover:bg-wb-accent-hover font-semibold text-wb-accent-fg cursor-pointer"
              >
                应用批量修改
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Safe Delete Impact Confirmation Modal */}
      {deleteDialogIds && deleteImpact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-wb-backdrop p-4">
          <div className="w-full max-w-xl rounded-xl border border-wb-border-strong bg-wb-panel shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-wb-border bg-wb-bar">
              <h3 className="text-sm font-semibold text-wb-ink-strong">
                删除前引用影响检查（{deleteDialogIds.length} 条记录）
              </h3>
              <p className="text-[11px] font-mono-tabular text-wb-muted mt-0.5">
                待删 ID: {deleteDialogIds.join(', ')}
              </p>
            </div>

            <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
              {deleteImpact.references.length === 0 ? (
                <div className="p-3 rounded-lg bg-wb-ok-soft border border-wb-ok-border text-wb-ok-text">
                  全项目未检测到任何数据库或地图格位引用此记录，可安全直接删除。
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="p-3 rounded-lg bg-wb-danger-soft border border-wb-danger-border text-wb-danger-text">
                    检测到 <strong>{deleteImpact.references.length}</strong> 处正在引用即将删除的记录，删除后这些对象或地图格位将受影响：
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-1.5">
                    {deleteImpact.references.map((ref, i) => (
                      <div
                        key={i}
                        className="px-2.5 py-1.5 rounded bg-wb-well border border-wb-border flex items-center justify-between gap-2"
                      >
                        <span className="text-wb-ink-2 truncate">
                          [{ref.sourceCollectionLabel}] {ref.sourceName}
                        </span>
                        <span className="font-mono-tabular text-wb-muted shrink-0">
                          {ref.field}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-wb-border bg-wb-bar flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteDialogIds(null)}
                className="px-3.5 py-1.5 rounded-lg border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-wb-ink-2 cursor-pointer"
              >
                取消
              </button>
              {deleteImpact.references.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleConfirmDelete(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-wb-accent-border bg-wb-accent-soft hover:bg-wb-accent-soft text-wb-accent-text cursor-pointer"
                >
                  仅删除记录（保留悬空引用提醒）
                </button>
              )}
              <button
                type="button"
                onClick={() => handleConfirmDelete(true)}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 font-semibold text-white cursor-pointer"
              >
                {deleteImpact.references.length > 0 ? '确认删除并同步清理引用' : '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
