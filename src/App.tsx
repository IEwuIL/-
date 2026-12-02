/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  getActiveFloor,
  MagicTowerProjectSource,
  sanitizeIdentifier,
} from './schema/magicTowerSchema';
import {
  addFloorRelative,
  buildRuntimeExport,
  createDefaultProject,
  deleteFloor,
  duplicateActiveFloor,
  formatFloorTag,
  parseProjectSourceFile,
  resizeFloorGrid,
  updateFloorInProject,
} from './schema/defaultProject';
import { validateMagicTowerProject } from './schema/validationEngine';
import { MagicTowerViewport } from './components/MagicTowerViewport';
import { ReferenceBlueprintView } from './components/ReferenceBlueprintView';
import { GridEditorView } from './components/GridEditorView';
import { GodotExportView } from './components/GodotExportView';
import { SchemaContractView } from './components/SchemaContractView';
import { createDungeonTextures } from './three/proceduralTextures';
import { buildMagicTowerFromProject, exportProjectRootToGLB } from './three/magicTowerBuilder';

type WorkspaceTab = 'editor' | 'viewport3d' | 'schema' | 'godot' | 'reference';

const STORAGE_KEY = 'magic_tower_editor_project_v1';

function loadInitialProject(): MagicTowerProjectSource {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      return parseProjectSourceFile(saved);
    }
  } catch {
    // Fallback to default 30x30 project
  }
  return createDefaultProject();
}

