import {
  CustomBrush,
  normalizeModelId,
} from '../schema/magicTowerSchema';
import { ensureBrushForDatabaseRecord } from './mapEntityResolver';
import {
  AltarRecord,
  CthulhuAbyssProject,
  ItemRecord,
  MonsterRecord,
  ResourceNodeRecord,
  WorkbenchValidationIssue,
} from './types';
import { isPlainObject } from './unknownFields';

export interface MapPaletteEntitiesBundle {
  monsters: MonsterRecord[];
  chests_and_nodes: ResourceNodeRecord[];
  altars: AltarRecord[];
  items: ItemRecord[];
}

export interface MapPaletteDataDocument {
  format: 'cthulhu_abyss_map_palette';
  schema_version: string;
  exported_at: string;
  brushes: CustomBrush[];
  entities: MapPaletteEntitiesBundle;
}

export interface ImportMapPaletteResult {
  ok: boolean;
  project?: CthulhuAbyssProject;
  brushCount: number;
  entityCount: number;
  issues: WorkbenchValidationIssue[];
}

function makePaletteIssue(
  id: string,
  path: string,
  title: string,
  detail: string
): WorkbenchValidationIssue {
  return {
    id,
    severity: 'error',
    category: 'data_types',
    path,
    title,
    detail,
  };
}

export function exportMapPaletteDataToJson(project: CthulhuAbyssProject): {
  doc: MapPaletteDataDocument;
  jsonText: string;
} {
  const dbIdSet = new Set<string>([
    ...project.databases.monsters.map((m) => m.id),
    ...project.databases.chests_and_nodes.map((n) => n.id),
    ...project.databases.altars.map((a) => a.id),
    ...project.databases.items.map((it) => it.id),
  ]);

  const brushesCopy = project.map.brushes
    .filter((b) => !(b.builtin && b.object_type === 'monster' && (!b.ref_id || !dbIdSet.has(b.ref_id))))
    .map((b) => JSON.parse(JSON.stringify(b)) as CustomBrush);

  const doc: MapPaletteDataDocument = {
    format: 'cthulhu_abyss_map_palette',
    schema_version: '1.0.0',
    exported_at: new Date().toISOString(),
    brushes: brushesCopy,
    entities: {
      monsters: JSON.parse(JSON.stringify(project.databases.monsters)) as MonsterRecord[],
      chests_and_nodes: JSON.parse(
        JSON.stringify(project.databases.chests_and_nodes)
      ) as ResourceNodeRecord[],
      altars: JSON.parse(JSON.stringify(project.databases.altars)) as AltarRecord[],
      items: JSON.parse(JSON.stringify(project.databases.items)) as ItemRecord[],
    },
  };

  return {
    doc,
    jsonText: JSON.stringify(doc, null, 2),
  };
}

function mergeRecordsById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const incomingMap = new Map<string, T>();
  for (const rec of incoming) {
    incomingMap.set(rec.id, rec);
  }
  const merged = existing.map((rec) => incomingMap.get(rec.id) ?? rec);
  const existingIds = new Set(existing.map((r) => r.id));
  for (const rec of incoming) {
    if (!existingIds.has(rec.id)) {
      merged.push(rec);
    }
  }
  return merged;
}

const VALID_OBJECT_TYPES = new Set(['wall', 'floor', 'door', 'stairs', 'monster', 'item']);

