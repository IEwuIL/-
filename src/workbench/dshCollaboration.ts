import { computeDeterministicHash, CustomBrush, TowerFloor } from '../schema/magicTowerSchema';
import { ENTITY_KNOWN_KEYS, isPlainObject } from './unknownFields';
import { DATABASE_COLLECTIONS } from './idRegistry';
import { syncLinkedBrushesForRecord } from './databaseOperations';
import { importWorkbenchProject, exportWorkbenchProject } from './projectSerializer';
import { checkSchemaVersion } from './schemaVersion';
import {
  findIncomingReferences,
  findOutgoingReferences,
  IncomingReferenceEntry,
  OutgoingReferenceEntry,
  validateWorkbenchProject,
} from './projectValidator';
import {
  CthulhuAbyssProject,
  WorkbenchDatabaseCollectionKey,
  WorkbenchRecordBase,
  WorkbenchValidationIssue,
  WorkbenchValidationReport,
} from './types';

function deepClone<T>(val: T): T {
  if (val === null || val === undefined || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map((x) => deepClone(x)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    out[k] = deepClone(v);
  }
  return out as T;
}

function canonicalStringify(val: unknown): string {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map((v) => canonicalStringify(v)).join(',')}]`;
  const obj = val as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`).join(',')}}`;
}

export function deepEqualJson(a: unknown, b: unknown): boolean {
  return canonicalStringify(a) === canonicalStringify(b);
}

export type DshChangeScope = 'database' | 'floor' | 'brush' | 'meta';
export type DshOperationKind = 'add' | 'modify' | 'remove';
export type DshDecision = 'pending' | 'accepted' | 'rejected';

export interface DshCandidateOperationInput {
  operation_id?: string;
  scope: DshChangeScope;
  collection?: WorkbenchDatabaseCollectionKey;
  target_id: string;
  op: DshOperationKind;
  original_value?: Record<string, unknown> | null;
  candidate_value?: Record<string, unknown> | null;
  reason?: string;
  source?: string;
  submitted_at?: string;
}

export interface DshCandidateProposalPackage {
  package_type: 'cthulhu_abyss_dsh_proposal';
  proposal_version: '1.0.0';
  schema_version: string;
  project_id: string;
  base_fingerprint?: string;
  source: string;
  submitted_at: string;
  summary?: string;
  operations: DshCandidateOperationInput[];
  [extra: string]: unknown;
}

export interface DshCandidateItem {
  item_id: string;
  scope: DshChangeScope;
  collection?: WorkbenchDatabaseCollectionKey;
  target_id: string;
  target_label: string;
  op: DshOperationKind;
  original_value: Record<string, unknown> | null;
  candidate_value: Record<string, unknown> | null;
  /** 若用户在部分字段审查时仅勾选部分键名，此处记录所选字段键；undefined 表示按完整候选值生效 */
  accepted_fields?: string[];
  reason: string;
  source: string;
  submitted_at: string;
  decision: DshDecision;
  review_note?: string;
}

export interface DshCandidateBatch {
  batch_id: string;
  project_id: string;
  schema_version: string;
  schema_status_message: string;
  input_kind: 'proposal_package' | 'abyss_project_snapshot';
  base_fingerprint?: string;
  imported_at: string;
  source: string;
  submitted_at: string;
  summary: string;
  items: DshCandidateItem[];
  unsupported_or_extra_notices: string[];
  preserved_root_extras?: Record<string, unknown>;
}

export interface ApprovalDecisionRecord {
  item_id: string;
  scope: DshChangeScope;
  collection?: WorkbenchDatabaseCollectionKey;
  target_id: string;
  target_label: string;
  op: DshOperationKind;
  decision: 'accepted' | 'rejected';
  accepted_fields?: string[];
  reason: string;
  stale_override: boolean;
}

export interface ApprovalAuditRecord {
  audit_id: string;
  approved_at: string;
  source: string;
  project_id: string;
  official_version_before: string;
  official_version_after: string;
  base_fingerprint_before: string;
  resulting_fingerprint: string;
  summary: string;
  decisions: ApprovalDecisionRecord[];
}

export interface DshFieldDiffEntry {
  key: string;
  kind: 'added' | 'removed' | 'changed';
  originalValue: unknown;
  officialValue: unknown;
  candidateValue: unknown;
  isUnknownField: boolean;
  officialDrifted: boolean;
}

export interface EvaluatedDshCandidateItem {
  item: DshCandidateItem;
  currentOfficialValue: Record<string, unknown> | null;
  staleConflict: boolean;
  staleReason?: string;
  fieldDiffs: DshFieldDiffEntry[];
  incomingRefs: IncomingReferenceEntry[];
  outgoingRefs: OutgoingReferenceEntry[];
  itemValidation: WorkbenchValidationReport;
}

export interface ParseDshSubmissionResult {
  ok: boolean;
  batch?: DshCandidateBatch;
  warnings: string[];
  errors: string[];
}

const KNOWN_SCOPES = new Set<DshChangeScope>(['database', 'floor', 'brush', 'meta']);
const KNOWN_OPS = new Set<DshOperationKind>(['add', 'modify', 'remove']);
const KNOWN_DB_COL_SET = new Set<WorkbenchDatabaseCollectionKey>(
  DATABASE_COLLECTIONS.map((c) => c.key)
);

function getCollectionLabel(col?: WorkbenchDatabaseCollectionKey): string {
  if (!col) return '';
  return DATABASE_COLLECTIONS.find((c) => c.key === col)?.label ?? col;
}

export function lookupOfficialObject(
  project: CthulhuAbyssProject,
  scope: DshChangeScope,
  collection: WorkbenchDatabaseCollectionKey | undefined,
  targetId: string
): Record<string, unknown> | null {
  if (scope === 'meta') {
    return deepClone(project.meta) as Record<string, unknown>;
  }
  if (scope === 'brush') {
    const found = project.map.brushes.find((b) => b.id === targetId);
    return found ? (deepClone(found) as Record<string, unknown>) : null;
  }
  if (scope === 'floor') {
    const found = project.map.floors.find((f) => f.floor_id === targetId);
    return found ? (deepClone(found) as Record<string, unknown>) : null;
  }
  if (scope === 'database' && collection) {
    const arr = project.databases?.[collection];
    if (!Array.isArray(arr)) return null;
    const found = arr.find((r) => isPlainObject(r) && r.id === targetId);
    return found ? (deepClone(found) as Record<string, unknown>) : null;
  }
  return null;
}

function resolveTargetLabel(
  scope: DshChangeScope,
  collection: WorkbenchDatabaseCollectionKey | undefined,
  targetId: string,
  valA: Record<string, unknown> | null,
  valB: Record<string, unknown> | null
): string {
  const obj = valB ?? valA;
  if (scope === 'meta') return '项目元数据 (meta)';
  if (scope === 'floor') {
    const fn = typeof obj?.floor_name === 'string' ? obj.floor_name : '';
    return fn ? `楼层 ${fn} (${targetId})` : `楼层 (${targetId})`;
  }
  if (scope === 'brush') {
    const bn = typeof obj?.name === 'string' ? obj.name : '';
    return bn ? `画笔 ${bn} (${targetId})` : `画笔 (${targetId})`;
  }
  const colLabel = getCollectionLabel(collection);
  const name = typeof obj?.name === 'string' && obj.name.trim() ? obj.name.trim() : targetId;
  return `${colLabel} · ${name}`;
}

export function parseDshSubmission(
  rawJson: string,
  officialProject: CthulhuAbyssProject,
  officialFingerprint: string
): ParseDshSubmissionResult {
  const warnings: string[] = [];
  const errors: string[] = [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      warnings,
      errors: [`JSON 语法解析失败：${err instanceof Error ? err.message : '非法 JSON'}`],
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      warnings,
      errors: ['提交数据根节点必须是 JSON 对象'],
    };
  }

  const nowIso = new Date().toISOString();
  const batchId = `dsh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  // Mode 1: Structured Candidate Proposal Package
  if (parsed.package_type === 'cthulhu_abyss_dsh_proposal') {
    const versionCheck = checkSchemaVersion(parsed.schema_version);
    if (versionCheck.status === 'invalid' || versionCheck.status === 'unsupported') {
      errors.push(versionCheck.message);
    } else if (versionCheck.status === 'newer_minor' || versionCheck.status === 'migratable') {
      warnings.push(versionCheck.message);
    }

    const incomingProjectId = typeof parsed.project_id === 'string' ? parsed.project_id.trim() : '';
    if (!incomingProjectId) {
      errors.push('候选提案缺少 project_id，无法确认所属项目。');
    } else if (incomingProjectId !== officialProject.meta.project_id) {
      errors.push(
        `候选提案所属项目 (${incomingProjectId}) 与当前打开项目 (${officialProject.meta.project_id}) 不一致，已拦截以免误合并。`
      );
    }

    if (!Array.isArray(parsed.operations)) {
      errors.push('候选提案缺少 operations 数组。');
    }

    if (errors.length > 0) {
      return { ok: false, warnings, errors };
    }

    const source =
      typeof parsed.source === 'string' && parsed.source.trim() ? parsed.source.trim() : 'DSH';
    const submittedAt =
      typeof parsed.submitted_at === 'string' && parsed.submitted_at.trim()
        ? parsed.submitted_at.trim()
        : nowIso;
    const baseFingerprint =
      typeof parsed.base_fingerprint === 'string' && parsed.base_fingerprint.trim()
        ? parsed.base_fingerprint.trim()
        : undefined;
    if (baseFingerprint && baseFingerprint !== officialFingerprint) {
      warnings.push(
        `DSH 基线哈希 (${baseFingerprint}) 与当前正式版本 (${officialFingerprint}) 不同，请重点检查过期冲突项。`
      );
    }

    const unsupportedNotices: string[] = [];
    const proposalKnownRoot = new Set([
      'package_type',
      'proposal_version',
      'schema_version',
      'project_id',
      'base_fingerprint',
      'source',
      'submitted_at',
      'summary',
      'operations',
    ]);
    const preservedRootExtras: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!proposalKnownRoot.has(k)) {
        preservedRootExtras[k] = deepClone(v);
        unsupportedNotices.push(`提案根节点含扩展字段 "${k}"，已保留元数据`);
      }
    }

    const rawOps = parsed.operations as unknown[];
    const items: DshCandidateItem[] = [];

    rawOps.forEach((rawOp, idx) => {
      if (!isPlainObject(rawOp)) {
        errors.push(`第 ${idx + 1} 条操作不是合法对象`);
        return;
      }
      const scope = rawOp.scope as DshChangeScope;
      const op = rawOp.op as DshOperationKind;
      const targetId = typeof rawOp.target_id === 'string' ? rawOp.target_id.trim() : '';
      const collection =
        typeof rawOp.collection === 'string'
          ? (rawOp.collection as WorkbenchDatabaseCollectionKey)
          : undefined;

      if (!KNOWN_SCOPES.has(scope)) {
        errors.push(`第 ${idx + 1} 条操作 scope 无效: "${String(rawOp.scope)}"`);
        return;
      }
      if (!KNOWN_OPS.has(op)) {
        errors.push(`第 ${idx + 1} 条操作 op 无效: "${String(rawOp.op)}"`);
        return;
      }
      if (!targetId) {
        errors.push(`第 ${idx + 1} 条操作缺少 target_id`);
        return;
      }
      if (scope === 'database' && (!collection || !KNOWN_DB_COL_SET.has(collection))) {
        errors.push(
          `第 ${idx + 1} 条操作 (${targetId}) 的数据库集合 "${String(collection)}" 未识别，未做静默丢弃。`
        );
        return;
      }

      const currentOfficial = lookupOfficialObject(officialProject, scope, collection, targetId);
      const originalVal = isPlainObject(rawOp.original_value)
        ? (deepClone(rawOp.original_value) as Record<string, unknown>)
        : rawOp.original_value === null
        ? null
        : currentOfficial;

      const candidateVal = isPlainObject(rawOp.candidate_value)
        ? (deepClone(rawOp.candidate_value) as Record<string, unknown>)
        : op === 'remove'
        ? null
        : null;

      if ((op === 'add' || op === 'modify') && !candidateVal) {
        errors.push(`第 ${idx + 1} 条 (${targetId}) 为 ${op} 操作但缺少 candidate_value 对象`);
        return;
      }

      items.push({
        item_id:
          typeof rawOp.operation_id === 'string' && rawOp.operation_id.trim()
            ? rawOp.operation_id.trim()
            : `${batchId}_op_${idx + 1}`,
        scope,
        collection,
        target_id: targetId,
        target_label: resolveTargetLabel(scope, collection, targetId, originalVal, candidateVal),
        op,
        original_value: originalVal,
        candidate_value: candidateVal,
        reason:
          typeof rawOp.reason === 'string' && rawOp.reason.trim()
            ? rawOp.reason.trim()
            : 'DSH 未附带修改说明',
        source:
          typeof rawOp.source === 'string' && rawOp.source.trim() ? rawOp.source.trim() : source,
        submitted_at:
          typeof rawOp.submitted_at === 'string' && rawOp.submitted_at.trim()
            ? rawOp.submitted_at.trim()
            : submittedAt,
        decision: 'pending',
      });
    });

    if (errors.length > 0) {
      return { ok: false, warnings, errors };
    }

    if (items.length === 0) {
      warnings.push('候选提案包含 0 条变更操作。');
    }

    return {
      ok: true,
      warnings,
      errors,
      batch: {
        batch_id: batchId,
        project_id: incomingProjectId,
        schema_version: String(parsed.schema_version),
        schema_status_message: versionCheck.message,
        input_kind: 'proposal_package',
        base_fingerprint: baseFingerprint,
        imported_at: nowIso,
        source,
        submitted_at: submittedAt,
        summary:
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : `来自 ${source} 的结构化候选提案（${items.length} 项）`,
        items,
        unsupported_or_extra_notices: unsupportedNotices,
        ...(Object.keys(preservedRootExtras).length > 0 ? { preserved_root_extras: preservedRootExtras } : {}),
      },
    };
  }

  // Mode 2: Full .abyss.json Snapshot submitted by DSH as a Candidate
  const imported = importWorkbenchProject(rawJson);
  if (!imported.project) {
    return {
      ok: false,
      warnings,
      errors: imported.issues.map((i) => `[${i.path}] ${i.title}: ${i.detail}`),
    };
  }

  const candidateProj = imported.project;
  if (candidateProj.meta.project_id !== officialProject.meta.project_id) {
    return {
      ok: false,
      warnings,
      errors: [
        `候选文件项目 ID (${candidateProj.meta.project_id}) 与当前项目 (${officialProject.meta.project_id}) 不一致。`,
      ],
    };
  }

  const versionCheck = checkSchemaVersion(candidateProj.schema_version);
  const dshSource =
    typeof (parsed as Record<string, unknown>).dsh_source === 'string'
      ? String((parsed as Record<string, unknown>).dsh_source)
      : 'DSH (.abyss.json 候选快照)';
  const dshSubmittedAt =
    typeof (parsed as Record<string, unknown>).dsh_submitted_at === 'string'
      ? String((parsed as Record<string, unknown>).dsh_submitted_at)
      : candidateProj.meta.updated_at || nowIso;

  const unsupportedNotices: string[] = imported.unknownFields.map(
    (uf) => `[${uf.kind === 'unknown_collection' ? '未知集合' : '未知字段'}] ${uf.path}（将在往返与合并时原样保留）`
  );

  // Extract root-level unknown extras from candidate snapshot
  const knownRoot = new Set(['schema_version', 'meta', 'map', 'databases']);
  const preservedRootExtras: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(candidateProj)) {
    if (!knownRoot.has(k)) {
      preservedRootExtras[k] = deepClone(v);
    }
  }

  const items: DshCandidateItem[] = [];
  let seq = 1;

  // Diff meta (excluding updated_at noise if nothing else changed)
  const offMetaCompare = { ...officialProject.meta, updated_at: '__cmp__' };
  const candMetaCompare = { ...candidateProj.meta, updated_at: '__cmp__' };
  if (!deepEqualJson(offMetaCompare, candMetaCompare)) {
    items.push({
      item_id: `${batchId}_meta_${seq++}`,
      scope: 'meta',
      target_id: 'meta',
      target_label: '项目元数据 (meta)',
      op: 'modify',
      original_value: deepClone(officialProject.meta) as Record<string, unknown>,
      candidate_value: deepClone(candidateProj.meta) as Record<string, unknown>,
      reason: 'DSH 候选快照修改了项目元数据',
      source: dshSource,
      submitted_at: dshSubmittedAt,
      decision: 'pending',
    });
  }

  // Diff database collections
  for (const desc of DATABASE_COLLECTIONS) {
    const offArr = Array.isArray(officialProject.databases[desc.key])
      ? (officialProject.databases[desc.key] as WorkbenchRecordBase[])
      : [];
    const candArr = Array.isArray(candidateProj.databases[desc.key])
      ? (candidateProj.databases[desc.key] as WorkbenchRecordBase[])
      : [];
    const offMap = new Map(offArr.map((r) => [r.id, r]));
    const candMap = new Map(candArr.map((r) => [r.id, r]));

    for (const candRec of candArr) {
      const offRec = offMap.get(candRec.id);
      if (!offRec) {
        items.push({
          item_id: `${batchId}_db_${seq++}`,
          scope: 'database',
          collection: desc.key,
          target_id: candRec.id,
          target_label: resolveTargetLabel('database', desc.key, candRec.id, null, candRec),
          op: 'add',
          original_value: null,
          candidate_value: deepClone(candRec) as Record<string, unknown>,
          reason: `DSH 候选快照新增 ${desc.label}`,
          source: dshSource,
          submitted_at: dshSubmittedAt,
          decision: 'pending',
        });
      } else if (!deepEqualJson(offRec, candRec)) {
        items.push({
          item_id: `${batchId}_db_${seq++}`,
          scope: 'database',
          collection: desc.key,
          target_id: candRec.id,
          target_label: resolveTargetLabel('database', desc.key, candRec.id, offRec, candRec),
          op: 'modify',
          original_value: deepClone(offRec) as Record<string, unknown>,
          candidate_value: deepClone(candRec) as Record<string, unknown>,
          reason: `DSH 候选快照修改 ${desc.label}`,
          source: dshSource,
          submitted_at: dshSubmittedAt,
          decision: 'pending',
        });
      }
    }

    for (const offRec of offArr) {
      if (!candMap.has(offRec.id)) {
        items.push({
          item_id: `${batchId}_db_${seq++}`,
          scope: 'database',
          collection: desc.key,
          target_id: offRec.id,
          target_label: resolveTargetLabel('database', desc.key, offRec.id, offRec, null),
          op: 'remove',
          original_value: deepClone(offRec) as Record<string, unknown>,
          candidate_value: null,
          reason: `DSH 候选快照请求删除 ${desc.label}`,
          source: dshSource,
          submitted_at: dshSubmittedAt,
          decision: 'pending',
        });
      }
    }
  }

  // Diff map brushes
  const offBrushMap = new Map(officialProject.map.brushes.map((b) => [b.id, b]));
  const candBrushMap = new Map(candidateProj.map.brushes.map((b) => [b.id, b]));
  for (const cb of candidateProj.map.brushes) {
    const ob = offBrushMap.get(cb.id);
    if (!ob) {
      items.push({
        item_id: `${batchId}_br_${seq++}`,
        scope: 'brush',
        target_id: cb.id,
        target_label: resolveTargetLabel('brush', undefined, cb.id, null, cb),
        op: 'add',
        original_value: null,
        candidate_value: deepClone(cb) as Record<string, unknown>,
        reason: 'DSH 候选快照新增地图画笔',
        source: dshSource,
        submitted_at: dshSubmittedAt,
        decision: 'pending',
      });
    } else if (!deepEqualJson(ob, cb)) {
      items.push({
        item_id: `${batchId}_br_${seq++}`,
        scope: 'brush',
        target_id: cb.id,
        target_label: resolveTargetLabel('brush', undefined, cb.id, ob, cb),
        op: 'modify',
        original_value: deepClone(ob) as Record<string, unknown>,
        candidate_value: deepClone(cb) as Record<string, unknown>,
        reason: 'DSH 候选快照修改地图画笔',
        source: dshSource,
        submitted_at: dshSubmittedAt,
        decision: 'pending',
      });
    }
  }
  for (const ob of officialProject.map.brushes) {
    if (!candBrushMap.has(ob.id)) {
      items.push({
        item_id: `${batchId}_br_${seq++}`,
        scope: 'brush',
        target_id: ob.id,
        target_label: resolveTargetLabel('brush', undefined, ob.id, ob, null),
        op: 'remove',
        original_value: deepClone(ob) as Record<string, unknown>,
        candidate_value: null,
        reason: 'DSH 候选快照删除地图画笔',
        source: dshSource,
        submitted_at: dshSubmittedAt,
        decision: 'pending',
      });
    }
  }

  // Diff map floors
  const offFloorMap = new Map(officialProject.map.floors.map((f) => [f.floor_id, f]));
  const candFloorMap = new Map(candidateProj.map.floors.map((f) => [f.floor_id, f]));
  for (const cf of candidateProj.map.floors) {
    const ofl = offFloorMap.get(cf.floor_id);
    if (!ofl) {
      items.push({
        item_id: `${batchId}_fl_${seq++}`,
        scope: 'floor',
        target_id: cf.floor_id,
        target_label: resolveTargetLabel('floor', undefined, cf.floor_id, null, cf),
        op: 'add',
        original_value: null,
        candidate_value: deepClone(cf) as Record<string, unknown>,
        reason: 'DSH 候选快照新增楼层',
        source: dshSource,
        submitted_at: dshSubmittedAt,
        decision: 'pending',
      });
    } else if (!deepEqualJson(ofl, cf)) {
      items.push({
        item_id: `${batchId}_fl_${seq++}`,
        scope: 'floor',
        target_id: cf.floor_id,
        target_label: resolveTargetLabel('floor', undefined, cf.floor_id, ofl, cf),
        op: 'modify',
        original_value: deepClone(ofl) as Record<string, unknown>,
        candidate_value: deepClone(cf) as Record<string, unknown>,
        reason: 'DSH 候选快照修改楼层布局或格位属性',
        source: dshSource,
        submitted_at: dshSubmittedAt,
        decision: 'pending',
      });
    }
  }
  for (const ofl of officialProject.map.floors) {
    if (!candFloorMap.has(ofl.floor_id)) {
      items.push({
        item_id: `${batchId}_fl_${seq++}`,
        scope: 'floor',
        target_id: ofl.floor_id,
        target_label: resolveTargetLabel('floor', undefined, ofl.floor_id, ofl, null),
        op: 'remove',
        original_value: deepClone(ofl) as Record<string, unknown>,
        candidate_value: null,
        reason: 'DSH 候选快照请求删除楼层',
        source: dshSource,
        submitted_at: dshSubmittedAt,
        decision: 'pending',
      });
    }
  }

  if (imported.issues.some((i) => i.severity === 'error')) {
    warnings.push(
      `候选文件自身含 ${imported.issues.filter((i) => i.severity === 'error').length} 项校验错误，已进入候选区待审。`
    );
  }
  if (items.length === 0) {
    warnings.push('对比当前正式项目后，未检测到数据差异。');
  }

  return {
    ok: true,
    warnings,
    errors,
    batch: {
      batch_id: batchId,
      project_id: candidateProj.meta.project_id,
      schema_version: candidateProj.schema_version,
      schema_status_message: versionCheck.message,
      input_kind: 'abyss_project_snapshot',
      base_fingerprint: officialFingerprint,
      imported_at: nowIso,
      source: dshSource,
      submitted_at: dshSubmittedAt,
      summary: `对比 .abyss.json 快照识别出 ${items.length} 项差异`,
      items,
      unsupported_or_extra_notices: unsupportedNotices,
      ...(Object.keys(preservedRootExtras).length > 0 ? { preserved_root_extras: preservedRootExtras } : {}),
    },
  };
}

