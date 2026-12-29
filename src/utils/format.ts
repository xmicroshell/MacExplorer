import type {
  FileEntry,
  GroupByField,
  SkinDefinition,
  SortDirection,
  SortField,
  UILanguage,
} from '../api/types';
import { getStrings, isChineseLanguage } from './i18n';

export const SKIN_CATALOG: SkinDefinition[] = [
  {
    id: 'liquid-glass-light',
    name: 'macOS Liquid Glass (Daylight)',
    subtitle: 'Apple Tahoe 液态玻璃折射 + 高光边缘，最契合 macOS 原生质感',
    family: 'liquid-glass',
    isDark: false,
    recommendedToolbar: 'win11-command',
    swatchBg: 'linear-gradient(135deg, #dbeafe 0%, #e0e7ff 50%, #fce7f3 100%)',
    swatchSurface: 'rgba(255, 255, 255, 0.68)',
    swatchAccent: '#007aff',
  },
  {
    id: 'liquid-glass-dark',
    name: 'macOS Liquid Glass (Midnight)',
    subtitle: '深色磨砂液态玻璃 + 暗夜星云折射高光边框',
    family: 'liquid-glass',
    isDark: true,
    recommendedToolbar: 'win11-command',
    swatchBg: 'linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #172554 100%)',
    swatchSurface: 'rgba(30, 41, 59, 0.66)',
    swatchAccent: '#0a84ff',
  },
  {
    id: 'win11-light',
    name: 'Windows 11 Fluent Mica (Light)',
    subtitle: '原汁原味 Win11 24H2 云母材质、圆角标签与 Segoe 视觉规范',
    family: 'win11',
    isDark: false,
    recommendedToolbar: 'win11-command',
    swatchBg: '#eff4f9',
    swatchSurface: '#ffffff',
    swatchAccent: '#0067c0',
  },
  {
    id: 'win11-dark',
    name: 'Windows 11 Fluent Mica (Dark)',
    subtitle: '原版 Win11 深色云母面板与冰蓝高亮指示条',
    family: 'win11',
    isDark: true,
    recommendedToolbar: 'win11-command',
    swatchBg: '#202020',
    swatchSurface: '#191919',
    swatchAccent: '#60cdff',
  },
  {
    id: 'win10-light',
    name: 'Windows 10 Classic Aero',
    subtitle: '经典直角边框、高对比浅蓝选区框 (#CCE8FF)，搭配 Ribbon 功能区最佳',
    family: 'win10',
    isDark: false,
    recommendedToolbar: 'win10-ribbon',
    swatchBg: '#f5f6f7',
    swatchSurface: '#ffffff',
    swatchAccent: '#0078d7',
  },
  {
    id: 'jetbrains-dark',
    name: 'JetBrains Islands (Dark)',
    subtitle: 'IntelliJ / RustRover New UI 悬浮岛屿布局 + JetBrains Mono 等宽排版',
    family: 'jetbrains',
    isDark: true,
    recommendedToolbar: 'win11-command',
    swatchBg: '#1e1f22',
    swatchSurface: '#2b2d30',
    swatchAccent: '#3574f0',
  },
  {
    id: 'jetbrains-light',
    name: 'JetBrains Islands (Light)',
    subtitle: '清爽浅色悬浮岛屿工作区 + 高密度开发者文件表格',
    family: 'jetbrains',
    isDark: false,
    recommendedToolbar: 'win11-command',
    swatchBg: '#ebecf0',
    swatchSurface: '#ffffff',
    swatchAccent: '#3574f0',
  },
  {
    id: 'vscode-dark',
    name: 'VS Code Modern (Dark)',
    subtitle: 'VS Code Dark Modern 配色、#0078D4 焦点框与标志性蓝色底部状态栏',
    family: 'vscode',
    isDark: true,
    recommendedToolbar: 'win11-command',
    swatchBg: '#181818',
    swatchSurface: '#1f1f1f',
    swatchAccent: '#0078d4',
  },
  {
    id: 'vscode-light',
    name: 'VS Code Modern (Light)',
    subtitle: 'VS Code Light Modern 明亮极客极简风格',
    family: 'vscode',
    isDark: false,
    recommendedToolbar: 'win11-command',
    swatchBg: '#f8f8f8',
    swatchSurface: '#ffffff',
    swatchAccent: '#005fb8',
  },
];

export function formatBytes(bytes: number, isDir = false): string {
  if (isDir) return '';
  if (bytes === 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb)).toLocaleString()} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  const gb = mb / 1024;
  if (gb < 1024) return `${gb.toFixed(gb >= 100 ? 0 : 2)} GB`;
  const tb = gb / 1024;
  return `${tb.toFixed(2)} TB`;
}

export function formatDriveCapacity(
  availBytes: number,
  totalBytes: number,
  lang: UILanguage = 'zh-CN'
): string {
  const fmt = (b: number) => {
    const gb = b / (1024 * 1024 * 1024);
    if (gb >= 1000) return `${(gb / 1024).toFixed(2)} TB`;
    if (gb >= 1) return `${gb.toFixed(gb >= 100 ? 0 : 1)} GB`;
    const mb = b / (1024 * 1024);
    return `${mb.toFixed(0)} MB`;
  };
  return getStrings(lang).driveFreeOfTotal(fmt(availBytes), fmt(totalBytes));
}

