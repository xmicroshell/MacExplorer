import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { entryCacheKey, explorerApi, getRawFileUrl, isTauriRuntime } from '../api/bridge';
import type {
  ClipboardState,
  ConflictInfo,
  ConflictStrategy,
  ExplorerPreferences,
  FileChecksums,
  FileEntry,
  FilePreview,
  ItemProperties,
  SkinId,
  SortDirection,
  SortField,
  TerminalAppInfo,
  UILanguage,
  UpdateCheckResult,
  UpdateProgressPayload,
  ViewMode,
} from '../api/types';
import { CmdIcon, FileEntryIcon, FolderIcon } from '../icons/FluentIcons';
import { formatBytes, formatDateTime, SKIN_CATALOG } from '../utils/format';
import {
  detectSystemLanguage,
  getColumnMenuStrings,
  getLanguageNativeName,
  getStrings,
  isChineseLanguage,
  LANGUAGE_OPTIONS,
  translateKind,
} from '../utils/i18n';

// Tracks mounted modal order so pressing `Escape` always dismisses only the top-most modal.
const activeDialogStack: string[] = [];

export function pushDialogStack(id: string): void {
  activeDialogStack.push(id);
}

export function popDialogStack(id: string): void {
  const idx = activeDialogStack.lastIndexOf(id);
  if (idx !== -1) {
    activeDialogStack.splice(idx, 1);
  }
}

export function isTopDialog(id: string): boolean {
  return activeDialogStack.length > 0 && activeDialogStack[activeDialogStack.length - 1] === id;
}

const NON_TEXT_BINARY_EXTENSIONS = new Set([
  'zip',
  'dmg',
  'pkg',
  'iso',
  'tar',
  'gz',
  'tgz',
  'bz2',
  'xz',
  'zst',
  '7z',
  'rar',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'avif',
  'bmp',
  'ico',
  'icns',
  'heic',
  'heif',
  'tiff',
  'tif',
  'mp3',
  'wav',
  'flac',
  'aac',
  'ogg',
  'm4a',
  'mp4',
  'mov',
  'mkv',
  'avi',
  'webm',
  'pdf',
  'exe',
  'dll',
  'dylib',
  'so',
  'a',
  'o',
  'class',
  'jar',
  'wasm',
  'appimage',
  'deb',
  'rpm',
  'xlsx',
  'xls',
  'docx',
  'doc',
  'pptx',
  'ppt',
  'ttf',
  'otf',
  'woff',
  'woff2',
  'sqlite',
  'sqlite3',
  'db',
]);

export function isEditablePlainTextCandidate(entry: FileEntry | null | undefined): boolean {
  if (!entry || entry.isDir || entry.isAppBundle) return false;
  const ext = (entry.extension || '').toLowerCase();
  if (!ext) return true; // dotfiles / Makefile / Dockerfile / LICENSE / plain files
  return !NON_TEXT_BINARY_EXTENSIONS.has(ext);
}

