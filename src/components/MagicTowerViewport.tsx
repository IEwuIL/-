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
import type { WorkbenchDatabases, WorkbenchThemeId } from '../workbench';

export type CameraPresetId = 'topdown' | 'corridor';

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

function getCameraPresets(rows: number, cols: number, tileSize: number): CameraPreset[] {
  const heightSpan = rows * tileSize;
  const widthSpan = cols * tileSize;
  const maxSpan = Math.max(heightSpan, widthSpan);
  // 垂直视场角 fov=42° (tan(21°)≈0.3839)，根据当前地图尺寸自适应俯视高度
  const topdownY = Math.max(heightSpan * 1.48, widthSpan * 0.92, tileSize * 10);
  return [
    {
      id: 'topdown',
      label: '经典',
      position: [0, topdownY, maxSpan * 0.16],
      target: [0, 0, 0],
    },
    {
      id: 'corridor',
      label: '近距平视',
      position: [0, tileSize * 3.8, maxSpan * 0.56],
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
  theme?: WorkbenchThemeId;
  onSelectFloor: (floorId: string) => void;
  onExportSuccess: (message: string) => void;
  onRequestExportWithCheck?: (
    label: string,
    action: () => Promise<void> | void,
    options?: { includeCaContractCheck?: boolean }
  ) => void;
  sceneRootRef: React.MutableRefObject<THREE.Group | null>;
}

const VIEWPORT_THEME_COLORS: Record<
  WorkbenchThemeId,
  { bg: string; fogDensity: number; hemiSky: number; hemiGround: number; hemiIntensity: number }
> = {
  nier: {
    bg: '#cfc8b0',
    fogDensity: 0.0038,
    hemiSky: 0xf7f2e3,
    hemiGround: 0x5c5646,
    hemiIntensity: 0.95,
  },
  light: {
    bg: '#e5ebf2',
    fogDensity: 0.0035,
    hemiSky: 0xf8fafc,
    hemiGround: 0x64748b,
    hemiIntensity: 1.0,
  },
  dark: {
    bg: '#0b0e14',
    fogDensity: 0.0055,
    hemiSky: 0x93c5fd,
    hemiGround: 0x1e293b,
    hemiIntensity: 0.72,
  },
};

export const MagicTowerViewport: React.FC<MagicTowerViewportProps> = ({
  project,
  databases,
  theme = 'nier',
  onSelectFloor,
  onExportSuccess,
  onRequestExportWithCheck,
  sceneRootRef,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('topdown');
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
    pos: new THREE.Vector3(...getCameraPresets(rows, cols, tileSize)[0].position),
    target: new THREE.Vector3(0, 0, 0),
  });

  const builtSceneRef = useRef<BuiltTowerScene | null>(null);
  const texturesRef = useRef<DungeonTextureSet | null>(null);
  const threeSceneRef = useRef<THREE.Scene | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const initialThemeRef = useRef<WorkbenchThemeId>(theme);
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

    const initialThemeCfg = VIEWPORT_THEME_COLORS[initialThemeRef.current];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initialThemeCfg.bg);
    scene.fog = new THREE.FogExp2(initialThemeCfg.bg, initialThemeCfg.fogDensity);
    threeSceneRef.current = scene;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(
      initialThemeCfg.hemiSky,
      initialThemeCfg.hemiGround,
      initialThemeCfg.hemiIntensity
    );
    hemiLightRef.current = hemiLight;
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
      500
    );
    camera.position.copy(cameraGoalRef.current.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 4;
    controls.maxDistance = 320;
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
      if (!container || disposed) return;
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            handleResize();
          })
        : null;
    resizeObserver?.observe(container);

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
      resizeObserver?.disconnect();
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
      threeSceneRef.current = null;
      hemiLightRef.current = null;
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
    const hemiLight = hemiLightRef.current;
    if (!scene) return;
    const cfg = VIEWPORT_THEME_COLORS[theme];
    scene.background = new THREE.Color(cfg.bg);
    scene.fog = new THREE.FogExp2(cfg.bg, cfg.fogDensity);
    if (hemiLight) {
      hemiLight.color.setHex(cfg.hemiSky);
      hemiLight.groundColor.setHex(cfg.hemiGround);
      hemiLight.intensity = cfg.hemiIntensity;
    }
    requestRenderRef.current();
  }, [theme]);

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
    const chosen = presets.find((p) => p.id === activePreset) ?? presets[0];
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
    <div className="relative w-full h-full overflow-hidden bg-wb-bg">
      <div ref={mountRef} className="w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-wb-bg text-wb-ink z-20 p-6 text-center">
          <p className="text-base font-semibold">WebGL 渲染上下文已暂停</p>
          <p className="mt-2 text-sm text-wb-muted">正在等待图形设备恢复，你仍可返回画板编辑或导出模型。</p>
        </div>
      )}

      {/* Top-Left Readout & Floor Switcher */}
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-1.5 items-start">
        <div className="pointer-events-none bg-wb-panel/95 border border-wb-border rounded-lg px-3 py-2 text-xs text-wb-ink-2">
          <span className="font-mono-tabular text-wb-accent-text font-semibold">
            {formatFloorTag(activeFloor.floor_level)}
          </span>
          <span className="mx-2 text-wb-dim">·</span>
          <span>{activeFloor.floor_name}</span>
          <span className="mx-2 text-wb-dim">·</span>
          <span className="font-mono-tabular text-wb-ink-strong">
            {rows} × {cols}
          </span>
          <span className="mx-2 text-wb-dim">·</span>
          <span>每格 {tileSize.toFixed(1)}m</span>
        </div>

        {project.floors.length > 1 && (
          <div className="flex items-center gap-1 bg-wb-panel/95 border border-wb-border rounded-lg p-1">
            {sortedFloorsDesc.map((fl) => (
              <button
                key={fl.floor_id}
                type="button"
                onClick={() => onSelectFloor(fl.floor_id)}
                className={`px-2 py-1 rounded text-xs font-mono-tabular cursor-pointer whitespace-nowrap ${
                  fl.floor_id === activeFloor.floor_id
                    ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                    : 'text-wb-ink-2 hover:bg-wb-hover-strong'
                }`}
              >
                {formatFloorTag(fl.floor_level)}
              </button>
            ))}
          </div>
        )}

        {hoverInfo && (
          <div className="pointer-events-none bg-wb-panel/95 border border-wb-accent-border rounded-lg px-3 py-1.5 text-xs text-wb-ink">
            <span className="font-mono-tabular text-wb-accent-text">
              [{String(hoverInfo.row).padStart(2, '0')}, {String(hoverInfo.col).padStart(2, '0')}]
            </span>
            <span className="mx-2 text-wb-dim">·</span>
            <span>{hoverInfo.label}</span>
            <span className="mx-2 text-wb-dim">·</span>
            <span className="font-mono-tabular text-wb-muted">{hoverInfo.nodeName}</span>
          </div>
        )}
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 z-10 transition-transform duration-200 ease-out w-[min(60rem,95%)] ${
          dockCollapsed ? 'bottom-3 translate-y-[calc(100%-36px)]' : 'bottom-4 translate-y-0'
        }`}
      >
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-wb-panel border border-b-0 border-wb-border text-xs font-medium text-wb-ink-2 hover:text-wb-ink-strong cursor-pointer whitespace-nowrap shrink-0"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? '展开控制栏 (H)' : '收起控制栏 (H)'}</span>
          </button>
        </div>

        <div className="bg-wb-panel/96 border border-wb-border rounded-xl px-4 py-3 shadow-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-wb-well p-1 rounded-lg border border-wb-border-subtle">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPreset(preset.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activePreset === preset.id
                    ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                    : 'text-wb-ink-2 hover:text-wb-ink-strong hover:bg-wb-hover'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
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
                    ? 'bg-wb-accent text-wb-accent-fg border-wb-accent-border font-semibold'
                    : 'bg-transparent border-wb-border-subtle text-wb-muted hover:text-wb-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleQuickExport}
              disabled={exporting}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-wb-accent hover:bg-wb-accent-hover disabled:opacity-60 text-wb-accent-fg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
