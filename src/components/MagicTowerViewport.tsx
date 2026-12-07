import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Download } from 'lucide-react';
import {
  getActiveFloor,
  MagicTowerProjectSource,
  sanitizeIdentifier,
} from '../schema/magicTowerSchema';
import { formatFloorTag } from '../schema/defaultProject';
import { createDungeonTextures, DungeonTextureSet } from '../three/proceduralTextures';
import {
  buildMagicTowerFromProject,
  BuiltTowerScene,
  exportProjectRootToGLB,
  LayerVisibility,
} from '../three/magicTowerBuilder';
import type { WorkbenchDatabases } from '../workbench';

export type CameraPresetId = 'topdown' | 'isometric' | 'corridor' | 'center';

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

function getCameraPresets(rows: number, cols: number, tileSize: number): CameraPreset[] {
  const span = Math.max(rows, cols) * tileSize;
  return [
    {
      id: 'topdown',
      label: '经典魔塔俯视',
      position: [0, span * 1.32, span * 0.16],
      target: [0, 0, 0],
    },
    {
      id: 'isometric',
      label: '斜 45° 等距',
      position: [span * 0.72, span * 0.86, span * 0.78],
      target: [0, 0, 0],
    },
    {
      id: 'corridor',
      label: '走廊平视',
      position: [0, tileSize * 3.8, span * 0.56],
      target: [0, tileSize * 0.4, 0],
    },
    {
      id: 'center',
      label: '中心圣殿',
      position: [tileSize * 4.5, tileSize * 6.5, tileSize * 5.2],
      target: [0, tileSize * 0.4, 0],
    },
  ];
}

interface HoverInfo {
  label: string;
  row: number;
  col: number;
  nodeName: string;
}

interface MagicTowerViewportProps {
  project: MagicTowerProjectSource;
  databases?: WorkbenchDatabases;
  onSelectFloor: (floorId: string) => void;
  onTileSizeChange: (size: number) => void;
  onExportSuccess: (message: string) => void;
  onRequestExportWithCheck?: (
    label: string,
    action: () => Promise<void> | void,
    options?: { includeCaContractCheck?: boolean }
  ) => void;
  sceneRootRef: React.MutableRefObject<THREE.Group | null>;
}

