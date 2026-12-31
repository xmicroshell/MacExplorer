import type { LanguagePreference, UILanguage, ViewMode } from '../api/types';

export interface LanguageOption {
  code: UILanguage;
  nativeName: string;
  englishName: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'zh-CN', nativeName: '简体中文', englishName: 'Simplified Chinese' },
  { code: 'zh-TW', nativeName: '繁體中文', englishName: 'Traditional Chinese' },
  { code: 'en-US', nativeName: 'English', englishName: 'English' },
  { code: 'ja-JP', nativeName: '日本語', englishName: 'Japanese' },
  { code: 'ko-KR', nativeName: '한국어', englishName: 'Korean' },
  { code: 'de-DE', nativeName: 'Deutsch', englishName: 'German' },
  { code: 'fr-FR', nativeName: 'Français', englishName: 'French' },
  { code: 'es-ES', nativeName: 'Español', englishName: 'Spanish' },
];

export function matchLocaleTag(rawTag: string | undefined | null): UILanguage | null {
  if (!rawTag) return null;
  const tag = rawTag.trim().toLowerCase().replace(/_/g, '-');
  if (!tag) return null;
  if (tag.startsWith('zh')) {
    if (
      tag.includes('hant') ||
      tag.includes('-tw') ||
      tag.includes('-hk') ||
      tag.includes('-mo')
    ) {
      return 'zh-TW';
    }
    return 'zh-CN';
  }
  if (tag.startsWith('ja')) return 'ja-JP';
  if (tag.startsWith('ko')) return 'ko-KR';
  if (tag.startsWith('de')) return 'de-DE';
  if (tag.startsWith('fr')) return 'fr-FR';
  if (tag.startsWith('es')) return 'es-ES';
  if (tag.startsWith('en')) return 'en-US';
  return null;
}

export function detectSystemLanguage(): UILanguage {
  if (typeof navigator !== 'undefined') {
    const candidates = [
      ...(Array.isArray(navigator.languages) ? navigator.languages : []),
      navigator.language,
    ];
    for (const c of candidates) {
      const matched = matchLocaleTag(c);
      if (matched) return matched;
    }
  }
  return 'en-US';
}

export function isValidUILanguage(val: unknown): val is UILanguage {
  return typeof val === 'string' && LANGUAGE_OPTIONS.some((o) => o.code === val);
}

export function resolveLanguagePreference(
  pref?: LanguagePreference | string | null,
  fallback?: UILanguage
): UILanguage {
  if (!pref || pref === 'system') {
    return detectSystemLanguage();
  }
  if (isValidUILanguage(pref)) {
    return pref;
  }
  return fallback && isValidUILanguage(fallback) ? fallback : detectSystemLanguage();
}

export function isChineseLanguage(lang: UILanguage): boolean {
  return lang === 'zh-CN' || lang === 'zh-TW';
}

export function getLanguageNativeName(lang: UILanguage): string {
  return LANGUAGE_OPTIONS.find((o) => o.code === lang)?.nativeName || lang;
}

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
  newFolderDefaultName: string;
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
  sortFolderFileHeader: string;
  sortFoldersSeparate: string;
  sortFoldersMixed: string;
  sortFolderModeSection: string;
  sortFoldersSeparateDesc: string;
  sortFoldersMixedDesc: string;
  checkForUpdatesMenu: string;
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
  editTextFile: string;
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
  driveFreeOfTotal: (avail: string, total: string) => string;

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

  // Dialogs (Unified Settings, Properties, Conflict, Extract, Shortcuts)
  settingsTitle: string;
  settingsTabAppearance: string;
  settingsTabGeneral: string;
  settingsTabSystem: string;
  settingsTabShortcuts: string;
  followSystemLanguage: (currentName: string) => string;

  skinStudioTitle: string;
  skinStudioSubtitle: string;
  uiLanguageLabel: string;
  toolbarLayoutLabel: string;
  windowControlsLabel: string;
  visualSkinsLabel: string;

  terminalSectionTitle: string;
  terminalDefaultOpt: (name: string) => string;
  terminalInstalledGroup: string;
  terminalNotInstalledGroup: string;
  terminalNotInstalledSuffix: string;
  terminalCustomOpt: string;
  terminalCustomPlaceholder: string;
  terminalRescanBtn: string;
  terminalHint: string;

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
  optConfirmCloseLastTab: string;
  closeBehaviorSection: string;
  closeActionHideOpt: string;
  closeActionQuitOpt: string;
  closeBehaviorHint: string;
  closeWindowTitle: string;
  closeWindowPromptMessage: string;
  closeLastTabTitle: string;
  closeLastTabMessage: string;
  closeLastTabDontAskAgain: string;
  hideWindowKeepRunningBtn: string;
  quitAppBtn: string;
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
  langBadge: '简中',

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
  newFolderDefaultName: '新建文件夹',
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
  sortFolderFileHeader: '文件夹与文件顺序',
  sortFoldersSeparate: '文件夹与文件分开排序 (文件夹置顶)',
  sortFoldersMixed: '文件夹与文件共同混合排序',
  sortFolderModeSection: '排序时文件夹与文件排列方式：',
  sortFoldersSeparateDesc: '分开排序（文件夹置顶）',
  sortFoldersMixedDesc: '共同排序（按日期/名称等混合）',
  checkForUpdatesMenu: '检查更新…',
  groupByHeader: '分组依据',
  groupNone: '(无)',

  viewLabels: {
    'extra-large-icons': '超大图标',
    'large-icons': '大图标',
    'medium-icons': '中等图标',
    'small-icons': '小图标',
    'list': '列表',
    'details': '详细信息',
    'tiles': '平铺',
    'content': '内容',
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
  openInTerminal: '在终端中打开',
  revealInFinder: '在 macOS 访达 (Finder) 中显示',
  optionsMenu: '选项 (语言、终端与皮肤设置)...',
  open: '打开',
  editTextFile: '编辑',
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
  driveFreeOfTotal: (avail, total) => `${avail} 可用，共 ${total}`,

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

  settingsTitle: 'MacExplorer 设置',
  settingsTabAppearance: '外观与布局',
  settingsTabGeneral: '常规与语言',
  settingsTabSystem: '查看与系统',
  settingsTabShortcuts: '快捷键',
  followSystemLanguage: (current) => `🌐 跟随系统语言 (默认 · 当前: ${current})`,

  skinStudioTitle: '外观皮肤与语言配置中心',
  skinStudioSubtitle: 'Windows 10/11 交互构成 × 可配置系统美学皮肤',
  uiLanguageLabel: '界面语言 (UI Language)',
  toolbarLayoutLabel: '顶部工具栏结构 (Toolbar Layout)',
  windowControlsLabel: '窗口控制按钮 (Window Controls)',
  visualSkinsLabel: '美术风格皮肤 (Visual Skins)',

  terminalSectionTitle: '默认终端应用（点击“终端”或右键“在终端中打开”时使用）：',
  terminalDefaultOpt: (name) => `默认 — macOS 原生终端 (${name})`,
  terminalInstalledGroup: '已安装的第三方终端',
  terminalNotInstalledGroup: '其他常见终端 (未在系统中检测到)',
  terminalNotInstalledSuffix: '未安装',
  terminalCustomOpt: '自定义终端 (.app 路径或命令)...',
  terminalCustomPlaceholder: '例如 /Applications/Tabby.app 或 /opt/homebrew/bin/wezterm',
  terminalRescanBtn: '重新扫描',
  terminalHint: '默认使用 macOS 自带 Terminal.app；自动检测本机已安装的 iTerm2、Tabby、Warp、Ghostty、WezTerm、Alacritty、kitty 等终端并直接定位到当前目录。',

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
  optConfirmCloseLastTab: '点击左上角关闭窗口 (×) 或关闭最后一个标签页时弹窗询问',
  closeBehaviorSection: '关闭窗口 (×) 或最后一个标签页时的默认动作：',
  closeActionHideOpt: '仅关闭窗口，保持后台运行（默认）',
  closeActionQuitOpt: '彻底退出应用',
  closeBehaviorHint:
    '默认“仅关闭窗口”会将应用保留在 macOS 程序坞 Dock 中后台待命，点击 Dock 图标即可瞬间重新展开界面；也可随时通过 ⌘Q 彻底退出。',
  closeWindowTitle: '关闭窗口',
  closeWindowPromptMessage:
    '请选择关闭窗口时的操作。选择“仅关闭窗口”后，MacExplorer 将保持后台运行，点击程序坞 Dock 图标即可快速重新展开界面：',
  closeLastTabTitle: '关闭最后一个标签页',
  closeLastTabMessage:
    '当前仅剩最后一个标签页，请选择关闭方式。选择“仅关闭窗口”后，MacExplorer 将保持后台运行，点击程序坞 Dock 图标即可快速重新展开界面：',
  closeLastTabDontAskAgain: '记住本次选择，下次不再询问（可在“设置 → 常规与语言”中修改）',
  hideWindowKeepRunningBtn: '仅关闭窗口（保持运行）',
  quitAppBtn: '直接退出应用',
  optFoldersFirst: '排序时始终将文件夹排在文件之前',
  viewAndMenuSection: '查看与右键菜单',
  optClassicContext: '默认直接展开完整的 Windows 10 经典右键菜单',
  macosIntegrationSection: 'macOS 系统默认文件管理器联动 (NSFileViewer + LaunchServices)',
  setNsFileViewerBtn: '设为默认“打开文件夹 / 在文件夹中显示”查看器',
  resetNsFileViewerBtn: '恢复 macOS 原厂 Finder',
  nsFileViewerHint:
    '开启后将同时注册 NSFileViewer 与 LaunchServices 文件夹处理器 (public.folder)：Edge / Chrome 下载栏点击“打开下载文件夹”或“在 Finder 中显示”、VS Code 定位文件等均会直接在 MacExplorer 中打开并选中目标文件（注：设置前已在运行的 Edge / Chrome / VS Code 需完全退出 ⌘Q 并重开一次以刷新其进程缓存；恢复为 Finder 则通过自动转发即刻生效）。',
  nsFileViewerStatusLabel: '当前默认查看器：',
  nsFileViewerActiveBadge: 'MacExplorer（已接管文件夹与文件定位）',
  nsFileViewerFinderBadge: 'macOS 原厂访达 (Finder)',
  nsFileViewerEnabledToast:
    '已同步注册 NSFileViewer 与默认文件夹打开器（若 Edge / Chrome / VS Code 已在运行，⌘Q 重启一次该应用即可生效）',
  nsFileViewerRestoredToast: '已恢复 macOS 原厂 Finder 为默认文件夹与定位查看器（即刻生效）',
  dragToReorderHint: '按住上下拖动可调整快速访问顺序',

  shortcutsTitle: 'macOS 上的 Windows 资源管理器快捷键 (Ctrl 与 ⌘ 双键通用)',
  shortcutsIntro: '同时兼容 Windows 肌肉记忆 (Ctrl) 与 Mac 键盘习惯 (⌘ Command)：',
  gotItBtn: '知道了',
};

