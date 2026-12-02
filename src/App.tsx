/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useRef, useState } from 'react';
import * as THREE from 'three';
import { createDefaultMap, GRID_SIZE, TileCode } from './data/magicTowerMap';
import { MagicTowerViewport } from './components/MagicTowerViewport';
import { ReferenceBlueprintView } from './components/ReferenceBlueprintView';
import { GridEditorView } from './components/GridEditorView';
import { GodotExportView } from './components/GodotExportView';
import { createDungeonTextures } from './three/proceduralTextures';
import { buildMagicTowerScene, exportSceneToGLB } from './three/magicTowerBuilder';

type WorkspaceTab = 'reference' | 'viewport3d' | 'editor' | 'godot';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('reference');
  const [grid, setGrid] = useState<TileCode[][]>(() => createDefaultMap());
  const [tileSize, setTileSize] = useState<number>(2);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const sceneRootRef = useRef<THREE.Group | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 4000);
  };

  const handleChangeCell = (row: number, col: number, code: TileCode) => {
    setGrid((prev) => {
      if (prev[row][col] === code) return prev;
      const next = prev.map((r) => [...r]);
      next[row][col] = code;
      return next;
    });
  };

  const handleResetGrid = () => {
    setGrid(createDefaultMap());
    showNotice('已恢复默认 30×30 经典魔塔布局');
  };

  const handleExportGLB = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      if (sceneRootRef.current) {
        await exportSceneToGLB(
          sceneRootRef.current,
          `magic_tower_${GRID_SIZE}x${GRID_SIZE}_godot4.glb`
        );
      } else {
        // Build offscreen scene if user exports directly from Reference/Editor/Godot tab
        const textures = createDungeonTextures(4);
        const built = buildMagicTowerScene(grid, tileSize, textures);
        try {
          await exportSceneToGLB(
            built.root,
            `magic_tower_${GRID_SIZE}x${GRID_SIZE}_godot4.glb`
          );
        } finally {
          built.dispose();
          textures.dispose();
        }
      }
      showNotice('已导出带纹理的 magic_tower_30x30_godot4.glb（可直接导入 Godot 4）');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col w-full h-screen bg-[#0b0e14] text-slate-100 overflow-hidden">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="flex items-center justify-between gap-8 px-6 h-14 border-b border-white/10 bg-[#0d111a] shrink-0">
        {/* Zone 1: Single text element wordmark */}
        <span className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          魔塔 30×30 工坊
        </span>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="flex items-center gap-6 text-sm font-medium">
          {(
            [
              ['reference', '顶视参考图'],
              ['viewport3d', '3D 实时预览'],
              ['editor', '30×30 编辑'],
              ['godot', 'Godot 4 导出'],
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

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleExportGLB}
            disabled={exporting}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {exporting ? '正在导出...' : '导出 GLB 模型'}
          </button>
        </div>
      </header>

      {/* Main Workspace Canvas */}
      <main className="relative flex-1 min-h-0 overflow-hidden">
        {activeTab === 'reference' && (
          <ReferenceBlueprintView
            grid={grid}
            onSwitchTo3D={() => setActiveTab('viewport3d')}
            onExportGLB={handleExportGLB}
            exporting={exporting}
          />
        )}
        {activeTab === 'viewport3d' && (
          <MagicTowerViewport
            grid={grid}
            tileSize={tileSize}
            onTileSizeChange={setTileSize}
            onExportSuccess={showNotice}
            sceneRootRef={sceneRootRef}
          />
        )}
        {activeTab === 'editor' && (
          <GridEditorView
            grid={grid}
            onChangeCell={handleChangeCell}
            onResetGrid={handleResetGrid}
          />
        )}
        {activeTab === 'godot' && (
          <GodotExportView
            grid={grid}
            tileSize={tileSize}
            onExportGLB={handleExportGLB}
            exporting={exporting}
          />
        )}

        {/* Transient Non-Blocking Export Toast */}
        {notice && (
          <div className="pointer-events-none fixed bottom-6 right-6 z-30 bg-[#141b29] border border-amber-500/40 text-amber-100 text-xs font-medium px-4 py-2.5 rounded-lg shadow-xl">
            {notice}
          </div>
        )}
      </main>
    </div>
  );
}
