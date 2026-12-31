export interface SystemOverview {
  os: string;
  hostname: string;
  username: string;
  homeDir: string;
  trashDir: string;
  knownFolders: KnownFolder[];
  drives: DriveInfo[];
}

export interface KnownFolder {
  id: string;
  name: string;
  kind: string;
  path: string;
  pinnedByDefault: boolean;
}

export interface DriveInfo {
  name: string;
  winLabel: string;
  mountPoint: string;
  fileSystem: string;
  totalBytes: number;
  availableBytes: number;
  usedBytes: number;
  isRemovable: boolean;
  isSystem: boolean;
}

export interface FileEntry {
  name: string;
  path: string;
  parentPath: string;
  isDir: boolean;
  isSymlink: boolean;
  isAppBundle: boolean;
  isHidden: boolean;
  isReadonly: boolean;
  extension: string;
  kind: string;
  category: string;
  size: number;
  inode: number;
  dev: number;
  modifiedMs: number | null;
  createdMs: number | null;
  accessedMs: number | null;
  permissions: string;
  modeOctal: string;
  originalPath?: string | null;
  deletedAtMs?: number | null;
  trashId?: string | null;
}

export interface BreadcrumbSegment {
  label: string;
  path: string;
  isDrive: boolean;
}

export interface DirectoryListing {
  path: string;
  displayName: string;
  parentPath: string | null;
  breadcrumbs: BreadcrumbSegment[];
  entries: FileEntry[];
  totalItems: number;
  hiddenCount: number;
  drive: DriveInfo | null;
}

export interface SubfolderItem {
  name: string;
  path: string;
  isHidden: boolean;
}

export type ConflictStrategy = 'ask' | 'replace' | 'skip' | 'keepBoth';

export interface ConflictInfo {
  sourcePath: string;
  destPath: string;
  name: string;
  isDir: boolean;
  sourceSize: number;
  destSize: number;
  sourceModifiedMs: number | null;
  destModifiedMs: number | null;
  conflictKind?: 'existing' | 'intraBatch' | string;
  conflictingSourcePath?: string | null;
}

export interface UndoTargetSnapshot {
  path: string;
  isDir: boolean;
  isSymlink: boolean;
  symlinkTarget?: string | null;
  inode: number;
  dev: number;
  size: number;
  modifiedMs: number | null;
  treeEntries: number;
  treeBytes: number;
  treeMaxModifiedMs: number | null;
}

export interface BatchUndoCheck {
  existingCount: number;
  modifiedOrReplaced: string[];
  replacedCount: number;
  modifiedCount: number;
}

export interface CopyUndoItem {
  copiedPath: string;
  replacedBackupId?: string | null;
  snapshot?: UndoTargetSnapshot | null;
}

export interface CopyRedoItem {
  targetPath: string;
  trashId?: string | null;
  newBackupId?: string | null;
  restoredSnapshot?: UndoTargetSnapshot | null;
}

export interface UndoCopyBatchResult {
  redoItems: CopyRedoItem[];
  undoneCount: number;
  unredoableTargets: string[];
}

export interface RedoCopyBatchResult {
  undoItems: CopyUndoItem[];
  missingTargets: string[];
}

export interface ExtractZipResult {
  targetDir?: FileEntry | null;
  targetDirPath: string;
  conflicts: ConflictInfo[];
  undoItems: CopyUndoItem[];
  extractedCount: number;
  skippedCount: number;
}

export interface TransferredPair {
  from: string;
  to: string;
  replaceTarget?: boolean;
  replacedBackupId?: string | null;
  destSnapshot?: UndoTargetSnapshot | null;
  sourceSnapshot?: UndoTargetSnapshot | null;
  targetSnapshot?: UndoTargetSnapshot | null;
}

export interface TransferResult {
  completed: TransferredPair[];
  conflicts: ConflictInfo[];
  skipped: string[];
}

export interface TrashedRecord {
  trashId: string;
  trashPath: string;
  originalPath: string;
  name: string;
  isDir: boolean;
  deletedAtMs: number;
}

export interface TrashResult {
  trashed: TrashedRecord[];
  permanentlyDeleted: string[];
}

export interface CreateUndoCheck {
  exists: boolean;
  currentPath: string;
  isDir: boolean;
  identityMatches: boolean;
  isModified: boolean;
  childCount: number;
  size: number;
}

export interface FilePreview {
  path: string;
  name: string;
  previewType: 'text' | 'image' | 'audio' | 'video' | 'pdf' | 'hex' | 'directory' | 'archive';
  language: string;
  textContent?: string | null;
  hexDump?: string | null;
  truncated: boolean;
  size: number;
  lineCount?: number | null;
  archiveEntries?: string[] | null;
  childCount?: number | null;
}

export interface ItemProperties {
  name: string;
  path: string;
  location: string;
  kind: string;
  category: string;
  isDir: boolean;
  isSymlink: boolean;
  isHidden: boolean;
  isReadonly: boolean;
  sizeBytes: number;
  sizeOnDiskBytes: number;
  fileCount: number;
  folderCount: number;
  createdMs: number | null;
  modifiedMs: number | null;
  accessedMs: number | null;
  permissions: string;
  modeOctal: string;
}

export interface FileChecksums {
  path: string;
  md5: string;
  sha1: string;
  sha256: string;
}

export type SpecialRoute = 'explorer://home' | 'explorer://this-pc' | 'explorer://gallery' | 'explorer://trash';