const ZH_TW: UIStrings = {
  ...ZH_CN,
  home: '首頁',
  gallery: '圖庫',
  quickAccess: '快速存取',
  thisPc: '本機',
  recycleBin: '資源回收筒',
  folders: '資料夾',
  devicesAndDrives: '裝置和磁碟機',
  recentFiles: '最近使用的檔案',
  systemFolder: '系統資料夾',
  win11Bar: 'Win11 命令列',
  win10Ribbon: 'Win10 功能區',
  downloadToMac: '⬇ 下載到 Mac',
  langBadge: '繁中',
  back: '上一頁 (Alt+Left)',
  forward: '下一頁 (Alt+Right)',
  recentLocations: '最近造訪的位置',
  upOneLevel: '向上一層 (Alt+Up / Backspace)',
  refresh: '重新整理 (F5)',
  copyBtn: '複製',
  searchPlaceholder: (title) => `在「${title}」中搜尋`,
  subfoldersChecked: '含子目錄 ✓',
  thisFolderOnly: '僅目前目錄',
  noSubfolders: '無子資料夾',
  newBtn: '新增',
  cut: '剪下',
  copy: '複製',
  paste: '貼上',
  rename: '重新命名',
  copyPath: '複製路徑',
  delete: '刪除',
  sort: '排序',
  view: '檢視',
  extractAll: '全部解壓縮',
  details: '詳細資料',
  preview: '預覽',
  ribbonFile: '檔案',
  ribbonHome: '常用',
  ribbonShare: '共用',
  ribbonView: '檢視',
  grpClipboard: '剪貼簿',
  grpOrganize: '組織',
  grpNew: '新增',
  grpOpen: '開啟',
  grpSelect: '選取',
  grpSendArchive: '傳送與封存',
  grpSecurity: '安全與雜湊',
  grpPanes: '窗格',
  grpLayout: '版面配置',
  grpCurrentView: '目前檢視',
  grpShowHide: '顯示/隱藏',
  newFolder: '新增資料夾',
  newFolderDefaultName: '新增資料夾',
  properties: '內容',
  terminal: '終端機',
  options: '選項',
  folderItem: '資料夾',
  textDocItem: '文字文件 (.txt)',
  markdownDocItem: 'Markdown 文件 (.md)',
  jsonFileItem: 'JSON 設定檔 (.json)',
  shellScriptItem: 'Shell 指令碼 (.sh)',
  sortByHeader: '排序方式',
  colName: '名稱',
  colDateModified: '修改日期',
  colType: '類型',
  colSize: '大小',
  colPermissions: '權限',
  colLocation: '位置',
  colOriginalLocation: '原始位置',
  colDateDeleted: '刪除日期',
  ascending: '遞增',
  descending: '遞減',
  sortFolderFileHeader: '資料夾與檔案順序',
  sortFoldersSeparate: '資料夾與檔案分開排序 (資料夾置頂)',
  sortFoldersMixed: '資料夾與檔案共同混合排序',
  sortFolderModeSection: '排序時資料夾與檔案排列方式：',
  sortFoldersSeparateDesc: '分開排序（資料夾置頂）',
  sortFoldersMixedDesc: '共同排序（按日期/名稱等混合）',
  checkForUpdatesMenu: '檢查更新…',
  groupByHeader: '分組依據',
  groupNone: '(無)',
  viewLabels: {
    'extra-large-icons': '特大圖示',
    'large-icons': '大圖示',
    'medium-icons': '中圖示',
    'small-icons': '小圖示',
    list: '清單',
    details: '詳細資料',
    tiles: '並排',
    content: '內容',
  },
  compactView: '精簡檢視',
  showHeader: '顯示',
  navPane: '瀏覽窗格',
  detailsPane: '詳細資料窗格',
  previewPane: '預覽窗格',
  itemCheckboxes: '項目核取方塊',
  fileNameExtensions: '副檔名',
  hiddenItems: '隱藏的項目 (.dotfiles)',
  undo: '復原',
  redo: '取消復原',
  selectAll: '全選',
  selectNone: '取消全選',
  invertSelection: '反向選取',
  compressToZip: '壓縮為 ZIP 檔案',
  openInTerminal: '在終端機中開啟',
  revealInFinder: '在 macOS Finder 中顯示',
  optionsMenu: '選項 (語言、終端機與外觀)...',
  open: '開啟',
  editTextFile: '編輯',
  openInNewTab: '在新分頁中開啟',
  showPackageContents: '顯示套件內容 (.app)',
  pinToQuickAccess: '釘選到「快速存取」',
  unpinFromQuickAccess: '從「快速存取」取消釘選',
  deleteToTrash: '刪除 (移至垃圾桶)',
  deletePermanently: '永久刪除',
  restoreToOriginal: '還原至原始位置',
  showMoreOptions: '顯示更多選項',
  folderIsEmpty: '此資料夾是空的。',
  noSearchMatches: '沒有符合搜尋條件的項目。',
  recycleBinEmpty: '資源回收筒是空的。',
  galleryBanner: (count) => `圖庫 — 所有圖片與螢幕截圖 (${count} 張)`,
  thumbnailSize: '縮圖大小',
  recycleBinBanner: (count) => `資源回收筒 (macOS 垃圾桶) — 共 ${count} 項`,
  restoreSelected: (count) => `還原所選項目 (${count})`,
  restoreAll: '還原所有項目',
  emptyRecycleBin: '清理資源回收筒',
  searchResultsFor: (q, count) => `「${q}」的搜尋結果 — 共 ${count} 個符合項目`,
  driveFreeOfTotal: (avail, total) => `可用 ${avail}，共 ${total}`,
  itemsCount: (count) => `${count} 個項目`,
  itemsSelectedCount: (count) => `已選取 ${count} 個項目`,
  inspectorHint: (isPreview) =>
    isPreview ? '選取檔案或資料夾以即時預覽其內容。' : '選取檔案或資料夾以檢視詳細屬性與雜湊值。',
  dateCreated: '建立日期',
  totalFileSize: '檔案總大小',
  openFolderBtn: '開啟資料夾',
  containsImmediateItems: (count) => `包含 ${count} 個直接子項目`,
  loadingPreview: '正在載入預覽...',
  statusItems: (count) => `${count} 個項目`,
  statusSelected: (count) => `已選取 ${count} 個項目`,
  statusClipboard: (count, isCut) => `剪貼簿: ${count} 項 (${isCut ? '已剪下' : '已複製'})`,
  statusSkinPrefix: '主題',
  settingsTitle: 'MacExplorer 設定',
  settingsTabAppearance: '外觀與版面',
  settingsTabGeneral: '一般與語言',
  settingsTabSystem: '檢視與系統',
  settingsTabShortcuts: '快速鍵',
  followSystemLanguage: (current) => `🌐 跟隨系統語言 (預設 · 目前: ${current})`,
  uiLanguageLabel: '介面語言 (UI Language)',
  toolbarLayoutLabel: '頂部工具列樣式',
  windowControlsLabel: '視窗控制按鈕',
  visualSkinsLabel: '美術風格主題',
  terminalSectionTitle: '預設終端機應用程式（點擊「終端機」按鈕時開啟）：',
  terminalDefaultOpt: (name) => `預設 — macOS 內建終端機 (${name})`,
  terminalInstalledGroup: '已安裝的第三方終端機',
  terminalNotInstalledGroup: '其他常見終端機 (未偵測到)',
  terminalNotInstalledSuffix: '未安裝',
  terminalCustomOpt: '自訂終端機 (.app 路徑或指令)...',
  terminalCustomPlaceholder: '例如 /Applications/Tabby.app 或 /Applications/iTerm.app',
  terminalRescanBtn: '重新掃描',
  terminalHint: '預設使用 macOS 內建 Terminal.app；自動偵測 iTerm2、Tabby、Warp、Ghostty、WezTerm、Alacritty、kitty 等已安裝終端機。',
  propertiesSuffix: '內容',
  tabGeneral: '一般',
  tabPermissionsHash: '權限與雜湊校驗',
  sizeOnDisk: '磁碟大小',
  containsCounts: (files, folders) => `${files.toLocaleString()} 個檔案，${folders.toLocaleString()} 個資料夾`,
  createdLabel: '建立時間',
  modifiedLabel: '修改時間',
  accessedLabel: '存取時間',
  attributesLabel: '屬性',
  readonlyAttr: '唯讀',
  hiddenAttr: '隱藏',
  calcHashesBtn: '計算 MD5 / SHA-256',
  okBtn: '確定',
  cancelBtn: '取消',
  openExplorerTo: '開啟檔案總管時前往：',
  startHomeOpt: '首頁 (快速存取與最近使用的檔案)',
  startThisPcOpt: '本機 (資料夾與磁碟機)',
  habitsSection: '滑鼠與鍵盤操作習慣',
  optDoubleClick: '按兩下開啟項目 (按一下選取)',
  optEnterOpens: '按 Enter 開啟項目、按 F2 重新命名 (Windows 操作直覺)',
  optConfirmCloseLastTab: '點擊左上角關閉視窗 (×) 或關閉最後一個分頁時彈窗詢問',
  closeBehaviorSection: '關閉視窗 (×) 或最後一個分頁時的預設動作：',
  closeActionHideOpt: '僅關閉視窗，保持背景執行（預設）',
  closeActionQuitOpt: '徹底結束應用程式',
  closeBehaviorHint:
    '預設「僅關閉視窗」會將應用程式保留在 macOS Dock 背景待命，點擊 Dock 圖示即可瞬間重新展開介面；也可隨時透過 ⌘Q 徹底結束。',
  closeWindowTitle: '關閉視窗',
  closeWindowPromptMessage:
    '請選擇關閉視窗時的操作。選擇「僅關閉視窗」後，MacExplorer 將保持背景執行，點擊 Dock 圖示即可快速重新展開介面：',
  closeLastTabTitle: '關閉最後一個分頁',
  closeLastTabMessage:
    '目前僅剩最後一個分頁，請選擇關閉方式。選擇「僅關閉視窗」後，MacExplorer 將保持背景執行，點擊 Dock 圖示即可快速重新展開介面：',
  closeLastTabDontAskAgain: '記住本次選擇，下次不再詢問（可在「設定 → 一般與語言」中修改）',
  hideWindowKeepRunningBtn: '僅關閉視窗（保持執行）',
  quitAppBtn: '直接結束應用程式',
  optFoldersFirst: '排序時一律將資料夾排在檔案之前',
  viewAndMenuSection: '檢視與右鍵選單',
  optClassicContext: '預設展開完整的 Windows 10 經典右鍵選單',
  macosIntegrationSection: 'macOS 預設檔案檢視器整合 (NSFileViewer)',
  setNsFileViewerBtn: '設為預設「在資料夾中顯示」檢視器',
  resetNsFileViewerBtn: '恢復 macOS 原廠 Finder',
  dragToReorderHint: '按住上下拖曳可調整快速存取順序',
  gotItBtn: '了解',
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
  newFolderDefaultName: 'New folder',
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
  sortFolderFileHeader: 'Folders & files order',
  sortFoldersSeparate: 'Separate folders & files (Folders on top)',
  sortFoldersMixed: 'Sort folders & files together (Mixed)',
  sortFolderModeSection: 'Folder & File Sorting Mode:',
  sortFoldersSeparateDesc: 'Separate (Folders on top)',
  sortFoldersMixedDesc: 'Mixed together (By date/name)',
  checkForUpdatesMenu: 'Check for Updates…',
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
  openInTerminal: 'Open in Terminal',
  revealInFinder: 'Reveal in macOS Finder',
  optionsMenu: 'Options (Language, Terminal & Skin)...',
  open: 'Open',
  editTextFile: 'Edit',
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
  driveFreeOfTotal: (avail, total) => `${avail} free of ${total}`,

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

  settingsTitle: 'MacExplorer Settings',
  settingsTabAppearance: 'Appearance',
  settingsTabGeneral: 'General & Language',
  settingsTabSystem: 'View & System',
  settingsTabShortcuts: 'Shortcuts',
  followSystemLanguage: (current) => `🌐 Follow System Language (Default · ${current})`,

  skinStudioTitle: 'Appearance, Skin & Language Studio',
  skinStudioSubtitle: 'Windows 10/11 UX Anatomy × Configurable Visual Skins',
  uiLanguageLabel: 'UI Language',
  toolbarLayoutLabel: 'Toolbar Layout',
  windowControlsLabel: 'Window Controls',
  visualSkinsLabel: 'Visual Skins',

  terminalSectionTitle: 'Default Terminal Application (for "Terminal" & "Open in Terminal"):',
  terminalDefaultOpt: (name) => `Default — macOS Terminal (${name})`,
  terminalInstalledGroup: 'Installed Third-Party Terminals',
  terminalNotInstalledGroup: 'Other Common Terminals (Not Detected)',
  terminalNotInstalledSuffix: 'Not installed',
  terminalCustomOpt: 'Custom Terminal (.app path or command)...',
  terminalCustomPlaceholder: 'e.g. /Applications/Tabby.app or /opt/homebrew/bin/wezterm',
  terminalRescanBtn: 'Rescan',
  terminalHint: 'Defaults to macOS built-in Terminal.app; automatically detects installed terminals like iTerm2, Tabby, Warp, Ghostty, WezTerm, Alacritty, and kitty.',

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
  optConfirmCloseLastTab: 'Ask before closing the window (×) or the last open tab',
  closeBehaviorSection: 'Default action when closing window (×) or last open tab:',
  closeActionHideOpt: 'Close Window Only, Keep Running (Default)',
  closeActionQuitOpt: 'Quit Application Completely',
  closeBehaviorHint:
    'By default, "Close Window Only" hides the window while keeping MacExplorer warm in the macOS Dock so clicking the Dock icon reopens it instantly. You can still quit anytime via ⌘Q.',
  closeWindowTitle: 'Close Window',
  closeWindowPromptMessage:
    'Choose how to close this window. Choosing "Close Window Only" keeps MacExplorer running in the background so clicking the Dock icon reopens it instantly:',
  closeLastTabTitle: 'Close Last Tab',
  closeLastTabMessage:
    'This is the only open tab. Choose how to proceed. Choosing "Close Window Only" keeps MacExplorer running in the background so clicking the Dock icon reopens it instantly:',
  closeLastTabDontAskAgain: 'Remember my choice and don’t ask again (configurable in Settings → General & Language)',
  hideWindowKeepRunningBtn: 'Close Window Only (Keep Running)',
  quitAppBtn: 'Quit App',
  optFoldersFirst: 'Always group folders before files when sorting',
  viewAndMenuSection: 'View & Context Menu',
  optClassicContext: 'Always open full classic Windows 10 right-click menu by default',
  macosIntegrationSection: 'macOS Default File Viewer Integration (NSFileViewer + LaunchServices)',
  setNsFileViewerBtn: 'Set as Default Folder & "Reveal" Viewer',
  resetNsFileViewerBtn: 'Restore macOS Finder',
  nsFileViewerHint:
    'Registers both NSFileViewer and the LaunchServices public.folder handler so "Open Downloads Folder" and "Show in Finder" in Edge, Chrome, VS Code, etc. open directly in MacExplorer and highlight the target item (quit ⌘Q and reopen already-running browsers/IDEs once after enabling to refresh their cache; restoring Finder takes effect immediately).',
  nsFileViewerStatusLabel: 'Current default viewer:',
  nsFileViewerActiveBadge: 'MacExplorer (Folders & Reveal Active)',
  nsFileViewerFinderBadge: 'macOS Finder',
  nsFileViewerEnabledToast:
    'Registered NSFileViewer & LaunchServices folder handler (restart running Edge / Chrome / VS Code once via ⌘Q to apply)',
  nsFileViewerRestoredToast: 'Restored macOS Finder as default folder & reveal viewer (active immediately)',
  dragToReorderHint: 'Drag up or down to reorder Quick access',

  shortcutsTitle: 'Windows Explorer Shortcuts on macOS (Ctrl & ⌘ Dual Support)',
  shortcutsIntro: 'Both Ctrl (Windows muscle memory) and ⌘ Command (Mac layout) work interchangeably:',
  gotItBtn: 'Got it',
};