/* ==================== Shared Stationary & Draggable Dialog Frame ==================== */
const DraggableDialogFrame: React.FC<{
  title: string;
  width?: number;
  height?: number;
  onClose: () => void;
  tabs?: { id: string; label: string }[];
  activeTab?: string;
  onSelectTab?: (id: string) => void;
  footer: React.ReactNode;
  children: React.ReactNode;
}> = ({
  title,
  width = 456,
  height,
  onClose,
  tabs,
  activeTab,
  onSelectTab,
  footer,
  children,
}) => {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dialogId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const prevFocused = document.activeElement as HTMLElement | null;
    activeDialogStack.push(dialogId);

    // Move keyboard focus inside the newly opened dialog so background items lose active focus
    const frameId = window.requestAnimationFrame(() => {
      const dlg = dialogRef.current;
      if (dlg && !dlg.contains(document.activeElement)) {
        dlg.focus();
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      const topId = activeDialogStack[activeDialogStack.length - 1];
      if (topId !== dialogId) return;
      if (e.key === 'Escape' && !e.isComposing) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('keydown', onKeyDown, true);
      const idx = activeDialogStack.lastIndexOf(dialogId);
      if (idx !== -1) {
        activeDialogStack.splice(idx, 1);
      }
      // Restore focus to the element that triggered the modal once closed
      window.requestAnimationFrame(() => {
        if (prevFocused && prevFocused.isConnected && typeof prevFocused.focus === 'function') {
          prevFocused.focus();
        }
      });
    };
  }, [dialogId]);

  const startDrag = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const startX = e.clientX - offset.x;
    const startY = e.clientY - offset.y;
    const onMove = (ev: MouseEvent) => {
      setOffset({
        x: ev.clientX - startX,
        y: ev.clientY - startY,
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="win-dialog"
        style={{
          width,
          height,
          outline: 'none',
          transform: `translate(${offset.x}px, ${offset.y}px)`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="win-dialog-header" onMouseDown={startDrag}>
          <span className="nav-label">{title}</span>
          <button type="button" className="icon-btn" onClick={onClose}>
            ×
          </button>
        </div>

        {tabs && tabs.length > 0 && (
          <div className="win-dialog-tabs">
            {tabs.map((tb) => (
              <button
                key={tb.id}
                type="button"
                className={`win-dialog-tab ${activeTab === tb.id ? 'active' : ''}`}
                onClick={() => onSelectTab?.(tb.id)}
              >
                {tb.label}
              </button>
            ))}
          </div>
        )}

        <div className="win-dialog-body">{children}</div>

        <div className="win-dialog-footer">{footer}</div>
      </div>
    </div>
  );
};

/* ==================== 1. Unified Settings Modal (Appearance, General & Language, System, Shortcuts) ==================== */
export const UnifiedSettingsModal: React.FC<{
  prefs: ExplorerPreferences;
  onSelectSkin: (skin: SkinId) => void;
  onUpdatePrefs: (patch: Partial<ExplorerPreferences>) => void;
  onNotify: (msg: string) => void;
  onOpenCheckUpdates?: () => void;
  onClose: () => void;
}> = ({ prefs, onSelectSkin, onUpdatePrefs, onNotify, onOpenCheckUpdates, onClose }) => {
  const t = getStrings(prefs.language);
  const zh = isChineseLanguage(prefs.language);
  const [tab, setTab] = useState<'appearance' | 'general' | 'system' | 'shortcuts'>('appearance');
  const [isMacExplorerViewer, setIsMacExplorerViewer] = useState<boolean>(false);
  const [terminalApps, setTerminalApps] = useState<TerminalAppInfo[]>([]);
  const [scanningTerminals, setScanningTerminals] = useState<boolean>(false);

  const refreshTerminalApps = async (notifyOnDone = false) => {
    setScanningTerminals(true);
    try {
      const list = await explorerApi.listTerminalApps();
      setTerminalApps(list);
      if (notifyOnDone) {
        const installedCount = list.filter((item) => item.installed).length;
        onNotify(
          zh
            ? `已扫描到 ${installedCount} 款可用终端应用`
            : `Detected ${installedCount} installed terminal app(s)`
        );
      }
    } catch {
      // ignore
    } finally {
      setScanningTerminals(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    explorerApi
      .getDefaultFileViewerStatus()
      .then((st) => {
        if (!cancelled) setIsMacExplorerViewer(st.isMacExplorer);
      })
      .catch(() => {
        // ignore
      });
    explorerApi
      .listTerminalApps()
      .then((list) => {
        if (!cancelled) setTerminalApps(list);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, [tab]);

  const tabs = [
    { id: 'appearance', label: t.settingsTabAppearance },
    { id: 'general', label: t.settingsTabGeneral },
    { id: 'system', label: t.settingsTabSystem },
    { id: 'shortcuts', label: t.settingsTabShortcuts },
  ];

  const shortcutRows = zh
    ? [
        ['Space (空格键)', '快速查看预览弹窗（系统原生 Quick Look 悬浮窗，不在 Dock 启动预览 App）'],
        ['Enter', '打开选中的文件夹或文件（告别 macOS 访达按回车变重命名！）'],
        ['F2', '行内重命名（自动仅高亮主文件名，安全保留 .ext 扩展名）'],
        ['Alt+D / Ctrl+L / F4', '聚焦地址栏输入完整路径（支持 /Users/... 与 C:\\...）'],
        ['Backspace / Alt+Up', '返回上一级父目录'],
        ['Alt+Left / Alt+Right', '在当前标签页浏览历史中后退 / 前进'],
        ['Ctrl/⌘ + T / W', '新建资源管理器标签页 / 关闭当前标签页'],
        ['鼠标中键点击文件夹', '在后台新标签页中打开文件夹'],
        ['Ctrl/⌘ + C / X / V', '复制 / 剪切（图标置灰反馈）/ 粘贴（同目录自动生成副本）'],
        ['Ctrl/⌘ + Shift + N', '新建文件夹并立即进入重命名输入状态'],
        ['Ctrl/⌘ + Shift + C', '复制选中项目的完整路径到剪贴板'],
        ['Delete / ⌘+Backspace', '将选中项目移入回收站（macOS 废纸篓）'],
        ['Shift + Delete', '永久删除选中项目'],
        ['Ctrl/⌘ + Z / Y', '撤销 / 重做上一步文件操作'],
        ['Alt + Enter', '打开属性对话框（查看子文件统计与 SHA-256 校验值）'],
        ['Alt+P / Alt+Shift+P', '开关右侧实时预览窗格 / 详细信息窗格'],
        ['F5', '刷新当前目录'],
      ]
    : [
        ['Space', 'Quick Look floating preview (native macOS Quick Look without launching Preview.app)'],
        ['Enter', 'Open selected folder or file (fixes Finder rename trap!)'],
        ['F2', 'Inline rename (auto-selects filename stem, preserves .ext)'],
        ['Alt+D / Ctrl+L / F4', 'Focus Address Bar to type / paste full path (or C:\\...)'],
        ['Backspace / Alt+Up', 'Go up one parent directory level'],
        ['Alt+Left / Alt+Right', 'Navigate Back / Forward in tab history'],
        ['Ctrl/⌘ + T / W', 'Open new Explorer tab / Close active tab'],
        ['Middle-Click Folder', 'Open folder in a new background tab'],
        ['Ctrl/⌘ + C / X / V', 'Copy / Cut (dimmed icon) / Paste (same-folder creates "- Copy")'],
        ['Ctrl/⌘ + Shift + N', 'Create New Folder & immediately start inline rename'],
        ['Ctrl/⌘ + Shift + C', 'Copy selected full POSIX path(s) to clipboard'],
        ['Delete / ⌘+Backspace', 'Move selected items to Recycle Bin (macOS Trash)'],
        ['Shift + Delete', 'Permanently delete selected items'],
        ['Ctrl/⌘ + Z / Y', 'Undo / Redo file operations'],
        ['Alt + Enter', 'Open Windows Properties dialog (size, counts, SHA-256)'],
        ['Alt+P / Alt+Shift+P', 'Toggle Live Preview Pane / Details Pane'],
        ['F5', 'Refresh current directory'],
      ];

  const isSystemLang = !prefs.languagePref || prefs.languagePref === 'system';
  const detectedSysLang = detectSystemLanguage();
  const defaultTerm = terminalApps.find((a) => a.isDefault);
  const installedThirdPartyTerms = terminalApps.filter((a) => !a.isDefault && a.installed);
  const notInstalledTerms = terminalApps.filter((a) => !a.isDefault && !a.installed);
  const normalizedTerminalVal =
    !prefs.terminalApp || prefs.terminalApp === 'terminal' ? 'default' : prefs.terminalApp;

  const renderTerminalSelector = () => (
    <>
      <div style={{ fontWeight: 600 }}>{t.terminalSectionTitle}</div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <select
          id="select-terminal-app"
          value={normalizedTerminalVal}
          onChange={(e) => onUpdatePrefs({ terminalApp: e.target.value })}
          style={{
            flex: 1,
            minWidth: 0,
            height: 32,
            padding: '0 8px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-input)',
            color: 'var(--text-primary)',
          }}
        >
          <option value="default">
            {t.terminalDefaultOpt(defaultTerm?.name || 'Terminal')}
          </option>
          {installedThirdPartyTerms.length > 0 && (
            <optgroup label={t.terminalInstalledGroup}>
              {installedThirdPartyTerms.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.name} ({term.appPath})
                </option>
              ))}
            </optgroup>
          )}
          {notInstalledTerms.length > 0 && (
            <optgroup label={t.terminalNotInstalledGroup}>
              {notInstalledTerms.map((term) => (
                <option
                  key={term.id}
                  value={term.id}
                  disabled={normalizedTerminalVal !== term.id}
                >
                  {term.name} — {t.terminalNotInstalledSuffix}
                </option>
              ))}
            </optgroup>
          )}
          <option value="custom">{t.terminalCustomOpt}</option>
        </select>
        <button
          type="button"
          className="btn-secondary"
          disabled={scanningTerminals}
          onClick={() => refreshTerminalApps(true)}
          style={{ height: 32, flexShrink: 0 }}
        >
          ↻ {t.terminalRescanBtn}
        </button>
      </div>
      {normalizedTerminalVal === 'custom' && (
        <input
          type="text"
          value={prefs.customTerminalPath || ''}
          onChange={(e) => onUpdatePrefs({ customTerminalPath: e.target.value })}
          placeholder={t.terminalCustomPlaceholder}
          style={{
            height: 32,
            padding: '0 10px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-input)',
            color: 'var(--text-primary)',
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
          }}
        />
      )}
      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
        {t.terminalHint}
      </div>
    </>
  );

  const renderFolderSortModeSelector = () => (
    <>
      <div style={{ fontWeight: 600 }}>{t.sortFolderModeSection}</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button
          type="button"
          className="btn-secondary"
          style={{
            borderColor: prefs.foldersBeforeFiles ? 'var(--accent)' : undefined,
            fontWeight: prefs.foldersBeforeFiles ? 600 : 400,
          }}
          onClick={() => onUpdatePrefs({ foldersBeforeFiles: true })}
        >
          {t.sortFoldersSeparateDesc} {prefs.foldersBeforeFiles ? '✓' : ''}
        </button>
        <button
          type="button"
          className="btn-secondary"
          style={{
            borderColor: !prefs.foldersBeforeFiles ? 'var(--accent)' : undefined,
            fontWeight: !prefs.foldersBeforeFiles ? 600 : 400,
          }}
          onClick={() => onUpdatePrefs({ foldersBeforeFiles: false })}
        >
          {t.sortFoldersMixedDesc} {!prefs.foldersBeforeFiles ? '✓' : ''}
        </button>
      </div>
    </>
  );

  return (
    <DraggableDialogFrame
      title={t.settingsTitle}
      width={564}
      height={556}
      onClose={onClose}
      tabs={tabs}
      activeTab={tab}
      onSelectTab={(id) => setTab(id as typeof tab)}
      footer={
        <>
          {onOpenCheckUpdates && (
            <button
              type="button"
              className="btn-secondary"
              style={{ marginRight: 'auto' }}
              onClick={() => {
                onClose();
                onOpenCheckUpdates();
              }}
            >
              ↻ {t.checkForUpdatesMenu}
            </button>
          )}
          <button type="button" className="btn-primary" onClick={onClose}>
            {t.okBtn}
          </button>
        </>
      }
    >
      {tab === 'appearance' && (
        <>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
            {t.toolbarLayoutLabel}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              type="button"
              className="btn-secondary"
              style={{
                borderColor: prefs.toolbarStyle === 'win11-command' ? 'var(--accent)' : undefined,
                fontWeight: prefs.toolbarStyle === 'win11-command' ? 600 : 400,
              }}
              onClick={() => onUpdatePrefs({ toolbarStyle: 'win11-command' })}
            >
              {t.win11Bar} {prefs.toolbarStyle === 'win11-command' ? '✓' : ''}
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{
                borderColor: prefs.toolbarStyle === 'win10-ribbon' ? 'var(--accent)' : undefined,
                fontWeight: prefs.toolbarStyle === 'win10-ribbon' ? 600 : 400,
              }}
              onClick={() => onUpdatePrefs({ toolbarStyle: 'win10-ribbon', ribbonPinned: true })}
            >
              {t.win10Ribbon} {prefs.toolbarStyle === 'win10-ribbon' ? '✓' : ''}
            </button>
          </div>

          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginTop: 4 }}>
            {t.windowControlsLabel}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              type="button"
              className="btn-secondary"
              style={{
                borderColor: prefs.windowControlsStyle === 'macos' ? 'var(--accent)' : undefined,
              }}
              onClick={() => onUpdatePrefs({ windowControlsStyle: 'macos' })}
            >
              ● ● ● macOS {prefs.windowControlsStyle === 'macos' ? '✓' : ''}
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{
                borderColor: prefs.windowControlsStyle === 'windows' ? 'var(--accent)' : undefined,
              }}
              onClick={() => onUpdatePrefs({ windowControlsStyle: 'windows' })}
            >
              ─ □ ✕ Windows {prefs.windowControlsStyle === 'windows' ? '✓' : ''}
            </button>
          </div>

          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginTop: 4 }}>
            {t.visualSkinsLabel}
          </div>
          <div className="skin-cards-list" style={{ marginTop: 2 }}>
            {SKIN_CATALOG.map((sk) => {
              const active = prefs.skin === sk.id;
              return (
                <button
                  key={sk.id}
                  id={`skin-opt-${sk.id}`}
                  type="button"
                  className={`skin-option-card ${active ? 'selected' : ''}`}
                  onClick={() => onSelectSkin(sk.id)}
                >
                  <div className="skin-swatch-preview" style={{ background: sk.swatchBg }}>
                    <div
                      className="skin-swatch-inner"
                      style={{
                        background: sk.swatchSurface,
                        borderColor: sk.swatchAccent,
                      }}
                    />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 12.5, color: 'var(--text-primary)' }}>
                      {sk.name} {active ? '✓' : ''}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                      {sk.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {tab === 'general' && (
        <>
          <div style={{ fontWeight: 600 }}>{t.uiLanguageLabel}</div>
          <button
            type="button"
            className="btn-secondary"
            style={{
              width: '100%',
              justifyContent: 'center',
              borderColor: isSystemLang ? 'var(--accent)' : undefined,
              fontWeight: isSystemLang ? 600 : 400,
            }}
            onClick={() =>
              onUpdatePrefs({
                languagePref: 'system',
                language: detectedSysLang,
              })
            }
          >
            {t.followSystemLanguage(getLanguageNativeName(detectedSysLang))}{' '}
            {isSystemLang ? '✓' : ''}
          </button>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = !isSystemLang && prefs.language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  className="btn-secondary"
                  style={{
                    borderColor: active ? 'var(--accent)' : undefined,
                    fontWeight: active ? 600 : 400,
                  }}
                  onClick={() =>
                    onUpdatePrefs({
                      languagePref: opt.code,
                      language: opt.code,
                    })
                  }
                >
                  {opt.nativeName} ({opt.code}) {active ? '✓' : ''}
                </button>
              );
            })}
          </div>

          <div className="menu-sep" />

          {renderTerminalSelector()}

          <div className="menu-sep" />

          <div style={{ fontWeight: 600 }}>{t.openExplorerTo}</div>
          <select
            value={prefs.defaultStartPage}
            onChange={(e) =>
              onUpdatePrefs({
                defaultStartPage: e.target.value as 'explorer://home' | 'explorer://this-pc',
              })
            }
            style={{
              height: 32,
              padding: '0 8px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-strong)',
              background: 'var(--bg-input)',
              color: 'var(--text-primary)',
            }}
          >
            <option value="explorer://home">{t.startHomeOpt}</option>
            <option value="explorer://this-pc">{t.startThisPcOpt}</option>
          </select>

          <div className="menu-sep" />
          <div style={{ fontWeight: 600 }}>{t.habitsSection}</div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={!prefs.singleClickToOpen}
              onChange={(e) => onUpdatePrefs({ singleClickToOpen: !e.target.checked })}
            />
            {t.optDoubleClick}
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={prefs.enterKeyOpens}
              onChange={(e) => onUpdatePrefs({ enterKeyOpens: e.target.checked })}
            />
            {t.optEnterOpens}
          </label>

          <div className="menu-sep" />
          <div style={{ fontWeight: 600 }}>{t.closeBehaviorSection}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              id="btn-pref-close-hide"
              type="button"
              className="btn-secondary"
              style={{
                borderColor:
                  (prefs.closeWindowAction || 'hide') === 'hide' ? 'var(--accent)' : undefined,
                fontWeight: (prefs.closeWindowAction || 'hide') === 'hide' ? 600 : 400,
              }}
              onClick={() => onUpdatePrefs({ closeWindowAction: 'hide' })}
            >
              {t.closeActionHideOpt}{' '}
              {(prefs.closeWindowAction || 'hide') === 'hide' ? '✓' : ''}
            </button>
            <button
              id="btn-pref-close-quit"
              type="button"
              className="btn-secondary"
              style={{
                borderColor: prefs.closeWindowAction === 'quit' ? 'var(--accent)' : undefined,
                fontWeight: prefs.closeWindowAction === 'quit' ? 600 : 400,
              }}
              onClick={() => onUpdatePrefs({ closeWindowAction: 'quit' })}
            >
              {t.closeActionQuitOpt} {prefs.closeWindowAction === 'quit' ? '✓' : ''}
            </button>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            {t.closeBehaviorHint}
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              id="chk-confirm-before-close"
              type="checkbox"
              checked={prefs.confirmBeforeCloseLastTab}
              onChange={(e) => onUpdatePrefs({ confirmBeforeCloseLastTab: e.target.checked })}
            />
            {t.optConfirmCloseLastTab}
          </label>

          <div className="menu-sep" />
          {renderFolderSortModeSelector()}
        </>
      )}

      {tab === 'system' && (
        <>
          {renderFolderSortModeSelector()}
          <div className="menu-sep" />

          <div style={{ fontWeight: 600 }}>{t.viewAndMenuSection}</div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={prefs.showFileExtensions}
              onChange={(e) => onUpdatePrefs({ showFileExtensions: e.target.checked })}
            />
            {t.fileNameExtensions}
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={prefs.showHiddenFiles}
              onChange={(e) => onUpdatePrefs({ showHiddenFiles: e.target.checked })}
            />
            {t.hiddenItems}
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={prefs.showCheckboxes}
              onChange={(e) => onUpdatePrefs({ showCheckboxes: e.target.checked })}
            />
            {t.itemCheckboxes}
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={prefs.showCreatedColumn !== false}
              onChange={(e) => onUpdatePrefs({ showCreatedColumn: e.target.checked })}
            />
            {getColumnMenuStrings(prefs.language).showCreatedColumn}
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={prefs.showPermissionsColumn !== false}
              onChange={(e) => onUpdatePrefs({ showPermissionsColumn: e.target.checked })}
            />
            {getColumnMenuStrings(prefs.language).showPermissionsColumn}
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={prefs.classicContextMenuDefault}
              onChange={(e) => onUpdatePrefs({ classicContextMenuDefault: e.target.checked })}
            />
            {t.optClassicContext}
          </label>

          <div className="menu-sep" />
          {renderTerminalSelector()}

          <div className="menu-sep" />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontWeight: 600 }}>{t.macosIntegrationSection}</div>
            <div style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ color: 'var(--text-muted)' }}>{t.nsFileViewerStatusLabel}</span>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: 999,
                  fontWeight: 600,
                  fontSize: 11.5,
                  background: isMacExplorerViewer
                    ? 'rgba(0, 120, 212, 0.14)'
                    : 'var(--bg-btn-hover)',
                  color: isMacExplorerViewer ? 'var(--accent)' : 'var(--text-secondary)',
                  border: `1px solid ${
                    isMacExplorerViewer ? 'var(--accent)' : 'var(--border-subtle)'
                  }`,
                }}
              >
                {isMacExplorerViewer ? t.nsFileViewerActiveBadge : t.nsFileViewerFinderBadge}
              </span>
            </div>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            {t.nsFileViewerHint}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
            <button
              type="button"
              className="btn-secondary"
              style={{
                borderColor: isMacExplorerViewer ? 'var(--accent)' : undefined,
                fontWeight: isMacExplorerViewer ? 600 : 400,
              }}
              onClick={async () => {
                await explorerApi.setDefaultFileViewer(true);
                const st = await explorerApi.getDefaultFileViewerStatus().catch(() => ({
                  isMacExplorer: true,
                  currentViewer: 'com.macexplorer.explorer',
                }));
                setIsMacExplorerViewer(st.isMacExplorer);
                onNotify(t.nsFileViewerEnabledToast);
              }}
            >
              {t.setNsFileViewerBtn} {isMacExplorerViewer ? '✓' : ''}
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{
                borderColor: !isMacExplorerViewer ? 'var(--accent)' : undefined,
                fontWeight: !isMacExplorerViewer ? 600 : 400,
              }}
              onClick={async () => {
                await explorerApi.setDefaultFileViewer(false);
                const st = await explorerApi.getDefaultFileViewerStatus().catch(() => ({
                  isMacExplorer: false,
                  currentViewer: 'com.apple.finder',
                }));
                setIsMacExplorerViewer(st.isMacExplorer);
                onNotify(t.nsFileViewerRestoredToast);
              }}
            >
              {t.resetNsFileViewerBtn} {!isMacExplorerViewer ? '✓' : ''}
            </button>
          </div>
        </>
      )}

      {tab === 'shortcuts' && (
        <>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{t.shortcutsIntro}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {shortcutRows.map(([k, desc]) => (
              <div
                key={k}
                className="kv-row"
                style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: 5 }}
              >
                <code className="mono-meta" style={{ fontWeight: 600, color: 'var(--accent)' }}>
                  {k}
                </code>
                <span className="kv-val">{desc}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </DraggableDialogFrame>
  );
};

/* ==================== 2. Windows 11 / 10 Context Menu ==================== */
export interface ContextMenuState {
  x: number;
  y: number;
  targetEntry: FileEntry | null;
}

export const ExplorerContextMenu: React.FC<{
  language: UILanguage;
  menu: ContextMenuState;
  classicByDefault: boolean;
  isPinned: boolean;
  clipboard: ClipboardState | null;
  canUndo: boolean;
  isTrashView: boolean;
  isSpecialRoute: boolean;
  onClose: () => void;
  onOpenItem: (entry: FileEntry) => void;
  onQuickLook?: () => void;
  onEditTextFile?: (entry: FileEntry) => void;
  onOpenInNewTab: (path: string) => void;
  onShowPackageContents: (path: string) => void;
  onTogglePin: (entry: FileEntry) => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onRename: () => void;
  onCopyPath: () => void;
  onDelete: (permanent?: boolean) => void;
  onRestoreTrashItem: (trashId: string) => void;
  onCompressZip: () => void;
  onExtractZip: () => void;
  onOpenTerminal: () => void;
  onRevealFinder: () => void;
  onOpenProperties: () => void;
  onNewFolder: () => void;
  onNewTextFile: () => void;
  onRefresh: () => void;
  onUndo: () => void;
  viewMode?: ViewMode;
  sortField?: SortField;
  sortDir?: SortDirection;
  onSetViewMode: (m: ViewMode) => void;
  onSetSort: (f: SortField, d?: SortDirection) => void;
}> = (props) => {
  const { menu } = props;
  const t = getStrings(props.language);
  const zh = isChineseLanguage(props.language);
  const [expandedClassic, setExpandedClassic] = useState(props.classicByDefault);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [clampedPos, setClampedPos] = useState<{ left: number; top: number }>(() => ({
    left: Math.max(8, Math.min(menu.x, window.innerWidth - 252)),
    top: Math.max(8, Math.min(menu.y, window.innerHeight - 340)),
  }));

  useLayoutEffect(() => {
    const el = menuRef.current;
    const w = el?.offsetWidth || 244;
    const h = el?.offsetHeight || 320;
    const nextLeft = Math.max(8, Math.min(menu.x, window.innerWidth - w - 8));
    const nextTop = Math.max(8, Math.min(menu.y, window.innerHeight - h - 8));
    setClampedPos((prev) =>
      prev.left === nextLeft && prev.top === nextTop ? prev : { left: nextLeft, top: nextTop }
    );
  }, [menu.x, menu.y, menu.targetEntry, expandedClassic]);

  const entry = menu.targetEntry;

  if (entry) {
    return (
      <div
        ref={menuRef}
        className="floating-menu"
        style={{
          left: clampedPos.left,
          top: clampedPos.top,
          maxHeight: 'calc(100vh - 16px)',
          overflowY: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {!expandedClassic && !props.isTrashView && (
          <div className="ctx-quick-icons-row">
            <button
              type="button"
              className="ctx-quick-icon-btn"
              title={`${t.cut} (Ctrl+X)`}
              onClick={() => {
                props.onCut();
                props.onClose();
              }}
            >
              <CmdIcon name="cut" />
            </button>
            <button
              type="button"
              className="ctx-quick-icon-btn"
              title={`${t.copy} (Ctrl+C)`}
              onClick={() => {
                props.onCopy();
                props.onClose();
              }}
            >
              <CmdIcon name="copy" />
            </button>
            <button
              type="button"
              className="ctx-quick-icon-btn"
              title={`${t.rename} (F2)`}
              onClick={() => {
                props.onRename();
                props.onClose();
              }}
            >
              <CmdIcon name="rename" />
            </button>
            <button
              type="button"
              className="ctx-quick-icon-btn"
              title={t.copyPath}
              onClick={() => {
                props.onCopyPath();
                props.onClose();
              }}
            >
              <CmdIcon name="share" />
            </button>
            <button
              type="button"
              className="ctx-quick-icon-btn"
              title={t.deleteToTrash}
              onClick={() => {
                props.onDelete(false);
                props.onClose();
              }}
            >
              <CmdIcon name="delete" />
            </button>
          </div>
        )}

        {props.isTrashView ? (
          <>
            {entry.trashId && (
              <button
                type="button"
                className="menu-item"
                style={{ fontWeight: 600 }}
                onClick={() => {
                  props.onRestoreTrashItem(entry.trashId!);
                  props.onClose();
                }}
              >
                <span>{t.restoreToOriginal}</span>
              </button>
            )}
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                props.onDelete(true);
                props.onClose();
              }}
            >
              <span>{t.deletePermanently}</span>
            </button>
            <div className="menu-sep" />
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                props.onOpenProperties();
                props.onClose();
              }}
            >
              <span>{t.properties}</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="menu-item"
              style={{ fontWeight: 600 }}
              onClick={() => {
                props.onOpenItem(entry);
                props.onClose();
              }}
            >
              <span>{t.open}</span>
              <span className="menu-shortcut">Enter</span>
            </button>

            {props.onQuickLook && (
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  props.onQuickLook?.();
                  props.onClose();
                }}
              >
                <span>{zh ? `快速查看 “${entry.name}”` : `Quick Look "${entry.name}"`}</span>
                <span className="menu-shortcut">Space</span>
              </button>
            )}

            {props.onEditTextFile && isEditablePlainTextCandidate(entry) && (
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  props.onEditTextFile?.(entry);
                  props.onClose();
                }}
              >
                <span>{t.editTextFile}</span>
                <span className="menu-shortcut">Ctrl+Shift+E</span>
              </button>
            )}

            {entry.isDir && !entry.isAppBundle && (
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  props.onOpenInNewTab(entry.path);
                  props.onClose();
                }}
              >
                <span>{t.openInNewTab}</span>
              </button>
            )}

            {entry.isAppBundle && (
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  props.onShowPackageContents(entry.path);
                  props.onClose();
                }}
              >
                <span>{t.showPackageContents}</span>
              </button>
            )}

            {entry.isDir && !entry.isAppBundle && (
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  props.onTogglePin(entry);
                  props.onClose();
                }}
              >
                <span>{props.isPinned ? t.unpinFromQuickAccess : t.pinToQuickAccess}</span>
              </button>
            )}

            <div className="menu-sep" />

            {entry.extension.toLowerCase() === 'zip' && (
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  props.onExtractZip();
                  props.onClose();
                }}
              >
                <span>{t.extractAll}...</span>
              </button>
            )}

            <button
              type="button"
              className="menu-item"
              onClick={() => {
                props.onCompressZip();
                props.onClose();
              }}
            >
              <span>{t.compressToZip}</span>
            </button>

            <button
              type="button"
              className="menu-item"
              onClick={() => {
                props.onCopyPath();
                props.onClose();
              }}
            >
              <span>{t.copyPath}</span>
              <span className="menu-shortcut">Ctrl+Shift+C</span>
            </button>

            {expandedClassic && (
              <>
                <div className="menu-sep" />
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    props.onCut();
                    props.onClose();
                  }}
                >
                  <span>{t.cut}</span>
                  <span className="menu-shortcut">Ctrl+X</span>
                </button>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    props.onCopy();
                    props.onClose();
                  }}
                >
                  <span>{t.copy}</span>
                  <span className="menu-shortcut">Ctrl+C</span>
                </button>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    props.onDelete(false);
                    props.onClose();
                  }}
                >
                  <span>{t.deleteToTrash}</span>
                  <span className="menu-shortcut">Del</span>
                </button>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    props.onRename();
                    props.onClose();
                  }}
                >
                  <span>{t.rename}</span>
                  <span className="menu-shortcut">F2</span>
                </button>
              </>
            )}

            <div className="menu-sep" />

            <button
              type="button"
              className="menu-item"
              onClick={() => {
                props.onOpenTerminal();
                props.onClose();
              }}
            >
              <span>{t.openInTerminal}</span>
            </button>

            <button
              type="button"
              className="menu-item"
              onClick={() => {
                props.onRevealFinder();
                props.onClose();
              }}
            >
              <span>{t.revealInFinder}</span>
            </button>

            <button
              type="button"
              className="menu-item"
              onClick={() => {
                props.onOpenProperties();
                props.onClose();
              }}
            >
              <span>{t.properties}</span>
              <span className="menu-shortcut">Alt+Enter</span>
            </button>

            {!expandedClassic && (
              <>
                <div className="menu-sep" />
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => setExpandedClassic(true)}
                >
                  <span>{t.showMoreOptions}</span>
                  <span className="menu-shortcut">Shift+F10</span>
                </button>
              </>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div
      ref={menuRef}
      className="floating-menu"
      style={{
        left: clampedPos.left,
        top: clampedPos.top,
        maxHeight: 'calc(100vh - 16px)',
        overflowY: 'auto',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={`menu-item ${props.viewMode === 'details' ? 'active' : ''}`}
        onClick={() => {
          props.onSetViewMode('details');
          props.onClose();
        }}
      >
        <span>
          {props.viewMode === 'details' ? '• ' : ''}
          {t.view}: {t.viewLabels.details}
        </span>
      </button>
      <button
        type="button"
        className={`menu-item ${props.viewMode === 'large-icons' ? 'active' : ''}`}
        onClick={() => {
          props.onSetViewMode('large-icons');
          props.onClose();
        }}
      >
        <span>
          {props.viewMode === 'large-icons' ? '• ' : ''}
          {t.view}: {t.viewLabels['large-icons']}
        </span>
      </button>
      <div className="menu-sep" />
      {(
        [
          ['name', t.colName],
          ['modified', t.colDateModified],
          ['created', t.dateCreated],
          ['size', t.colSize],
          ['type', t.colType],
        ] as const
      ).map(([field, label]) => {
        const isCur = props.sortField === field;
        const dirArrow = isCur ? (props.sortDir === 'desc' ? ' ▼' : ' ▲') : '';
        return (
          <button
            key={field}
            type="button"
            className={`menu-item ${isCur ? 'active' : ''}`}
            onClick={() => {
              props.onSetSort(field);
              props.onClose();
            }}
          >
            <span>
              {isCur ? '• ' : ''}
              {t.sortByHeader}: {label}
              {dirArrow}
            </span>
          </button>
        );
      })}
      <div className="menu-sep" />
      <button
        type="button"
        className="menu-item"
        onClick={() => {
          props.onRefresh();
          props.onClose();
        }}
      >
        <span>{t.refresh.split(' (')[0]}</span>
        <span className="menu-shortcut">F5</span>
      </button>

      {!props.isSpecialRoute && (
        <>
          <div className="menu-sep" />
          <button
            type="button"
            className="menu-item"
            disabled={!props.clipboard}
            onClick={() => {
              props.onPaste();
              props.onClose();
            }}
          >
            <span>{t.paste}</span>
            <span className="menu-shortcut">Ctrl+V</span>
          </button>
          <button
            type="button"
            className="menu-item"
            disabled={!props.canUndo}
            onClick={() => {
              props.onUndo();
              props.onClose();
            }}
          >
            <span>{t.undo}</span>
            <span className="menu-shortcut">Ctrl+Z</span>
          </button>
          <div className="menu-sep" />
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onNewFolder();
              props.onClose();
            }}
          >
            <span className="menu-item-left">
              <FolderIcon size={15} /> {t.newFolder}
            </span>
            <span className="menu-shortcut">Ctrl+Shift+N</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onNewTextFile();
              props.onClose();
            }}
          >
            <span>{t.textDocItem}</span>
          </button>
          <div className="menu-sep" />
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onOpenTerminal();
              props.onClose();
            }}
          >
            <span>{t.openInTerminal}</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onOpenProperties();
              props.onClose();
            }}
          >
            <span>{t.properties}</span>
          </button>
        </>
      )}
    </div>
  );
};

