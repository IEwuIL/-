import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  ChestTier,
  isRainbowTint,
  KeyColor,
  MODEL_CATALOG,
  ModelId,
  RAINBOW_TINT,
  SpringKind,
  getSwatchBackgroundStyle,
} from '../schema/magicTowerSchema';
import {
  allocateNextEntityId,
  AltarRecord,
  CthulhuAbyssProject,
  ItemRecord,
  MonsterRecord,
  ResourceNodeRecord,
  WorkbenchDatabaseCollectionKey,
  WorkbenchRecordBase,
} from '../workbench';
import {
  defaultModelForAltarKind,
  defaultTintForAltarKind,
  defaultTintForChestTier,
  defaultTintForSpringKind,
} from '../workbench/mapEntityResolver';

export type EditableEntityCollection = 'monsters' | 'chests_and_nodes' | 'altars' | 'items';

interface DatabaseEntityModalProps {
  open: boolean;
  collection: EditableEntityCollection;
  editingRecord: WorkbenchRecordBase | null;
  project: CthulhuAbyssProject;
  onClose: () => void;
  onSave: (collection: EditableEntityCollection, record: WorkbenchRecordBase, isNew: boolean) => void;
}

export function seedStandardAbyssTemplateToProject(project: CthulhuAbyssProject): {
  project: CthulhuAbyssProject;
  addedCount: number;
} {
  const existingIds = new Set<string>();
  Object.values(project.databases).forEach((arr) => {
    if (Array.isArray(arr)) {
      arr.forEach((r) => {
        if (r && typeof r === 'object' && typeof (r as WorkbenchRecordBase).id === 'string') {
          existingIds.add((r as WorkbenchRecordBase).id);
        }
      });
    }
  });

  const nextMonsters = [...project.databases.monsters];
  const nextNodes = [...project.databases.chests_and_nodes];
  const nextAltars = [...project.databases.altars];
  const nextItems = [...project.databases.items];
  let addedCount = 0;

  const addMonster = (rec: MonsterRecord) => {
    if (existingIds.has(rec.id)) return;
    existingIds.add(rec.id);
    nextMonsters.push(rec);
    addedCount++;
  };
  const addNode = (rec: ResourceNodeRecord) => {
    if (existingIds.has(rec.id)) return;
    existingIds.add(rec.id);
    nextNodes.push(rec);
    addedCount++;
  };
  const addAltar = (rec: AltarRecord) => {
    if (existingIds.has(rec.id)) return;
    existingIds.add(rec.id);
    nextAltars.push(rec);
    addedCount++;
  };
  const addItem = (rec: ItemRecord) => {
    if (existingIds.has(rec.id)) return;
    existingIds.add(rec.id);
    nextItems.push(rec);
    addedCount++;
  };

  addMonster({
    id: 'MON-001',
    name: '深渊腐化史莱姆',
    category: 'minion',
    model_id: 'slime',
    tint_color: '#22c55e',
    hp: 65,
    atk: 22,
    def: 2,
    gold: 4,
    is_boss: false,
    skill_ids: [],
    buff_ids: [],
    drop_item_ids: [],
    tags: ['abyss', 'minion'],
  });
  addMonster({
    id: 'MON-002',
    name: '无面教团卫兵',
    category: 'elite',
    model_id: 'guard',
    tint_color: '#94a3b8',
    hp: 480,
    atk: 125,
    def: 48,
    gold: 30,
    is_boss: false,
    skill_ids: [],
    buff_ids: [],
    drop_item_ids: [],
    tags: ['abyss', 'elite'],
  });
  addMonster({
    id: 'MON-003',
    name: '拉莱耶典狱长 (Boss)',
    category: 'boss',
    model_id: 'wizard_boss',
    tint_color: '#e11d48',
    hp: 2400,
    atk: 320,
    def: 110,
    gold: 300,
    is_boss: true,
    skill_ids: [],
    buff_ids: [],
    drop_item_ids: [],
    tags: ['boss', 'cthulhu'],
  });

  addNode({
    id: 'RES-001',
    name: '普通铁木宝箱',
    node_kind: 'chest',
    chest_tier: 'normal',
    model_id: 'chest',
    tint_color: '#d97706',
    value: 100,
    loot_item_ids: [],
    floor_ids: [],
    tags: ['chest'],
  });
  addNode({
    id: 'RES-002',
    name: '白银秘藏宝箱',
    node_kind: 'chest',
    chest_tier: 'silver',
    model_id: 'chest',
    tint_color: '#cbd5e1',
    value: 250,
    loot_item_ids: [],
    floor_ids: [],
    tags: ['chest'],
  });
  addNode({
    id: 'RES-003',
    name: '黄金圣殿宝箱',
    node_kind: 'chest',
    chest_tier: 'gold',
    model_id: 'chest',
    tint_color: '#facc15',
    value: 500,
    loot_item_ids: [],
    floor_ids: [],
    tags: ['chest'],
  });
  addNode({
    id: 'RES-004',
    name: '彩虹幻境宝箱',
    node_kind: 'chest',
    chest_tier: 'rainbow',
    model_id: 'chest',
    tint_color: RAINBOW_TINT,
    value: 1000,
    loot_item_ids: [],
    floor_ids: [],
    tags: ['chest', 'rainbow'],
  });
  addNode({
    id: 'RES-005',
    name: 'Boss 猩红战利品箱',
    node_kind: 'chest',
    chest_tier: 'boss_red',
    model_id: 'chest',
    tint_color: '#dc2626',
    value: 2500,
    is_boss_reward: true,
    loot_item_ids: [],
    floor_ids: [],
    tags: ['chest', 'boss'],
  });
  addNode({
    id: 'RES-006',
    name: '伊西斯圣泉',
    node_kind: 'spring',
    spring_kind: 'isis',
    model_id: 'spring_isis',
    tint_color: '#22d3ee',
    value: 1,
    loot_item_ids: [],
    floor_ids: [],
    tags: ['spring', 'isis'],
  });
  addNode({
    id: 'RES-007',
    name: '努特星穹圣泉',
    node_kind: 'spring',
    spring_kind: 'nut',
    model_id: 'spring_nut',
    tint_color: '#818cf8',
    value: 1,
    loot_item_ids: [],
    floor_ids: [],
    tags: ['spring', 'nut'],
  });

  addAltar({
    id: 'ALT-001',
    name: '旧日诅咒祭坛',
    altar_kind: 'curse',
    model_id: 'altar_curse',
    tint_color: '#991b1b',
    cost_sanity: 15,
    grant_buff_ids: [],
    reward_item_ids: [],
    floor_ids: [],
    tags: ['altar', 'curse'],
  });
  addAltar({
    id: 'ALT-002',
    name: '星光祝福祭坛',
    altar_kind: 'blessing',
    model_id: 'altar_blessing',
    tint_color: '#fcd34d',
    cost_gold: 50,
    grant_buff_ids: [],
    reward_item_ids: [],
    floor_ids: [],
    tags: ['altar', 'blessing'],
  });

  addItem({
    id: 'ITEM-001',
    name: '深渊黄金钥匙',
    item_subtype: 'key',
    key_color: 'gold',
    model_id: 'key',
    tint_color: '#f59e0b',
    value: 1,
    buff_ids: [],
    tags: ['key', 'gold'],
  });
  addItem({
    id: 'ITEM-002',
    name: '彩虹万能钥匙',
    item_subtype: 'key',
    key_color: 'rainbow',
    model_id: 'key',
    tint_color: RAINBOW_TINT,
    value: 1,
    buff_ids: [],
    tags: ['key', 'rainbow'],
  });

  return {
    addedCount,
    project: {
      ...project,
      databases: {
        ...project.databases,
        monsters: nextMonsters,
        chests_and_nodes: nextNodes,
        altars: nextAltars,
        items: nextItems,
      },
      meta: {
        ...project.meta,
        updated_at: new Date().toISOString(),
      },
    },
  };
}

