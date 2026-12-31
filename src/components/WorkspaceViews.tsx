import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { entryCacheKey, getRawFileUrl } from '../api/bridge';
import type {
  ClipboardState,
  DriveInfo,
  ExplorerPreferences,
  FileEntry,
  GroupByField,
  KnownFolder,
  SortDirection,
  SortField,
  ViewMode,
} from '../api/types';
import { DriveFluentIcon, FileEntryIcon, FolderIcon } from '../icons/FluentIcons';
import {
  displayFileName,
  formatBytes,
  formatDateTime,
  formatDriveCapacity,
  groupEntries,
} from '../utils/format';
import {
  getColumnMenuStrings,
  getStrings,
  translateFolderName,
  translateKind,
} from '../utils/i18n';

interface WorkspaceViewsProps {
  currentLocation: string;
  refreshVersion: number;
  entries: FileEntry[];
  recentFiles: FileEntry[];
  galleryImages: FileEntry[];
  pinnedFolders: KnownFolder[];
  allKnownFolders: KnownFolder[];
  drives: DriveInfo[];
  selectedPaths: Set<string>;
  renamingPath: string | null;
  clipboard: ClipboardState | null;
  viewMode: ViewMode;
  sortField: SortField;
  sortDir: SortDirection;
  groupBy: GroupByField;
  prefs: ExplorerPreferences;
  revealedFocus?: { path: string; seq: number } | null;
  isSearchActive: boolean;
  searchQuery: string;
  onSelectItem: (path: string, multiToggle: boolean, rangeSelect: boolean) => void;
  onSetSelectedPaths: (paths: Set<string>) => void;
  onActivateItem: (entry: FileEntry) => void;
  onNavigate: (loc: string) => void;
  onOpenInNewTab: (loc: string) => void;
  onContextMenuItem: (e: React.MouseEvent, entry: FileEntry) => void;
  onContextMenuBackground: (e: React.MouseEvent) => void;
  onCommitRename: (oldPath: string, newName: string) => void;
  onCancelRename: () => void;
  onSetSort: (field: SortField) => void;
  onDropPathsToFolder: (paths: string[], destDir: string) => void;
  onRestoreTrash: (trashIds?: string[]) => void;
  onEmptyTrash: () => void;
  onUpdatePrefs?: (patch: Partial<ExplorerPreferences>) => void;
  useNativeDragOut?: boolean;
  externalDropHoverPath?: string | null;
  onStartNativeDrag?: (paths: string[]) => void;
}

const DEFAULT_FIXED_COL_WIDTHS = {
  modified: 152,
  created: 152,
  type: 116,
  size: 84,
  permissions: 158,
};

const GALLERY_ZOOM_STORAGE_KEY = 'macexplorer_gallery_zoom_v1';
const COLUMN_LAYOUT_STORAGE_KEY = 'macexplorer_column_layout_v1';

interface StoredColumnLayout {
  colWidths: typeof DEFAULT_FIXED_COL_WIDTHS;
  minNameWidth: number;
  leftFlexSplit: number;
}

function loadInitialColumnLayout(): StoredColumnLayout {
  try {
    const raw = localStorage.getItem(COLUMN_LAYOUT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredColumnLayout>;
      const cw = parsed.colWidths || ({} as Partial<typeof DEFAULT_FIXED_COL_WIDTHS>);
      const clampCol = (val: unknown, fallback: number) =>
        typeof val === 'number' && Number.isFinite(val)
          ? Math.max(68, Math.min(520, Math.round(val)))
          : fallback;
      return {
        colWidths: {
          modified: clampCol(cw.modified, DEFAULT_FIXED_COL_WIDTHS.modified),
          created: clampCol(cw.created, DEFAULT_FIXED_COL_WIDTHS.created),
          type: clampCol(cw.type, DEFAULT_FIXED_COL_WIDTHS.type),
          size: clampCol(cw.size, DEFAULT_FIXED_COL_WIDTHS.size),
          permissions: clampCol(cw.permissions, DEFAULT_FIXED_COL_WIDTHS.permissions),
        },
        minNameWidth:
          typeof parsed.minNameWidth === 'number' && Number.isFinite(parsed.minNameWidth)
            ? Math.max(160, Math.round(parsed.minNameWidth))
            : 180,
        leftFlexSplit:
          typeof parsed.leftFlexSplit === 'number' && Number.isFinite(parsed.leftFlexSplit)
            ? Math.max(0.18, Math.min(0.82, parsed.leftFlexSplit))
            : 0.45,
      };
    }
  } catch {
    // ignore
  }
  return {
    colWidths: DEFAULT_FIXED_COL_WIDTHS,
    minNameWidth: 180,
    leftFlexSplit: 0.45,
  };
}

function loadInitialGalleryZoom(): number {
  try {
    const raw = localStorage.getItem(GALLERY_ZOOM_STORAGE_KEY);
    if (raw) {
      const n = Number(raw);
      if (Number.isFinite(n) && n >= 64 && n <= 320) {
        return n;
      }
    }
  } catch {
    // ignore
  }
  return 140;
}

const InlineRenameBox: React.FC<{
  entry: FileEntry;
  onCommit: (newName: string) => void;
  onCancel: () => void;
}> = ({ entry, onCommit, onCancel }) => {
  const [val, setVal] = useState(entry.name);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    if (!entry.isDir && entry.extension && entry.name.includes('.') && !entry.name.startsWith('.')) {
      const dotIdx = entry.name.lastIndexOf('.');
      el.setSelectionRange(0, dotIdx > 0 ? dotIdx : entry.name.length);
    } else {
      el.select();
    }
  }, [entry]);

  return (
    <input
      ref={inputRef}
      className="inline-rename-input"
      value={val}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onChange={(e) => setVal(e.target.value)}
      onBlur={() => {
        if (val.trim() && val.trim() !== entry.name) {
          onCommit(val.trim());
        } else {
          onCancel();
        }
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          if (val.trim() && val.trim() !== entry.name) {
            onCommit(val.trim());
          } else {
            onCancel();
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          onCancel();
        }
      }}
    />
  );
};

