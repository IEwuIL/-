import React, { useEffect, useState } from 'react';
import { Check, Database, Download, FileJson, Layers, Palette, Sliders } from 'lucide-react';
import { sanitizeIdentifier } from '../schema/magicTowerSchema';
import {
  CthulhuAbyssProject,
  WorkbenchThemeId,
  WorkbenchUiSettings,
} from '../workbench';

interface SettingsWorkspaceViewProps {
  settings: WorkbenchUiSettings;
  workbenchProject: CthulhuAbyssProject;
  exporting: boolean;
  onUpdateSettings: (patch: Partial<WorkbenchUiSettings>) => void;
  onExportProjectJson: (fileName: string) => Promise<void> | void;
  onExportProjectGlbAndJson: (filePrefix: string) => Promise<void> | void;
  onExportDatabaseJson: (fileName: string) => Promise<void> | void;
}

interface ThemeCardOption {
  id: WorkbenchThemeId;
  name: string;
  stageHex: string;
  bgHex: string;
  panelHex: string;
  inkHex: string;
  accentHex: string;
  borderHex: string;
}

const THEME_OPTIONS: ThemeCardOption[] = [
  {
    id: 'light',
    name: '浅色',
    stageHex: '#dce2ec',
    bgHex: '#f1f4f8',
    panelHex: '#ffffff',
    inkHex: '#0f172a',
    accentHex: '#d97706',
    borderHex: '#cbd5e1',
  },
  {
    id: 'nier',
    name: '尼尔',
    stageHex: '#beb8a2',
    bgHex: '#dad4be',
    panelHex: '#e3decb',
    inkHex: '#38342a',
    accentHex: '#454137',
    borderHex: '#8c8572',
  },
  {
    id: 'dark',
    name: '深色',
    stageHex: '#05070b',
    bgHex: '#0b0e14',
    panelHex: '#111622',
    inkHex: '#f1f5f9',
    accentHex: '#f59e0b',
    borderHex: '#334155',
  },
];

