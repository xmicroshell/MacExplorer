import React, { useEffect, useRef, useState } from 'react';
import { explorerApi, isTauriRuntime } from '../api/bridge';
import type {
  BreadcrumbSegment,
  ClipboardState,
  ExplorerPreferences,
  ExplorerTab,
  GroupByField,
  SkinDefinition,
  SortDirection,
  SortField,
  SubfolderItem,
  ViewMode,
} from '../api/types';
import {
  CmdIcon,
  FolderIcon,
  GalleryFluentIcon,
  HomeFluentIcon,
  ThisPCFluentIcon,
  TrashFluentIcon,
} from '../icons/FluentIcons';
import { getStrings, translateFolderName } from '../utils/i18n';

interface TopChromeProps {
  tabs: ExplorerTab[];
  activeTab: ExplorerTab;
  breadcrumbs: BreadcrumbSegment[];
  parentPath: string | null;
  selectedCount: number;
  selectedSingleIsZip: boolean;
  clipboard: ClipboardState | null;
  canUndo: boolean;
  canRedo: boolean;
  viewMode: ViewMode;
  sortField: SortField;
  sortDir: SortDirection;
  groupBy: GroupByField;
  prefs: ExplorerPreferences;
  currentSkin: SkinDefinition;
  addressEditTrigger: number;
  searchFocusTrigger: number;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewTab: (location?: string) => void;
  onDuplicateTab: (id: string) => void;
  onNavigate: (location: string) => void;
  onBack: () => void;
  onForward: () => void;
  onUp: () => void;
  onRefresh: () => void;
  onSearchChange: (q: string, recursive?: boolean, category?: string) => void;
  onNewFolder: () => void;
  onNewFile: (name: string, content?: string) => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onRename: () => void;
  onCopyPath: () => void;
  onDelete: (permanent?: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
  onInvertSelection: () => void;
  onCompressZip: () => void;
  onOpenExtractModal: () => void;
  onOpenTerminal: () => void;
  onRevealFinder: () => void;
  onOpenProperties: () => void;
  onSetViewMode: (m: ViewMode) => void;
  onSetSort: (f: SortField, d?: SortDirection) => void;
  onSetGroupBy: (g: GroupByField) => void;
  onUpdatePrefs: (patch: Partial<ExplorerPreferences>) => void;
  onOpenSettingsModal: () => void;
  onOpenCheckUpdatesModal: () => void;
  onRequestCloseWindow?: () => void;
  onMinimizeWindow?: () => void;
  onToggleMaximizeWindow?: () => void;
}

const VIEW_IDS: ViewMode[] = [
  'extra-large-icons',
  'large-icons',
  'medium-icons',
  'small-icons',
  'list',
  'details',
  'tiles',
  'content',
];

export const TopChrome: React.FC<TopChromeProps> = (props) => {
  const {
    tabs,
    activeTab,
    breadcrumbs,
    parentPath,
    selectedCount,
    selectedSingleIsZip,
    clipboard,
    canUndo,
    canRedo,
    viewMode,
    sortField,
    sortDir,
    groupBy,
    prefs,
    currentSkin,
    addressEditTrigger,
    searchFocusTrigger,
  } = props;

  const t = getStrings(prefs.language);

  const [editingAddress, setEditingAddress] = useState(false);
  const [addressText, setAddressText] = useState('');
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [dropdownAnchor, setDropdownAnchor] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [flyoutCrumbPath, setFlyoutCrumbPath] = useState<string | null>(null);
  const [flyoutSubfolders, setFlyoutSubfolders] = useState<SubfolderItem[]>([]);
  const [ribbonTab, setRibbonTab] = useState<'home' | 'share' | 'view'>('home');
  const [ribbonTempOpen, setRibbonTempOpen] = useState(false);

  const addressInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const localizeTabTitle = (tab: ExplorerTab) => {
    if (tab.location === 'explorer://home') return t.home;
    if (tab.location === 'explorer://this-pc') return t.thisPc;
    if (tab.location === 'explorer://gallery') return t.gallery;
    if (tab.location === 'explorer://trash') return t.recycleBin;
    return translateFolderName(tab.title, prefs.language);
  };

  const displayAddressString = (loc: string) => {
    if (loc === 'explorer://home') return t.home;
    if (loc === 'explorer://this-pc') return t.thisPc;
    if (loc === 'explorer://gallery') return t.gallery;
    if (loc === 'explorer://trash') return t.recycleBin;
    return loc;
  };

  useEffect(() => {
    if (addressEditTrigger > 0) {
      setAddressText(displayAddressString(activeTab.location));
      setEditingAddress(true);
      setTimeout(() => {
        addressInputRef.current?.focus();
        addressInputRef.current?.select();
      }, 10);
    }
  }, [addressEditTrigger]);

  useEffect(() => {
    if (searchFocusTrigger > 0) {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }
  }, [searchFocusTrigger]);

  // Capture-phase dismissal so any click/drag/Esc/scroll outside floating menus closes immediately
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('.floating-menu') ||
        target?.closest('[data-dropdown-trigger]')
      ) {
        return;
      }
      setOpenDropdown(null);
      setFlyoutCrumbPath(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        setFlyoutCrumbPath(null);
      }
    };
    const onBlur = () => {
      setOpenDropdown(null);
      setFlyoutCrumbPath(null);
    };
    const onScroll = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('.floating-menu')) return;
      setOpenDropdown(null);
      setFlyoutCrumbPath(null);
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, []);

  const toggleMenu = (e: React.MouseEvent, name: string) => {
    e.stopPropagation();
    if (openDropdown === name) {
      setOpenDropdown(null);
      return;
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setDropdownAnchor({
      x: Math.min(rect.left, window.innerWidth - 255),
      y: rect.bottom + 4,
    });
    setOpenDropdown(name);
    setFlyoutCrumbPath(null);
  };

  const openCrumbFlyout = async (e: React.MouseEvent, segPath: string) => {
    e.stopPropagation();
    if (flyoutCrumbPath === segPath) {
      setFlyoutCrumbPath(null);
      return;
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setDropdownAnchor({
      x: Math.min(rect.left, window.innerWidth - 240),
      y: rect.bottom + 5,
    });
    setOpenDropdown(null);
    setFlyoutCrumbPath(segPath);
    try {
      const subs = await explorerApi.listSubfolders(segPath, prefs.showHiddenFiles);
      setFlyoutSubfolders(subs);
    } catch {
      setFlyoutSubfolders([]);
    }
  };

  const submitAddress = (e: React.FormEvent) => {
    e.preventDefault();
    const val = addressText.trim();
    setEditingAddress(false);
    if (!val) return;
    const low = val.toLowerCase();
    if (low === 'home' || low === '主页') {
      props.onNavigate('explorer://home');
    } else if (low === 'this pc' || low === 'computer' || low === '此电脑') {
      props.onNavigate('explorer://this-pc');
    } else if (low === 'gallery' || low === '图库') {
      props.onNavigate('explorer://gallery');
    } else if (low === 'trash' || low === 'recycle bin' || low === '回收站') {
      props.onNavigate('explorer://trash');
    } else {
      props.onNavigate(val);
    }
  };

  const renderTabIcon = (kind: string) => {
    switch (kind) {
      case 'home':
        return <HomeFluentIcon size={15} />;
      case 'this-pc':
        return <ThisPCFluentIcon size={15} />;
      case 'gallery':
        return <GalleryFluentIcon size={15} />;
      case 'trash':
        return <TrashFluentIcon size={15} />;
      default:
        return <FolderIcon size={16} badge={kind !== 'folder' ? kind : undefined} />;
    }
  };

  const isSpecialRoute = activeTab.location.startsWith('explorer://');
  const canBack = activeTab.historyIndex > 0;
  const canForward = activeTab.historyIndex < activeTab.history.length - 1;
  const canUp = !isSpecialRoute && (parentPath !== null || activeTab.location !== 'explorer://this-pc');
  const activeLocalizedTitle = localizeTabTitle(activeTab);

  return (
    <>
      {/* 1. Titlebar & Multi-Tab Strip */}
      <header className="titlebar-tabs" data-tauri-drag-region>
        {prefs.windowControlsStyle === 'macos' &&
          (isTauriRuntime() ? (
            <div style={{ width: 68, height: 34, flexShrink: 0 }} data-tauri-drag-region />
          ) : (
            <div className="macos-traffic-lights" title="macOS Window Controls">
              <span
                id="btn-window-close-macos"
                role="button"
                tabIndex={0}
                aria-label={t.closeWindowTitle}
                title={t.closeWindowTitle}
                className="traffic-dot close"
                onClick={(e) => {
                  e.stopPropagation();
                  props.onRequestCloseWindow?.();
                }}
              />
              <span
                role="button"
                tabIndex={0}
                className="traffic-dot min"
                onClick={(e) => {
                  e.stopPropagation();
                  props.onMinimizeWindow?.();
                }}
              />
              <span
                role="button"
                tabIndex={0}
                className="traffic-dot max"
                onClick={(e) => {
                  e.stopPropagation();
                  props.onToggleMaximizeWindow?.();
                }}
              />
            </div>
          ))}

        <div className="tab-strip" role="tablist" data-tauri-drag-region>
          {tabs.map((tab) => {
            const active = tab.id === activeTab.id;
            const tabTitle = localizeTabTitle(tab);
            return (
              <div
                key={tab.id}
                id={`tab-${tab.id}`}
                role="tab"
                aria-selected={active}
                className={`explorer-tab ${active ? 'active' : ''}`}
                onClick={() => props.onSelectTab(tab.id)}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    props.onCloseTab(tab.id);
                  }
                }}
                onDoubleClick={() => props.onDuplicateTab(tab.id)}
                title={`${tabTitle} (${displayAddressString(tab.location)})`}
              >
                {renderTabIcon(tab.iconKind)}
                <span className="explorer-tab-title">{tabTitle}</span>
                <button
                  type="button"
                  className="explorer-tab-close"
                  aria-label={`Close ${tabTitle}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onCloseTab(tab.id);
                  }}
                >
                  ×
                </button>
              </div>
            );
          })}
          <button
            id="btn-new-tab"
            type="button"
            className="tab-new-btn"
            title="Ctrl+T / ⌘T"
            onClick={() => props.onNewTab()}
          >
            +
          </button>
        </div>

        <div className="titlebar-actions">
          {!isTauriRuntime() && (
            <a
              id="btn-download-macos-zip"
              href="/api/download-macos-bundle"
              download="MacExplorer-macos-tauri-rust.zip"
              className="skin-trigger-pill"
              style={{
                textDecoration: 'none',
                background: 'var(--accent)',
                color: 'var(--accent-fg)',
                borderColor: 'var(--accent)',
              }}
            >
              <span>{t.downloadToMac}</span>
            </a>
          )}

          <button
            id="btn-unified-settings"
            type="button"
            className="icon-btn"
            title={t.settingsTitle}
            onClick={props.onOpenSettingsModal}
          >
            <CmdIcon name="settings" size={16} />
          </button>

          {prefs.windowControlsStyle === 'windows' && (
            <div className="win-caption-controls">
              <button
                type="button"
                className="win-cap-btn"
                onClick={() => props.onMinimizeWindow?.()}
              >
                ─
              </button>
              <button
                type="button"
                className="win-cap-btn"
                onClick={() => props.onToggleMaximizeWindow?.()}
              >
                □
              </button>
              <button
                id="btn-window-close-win"
                type="button"
                className="win-cap-btn close"
                title={t.closeWindowTitle}
                onClick={() => props.onRequestCloseWindow?.()}
              >
                ✕
              </button>
            </div>
          )}
        </div>
      </header>

      {/* 2. Navigation & Breadcrumb/Path Address Bar Row */}
      <div className="nav-address-row">
        <div className="nav-history-btns">
          <button
            id="btn-nav-back"
            type="button"
            className="icon-btn"
            disabled={!canBack}
            title={t.back}
            onClick={props.onBack}
          >
            <CmdIcon name="back" />
          </button>
          <button
            id="btn-nav-forward"
            type="button"
            className="icon-btn"
            disabled={!canForward}
            title={t.forward}
            onClick={props.onForward}
          >
            <CmdIcon name="forward" />
          </button>
          <button
            id="btn-nav-history"
            type="button"
            data-dropdown-trigger="true"
            className="icon-btn"
            title={t.recentLocations}
            onClick={(e) => toggleMenu(e, 'history')}
            style={{ width: 20 }}
          >
            <span className="cmd-caret">▾</span>
          </button>
          <button
            id="btn-nav-up"
            type="button"
            className="icon-btn"
            disabled={!canUp}
            title={t.upOneLevel}
            onClick={props.onUp}
          >
            <CmdIcon name="up" />
          </button>
          <button
            id="btn-nav-refresh"
            type="button"
            className="icon-btn"
            title={t.refresh}
            onClick={props.onRefresh}
          >
            <CmdIcon name="refresh" />
          </button>
        </div>

        {/* Dual-Mode Breadcrumb + Raw Path Input Address Bar */}
        <div
          id="address-bar-container"
          className="address-bar-box"
          onClick={(e) => {
            if (
              e.target === e.currentTarget ||
              (e.target as HTMLElement).classList.contains('breadcrumbs-track')
            ) {
              setAddressText(displayAddressString(activeTab.location));
              setEditingAddress(true);
              setTimeout(() => {
                addressInputRef.current?.focus();
                addressInputRef.current?.select();
              }, 10);
            }
          }}
        >
          {editingAddress ? (
            <form onSubmit={submitAddress} style={{ width: '100%', height: '100%' }}>
              <input
                id="input-address-path"
                ref={addressInputRef}
                className="address-input"
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                onBlur={() => setEditingAddress(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setEditingAddress(false);
                  }
                }}
                placeholder="/Users/... | ~ | C:\..."
              />
            </form>
          ) : (
            <>
              <div className="breadcrumbs-track">
                <div className="crumb-group">
                  <button
                    type="button"
                    className="crumb-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      props.onNavigate(isSpecialRoute ? activeTab.location : 'explorer://this-pc');
                    }}
                  >
                    {renderTabIcon(activeTab.iconKind)}
                    {isSpecialRoute && <span>{activeLocalizedTitle}</span>}
                  </button>
                  {!isSpecialRoute && <span style={{ opacity: 0.45, fontSize: 11 }}>›</span>}
                </div>

                {!isSpecialRoute &&
                  breadcrumbs.map((seg) => (
                    <div key={seg.path} className="crumb-group">
                      <button
                        type="button"
                        className="crumb-btn"
                        data-drop-folder-path={
                          !seg.path.startsWith('explorer://') ? seg.path : undefined
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          props.onNavigate(seg.path);
                        }}
                      >
                        {seg.label}
                      </button>
                      <button
                        type="button"
                        data-dropdown-trigger="true"
                        className="crumb-chevron-btn"
                        onClick={(e) => openCrumbFlyout(e, seg.path)}
                      >
                        ›
                      </button>
                    </div>
                  ))}
              </div>
              {!isSpecialRoute && (
                <button
                  type="button"
                  className="address-copy-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigator.clipboard?.writeText(activeTab.location);
                    props.onCopyPath();
                  }}
                >
                  {t.copyBtn}
                </button>
              )}
            </>
          )}
        </div>

        {/* Search Box */}
        <div className="search-box">
          <CmdIcon name="search" size={14} />
          <input
            id="input-explorer-search"
            ref={searchInputRef}
            className="search-input"
            value={activeTab.searchQuery}
            onChange={(e) => props.onSearchChange(e.target.value)}
            placeholder={t.searchPlaceholder(activeLocalizedTitle)}
          />
          {activeTab.searchQuery && (
            <>
              <button
                type="button"
                className="address-copy-btn"
                style={{
                  color: activeTab.searchRecursive ? 'var(--accent)' : undefined,
                  fontWeight: activeTab.searchRecursive ? 600 : 400,
                }}
                onClick={() =>
                  props.onSearchChange(activeTab.searchQuery, !activeTab.searchRecursive)
                }
              >
                {activeTab.searchRecursive ? t.subfoldersChecked : t.thisFolderOnly}
              </button>
              <button
                type="button"
                className="address-copy-btn"
                onClick={() => props.onSearchChange('')}
              >
                ×
              </button>
            </>
          )}
        </div>
      </div>

      {/* 3A. Windows 11 Modern Command Bar */}
      {prefs.toolbarStyle === 'win11-command' ? (
        <div className="win11-command-bar">
          <div className="cmd-group">
            <button
              id="cmd-new"
              type="button"
              data-dropdown-trigger="true"
              className="cmd-btn"
              disabled={isSpecialRoute}
              onClick={(e) => toggleMenu(e, 'new')}
            >
              <CmdIcon name="new" />
              <span>{t.newBtn}</span>
              <span className="cmd-caret">▾</span>
            </button>

            <div className="cmd-divider" />

            <button
              id="cmd-cut"
              type="button"
              className="cmd-btn"
              disabled={selectedCount === 0 || isSpecialRoute}
              onClick={props.onCut}
              title={`${t.cut} (Ctrl+X / ⌘X)`}
            >
              <CmdIcon name="cut" />
            </button>
            <button
              id="cmd-copy"
              type="button"
              className="cmd-btn"
              disabled={selectedCount === 0 || isSpecialRoute}
              onClick={props.onCopy}
              title={`${t.copy} (Ctrl+C / ⌘C)`}
            >
              <CmdIcon name="copy" />
            </button>
            <button
              id="cmd-paste"
              type="button"
              className="cmd-btn"
              disabled={!clipboard || clipboard.paths.length === 0 || isSpecialRoute}
              onClick={props.onPaste}
              title={`${t.paste} (Ctrl+V / ⌘V)`}
            >
              <CmdIcon name="paste" />
            </button>
            <button
              id="cmd-rename"
              type="button"
              className="cmd-btn"
              disabled={selectedCount !== 1 || isSpecialRoute}
              onClick={props.onRename}
              title={`${t.rename} (F2)`}
            >
              <CmdIcon name="rename" />
            </button>
            <button
              id="cmd-share"
              type="button"
              className="cmd-btn"
              disabled={selectedCount === 0 && isSpecialRoute}
              onClick={props.onCopyPath}
              title={`${t.copyPath} (Ctrl+Shift+C)`}
            >
              <CmdIcon name="share" />
            </button>
            <button
              id="cmd-delete"
              type="button"
              className="cmd-btn"
              disabled={
                selectedCount === 0 ||
                (isSpecialRoute && activeTab.location !== 'explorer://trash')
              }
              onClick={() => props.onDelete(activeTab.location === 'explorer://trash')}
              title={`${t.delete} (Delete)`}
            >
              <CmdIcon name="delete" />
            </button>

            <div className="cmd-divider" />

            <button
              id="cmd-sort"
              type="button"
              data-dropdown-trigger="true"
              className="cmd-btn"
              onClick={(e) => toggleMenu(e, 'sort')}
            >
              <CmdIcon name="sort" />
              <span>{t.sort}</span>
              <span className="cmd-caret">▾</span>
            </button>

            <button
              id="cmd-view"
              type="button"
              data-dropdown-trigger="true"
              className="cmd-btn"
              onClick={(e) => toggleMenu(e, 'view')}
            >
              <CmdIcon name="view" />
              <span>{t.view}</span>
              <span className="cmd-caret">▾</span>
            </button>

            {selectedSingleIsZip && (
              <button
                id="cmd-extract-zip"
                type="button"
                className="cmd-btn active"
                onClick={props.onOpenExtractModal}
              >
                <span>{t.extractAll}</span>
              </button>
            )}

            <button
              id="cmd-more"
              type="button"
              data-dropdown-trigger="true"
              className="cmd-btn"
              onClick={(e) => toggleMenu(e, 'more')}
            >
              <CmdIcon name="more" />
            </button>
          </div>

          <div className="cmd-group">
            <button
              id="cmd-details-pane"
              type="button"
              className={`cmd-btn ${prefs.rightPane === 'details' ? 'active' : ''}`}
              onClick={() =>
                props.onUpdatePrefs({
                  rightPane: prefs.rightPane === 'details' ? 'none' : 'details',
                })
              }
            >
              <CmdIcon name="details" />
              <span>{t.details}</span>
            </button>
            <button
              id="cmd-preview-pane"
              type="button"
              className={`cmd-btn ${prefs.rightPane === 'preview' ? 'active' : ''}`}
              onClick={() =>
                props.onUpdatePrefs({
                  rightPane: prefs.rightPane === 'preview' ? 'none' : 'preview',
                })
              }
            >
              <span>{t.preview}</span>
            </button>
          </div>
        </div>
      ) : (
        /* 3B. Windows 10 Classic Ribbon */
        <div className="win10-ribbon-wrap">
          <div className="ribbon-tabs-bar">
            <button
              type="button"
              data-dropdown-trigger="true"
              className="ribbon-tab-btn file-tab"
              onClick={(e) => toggleMenu(e, 'more')}
            >
              {t.ribbonFile}
            </button>
            {(['home', 'share', 'view'] as const).map((rt) => (
              <button
                key={rt}
                type="button"
                className={`ribbon-tab-btn ${ribbonTab === rt ? 'active' : ''}`}
                onClick={() => {
                  setRibbonTab(rt);
                  if (!prefs.ribbonPinned) setRibbonTempOpen(true);
                }}
                onDoubleClick={() => props.onUpdatePrefs({ ribbonPinned: !prefs.ribbonPinned })}
              >
                {rt === 'home' ? t.ribbonHome : rt === 'share' ? t.ribbonShare : t.ribbonView}
              </button>
            ))}
            <div style={{ flex: 1 }} />
            <button
              type="button"
              className="ribbon-small-btn"
              onClick={() => {
                props.onUpdatePrefs({ ribbonPinned: !prefs.ribbonPinned });
                setRibbonTempOpen(false);
              }}
            >
              {prefs.ribbonPinned ? '⌃' : '⌄'}
            </button>
          </div>

          {(prefs.ribbonPinned || ribbonTempOpen) && (
            <div className="ribbon-body">
              {ribbonTab === 'home' && (
                <>
                  <div className="ribbon-section">
                    <div className="ribbon-controls">
                      <button
                        type="button"
                        className="ribbon-big-btn"
                        disabled={!clipboard || isSpecialRoute}
                        onClick={props.onPaste}
                      >
                        <CmdIcon name="paste" size={22} />
                        <span>{t.paste}</span>
                      </button>
                      <div className="ribbon-stack">
                        <button
                          type="button"
                          className="ribbon-small-btn"
                          disabled={selectedCount === 0 || isSpecialRoute}
                          onClick={props.onCut}
                        >
                          <CmdIcon name="cut" size={13} /> {t.cut}
                        </button>
                        <button
                          type="button"
                          className="ribbon-small-btn"
                          disabled={selectedCount === 0 || isSpecialRoute}
                          onClick={props.onCopy}
                        >
                          <CmdIcon name="copy" size={13} /> {t.copy}
                        </button>
                        <button
                          type="button"
                          className="ribbon-small-btn"
                          onClick={props.onCopyPath}
                        >
                          <CmdIcon name="share" size={13} /> {t.copyPath}
                        </button>
                      </div>
                    </div>
                    <div className="ribbon-section-title">{t.grpClipboard}</div>
                  </div>

                  <div className="ribbon-section">
                    <div className="ribbon-controls">
                      <button
                        type="button"
                        className="ribbon-big-btn"
                        disabled={selectedCount === 0}
                        onClick={() => props.onDelete(false)}
                      >
                        <CmdIcon name="delete" size={22} />
                        <span>{t.delete}</span>
                      </button>
                      <button
                        type="button"
                        className="ribbon-big-btn"
                        disabled={selectedCount !== 1 || isSpecialRoute}
                        onClick={props.onRename}
                      >
                        <CmdIcon name="rename" size={22} />
                        <span>{t.rename}</span>
                      </button>
                    </div>
                    <div className="ribbon-section-title">{t.grpOrganize}</div>
                  </div>

                  <div className="ribbon-section">
                    <div className="ribbon-controls">
                      <button
                        type="button"
                        className="ribbon-big-btn"
                        disabled={isSpecialRoute}
                        onClick={props.onNewFolder}
                      >
                        <FolderIcon size={24} />
                        <span>{t.newFolder}</span>
                      </button>
                      <div className="ribbon-stack">
                        <button
                          type="button"
                          className="ribbon-small-btn"
                          disabled={isSpecialRoute}
                          onClick={() => props.onNewFile('New Text Document.txt', '')}
                        >
                          + {t.textDocItem}
                        </button>
                        <button
                          type="button"
                          className="ribbon-small-btn"
                          disabled={isSpecialRoute}
                          onClick={() => props.onNewFile('Notes.md', '# Notes\n')}
                        >
                          + {t.markdownDocItem}
                        </button>
                      </div>
                    </div>
                    <div className="ribbon-section-title">{t.grpNew}</div>
                  </div>

                  <div className="ribbon-section">
                    <div className="ribbon-controls">
                      <button
                        type="button"
                        className="ribbon-big-btn"
                        disabled={isSpecialRoute && selectedCount === 0}
                        onClick={props.onOpenProperties}
                      >
                        <CmdIcon name="properties" size={22} />
                        <span>{t.properties}</span>
                      </button>
                      <div className="ribbon-stack">
                        <button
                          type="button"
                          className="ribbon-small-btn"
                          disabled={isSpecialRoute}
                          onClick={props.onOpenTerminal}
                        >
                          <CmdIcon name="terminal" size={13} /> {t.terminal}
                        </button>
                        <button
                          type="button"
                          className="ribbon-small-btn"
                          disabled={isSpecialRoute}
                          onClick={props.onRevealFinder}
                        >
                          {t.revealInFinder}
                        </button>
                      </div>
                    </div>
                    <div className="ribbon-section-title">{t.grpOpen}</div>
                  </div>

                  <div className="ribbon-section">
                    <div className="ribbon-controls">
                      <div className="ribbon-stack">
                        <button type="button" className="ribbon-small-btn" onClick={props.onSelectAll}>
                          {t.selectAll}
                        </button>
                        <button type="button" className="ribbon-small-btn" onClick={props.onSelectNone}>
                          {t.selectNone}
                        </button>
                        <button type="button" className="ribbon-small-btn" onClick={props.onInvertSelection}>
                          {t.invertSelection}
                        </button>
                      </div>
                    </div>
                    <div className="ribbon-section-title">{t.grpSelect}</div>
                  </div>
                </>
              )}

              {ribbonTab === 'share' && (
                <>
                  <div className="ribbon-section">
                    <div className="ribbon-controls">
                      <button
                        type="button"
                        className="ribbon-big-btn"
                        disabled={selectedCount === 0 || isSpecialRoute}
                        onClick={props.onCompressZip}
                      >
                        <CmdIcon name="new" size={22} />
                        <span>ZIP</span>
                      </button>
                      <button
                        type="button"
                        className="ribbon-big-btn"
                        disabled={!selectedSingleIsZip}
                        onClick={props.onOpenExtractModal}
                      >
                        <CmdIcon name="share" size={22} />
                        <span>{t.extractAll}</span>
                      </button>
                      <button type="button" className="ribbon-big-btn" onClick={props.onCopyPath}>
                        <CmdIcon name="copy" size={22} />
                        <span>{t.copyPath}</span>
                      </button>
                    </div>
                    <div className="ribbon-section-title">{t.grpSendArchive}</div>
                  </div>
                  <div className="ribbon-section">
                    <div className="ribbon-controls">
                      <button
                        type="button"
                        className="ribbon-big-btn"
                        disabled={isSpecialRoute}
                        onClick={props.onOpenProperties}
                      >
                        <CmdIcon name="properties" size={22} />
                        <span>{t.tabPermissionsHash}</span>
                      </button>
                    </div>
                    <div className="ribbon-section-title">{t.grpSecurity}</div>
                  </div>
                </>
              )}

              {ribbonTab === 'view' && (
                <>
                  <div className="ribbon-section">
                    <div className="ribbon-controls">
                      <button
                        type="button"
                        className={`ribbon-big-btn ${prefs.showNavPane ? 'active' : ''}`}
                        onClick={() => props.onUpdatePrefs({ showNavPane: !prefs.showNavPane })}
                      >
                        <CmdIcon name="details" size={22} />
                        <span>{t.navPane}</span>
                      </button>
                      <div className="ribbon-stack">
                        <button
                          type="button"
                          className={`ribbon-small-btn ${prefs.rightPane === 'preview' ? 'active' : ''}`}
                          onClick={() =>
                            props.onUpdatePrefs({
                              rightPane: prefs.rightPane === 'preview' ? 'none' : 'preview',
                            })
                          }
                        >
                          {t.previewPane}
                        </button>
                        <button
                          type="button"
                          className={`ribbon-small-btn ${prefs.rightPane === 'details' ? 'active' : ''}`}
                          onClick={() =>
                            props.onUpdatePrefs({
                              rightPane: prefs.rightPane === 'details' ? 'none' : 'details',
                            })
                          }
                        >
                          {t.detailsPane}
                        </button>
                      </div>
                    </div>
                    <div className="ribbon-section-title">{t.grpPanes}</div>
                  </div>

                  <div className="ribbon-section">
                    <div className="ribbon-controls">
                      <div className="ribbon-view-grid">
                        {VIEW_IDS.map((vid) => (
                          <button
                            key={vid}
                            type="button"
                            className={`ribbon-small-btn ${viewMode === vid ? 'active' : ''}`}
                            onClick={() => props.onSetViewMode(vid)}
                          >
                            {t.viewLabels[vid]}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="ribbon-section-title">{t.grpLayout}</div>
                  </div>

                  <div className="ribbon-section">
                    <div className="ribbon-controls">
                      <button
                        type="button"
                        data-dropdown-trigger="true"
                        className="ribbon-big-btn"
                        onClick={(e) => toggleMenu(e, 'sort')}
                      >
                        <CmdIcon name="sort" size={22} />
                        <span>{t.sort}</span>
                      </button>
                      <div className="ribbon-stack">
                        <button
                          type="button"
                          className={`ribbon-small-btn ${prefs.foldersBeforeFiles ? 'active' : ''}`}
                          onClick={() => props.onUpdatePrefs({ foldersBeforeFiles: true })}
                        >
                          {prefs.foldersBeforeFiles ? '• ' : '  '}
                          {t.sortFoldersSeparateDesc}
                        </button>
                        <button
                          type="button"
                          className={`ribbon-small-btn ${!prefs.foldersBeforeFiles ? 'active' : ''}`}
                          onClick={() => props.onUpdatePrefs({ foldersBeforeFiles: false })}
                        >
                          {!prefs.foldersBeforeFiles ? '• ' : '  '}
                          {t.sortFoldersMixedDesc}
                        </button>
                      </div>
                    </div>
                    <div className="ribbon-section-title">{t.grpCurrentView}</div>
                  </div>

                  <div className="ribbon-section">
                    <div className="ribbon-controls">
                      <div className="ribbon-stack">
                        <label className="ribbon-small-btn">
                          <input
                            type="checkbox"
                            checked={prefs.showCheckboxes}
                            onChange={(e) => props.onUpdatePrefs({ showCheckboxes: e.target.checked })}
                          />
                          {t.itemCheckboxes}
                        </label>
                        <label className="ribbon-small-btn">
                          <input
                            type="checkbox"
                            checked={prefs.showFileExtensions}
                            onChange={(e) =>
                              props.onUpdatePrefs({ showFileExtensions: e.target.checked })
                            }
                          />
                          {t.fileNameExtensions}
                        </label>
                        <label className="ribbon-small-btn">
                          <input
                            type="checkbox"
                            checked={prefs.showHiddenFiles}
                            onChange={(e) => props.onUpdatePrefs({ showHiddenFiles: e.target.checked })}
                          />
                          {t.hiddenItems}
                        </label>
                      </div>
                      <button
                        type="button"
                        className="ribbon-big-btn"
                        onClick={props.onOpenSettingsModal}
                      >
                        <CmdIcon name="palette" size={22} />
                        <span>{t.options}</span>
                      </button>
                    </div>
                    <div className="ribbon-section-title">{t.grpShowHide}</div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Floating Dropdown Menus */}
      {openDropdown === 'new' && (
        <div
          className="floating-menu"
          style={{ left: dropdownAnchor.x, top: dropdownAnchor.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setOpenDropdown(null);
              props.onNewFolder();
            }}
          >
            <span className="menu-item-left">
              <FolderIcon size={16} /> {t.folderItem}
            </span>
            <span className="menu-shortcut">Ctrl+Shift+N</span>
          </button>
          <div className="menu-sep" />
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setOpenDropdown(null);
              props.onNewFile('New Text Document.txt', '');
            }}
          >
            <span className="menu-item-left">{t.textDocItem}</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setOpenDropdown(null);
              props.onNewFile('Untitled.md', '# Untitled\n');
            }}
          >
            <span className="menu-item-left">{t.markdownDocItem}</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setOpenDropdown(null);
              props.onNewFile('config.json', '{\n  \n}\n');
            }}
          >
            <span className="menu-item-left">{t.jsonFileItem}</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setOpenDropdown(null);
              props.onNewFile('script.sh', '#!/usr/bin/env bash\n');
            }}
          >
            <span className="menu-item-left">{t.shellScriptItem}</span>
          </button>
        </div>
      )}

      {openDropdown === 'sort' && (
        <div
          className="floating-menu"
          style={{ left: dropdownAnchor.x, top: dropdownAnchor.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ padding: '4px 10px', fontSize: 11, color: 'var(--text-muted)' }}>
            {t.sortByHeader}
          </div>
          {(
            [
              ['name', t.colName],
              ['modified', t.colDateModified],
              ['created', t.dateCreated],
              ['type', t.colType],
              ['size', t.colSize],
            ] as const
          ).map(([field, label]) => (
            <button
              key={field}
              type="button"
              className={`menu-item ${sortField === field ? 'active' : ''}`}
              onClick={() => {
                props.onSetSort(field);
                setOpenDropdown(null);
              }}
            >
              <span>{sortField === field ? `• ${label}` : label}</span>
            </button>
          ))}
          <div className="menu-sep" />
          <button
            type="button"
            className={`menu-item ${sortDir === 'asc' ? 'active' : ''}`}
            onClick={() => {
              props.onSetSort(sortField, 'asc');
              setOpenDropdown(null);
            }}
          >
            <span>{sortDir === 'asc' ? `• ${t.ascending}` : t.ascending}</span>
          </button>
          <button
            type="button"
            className={`menu-item ${sortDir === 'desc' ? 'active' : ''}`}
          onClick={() => {
              props.onSetSort(sortField, 'desc');
              setOpenDropdown(null);
            }}
          >
            <span>{sortDir === 'desc' ? `• ${t.descending}` : t.descending}</span>
          </button>
          <div className="menu-sep" />
          <div style={{ padding: '4px 10px', fontSize: 11, color: 'var(--text-muted)' }}>
            {t.sortFolderFileHeader}
          </div>
          <button
            type="button"
            className={`menu-item ${prefs.foldersBeforeFiles ? 'active' : ''}`}
            onClick={() => {
              props.onUpdatePrefs({ foldersBeforeFiles: true });
              setOpenDropdown(null);
            }}
          >
            <span>
              {prefs.foldersBeforeFiles ? `• ${t.sortFoldersSeparate}` : t.sortFoldersSeparate}
            </span>
          </button>
          <button
            type="button"
            className={`menu-item ${!prefs.foldersBeforeFiles ? 'active' : ''}`}
            onClick={() => {
              props.onUpdatePrefs({ foldersBeforeFiles: false });
              setOpenDropdown(null);
            }}
          >
            <span>
              {!prefs.foldersBeforeFiles ? `• ${t.sortFoldersMixed}` : t.sortFoldersMixed}
            </span>
          </button>
          <div className="menu-sep" />
          <div style={{ padding: '4px 10px', fontSize: 11, color: 'var(--text-muted)' }}>
            {t.groupByHeader}
          </div>
          {(
            [
              ['none', t.groupNone],
              ['type', t.colType],
              ['modified', t.colDateModified],
              ['size', t.colSize],
              ['name', t.colName],
            ] as const
          ).map(([g, label]) => (
            <button
              key={g}
              type="button"
              className={`menu-item ${groupBy === g ? 'active' : ''}`}
              onClick={() => {
                props.onSetGroupBy(g);
                setOpenDropdown(null);
              }}
            >
              <span>{groupBy === g ? `• ${label}` : label}</span>
            </button>
          ))}
        </div>
      )}

      {openDropdown === 'view' && (
        <div
          className="floating-menu"
          style={{ left: dropdownAnchor.x, top: dropdownAnchor.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {VIEW_IDS.map((vid) => (
            <button
              key={vid}
              type="button"
              className={`menu-item ${viewMode === vid ? 'active' : ''}`}
              onClick={() => {
                props.onSetViewMode(vid);
                setOpenDropdown(null);
              }}
            >
              <span>{viewMode === vid ? `• ${t.viewLabels[vid]}` : t.viewLabels[vid]}</span>
            </button>
          ))}
          <div className="menu-sep" />
          <button
            type="button"
            className="menu-item"
            onClick={() => props.onUpdatePrefs({ compactView: !prefs.compactView })}
          >
            <span>{prefs.compactView ? `✓ ${t.compactView}` : t.compactView}</span>
          </button>
          <div className="menu-sep" />
          <div style={{ padding: '4px 10px', fontSize: 11, color: 'var(--text-muted)' }}>
            {t.showHeader}
          </div>
          <button
            type="button"
            className="menu-item"
            onClick={() => props.onUpdatePrefs({ showNavPane: !prefs.showNavPane })}
          >
            <span>{prefs.showNavPane ? `✓ ${t.navPane}` : t.navPane}</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() =>
              props.onUpdatePrefs({
                rightPane: prefs.rightPane === 'details' ? 'none' : 'details',
              })
            }
          >
            <span>{prefs.rightPane === 'details' ? `✓ ${t.detailsPane}` : t.detailsPane}</span>
            <span className="menu-shortcut">Alt+Shift+P</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() =>
              props.onUpdatePrefs({
                rightPane: prefs.rightPane === 'preview' ? 'none' : 'preview',
              })
            }
          >
            <span>{prefs.rightPane === 'preview' ? `✓ ${t.previewPane}` : t.previewPane}</span>
            <span className="menu-shortcut">Alt+P</span>
          </button>
          <div className="menu-sep" />
          <button
            type="button"
            className="menu-item"
            onClick={() => props.onUpdatePrefs({ showCheckboxes: !prefs.showCheckboxes })}
          >
            <span>{prefs.showCheckboxes ? `✓ ${t.itemCheckboxes}` : t.itemCheckboxes}</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() =>
              props.onUpdatePrefs({ showFileExtensions: !prefs.showFileExtensions })
            }
          >
            <span>
              {prefs.showFileExtensions ? `✓ ${t.fileNameExtensions}` : t.fileNameExtensions}
            </span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => props.onUpdatePrefs({ showHiddenFiles: !prefs.showHiddenFiles })}
          >
            <span>{prefs.showHiddenFiles ? `✓ ${t.hiddenItems}` : t.hiddenItems}</span>
          </button>
        </div>
      )}

      {openDropdown === 'more' && (
        <div
          className="floating-menu"
          style={{ left: dropdownAnchor.x, top: dropdownAnchor.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="menu-item"
            disabled={!canUndo}
            onClick={() => {
              setOpenDropdown(null);
              props.onUndo();
            }}
          >
            <span>{t.undo}</span>
            <span className="menu-shortcut">Ctrl+Z</span>
          </button>
          <button
            type="button"
            className="menu-item"
            disabled={!canRedo}
            onClick={() => {
              setOpenDropdown(null);
              props.onRedo();
            }}
          >
            <span>{t.redo}</span>
            <span className="menu-shortcut">Ctrl+Y</span>
          </button>
          <div className="menu-sep" />
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setOpenDropdown(null);
              props.onSelectAll();
            }}
          >
            <span>{t.selectAll}</span>
            <span className="menu-shortcut">Ctrl+A</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setOpenDropdown(null);
              props.onSelectNone();
            }}
          >
            <span>{t.selectNone}</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setOpenDropdown(null);
              props.onInvertSelection();
            }}
          >
            <span>{t.invertSelection}</span>
          </button>
          <div className="menu-sep" />
          <button
            type="button"
            className="menu-item"
            disabled={selectedCount === 0 || isSpecialRoute}
            onClick={() => {
              setOpenDropdown(null);
              props.onCompressZip();
            }}
          >
            <span>{t.compressToZip}</span>
          </button>
          <button
            type="button"
            className="menu-item"
            disabled={isSpecialRoute}
            onClick={() => {
              setOpenDropdown(null);
              props.onOpenTerminal();
            }}
          >
            <span>{t.openInTerminal}</span>
          </button>
          <button
            type="button"
            className="menu-item"
            disabled={isSpecialRoute}
            onClick={() => {
              setOpenDropdown(null);
              props.onRevealFinder();
            }}
          >
            <span>{t.revealInFinder}</span>
          </button>
          <div className="menu-sep" />
          <button
            type="button"
            className="menu-item"
            disabled={isSpecialRoute && selectedCount === 0}
            onClick={() => {
              setOpenDropdown(null);
              props.onOpenProperties();
            }}
          >
            <span>{t.properties}</span>
            <span className="menu-shortcut">Alt+Enter</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setOpenDropdown(null);
              props.onOpenSettingsModal();
            }}
          >
            <span>{t.optionsMenu}</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setOpenDropdown(null);
              props.onOpenCheckUpdatesModal();
            }}
          >
            <span>↻ {t.checkForUpdatesMenu}</span>
          </button>
        </div>
      )}

      {openDropdown === 'history' && (
        <div
          className="floating-menu"
          style={{ left: dropdownAnchor.x, top: dropdownAnchor.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ padding: '4px 10px', fontSize: 11, color: 'var(--text-muted)' }}>
            {t.recentLocations}
          </div>
          {activeTab.history.map((loc, idx) => (
            <button
              key={`${loc}-${idx}`}
              type="button"
              className={`menu-item ${idx === activeTab.historyIndex ? 'active' : ''}`}
              onClick={() => {
                setOpenDropdown(null);
                props.onNavigate(loc);
              }}
            >
              <span className="nav-label">
                {idx === activeTab.historyIndex ? '✓ ' : ''}
                {displayAddressString(loc)}
              </span>
            </button>
          ))}
        </div>
      )}

      {flyoutCrumbPath && (
        <div
          className="floating-menu"
          style={{ left: dropdownAnchor.x, top: dropdownAnchor.y, maxHeight: 320, overflowY: 'auto' }}
          onClick={(e) => e.stopPropagation()}
        >
          {flyoutSubfolders.length === 0 ? (
            <div style={{ padding: '6px 12px', color: 'var(--text-muted)', fontSize: 12 }}>
              {t.noSubfolders}
            </div>
          ) : (
            flyoutSubfolders.map((sf) => (
              <button
                key={sf.path}
                type="button"
                className={`menu-item ${activeTab.location.startsWith(sf.path) ? 'active' : ''}`}
                onClick={() => {
                  setFlyoutCrumbPath(null);
                  props.onNavigate(sf.path);
                }}
              >
                <span className="menu-item-left">
                  <FolderIcon size={15} />
                  <span className="nav-label">{sf.name}</span>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </>
  );
};