export const DatabaseEntityModal: React.FC<DatabaseEntityModalProps> = ({
  open,
  collection,
  editingRecord,
  project,
  onClose,
  onSave,
}) => {
  const isNew = !editingRecord;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [modelId, setModelId] = useState<ModelId>('slime');
  const [tintColor, setTintColor] = useState('#22c55e');

  // Monster fields
  const [monCategory, setMonCategory] = useState<'minion' | 'elite' | 'boss'>('minion');
  const [hp, setHp] = useState(80);
  const [atk, setAtk] = useState(25);
  const [def, setDef] = useState(5);
  const [gold, setGold] = useState(10);
  const [isBoss, setIsBoss] = useState(false);

  // Resource / Chest / Spring fields
  const [nodeKind, setNodeKind] = useState<'chest' | 'spring' | 'resource' | 'corpse'>('chest');
  const [chestTier, setChestTier] = useState<ChestTier>('normal');
  const [springKind, setSpringKind] = useState<SpringKind>('isis');
  const [value, setValue] = useState(100);
  const [requiredKeyId, setRequiredKeyId] = useState('');
  const [lootIds, setLootIds] = useState<string[]>([]);

  // Altar fields
  const [altarKind, setAltarKind] = useState<'curse' | 'blessing' | 'demon' | 'goddess'>('blessing');
  const [costHp, setCostHp] = useState(0);
  const [costGold, setCostGold] = useState(50);
  const [costSanity, setCostSanity] = useState(0);

  // Item fields
  const [itemSubtype, setItemSubtype] = useState('potion');
  const [keyColor, setKeyColor] = useState<KeyColor>('none');

  useEffect(() => {
    if (!open) return;

    if (collection === 'monsters') {
      const m = editingRecord as MonsterRecord | null;
      setName(m?.name ?? '新建深渊怪物');
      setDescription(m?.description ?? '');
      setModelId((m?.model_id as ModelId) || 'slime');
      setTintColor(m?.tint_color || '#22c55e');
      const cat = m?.category;
      setMonCategory(
        cat === 'boss' || cat === 'elite' || cat === 'minion' ? cat : 'minion'
      );
      setHp(typeof m?.hp === 'number' ? m.hp : 100);
      setAtk(typeof m?.atk === 'number' ? m.atk : 30);
      setDef(typeof m?.def === 'number' ? m.def : 8);
      setGold(typeof m?.gold === 'number' ? m.gold : 10);
      setIsBoss(Boolean(m?.is_boss));
    } else if (collection === 'chests_and_nodes') {
      const n = editingRecord as ResourceNodeRecord | null;
      const nk =
        n?.node_kind === 'chest' ||
        n?.node_kind === 'spring' ||
        n?.node_kind === 'resource' ||
        n?.node_kind === 'corpse'
          ? n.node_kind
          : 'chest';
      setName(n?.name ?? (nk === 'spring' ? '伊西斯圣泉' : '黄金宝箱'));
      setDescription(n?.description ?? '');
      setNodeKind(nk);
      const tier = n?.chest_tier ?? 'normal';
      setChestTier(tier);
      const sk = n?.spring_kind ?? 'isis';
      setSpringKind(sk);
      setModelId((n?.model_id as ModelId) || (nk === 'spring' ? (sk === 'nut' ? 'spring_nut' : 'spring_isis') : 'chest'));
      setTintColor(
        n?.tint_color ||
          (nk === 'spring' ? defaultTintForSpringKind(sk) : defaultTintForChestTier(tier))
      );
      setValue(typeof n?.value === 'number' ? n.value : 100);
      setRequiredKeyId(n?.required_key_item_id ?? '');
      setLootIds(Array.isArray(n?.loot_item_ids) ? n.loot_item_ids : []);
    } else if (collection === 'altars') {
      const a = editingRecord as AltarRecord | null;
      const ak =
        a?.altar_kind === 'curse' ||
        a?.altar_kind === 'blessing' ||
        a?.altar_kind === 'demon' ||
        a?.altar_kind === 'goddess'
          ? a.altar_kind
          : 'blessing';
      setName(a?.name ?? (ak === 'curse' ? '诅咒祭坛' : '祝福祭坛'));
      setDescription(a?.description ?? '');
      setAltarKind(ak);
      setModelId((a?.model_id as ModelId) || defaultModelForAltarKind(ak));
      setTintColor(a?.tint_color || defaultTintForAltarKind(ak));
      setCostHp(typeof a?.cost_hp === 'number' ? a.cost_hp : 0);
      setCostGold(typeof a?.cost_gold === 'number' ? a.cost_gold : 50);
      setCostSanity(typeof a?.cost_sanity === 'number' ? a.cost_sanity : 0);
    } else {
      const it = editingRecord as ItemRecord | null;
      setName(it?.name ?? '新建道具');
      setDescription(it?.description ?? '');
      setModelId((it?.model_id as ModelId) || 'pouch');
      setTintColor(it?.tint_color || '#facc15');
      setItemSubtype(it?.item_subtype || 'pouch');
      setKeyColor((it?.key_color as KeyColor) || 'none');
      setValue(typeof it?.value === 'number' ? it.value : 1);
    }
  }, [open, collection, editingRecord]);

  if (!open) return null;

  const autoPreviewId = editingRecord
    ? editingRecord.id
    : allocateNextEntityId(project, collection as WorkbenchDatabaseCollectionKey);

  const monsterModels = MODEL_CATALOG.filter((m) => m.object_type === 'monster');
  const itemModels = MODEL_CATALOG.filter((m) => m.object_type === 'item');
  const lootCandidates = [
    ...project.databases.items,
    ...project.databases.equipments,
    ...project.databases.materials,
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = name.trim() || autoPreviewId;

    if (collection === 'monsters') {
      const rec: MonsterRecord = {
        ...(editingRecord ?? {}),
        id: autoPreviewId,
        name: finalName,
        description: description.trim() || undefined,
        category: isBoss ? 'boss' : monCategory,
        model_id: modelId,
        tint_color: tintColor,
        hp,
        atk,
        def,
        gold,
        is_boss: isBoss,
        skill_ids: (editingRecord as MonsterRecord | null)?.skill_ids ?? [],
        buff_ids: (editingRecord as MonsterRecord | null)?.buff_ids ?? [],
        drop_item_ids: (editingRecord as MonsterRecord | null)?.drop_item_ids ?? [],
      };
      onSave(collection, rec, isNew);
    } else if (collection === 'chests_and_nodes') {
      const resolvedModel: ModelId =
        nodeKind === 'spring'
          ? springKind === 'nut'
            ? 'spring_nut'
            : 'spring_isis'
          : nodeKind === 'corpse'
          ? 'corpse'
          : nodeKind === 'chest'
          ? 'chest'
          : modelId;

      const rec: ResourceNodeRecord = {
        ...(editingRecord ?? {}),
        id: autoPreviewId,
        name: finalName,
        description: description.trim() || undefined,
        node_kind: nodeKind,
        model_id: resolvedModel,
        tint_color: tintColor,
        value,
        ...(nodeKind === 'chest'
          ? {
              chest_tier: chestTier,
              is_boss_reward: chestTier === 'boss_red',
            }
          : {}),
        ...(nodeKind === 'spring' ? { spring_kind: springKind } : {}),
        required_key_item_id: requiredKeyId || undefined,
        loot_item_ids: lootIds,
        floor_ids: (editingRecord as ResourceNodeRecord | null)?.floor_ids ?? [],
      };
      onSave(collection, rec, isNew);
    } else if (collection === 'altars') {
      const rec: AltarRecord = {
        ...(editingRecord ?? {}),
        id: autoPreviewId,
        name: finalName,
        description: description.trim() || undefined,
        altar_kind: altarKind,
        model_id: defaultModelForAltarKind(altarKind),
        tint_color: tintColor,
        cost_hp: costHp || undefined,
        cost_gold: costGold || undefined,
        cost_sanity: costSanity || undefined,
        grant_buff_ids: (editingRecord as AltarRecord | null)?.grant_buff_ids ?? [],
        reward_item_ids: (editingRecord as AltarRecord | null)?.reward_item_ids ?? [],
        floor_ids: (editingRecord as AltarRecord | null)?.floor_ids ?? [],
      };
      onSave(collection, rec, isNew);
    } else {
      const rec: ItemRecord = {
        ...(editingRecord ?? {}),
        id: autoPreviewId,
        name: finalName,
        description: description.trim() || undefined,
        item_subtype: itemSubtype,
        key_color: itemSubtype === 'key' ? keyColor : 'none',
        model_id: modelId,
        tint_color: tintColor,
        value,
        buff_ids: (editingRecord as ItemRecord | null)?.buff_ids ?? [],
      };
      onSave(collection, rec, isNew);
    }
    onClose();
  };

  const titleMap: Record<EditableEntityCollection, string> = {
    monsters: '怪物 / 遭遇对象',
    chests_and_nodes: '宝箱 / 圣泉 / 资源点',
    altars: '祭坛对象',
    items: '道具 / 钥匙对象',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-xl border border-white/15 bg-[#111622] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#0d111a]">
          <div>
            <h3 className="text-sm font-semibold text-white">
              {isNew ? `新建${titleMap[collection]}` : `编辑${titleMap[collection]}`}
            </h3>
            <p className="text-[11px] font-mono-tabular text-slate-400 mt-0.5">
              自动稳定 ID: {autoPreviewId}（修改名称/属性将同步更新所有引用该对象的地图格）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
            <label className="text-slate-300 space-y-1 block">
              <span>显示名称</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-white"
              />
            </label>

            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={isRainbowTint(tintColor) ? '#f43f5e' : tintColor}
                onChange={(e) => setTintColor(e.target.value)}
                className="w-8 h-8 rounded bg-[#0a0d14] border border-white/12 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => setTintColor(isRainbowTint(tintColor) ? '#f59e0b' : RAINBOW_TINT)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer whitespace-nowrap ${
                  isRainbowTint(tintColor)
                    ? 'border-white text-white font-semibold'
                    : 'border-white/12 bg-[#0a0d14] text-slate-300'
                }`}
                style={isRainbowTint(tintColor) ? getSwatchBackgroundStyle(RAINBOW_TINT) : undefined}
              >
                彩色
              </button>
            </div>
          </div>

          {collection === 'monsters' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-slate-300 space-y-1 block">
                  <span>3D 模型</span>
                  <select
                    value={modelId}
                    onChange={(e) => setModelId(e.target.value as ModelId)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-white"
                  >
                    {monsterModels.map((m) => (
                      <option key={m.model_id} value={m.model_id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-slate-300 space-y-1 block">
                  <span>定位分级</span>
                  <select
                    value={isBoss ? 'boss' : monCategory}
                    onChange={(e) => {
                      const v = e.target.value as 'minion' | 'elite' | 'boss';
                      setMonCategory(v);
                      setIsBoss(v === 'boss');
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-white"
                  >
                    <option value="minion">普通怪物</option>
                    <option value="elite">精英怪物</option>
                    <option value="boss">区域 Boss</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <label className="text-slate-400 space-y-1">
                  <span>HP</span>
                  <input
                    type="number"
                    value={hp}
                    onChange={(e) => setHp(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-white"
                  />
                </label>
                <label className="text-slate-400 space-y-1">
                  <span>攻击</span>
                  <input
                    type="number"
                    value={atk}
                    onChange={(e) => setAtk(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-white"
                  />
                </label>
                <label className="text-slate-400 space-y-1">
                  <span>防御</span>
                  <input
                    type="number"
                    value={def}
                    onChange={(e) => setDef(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-white"
                  />
                </label>
                <label className="text-slate-400 space-y-1">
                  <span>金币</span>
                  <input
                    type="number"
                    value={gold}
                    onChange={(e) => setGold(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-white"
                  />
                </label>
              </div>
            </>
          )}

          {collection === 'chests_and_nodes' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-slate-300 space-y-1 block">
                  <span>资源点类型</span>
                  <select
                    value={nodeKind}
                    onChange={(e) => {
                      const nk = e.target.value as 'chest' | 'spring' | 'resource' | 'corpse';
                      setNodeKind(nk);
                      if (nk === 'spring') {
                        setTintColor(defaultTintForSpringKind(springKind));
                        setModelId(springKind === 'nut' ? 'spring_nut' : 'spring_isis');
                      } else if (nk === 'chest') {
                        setTintColor(defaultTintForChestTier(chestTier));
                        setModelId('chest');
                      } else if (nk === 'corpse') {
                        setModelId('corpse');
                        setTintColor('#cbd5e1');
                      } else {
                        setModelId('pouch');
                        setTintColor('#d97706');
                      }
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-white"
                  >
                    <option value="chest">宝箱 (普通/白银/黄金/彩虹/Boss红)</option>
                    <option value="spring">圣泉 (伊西斯 / 努特)</option>
                    <option value="corpse">冒险者遗骸 / 尸体</option>
                    <option value="resource">通用资源袋</option>
                  </select>
                </label>

                {nodeKind === 'chest' ? (
                  <label className="text-slate-300 space-y-1 block">
                    <span>宝箱品阶</span>
                    <select
                      value={chestTier}
                      onChange={(e) => {
                        const tier = e.target.value as ChestTier;
                        setChestTier(tier);
                        setTintColor(defaultTintForChestTier(tier));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-white"
                    >
                      <option value="normal">普通宝箱</option>
                      <option value="silver">白银宝箱</option>
                      <option value="gold">黄金宝箱</option>
                      <option value="rainbow">彩虹宝箱</option>
                      <option value="boss_red">Boss 红色宝箱</option>
                    </select>
                  </label>
                ) : nodeKind === 'spring' ? (
                  <label className="text-slate-300 space-y-1 block">
                    <span>圣泉类型</span>
                    <select
                      value={springKind}
                      onChange={(e) => {
                        const sk = e.target.value as SpringKind;
                        setSpringKind(sk);
                        setTintColor(defaultTintForSpringKind(sk));
                        setModelId(sk === 'nut' ? 'spring_nut' : 'spring_isis');
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-white"
                    >
                      <option value="isis">伊西斯圣泉 (Isis)</option>
                      <option value="nut">努特圣泉 (Nut)</option>
                    </select>
                  </label>
                ) : (
                  <label className="text-slate-300 space-y-1 block">
                    <span>数值 / 收益权重</span>
                    <input
                      type="number"
                      value={value}
                      onChange={(e) => setValue(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 font-mono-tabular text-white"
                    />
                  </label>
                )}
              </div>

              {nodeKind === 'chest' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-slate-300 space-y-1 block">
                    <span>开启所需钥匙（可选）</span>
                    <select
                      value={requiredKeyId}
                      onChange={(e) => setRequiredKeyId(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-white"
                    >
                      <option value="">无需钥匙</option>
                      {project.databases.items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name} ({it.id})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-slate-300 space-y-1 block">
                    <span>金币/基础价值</span>
                    <input
                      type="number"
                      value={value}
                      onChange={(e) => setValue(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 font-mono-tabular text-white"
                    />
                  </label>
                </div>
              )}

              {lootCandidates.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-slate-300 block">关联掉落条目（从项目库勾选）</span>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 rounded-lg bg-[#0a0d14] border border-white/10">
                    {lootCandidates.map((it) => {
                      const active = lootIds.includes(it.id);
                      return (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() =>
                            setLootIds((prev) =>
                              active ? prev.filter((x) => x !== it.id) : [...prev, it.id]
                            )
                          }
                          className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                            active
                              ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                              : 'bg-white/5 border-white/10 text-slate-300'
                          }`}
                        >
                          {it.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {collection === 'altars' && (
            <>
              <label className="text-slate-300 space-y-1 block">
                <span>祭坛派系与模型</span>
                <select
                  value={altarKind}
                  onChange={(e) => {
                    const ak = e.target.value as 'curse' | 'blessing' | 'demon' | 'goddess';
                    setAltarKind(ak);
                    setModelId(defaultModelForAltarKind(ak));
                    setTintColor(defaultTintForAltarKind(ak));
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-white"
                >
                  <option value="curse">诅咒祭坛 (Curse Altar)</option>
                  <option value="blessing">祝福祭坛 (Blessing Altar)</option>
                  <option value="demon">恶魔祭坛 (Demon Altar)</option>
                  <option value="goddess">女神祭坛 (Goddess Altar)</option>
                </select>
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="text-slate-400 space-y-1">
                  <span>消耗金币</span>
                  <input
                    type="number"
                    value={costGold}
                    onChange={(e) => setCostGold(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-white"
                  />
                </label>
                <label className="text-slate-400 space-y-1">
                  <span>消耗生命</span>
                  <input
                    type="number"
                    value={costHp}
                    onChange={(e) => setCostHp(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-white"
                  />
                </label>
                <label className="text-slate-400 space-y-1">
                  <span>消耗理智</span>
                  <input
                    type="number"
                    value={costSanity}
                    onChange={(e) => setCostSanity(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-white"
                  />
                </label>
              </div>
            </>
          )}

          {collection === 'items' && (
            <div className="grid grid-cols-3 gap-2">
              <label className="text-slate-300 space-y-1 block">
                <span>模型样式</span>
                <select
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value as ModelId)}
                  className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-white"
                >
                  {itemModels.map((m) => (
                    <option key={m.model_id} value={m.model_id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-slate-300 space-y-1 block">
                <span>子类型</span>
                <select
                  value={itemSubtype}
                  onChange={(e) => setItemSubtype(e.target.value)}
                  className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-white"
                >
                  <option value="key">钥匙 (key)</option>
                  <option value="potion">药水 (potion)</option>
                  <option value="gem">宝石 (gem)</option>
                  <option value="weapon">武器 (weapon)</option>
                  <option value="shield">防具 (shield)</option>
                  <option value="pouch">杂物袋 (pouch)</option>
                </select>
              </label>
              {itemSubtype === 'key' ? (
                <label className="text-slate-300 space-y-1 block">
                  <span>钥匙颜色</span>
                  <select
                    value={keyColor}
                    onChange={(e) => setKeyColor(e.target.value as KeyColor)}
                    className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 text-white"
                  >
                    <option value="yellow">黄钥匙</option>
                    <option value="blue">蓝钥匙</option>
                    <option value="red">红钥匙</option>
                    <option value="gold">金钥匙</option>
                    <option value="rainbow">彩钥匙</option>
                    <option value="none">通用</option>
                  </select>
                </label>
              ) : (
                <label className="text-slate-300 space-y-1 block">
                  <span>数值</span>
                  <input
                    type="number"
                    value={value}
                    onChange={(e) => setValue(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-[#0a0d14] border border-white/12 font-mono-tabular text-white"
                  />
                </label>
              )}
            </div>
          )}

          <label className="text-slate-300 space-y-1 block">
            <span>设计备注（可选）</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="记录触发剧情、数值意图或 Godot 4 脚本挂载提示..."
              className="w-full px-3 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-white resize-none"
            />
          </label>
        </div>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-white/10 bg-[#0d111a]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer"
          >
            取消
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 cursor-pointer"
          >
            {isNew ? '创建并立即绑定到画笔' : '保存修改并同步地图'}
          </button>
        </div>
      </form>
    </div>
  );
};