export type ViewMode =
  | 'extra-large-icons'
  | 'large-icons'
  | 'medium-icons'
  | 'small-icons'
  | 'list'
  | 'details'
  | 'tiles'
  | 'content';

export type SortField = 'name' | 'modified' | 'created' | 'type' | 'size';
export type SortDirection = 'asc' | 'desc';
export type GroupByField = 'none' | 'name' | 'modified' | 'type' | 'size';

export type ToolbarStyle = 'win11-command' | 'win10-ribbon';

export type SkinId =
  | 'liquid-glass-light'
  | 'liquid-glass-dark'
  | 'win11-light'
  | 'win11-dark'
  | 'win10-light'
  | 'jetbrains-dark'
  | 'jetbrains-light'
  | 'vscode-dark'
  | 'vscode-light';

export interface SkinDefinition {
  id: SkinId;
  name: string;
  subtitle: string;
  family: 'liquid-glass' | 'win11' | 'win10' | 'jetbrains' | 'vscode';
  isDark: boolean;
  recommendedToolbar: ToolbarStyle;
  swatchBg: string;
  swatchSurface: string;
  swatchAccent: string;
}

export interface ExplorerTab {
  id: string;
  location: string; // real path or SpecialRoute
  title: string;
  iconKind: string;
  history: string[];
  historyIndex: number;
  searchQuery: string;
  searchRecursive: boolean;
  searchCategory: string;
}

export type UILanguage =
  | 'zh-CN'
  | 'zh-TW'
  | 'en-US'
  | 'ja-JP'
  | 'ko-KR'
  | 'de-DE'
  | 'fr-FR'
  | 'es-ES';

export type LanguagePreference = 'system' | UILanguage;

export interface TerminalAppInfo {
  id: string;
  name: string;
  appPath: string;
  installed: boolean;
  isDefault: boolean;
}

export interface ExplorerPreferences {
  language: UILanguage;
  languagePref?: LanguagePreference;
  terminalApp: string;
  customTerminalPath?: string;
  skin: SkinId;
  toolbarStyle: ToolbarStyle;
  ribbonPinned: boolean;
  showNavPane: boolean;
  rightPane: 'none' | 'details' | 'preview';
  compactView: boolean;
  showCheckboxes: boolean;
  showFileExtensions: boolean;
  showHiddenFiles: boolean;
  showCreatedColumn?: boolean;
  showPermissionsColumn?: boolean;
  foldersBeforeFiles: boolean;
  singleClickToOpen: boolean;
  enterKeyOpens: boolean;
  confirmBeforeCloseLastTab: boolean;
  closeWindowAction?: CloseWindowAction;
  classicContextMenuDefault: boolean;
  windowControlsStyle: 'macos' | 'windows';
  defaultStartPage: 'explorer://home' | 'explorer://this-pc';
  viewMode?: ViewMode;
  sortField?: SortField;
  sortDir?: SortDirection;
  groupBy?: GroupByField;
}

export type CloseWindowAction = 'hide' | 'quit';

export interface ClipboardState {
  paths: string[];
  isCut: boolean;
}

export type UndoOperation =
  | {
      kind: 'rename';
      oldPath: string;
      newPath: string;
      oldName: string;
      newName: string;
      targetSnapshot?: UndoTargetSnapshot | null;
    }
  | {
      kind: 'trash';
      trashIds: string[];
      restoredPaths?: string[];
      restoredSnapshots?: UndoTargetSnapshot[];
      label: string;
    }
  | {
      kind: 'create';
      sourceKind: 'folder' | 'file' | 'zip' | 'extract';
      createdPath: string;
      parentDir: string;
      isDir: boolean;
      snapshot: UndoTargetSnapshot;
      trashId?: string;
      label: string;
    }
  | { kind: 'move'; pairs: TransferredPair[] }
  | {
      kind: 'copy';
      sourceKind?: 'copy' | 'extract';
      items: CopyUndoItem[];
      redoItems?: CopyRedoItem[];
    };

export interface DefaultFileViewerStatus {
  isMacExplorer: boolean;
  currentViewer: string;
}

export interface RevealBatch {
  paths: string[];
  selectInParent: boolean;
}

export interface UpdateCheckResult {
  status:
    | 'update_available'
    | 'up_to_date'
    | 'no_compatible_asset'
    | 'no_release_yet'
    | 'network_error';
  currentVersion: string;
  latestVersion?: string | null;
  releaseName?: string | null;
  releaseNotes?: string | null;
  publishedAt?: string | null;
  htmlUrl: string;
  assetName?: string | null;
  assetDownloadUrl?: string | null;
  assetSize?: number | null;
  sha256sumsUrl?: string | null;
  systemOs: string;
  systemArch: string;
  errorKind?: string | null;
  errorDetail?: string | null;
}

export interface UpdateProgressPayload {
  stage: 'downloading' | 'verifying' | 'extracting' | 'installing' | 'done' | 'error';
  percent?: number | null;
  downloadedBytes: number;
  totalBytes?: number | null;
}

export interface UpdateInstallResult {
  action: 'relaunching' | 'saved_to_downloads';
  installedPath: string;
  version: string;
}

export interface TextDocumentPayload {
  path: string;
  name: string;
  content: string;
  encoding: string;
  hasBom: boolean;
  lineEnding: 'LF' | 'CRLF' | string;
  language: string;
  size: number;
  modifiedMs: number | null;
  readonly: boolean;
  isBinary: boolean;
}

export interface FsChangeEvent {
  paths: string[];
}
