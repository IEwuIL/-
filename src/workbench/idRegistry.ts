import {
  CthulhuAbyssProject,
  WorkbenchDatabaseCollectionKey,
  WorkbenchEntityKind,
  WorkbenchRecordBase,
} from './types';

export interface CollectionDescriptor {
  key: WorkbenchDatabaseCollectionKey;
  kind: WorkbenchEntityKind;
  label: string;
  defaultPrefix: string;
  acceptedPrefixes: string[];
}

export const DATABASE_COLLECTIONS: CollectionDescriptor[] = [
  { key: 'characters', kind: 'character', label: '角色', defaultPrefix: 'CHAR', acceptedPrefixes: ['CHAR'] },
  { key: 'classes', kind: 'class', label: '职业', defaultPrefix: 'CLASS', acceptedPrefixes: ['CLASS'] },
  { key: 'monsters', kind: 'monster', label: '怪物', defaultPrefix: 'MON', acceptedPrefixes: ['MON'] },
  {
    key: 'equipments',
    kind: 'equipment',
    label: '装备 / 武器',
    defaultPrefix: 'WPN',
    acceptedPrefixes: ['WPN', 'ARM', 'EQP'],
  },
  { key: 'skills', kind: 'skill', label: '技能', defaultPrefix: 'SKL', acceptedPrefixes: ['SKL'] },
  { key: 'buffs', kind: 'buff', label: 'Buff / Debuff', defaultPrefix: 'BUFF', acceptedPrefixes: ['BUFF', 'DEBUFF'] },
  { key: 'items', kind: 'item', label: '道具', defaultPrefix: 'ITEM', acceptedPrefixes: ['ITEM'] },
  { key: 'materials', kind: 'material', label: '锻造材料', defaultPrefix: 'MAT', acceptedPrefixes: ['MAT'] },
  {
    key: 'chests_and_nodes',
    kind: 'resource_node',
    label: '宝箱与资源点',
    defaultPrefix: 'CHEST',
    acceptedPrefixes: ['CHEST', 'RES'],
  },
  { key: 'altars', kind: 'altar', label: '祭坛', defaultPrefix: 'ALTAR', acceptedPrefixes: ['ALTAR'] },
  {
    key: 'quests',
    kind: 'quest',
    label: '任务与剧情',
    defaultPrefix: 'QUEST',
    acceptedPrefixes: ['QUEST', 'STORY'],
  },
  {
    key: 'encounters',
    kind: 'encounter',
    label: '战斗遭遇',
    defaultPrefix: 'ENC',
    acceptedPrefixes: ['ENC'],
  },
  {
    key: 'shops',
    kind: 'shop',
    label: '商店',
    defaultPrefix: 'SHOP',
    acceptedPrefixes: ['SHOP'],
  },
];

export const CA_CONTRACT_ID_REGEX = /^[a-z0-9_]+$/;
export const UPPERCASE_STABLE_ID_REGEX = /^[A-Z][A-Z0-9_]*-[A-Za-z0-9][A-Za-z0-9_-]*$/;
export const STABLE_ID_REGEX = /^([A-Z][A-Z0-9_]*-[A-Za-z0-9][A-Za-z0-9_-]*|[a-z0-9_]+)$/;

export function isValidStableId(id: unknown): id is string {
  return typeof id === 'string' && STABLE_ID_REGEX.test(id.trim());
}

export function isValidCaContractId(id: unknown): id is string {
  return typeof id === 'string' && CA_CONTRACT_ID_REGEX.test(id.trim());
}

export interface IdLocation {
  id: string;
  scope: 'database' | 'floor' | 'brush';
  collection?: WorkbenchDatabaseCollectionKey;
  path: string;
  record: unknown;
}

export interface ProjectIdIndex {
  byId: Map<string, IdLocation[]>;
  databaseRecordsById: Map<string, { collection: WorkbenchDatabaseCollectionKey; record: WorkbenchRecordBase }>;
  floorIds: Set<string>;
  brushIds: Set<string>;
}

