import type { UILanguage, ViewMode } from '../api/types';

export interface UIStrings {
  // Navigation & Virtual Routes
  home: string;
  gallery: string;
  quickAccess: string;
  thisPc: string;
  recycleBin: string;
  folders: string;
  devicesAndDrives: string;
  recentFiles: string;
  systemFolder: string;

  // Titlebar & Toolbar Switchers
  win11Bar: string;
  win10Ribbon: string;
  downloadToMac: string;
  langBadge: string;

  // Navigation & Address Bar
  back: string;
  forward: string;
  recentLocations: string;
  upOneLevel: string;
  refresh: string;
  copyBtn: string;
  searchPlaceholder: (title: string) => string;
  subfoldersChecked: string;
  thisFolderOnly: string;
  noSubfolders: string;

  // Command Bar & Ribbon
  newBtn: string;
  cut: string;
  copy: string;
  paste: string;
  rename: string;
  copyPath: string;
  delete: string;
  sort: string;
  view: string;
  extractAll: string;
  details: string;
  preview: string;

  // Ribbon Tabs & Groups
  ribbonFile: string;
  ribbonHome: string;
  ribbonShare: string;
  ribbonView: string;
  grpClipboard: string;
  grpOrganize: string;
  grpNew: string;
  grpOpen: string;
  grpSelect: string;
  grpSendArchive: string;
  grpSecurity: string;
  grpPanes: string;
  grpLayout: string;
  grpCurrentView: string;
  grpShowHide: string;
  newFolder: string;
  properties: string;
  terminal: string;
  options: string;

  // New Menu Items
  folderItem: string;
  textDocItem: string;
  markdownDocItem: string;
  jsonFileItem: string;
  shellScriptItem: string;

  // Sort & Group Menu
  sortByHeader: string;
  colName: string;
  colDateModified: string;
  colType: string;
  colSize: string;
  colPermissions: string;
  colLocation: string;
  colOriginalLocation: string;
  colDateDeleted: string;
  ascending: string;
  descending: string;
  groupByHeader: string;
  groupNone: string;

  // View Menu
  viewLabels: Record<ViewMode, string>;
  compactView: string;
  showHeader: string;
  navPane: string;
  detailsPane: string;
  previewPane: string;
  itemCheckboxes: string;
  fileNameExtensions: string;
  hiddenItems: string;

  // More & Context Menu
  undo: string;
  redo: string;
  selectAll: string;
  selectNone: string;
  invertSelection: string;
  compressToZip: string;
  openInTerminal: string;
  revealInFinder: string;
  optionsMenu: string;
  open: string;
  openInNewTab: string;
  showPackageContents: string;
  pinToQuickAccess: string;
  unpinFromQuickAccess: string;
  deleteToTrash: string;
  deletePermanently: string;
  restoreToOriginal: string;
  showMoreOptions: string;

  // Workspace Banners & Empty States
  folderIsEmpty: string;
  noSearchMatches: string;
  recycleBinEmpty: string;
  galleryBanner: (count: number) => string;
  thumbnailSize: string;
  recycleBinBanner: (count: number) => string;
  restoreSelected: (count: number) => string;
  restoreAll: string;
  emptyRecycleBin: string;
  searchResultsFor: (q: string, count: number) => string;

  // Right Inspector & Preview Pane
  itemsCount: (count: number) => string;
  itemsSelectedCount: (count: number) => string;
  inspectorHint: (isPreview: boolean) => string;
  dateCreated: string;
  totalFileSize: string;
  openFolderBtn: string;
  containsImmediateItems: (count: number) => string;
  loadingPreview: string;

  // Status Bar
  statusItems: (count: number) => string;
  statusSelected: (count: number) => string;
  statusClipboard: (count: number, isCut: boolean) => string;
  statusSkinPrefix: string;

  // Dialogs (Skin Studio, Properties, Conflict, Extract, Options, Shortcuts)
  skinStudioTitle: string;
  skinStudioSubtitle: string;
  uiLanguageLabel: string;
  toolbarLayoutLabel: string;
  windowControlsLabel: string;
  visualSkinsLabel: string;