const JA_JP: UIStrings = {
  ...EN_US,
  home: 'ホーム',
  gallery: 'ギャラリー',
  quickAccess: 'クイック アクセス',
  thisPc: 'PC',
  recycleBin: 'ごみ箱',
  folders: 'フォルダー',
  devicesAndDrives: 'デバイスとドライブ',
  recentFiles: '最近使ったファイル',
  systemFolder: 'システム フォルダー',
  win11Bar: 'Win11 コマンドバー',
  win10Ribbon: 'Win10 リボン',
  langBadge: '日本語',
  back: '戻る (Alt+Left)',
  forward: '進む (Alt+Right)',
  recentLocations: '最近の場所',
  upOneLevel: '上の階層へ (Alt+Up)',
  refresh: '最新の情報に更新 (F5)',
  copyBtn: 'コピー',
  searchPlaceholder: (title) => `${title} の検索`,
  subfoldersChecked: 'サブフォルダー含む ✓',
  thisFolderOnly: '現在のフォルダーのみ',
  noSubfolders: 'サブフォルダーなし',
  newBtn: '新規作成',
  cut: '切り取り',
  copy: 'コピー',
  paste: '貼り付け',
  rename: '名前の変更',
  copyPath: 'パスのコピー',
  delete: '削除',
  sort: '並べ替え',
  view: '表示',
  extractAll: 'すべて展開',
  details: '詳細',
  preview: 'プレビュー',
  ribbonFile: 'ファイル',
  ribbonHome: 'ホーム',
  ribbonShare: '共有',
  ribbonView: '表示',
  newFolder: '新しいフォルダー',
  newFolderDefaultName: '新しいフォルダー',
  properties: 'プロパティ',
  terminal: 'ターミナル',
  options: 'オプション',
  folderItem: 'フォルダー',
  sortByHeader: '並べ替え',
  colName: '名前',
  colDateModified: '更新日時',
  colType: '種類',
  colSize: 'サイズ',
  colPermissions: 'アクセス権',
  colLocation: '場所',
  colOriginalLocation: '元の場所',
  colDateDeleted: '削除日時',
  ascending: '昇順',
  descending: '降順',
  groupByHeader: 'グループ化',
  groupNone: '(なし)',
  viewLabels: {
    'extra-large-icons': '特大アイコン',
    'large-icons': '大アイコン',
    'medium-icons': '中アイコン',
    'small-icons': '小アイコン',
    list: '一覧',
    details: '詳細',
    tiles: '並べて表示',
    content: 'コンテンツ',
  },
  compactView: 'コンパクト ビュー',
  navPane: 'ナビゲーション ウィンドウ',
  detailsPane: '詳細ウィンドウ',
  previewPane: 'プレビュー ウィンドウ',
  itemCheckboxes: '項目チェック ボックス',
  fileNameExtensions: 'ファイル名拡張子',
  hiddenItems: '隠しファイル (.dotfiles)',
  undo: '元に戻す',
  redo: 'やり直し',
  selectAll: 'すべて選択',
  selectNone: '選択解除',
  invertSelection: '選択の反転',
  compressToZip: 'ZIP ファイルに圧縮',
  openInTerminal: 'ターミナルで開く',
  revealInFinder: 'macOS Finder で表示',
  open: '開く',
  editTextFile: '編集',
  openInNewTab: '新しいタブで開く',
  pinToQuickAccess: 'クイック アクセスにピン留め',
  unpinFromQuickAccess: 'クイック アクセスからピン留めを外す',
  deleteToTrash: '削除 (ゴミ箱へ移動)',
  deletePermanently: '完全に削除',
  restoreToOriginal: '元の場所に戻す',
  showMoreOptions: 'その他のオプションを表示',
  folderIsEmpty: 'このフォルダーは空です。',
  noSearchMatches: '検索条件に一致する項目はありません。',
  recycleBinEmpty: 'ごみ箱は空です。',
  galleryBanner: (count) => `ギャラリー — すべての画像とスクリーンショット (${count} 枚)`,
  thumbnailSize: 'サムネイルのサイズ',
  recycleBinBanner: (count) => `ごみ箱 (macOS Trash) — ${count} 個の項目`,
  searchResultsFor: (q, count) => `"${q}" の検索結果 — ${count} 件`,
  driveFreeOfTotal: (avail, total) => `空き領域 ${avail} / 合計 ${total}`,
  itemsCount: (count) => `${count} 個の項目`,
  itemsSelectedCount: (count) => `${count} 個の項目を選択`,
  statusItems: (count) => `${count} 個の項目`,
  statusSelected: (count) => `${count} 個を選択`,
  statusSkinPrefix: 'テーマ',
  settingsTitle: 'MacExplorer 設定',
  settingsTabAppearance: '外観とレイアウト',
  settingsTabGeneral: '全般と言語',
  settingsTabSystem: '表示とシステム',
  settingsTabShortcuts: 'ショートカット',
  followSystemLanguage: (current) => `🌐 システム言語に従う (既定 · ${current})`,
  uiLanguageLabel: '表示言語 (UI Language)',
  terminalSectionTitle: '既定のターミナル アプリ (「ターミナルで開く」で使用):',
  terminalDefaultOpt: (name) => `既定 — macOS 標準ターミナル (${name})`,
  terminalInstalledGroup: 'インストール済みのターミナル',
  terminalNotInstalledGroup: 'その他の一般的なターミナル (未検出)',
  terminalNotInstalledSuffix: '未インストール',
  terminalCustomOpt: 'カスタム ターミナル (.app パスまたはコマンド)...',
  terminalRescanBtn: '再スキャン',
  terminalHint: '既定は macOS 標準の Terminal.app です。iTerm2、Tabby、Warp、Ghostty、WezTerm、Alacritty、kitty などを自動検出します。',
  openExplorerTo: 'エクスプローラーで開く対象:',
  startHomeOpt: 'ホーム (クイック アクセスと最近のファイル)',
  startThisPcOpt: 'PC (フォルダーとドライブ)',
  okBtn: 'OK',
  cancelBtn: 'キャンセル',
  gotItBtn: '閉じる',
};

