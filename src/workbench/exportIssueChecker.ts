import { formatFloorTag } from '../schema/defaultProject';
import { validateMagicTowerProject, ValidationIssue } from '../schema/validationEngine';
import { exportWorkbenchToCaContract } from './caContractCodec';
import { DATABASE_COLLECTIONS } from './idRegistry';
import { validateWorkbenchProject } from './projectValidator';
import { CthulhuAbyssProject, WorkbenchRecordBase } from './types';

export interface ProjectExportIssue {
  id: string;
  severity: 'error' | 'warning';
  summary: string;
}

const STANDARD_FLOOR_ID_REGEX = /^[a-z][a-z0-9_]*$/;

function simplifyMapTopologyIssue(floorTag: string, mi: ValidationIssue): string {
  if (mi.id === 'missing_down_stairs') return `${floorTag} 缺少下楼楼梯（入口）`;
  if (mi.id === 'missing_up_stairs') return `${floorTag} 缺少上楼楼梯（出口）`;
  if (mi.id === 'unreachable_up_stairs') return `${floorTag} 从入口无法到达上楼楼梯`;
  if (mi.id === 'disconnected_zones') {
    const m = /共有\s*(\d+)\s*个/.exec(mi.detail);
    return m
      ? `${floorTag} 存在 ${m[1]} 个不可达区域格（未连通也未标记隔离）`
      : `${floorTag} 存在与主路径不连通的区域`;
  }
  if (mi.id === 'open_perimeter') {
    return `${floorTag} 外围边界未完全封墙（共 ${mi.cells.length > 0 ? `${mi.cells.length}+` : ''} 处缺口）`;
  }
  if (mi.id === 'overlapping_resources') return `${floorTag} 存在同格资源点重叠`;
  if (mi.id === 'self_loop_stairs') return `${floorTag} 楼梯错误指向自身所在格`;
  if (mi.id === 'nonexistent_stair_floor') return `${floorTag} 楼梯指向了不存在的楼层`;
  if (mi.id === 'invalid_stair_target') return `${floorTag} 楼梯目标楼层或落点坐标无效`;
  if (mi.id === 'cross_floor_stair_wall') return `${floorTag} 跨层楼梯在目标层的落点为墙壁`;
  if (mi.id === 'dangling_db_references') return `${floorTag} 存在引用了已删除数据库对象的格子`;
  if (mi.id === 'mismatched_db_references') return `${floorTag} 存在对象类型与绑定数据库不匹配的格子`;
  if (mi.id === 'unknown_brushes') return `${floorTag} 存在未定义实体的无效格子`;
  return `${floorTag} ${mi.title}`;
}

/**
 * 汇总当前项目在逻辑自洽性与数据完整性方面的全部问题，生成编号清单用的简易描述。
 * 用于导出前弹窗提醒（绝不阻止用户强制导出）。
 */
