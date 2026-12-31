import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { explorerApi, isTauriRuntime, subscribeFsChanges } from './api/bridge';
import type {
  BreadcrumbSegment,
  ClipboardState,
  ConflictInfo,
  ConflictStrategy,
  CopyUndoItem,
  DriveInfo,
  ExplorerPreferences,
  ExplorerTab,
  FileEntry,
  GroupByField,
  KnownFolder,
  RevealBatch,
  SkinId,
  SortDirection,
  SortField,
  SystemOverview,
  TransferredPair,
  UndoOperation,
  UndoTargetSnapshot,
  ViewMode,
} from './api/types';
import {
  CloseLastTabConfirmModal,
  ConfirmActionModal,
  ConflictModal,
  ContextMenuState,
  ExplorerContextMenu,
  ExtractZipModal,
  isEditablePlainTextCandidate,
  PropertiesModal,
  QuickLookModal,
  UnifiedSettingsModal,
  UpdateCenterModal,
} from './components/ModalsAndMenus';
import { NavigationPane } from './components/NavigationPane';
import { RightInspectorPane } from './components/RightInspectorPane';
import { TextEditorModal } from './components/TextEditorModal';
import { TopChrome } from './components/TopChrome';
import { WorkspaceViews } from './components/WorkspaceViews';
import { CmdIcon } from './icons/FluentIcons';
import { formatBytes, SKIN_CATALOG, sortEntries } from './utils/format';
import {
  detectSystemLanguage,
  getStrings,
  isChineseLanguage,
  resolveLanguagePreference,
} from './utils/i18n';

const PREFS_STORAGE_KEY = 'macexplorer_preferences_v2';
const PINS_STORAGE_KEY = 'macexplorer_pinned_folders_v1';

const DEFAULT_PREFS: ExplorerPreferences = {
  language: detectSystemLanguage(),
  languagePref: 'system',
  terminalApp: 'default',
  customTerminalPath: '',
  skin: 'liquid-glass-light',
  toolbarStyle: 'win11-command',
  ribbonPinned: true,
  showNavPane: true,
  rightPane: 'details',
  compactView: false,
  showCheckboxes: false,
  showFileExtensions: true,
  showHiddenFiles: false,
  showCreatedColumn: true,
  showPermissionsColumn: true,
  foldersBeforeFiles: true,
  singleClickToOpen: false,
  enterKeyOpens: true,
  confirmBeforeCloseLastTab: true,
  closeWindowAction: 'hide',
  classicContextMenuDefault: false,
  windowControlsStyle: 'macos',
  defaultStartPage: 'explorer://this-pc',
  viewMode: 'details',
  sortField: 'name',
  sortDir: 'asc',
  groupBy: 'none',
};

const VALID_SORT_FIELDS: ReadonlySet<SortField> = new Set([
  'name',
  'modified',
  'created',
  'type',
  'size',
]);
const VALID_SORT_DIRS: ReadonlySet<SortDirection> = new Set(['asc', 'desc']);
const VALID_VIEW_MODES: ReadonlySet<ViewMode> = new Set([
  'extra-large-icons',
  'large-icons',
  'medium-icons',
  'small-icons',
  'list',
  'details',
  'tiles',
  'content',
]);
const VALID_GROUP_BY: ReadonlySet<GroupByField> = new Set([
  'none',
  'name',
  'modified',
  'type',
  'size',
]);

function normalizePosixPath(p: string): string {
  return p.length > 1 ? p.replace(/\/+$/, '') : p;
}

function posixParentDir(p: string): string {
  const norm = normalizePosixPath(p);
  const idx = norm.lastIndexOf('/');
  if (idx > 0) return norm.slice(0, idx);
  if (idx === 0 && norm !== '/') return '/';
  return '';
}

function samePosixDir(a: string, b: string): boolean {
  if (!a || !b) return false;
  const na = normalizePosixPath(a);
  const nb = normalizePosixPath(b);
  return na === nb || na.normalize('NFC') === nb.normalize('NFC');
}

function matchRevealTargets(entries: FileEntry[], targetPaths: string[]): string[] {
  if (entries.length === 0 || targetPaths.length === 0) return [];
  const out: string[] = [];
  const pushUnique = (p: string) => {
    if (!out.includes(p)) out.push(p);
  };

  for (const rawTarget of targetPaths) {
    const normTarget = normalizePosixPath(rawTarget);
    const exact = entries.find((e) => e.path === normTarget || e.path === rawTarget);
    if (exact) {
      pushUnique(exact.path);
      continue;
    }

    const nfcTarget = normTarget.normalize('NFC');
    const byNfcPath = entries.find(
      (e) => normalizePosixPath(e.path).normalize('NFC') === nfcTarget
    );
    if (byNfcPath) {
      pushUnique(byNfcPath.path);
      continue;
    }

    const baseName = (normTarget.split('/').pop() || '').normalize('NFC');
    if (baseName) {
      const byBase = entries.find((e) => e.name.normalize('NFC') === baseName);
      if (byBase) {
        pushUnique(byBase.path);
      }
    }
  }
  return out;
}

function loadInitialPrefs(): ExplorerPreferences {
  try {
    const raw =
      localStorage.getItem(PREFS_STORAGE_KEY) ||
      localStorage.getItem('macexplorer_preferences_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ExplorerPreferences>;
      const langPref = parsed.languagePref || 'system';
      const resolvedLang = resolveLanguagePreference(langPref, parsed.language);
      return {
        ...DEFAULT_PREFS,
        ...parsed,
        languagePref: langPref,
        language: resolvedLang,
        terminalApp: parsed.terminalApp || 'default',
        customTerminalPath: parsed.customTerminalPath || '',
        closeWindowAction:
          parsed.closeWindowAction === 'quit' || parsed.closeWindowAction === 'hide'
            ? parsed.closeWindowAction
            : DEFAULT_PREFS.closeWindowAction,
        viewMode:
          parsed.viewMode && VALID_VIEW_MODES.has(parsed.viewMode)
            ? parsed.viewMode
            : DEFAULT_PREFS.viewMode,
        sortField:
          parsed.sortField && VALID_SORT_FIELDS.has(parsed.sortField)
            ? parsed.sortField
            : DEFAULT_PREFS.sortField,
        sortDir:
          parsed.sortDir && VALID_SORT_DIRS.has(parsed.sortDir)
            ? parsed.sortDir
            : DEFAULT_PREFS.sortDir,
        groupBy:
          parsed.groupBy && VALID_GROUP_BY.has(parsed.groupBy)
            ? parsed.groupBy
            : DEFAULT_PREFS.groupBy,
      };
    }
  } catch {
    // ignore
  }
  return {
    ...DEFAULT_PREFS,
    language: detectSystemLanguage(),
  };
}

function formatPathBasenames(paths: string[], zh: boolean): string {
  const names = paths.map((p) => p.split('/').pop() || p);
  if (names.length <= 3) {
    return names.map((n) => (zh ? `“${n}”` : `"${n}"`)).join(zh ? '、' : ', ');
  }
  const head = names
    .slice(0, 2)
    .map((n) => (zh ? `“${n}”` : `"${n}"`))
    .join(zh ? '、' : ', ');
  return zh ? `${head} 等 ${names.length} 项` : `${head} and ${names.length - 2} more`;
}

function inferTabMeta(
  location: string,
  knownFolders: KnownFolder[]
): { title: string; iconKind: string } {
  if (location === 'explorer://home') return { title: 'Home', iconKind: 'home' };
  if (location === 'explorer://this-pc') return { title: 'This PC', iconKind: 'this-pc' };
  if (location === 'explorer://gallery') return { title: 'Gallery', iconKind: 'gallery' };
  if (location === 'explorer://trash') return { title: 'Recycle Bin', iconKind: 'trash' };
  if (location === '/') return { title: 'Macintosh HD (C:)', iconKind: 'folder' };

  const matchedKnown = knownFolders.find((k) => k.path === location);
  if (matchedKnown) {
    return { title: matchedKnown.name, iconKind: matchedKnown.kind };
  }
  const parts = location.split('/').filter(Boolean);
  return {
    title: parts[parts.length - 1] || location,
    iconKind: 'folder',
  };
}

