export const WORKBENCH_SCHEMA_VERSION = '2.0.0' as const;
export const LEGACY_MAP_SCHEMA_VERSIONS = ['1.0.0', '1.1.0'] as const;

export interface ParsedSemVer {
  major: number;
  minor: number;
  patch: number;
  raw: string;
}

export type SchemaVersionStatus =
  | 'current'
  | 'migratable'
  | 'newer_minor'
  | 'unsupported'
  | 'invalid';

export interface SchemaVersionCheckResult {
  status: SchemaVersionStatus;
  version: string;
  parsed: ParsedSemVer | null;
  message: string;
}

export function parseSemVer(raw: unknown): ParsedSemVer | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(trimmed);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    raw: trimmed,
  };
}

export function compareSemVer(a: ParsedSemVer, b: ParsedSemVer): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

export function checkSchemaVersion(
  rawVersion: unknown,
  options?: { isLegacyMapFormat?: boolean }
): SchemaVersionCheckResult {
  const parsed = parseSemVer(rawVersion);
  if (!parsed) {
    return {
      status: 'invalid',
      version: String(rawVersion ?? ''),
      parsed: null,
      message: `Schema 版本号格式无效（期望 SemVer 如 "2.0.0"，实际为 "${String(rawVersion ?? '')}"）。`,
    };
  }

  const current = parseSemVer(WORKBENCH_SCHEMA_VERSION)!;

  if (options?.isLegacyMapFormat) {
    if (
      (LEGACY_MAP_SCHEMA_VERSIONS as readonly string[]).includes(parsed.raw)
    ) {
      return {
        status: 'migratable',
        version: parsed.raw,
        parsed,
        message: `检测到旧版地图项目格式 (${parsed.raw})，可通过版本适配器升级到工作台 Schema ${WORKBENCH_SCHEMA_VERSION}。`,
      };
    }
    return {
      status: 'unsupported',
      version: parsed.raw,
      parsed,
      message: `不支持的旧版地图格式版本 "${parsed.raw}"（仅支持 ${LEGACY_MAP_SCHEMA_VERSIONS.join(', ')}）。`,
    };
  }

  if (parsed.major !== current.major) {
    return {
      status: 'unsupported',
      version: parsed.raw,
      parsed,
      message: `主版本号不兼容：当前工作台支持 Schema ${current.major}.x.x，导入数据为 ${parsed.raw}。`,
    };
  }

  const cmp = compareSemVer(parsed, current);
  if (cmp === 0) {
    return {
      status: 'current',
      version: parsed.raw,
      parsed,
      message: `Schema 版本匹配 (${WORKBENCH_SCHEMA_VERSION})。`,
    };
  }

  if (cmp < 0) {
    return {
      status: 'migratable',
      version: parsed.raw,
      parsed,
      message: `检测到同主版本早期 Schema (${parsed.raw})，已识别版本差异并保留原始扩展字段。`,
    };
  }

  return {
    status: 'newer_minor',
    version: parsed.raw,
    parsed,
    message: `导入数据为更新的次版本号 (${parsed.raw} > ${WORKBENCH_SCHEMA_VERSION})，新增字段将作为未知字段原样保留。`,
  };
}

/**
 * 预留 Schema 迁移注册接口（本批仅提供识别与轻量迁移钩子，不实现复杂自动迁移系统）。
 */
export interface SchemaMigrationHook {
  fromVersion: string;
  toVersion: string;
  description: string;
  migrate: (rawObj: Record<string, unknown>) => Record<string, unknown>;
}

export const SCHEMA_MIGRATION_HOOKS: SchemaMigrationHook[] = [];

export function registerSchemaMigrationHook(hook: SchemaMigrationHook): void {
  const exists = SCHEMA_MIGRATION_HOOKS.some(
    (h) => h.fromVersion === hook.fromVersion && h.toVersion === hook.toVersion
  );
  if (!exists) {
    SCHEMA_MIGRATION_HOOKS.push(hook);
  }
}