export function importMapPaletteDataFromJson(
  rawText: string,
  targetProject: CthulhuAbyssProject
): ImportMapPaletteResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      ok: false,
      brushCount: 0,
      entityCount: 0,
      issues: [
        makePaletteIssue(
          'map_palette_json_parse',
          '$',
          'JSON 语法解析失败',
          err instanceof Error ? err.message : '无法解析地图数据 JSON 文件'
        ),
      ],
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      brushCount: 0,
      entityCount: 0,
      issues: [
        makePaletteIssue('map_palette_not_obj', '$', '根节点不是对象', '地图数据 JSON 根节点必须为对象。'),
      ],
    };
  }

  if (
    parsed.format !== undefined &&
    parsed.format !== 'cthulhu_abyss_map_palette'
  ) {
    return {
      ok: false,
      brushCount: 0,
      entityCount: 0,
      issues: [
        makePaletteIssue(
          'map_palette_invalid_format',
          '$.format',
          '文件格式标识不匹配',
          '请导入由「导出地图数据」生成的地图地形与实体数据 JSON 文件。'
        ),
      ],
    };
  }

  const rawBrushes = Array.isArray(parsed.brushes) ? parsed.brushes : null;
  const rawEntities = isPlainObject(parsed.entities) ? parsed.entities : null;

  if (!rawBrushes && !rawEntities) {
    return {
      ok: false,
      brushCount: 0,
      entityCount: 0,
      issues: [
        makePaletteIssue(
          'map_palette_empty',
          '$',
          '缺少地图画笔或实体数据',
          '文件中未包含有效的 brushes 或 entities 数据。'
        ),
      ],
    };
  }

  const validBrushes: CustomBrush[] = [];
  if (rawBrushes) {
    for (let i = 0; i < rawBrushes.length; i++) {
      const b = rawBrushes[i];
      if (
        !isPlainObject(b) ||
        typeof b.id !== 'string' ||
        !b.id.trim() ||
        typeof b.name !== 'string' ||
        typeof b.object_type !== 'string' ||
        !VALID_OBJECT_TYPES.has(b.object_type)
      ) {
        return {
          ok: false,
          brushCount: 0,
          entityCount: 0,
          issues: [
            makePaletteIssue(
              `map_palette_bad_brush_${i}`,
              `$.brushes[${i}]`,
              '画笔条目格式无效',
              '每个画笔条目必须包含合法的 id、name 与 object_type。'
            ),
          ],
        };
      }
      validBrushes.push({
        ...(b as unknown as CustomBrush),
        id: b.id.trim(),
        model_id: normalizeModelId(String(b.model_id || 'floor_slate')),
        tint_color: typeof b.tint_color === 'string' && b.tint_color ? b.tint_color : '#94a3b8',
      });
    }
  }

  const parseRecordList = <T extends { id: string }>(
    val: unknown
  ): T[] => {
    if (!Array.isArray(val)) return [];
    return val.filter(
      (item): item is T => isPlainObject(item) && typeof item.id === 'string' && item.id.trim().length > 0
    );
  };

  const importedMonsters = parseRecordList<MonsterRecord>(rawEntities?.monsters);
  const importedNodes = parseRecordList<ResourceNodeRecord>(rawEntities?.chests_and_nodes);
  const importedAltars = parseRecordList<AltarRecord>(rawEntities?.altars);
  const importedItems = parseRecordList<ItemRecord>(rawEntities?.items);

  // Merge imported brushes while preserving imported order and keeping any existing floor-used brushes
  const importedBrushMap = new Map<string, CustomBrush>();
  for (const b of validBrushes) {
    importedBrushMap.set(b.id, b);
  }
  const mergedBrushes: CustomBrush[] = [...validBrushes];
  for (const existing of targetProject.map.brushes) {
    if (!importedBrushMap.has(existing.id)) {
      mergedBrushes.push(existing);
    }
  }

  let nextProject: CthulhuAbyssProject = {
    ...targetProject,
    meta: {
      ...targetProject.meta,
      updated_at: new Date().toISOString(),
    },
    map: {
      ...targetProject.map,
      brushes: mergedBrushes,
      updated_at: new Date().toISOString(),
    },
    databases: {
      ...targetProject.databases,
      monsters: mergeRecordsById(targetProject.databases.monsters, importedMonsters),
      chests_and_nodes: mergeRecordsById(targetProject.databases.chests_and_nodes, importedNodes),
      altars: mergeRecordsById(targetProject.databases.altars, importedAltars),
      items: mergeRecordsById(targetProject.databases.items, importedItems),
    },
  };

  for (const m of importedMonsters) {
    nextProject = ensureBrushForDatabaseRecord(nextProject, 'monsters', m).project;
  }
  for (const n of importedNodes) {
    nextProject = ensureBrushForDatabaseRecord(nextProject, 'chests_and_nodes', n).project;
  }
  for (const a of importedAltars) {
    nextProject = ensureBrushForDatabaseRecord(nextProject, 'altars', a).project;
  }
  for (const it of importedItems) {
    nextProject = ensureBrushForDatabaseRecord(nextProject, 'items', it).project;
  }

  const entityCount =
    importedMonsters.length +
    importedNodes.length +
    importedAltars.length +
    importedItems.length;

  return {
    ok: true,
    project: nextProject,
    brushCount: validBrushes.length,
    entityCount,
    issues: [],
  };
}