const KO_KR: UIStrings = {
  ...EN_US,
  home: '홈',
  gallery: '갤러리',
  quickAccess: '바로 가기',
  thisPc: '내 PC',
  recycleBin: '휴지통',
  folders: '폴더',
  devicesAndDrives: '장치 및 드라이브',
  recentFiles: '최근 파일',
  systemFolder: '시스템 폴더',
  win11Bar: 'Win11 명령 모음',
  win10Ribbon: 'Win10 리본',
  langBadge: '한국어',
  back: '뒤로 (Alt+Left)',
  forward: '앞으로 (Alt+Right)',
  upOneLevel: '상위 폴더로 (Alt+Up)',
  refresh: '새로 고침 (F5)',
  copyBtn: '복사',
  searchPlaceholder: (title) => `${title} 검색`,
  subfoldersChecked: '하위 폴더 포함 ✓',
  thisFolderOnly: '현재 폴더만',
  newBtn: '새로 만들기',
  cut: '잘라내기',
  copy: '복사',
  paste: '붙여넣기',
  rename: '이름 바꾸기',
  copyPath: '경로 복사',
  delete: '삭제',
  sort: '정렬',
  view: '보기',
  extractAll: '압축 풀기',
  details: '세부 정보',
  preview: '미리 보기',
  ribbonFile: '파일',
  ribbonHome: '홈',
  ribbonShare: '공유',
  ribbonView: '보기',
  newFolder: '새 폴더',
  newFolderDefaultName: '새 폴더',
  properties: '속성',
  terminal: '터미널',
  options: '옵션',
  folderItem: '폴더',
  sortByHeader: '정렬 기준',
  colName: '이름',
  colDateModified: '수정한 날짜',
  colType: '유형',
  colSize: '크기',
  colPermissions: '권한',
  colLocation: '위치',
  ascending: '오름차순',
  descending: '내림차순',
  groupByHeader: '분류 방법',
  groupNone: '(없음)',
  viewLabels: {
    'extra-large-icons': '아주 큰 아이콘',
    'large-icons': '큰 아이콘',
    'medium-icons': '보통 아이콘',
    'small-icons': '작은 아이콘',
    list: '목록',
    details: '자세히',
    tiles: '타일',
    content: '내용',
  },
  compactView: '간단히 보기',
  navPane: '탐색 창',
  detailsPane: '세부 정보 창',
  previewPane: '미리 보기 창',
  itemCheckboxes: '항목 확인란',
  fileNameExtensions: '파일 확장명',
  hiddenItems: '숨긴 항목 (.dotfiles)',
  undo: '실행 취소',
  redo: '다시 실행',
  selectAll: '모두 선택',
  selectNone: '선택 해제',
  invertSelection: '선택 반전',
  compressToZip: 'ZIP 파일로 압축',
  openInTerminal: '터미널에서 열기',
  revealInFinder: 'macOS Finder에서 보기',
  open: '열기',
  editTextFile: '편집',
  openInNewTab: '새 탭에서 열기',
  pinToQuickAccess: '바로 가기에 고정',
  unpinFromQuickAccess: '바로 가기에서 고정 해제',
  deleteToTrash: '삭제 (휴지통으로 이동)',
  deletePermanently: '영구 삭제',
  restoreToOriginal: '원래 위치로 복원',
  showMoreOptions: '추가 옵션 표시',
  folderIsEmpty: '이 폴더는 비어 있습니다.',
  noSearchMatches: '검색 조건과 일치하는 항목이 없습니다.',
  recycleBinEmpty: '휴지통이 비어 있습니다.',
  galleryBanner: (count) => `갤러리 — 모든 사진 및 스크린샷 (${count}장)`,
  thumbnailSize: '축소판 크기',
  searchResultsFor: (q, count) => `"${q}" 검색 결과 — ${count}개 일치`,
  driveFreeOfTotal: (avail, total) => `${total} 중 ${avail} 사용 가능`,
  itemsCount: (count) => `${count}개 항목`,
  itemsSelectedCount: (count) => `${count}개 항목 선택됨`,
  statusItems: (count) => `${count}개 항목`,
  statusSelected: (count) => `${count}개 선택됨`,
  statusSkinPrefix: '스킨',
  settingsTitle: 'MacExplorer 설정',
  settingsTabAppearance: '모양 및 레이아웃',
  settingsTabGeneral: '일반 및 언어',
  settingsTabSystem: '보기 및 시스템',
  settingsTabShortcuts: '단축키',
  followSystemLanguage: (current) => `🌐 시스템 언어 따르기 (기본값 · ${current})`,
  uiLanguageLabel: '인터페이스 언어 (UI Language)',
  terminalSectionTitle: '기본 터미널 앱 ("터미널에서 열기" 실행 대상):',
  terminalDefaultOpt: (name) => `기본값 — macOS 기본 터미널 (${name})`,
  terminalInstalledGroup: '설치된 터미널 앱',
  terminalNotInstalledGroup: '기타 주요 터미널 (미설치)',
  terminalNotInstalledSuffix: '미설치',
  terminalCustomOpt: '사용자 지정 터미널 (.app 경로 또는 명령어)...',
  terminalRescanBtn: '다시 스캔',
  terminalHint: '기본적으로 macOS 내장 Terminal.app을 사용하며, 설치된 iTerm2, Tabby, Warp, Ghostty, WezTerm, Alacritty, kitty를 자동 감지합니다.',
  openExplorerTo: '파일 탐색기 열기 위치:',
  startHomeOpt: '홈 (바로 가기 및 최근 파일)',
  startThisPcOpt: '내 PC (폴더 및 드라이브)',
  okBtn: '확인',
  cancelBtn: '취소',
  gotItBtn: '확인',
};

