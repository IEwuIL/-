import React, { useMemo } from 'react';
import { Scale, X } from 'lucide-react';
import {
  buildProjectIdIndex,
  CthulhuAbyssProject,
  EquipmentRecord,
  getEquippableActorsForEquipment,
} from '../workbench';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-6xl max-h-[90vh] flex flex-col rounded-xl border border-white/15 bg-[#111622] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#0d111a] shrink-0">
          <div className="flex items-center gap-2.5">
            <Scale className="w-4 h-4 text-amber-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                装备属性与配方横向对比（{equipments.length} 件）
              </h3>
              <p className="text-[11px] text-slate-400">
                对比基础属性、特殊效果、锻造材料与可装备职业/角色范围；未填字段显示待定，不做自动补值。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-5">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/12 text-slate-300">
                <th className="py-2.5 px-3 w-40 bg-[#0a0d14]">对比维度</th>
                {equipments.map((eq) => (
                  <th key={eq.id} className="py-2.5 px-3 min-w-[200px] bg-[#0a0d14]">
                    <div className="font-semibold text-white">{eq.name || '未命名装备'}</div>
                    <div className="text-[11px] font-mono-tabular text-amber-300 font-normal">
                      {eq.id} {eq.name_en ? `· ${eq.name_en}` : ''}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-slate-200">
              <tr>
                <td className="py-2 px-3 text-slate-400">类别 / 部位</td>
                {equipments.map((eq) => (
                  <td key={eq.id} className="py-2 px-3">
                    {eq.equipment_kind || '待定'} / {eq.slot || '待定'}
                    {eq.weapon_type ? ` (${eq.weapon_type})` : ''}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-400">稀有度</td>
                {equipments.map((eq) => (
                  <td key={eq.id} className="py-2 px-3">
                    {eq.rarity || <span className="text-slate-500">待定</span>}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-400">锻造成本</td>
                {equipments.map((eq) => (
                  <td key={eq.id} className="py-2 px-3 font-mono-tabular">
                    {eq.craft_cost !== undefined && eq.craft_cost !== null && eq.craft_cost !== ''
                      ? String(eq.craft_cost)
                      : <span className="text-slate-500">待定</span>}
                  </td>
                ))}
              </tr>

              {statKeys.length === 0 ? (
                <tr>
                  <td className="py-2 px-3 text-slate-400">基础属性</td>
                  <td colSpan={equipments.length} className="py-2 px-3 text-slate-500">
                    所选装备暂未配置 base_stats 属性键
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
                      <td className="py-2 px-3 text-slate-400 font-mono-tabular">属性 · {sk}</td>
                      {equipments.map((eq) => {
                        const val = eq.base_stats?.[sk];
                        const isBest = typeof val === 'number' && maxVal !== null && numericVals.length > 1 && val === maxVal;
                        return (
                          <td
                            key={eq.id}
                            className={`py-2 px-3 font-mono-tabular ${
                              isBest ? 'text-emerald-300 font-semibold' : ''
                            }`}
                          >
                            {val !== undefined && val !== null && val !== '' ? (
                              String(val)
                            ) : (
                              <span className="text-slate-500">待定</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}

              <tr>
                <td className="py-2 px-3 text-slate-400 align-top">特殊效果</td>
                {equipments.map((eq) => (
                  <td key={eq.id} className="py-2 px-3 align-top space-y-1">
                    {!eq.special_effects || eq.special_effects.length === 0 ? (
                      <span className="text-slate-500">无 / 待定</span>
                    ) : (
                      eq.special_effects.map((ef, idx) => (
                        <div key={idx} className="text-[11px] bg-[#0a0d14] border border-white/8 rounded px-2 py-1">
                          <div className="text-amber-300 font-medium">
                            {ef.effect_type || '未分类'} {ef.status === 'tbd' ? '· 待定' : ''}
                          </div>
                          <div className="text-slate-300">{ef.summary || '待补充说明'}</div>
                        </div>
                      ))
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2 px-3 text-slate-400 align-top">锻造材料引用</td>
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
                        <span className="text-slate-500">无</span>
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-2 px-3 text-slate-400 align-top">可装备职业与角色</td>
                {equipments.map((eq) => {
                  const actors = getEquippableActorsForEquipment(project, eq);
                  return (
                    <td key={eq.id} className="py-2 px-3 align-top space-y-1 text-[11px]">
                      <div>
                        <span className="text-slate-400">职业：</span>
                        {actors.classes.length > 0
                          ? actors.classes.map((c) => c.name || c.id).join('、')
                          : '无匹配或未限制'}
                      </div>
                      <div>
                        <span className="text-slate-400">角色：</span>
                        {actors.characters.length > 0
                          ? actors.characters.map((c) => c.name || c.id).join('、')
                          : '无匹配'}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-2 px-3 text-slate-400 align-top">装备来源</td>
                {equipments.map((eq) => (
                  <td key={eq.id} className="py-2 px-3 align-top text-[11px]">
                    {eq.sources && eq.sources.length > 0 ? (
                      eq.sources.join('；')
                    ) : (
                      <span className="text-slate-500">待定</span>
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