/* ==================== 3. Windows Properties Modal (Alt+Enter — Fixed Stationary Dimensions!) ==================== */
export const PropertiesModal: React.FC<{
  language: UILanguage;
  targetPath: string;
  onClose: () => void;
  onRenamedOrUpdated: () => void;
}> = ({ language, targetPath, onClose, onRenamedOrUpdated }) => {
  const t = getStrings(language);
  const [tab, setTab] = useState<'general' | 'security'>('general');
  const [propsData, setPropsData] = useState<ItemProperties | null>(null);
  const [editName, setEditName] = useState('');
  const [readonlyVal, setReadonlyVal] = useState(false);
  const [hashes, setHashes] = useState<FileChecksums | null>(null);
  const [loadingHashes, setLoadingHashes] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    explorerApi
      .getProperties(targetPath)
      .then((res) => {
        setPropsData(res);
        setEditName(res.name);
        setReadonlyVal(res.isReadonly);
      })
      .catch((e) => setErrorMsg(String(e)));
  }, [targetPath]);

  const handleSave = async () => {
    if (!propsData) {
      onClose();
      return;
    }
    try {
      let currentPath = propsData.path;
      if (editName.trim() && editName.trim() !== propsData.name && propsData.path !== '/') {
        const renamed = await explorerApi.renameItem(propsData.path, editName.trim());
        currentPath = renamed.path;
      }
      if (readonlyVal !== propsData.isReadonly) {
        await explorerApi.setReadonly(currentPath, readonlyVal);
      }
      onRenamedOrUpdated();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const computeHashes = async () => {
    if (!propsData || propsData.isDir) return;
    setLoadingHashes(true);
    try {
      const res = await explorerApi.computeChecksums(propsData.path);
      setHashes(res);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setLoadingHashes(false);
    }
  };

  return (
    <DraggableDialogFrame
      title={propsData ? `${propsData.name} - ${t.propertiesSuffix}` : t.propertiesSuffix}
      width={456}
      height={488}
      onClose={onClose}
      tabs={[
        { id: 'general', label: t.tabGeneral },
        { id: 'security', label: t.tabPermissionsHash },
      ]}
      activeTab={tab}
      onSelectTab={(id) => setTab(id as 'general' | 'security')}
      footer={
        <>
          <button type="button" className="btn-primary" onClick={handleSave}>
            {t.okBtn}
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t.cancelBtn}
          </button>
        </>
      }
    >
      {errorMsg && <div style={{ color: '#ef4444', fontSize: 12 }}>{errorMsg}</div>}

      {!propsData ? (
        <div style={{ padding: 20, color: 'var(--text-muted)' }}>...</div>
      ) : tab === 'general' ? (
        <>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              paddingBottom: 10,
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            {propsData.isDir ? (
              <FolderIcon size={38} />
            ) : (
              <FileEntryIcon
                entry={{
                  name: propsData.name,
                  path: propsData.path,
                  parentPath: propsData.location,
                  isDir: propsData.isDir,
                  isSymlink: propsData.isSymlink,
                  isAppBundle: propsData.category === 'app',
                  isHidden: propsData.isHidden,
                  isReadonly: propsData.isReadonly,
                  extension: propsData.name.split('.').pop() || '',
                  kind: propsData.kind,
                  category: propsData.category,
                  size: propsData.sizeBytes,
                  inode: 0,
                  dev: 0,
                  modifiedMs: propsData.modifiedMs,
                  createdMs: propsData.createdMs,
                  accessedMs: propsData.accessedMs,
                  permissions: propsData.permissions,
                  modeOctal: propsData.modeOctal,
                }}
                size={38}
              />
            )}
            <input
              className="inline-rename-input"
              style={{ maxWidth: 'none', flex: 1, height: 28 }}
              value={editName}
              disabled={propsData.path === '/'}
              onChange={(e) => setEditName(e.target.value)}
            />
          </div>

          <div className="kv-row">
            <span className="kv-key">{t.colType}:</span>
            <span className="kv-val">{translateKind(propsData.kind, language)}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">{t.colLocation}:</span>
            <span className="kv-val mono-meta">{propsData.location}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">{t.colSize}:</span>
            <span className="kv-val mono-meta">
              {formatBytes(propsData.sizeBytes)} ({propsData.sizeBytes.toLocaleString()} B)
            </span>
          </div>
          <div className="kv-row">
            <span className="kv-key">{t.sizeOnDisk}:</span>
            <span className="kv-val mono-meta">
              {formatBytes(propsData.sizeOnDiskBytes)} ({propsData.sizeOnDiskBytes.toLocaleString()} B)
            </span>
          </div>

          {propsData.isDir && (
            <div className="kv-row">
              <span className="kv-key">{t.folders}:</span>
              <span className="kv-val">
                {t.containsCounts(propsData.fileCount, propsData.folderCount)}
              </span>
            </div>
          )}

          <div className="menu-sep" />

          <div className="kv-row">
            <span className="kv-key">{t.createdLabel}:</span>
            <span className="kv-val mono-meta">{formatDateTime(propsData.createdMs)}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">{t.modifiedLabel}:</span>
            <span className="kv-val mono-meta">{formatDateTime(propsData.modifiedMs)}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">{t.accessedLabel}:</span>
            <span className="kv-val mono-meta">{formatDateTime(propsData.accessedMs)}</span>
          </div>

          <div className="menu-sep" />

          <div className="kv-row" style={{ alignItems: 'center' }}>
            <span className="kv-key">{t.attributesLabel}:</span>
            <div style={{ display: 'flex', gap: 14 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <input
                  type="checkbox"
                  checked={readonlyVal}
                  onChange={(e) => setReadonlyVal(e.target.checked)}
                />
                {t.readonlyAttr}
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, opacity: 0.7 }}>
                <input type="checkbox" checked={propsData.isHidden} readOnly />
                {t.hiddenAttr}
              </label>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="kv-row">
            <span className="kv-key">{t.colPermissions}:</span>
            <span className="kv-val mono-meta">{propsData.permissions}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">Octal:</span>
            <span className="kv-val mono-meta">{propsData.modeOctal}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">{t.colLocation}:</span>
            <span className="kv-val mono-meta">{propsData.path}</span>
          </div>

          {!propsData.isDir && (
            <>
              <div className="menu-sep" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>SHA-256 / MD5 (Rust)</strong>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={loadingHashes}
                  onClick={computeHashes}
                >
                  {loadingHashes ? '...' : t.calcHashesBtn}
                </button>
              </div>
              {hashes && (
                <div className="preview-code-box" style={{ fontSize: 11, maxHeight: 165 }}>
                  <div><strong>MD5:</strong> {hashes.md5}</div>
                  <div style={{ marginTop: 6 }}><strong>SHA-1:</strong> {hashes.sha1}</div>
                  <div style={{ marginTop: 6 }}><strong>SHA-256:</strong> {hashes.sha256}</div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </DraggableDialogFrame>
  );
};

/* ==================== 4. Conflict Resolution Modal ==================== */
export const ConflictModal: React.FC<{
  language: UILanguage;
  conflicts: ConflictInfo[];
  contextMode?: 'transfer' | 'extract-zip' | 'undo-move' | 'redo-move';
  onResolve: (strategy: ConflictStrategy) => void;
  onCancel: () => void;
}> = ({ language, conflicts, contextMode = 'transfer', onResolve, onCancel }) => {
  const t = getStrings(language);
  const zh = isChineseLanguage(language);
  const isExtract = contextMode === 'extract-zip';
  const firstName = conflicts[0]?.name || '';
  const hasExisting = conflicts.some((c) => c.conflictKind !== 'intraBatch');
  const hasIntraBatch = conflicts.some((c) => c.conflictKind === 'intraBatch');
  const isPureIntraBatch = hasIntraBatch && !hasExisting;

  const dialogTitle = isPureIntraBatch
    ? isExtract
      ? zh
        ? '压缩包内包含同名条目'
        : 'Duplicate Entries in ZIP Archive'
      : zh
      ? '选中的来源项目中存在同名项'
      : 'Duplicate Names in Selection'
    : hasIntraBatch && hasExisting
    ? zh
      ? '替换或跳过同名冲突'
      : 'Resolve Duplicate Name Conflicts'
    : t.conflictTitle;

  const dialogDesc = isPureIntraBatch
    ? isExtract
      ? zh
        ? `当前压缩包内包含 ${conflicts.length} 处同名条目（如“${firstName}”），无法以相同名称提取到同一目标目录：`
        : `The ZIP archive contains ${conflicts.length} duplicate entry name(s) (e.g. "${firstName}") targeting the same folder:`
      : zh
      ? `当前选中的不同目录项目中包含 ${conflicts.length} 处同名冲突（如“${firstName}”），无法以相同名称写入同一目标目录：`
      : `The selected items from different folders contain ${conflicts.length} duplicate name(s) (e.g. "${firstName}") targeting the same folder:`
    : hasIntraBatch && hasExisting
    ? isExtract
      ? zh
        ? `目标目录已有同名项目，且压缩包内也包含同名条目（共 ${conflicts.length} 处冲突，如“${firstName}”）：`
        : `Both the destination folder and the ZIP archive contain matching names (${conflicts.length} conflicts, e.g. "${firstName}"):`
      : zh
      ? `目标目录已有同名项目，且当前选中批次内也包含同名来源项（共 ${conflicts.length} 处冲突，如“${firstName}”）：`
      : `Both the destination folder and your selection contain matching names (${conflicts.length} conflicts, e.g. "${firstName}"):`
    : t.conflictDesc(conflicts.length, firstName);

  const replaceTitle = isPureIntraBatch
    ? isExtract
      ? zh
        ? '仅保留压缩包中后一个同名条目'
        : 'Extract only the later entry in archive'
      : zh
      ? '仅保留批次中后一个同名项'
      : 'Use the later item in selection'
    : t.conflictReplace;
  const replaceSub = isPureIntraBatch
    ? isExtract
      ? zh
        ? '跳过前一个同名条目，仅将压缩包中靠后的同名文件写入目标目录'
        : 'Skip the earlier duplicate archive entry and extract only the later one'
      : zh
      ? '跳过前一个同名来源项，仅将靠后的同名项目写入目标目录'
      : 'Skip the earlier duplicate source item and write only the later one'
    : isExtract
    ? zh
      ? '用压缩包内的文件替换目标中的同名文件'
      : 'Overwrite existing items in the destination with files from the ZIP archive'
    : t.conflictReplaceSub;

  const skipTitle = isPureIntraBatch
    ? isExtract
      ? zh
        ? '跳过后续重复的同名条目'
        : 'Skip subsequent duplicate entries'
      : zh
      ? '跳过后续重复的同名项'
      : 'Skip subsequent duplicate items'
    : t.conflictSkip;
  const skipSub = isPureIntraBatch
    ? isExtract
      ? zh
        ? '保留压缩包中的第一个条目，跳过其余重名条目'
        : 'Extract the first archive entry and skip subsequent entries sharing the same name'
      : zh
      ? '保留批次中的第一个项目，跳过其余重名的来源项'
      : 'Keep the first source item and skip subsequent items sharing the same name'
    : t.conflictSkipSub;

  const keepBothTitle = isPureIntraBatch
    ? zh
      ? '保留全部项目（自动重命名副本）'
      : 'Keep all items (auto-rename copies)'
    : t.conflictKeepBoth;
  const keepBothSub = isPureIntraBatch
    ? isExtract
      ? zh
        ? '自动为重名条目添加“ - Copy”后缀，完整提取压缩包内的所有文件'
        : 'Append " - Copy" suffixes so all entries in the archive are extracted'
      : zh
      ? '自动为重名项添加“ - Copy”后缀，完整保留所有选中的来源文件'
      : 'Append " - Copy" suffixes so all selected source items are preserved'
    : isExtract
    ? zh
      ? '保留目标位置原有文件，并为解压出的同名文件自动生成“ - Copy”副本'
      : 'Keep existing destination files and extract incoming conflicts with " - Copy" suffixes'
    : t.conflictKeepBothSub;

  return (
    <DraggableDialogFrame
      title={dialogTitle}
      width={468}
      onClose={onCancel}
      footer={
        <button type="button" className="btn-secondary" onClick={onCancel}>
          {t.cancelBtn}
        </button>
      }
    >
      <div>{dialogDesc}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
        <button
          type="button"
          className="skin-option-card"
          onClick={() => onResolve('replace')}
        >
          <div>
            <strong>{replaceTitle}</strong>
            <div className="card-meta-sub">{replaceSub}</div>
          </div>
        </button>
        <button
          type="button"
          className="skin-option-card"
          onClick={() => onResolve('skip')}
        >
          <div>
            <strong>{skipTitle}</strong>
            <div className="card-meta-sub">{skipSub}</div>
          </div>
        </button>
        <button
          type="button"
          className="skin-option-card"
          onClick={() => onResolve('keepBoth')}
        >
          <div>
            <strong>{keepBothTitle}</strong>
            <div className="card-meta-sub">{keepBothSub}</div>
          </div>
        </button>
      </div>
    </DraggableDialogFrame>
  );
};

/* ==================== 5. ZIP Extract All Wizard Modal ==================== */
export const ExtractZipModal: React.FC<{
  language: UILanguage;
  zipEntry: FileEntry;
  onConfirm: (destDir: string, openWhenComplete: boolean) => void;
  onClose: () => void;
}> = ({ language, zipEntry, onConfirm, onClose }) => {
  const t = getStrings(language);
  const defaultDir = `${zipEntry.parentPath}/${zipEntry.name.replace(/\.zip$/i, '')}`;
  const [dest, setDest] = useState(defaultDir);
  const [openAfter, setOpenAfter] = useState(true);

  return (
    <DraggableDialogFrame
      title={t.extractTitle}
      width={460}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn-primary"
            onClick={() => onConfirm(dest, openAfter)}
          >
            {t.extractBtn}
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t.cancelBtn}
          </button>
        </>
      }
    >
      <div>{t.extractDesc}</div>
      <input
        className="inline-rename-input"
        style={{ maxWidth: 'none', width: '100%', height: 30, fontFamily: 'var(--font-mono)' }}
        value={dest}
        onChange={(e) => setDest(e.target.value)}
      />
      <label style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 4 }}>
        <input
          type="checkbox"
          checked={openAfter}
          onChange={(e) => setOpenAfter(e.target.checked)}
        />
        {t.extractShowWhenComplete}
      </label>
    </DraggableDialogFrame>
  );
};

/* ==================== 6. Safety Confirmation Modal (e.g. Undo Modified / Replaced Item) ==================== */
export const ConfirmActionModal: React.FC<{
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ title, message, confirmLabel, cancelLabel, onConfirm, onCancel }) => {
  return (
    <DraggableDialogFrame
      title={title}
      width={440}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn-primary" onClick={onConfirm}>
            {confirmLabel}
          </button>
          <button type="button" className="btn-secondary" onClick={onCancel}>
            {cancelLabel}
          </button>
        </>
      }
    >
      <div style={{ lineHeight: 1.55, fontSize: 13 }}>{message}</div>
    </DraggableDialogFrame>
  );
};

