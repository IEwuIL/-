import React, { useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from 'lucide-react';
import {
  buildProjectIdIndex,
  CthulhuAbyssProject,
  DATABASE_COLLECTIONS,
  EquipmentForgingBonusRow,
  EquipmentStatModifier,
  WorkbenchDatabaseCollectionKey,
  WorkbenchRecordBase,
} from '../workbench';

interface NullableNumberInputProps {
  label: string;
  value: number | null | undefined;
  onChange: (next: number | null) => void;
  placeholder?: string;
  step?: number;
  min?: number;
}

export const NullableNumberInput: React.FC<NullableNumberInputProps> = ({
  label,
  value,
  onChange,
  placeholder = '待定',
  step = 1,
  min,
}) => {
  const display = typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
  return (
    <label className="block space-y-1 text-xs">
      <span className="text-wb-muted flex items-center justify-between gap-2">
        <span>{label}</span>
        {display === '' && <span className="text-[10px] text-wb-accent-text">待定</span>}
      </span>
      <input
        type="number"
        step={step}
        min={min}
        value={display}
        placeholder={placeholder}
        onChange={(e) => {
          const raw = e.target.value.trim();
          if (raw === '') {
            onChange(null);
            return;
          }
          const num = Number(raw);
          if (Number.isFinite(num)) onChange(num);
        }}
        className="w-full px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink font-mono-tabular focus:outline-none focus:border-wb-accent-border"
      />
    </label>
  );
};

interface StringListInputProps {
  label: string;
  values: string[] | undefined;
  onChange: (next: string[]) => void;
  placeholder?: string;
}

export const StringListInput: React.FC<StringListInputProps> = ({
  label,
  values,
  onChange,
  placeholder = '输入内容后按 Enter 或逗号添加',
}) => {
  const [draft, setDraft] = useState('');
  const list = Array.isArray(values) ? values : [];

  const commitDraft = () => {
    const parts = draft
      .split(/[,，|;；]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const merged = Array.from(new Set([...list, ...parts]));
    onChange(merged);
    setDraft('');
  };

  return (
    <div className="space-y-1.5 text-xs">
      <div className="text-wb-muted">{label}</div>
      <div className="flex gap-1.5">
        <input
          type="text"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft();
            }
          }}
          className="flex-1 px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink focus:outline-none focus:border-wb-accent-border"
        />
        <button
          type="button"
          onClick={commitDraft}
          className="px-2.5 py-1.5 rounded-lg border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-wb-ink-2 cursor-pointer whitespace-nowrap"
        >
          添加
        </button>
      </div>
      {list.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {list.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-wb-well border border-wb-border text-[11px] text-wb-ink-2"
            >
              <span>{item}</span>
              <button
                type="button"
                onClick={() => onChange(list.filter((x) => x !== item))}
                className="text-wb-muted hover:text-wb-danger-text cursor-pointer"
                title="移除"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

interface IdReferencePickerProps {
  label: string;
  project: CthulhuAbyssProject;
  allowedCollections: WorkbenchDatabaseCollectionKey[];
  multiple: boolean;
  value: string | string[] | undefined;
  excludeId?: string;
  onChange: (next: string | string[]) => void;
  onJumpToEntity?: (collection: WorkbenchDatabaseCollectionKey, id: string) => void;
}

export const IdReferencePicker: React.FC<IdReferencePickerProps> = ({
  label,
  project,
  allowedCollections,
  multiple,
  value,
  excludeId,
  onChange,
  onJumpToEntity,
}) => {
  const [selectedToAdd, setSelectedToAdd] = useState('');
  const idIndex = buildProjectIdIndex(project);
  const colLabelMap = new Map(DATABASE_COLLECTIONS.map((c) => [c.key, c.label]));

  const candidates: Array<{ collection: WorkbenchDatabaseCollectionKey; record: WorkbenchRecordBase }> = [];
  for (const col of allowedCollections) {
    const arr = project.databases?.[col];
    if (!Array.isArray(arr)) continue;
    for (const rec of arr) {
      if (rec && typeof rec === 'object' && rec.id && rec.id !== excludeId) {
        candidates.push({ collection: col, record: rec as WorkbenchRecordBase });
      }
    }
  }

  if (!multiple) {
    const strVal = typeof value === 'string' ? value : '';
    const hit = strVal ? idIndex.databaseRecordsById.get(strVal) : undefined;
    const isMissing = Boolean(strVal && !hit);

    return (
      <div className="space-y-1 text-xs">
        <div className="flex items-center justify-between text-wb-muted">
          <span>{label}</span>
          {hit && onJumpToEntity && (
            <button
              type="button"
              onClick={() => onJumpToEntity(hit.collection, hit.record.id)}
              className="inline-flex items-center gap-1 text-[11px] text-wb-accent-text hover:text-wb-accent-text cursor-pointer"
            >
              <span>跳转查看</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
        </div>
        <select
          value={strVal}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full px-2.5 py-1.5 rounded-lg bg-wb-well border text-wb-ink ${
            isMissing ? 'border-wb-danger-border' : 'border-wb-border'
          }`}
        >
          <option value="">（待定 / 未引用）</option>
          {isMissing && (
            <option value={strVal}>
              缺失引用（请重新选择或清理）
            </option>
          )}
          {candidates.map(({ collection, record }) => (
            <option key={record.id} value={record.id}>
              [{colLabelMap.get(collection)}] {record.name || '未命名对象'}
            </option>
          ))}
        </select>
      </div>
    );
  }

  const arrVal = Array.isArray(value) ? value : [];
  const availableToAdd = candidates.filter((c) => !arrVal.includes(c.record.id));

  return (
    <div className="space-y-1.5 text-xs">
      <div className="text-wb-muted">{label}</div>
      <div className="flex gap-1.5">
        <select
          value={selectedToAdd}
          onChange={(e) => setSelectedToAdd(e.target.value)}
          className="flex-1 px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
        >
          <option value="">
            {availableToAdd.length > 0 ? '选择要关联的对象...' : '暂无更多可选对象'}
          </option>
          {availableToAdd.map(({ collection, record }) => (
            <option key={record.id} value={record.id}>
              [{colLabelMap.get(collection)}] {record.name || '未命名对象'}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!selectedToAdd}
          onClick={() => {
            if (!selectedToAdd) return;
            onChange([...arrVal, selectedToAdd]);
            setSelectedToAdd('');
          }}
          className="px-2.5 py-1.5 rounded-lg border border-wb-border bg-wb-hover hover:bg-wb-hover-strong disabled:opacity-40 text-wb-ink-2 cursor-pointer whitespace-nowrap"
        >
          关联
        </button>
      </div>
      {arrVal.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {arrVal.map((id) => {
            const hit = idIndex.databaseRecordsById.get(id);
            return (
              <span
                key={id}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] ${
                  hit
                    ? 'bg-wb-well border-wb-border text-wb-ink-2'
                    : 'bg-wb-danger-soft border-wb-danger-border text-wb-danger-text'
                }`}
              >
                {hit && onJumpToEntity ? (
                  <button
                    type="button"
                    onClick={() => onJumpToEntity(hit.collection, hit.record.id)}
                    className="hover:text-wb-accent-text cursor-pointer text-left"
                  >
                    {hit.record.name || hit.record.id}{' '}
                    <span className="font-mono-tabular text-wb-muted">({id})</span>
                  </button>
                ) : (
                  <span>
                    {hit ? `${hit.record.name || hit.record.id} (${id})` : `${id} [缺失]`}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onChange(arrVal.filter((x) => x !== id))}
                  className="text-wb-muted hover:text-wb-danger-text cursor-pointer"
                  title="移除引用"
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface FloorReferencePickerProps {
  label: string;
  project: CthulhuAbyssProject;
  value: string[] | undefined;
  onChange: (next: string[]) => void;
}

export const FloorReferencePicker: React.FC<FloorReferencePickerProps> = ({
  label,
  project,
  value,
  onChange,
}) => {
  const [pick, setPick] = useState('');
  const arrVal = Array.isArray(value) ? value : [];
  const floorMap = new Map(project.map.floors.map((f) => [f.floor_id, f]));
  const available = project.map.floors.filter((f) => !arrVal.includes(f.floor_id));

  return (
    <div className="space-y-1.5 text-xs">
      <div className="text-wb-muted">{label}</div>
      <div className="flex gap-1.5">
        <select
          value={pick}
          onChange={(e) => setPick(e.target.value)}
          className="flex-1 px-2.5 py-1.5 rounded-lg bg-wb-well border border-wb-border text-wb-ink"
        >
          <option value="">选择楼层关联...</option>
          {available.map((fl) => (
            <option key={fl.floor_id} value={fl.floor_id}>
              {String(fl.floor_level).padStart(2, '0')}层 · {fl.floor_name}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!pick}
          onClick={() => {
            if (!pick) return;
            onChange([...arrVal, pick]);
            setPick('');
          }}
          className="px-2.5 py-1.5 rounded-lg border border-wb-border bg-wb-hover hover:bg-wb-hover-strong disabled:opacity-40 text-wb-ink-2 cursor-pointer whitespace-nowrap"
        >
          关联楼层
        </button>
      </div>
      {arrVal.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {arrVal.map((fid) => {
            const fl = floorMap.get(fid);
            return (
              <span
                key={fid}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-mono-tabular ${
                  fl
                    ? 'bg-wb-well border-wb-border text-wb-ink-2'
                    : 'bg-wb-danger-soft border-wb-danger-border text-wb-danger-text'
                }`}
              >
                <span>{fl ? `${String(fl.floor_level).padStart(2, '0')}层 (${fid})` : `${fid} [缺失楼层]`}</span>
                <button
                  type="button"
                  onClick={() => onChange(arrVal.filter((x) => x !== fid))}
                  className="text-wb-muted hover:text-wb-danger-text cursor-pointer"
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface KeyValueMapEditorProps {
  title: string;
  mapValue: Record<string, unknown> | undefined;
  presetKeys?: Array<{ key: string; label: string }>;
  onChange: (next: Record<string, unknown>) => void;
  emptyHint?: string;
}

export const KeyValueMapEditor: React.FC<KeyValueMapEditorProps> = ({
  title,
  mapValue,
  presetKeys,
  onChange,
  emptyHint = '暂无键值对（支持自由新增任意属性键，留空即待定）',
}) => {
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');
  const obj = mapValue && typeof mapValue === 'object' ? mapValue : {};
  const entries = Object.entries(obj);

  const parseInputValue = (raw: string): unknown => {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '待定' || trimmed.toUpperCase() === 'TBD') return null;
    if (trimmed === 'true') return true;
    if (trimmed === 'false') return false;
    const n = Number(trimmed);
    if (trimmed !== '' && Number.isFinite(n)) return n;
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return raw;
      }
    }
    return raw;
  };

  const formatVal = (v: unknown): string => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    return String(v);
  };

  const handleAdd = () => {
    const k = newKey.trim();
    if (!k) return;
    onChange({ ...obj, [k]: parseInputValue(newVal) });
    setNewKey('');
    setNewVal('');
  };

  return (
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-wb-ink-3 font-medium">{title}</span>
        {presetKeys && presetKeys.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {presetKeys
              .filter((pk) => !(pk.key in obj))
              .map((pk) => (
                <button
                  key={pk.key}
                  type="button"
                  onClick={() => onChange({ ...obj, [pk.key]: null })}
                  className="px-2 py-0.5 rounded bg-wb-hover hover:bg-wb-hover-strong text-[11px] text-wb-ink-3 cursor-pointer"
                >
                  + {pk.label}
                </button>
              ))}
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="text-[11px] text-wb-dim">{emptyHint}</div>
      ) : (
        <div className="space-y-1.5">
          {entries.map(([k, v]) => (
            <div key={k} className="flex items-center gap-1.5">
              <span className="w-28 shrink-0 font-mono-tabular text-[11px] text-wb-accent-text truncate" title={k}>
                {k}
              </span>
              <input
                type="text"
                value={formatVal(v)}
                placeholder="待定"
                onChange={(e) => onChange({ ...obj, [k]: parseInputValue(e.target.value) })}
                className="flex-1 px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink font-mono-tabular"
              />
              <button
                type="button"
                onClick={() => {
                  const next = { ...obj };
                  delete next[k];
                  onChange(next);
                }}
                className="p-1 text-wb-dim hover:text-wb-danger-text cursor-pointer"
                title="移除字段"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1.5 pt-1">
        <input
          type="text"
          value={newKey}
          placeholder="新增属性键名"
          onChange={(e) => setNewKey(e.target.value)}
          className="w-32 px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink font-mono-tabular"
        />
        <input
          type="text"
          value={newVal}
          placeholder="值（留空=待定）"
          onChange={(e) => setNewVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          className="flex-1 px-2 py-1 rounded bg-wb-well border border-wb-border text-wb-ink font-mono-tabular"
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={!newKey.trim()}
          className="flex items-center gap-1 px-2.5 py-1 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong disabled:opacity-40 text-wb-ink-2 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3 h-3" />
          <span>添加</span>
        </button>
      </div>
    </div>
  );
};

export const EQUIPMENT_STAT_OPTIONS = [
  'hp',
  'pp',
  '物攻',
  '物防',
  '魔攻',
  '魔防',
  '元素亲和',
  '元素抗性',
  '命中',
  '闪避',
  '速度',
  '穿透伤害',
  '伤害减免',
  '暴击伤害',
] as const;

export const EQUIPMENT_STAT_DISPLAY_LABELS: Record<
  string,
  { zh: string; short: string; full: string }
> = {
  hp: { zh: '生命', short: '生命 (HP)', full: '生命 (HP / Hit Points)' },
  pp: { zh: '池量', short: '池量 (PP)', full: '池量 (PP / Power Points)' },
  物攻: { zh: '物理攻击', short: '物理攻击', full: '物理攻击 (Weapon Attack)' },
  物防: { zh: '物理防御', short: '物理防御', full: '物理防御 (Weapon Defense)' },
  魔攻: { zh: '魔法攻击', short: '魔法攻击', full: '魔法攻击 (Magic Attack)' },
  魔防: { zh: '魔法防御', short: '魔法防御', full: '魔法防御 (Magic Defense)' },
  元素: { zh: '元素亲和', short: '元素亲和', full: '元素亲和 (Element Affinity)' },
  元素亲和: { zh: '元素亲和', short: '元素亲和', full: '元素亲和 (Element Affinity)' },
  元素抗性: { zh: '元素抗性', short: '元素抗性', full: '元素抗性 (Element Resistance)' },
  命中: { zh: '命中', short: '命中', full: '命中 (Hit Rate)' },
  闪避: { zh: '闪避', short: '闪避', full: '闪避 (Agility)' },
  速度: { zh: '速度', short: '速度', full: '速度 (Speed)' },
  穿透伤害: { zh: '穿透伤害', short: '穿透伤害', full: '穿透伤害 (Soul Penetration)' },
  伤害减免: { zh: '伤害减免', short: '伤害减免', full: '伤害减免 (Damage Reduction)' },
  暴击伤害: { zh: '暴击伤害', short: '暴击伤害', full: '暴击伤害 (Critical Damage)' },
};

const LEGACY_STAT_KEY_ALIAS: Record<string, string> = {
  hp: 'hp',
  hit_points: 'hp',
  pp: 'pp',
  power_points: 'pp',
  atk: '物攻',
  patk: '物攻',
  physical_attack: '物攻',
  weapon_attack: '物攻',
  def: '物防',
  pdef: '物防',
  physical_defense: '物防',
  weapon_defense: '物防',
  matk: '魔攻',
  magic_attack: '魔攻',
  mdef: '魔防',
  magic_defense: '魔防',
  element: '元素亲和',
  element_affinity: '元素亲和',
  element_resistance: '元素抗性',
  accuracy: '命中',
  hit_rate: '命中',
  evasion: '闪避',
  agility: '闪避',
  speed: '速度',
  soul_penetration: '穿透伤害',
  damage_reduction: '伤害减免',
  critical_damage: '暴击伤害',
};

export function getEquipmentMaxBaseStatCount(quality?: string): number {
  switch (quality) {
    case 'artifact':
      return 5;
    case 'epic':
      return 4;
    case 'excellent':
      return 3;
    case 'fine':
      return 2;
    case 'common':
    default:
      return 1;
  }
}

export function sanitizeStatMagnitudeInput(raw: string): string {
  const trimmed = raw.replace(/\s+/g, '').replace(/^[+-]/, '');
  const hasPercent = trimmed.endsWith('%');
  const numeric = trimmed.replace(/[^0-9.]/g, '');
  if (!numeric) return hasPercent ? '%' : '';
  const dotIdx = numeric.indexOf('.');
  const cleanNum =
    dotIdx >= 0
      ? `${numeric.slice(0, dotIdx + 1)}${numeric.slice(dotIdx + 1).replace(/\./g, '')}`
      : numeric;
  return hasPercent ? `${cleanNum}%` : cleanNum;
}

export function resolveEquipmentStatRows(
  modifiers: EquipmentStatModifier[] | undefined,
  legacyBaseStats: Record<string, number | string | null> | undefined
): EquipmentStatModifier[] {
  if (Array.isArray(modifiers)) return modifiers;
  if (!legacyBaseStats || typeof legacyBaseStats !== 'object') return [];
  const rows: EquipmentStatModifier[] = [];
  for (const [rawKey, rawVal] of Object.entries(legacyBaseStats)) {
    const stat = LEGACY_STAT_KEY_ALIAS[rawKey.toLowerCase()] ?? rawKey;
    if (rawVal === null || rawVal === undefined || rawVal === '') {
      rows.push({ stat, op: 'add', value: '' });
      continue;
    }
    if (typeof rawVal === 'number') {
      rows.push({
        stat,
        op: rawVal < 0 ? 'sub' : 'add',
        value: String(Math.abs(rawVal)),
      });
      continue;
    }
    const str = String(rawVal).trim();
    const segments = str.split(/\s*\/\s*|\s*->\s*/).filter(Boolean);
    if (segments.length > 1) {
      for (const seg of segments) {
        const op: 'add' | 'sub' = seg.startsWith('-') ? 'sub' : 'add';
        rows.push({ stat, op, value: sanitizeStatMagnitudeInput(seg) });
      }
    } else {
      const op: 'add' | 'sub' = str.startsWith('-') ? 'sub' : 'add';
      rows.push({ stat, op, value: sanitizeStatMagnitudeInput(str) });
    }
  }
  return rows;
}

function summarizeModifiersToBaseStats(
  modifiers: EquipmentStatModifier[]
): Record<string, number | string | null> {
  const grouped = new Map<string, EquipmentStatModifier[]>();
  for (const mod of modifiers) {
    const stat = mod.stat.trim();
    if (!stat) continue;
    const list = grouped.get(stat) ?? [];
    list.push(mod);
    grouped.set(stat, list);
  }
  const summary: Record<string, number | string | null> = {};
  for (const [stat, list] of grouped.entries()) {
    if (list.length === 1) {
      const item = list[0];
      const v = item.value.trim();
      if (!v || v === '%') {
        summary[stat] = null;
      } else if (!v.endsWith('%')) {
        const n = Number(v);
        if (Number.isFinite(n)) {
          summary[stat] = item.op === 'sub' ? -Math.abs(n) : Math.abs(n);
        } else {
          summary[stat] = `${item.op === 'sub' ? '-' : '+'}${v}`;
        }
      } else {
        summary[stat] = `${item.op === 'sub' ? '-' : '+'}${v}`;
      }
    } else {
      summary[stat] = list
        .map((item) => {
          const v = item.value.trim();
          const sign = item.op === 'sub' ? '-' : '+';
          return v && v !== '%' ? `${sign}${v}` : `${sign}待定`;
        })
        .join(' -> ');
    }
  }
  return summary;
}

interface EquipmentBaseStatsEditorProps {
  title?: string;
  modifiers: EquipmentStatModifier[] | undefined;
  legacyBaseStats: Record<string, number | string | null> | undefined;
  maxRows?: number;
  externalUsedStats?: string[];
  onChange: (
    nextModifiers: EquipmentStatModifier[],
    nextBaseStats: Record<string, number | string | null>
  ) => void;
}

export const EquipmentBaseStatsEditor: React.FC<EquipmentBaseStatsEditorProps> = ({
  title = '基础属性 (Base_Stats)',
  modifiers,
  legacyBaseStats,
  maxRows,
  externalUsedStats = [],
  onChange,
}) => {
  const [limitHint, setLimitHint] = useState<string | null>(null);

  const rows: EquipmentStatModifier[] = resolveEquipmentStatRows(modifiers, legacyBaseStats);
  const usedStats = new Set([
    ...rows.map((r) => r.stat),
    ...externalUsedStats.filter(Boolean),
  ]);

  const commitRows = (nextRows: EquipmentStatModifier[]) => {
    setLimitHint(null);
    onChange(nextRows, summarizeModifiersToBaseStats(nextRows));
  };

  const handleQuickAddStat = (stat: string) => {
    if (typeof maxRows === 'number' && rows.length >= maxRows) {
      setLimitHint('该物品品质不支持添加更多词条');
      return;
    }
    if (usedStats.has(stat)) return;
    commitRows([...rows, { stat, op: 'add', value: '' }]);
  };

  const handleAddButtonClick = () => {
    if (typeof maxRows === 'number' && rows.length >= maxRows) {
      setLimitHint('该物品品质不支持添加更多词条');
      return;
    }
    const nextStat = EQUIPMENT_STAT_OPTIONS.find((stat) => !usedStats.has(stat));
    if (!nextStat) {
      setLimitHint('所有属性词条均已添加');
      return;
    }
    commitRows([...rows, { stat: nextStat, op: 'add', value: '' }]);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    const [picked] = next.splice(index, 1);
    next.splice(target, 0, picked);
    commitRows(next);
  };

  const availableQuickStats = EQUIPMENT_STAT_OPTIONS.filter((stat) => !usedStats.has(stat));

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-wb-ink-3 font-medium">{title}</span>
        <div className="flex flex-wrap gap-1">
          {availableQuickStats.map((stat) => {
            const labelInfo = EQUIPMENT_STAT_DISPLAY_LABELS[stat];
            return (
              <button
                key={stat}
                type="button"
                onClick={() => handleQuickAddStat(stat)}
                title={`添加「${labelInfo?.full ?? stat}」`}
                className="px-2 py-0.5 rounded bg-wb-hover hover:bg-wb-accent-soft hover:text-wb-accent-text border border-wb-border text-[11px] text-wb-ink-2 cursor-pointer"
              >
                {labelInfo?.short ?? stat}
              </button>
            );
          })}
        </div>
      </div>

      {rows.length > 0 && (
        <div className="space-y-1.5">
          {rows.map((row, idx) => {
            const otherUsed = new Set([
              ...rows.filter((_, i) => i !== idx).map((r) => r.stat),
              ...externalUsedStats.filter(Boolean),
            ]);
            const selectableStats = EQUIPMENT_STAT_OPTIONS.filter(
              (stat) => stat === row.stat || !otherUsed.has(stat)
            );
            const isKnownStat = (EQUIPMENT_STAT_OPTIONS as readonly string[]).includes(row.stat);
            return (
              <div
                key={`${idx}-${row.stat}`}
                className="flex flex-wrap @[640px]:flex-nowrap items-center gap-1.5 p-1.5 rounded-lg bg-wb-well border border-wb-border"
              >
                <span className="w-6 text-center font-mono-tabular text-[11px] text-wb-muted shrink-0">
                  #{idx + 1}
                </span>

                <select
                  value={row.stat}
                  onChange={(e) => {
                    const next = rows.map((item, i) =>
                      i === idx ? { ...item, stat: e.target.value } : item
                    );
                    commitRows(next);
                  }}
                  className="w-40 shrink-0 px-2 py-1 rounded bg-wb-panel border border-wb-border text-wb-accent-text font-medium"
                >
                  {!isKnownStat && (
                    <option value={row.stat}>
                      {EQUIPMENT_STAT_DISPLAY_LABELS[row.stat]?.zh ?? row.stat}
                    </option>
                  )}
                  {selectableStats.map((stat) => (
                    <option key={stat} value={stat}>
                      {EQUIPMENT_STAT_DISPLAY_LABELS[stat]?.zh ?? stat}
                    </option>
                  ))}
                </select>

                <select
                  value={row.op}
                  onChange={(e) => {
                    const nextOp: 'add' | 'sub' = e.target.value === 'sub' ? 'sub' : 'add';
                    const next = rows.map((item, i) =>
                      i === idx ? { ...item, op: nextOp } : item
                    );
                    commitRows(next);
                  }}
                  className={`w-20 shrink-0 px-2 py-1 rounded bg-wb-panel border border-wb-border font-medium ${
                    row.op === 'sub' ? 'text-wb-danger-text' : 'text-wb-ok-text'
                  }`}
                >
                  <option value="add">增加</option>
                  <option value="sub">减少</option>
                </select>

                <input
                  type="text"
                  value={row.value}
                  placeholder="数值或百分比，如 45 或 5%"
                  onChange={(e) => {
                    const clean = sanitizeStatMagnitudeInput(e.target.value);
                    const next = rows.map((item, i) =>
                      i === idx ? { ...item, value: clean } : item
                    );
                    commitRows(next);
                  }}
                  className="flex-1 min-w-[110px] px-2 py-1 rounded bg-wb-panel border border-wb-border text-wb-ink font-mono-tabular focus:outline-none focus:border-wb-accent-border"
                />

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    title="上移"
                    className="p-1 text-wb-muted hover:text-wb-ink-strong disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === rows.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    title="下移"
                    className="p-1 text-wb-muted hover:text-wb-ink-strong disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => commitRows(rows.filter((_, i) => i !== idx))}
                    title="移除该属性条目"
                    className="p-1 text-wb-dim hover:text-wb-danger-text cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={handleAddButtonClick}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-wb-border bg-wb-hover hover:bg-wb-hover-strong text-wb-ink-2 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3 h-3" />
          <span>添加</span>
        </button>
        {limitHint && (
          <span className="text-[11px] text-wb-accent-text bg-wb-accent-soft border border-wb-accent-border rounded px-2.5 py-0.5">
            {limitHint}
          </span>
        )}
      </div>

      <p className="text-[11px] text-wb-muted leading-relaxed bg-wb-well/80 border border-wb-border-subtle rounded px-2.5 py-1.5">
        同一个词条仅允许出现一次
      </p>
    </div>
  );
};

interface EquipmentForgingBonusesEditorProps {
  quality?: string;
  baseStatRows: EquipmentStatModifier[];
  forgingBonuses: EquipmentForgingBonusRow[] | undefined;
  onChange: (next: EquipmentForgingBonusRow[]) => void;
}

export const EquipmentForgingBonusesEditor: React.FC<EquipmentForgingBonusesEditorProps> = ({
  quality,
  baseStatRows,
  forgingBonuses,
  onChange,
}) => {
  const [noticeText, setNoticeText] = useState<string | null>(null);
  const rows: EquipmentForgingBonusRow[] = Array.isArray(forgingBonuses) ? forgingBonuses : [];

  const handleAddPerLevelBonuses = () => {
    if (baseStatRows.length === 0) {
      setNoticeText('该物品还没有设定基础属性');
      return;
    }
    const expectedCount = getEquipmentMaxBaseStatCount(quality);
    if (baseStatRows.length !== expectedCount) {
      setNoticeText(
        '该物品品质与词条量不符\n神器5条、史诗4条、精良3条、优秀2条、凡品1条'
      );
      return;
    }

    setNoticeText(null);
    const existingByStat = new Map(rows.map((r) => [r.stat, r]));
    const synced: EquipmentForgingBonusRow[] = baseStatRows.map((base) => {
      const prev = existingByStat.get(base.stat);
      if (prev) {
        const paddedLevels = Array.from({ length: 10 }, (_, i) => prev.levels?.[i] ?? '');
        return {
          stat: base.stat,
          op: prev.op ?? base.op,
          levels: paddedLevels,
        };
      }
      return {
        stat: base.stat,
        op: base.op,
        levels: Array.from({ length: 10 }, () => ''),
      };
    });
    onChange(synced);
  };

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-wb-ink-3 font-medium">锻造加成 (forging_bonuses)</span>
        <button
          type="button"
          onClick={handleAddPerLevelBonuses}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-wb-hover hover:bg-wb-accent-soft hover:text-wb-accent-text border border-wb-border text-wb-ink-2 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>每级加成</span>
        </button>
      </div>

      {noticeText && (
        <div className="px-3 py-2 rounded-lg bg-wb-accent-soft border border-wb-accent-border text-wb-accent-text text-[11px] whitespace-pre-line">
          {noticeText}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="text-[11px] text-wb-dim">暂无锻造加成配置</div>
      ) : (
        <div className="space-y-2">
          {rows.map((row, idx) => {
            const otherUsed = new Set(rows.filter((_, i) => i !== idx).map((r) => r.stat));
            const selectableStats = EQUIPMENT_STAT_OPTIONS.filter(
              (stat) => stat === row.stat || !otherUsed.has(stat)
            );
            const isKnownStat = (EQUIPMENT_STAT_OPTIONS as readonly string[]).includes(row.stat);
            const levels = Array.from({ length: 10 }, (_, i) => row.levels?.[i] ?? '');

            return (
              <div
                key={`${idx}-${row.stat}`}
                className="overflow-x-auto p-1.5 rounded-lg bg-wb-well border border-wb-border"
              >
                <div className="flex items-center gap-1.5 min-w-max">
                  <select
                    value={row.stat}
                    onChange={(e) => {
                      const next = rows.map((item, i) =>
                        i === idx ? { ...item, stat: e.target.value } : item
                      );
                      onChange(next);
                    }}
                    className="w-28 shrink-0 px-2 py-1 rounded bg-wb-panel border border-wb-border text-wb-accent-text font-medium"
                  >
                    {!isKnownStat && (
                      <option value={row.stat}>
                        {EQUIPMENT_STAT_DISPLAY_LABELS[row.stat]?.zh ?? row.stat}
                      </option>
                    )}
                    {selectableStats.map((stat) => (
                      <option key={stat} value={stat}>
                        {EQUIPMENT_STAT_DISPLAY_LABELS[stat]?.zh ?? stat}
                      </option>
                    ))}
                  </select>

                  <select
                    value={row.op}
                    onChange={(e) => {
                      const nextOp: 'add' | 'sub' = e.target.value === 'sub' ? 'sub' : 'add';
                      const next = rows.map((item, i) =>
                        i === idx ? { ...item, op: nextOp } : item
                      );
                      onChange(next);
                    }}
                    className={`w-20 shrink-0 px-2 py-1 rounded bg-wb-panel border border-wb-border font-medium ${
                      row.op === 'sub' ? 'text-wb-danger-text' : 'text-wb-ok-text'
                    }`}
                  >
                    <option value="add">增加</option>
                    <option value="sub">减少</option>
                  </select>

                  {levels.map((val, lvlIdx) => (
                    <input
                      key={lvlIdx}
                      type="text"
                      value={val}
                      placeholder={`+${lvlIdx + 1}`}
                      title={`+${lvlIdx + 1} 级加成`}
                      onChange={(e) => {
                        const clean = sanitizeStatMagnitudeInput(e.target.value);
                        const nextLevels = levels.map((lv, li) => (li === lvlIdx ? clean : lv));
                        const next = rows.map((item, i) =>
                          i === idx ? { ...item, levels: nextLevels } : item
                        );
                        onChange(next);
                      }}
                      className="w-20 shrink-0 px-2 py-1 rounded bg-wb-panel border border-wb-border text-wb-ink font-mono-tabular text-center focus:outline-none focus:border-wb-accent-border"
                    />
                  ))}

                  <button
                    type="button"
                    onClick={() => onChange(rows.filter((_, i) => i !== idx))}
                    title="移除该锻造加成条目"
                    className="p-1 text-wb-dim hover:text-wb-danger-text cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};


