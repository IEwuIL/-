import React, { useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { ConfirmActionModal } from './ConfirmActionModal';
import {
  ChestTier,
  CustomBrush,
  getSwatchBackgroundStyle,
  isRainbowTint,
  KeyColor,
  LockType,
  MODEL_CATALOG,
  ModelId,
  ObjectType,
  RAINBOW_TINT,
  sanitizeIdentifier,
  SpringKind,
} from '../schema/magicTowerSchema';
import {
  allocateNextEntityId,
  AltarRecord,
  BuffRecord,
  CaWeaponType,
  CharacterRecord,
  ClassRecord,
  createBlankRecordTemplate,
  CthulhuAbyssProject,
  DATABASE_COLLECTIONS,
  EncounterRecord,
  EquipmentRecord,
  ItemRecord,
  MaterialRecord,
  MonsterRecord,
  QuestRecord,
  RecordDraftStatus,
  ResourceNodeRecord,
  ShopRecord,
  SkillRecord,
  WorkbenchDatabaseCollectionKey,
  WorkbenchRecordBase,
} from '../workbench';
import {
  ACCESSORY_QUALITY_OPTIONS,
  CA_MATERIAL_LINE_OPTIONS,
  CA_QUALITY_OPTIONS,
  CA_ROLE_OPTIONS,
  CA_SLOT_OPTIONS,
  CA_WEAPON_TYPE_OPTIONS,
  EQUIPMENT_QUALITY_OPTIONS,
} from './DatabaseEntityDetailSections';
import {
  defaultModelForAltarKind,
  defaultTintForAltarKind,
  defaultTintForChestTier,
  defaultTintForSpringKind,
  inferItemSubtypeFromModel,
} from '../workbench/mapEntityResolver';

export type EditableEntityCollection = 'monsters' | 'chests_and_nodes' | 'altars' | 'items';

export type EntityCreateCategory =
  | 'all'
  | 'terrain'
  | 'doors_stairs'
  | 'chest_items'
  | 'spring_altars'
  | 'monsters';

type ConcreteModalCategory = Exclude<EntityCreateCategory, 'all'>;

interface DatabaseEntityModalProps {
  open: boolean;
  collection?: WorkbenchDatabaseCollectionKey;
  initialCategory?: EntityCreateCategory;
  editingRecord?: WorkbenchRecordBase | null;
  editingBrush?: CustomBrush | null;
  allowBlankName?: boolean;
  project: CthulhuAbyssProject;
  onClose: () => void;
  onSave: (
    collection: WorkbenchDatabaseCollectionKey,
    record: WorkbenchRecordBase,
    isNew: boolean
  ) => void;
  onSaveBrush?: (brush: CustomBrush, isNew: boolean) => void;
  onDeleteBrush?: (brushId: string) => void;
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

function is3DEntityCollection(col: WorkbenchDatabaseCollectionKey): col is EditableEntityCollection {
  return col === 'monsters' || col === 'chests_and_nodes' || col === 'altars' || col === 'items';
}

const CREATE_CATEGORY_PILLS: Array<{ key: ConcreteModalCategory; label: string }> = [
  { key: 'terrain', label: '地形' },
  { key: 'doors_stairs', label: '门梯' },
  { key: 'chest_items', label: '箱/道具' },
  { key: 'spring_altars', label: '泉/祭坛' },
  { key: 'monsters', label: '怪物' },
];

export const DatabaseEntityModal: React.FC<DatabaseEntityModalProps> = ({
  open,
  collection,
  initialCategory,
  editingRecord = null,
  editingBrush = null,
  allowBlankName = false,
  project,
  onClose,
  onSave,
  onSaveBrush,
  onDeleteBrush,
}) => {
  const isEditingBrush = Boolean(editingBrush && !editingRecord);
  const isNew = !editingRecord && !editingBrush;
  const allowCategorySwitch = Boolean(isNew && initialCategory === 'all');

  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<ConcreteModalCategory>('monsters');
  const [chestItemsSubCol, setChestItemsSubCol] = useState<'chests_and_nodes' | 'items'>(
    'chests_and_nodes'
  );
  const [springAltarsSubCol, setSpringAltarsSubCol] = useState<'chests_and_nodes' | 'altars'>(
    'chests_and_nodes'
  );
  const [confirmDeleteBrush, setConfirmDeleteBrush] = useState(false);

  // Common fields
  const [name, setName] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [description, setDescription] = useState('');
  const [draftStatus, setDraftStatus] = useState<RecordDraftStatus>('draft');
  const [modelId, setModelId] = useState<ModelId>('slime');
  const [tintColor, setTintColor] = useState('#22c55e');

  // Door / Stairs fields (for map brush entities)
  const [doorLockType, setDoorLockType] = useState<LockType>('yellow');
  const [stairDirection, setStairDirection] = useState<'up' | 'down'>('up');
  const [stairTargetFloor, setStairTargetFloor] = useState('floor_02');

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

  // Generic DB starter fields (characters / classes / equipments / skills / buffs / materials / encounters / shops / quests)
  const [genericRole, setGenericRole] = useState('ad_melee');
  const [genericSecondary, setGenericSecondary] = useState('');
  const [genericTertiary, setGenericTertiary] = useState('melee_weapons');
  const [classWeaponTypes, setClassWeaponTypes] = useState<CaWeaponType[]>(['melee_weapons']);
  const [genericNumber, setGenericNumber] = useState<number>(1);
  const [genericBool, setGenericBool] = useState<boolean>(false);

  const applyDefaultsForDbCollection = (
    col: WorkbenchDatabaseCollectionKey,
    rec: WorkbenchRecordBase | null,
    forcedNodeKind?: 'chest' | 'spring'
  ) => {
    setName(rec?.name ?? '');
    setNameEn(typeof rec?.name_en === 'string' ? rec.name_en : '');
    setDescription(rec?.notes ?? rec?.description ?? '');
    setDraftStatus(rec?.draft_status === 'confirmed' ? 'confirmed' : 'draft');

    if (col === 'monsters') {
      const m = rec as MonsterRecord | null;
      if (!rec && !allowBlankName) setName('新建深渊怪物');
      setModelId((m?.model_id as ModelId) || 'slime');
      setTintColor(m?.tint_color || '#22c55e');
      const cat = m?.category;
      setMonCategory(cat === 'boss' || cat === 'elite' || cat === 'minion' ? cat : 'minion');
      setHp(typeof m?.hp === 'number' ? m.hp : 100);
      setAtk(typeof m?.atk === 'number' ? m.atk : 30);
      setDef(typeof m?.def === 'number' ? m.def : 8);
      setGold(typeof m?.gold === 'number' ? m.gold : 10);
      setIsBoss(Boolean(m?.is_boss));
    } else if (col === 'chests_and_nodes') {
      const n = rec as ResourceNodeRecord | null;
      const nk =
        forcedNodeKind ??
        (n?.node_kind === 'chest' ||
        n?.node_kind === 'spring' ||
        n?.node_kind === 'resource' ||
        n?.node_kind === 'corpse'
          ? n.node_kind
          : 'chest');
      if (!rec && !allowBlankName) {
        setName(nk === 'spring' ? '伊西斯圣泉' : '新建宝箱');
      }
      setNodeKind(nk);
      const tier = n?.chest_tier ?? 'normal';
      setChestTier(tier);
      const sk = n?.spring_kind ?? 'isis';
      setSpringKind(sk);
      setModelId(
        (n?.model_id as ModelId) ||
          (nk === 'spring' ? (sk === 'nut' ? 'spring_nut' : 'spring_isis') : 'chest')
      );
      setTintColor(
        n?.tint_color ||
          (nk === 'spring' ? defaultTintForSpringKind(sk) : defaultTintForChestTier(tier))
      );
      setValue(typeof n?.value === 'number' ? n.value : nk === 'spring' ? 1 : 100);
      setRequiredKeyId(n?.required_key_item_id ?? '');
      setLootIds(Array.isArray(n?.loot_item_ids) ? n.loot_item_ids : []);
    } else if (col === 'altars') {
      const a = rec as AltarRecord | null;
      const ak =
        a?.altar_kind === 'curse' ||
        a?.altar_kind === 'blessing' ||
        a?.altar_kind === 'demon' ||
        a?.altar_kind === 'goddess'
          ? a.altar_kind
          : 'blessing';
      if (!rec && !allowBlankName) {
        setName(ak === 'curse' ? '诅咒祭坛' : '祝福祭坛');
      }
      setAltarKind(ak);
      setModelId((a?.model_id as ModelId) || defaultModelForAltarKind(ak));
      setTintColor(a?.tint_color || defaultTintForAltarKind(ak));
      setCostHp(typeof a?.cost_hp === 'number' ? a.cost_hp : 0);
      setCostGold(typeof a?.cost_gold === 'number' ? a.cost_gold : 50);
      setCostSanity(typeof a?.cost_sanity === 'number' ? a.cost_sanity : 0);
    } else if (col === 'items') {
      const it = rec as ItemRecord | null;
      if (!rec && !allowBlankName) setName('新建道具');
      setModelId((it?.model_id as ModelId) || 'pouch');
      setTintColor(it?.tint_color || '#facc15');
      setItemSubtype(it?.item_subtype || 'pouch');
      setKeyColor((it?.key_color as KeyColor) || 'none');
      setValue(typeof it?.value === 'number' ? it.value : 1);
    } else if (col === 'characters') {
      const c = rec as CharacterRecord | null;
      setGenericRole(c?.role || 'ad_melee');
      setGenericSecondary('');
      setGenericTertiary(c?.weapon_type || 'melee_weapons');
    } else if (col === 'classes') {
      const cls = rec as ClassRecord | null;
      setGenericRole(cls?.role || 'ad_melee');
      setClassWeaponTypes(
        Array.isArray(cls?.weapon_types) && cls.weapon_types.length > 0
          ? cls.weapon_types
          : ['melee_weapons']
      );
    } else if (col === 'equipments') {
      const eq = rec as EquipmentRecord | null;
      setGenericRole(eq?.equipment_kind || 'weapon');
      setGenericSecondary(eq?.slot || 'weapon');
      setGenericTertiary(eq?.quality || 'common');
    } else if (col === 'skills') {
      const sk = rec as SkillRecord | null;
      setGenericSecondary(sk?.owner_character_id || project.databases.characters[0]?.id || '');
      setGenericNumber(typeof sk?.learn_level === 'number' ? sk.learn_level : 1);
      setGenericRole(sk?.target || 'enemy_single');
      setGenericTertiary(sk?.skill_kind || 'active');
    } else if (col === 'buffs') {
      const bf = rec as BuffRecord | null;
      setGenericRole(bf?.polarity || 'buff');
      setGenericSecondary(bf?.duration || '永久/未定');
    } else if (col === 'materials') {
      const mat = rec as MaterialRecord | null;
      setGenericRole(mat?.material_line || 'weapon');
      setGenericTertiary(mat?.quality || 'common');
    } else if (col === 'encounters') {
      const enc = rec as EncounterRecord | null;
      setGenericRole(enc?.encounter_kind || 'normal');
      setGenericBool(Boolean(enc?.forced));
    } else if (col === 'shops') {
      const sh = rec as ShopRecord | null;
      setGenericRole(sh?.shop_kind || 'merchant');
      setGenericSecondary(sh?.npc_id || '');
    } else if (col === 'quests') {
      const qu = rec as QuestRecord | null;
      setGenericRole(qu?.quest_kind || 'main');
      setGenericSecondary(qu?.giver_npc_id || '');
    }
  };

  const applyDefaultsForBrushCategory = (cat: 'terrain' | 'doors_stairs', brush: CustomBrush | null) => {
    setConfirmDeleteBrush(false);
    if (brush) {
      setName(brush.name);
      setNameEn('');
      setDescription('');
      setModelId(brush.model_id);
      setTintColor(brush.tint_color);
      setDoorLockType(brush.door_props?.lock_type ?? 'yellow');
      setStairDirection(brush.stairs_props?.direction ?? (brush.model_id === 'stairs_up' ? 'up' : 'down'));
      setStairTargetFloor(brush.stairs_props?.target_floor ?? project.map.floors[0]?.floor_id ?? 'floor_02');
      setKeyColor(brush.item_props?.key_color ?? 'none');
      setValue(brush.item_props?.value ?? 1);
      setHp(brush.monster_props?.hp ?? 100);
      setAtk(brush.monster_props?.atk ?? 30);
      setDef(brush.monster_props?.def ?? 8);
      setGold(brush.monster_props?.gold ?? 10);
      setIsBoss(Boolean(brush.monster_props?.is_boss));
      return;
    }

    setNameEn('');
    setDescription('');
    if (cat === 'terrain') {
      setName('新建地形');
      setModelId('terrain_special');
      setTintColor('#581c87');
    } else {
      setName('新建门梯');
      setModelId('door_yellow');
      setTintColor('#eab308');
      setDoorLockType('yellow');
      setStairDirection('up');
      setStairTargetFloor(project.map.floors[1]?.floor_id ?? project.map.floors[0]?.floor_id ?? 'floor_02');
    }
  };

  useEffect(() => {
    if (!open) return;
    setConfirmDeleteBrush(false);

    if (editingBrush && !editingRecord) {
      const cat: ConcreteModalCategory =
        editingBrush.object_type === 'wall' || editingBrush.object_type === 'floor'
          ? 'terrain'
          : 'doors_stairs';
      setSelectedCategory(cat);
      applyDefaultsForBrushCategory(cat, editingBrush);
    } else if (editingRecord && collection) {
      if (collection === 'monsters') setSelectedCategory('monsters');
      else if (collection === 'altars') setSelectedCategory('spring_altars');
      else if (collection === 'chests_and_nodes') {
        const nk = (editingRecord as ResourceNodeRecord).node_kind;
        setSelectedCategory(nk === 'spring' ? 'spring_altars' : 'chest_items');
      } else if (collection === 'items') {
        setSelectedCategory('chest_items');
      }
      applyDefaultsForDbCollection(collection, editingRecord);
    } else if (initialCategory) {
      const concrete: ConcreteModalCategory =
        initialCategory === 'all' ? 'terrain' : initialCategory;
      setSelectedCategory(concrete);
      if (concrete === 'terrain' || concrete === 'doors_stairs') {
        applyDefaultsForBrushCategory(concrete, null);
      } else if (concrete === 'monsters') {
        applyDefaultsForDbCollection('monsters', null);
      } else if (concrete === 'chest_items') {
        setChestItemsSubCol('chests_and_nodes');
        applyDefaultsForDbCollection('chests_and_nodes', null, 'chest');
      } else {
        setSpringAltarsSubCol('chests_and_nodes');
        applyDefaultsForDbCollection('chests_and_nodes', null, 'spring');
      }
    } else {
      const targetCol = collection ?? 'monsters';
      setSelectedCategory('monsters');
      applyDefaultsForDbCollection(targetCol, null);
    }

    const timer = setTimeout(() => {
      nameInputRef.current?.focus();
    }, 30);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, collection, initialCategory, editingRecord, editingBrush]);

  if (!open) return null;

  const isBrushMode = isEditingBrush || (isNew && (selectedCategory === 'terrain' || selectedCategory === 'doors_stairs'));

  const effectiveDbCollection: WorkbenchDatabaseCollectionKey = (() => {
    if (editingRecord && collection) return collection;
    if (initialCategory) {
      if (selectedCategory === 'monsters') return 'monsters';
      if (selectedCategory === 'chest_items') return chestItemsSubCol;
      if (selectedCategory === 'spring_altars') return springAltarsSubCol;
    }
    return collection ?? 'monsters';
  })();

  const autoPreviewId = isBrushMode
    ? editingBrush?.id ??
      `custom_${sanitizeIdentifier((name || modelId).toLowerCase())}_auto`
    : editingRecord
    ? editingRecord.id
    : allocateNextEntityId(project, effectiveDbCollection);

  const handleSwitchCreateCategory = (nextCat: ConcreteModalCategory) => {
    setSelectedCategory(nextCat);
    if (nextCat === 'terrain' || nextCat === 'doors_stairs') {
      applyDefaultsForBrushCategory(nextCat, null);
    } else if (nextCat === 'monsters') {
      applyDefaultsForDbCollection('monsters', null);
    } else if (nextCat === 'chest_items') {
      setChestItemsSubCol('chests_and_nodes');
      applyDefaultsForDbCollection('chests_and_nodes', null, 'chest');
    } else {
      setSpringAltarsSubCol('chests_and_nodes');
      applyDefaultsForDbCollection('chests_and_nodes', null, 'spring');
    }
  };

  const terrainModels = MODEL_CATALOG.filter(
    (m) => m.object_type === 'wall' || m.object_type === 'floor'
  );
  const doorStairModels = MODEL_CATALOG.filter(
    (m) => m.object_type === 'door' || m.object_type === 'stairs'
  );
  const monsterModels = MODEL_CATALOG.filter((m) => m.object_type === 'monster');
  const itemModels = MODEL_CATALOG.filter((m) => m.object_type === 'item');
  const lootCandidates = [
    ...project.databases.items,
    ...project.databases.equipments,
    ...project.databases.materials,
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (isBrushMode) {
      const modelItem = MODEL_CATALOG.find((m) => m.model_id === modelId) ?? MODEL_CATALOG[0];
      const objectType: ObjectType = modelItem.object_type;
      const finalName = name.trim() || modelItem.label;
      const baseSlug = sanitizeIdentifier(finalName.toLowerCase());
      const brushId =
        editingBrush?.id ?? `custom_${baseSlug}_${Date.now().toString(36).slice(-4)}`;

      const nextBrush: CustomBrush = {
        ...(editingBrush ?? {}),
        id: brushId,
        name: finalName,
        object_type: objectType,
        model_id: modelItem.model_id,
        tint_color: tintColor,
        builtin: editingBrush?.builtin ?? false,
      };

      if (objectType === 'door') {
        nextBrush.door_props = {
          lock_type: doorLockType,
          required_key_id:
            doorLockType === 'yellow' ||
            doorLockType === 'blue' ||
            doorLockType === 'red' ||
            doorLockType === 'gold' ||
            doorLockType === 'rainbow'
              ? `key_${doorLockType}`
              : '',
          locked: doorLockType !== 'none',
        };
      } else if (objectType === 'stairs') {
        nextBrush.stairs_props = {
          direction: stairDirection,
          target_floor: stairTargetFloor.trim() || 'floor_02',
          target_cell: editingBrush?.stairs_props?.target_cell ?? { row: 1, col: 1 },
          ...(editingBrush?.stairs_props?.is_exit ? { is_exit: true } : {}),
        };
      } else if (objectType === 'monster') {
        nextBrush.monster_props = {
          hp,
          atk,
          def,
          gold,
          is_boss: isBoss || modelItem.model_id === 'demon_lord',
        };
      } else if (objectType === 'item') {
        const inferred = inferItemSubtypeFromModel(modelItem.model_id);
        nextBrush.item_props = {
          ...(editingBrush?.item_props ?? {}),
          item_subtype: editingBrush?.item_props?.item_subtype ?? inferred,
          key_color: inferred === 'key' ? keyColor : editingBrush?.item_props?.key_color ?? 'none',
          value,
        };
      }

      onSaveBrush?.(nextBrush, isNew);
      onClose();
      return;
    }

    const col = effectiveDbCollection;
    const baseTemplate = isNew
      ? createBlankRecordTemplate(project, col)
      : (editingRecord ?? {});
    const finalName = name.trim() || (allowBlankName ? '' : autoPreviewId);

    if (col === 'monsters') {
      const prevMon = editingRecord as MonsterRecord | null;
      const rec: MonsterRecord = {
        ...(baseTemplate as MonsterRecord),
        id: autoPreviewId,
        name: finalName,
        ...(nameEn.trim() ? { name_en: nameEn.trim() } : {}),
        notes: description.trim() || undefined,
        category: isBoss ? 'boss' : monCategory,
        model_id: modelId,
        tint_color: tintColor,
        ...(isNew && project.ca_contract && prevMon?.hp === undefined
          ? {}
          : {
              hp,
              atk,
              def,
              gold,
            }),
        is_boss: isBoss,
        skill_ids: prevMon?.skill_ids ?? (baseTemplate as MonsterRecord).skill_ids ?? [],
        buff_ids: prevMon?.buff_ids ?? (baseTemplate as MonsterRecord).buff_ids ?? [],
        drop_item_ids: prevMon?.drop_item_ids ?? (baseTemplate as MonsterRecord).drop_item_ids ?? [],
      };
      onSave(col, rec, isNew);
    } else if (col === 'chests_and_nodes') {
      const prevNode = editingRecord as ResourceNodeRecord | null;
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
        ...(baseTemplate as ResourceNodeRecord),
        id: autoPreviewId,
        name: finalName,
        ...(nameEn.trim() ? { name_en: nameEn.trim() } : {}),
        notes: description.trim() || undefined,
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
        floor_ids: prevNode?.floor_ids ?? (baseTemplate as ResourceNodeRecord).floor_ids ?? [],
      };
      onSave(col, rec, isNew);
    } else if (col === 'altars') {
      const prevAltar = editingRecord as AltarRecord | null;
      const rec: AltarRecord = {
        ...(baseTemplate as AltarRecord),
        id: autoPreviewId,
        name: finalName,
        ...(nameEn.trim() ? { name_en: nameEn.trim() } : {}),
        notes: description.trim() || undefined,
        altar_kind: altarKind,
        model_id: defaultModelForAltarKind(altarKind),
        tint_color: tintColor,
        cost_hp: costHp || undefined,
        cost_gold: costGold || undefined,
        cost_sanity: costSanity || undefined,
        grant_buff_ids: prevAltar?.grant_buff_ids ?? [],
        reward_item_ids: prevAltar?.reward_item_ids ?? [],
        floor_ids: prevAltar?.floor_ids ?? [],
      };
      onSave(col, rec, isNew);
    } else if (col === 'items') {
      const prevItem = editingRecord as ItemRecord | null;
      const rec: ItemRecord = {
        ...(baseTemplate as ItemRecord),
        id: autoPreviewId,
        name: finalName,
        ...(nameEn.trim() ? { name_en: nameEn.trim() } : {}),
        notes: description.trim() || undefined,
        item_subtype: itemSubtype,
        key_color: itemSubtype === 'key' ? keyColor : 'none',
        model_id: modelId,
        tint_color: tintColor,
        value,
        buff_ids: prevItem?.buff_ids ?? [],
      };
      onSave(col, rec, isNew);
    } else {
      // Remaining DB collections (characters, equipments, skills, buffs, materials, encounters, shops, quests)
      const rec: WorkbenchRecordBase = {
        ...baseTemplate,
        id: autoPreviewId,
        name: finalName,
        name_en: nameEn.trim() || undefined,
        notes: description.trim() || undefined,
        draft_status: draftStatus,
      };

      if (col === 'characters') {
        Object.assign(rec, {
          role: genericRole,
          weapon_type: genericTertiary,
        });
      } else if (col === 'classes') {
        const wtypes = classWeaponTypes.length > 0 ? classWeaponTypes : (['melee_weapons'] as CaWeaponType[]);
        Object.assign(rec, {
          role: genericRole,
          role_positioning: genericRole,
          weapon_types: wtypes,
          allowed_equipment_tags: [...wtypes],
        });
      } else if (col === 'equipments') {
        Object.assign(rec, {
          equipment_kind: genericRole,
          slot: genericSecondary || 'weapon',
          quality: genericTertiary,
        });
      } else if (col === 'skills') {
        Object.assign(rec, {
          skill_kind: genericTertiary || 'active',
          owner_character_id: genericSecondary,
          learn_level: genericNumber,
          target: genericRole,
        });
      } else if (col === 'buffs') {
        Object.assign(rec, {
          polarity: genericRole,
          category: genericRole,
          duration: genericSecondary,
        });
      } else if (col === 'materials') {
        Object.assign(rec, {
          material_line: genericRole,
          quality: genericTertiary,
        });
      } else if (col === 'encounters') {
        Object.assign(rec, {
          encounter_kind: genericRole,
          forced: genericBool,
        });
      } else if (col === 'shops') {
        Object.assign(rec, {
          shop_kind: genericRole,
          npc_id: genericSecondary,
        });
      } else if (col === 'quests') {
        Object.assign(rec, {
          quest_kind: genericRole,
          giver_npc_id: genericSecondary,
        });
      }

      onSave(col, rec, isNew);
    }

    onClose();
  };

  const colMeta = DATABASE_COLLECTIONS.find((c) => c.key === effectiveDbCollection);
  const categoryTitleMap: Record<ConcreteModalCategory, string> = {
    terrain: '地形实体',
    doors_stairs: '门梯实体',
    chest_items: chestItemsSubCol === 'items' ? '道具 / 钥匙实体' : '宝箱 / 资源点实体',
    spring_altars: springAltarsSubCol === 'altars' ? '祭坛实体' : '圣泉实体',
    monsters: '怪物 / 遭遇实体',
  };

  const modalTitle = isEditingBrush
    ? `编辑实体「${editingBrush?.name}」`
    : editingRecord
    ? `编辑${colMeta?.label ?? '实体'}`
    : initialCategory
    ? `新建${categoryTitleMap[selectedCategory]}`
    : `新建${colMeta?.label ?? '实体'}`;

  const brushModelOptions = (() => {
    if (!editingBrush) {
      return selectedCategory === 'terrain' ? terrainModels : doorStairModels;
    }
    if (editingBrush.object_type === 'wall' || editingBrush.object_type === 'floor') {
      return terrainModels;
    }
    if (editingBrush.object_type === 'door' || editingBrush.object_type === 'stairs') {
      return doorStairModels;
    }
    if (editingBrush.object_type === 'monster') return monsterModels;
    return itemModels;
  })();

  const showColorPicker = isBrushMode || is3DEntityCollection(effectiveDbCollection);
  const activeEditingModelMeta = MODEL_CATALOG.find((m) => m.model_id === modelId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-wb-backdrop px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-xl border border-wb-border-strong bg-wb-panel shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-wb-border bg-wb-bar">
          <div>
            <h3 className="text-sm font-semibold text-wb-ink-strong">{modalTitle}</h3>
            <p className="text-[11px] font-mono-tabular text-wb-muted mt-0.5">
              {isBrushMode
                ? `实体标识: ${autoPreviewId}`
                : `自动稳定标识 (ID): ${autoPreviewId}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-wb-muted hover:text-wb-ink-strong hover:bg-wb-hover-strong cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto text-xs">
          {/* Category switcher when opened from Map Editor "全部" tab */}
          {allowCategorySwitch && (
            <div className="space-y-1">
              <span className="text-wb-muted block">选择新建实体类型</span>
              <div className="grid grid-cols-5 gap-1 bg-wb-well p-1 rounded-lg border border-wb-border">
                {CREATE_CATEGORY_PILLS.map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => handleSwitchCreateCategory(pill.key)}
                    className={`py-1.5 px-2 rounded text-xs cursor-pointer transition-colors ${
                      selectedCategory === pill.key
                        ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                        : 'text-wb-ink-3 hover:text-wb-ink-strong hover:bg-wb-hover'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Sub-type switcher for chest_items or spring_altars when creating from Map Editor */}
          {isNew && initialCategory && selectedCategory === 'chest_items' && (
            <div className="grid grid-cols-2 gap-1.5 bg-wb-well p-1 rounded-lg border border-wb-border">
              <button
                type="button"
                onClick={() => {
                  setChestItemsSubCol('chests_and_nodes');
                  applyDefaultsForDbCollection('chests_and_nodes', null, 'chest');
                }}
                className={`py-1.5 rounded text-xs cursor-pointer ${
                  chestItemsSubCol === 'chests_and_nodes'
                    ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                    : 'text-wb-muted hover:text-wb-ink-strong'
                }`}
              >
                宝箱 / 资源点
              </button>
              <button
                type="button"
                onClick={() => {
                  setChestItemsSubCol('items');
                  applyDefaultsForDbCollection('items', null);
                }}
                className={`py-1.5 rounded text-xs cursor-pointer ${
                  chestItemsSubCol === 'items'
                    ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                    : 'text-wb-muted hover:text-wb-ink-strong'
                }`}
              >
                道具 / 钥匙
              </button>
            </div>
          )}

          {isNew && initialCategory && selectedCategory === 'spring_altars' && (
            <div className="grid grid-cols-2 gap-1.5 bg-wb-well p-1 rounded-lg border border-wb-border">
              <button
                type="button"
                onClick={() => {
                  setSpringAltarsSubCol('chests_and_nodes');
                  applyDefaultsForDbCollection('chests_and_nodes', null, 'spring');
                }}
                className={`py-1.5 rounded text-xs cursor-pointer ${
                  springAltarsSubCol === 'chests_and_nodes'
                    ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                    : 'text-wb-muted hover:text-wb-ink-strong'
                }`}
              >
                伊西斯 / 努特圣泉
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpringAltarsSubCol('altars');
                  applyDefaultsForDbCollection('altars', null);
                }}
                className={`py-1.5 rounded text-xs cursor-pointer ${
                  springAltarsSubCol === 'altars'
                    ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                    : 'text-wb-muted hover:text-wb-ink-strong'
                }`}
              >
                祝福 / 诅咒祭坛
              </button>
            </div>
          )}

          {/* Name + Color swatch */}
          <div
            className={
              showColorPicker
                ? 'grid grid-cols-1 @[640px]:grid-cols-[1fr_auto] gap-3 items-end'
                : 'space-y-3'
            }
          >
            <label className="text-wb-ink-3 space-y-1 block">
              <span>{isBrushMode ? '实体名称' : '中文名 (name_zh)'}</span>
              <input
                ref={nameInputRef}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required={!allowBlankName}
                placeholder={
                  allowBlankName ? '输入实体名称（可先留空作为草稿）' : '输入实体名称'
                }
                className="w-full px-3 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong focus:outline-none focus:border-wb-accent-border"
              />
            </label>

            {showColorPicker && (
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={isRainbowTint(tintColor) ? '#f43f5e' : tintColor}
                  onChange={(e) => setTintColor(e.target.value)}
                  className="w-8 h-8 rounded bg-wb-well border border-wb-border cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() =>
                    setTintColor(isRainbowTint(tintColor) ? '#f59e0b' : RAINBOW_TINT)
                  }
                  className={`px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer whitespace-nowrap ${
                    isRainbowTint(tintColor)
                      ? 'border-white text-wb-ink-strong font-semibold'
                      : 'border-wb-border bg-wb-well text-wb-ink-3'
                  }`}
                  style={
                    isRainbowTint(tintColor) ? getSwatchBackgroundStyle(RAINBOW_TINT) : undefined
                  }
                >
                  彩色
                </button>
              </div>
            )}
          </div>

          {/* Map Brush mode (Terrain, Doors/Stairs, or standalone Brush edit) */}
          {isBrushMode && (
            <>
              <label className="text-wb-ink-3 space-y-1 block">
                <span>3D 模型样式</span>
                <select
                  value={modelId}
                  onChange={(e) => {
                    const nextId = e.target.value as ModelId;
                    setModelId(nextId);
                    const found = MODEL_CATALOG.find((m) => m.model_id === nextId);
                    if (found) setTintColor(found.default_color);
                    if (nextId === 'stairs_up') setStairDirection('up');
                    if (nextId === 'stairs_down') setStairDirection('down');
                    if (nextId === 'door_yellow') setDoorLockType('yellow');
                    if (nextId === 'door_blue') setDoorLockType('blue');
                    if (nextId === 'door_red') setDoorLockType('red');
                    if (nextId === 'door_gold') setDoorLockType('gold');
                    if (nextId === 'door_rainbow') setDoorLockType('rainbow');
                    if (nextId === 'door_iron') setDoorLockType('iron');
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                >
                  {brushModelOptions.map((m) => (
                    <option key={m.model_id} value={m.model_id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              {activeEditingModelMeta?.object_type === 'door' && (
                <label className="block text-wb-ink-3 space-y-1">
                  <span>门锁属性 (lock_type)</span>
                  <select
                    value={doorLockType}
                    onChange={(e) => setDoorLockType(e.target.value as LockType)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  >
                    <option value="yellow">黄锁</option>
                    <option value="blue">蓝锁</option>
                    <option value="red">红锁</option>
                    <option value="gold">金锁</option>
                    <option value="rainbow">彩锁</option>
                    <option value="iron">铁栅门</option>
                    <option value="none">无锁</option>
                  </select>
                </label>
              )}

              {activeEditingModelMeta?.object_type === 'stairs' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>楼梯方向 (direction)</span>
                    <select
                      value={stairDirection}
                      onChange={(e) => setStairDirection(e.target.value as 'up' | 'down')}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      <option value="up">上楼</option>
                      <option value="down">下楼</option>
                    </select>
                  </label>
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>目标楼层标识 (ID)</span>
                    <input
                      type="text"
                      list="modal-floor-id-list"
                      value={stairTargetFloor}
                      onChange={(e) => setStairTargetFloor(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                    />
                    <datalist id="modal-floor-id-list">
                      {project.map.floors.map((fl) => (
                        <option key={fl.floor_id} value={fl.floor_id}>
                          {fl.floor_name}
                        </option>
                      ))}
                    </datalist>
                  </label>
                </div>
              )}

              {activeEditingModelMeta?.model_id === 'key' && (
                <label className="block text-wb-ink-3 space-y-1">
                  <span>钥匙颜色标识 (key_color)</span>
                  <select
                    value={keyColor}
                    onChange={(e) => setKeyColor(e.target.value as KeyColor)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  >
                    <option value="yellow">黄钥匙</option>
                    <option value="blue">蓝钥匙</option>
                    <option value="red">红钥匙</option>
                    <option value="gold">金钥匙</option>
                    <option value="rainbow">彩钥匙</option>
                    <option value="none">通用</option>
                  </select>
                </label>
              )}
            </>
          )}

          {/* DB Entity: Monsters */}
          {!isBrushMode && effectiveDbCollection === 'monsters' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-wb-ink-3 space-y-1 block">
                  <span>三维模型 (3D 模型)</span>
                  <select
                    value={modelId}
                    onChange={(e) => {
                      const nextModel = e.target.value as ModelId;
                      setModelId(nextModel);
                      if (nextModel === 'demon_lord') {
                        setIsBoss(true);
                        setMonCategory('boss');
                      }
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  >
                    {monsterModels.map((m) => (
                      <option key={m.model_id} value={m.model_id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-wb-ink-3 space-y-1 block">
                  <span>定位分级</span>
                  <select
                    value={isBoss ? 'boss' : monCategory}
                    onChange={(e) => {
                      const v = e.target.value as 'minion' | 'elite' | 'boss';
                      setMonCategory(v);
                      setIsBoss(v === 'boss');
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  >
                    <option value="minion">普通怪物</option>
                    <option value="elite">精英怪物</option>
                    <option value="boss">区域首领</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <label className="text-wb-muted space-y-1">
                  <span>生命 (HP)</span>
                  <input
                    type="number"
                    value={hp}
                    onChange={(e) => setHp(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                  />
                </label>
                <label className="text-wb-muted space-y-1">
                  <span>攻击</span>
                  <input
                    type="number"
                    value={atk}
                    onChange={(e) => setAtk(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                  />
                </label>
                <label className="text-wb-muted space-y-1">
                  <span>防御</span>
                  <input
                    type="number"
                    value={def}
                    onChange={(e) => setDef(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                  />
                </label>
                <label className="text-wb-muted space-y-1">
                  <span>金币</span>
                  <input
                    type="number"
                    value={gold}
                    onChange={(e) => setGold(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                  />
                </label>
              </div>
            </>
          )}

          {/* DB Entity: Chests & Springs */}
          {!isBrushMode && effectiveDbCollection === 'chests_and_nodes' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-wb-ink-3 space-y-1 block">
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
                    className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  >
                    <option value="chest">宝箱（普通/白银/黄金/彩虹/首领红）</option>
                    <option value="spring">圣泉（伊西斯 / 努特）</option>
                    <option value="corpse">冒险者遗骸 / 尸体</option>
                    <option value="resource">通用资源袋</option>
                  </select>
                </label>

                {nodeKind === 'chest' ? (
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>宝箱品阶</span>
                    <select
                      value={chestTier}
                      onChange={(e) => {
                        const tier = e.target.value as ChestTier;
                        setChestTier(tier);
                        setTintColor(defaultTintForChestTier(tier));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      <option value="normal">普通宝箱</option>
                      <option value="silver">白银宝箱</option>
                      <option value="gold">黄金宝箱</option>
                      <option value="rainbow">彩虹宝箱</option>
                      <option value="boss_red">首领红色宝箱</option>
                    </select>
                  </label>
                ) : nodeKind === 'spring' ? (
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>圣泉类型</span>
                    <select
                      value={springKind}
                      onChange={(e) => {
                        const sk = e.target.value as SpringKind;
                        setSpringKind(sk);
                        setTintColor(defaultTintForSpringKind(sk));
                        setModelId(sk === 'nut' ? 'spring_nut' : 'spring_isis');
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      <option value="isis">伊西斯圣泉</option>
                      <option value="nut">努特圣泉</option>
                    </select>
                  </label>
                ) : (
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>数值 / 收益权重</span>
                    <input
                      type="number"
                      value={value}
                      onChange={(e) => setValue(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                    />
                  </label>
                )}
              </div>

              {nodeKind === 'chest' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>开启所需钥匙（可选）</span>
                    <select
                      value={requiredKeyId}
                      onChange={(e) => setRequiredKeyId(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      <option value="">无需钥匙</option>
                      {project.databases.items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name || '未命名道具'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>金币/基础价值</span>
                    <input
                      type="number"
                      value={value}
                      onChange={(e) => setValue(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                    />
                  </label>
                </div>
              )}

              {lootCandidates.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-wb-ink-3 block">关联掉落条目（从项目库勾选）</span>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 rounded-lg bg-wb-well border border-wb-border">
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
                              ? 'bg-wb-accent-soft border-wb-accent-border text-wb-accent-text'
                              : 'bg-wb-hover border-wb-border text-wb-ink-3'
                          }`}
                        >
                          {it.name || it.id}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {/* DB Entity: Altars */}
          {!isBrushMode && effectiveDbCollection === 'altars' && (
            <>
              <label className="text-wb-ink-3 space-y-1 block">
                <span>祭坛派系与模型</span>
                <select
                  value={altarKind}
                  onChange={(e) => {
                    const ak = e.target.value as 'curse' | 'blessing' | 'demon' | 'goddess';
                    setAltarKind(ak);
                    setModelId(defaultModelForAltarKind(ak));
                    setTintColor(defaultTintForAltarKind(ak));
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                >
                  <option value="curse">诅咒祭坛</option>
                  <option value="blessing">祝福祭坛</option>
                  <option value="demon">恶魔祭坛</option>
                  <option value="goddess">女神祭坛</option>
                </select>
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="text-wb-muted space-y-1">
                  <span>消耗金币</span>
                  <input
                    type="number"
                    value={costGold}
                    onChange={(e) => setCostGold(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                  />
                </label>
                <label className="text-wb-muted space-y-1">
                  <span>消耗生命</span>
                  <input
                    type="number"
                    value={costHp}
                    onChange={(e) => setCostHp(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                  />
                </label>
                <label className="text-wb-muted space-y-1">
                  <span>消耗理智</span>
                  <input
                    type="number"
                    value={costSanity}
                    onChange={(e) => setCostSanity(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                  />
                </label>
              </div>
            </>
          )}

          {/* DB Entity: Items */}
          {!isBrushMode && effectiveDbCollection === 'items' && (
            <div className="grid grid-cols-3 gap-2">
              <label className="text-wb-ink-3 space-y-1 block">
                <span>模型样式</span>
                <select
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value as ModelId)}
                  className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                >
                  {itemModels.map((m) => (
                    <option key={m.model_id} value={m.model_id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-wb-ink-3 space-y-1 block">
                <span>子类型</span>
                <select
                  value={itemSubtype}
                  onChange={(e) => setItemSubtype(e.target.value)}
                  className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                >
                  <option value="key">钥匙</option>
                  <option value="potion">药水</option>
                  <option value="gem">宝石</option>
                  <option value="weapon">武器</option>
                  <option value="shield">防具</option>
                  <option value="pouch">杂物袋</option>
                </select>
              </label>
              {itemSubtype === 'key' ? (
                <label className="text-wb-ink-3 space-y-1 block">
                  <span>钥匙颜色</span>
                  <select
                    value={keyColor}
                    onChange={(e) => setKeyColor(e.target.value as KeyColor)}
                    className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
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
                <label className="text-wb-ink-3 space-y-1 block">
                  <span>数值</span>
                  <input
                    type="number"
                    value={value}
                    onChange={(e) => setValue(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                  />
                </label>
              )}
            </div>
          )}

          {/* DB Entity: Generic collections */}
          {!isBrushMode && !is3DEntityCollection(effectiveDbCollection) && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-wb-ink-3 space-y-1 block">
                  <span>英文名 (name_en)</span>
                  <input
                    type="text"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    placeholder="可选英文名"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  />
                </label>
                <label className="text-wb-ink-3 space-y-1 block">
                  <span>草稿状态 (draft_status)</span>
                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value as RecordDraftStatus)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                  >
                    <option value="draft">设计草稿</option>
                    <option value="confirmed">已定稿</option>
                  </select>
                </label>
              </div>

              {effectiveDbCollection === 'equipments' && (
                <div className="grid grid-cols-3 gap-2">
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>装备类型 (equipment_kind)</span>
                    <select
                      value={genericRole}
                      onChange={(e) => {
                        const kind = e.target.value;
                        setGenericRole(kind);
                        setGenericSecondary(
                          kind === 'weapon' ? 'weapon' : kind === 'accessory' ? 'ring' : 'top'
                        );
                        if (
                          kind === 'accessory' &&
                          genericTertiary !== 'excellent' &&
                          genericTertiary !== 'epic' &&
                          genericTertiary !== 'artifact'
                        ) {
                          setGenericTertiary('excellent');
                        }
                      }}
                      className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      <option value="weapon">武器</option>
                      <option value="armor">防具</option>
                      <option value="accessory">饰品</option>
                    </select>
                  </label>
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>装备槽位 (slot)</span>
                    <select
                      value={genericSecondary || 'weapon'}
                      onChange={(e) => {
                        const sl = e.target.value;
                        setGenericSecondary(sl);
                        const nextKind =
                          sl === 'weapon'
                            ? 'weapon'
                            : sl === 'ring' || sl === 'amulet' || sl === 'collar'
                            ? 'accessory'
                            : 'armor';
                        setGenericRole(nextKind);
                        if (
                          nextKind === 'accessory' &&
                          genericTertiary !== 'excellent' &&
                          genericTertiary !== 'epic' &&
                          genericTertiary !== 'artifact'
                        ) {
                          setGenericTertiary('excellent');
                        }
                      }}
                      className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      {CA_SLOT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>品质 (quality)</span>
                    <select
                      value={
                        genericRole === 'accessory' &&
                        genericTertiary !== 'excellent' &&
                        genericTertiary !== 'epic' &&
                        genericTertiary !== 'artifact'
                          ? 'excellent'
                          : genericTertiary || 'common'
                      }
                      onChange={(e) => setGenericTertiary(e.target.value)}
                      className="w-full px-2 py-1.5 rounded bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      {(genericRole === 'accessory'
                        ? ACCESSORY_QUALITY_OPTIONS
                        : EQUIPMENT_QUALITY_OPTIONS
                      ).map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              {effectiveDbCollection === 'characters' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>职能定位 (role)</span>
                    <select
                      value={genericRole}
                      onChange={(e) => setGenericRole(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      {CA_ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>武器类型 (weapon_type)</span>
                    <select
                      value={genericTertiary || 'melee_weapons'}
                      onChange={(e) => setGenericTertiary(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      {CA_WEAPON_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              {effectiveDbCollection === 'classes' && (
                <div className="space-y-3">
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>职能定位 (role)</span>
                    <select
                      value={genericRole}
                      onChange={(e) => setGenericRole(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      {CA_ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="space-y-1.5">
                    <span className="text-wb-ink-3 block">可用武器类型 (weapon_types)</span>
                    <div className="flex flex-wrap gap-2">
                      {CA_WEAPON_TYPE_OPTIONS.map((opt) => {
                        const active = classWeaponTypes.includes(opt.value);
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setClassWeaponTypes((prev) =>
                                prev.includes(opt.value)
                                  ? prev.filter((x) => x !== opt.value)
                                  : [...prev, opt.value]
                              )
                            }
                            className={`px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                              active
                                ? 'bg-wb-accent-soft border-wb-accent-border text-wb-accent-text font-medium'
                                : 'bg-wb-well border-wb-border text-wb-ink-3'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {effectiveDbCollection === 'skills' && (
                <div className="grid grid-cols-3 gap-2.5">
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>技能分类 (skill_kind)</span>
                    <select
                      value={genericTertiary || 'active'}
                      onChange={(e) => setGenericTertiary(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      <option value="active">常规技能</option>
                      <option value="trait">特性</option>
                      <option value="divine_trait">神性</option>
                    </select>
                  </label>
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>归属角色 (owner_character_id)</span>
                    <select
                      value={genericSecondary}
                      onChange={(e) => setGenericSecondary(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      <option value="">（通用 / 待定）</option>
                      {project.databases.characters.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          {ch.name || '未命名角色'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>习得等级 (learn_level)</span>
                    <input
                      type="number"
                      min={1}
                      value={genericNumber}
                      onChange={(e) => setGenericNumber(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-2 py-1.5 rounded-lg bg-wb-well border border-wb-border font-mono-tabular text-wb-ink-strong"
                    />
                  </label>
                </div>
              )}

              {effectiveDbCollection === 'buffs' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>效果极性 (polarity)</span>
                    <select
                      value={genericRole}
                      onChange={(e) => setGenericRole(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      <option value="buff">正面增益</option>
                      <option value="debuff">负面减益</option>
                      <option value="curse">深渊诅咒</option>
                    </select>
                  </label>
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>持续规则 (duration)</span>
                    <input
                      type="text"
                      value={genericSecondary}
                      onChange={(e) => setGenericSecondary(e.target.value)}
                      placeholder="如：3回合 / 本层永久"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    />
                  </label>
                </div>
              )}

              {effectiveDbCollection === 'materials' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>锻造材料线 (material_line)</span>
                    <select
                      value={genericRole}
                      onChange={(e) => setGenericRole(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      {CA_MATERIAL_LINE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-wb-ink-3 space-y-1 block">
                    <span>品质 (quality)</span>
                    <select
                      value={genericTertiary || 'common'}
                      onChange={(e) => setGenericTertiary(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong"
                    >
                      {CA_QUALITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>
          )}

          {!isBrushMode && (
            <label className="text-wb-ink-3 space-y-1 block">
              <span>内部备注 (notes)</span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="填写内部备注、标签、条目设定说明或协作注释..."
                className="w-full px-3 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink-strong resize-y"
              />
            </label>
          )}
        </div>

        <div className="flex items-center justify-between gap-2.5 px-5 py-3.5 border-t border-wb-border bg-wb-bar">
          <div>
            {isEditingBrush && editingBrush && !editingBrush.builtin && onDeleteBrush && (
              <button
                type="button"
                onClick={() => setConfirmDeleteBrush(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-wb-danger-border bg-wb-danger-soft hover:bg-wb-danger-soft text-xs text-wb-danger-text cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>删除实体</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-wb-border-strong bg-wb-hover hover:bg-wb-hover-strong text-xs text-wb-ink-2 cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-xs font-semibold text-wb-accent-fg cursor-pointer"
            >
              {isNew ? '确认新建实体' : '保存实体修改'}
            </button>
          </div>
        </div>
      </form>

      <ConfirmActionModal
        open={Boolean(confirmDeleteBrush && isEditingBrush && editingBrush && onDeleteBrush)}
        title={`删除自定义实体「${editingBrush?.name ?? ''}」`}
        description="即将从调色板中删除此自定义实体，是否确认执行？"
        consequences={[
          '调色板中将移除该实体画笔。',
          '全项目所有楼层上已放置该实体的格位将全部还原为普通地牢地板（可通过 Ctrl+Z 撤销）。',
        ]}
        confirmLabel="确认删除实体"
        tone="danger"
        onCancel={() => setConfirmDeleteBrush(false)}
        onConfirm={() => {
          if (editingBrush && onDeleteBrush) {
            setConfirmDeleteBrush(false);
            onDeleteBrush(editingBrush.id);
            onClose();
          }
        }}
      />
    </div>
  );
};