export const SettingsWorkspaceView: React.FC<SettingsWorkspaceViewProps> = ({
  settings,
  workbenchProject,
  exporting,
  onUpdateSettings,
  onExportProjectJson,
  onExportProjectGlbAndJson,
  onExportDatabaseJson,
}) => {
  const slug = sanitizeIdentifier(workbenchProject.meta.project_id || 'cthulhu_abyss');
  const mapVer = workbenchProject.map.map_version || '1.0.0';

  const defaultProjectJsonName = `${slug}.abyss.json`;
  const defaultGlbPrefix = `${slug}_v${mapVer}`;
  const defaultDatabaseJsonName = `${slug}_database.json`;

  const [projectJsonName, setProjectJsonName] = useState(defaultProjectJsonName);
  const [glbPrefix, setGlbPrefix] = useState(defaultGlbPrefix);
  const [databaseJsonName, setDatabaseJsonName] = useState(defaultDatabaseJsonName);

  useEffect(() => {
    setProjectJsonName(defaultProjectJsonName);
    setGlbPrefix(defaultGlbPrefix);
    setDatabaseJsonName(defaultDatabaseJsonName);
  }, [defaultProjectJsonName, defaultGlbPrefix, defaultDatabaseJsonName]);

  return (
    <div className="h-full overflow-y-auto bg-wb-bg text-wb-ink">
      <div className="w-[80%] max-w-6xl mx-auto py-6 space-y-5">
        <div className="flex items-center gap-2 pb-4 border-b border-wb-border">
          <Sliders className="w-5 h-5 text-wb-accent-text" />
          <h1 className="text-lg font-bold text-wb-ink-strong tracking-tight">工作台设置</h1>
        </div>

        {/* 1. 界面皮肤 */}
        <section className="rounded-xl border border-wb-border bg-wb-panel p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-wb-accent-text" />
            <h2 className="text-sm font-semibold text-wb-ink-strong">界面皮肤</h2>
          </div>

          <div className="grid grid-cols-1 @[760px]:grid-cols-3 gap-4">
            {THEME_OPTIONS.map((option) => {
              const selected = settings.theme === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: option.id })}
                  className={`text-left rounded-lg border p-4 transition-all cursor-pointer flex flex-col gap-3.5 ${
                    selected
                      ? 'border-wb-accent-border bg-wb-accent-soft ring-1 ring-wb-accent-border'
                      : 'border-wb-border bg-wb-well hover:bg-wb-hover'
                  }`}
                >
                  <div
                    className="h-24 w-full rounded border overflow-hidden flex flex-col"
                    style={{
                      backgroundColor: option.bgHex,
                      borderColor: option.borderHex,
                    }}
                  >
                    <div
                      className="h-5 px-2.5 flex items-center justify-between border-b"
                      style={{
                        backgroundColor: option.stageHex,
                        borderColor: option.borderHex,
                      }}
                    >
                      <span
                        className="text-[10px] font-semibold tracking-wide"
                        style={{ color: option.inkHex }}
                      >
                        CA
                      </span>
                      <span
                        className="w-6 h-2 rounded-xs"
                        style={{ backgroundColor: option.accentHex }}
                      />
                    </div>
                    <div className="flex-1 p-2 grid grid-cols-[26%_1fr] gap-2">
                      <div
                        className="rounded-xs border p-1.5 space-y-1.5"
                        style={{
                          backgroundColor: option.panelHex,
                          borderColor: option.borderHex,
                        }}
                      >
                        <div
                          className="h-2 w-4/5 rounded-xs"
                          style={{ backgroundColor: option.accentHex }}
                        />
                        <div
                          className="h-1.5 w-3/5 rounded-xs opacity-45"
                          style={{ backgroundColor: option.inkHex }}
                        />
                      </div>
                      <div
                        className="rounded-xs border p-1.5 flex flex-col justify-between"
                        style={{
                          backgroundColor: option.panelHex,
                          borderColor: option.borderHex,
                        }}
                      >
                        <div
                          className="h-2 w-2/3 rounded-xs opacity-75"
                          style={{ backgroundColor: option.inkHex }}
                        />
                        <div
                          className="h-1.5 w-1/2 rounded-xs opacity-40"
                          style={{ backgroundColor: option.inkHex }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-wb-ink-strong">
                      {option.name}
                    </span>
                    {selected && (
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-wb-accent text-wb-accent-fg shrink-0">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. 导出 */}
        <section className="rounded-xl border border-wb-border bg-wb-panel p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-wb-accent-text" />
            <h2 className="text-sm font-semibold text-wb-ink-strong">项目与数据导出</h2>
          </div>

          <div className="grid grid-cols-1 @[920px]:grid-cols-3 gap-4">
            {/* 导出项目JSON */}
            <div className="rounded-lg border border-wb-border bg-wb-well p-4 flex flex-col justify-between gap-3 min-w-0">
              <div className="space-y-2.5 min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-wb-ink-strong">
                  <FileJson className="w-4 h-4 text-wb-accent-text shrink-0" />
                  <span>导出项目JSON</span>
                </div>
                <label className="block space-y-1 text-xs text-wb-muted">
                  <span>导出文件名</span>
                  <input
                    type="text"
                    value={projectJsonName}
                    onChange={(e) => setProjectJsonName(e.target.value)}
                    className="w-full px-3 py-1.5 rounded bg-wb-panel border border-wb-border font-mono-tabular text-xs text-wb-ink-strong focus:outline-none focus:border-wb-accent-border"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() =>
                  void onExportProjectJson(projectJsonName.trim() || defaultProjectJsonName)
                }
                className="w-full flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-wb-accent hover:bg-wb-accent-hover text-wb-accent-fg text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>导出项目JSON</span>
              </button>
            </div>

            {/* 导出项目 GLB+JSON */}
            <div className="rounded-lg border border-wb-border bg-wb-well p-4 flex flex-col justify-between gap-3 min-w-0">
              <div className="space-y-2.5 min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-wb-ink-strong">
                  <Layers className="w-4 h-4 text-wb-info-text shrink-0" />
                  <span>导出项目 GLB+JSON</span>
                </div>
                <label className="block space-y-1 text-xs text-wb-muted">
                  <span>导出文件名前缀</span>
                  <input
                    type="text"
                    value={glbPrefix}
                    onChange={(e) => setGlbPrefix(e.target.value)}
                    className="w-full px-3 py-1.5 rounded bg-wb-panel border border-wb-border font-mono-tabular text-xs text-wb-ink-strong focus:outline-none focus:border-wb-accent-border"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={exporting}
                onClick={() =>
                  void onExportProjectGlbAndJson(glbPrefix.trim() || defaultGlbPrefix)
                }
                className="w-full flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-wb-info-border bg-wb-info-soft hover:bg-wb-hover-strong disabled:opacity-55 text-wb-info-text text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {exporting
                    ? '打包导出中...'
                    : `导出项目 GLB+JSON (${workbenchProject.map.floors.length}层)`}
                </span>
              </button>
            </div>

            {/* 导出数据库JSON */}
            <div className="rounded-lg border border-wb-border bg-wb-well p-4 flex flex-col justify-between gap-3 min-w-0">
              <div className="space-y-2.5 min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-wb-ink-strong">
                  <Database className="w-4 h-4 text-wb-ok-text shrink-0" />
                  <span>导出数据库JSON</span>
                </div>
                <label className="block space-y-1 text-xs text-wb-muted">
                  <span>导出文件名</span>
                  <input
                    type="text"
                    value={databaseJsonName}
                    onChange={(e) => setDatabaseJsonName(e.target.value)}
                    className="w-full px-3 py-1.5 rounded bg-wb-panel border border-wb-border font-mono-tabular text-xs text-wb-ink-strong focus:outline-none focus:border-wb-accent-border"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() =>
                  void onExportDatabaseJson(databaseJsonName.trim() || defaultDatabaseJsonName)
                }
                className="w-full flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-wb-ok-border bg-wb-ok-soft hover:bg-wb-hover-strong text-wb-ok-text text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>导出数据库JSON</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