export function computeFieldDiffs(
  scope: DshChangeScope,
  collection: WorkbenchDatabaseCollectionKey | undefined,
  originalVal: Record<string, unknown> | null,
  officialVal: Record<string, unknown> | null,
  candidateVal: Record<string, unknown> | null
): DshFieldDiffEntry[] {
  const baseline = officialVal ?? originalVal ?? {};
  const cand = candidateVal ?? {};
  const orig = originalVal ?? {};
  const keys = new Set<string>([
    ...Object.keys(orig),
    ...Object.keys(baseline),
    ...Object.keys(cand),
  ]);
  const knownSet =
    scope === 'database' && collection ? ENTITY_KNOWN_KEYS[collection] : null;

  const diffs: DshFieldDiffEntry[] = [];
  for (const key of keys) {
    const hasOrig = key in orig;
    const hasBase = key in baseline;
    const hasCand = key in cand;
    const vOrig = orig[key];
    const vBase = baseline[key];
    const vCand = cand[key];

    const isDifferent = hasBase !== hasCand || !deepEqualJson(vBase, vCand) || !deepEqualJson(vOrig, vCand);
    if (!isDifferent) continue;

    let kind: DshFieldDiffEntry['kind'] = 'changed';
    if (!hasOrig && !hasBase && hasCand) kind = 'added';
    else if ((hasOrig || hasBase) && !hasCand) kind = 'removed';

    const officialDrifted =
      originalVal !== null &&
      officialVal !== null &&
      (hasOrig !== (key in officialVal) || !deepEqualJson(vOrig, officialVal[key]));

    diffs.push({
      key,
      kind,
      originalValue: vOrig,
      officialValue: officialVal ? officialVal[key] : undefined,
      candidateValue: vCand,
      isUnknownField: knownSet ? !knownSet.has(key) : false,
      officialDrifted,
    });
  }
  return diffs;
}

