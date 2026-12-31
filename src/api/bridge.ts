import { convertFileSrc, invoke as tauriInvoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type {
  BatchUndoCheck,
  ConflictStrategy,
  CopyRedoItem,
  CopyUndoItem,
  CreateUndoCheck,
  DefaultFileViewerStatus,
  DirectoryListing,
  DriveInfo,
  ExtractZipResult,
  FileChecksums,
  FileEntry,
  FilePreview,
  FsChangeEvent,
  ItemProperties,
  RedoCopyBatchResult,
  RevealBatch,
  SubfolderItem,
  SystemOverview,
  TerminalAppInfo,
  TextDocumentPayload,
  TransferResult,
  TransferredPair,
  TrashResult,
  UndoCopyBatchResult,
  UndoTargetSnapshot,
  UpdateCheckResult,
  UpdateInstallResult,
} from './types';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function callBackend<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
  if (isTauriRuntime()) {
    return tauriInvoke<T>(cmd, args);
  }
  const serialized = JSON.stringify(args);
  const usePost = cmd === 'save_text_file' || serialized.length > 1400;
  const res = usePost
    ? await fetch(`/api/invoke/${cmd}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: serialized,
        cache: 'no-store',
      })
    : await fetch(`/api/invoke/${cmd}?p=${encodeURIComponent(serialized)}`, {
        method: 'GET',
        cache: 'no-store',
      });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Command ${cmd} failed (${res.status}): ${text.slice(0, 120)}`);
  }
  if (!res.ok) {
    const errObj = data as { error?: string } | null;
    throw new Error(errObj?.error || `Command ${cmd} failed (${res.status})`);
  }
  return data as T;
}

export function entryCacheKey(entry: FileEntry, refreshVersion = 0): string {
  return `${entry.inode}_${entry.dev}_${entry.size}_${entry.modifiedMs ?? 'n'}_${refreshVersion}`;
}