function makeTab(location: string, knownFolders: KnownFolder[] = []): ExplorerTab {
  const meta = inferTabMeta(location, knownFolders);
  return {
    id: `tab_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    location,
    title: meta.title,
    iconKind: meta.iconKind,
    history: [location],
    historyIndex: 0,
    searchQuery: '',
    searchRecursive: true,
    searchCategory: 'all',
  };
}

export const App: React.FC = () => {
  const [prefs, setPrefs] = useState<ExplorerPreferences>(loadInitialPrefs);
  const t = getStrings(prefs.language);

  const [overview, setOverview] = useState<SystemOverview | null>(null);
  const [drives, setDrives] = useState<DriveInfo[]>([]);
  const [pinnedFolders, setPinnedFolders] = useState<KnownFolder[]>([]);

  const [tabs, setTabs] = useState<ExplorerTab[]>(() => [makeTab(loadInitialPrefs().defaultStartPage)]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);

  const [rawEntries, setRawEntries] = useState<FileEntry[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbSegment[]>([]);
  const [parentPath, setParentPath] = useState<string | null>(null);
  const [recentFiles, setRecentFiles] = useState<FileEntry[]>([]);
  const [galleryImages, setGalleryImages] = useState<FileEntry[]>([]);
  const [trashCount, setTrashCount] = useState<number>(0);

  const viewMode: ViewMode = prefs.viewMode || 'details';
  const sortField: SortField = prefs.sortField || 'name';
  const sortDir: SortDirection = prefs.sortDir || 'asc';
  const groupBy: GroupByField = prefs.groupBy || 'none';

  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [lastAnchorPath, setLastAnchorPath] = useState<string | null>(null);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<ClipboardState | null>(null);

  const [undoStack, setUndoStack] = useState<UndoOperation[]>([]);
  const [redoStack, setRedoStack] = useState<UndoOperation[]>([]);

  const [navWidth, setNavWidth] = useState(235);
  const [rightWidth, setRightWidth] = useState(295);

  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  const [propertiesPath, setPropertiesPath] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<
    | {
        mode: 'transfer';
        conflicts: ConflictInfo[];
        sources: string[];
        destDir: string;
        isMove: boolean;
      }
    | {
        mode: 'extract-zip';
        conflicts: ConflictInfo[];
        zipPath: string;
        destDir: string;
        openWhenComplete: boolean;
      }
    | {
        mode: 'undo-move' | 'redo-move';
        conflicts: ConflictInfo[];
        forceConfirmed?: boolean;
      }
    | null
  >(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);
  const [extractZipTarget, setExtractZipTarget] = useState<FileEntry | null>(null);
  const [editingEntry, setEditingEntry] = useState<FileEntry | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [closePromptTrigger, setClosePromptTrigger] = useState<'window' | 'last-tab' | null>(null);
  const [browserWindowHidden, setBrowserWindowHidden] = useState(false);
  const [quickLookModalOpen, setQuickLookModalOpen] = useState(false);
  const [externalDropHoverPath, setExternalDropHoverPath] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [addressEditTrigger, setAddressEditTrigger] = useState(0);
  const [searchFocusTrigger, setSearchFocusTrigger] = useState(0);
  const [viewRefreshVersion, setViewRefreshVersion] = useState(0);
  const [revealedFocus, setRevealedFocus] = useState<{ path: string; seq: number } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const undoBusyRef = useRef(false);
  const viewLoadSeqRef = useRef(0);
  const revealSeqRef = useRef(0);
  const revealInFlightRef = useRef(false);
  const revealQueueRef = useRef<Promise<void>>(Promise.resolve());
  const activeNativeDragRef = useRef<{ paths: string[]; endedAt: number | null } | null>(null);
  const pendingRevealRef = useRef<{
    dirPath: string;
    selectPaths: string[];
    createdAt: number;
  } | null>(null);
  const tabsRef = useRef<ExplorerTab[]>(tabs);
  tabsRef.current = tabs;
  const rawEntriesRef = useRef<FileEntry[]>([]);
  rawEntriesRef.current = rawEntries;
  const renamingPathRef = useRef<string | null>(null);
  renamingPathRef.current = renamingPath;
  const deferredWatchRefreshRef = useRef<boolean>(false);

  const isAnyModalOpen = Boolean(
    settingsOpen ||
      updateModalOpen ||
      closePromptTrigger ||
      browserWindowHidden ||
      quickLookModalOpen ||
      editingEntry ||
      propertiesPath ||
      pendingConflict ||
      extractZipTarget ||
      confirmDialog
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2900);
  }, []);

  const updatePrefs = useCallback((patch: Partial<ExplorerPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleSetViewMode = useCallback(
    (mode: ViewMode) => {
      updatePrefs({ viewMode: mode });
    },
    [updatePrefs]
  );

  const handleSetGroupBy = useCallback(
    (g: GroupByField) => {
      updatePrefs({ groupBy: g });
    },
    [updatePrefs]
  );

  const handleSetSort = useCallback((field: SortField, explicitDir?: SortDirection) => {
    setPrefs((prev) => {
      const curField = prev.sortField || 'name';
      const curDir = prev.sortDir || 'asc';
      let nextDir: SortDirection;
      if (explicitDir) {
        nextDir = explicitDir;
      } else if (curField === field) {
        nextDir = curDir === 'asc' ? 'desc' : 'asc';
      } else {
        nextDir = 'asc';
      }
      const next: ExplorerPreferences = {
        ...prev,
        sortField: field,
        sortDir: nextDir,
      };
      try {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-skin', prefs.skin);
    document.documentElement.setAttribute('lang', prefs.language);
    if (isTauriRuntime()) {
      void explorerApi.syncMenuLanguage(prefs.language).catch(() => {});
    }
  }, [prefs.skin, prefs.language]);

  useEffect(() => {
    const onLanguageChange = () => {
      setPrefs((prev) => {
        if (prev.languagePref && prev.languagePref !== 'system') {
          return prev;
        }
        const sysLang = detectSystemLanguage();
        if (prev.language === sysLang) return prev;
        return { ...prev, language: sysLang };
      });
    };
    window.addEventListener('languagechange', onLanguageChange);
    return () => window.removeEventListener('languagechange', onLanguageChange);
  }, []);

  // Capture-phase dismissal so Context Menus NEVER get stuck!
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('.floating-menu')) {
        return;
      }
      setCtxMenu(null);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCtxMenu(null);
      }
    };

    const onBlur = () => {
      setCtxMenu(null);
    };

    const onScroll = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('.floating-menu')) {
        return;
      }
      setCtxMenu(null);
    };

    const onGlobalContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('.main-canvas')) {
        e.preventDefault();
        setCtxMenu(null);
      }
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('contextmenu', onGlobalContextMenu);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('contextmenu', onGlobalContextMenu);
    };
  }, []);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) || tabs[0],
    [tabs, activeTabId]
  );

  const activeTabIdRef = useRef(activeTab.id);
  activeTabIdRef.current = activeTab.id;

  const currentSkin = useMemo(
    () => SKIN_CATALOG.find((s) => s.id === prefs.skin) || SKIN_CATALOG[0],
    [prefs.skin]
  );

  useEffect(() => {
    explorerApi
      .getSystemOverview()
      .then((sys) => {
        setOverview(sys);
        setDrives(sys.drives);
        let savedPins: KnownFolder[] | null = null;
        try {
          const raw = localStorage.getItem(PINS_STORAGE_KEY);
          if (raw) savedPins = JSON.parse(raw);
        } catch {
          // ignore
        }
        if (savedPins && savedPins.length > 0) {
          setPinnedFolders(savedPins);
        } else {
          setPinnedFolders(sys.knownFolders.filter((f) => f.pinnedByDefault));
        }
      })
      .catch((e) => showToast(`Rust core error: ${e}`));
  }, [showToast]);

  const savePinned = (next: KnownFolder[]) => {
    setPinnedFolders(next);
    try {
      localStorage.setItem(PINS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const pruneSelectionToEntries = useCallback((entriesForView: FileEntry[]): Set<string> => {
    const allowed = new Set(entriesForView.map((e) => e.path));
    setSelectedPaths((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const p of prev) {
        if (allowed.has(p)) {
          next.add(p);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    setLastAnchorPath((prev) => (prev && allowed.has(prev) ? prev : null));
    return allowed;
  }, []);

  const entriesSnapshotEqual = useCallback((a: FileEntry[], b: FileEntry[]): boolean => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      const y = b[i];
      if (
        x.path !== y.path ||
        x.size !== y.size ||
        x.modifiedMs !== y.modifiedMs ||
        x.inode !== y.inode ||
        x.isReadonly !== y.isReadonly ||
        x.isDir !== y.isDir
      ) {
        return false;
      }
    }
    return true;
  }, []);

  const loadActiveView = useCallback(
    async (opts?: { silentFallback?: boolean; silent?: boolean }): Promise<Set<string> | null> => {
      if (!activeTab) return null;
      const reqSeq = ++viewLoadSeqRef.current;
      const reqTabId = activeTab.id;
      const isStale = () =>
        reqSeq !== viewLoadSeqRef.current || reqTabId !== activeTabIdRef.current;

      const loc = activeTab.location;
      const q = activeTab.searchQuery.trim();
      const isSilent = Boolean(opts?.silent);

      const recoverToExistingAncestor = async (
        failedPath: string,
        origErr: unknown,
        silent: boolean
      ): Promise<Set<string> | null> => {
        const ancestor = await explorerApi.findExistingAncestor(failedPath);
        if (isStale()) return null;
        const normFailed =
          failedPath.length > 1 ? failedPath.replace(/\/+$/, '') : failedPath;
        if (ancestor === normFailed) {
          throw origErr;
        }

        const fallbackListing = await explorerApi.listDirectory(ancestor, prefs.showHiddenFiles);
        if (isStale()) return null;

        setRawEntries(fallbackListing.entries);
        setBreadcrumbs(fallbackListing.breadcrumbs);
        setParentPath(fallbackListing.parentPath);
        setViewRefreshVersion((v) => v + 1);

        const meta = inferTabMeta(fallbackListing.path, overview?.knownFolders || []);
        setTabs((prev) =>
          prev.map((tabItem) => {
            if (tabItem.id !== reqTabId) return tabItem;
            const mappedHistory = tabItem.history.map((h) =>
              h === normFailed || h.startsWith(`${normFailed}/`) ? fallbackListing.path : h
            );
            const dedupHistory: string[] = [];
            let nextHistoryIndex = 0;
            mappedHistory.forEach((h, idx) => {
              if (dedupHistory.length === 0 || dedupHistory[dedupHistory.length - 1] !== h) {
                dedupHistory.push(h);
              }
              if (idx === tabItem.historyIndex) {
                nextHistoryIndex = dedupHistory.length - 1;
              }
            });
            return {
              ...tabItem,
              location: fallbackListing.path,
              title: fallbackListing.displayName || meta.title,
              iconKind: meta.iconKind,
              history: dedupHistory.length > 0 ? dedupHistory : [fallbackListing.path],
              historyIndex: Math.max(0, Math.min(nextHistoryIndex, dedupHistory.length - 1)),
              searchQuery: '',
            };
          })
        );

        if (!silent) {
          const fallbackLabel = fallbackListing.displayName || meta.title || fallbackListing.path;
          showToast(
            isChineseLanguage(prefs.language)
              ? `原目录已不存在，已自动返回“${fallbackLabel}”`
              : `Folder no longer exists; returned to "${fallbackLabel}"`
          );
        }
        return pruneSelectionToEntries(fallbackListing.entries);
      };

      try {
        if (!isSilent) {
          explorerApi
            .listTrash()
            .then((tr) => {
              if (!isStale()) setTrashCount(tr.length);
            })
            .catch(() => {});
        }

        if (q) {
          const searchRoot = loc.startsWith('explorer://') ? overview?.homeDir || '~' : loc;
          try {
            const found = await explorerApi.searchFiles({
              rootPath: searchRoot,
              query: q,
              recursive: activeTab.searchRecursive,
              includeHidden: prefs.showHiddenFiles,
              categoryFilter: activeTab.searchCategory,
            });
            if (isStale()) return null;
            if (isSilent && entriesSnapshotEqual(rawEntriesRef.current, found)) {
              return null;
            }
            setRawEntries(found);
            if (!isSilent) {
              setViewRefreshVersion((v) => v + 1);
            }
            return pruneSelectionToEntries(found);
          } catch (searchErr) {
            if (!loc.startsWith('explorer://')) {
              return await recoverToExistingAncestor(loc, searchErr, Boolean(opts?.silentFallback));
            }
            throw searchErr;
          }
        }

        if (loc === 'explorer://home') {
          const rec = await explorerApi.listRecentFiles();
          if (isStale()) return null;
          if (isSilent && entriesSnapshotEqual(rawEntriesRef.current, rec)) {
            return null;
          }
          setRecentFiles(rec);
          setRawEntries(rec);
          setBreadcrumbs([]);
          setParentPath(null);
          if (!isSilent) setViewRefreshVersion((v) => v + 1);
          return pruneSelectionToEntries(rec);
        } else if (loc === 'explorer://this-pc') {
          const drvs = await explorerApi.listDrives();
          if (isStale()) return null;
          setDrives(drvs);
          setRawEntries([]);
          setBreadcrumbs([]);
          setParentPath(null);
          if (!isSilent) setViewRefreshVersion((v) => v + 1);
          return pruneSelectionToEntries([]);
        } else if (loc === 'explorer://gallery') {
          const imgs = await explorerApi.listGalleryImages();
          if (isStale()) return null;
          if (isSilent && entriesSnapshotEqual(rawEntriesRef.current, imgs)) {
            return null;
          }
          setGalleryImages(imgs);
          setRawEntries(imgs);
          setBreadcrumbs([]);
          setParentPath(null);
          if (!isSilent) setViewRefreshVersion((v) => v + 1);
          return pruneSelectionToEntries(imgs);
        } else if (loc === 'explorer://trash') {
          const trashed = await explorerApi.listTrash();
          if (isStale()) return null;
          if (isSilent && entriesSnapshotEqual(rawEntriesRef.current, trashed)) {
            return null;
          }
          setRawEntries(trashed);
          setTrashCount(trashed.length);
          setBreadcrumbs([]);
          setParentPath(null);
          if (!isSilent) setViewRefreshVersion((v) => v + 1);
          return pruneSelectionToEntries(trashed);
        } else {
          try {
            const pendingForHidden = pendingRevealRef.current;
            const forceIncludeHidden = Boolean(
              pendingForHidden &&
                pendingForHidden.selectPaths.some((p) => (p.split('/').pop() || '').startsWith('.'))
            );
            const listing = await explorerApi.listDirectory(
              loc,
              prefs.showHiddenFiles || forceIncludeHidden
            );
            if (isStale()) return null;

            const pending = pendingRevealRef.current;
            if (isSilent && !pending && entriesSnapshotEqual(rawEntriesRef.current, listing.entries)) {
              return null;
            }

            setRawEntries(listing.entries);
            setBreadcrumbs(listing.breadcrumbs);
            setParentPath(listing.parentPath);
            if (!isSilent) {
              setViewRefreshVersion((v) => v + 1);
            }

            const meta = inferTabMeta(listing.path, overview?.knownFolders || []);
            setTabs((prev) =>
              prev.map((tabItem) => {
                if (tabItem.id !== reqTabId) return tabItem;
                const nextTitle = listing.displayName || meta.title;
                if (
                  tabItem.location === listing.path &&
                  tabItem.title === nextTitle &&
                  tabItem.iconKind === meta.iconKind
                ) {
                  return tabItem;
                }
                return {
                  ...tabItem,
                  location: listing.path,
                  title: nextTitle,
                  iconKind: meta.iconKind,
                };
              })
            );

            const normLoc = normalizePosixPath(loc);
            const normListPath = normalizePosixPath(listing.path);
            if (
              pending &&
              (samePosixDir(pending.dirPath, normListPath) ||
                samePosixDir(pending.dirPath, normLoc))
            ) {
              const matched = matchRevealTargets(listing.entries, pending.selectPaths);
              if (matched.length > 0) {
                pendingRevealRef.current = null;
                const matchedSet = new Set(matched);
                setSelectedPaths(matchedSet);
                setLastAnchorPath(matched[0]);
                setRevealedFocus({ path: matched[0], seq: ++revealSeqRef.current });
                return matchedSet;
              }
              if (Date.now() - pending.createdAt > 1600) {
                pendingRevealRef.current = null;
              }
            }
            return pruneSelectionToEntries(listing.entries);
          } catch (dirErr) {
            return await recoverToExistingAncestor(loc, dirErr, Boolean(opts?.silentFallback));
          }
        }
      } catch (err) {
        if (!isStale()) {
          setRawEntries([]);
          pruneSelectionToEntries([]);
          setViewRefreshVersion((v) => v + 1);
          showToast(err instanceof Error ? err.message : String(err));
        }
        return null;
      }
    },
    [
      activeTab?.id,
      activeTab?.location,
      activeTab?.searchQuery,
      activeTab?.searchRecursive,
      activeTab?.searchCategory,
      prefs.showHiddenFiles,
      prefs.language,
      overview?.homeDir,
      overview?.knownFolders,
      entriesSnapshotEqual,
      pruneSelectionToEntries,
      showToast,
    ]
  );

  useEffect(() => {
    void loadActiveView();
  }, [loadActiveView]);

  const loadActiveViewRef = useRef(loadActiveView);
  loadActiveViewRef.current = loadActiveView;
  const activeLocationRef = useRef(activeTab?.location || '');
  activeLocationRef.current = activeTab?.location || '';
  const trashDirRef = useRef(overview?.trashDir || '');
  trashDirRef.current = overview?.trashDir || '';

  // Keep OS-level directory watcher synced with open tab folders (active tab prioritized first)
  const watchedDirsKey = useMemo(() => {
    const ordered: string[] = [];
    const pushDir = (p: string | undefined) => {
      if (!p || p.startsWith('explorer://')) return;
      const norm = p.length > 1 ? p.replace(/\/+$/, '') : p;
      if (!ordered.includes(norm)) {
        ordered.push(norm);
      }
    };
    if (activeTab?.location === 'explorer://trash' && overview?.trashDir) {
      pushDir(overview.trashDir);
    } else {
      pushDir(activeTab?.location);
    }
    for (const tb of tabs) {
      pushDir(tb.location);
    }
    return ordered.slice(0, 16).join('\n');
  }, [activeTab?.location, overview?.trashDir, tabs]);

  useEffect(() => {
    const dirs = watchedDirsKey ? watchedDirsKey.split('\n').filter(Boolean) : [];
    void explorerApi.watchDirectories(dirs).catch(() => {});
  }, [watchedDirsKey]);

  // Flush any watcher event that arrived while the user was typing an inline rename
  useEffect(() => {
    if (renamingPath === null && deferredWatchRefreshRef.current) {
      deferredWatchRefreshRef.current = false;
      void loadActiveViewRef.current({ silent: true, silentFallback: true });
    }
  }, [renamingPath]);

  // Subscribe to low-overhead OS filesystem change events + window focus sync
  useEffect(() => {
    const normPath = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);
    const triggerSilentRefreshIfSafe = () => {
      const dragActive =
        activeNativeDragRef.current !== null && activeNativeDragRef.current.endedAt === null;
      if (
        renamingPathRef.current !== null ||
        undoBusyRef.current ||
        dragActive ||
        revealInFlightRef.current
      ) {
        deferredWatchRefreshRef.current = true;
        return;
      }
      void loadActiveViewRef.current({ silent: true, silentFallback: true });
    };

    const unsubscribe = subscribeFsChanges((changedPaths) => {
      const currLoc = activeLocationRef.current;
      if (!currLoc) return;
      const targetDir =
        currLoc === 'explorer://trash' ? trashDirRef.current : currLoc;
      if (!targetDir || targetDir.startsWith('explorer://')) return;
      const normCurr = normPath(targetDir);
      if (changedPaths.some((cp) => normPath(cp) === normCurr)) {
        triggerSilentRefreshIfSafe();
      }
    });

    const onWindowFocus = () => {
      const currLoc = activeLocationRef.current;
      if (currLoc && (!currLoc.startsWith('explorer://') || currLoc === 'explorer://trash')) {
        triggerSilentRefreshIfSafe();
      }
    };
    window.addEventListener('focus', onWindowFocus);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', onWindowFocus);
    };
  }, []);

  const processSingleRevealBatch = useCallback(
    async (batch: RevealBatch) => {
      if (!batch.paths || batch.paths.length === 0) return;
      revealInFlightRef.current = true;
      try {
        setBrowserWindowHidden(false);
        setCtxMenu(null);
        setRenamingPath(null);

        const entries: FileEntry[] = [];
        for (const rawP of batch.paths) {
          try {
            const st = await explorerApi.statEntry(rawP);
            entries.push(st);
          } catch {
            const anc = await explorerApi.findExistingAncestor(rawP).catch(() => '');
            if (anc) {
              const ancEntry = await explorerApi.statEntry(anc).catch(() => null);
              if (ancEntry) entries.push(ancEntry);
            }
          }
        }
        if (entries.length === 0) return;

        const primary = entries[0];
        let targetDir: string;
        let selectPaths: string[] = [];

        const shouldOpenParentAndSelect =
          !primary.isDir ||
          primary.isAppBundle ||
          entries.length > 1 ||
          batch.selectInParent;

        if (shouldOpenParentAndSelect) {
          const parent = posixParentDir(primary.path);
          if (parent) {
            targetDir = parent;
            selectPaths = entries
              .filter((e) => samePosixDir(posixParentDir(e.path), parent))
              .map((e) => e.path);
          } else {
            targetDir = primary.path;
          }
        } else {
          targetDir = primary.path;
        }

        const normDir = normalizePosixPath(targetDir);
        const now = Date.now();
        if (selectPaths.length > 0) {
          pendingRevealRef.current = {
            dirPath: normDir,
            selectPaths,
            createdAt: now,
          };
        } else {
          // Do not let a trailing folder-only event erase a fresh child-item selection for the same directory
          const existingPending = pendingRevealRef.current;
          if (
            !existingPending ||
            !samePosixDir(existingPending.dirPath, normDir) ||
            now - existingPending.createdAt > 1200
          ) {
            pendingRevealRef.current = null;
          }
        }

        const currentTabs = tabsRef.current;
        const curr =
          currentTabs.find((tb) => tb.id === activeTabIdRef.current) || currentTabs[0];
        const normCurr = normalizePosixPath(curr.location);

        // 1. Active tab is already showing the target directory
        if (samePosixDir(normCurr, normDir)) {
          if (curr.searchQuery.trim()) {
            setTabs((prevTabs) =>
              prevTabs.map((tb) => (tb.id === curr.id ? { ...tb, searchQuery: '' } : tb))
            );
            return;
          }

          // Instant selection if target file is already present in loaded entries (e.g. via FSEventStream)
          if (selectPaths.length > 0) {
            const instantMatched = matchRevealTargets(rawEntriesRef.current, selectPaths);
            if (instantMatched.length > 0) {
              setSelectedPaths(new Set(instantMatched));
              setLastAnchorPath(instantMatched[0]);
              setRevealedFocus({ path: instantMatched[0], seq: ++revealSeqRef.current });
            }
          }
          // Always perform an authoritative directory refresh so newly created files are guaranteed
          // to be listed, selected, and scrolled into view.
          await loadActiveViewRef.current();
          return;
        }

        // 2. Another open background tab is already at the target directory
        const existingTab = currentTabs.find((tb) => samePosixDir(tb.location, normDir));
        if (existingTab) {
          if (existingTab.searchQuery.trim()) {
            setTabs((prevTabs) =>
              prevTabs.map((tb) =>
                tb.id === existingTab.id ? { ...tb, searchQuery: '' } : tb
              )
            );
          }
          setActiveTabId(existingTab.id);
          return;
        }

        // 3. Reuse untouched Home / This PC startup tab
        const isFreshStartTab =
          curr.history.length <= 1 &&
          (curr.location === 'explorer://this-pc' || curr.location === 'explorer://home') &&
          !curr.searchQuery.trim();

        if (isFreshStartTab) {
          const meta = inferTabMeta(normDir, overview?.knownFolders || []);
          setTabs((prevTabs) =>
            prevTabs.map((tb) =>
              tb.id === curr.id
                ? {
                    ...tb,
                    location: normDir,
                    title: meta.title,
                    iconKind: meta.iconKind,
                    history: [...tb.history, normDir],
                    historyIndex: tb.history.length,
                    searchQuery: '',
                  }
                : tb
            )
          );
          return;
        }

        // 4. Open a new tab for the revealed folder and focus it
        const nt = makeTab(normDir, overview?.knownFolders || []);
        setTabs((prevTabs) => [...prevTabs, nt]);
        setActiveTabId(nt.id);
      } finally {
        revealInFlightRef.current = false;
      }
    },
    [overview?.knownFolders]
  );

  const handleExternalRevealBatch = useCallback(
    (batch: RevealBatch): Promise<void> => {
      const next = revealQueueRef.current
        .then(() => processSingleRevealBatch(batch))
        .catch(() => {});
      revealQueueRef.current = next;
      return next;
    },
    [processSingleRevealBatch]
  );

  const revealHandlerRef = useRef(handleExternalRevealBatch);
  revealHandlerRef.current = handleExternalRevealBatch;

  useEffect(() => {
    let disposed = false;
    let unlistenFn: (() => void) | null = null;

    const onCustomReveal = (ev: Event) => {
      const detail = (ev as CustomEvent<RevealBatch>).detail;
      if (!disposed && detail && Array.isArray(detail.paths)) {
        void revealHandlerRef.current(detail);
      }
    };
    window.addEventListener('macexplorer:reveal-paths', onCustomReveal);

    const consumeHashReveal = () => {
      const rawHash = window.location.hash || '';
      if (!rawHash.startsWith('#reveal=')) return;
      const body = rawHash.slice('#reveal='.length);
      const qIdx = body.indexOf('&');
      const pathPart = decodeURIComponent(qIdx >= 0 ? body.slice(0, qIdx) : body).trim();
      const selectFlag = !body.includes('select=0');
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      if (!disposed && pathPart) {
        void revealHandlerRef.current({ paths: [pathPart], selectInParent: selectFlag });
      }
    };
    window.addEventListener('hashchange', consumeHashReveal);
    consumeHashReveal();

    if (isTauriRuntime()) {
      void (async () => {
        try {
          const unlisten = await listen<RevealBatch>('explorer://reveal-paths', (ev) => {
            if (!disposed && ev.payload) {
              void revealHandlerRef.current(ev.payload);
            }
          });
          if (disposed) {
            unlisten();
            return;
          }
          unlistenFn = unlisten;

          const pendingBatches = await explorerApi.takePendingRevealPaths();
          if (!disposed && pendingBatches.length > 0) {
            for (const batch of pendingBatches) {
              await revealHandlerRef.current(batch);
            }
          }
        } catch {
          // ignore
        }
      })();
    }

    return () => {
      disposed = true;
      window.removeEventListener('macexplorer:reveal-paths', onCustomReveal);
      window.removeEventListener('hashchange', consumeHashReveal);
      if (unlistenFn) unlistenFn();
    };
  }, []);

  const sortedEntries = useMemo(
    () => sortEntries(rawEntries, sortField, sortDir, prefs.foldersBeforeFiles),
    [rawEntries, sortField, sortDir, prefs.foldersBeforeFiles]
  );

  const visibleEntries = useMemo(() => {
    if (!activeTab.searchQuery.trim()) {
      if (activeTab.location === 'explorer://this-pc') return [];
      if (activeTab.location === 'explorer://home') return recentFiles;
      if (activeTab.location === 'explorer://gallery') return galleryImages;
    }
    return sortedEntries;
  }, [activeTab.location, activeTab.searchQuery, recentFiles, galleryImages, sortedEntries]);

  const selectedEntries = useMemo(
    () => visibleEntries.filter((e) => selectedPaths.has(e.path)),
    [visibleEntries, selectedPaths]
  );

  const visibleSelectedPaths = useMemo(
    () => selectedEntries.map((e) => e.path),
    [selectedEntries]
  );

  const visibleSelectedSet = useMemo(
    () => new Set(visibleSelectedPaths),
    [visibleSelectedPaths]
  );

  const navigateTo = useCallback(
    (rawLocation: string) => {
      setCtxMenu(null);
      setSelectedPaths(new Set());
      setRenamingPath(null);
      const known = overview?.knownFolders || [];
      const meta = inferTabMeta(rawLocation, known);

      setTabs((prev) =>
        prev.map((tabItem) => {
          if (tabItem.id !== activeTab.id) return tabItem;
          const sliced = tabItem.history.slice(0, tabItem.historyIndex + 1);
          if (sliced[sliced.length - 1] !== rawLocation) {
            sliced.push(rawLocation);
          }
          return {
            ...tabItem,
            location: rawLocation,
            title: meta.title,
            iconKind: meta.iconKind,
            history: sliced,
            historyIndex: sliced.length - 1,
            searchQuery: '',
          };
        })
      );
    },
    [activeTab.id, overview?.knownFolders]
  );

  const handleBack = useCallback(() => {
    if (activeTab.historyIndex <= 0) return;
    const nextIdx = activeTab.historyIndex - 1;
    const loc = activeTab.history[nextIdx];
    const meta = inferTabMeta(loc, overview?.knownFolders || []);
    setSelectedPaths(new Set());
    setRenamingPath(null);
    setTabs((prev) =>
      prev.map((tabItem) =>
        tabItem.id === activeTab.id
          ? {
              ...tabItem,
              location: loc,
              title: meta.title,
              iconKind: meta.iconKind,
              historyIndex: nextIdx,
              searchQuery: '',
            }
          : tabItem
      )
    );
  }, [activeTab, overview?.knownFolders]);

  const handleForward = useCallback(() => {
    if (activeTab.historyIndex >= activeTab.history.length - 1) return;
    const nextIdx = activeTab.historyIndex + 1;
    const loc = activeTab.history[nextIdx];
    const meta = inferTabMeta(loc, overview?.knownFolders || []);
    setSelectedPaths(new Set());
    setRenamingPath(null);
    setTabs((prev) =>
      prev.map((tabItem) =>
        tabItem.id === activeTab.id
          ? {
              ...tabItem,
              location: loc,
              title: meta.title,
              iconKind: meta.iconKind,
              historyIndex: nextIdx,
              searchQuery: '',
            }
          : tabItem
      )
    );
  }, [activeTab, overview?.knownFolders]);

  const handleUp = useCallback(() => {
    if (activeTab.location.startsWith('explorer://')) return;
    if (parentPath && parentPath !== activeTab.location) {
      navigateTo(parentPath);
    } else {
      navigateTo('explorer://this-pc');
    }
  }, [activeTab.location, parentPath, navigateTo]);

  const handleNewTab = useCallback(
    (location?: string) => {
      const target = location || prefs.defaultStartPage;
      const nt = makeTab(target, overview?.knownFolders || []);
      setTabs((prev) => [...prev, nt]);
      setActiveTabId(nt.id);
      setSelectedPaths(new Set());
    },
    [prefs.defaultStartPage, overview?.knownFolders]
  );

  const quitApplicationNow = useCallback(() => {
    setClosePromptTrigger(null);
    if (isTauriRuntime()) {
      void explorerApi.quitApplication();
    } else {
      window.close();
      showToast(
        isChineseLanguage(prefs.language)
          ? '当前为浏览器预览环境，原生桌面版将直接退出 MacExplorer'
          : 'Browser preview cannot exit process; native desktop app quits here'
      );
    }
  }, [prefs.language, showToast]);

  const hideWindowNow = useCallback(
    (source: 'window' | 'last-tab') => {
      setClosePromptTrigger(null);
      setCtxMenu(null);
      setQuickLookModalOpen(false);
      if (source === 'last-tab') {
        const freshTab = makeTab(prefs.defaultStartPage, overview?.knownFolders || []);
        setTabs([freshTab]);
        setActiveTabId(freshTab.id);
        setSelectedPaths(new Set());
        setRenamingPath(null);
      }
      if (isTauriRuntime()) {
        void explorerApi.hideMainWindow();
      } else {
        setBrowserWindowHidden(true);
      }
    },
    [overview?.knownFolders, prefs.defaultStartPage]
  );

  const requestCloseWindow = useCallback(() => {
    if (prefs.confirmBeforeCloseLastTab) {
      setClosePromptTrigger('window');
      return;
    }
    if ((prefs.closeWindowAction || 'hide') === 'quit') {
      quitApplicationNow();
    } else {
      hideWindowNow('window');
    }
  }, [
    hideWindowNow,
    prefs.closeWindowAction,
    prefs.confirmBeforeCloseLastTab,
    quitApplicationNow,
  ]);

  const handleCloseTab = useCallback(
    (id: string) => {
      if (tabs.length <= 1) {
        if (prefs.confirmBeforeCloseLastTab) {
          setClosePromptTrigger('last-tab');
        } else if ((prefs.closeWindowAction || 'hide') === 'quit') {
          quitApplicationNow();
        } else {
          hideWindowNow('last-tab');
        }
        return;
      }
      setTabs((prev) => {
        if (prev.length <= 1) return prev;
        const idx = prev.findIndex((tabItem) => tabItem.id === id);
        const filtered = prev.filter((tabItem) => tabItem.id !== id);
        if (id === activeTabId) {
          const fallback = filtered[Math.max(0, idx - 1)];
          setActiveTabId(fallback.id);
        }
        return filtered;
      });
    },
    [
      activeTabId,
      hideWindowNow,
      prefs.closeWindowAction,
      prefs.confirmBeforeCloseLastTab,
      quitApplicationNow,
      tabs.length,
    ]
  );

  const handleDuplicateTab = useCallback(
    (id: string) => {
      const src = tabs.find((tabItem) => tabItem.id === id);
      if (!src) return;
      const dup = makeTab(src.location, overview?.knownFolders || []);
      setTabs((prev) => [...prev, dup]);
      setActiveTabId(dup.id);
    },
    [tabs, overview?.knownFolders]
  );

  const handleSelectItem = useCallback(
    (path: string, multiToggle: boolean, rangeSelect: boolean) => {
      const list = visibleEntries.map((e) => e.path);
      const allowed = new Set(list);
      if (!allowed.has(path)) return;

      setSelectedPaths((prev) => {
        if (rangeSelect && lastAnchorPath && allowed.has(lastAnchorPath)) {
          const a = list.indexOf(lastAnchorPath);
          const b = list.indexOf(path);
          if (a !== -1 && b !== -1) {
            const [lo, hi] = a < b ? [a, b] : [b, a];
            return new Set(list.slice(lo, hi + 1));
          }
        }
        if (multiToggle) {
          const next = new Set(Array.from(prev).filter((p) => allowed.has(p)));
          if (next.has(path)) next.delete(path);
          else next.add(path);
          setLastAnchorPath(path);
          return next;
        }
        setLastAnchorPath(path);
        return new Set([path]);
      });
    },
    [lastAnchorPath, visibleEntries]
  );

  const handleActivateItem = useCallback(
    async (entry: FileEntry) => {
      if (entry.isDir && !entry.isAppBundle) {
        navigateTo(entry.path);
        return;
      }
      if (entry.extension.toLowerCase() === 'zip') {
        setExtractZipTarget(entry);
        return;
      }
      if (isTauriRuntime()) {
        try {
          const res = await explorerApi.openWithSystem(entry.path);
          showToast(res.message);
        } catch (err) {
          showToast(String(err));
        }
      } else {
        updatePrefs({ rightPane: 'preview' });
      }
    },
    [navigateTo, showToast, updatePrefs]
  );

  const selectOnlyVisible = useCallback(
    (candidates: string[], allowedSet: Set<string> | null) => {
      if (!allowedSet || allowedSet.size === 0) return new Set<string>();
      return new Set(candidates.filter((p) => allowedSet.has(p)));
    },
    []
  );

  const handleNewFolder = useCallback(async () => {
    if (activeTab.location.startsWith('explorer://')) return;
    try {
      const defaultName = t.newFolderDefaultName;
      const created = await explorerApi.createFolder(activeTab.location, defaultName);
      const snap = await explorerApi.snapshotUndoTarget(created.path);
      setUndoStack((u) => [
        ...u,
        {
          kind: 'create',
          sourceKind: 'folder',
          createdPath: created.path,
          parentDir: created.parentPath,
          isDir: true,
          snapshot: snap,
          label: created.name,
        },
      ]);
      setRedoStack([]);
      const visible = await loadActiveView();
      setSelectedPaths(selectOnlyVisible([created.path], visible));
      setRenamingPath(created.path);
    } catch (err) {
      showToast(String(err));
    }
  }, [activeTab.location, prefs.language, loadActiveView, selectOnlyVisible, showToast]);

  const handleNewFile = useCallback(
    async (name: string, content = '') => {
      if (activeTab.location.startsWith('explorer://')) return;
      try {
        const created = await explorerApi.createFile(activeTab.location, name, content);
        const snap = await explorerApi.snapshotUndoTarget(created.path);
        setUndoStack((u) => [
          ...u,
          {
            kind: 'create',
            sourceKind: 'file',
            createdPath: created.path,
            parentDir: created.parentPath,
            isDir: false,
            snapshot: snap,
            label: created.name,
          },
        ]);
        setRedoStack([]);
        const visible = await loadActiveView();
        setSelectedPaths(selectOnlyVisible([created.path], visible));
        setRenamingPath(created.path);
      } catch (err) {
        showToast(String(err));
      }
    },
    [activeTab.location, loadActiveView, selectOnlyVisible, showToast]
  );

  const handleCommitRename = useCallback(
    async (oldPath: string, newName: string) => {
      setRenamingPath(null);
      const oldEntry = visibleEntries.find((e) => e.path === oldPath);
      try {
        const updated = await explorerApi.renameItem(oldPath, newName);
        if (oldEntry && oldEntry.name !== updated.name) {
          const targetSnapshot = await explorerApi
            .snapshotUndoTarget(updated.path)
            .catch(() => null);
          setUndoStack((u) => [
            ...u,
            {
              kind: 'rename',
              oldPath,
              newPath: updated.path,
              oldName: oldEntry.name,
              newName: updated.name,
              targetSnapshot,
            },
          ]);
          setRedoStack([]);
        }
        const visible = await loadActiveView();
        setSelectedPaths(selectOnlyVisible([updated.path], visible));
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      }
    },
    [visibleEntries, loadActiveView, selectOnlyVisible, showToast]
  );

  const handleCut = useCallback(() => {
    if (visibleSelectedPaths.length === 0) return;
    setClipboard({ paths: visibleSelectedPaths, isCut: true });
    showToast(
      isChineseLanguage(prefs.language)
        ? `已剪切 ${visibleSelectedPaths.length} 个项目`
        : `Cut ${visibleSelectedPaths.length} item(s)`
    );
  }, [visibleSelectedPaths, prefs.language, showToast]);

  const handleCopy = useCallback(() => {
    if (visibleSelectedPaths.length === 0) return;
    setClipboard({ paths: visibleSelectedPaths, isCut: false });
    showToast(
      isChineseLanguage(prefs.language)
        ? `已复制 ${visibleSelectedPaths.length} 个项目`
        : `Copied ${visibleSelectedPaths.length} item(s)`
    );
  }, [visibleSelectedPaths, prefs.language, showToast]);

  const executeTransfer = useCallback(
    async (sources: string[], destDir: string, isMove: boolean, strategy: ConflictStrategy = 'ask') => {
      const zh = isChineseLanguage(prefs.language);
      try {
        const res = await explorerApi.transferItems(sources, destDir, isMove, strategy);
        if (res.conflicts.length > 0 && strategy === 'ask') {
          setPendingConflict({ mode: 'transfer', conflicts: res.conflicts, sources, destDir, isMove });
          return;
        }
        setPendingConflict(null);
        if (res.completed.length > 0) {
          if (isMove) {
            setUndoStack((u) => [...u, { kind: 'move', pairs: res.completed }]);
            setClipboard(null);
          } else {
            const copyItems: CopyUndoItem[] = res.completed.map((c) => ({
              copiedPath: c.to,
              replacedBackupId: c.replacedBackupId ?? null,
              snapshot: c.destSnapshot ?? null,
            }));
            setUndoStack((u) => [...u, { kind: 'copy', items: copyItems }]);
          }
          setRedoStack([]);
        }
        const visible = await loadActiveView();
        setSelectedPaths(
          selectOnlyVisible(
            res.completed.map((c) => c.to),
            visible
          )
        );
        if (res.completed.length === 0 && res.skipped.length > 0) {
          showToast(
            zh
              ? `已跳过 ${res.skipped.length} 个同名项目`
              : `Skipped ${res.skipped.length} conflicting item(s)`
          );
        } else if (res.skipped.length > 0) {
          showToast(
            zh
              ? `已${isMove ? '移动' : '复制'} ${res.completed.length} 个项目（已跳过 ${res.skipped.length} 项）`
              : `${isMove ? 'Moved' : 'Copied'} ${res.completed.length} item(s) (skipped ${res.skipped.length})`
          );
        } else {
          showToast(
            zh
              ? `已${isMove ? '移动' : '复制'} ${res.completed.length} 个项目`
              : `${isMove ? 'Moved' : 'Copied'} ${res.completed.length} item(s)`
          );
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      }
    },
    [loadActiveView, prefs.language, selectOnlyVisible, showToast]
  );

  const isMacPlatform = useMemo(
    () =>
      overview?.os === 'macos' ||
      (typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || navigator.userAgent)),
    [overview?.os]
  );

  const stepSelectionByDelta = useCallback(
    (delta: -1 | 1, scrollIntoView = false) => {
      if (visibleEntries.length === 0) return;
      const list = visibleEntries.map((i) => i.path);
      const anchor =
        (lastAnchorPath && list.includes(lastAnchorPath) ? lastAnchorPath : null) ||
        visibleSelectedPaths[0] ||
        null;
      const cur = anchor ? list.indexOf(anchor) : -1;
      const nextIdx =
        delta > 0
          ? Math.min(list.length - 1, cur + 1)
          : Math.max(0, cur <= 0 ? 0 : cur - 1);
      const nextPath = list[nextIdx];
      setLastAnchorPath(nextPath);
      setSelectedPaths(new Set([nextPath]));
      if (scrollIntoView) {
        setRevealedFocus({ path: nextPath, seq: ++revealSeqRef.current });
      }
    },
    [visibleEntries, lastAnchorPath, visibleSelectedPaths]
  );

  const handleQuickLook = useCallback(async () => {
    if (visibleSelectedPaths.length === 0) return;
    if (isTauriRuntime()) {
      try {
        const res = await explorerApi.toggleQuickLook(visibleSelectedPaths);
        if (res.supported) {
          return;
        }
      } catch {
        // fall through to in-app Quick Look modal
      }
    }
    setQuickLookModalOpen((prev) => !prev);
  }, [visibleSelectedPaths]);

  useEffect(() => {
    if (!isTauriRuntime() || !isMacPlatform) return;
    void explorerApi.syncQuickLook(visibleSelectedPaths).catch(() => {});
  }, [visibleSelectedPaths, isMacPlatform]);

  const closeActiveTabFromMenu = useCallback(() => {
    handleCloseTab(activeTab.id);
  }, [activeTab.id, handleCloseTab]);

  const nativeDragBridgeRef = useRef({
    executeTransfer,
    loadActiveView,
    isMacPlatform,
    stepSelectionByDelta,
    requestCloseWindow,
    closeActiveTabFromMenu,
  });
  nativeDragBridgeRef.current = {
    executeTransfer,
    loadActiveView,
    isMacPlatform,
    stepSelectionByDelta,
    requestCloseWindow,
    closeActiveTabFromMenu,
  };

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    const cleanups: Array<() => void> = [];

    const resolveDropTargetDir = (rawX: number, rawY: number): string | null => {
      // On macOS, wry reports logical AppKit view points (1:1 with CSS viewport points).
      // On Linux/Windows, physical pixels scale by devicePixelRatio.
      const scale = nativeDragBridgeRef.current.isMacPlatform ? 1 : window.devicePixelRatio || 1;
      const cssX = rawX / scale;
      const cssY = rawY / scale;
      const hit = document.elementFromPoint(cssX, cssY) as HTMLElement | null;
      if (!hit) return null;
      const folderEl = hit.closest('[data-drop-folder-path]') as HTMLElement | null;
      if (folderEl) {
        return folderEl.getAttribute('data-drop-folder-path');
      }
      const canvasEl = hit.closest('[data-drop-canvas-dir]') as HTMLElement | null;
      if (canvasEl) {
        return canvasEl.getAttribute('data-drop-canvas-dir');
      }
      return null;
    };

    const filterValidDropPaths = (candidatePaths: string[], targetDir: string): string[] => {
      const normTarget = normalizePosixPath(targetDir);
      return candidatePaths.filter((rawP) => {
        const normP = normalizePosixPath(rawP);
        if (!normP || normP === normTarget || normTarget.startsWith(`${normP}/`)) {
          return false;
        }
        if (posixParentDir(normP) === normTarget) {
          return false;
        }
        return true;
      });
    };

    void (async () => {
      try {
        const unMenuUpdates = await listen('explorer://menu-check-updates', () => {
          if (!disposed) {
            setBrowserWindowHidden(false);
            setSettingsOpen(false);
            setUpdateModalOpen(true);
          }
        });
        if (disposed) unMenuUpdates();
        else cleanups.push(unMenuUpdates);

        const unMenuSettings = await listen('explorer://menu-open-settings', () => {
          if (!disposed) {
            setBrowserWindowHidden(false);
            setSettingsOpen(true);
          }
        });
        if (disposed) unMenuSettings();
        else cleanups.push(unMenuSettings);

        const unWinCloseReq = await listen('explorer://window-close-requested', () => {
          if (!disposed) {
            nativeDragBridgeRef.current.requestCloseWindow();
          }
        });
        if (disposed) unWinCloseReq();
        else cleanups.push(unWinCloseReq);

        const unMenuCloseTab = await listen('explorer://menu-close-tab', () => {
          if (!disposed) {
            nativeDragBridgeRef.current.closeActiveTabFromMenu();
          }
        });
        if (disposed) unMenuCloseTab();
        else cleanups.push(unMenuCloseTab);

        const unWinReopened = await listen('explorer://window-reopened', () => {
          if (!disposed) {
            setBrowserWindowHidden(false);
            setClosePromptTrigger(null);
            void nativeDragBridgeRef.current.loadActiveView({
              silent: true,
              silentFallback: true,
            });
          }
        });
        if (disposed) unWinReopened();
        else cleanups.push(unWinReopened);

        const unQuickLookStep = await listen<{ delta?: number }>(
          'explorer://quicklook-step',
          (ev) => {
            if (!disposed) {
              const d = Number(ev.payload?.delta || 0) >= 0 ? 1 : -1;
              nativeDragBridgeRef.current.stepSelectionByDelta(d, true);
            }
          }
        );
        if (disposed) unQuickLookStep();
        else cleanups.push(unQuickLookStep);

        const unDragEnd = await listen<{ operation?: number }>(
          'explorer://native-drag-ended',
          (ev) => {
            if (disposed) return;
            setExternalDropHoverPath(null);
            const dragState = activeNativeDragRef.current;
            if (dragState) {
              dragState.endedAt = Date.now();
            }
            const opMask = Number(ev.payload?.operation || 0);
            window.setTimeout(() => {
              const current = activeNativeDragRef.current;
              if (current && current.endedAt !== null) {
                activeNativeDragRef.current = null;
                // NSDragOperationMove (16) or NSDragOperationDelete (32) performed by external app / Trash
                if ((opMask & (16 | 32)) !== 0) {
                  void nativeDragBridgeRef.current.loadActiveView({ silentFallback: true });
                }
              }
            }, 220);
          }
        );
        if (disposed) unDragEnd();
        else cleanups.push(unDragEnd);

        const unWebviewDrop = await getCurrentWebview().onDragDropEvent((ev) => {
          if (disposed) return;
          const payload = ev.payload;
          if (payload.type === 'enter' || payload.type === 'over') {
            const targetDir = resolveDropTargetDir(payload.position.x, payload.position.y);
            if (!targetDir) {
              setExternalDropHoverPath(null);
              return;
            }
            const internal = activeNativeDragRef.current;
            if (internal && internal.paths.length > 0) {
              const valid = filterValidDropPaths(internal.paths, targetDir);
              setExternalDropHoverPath(valid.length > 0 ? targetDir : null);
            } else {
              setExternalDropHoverPath(targetDir);
            }
          } else if (payload.type === 'leave') {
            setExternalDropHoverPath(null);
          } else if (payload.type === 'drop') {
            setExternalDropHoverPath(null);
            const targetDir = resolveDropTargetDir(payload.position.x, payload.position.y);
            const internal = activeNativeDragRef.current;
            const isRecentInternal =
              Boolean(internal?.paths.length) &&
              (internal!.endedAt === null || Date.now() - internal!.endedAt < 1200);
            activeNativeDragRef.current = null;

            if (!targetDir || !payload.paths || payload.paths.length === 0) {
              return;
            }
            const validPaths = filterValidDropPaths(payload.paths, targetDir);
            if (validPaths.length === 0) {
              return;
            }
            // Internal drags onto another folder Move (like Explorer); external drops from Finder/apps Copy safely
            void nativeDragBridgeRef.current.executeTransfer(
              validPaths,
              targetDir,
              isRecentInternal,
              'ask'
            );
          }
        });
        if (disposed) unWebviewDrop();
        else cleanups.push(unWebviewDrop);
      } catch {
        // ignore outside Tauri webview
      }
    })();

    return () => {
      disposed = true;
      cleanups.forEach((fn) => fn());
    };
  }, []);

  const handlePaste = useCallback(() => {
    if (!clipboard || clipboard.paths.length === 0 || activeTab.location.startsWith('explorer://')) {
      return;
    }
    void executeTransfer(clipboard.paths, activeTab.location, clipboard.isCut, 'ask');
  }, [clipboard, activeTab.location, executeTransfer]);

  const handleDelete = useCallback(
    async (permanent = false) => {
      if (visibleSelectedPaths.length === 0) return;
      const targets = visibleSelectedPaths;
      try {
        const res = await explorerApi.trashItems(targets, permanent);
        if (!permanent && res.trashed.length > 0) {
          setUndoStack((u) => [
            ...u,
            {
              kind: 'trash',
              trashIds: res.trashed.map((tr) => tr.trashId),
              label: `${res.trashed.length}`,
            },
          ]);
          setRedoStack([]);
          showToast(
            isChineseLanguage(prefs.language)
              ? `已将 ${res.trashed.length} 个项目移入回收站`
              : `Moved ${res.trashed.length} item(s) to Recycle Bin`
          );
        } else {
          showToast(
            isChineseLanguage(prefs.language)
              ? `已永久删除 ${res.permanentlyDeleted.length} 个项目`
              : `Permanently deleted ${res.permanentlyDeleted.length} item(s)`
          );
        }
        setSelectedPaths(new Set());
        await loadActiveView();
      } catch (err) {
        showToast(String(err));
      }
    },
    [visibleSelectedPaths, prefs.language, loadActiveView, showToast]
  );

  const handleRestoreTrash = useCallback(
    async (trashIds?: string[]) => {
      const ids =
        trashIds && trashIds.length > 0
          ? trashIds
          : rawEntries.map((e) => e.trashId!).filter(Boolean);
      if (ids.length === 0) return;
      try {
        const restored = await explorerApi.restoreTrashItems(ids);
        showToast(
          isChineseLanguage(prefs.language)
            ? `已还原 ${restored.length} 个项目到原位置`
            : `Restored ${restored.length} item(s)`
        );
        setSelectedPaths(new Set());
        await loadActiveView();
      } catch (err) {
        showToast(String(err));
      }
    },
    [rawEntries, prefs.language, loadActiveView, showToast]
  );

  const handleEmptyTrash = useCallback(async () => {
    try {
      const res = await explorerApi.emptyTrash();
      showToast(
        isChineseLanguage(prefs.language)
          ? `已清空回收站 (${res.deletedCount} 项)`
          : `Emptied Recycle Bin (${res.deletedCount})`
      );
      setSelectedPaths(new Set());
      await loadActiveView();
    } catch (err) {
      showToast(String(err));
    }
  }, [prefs.language, loadActiveView, showToast]);

  const performUndo = useCallback(
    async (moveStrategy: ConflictStrategy = 'ask', forceConfirmedModified = false) => {
      if (undoBusyRef.current || undoStack.length === 0) return;
      const zh = isChineseLanguage(prefs.language);
      const op = undoStack[undoStack.length - 1];
      undoBusyRef.current = true;

      try {
        if (op.kind === 'rename') {
          if (!forceConfirmedModified && op.targetSnapshot) {
            const chk = await explorerApi.checkUndoTargets([op.targetSnapshot]);
            if (chk.replacedCount > 0) {
              setConfirmDialog({
                title: zh ? '确认撤销重命名' : 'Confirm Undo Rename',
                message: zh
                  ? `路径“${op.newPath}”当前已被另一个新项目占用（非原重命名文件，文件身份不匹配）。继续撤销将把该新项目重命名为“${op.oldName}”，是否继续？`
                  : `The path "${op.newPath}" is now occupied by a different item (identity mismatch). Rename that item to "${op.oldName}" anyway?`,
                confirmLabel: zh ? '继续重命名' : 'Rename Anyway',
                onConfirm: () => {
                  setConfirmDialog(null);
                  void performUndo('ask', true);
                },
              });
              return;
            }
          }

          const updated = await explorerApi.renameItem(op.newPath, op.oldName);
          const redoSnap = await explorerApi.snapshotUndoTarget(updated.path).catch(() => null);
          const redoOp: UndoOperation = {
            kind: 'rename',
            oldPath: updated.path,
            newPath: op.newPath,
            oldName: updated.name,
            newName: op.newName,
            targetSnapshot: redoSnap,
          };
          setUndoStack((s) => s.slice(0, -1));
          setRedoStack((r) => [...r, redoOp]);
          const visible = await loadActiveView({ silentFallback: true });
          setSelectedPaths(selectOnlyVisible([updated.path], visible));
          showToast(zh ? '已撤销上一步操作' : 'Undid last action');
        } else if (op.kind === 'trash') {
          const restored = await explorerApi.restoreTrashItems(op.trashIds);
          if (restored.length === 0) {
            setUndoStack((s) => s.slice(0, -1));
            showToast(
              zh
                ? '回收站中的原项目已被清空或移除，无法撤销删除'
                : 'Items are no longer in Recycle Bin; cannot undo delete'
            );
            return;
          }
          const restoredPaths = restored.map((item) => item.to);
          const restoredSnapshots = restored
            .map((item) => item.destSnapshot)
            .filter((s): s is UndoTargetSnapshot => Boolean(s));
          const redoOp: UndoOperation = {
            ...op,
            restoredPaths,
            restoredSnapshots,
          };
          setUndoStack((s) => s.slice(0, -1));
          setRedoStack((r) => [...r, redoOp]);
          const visible = await loadActiveView({ silentFallback: true });
          setSelectedPaths(selectOnlyVisible(restoredPaths, visible));
          const missingCnt = Math.max(0, op.trashIds.length - restored.length);
          if (missingCnt > 0) {
            showToast(
              zh
                ? `已从回收站恢复 ${restored.length} 项（另有 ${missingCnt} 项已不在回收站）`
                : `Restored ${restored.length} item(s) (${missingCnt} missing from Trash)`
            );
          } else {
            showToast(zh ? '已撤销上一步操作' : 'Undid last action');
          }
        } else if (op.kind === 'create') {
          if (!forceConfirmedModified) {
            const chk = await explorerApi.checkUndoTargets([op.snapshot]);
            if (chk.existingCount === 0) {
              setUndoStack((s) => s.slice(0, -1));
              showToast(zh ? '目标项目已不存在，已跳过撤销' : 'Target item no longer exists');
              return;
            }
            if (chk.modifiedOrReplaced.length > 0) {
              const kindLabel =
                op.sourceKind === 'zip'
                  ? zh
                    ? '压缩生成的归档文件'
                    : 'compressed ZIP archive'
                  : op.sourceKind === 'extract'
                  ? zh
                    ? '解压生成的文件夹'
                    : 'extracted folder'
                  : op.isDir
                  ? zh
                    ? '新建文件夹'
                    : 'newly created folder'
                  : zh
                  ? '新建文件'
                  : 'newly created file';

              const msg =
                chk.replacedCount > 0
                  ? zh
                    ? `路径“${op.createdPath}”上的项目已被其他文件替换（文件身份不匹配）。仍要将其移入回收站吗？`
                    : `The item at "${op.createdPath}" was replaced by a different file. Move it to Recycle Bin anyway?`
                  : op.isDir
                  ? zh
                    ? `${kindLabel}“${op.label}”的内容已发生变化（包含新增或编辑的子项）。撤销操作将把整个文件夹移入回收站，是否继续？`
                    : `The ${kindLabel} "${op.label}" now has modified or added contents. Move it to Recycle Bin anyway?`
                  : zh
                  ? `${kindLabel}“${op.label}”的内容已被修改。撤销操作将把它移入回收站，是否继续？`
                  : `The ${kindLabel} "${op.label}" has been modified. Move it to Recycle Bin anyway?`;

              setConfirmDialog({
                title: zh ? '确认撤销操作' : 'Confirm Undo',
                message: msg,
                confirmLabel: zh ? '移入回收站' : 'Move to Trash',
                onConfirm: () => {
                  setConfirmDialog(null);
                  void performUndo('ask', true);
                },
              });
              return;
            }
          }

          const res = await explorerApi.trashItems([op.createdPath], false);
          if (res.trashed.length === 0) {
            setUndoStack((s) => s.slice(0, -1));
            showToast(zh ? '目标项目已不存在，已跳过撤销' : 'Target item no longer exists');
            return;
          }
          const trashId = res.trashed[0]?.trashId;
          const redoOp: UndoOperation = {
            ...op,
            trashId,
          };
          setUndoStack((s) => s.slice(0, -1));
          setRedoStack((r) => [...r, redoOp]);
          await loadActiveView({ silentFallback: true });
          setSelectedPaths(new Set());
          showToast(zh ? '已撤销上一步操作' : 'Undid last action');
        } else if (op.kind === 'copy') {
          const isExtract = op.sourceKind === 'extract';
          if (!forceConfirmedModified) {
            const snaps = op.items
              .map((i) => i.snapshot)
              .filter((s): s is NonNullable<typeof s> => Boolean(s));
            if (snaps.length > 0) {
              const chk = await explorerApi.checkUndoTargets(snaps);
              const hasBackups = op.items.some((i) => Boolean(i.replacedBackupId));
              if (chk.existingCount === 0 && !hasBackups) {
                setUndoStack((s) => s.slice(0, -1));
                showToast(
                  isExtract
                    ? zh
                      ? '解压生成的项目已不存在，已跳过撤销'
                      : 'Extracted items no longer exist'
                    : zh
                    ? '副本已不存在，已跳过撤销'
                    : 'Copied items no longer exist'
                );
                return;
              }
              if (chk.modifiedOrReplaced.length > 0) {
                const sampleName =
                  chk.modifiedOrReplaced[0].split('/').pop() || chk.modifiedOrReplaced[0];
                const actionPrefix = isExtract ? '解压生成的项目' : '复制生成的副本';
                const actionVerb = isExtract ? '撤销解压' : '撤销复制';
                const msg = zh
                  ? `${actionPrefix}中有 ${chk.modifiedOrReplaced.length} 个项目已被修改或替换（如“${sampleName}”）。${actionVerb}将把该项目移入回收站${hasBackups ? '并恢复被替换的原文件' : ''}，是否继续？`
                  : `${chk.modifiedOrReplaced.length} ${isExtract ? 'extracted' : 'copied'} item(s) (e.g. "${sampleName}") were modified or replaced. Proceed with Undo?`;

                setConfirmDialog({
                  title: isExtract
                    ? zh
                      ? '确认撤销解压操作'
                      : 'Confirm Undo Extract'
                    : zh
                    ? '确认撤销复制操作'
                    : 'Confirm Undo Copy',
                  message: msg,
                  confirmLabel: zh ? '继续撤销' : 'Continue Undo',
                  onConfirm: () => {
                    setConfirmDialog(null);
                    void performUndo('ask', true);
                  },
                });
                return;
              }
            }
          }

          const undoRes = await explorerApi.undoCopyBatch(op.items);
          if (undoRes.undoneCount === 0) {
            setUndoStack((s) => s.slice(0, -1));
            showToast(
              isExtract
                ? zh
                  ? '解压生成的项目已不存在，已跳过撤销'
                  : 'Extracted items no longer exist'
                : zh
                ? '副本已不存在，已跳过撤销'
                : 'Copied items no longer exist'
            );
            return;
          }

          const restoredReplacedPaths = op.items
            .filter((i) => Boolean(i.replacedBackupId))
            .map((i) => i.copiedPath);
          setUndoStack((s) => s.slice(0, -1));
          if (undoRes.redoItems.length > 0) {
            setRedoStack((r) => [
              ...r,
              {
                kind: 'copy',
                sourceKind: op.sourceKind,
                items: op.items,
                redoItems: undoRes.redoItems,
              },
            ]);
          }
          const visible = await loadActiveView({ silentFallback: true });
          setSelectedPaths(selectOnlyVisible(restoredReplacedPaths, visible));

          if (undoRes.unredoableTargets.length > 0) {
            const names = formatPathBasenames(undoRes.unredoableTargets, zh);
            if (undoRes.redoItems.length === 0) {
              showToast(
                zh
                  ? `已恢复被替换的原文件（${names} 的新版已被外部移走或删除，无法重做）`
                  : `Restored original file(s) (${names} replacing version was moved/deleted externally and cannot be redone)`
              );
            } else {
              showToast(
                zh
                  ? `已撤销 ${undoRes.undoneCount} 项（其中 ${names} 的新版已被外部移走，后续重做将跳过该项）`
                  : `Undid ${undoRes.undoneCount} item(s) (${names} was moved externally and cannot be redone)`
              );
            }
          } else {
            showToast(zh ? '已撤销上一步操作' : 'Undid last action');
          }
        } else if (op.kind === 'move') {
          if (!forceConfirmedModified) {
            const snaps = op.pairs
              .map((p) => p.destSnapshot)
              .filter((s): s is UndoTargetSnapshot => Boolean(s));
            if (snaps.length > 0) {
              const chk = await explorerApi.checkUndoTargets(snaps);
              if (chk.replacedCount > 0) {
                const sampleName =
                  chk.modifiedOrReplaced[0]?.split('/').pop() ||
                  chk.modifiedOrReplaced[0] ||
                  '';
                setConfirmDialog({
                  title: zh ? '确认撤销移动' : 'Confirm Undo Move',
                  message: zh
                    ? `目标路径上的 ${chk.replacedCount} 个项目已被其他应用创建的新文件占用（如“${sampleName}”，文件身份不匹配）。继续撤销移动将把该新文件移回原目录，是否继续？`
                    : `${chk.replacedCount} destination path(s) (e.g. "${sampleName}") are now occupied by different newly created files. Move them back anyway?`,
                  confirmLabel: zh ? '继续移动' : 'Move Anyway',
                  onConfirm: () => {
                    setConfirmDialog(null);
                    void performUndo(moveStrategy, true);
                  },
                });
                return;
              }
            }
          }

          const existence = await Promise.all(
            op.pairs.map(async (p) => ({
              pair: p,
              exists: await explorerApi
                .statEntry(p.to)
                .then(() => true)
                .catch(() => false),
            }))
          );
          const presentPairs = existence.filter((e) => e.exists).map((e) => e.pair);
          const missingPairs = existence.filter((e) => !e.exists).map((e) => e.pair);
          const missingBackupPairs = missingPairs.filter((p) => Boolean(p.replacedBackupId));

          if (presentPairs.length === 0 && missingBackupPairs.length === 0) {
            setUndoStack((s) => s.slice(0, -1));
            showToast(
              zh
                ? '移动后的项目已被外部移走或删除，无法撤销移动'
                : 'Moved items were moved or deleted externally; cannot undo move'
            );
            return;
          }

          let completedBack: TransferredPair[] = [];
          let skippedBack: string[] = [];
          if (presentPairs.length > 0) {
            const reversePairs: TransferredPair[] = presentPairs.map((p) => ({
              from: p.to,
              to: p.from,
            }));
            const res = await explorerApi.transferPairs(reversePairs, true, moveStrategy);
            if (res.conflicts.length > 0 && moveStrategy === 'ask') {
              setPendingConflict({
                mode: 'undo-move',
                conflicts: res.conflicts,
                forceConfirmed: forceConfirmedModified,
              });
              return;
            }
            setPendingConflict(null);
            completedBack = res.completed;
            skippedBack = res.skipped;
          } else {
            setPendingConflict(null);
          }

          // Zero items completed (e.g. user chose Skip on all conflicts): preserve undoStack!
          if (completedBack.length === 0 && missingBackupPairs.length === 0) {
            const skipCnt = skippedBack.length || presentPairs.length;
            showToast(
              zh
                ? `已跳过 ${skipCnt} 项，未撤销移动`
                : `Skipped ${skipCnt} item(s); move was not undone`
            );
            return;
          }

          // Restore any destination files/folders that were overwritten during Move + Replace
          const vacatedTargets = new Set([
            ...completedBack.map((c) => c.from),
            ...missingBackupPairs.map((p) => p.to),
          ]);
          const restoredMovePairs = op.pairs.filter(
            (p) => Boolean(p.replacedBackupId) && vacatedTargets.has(p.to)
          );
          const backupIdsToRestore = restoredMovePairs.map((p) => p.replacedBackupId!);
          const restoredTargetSnaps = new Map<string, UndoTargetSnapshot>();
          if (backupIdsToRestore.length > 0) {
            await explorerApi.restoreUndoBackups(backupIdsToRestore);
            for (const p of restoredMovePairs) {
              const snap = await explorerApi.snapshotUndoTarget(p.to).catch(() => null);
              if (snap) restoredTargetSnaps.set(p.to, snap);
            }
          }

          const origByDest = new Map(op.pairs.map((p) => [p.to, p]));
          const redoPairs: TransferredPair[] = completedBack.map((c) => {
            const orig = origByDest.get(c.from);
            return {
              from: c.to,
              to: c.from,
              replaceTarget: Boolean(orig?.replacedBackupId || orig?.replaceTarget),
              replacedBackupId: c.replacedBackupId ?? null,
              sourceSnapshot: c.destSnapshot ?? null,
              targetSnapshot: restoredTargetSnaps.get(c.from) ?? null,
            };
          });
          setUndoStack((s) => s.slice(0, -1));
          if (redoPairs.length > 0) {
            setRedoStack((r) => [...r, { kind: 'move', pairs: redoPairs }]);
          }
          const visible = await loadActiveView({ silentFallback: true });
          const movedBackVisible = selectOnlyVisible(
            completedBack.map((c) => c.to),
            visible
          );
          const restoredTargetVisible = selectOnlyVisible(
            restoredMovePairs.map((p) => p.to),
            visible
          );
          setSelectedPaths(movedBackVisible.size > 0 ? movedBackVisible : restoredTargetVisible);

          if (completedBack.length === 0 && missingBackupPairs.length > 0) {
            const names = formatPathBasenames(
              missingBackupPairs.map((p) => p.to),
              zh
            );
            showToast(
              zh
                ? `已恢复被替换的原文件（${names} 的移动后版本已被外部移走，无法重做）`
                : `Restored original file(s) (${names} moved version was relocated externally and cannot be redone)`
            );
          } else if (skippedBack.length > 0 && missingPairs.length > 0) {
            const names = formatPathBasenames(
              missingPairs.map((p) => p.to),
              zh
            );
            showToast(
              zh
                ? `已撤销移动 ${completedBack.length} 项（已跳过 ${skippedBack.length} 项；缺失项：${names}）`
                : `Undid move for ${completedBack.length} item(s) (skipped ${skippedBack.length}; missing: ${names})`
            );
          } else if (skippedBack.length > 0) {
            showToast(
              zh
                ? `已撤销移动 ${completedBack.length} 项（已跳过 ${skippedBack.length} 项）`
                : `Undid move for ${completedBack.length} item(s) (skipped ${skippedBack.length})`
            );
          } else if (missingPairs.length > 0) {
            const names = formatPathBasenames(
              missingPairs.map((p) => p.to),
              zh
            );
            showToast(
              zh
                ? `已撤销移动 ${completedBack.length} 项（其中 ${names} 已被外部移走，无法重做该项）`
                : `Undid move for ${completedBack.length} item(s) (${names} was moved externally)`
            );
          } else {
            showToast(zh ? '已撤销上一步操作' : 'Undid last action');
          }
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      } finally {
        undoBusyRef.current = false;
      }
    },
    [undoStack, prefs.language, loadActiveView, selectOnlyVisible, showToast]
  );

  const handleUndo = useCallback(() => {
    void performUndo('ask', false);
  }, [performUndo]);

  const performRedo = useCallback(
    async (moveStrategy: ConflictStrategy = 'ask', forceConfirmedModified = false) => {
      if (undoBusyRef.current || redoStack.length === 0) return;
      const zh = isChineseLanguage(prefs.language);
      const op = redoStack[redoStack.length - 1];
      undoBusyRef.current = true;

      try {
        if (op.kind === 'rename') {
          if (!forceConfirmedModified && op.targetSnapshot) {
            const chk = await explorerApi.checkUndoTargets([op.targetSnapshot]);
            if (chk.replacedCount > 0) {
              setConfirmDialog({
                title: zh ? '确认重做重命名' : 'Confirm Redo Rename',
                message: zh
                  ? `路径“${op.oldPath}”当前已被另一个新项目占用（非原重命名文件，文件身份不匹配）。继续重做将把该新项目重命名为“${op.newName}”，是否继续？`
                  : `The path "${op.oldPath}" is now occupied by a different item (identity mismatch). Rename that item to "${op.newName}" anyway?`,
                confirmLabel: zh ? '继续重命名' : 'Rename Anyway',
                onConfirm: () => {
                  setConfirmDialog(null);
                  void performRedo('ask', true);
                },
              });
              return;
            }
          }

          const updated = await explorerApi.renameItem(op.oldPath, op.newName);
          const undoSnap = await explorerApi.snapshotUndoTarget(updated.path).catch(() => null);
          const undoOp: UndoOperation = {
            kind: 'rename',
            oldPath: op.oldPath,
            newPath: updated.path,
            oldName: op.oldName,
            newName: updated.name,
            targetSnapshot: undoSnap,
          };
          setRedoStack((s) => s.slice(0, -1));
          setUndoStack((u) => [...u, undoOp]);
          const visible = await loadActiveView({ silentFallback: true });
          setSelectedPaths(selectOnlyVisible([updated.path], visible));
          showToast(zh ? '已重做上一步操作' : 'Redid action');
        } else if (op.kind === 'trash') {
          if (!forceConfirmedModified && op.restoredSnapshots && op.restoredSnapshots.length > 0) {
            const chk = await explorerApi.checkUndoTargets(op.restoredSnapshots);
            if (chk.existingCount === 0) {
              showToast(
                zh
                  ? '原还原项目已不在该位置，无法重做删除'
                  : 'Restored items are no longer at their paths'
              );
              return;
            }
            if (chk.modifiedOrReplaced.length > 0) {
              const sampleName =
                chk.modifiedOrReplaced[0].split('/').pop() || chk.modifiedOrReplaced[0];
              const msg =
                chk.replacedCount > 0
                  ? zh
                    ? `路径“${sampleName}”当前已被另一个后来创建的新文件占用（非先前还原的原文件，文件身份不匹配）。继续重做删除将把该新文件移入回收站，是否继续？`
                    : `The path "${sampleName}" is now occupied by a different newly created item (identity mismatch). Move it to Recycle Bin anyway?`
                  : zh
                  ? `还原后的项目“${sampleName}”已被修改。继续重做删除将把它移入回收站，是否继续？`
                  : `The restored item "${sampleName}" has been modified. Move it to Recycle Bin anyway?`;

              setConfirmDialog({
                title: zh ? '确认重做删除' : 'Confirm Redo Delete',
                message: msg,
                confirmLabel: zh ? '移入回收站' : 'Move to Trash',
                onConfirm: () => {
                  setConfirmDialog(null);
                  void performRedo('ask', true);
                },
              });
              return;
            }
          }

          const targets = op.restoredPaths || [];
          const res = await explorerApi.trashItems(targets, false);
          if (res.trashed.length === 0) {
            showToast(
              zh
                ? '原还原项目已不在该位置，无法重做删除'
                : 'Restored items are no longer at their paths'
            );
            return;
          }
          const undoOp: UndoOperation = {
            kind: 'trash',
            trashIds: res.trashed.map((tr) => tr.trashId),
            label: op.label,
          };
          setRedoStack((s) => s.slice(0, -1));
          setUndoStack((u) => [...u, undoOp]);
          await loadActiveView({ silentFallback: true });
          setSelectedPaths(new Set());
          showToast(zh ? '已重做上一步操作' : 'Redid action');
        } else if (op.kind === 'create') {
          let restoredEntry: FileEntry | null = null;
          if (op.trashId) {
            const restored = await explorerApi.restoreTrashItems([op.trashId]);
            if (restored.length > 0) {
              restoredEntry = await explorerApi.statEntry(restored[0].to);
            }
          }
          if (!restoredEntry) {
            if (op.sourceKind === 'zip' || op.sourceKind === 'extract') {
              showToast(
                zh
                  ? '回收站中的原归档项目已被清空，无法重做恢复'
                  : 'Original archive item is no longer in Recycle Bin'
              );
              return;
            }
            restoredEntry = op.isDir
              ? await explorerApi.createFolder(op.parentDir, op.label)
              : await explorerApi.createFile(op.parentDir, op.label, '');
          }
          const snap = await explorerApi.snapshotUndoTarget(restoredEntry.path);
          const undoOp: UndoOperation = {
            kind: 'create',
            sourceKind: op.sourceKind,
            createdPath: restoredEntry.path,
            parentDir: restoredEntry.parentPath,
            isDir: restoredEntry.isDir,
            snapshot: snap,
            label: restoredEntry.name,
          };
          setRedoStack((s) => s.slice(0, -1));
          setUndoStack((u) => [...u, undoOp]);
          const visible = await loadActiveView({ silentFallback: true });
          setSelectedPaths(selectOnlyVisible([restoredEntry.path], visible));
          showToast(zh ? '已重做上一步操作' : 'Redid action');
        } else if (op.kind === 'copy') {
          if (!forceConfirmedModified) {
            const restoredSnaps = (op.redoItems || [])
              .filter((item) => Boolean(item.newBackupId && item.restoredSnapshot))
              .map((item) => item.restoredSnapshot!);
            if (restoredSnaps.length > 0) {
              const chk = await explorerApi.checkUndoTargets(restoredSnaps);
              if (chk.modifiedOrReplaced.length > 0) {
                const sampleName =
                  chk.modifiedOrReplaced[0].split('/').pop() || chk.modifiedOrReplaced[0];
                setConfirmDialog({
                  title: zh ? '确认重做替换' : 'Confirm Redo Replace',
                  message: zh
                    ? `撤销后恢复的目标文件“${sampleName}”已被外部修改或替换。继续重做将覆盖当前内容（当前修改版本仍可通过再次撤销找回），是否继续？`
                    : `The restored file "${sampleName}" was modified or replaced after Undo. Redo Replace will overwrite current changes (recoverable via Undo). Continue?`,
                  confirmLabel: zh ? '继续替换' : 'Overwrite',
                  onConfirm: () => {
                    setConfirmDialog(null);
                    void performRedo('ask', true);
                  },
                });
                return;
              }
            }
          }

          const redoRes = await explorerApi.redoCopyBatch(op.redoItems || []);
          setRedoStack((s) => s.slice(0, -1));
          if (redoRes.undoItems.length === 0) {
            const names =
              redoRes.missingTargets.length > 0
                ? formatPathBasenames(redoRes.missingTargets, zh)
                : '';
            showToast(
              zh
                ? `原新版文件或回收站副本已被外部移走，无法重做${names ? `（${names}）` : ''}`
                : `Cannot redo: replacing version or trashed copy was removed externally${names ? ` (${names})` : ''}`
            );
            return;
          }

          setUndoStack((u) => [
            ...u,
            { kind: 'copy', sourceKind: op.sourceKind, items: redoRes.undoItems },
          ]);
          const visible = await loadActiveView({ silentFallback: true });
          setSelectedPaths(
            selectOnlyVisible(
              redoRes.undoItems.map((item) => item.copiedPath),
              visible
            )
          );
          if (redoRes.missingTargets.length > 0) {
            const names = formatPathBasenames(redoRes.missingTargets, zh);
            showToast(
              zh
                ? `已重做 ${redoRes.undoItems.length} 项（未恢复已缺失项：${names}）`
                : `Redid ${redoRes.undoItems.length} item(s) (could not restore missing: ${names})`
            );
          } else {
            showToast(zh ? '已重做上一步操作' : 'Redid action');
          }
        } else if (op.kind === 'move') {
          if (!forceConfirmedModified) {
            const sourceSnaps = op.pairs
              .map((p) => p.sourceSnapshot)
              .filter((s): s is UndoTargetSnapshot => Boolean(s));
            if (sourceSnaps.length > 0) {
              const srcChk = await explorerApi.checkUndoTargets(sourceSnaps);
              if (srcChk.replacedCount > 0) {
                const sampleName =
                  srcChk.modifiedOrReplaced[0]?.split('/').pop() ||
                  srcChk.modifiedOrReplaced[0] ||
                  '';
                setConfirmDialog({
                  title: zh ? '确认重做移动' : 'Confirm Redo Move',
                  message: zh
                    ? `源路径上的项目“${sampleName}”已被其他应用后来创建的新文件占用（文件身份不匹配）。继续重做移动将把该新文件移走，是否继续？`
                    : `The source path "${sampleName}" is now occupied by a different newly created file. Move it anyway?`,
                  confirmLabel: zh ? '继续移动' : 'Move Anyway',
                  onConfirm: () => {
                    setConfirmDialog(null);
                    void performRedo(moveStrategy, true);
                  },
                });
                return;
              }
            }

            const targetSnaps = op.pairs
              .filter((p) => Boolean(p.replaceTarget && p.targetSnapshot))
              .map((p) => p.targetSnapshot!);
            if (targetSnaps.length > 0) {
              const dstChk = await explorerApi.checkUndoTargets(targetSnaps);
              if (dstChk.modifiedOrReplaced.length > 0) {
                const sampleName =
                  dstChk.modifiedOrReplaced[0]?.split('/').pop() ||
                  dstChk.modifiedOrReplaced[0] ||
                  '';
                setConfirmDialog({
                  title: zh ? '确认重做移动替换' : 'Confirm Redo Move & Replace',
                  message: zh
                    ? `撤销后恢复的目标文件“${sampleName}”已被外部修改或替换。继续重做移动将覆盖当前内容（当前修改版本仍可通过再次撤销找回），是否继续？`
                    : `The restored destination file "${sampleName}" was modified or replaced after Undo. Redo Move will overwrite it (recoverable via Undo). Continue?`,
                  confirmLabel: zh ? '继续替换' : 'Overwrite',
                  onConfirm: () => {
                    setConfirmDialog(null);
                    void performRedo(moveStrategy, true);
                  },
                });
                return;
              }
            }
          }

          const srcExistence = await Promise.all(
            op.pairs.map(async (p) => ({
              pair: p,
              exists: await explorerApi
                .statEntry(p.from)
                .then(() => true)
                .catch(() => false),
            }))
          );
          const presentPairs = srcExistence.filter((e) => e.exists).map((e) => e.pair);
          const missingPairs = srcExistence.filter((e) => !e.exists).map((e) => e.pair);

          if (presentPairs.length === 0) {
            setRedoStack((s) => s.slice(0, -1));
            const names = formatPathBasenames(
              missingPairs.map((p) => p.from),
              zh
            );
            showToast(
              zh
                ? `源项目已被外部移走或删除，无法重做移动${names ? `（${names}）` : ''}`
                : `Source items were moved or deleted externally; cannot redo move${names ? ` (${names})` : ''}`
            );
            return;
          }

          const res = await explorerApi.transferPairs(presentPairs, true, moveStrategy);
          if (res.conflicts.length > 0 && moveStrategy === 'ask') {
            setPendingConflict({
              mode: 'redo-move',
              conflicts: res.conflicts,
              forceConfirmed: forceConfirmedModified,
            });
            return;
          }
          setPendingConflict(null);

          // Zero items completed (e.g. user chose Skip on all conflicts): preserve redoStack!
          if (res.completed.length === 0) {
            const skipCnt = res.skipped.length || presentPairs.length;
            showToast(
              zh
                ? `已跳过 ${skipCnt} 项，未重做移动`
                : `Skipped ${skipCnt} item(s); move was not redone`
            );
            return;
          }

          // If Undo Move itself had replaced a file at `p.from`, restore that backup once `p.from` is vacated
          const vacatedSources = new Set(res.completed.map((c) => c.from));
          const redoBackupIdsToRestore = presentPairs
            .filter((p) => Boolean(p.replacedBackupId) && vacatedSources.has(p.from))
            .map((p) => p.replacedBackupId!);
          if (redoBackupIdsToRestore.length > 0) {
            await explorerApi.restoreUndoBackups(redoBackupIdsToRestore);
          }

          setRedoStack((s) => s.slice(0, -1));
          setUndoStack((u) => [...u, { kind: 'move', pairs: res.completed }]);
          const visible = await loadActiveView({ silentFallback: true });
          setSelectedPaths(
            selectOnlyVisible(
              res.completed.map((c) => c.to),
              visible
            )
          );

          if (res.skipped.length > 0 && missingPairs.length > 0) {
            const names = formatPathBasenames(
              missingPairs.map((p) => p.from),
              zh
            );
            showToast(
              zh
                ? `已重做移动 ${res.completed.length} 项（已跳过 ${res.skipped.length} 项；缺失项：${names}）`
                : `Redid move for ${res.completed.length} item(s) (skipped ${res.skipped.length}; missing: ${names})`
            );
          } else if (res.skipped.length > 0) {
            showToast(
              zh
                ? `已重做移动 ${res.completed.length} 项（已跳过 ${res.skipped.length} 项）`
                : `Redid move for ${res.completed.length} item(s) (skipped ${res.skipped.length})`
            );
          } else if (missingPairs.length > 0) {
            const names = formatPathBasenames(
              missingPairs.map((p) => p.from),
              zh
            );
            showToast(
              zh
                ? `已重做移动 ${res.completed.length} 项（未恢复已缺失项：${names}）`
                : `Redid move for ${res.completed.length} item(s) (missing: ${names})`
            );
          } else {
            showToast(zh ? '已重做上一步操作' : 'Redid action');
          }
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      } finally {
        undoBusyRef.current = false;
      }
    },
    [redoStack, prefs.language, loadActiveView, selectOnlyVisible, showToast]
  );

  const handleRedo = useCallback(() => {
    void performRedo('ask', false);
  }, [performRedo]);

  const handleCopyPath = useCallback(() => {
    const paths =
      visibleSelectedPaths.length > 0
        ? visibleSelectedPaths.join('\n')
        : activeTab.location;
    navigator.clipboard?.writeText(paths);
    showToast(
      isChineseLanguage(prefs.language)
        ? `已复制路径: ${paths.split('\n')[0]}`
        : `Copied path: ${paths.split('\n')[0]}`
    );
  }, [visibleSelectedPaths, activeTab.location, prefs.language, showToast]);

  const handleCompressZip = useCallback(async () => {
    if (visibleSelectedPaths.length === 0) return;
    try {
      const zipEntry = await explorerApi.compressToZip(visibleSelectedPaths);
      const snap = await explorerApi.snapshotUndoTarget(zipEntry.path);
      setUndoStack((u) => [
        ...u,
        {
          kind: 'create',
          sourceKind: 'zip',
          createdPath: zipEntry.path,
          parentDir: zipEntry.parentPath,
          isDir: false,
          snapshot: snap,
          label: zipEntry.name,
        },
      ]);
      setRedoStack([]);
      const visible = await loadActiveView();
      setSelectedPaths(selectOnlyVisible([zipEntry.path], visible));
      showToast(`ZIP: ${zipEntry.name}`);
    } catch (err) {
      showToast(String(err));
    }
  }, [visibleSelectedPaths, loadActiveView, selectOnlyVisible, showToast]);

  const executeExtractZip = useCallback(
    async (
      zipPath: string,
      destDir: string,
      openWhenComplete: boolean,
      strategy: ConflictStrategy = 'ask'
    ) => {
      const zh = isChineseLanguage(prefs.language);
      try {
        const res = await explorerApi.extractZip(zipPath, destDir, strategy);
        if (res.conflicts.length > 0 && strategy === 'ask') {
          setPendingConflict({
            mode: 'extract-zip',
            conflicts: res.conflicts,
            zipPath,
            destDir: res.targetDirPath || destDir,
            openWhenComplete,
          });
          return;
        }
        setPendingConflict(null);

        if (res.undoItems.length > 0) {
          setUndoStack((u) => [
            ...u,
            {
              kind: 'copy',
              sourceKind: 'extract',
              items: res.undoItems,
            },
          ]);
          setRedoStack([]);
        }

        const targetFolderPath = res.targetDir?.path || res.targetDirPath;
        const highlightCandidates = [
          ...res.undoItems.map((i) => i.copiedPath),
          ...(res.targetDir ? [res.targetDir.path] : []),
        ];

        if (openWhenComplete && res.targetDir && targetFolderPath) {
          if (activeTab.location === targetFolderPath) {
            const visible = await loadActiveView();
            setSelectedPaths(selectOnlyVisible(highlightCandidates, visible));
          } else {
            navigateTo(targetFolderPath);
          }
        } else {
          const visible = await loadActiveView();
          setSelectedPaths(selectOnlyVisible(highlightCandidates, visible));
        }

        if (res.extractedCount === 0 && res.skippedCount > 0) {
          showToast(
            zh
              ? `已跳过 ${res.skippedCount} 个同名项目`
              : `Skipped ${res.skippedCount} conflicting item(s)`
          );
        } else {
          showToast(
            zh
              ? `已解压 ${res.extractedCount} 个项目`
              : `Extracted ${res.extractedCount} item(s)`
          );
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      }
    },
    [
      activeTab.location,
      prefs.language,
      loadActiveView,
      navigateTo,
      selectOnlyVisible,
      showToast,
    ]
  );

  const handleConfirmExtractZip = useCallback(
    async (destDir: string, openWhenComplete: boolean) => {
      if (!extractZipTarget) return;
      const targetZip = extractZipTarget;
      setExtractZipTarget(null);
      await executeExtractZip(targetZip.path, destDir, openWhenComplete, 'ask');
    },
    [extractZipTarget, executeExtractZip]
  );

  const handleTogglePin = useCallback(
    (entry: FileEntry) => {
      const exists = pinnedFolders.some((p) => p.path === entry.path);
      if (exists) {
        savePinned(pinnedFolders.filter((p) => p.path !== entry.path));
      } else {
        savePinned([
          ...pinnedFolders,
          {
            id: `pin_${Date.now()}`,
            name: entry.name,
            kind: 'folder',
            path: entry.path,
            pinnedByDefault: false,
          },
        ]);
      }
    },
    [pinnedFolders]
  );

  const handleSelectSkin = useCallback(
    (skinId: SkinId) => {
      const def = SKIN_CATALOG.find((s) => s.id === skinId);
      if (def && def.id === 'win10-light') {
        updatePrefs({ skin: skinId, toolbarStyle: 'win10-ribbon', ribbonPinned: true });
      } else {
        updatePrefs({ skin: skinId });
      }
    },
    [updatePrefs]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isAnyModalOpen || renamingPath !== null) {
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;

      if (e.key === 'F2') {
        e.preventDefault();
        if (visibleSelectedPaths.length === 1 && !activeTab.location.startsWith('explorer://')) {
          setRenamingPath(visibleSelectedPaths[0]);
        }
        return;
      }
      if (
        e.key === 'F4' ||
        (e.altKey && e.key.toLowerCase() === 'd') ||
        (mod && e.key.toLowerCase() === 'l')
      ) {
        e.preventDefault();
        setAddressEditTrigger((n) => n + 1);
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        void loadActiveView();
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'e') {
        if (
          selectedEntries.length === 1 &&
          activeTab.location !== 'explorer://trash' &&
          isEditablePlainTextCandidate(selectedEntries[0])
        ) {
          e.preventDefault();
          setEditingEntry(selectedEntries[0]);
        }
        return;
      }
      if (mod && !e.shiftKey && (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'e')) {
        e.preventDefault();
        setSearchFocusTrigger((n) => n + 1);
        return;
      }
      if (mod && e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleNewTab();
        return;
      }
      if (mod && e.key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
        return;
      }
      if (mod && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        handleCloseTab(activeTab.id);
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        void handleNewFolder();
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopyPath();
        return;
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedPaths(new Set(visibleEntries.map((item) => item.path)));
        return;
      }
      if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopy();
        return;
      }
      if (mod && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        handleCut();
        return;
      }
      if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        handlePaste();
        return;
      }
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (
        (mod && e.key.toLowerCase() === 'y') ||
        (mod && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.altKey && e.key === 'Enter') {
        e.preventDefault();
        const target =
          visibleSelectedPaths.length === 1
            ? visibleSelectedPaths[0]
            : !activeTab.location.startsWith('explorer://')
            ? activeTab.location
            : null;
        if (target) setPropertiesPath(target);
        return;
      }
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        updatePrefs({ rightPane: prefs.rightPane === 'details' ? 'none' : 'details' });
        return;
      }
      if (e.altKey && !e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        updatePrefs({ rightPane: prefs.rightPane === 'preview' ? 'none' : 'preview' });
        return;
      }
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        handleBack();
        return;
      }
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        handleForward();
        return;
      }
      if ((e.altKey && e.key === 'ArrowUp') || (!mod && e.key === 'Backspace')) {
        e.preventDefault();
        handleUp();
        return;
      }
      if (e.key === 'Delete' || (e.metaKey && e.key === 'Backspace')) {
        e.preventDefault();
        void handleDelete(e.shiftKey || activeTab.location === 'explorer://trash');
        return;
      }
      if ((e.key === ' ' || e.code === 'Space') && !mod && !e.altKey) {
        if (visibleSelectedPaths.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          void handleQuickLook();
        }
        return;
      }
      if (e.key === 'Enter' && selectedEntries.length === 1) {
        e.preventDefault();
        if (prefs.enterKeyOpens) {
          void handleActivateItem(selectedEntries[0]);
        } else {
          setRenamingPath(selectedEntries[0].path);
        }
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (visibleEntries.length === 0) return;
        e.preventDefault();
        stepSelectionByDelta(e.key === 'ArrowDown' ? 1 : -1, true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isAnyModalOpen,
    renamingPath,
    visibleSelectedPaths,
    selectedEntries,
    visibleEntries,
    activeTab,
    tabs.length,
    prefs.enterKeyOpens,
    prefs.rightPane,
    loadActiveView,
    handleNewTab,
    handleCloseTab,
    handleNewFolder,
    handleCopyPath,
    handleCopy,
    handleCut,
    handlePaste,
    handleUndo,
    handleRedo,
    handleBack,
    handleForward,
    handleUp,
    handleDelete,
    handleActivateItem,
    handleQuickLook,
    stepSelectionByDelta,
    updatePrefs,
  ]);

  const startNavResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = navWidth;
    const onMove = (ev: MouseEvent) => {
      setNavWidth(Math.max(170, Math.min(420, startW + (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startRightResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightWidth;
    const onMove = (ev: MouseEvent) => {
      setRightWidth(Math.max(220, Math.min(520, startW - (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const selectedSingleZip =
    selectedEntries.length === 1 && selectedEntries[0].extension.toLowerCase() === 'zip'
      ? selectedEntries[0]
      : null;

  const selectedTotalBytes = useMemo(
    () => selectedEntries.reduce((acc, i) => acc + (i.isDir ? 0 : i.size), 0),
    [selectedEntries]
  );

  const totalCountInCurrentView =
    activeTab.location === 'explorer://this-pc' && !activeTab.searchQuery
      ? (overview?.knownFolders.length || 0) + drives.length
      : visibleEntries.length;

  return (
    <div className="explorer-stage">
      {!isTauriRuntime() && browserWindowHidden && (
        <div
          id="browser-dock-reopen-bar"
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
            background: 'var(--bg-app, #1e2430)',
            color: 'var(--text-primary)',
            zIndex: 40,
          }}
        >
          <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            {isChineseLanguage(prefs.language)
              ? '窗口已关闭，MacExplorer 仍在后台运行（原生桌面版点击 macOS 程序坞 Dock 图标即可瞬间展开）'
              : 'Window closed while MacExplorer keeps running in the background (click Dock icon on macOS to reopen)'}
          </div>
          <button
            id="btn-dock-reopen-window"
            type="button"
            className="btn-primary"
            style={{ padding: '8px 18px', fontSize: 13 }}
            onClick={() => {
              setBrowserWindowHidden(false);
              void loadActiveView({ silent: true, silentFallback: true });
            }}
          >
            {isChineseLanguage(prefs.language)
              ? '点击 Dock 图标重新展开界面'
              : 'Click Dock Icon to Reopen Window'}
          </button>
        </div>
      )}

      <div
        className="explorer-window"
        style={!isTauriRuntime() && browserWindowHidden ? { display: 'none' } : undefined}
      >
        <TopChrome
          tabs={tabs}
          activeTab={activeTab}
          breadcrumbs={breadcrumbs}
          parentPath={parentPath}
          selectedCount={visibleSelectedPaths.length}
          selectedSingleIsZip={Boolean(selectedSingleZip)}
          clipboard={clipboard}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          viewMode={viewMode}
          sortField={sortField}
          sortDir={sortDir}
          groupBy={groupBy}
          prefs={prefs}
          currentSkin={currentSkin}
          addressEditTrigger={addressEditTrigger}
          searchFocusTrigger={searchFocusTrigger}
          onSelectTab={(id) => {
            setActiveTabId(id);
            setSelectedPaths(new Set());
            setRenamingPath(null);
          }}
          onCloseTab={handleCloseTab}
          onNewTab={handleNewTab}
          onDuplicateTab={handleDuplicateTab}
          onNavigate={navigateTo}
          onBack={handleBack}
          onForward={handleForward}
          onUp={handleUp}
          onRefresh={() => {
            void loadActiveView();
          }}
          onSearchChange={(q, recursive) => {
            setTabs((prev) =>
              prev.map((tabItem) =>
                tabItem.id === activeTab.id
                  ? {
                      ...tabItem,
                      searchQuery: q,
                      searchRecursive: recursive ?? tabItem.searchRecursive,
                    }
                  : tabItem
              )
            );
          }}
          onNewFolder={handleNewFolder}
          onNewFile={handleNewFile}
          onCut={handleCut}
          onCopy={handleCopy}
          onPaste={handlePaste}
          onRename={() => {
            if (visibleSelectedPaths.length === 1) {
              setRenamingPath(visibleSelectedPaths[0]);
            }
          }}
          onCopyPath={handleCopyPath}
          onDelete={handleDelete}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onSelectAll={() => setSelectedPaths(new Set(visibleEntries.map((e) => e.path)))}
          onSelectNone={() => setSelectedPaths(new Set())}
          onInvertSelection={() => {
            const next = new Set<string>();
            visibleEntries.forEach((e) => {
              if (!visibleSelectedSet.has(e.path)) next.add(e.path);
            });
            setSelectedPaths(next);
          }}
          onCompressZip={handleCompressZip}
          onOpenExtractModal={() => {
            if (selectedSingleZip) setExtractZipTarget(selectedSingleZip);
          }}
          onOpenTerminal={async () => {
            const target =
              selectedEntries.length === 1 ? selectedEntries[0].path : activeTab.location;
            const termArg =
              prefs.terminalApp === 'custom' && prefs.customTerminalPath?.trim()
                ? `custom:${prefs.customTerminalPath.trim()}`
                : prefs.terminalApp || 'default';
            try {
              const res = await explorerApi.openInTerminal(target, termArg);
              showToast(res.message);
            } catch (err) {
              showToast(String(err));
            }
          }}
          onRevealFinder={async () => {
            const target =
              selectedEntries.length === 1 ? selectedEntries[0].path : activeTab.location;
            try {
              const res = await explorerApi.revealInFinder(target);
              showToast(res.message);
            } catch (err) {
              showToast(String(err));
            }
          }}
          onOpenProperties={() => {
            const target =
              visibleSelectedPaths.length === 1
                ? visibleSelectedPaths[0]
                : !activeTab.location.startsWith('explorer://')
                ? activeTab.location
                : null;
            if (target) setPropertiesPath(target);
          }}
          onSetViewMode={handleSetViewMode}
          onSetSort={handleSetSort}
          onSetGroupBy={handleSetGroupBy}
          onUpdatePrefs={updatePrefs}
          onOpenSettingsModal={() => setSettingsOpen(true)}
          onOpenCheckUpdatesModal={() => setUpdateModalOpen(true)}
          onRequestCloseWindow={requestCloseWindow}
          onMinimizeWindow={() => {
            if (isTauriRuntime()) {
              void explorerApi.minimizeMainWindow();
            }
          }}
          onToggleMaximizeWindow={() => {
            if (isTauriRuntime()) {
              void explorerApi.toggleMaximizeMainWindow();
            }
          }}
        />

        {/* 4. Main Three-Pane Body */}
        <div className="explorer-body">
          {prefs.showNavPane && (
            <>
              <NavigationPane
                width={navWidth}
                language={prefs.language}
                currentLocation={activeTab.location}
                pinnedFolders={pinnedFolders}
                drives={drives}
                showHiddenFiles={prefs.showHiddenFiles}
                trashHasItems={trashCount > 0}
                refreshVersion={viewRefreshVersion}
                externalDropHoverPath={externalDropHoverPath}
                onNavigate={navigateTo}
                onOpenInNewTab={(loc) => handleNewTab(loc)}
                onUnpinFolder={(path) => {
                  savePinned(pinnedFolders.filter((p) => p.path !== path));
                }}
                onReorderPinnedFolders={savePinned}
                onDropPathsToFolder={(paths, targetDir) =>
                  void executeTransfer(paths, targetDir, true, 'ask')
                }
              />
              <div className="pane-splitter" onMouseDown={startNavResize} />
            </>
          )}

          <WorkspaceViews
            currentLocation={activeTab.location}
            entries={sortedEntries}
            recentFiles={recentFiles}
            galleryImages={galleryImages}
            pinnedFolders={pinnedFolders}
            allKnownFolders={overview?.knownFolders || []}
            drives={drives}
            selectedPaths={visibleSelectedSet}
            renamingPath={renamingPath}
            clipboard={clipboard}
            viewMode={viewMode}
            sortField={sortField}
            sortDir={sortDir}
            groupBy={groupBy}
            prefs={prefs}
            refreshVersion={viewRefreshVersion}
            revealedFocus={revealedFocus}
            isSearchActive={Boolean(activeTab.searchQuery.trim())}
            searchQuery={activeTab.searchQuery}
            useNativeDragOut={isTauriRuntime() && isMacPlatform}
            externalDropHoverPath={externalDropHoverPath}
            onStartNativeDrag={(paths) => {
              if (!paths || paths.length === 0) return;
              activeNativeDragRef.current = { paths, endedAt: null };
              void explorerApi.startNativeFileDrag(paths).catch(() => {
                activeNativeDragRef.current = null;
              });
            }}
            onSelectItem={handleSelectItem}
            onSetSelectedPaths={setSelectedPaths}
            onActivateItem={handleActivateItem}
            onNavigate={navigateTo}
            onOpenInNewTab={(loc) => handleNewTab(loc)}
            onContextMenuItem={(e, entry) => {
              e.preventDefault();
              e.stopPropagation();
              if (!visibleSelectedSet.has(entry.path)) {
                setSelectedPaths(new Set([entry.path]));
                setLastAnchorPath(entry.path);
              }
              setCtxMenu({ x: e.clientX, y: e.clientY, targetEntry: entry });
            }}
            onContextMenuBackground={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setCtxMenu({ x: e.clientX, y: e.clientY, targetEntry: null });
            }}
            onCommitRename={handleCommitRename}
            onCancelRename={() => setRenamingPath(null)}
            onSetSort={(f) => handleSetSort(f)}
            onDropPathsToFolder={(paths, destDir) =>
              void executeTransfer(paths, destDir, true, 'ask')
            }
            onRestoreTrash={handleRestoreTrash}
            onEmptyTrash={handleEmptyTrash}
            onUpdatePrefs={updatePrefs}
          />

          {prefs.rightPane !== 'none' && (
            <>
              <div className="pane-splitter" onMouseDown={startRightResize} />
              <RightInspectorPane
                width={rightWidth}
                language={prefs.language}
                mode={prefs.rightPane}
                selectedEntries={selectedEntries}
                currentFolderTitle={activeTab.title}
                currentLocation={activeTab.location}
                totalItemsInView={totalCountInCurrentView}
                refreshVersion={viewRefreshVersion}
                onOpenProperties={() => {
                  if (selectedEntries.length === 1) {
                    setPropertiesPath(selectedEntries[0].path);
                  }
                }}
                onCopyPath={handleCopyPath}
                onActivateItem={handleActivateItem}
                onEditTextFile={
                  activeTab.location !== 'explorer://trash'
                    ? (entry) => setEditingEntry(entry)
                    : undefined
                }
              />
            </>
          )}
        </div>

        {/* 5. Authentic Windows Bottom Status Bar */}
        <footer className="status-bar">
          <div className="status-left">
            <span>{t.statusItems(totalCountInCurrentView)}</span>
            {visibleSelectedPaths.length > 0 && (
              <>
                <span className="status-sep">|</span>
                <span>
                  {t.statusSelected(visibleSelectedPaths.length)}
                  {selectedTotalBytes > 0 ? `  ${formatBytes(selectedTotalBytes)}` : ''}
                </span>
              </>
            )}
            {clipboard && (
              <>
                <span className="status-sep">|</span>
                <span>{t.statusClipboard(clipboard.paths.length, clipboard.isCut)}</span>
              </>
            )}
          </div>

          <div className="status-right">
            <span style={{ opacity: 0.78 }}>
              {t.statusSkinPrefix}: {currentSkin.name.split(' (')[0]} • Rust
            </span>
            <span className="status-sep">|</span>
            <button
              type="button"
              className={`status-view-btn ${viewMode === 'details' ? 'active' : ''}`}
              title={t.viewLabels.details}
              onClick={() => handleSetViewMode('details')}
            >
              ☰
            </button>
            <button
              type="button"
              className={`status-view-btn ${viewMode === 'large-icons' ? 'active' : ''}`}
              title={t.viewLabels['large-icons']}
              onClick={() => handleSetViewMode('large-icons')}
            >
              <CmdIcon name="view" size={13} />
            </button>
          </div>
        </footer>
      </div>

      {settingsOpen && (
        <UnifiedSettingsModal
          prefs={prefs}
          onSelectSkin={handleSelectSkin}
          onUpdatePrefs={updatePrefs}
          onNotify={showToast}
          onOpenCheckUpdates={() => {
            setSettingsOpen(false);
            setUpdateModalOpen(true);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {updateModalOpen && (
        <UpdateCenterModal
          language={prefs.language}
          onNotify={showToast}
          onClose={() => setUpdateModalOpen(false)}
        />
      )}

      {closePromptTrigger && (
        <CloseLastTabConfirmModal
          trigger={closePromptTrigger}
          prefs={prefs}
          onConfirmHideWindow={(rememberChoice) => {
            const src = closePromptTrigger;
            if (rememberChoice) {
              updatePrefs({
                closeWindowAction: 'hide',
                confirmBeforeCloseLastTab: false,
              });
            }
            hideWindowNow(src);
          }}
          onConfirmQuit={(rememberChoice) => {
            if (rememberChoice) {
              updatePrefs({
                closeWindowAction: 'quit',
                confirmBeforeCloseLastTab: false,
              });
            }
            quitApplicationNow();
          }}
          onCancel={() => setClosePromptTrigger(null)}
        />
      )}

      {quickLookModalOpen && selectedEntries.length > 0 && (
        <QuickLookModal
          language={prefs.language}
          entry={selectedEntries[0]}
          refreshVersion={viewRefreshVersion}
          onStepSelection={(d) => stepSelectionByDelta(d, true)}
          onOpenItem={handleActivateItem}
          onClose={() => setQuickLookModalOpen(false)}
        />
      )}

      {editingEntry && (
        <TextEditorModal
          entry={editingEntry}
          skin={prefs.skin}
          language={prefs.language}
          onSaved={(updated) => {
            setEditingEntry(updated);
            void loadActiveView();
          }}
          onNotify={showToast}
          onClose={() => setEditingEntry(null)}
        />
      )}

      {ctxMenu && (
        <ExplorerContextMenu
          language={prefs.language}
          menu={ctxMenu}
          classicByDefault={prefs.classicContextMenuDefault}
          isPinned={
            ctxMenu.targetEntry
              ? pinnedFolders.some((p) => p.path === ctxMenu.targetEntry!.path)
              : false
          }
          clipboard={clipboard}
          canUndo={undoStack.length > 0}
          isTrashView={activeTab.location === 'explorer://trash'}
          isSpecialRoute={activeTab.location.startsWith('explorer://')}
          onClose={() => setCtxMenu(null)}
          onOpenItem={handleActivateItem}
          onQuickLook={handleQuickLook}
          onEditTextFile={(entry) => setEditingEntry(entry)}
          onOpenInNewTab={(p) => handleNewTab(p)}
          onShowPackageContents={(p) => navigateTo(p)}
          onTogglePin={handleTogglePin}
          onCut={handleCut}
          onCopy={handleCopy}
          onPaste={handlePaste}
          onRename={() => {
            if (ctxMenu.targetEntry) setRenamingPath(ctxMenu.targetEntry.path);
          }}
          onCopyPath={handleCopyPath}
          onDelete={handleDelete}
          onRestoreTrashItem={(tid) => handleRestoreTrash([tid])}
          onCompressZip={handleCompressZip}
          onExtractZip={() => {
            if (ctxMenu.targetEntry) setExtractZipTarget(ctxMenu.targetEntry);
          }}
          onOpenTerminal={async () => {
            const target = ctxMenu.targetEntry?.path || activeTab.location;
            const termArg =
              prefs.terminalApp === 'custom' && prefs.customTerminalPath?.trim()
                ? `custom:${prefs.customTerminalPath.trim()}`
                : prefs.terminalApp || 'default';
            try {
              const res = await explorerApi.openInTerminal(target, termArg);
              showToast(res.message);
            } catch (err) {
              showToast(String(err));
            }
          }}
          onRevealFinder={async () => {
            const target = ctxMenu.targetEntry?.path || activeTab.location;
            const res = await explorerApi.revealInFinder(target);
            showToast(res.message);
          }}
          onOpenProperties={() => {
            const target = ctxMenu.targetEntry?.path || activeTab.location;
            if (!target.startsWith('explorer://')) setPropertiesPath(target);
          }}
          onNewFolder={handleNewFolder}
          onNewTextFile={() => handleNewFile('New Text Document.txt', '')}
          onRefresh={() => {
            void loadActiveView();
          }}
          onUndo={handleUndo}
          viewMode={viewMode}
          sortField={sortField}
          sortDir={sortDir}
          onSetViewMode={handleSetViewMode}
          onSetSort={handleSetSort}
        />
      )}

      {propertiesPath && (
        <PropertiesModal
          language={prefs.language}
          targetPath={propertiesPath}
          onClose={() => setPropertiesPath(null)}
          onRenamedOrUpdated={() => {
            void loadActiveView();
          }}
        />
      )}

      {pendingConflict && (
        <ConflictModal
          language={prefs.language}
          conflicts={pendingConflict.conflicts}
          contextMode={pendingConflict.mode}
          onResolve={(strategy) => {
            if (pendingConflict.mode === 'transfer') {
              void executeTransfer(
                pendingConflict.sources,
                pendingConflict.destDir,
                pendingConflict.isMove,
                strategy
              );
            } else if (pendingConflict.mode === 'extract-zip') {
              void executeExtractZip(
                pendingConflict.zipPath,
                pendingConflict.destDir,
                pendingConflict.openWhenComplete,
                strategy
              );
            } else if (pendingConflict.mode === 'undo-move') {
              const confirmed = Boolean(pendingConflict.forceConfirmed);
              setPendingConflict(null);
              void performUndo(strategy, confirmed);
            } else {
              const confirmed = Boolean(pendingConflict.forceConfirmed);
              setPendingConflict(null);
              void performRedo(strategy, confirmed);
            }
          }}
          onCancel={() => setPendingConflict(null)}
        />
      )}

      {confirmDialog && (
        <ConfirmActionModal
          title={confirmDialog.title}
          message={confirmDialog.message}
          confirmLabel={confirmDialog.confirmLabel}
          cancelLabel={t.cancelBtn}
          onConfirm={confirmDialog.onConfirm}
          onCancel={() => setConfirmDialog(null)}
        />
      )}

      {extractZipTarget && (
        <ExtractZipModal
          language={prefs.language}
          zipEntry={extractZipTarget}
          onConfirm={handleConfirmExtractZip}
          onClose={() => setExtractZipTarget(null)}
        />
      )}

      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
};