const DE_DE: UIStrings = {
  ...EN_US,
  home: 'Start',
  gallery: 'Galerie',
  quickAccess: 'Schnellzugriff',
  thisPc: 'Dieser PC',
  recycleBin: 'Papierkorb',
  folders: 'Ordner',
  devicesAndDrives: 'Geräte und Laufwerke',
  recentFiles: 'Zuletzt verwendete Dateien',
  systemFolder: 'Systemordner',
  langBadge: 'DE',
  back: 'Zurück (Alt+Left)',
  forward: 'Vorwärts (Alt+Right)',
  upOneLevel: 'Eine Ebene nach oben (Alt+Up)',
  refresh: 'Aktualisieren (F5)',
  copyBtn: 'Kopieren',
  searchPlaceholder: (title) => `${title} durchsuchen`,
  subfoldersChecked: 'Unterordner ✓',
  thisFolderOnly: 'Nur dieser Ordner',
  newBtn: 'Neu',
  cut: 'Ausschneiden',
  copy: 'Kopieren',
  paste: 'Einfügen',
  rename: 'Umbenennen',
  copyPath: 'Pfad kopieren',
  delete: 'Löschen',
  sort: 'Sortieren',
  view: 'Ansicht',
  extractAll: 'Alle extrahieren',
  details: 'Details',
  preview: 'Vorschau',
  ribbonFile: 'Datei',
  ribbonHome: 'Start',
  ribbonShare: 'Freigeben',
  ribbonView: 'Ansicht',
  newFolder: 'Neuer Ordner',
  newFolderDefaultName: 'Neuer Ordner',
  properties: 'Eigenschaften',
  terminal: 'Terminal',
  options: 'Optionen',
  folderItem: 'Ordner',
  sortByHeader: 'Sortieren nach',
  colName: 'Name',
  colDateModified: 'Änderungsdatum',
  colType: 'Typ',
  colSize: 'Größe',
  colPermissions: 'Berechtigungen',
  colLocation: 'Pfad',
  ascending: 'Aufsteigend',
  descending: 'Absteigend',
  groupByHeader: 'Gruppieren nach',
  groupNone: '(Keine)',
  viewLabels: {
    'extra-large-icons': 'Extra große Symbole',
    'large-icons': 'Große Symbole',
    'medium-icons': 'Mittelgroße Symbole',
    'small-icons': 'Kleine Symbole',
    list: 'Liste',
    details: 'Details',
    tiles: 'Kacheln',
    content: 'Inhalt',
  },
  compactView: 'Kompakte Ansicht',
  navPane: 'Navigationsbereich',
  detailsPane: 'Detailbereich',
  previewPane: 'Vorschaubereich',
  itemCheckboxes: 'Elementkontrollkästchen',
  fileNameExtensions: 'Dateinamenerweiterungen',
  hiddenItems: 'Ausgeblendete Elemente (.dotfiles)',
  undo: 'Rückgängig',
  redo: 'Wiederholen',
  selectAll: 'Alles auswählen',
  selectNone: 'Auswahl aufheben',
  invertSelection: 'Auswahl umkehren',
  compressToZip: 'Als ZIP-Datei komprimieren',
  openInTerminal: 'Im Terminal öffnen',
  revealInFinder: 'Im macOS Finder anzeigen',
  open: 'Öffnen',
  editTextFile: 'Bearbeiten',
  openInNewTab: 'In neuem Tab öffnen',
  pinToQuickAccess: 'An Schnellzugriff anheften',
  unpinFromQuickAccess: 'Vom Schnellzugriff lösen',
  deleteToTrash: 'Löschen (In den Papierkorb)',
  deletePermanently: 'Endgültig löschen',
  restoreToOriginal: 'Am Ursprungsort wiederherstellen',
  folderIsEmpty: 'Dieser Ordner ist leer.',
  noSearchMatches: 'Keine Elemente entsprechen Ihrer Suche.',
  recycleBinEmpty: 'Der Papierkorb ist leer.',
  thumbnailSize: 'Miniaturansichtsgröße',
  driveFreeOfTotal: (avail, total) => `${avail} frei von ${total}`,
  itemsCount: (count) => `${count} Element${count === 1 ? '' : 'e'}`,
  itemsSelectedCount: (count) => `${count} ausgewählt`,
  statusItems: (count) => `${count} Element${count === 1 ? '' : 'e'}`,
  statusSelected: (count) => `${count} ausgewählt`,
  statusSkinPrefix: 'Design',
  settingsTitle: 'MacExplorer Einstellungen',
  settingsTabAppearance: 'Darstellung',
  settingsTabGeneral: 'Allgemein & Sprache',
  settingsTabSystem: 'Ansicht & System',
  settingsTabShortcuts: 'Tastenkürzel',
  followSystemLanguage: (current) => `🌐 Systemsprache verwenden (Standard · ${current})`,
  uiLanguageLabel: 'Oberflächensprache (UI Language)',
  terminalSectionTitle: 'Standard-Terminal-App (für „Terminal“):',
  terminalDefaultOpt: (name) => `Standard — macOS Terminal (${name})`,
  terminalInstalledGroup: 'Installierte Terminals',
  terminalNotInstalledGroup: 'Weitere gängige Terminals (nicht erkannt)',
  terminalNotInstalledSuffix: 'Nicht installiert',
  terminalCustomOpt: 'Benutzerdefiniertes Terminal (.app-Pfad)...',
  terminalRescanBtn: 'Neu scannen',
  terminalHint: 'Standardmäßig macOS Terminal.app; erkennt installierte Terminals wie iTerm2, Tabby, Warp, Ghostty, WezTerm, Alacritty und kitty.',
  okBtn: 'OK',
  cancelBtn: 'Abbrechen',
};

