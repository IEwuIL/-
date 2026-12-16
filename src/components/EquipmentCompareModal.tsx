import React, { useMemo } from 'react';
import { Scale, X } from 'lucide-react';
import {
  buildProjectIdIndex,
  CthulhuAbyssProject,
  EquipmentRecord,
  getEquippableActorsForEquipment,
} from '../workbench';
import { EQUIPMENT_STAT_DISPLAY_LABELS } from './DatabaseFieldWidgets';

interface EquipmentCompareModalProps {
  open: boolean;
  equipments: EquipmentRecord[];
  project: CthulhuAbyssProject;
  onClose: () => void;
}

export const EquipmentCompareModal: React.FC<EquipmentCompareModalProps> = ({
  open,
  equipments,
  project,
  onClose,
}) => {
  const idIndex = useMemo(() => buildProjectIdIndex(project), [project]);

  const statKeys = useMemo(() => {
    const keys = new Set<string>();
    equipments.forEach((eq) => {
      if (eq.base_stats && typeof eq.base_stats === 'object') {
        Object.keys(eq.base_stats).forEach((k) => keys.add(k));
      }
    });
    return Array.from(keys);
  }, [equipments]);

  if (!open) return null;

  const resolveName = (id: string) => {
    const hit = idIndex.databaseRecordsById.get(id);
    return hit ? `${hit.record.name || hit.record.id} (${id})` : `${id} [缺失]`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-wb-backdrop p-4">
      <div className="w-full max-w-6xl max-h-[90vh] flex flex-col rounded-xl border border-wb-border-strong bg-wb-panel shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-wb-border bg-wb-bar shrink-0">
          <div className="flex items-center gap-2.5">
            <Scale className="w-4 h-4 text-wb-accent-text" />
            <div>
              <h3 className="text-sm font-semibold text-wb-ink-strong">
                装备属性与配方横向对比（{equipments.length} 件）
              </h3>
              <p className="text-[11px] text-wb-muted">
                对比基础属性、特殊效果、锻造材料与可装备角色范围；未填字段显示待定，不做自动补值。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-wb-muted hover:text-wb-ink-strong hover:bg-wb-hover-strong cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-5">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-wb-border text-wb-ink-3">
                <th className="py-2.5 px-3 w-40 bg-wb-well">对比维度</th>
                {equipments.map((eq) => (
                  <th key={eq.id} className="py-2.5 px-3 min-w-[200px] bg-wb-well">
                    <div className="font-semibold text-wb-ink-strong">{eq.name || '未命名装备'}</div>
                    <div className="text-[11px] font-mono-tabular text-wb-accent-text font-normal">
                      {eq.id} {eq.name_en ? `· ${eq.name_en}` : ''}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-wb-border-subtle text-wb-ink-2">
              <tr>
                <td className="py-2 px-3 text-wb-muted">类别 / 部位</td>
                {equipments.map((eq) => (
                  <td key={eq.id} className="py-2 px-3">
                    {eq.equipment_kind || '待定'} / {eq.slot || '待定'}
                    {eq.weapon_type ? ` (${eq.weapon_type})` : ''}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-3 text-wb-muted">稀有度</td>
                {equipments.map((eq) => (
                  <td key={eq.id} className="py-2 px-3">
                    {eq.rarity || <span className="text-wb-dim">待定</span>}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-3 text-wb-muted">锻造成本</td>
                {equipments.map((eq) => (
                  <td key={eq.id} className="py-2 px-3 font-mono-tabular">
                    {eq.craft_cost !== undefined && eq.craft_cost !== null && eq.craft_cost !== ''
                      ? String(eq.craft_cost)
                      : <span className="text-wb-dim">待定</span>}
                  </td>
                ))}
              </tr>

              {statKeys.length === 0 ? (
                <tr>
                  <td className="py-2 px-3 text-wb-muted">基础属性 (Base_Stats)</td>
                  <td colSpan={equipments.length} className="py-2 px-3 text-wb-dim">
                    所选装备暂未配置基础属性 (base_stats) 键
                  </td>
                </tr>
              ) : (
                statKeys.map((sk) => {
                  const numericVals = equipments
                    .map((eq) => eq.base_stats?.[sk])
                    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
                  const maxVal = numericVals.length > 0 ? Math.max(...numericVals) : null;
                  return (
                    <tr key={sk}>
                      <td className="py-2 px-3 text-wb-muted font-mono-tabular">
                        属性 · {EQUIPMENT_STAT_DISPLAY_LABELS[sk]?.full ?? sk}
                      </td>
                      {equipments.map((eq) => {
                        const val = eq.base_stats?.[sk];
                        const isBest = typeof val === 'number' && maxVal !== null && numericVals.length > 1 && val === maxVal;
                        return (
                          <td
                            key={eq.id}
                            className={`py-2 px-3 font-mono-tabular ${
                              isBest ? 'text-wb-ok-text font-semibold' : ''
                            }`}
                          >
                            {val !== undefined && val !== null && val !== '' ? (
                              String(val)
                            ) : (
                              <span className="text-wb-dim">待定</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}

              <tr>
                <td className="py-2 px-3 text-wb-muted align-top">特殊效果</td>
                {equipments.map((eq) => (
                  <td key={eq.id} className="py-2 px-3 align-top space-y-1">
                    {!eq.special_effects || eq.special_effects.length === 0 ? (
                      <span className="text-wb-dim">无 / 待定</span>
                    ) : (
                      eq.special_effects.map((ef, idx) => (
                        <div key={idx} className="text-[11px] bg-wb-well border border-wb-border-subtle rounded px-2 py-1">
                          <div className="text-wb-accent-text font-medium">
                            {ef.effect_type || '未分类'} {ef.status === 'tbd' ? '· 待定' : ''}
                          </div>
                          <div className="text-wb-ink-3">{ef.summary || '待补充说明'}</div>
                        </div>
                      ))
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2 px-3 text-wb-muted align-top">锻造材料引用</td>
                {equipments.map((eq) => {
                  const mats = eq.craft_materials ?? [];
                  const legacyIds = eq.craft_material_ids ?? [];
                  return (
                    <td key={eq.id} className="py-2 px-3 align-top space-y-1">
                      {mats.length > 0 ? (
                        mats.map((m, idx) => (
                          <div key={idx} className="text-[11px] font-mono-tabular">
                            {resolveName(m.material_id)} × {m.quantity ?? '待定'}
                          </div>
                        ))
                      ) : legacyIds.length > 0 ? (
                        legacyIds.map((mid) => (
                          <div key={mid} className="text-[11px] font-mono-tabular">
                            {resolveName(mid)}
                          </div>
                        ))
                      ) : (
                        <span className="text-wb-dim">无</span>
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-2 px-3 text-wb-muted align-top">可装备角色</td>
                {equipments.map((eq) => {
                  const actors = getEquippableActorsForEquipment(project, eq);
                  return (
                    <td key={eq.id} className="py-2 px-3 align-top space-y-1 text-[11px]">
                      <div>
                        <span className="text-wb-muted">角色：</span>
                        {actors.characters.length > 0
                          ? actors.characters.map((c) => c.name || c.id).join('、')
                          : '无匹配'}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-2 px-3 text-wb-muted align-top">装备来源</td>
                {equipments.map((eq) => (
                  <td key={eq.id} className="py-2 px-3 align-top text-[11px]">
                    {eq.sources && eq.sources.length > 0 ? (
                      eq.sources.join('；')
                    ) : (
                      <span className="text-wb-dim">待定</span>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