/**
 * 将单条候选操作合并到项目副本上（保留未知字段、支持 modify 的部分字段选取）。
 */
export function applyCandidateItemToProject(
  project: CthulhuAbyssProject,
  item: DshCandidateItem
): CthulhuAbyssProject {
  const next = deepClone(project);

  if (item.scope === 'meta') {
    if (item.op === 'modify' && item.candidate_value) {
      if (item.accepted_fields && item.accepted_fields.length > 0) {
        const mergedMeta = { ...next.meta } as Record<string, unknown>;
        for (const f of item.accepted_fields) {
          if (f in item.candidate_value) mergedMeta[f] = deepClone(item.candidate_value[f]);
          else delete mergedMeta[f];
        }
        next.meta = mergedMeta as CthulhuAbyssProject['meta'];
      } else {
        next.meta = {
          ...next.meta,
          ...deepClone(item.candidate_value),
        } as CthulhuAbyssProject['meta'];
      }
    }
    return next;
  }

  if (item.scope === 'brush') {
    if (item.op === 'remove') {
      next.map.brushes = next.map.brushes.filter((b) => b.id !== item.target_id);
      return next;
    }
    if (!item.candidate_value) return next;
    const existingIdx = next.map.brushes.findIndex((b) => b.id === item.target_id);
    if (existingIdx >= 0) {
      const existing = next.map.brushes[existingIdx] as Record<string, unknown>;
      let merged: Record<string, unknown>;
      if (item.accepted_fields && item.accepted_fields.length > 0) {
        merged = { ...existing };
        for (const f of item.accepted_fields) {
          if (f in item.candidate_value) merged[f] = deepClone(item.candidate_value[f]);
          else delete merged[f];
        }
      } else {
        merged = { ...existing, ...deepClone(item.candidate_value) };
      }
      merged.id = item.target_id;
      next.map.brushes[existingIdx] = merged as CustomBrush;
    } else {
      next.map.brushes.push({
        ...deepClone(item.candidate_value),
        id: item.target_id,
      } as CustomBrush);
    }
    return next;
  }

  if (item.scope === 'floor') {
    if (item.op === 'remove') {
      next.map.floors = next.map.floors.filter((f) => f.floor_id !== item.target_id);
      if (next.map.active_floor_id === item.target_id && next.map.floors.length > 0) {
        next.map.active_floor_id = next.map.floors[0].floor_id;
      }
      return next;
    }
    if (!item.candidate_value) return next;
    const existingIdx = next.map.floors.findIndex((f) => f.floor_id === item.target_id);
    if (existingIdx >= 0) {
      const existing = next.map.floors[existingIdx] as Record<string, unknown>;
      let merged: Record<string, unknown>;
      if (item.accepted_fields && item.accepted_fields.length > 0) {
        merged = { ...existing };
        for (const f of item.accepted_fields) {
          if (f in item.candidate_value) merged[f] = deepClone(item.candidate_value[f]);
          else delete merged[f];
        }
      } else {
        merged = { ...existing, ...deepClone(item.candidate_value) };
      }
      merged.floor_id = item.target_id;
      next.map.floors[existingIdx] = merged as TowerFloor;
    } else {
      next.map.floors.push({
        ...deepClone(item.candidate_value),
        floor_id: item.target_id,
      } as TowerFloor);
      next.map.floors.sort((a, b) => a.floor_level - b.floor_level);
    }
    return next;
  }

  if (item.scope === 'database' && item.collection) {
    const arr = Array.isArray(next.databases[item.collection])
      ? [...(next.databases[item.collection] as WorkbenchRecordBase[])]
      : [];

    if (item.op === 'remove') {
      (next.databases[item.collection] as WorkbenchRecordBase[]) = arr.filter(
        (r) => r.id !== item.target_id
      );
      return next;
    }

    if (!item.candidate_value) return next;
    const existingIdx = arr.findIndex((r) => r.id === item.target_id);
    let savedRecord: WorkbenchRecordBase;

    if (existingIdx >= 0) {
      const existing = arr[existingIdx] as Record<string, unknown>;
      let merged: Record<string, unknown>;
      if (item.accepted_fields && item.accepted_fields.length > 0) {
        merged = { ...existing };
        for (const f of item.accepted_fields) {
          if (f === 'id') continue;
          if (f in item.candidate_value) merged[f] = deepClone(item.candidate_value[f]);
          else delete merged[f];
        }
      } else {
        merged = { ...existing, ...deepClone(item.candidate_value) };
      }
      merged.id = item.target_id;
      savedRecord = merged as WorkbenchRecordBase;
      arr[existingIdx] = savedRecord;
    } else {
      savedRecord = {
        ...deepClone(item.candidate_value),
        id: item.target_id,
      } as WorkbenchRecordBase;
      arr.push(savedRecord);
    }

    (next.databases[item.collection] as WorkbenchRecordBase[]) = arr;
    next.map.brushes = syncLinkedBrushesForRecord(next.map.brushes, item.collection, savedRecord);
  }

  return next;
}