export function collectProjectExportIssues(
  project: CthulhuAbyssProject,
  options?: { includeCaContractCheck?: boolean }
): ProjectExportIssue[] {
  const issues: ProjectExportIssue[] = [];
  const seenSummaries = new Set<string>();

  const pushIssue = (id: string, severity: 'error' | 'warning', rawSummary: string) => {
    const summary = rawSummary.trim();
    if (!summary || seenSummaries.has(summary)) return;
    seenSummaries.add(summary);
    issues.push({ id, severity, summary });
  };

  // 1. 基础项目信息与楼层 ID 规范
  if (!project.meta?.project_id?.trim()) {
    pushIssue('meta_project_id', 'error', '缺少项目标识符 (project_id)');
  }
  if (!project.meta?.name?.trim()) {
    pushIssue('meta_name', 'warning', '尚未填写项目名称');
  }

  const floorIdCounts = new Map<string, number>();
  (project.map?.floors ?? []).forEach((fl) => {
    const trimmed = (fl.floor_id ?? '').trim();
    if (trimmed) floorIdCounts.set(trimmed, (floorIdCounts.get(trimmed) ?? 0) + 1);
  });

  (project.map?.floors ?? []).forEach((fl, idx) => {
    const tag = formatFloorTag(fl.floor_level);
    const raw = fl.floor_id ?? '';
    const trimmed = raw.trim();
    if (!trimmed) {
      pushIssue(`floor_id_empty_${idx}`, 'error', `${tag} 未填写楼层 ID (floor_id)`);
    } else if ((floorIdCounts.get(trimmed) ?? 0) > 1) {
      pushIssue(
        `floor_id_dup_${trimmed}`,
        'error',
        `存在重复的楼层 ID「${trimmed}」`
      );
    } else if (!STANDARD_FLOOR_ID_REGEX.test(raw)) {
      pushIssue(
        `floor_id_fmt_${idx}`,
        'warning',
        `${tag} 楼层 ID「${raw}」格式不规范（建议使用如 floor_01）`
      );
    }
  });

  // 2. 数据库与跨表引用校验
  const wbReport = validateWorkbenchProject(project, { includeMapTopology: false });
  const skipWbIds = new Set([
    'missing_meta_project_id',
    'missing_meta_name',
  ]);
  for (const wi of wbReport.issues) {
    if (skipWbIds.has(wi.id)) continue;
    if (
      wi.id.startsWith('missing_floor_id_') ||
      wi.id.startsWith('duplicate_floor_id_')
    ) {
      continue;
    }

    if (wi.severity === 'error' || wi.severity === 'warning') {
      pushIssue(`wb_${wi.id}`, wi.severity, wi.title);
    } else if (wi.id.startsWith('draft_name_')) {
      // 缺省名称属于明显的数据缺损，纳入简易提醒
      pushIssue(`wb_${wi.id}`, 'warning', wi.title.replace(/^\[未完成设计草稿\]\s*/, '数据缺损：'));
    }
  }

  // 3. 数据库关键业务字段缺损检查（如未命名/未配置敌人的遭遇、未填数值的自定义怪物等）
  const colLabelMap = new Map(DATABASE_COLLECTIONS.map((c) => [c.key, c.label]));
  for (const desc of DATABASE_COLLECTIONS) {
    const list = project.databases?.[desc.key];
    if (!Array.isArray(list)) continue;
    list.forEach((rec) => {
      if (!rec || typeof rec !== 'object') return;
      const typed = rec as WorkbenchRecordBase;
      const label = typed.name?.trim() || typed.id || desc.label;

      if (desc.key === 'monsters') {
        const m = rec as { hp?: unknown; atk?: unknown; hp_grade?: unknown; patk_grade?: unknown };
        const hasNums = typeof m.hp === 'number' && typeof m.atk === 'number';
        const hasGrades = typeof m.hp_grade === 'number' && typeof m.patk_grade === 'number';
        if (!hasNums && !hasGrades) {
          pushIssue(
            `mon_stats_${typed.id}`,
            'warning',
            `${colLabelMap.get('monsters') || '怪物'}「${label}」缺少战斗数值（HP/攻击）`
          );
        }
      } else if (desc.key === 'encounters') {
        const enc = rec as { enemy_slots?: Array<{ monster_id?: string }> };
        const hasEnemies = Array.isArray(enc.enemy_slots) && enc.enemy_slots.some((s) => Boolean(s?.monster_id));
        if (!hasEnemies) {
          pushIssue(
            `enc_empty_${typed.id}`,
            'warning',
            `战斗遭遇「${label}」尚未配置敌方怪物`
          );
        }
      }
    });
  }

  // 4. 全塔各楼层地图拓扑与玩法自洽检查
  const legacyView = {
    project_format_version: '1.1.0',
    project_id: project.meta?.project_id || 'cthulhu_abyss',
    map_version: project.map?.map_version || '1.0.0',
    active_floor_id: project.map?.active_floor_id || project.map?.floors?.[0]?.floor_id || 'floor_01',
    brushes: project.map?.brushes ?? [],
    floors: project.map?.floors ?? [],
    updated_at: project.meta?.updated_at ?? '',
  };

  for (const fl of project.map?.floors ?? []) {
    const tag = formatFloorTag(fl.floor_level);
    if (fl._contract_placeholder) {
      pushIssue(
        `placeholder_${fl.floor_id}`,
        'warning',
        `${tag} 仍为契约空白占位层（尚未规划房间、楼梯与怪物分布）`
      );
      continue;
    }

    const floorReport = validateMagicTowerProject(legacyView, fl.floor_id, project.databases);
    for (const mi of floorReport.issues) {
      if (mi.severity === 'info') continue;
      if (mi.id === 'duplicate_floor_ids' || mi.id === 'duplicate_floor_levels' || mi.id === 'duplicate_brush_ids') {
        pushIssue(`global_${mi.id}`, mi.severity, mi.title);
        continue;
      }
      pushIssue(
        `map_${fl.floor_id}_${mi.id}`,
        mi.severity,
        simplifyMapTopologyIssue(tag, mi)
      );
    }
  }

  // 5. CA 数据契约一致性检查（按需或当项目关联 CA 契约时）
  if (options?.includeCaContractCheck || project.ca_contract) {
    try {
      const caRes = exportWorkbenchToCaContract(project);
      caRes.validation.errors.forEach((err, i) => {
        pushIssue(`ca_err_${i}_${err.code}`, 'error', `CA契约异常：${err.message}`);
      });
      caRes.validation.warnings.forEach((warn, i) => {
        pushIssue(`ca_warn_${i}_${warn.code}`, 'warning', `CA契约提示：${warn.message}`);
      });
    } catch {
      // ignore unexpected codec errors
    }
  }

  return issues;
}