function triggerJsonDownload(filename: string, jsonText: string) {
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('editor');
  const [project, setProject] = useState<MagicTowerProjectSource>(() => loadInitialProject());
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const sceneRootRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Ignore storage quota errors
    }
  }, [project]);

  const activeFloor = getActiveFloor(project);
  const validation = useMemo(
    () => validateMagicTowerProject(project, activeFloor.floor_id),
    [project, activeFloor.floor_id]
  );

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 4200);
  };

  const handleSelectFloor = (floorId: string) => {
    setProject((prev) => ({
      ...prev,
      active_floor_id: floorId,
      updated_at: new Date().toISOString(),
    }));
  };

  const handleAddFloor = (direction: 'above' | 'below') => {
    setProject((prev) => {
      const next = addFloorRelative(prev, direction);
      const created = getActiveFloor(next);
      showNotice(
        `已在${direction === 'above' ? '上方' : '下方'}新增楼层 ${formatFloorTag(created.floor_level)}（${created.floor_name}）`
      );
      return next;
    });
  };

  const handleDuplicateFloor = () => {
    setProject((prev) => {
      const next = duplicateActiveFloor(prev);
      const created = getActiveFloor(next);
      showNotice(`已复制生成新楼层 ${formatFloorTag(created.floor_level)}（${created.floor_name}）`);
      return next;
    });
  };

  const handleDeleteFloor = (floorId: string) => {
    setProject((prev) => {
      if (prev.floors.length <= 1) {
        showNotice('至少需保留 1 个楼层，无法继续删除');
        return prev;
      }
      const next = deleteFloor(prev, floorId);
      showNotice('已删除选中楼层并切换至相邻楼层');
      return next;
    });
  };

  const handleResizeGrid = (
    floorId: string,
    rows: number,
    cols: number,
    sealPerimeter: boolean
  ) => {
    setProject((prev) => resizeFloorGrid(prev, floorId, rows, cols, sealPerimeter));
  };

  const handleTileSizeChange = (size: number) => {
    setProject((prev) =>
      updateFloorInProject(prev, getActiveFloor(prev).floor_id, (floor) => ({
        ...floor,
        grid: { ...floor.grid, tile_size_m: size },
      }))
    );
  };

  const handleResetProject = () => {
    const fresh = createDefaultProject();
    setProject(fresh);
    showNotice('已重置为默认 30×30 经典魔塔项目源文件');
  };

  const handleExportCurrentFloor = async () => {
    if (exporting) return;
    if (!validation.valid) {
      setActiveTab('godot');
      showNotice(`导出拦截：当前楼层存在 ${validation.errorCount} 项校验错误，请先查看校验详情`);
      return;
    }

    setExporting(true);
    try {
      const floor = getActiveFloor(project);
      const slug = sanitizeIdentifier(project.project_id || 'magic_tower');
      const baseName = `${slug}_${floor.floor_id}_${floor.grid.rows}x${floor.grid.cols}_v${project.map_version}`;

      if (sceneRootRef.current) {
        await exportProjectRootToGLB(sceneRootRef.current, `${baseName}.glb`);
      } else {
        const textures = createDungeonTextures(4);
        const built = buildMagicTowerFromProject(project, textures, floor.floor_id);
        try {
          await exportProjectRootToGLB(built.root, `${baseName}.glb`);
        } finally {
          built.dispose();
          textures.dispose();
        }
      }

      const { jsonText, fingerprint } = buildRuntimeExport(project, floor.floor_id);
      triggerJsonDownload(`${baseName}.runtime.json`, jsonText);

      showNotice(
        `已导出 ${formatFloorTag(floor.floor_level)} 的 .glb + .runtime.json（哈希 ${fingerprint}）`
      );
    } finally {
      setExporting(false);
    }
  };

  const handleExportAllFloors = async () => {
    if (exporting) return;
    const failedFloor = project.floors.find(
      (f) => !validateMagicTowerProject(project, f.floor_id).valid
    );
    if (failedFloor) {
      handleSelectFloor(failedFloor.floor_id);
      setActiveTab('godot');
      showNotice(
        `批量导出拦截：${formatFloorTag(failedFloor.floor_level)}（${failedFloor.floor_name}）存在校验错误`
      );
      return;
    }

    setExporting(true);
    const textures = createDungeonTextures(4);
    try {
      const slug = sanitizeIdentifier(project.project_id || 'magic_tower');
      for (const floor of project.floors) {
        const baseName = `${slug}_${floor.floor_id}_${floor.grid.rows}x${floor.grid.cols}_v${project.map_version}`;
        const built = buildMagicTowerFromProject(project, textures, floor.floor_id);
        try {
          await exportProjectRootToGLB(built.root, `${baseName}.glb`);
        } finally {
          built.dispose();
        }
        const { jsonText } = buildRuntimeExport(project, floor.floor_id);
        triggerJsonDownload(`${baseName}.runtime.json`, jsonText);
        await new Promise((resolve) => setTimeout(resolve, 180));
      }
      showNotice(`已批量导出全部 ${project.floors.length} 层地图的 .glb + .runtime.json`);
    } finally {
      textures.dispose();
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col w-full h-screen bg-[#0b0e14] text-slate-100 overflow-hidden">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="flex items-center justify-between gap-8 px-6 h-14 border-b border-white/10 bg-[#0d111a] shrink-0">
        <span className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          魔塔地图工坊
        </span>

        <nav className="flex items-center gap-6 text-sm font-medium overflow-x-auto">
          {(
            [
              ['editor', '地图编辑器'],
              ['viewport3d', '3D 预览'],
              ['schema', '契约与样例'],
              ['godot', 'Godot 4 导出'],
              ['reference', '顶视参考图'],
            ] as Array<[WorkspaceTab, string]>
          ).map(([id, label]) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`py-1 transition-colors border-b-2 cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-amber-400 border-amber-400'
                    : 'text-slate-400 border-transparent hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden xl:inline text-xs font-mono-tabular text-slate-400 whitespace-nowrap shrink-0">
            {formatFloorTag(activeFloor.floor_level)} · {project.floors.length} 层
          </span>
          <button
            type="button"
            onClick={handleExportCurrentFloor}
            disabled={exporting}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {exporting ? '正在导出...' : `导出 ${formatFloorTag(activeFloor.floor_level)} GLB + JSON`}
          </button>
        </div>
      </header>

      <main className="relative flex-1 min-h-0 overflow-hidden">
        {activeTab === 'editor' && (
          <GridEditorView
            project={project}
            validation={validation}
            onUpdateProject={setProject}
            onSelectFloor={handleSelectFloor}
            onAddFloor={handleAddFloor}
            onDuplicateFloor={handleDuplicateFloor}
            onDeleteFloor={handleDeleteFloor}
            onResizeGrid={handleResizeGrid}
            onResetProject={handleResetProject}
            onNotice={showNotice}
          />
        )}
        {activeTab === 'viewport3d' && (
          <MagicTowerViewport
            project={project}
            onSelectFloor={handleSelectFloor}
            onTileSizeChange={handleTileSizeChange}
            onExportSuccess={showNotice}
            sceneRootRef={sceneRootRef}
          />
        )}
        {activeTab === 'schema' && <SchemaContractView project={project} />}
        {activeTab === 'godot' && (
          <GodotExportView
            project={project}
            validation={validation}
            onExportCurrentFloor={handleExportCurrentFloor}
            onExportAllFloors={handleExportAllFloors}
            exporting={exporting}
          />
        )}
        {activeTab === 'reference' && (
          <ReferenceBlueprintView
            project={project}
            onSwitchTo3D={() => setActiveTab('viewport3d')}
            onSwitchToEditor={() => setActiveTab('editor')}
          />
        )}

        {notice && (
          <div className="pointer-events-none fixed bottom-6 right-6 z-30 bg-[#141b29] border border-amber-500/40 text-amber-100 text-xs font-medium px-4 py-2.5 rounded-lg shadow-xl">
            {notice}
          </div>
        )}
      </main>
    </div>
  );
}