const FR_FR: UIStrings = {
  ...EN_US,
  home: 'Accueil',
  gallery: 'Galerie',
  quickAccess: 'Accès rapide',
  thisPc: 'Ce PC',
  recycleBin: 'Corbeille',
  folders: 'Dossiers',
  devicesAndDrives: 'Périphériques et lecteurs',
  recentFiles: 'Fichiers récents',
  systemFolder: 'Dossier système',
  langBadge: 'FR',
  back: 'Précédent (Alt+Left)',
  forward: 'Suivant (Alt+Right)',
  upOneLevel: 'Dossier parent (Alt+Up)',
  refresh: 'Actualiser (F5)',
  copyBtn: 'Copier',
  searchPlaceholder: (title) => `Rechercher dans ${title}`,
  subfoldersChecked: 'Sous-dossiers ✓',
  thisFolderOnly: 'Ce dossier',
  newBtn: 'Nouveau',
  cut: 'Couper',
  copy: 'Copier',
  paste: 'Coller',
  rename: 'Renommer',
  copyPath: 'Copier le chemin',
  delete: 'Supprimer',
  sort: 'Trier',
  view: 'Affichage',
  extractAll: 'Tout extraire',
  details: 'Détails',
  preview: 'Aperçu',
  ribbonFile: 'Fichier',
  ribbonHome: 'Accueil',
  ribbonShare: 'Partage',
  ribbonView: 'Affichage',
  newFolder: 'Nouveau dossier',
  newFolderDefaultName: 'Nouveau dossier',
  properties: 'Propriétés',
  terminal: 'Terminal',
  options: 'Options',
  folderItem: 'Dossier',
  sortByHeader: 'Trier par',
  colName: 'Nom',
  colDateModified: 'Modifié le',
  colType: 'Type',
  colSize: 'Taille',
  colPermissions: 'Permissions',
  colLocation: 'Emplacement',
  ascending: 'Croissant',
  descending: 'Décroissant',
  groupByHeader: 'Regrouper par',
  groupNone: '(Aucun)',
  viewLabels: {
    'extra-large-icons': 'Très grandes icônes',
    'large-icons': 'Grandes icônes',
    'medium-icons': 'Icônes moyennes',
    'small-icons': 'Petites icônes',
    list: 'Liste',
    details: 'Détails',
    tiles: 'Mosaïques',
    content: 'Contenu',
  },
  compactView: 'Affichage compact',
  navPane: 'Volet de navigation',
  detailsPane: 'Volet des détails',
  previewPane: 'Volet de visualisation',
  itemCheckboxes: 'Cases à cocher des éléments',
  fileNameExtensions: 'Extensions de noms de fichiers',
  hiddenItems: 'Éléments masqués (.dotfiles)',
  undo: 'Annuler',
  redo: 'Rétablir',
  selectAll: 'Tout sélectionner',
  selectNone: 'Aucune sélection',
  invertSelection: 'Inverser la sélection',
  compressToZip: 'Compresser en fichier ZIP',
  openInTerminal: 'Ouvrir dans le Terminal',
  revealInFinder: 'Afficher dans le Finder macOS',
  open: 'Ouvrir',
  editTextFile: 'Modifier',
  openInNewTab: 'Ouvrir dans un nouvel onglet',
  pinToQuickAccess: 'Épingler à Accès rapide',
  unpinFromQuickAccess: 'Désépingler d’Accès rapide',
  deleteToTrash: 'Supprimer (Corbeille)',
  deletePermanently: 'Supprimer définitivement',
  restoreToOriginal: 'Restaurer à l’emplacement d’origine',
  folderIsEmpty: 'Ce dossier est vide.',
  noSearchMatches: 'Aucun élément ne correspond à votre recherche.',
  recycleBinEmpty: 'La Corbeille est vide.',
  thumbnailSize: 'Taille des vignettes',
  driveFreeOfTotal: (avail, total) => `${avail} libres sur ${total}`,
  itemsCount: (count) => `${count} élément${count > 1 ? 's' : ''}`,
  itemsSelectedCount: (count) => `${count} sélectionné${count > 1 ? 's' : ''}`,
  statusItems: (count) => `${count} élément${count > 1 ? 's' : ''}`,
  statusSelected: (count) => `${count} sélectionné${count > 1 ? 's' : ''}`,
  statusSkinPrefix: 'Thème',
  settingsTitle: 'Paramètres MacExplorer',
  settingsTabAppearance: 'Apparence',
  settingsTabGeneral: 'Général et langue',
  settingsTabSystem: 'Affichage et système',
  settingsTabShortcuts: 'Raccourcis',
  followSystemLanguage: (current) => `🌐 Suivre la langue du système (Par défaut · ${current})`,
  uiLanguageLabel: 'Langue de l’interface (UI Language)',
  terminalSectionTitle: 'Application Terminal par défaut :',
  terminalDefaultOpt: (name) => `Par défaut — Terminal macOS (${name})`,
  terminalInstalledGroup: 'Terminaux installés',
  terminalNotInstalledGroup: 'Autres terminaux courants (non détectés)',
  terminalNotInstalledSuffix: 'Non installé',
  terminalCustomOpt: 'Terminal personnalisé (.app ou commande)...',
  terminalRescanBtn: 'Analyser',
  terminalHint: 'Utilise Terminal.app de macOS par défaut ; détecte automatiquement iTerm2, Tabby, Warp, Ghostty, WezTerm, Alacritty et kitty.',
  okBtn: 'OK',
  cancelBtn: 'Annuler',
};