/* ==================== 7. GitHub Release Check & Auto-Update Modal ==================== */
export const UpdateCenterModal: React.FC<{
  language: UILanguage;
  onNotify: (msg: string) => void;
  onClose: () => void;
}> = ({ language, onNotify, onClose }) => {
  const t = getStrings(language);
  const zh = isChineseLanguage(language);

  const [phase, setPhase] = useState<
    | 'checking'
    | 'up_to_date'
    | 'downloading'
    | 'installed_relaunching'
    | 'saved_to_downloads'
    | 'no_compatible_asset'
    | 'query_error'
    | 'download_error'
  >('checking');

  const [checkData, setCheckData] = useState<UpdateCheckResult | null>(null);
  const [progress, setProgress] = useState<UpdateProgressPayload | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [installedPath, setInstalledPath] = useState<string>('');
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    let unlistenFn: (() => void) | null = null;
    if (isTauriRuntime()) {
      listen<UpdateProgressPayload>('explorer://update-progress', (ev) => {
        if (mountedRef.current) {
          setProgress(ev.payload);
        }
      })
        .then((fn) => {
          unlistenFn = fn;
        })
        .catch(() => {
          // ignore
        });
    }
    return () => {
      mountedRef.current = false;
      if (unlistenFn) unlistenFn();
    };
  }, []);

  const startAutoDownload = useCallback(async (info: UpdateCheckResult) => {
    if (!info.assetName || !info.assetDownloadUrl) {
      setPhase('no_compatible_asset');
      return;
    }
    setPhase('downloading');
    setErrorMessage('');
    setProgress({
      stage: 'downloading',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: info.assetSize ?? null,
    });
    try {
      const res = await explorerApi.installGithubUpdate({
        assetName: info.assetName,
        assetUrl: info.assetDownloadUrl,
        assetSize: info.assetSize,
        sha256sumsUrl: info.sha256sumsUrl,
        targetVersion: info.latestVersion || info.currentVersion,
      });
      if (!mountedRef.current) return;
      setInstalledPath(res.installedPath);
      if (res.action === 'relaunching') {
        setPhase('installed_relaunching');
      } else {
        setPhase('saved_to_downloads');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setPhase('download_error');
    }
  }, []);

  const runCheck = useCallback(async () => {
    setPhase('checking');
    setErrorMessage('');
    setProgress(null);
    try {
      const res = await explorerApi.checkGithubUpdate();
      if (!mountedRef.current) return;
      setCheckData(res);
      if (res.status === 'network_error') {
        setErrorMessage(res.errorDetail || 'Network connection failed');
        setPhase('query_error');
      } else if (res.status === 'update_available') {
        // Automatically download & install as soon as a compatible newer release is found
        void startAutoDownload(res);
      } else if (res.status === 'no_compatible_asset') {
        setPhase('no_compatible_asset');
      } else {
        setPhase('up_to_date');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setPhase('query_error');
    }
  }, [startAutoDownload]);

  useEffect(() => {
    void runCheck();
  }, [runCheck]);

  const releasesUrl = checkData?.htmlUrl || 'https://github.com/xmicroshell/MacExplorer/releases';

  const openReleasesInBrowser = () => {
    if (isTauriRuntime()) {
      void explorerApi.openExternalUrl(releasesUrl);
    } else {
      window.open(releasesUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const renderProgressStageLabel = () => {
    const st = progress?.stage || 'downloading';
    if (st === 'verifying') {
      return zh ? '正在校验安装包 SHA-256 完整性…' : 'Verifying SHA-256 package integrity…';
    }
    if (st === 'extracting') {
      return zh ? '正在解压新版本应用包…' : 'Extracting new application bundle…';
    }
    if (st === 'installing') {
      return zh ? '正在替换安装新版本…' : 'Installing update…';
    }
    return zh ? '发现新版本，正在自动从 GitHub 下载更新包…' : 'New version found — downloading update from GitHub…';
  };

  const pctValue =
    progress?.percent != null ? Math.max(2, Math.min(100, Math.round(progress.percent))) : 25;

  const isBusy = phase === 'checking' || phase === 'downloading' || phase === 'installed_relaunching';

  return (
    <DraggableDialogFrame
      title={zh ? '检查更新 (GitHub Release)' : 'Check for Updates (GitHub Release)'}
      width={500}
      onClose={() => {
        if (!isBusy) onClose();
      }}
      footer={
        <>
          <button
            type="button"
            className="btn-secondary"
            style={{ marginRight: 'auto' }}
            onClick={openReleasesInBrowser}
          >
            {zh ? '打开 GitHub Releases 页面' : 'Open GitHub Releases'}
          </button>

          {(phase === 'query_error' || phase === 'up_to_date' || phase === 'no_compatible_asset') && (
            <button type="button" className="btn-secondary" onClick={() => void runCheck()}>
              ↻ {zh ? '重新检查' : 'Retry Check'}
            </button>
          )}

          {phase === 'download_error' && checkData && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => void startAutoDownload(checkData)}
            >
              ↻ {zh ? '重试下载与更新' : 'Retry Download'}
            </button>
          )}

          <button type="button" className="btn-primary" disabled={isBusy} onClick={onClose}>
            {t.okBtn}
          </button>
        </>
      }
    >
      {phase === 'checking' && (
        <div style={{ padding: '16px 4px', lineHeight: 1.6 }}>
          <div style={{ fontWeight: 600, fontSize: 13.5 }}>
            {zh ? '正在查询 GitHub 最新版本信息…' : 'Checking GitHub Releases for updates…'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
            {zh
              ? '正在匹配适合当前系统环境与芯片架构的安装包，请稍候…'
              : 'Looking for a release package matching your OS and CPU architecture…'}
          </div>
        </div>
      )}

      {phase === 'up_to_date' && checkData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '8px 2px' }}>
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(34, 197, 94, 0.10)',
              border: '1px solid rgba(34, 197, 94, 0.35)',
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>
              ✓{' '}
              {zh
                ? `当前已是最新版本 (v${checkData.currentVersion})`
                : `MacExplorer is up to date (v${checkData.currentVersion})`}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              {zh
                ? `当前系统环境：${checkData.systemOs} (${checkData.systemArch})`
                : `Current environment: ${checkData.systemOs} (${checkData.systemArch})`}
            </div>
          </div>
        </div>
      )}

      {phase === 'downloading' && checkData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 13.5 }}>
            {zh
              ? `发现新版本 v${checkData.latestVersion}（当前 v${checkData.currentVersion}）`
              : `Update Available: v${checkData.latestVersion} (Current: v${checkData.currentVersion})`}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            {renderProgressStageLabel()}
          </div>
          <div className="drive-capacity-track" style={{ height: 10 }}>
            <div
              className="drive-capacity-fill"
              style={{ width: `${pctValue}%`, transition: 'width 0.18s ease' }}
            />
          </div>
          <div
            className="mono-meta"
            style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}
          >
            <span>{checkData.assetName}</span>
            <span>
              {formatBytes(progress?.downloadedBytes || 0)}
              {progress?.totalBytes ? ` / ${formatBytes(progress.totalBytes)}` : ''}{' '}
              {progress?.percent != null ? `(${Math.round(progress.percent)}%)` : ''}
            </span>
          </div>
          {checkData.releaseNotes && (
            <div className="preview-code-box" style={{ maxHeight: 150, fontSize: 11.5 }}>
              {checkData.releaseNotes}
            </div>
          )}
        </div>
      )}

      {phase === 'installed_relaunching' && (
        <div
          style={{
            padding: '14px',
            borderRadius: 'var(--radius-md)',
            background: 'rgba(34, 197, 94, 0.12)',
            border: '1px solid rgba(34, 197, 94, 0.38)',
            lineHeight: 1.6,
          }}
        >
          <div style={{ fontWeight: 600, fontSize: 13.5 }}>
            ✓{' '}
            {zh
              ? `新版本 v${checkData?.latestVersion || ''} 安装就绪，正在自动重启 MacExplorer…`
              : `Version v${checkData?.latestVersion || ''} is ready — restarting MacExplorer…`}
          </div>
          <div className="mono-meta" style={{ marginTop: 4, fontSize: 11.5 }}>
            {installedPath}
          </div>
        </div>
      )}

      {phase === 'saved_to_downloads' && (
        <div
          style={{
            padding: '14px',
            borderRadius: 'var(--radius-md)',
            background: 'rgba(0, 120, 212, 0.10)',
            border: '1px solid var(--accent)',
            lineHeight: 1.6,
          }}
        >
          <div style={{ fontWeight: 600, fontSize: 13.5 }}>
            ✓{' '}
            {zh
              ? `新版本安装包已下载至本地并打开所在目录`
              : `Update package downloaded to your Downloads folder`}
          </div>
          <div className="mono-meta" style={{ marginTop: 6, fontSize: 11.5, wordBreak: 'break-all' }}>
            {installedPath}
          </div>
        </div>
      )}

      {phase === 'no_compatible_asset' && checkData && (
        <div style={{ lineHeight: 1.6, fontSize: 12.5 }}>
          <div style={{ fontWeight: 600 }}>
            {zh
              ? `检测到新版本 v${checkData.latestVersion}，但暂未找到匹配当前系统 (${checkData.systemOs}/${checkData.systemArch}) 的自动更新包。`
              : `Found v${checkData.latestVersion}, but no auto-update package matched ${checkData.systemOs}/${checkData.systemArch}.`}
          </div>
          <div style={{ color: 'var(--text-muted)', marginTop: 6 }}>
            {zh
              ? '请点击下方「打开 GitHub Releases 页面」手动查看与下载。'
              : 'Click "Open GitHub Releases" below to download manually.'}
          </div>
        </div>
      )}

      {(phase === 'query_error' || phase === 'download_error') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(245, 158, 11, 0.12)',
              border: '1px solid rgba(245, 158, 11, 0.45)',
              lineHeight: 1.6,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>
              ⚠{' '}
              {phase === 'query_error'
                ? zh
                  ? '查询 GitHub Release 更新失败'
                  : 'Unable to Reach GitHub Releases API'
                : zh
                ? '从 GitHub 下载更新包失败或连接中断'
                : 'Update Package Download Interrupted'}
            </div>
            <div style={{ fontSize: 12.5, marginTop: 6, color: 'var(--text-secondary)' }}>
              {zh
                ? '当前网络访问 GitHub 不稳定（国内网络直连 GitHub API 或 Release 下载节点时常出现连接超时、TLS 重置或限速中断）。建议开启或检查系统网络代理（已自动兼容 macOS 系统代理与 HTTPS_PROXY）后点击「重试」，或前往 GitHub Releases 页面手动下载。'
                : 'GitHub API or release CDN could not be reached reliably (timeouts or connection resets are common on restricted networks). Please verify your network or system proxy and click Retry, or open the GitHub Releases page manually.'}
            </div>
          </div>

          {errorMessage && (
            <div className="preview-code-box" style={{ fontSize: 11, maxHeight: 88 }}>
              {errorMessage}
            </div>
          )}

          {phase === 'download_error' && checkData?.assetDownloadUrl && (
            <button
              type="button"
              className="btn-secondary"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => {
                navigator.clipboard?.writeText(checkData.assetDownloadUrl!);
                onNotify(
                  zh
                    ? '已复制更新包直链到剪贴板'
                    : 'Copied direct release asset URL to clipboard'
                );
              }}
            >
              {zh ? '复制更新包下载直链' : 'Copy Direct Asset Download URL'}
            </button>
          )}
        </div>
      )}
    </DraggableDialogFrame>
  );
};

