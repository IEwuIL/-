import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Compass,
  GitBranch,
  Link2,
  ShieldAlert,
} from 'lucide-react';
import { getAllProjectGimmicks, getPuzzleDesignData } from '../workbench/puzzleDesignOps';
import { HistoryChangeMeta } from '../workbench';
import { CthulhuAbyssProject } from '../workbench/types';
import { ExternalMapFocusRequest } from './GridEditorView';
import { PuzzleRoomsNetworkPanel } from './PuzzleRoomsNetworkPanel';
import { PuzzleLinkFlowPanel } from './PuzzleLinkFlowPanel';
import { PuzzleStagesPanel } from './PuzzleStagesPanel';
import { PuzzleHazardsPanel } from './PuzzleHazardsPanel';
import { PuzzleDesignDocsPanel } from './PuzzleDesignDocsPanel';

export type PuzzleWorkspaceSubTab = 'rooms' | 'links' | 'puzzles' | 'hazards' | 'docs';

export interface ExternalPuzzleWorkspaceJump {
  subTab: PuzzleWorkspaceSubTab;
  targetId?: string;
  nonce: number;
}

interface MazePuzzleWorkspaceViewProps {
  project: CthulhuAbyssProject;
  externalJumpTarget?: ExternalPuzzleWorkspaceJump | null;
  onCommitWorkbenchChange: (
    updater: (prev: CthulhuAbyssProject) => CthulhuAbyssProject,
    meta: HistoryChangeMeta
  ) => void;
  onJumpToMapFocus: (focus: Omit<ExternalMapFocusRequest, 'nonce'>) => void;
  onNotice: (msg: string) => void;
}

export const MazePuzzleWorkspaceView: React.FC<MazePuzzleWorkspaceViewProps> = ({
  project,
  externalJumpTarget,
  onCommitWorkbenchChange,
  onJumpToMapFocus,
  onNotice,
}) => {
  const [subTab, setSubTab] = useState<PuzzleWorkspaceSubTab>('rooms');
  const [targetId, setTargetId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!externalJumpTarget) return;
    setSubTab(externalJumpTarget.subTab);
    setTargetId(externalJumpTarget.targetId);
  }, [externalJumpTarget]);

  const pd = getPuzzleDesignData(project);
  const gimmickCount = getAllProjectGimmicks(project).length;

  const tabs: Array<{
    id: PuzzleWorkspaceSubTab;
    label: string;
    count: number;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'rooms', label: '房间与特殊空间网', count: pd.rooms.length + pd.area_groups.length, Icon: Compass },
    { id: 'links', label: '机关联动逻辑流', count: pd.gimmick_links.length, Icon: Link2 },
    { id: 'puzzles', label: '多阶段与多分支谜题', count: pd.puzzles.length, Icon: GitBranch },
    { id: 'hazards', label: '危险区域与波次事件', count: pd.hazards.length, Icon: ShieldAlert },
    { id: 'docs', label: '设计资料与战斗笔记', count: pd.design_notes.length + pd.combat_docs.length, Icon: BookOpen },
  ];

  return (
    <div className="w-full h-full flex flex-col bg-wb-bg px-5 py-4 gap-3 overflow-hidden">
      <div className="w-[80%] mx-auto flex flex-wrap items-center justify-between gap-3 bg-wb-panel border border-wb-border rounded-xl px-4 py-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map(({ id, label, count, Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-wb-accent text-wb-accent-fg font-semibold'
                    : 'bg-wb-well text-wb-ink-2 hover:text-wb-ink-strong border border-wb-border-subtle'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
                <span className={`font-mono-tabular text-[11px] ${active ? 'opacity-85' : 'text-wb-muted'}`}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono-tabular text-wb-muted">
          <span>机关总数 {gimmickCount}</span>
          <span>·</span>
          <span>动态地图状态 {pd.map_states.length}</span>
          <span>·</span>
          <span>房间拓扑边 {pd.room_connections.length}</span>
        </div>
      </div>

      <div className="w-[80%] mx-auto flex-1 min-h-0">
        {subTab === 'rooms' && (
          <PuzzleRoomsNetworkPanel
            project={project}
            initialTargetId={targetId}
            onCommitWorkbenchChange={onCommitWorkbenchChange}
            onJumpToMapFocus={onJumpToMapFocus}
            onNotice={onNotice}
          />
        )}
        {subTab === 'links' && (
          <PuzzleLinkFlowPanel
            project={project}
            initialTargetId={targetId}
            onCommitWorkbenchChange={onCommitWorkbenchChange}
            onJumpToMapFocus={onJumpToMapFocus}
            onNotice={onNotice}
          />
        )}
        {subTab === 'puzzles' && (
          <PuzzleStagesPanel
            project={project}
            initialTargetId={targetId}
            onCommitWorkbenchChange={onCommitWorkbenchChange}
            onNotice={onNotice}
          />
        )}
        {subTab === 'hazards' && (
          <PuzzleHazardsPanel
            project={project}
            initialTargetId={targetId}
            onCommitWorkbenchChange={onCommitWorkbenchChange}
            onJumpToMapFocus={onJumpToMapFocus}
            onNotice={onNotice}
          />
        )}
        {subTab === 'docs' && (
          <PuzzleDesignDocsPanel
            project={project}
            initialTargetId={targetId}
            onCommitWorkbenchChange={onCommitWorkbenchChange}
            onNotice={onNotice}
          />
        )}
      </div>
    </div>
  );
};