export function evaluateDshCandidateItem(
  item: DshCandidateItem,
  officialProject: CthulhuAbyssProject
): EvaluatedDshCandidateItem {
  const currentOfficial = lookupOfficialObject(
    officialProject,
    item.scope,
    item.collection,
    item.target_id
  );

  let staleConflict = false;
  let staleReason: string | undefined;

  if (item.op === 'add') {
    if (currentOfficial !== null) {
      staleConflict = true;
      staleReason = `正式数据中已存在 ID「${item.target_id}」，若强行新增将覆盖现有正式对象。`;
    }
  } else if (item.op === 'modify') {
    if (currentOfficial === null) {
      staleConflict = true;
      staleReason = `正式数据中找不到「${item.target_id}」（可能已被用户删除或改名）。`;
    } else if (item.original_value && !deepEqualJson(item.original_value, currentOfficial)) {
      staleConflict = true;
      staleReason = `正式数据在候选提交后又发生了改动，直接整条覆盖将丢失用户最新修改。`;
    }
  } else if (item.op === 'remove') {
    if (currentOfficial === null) {
      staleConflict = true;
      staleReason = `正式数据中「${item.target_id}」已不存在。`;
    } else if (item.original_value && !deepEqualJson(item.original_value, currentOfficial)) {
      staleConflict = true;
      staleReason = `正式数据中的「${item.target_id}」在候选删除提交后又被用户修改。`;
    }
  }

  const fieldDiffs = computeFieldDiffs(
    item.scope,
    item.collection,
    item.original_value,
    currentOfficial,
    item.candidate_value
  );

  const incomingRefs =
    item.scope === 'database' ? findIncomingReferences(officialProject, item.target_id) : [];

  const sampleForOutgoing = (item.candidate_value ?? currentOfficial) as WorkbenchRecordBase | null;
  const outgoingRefs =
    item.scope === 'database' && item.collection && sampleForOutgoing
      ? findOutgoingReferences(officialProject, item.collection, sampleForOutgoing)
      : [];

  const simProj = applyCandidateItemToProject(officialProject, item);
  const fullVal = validateWorkbenchProject(simProj, {
    includeMapTopology: item.scope === 'floor' || item.scope === 'brush',
  });
  const relevantIssues = fullVal.issues.filter(
    (iss) =>
      iss.entity_id === item.target_id ||
      iss.path.includes(item.target_id) ||
      iss.severity === 'error'
  );

  return {
    item,
    currentOfficialValue: currentOfficial,
    staleConflict,
    staleReason,
    fieldDiffs,
    incomingRefs,
    outgoingRefs,
    itemValidation: {
      ...fullVal,
      issues: relevantIssues,
      errorCount: relevantIssues.filter((i) => i.severity === 'error').length,
      warningCount: relevantIssues.filter((i) => i.severity === 'warning').length,
      infoCount: relevantIssues.filter((i) => i.severity === 'info').length,
      valid: relevantIssues.filter((i) => i.severity === 'error').length === 0,
    },
  };
}

