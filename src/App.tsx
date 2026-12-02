/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { MagicTowerProjectSource, sanitizeIdentifier } from './schema/magicTowerSchema';
import {
  buildRuntimeExport,
  createDefaultProject,
  parseProjectSourceFile,
  resizeProjectGrid,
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

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('editor');
  const [project, setProject] = useState<MagicTowerProjectSource>(() => loadInitialProject());
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const sceneRootRef = useRef<THREE.Group | null>(null);

  // Persist independent project source to localStorage automatically
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Ignore storage quota errors
    }
  }, [project]);

  const validation = useMemo(() => validateMagicTowerProject(project), [project]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 4200);
  };

  const handleResizeGrid = (rows: number, cols: number, sealPerimeter: boolean) => {
    setProject((prev) => resizeProjectGrid(prev, rows, cols, sealPerimeter));
  };

  const handleResetProject = () => {
    const fresh = createDefaultProject();
    setProject(fresh);
    showNotice('已重置为默认 30×30 经典魔塔项目源文件');
  };

  const handleExportBundle = async () => {
    if (exporting) return;
    if (!validation.valid) {
      setActiveTab('godot');
      showNotice(`导出拦截：存在 ${validation.errorCount} 项结构校验错误，请先查看校验详情`);
      return;
    }

    setExporting(true);
    try {
      const slug = sanitizeIdentifier(project.project_id || 'magic_tower');
      const baseName = `${slug}_${project.grid.rows}x${project.grid.cols}_v${project.map_version}`;

      // 1. Export deterministic GLB
      if (sceneRootRef.current) {
        await exportProjectRootToGLB(sceneRootRef.current, `${baseName}.glb`);
      } else {
        const textures = createDungeonTextures(4);
        const built = buildMagicTowerFromProject(project, textures);
        try {
          await exportProjectRootToGLB(built.root, `${baseName}.glb`);
        } finally {
          built.dispose();
          textures.dispose();
        }
      }

      // 2. Export deterministic Runtime JSON
      const { jsonText, fingerprint } = buildRuntimeExport(project);
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${baseName}.runtime.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      showNotice(`校验通过并已导出 .glb + .runtime.json（哈希 ${fingerprint}）`);
    } finally {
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

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleExportBundle}
            disabled={exporting}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {exporting ? '正在导出...' : '校验并导出 GLB + JSON'}
          </button>
        </div>
      </header>

      <main className="relative flex-1 min-h-0 overflow-hidden">
        {activeTab === 'editor' && (
          <GridEditorView
            project={project}
            validation={validation}
            onUpdateProject={setProject}
            onResizeGrid={handleResizeGrid}
            onResetProject={handleResetProject}
            onNotice={showNotice}
          />
        )}
        {activeTab === 'viewport3d' && (
          <MagicTowerViewport
            project={project}
            onTileSizeChange={(sz) =>
              setProject((prev) => ({
                ...prev,
                grid: { ...prev.grid, tile_size_m: sz },
                updated_at: new Date().toISOString(),
              }))
            }
            onExportSuccess={showNotice}
            sceneRootRef={sceneRootRef}
          />
        )}
        {activeTab === 'schema' && <SchemaContractView project={project} />}
        {activeTab === 'godot' && (
          <GodotExportView
            project={project}
            validation={validation}
            onExportGLB={handleExportBundle}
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
