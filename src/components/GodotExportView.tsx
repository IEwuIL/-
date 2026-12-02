import React, { useState } from 'react';
import { Copy, Check, Download, FileCode2, Layers } from 'lucide-react';
import { computeMapStats, GRID_SIZE, TileCode } from '../data/magicTowerMap';
import { buildGodot4ManifestJson } from '../three/magicTowerBuilder';

interface GodotExportViewProps {
  grid: TileCode[][];
  tileSize: number;
  onExportGLB: () => void;
  exporting: boolean;
}

const GODOT_GDSCRIPT_SNIPPET = `@tool
extends EditorScenePostImport
# 在 Godot 4 中选中导入的 magic_tower_30x30_godot4.glb -> 导入面板 -> 导入脚本 (Import Script)

func _post_import(scene: Node) -> Object:
\t_configure_node(scene)
\treturn scene

func _configure_node(node: Node) -> void:
\tif node is MeshInstance3D:
\t\t# 为地板与石墙自动生成精确 Trimesh 静态碰撞体
\t\tif node.name.begins_with("Floor_") or node.name.begins_with("Walls_"):
\t\t\tnode.create_trimesh_collision()
\t\t# 为门与楼梯添加碰撞体或分组标记
\t\telif node.get_parent() and node.get_parent().name.begins_with("Door_"):
\t\t\tnode.create_convex_collision()

\t# 按节点命名自动归类 Godot 分组，方便 GDScript 查询
\tif node.name.begins_with("Door_"):
\t\tnode.add_to_group("mt_doors")
\telif node.name.begins_with("Stairs_"):
\t\tnode.add_to_group("mt_stairs")
\telif node.name.begins_with("Monster_"):
\t\tnode.add_to_group("mt_monsters")
\telif node.name.begins_with("Item_"):
\t\tnode.add_to_group("mt_items")

\tfor child in node.get_children():
\t\t_configure_node(child)`;

export const GodotExportView: React.FC<GodotExportViewProps> = ({
  grid,
  tileSize,
  onExportGLB,
  exporting,
}) => {
  const [copied, setCopied] = useState(false);
  const stats = computeMapStats(grid);

  const handleDownloadJson = () => {
    const json = buildGodot4ManifestJson(grid, tileSize);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `magic_tower_${GRID_SIZE}x${GRID_SIZE}_manifest.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(GODOT_GDSCRIPT_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-[#0b0e14] px-6 py-8">
      <div className="max-w-[1160px] mx-auto space-y-8">
        {/* Export Action Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-2xl font-bold tracking-tight text-white">Godot 4 资产导出与导入规范</h1>
            <p className="text-sm text-slate-400">
              输出的二进制 GLB 文件内置 sRGB 纹理贴图、标准 PBR 材质（StandardMaterial3D）、Y-Up 右手坐标系与按功能拆分的 Godot 节点树，可直接拖入 Godot 4 项目 `res://assets/` 目录。
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>导出坐标清单 JSON</span>
            </button>
            <button
              type="button"
              onClick={onExportGLB}
              disabled={exporting}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? '打包 GLB 中...' : '下载 Godot 4 GLB 模型'}</span>
            </button>
          </div>
        </div>

        {/* Scene Hierarchy & Specs */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-[#111622] border border-white/10 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-slate-100">
              <Layers className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold">01. GLB 内部节点树结构</h2>
            </div>

            <pre className="bg-[#0a0d14] border border-white/8 rounded-lg p-4 text-xs font-mono-tabular text-slate-300 leading-relaxed overflow-x-auto">
{`MagicTower_30x30 (Node3D, 原点居中)
├── Environment_Floor
│   └── Floor_Grid_30x30        # ${(GRID_SIZE * tileSize).toFixed(0)}m × ${(GRID_SIZE * tileSize).toFixed(0)}m 地板纹理网格
├── Architecture_Walls
│   ├── Walls_Masonry           # 合并石砖墙体 (${stats.walls} 格)
│   └── Walls_Capstone          # 合并墙顶石冠
├── Interactables_Doors         # ${stats.doors} 个独立可交互门组
│   ├── Door_Yellow_rXX_cYY
│   ├── Door_Blue_rXX_cYY
│   ├── Door_Red_rXX_cYY
│   └── Door_Iron_rXX_cYY
├── Interactables_Stairs        # ${stats.stairs} 个楼梯节点
│   ├── Stairs_Down_r27_c14
│   └── Stairs_Up_r02_c13
├── Actors_Monsters             # ${stats.monsters} 个多部件怪物占位模型
│   └── Monster_*_rXX_cYY
└── Pickups_Items               # ${stats.items} 个多部件道具占位模型
    └── Item_*_rXX_cYY`}
            </pre>

            <div className="text-xs text-slate-400 space-y-1.5 leading-relaxed">
              <p>单位尺度：每格 {tileSize.toFixed(1)} 米（总尺寸 {(GRID_SIZE * tileSize).toFixed(0)}m × {(GRID_SIZE * tileSize).toFixed(0)}m），所有实体底部中心均精确归零在 Y = 0 地板表面。</p>
              <p>材质兼容：全部采用标准金属度/粗糙度工作流，Godot 4 导入后自动映射为 StandardMaterial3D。</p>
            </div>
          </section>

          {/* GDScript Post-Import Helper */}
          <section className="bg-[#111622] border border-white/10 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-100">
                <FileCode2 className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm font-semibold">02. Godot 4 自动碰撞与分组导入脚本</h2>
              </div>
              <button
                type="button"
                onClick={handleCopyScript}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-white/12 bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? '已复制' : '复制 GDScript'}</span>
              </button>
            </div>

            <pre className="bg-[#0a0d14] border border-white/8 rounded-lg p-4 text-xs font-mono-tabular text-slate-300 leading-relaxed overflow-x-auto max-h-[340px]">
              {GODOT_GDSCRIPT_SNIPPET}
            </pre>

            <p className="text-xs text-slate-400 leading-relaxed">
              用法：将下载的 `.glb` 放入 Godot 4 工程，在「导入 (Import)」面板的「导入脚本 (Import Script)」栏位指定此脚本并点击「重新导入 (Reimport)」，即可自动生成墙壁/地板碰撞并绑定魔塔对象分组。
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