export function bumpPatchVersion(versionStr: string): string {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec((versionStr || '').trim());
  if (!m) return '0.1.1';
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
}

export interface CommitPreviewResult {
  mergedProject: CthulhuAbyssProject;
  acceptedItems: EvaluatedDshCandidateItem[];
  staleConflicts: EvaluatedDshCandidateItem[];
  validation: WorkbenchValidationReport;
  blockingErrors: WorkbenchValidationIssue[];
  safeToCommit: boolean;
}

/**
 * 预览仅提交用户已批准（accepted）的候选修改后的合并结果，
 * 重点检查部分接受是否引发引用断裂、重复 ID 或过期数据覆盖风险。
 */
export function previewAcceptedCommit(
  officialProject: CthulhuAbyssProject,
  batches: DshCandidateBatch[]
): CommitPreviewResult {
  const allItems = batches.flatMap((b) => b.items);
  const acceptedRaw = allItems.filter((it) => it.decision === 'accepted');
  const evaluatedAccepted = acceptedRaw.map((it) =>
    evaluateDshCandidateItem(it, officialProject)
  );
  const staleConflicts = evaluatedAccepted.filter((ev) => ev.staleConflict);

  // Apply additions -> modifications -> removals -> map updates so partial accepts resolve cleanly
  const ordered = [
    ...acceptedRaw.filter((i) => i.scope === 'database' && i.op === 'add'),
    ...acceptedRaw.filter((i) => i.scope === 'database' && i.op === 'modify'),
    ...acceptedRaw.filter((i) => i.scope === 'brush'),
    ...acceptedRaw.filter((i) => i.scope === 'floor'),
    ...acceptedRaw.filter((i) => i.scope === 'meta'),
    ...acceptedRaw.filter((i) => i.scope === 'database' && i.op === 'remove'),
  ];

  let merged = deepClone(officialProject);
  for (const batch of batches) {
    if (
      batch.preserved_root_extras &&
      batch.items.some((i) => i.decision === 'accepted')
    ) {
      merged = {
        ...deepClone(batch.preserved_root_extras),
        ...merged,
      };
    }
  }
  for (const item of ordered) {
    merged = applyCandidateItemToProject(merged, item);
  }

  const hasMapChanges = ordered.some((i) => i.scope === 'floor' || i.scope === 'brush');
  const validation = validateWorkbenchProject(merged, { includeMapTopology: hasMapChanges });
  const blockingErrors = validation.issues.filter((i) => i.severity === 'error');

  return {
    mergedProject: merged,
    acceptedItems: evaluatedAccepted,
    staleConflicts,
    validation,
    blockingErrors,
    safeToCommit: acceptedRaw.length > 0 && blockingErrors.length === 0,
  };
}