  propertiesSuffix: string;
  tabGeneral: string;
  tabPermissionsHash: string;
  sizeOnDisk: string;
  containsCounts: (files: number, folders: number) => string;
  createdLabel: string;
  modifiedLabel: string;
  accessedLabel: string;
  attributesLabel: string;
  readonlyAttr: string;
  hiddenAttr: string;
  calcHashesBtn: string;
  okBtn: string;
  cancelBtn: string;

  conflictTitle: string;
  conflictDesc: (count: number, first: string) => string;
  conflictReplace: string;
  conflictReplaceSub: string;
  conflictSkip: string;
  conflictSkipSub: string;
  conflictKeepBoth: string;
  conflictKeepBothSub: string;

  extractTitle: string;
  extractDesc: string;
  extractShowWhenComplete: string;
  extractBtn: string;

  optionsDialogTitle: string;
  openExplorerTo: string;
  startHomeOpt: string;
  startThisPcOpt: string;
  habitsSection: string;
  optDoubleClick: string;
  optEnterOpens: string;
  optFoldersFirst: string;
  viewAndMenuSection: string;
  optClassicContext: string;
  macosIntegrationSection: string;
  setNsFileViewerBtn: string;
  resetNsFileViewerBtn: string;
  nsFileViewerHint: string;
  nsFileViewerStatusLabel: string;
  nsFileViewerActiveBadge: string;
  nsFileViewerFinderBadge: string;
  nsFileViewerEnabledToast: string;
  nsFileViewerRestoredToast: string;
  dragToReorderHint: string;

  shortcutsTitle: string;
  shortcutsIntro: string;
  gotItBtn: string;
}

