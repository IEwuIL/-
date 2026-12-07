import React, { useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from 'lucide-react';
import {
  buildProjectIdIndex,
  CthulhuAbyssProject,
  DATABASE_COLLECTIONS,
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
      <span className="text-slate-400 flex items-center justify-between gap-2">
        <span>{label}</span>
        {display === '' && <span className="text-[10px] text-amber-400/80">待定</span>}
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
        className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100 font-mono-tabular focus:outline-none focus:border-amber-400"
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
      <div className="text-slate-400">{label}</div>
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
          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100 focus:outline-none focus:border-amber-400"
        />
        <button
          type="button"
          onClick={commitDraft}
          className="px-2.5 py-1.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer whitespace-nowrap"
        >
          添加
        </button>
      </div>
      {list.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {list.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0a0d14] border border-white/12 text-[11px] text-slate-200"
            >
              <span>{item}</span>
              <button
                type="button"
                onClick={() => onChange(list.filter((x) => x !== item))}
                className="text-slate-400 hover:text-rose-400 cursor-pointer"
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
        <div className="flex items-center justify-between text-slate-400">
          <span>{label}</span>
          {hit && onJumpToEntity && (
            <button
              type="button"
              onClick={() => onJumpToEntity(hit.collection, hit.record.id)}
              className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200 cursor-pointer"
            >
              <span>跳转查看</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
        </div>
        <select
          value={strVal}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border text-slate-100 ${
            isMissing ? 'border-rose-500/60' : 'border-white/12'
          }`}
        >
          <option value="">（待定 / 未引用）</option>
          {isMissing && (
            <option value={strVal}>
              {strVal} [缺失引用 - 请重新选择或清理]
            </option>
          )}
          {candidates.map(({ collection, record }) => (
            <option key={record.id} value={record.id}>
              [{colLabelMap.get(collection)}] {record.name || '未命名'} ({record.id})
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
      <div className="text-slate-400">{label}</div>
      <div className="flex gap-1.5">
        <select
          value={selectedToAdd}
          onChange={(e) => setSelectedToAdd(e.target.value)}
          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
        >
          <option value="">
            {availableToAdd.length > 0 ? '选择要关联的对象...' : '暂无更多可选对象'}
          </option>
          {availableToAdd.map(({ collection, record }) => (
            <option key={record.id} value={record.id}>
              [{colLabelMap.get(collection)}] {record.name || '未命名'} ({record.id})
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
          className="px-2.5 py-1.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-200 cursor-pointer whitespace-nowrap"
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
                    ? 'bg-[#0a0d14] border-white/12 text-slate-200'
                    : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                }`}
              >
                {hit && onJumpToEntity ? (
                  <button
                    type="button"
                    onClick={() => onJumpToEntity(hit.collection, hit.record.id)}
                    className="hover:text-amber-300 cursor-pointer text-left"
                  >
                    {hit.record.name || hit.record.id}{' '}
                    <span className="font-mono-tabular text-slate-400">({id})</span>
                  </button>
                ) : (
                  <span>
                    {hit ? `${hit.record.name || hit.record.id} (${id})` : `${id} [缺失]`}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onChange(arrVal.filter((x) => x !== id))}
                  className="text-slate-400 hover:text-rose-400 cursor-pointer"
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
      <div className="text-slate-400">{label}</div>
      <div className="flex gap-1.5">
        <select
          value={pick}
          onChange={(e) => setPick(e.target.value)}
          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0a0d14] border border-white/12 text-slate-100"
        >
          <option value="">选择楼层关联...</option>
          {available.map((fl) => (
            <option key={fl.floor_id} value={fl.floor_id}>
              {String(fl.floor_level).padStart(2, '0')}层 · {fl.floor_name} ({fl.floor_id})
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
          className="px-2.5 py-1.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-200 cursor-pointer whitespace-nowrap"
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
                    ? 'bg-[#0a0d14] border-white/12 text-slate-200'
                    : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                }`}
              >
                <span>{fl ? `${String(fl.floor_level).padStart(2, '0')}层 (${fid})` : `${fid} [缺失楼层]`}</span>
                <button
                  type="button"
                  onClick={() => onChange(arrVal.filter((x) => x !== fid))}
                  className="text-slate-400 hover:text-rose-400 cursor-pointer"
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
        <span className="text-slate-300 font-medium">{title}</span>
        {presetKeys && presetKeys.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {presetKeys
              .filter((pk) => !(pk.key in obj))
              .map((pk) => (
                <button
                  key={pk.key}
                  type="button"
                  onClick={() => onChange({ ...obj, [pk.key]: null })}
                  className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-[11px] text-slate-300 cursor-pointer"
                >
                  + {pk.label}
                </button>
              ))}
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="text-[11px] text-slate-500">{emptyHint}</div>
      ) : (
        <div className="space-y-1.5">
          {entries.map(([k, v]) => (
            <div key={k} className="flex items-center gap-1.5">
              <span className="w-28 shrink-0 font-mono-tabular text-[11px] text-amber-300 truncate" title={k}>
                {k}
              </span>
              <input
                type="text"
                value={formatVal(v)}
                placeholder="待定"
                onChange={(e) => onChange({ ...obj, [k]: parseInputValue(e.target.value) })}
                className="flex-1 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-slate-100 font-mono-tabular"
              />
              <button
                type="button"
                onClick={() => {
                  const next = { ...obj };
                  delete next[k];
                  onChange(next);
                }}
                className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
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
          className="w-32 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-slate-100 font-mono-tabular"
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
          className="flex-1 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-slate-100 font-mono-tabular"
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={!newKey.trim()}
          className="flex items-center gap-1 px-2.5 py-1 rounded border border-white/12 bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-200 cursor-pointer whitespace-nowrap"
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
  '命中',
  '闪避',
  '速度',
  '元素',
] as const;

const LEGACY_STAT_KEY_ALIAS: Record<string, string> = {
  hp: 'hp',
  pp: 'pp',
  atk: '物攻',
  patk: '物攻',
  physical_attack: '物攻',
  def: '物防',
  pdef: '物防',
  physical_defense: '物防',
  matk: '魔攻',
  magic_attack: '魔攻',
  mdef: '魔防',
  magic_defense: '魔防',
  accuracy: '命中',
  evasion: '闪避',
  speed: '速度',
  element: '元素',
};

function sanitizeStatMagnitudeInput(raw: string): string {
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

function modifiersFromLegacyBaseStats(
  baseStats: Record<string, number | string | null> | undefined
): EquipmentStatModifier[] {
  if (!baseStats || typeof baseStats !== 'object') return [];
  const rows: EquipmentStatModifier[] = [];
  for (const [rawKey, rawVal] of Object.entries(baseStats)) {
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
  onChange: (
    nextModifiers: EquipmentStatModifier[],
    nextBaseStats: Record<string, number | string | null>
  ) => void;
}

export const EquipmentBaseStatsEditor: React.FC<EquipmentBaseStatsEditorProps> = ({
  title = '基础属性加成 (base_stats)',
  modifiers,
  legacyBaseStats,
  onChange,
}) => {
  const [newStat, setNewStat] = useState<string>('物攻');
  const [newOp, setNewOp] = useState<'add' | 'sub'>('add');
  const [newValue, setNewValue] = useState<string>('');

  const rows: EquipmentStatModifier[] = Array.isArray(modifiers)
    ? modifiers
    : modifiersFromLegacyBaseStats(legacyBaseStats);

  const commitRows = (nextRows: EquipmentStatModifier[]) => {
    onChange(nextRows, summarizeModifiersToBaseStats(nextRows));
  };

  const handleQuickAddStat = (stat: string) => {
    commitRows([...rows, { stat, op: 'add', value: '' }]);
  };

  const handleAddRow = () => {
    const cleanVal = sanitizeStatMagnitudeInput(newValue);
    commitRows([
      ...rows,
      {
        stat: newStat,
        op: newOp,
        value: cleanVal === '%' ? '' : cleanVal,
      },
    ]);
    setNewValue('');
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    const [picked] = next.splice(index, 1);
    next.splice(target, 0, picked);
    commitRows(next);
  };

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-slate-300 font-medium">{title}</span>
        <div className="flex flex-wrap gap-1">
          {EQUIPMENT_STAT_OPTIONS.map((stat) => (
            <button
              key={stat}
              type="button"
              onClick={() => handleQuickAddStat(stat)}
              title={`追加一条「${stat}」属性修正（支持同属性重复叠加）`}
              className="px-2 py-0.5 rounded bg-white/5 hover:bg-amber-500/20 hover:text-amber-200 border border-white/10 text-[11px] text-slate-200 cursor-pointer"
            >
              {stat}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="text-[11px] text-slate-500 py-1">
          暂无属性条目，可点击上方属性标签快速追加，或在下方选择属性、增减方向与数值/百分比后添加。
        </div>
      ) : (
        <div className="space-y-1.5">
          {rows.map((row, idx) => {
            const isKnownStat = (EQUIPMENT_STAT_OPTIONS as readonly string[]).includes(row.stat);
            return (
              <div
                key={`${idx}-${row.stat}`}
                className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 p-1.5 rounded-lg bg-[#0a0d14] border border-white/10"
              >
                <span className="w-6 text-center font-mono-tabular text-[11px] text-slate-400 shrink-0">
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
                  className="w-24 shrink-0 px-2 py-1 rounded bg-[#111622] border border-white/12 text-amber-300 font-medium"
                >
                  {!isKnownStat && <option value={row.stat}>{row.stat}</option>}
                  {EQUIPMENT_STAT_OPTIONS.map((stat) => (
                    <option key={stat} value={stat}>
                      {stat}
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
                  className={`w-20 shrink-0 px-2 py-1 rounded bg-[#111622] border border-white/12 font-medium ${
                    row.op === 'sub' ? 'text-rose-300' : 'text-emerald-300'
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
                  className="flex-1 min-w-[110px] px-2 py-1 rounded bg-[#111622] border border-white/12 text-slate-100 font-mono-tabular focus:outline-none focus:border-amber-400"
                />

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    title="上移（提前计算顺序）"
                    className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === rows.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    title="下移（延后计算顺序）"
                    className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => commitRows(rows.filter((_, i) => i !== idx))}
                    title="移除该属性条目"
                    className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3-input add row: 新建属性键名 + 正负(增加/减少) + 值 */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 pt-1">
        <select
          value={newStat}
          onChange={(e) => setNewStat(e.target.value)}
          aria-label="新建属性键名"
          className="w-28 shrink-0 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-amber-300"
        >
          {EQUIPMENT_STAT_OPTIONS.map((stat) => (
            <option key={stat} value={stat}>
              {stat}
            </option>
          ))}
        </select>

        <select
          value={newOp}
          onChange={(e) => setNewOp(e.target.value === 'sub' ? 'sub' : 'add')}
          aria-label="正负"
          className={`w-20 shrink-0 px-2 py-1 rounded bg-[#0a0d14] border border-white/12 ${
            newOp === 'sub' ? 'text-rose-300' : 'text-emerald-300'
          }`}
        >
          <option value="add">增加</option>
          <option value="sub">减少</option>
        </select>

        <input
          type="text"
          value={newValue}
          placeholder="自然数或百分比（如 45 或 5%）"
          onChange={(e) => setNewValue(sanitizeStatMagnitudeInput(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddRow();
            }
          }}
          className="flex-1 min-w-[130px] px-2 py-1 rounded bg-[#0a0d14] border border-white/12 text-slate-100 font-mono-tabular focus:outline-none focus:border-amber-400"
        />

        <button
          type="button"
          onClick={handleAddRow}
          className="flex items-center gap-1 px-2.5 py-1 rounded border border-white/12 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3 h-3" />
          <span>添加</span>
        </button>
      </div>

      <p className="text-[11px] text-slate-400 leading-relaxed bg-[#0a0d14]/70 border border-white/8 rounded px-2.5 py-1.5">
        计算顺序提示：数值的改变顺序是谁在前面，先算谁；同一属性支持重复添加多条（例如先「物攻 增加 35」，再「物攻 增加 5%」，则先 +35 后再按 +5% 结算）。
      </p>
    </div>
  );
};