export const WorkspaceViews: React.FC<WorkspaceViewsProps> = (props) => {
  const {
    currentLocation,
    entries,
    recentFiles,
    galleryImages,
    pinnedFolders,
    allKnownFolders,
    drives,
    selectedPaths,
    renamingPath,
    clipboard,
    viewMode,
    sortField,
    sortDir,
    groupBy,
    prefs,
    isSearchActive,
    searchQuery,
  } = props;

  const t = getStrings(prefs.language);
  const colMenuT = getColumnMenuStrings(prefs.language);
  const showCreatedCol = prefs.showCreatedColumn !== false;
  const showPermissionsCol = prefs.showPermissionsColumn !== false;

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [colWidths, setColWidths] = useState(() => loadInitialColumnLayout().colWidths);
  const [minNameWidth, setMinNameWidth] = useState<number>(
    () => loadInitialColumnLayout().minNameWidth
  );
  const [leftFlexSplit, setLeftFlexSplit] = useState<number>(
    () => loadInitialColumnLayout().leftFlexSplit
  );
  const [headerMenu, setHeaderMenu] = useState<{
    x: number;
    y: number;
    showPermissionsToggle: boolean;
  } | null>(null);
  const [galleryZoom, setGalleryZoom] = useState<number>(loadInitialGalleryZoom);
  const [dropHoverPath, setDropHoverPath] = useState<string | null>(null);
  const [selectedDrive, setSelectedDrive] = useState<string | null>(null);
  const [flashRevealedPath, setFlashRevealedPath] = useState<string | null>(null);
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(
    null
  );

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        COLUMN_LAYOUT_STORAGE_KEY,
        JSON.stringify({ colWidths, minNameWidth, leftFlexSplit })
      );
    } catch {
      // ignore
    }
  }, [colWidths, minNameWidth, leftFlexSplit]);

  useEffect(() => {
    if (!headerMenu) return;
    const onDown = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target?.closest('.col-header-context-menu')) return;
      setHeaderMenu(null);
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        setHeaderMenu(null);
      }
    };
    const onBlurOrScroll = () => setHeaderMenu(null);
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', onBlurOrScroll);
    window.addEventListener('scroll', onBlurOrScroll, true);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', onBlurOrScroll);
      window.removeEventListener('scroll', onBlurOrScroll, true);
    };
  }, [headerMenu]);

  const updateGalleryZoom = (next: number) => {
    const clamped = Math.max(64, Math.min(320, next));
    setGalleryZoom(clamped);
    try {
      localStorage.setItem(GALLERY_ZOOM_STORAGE_KEY, String(clamped));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!props.revealedFocus) return;
    const targetPath = props.revealedFocus.path;
    setFlashRevealedPath(targetPath);

    const tryScrollToTarget = (): boolean => {
      const container = scrollContainerRef.current;
      if (!container) return false;
      const nodes = container.querySelectorAll<HTMLElement>('[data-entry-path]');
      for (const node of Array.from(nodes)) {
        if (node.getAttribute('data-entry-path') === targetPath) {
          node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
          return true;
        }
      }
      return false;
    };

    let retryTimer: number | null = null;
    const raf = window.requestAnimationFrame(() => {
      if (!tryScrollToTarget()) {
        retryTimer = window.setTimeout(() => {
          tryScrollToTarget();
        }, 65);
      }
    });

    const timer = window.setTimeout(() => {
      setFlashRevealedPath((curr) => (curr === targetPath ? null : curr));
    }, 1700);

    return () => {
      window.cancelAnimationFrame(raf);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      window.clearTimeout(timer);
    };
  }, [props.revealedFocus]);

  const toggleGroup = (k: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const resetDefaultColumnWidths = () => {
    setColWidths(DEFAULT_FIXED_COL_WIDTHS);
    setMinNameWidth(180);
    setLeftFlexSplit(0.45);
    try {
      localStorage.removeItem(COLUMN_LAYOUT_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const startFixedColumnResize = (
    e: React.MouseEvent,
    col: keyof typeof DEFAULT_FIXED_COL_WIDTHS
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startW = colWidths[col];

    const onMove = (ev: MouseEvent) => {
      const next = Math.max(68, Math.min(520, startW + (ev.clientX - startX)));
      setColWidths((prev) => ({ ...prev, [col]: next }));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startNameMinResize = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const thEl = (e.currentTarget as HTMLElement).closest('th');
    const currentThW = thEl ? Math.max(160, thEl.getBoundingClientRect().width - 20) : minNameWidth;
    const startX = e.clientX;

    const onMove = (ev: MouseEvent) => {
      const next = Math.max(160, Math.round(currentThW + (ev.clientX - startX)));
      setMinNameWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startFlexSplitResize = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const firstTh = (e.currentTarget as HTMLElement).closest('th');
    const secondTh = firstTh?.nextElementSibling as HTMLElement | null;
    if (!firstTh || !secondTh) return;
    const startW1 = Math.max(100, firstTh.getBoundingClientRect().width - 20);
    const startW2 = Math.max(100, secondTh.getBoundingClientRect().width);
    const totalFlex = Math.max(200, startW1 + startW2);
    const startX = e.clientX;

    const onMove = (ev: MouseEvent) => {
      const nextW1 = Math.max(110, Math.min(totalFlex - 110, startW1 + (ev.clientX - startX)));
      setLeftFlexSplit(Math.max(0.18, Math.min(0.82, nextW1 / totalFlex)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const openHeaderContextMenu = (e: React.MouseEvent, showPermissionsToggle: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, Math.max(16, window.innerWidth - 260));
    const y = Math.min(e.clientY, Math.max(16, window.innerHeight - 190));
    setHeaderMenu({ x, y, showPermissionsToggle });
  };

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    const isTableGutter = Boolean(target.closest('.details-td-gutter'));
    if (
      (!isTableGutter && target.closest('[data-entry-path]')) ||
      target.closest('.known-folder-card') ||
      target.closest('.drive-tile') ||
      target.closest('.group-header') ||
      target.closest('thead') ||
      target.closest('input') ||
      target.closest('button')
    ) {
      return;
    }

    if (document.activeElement instanceof HTMLButtonElement) {
      document.activeElement.blur();
    }

    if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
      props.onSetSelectedPaths(new Set());
    }

    const startX = e.clientX;
    const startY = e.clientY;
    let active = false;
    const TABLE_GUTTER_PX = 20;

    const onMove = (ev: MouseEvent) => {
      if (!active && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) {
        return;
      }
      active = true;
      const rect = {
        x1: Math.min(startX, ev.clientX),
        y1: Math.min(startY, ev.clientY),
        x2: Math.max(startX, ev.clientX),
        y2: Math.max(startY, ev.clientY),
      };
      setMarquee(rect);

      const container = scrollContainerRef.current;
      if (!container) return;
      const nodes = container.querySelectorAll<HTMLElement>('[data-entry-path]');
      const hit = new Set<string>();
      nodes.forEach((node) => {
        const r = node.getBoundingClientRect();
        const isTr = node.tagName === 'TR';
        const rowLeft = isTr ? r.left + TABLE_GUTTER_PX : r.left;
        const rowRight = isTr ? r.right - TABLE_GUTTER_PX : r.right;
        const intersects = !(
          rowRight < rect.x1 ||
          rowLeft > rect.x2 ||
          r.bottom < rect.y1 ||
          r.top > rect.y2
        );
        const p = node.getAttribute('data-entry-path');
        if (intersects && p) {
          hit.add(p);
        }
      });
      props.onSetSelectedPaths(hit);
    };

    const onUp = () => {
      setMarquee(null);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const renderMarqueeOverlay = () => (
    <>
      {marquee &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="marquee-rect"
            style={{
              left: marquee.x1,
              top: marquee.y1,
              width: Math.max(1, marquee.x2 - marquee.x1),
              height: Math.max(1, marquee.y2 - marquee.y1),
            }}
          />,
          document.body
        )}
      {headerMenu && (
        <div
          className="floating-menu col-header-context-menu"
          style={{ left: headerMenu.x, top: headerMenu.y, minWidth: 214, zIndex: 140 }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <div className="menu-section-title">{colMenuT.columnsHeader}</div>
          <button type="button" className="menu-item" disabled style={{ opacity: 0.7 }}>
            <span>{t.colName}</span>
            <span>✓</span>
          </button>
          <button type="button" className="menu-item" disabled style={{ opacity: 0.7 }}>
            <span>{t.colDateModified}</span>
            <span>✓</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onUpdatePrefs?.({ showCreatedColumn: !showCreatedCol });
              setHeaderMenu(null);
            }}
          >
            <span>{t.dateCreated}</span>
            <span>{showCreatedCol ? '✓' : ''}</span>
          </button>
          {headerMenu.showPermissionsToggle && (
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                props.onUpdatePrefs?.({ showPermissionsColumn: !showPermissionsCol });
                setHeaderMenu(null);
              }}
            >
              <span>{t.colPermissions}</span>
              <span>{showPermissionsCol ? '✓' : ''}</span>
            </button>
          )}
          <div className="menu-sep" />
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              resetDefaultColumnWidths();
              setHeaderMenu(null);
            }}
          >
            <span>{colMenuT.resetColumnWidths}</span>
          </button>
        </div>
      )}
    </>
  );

  const renderTableGutterCell = () => (
    <td
      className="details-td-gutter"
      aria-hidden="true"
      data-drop-folder-path={
        !currentLocation.startsWith('explorer://') ? currentLocation : undefined
      }
      onClick={(e) => {
        e.stopPropagation();
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
          props.onSetSelectedPaths(new Set());
        }
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
      }}
      onAuxClick={(e) => {
        e.stopPropagation();
      }}
      onDragOver={(e) => {
        e.stopPropagation();
        setDropHoverPath(null);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        props.onContextMenuBackground(e);
      }}
    />
  );

  const isCutItem = (path: string) => Boolean(clipboard?.isCut && clipboard.paths.includes(path));

  const handleEntryClick = (e: React.MouseEvent, entry: FileEntry) => {
    e.stopPropagation();
    if (document.activeElement instanceof HTMLButtonElement) {
      document.activeElement.blur();
    }
    const multi = e.ctrlKey || e.metaKey;
    const range = e.shiftKey;
    props.onSelectItem(entry.path, multi, range);
    if (prefs.singleClickToOpen && !multi && !range && renamingPath !== entry.path) {
      props.onActivateItem(entry);
    }
  };

  const handleEntryDoubleClick = (e: React.MouseEvent, entry: FileEntry) => {
    e.stopPropagation();
    if (!prefs.singleClickToOpen && renamingPath !== entry.path) {
      props.onActivateItem(entry);
    }
  };

  const isFolderDropTargetActive = (path: string) =>
    dropHoverPath === path || props.externalDropHoverPath === path;

  const bindDragSource = (entry: FileEntry) => {
    if (renamingPath === entry.path) {
      return { draggable: false };
    }
    if (props.useNativeDragOut) {
      return {
        draggable: false,
        onDragStart: (e: React.DragEvent) => {
          e.preventDefault();
        },
        onMouseDown: (e: React.MouseEvent) => {
          if (e.button !== 0) return;
          const target = e.target as HTMLElement | null;
          if (target?.closest('input, button, .col-resizer, .details-td-gutter')) return;

          const startX = e.clientX;
          const startY = e.clientY;
          let cleaned = false;

          const cleanup = () => {
            if (cleaned) return;
            cleaned = true;
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
          };

          const onMove = (ev: MouseEvent) => {
            if ((ev.buttons & 1) === 0) {
              cleanup();
              return;
            }
            if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) {
              return;
            }
            cleanup();
            let draggingPaths: string[];
            if (selectedPaths.has(entry.path)) {
              draggingPaths = Array.from(selectedPaths);
            } else {
              draggingPaths = [entry.path];
              props.onSetSelectedPaths(new Set([entry.path]));
            }
            props.onStartNativeDrag?.(draggingPaths);
          };

          const onUp = () => {
            cleanup();
          };

          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        },
      };
    }

    return {
      draggable: true,
      onDragStart: (e: React.DragEvent) => {
        const draggingPaths = selectedPaths.has(entry.path)
          ? Array.from(selectedPaths)
          : [entry.path];
        e.dataTransfer.setData('application/x-macexplorer-paths', JSON.stringify(draggingPaths));
        e.dataTransfer.effectAllowed = 'copyMove';
      },
    };
  };

  const bindFolderDropTarget = (entry: FileEntry) => {
    if (!entry.isDir || entry.isAppBundle) return {};
    return {
      'data-drop-folder-path': entry.path,
      onDragOver: (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDropHoverPath(entry.path);
      },
      onDragLeave: () => setDropHoverPath(null),
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDropHoverPath(null);
        const raw = e.dataTransfer.getData('application/x-macexplorer-paths');
        if (raw) {
          try {
            const paths = JSON.parse(raw) as string[];
            props.onDropPathsToFolder(paths, entry.path);
          } catch {
            // ignore
          }
        }
      },
    };
  };

  /* -------------------- Special Route 1: HOME -------------------- */
  if (currentLocation === 'explorer://home' && !isSearchActive) {
    const qaCollapsed = Boolean(collapsedGroups['home-qa']);
    const recCollapsed = Boolean(collapsedGroups['home-recent']);
    return (
      <main
        className={`main-canvas ${prefs.compactView ? 'explorer-compact' : ''}`}
        onContextMenu={props.onContextMenuBackground}
      >
        <div className="workspace-scroll" ref={scrollContainerRef} onMouseDown={handleCanvasMouseDown}>
          <section className="group-section">
            <div className="group-header" onClick={() => toggleGroup('home-qa')}>
              <span>{qaCollapsed ? '▸' : '▾'}</span>
              <span>{t.quickAccess}</span>
              <span className="group-count">({pinnedFolders.length})</span>
              <div className="group-header-line" />
            </div>
            {!qaCollapsed && (
              <div className="thispc-folders-grid">
                {pinnedFolders.map((pf) => (
                  <div
                    key={pf.path}
                    data-drop-folder-path={pf.path}
                    className={`known-folder-card ${
                      isFolderDropTargetActive(pf.path) ? 'drop-target' : ''
                    }`}
                    onClick={() => {
                      if (prefs.singleClickToOpen) props.onNavigate(pf.path);
                    }}
                    onDoubleClick={() => props.onNavigate(pf.path)}
                    onAuxClick={(e) => e.button === 1 && props.onOpenInNewTab(pf.path)}
                    title={pf.path}
                  >
                    <FolderIcon size={36} badge={pf.kind} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 13,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {translateFolderName(pf.name, prefs.language)}
                      </div>
                      <div className="card-meta-sub">{pf.path}</div>
                    </div>
                    <span style={{ opacity: 0.65 }}>📌</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="group-section">
            <div className="group-header" onClick={() => toggleGroup('home-recent')}>
              <span>{recCollapsed ? '▸' : '▾'}</span>
              <span>{t.recentFiles}</span>
              <span className="group-count">({recentFiles.length})</span>
              <div className="group-header-line" />
            </div>
            {!recCollapsed &&
              (() => {
                const homeFixedPx =
                  colWidths.modified + (showCreatedCol ? colWidths.created : 0) + colWidths.size;
                const homeTotalFixed = 40 + homeFixedPx;
                return (
                  <div className="details-table-wrap">
                    <table
                      className="details-table"
                      style={{ minWidth: homeTotalFixed + 300 }}
                    >
                      <colgroup>
                        <col style={{ width: 20 }} />
                        <col
                          style={{
                            width: `calc((100% - ${homeTotalFixed}px) * ${leftFlexSplit.toFixed(4)})`,
                          }}
                        />
                        <col
                          style={{
                            width: `calc((100% - ${homeTotalFixed}px) * ${(
                              1 - leftFlexSplit
                            ).toFixed(4)})`,
                          }}
                        />
                        <col style={{ width: colWidths.modified }} />
                        {showCreatedCol && <col style={{ width: colWidths.created }} />}
                        <col style={{ width: colWidths.size }} />
                        <col style={{ width: 20 }} />
                      </colgroup>
                      <thead
                        className="details-thead"
                        onContextMenu={(e) => openHeaderContextMenu(e, false)}
                      >
                        <tr>
                          <th colSpan={2} className="details-th details-th-first">
                            {t.colName}
                            <span
                              className="col-resizer"
                              onMouseDown={startFlexSplitResize}
                              onDoubleClick={resetDefaultColumnWidths}
                            />
                          </th>
                          <th className="details-th">{t.colLocation}</th>
                          <th className="details-th">
                            {t.colDateModified}
                            <span
                              className="col-resizer"
                              onMouseDown={(e) => startFixedColumnResize(e, 'modified')}
                              onDoubleClick={resetDefaultColumnWidths}
                            />
                          </th>
                          {showCreatedCol && (
                            <th className="details-th">
                              {t.dateCreated}
                              <span
                                className="col-resizer"
                                onMouseDown={(e) => startFixedColumnResize(e, 'created')}
                                onDoubleClick={resetDefaultColumnWidths}
                              />
                            </th>
                          )}
                          <th colSpan={2} className="details-th col-size details-th-last">
                            {t.colSize}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentFiles.map((entry) => {
                          const selected = selectedPaths.has(entry.path);
                          return (
                            <tr
                              key={entry.path}
                              data-entry-path={entry.path}
                              className={`details-row ${selected ? 'selected' : ''}`}
                              onClick={(e) => handleEntryClick(e, entry)}
                              onDoubleClick={(e) => handleEntryDoubleClick(e, entry)}
                              onContextMenu={(e) => props.onContextMenuItem(e, entry)}
                              {...bindDragSource(entry)}
                            >
                              {renderTableGutterCell()}
                              <td className="details-td-first">
                                <div className="cell-name-inner">
                                  <FileEntryIcon entry={entry} size={18} />
                                  <span>{displayFileName(entry, prefs.showFileExtensions)}</span>
                                </div>
                              </td>
                              <td className="mono-meta">{entry.parentPath}</td>
                              <td className="mono-meta">{formatDateTime(entry.modifiedMs)}</td>
                              {showCreatedCol && (
                                <td className="mono-meta">{formatDateTime(entry.createdMs)}</td>
                              )}
                              <td
                                className="mono-meta details-td-last"
                                style={{ textAlign: 'right' }}
                              >
                                {formatBytes(entry.size, entry.isDir)}
                              </td>
                              {renderTableGutterCell()}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
          </section>
          <div className="workspace-blank-tail" />
        </div>
        {renderMarqueeOverlay()}
      </main>
    );
  }

  /* -------------------- Special Route 2: THIS PC -------------------- */
  if (currentLocation === 'explorer://this-pc' && !isSearchActive) {
    const foldersCollapsed = Boolean(collapsedGroups['pc-folders']);
    const drivesCollapsed = Boolean(collapsedGroups['pc-drives']);
    return (
      <main
        className={`main-canvas ${prefs.compactView ? 'explorer-compact' : ''}`}
        onContextMenu={props.onContextMenuBackground}
      >
        <div className="workspace-scroll" ref={scrollContainerRef} onMouseDown={handleCanvasMouseDown}>
          <section className="group-section">
            <div className="group-header" onClick={() => toggleGroup('pc-folders')}>
              <span>{foldersCollapsed ? '▸' : '▾'}</span>
              <span>{t.folders}</span>
              <span className="group-count">({allKnownFolders.length})</span>
              <div className="group-header-line" />
            </div>
            {!foldersCollapsed && (
              <div className="thispc-folders-grid">
                {allKnownFolders.map((kf) => (
                  <div
                    key={kf.path}
                    data-drop-folder-path={kf.path}
                    className={`known-folder-card ${
                      isFolderDropTargetActive(kf.path) ? 'drop-target' : ''
                    }`}
                    onClick={() => {
                      if (prefs.singleClickToOpen) props.onNavigate(kf.path);
                    }}
                    onDoubleClick={() => props.onNavigate(kf.path)}
                    onAuxClick={(e) => e.button === 1 && props.onOpenInNewTab(kf.path)}
                  >
                    <FolderIcon size={36} badge={kf.kind} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>
                        {translateFolderName(kf.name, prefs.language)}
                      </div>
                      <div className="card-meta-sub">{t.systemFolder}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="group-section">
            <div className="group-header" onClick={() => toggleGroup('pc-drives')}>
              <span>{drivesCollapsed ? '▸' : '▾'}</span>
              <span>{t.devicesAndDrives}</span>
              <span className="group-count">({drives.length})</span>
              <div className="group-header-line" />
            </div>
            {!drivesCollapsed && (
              <div className="drives-grid">
                {drives.map((drv) => {
                  const pct =
                    drv.totalBytes > 0
                      ? Math.min(100, Math.round((drv.usedBytes / drv.totalBytes) * 100))
                      : 0;
                  const critical = pct >= 90;
                  return (
                    <div
                      key={drv.mountPoint}
                      data-drop-folder-path={drv.mountPoint}
                      className={`drive-tile ${selectedDrive === drv.mountPoint ? 'selected' : ''} ${
                        isFolderDropTargetActive(drv.mountPoint) ? 'drop-target' : ''
                      }`}
                      onClick={() => {
                        setSelectedDrive(drv.mountPoint);
                        if (prefs.singleClickToOpen) props.onNavigate(drv.mountPoint);
                      }}
                      onDoubleClick={() => props.onNavigate(drv.mountPoint)}
                      onAuxClick={(e) => e.button === 1 && props.onOpenInNewTab(drv.mountPoint)}
                      title={`${drv.mountPoint} • ${drv.fileSystem} (${pct}%)`}
                    >
                      <DriveFluentIcon size={42} removable={drv.isRemovable} />
                      <div className="drive-info-col">
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <strong style={{ fontSize: 13 }}>{drv.winLabel}</strong>
                          <span className="mono-meta">{drv.fileSystem}</span>
                        </div>
                        <div className="drive-capacity-track">
                          <div
                            className={`drive-capacity-fill ${critical ? 'critical' : ''}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="card-meta-sub">
                          {formatDriveCapacity(drv.availableBytes, drv.totalBytes, prefs.language)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          <div className="workspace-blank-tail" />
        </div>
        {renderMarqueeOverlay()}
      </main>
    );
  }

  /* -------------------- Special Route 3: GALLERY -------------------- */
  if (currentLocation === 'explorer://gallery' && !isSearchActive) {
    const isUltraCompact = galleryZoom < 92;
    const isCompact = galleryZoom < 120;
    const gridGap = isUltraCompact ? 6 : isCompact ? 8 : 12;
    const cardPadding = isUltraCompact ? '4px 4px' : isCompact ? '6px 5px' : '8px 6px';
    const cardGap = isUltraCompact ? 3 : isCompact ? 4 : 6;
    const thumbHeight = Math.round(galleryZoom * (isUltraCompact ? 0.68 : 0.72));

    return (
      <main className="main-canvas" onContextMenu={props.onContextMenuBackground}>
        <div className="workspace-banner">
          <div>
            <strong>{t.galleryBanner(galleryImages.length)}</strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t.thumbnailSize}</span>
            <input
              type="range"
              min={64}
              max={320}
              step={4}
              value={galleryZoom}
              onChange={(e) => updateGalleryZoom(Number(e.target.value))}
            />
          </div>
        </div>
        <div className="workspace-scroll" ref={scrollContainerRef} onMouseDown={handleCanvasMouseDown}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(auto-fill, minmax(${galleryZoom}px, 1fr))`,
              gap: gridGap,
              padding: isUltraCompact
                ? '10px var(--canvas-gutter-right) 10px var(--canvas-gutter-left)'
                : '14px var(--canvas-gutter-right) 14px var(--canvas-gutter-left)',
            }}
          >
            {galleryImages.map((img) => {
              const selected = selectedPaths.has(img.path);
              return (
                <div
                  key={img.path}
                  data-entry-path={img.path}
                  className={`grid-card ${selected ? 'selected' : ''} ${
                    flashRevealedPath === img.path ? 'revealed-flash' : ''
                  }`}
                  style={{ padding: cardPadding, gap: cardGap }}
                  onClick={(e) => handleEntryClick(e, img)}
                  onDoubleClick={(e) => handleEntryDoubleClick(e, img)}
                  onContextMenu={(e) => props.onContextMenuItem(e, img)}
                  title={img.name}
                  {...bindDragSource(img)}
                >
                  <img
                    src={getRawFileUrl(img.path, entryCacheKey(img, props.refreshVersion))}
                    alt={img.name}
                    draggable={false}
                    style={{
                      width: '100%',
                      height: thumbHeight,
                      objectFit: 'cover',
                      borderRadius: 'var(--radius-sm)',
                    }}
                    loading="lazy"
                  />
                  <div
                    className="card-title"
                    style={{
                      fontSize: isUltraCompact ? 10.5 : isCompact ? 11.5 : 12.5,
                      WebkitLineClamp: isUltraCompact ? 1 : 2,
                    }}
                  >
                    {displayFileName(img, prefs.showFileExtensions)}
                  </div>
                  <div
                    className="card-meta-sub"
                    style={{ fontSize: isUltraCompact ? 9.5 : isCompact ? 10.5 : 11.5 }}
                  >
                    {formatDateTime(img.modifiedMs)}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="workspace-blank-tail" />
        </div>
        {renderMarqueeOverlay()}
      </main>
    );
  }

  /* -------------------- Special Route 4: RECYCLE BIN (TRASH) -------------------- */
  if (currentLocation === 'explorer://trash' && !isSearchActive) {
    const selectedTrashIds = entries
      .filter((e) => selectedPaths.has(e.path) && e.trashId)
      .map((e) => e.trashId!);

    return (
      <main className="main-canvas" onContextMenu={props.onContextMenuBackground}>
        <div className="workspace-banner">
          <div>
            <strong>{t.recycleBinBanner(entries.length)}</strong>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn-secondary"
              disabled={entries.length === 0}
              onClick={() =>
                props.onRestoreTrash(
                  selectedTrashIds.length > 0
                    ? selectedTrashIds
                    : entries.map((e) => e.trashId!).filter(Boolean)
                )
              }
            >
              {selectedTrashIds.length > 0
                ? t.restoreSelected(selectedTrashIds.length)
                : t.restoreAll}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={entries.length === 0}
              onClick={props.onEmptyTrash}
            >
              {t.emptyRecycleBin}
            </button>
          </div>
        </div>

        <div className="workspace-scroll" ref={scrollContainerRef} onMouseDown={handleCanvasMouseDown}>
          {entries.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
              {t.recycleBinEmpty}
            </div>
          ) : (
            (() => {
              const trashFixedPx = colWidths.modified + colWidths.type + colWidths.size;
              const trashTotalFixed = 40 + trashFixedPx;
              return (
                <div className="details-table-wrap">
                  <table
                    className="details-table"
                    style={{ minWidth: trashTotalFixed + 300 }}
                  >
                    <colgroup>
                      <col style={{ width: 20 }} />
                      <col
                        style={{
                          width: `calc((100% - ${trashTotalFixed}px) * ${leftFlexSplit.toFixed(4)})`,
                        }}
                      />
                      <col
                        style={{
                          width: `calc((100% - ${trashTotalFixed}px) * ${(
                            1 - leftFlexSplit
                          ).toFixed(4)})`,
                        }}
                      />
                      <col style={{ width: colWidths.modified }} />
                      <col style={{ width: colWidths.type }} />
                      <col style={{ width: colWidths.size }} />
                      <col style={{ width: 20 }} />
                    </colgroup>
                    <thead className="details-thead">
                      <tr>
                        <th colSpan={2} className="details-th details-th-first">
                          {t.colName}
                          <span
                            className="col-resizer"
                            onMouseDown={startFlexSplitResize}
                            onDoubleClick={resetDefaultColumnWidths}
                          />
                        </th>
                        <th className="details-th">{t.colOriginalLocation}</th>
                        <th className="details-th">
                          {t.colDateDeleted}
                          <span
                            className="col-resizer"
                            onMouseDown={(e) => startFixedColumnResize(e, 'modified')}
                            onDoubleClick={resetDefaultColumnWidths}
                          />
                        </th>
                        <th className="details-th">
                          {t.colType}
                          <span
                            className="col-resizer"
                            onMouseDown={(e) => startFixedColumnResize(e, 'type')}
                            onDoubleClick={resetDefaultColumnWidths}
                          />
                        </th>
                        <th colSpan={2} className="details-th col-size details-th-last">
                          {t.colSize}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((entry) => {
                        const selected = selectedPaths.has(entry.path);
                        return (
                          <tr
                            key={entry.path}
                            data-entry-path={entry.path}
                            className={`details-row ${selected ? 'selected' : ''}`}
                            onClick={(e) => handleEntryClick(e, entry)}
                            onContextMenu={(e) => props.onContextMenuItem(e, entry)}
                          >
                            {renderTableGutterCell()}
                            <td className="details-td-first">
                              <div className="cell-name-inner">
                                <FileEntryIcon entry={entry} size={18} />
                                <span>{entry.name}</span>
                              </div>
                            </td>
                            <td className="mono-meta">{entry.originalPath || '—'}</td>
                            <td className="mono-meta">{formatDateTime(entry.deletedAtMs)}</td>
                            <td>{translateKind(entry.kind, prefs.language)}</td>
                            <td
                              className="mono-meta details-td-last"
                              style={{ textAlign: 'right' }}
                            >
                              {formatBytes(entry.size, entry.isDir)}
                            </td>
                            {renderTableGutterCell()}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })()
          )}
          <div className="workspace-blank-tail" />
        </div>
        {renderMarqueeOverlay()}
      </main>
    );
  }

  /* -------------------- Standard Folder & Search Results (All 8 Views) -------------------- */
  const groups = groupEntries(entries, groupBy, prefs.language, (k) =>
    translateKind(k, prefs.language)
  );

  const renderEntryLabel = (entry: FileEntry) => {
    if (renamingPath === entry.path) {
      return (
        <InlineRenameBox
          entry={entry}
          onCommit={(newName) => props.onCommitRename(entry.path, newName)}
          onCancel={props.onCancelRename}
        />
      );
    }
    return <span>{displayFileName(entry, prefs.showFileExtensions)}</span>;
  };

  const renderItemsForView = (items: FileEntry[]) => {
    if (viewMode === 'details') {
      const showPermInFolder = !isSearchActive && showPermissionsCol;
      const fixedRightPx =
        colWidths.modified +
        (showCreatedCol ? colWidths.created : 0) +
        colWidths.type +
        colWidths.size +
        (showPermInFolder ? colWidths.permissions : 0);
      const totalFixedWithGutters = 40 + fixedRightPx;
      const tableMinWidth = isSearchActive
        ? totalFixedWithGutters + 300
        : totalFixedWithGutters + minNameWidth;

      return (
        <div className="details-table-wrap">
          <table className="details-table" style={{ minWidth: tableMinWidth }}>
            <colgroup>
              <col style={{ width: 20 }} />
              {isSearchActive ? (
                <>
                  <col
                    style={{
                      width: `calc((100% - ${totalFixedWithGutters}px) * ${leftFlexSplit.toFixed(
                        4
                      )})`,
                    }}
                  />
                  <col
                    style={{
                      width: `calc((100% - ${totalFixedWithGutters}px) * ${(
                        1 - leftFlexSplit
                      ).toFixed(4)})`,
                    }}
                  />
                </>
              ) : (
                <col />
              )}
              <col style={{ width: colWidths.modified }} />
              {showCreatedCol && <col style={{ width: colWidths.created }} />}
              <col style={{ width: colWidths.type }} />
              <col style={{ width: colWidths.size }} />
              {showPermInFolder && <col style={{ width: colWidths.permissions }} />}
              <col style={{ width: 20 }} />
            </colgroup>
            <thead
              className="details-thead"
              onContextMenu={(e) => openHeaderContextMenu(e, !isSearchActive)}
            >
              <tr>
                <th
                  colSpan={2}
                  className="details-th details-th-first"
                  onClick={() => props.onSetSort('name')}
                >
                  {t.colName} {sortField === 'name' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                  <span
                    className="col-resizer"
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={isSearchActive ? startFlexSplitResize : startNameMinResize}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      resetDefaultColumnWidths();
                    }}
                  />
                </th>
                {isSearchActive && <th className="details-th">{t.colLocation}</th>}
                <th
                  className="details-th"
                  onClick={() => props.onSetSort('modified')}
                >
                  {t.colDateModified}{' '}
                  {sortField === 'modified' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                  <span
                    className="col-resizer"
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => startFixedColumnResize(e, 'modified')}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      resetDefaultColumnWidths();
                    }}
                  />
                </th>
                {showCreatedCol && (
                  <th
                    className="details-th"
                    onClick={() => props.onSetSort('created')}
                  >
                    {t.dateCreated}{' '}
                    {sortField === 'created' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                    <span
                      className="col-resizer"
                      onClick={(e) => e.stopPropagation()}
                      onMouseDown={(e) => startFixedColumnResize(e, 'created')}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        resetDefaultColumnWidths();
                      }}
                    />
                  </th>
                )}
                <th
                  className="details-th"
                  onClick={() => props.onSetSort('type')}
                >
                  {t.colType} {sortField === 'type' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                  <span
                    className="col-resizer"
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => startFixedColumnResize(e, 'type')}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      resetDefaultColumnWidths();
                    }}
                  />
                </th>
                {showPermInFolder ? (
                  <>
                    <th
                      className="details-th col-size"
                      onClick={() => props.onSetSort('size')}
                    >
                      {t.colSize} {sortField === 'size' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                      <span
                        className="col-resizer"
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => startFixedColumnResize(e, 'size')}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          resetDefaultColumnWidths();
                        }}
                      />
                    </th>
                    <th colSpan={2} className="details-th details-th-last">
                      {t.colPermissions}
                    </th>
                  </>
                ) : (
                  <th
                    colSpan={2}
                    className="details-th col-size details-th-last"
                    onClick={() => props.onSetSort('size')}
                  >
                    {t.colSize} {sortField === 'size' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {items.map((entry) => {
                const selected = selectedPaths.has(entry.path);
                const cut = isCutItem(entry.path);
                const dropTarget = isFolderDropTargetActive(entry.path);
                return (
                  <tr
                    key={entry.path}
                    data-entry-path={entry.path}
                    className={`details-row ${selected ? 'selected' : ''} ${cut ? 'cut-dimmed' : ''} ${
                      dropTarget ? 'drop-target' : ''
                    } ${flashRevealedPath === entry.path ? 'revealed-flash' : ''}`}
                    onClick={(e) => handleEntryClick(e, entry)}
                    onDoubleClick={(e) => handleEntryDoubleClick(e, entry)}
                    onAuxClick={(e) => {
                      if (e.button === 1 && entry.isDir && !entry.isAppBundle) {
                        e.preventDefault();
                        props.onOpenInNewTab(entry.path);
                      }
                    }}
                    onContextMenu={(e) => props.onContextMenuItem(e, entry)}
                    {...bindDragSource(entry)}
                    {...bindFolderDropTarget(entry)}
                  >
                    {renderTableGutterCell()}
                    <td className="details-td-first">
                      <div className="cell-name-inner">
                        {prefs.showCheckboxes && (
                          <input
                            type="checkbox"
                            className="item-checkbox"
                            checked={selected}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => props.onSelectItem(entry.path, true, false)}
                          />
                        )}
                        <FileEntryIcon entry={entry} size={18} />
                        {renderEntryLabel(entry)}
                      </div>
                    </td>
                    {isSearchActive && <td className="mono-meta">{entry.parentPath}</td>}
                    <td className="mono-meta">{formatDateTime(entry.modifiedMs)}</td>
                    {showCreatedCol && (
                      <td className="mono-meta">{formatDateTime(entry.createdMs)}</td>
                    )}
                    <td style={{ color: 'var(--text-secondary)' }}>
                      {translateKind(entry.kind, prefs.language)}
                    </td>
                    {showPermInFolder ? (
                      <>
                        <td className="mono-meta" style={{ textAlign: 'right' }}>
                          {formatBytes(entry.size, entry.isDir)}
                        </td>
                        <td className="mono-meta details-td-last">
                          {`${entry.permissions} (${entry.modeOctal})`}
                        </td>
                      </>
                    ) : (
                      <td className="mono-meta details-td-last" style={{ textAlign: 'right' }}>
                        {formatBytes(entry.size, entry.isDir)}
                      </td>
                    )}
                    {renderTableGutterCell()}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }

    if (viewMode === 'content') {
      return (
        <div className="content-view-list">
          {items.map((entry) => {
            const selected = selectedPaths.has(entry.path);
            return (
              <div
                key={entry.path}
                data-entry-path={entry.path}
                className={`content-row ${selected ? 'selected' : ''} ${
                  isCutItem(entry.path) ? 'cut-dimmed' : ''
                } ${isFolderDropTargetActive(entry.path) ? 'drop-target' : ''} ${
                  flashRevealedPath === entry.path ? 'revealed-flash' : ''
                }`}
                onClick={(e) => handleEntryClick(e, entry)}
                onDoubleClick={(e) => handleEntryDoubleClick(e, entry)}
                onContextMenu={(e) => props.onContextMenuItem(e, entry)}
                {...bindDragSource(entry)}
                {...bindFolderDropTarget(entry)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
                  {prefs.showCheckboxes && (
                    <input
                      type="checkbox"
                      className="item-checkbox"
                      checked={selected}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => props.onSelectItem(entry.path, true, false)}
                    />
                  )}
                  <FileEntryIcon entry={entry} size={32} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500 }}>{renderEntryLabel(entry)}</div>
                    <div className="card-meta-sub">
                      {translateKind(entry.kind, prefs.language)} • {entry.parentPath}
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div className="mono-meta">
                    {t.colDateModified}: {formatDateTime(entry.modifiedMs)}
                  </div>
                  <div className="mono-meta">
                    {entry.isDir ? entry.permissions : `${t.colSize}: ${formatBytes(entry.size)}`}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (viewMode === 'list') {
      return (
        <div className="list-columns-flow">
          {items.map((entry) => {
            const selected = selectedPaths.has(entry.path);
            return (
              <div
                key={entry.path}
                data-entry-path={entry.path}
                className={`grid-card horizontal ${selected ? 'selected' : ''} ${
                  isCutItem(entry.path) ? 'cut-dimmed' : ''
                } ${isFolderDropTargetActive(entry.path) ? 'drop-target' : ''} ${
                  flashRevealedPath === entry.path ? 'revealed-flash' : ''
                }`}
                style={{ width: 230, height: 28, padding: '2px 8px' }}
                onClick={(e) => handleEntryClick(e, entry)}
                onDoubleClick={(e) => handleEntryDoubleClick(e, entry)}
                onContextMenu={(e) => props.onContextMenuItem(e, entry)}
                {...bindDragSource(entry)}
                {...bindFolderDropTarget(entry)}
              >
                <FileEntryIcon entry={entry} size={17} />
                <div className="nav-label">{renderEntryLabel(entry)}</div>
              </div>
            );
          })}
        </div>
      );
    }

    const horizontal = viewMode === 'small-icons' || viewMode === 'tiles';
    const iconSz =
      viewMode === 'extra-large-icons'
        ? 84
        : viewMode === 'large-icons'
        ? 56
        : viewMode === 'medium-icons'
        ? 40
        : viewMode === 'tiles'
        ? 42
        : 18;
    const showImageThumb =
      viewMode === 'extra-large-icons' || viewMode === 'large-icons';

    return (
      <div className={`icons-grid ${viewMode}`}>
        {items.map((entry) => {
          const selected = selectedPaths.has(entry.path);
          const isImg = showImageThumb && entrySupportsThumb(entry);
          return (
            <div
              key={entry.path}
              data-entry-path={entry.path}
              className={`grid-card ${horizontal ? 'horizontal' : ''} ${selected ? 'selected' : ''} ${
                isCutItem(entry.path) ? 'cut-dimmed' : ''
              } ${isFolderDropTargetActive(entry.path) ? 'drop-target' : ''} ${
                flashRevealedPath === entry.path ? 'revealed-flash' : ''
              }`}
              onClick={(e) => handleEntryClick(e, entry)}
              onDoubleClick={(e) => handleEntryDoubleClick(e, entry)}
              onAuxClick={(e) => {
                if (e.button === 1 && entry.isDir && !entry.isAppBundle) {
                  e.preventDefault();
                  props.onOpenInNewTab(entry.path);
                }
              }}
              onContextMenu={(e) => props.onContextMenuItem(e, entry)}
              {...bindDragSource(entry)}
              {...bindFolderDropTarget(entry)}
            >
              {prefs.showCheckboxes && (
                <input
                  type="checkbox"
                  className="item-checkbox"
                  style={horizontal ? undefined : { position: 'absolute', top: 6, left: 6 }}
                  checked={selected}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => props.onSelectItem(entry.path, true, false)}
                />
              )}

              {isImg ? (
                <img
                  src={getRawFileUrl(entry.path, entryCacheKey(entry, props.refreshVersion))}
                  alt={entry.name}
                  draggable={false}
                  className="card-thumb-img"
                  loading="lazy"
                />
              ) : (
                <FileEntryIcon entry={entry} size={iconSz} />
              )}

              {viewMode === 'tiles' ? (
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="nav-label" style={{ fontWeight: 500 }}>
                    {renderEntryLabel(entry)}
                  </div>
                  <div className="card-meta-sub">{translateKind(entry.kind, prefs.language)}</div>
                  {!entry.isDir && <div className="card-meta-sub">{formatBytes(entry.size)}</div>}
                </div>
              ) : (
                <div className={horizontal ? 'nav-label' : 'card-title'}>
                  {renderEntryLabel(entry)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <main
      data-drop-canvas-dir={
        !currentLocation.startsWith('explorer://') ? currentLocation : undefined
      }
      className={`main-canvas ${prefs.compactView ? 'explorer-compact' : ''} ${
        !currentLocation.startsWith('explorer://') &&
        props.externalDropHoverPath === currentLocation
          ? 'canvas-drop-active'
          : ''
      }`}
      onContextMenu={props.onContextMenuBackground}
    >
      {isSearchActive && (
        <div className="workspace-banner">
          <span>{t.searchResultsFor(searchQuery, entries.length)}</span>
        </div>
      )}

      <div className="workspace-scroll" ref={scrollContainerRef} onMouseDown={handleCanvasMouseDown}>
        {entries.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
            {isSearchActive ? t.noSearchMatches : t.folderIsEmpty}
          </div>
        ) : groupBy === 'none' ? (
          <>
            {renderItemsForView(entries)}
            {viewMode !== 'list' && <div className="workspace-blank-tail" />}
          </>
        ) : (
          <>
            {groups.map((grp) => {
              const collapsed = Boolean(collapsedGroups[grp.key]);
              return (
                <section key={grp.key} className="group-section">
                  <div className="group-header" onClick={() => toggleGroup(grp.key)}>
                    <span>{collapsed ? '▸' : '▾'}</span>
                    <span>{grp.label}</span>
                    <span className="group-count">({grp.items.length})</span>
                    <div className="group-header-line" />
                  </div>
                  {!collapsed && renderItemsForView(grp.items)}
                </section>
              );
            })}
            <div className="workspace-blank-tail" />
          </>
        )}
      </div>

      {renderMarqueeOverlay()}
    </main>
  );
};

function entrySupportsThumb(entry: FileEntry): boolean {
  return (
    entry.category === 'image' &&
    ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'avif'].includes(entry.extension.toLowerCase())
  );
}