const ZH_CN: UIStrings = {
  home: '主页',
  gallery: '图库',
  quickAccess: '快速访问',
  thisPc: '此电脑',
  recycleBin: '回收站',
  folders: '文件夹',
  devicesAndDrives: '设备和驱动器',
  recentFiles: '最近使用的文件',
  systemFolder: '系统文件夹',

  win11Bar: 'Win11 命令栏',
  win10Ribbon: 'Win10 功能区',
  downloadToMac: '⬇ 下载到 Mac',
  langBadge: '中文',

  back: '后退 (Alt+Left)',
  forward: '前进 (Alt+Right)',
  recentLocations: '最近访问的位置',
  upOneLevel: '向上一级 (Alt+Up / Backspace)',
  refresh: '刷新 (F5)',
  copyBtn: '复制',
  searchPlaceholder: (title) => `在“${title}”中搜索`,
  subfoldersChecked: '含子目录 ✓',
  thisFolderOnly: '仅当前目录',
  noSubfolders: '无子文件夹',

  newBtn: '新建',
  cut: '剪切',
  copy: '复制',
  paste: '粘贴',
  rename: '重命名',
  copyPath: '复制路径',
  delete: '删除',
  sort: '排序',
  view: '查看',
  extractAll: '全部解压缩',
  details: '详细信息',
  preview: '预览',

  ribbonFile: '文件',
  ribbonHome: '主页',
  ribbonShare: '共享',
  ribbonView: '查看',
  grpClipboard: '剪贴板',
  grpOrganize: '组织',
  grpNew: '新建',
  grpOpen: '打开',
  grpSelect: '选择',
  grpSendArchive: '发送与归档',
  grpSecurity: '安全与校验',
  grpPanes: '窗格',
  grpLayout: '布局',
  grpCurrentView: '当前视图',
  grpShowHide: '显示/隐藏',
  newFolder: '新建文件夹',
  properties: '属性',
  terminal: '终端',
  options: '选项',

  folderItem: '文件夹',
  textDocItem: '文本文档 (.txt)',
  markdownDocItem: 'Markdown 文档 (.md)',
  jsonFileItem: 'JSON 配置文件 (.json)',
  shellScriptItem: 'Shell 脚本 (.sh)',

  sortByHeader: '排序依据',
  colName: '名称',
  colDateModified: '修改日期',
  colType: '类型',
  colSize: '大小',
  colPermissions: '权限',
  colLocation: '位置',
  colOriginalLocation: '原位置',
  colDateDeleted: '删除日期',
  ascending: '递增',
  descending: '递减',
  groupByHeader: '分组依据',
  groupNone: '(无)',

  viewLabels: {
    'extra-large-icons': '超大图标',
    'large-icons': '大图标',
    'medium-icons': '中等图标',
    'small-icons': '小图标',
    list: '列表',
    details: '详细信息',
    tiles: '平铺',
    content: '内容',
  },
  compactView: '紧凑视图',
  showHeader: '显示',
  navPane: '导航窗格',
  detailsPane: '详细信息窗格',
  previewPane: '预览窗格',
  itemCheckboxes: '项目复选框',
  fileNameExtensions: '文件扩展名',
  hiddenItems: '隐藏的项目 (.dotfiles)',

  undo: '撤销',
  redo: '重做',
  selectAll: '全部选中',
  selectNone: '全部取消',
  invertSelection: '反向选择',
  compressToZip: '压缩为 ZIP 文件',
  openInTerminal: '在 macOS 终端中打开',
  revealInFinder: '在 macOS 访达 (Finder) 中显示',
  optionsMenu: '选项 (语言、文件夹与皮肤设置)...',
  open: '打开',
  openInNewTab: '在新标签页中打开',
  showPackageContents: '显示包内容 (.app)',
  pinToQuickAccess: '固定到“快速访问”',
  unpinFromQuickAccess: '从“快速访问”取消固定',
  deleteToTrash: '删除 (移入废纸篓)',
  deletePermanently: '永久删除',
  restoreToOriginal: '还原到原位置',
  showMoreOptions: '显示更多选项',

  folderIsEmpty: '此文件夹为空。',
  noSearchMatches: '没有与搜索条件匹配的项目。',
  recycleBinEmpty: '回收站为空。',
  galleryBanner: (count) => `图库 — 全部图片与屏幕截图 (${count} 张)`,
  thumbnailSize: '缩略图大小',
  recycleBinBanner: (count) => `回收站 (macOS 废纸篓) — 共 ${count} 项`,
  restoreSelected: (count) => `还原所选项 (${count})`,
  restoreAll: '还原所有项目',
  emptyRecycleBin: '清空回收站',
  searchResultsFor: (q, count) => `“${q}”的搜索结果 — 共 ${count} 个匹配项`,

  itemsCount: (count) => `${count} 个项目`,
  itemsSelectedCount: (count) => `已选择 ${count} 个项目`,
  inspectorHint: (isPreview) =>
    isPreview ? '选择文件或文件夹以实时预览其内容。' : '选择文件或文件夹以查看其详细属性与校验值。',
  dateCreated: '创建日期',
  totalFileSize: '文件总大小',
  openFolderBtn: '打开文件夹',
  containsImmediateItems: (count) => `包含 ${count} 个直接子项`,
  loadingPreview: '正在加载预览...',

  statusItems: (count) => `${count} 个项目`,
  statusSelected: (count) => `已选择 ${count} 个项目`,
  statusClipboard: (count, isCut) => `剪贴板: ${count} 项 (${isCut ? '已剪切' : '已复制'})`,
  statusSkinPrefix: '皮肤',

  skinStudioTitle: '外观皮肤与语言配置中心',
  skinStudioSubtitle: 'Windows 10/11 交互构成 × 可配置系统美学皮肤',
  uiLanguageLabel: '界面语言 (UI Language)',
  toolbarLayoutLabel: '顶部工具栏结构 (Toolbar Layout)',
  windowControlsLabel: '窗口控制按钮 (Window Controls)',
  visualSkinsLabel: '美术风格皮肤 (Visual Skins)',

  propertiesSuffix: '属性',
  tabGeneral: '常规',
  tabPermissionsHash: '权限与哈希校验',
  sizeOnDisk: '占用空间',
  containsCounts: (files, folders) => `${files.toLocaleString()} 个文件，${folders.toLocaleString()} 个文件夹`,
  createdLabel: '创建时间',
  modifiedLabel: '修改时间',
  accessedLabel: '访问时间',
  attributesLabel: '属性',
  readonlyAttr: '只读',
  hiddenAttr: '隐藏',
  calcHashesBtn: '计算 MD5 / SHA-256',
  okBtn: '确定',
  cancelBtn: '取消',

  conflictTitle: '替换或跳过文件',
  conflictDesc: (count, first) => `目标位置已包含 ${count} 个同名项目（例如“${first}”）。`,
  conflictReplace: '✓ 替换目标中的文件',
  conflictReplaceSub: '使用当前复制/移动的项目覆盖已有同名项目',
  conflictSkip: '→ 跳过这些文件',
  conflictSkipSub: '保留目标位置中的原有文件不做修改',
  conflictKeepBoth: '⊕ 保留这两个文件 (自动生成“- 副本 / Copy”)',
  conflictKeepBothSub: '按照 Windows 资源管理器规则自动重命名新文件',

  extractTitle: '解压缩 (Zipped) 文件夹',
  extractDesc: '选择一个目标目录并提取文件：',
  extractShowWhenComplete: '完成后显示提取的文件',
  extractBtn: '提取',

  optionsDialogTitle: '文件夹与资源管理器选项',
  openExplorerTo: '打开文件资源管理器时定位到：',
  startHomeOpt: '主页 (快速访问与最近使用的文件)',
  startThisPcOpt: '此电脑 (文件夹与磁盘驱动器)',
  habitsSection: '鼠标与键盘操作习惯 (Windows 操作直觉)',
  optDoubleClick: '通过双击打开项目 (单击选中)',
  optEnterOpens: '按 Enter 打开项目、按 F2 重命名 (修复 macOS 访达回车改名痛点)',
  optFoldersFirst: '排序时始终将文件夹排在文件之前',
  viewAndMenuSection: '查看与右键菜单',
  optClassicContext: '默认直接展开完整的 Windows 10 经典右键菜单',
  macosIntegrationSection: 'macOS 系统默认文件管理器联动 (NSFileViewer)',
  setNsFileViewerBtn: '设为默认“在文件夹中显示”查看器',
  resetNsFileViewerBtn: '恢复 macOS 原厂 Finder',
  nsFileViewerHint:
    '开启后，VS Code、浏览器等第三方应用点击“在 Finder 中显示”时会直接在 MacExplorer 中打开所在目录并选中目标文件（已运行的应用在开启后建议重启一次以刷新系统缓存；恢复为 Finder 时 MacExplorer 会自动无缝转发给 Finder，无需重启其他应用）。',
  nsFileViewerStatusLabel: '当前默认查看器：',
  nsFileViewerActiveBadge: 'MacExplorer（已接管外部文件定位）',
  nsFileViewerFinderBadge: 'macOS 原厂访达 (Finder)',
  nsFileViewerEnabledToast: '已设为默认查看器（如 VS Code 已在运行，重启一次 VS Code 即可生效）',
  nsFileViewerRestoredToast: '已恢复 macOS 原厂 Finder 为默认查看器（无需重启 VS Code，即刻生效）',
  dragToReorderHint: '按住上下拖动可调整快速访问顺序',

  shortcutsTitle: 'macOS 上的 Windows 资源管理器快捷键 (Ctrl 与 ⌘ 双键通用)',
  shortcutsIntro: '同时兼容 Windows 肌肉记忆 (Ctrl) 与 Mac 键盘习惯 (⌘ Command)：',
  gotItBtn: '知道了',
};