export const MagicTowerViewport: React.FC<MagicTowerViewportProps> = ({
  project,
  databases,
  onSelectFloor,
  onTileSizeChange,
  onExportSuccess,
  onRequestExportWithCheck,
  sceneRootRef,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('isometric');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [layers, setLayers] = useState<LayerVisibility>({
    walls: true,
    floors: true,
    doors: true,
    stairs: true,
    monsters: true,
    items: true,
  });

  const activeFloor = getActiveFloor(project);
  const { rows, cols, tile_size_m: tileSize } = activeFloor.grid;
  const sortedFloorsDesc = [...project.floors].sort((a, b) => b.floor_level - a.floor_level);

  const cameraGoalRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(44, 52, 48),
    target: new THREE.Vector3(0, 0, 0),
  });

  const builtSceneRef = useRef<BuiltTowerScene | null>(null);
  const texturesRef = useRef<DungeonTextureSet | null>(null);
  const threeSceneRef = useRef<THREE.Scene | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const layersRef = useRef<LayerVisibility>(layers);
  layersRef.current = layers;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b0e14');
    scene.fog = new THREE.FogExp2('#0b0e14', 0.0055);
    threeSceneRef.current = scene;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1db, 1.55);
    keyLight.position.set(28, 52, 32);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(2048, 2048);
      const d = 60;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 140;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.55);
    rimLight.position.set(-32, 24, -36);
    scene.add(rimLight);

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 1280) / (container.clientHeight || 720),
      0.2,
      360
    );
    camera.position.set(44, 52, 48);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 4;
    controls.maxDistance = 200;
    controls.target.set(0, 0, 0);

    const textures = createDungeonTextures(renderer.capabilities.getMaxAnisotropy());
    texturesRef.current = textures;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastClock = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        const now = performance.now();
        const delta = Math.min((now - lastClock) / 1000, 0.1);
        lastClock = now;

        const goal = cameraGoalRef.current;
        let needsFollowUp = false;
        if (goal.active) {
          const lambda = 9;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, lambda, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, lambda, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, lambda, delta);

          controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target.x, lambda, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target.y, lambda, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target.z, lambda, delta);

          if (
            camera.position.distanceTo(goal.pos) < 0.06 &&
            controls.target.distanceTo(goal.target) < 0.06
          ) {
            camera.position.copy(goal.pos);
            controls.target.copy(goal.target);
            goal.active = false;
          } else {
            needsFollowUp = true;
          }
        }

        const didChange = controls.update();
        if (didChange && !isSoftwareGl) {
          needsFollowUp = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsFollowUp) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;

    controls.addEventListener('start', () => {
      cameraGoalRef.current.active = false;
    });
    controls.addEventListener('change', () => {
      requestRender();
    });

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let lastRaycastMs = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycastMs < 55) return;
      lastRaycastMs = now;

      const built = builtSceneRef.current;
      if (!built) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(built.interactables, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && obj.userData?.row === undefined && obj.parent) {
          obj = obj.parent;
        }
        if (obj && obj.userData?.row !== undefined) {
          setHoverInfo({
            label: obj.userData.label,
            row: obj.userData.row,
            col: obj.userData.col,
            nodeName: obj.name,
          });
          renderer.domElement.style.cursor = 'pointer';
          return;
        }
      }
      setHoverInfo(null);
      renderer.domElement.style.cursor = 'grab';
    };

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      if (builtSceneRef.current) {
        scene.remove(builtSceneRef.current.root);
        builtSceneRef.current.dispose();
        builtSceneRef.current = null;
      }
      sceneRootRef.current = null;
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    const scene = threeSceneRef.current;
    const textures = texturesRef.current;
    if (!scene || !textures) return;

    if (builtSceneRef.current) {
      scene.remove(builtSceneRef.current.root);
      builtSceneRef.current.dispose();
    }

    const built = buildMagicTowerFromProject(
      project,
      textures,
      activeFloor.floor_id,
      databases
    );
    built.groups.walls.visible = layersRef.current.walls;
    built.groups.floor.visible = layersRef.current.floors;
    built.groups.doors.visible = layersRef.current.doors;
    built.groups.stairs.visible = layersRef.current.stairs;
    built.groups.monsters.visible = layersRef.current.monsters;
    built.groups.items.visible = layersRef.current.items;

    scene.add(built.root);
    builtSceneRef.current = built;
    sceneRootRef.current = built.root;

    const presets = getCameraPresets(rows, cols, tileSize);
    const chosen = presets.find((p) => p.id === activePreset) ?? presets[1];
    cameraGoalRef.current.pos.set(...chosen.position);
    cameraGoalRef.current.target.set(...chosen.target);
    cameraGoalRef.current.active = true;

    requestRenderRef.current();
  }, [project, databases, activeFloor.floor_id, rows, cols, tileSize, sceneRootRef]);

  useEffect(() => {
    const built = builtSceneRef.current;
    if (!built) return;
    built.groups.walls.visible = layers.walls;
    built.groups.floor.visible = layers.floors;
    built.groups.doors.visible = layers.doors;
    built.groups.stairs.visible = layers.stairs;
    built.groups.monsters.visible = layers.monsters;
    built.groups.items.visible = layers.items;
    requestRenderRef.current();
  }, [layers]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const selectPreset = (presetId: CameraPresetId) => {
    setActivePreset(presetId);
    const presets = getCameraPresets(rows, cols, tileSize);
    const chosen = presets.find((p) => p.id === presetId);
    if (!chosen) return;
    cameraGoalRef.current.pos.set(...chosen.position);
    cameraGoalRef.current.target.set(...chosen.target);
    cameraGoalRef.current.active = true;
    requestRenderRef.current();
  };

  const toggleLayer = (key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleQuickExport = () => {
    if (!builtSceneRef.current || exporting) return;
    const execute = async () => {
      if (!builtSceneRef.current) return;
      setExporting(true);
      try {
        const slug = sanitizeIdentifier(project.project_id || 'magic_tower');
        const file = `${slug}_${activeFloor.floor_id}_${rows}x${cols}_v${project.map_version}.glb`;
        await exportProjectRootToGLB(builtSceneRef.current.root, file);
        onExportSuccess(`已导出 ${file}`);
      } finally {
        setExporting(false);
      }
    };
    if (onRequestExportWithCheck) {
      onRequestExportWithCheck(`导出 ${formatFloorTag(activeFloor.floor_level)} 3D 模型 (.glb)`, execute);
    } else {
      void execute();
    }
  };

  const presets = getCameraPresets(rows, cols, tileSize);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0e14]">
      <div ref={mountRef} className="w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b0e14] text-slate-200 z-20 p-6 text-center">
          <p className="text-base font-semibold">WebGL 渲染上下文已暂停</p>
          <p className="mt-2 text-sm text-slate-400">正在等待图形设备恢复，你仍可返回画板编辑或导出模型。</p>
        </div>
      )}

      {/* Top-Left Readout & Floor Switcher */}
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-1.5 items-start">
        <div className="pointer-events-none bg-[#0e131d]/94 border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-300">
          <span className="font-mono-tabular text-amber-300 font-semibold">
            {formatFloorTag(activeFloor.floor_level)}
          </span>
          <span className="mx-2 text-slate-500">·</span>
          <span>{activeFloor.floor_name}</span>
          <span className="mx-2 text-slate-500">·</span>
          <span className="font-mono-tabular text-slate-100">
            {rows} × {cols}
          </span>
          <span className="mx-2 text-slate-500">·</span>
          <span>每格 {tileSize.toFixed(1)}m</span>
        </div>

        {project.floors.length > 1 && (
          <div className="flex items-center gap-1 bg-[#0e131d]/94 border border-white/10 rounded-lg p-1">
            {sortedFloorsDesc.map((fl) => (
              <button
                key={fl.floor_id}
                type="button"
                onClick={() => onSelectFloor(fl.floor_id)}
                className={`px-2 py-1 rounded text-xs font-mono-tabular cursor-pointer whitespace-nowrap ${
                  fl.floor_id === activeFloor.floor_id
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {formatFloorTag(fl.floor_level)}
              </button>
            ))}
          </div>
        )}

        {hoverInfo && (
          <div className="pointer-events-none bg-[#0e131d]/96 border border-amber-500/35 rounded-lg px-3 py-1.5 text-xs text-slate-200">
            <span className="font-mono-tabular text-amber-300">
              [{String(hoverInfo.row).padStart(2, '0')}, {String(hoverInfo.col).padStart(2, '0')}]
            </span>
            <span className="mx-2 text-slate-500">·</span>
            <span>{hoverInfo.label}</span>
            <span className="mx-2 text-slate-500">·</span>
            <span className="font-mono-tabular text-slate-400">{hoverInfo.nodeName}</span>
          </div>
        )}
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 z-10 transition-transform duration-200 ease-out w-[min(980px,95vw)] ${
          dockCollapsed ? 'bottom-3 translate-y-[calc(100%-36px)]' : 'bottom-4 translate-y-0'
        }`}
      >
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#111622] border border-b-0 border-white/12 text-xs font-medium text-slate-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? '展开控制栏 (H)' : '收起控制栏 (H)'}</span>
          </button>
        </div>

        <div className="bg-[#111622]/96 border border-white/12 rounded-xl px-4 py-3 shadow-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-[#0a0d14] p-1 rounded-lg border border-white/8">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPreset(preset.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activePreset === preset.id
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                ['walls', '墙壁'],
                ['floors', '地板'],
                ['doors', '门'],
                ['stairs', '楼梯'],
                ['monsters', '怪物'],
                ['items', '道具'],
              ] as Array<[keyof LayerVisibility, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => toggleLayer(key)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  layers[key]
                    ? 'bg-slate-800 border-slate-600 text-slate-100'
                    : 'bg-transparent border-white/8 text-slate-500 hover:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 bg-[#0a0d14] p-1 rounded-lg border border-white/8">
              {[1, 1.5, 2].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onTileSizeChange(sz)}
                  className={`px-2 py-1 rounded text-xs font-mono-tabular cursor-pointer whitespace-nowrap shrink-0 ${
                    tileSize === sz
                      ? 'bg-slate-700 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sz.toFixed(1)}m
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleQuickExport}
              disabled={exporting}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? '打包中...' : '导出 GLB'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