const ES_ES: UIStrings = {
  ...EN_US,
  home: 'Inicio',
  gallery: 'Galería',
  quickAccess: 'Acceso rápido',
  thisPc: 'Este equipo',
  recycleBin: 'Papelera de reciclaje',
  folders: 'Carpetas',
  devicesAndDrives: 'Dispositivos y unidades',
  recentFiles: 'Archivos recientes',
  systemFolder: 'Carpeta del sistema',
  langBadge: 'ES',
  back: 'Atrás (Alt+Left)',
  forward: 'Adelante (Alt+Right)',
  upOneLevel: 'Subir un nivel (Alt+Up)',
  refresh: 'Actualizar (F5)',
  copyBtn: 'Copiar',
  searchPlaceholder: (title) => `Buscar en ${title}`,
  subfoldersChecked: 'Subcarpetas ✓',
  thisFolderOnly: 'Solo esta carpeta',
  newBtn: 'Nuevo',
  cut: 'Cortar',
  copy: 'Copiar',
  paste: 'Pegar',
  rename: 'Cambiar nombre',
  copyPath: 'Copiar ruta',
  delete: 'Eliminar',
  sort: 'Ordenar',
  view: 'Ver',
  extractAll: 'Extraer todo',
  details: 'Detalles',
  preview: 'Vista previa',
  ribbonFile: 'Archivo',
  ribbonHome: 'Inicio',
  ribbonShare: 'Compartir',
  ribbonView: 'Vista',
  newFolder: 'Nueva carpeta',
  newFolderDefaultName: 'Nueva carpeta',
  properties: 'Propiedades',
  terminal: 'Terminal',
  options: 'Opciones',
  folderItem: 'Carpeta',
  sortByHeader: 'Ordenar por',
  colName: 'Nombre',
  colDateModified: 'Fecha de modificación',
  colType: 'Tipo',
  colSize: 'Tamaño',
  colPermissions: 'Permisos',
  colLocation: 'Ubicación',
  ascending: 'Ascendente',
  descending: 'Descendente',
  groupByHeader: 'Agrupar por',
  groupNone: '(Ninguno)',
  viewLabels: {
    'extra-large-icons': 'Iconos muy grandes',
    'large-icons': 'Iconos grandes',
    'medium-icons': 'Iconos medianos',
    'small-icons': 'Iconos pequeños',
    list: 'Lista',
    details: 'Detalles',
    tiles: 'Mosaicos',
    content: 'Contenido',
  },
  compactView: 'Vista compacta',
  navPane: 'Panel de navegación',
  detailsPane: 'Panel de detalles',
  previewPane: 'Panel de vista previa',
  itemCheckboxes: 'Casillas de elemento',
  fileNameExtensions: 'Extensiones de nombre de archivo',
  hiddenItems: 'Elementos ocultos (.dotfiles)',
  undo: 'Deshacer',
  redo: 'Rehacer',
  selectAll: 'Seleccionar todo',
  selectNone: 'Seleccionar ninguno',
  invertSelection: 'Invertir selección',
  compressToZip: 'Comprimir en archivo ZIP',
  openInTerminal: 'Abrir en Terminal',
  revealInFinder: 'Mostrar en Finder de macOS',
  open: 'Abrir',
  editTextFile: 'Editar',
  openInNewTab: 'Abrir en una pestaña nueva',
  pinToQuickAccess: 'Anclar a Acceso rápido',
  unpinFromQuickAccess: 'Desanclar de Acceso rápido',
  deleteToTrash: 'Eliminar (Mover a la Papelera)',
  deletePermanently: 'Eliminar permanentemente',
  restoreToOriginal: 'Restaurar a la ubicación original',
  folderIsEmpty: 'Esta carpeta está vacía.',
  noSearchMatches: 'Ningún elemento coincide con su búsqueda.',
  recycleBinEmpty: 'La Papelera está vacía.',
  thumbnailSize: 'Tamaño de miniatura',
  driveFreeOfTotal: (avail, total) => `${avail} disponibles de ${total}`,
  itemsCount: (count) => `${count} elemento${count === 1 ? '' : 's'}`,
  itemsSelectedCount: (count) => `${count} seleccionado${count === 1 ? '' : 's'}`,
  statusItems: (count) => `${count} elemento${count === 1 ? '' : 's'}`,
  statusSelected: (count) => `${count} seleccionado${count === 1 ? '' : 's'}`,
  statusSkinPrefix: 'Tema',
  settingsTitle: 'Configuración de MacExplorer',
  settingsTabAppearance: 'Apariencia',
  settingsTabGeneral: 'General e idioma',
  settingsTabSystem: 'Vista y sistema',
  settingsTabShortcuts: 'Atajos',
  followSystemLanguage: (current) => `🌐 Seguir idioma del sistema (Predeterminado · ${current})`,
  uiLanguageLabel: 'Idioma de la interfaz (UI Language)',
  terminalSectionTitle: 'Aplicación de Terminal predeterminada:',
  terminalDefaultOpt: (name) => `Predeterminado — Terminal de macOS (${name})`,
  terminalInstalledGroup: 'Terminales instalados',
  terminalNotInstalledGroup: 'Otros terminales comunes (no detectados)',
  terminalNotInstalledSuffix: 'No instalado',
  terminalCustomOpt: 'Terminal personalizado (ruta .app o comando)...',
  terminalRescanBtn: 'Reescanear',
  terminalHint: 'Usa Terminal.app de macOS por defecto; detecta automáticamente iTerm2, Tabby, Warp, Ghostty, WezTerm, Alacritty y kitty.',
  okBtn: 'Aceptar',
  cancelBtn: 'Cancelar',
};

const DICTIONARIES: Record<UILanguage, UIStrings> = {
  'zh-CN': ZH_CN,
  'zh-TW': ZH_TW,
  'en-US': EN_US,
  'ja-JP': JA_JP,
  'ko-KR': KO_KR,
  'de-DE': DE_DE,
  'fr-FR': FR_FR,
  'es-ES': ES_ES,
};

export function getStrings(lang: UILanguage): UIStrings {
  return DICTIONARIES[lang] || EN_US;
}

