import React, { useEffect, useState } from 'react';
import { explorerApi } from '../api/bridge';
import type { DriveInfo, KnownFolder, SubfolderItem, UILanguage } from '../api/types';
import {
  DriveFluentIcon,
  FolderIcon,
  GalleryFluentIcon,
  HomeFluentIcon,
  ThisPCFluentIcon,
  TrashFluentIcon,
} from '../icons/FluentIcons';
import { getStrings, translateFolderName } from '../utils/i18n';

interface NavigationPaneProps {
  width: number;
  language: UILanguage;
  currentLocation: string;
  refreshVersion: number;
  pinnedFolders: KnownFolder[];
  drives: DriveInfo[];
  showHiddenFiles: boolean;
  trashHasItems: boolean;
  onNavigate: (location: string) => void;
  onOpenInNewTab: (location: string) => void;
  onUnpinFolder: (path: string) => void;
  onDropPathsToFolder: (paths: string[], targetDir: string) => void;
}

const TreeNode: React.FC<{
  label: string;
  path: string;
  depth: number;
  isDrive?: boolean;
  isRemovable?: boolean;
  currentLocation: string;
  refreshVersion: number;
  showHiddenFiles: boolean;
  onNavigate: (loc: string) => void;
  onOpenInNewTab: (loc: string) => void;
  onDropPathsToFolder: (paths: string[], targetDir: string) => void;
}> = ({
  label,
  path,
  depth,
  isDrive,
  isRemovable,
  currentLocation,
  refreshVersion,
  showHiddenFiles,
  onNavigate,
  onOpenInNewTab,
  onDropPathsToFolder,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState<SubfolderItem[] | null>(null);
  const [dropHover, setDropHover] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    let cancelled = false;
    explorerApi
      .listSubfolders(path, showHiddenFiles)
      .then((subs) => {
        if (!cancelled) setChildren(subs);
      })
      .catch(() => {
        if (!cancelled) setChildren([]);
      });
    return () => {
      cancelled = true;
    };
  }, [expanded, path, showHiddenFiles, refreshVersion]);

  const toggleExpand = (e: React.MouseEvent) => {
    e.stopPropagation();
    setExpanded((prev) => !prev);
  };

  const active = currentLocation === path;

  return (
    <div>
      <div
        className={`nav-item ${active ? 'active' : ''} ${dropHover ? 'drop-target' : ''}`}
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={() => onNavigate(path)}
        onAuxClick={(e) => {
          if (e.button === 1) {
            e.preventDefault();
            onOpenInNewTab(path);
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDropHover(true);
        }}
        onDragLeave={() => setDropHover(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDropHover(false);
          const raw = e.dataTransfer.getData('application/x-macexplorer-paths');
          if (raw) {
            try {
              const paths = JSON.parse(raw) as string[];
              onDropPathsToFolder(paths, path);
            } catch {
              // ignore
            }
          }
        }}
        title={path}
      >
        <span className="nav-expand-arrow" onClick={toggleExpand}>
          {expanded ? '▾' : '▸'}
        </span>
        {isDrive ? <DriveFluentIcon size={17} removable={isRemovable} /> : <FolderIcon size={16} />}
        <span className="nav-label">{label}</span>
      </div>

      {expanded && children && (
        <div>
          {children.map((ch) => (
            <TreeNode
              key={ch.path}
              label={ch.name}
              path={ch.path}
              depth={depth + 1}
              currentLocation={currentLocation}
              refreshVersion={refreshVersion}
              showHiddenFiles={showHiddenFiles}
              onNavigate={onNavigate}
              onOpenInNewTab={onOpenInNewTab}
              onDropPathsToFolder={onDropPathsToFolder}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const NavigationPane: React.FC<NavigationPaneProps> = ({
  width,
  language,
  currentLocation,
  refreshVersion,
  pinnedFolders,
  drives,
  showHiddenFiles,
  trashHasItems,
  onNavigate,
  onOpenInNewTab,
  onUnpinFolder,
  onDropPathsToFolder,
}) => {
  const t = getStrings(language);
  const [quickOpen, setQuickOpen] = useState(true);
  const [thisPcOpen, setThisPcOpen] = useState(true);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  return (
    <aside className="nav-pane" style={{ width }} aria-label={t.navPane}>
      <div className="nav-section">
        <div
          id="nav-home"
          className={`nav-item ${currentLocation === 'explorer://home' ? 'active' : ''}`}
          onClick={() => onNavigate('explorer://home')}
          onAuxClick={(e) => e.button === 1 && onOpenInNewTab('explorer://home')}
        >
          <span className="nav-expand-arrow" />
          <HomeFluentIcon size={17} />
          <span className="nav-label">{t.home}</span>
        </div>

        <div
          id="nav-gallery"
          className={`nav-item ${currentLocation === 'explorer://gallery' ? 'active' : ''}`}
          onClick={() => onNavigate('explorer://gallery')}
          onAuxClick={(e) => e.button === 1 && onOpenInNewTab('explorer://gallery')}
        >
          <span className="nav-expand-arrow" />
          <GalleryFluentIcon size={17} />
          <span className="nav-label">{t.gallery}</span>
        </div>
      </div>

      <div className="nav-divider" />

      <div className="nav-section">
        <div
          className="nav-item"
          style={{ fontWeight: 600, fontSize: 12, color: 'var(--text-secondary)' }}
          onClick={() => setQuickOpen(!quickOpen)}
        >
          <span className="nav-expand-arrow">{quickOpen ? '▾' : '▸'}</span>
          <span className="nav-label">{t.quickAccess}</span>
        </div>

        {quickOpen &&
          pinnedFolders.map((pf) => (
            <div
              key={pf.path}
              className={`nav-item ${currentLocation === pf.path ? 'active' : ''} ${
                dropTarget === pf.path ? 'drop-target' : ''
              }`}
              style={{ paddingLeft: 20 }}
              onClick={() => onNavigate(pf.path)}
              onAuxClick={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  onOpenInNewTab(pf.path);
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDropTarget(pf.path);
              }}
              onDragLeave={() => setDropTarget(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDropTarget(null);
                const raw = e.dataTransfer.getData('application/x-macexplorer-paths');
                if (raw) {
                  try {
                    onDropPathsToFolder(JSON.parse(raw), pf.path);
                  } catch {
                    // ignore
                  }
                }
              }}
              title={pf.path}
            >
              <FolderIcon size={17} badge={pf.kind} />
              <span className="nav-label">{translateFolderName(pf.name, language)}</span>
              <span
                className="nav-pin-badge"
                title={t.unpinFromQuickAccess}
                onClick={(e) => {
                  e.stopPropagation();
                  onUnpinFolder(pf.path);
                }}
              >
                📌
              </span>
            </div>
          ))}
      </div>

      <div className="nav-divider" />

      <div className="nav-section">
        <div
          id="nav-this-pc"
          className={`nav-item ${currentLocation === 'explorer://this-pc' ? 'active' : ''}`}
          onClick={() => onNavigate('explorer://this-pc')}
          onAuxClick={(e) => e.button === 1 && onOpenInNewTab('explorer://this-pc')}
        >
          <span
            className="nav-expand-arrow"
            onClick={(e) => {
              e.stopPropagation();
              setThisPcOpen(!thisPcOpen);
            }}
          >
            {thisPcOpen ? '▾' : '▸'}
          </span>
          <ThisPCFluentIcon size={17} />
          <span className="nav-label">{t.thisPc}</span>
        </div>

        {thisPcOpen &&
          drives.map((drv) => (
            <TreeNode
              key={drv.mountPoint}
              label={drv.winLabel}
              path={drv.mountPoint}
              depth={1}
              isDrive
              isRemovable={drv.isRemovable}
              currentLocation={currentLocation}
              refreshVersion={refreshVersion}
              showHiddenFiles={showHiddenFiles}
              onNavigate={onNavigate}
              onOpenInNewTab={onOpenInNewTab}
              onDropPathsToFolder={onDropPathsToFolder}
            />
          ))}
      </div>

      <div className="nav-divider" />

      <div className="nav-section">
        <div
          id="nav-recycle-bin"
          className={`nav-item ${currentLocation === 'explorer://trash' ? 'active' : ''}`}
          onClick={() => onNavigate('explorer://trash')}
        >
          <span className="nav-expand-arrow" />
          <TrashFluentIcon size={17} hasItems={trashHasItems} />
          <span className="nav-label">{t.recycleBin}</span>
        </div>
      </div>
    </aside>
  );
};