export function isValidTimestamp(ms?: number | null): ms is number {
  return ms !== null && ms !== undefined && Number.isFinite(ms);
}

export function formatDateTime(ms?: number | null): string {
  if (!isValidTimestamp(ms)) return '—';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '—';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}/${mm}/${dd} ${hh}:${min}`;
}

export function displayFileName(entry: FileEntry, showExtensions: boolean): string {
  if (showExtensions || entry.isDir || !entry.extension || entry.name.startsWith('.')) {
    return entry.name;
  }
  const suffix = `.${entry.extension}`;
  if (entry.name.toLowerCase().endsWith(suffix.toLowerCase()) && entry.name.length > suffix.length) {
    return entry.name.slice(0, -suffix.length);
  }
  return entry.name;
}

export function sortEntries(
  entries: FileEntry[],
  field: SortField,
  direction: SortDirection,
  foldersBeforeFiles: boolean
): FileEntry[] {
  const mul = direction === 'asc' ? 1 : -1;
  return [...entries].sort((a, b) => {
    if (foldersBeforeFiles && a.isDir !== b.isDir) {
      return a.isDir ? -1 : 1;
    }
    if (field === 'modified' || field === 'created') {
      const aTs = field === 'created' ? a.createdMs : a.modifiedMs;
      const bTs = field === 'created' ? b.createdMs : b.modifiedMs;
      const aKnown = isValidTimestamp(aTs);
      const bKnown = isValidTimestamp(bTs);
      // Unknown ('—') timestamps always sort after known dates in both asc and desc order
      if (aKnown !== bKnown) {
        return aKnown ? -1 : 1;
      }
      if (!aKnown && !bKnown) {
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
      }
      const diff = (aTs as number) - (bTs as number);
      if (diff !== 0) {
        return diff * mul;
      }
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    }

    let cmp = 0;
    switch (field) {
      case 'name':
        cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
        break;
      case 'type':
        cmp = a.kind.localeCompare(b.kind, undefined, { sensitivity: 'base' });
        if (cmp === 0) {
          cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
        }
        break;
      case 'size':
        cmp = a.size - b.size;
        break;
    }
    return cmp * mul;
  });
}

export interface EntryGroup {
  key: string;
  label: string;
  items: FileEntry[];
}

export function groupEntries(
  entries: FileEntry[],
  groupBy: GroupByField,
  lang: UILanguage = 'zh-CN',
  translateKindFn?: (k: string) => string
): EntryGroup[] {
  if (groupBy === 'none') {
    return [{ key: 'all', label: '', items: entries }];
  }

  const zh = isChineseLanguage(lang);
  const buckets = new Map<string, FileEntry[]>();
  const order: string[] = [];

  const pushBucket = (label: string, item: FileEntry) => {
    if (!buckets.has(label)) {
      buckets.set(label, []);
      order.push(label);
    }
    buckets.get(label)!.push(item);
  };

  const now = Date.now();
  const dayMs = 86_400_000;

  for (const item of entries) {
    if (groupBy === 'type') {
      pushBucket(translateKindFn ? translateKindFn(item.kind) : item.kind, item);
    } else if (groupBy === 'name') {
      const ch = (item.name[0] || '#').toUpperCase();
      if (ch >= 'A' && ch <= 'H') pushBucket('A – H', item);
      else if (ch >= 'I' && ch <= 'P') pushBucket('I – P', item);
      else if (ch >= 'Q' && ch <= 'Z') pushBucket('Q – Z', item);
      else pushBucket(zh ? '0 – 9 与其他字符' : '0 – 9 & Symbols', item);
    } else if (groupBy === 'modified') {
      if (!isValidTimestamp(item.modifiedMs)) {
        pushBucket(zh ? '未知时间' : 'Unknown date', item);
      } else {
        const age = now - item.modifiedMs;
        if (age < dayMs) pushBucket(zh ? '今天' : 'Today', item);
        else if (age < 2 * dayMs) pushBucket(zh ? '昨天' : 'Yesterday', item);
        else if (age < 7 * dayMs) pushBucket(zh ? '本周早些时候' : 'Earlier this week', item);
        else if (age < 30 * dayMs) pushBucket(zh ? '本月早些时候' : 'Earlier this month', item);
        else pushBucket(zh ? '很久以前' : 'A long time ago', item);
      }
    } else if (groupBy === 'size') {
      if (item.isDir) pushBucket(zh ? '文件夹' : 'Folders', item);
      else if (item.size === 0) pushBucket(zh ? '空 (0 KB)' : 'Empty (0 KB)', item);
      else if (item.size < 16 * 1024) pushBucket(zh ? '极小 (0 – 16 KB)' : 'Tiny (0 – 16 KB)', item);
      else if (item.size < 1024 * 1024) pushBucket(zh ? '较小 (16 KB – 1 MB)' : 'Small (16 KB – 1 MB)', item);
      else if (item.size < 128 * 1024 * 1024) pushBucket(zh ? '中等 (1 – 128 MB)' : 'Medium (1 – 128 MB)', item);
      else pushBucket(zh ? '巨大 (> 128 MB)' : 'Large (> 128 MB)', item);
    }
  }

  return order.map((label) => ({
    key: label,
    label,
    items: buckets.get(label) || [],
  }));
}