const EN_US: UIStrings = {
  home: 'Home',
  gallery: 'Gallery',
  quickAccess: 'Quick access',
  thisPc: 'This PC',
  recycleBin: 'Recycle Bin',
  folders: 'Folders',
  devicesAndDrives: 'Devices and drives',
  recentFiles: 'Recent files',
  systemFolder: 'System Folder',

  win11Bar: 'Win11 Bar',
  win10Ribbon: 'Win10 Ribbon',
  downloadToMac: '⬇ Download',
  langBadge: 'EN',

  back: 'Back (Alt+Left)',
  forward: 'Forward (Alt+Right)',
  recentLocations: 'Recent locations',
  upOneLevel: 'Up one level (Alt+Up / Backspace)',
  refresh: 'Refresh (F5)',
  copyBtn: 'Copy',
  searchPlaceholder: (title) => `Search ${title}`,
  subfoldersChecked: 'Subfolders ✓',
  thisFolderOnly: 'This folder',
  noSubfolders: 'No subfolders',

  newBtn: 'New',
  cut: 'Cut',
  copy: 'Copy',
  paste: 'Paste',
  rename: 'Rename',
  copyPath: 'Copy path',
  delete: 'Delete',
  sort: 'Sort',
  view: 'View',
  extractAll: 'Extract all',
  details: 'Details',
  preview: 'Preview',

  ribbonFile: 'File',
  ribbonHome: 'Home',
  ribbonShare: 'Share',
  ribbonView: 'View',
  grpClipboard: 'Clipboard',
  grpOrganize: 'Organize',
  grpNew: 'New',
  grpOpen: 'Open',
  grpSelect: 'Select',
  grpSendArchive: 'Send & Archive',
  grpSecurity: 'Security',
  grpPanes: 'Panes',
  grpLayout: 'Layout',
  grpCurrentView: 'Current view',
  grpShowHide: 'Show/hide',
  newFolder: 'New folder',
  properties: 'Properties',
  terminal: 'Terminal',
  options: 'Options',

  folderItem: 'Folder',
  textDocItem: 'Text Document (.txt)',
  markdownDocItem: 'Markdown Document (.md)',
  jsonFileItem: 'JSON File (.json)',
  shellScriptItem: 'Shell Script (.sh)',

  sortByHeader: 'Sort by',
  colName: 'Name',
  colDateModified: 'Date modified',
  colType: 'Type',
  colSize: 'Size',
  colPermissions: 'Permissions',
  colLocation: 'Location',
  colOriginalLocation: 'Original Location',
  colDateDeleted: 'Date Deleted',
  ascending: 'Ascending',
  descending: 'Descending',
  groupByHeader: 'Group by',
  groupNone: '(None)',

  viewLabels: {
    'extra-large-icons': 'Extra large icons',
    'large-icons': 'Large icons',
    'medium-icons': 'Medium icons',
    'small-icons': 'Small icons',
    list: 'List',
    details: 'Details',
    tiles: 'Tiles',
    content: 'Content',
  },
  compactView: 'Compact view',
  showHeader: 'Show',
  navPane: 'Navigation pane',
  detailsPane: 'Details pane',
  previewPane: 'Preview pane',
  itemCheckboxes: 'Item check boxes',
  fileNameExtensions: 'File name extensions',
  hiddenItems: 'Hidden items (.dotfiles)',

  undo: 'Undo',
  redo: 'Redo',
  selectAll: 'Select all',
  selectNone: 'Select none',
  invertSelection: 'Invert selection',
  compressToZip: 'Compress to ZIP file',
  openInTerminal: 'Open in macOS Terminal',
  revealInFinder: 'Reveal in macOS Finder',
  optionsMenu: 'Options (Language, Folder & Skin)...',
  open: 'Open',
  openInNewTab: 'Open in new tab',
  showPackageContents: 'Show Package Contents (.app)',
  pinToQuickAccess: 'Pin to Quick access',
  unpinFromQuickAccess: 'Unpin from Quick access',
  deleteToTrash: 'Delete (Move to Trash)',
  deletePermanently: 'Delete permanently',
  restoreToOriginal: 'Restore to original location',
  showMoreOptions: 'Show more options',

  folderIsEmpty: 'This folder is empty.',
  noSearchMatches: 'No items match your search.',
  recycleBinEmpty: 'Recycle Bin is empty.',
  galleryBanner: (count) => `Gallery — All Pictures & Screenshots (${count} photos)`,
  thumbnailSize: 'Thumbnail size',
  recycleBinBanner: (count) => `Recycle Bin (macOS Trash) — ${count} item(s)`,
  restoreSelected: (count) => `Restore selected (${count})`,
  restoreAll: 'Restore all items',
  emptyRecycleBin: 'Empty Recycle Bin',
  searchResultsFor: (q, count) => `Search results for "${q}" — ${count} match(es)`,

  itemsCount: (count) => `${count} item${count === 1 ? '' : 's'}`,
  itemsSelectedCount: (count) => `${count} item${count === 1 ? '' : 's'} selected`,
  inspectorHint: (isPreview) =>
    isPreview
      ? 'Select a file or folder to inspect its live contents.'
      : 'Select a file or folder to inspect its details and hashes.',
  dateCreated: 'Date created',
  totalFileSize: 'Total file size',
  openFolderBtn: 'Open Folder',
  containsImmediateItems: (count) => `Contains ${count} immediate items`,
  loadingPreview: 'Loading preview...',

  statusItems: (count) => `${count} item${count === 1 ? '' : 's'}`,
  statusSelected: (count) => `${count} item${count === 1 ? '' : 's'} selected`,
  statusClipboard: (count, isCut) => `Clipboard: ${count} (${isCut ? 'Cut' : 'Copied'})`,
  statusSkinPrefix: 'Skin',

  skinStudioTitle: 'Appearance, Skin & Language Studio',
  skinStudioSubtitle: 'Windows 10/11 UX Anatomy × Configurable Visual Skins',
  uiLanguageLabel: 'UI Language (界面语言)',
  toolbarLayoutLabel: 'Toolbar Layout',
  windowControlsLabel: 'Window Controls',
  visualSkinsLabel: 'Visual Skins',

  propertiesSuffix: 'Properties',
  tabGeneral: 'General',
  tabPermissionsHash: 'Permissions & Checksums',
  sizeOnDisk: 'Size on disk',
  containsCounts: (files, folders) => `${files.toLocaleString()} Files, ${folders.toLocaleString()} Folders`,
  createdLabel: 'Created',
  modifiedLabel: 'Modified',
  accessedLabel: 'Accessed',
  attributesLabel: 'Attributes',
  readonlyAttr: 'Read-only',
  hiddenAttr: 'Hidden',
  calcHashesBtn: 'Calculate Hashes',
  okBtn: 'OK',
  cancelBtn: 'Cancel',

  conflictTitle: 'Replace or Skip Files',
  conflictDesc: (count, first) => `The destination already has ${count} item(s) with the same name (e.g. "${first}").`,
  conflictReplace: '✓ Replace the file(s) in the destination',
  conflictReplaceSub: 'Overwrite existing items with incoming items',
  conflictSkip: '→ Skip these file(s)',
  conflictSkipSub: 'Leave existing items untouched',
  conflictKeepBoth: '⊕ Keep both files (Create "- Copy")',
  conflictKeepBothSub: 'Automatically rename incoming conflicts Windows-style',

  extractTitle: 'Extract Compressed (Zipped) Folders',
  extractDesc: 'Select a Destination and Extract Files:',
  extractShowWhenComplete: 'Show extracted files when complete',
  extractBtn: 'Extract',

  optionsDialogTitle: 'Folder & Explorer Options',
  openExplorerTo: 'Open File Explorer to:',
  startHomeOpt: 'Home (Quick access & Recent)',
  startThisPcOpt: 'This PC (Folders & Drives)',
  habitsSection: 'Click & Keyboard Behavior (Windows Habits on macOS)',
  optDoubleClick: 'Double-click to open an item (single-click to select)',
  optEnterOpens: 'Pressing Enter opens item & F2 renames (Windows standard)',
  optFoldersFirst: 'Always group folders before files when sorting',
  viewAndMenuSection: 'View & Context Menu',
  optClassicContext: 'Always open full classic Windows 10 right-click menu by default',
  macosIntegrationSection: 'macOS Default File Viewer Integration (NSFileViewer)',
  setNsFileViewerBtn: 'Set as Default "Reveal" File Viewer',
  resetNsFileViewerBtn: 'Restore macOS Finder',
  nsFileViewerHint:
    'Routes "Reveal in Finder" requests from apps like VS Code & browsers directly to MacExplorer and highlights the target file (restart already-running apps once after enabling; restoring Finder takes effect immediately via automatic forwarding).',
  nsFileViewerStatusLabel: 'Current default viewer:',
  nsFileViewerActiveBadge: 'MacExplorer (Active)',
  nsFileViewerFinderBadge: 'macOS Finder',
  nsFileViewerEnabledToast: 'MacExplorer set as default viewer (restart running apps like VS Code once to apply)',
  nsFileViewerRestoredToast: 'Restored macOS Finder as default viewer (active immediately)',
  dragToReorderHint: 'Drag up or down to reorder Quick access',

  shortcutsTitle: 'Windows Explorer Shortcuts on macOS (Ctrl & ⌘ Dual Support)',
  shortcutsIntro: 'Both Ctrl (Windows muscle memory) and ⌘ Command (Mac layout) work interchangeably:',
  gotItBtn: 'Got it',
};