/* ==================== 8. Close Window / Last Open Tab Confirmation Modal ==================== */
export const CloseLastTabConfirmModal: React.FC<{
  trigger: 'window' | 'last-tab';
  prefs: ExplorerPreferences;
  onConfirmHideWindow: (rememberChoice: boolean) => void;
  onConfirmQuit: (rememberChoice: boolean) => void;
  onCancel: () => void;
}> = ({ trigger, prefs, onConfirmHideWindow, onConfirmQuit, onCancel }) => {
  const t = getStrings(prefs.language);
  const [rememberChoice, setRememberChoice] = useState(false);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const defaultIsHide = (prefs.closeWindowAction || 'hide') !== 'quit';

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      primaryBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const dialogTitle = trigger === 'window' ? t.closeWindowTitle : t.closeLastTabTitle;
  const dialogMessage =
    trigger === 'window' ? t.closeWindowPromptMessage : t.closeLastTabMessage;

  return (
    <DraggableDialogFrame
      title={dialogTitle}
      width={488}
      onClose={onCancel}
      footer={
        <>
          <button
            id="btn-close-modal-hide"
            ref={defaultIsHide ? primaryBtnRef : undefined}
            type="button"
            className={defaultIsHide ? 'btn-primary' : 'btn-secondary'}
            onClick={() => onConfirmHideWindow(rememberChoice)}
          >
            {t.hideWindowKeepRunningBtn}
          </button>
          <button
            id="btn-close-modal-quit"
            ref={!defaultIsHide ? primaryBtnRef : undefined}
            type="button"
            className={!defaultIsHide ? 'btn-primary' : 'btn-secondary'}
            onClick={() => onConfirmQuit(rememberChoice)}
          >
            {t.quitAppBtn}
          </button>
          <button
            id="btn-close-modal-cancel"
            type="button"
            className="btn-secondary"
            onClick={onCancel}
          >
            {t.cancelBtn}
          </button>
        </>
      }
    >
      <div style={{ lineHeight: 1.6, fontSize: 13 }}>{dialogMessage}</div>
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginTop: 6,
          padding: '8px 10px',
          borderRadius: 'var(--radius-sm)',
          background: 'var(--bg-input)',
          border: '1px solid var(--border-subtle)',
          fontSize: 12.5,
          cursor: 'pointer',
        }}
      >
        <input
          id="chk-close-modal-remember"
          type="checkbox"
          checked={rememberChoice}
          onChange={(e) => {
            setRememberChoice(e.target.checked);
          }}
        />
        <span>{t.closeLastTabDontAskAgain}</span>
      </label>
    </DraggableDialogFrame>
  );
};

