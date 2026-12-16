import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Copy,
  ExternalLink,
  Plus,
  Search,
  Store,
  Trash2,
} from 'lucide-react';
import {
  analyzeResourceEconomy,
  cloneDatabaseRecord,
  createBlankRecordTemplate,
  CthulhuAbyssProject,
  DATABASE_COLLECTIONS,
  deleteDatabaseRecords,
  HistoryChangeMeta,
  inspectDeleteImpact,
  ShopGoodsEntry,
  ShopRecord,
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

interface ResourceEconomyPanelProps {
  project: CthulhuAbyssProject;
  validation: WorkbenchValidationReport;
  selectedShopId: string | null;
  onSelectShopId: (id: string | null) => void;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onJumpToEntity: (collection: WorkbenchDatabaseCollectionKey, id: string) => void;
  onJumpToMapFloor: (floorId: string) => void;
  onNotice: (message: string) => void;
}

type EconomySubTab = 'provenance' | 'shops' | 'gold';
type ProvenanceFilter = 'all' | 'materials' | 'equipments' | 'items' | 'orphans';

export const ResourceEconomyPanel: React.FC<ResourceEconomyPanelProps> = ({
  project,
  validation,
  selectedShopId,
  onSelectShopId,
  onCommitWorkbenchChange,
  onJumpToEntity,
  onJumpToMapFloor,
  onNotice,
}) => {
  const [subTab, setSubTab] = useState<EconomySubTab>('provenance');
  const [provFilter, setProvFilter] = useState<ProvenanceFilter>('all');
  const [search, setSearch] = useState('');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const report = useMemo(() => analyzeResourceEconomy(project), [project]);
  const shops = useMemo(
    () =>
      ([...(project.databases.shops ?? [])] as ShopRecord[]).sort((a, b) =>
        a.id.localeCompare(b.id, undefined, { numeric: true })
      ),
    [project.databases.shops]
  );

  const activeShop = useMemo(() => {
    if (selectedShopId) {
      const hit = shops.find((s) => s.id === selectedShopId);
      if (hit) return hit;
    }
    return shops[0] ?? null;
  }, [shops, selectedShopId]);

  const activeShopIssues = useMemo(() => {
    if (!activeShop) return [];
    return validation.issues.filter(
      (i) => i.entity_id === activeShop.id || i.path.includes(activeShop.id)
    );
  }, [validation.issues, activeShop]);

  const filteredResources = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.resources.filter((r) => {
      if (provFilter === 'orphans' && !r.isOrphanSource && !r.isOrphanUse && r.economyWarnings.length === 0) {
        return false;
      }
      if (
        (provFilter === 'materials' || provFilter === 'equipments' || provFilter === 'items') &&
        r.collection !== provFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [report.resources, provFilter, search]);

  const deleteImpact = useMemo(
    () => (deleteTargetId ? inspectDeleteImpact(project, [deleteTargetId]) : null),
    [project, deleteTargetId]
  );

  const colLabelMap = useMemo(
    () => new Map(DATABASE_COLLECTIONS.map((c) => [c.key, c.label])),
    []
  );

  const patchShop = (patch: Partial<ShopRecord>, actionLabel?: string) => {
    if (!activeShop) return;
    const next: ShopRecord = { ...activeShop, ...patch, id: activeShop.id };
    onCommitWorkbenchChange(
      (prev) => upsertDatabaseRecord(prev, 'shops', next).project,
      {
        label: actionLabel || `编辑商店「${next.name || next.id}」`,
        scope: 'database',
        coalesceKey: `shop_edit_${activeShop.id}`,
      }
    );
  };

  const handleCreateShop = () => {
    let createdId = '';
    onCommitWorkbenchChange(
      (prev) => {
        const blank = createBlankRecordTemplate(prev, 'shops') as ShopRecord;
        createdId = blank.id;
        return upsertDatabaseRecord(prev, 'shops', {
          ...blank,
          name: '新深渊商店',
        }).project;
      },
      { label: '新建商店', scope: 'database' }
    );
    if (createdId) {
      onSelectShopId(createdId);
      setSubTab('shops');
      onNotice(`已新建商店 ${createdId}`);
    }
  };

  const handleCloneShop = (id: string) => {
    let clonedId = '';
    onCommitWorkbenchChange(
      (prev) => {
        const res = cloneDatabaseRecord(prev, 'shops', id);
        if (!res) return prev;
        clonedId = res.cloned.id;
        return res.project;
      },
      { label: `复制商店 (${id})`, scope: 'database' }
    );
    if (clonedId) {
      onSelectShopId(clonedId);
      onNotice(`已复制商店生成 ${clonedId}`);
    }
  };

  const handleConfirmDeleteShop = () => {
    if (!deleteTargetId) return;
    const target = deleteTargetId;
    onCommitWorkbenchChange(
      (prev) =>
        deleteDatabaseRecords(prev, 'shops', [target], {
          cleanupReferences: true,
        }).project,
      { label: `删除商店 ${target}`, scope: 'database' }
    );
    setDeleteTargetId(null);
    if (selectedShopId === target) onSelectShopId(null);
    onNotice(`已删除商店 ${target}`);
  };

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-wb-bg">
      {/* Top Economy KPI Strip + Sub-Tabs */}
      <div className="px-5 py-3 border-b border-wb-border bg-wb-bar space-y-3 shrink-0">
        <div className="grid grid-cols-2 @[640px]:grid-cols-5 gap-2.5 text-xs">
          <div className="p-2.5 rounded-lg bg-wb-well border border-wb-border">
            <div className="text-[11px] text-wb-muted">纳管资源/装备/道具</div>
            <div className="text-base font-bold font-mono-tabular text-wb-ink-strong mt-0.5">
              {report.summary.totalTrackedResources}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-wb-well border border-wb-border">
            <div className="text-[11px] text-wb-muted">无获取来源 (断链)</div>
            <div
              className={`text-base font-bold font-mono-tabular mt-0.5 ${
                report.summary.noSourceCount > 0 ? 'text-wb-accent-text' : 'text-wb-ok-text'
              }`}
            >
              {report.summary.noSourceCount}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-wb-well border border-wb-border">
            <div className="text-[11px] text-wb-muted">无消耗/去向 (冗余)</div>
            <div
              className={`text-base font-bold font-mono-tabular mt-0.5 ${
                report.summary.noUseCount > 0 ? 'text-wb-accent-text' : 'text-wb-ok-text'
              }`}
            >
              {report.summary.noUseCount}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-wb-well border border-wb-border">
            <div className="text-[11px] text-wb-muted">商店数 / 宝箱 / 圣泉</div>
            <div className="text-base font-bold font-mono-tabular text-wb-ink mt-0.5">
              {report.summary.shopCount} / {report.summary.chestCount} / {report.summary.springCount}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-wb-well border border-wb-border">
            <div className="text-[11px] text-wb-muted">已填金币单次流入/流出</div>
            <div className="text-sm font-bold font-mono-tabular mt-0.5">
              <span className="text-wb-ok-text">+{report.totalConfirmedGoldInflowSample}</span>
              <span className="text-wb-dim mx-1">/</span>
              <span className="text-wb-danger-text">-{report.totalConfirmedGoldOutflowSample}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs">
            {(
              [
                ['provenance', `资源双向溯源 (${report.resources.length})`],
                ['shops', `商店配置 (${shops.length})`],
                ['gold', `金币流向台账 (${report.goldFlows.length})`],
              ] as Array<[EconomySubTab, string]>
            ).map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setSubTab(tabKey)}
                className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                  subTab === tabKey
                    ? 'bg-wb-accent-soft border-wb-accent-border text-wb-accent-text font-medium'
                    : 'bg-wb-well border-wb-border text-wb-muted hover:text-wb-ink-strong'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-wb-dim">
            * 所有统计仅基于当前已填结构化字段；待定 (null) 售价、掉率与成本不参与伪造推算。
          </div>
        </div>
      </div>

      {/* Sub-tab 1: Bidirectional Provenance Table */}
      {subTab === 'provenance' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="px-5 py-2.5 border-b border-wb-border flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', '全部资源'],
                  ['materials', '锻造材料'],
                  ['equipments', '装备/武器'],
                  ['items', '道具'],
                  ['orphans', `孤立/断链 (${report.orphanedResources.length})`],
                ] as Array<[ProvenanceFilter, string]>
              ).map(([fKey, label]) => (
                <button
                  key={fKey}
                  type="button"
                  onClick={() => setProvFilter(fKey)}
                  className={`px-2.5 py-1 rounded border cursor-pointer ${
                    provFilter === fKey
                      ? 'bg-wb-accent-soft border-wb-accent-border text-wb-accent-text'
                      : 'bg-wb-well border-wb-border text-wb-muted hover:text-wb-ink-strong'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-wb-dim absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="筛选 ID / 名称 / 类别..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {filteredResources.length === 0 ? (
              <div className="text-xs text-wb-dim py-8 text-center">
                当前筛选下暂无材料、装备或道具记录。
              </div>
            ) : (
              <div className="border border-wb-border rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-wb-bar text-wb-muted border-b border-wb-border">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">对象</th>
                      <th className="py-2.5 px-3 font-medium">经济属性</th>
                      <th className="py-2.5 px-3 font-medium">获取来源 (Sources)</th>
                      <th className="py-2.5 px-3 font-medium">消耗 / 用途 (Uses)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-wb-border-subtle bg-wb-well">
                    {filteredResources.map((row) => (
                      <tr key={row.id} className="align-top hover:bg-wb-hover">
                        <td className="py-2.5 px-3 w-56">
                          <button
                            type="button"
                            onClick={() => onJumpToEntity(row.collection, row.id)}
                            className="font-medium text-wb-accent-text hover:text-wb-accent-text cursor-pointer inline-flex items-center gap-1 text-left"
                          >
                            <span>{row.name}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </button>
                          <div className="text-[11px] font-mono-tabular text-wb-muted mt-0.5">
                            {row.id} · {colLabelMap.get(row.collection)}
                            {row.rarity ? ` · ${row.rarity}` : ''}
                          </div>
                          {row.economyWarnings.map((w, i) => (
                            <div key={i} className="text-[11px] text-wb-danger-text mt-1">
                              ! {w}
                            </div>
                          ))}
                        </td>
                        <td className="py-2.5 px-3 w-40 font-mono-tabular text-[11px] text-wb-ink-3 space-y-1">
                          {row.collection === 'equipments' ? (
                            <div>
                              锻造金:{' '}
                              <span className="text-wb-ink">
                                {row.craftCost ?? '待定'}
                              </span>
                            </div>
                          ) : (
                            <div>
                              售价:{' '}
                              <span className="text-wb-ink">
                                {row.unsellable
                                  ? '不可出售'
                                  : row.sellPrice !== null
                                  ? row.sellPrice
                                  : '待定'}
                              </span>
                            </div>
                          )}
                          {row.undroppable && (
                            <div className="text-wb-muted">不可丢弃 (undroppable)</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          {row.sources.length === 0 && row.manualSourcesText.length === 0 ? (
                            <span className="text-[11px] text-wb-accent-text">
                              暂无获取来源（可在怪物掉落 / 宝箱 / 遭遇 / 商店 / 任务中关联）
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {row.sources.map((edge, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => onJumpToEntity(edge.entityCollection, edge.entityId)}
                                  className="px-2 py-0.5 rounded bg-wb-panel border border-wb-ok-border hover:border-wb-ok-border text-[11px] text-wb-ok-text cursor-pointer text-left"
                                >
                                  {edge.relationLabel}: {edge.entityName} ({edge.entityId})
                                  {edge.detail ? ` · ${edge.detail}` : ''}
                                </button>
                              ))}
                              {row.manualSourcesText.map((txt, idx) => (
                                <span
                                  key={`txt-${idx}`}
                                  className="px-2 py-0.5 rounded bg-wb-panel border border-wb-border text-[11px] text-wb-ink-3"
                                >
                                  文本记录: {txt}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          {row.uses.length === 0 ? (
                            <span className="text-[11px] text-wb-dim">
                              尚无关联用途（未挂接锻造配方 / 钥匙门锁 / 角色装配 / 出售价格）
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {row.uses.map((edge, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => onJumpToEntity(edge.entityCollection, edge.entityId)}
                                  className="px-2 py-0.5 rounded bg-wb-panel border border-wb-info-border hover:border-wb-info-border text-[11px] text-wb-info-text cursor-pointer text-left"
                                >
                                  {edge.relationLabel}: {edge.entityName} ({edge.entityId})
                                  {edge.detail ? ` · ${edge.detail}` : ''}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Shops CRUD */}
      {subTab === 'shops' && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <aside className="w-64 shrink-0 border-r border-wb-border bg-wb-bar flex flex-col min-h-0">
            <div className="p-3 border-b border-wb-border flex items-center justify-between">
              <span className="text-xs font-semibold text-wb-ink-2">
                商店列表 ({shops.length})
              </span>
              <button
                type="button"
                onClick={handleCreateShop}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>新建商店</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-wb-border-subtle">
              {shops.length === 0 ? (
                <div className="p-4 text-xs text-wb-dim">
                  暂无商店配置，点击右上角「新建商店」创建。
                </div>
              ) : (
                shops.map((sh) => {
                  const isSel = activeShop?.id === sh.id;
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => onSelectShopId(sh.id)}
                      className={`w-full text-left px-3 py-2.5 cursor-pointer ${
                        isSel
                          ? 'bg-wb-accent-soft border-l-2 border-wb-accent-border'
                          : 'hover:bg-wb-hover'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-wb-ink truncate flex items-center gap-1.5">
                          <Store className="w-3.5 h-3.5 text-wb-accent-text shrink-0" />
                          <span>{sh.name || '（未命名商店）'}</span>
                        </span>
                        <span className="text-[10px] font-mono-tabular text-wb-accent-text shrink-0">
                          {sh.id}
                        </span>
                      </div>
                      <div className="text-[11px] text-wb-muted mt-0.5 flex items-center justify-between">
                        <span>{sh.shop_kind || 'merchant'}</span>
                        <span className="font-mono-tabular">
                          商品 {(sh.goods ?? []).length} 种
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <div className="flex-1 min-w-0 overflow-y-auto p-5 space-y-5">
            {!activeShop ? (
              <div className="h-full flex flex-col items-center justify-center text-wb-muted space-y-2 text-xs">
                <Store className="w-8 h-8 text-wb-accent-text" />
                <div>请选择或新建商店以配置交易货币与商品清单</div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-wb-border">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono-tabular px-2 py-0.5 rounded bg-wb-accent-soft border border-wb-accent-border text-wb-accent-text">
                        {activeShop.id}
                      </span>
                      <h2 className="text-base font-semibold text-wb-ink-strong">
                        {activeShop.name || '（未命名商店）'}
                      </h2>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCloneShop(activeShop.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-xs text-wb-ink-2 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>复制</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(activeShop.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-wb-danger-border bg-wb-danger-soft hover:bg-wb-danger-soft text-xs text-wb-danger-text cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>删除</span>
                    </button>
                  </div>
                </div>

                {activeShopIssues.length > 0 && (
                  <div className="p-3 rounded-lg border border-wb-danger-border bg-wb-danger-soft text-xs space-y-1">
                    <div className="font-semibold text-wb-danger-text flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>商店校验提示 ({activeShopIssues.length})</span>
                    </div>
                    {activeShopIssues.map((iss) => (
                      <div key={iss.id} className="text-wb-danger-text">
                        [{iss.severity}] {iss.title} — {iss.detail}
                      </div>
                    ))}
                  </div>
                )}

                <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
                  <div className="grid grid-cols-1 @[640px]:grid-cols-4 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">商店名称</span>
                      <input
                        type="text"
                        value={activeShop.name}
                        onChange={(e) => patchShop({ name: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">商店定位 (shop_kind)</span>
                      <select
                        value={activeShop.shop_kind || 'merchant'}
                        onChange={(e) =>
                          patchShop({
                            shop_kind: e.target.value as ShopRecord['shop_kind'],
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                      >
                        <option value="merchant">常规商人 (merchant)</option>
                        <option value="blacksmith">锻造铁匠铺 (blacksmith)</option>
                        <option value="apothecary">炼金药剂店 (apothecary)</option>
                        <option value="pyramid_trader">金字塔行商 (pyramid_trader)</option>
                        <option value="other">其他 (other)</option>
                      </select>
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">结算货币 (currency_kind)</span>
                      <select
                        value={activeShop.currency_kind || 'gold'}
                        onChange={(e) =>
                          patchShop({
                            currency_kind: e.target.value as ShopRecord['currency_kind'],
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                      >
                        <option value="gold">金币 (gold)</option>
                        <option value="item">以物易物 / 特殊代币 (item)</option>
                        <option value="tbd">待定 (tbd)</option>
                      </select>
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-wb-muted">定稿状态</span>
                      <select
                        value={activeShop.draft_status || 'draft'}
                        onChange={(e) =>
                          patchShop({
                            draft_status: e.target.value as 'draft' | 'confirmed',
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                      >
                        <option value="draft">草稿 (draft)</option>
                        <option value="confirmed">已确定 (confirmed)</option>
                      </select>
                    </label>
                  </div>

                  {activeShop.currency_kind === 'item' && (
                    <IdReferencePicker
                      label="指定货币道具/材料 (currency_item_id)"
                      project={project}
                      allowedCollections={['items', 'materials']}
                      multiple={false}
                      value={activeShop.currency_item_id}
                      onChange={(v) => patchShop({ currency_item_id: String(v) })}
                      onJumpToEntity={onJumpToEntity}
                    />
                  )}
                </section>

                {/* Goods Table */}
                <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-wb-ink-2">
                      上架商品列表 (goods · 价格/限购留空=待定)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next: ShopGoodsEntry[] = [
                          ...(activeShop.goods ?? []),
                          { item_id: '', buy_price: null, stock_limit: null, unlock_condition: '' },
                        ];
                        patchShop({ goods: next });
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-wb-accent-soft hover:bg-wb-accent-soft border border-wb-accent-border text-wb-accent-text cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>添加商品</span>
                    </button>
                  </div>

                  {(activeShop.goods ?? []).length === 0 ? (
                    <div className="text-wb-dim">暂无商品，点击右上角添加上架物品。</div>
                  ) : (
                    (activeShop.goods ?? []).map((g, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded bg-wb-well border border-wb-border grid grid-cols-1 @[768px]:grid-cols-12 gap-2 items-end"
                      >
                        <div className="@[768px]:col-span-5">
                          <IdReferencePicker
                            label="上架物品"
                            project={project}
                            allowedCollections={['items', 'equipments', 'materials']}
                            multiple={false}
                            value={g.item_id}
                            onChange={(v) => {
                              const next = (activeShop.goods ?? []).map((row, i) =>
                                i === idx ? { ...row, item_id: String(v) } : row
                              );
                              patchShop({ goods: next });
                            }}
                            onJumpToEntity={onJumpToEntity}
                          />
                        </div>
                        <div className="@[768px]:col-span-2">
                          <NullableNumberInput
                            label="售价 (buy_price)"
                            value={g.buy_price}
                            min={0}
                            onChange={(v) => {
                              const next = (activeShop.goods ?? []).map((row, i) =>
                                i === idx ? { ...row, buy_price: v } : row
                              );
                              patchShop({ goods: next });
                            }}
                          />
                        </div>
                        <div className="@[768px]:col-span-2">
                          <NullableNumberInput
                            label="限购 (stock)"
                            value={g.stock_limit}
                            min={0}
                            onChange={(v) => {
                              const next = (activeShop.goods ?? []).map((row, i) =>
                                i === idx ? { ...row, stock_limit: v } : row
                              );
                              patchShop({ goods: next });
                            }}
                          />
                        </div>
                        <label className="@[768px]:col-span-2 space-y-1 block">
                          <span className="text-wb-muted">解锁条件</span>
                          <input
                            type="text"
                            value={g.unlock_condition ?? ''}
                            onChange={(e) => {
                              const next = (activeShop.goods ?? []).map((row, i) =>
                                i === idx ? { ...row, unlock_condition: e.target.value } : row
                              );
                              patchShop({ goods: next });
                            }}
                            className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink"
                          />
                        </label>
                        <div className="@[768px]:col-span-1 flex justify-end pb-1">
                          <button
                            type="button"
                            onClick={() =>
                              patchShop({
                                goods: (activeShop.goods ?? []).filter((_, i) => i !== idx),
                              })
                            }
                            className="p-1 text-wb-dim hover:text-wb-danger-text cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </section>

                {/* Shop Map Placements */}
                <section className="p-3.5 rounded-lg border border-wb-border bg-wb-bar space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-wb-ink-2">
                      商店所在楼层与坐标 (map_positions)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const first = project.map.floors[0];
                        if (!first) return;
                        patchShop({
                          map_positions: [
                            ...(activeShop.map_positions ?? []),
                            { floor_id: first.floor_id, row: 1, col: 1 },
                          ],
                          floor_ids: Array.from(
                            new Set([...(activeShop.floor_ids ?? []), first.floor_id])
                          ),
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-wb-hover hover:bg-wb-hover-strong border border-wb-border text-wb-ink-2 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>添加坐标</span>
                    </button>
                  </div>
                  {(activeShop.map_positions ?? []).map((pos, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <select
                        value={pos.floor_id}
                        onChange={(e) =>
                          patchShop({
                            map_positions: (activeShop.map_positions ?? []).map((p, i) =>
                              i === idx ? { ...p, floor_id: e.target.value } : p
                            ),
                          })
                        }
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
                        onChange={(e) =>
                          patchShop({
                            map_positions: (activeShop.map_positions ?? []).map((p, i) =>
                              i === idx ? { ...p, row: Number(e.target.value) || 0 } : p
                            ),
                          })
                        }
                        className="col-span-2 px-2 py-1.5 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
                      />
                      <input
                        type="number"
                        value={pos.col}
                        onChange={(e) =>
                          patchShop({
                            map_positions: (activeShop.map_positions ?? []).map((p, i) =>
                              i === idx ? { ...p, col: Number(e.target.value) || 0 } : p
                            ),
                          })
                        }
                        className="col-span-2 px-2 py-1.5 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink"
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
                          patchShop({
                            map_positions: (activeShop.map_positions ?? []).filter(
                              (_, i) => i !== idx
                            ),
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
                    value={activeShop.floor_ids}
                    onChange={(next) => patchShop({ floor_ids: next })}
                  />
                </section>
              </>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 3: Gold Flows */}
      {subTab === 'gold' && (
        <div className="flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-1 @[1024px]:grid-cols-2 gap-4 text-xs">
            <section className="p-3.5 rounded-lg border border-wb-ok-border bg-wb-bar space-y-2.5">
              <div className="flex items-center justify-between font-semibold text-wb-ok-text">
                <span className="flex items-center gap-1.5">
                  <ArrowDownLeft className="w-4 h-4" />
                  <span>金币产出来源 (Inflow)</span>
                </span>
                <span className="font-mono-tabular">
                  合计样本 +{report.totalConfirmedGoldInflowSample}
                </span>
              </div>
              <div className="divide-y divide-wb-border-subtle">
                {report.goldFlows.filter((g) => g.direction === 'inflow').length === 0 ? (
                  <div className="py-4 text-wb-dim">暂无已确定金币产出点。</div>
                ) : (
                  report.goldFlows
                    .filter((g) => g.direction === 'inflow')
                    .map((g, i) => (
                      <div key={i} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <button
                            type="button"
                            onClick={() => onJumpToEntity(g.sourceCollection, g.entityId)}
                            className="text-wb-ink hover:text-wb-accent-text cursor-pointer font-medium"
                          >
                            {g.entityName} ({g.entityId})
                          </button>
                          <div className="text-[11px] text-wb-muted">{g.ruleText}</div>
                        </div>
                        <span className="font-mono-tabular font-semibold text-wb-ok-text">
                          +{g.amount ?? 0}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </section>

            <section className="p-3.5 rounded-lg border border-wb-danger-border bg-wb-bar space-y-2.5">
              <div className="flex items-center justify-between font-semibold text-wb-danger-text">
                <span className="flex items-center gap-1.5">
                  <ArrowUpRight className="w-4 h-4" />
                  <span>金币消耗出口 (Outflow)</span>
                </span>
                <span className="font-mono-tabular">
                  合计样本 -{report.totalConfirmedGoldOutflowSample}
                </span>
              </div>
              <div className="divide-y divide-wb-border-subtle">
                {report.goldFlows.filter((g) => g.direction === 'outflow').length === 0 ? (
                  <div className="py-4 text-wb-dim">暂无已确定金币消耗点。</div>
                ) : (
                  report.goldFlows
                    .filter((g) => g.direction === 'outflow')
                    .map((g, i) => (
                      <div key={i} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <button
                            type="button"
                            onClick={() => onJumpToEntity(g.sourceCollection, g.entityId)}
                            className="text-wb-ink hover:text-wb-accent-text cursor-pointer font-medium"
                          >
                            {g.entityName} ({g.entityId})
                          </button>
                          <div className="text-[11px] text-wb-muted">{g.ruleText}</div>
                        </div>
                        <span className="font-mono-tabular font-semibold text-wb-danger-text">
                          -{g.amount ?? 0}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {deleteTargetId && deleteImpact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-wb-backdrop p-4">
          <div className="w-full max-w-md rounded-xl border border-wb-border-strong bg-wb-panel p-5 space-y-4 text-xs">
            <h3 className="text-sm font-semibold text-wb-ink-strong">
              确认删除商店「{deleteTargetId}」？
            </h3>
            {deleteImpact.references.length > 0 ? (
              <div className="p-3 rounded bg-wb-accent-soft border border-wb-accent-border text-wb-accent-text space-y-1 max-h-40 overflow-y-auto">
                <div>当前有 {deleteImpact.references.length} 处对象引用了该商店：</div>
                {deleteImpact.references.map((r, idx) => (
                  <div key={idx}>
                    · [{r.sourceCollectionLabel}] {r.sourceName} ({r.sourceId}) · {r.field}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-wb-muted">未检测到其他对象引用此商店。</div>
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
                onClick={handleConfirmDeleteShop}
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