export function getStrings(lang: UILanguage): UIStrings {
  return lang === 'zh-CN' ? ZH_CN : EN_US;
}

const KNOWN_FOLDER_ZH: Record<string, string> = {
  Desktop: '桌面',
  Downloads: '下载',
  Documents: '文档',
  Pictures: '图片',
  Music: '音乐',
  Movies: '视频',
  Videos: '视频',
  Applications: '应用程序',
  'iCloud Drive': 'iCloud 云盘',
};

export function translateFolderName(name: string, lang: UILanguage): string {
  if (lang !== 'zh-CN') return name;
  return KNOWN_FOLDER_ZH[name] || name;
}

const KIND_ZH: Record<string, string> = {
  'File folder': '文件夹',
  'macOS Application (.app)': 'macOS 应用程序 (.app)',
  'Rust Source File': 'Rust 源文件',
  'TypeScript Source': 'TypeScript 源文件',
  'JavaScript File': 'JavaScript 文件',
  'Python Script': 'Python 脚本',
  'Go Source File': 'Go 源文件',
  'C/C++ Source File': 'C/C++ 源文件',
  'Swift Source File': 'Swift 源文件',
  'JVM Source File': 'JVM 源文件',
  'HTML Document': 'HTML 文档',
  'Cascading Style Sheet': 'CSS 样式表',
  'JSON File': 'JSON 文件',
  'Configuration File': '配置文件',
  'Shell Script': 'Shell 脚本',
  'Markdown Document': 'Markdown 文档',
  'Text Document': '文本文档',
  'CSV Spreadsheet': 'CSV 表格',
  'Word Document': 'Word 文档',
  'Excel Worksheet': 'Excel 工作表',
  'PowerPoint Presentation': 'PowerPoint 演示文稿',
  'PDF Document': 'PDF 文档',
  'PNG Image': 'PNG 图像',
  'JPEG Image': 'JPEG 图像',
  'GIF Image': 'GIF 图像',
  'SVG Vector Image': 'SVG 矢量图',
  'WebP Image': 'WebP 图像',
  'Icon Resource': '图标资源',
  'High-Efficiency Image': '高效图像 (HEIC/AVIF)',
  'Video Clip': '视频剪辑',
  'Audio File': '音频文件',
  'Compressed (zipped) Folder': '压缩 (zipped) 文件夹',
  'Archive File': '归档压缩包',
  'macOS Disk Image / Installer': 'macOS 磁盘映像 / 安装器',
  'Unix Executable': 'Unix 可执行文件',
  File: '文件',
};

export function translateKind(kind: string, lang: UILanguage): string {
  if (lang !== 'zh-CN') return kind;
  if (KIND_ZH[kind]) return KIND_ZH[kind];
  if (kind.endsWith(' File')) {
    return `${kind.slice(0, -5)} 文件`;
  }
  return kind;
}