const KNOWN_FOLDER_MAP: Partial<Record<UILanguage, Record<string, string>>> = {
  'zh-CN': {
    Desktop: '桌面',
    Downloads: '下载',
    Documents: '文档',
    Pictures: '图片',
    Music: '音乐',
    Movies: '视频',
    Videos: '视频',
    Applications: '应用程序',
    'iCloud Drive': 'iCloud 云盘',
  },
  'zh-TW': {
    Desktop: '桌面',
    Downloads: '下載',
    Documents: '文件',
    Pictures: '圖片',
    Music: '音樂',
    Movies: '影片',
    Videos: '影片',
    Applications: '應用程式',
    'iCloud Drive': 'iCloud 雲碟',
  },
  'ja-JP': {
    Desktop: 'デスクトップ',
    Downloads: 'ダウンロード',
    Documents: '書類',
    Pictures: 'ピクチャ',
    Music: 'ミュージック',
    Movies: 'ムービー',
    Videos: 'ビデオ',
    Applications: 'アプリケーション',
    'iCloud Drive': 'iCloud Drive',
  },
  'ko-KR': {
    Desktop: '데스크탑',
    Downloads: '다운로드',
    Documents: '문서',
    Pictures: '사진',
    Music: '음악',
    Movies: '동영상',
    Videos: '동영상',
    Applications: '응용 프로그램',
    'iCloud Drive': 'iCloud Drive',
  },
  'de-DE': {
    Desktop: 'Schreibtisch',
    Downloads: 'Downloads',
    Documents: 'Dokumente',
    Pictures: 'Bilder',
    Music: 'Musik',
    Movies: 'Filme',
    Videos: 'Videos',
    Applications: 'Programme',
  },
  'fr-FR': {
    Desktop: 'Bureau',
    Downloads: 'Téléchargements',
    Documents: 'Documents',
    Pictures: 'Images',
    Music: 'Musique',
    Movies: 'Vidéos',
    Videos: 'Vidéos',
    Applications: 'Applications',
  },
  'es-ES': {
    Desktop: 'Escritorio',
    Downloads: 'Descargas',
    Documents: 'Documentos',
    Pictures: 'Imágenes',
    Music: 'Música',
    Movies: 'Películas',
    Videos: 'Vídeos',
    Applications: 'Aplicaciones',
  },
};

export function translateFolderName(name: string, lang: UILanguage): string {
  const table = KNOWN_FOLDER_MAP[lang];
  return (table && table[name]) || name;
}

const KIND_ZH_CN: Record<string, string> = {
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

const KIND_ZH_TW: Record<string, string> = {
  'File folder': '資料夾',
  'macOS Application (.app)': 'macOS 應用程式 (.app)',
  'Rust Source File': 'Rust 原始碼',
  'TypeScript Source': 'TypeScript 原始碼',
  'JavaScript File': 'JavaScript 檔案',
  'Python Script': 'Python 指令碼',
  'Configuration File': '設定檔',
  'Shell Script': 'Shell 指令碼',
  'Markdown Document': 'Markdown 文件',
  'Text Document': '文字文件',
  'PDF Document': 'PDF 文件',
  'PNG Image': 'PNG 影像',
  'JPEG Image': 'JPEG 影像',
  'GIF Image': 'GIF 影像',
  'SVG Vector Image': 'SVG 向量圖',
  'WebP Image': 'WebP 影像',
  'Video Clip': '視訊短片',
  'Audio File': '音訊檔案',
  'Compressed (zipped) Folder': '壓縮 (zipped) 資料夾',
  'Archive File': '封存壓縮檔',
  'macOS Disk Image / Installer': 'macOS 磁碟映像 / 安裝程式',
  'Unix Executable': 'Unix 可執行檔',
  File: '檔案',
};

const KIND_OTHER: Partial<Record<UILanguage, Record<string, string>>> = {
  'ja-JP': {
    'File folder': 'ファイル フォルダー',
    'Text Document': 'テキスト ドキュメント',
    'Markdown Document': 'Markdown ドキュメント',
    'PDF Document': 'PDF ドキュメント',
    'PNG Image': 'PNG 画像',
    'JPEG Image': 'JPEG 画像',
    'Compressed (zipped) Folder': '圧縮 (zip 形式) フォルダー',
    File: 'ファイル',
  },
  'ko-KR': {
    'File folder': '파일 폴더',
    'Text Document': '텍스트 문서',
    'Markdown Document': 'Markdown 문서',
    'PDF Document': 'PDF 문서',
    'PNG Image': 'PNG 이미지',
    'JPEG Image': 'JPEG 이미지',
    'Compressed (zipped) Folder': '압축(ZIP) 폴더',
    File: '파일',
  },
  'de-DE': {
    'File folder': 'Dateiordner',
    'Text Document': 'Textdokument',
    'PDF Document': 'PDF-Dokument',
    'PNG Image': 'PNG-Bild',
    'JPEG Image': 'JPEG-Bild',
    'Compressed (zipped) Folder': 'ZIP-komprimierter Ordner',
    File: 'Datei',
  },
  'fr-FR': {
    'File folder': 'Dossier de fichiers',
    'Text Document': 'Document texte',
    'PDF Document': 'Document PDF',
    'PNG Image': 'Image PNG',
    'JPEG Image': 'Image JPEG',
    'Compressed (zipped) Folder': 'Dossier compressé (zip)',
    File: 'Fichier',
  },
  'es-ES': {
    'File folder': 'Carpeta de archivos',
    'Text Document': 'Documento de texto',
    'PDF Document': 'Documento PDF',
    'PNG Image': 'Imagen PNG',
    'JPEG Image': 'Imagen JPEG',
    'Compressed (zipped) Folder': 'Carpeta comprimida (en zip)',
    File: 'Archivo',
  },
};

export function translateKind(kind: string, lang: UILanguage): string {
  if (lang === 'zh-CN') {
    if (KIND_ZH_CN[kind]) return KIND_ZH_CN[kind];
    if (kind.endsWith(' File')) return `${kind.slice(0, -5)} 文件`;
    return kind;
  }
  if (lang === 'zh-TW') {
    if (KIND_ZH_TW[kind]) return KIND_ZH_TW[kind];
    if (KIND_ZH_CN[kind]) return KIND_ZH_CN[kind];
    if (kind.endsWith(' File')) return `${kind.slice(0, -5)} 檔案`;
    return kind;
  }
  const other = KIND_OTHER[lang];
  if (other && other[kind]) return other[kind];
  return kind;
}

export interface ColumnMenuStrings {
  columnsHeader: string;
  showCreatedColumn: string;
  showPermissionsColumn: string;
  resetColumnWidths: string;
}

const COLUMN_MENU_STRINGS: Record<UILanguage, ColumnMenuStrings> = {
  'zh-CN': {
    columnsHeader: '显示列',
    showCreatedColumn: '在列表视图中显示“创建日期”列',
    showPermissionsColumn: '在详细信息视图中显示“权限”列',
    resetColumnWidths: '重置默认列宽',
  },
  'zh-TW': {
    columnsHeader: '顯示欄位',
    showCreatedColumn: '在列表檢視中顯示「建立日期」欄位',
    showPermissionsColumn: '在詳細資料檢視中顯示「權限」欄位',
    resetColumnWidths: '重設預設欄寬',
  },
  'en-US': {
    columnsHeader: 'Visible Columns',
    showCreatedColumn: 'Show "Date created" column in list views',
    showPermissionsColumn: 'Show "Permissions" column in Details view',
    resetColumnWidths: 'Reset default column widths',
  },
  'ja-JP': {
    columnsHeader: '表示する列',
    showCreatedColumn: '一覧表示で「作成日時」列を表示する',
    showPermissionsColumn: '詳細表示で「アクセス権」列を表示する',
    resetColumnWidths: '列幅を既定値に戻す',
  },
  'ko-KR': {
    columnsHeader: '표시할 열',
    showCreatedColumn: '목록 보기에 "만든 날짜" 열 표시',
    showPermissionsColumn: '자세히 보기에 "권한" 열 표시',
    resetColumnWidths: '기본 열 너비로 초기화',
  },
  'de-DE': {
    columnsHeader: 'Sichtbare Spalten',
    showCreatedColumn: 'Spalte „Erstelldatum“ in Listenansichten anzeigen',
    showPermissionsColumn: 'Spalte „Berechtigungen“ in Detailansicht anzeigen',
    resetColumnWidths: 'Standard-Spaltenbreiten zurücksetzen',
  },
  'fr-FR': {
    columnsHeader: 'Colonnes affichées',
    showCreatedColumn: 'Afficher la colonne « Date de création »',
    showPermissionsColumn: 'Afficher la colonne « Autorisations » dans Détails',
    resetColumnWidths: 'Réinitialiser la largeur des colonnes',
  },
  'es-ES': {
    columnsHeader: 'Columnas visibles',
    showCreatedColumn: 'Mostrar columna «Fecha de creación» en listas',
    showPermissionsColumn: 'Mostrar columna «Permisos» en vista Detalles',
    resetColumnWidths: 'Restablecer ancho de columnas',
  },
};

export function getColumnMenuStrings(lang: UILanguage): ColumnMenuStrings {
  return COLUMN_MENU_STRINGS[lang] || COLUMN_MENU_STRINGS['en-US'];
}