/**
 * 生成正式批准结果（仅包含用户明确接受的条目），更新版本号并生成版本审批日志。
 */
export function finalizeApprovedDshCommit(params: {
  officialProject: CthulhuAbyssProject;
  officialFingerprintBefore: string;
  batches: DshCandidateBatch[];
  nextVersion?: string;
  approvalSummary?: string;
}): {
  nextProject: CthulhuAbyssProject;
  nextFingerprint: string;
  remainingBatches: DshCandidateBatch[];
  auditRecord: ApprovalAuditRecord;
} {
  const { officialProject, officialFingerprintBefore, batches, nextVersion, approvalSummary } = params;
  const preview = previewAcceptedCommit(officialProject, batches);
  const nowIso = new Date().toISOString();
  const prevVersion = officialProject.meta.version || '0.1.0';
  const resolvedVersion =
    nextVersion && nextVersion.trim() ? nextVersion.trim() : bumpPatchVersion(prevVersion);

  const nextProject: CthulhuAbyssProject = {
    ...preview.mergedProject,
    meta: {
      ...preview.mergedProject.meta,
      version: resolvedVersion,
      updated_at: nowIso,
    },
  };
  const nextFingerprint = exportWorkbenchProject(nextProject).fingerprint;

  const reviewedDecisions: ApprovalDecisionRecord[] = [];
  const staleMap = new Map(preview.staleConflicts.map((s) => [s.item.item_id, true]));

  const remainingBatches: DshCandidateBatch[] = [];
  const sourceSet = new Set<string>();

  for (const batch of batches) {
    const stillPending: DshCandidateItem[] = [];
    for (const item of batch.items) {
      if (item.decision === 'accepted' || item.decision === 'rejected') {
        sourceSet.add(item.source);
        reviewedDecisions.push({
          item_id: item.item_id,
          scope: item.scope,
          collection: item.collection,
          target_id: item.target_id,
          target_label: item.target_label,
          op: item.op,
          decision: item.decision,
          ...(item.accepted_fields ? { accepted_fields: [...item.accepted_fields] } : {}),
          reason: item.reason,
          stale_override: Boolean(staleMap.get(item.item_id)),
        });
      } else {
        stillPending.push(item);
      }
    }
    if (stillPending.length > 0) {
      remainingBatches.push({
        ...batch,
        items: stillPending,
      });
    }
  }

  const acceptedCount = reviewedDecisions.filter((d) => d.decision === 'accepted').length;
  const rejectedCount = reviewedDecisions.filter((d) => d.decision === 'rejected').length;

  const auditRecord: ApprovalAuditRecord = {
    audit_id: `audit_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    approved_at: nowIso,
    source: Array.from(sourceSet).join(', ') || 'DSH',
    project_id: officialProject.meta.project_id,
    official_version_before: prevVersion,
    official_version_after: resolvedVersion,
    base_fingerprint_before: officialFingerprintBefore,
    resulting_fingerprint: nextFingerprint,
    summary:
      approvalSummary?.trim() ||
      `批准 ${acceptedCount} 项候选变更（拒绝 ${rejectedCount} 项），正式版本升至 v${resolvedVersion}`,
    decisions: reviewedDecisions,
  };

  return {
    nextProject,
    nextFingerprint,
    remainingBatches,
    auditRecord,
  };
}

/**
 * 构建一条可下载供 DSH 测试或协作参考的标准化候选提案模板（从当前真实项目截取真实对象作为基线，不编造虚构设定）。
 */
export function buildDshProposalTemplate(
  project: CthulhuAbyssProject,
  officialFingerprint: string
): DshCandidateProposalPackage {
  const firstMon = project.databases.monsters[0];
  const ops: DshCandidateOperationInput[] = [];
  if (firstMon) {
    ops.push({
      operation_id: 'op_example_1',
      scope: 'database',
      collection: 'monsters',
      target_id: firstMon.id,
      op: 'modify',
      original_value: deepClone(firstMon) as Record<string, unknown>,
      candidate_value: {
        ...deepClone(firstMon),
        notes: `${firstMon.notes ? `${firstMon.notes}; ` : ''}DSH 候选数值复核建议`,
      },
      reason: '示例：向既有怪物附加审核备注（正式编辑前可自由修改此提案）',
    });
  }
  return {
    package_type: 'cthulhu_abyss_dsh_proposal',
    proposal_version: '1.0.0',
    schema_version: project.schema_version,
    project_id: project.meta.project_id,
    base_fingerprint: officialFingerprint,
    source: 'DSH-Assistant',
    submitted_at: new Date().toISOString(),
    summary: 'DSH 标准候选修改提案包模板',
    operations: ops,
  };
}

export function computeDshBatchDigest(batch: DshCandidateBatch): string {
  return computeDeterministicHash(JSON.stringify(batch));
}
