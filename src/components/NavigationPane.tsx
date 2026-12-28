import React, { useEffect, useRef, useState } from 'react';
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
  onReorderPinnedFolders: (next: KnownFolder[]) => void;
  onDropPathsToFolder: (paths: string[], targetDir: string) => void;
  externalDropHoverPath?: string | null;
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
  externalDropHoverPath?: string | null;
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
  externalDropHoverPath,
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
  const isDropActive = dropHover || externalDropHoverPath === path;

  return (
    <div>
      <div
        data-drop-folder-path={path}
        className={`nav-item ${active ? 'active' : ''} ${isDropActive ? 'drop-target' : ''}`}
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
              externalDropHoverPath={externalDropHoverPath}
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
  onReorderPinnedFolders,
  onDropPathsToFolder,
  externalDropHoverPath,
}) => {
  const t = getStrings(language);
  const [quickOpen, setQuickOpen] = useState(true);
  const [thisPcOpen, setThisPcOpen] = useState(true);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [draggingQaIdx, setDraggingQaIdx] = useState<number | null>(null);
  const [qaDropIndicator, setQaDropIndicator] = useState<{
    index: number;
    position: 'before' | 'after';
  } | null>(null);

  const qaListRef = useRef<HTMLDivElement | null>(null);
  const suppressQaClickRef = useRef(false);

  const handleQuickAccessMouseDown = (e: React.MouseEvent, fromIdx: number) => {
    if (e.button !== 0 || pinnedFolders.length <= 1) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('.nav-pin-badge')) return;

    const startY = e.clientY;
    let started = false;
    let latestTarget: { index: number; position: 'before' | 'after' } | null = null;

    const onMove = (ev: MouseEvent) => {
      if (!started) {
        if (Math.abs(ev.clientY - startY) < 5) return;
        started = true;
        suppressQaClickRef.current = true;
        setDraggingQaIdx(fromIdx);
        document.body.style.cursor = 'grabbing';
        document.body.style.userSelect = 'none';
      }
      ev.preventDefault();

      const container = qaListRef.current;
      if (!container) return;
      const rows = Array.from(container.querySelectorAll<HTMLElement>('[data-qa-index]'));
      if (rows.length === 0) return;

      let chosen: { index: number; position: 'before' | 'after' } | null = null;
      const firstRect = rows[0].getBoundingClientRect();
      const lastRect = rows[rows.length - 1].getBoundingClientRect();

      if (ev.clientY <= (firstRect.top + firstRect.bottom) / 2) {
        chosen = { index: 0, position: 'before' };
      } else if (ev.clientY >= (lastRect.top + lastRect.bottom) / 2) {
        chosen = { index: rows.length - 1, position: 'after' };
      } else {
        for (let i = 0; i < rows.length; i += 1) {
          const r = rows[i].getBoundingClientRect();
          if (ev.clientY >= r.top && ev.clientY <= r.bottom) {
            const mid = (r.top + r.bottom) / 2;
            chosen = { index: i, position: ev.clientY < mid ? 'before' : 'after' };
            break;
          }
          if (i < rows.length - 1) {
            const nextRect = rows[i + 1].getBoundingClientRect();
            if (ev.clientY > r.bottom && ev.clientY < nextRect.top) {
              chosen = { index: i, position: 'after' };
              break;
            }
          }
        }
      }

      if (chosen) {
        latestTarget = chosen;
        setQaDropIndicator(chosen);
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);

      if (started) {
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        setDraggingQaIdx(null);
        setQaDropIndicator(null);

        if (latestTarget) {
          const rawSlot =
            latestTarget.position === 'before' ? latestTarget.index : latestTarget.index + 1;
          if (rawSlot !== fromIdx && rawSlot !== fromIdx + 1) {
            const next = [...pinnedFolders];
            const [moved] = next.splice(fromIdx, 1);
            const adjustedSlot = rawSlot > fromIdx ? rawSlot - 1 : rawSlot;
            next.splice(adjustedSlot, 0, moved);
            onReorderPinnedFolders(next);
          }
        }

        window.setTimeout(() => {
          suppressQaClickRef.current = false;
        }, 80);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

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
          title={t.dragToReorderHint}
        >
          <span className="nav-expand-arrow">{quickOpen ? '▾' : '▸'}</span>
          <span className="nav-label">{t.quickAccess}</span>
        </div>

        {quickOpen && (
          <div ref={qaListRef}>
            {pinnedFolders.map((pf, idx) => {
              const isDragging = draggingQaIdx === idx;
              const showBefore =
                qaDropIndicator?.index === idx &&
                qaDropIndicator.position === 'before' &&
                draggingQaIdx !== idx &&
                draggingQaIdx !== idx - 1;
              const showAfter =
                qaDropIndicator?.index === idx &&
                qaDropIndicator.position === 'after' &&
                draggingQaIdx !== idx &&
                draggingQaIdx !== idx + 1;

              return (
                <div
                  key={pf.path}
                  data-qa-index={idx}
                  data-drop-folder-path={pf.path}
                  className={`nav-item qa-row ${currentLocation === pf.path ? 'active' : ''} ${
                    dropTarget === pf.path || externalDropHoverPath === pf.path ? 'drop-target' : ''
                  } ${isDragging ? 'qa-dragging' : ''} ${showBefore ? 'qa-drop-before' : ''} ${
                    showAfter ? 'qa-drop-after' : ''
                  }`}
                  style={{ paddingLeft: 12 }}
                  onMouseDown={(e) => handleQuickAccessMouseDown(e, idx)}
                  onClick={(e) => {
                    if (suppressQaClickRef.current) {
                      e.preventDefault();
                      e.stopPropagation();
                      return;
                    }
                    onNavigate(pf.path);
                  }}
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
                  title={`${pf.path}\n(${t.dragToReorderHint})`}
                >
                  <span className="nav-drag-grip" aria-hidden="true">
                    ⋮⋮
                  </span>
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
              );
            })}
          </div>
        )}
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
              externalDropHoverPath={externalDropHoverPath}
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
