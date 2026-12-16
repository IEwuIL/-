import React, { useMemo, useState } from 'react';
import {
  Coins,
  Droplets,
  Flame,
  Package,
  Swords,
} from 'lucide-react';
import {
  CthulhuAbyssProject,
  HistoryChangeMeta,
  ResourceNodeRecord,
  WorkbenchDatabaseCollectionKey,
  WorkbenchValidationReport,
} from '../workbench';
import { EncounterDesignerPanel } from './EncounterDesignerPanel';
import { AltarEditorPanel } from './AltarEditorPanel';
import { ChestAndSpringPanel } from './ChestAndSpringPanel';
import { ResourceEconomyPanel } from './ResourceEconomyPanel';

export type SystemsSubModule = 'encounters' | 'altars' | 'chests' | 'springs' | 'economy';

interface SystemsWorkspaceViewProps {
  project: CthulhuAbyssProject;
  validation: WorkbenchValidationReport;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onJumpToDatabaseEntity: (collection: WorkbenchDatabaseCollectionKey, id: string) => void;
  onJumpToMapFloor: (floorId: string) => void;
  onNotice: (message: string) => void;
}

export const SystemsWorkspaceView: React.FC<SystemsWorkspaceViewProps> = ({
  project,
  validation,
  onCommitWorkbenchChange,
  onJumpToDatabaseEntity,
  onJumpToMapFloor,
  onNotice,
}) => {
  const [subModule, setSubModule] = useState<SystemsSubModule>('encounters');
  const [selectedEncounterId, setSelectedEncounterId] = useState<string | null>(null);
  const [selectedAltarId, setSelectedAltarId] = useState<string | null>(null);
  const [selectedChestId, setSelectedChestId] = useState<string | null>(null);
  const [selectedSpringId, setSelectedSpringId] = useState<string | null>(null);
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const nodes = (project.databases.chests_and_nodes ?? []) as ResourceNodeRecord[];
    return {
      encounters: (project.databases.encounters ?? []).length,
      altars: (project.databases.altars ?? []).length,
      chests: nodes.filter((n) => n.node_kind !== 'spring').length,
      springs: nodes.filter((n) => n.node_kind === 'spring').length,
      shops: (project.databases.shops ?? []).length,
    };
  }, [project.databases]);

  const handleSmartJump = (collection: WorkbenchDatabaseCollectionKey, id: string) => {
    if (collection === 'encounters') {
      setSelectedEncounterId(id);
      setSubModule('encounters');
      return;
    }
    if (collection === 'altars') {
      setSelectedAltarId(id);
      setSubModule('altars');
      return;
    }
    if (collection === 'chests_and_nodes') {
      const node = ((project.databases.chests_and_nodes ?? []) as ResourceNodeRecord[]).find(
        (n) => n.id === id
      );
      if (node?.node_kind === 'spring') {
        setSelectedSpringId(id);
        setSubModule('springs');
      } else {
        setSelectedChestId(id);
        setSubModule('chests');
      }
      return;
    }
    if (collection === 'shops') {
      setSelectedShopId(id);
      setSubModule('economy');
      return;
    }
    onJumpToDatabaseEntity(collection, id);
  };

  const modules: Array<{
    key: SystemsSubModule;
    label: string;
    count: number;
    icon: React.ReactNode;
  }> = [
    {
      key: 'encounters',
      label: '战斗遭遇设计',
      count: counts.encounters,
      icon: <Swords className="w-3.5 h-3.5" />,
    },
    {
      key: 'altars',
      label: '祭坛规则编辑',
      count: counts.altars,
      icon: <Flame className="w-3.5 h-3.5" />,
    },
    {
      key: 'chests',
      label: '宝箱与掉落',
      count: counts.chests,
      icon: <Package className="w-3.5 h-3.5" />,
    },
    {
      key: 'springs',
      label: '圣泉与容器',
      count: counts.springs,
      icon: <Droplets className="w-3.5 h-3.5" />,
    },
    {
      key: 'economy',
      label: '资源经济与商店',
      count: counts.shops,
      icon: <Coins className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="flex flex-col h-full min-h-0 bg-wb-bg">
      {/* Sub-module Toolbar */}
      <div className="px-5 py-2 border-b border-wb-border bg-wb-bar flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {modules.map((m) => {
            const active = subModule === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setSubModule(m.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-wb-accent text-wb-accent-fg border-wb-accent-border font-semibold'
                    : 'bg-wb-well border-wb-border text-wb-muted hover:text-wb-ink-strong'
                }`}
              >
                {m.icon}
                <span>{m.label}</span>
                <span className="font-mono-tabular text-[11px] opacity-80">({m.count})</span>
              </button>
            );
          })}
        </div>

        <div className="text-[11px] text-wb-muted flex items-center gap-3">
          <span>
            系统规则校验：
            {validation.errorCount > 0 ? (
              <span className="text-wb-danger-text font-mono-tabular">
                {validation.errorCount} 错误 · {validation.warningCount} 警告
              </span>
            ) : validation.warningCount > 0 ? (
              <span className="text-wb-accent-text font-mono-tabular">
                0 错误 · {validation.warningCount} 警告
              </span>
            ) : (
              <span className="text-wb-ok-text">全部通过</span>
            )}
          </span>
        </div>
      </div>

      {/* Active Sub-module Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {subModule === 'encounters' && (
          <EncounterDesignerPanel
            project={project}
            validation={validation}
            selectedId={selectedEncounterId}
            onSelectId={setSelectedEncounterId}
            onCommitWorkbenchChange={onCommitWorkbenchChange}
            onJumpToEntity={handleSmartJump}
            onJumpToMapFloor={onJumpToMapFloor}
            onNotice={onNotice}
          />
        )}
        {subModule === 'altars' && (
          <AltarEditorPanel
            project={project}
            validation={validation}
            selectedId={selectedAltarId}
            onSelectId={setSelectedAltarId}
            onCommitWorkbenchChange={onCommitWorkbenchChange}
            onJumpToEntity={handleSmartJump}
            onJumpToMapFloor={onJumpToMapFloor}
            onNotice={onNotice}
          />
        )}
        {subModule === 'chests' && (
          <ChestAndSpringPanel
            mode="chests"
            project={project}
            validation={validation}
            selectedId={selectedChestId}
            onSelectId={setSelectedChestId}
            onCommitWorkbenchChange={onCommitWorkbenchChange}
            onJumpToEntity={handleSmartJump}
            onJumpToMapFloor={onJumpToMapFloor}
            onNotice={onNotice}
          />
        )}
        {subModule === 'springs' && (
          <ChestAndSpringPanel
            mode="springs"
            project={project}
            validation={validation}
            selectedId={selectedSpringId}
            onSelectId={setSelectedSpringId}
            onCommitWorkbenchChange={onCommitWorkbenchChange}
            onJumpToEntity={handleSmartJump}
            onJumpToMapFloor={onJumpToMapFloor}
            onNotice={onNotice}
          />
        )}
        {subModule === 'economy' && (
          <ResourceEconomyPanel
            project={project}
            validation={validation}
            selectedShopId={selectedShopId}
            onSelectShopId={setSelectedShopId}
            onCommitWorkbenchChange={onCommitWorkbenchChange}
            onJumpToEntity={handleSmartJump}
            onJumpToMapFloor={onJumpToMapFloor}
            onNotice={onNotice}
          />
        )}
      </div>
    </div>
  );
};