export function buildProjectIdIndex(project: CthulhuAbyssProject): ProjectIdIndex {
  const byId = new Map<string, IdLocation[]>();
  const databaseRecordsById = new Map<
    string,
    { collection: WorkbenchDatabaseCollectionKey; record: WorkbenchRecordBase }
  >();
  const floorIds = new Set<string>();
  const brushIds = new Set<string>();

  const pushLoc = (id: string, loc: IdLocation) => {
    const arr = byId.get(id) ?? [];
    arr.push(loc);
    byId.set(id, arr);
  };

  for (const desc of DATABASE_COLLECTIONS) {
    const list = project.databases?.[desc.key];
    if (!Array.isArray(list)) continue;
    list.forEach((rec, idx) => {
      if (!rec || typeof rec !== 'object') return;
      const id = (rec as WorkbenchRecordBase).id;
      if (typeof id === 'string' && id.trim().length > 0) {
        const trimmed = id.trim();
        pushLoc(trimmed, {
          id: trimmed,
          scope: 'database',
          collection: desc.key,
          path: `databases.${desc.key}[${idx}].id`,
          record: rec,
        });
        if (!databaseRecordsById.has(trimmed)) {
          databaseRecordsById.set(trimmed, {
            collection: desc.key,
            record: rec as WorkbenchRecordBase,
          });
        }
      }
    });
  }

  if (Array.isArray(project.map?.floors)) {
    project.map.floors.forEach((fl, idx) => {
      if (!fl || typeof fl !== 'object') return;
      if (typeof fl.floor_id === 'string' && fl.floor_id.trim().length > 0) {
        const fid = fl.floor_id.trim();
        floorIds.add(fid);
        pushLoc(fid, {
          id: fid,
          scope: 'floor',
          path: `map.floors[${idx}].floor_id`,
          record: fl,
        });
      }
    });
  }

  if (Array.isArray(project.map?.brushes)) {
    project.map.brushes.forEach((br, idx) => {
      if (!br || typeof br !== 'object') return;
      if (typeof br.id === 'string' && br.id.trim().length > 0) {
        const bid = br.id.trim();
        brushIds.add(bid);
        pushLoc(bid, {
          id: bid,
          scope: 'brush',
          path: `map.brushes[${idx}].id`,
          record: br,
        });
      }
    });
  }

  return { byId, databaseRecordsById, floorIds, brushIds };
}

/**
 * 基于当前项目中已占用的 ID，生成下一个稳定、不依赖显示名称的唯一 ID：
 * - 若项目已关联 CA 数据契约（ca_contract），生成符合 `^[a-z0-9_]+$` 规范的小写 ID（如 mob_001）
 * - 否则按标准 `PREFIX-001` 规则生成
 */
export function allocateNextEntityId(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey,
  prefixOverride?: string,
  minDigits = 3
): string {
  const desc = DATABASE_COLLECTIONS.find((c) => c.key === collection);
  const { byId } = buildProjectIdIndex(project);
  const preferCa = Boolean(project.ca_contract);

  if (preferCa && !prefixOverride) {
    const caPrefixMap: Record<WorkbenchDatabaseCollectionKey, string> = {
      characters: 'char',
      classes: 'class',
      monsters: 'mob',
      equipments: 'equip',
      skills: 'skill',
      buffs: 'buff',
      items: 'item',
      materials: 'mat',
      chests_and_nodes: 'chest',
      altars: 'altar',
      quests: 'quest',
      encounters: 'enc',
      shops: 'shop',
    };
    const caPrefix = caPrefixMap[collection] ?? 'ent';
    const seqPattern = new RegExp(`^${caPrefix}_(\\d+)$`);
    let maxNum = 0;
    for (const existingId of byId.keys()) {
      const m = seqPattern.exec(existingId);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n > maxNum) maxNum = n;
      }
    }
    let candidateNum = maxNum + 1;
    while (true) {
      const candidate = `${caPrefix}_${String(candidateNum).padStart(minDigits, '0')}`;
      if (!byId.has(candidate)) return candidate;
      candidateNum++;
    }
  }

  const prefix = (prefixOverride || desc?.defaultPrefix || 'ENT').toUpperCase();
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const seqPattern = new RegExp(`^${escaped}-(\\d+)$`);
  let maxNum = 0;

  for (const existingId of byId.keys()) {
    const match = seqPattern.exec(existingId);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }

  let candidateNum = maxNum + 1;
  while (true) {
    const candidate = `${prefix}-${String(candidateNum).padStart(minDigits, '0')}`;
    if (!byId.has(candidate)) {
      return candidate;
    }
    candidateNum++;
  }
}

export function resolveEntityById(
  project: CthulhuAbyssProject,
  id: string
): { collection: WorkbenchDatabaseCollectionKey; record: WorkbenchRecordBase } | null {
  const { databaseRecordsById } = buildProjectIdIndex(project);
  return databaseRecordsById.get(id) ?? null;
}

/**
 * 修改实体显示名称（name）时保持 id 与所有跨表/地图引用完全不变。
 */
export function renameDatabaseEntity(
  project: CthulhuAbyssProject,
  collection: WorkbenchDatabaseCollectionKey,
  entityId: string,
  nextName: string
): CthulhuAbyssProject {
  const list = project.databases[collection];
  if (!Array.isArray(list)) return project;

  let changed = false;
  const nextList = list.map((rec) => {
    if (rec && rec.id === entityId && rec.name !== nextName) {
      changed = true;
      return { ...rec, name: nextName };
    }
    return rec;
  });

  if (!changed) return project;
  return {
    ...project,
    meta: {
      ...project.meta,
      updated_at: new Date().toISOString(),
    },
    databases: {
      ...project.databases,
      [collection]: nextList,
    },
  };
}