/* ==================== 9. Quick Look Floating Preview Modal (Linux & Web Fallback) ==================== */
export const QuickLookModal: React.FC<{
  language: UILanguage;
  entry: FileEntry;
  refreshVersion: number;
  onStepSelection: (delta: -1 | 1) => void;
  onOpenItem: (entry: FileEntry) => void;
  onClose: () => void;
}> = ({ language, entry, refreshVersion, onStepSelection, onOpenItem, onClose }) => {
  const t = getStrings(language);
  const zh = isChineseLanguage(language);
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    explorerApi
      .previewFile(entry.path)
      .then((res) => {
        if (!cancelled) {
          setPreview(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreview(null);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [entry.path, refreshVersion]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.code === 'Space') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        onStepSelection(1);
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        onStepSelection(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose, onStepSelection]);

  const rawUrl = getRawFileUrl(entry.path, entryCacheKey(entry, refreshVersion));

  return (
    <DraggableDialogFrame
      title={entry.name}
      width={720}
      height={540}
      onClose={onClose}
      footer={
        <>
          <div style={{ marginRight: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className="btn-secondary"
              title={zh ? '上一个项目 (↑)' : 'Previous item (↑)'}
              onClick={() => onStepSelection(-1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="btn-secondary"
              title={zh ? '下一个项目 (↓)' : 'Next item (↓)'}
              onClick={() => onStepSelection(1)}
            >
              ↓
            </button>
            <span className="mono-meta" style={{ marginLeft: 6 }}>
              {translateKind(entry.kind, language)}
              {!entry.isDir ? ` • ${formatBytes(entry.size)}` : ''}
            </span>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              onClose();
              onOpenItem(entry);
            }}
          >
            {t.open}
          </button>
          <button type="button" className="btn-primary" onClick={onClose}>
            {zh ? '关闭 (Space)' : 'Close (Space)'}
          </button>
        </>
      }
    >
      {loading ? (
        <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
          {t.loadingPreview}
        </div>
      ) : preview?.previewType === 'image' ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 340,
          }}
        >
          <img
            src={rawUrl}
            alt={entry.name}
            style={{
              maxWidth: '100%',
              maxHeight: 400,
              objectFit: 'contain',
              borderRadius: 'var(--radius-md)',
            }}
          />
        </div>
      ) : preview?.previewType === 'video' ? (
        <video
          src={rawUrl}
          controls
          autoPlay
          style={{ width: '100%', maxHeight: 400, borderRadius: 'var(--radius-md)' }}
        />
      ) : preview?.previewType === 'audio' ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 18,
            minHeight: 280,
          }}
        >
          <FileEntryIcon entry={entry} size={72} />
          <div style={{ fontWeight: 600, fontSize: 15 }}>{entry.name}</div>
          <audio src={rawUrl} controls autoPlay style={{ width: '80%' }} />
        </div>
      ) : preview?.previewType === 'pdf' ? (
        <iframe
          src={rawUrl}
          title={entry.name}
          style={{
            width: '100%',
            height: 410,
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
          }}
        />
      ) : preview?.previewType === 'text' && preview.textContent != null ? (
        <pre
          className="preview-code-box"
          style={{ margin: 0, flex: 1, maxHeight: 'none', minHeight: 360 }}
        >
          {preview.textContent}
        </pre>
      ) : preview?.previewType === 'archive' && preview.archiveEntries ? (
        <div className="preview-code-box" style={{ margin: 0, flex: 1, maxHeight: 'none' }}>
          {preview.archiveEntries.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      ) : preview?.previewType === 'hex' && preview.hexDump ? (
        <pre
          className="preview-code-box"
          style={{ margin: 0, flex: 1, maxHeight: 'none', minHeight: 360 }}
        >
          {preview.hexDump}
        </pre>
      ) : (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            minHeight: 300,
          }}
        >
          <FileEntryIcon entry={entry} size={80} />
          <div style={{ fontWeight: 600, fontSize: 16 }}>{entry.name}</div>
          <div className="mono-meta">
            {translateKind(entry.kind, language)}
            {preview?.childCount != null
              ? ` • ${t.containsImmediateItems(preview.childCount)}`
              : !entry.isDir
              ? ` • ${formatBytes(entry.size)}`
              : ''}
          </div>
          <div className="mono-meta">
            {t.colDateModified}: {formatDateTime(entry.modifiedMs)}
          </div>
        </div>
      )}
    </DraggableDialogFrame>
  );
};