export function getRawFileUrl(filePath: string, cacheBust?: string | number): string {
  const base = isTauriRuntime()
    ? convertFileSrc(filePath)
    : `/api/raw?path=${encodeURIComponent(filePath)}`;
  if (cacheBust === undefined || cacheBust === '') {
    return base;
  }
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}v=${encodeURIComponent(String(cacheBust))}`;
}

export function subscribeFsChanges(onChanged: (paths: string[]) => void): () => void {
  let disposed = false;

  if (isTauriRuntime()) {
    let unlistenFn: (() => void) | null = null;
    listen<FsChangeEvent>('explorer://fs-changed', (ev) => {
      if (!disposed && ev.payload?.paths?.length) {
        onChanged(ev.payload.paths);
      }
    })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlistenFn = fn;
        }
      })
      .catch(() => {
        // ignore
      });

    return () => {
      disposed = true;
      if (unlistenFn) unlistenFn();
    };
  }

  // Web preview fallback: zero-CPU server long-polling against /api/wait-fs-change
  let abortCtrl: AbortController | null = null;
  void (async () => {
    while (!disposed) {
      abortCtrl = new AbortController();
      try {
        const res = await fetch('/api/wait-fs-change', {
          method: 'GET',
          cache: 'no-store',
          signal: abortCtrl.signal,
        });
        if (disposed) break;
        if (res.ok) {
          const data = (await res.json()) as { paths?: string[] };
          if (!disposed && Array.isArray(data.paths) && data.paths.length > 0) {
            onChanged(data.paths);
          }
        } else {
          await new Promise((r) => setTimeout(r, 1500));
        }
      } catch {
        if (disposed) break;
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  })();

  return () => {
    disposed = true;
    abortCtrl?.abort();
  };
}

export const explorerApi = {
  getSystemOverview: () => callBackend<SystemOverview>('get_system_overview'),
  listDrives: () => callBackend<DriveInfo[]>('list_drives'),
  listDirectory: (path: string, includeHidden: boolean) =>
    callBackend<DirectoryListing>('list_directory', { path, includeHidden }),
  listSubfolders: (path: string, includeHidden: boolean) =>
    callBackend<SubfolderItem[]>('list_subfolders', { path, includeHidden }),
  statEntry: (path: string) => callBackend<FileEntry>('stat_entry', { path }),
  findExistingAncestor: (path: string) =>
    callBackend<string>('find_existing_ancestor', { path }),
  snapshotUndoTarget: (path: string) =>
    callBackend<UndoTargetSnapshot>('snapshot_undo_target', { path }),
  checkUndoTargets: (targets: UndoTargetSnapshot[]) =>
    callBackend<BatchUndoCheck>('check_undo_targets', { targets }),
  undoCopyBatch: (items: CopyUndoItem[]) =>
    callBackend<UndoCopyBatchResult>('undo_copy_batch', { items }),
  redoCopyBatch: (items: CopyRedoItem[]) =>
    callBackend<RedoCopyBatchResult>('redo_copy_batch', { items }),
  restoreUndoBackups: (backupIds: string[]) =>
    callBackend<string[]>('restore_undo_backups', { backupIds }),
  createFolder: (parentDir: string, baseName?: string) =>
    callBackend<FileEntry>('create_folder', { parentDir, baseName }),
  createFile: (parentDir: string, fileName: string, initialContent?: string) =>
    callBackend<FileEntry>('create_file', { parentDir, fileName, initialContent }),
  renameItem: (sourcePath: string, newName: string) =>
    callBackend<FileEntry>('rename_item', { sourcePath, newName }),
  transferItems: (
    sources: string[],
    destDir: string,
    isMove: boolean,
    strategy: ConflictStrategy = 'ask'
  ) =>
    callBackend<TransferResult>('transfer_items', {
      sources,
      destDir,
      isMove,
      strategy,
    }),
  transferPairs: (
    pairs: TransferredPair[],
    isMove: boolean,
    strategy: ConflictStrategy = 'ask'
  ) =>
    callBackend<TransferResult>('transfer_pairs', {
      pairs,
      isMove,
      strategy,
    }),
  checkUndoCreate: (params: {
    path: string;
    expectedInode: number;
    expectedDev: number;
    expectedIsDir: boolean;
    expectedSize: number;
    expectedModifiedMs: number | null;
  }) => callBackend<CreateUndoCheck>('check_undo_create', params),
  trashItems: (paths: string[], permanent = false) =>
    callBackend<TrashResult>('trash_items', { paths, permanent }),
  listTrash: () => callBackend<FileEntry[]>('list_trash'),
  restoreTrashItems: (trashIds: string[]) =>
    callBackend<TransferredPair[]>('restore_trash_items', { trashIds }),
  emptyTrash: () => callBackend<{ deletedCount: number }>('empty_trash'),
  setReadonly: (path: string, readonly: boolean) =>
    callBackend<FileEntry>('set_readonly', { path, readonly }),
  previewFile: (path: string) => callBackend<FilePreview>('preview_file', { path }),
  readTextFile: (path: string) => callBackend<TextDocumentPayload>('read_text_file', { path }),
  saveTextFile: (path: string, content: string, lineEnding?: string) =>
    callBackend<FileEntry>('save_text_file', { path, content, lineEnding }),
  watchDirectories: (paths: string[]) =>
    callBackend<{ ok: boolean }>('watch_directories', { paths }),
  getProperties: (path: string) => callBackend<ItemProperties>('get_properties', { path }),
  computeChecksums: (path: string) => callBackend<FileChecksums>('compute_checksums', { path }),
  compressToZip: (sources: string[], destZip?: string) =>
    callBackend<FileEntry>('compress_to_zip', { sources, destZip }),
  extractZip: (zipPath: string, destDir?: string, strategy: ConflictStrategy = 'ask') =>
    callBackend<ExtractZipResult>('extract_zip', { zipPath, destDir, strategy }),
  searchFiles: (params: {
    rootPath: string;
    query: string;
    recursive: boolean;
    includeHidden: boolean;
    categoryFilter?: string;
    maxResults?: number;
  }) => callBackend<FileEntry[]>('search_files', params),
  listGalleryImages: () => callBackend<FileEntry[]>('list_gallery_images'),
  listRecentFiles: () => callBackend<FileEntry[]>('list_recent_files'),
  openWithSystem: (path: string) =>
    callBackend<{ message: string }>('open_with_system', { path }),
  revealInFinder: (path: string) =>
    callBackend<{ message: string }>('reveal_in_finder', { path }),
  listTerminalApps: () => callBackend<TerminalAppInfo[]>('list_terminal_apps'),
  openInTerminal: (path: string, terminalApp?: string) =>
    callBackend<{ message: string }>('open_in_terminal', { path, terminalApp }),
  setDefaultFileViewer: (enable: boolean) =>
    callBackend<{ message: string }>('set_default_file_viewer', { enable }),
  getDefaultFileViewerStatus: () =>
    callBackend<DefaultFileViewerStatus>('get_default_file_viewer_status'),
  takePendingRevealPaths: () =>
    callBackend<RevealBatch[]>('take_pending_reveal_paths'),
  syncMenuLanguage: (language: string) =>
    callBackend<{ ok: boolean }>('sync_menu_language', { language }),
  openExternalUrl: (url: string) =>
    callBackend<{ ok: boolean }>('open_external_url', { url }),
  startNativeFileDrag: (paths: string[]) =>
    callBackend<{ started: boolean }>('start_native_file_drag', { paths }),
  toggleQuickLook: (paths: string[]) =>
    callBackend<{ supported: boolean }>('toggle_quick_look', { paths }),
  syncQuickLook: (paths: string[]) =>
    callBackend<{ supported: boolean }>('sync_quick_look', { paths }),
  hideMainWindow: () => callBackend<{ ok: boolean }>('hide_main_window'),
  showMainWindow: () => callBackend<{ ok: boolean }>('show_main_window'),
  minimizeMainWindow: () => callBackend<{ ok: boolean }>('minimize_main_window'),
  toggleMaximizeMainWindow: () => callBackend<{ ok: boolean }>('toggle_maximize_main_window'),
  quitApplication: () => callBackend<{ ok: boolean }>('quit_application'),
  checkGithubUpdate: () => callBackend<UpdateCheckResult>('check_github_update'),
  installGithubUpdate: (params: {
    assetName: string;
    assetUrl: string;
    assetSize?: number | null;
    sha256sumsUrl?: string | null;
    targetVersion: string;
  }) => callBackend<UpdateInstallResult>('install_github_update', params),
};
