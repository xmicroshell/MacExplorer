import React from 'react';
import type { FileEntry } from '../api/types';

interface IconProps {
  size?: number;
  className?: string;
}

export const FolderIcon: React.FC<IconProps & { badge?: string }> = ({ size = 20, badge, className }) => {
  const uid = React.useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className}>
      <defs>
        <linearGradient id={`fback-${uid}`} x1="4" y1="5" x2="28" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5B52E" />
          <stop offset="100%" stopColor="#D98B0F" />
        </linearGradient>
        <linearGradient id={`ffront-${uid}`} x1="3" y1="10" x2="29" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE07D" />
          <stop offset="45%" stopColor="#FFCA45" />
          <stop offset="100%" stopColor="#F2A91B" />
        </linearGradient>
      </defs>
      <path
        d="M3 8.2C3 6.98 3.98 6 5.2 6H12.4C13.05 6 13.67 6.29 14.09 6.79L15.75 8.75C16.03 9.08 16.44 9.27 16.88 9.27H26.8C28.02 9.27 29 10.25 29 11.47V24.5C29 25.88 27.88 27 26.5 27H5.5C4.12 27 3 25.88 3 24.5V8.2Z"
        fill={`url(#fback-${uid})`}
      />
      <path
        d="M3 12.6C3 11.49 3.9 10.6 5 10.6H13.4C14.08 10.6 14.74 10.35 15.26 9.9L15.88 9.35C16.29 9 16.81 8.8 17.35 8.8H27C28.1 8.8 29 9.7 29 10.8V24.8C29 26.02 28.02 27 26.8 27H5.2C3.98 27 3 26.02 3 24.8V12.6Z"
        fill={`url(#ffront-${uid})`}
      />
      <path
        d="M3.5 12.6C3.5 11.77 4.17 11.1 5 11.1H13.4C14.2 11.1 14.97 10.81 15.58 10.28L16.2 9.73C16.52 9.45 16.93 9.3 17.35 9.3H27C27.83 9.3 28.5 9.97 28.5 10.8"
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="0.9"
      />
      {badge === 'desktop' && (
        <rect x="10" y="14" width="12" height="8" rx="1.6" fill="#0078D4" stroke="#fff" strokeWidth="1.2" />
      )}
      {badge === 'downloads' && (
        <path d="M16 13.5V21.5M16 21.5L12.7 18.2M16 21.5L19.3 18.2" stroke="#0067C0" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {badge === 'documents' && (
        <rect x="11.5" y="13.2" width="9" height="10.2" rx="1.4" fill="#2563EB" opacity="0.88" />
      )}
      {badge === 'pictures' && (
        <>
          <rect x="10.5" y="13.8" width="11" height="8.5" rx="1.5" fill="#0EA5E9" />
          <circle cx="13.5" cy="16.4" r="1.1" fill="#FEF08A" />
          <path d="M11 21.5L14.3 18.2L16.8 20.4L18.7 18.8L21 21.5H11Z" fill="#BAE6FD" />
        </>
      )}
      {badge === 'music' && (
        <path d="M14.5 21.5V14.5L20 13.3V20.2M14.5 21.5A1.6 1.6 0 1 1 11.3 21.5A1.6 1.6 0 0 1 14.5 21.5ZM20 20.2A1.6 1.6 0 1 1 16.8 20.2A1.6 1.6 0 0 1 20 20.2Z" stroke="#DB2777" strokeWidth="1.8" strokeLinecap="round" />
      )}
      {badge === 'videos' && (
        <path d="M13.5 14.5L20 18L13.5 21.5V14.5Z" fill="#E11D48" />
      )}
      {badge === 'applications' && (
        <path d="M16 13.5L20.5 21.5H11.5L16 13.5Z" stroke="#0284C7" strokeWidth="1.9" strokeLinejoin="round" />
      )}
      {badge === 'cloud' && (
        <path d="M12.5 21.5H19.5A2.5 2.5 0 0 0 19.7 16.5A3.6 3.6 0 0 0 12.8 15.8A2.8 2.8 0 0 0 12.5 21.5Z" fill="#0284C7" />
      )}
    </svg>
  );
};

export const HomeFluentIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
    <path
      d="M4 10.4L11.24 4.18C11.68 3.8 12.32 3.8 12.76 4.18L20 10.4V19.2C20 20.19 19.19 21 18.2 21H14.5V15.2C14.5 14.54 13.96 14 13.3 14H10.7C10.04 14 9.5 14.54 9.5 15.2V21H5.8C4.81 21 4 20.19 4 19.2V10.4Z"
      fill="#0078D4"
    />
    <path d="M9.5 21V15.3C9.5 14.58 10.08 14 10.8 14H13.2C13.92 14 14.5 14.58 14.5 15.3V21" fill="#70C5FF" />
  </svg>
);

export const GalleryFluentIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
    <rect x="3" y="4" width="18" height="16" rx="3" fill="#0EA5E9" />
    <circle cx="8.5" cy="9" r="2" fill="#FDE047" />
    <path d="M3.5 18.2L9.2 12.8L13.5 16.5L16.7 13.8L20.5 18.2C20.2 19.2 19.3 20 18 20H6C4.7 20 3.8 19.2 3.5 18.2Z" fill="#BAE6FD" />
  </svg>
);

export const ThisPCFluentIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
    <rect x="2.5" y="4" width="19" height="13" rx="2" fill="#1E293B" stroke="#64748B" strokeWidth="1.2" />
    <rect x="4" y="5.5" width="16" height="10" rx="1" fill="#38BDF8" />
    <path d="M9.5 17.5H14.5L15.5 20H8.5L9.5 17.5Z" fill="#94A3B8" />
    <rect x="7" y="19.6" width="10" height="1.4" rx="0.7" fill="#64748B" />
  </svg>
);

export const DriveFluentIcon: React.FC<IconProps & { removable?: boolean }> = ({ size = 32, removable, className }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className}>
    <rect x="3" y="9" width="26" height="14" rx="3" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.2" />
    <rect x="4.5" y="15.5" width="23" height="6" rx="1.8" fill="#475569" />
    <circle cx="24" cy="18.5" r="1.5" fill={removable ? '#38BDF8' : '#22C55E'} />
    <rect x="7" y="17.8" width="10" height="1.4" rx="0.7" fill="#94A3B8" />
  </svg>
);

export const TrashFluentIcon: React.FC<IconProps & { hasItems?: boolean }> = ({ size = 18, hasItems, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
    <path d="M6 7.5H18L16.9 19.3C16.8 20.3 15.97 21 14.97 21H9.03C8.03 21 7.2 20.3 7.1 19.3L6 7.5Z" fill={hasItems ? '#93C5FD' : '#CBD5E1'} stroke="#475569" strokeWidth="1.3" />
    <path d="M4.5 6H19.5M9.5 6V4.5C9.5 3.95 9.95 3.5 10.5 3.5H13.5C14.05 3.5 14.5 3.95 14.5 4.5V6" stroke="#475569" strokeWidth="1.4" strokeLinecap="round" />
    {hasItems && <path d="M8.5 7L10.5 4.8L13 6.6L15.3 5L16.4 7" fill="#F8FAFC" stroke="#64748B" strokeWidth="1" />}
  </svg>
);

export const FileEntryIcon: React.FC<{ entry: FileEntry; size?: number; knownKind?: string }> = ({
  entry,
  size = 20,
  knownKind,
}) => {
  if (entry.isDir && !entry.isAppBundle) {
    let badge = knownKind;
    if (!badge) {
      const n = entry.name.toLowerCase();
      if (n === 'desktop') badge = 'desktop';
      else if (n === 'downloads') badge = 'downloads';
      else if (n === 'documents') badge = 'documents';
      else if (n === 'pictures') badge = 'pictures';
      else if (n === 'music') badge = 'music';
      else if (n === 'movies' || n === 'videos') badge = 'videos';
      else if (n === 'applications') badge = 'applications';
    }
    return <FolderIcon size={size} badge={badge} />;
  }

  if (entry.isAppBundle || entry.category === 'app') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <rect x="4" y="4" width="24" height="24" rx="6" fill="#007AFF" />
        <path d="M16 9L22.5 21H9.5L16 9Z" stroke="#FFFFFF" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M11.5 18H20.5" stroke="#BAE6FD" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  const ext = entry.extension.toLowerCase();
  let accent = '#64748B';
  let tag = ext ? ext.slice(0, 4).toUpperCase() : 'FILE';

  if (entry.category === 'image') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <rect x="4" y="5" width="24" height="22" rx="3.5" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1.5" />
        <circle cx="11" cy="12" r="2.5" fill="#F59E0B" />
        <path d="M5.5 24.5L12.2 17.5L17.2 21.5L21 18.2L26.5 24.5H5.5Z" fill="#0284C7" />
      </svg>
    );
  }

  if (entry.category === 'archive') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <rect x="5" y="4" width="22" height="24" rx="3" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.5" />
        <rect x="14" y="5" width="4" height="15" fill="#D97706" opacity="0.35" />
        <rect x="13.5" y="18" width="5" height="5" rx="1" fill="#B45309" />
      </svg>
    );
  }

  switch (ext) {
    case 'rs':
      accent = '#EA580C';
      tag = 'RS';
      break;
    case 'ts':
    case 'tsx':
      accent = '#2563EB';
      tag = 'TS';
      break;
    case 'js':
    case 'jsx':
      accent = '#CA8A04';
      tag = 'JS';
      break;
    case 'json':
      accent = '#0D9488';
      tag = 'JSON';
      break;
    case 'md':
      accent = '#0284C7';
      tag = 'MD';
      break;
    case 'csv':
    case 'xlsx':
      accent = '#16A34A';
      tag = 'CSV';
      break;
    case 'pdf':
      accent = '#DC2626';
      tag = 'PDF';
      break;
    case 'sh':
    case 'zsh':
      accent = '#334155';
      tag = 'SH';
      break;
    case 'toml':
    case 'yaml':
    case 'yml':
      accent = '#4F46E5';
      tag = 'CFG';
      break;
    default:
      if (entry.category === 'video') {
        accent = '#E11D48';
        tag = 'VID';
      } else if (entry.category === 'audio') {
        accent = '#DB2777';
        tag = 'AUD';
      } else if (entry.category === 'document') {
        accent = '#2563EB';
        tag = ext ? ext.slice(0, 3).toUpperCase() : 'TXT';
      }
      break;
  }

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <path
        d="M7 4.5C7 3.67 7.67 3 8.5 3H19.5L25 8.5V27.5C25 28.33 24.33 29 23.5 29H8.5C7.67 29 7 28.33 7 27.5V4.5Z"
        fill="#FFFFFF"
        stroke="#94A3B8"
        strokeWidth="1.4"
      />
      <path d="M19.5 3V7.5C19.5 8.05 19.95 8.5 20.5 8.5H25" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.3" />
      <rect x="5.5" y="17.5" width="21" height="8" rx="2" fill={accent} />
      <text
        x="16"
        y="23.2"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="6.5"
        fontWeight="700"
        fontFamily="Inter, -apple-system, sans-serif"
      >
        {tag}
      </text>
    </svg>
  );
};

export const CmdIcon: React.FC<{ name: string; size?: number }> = ({ name, size = 16 }) => {
  const s = { width: size, height: size, viewBox: '0 0 16 16', fill: 'none' as const };
  switch (name) {
    case 'new':
      return (
        <svg {...s}>
          <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.3" />
          <path d="M8 4.8V11.2M4.8 8H11.2" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'cut':
      return (
        <svg {...s}>
          <circle cx="4.5" cy="11.8" r="2" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="11.5" cy="11.8" r="2" stroke="currentColor" strokeWidth="1.3" />
          <path d="M5.8 10.2L11.8 2.8M10.2 10.2L4.2 2.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'copy':
      return (
        <svg {...s}>
          <rect x="5.2" y="4.8" width="8" height="9" rx="1.4" stroke="currentColor" strokeWidth="1.3" />
          <path d="M3 11.2V3.4C3 2.63 3.63 2 4.4 2H10.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'paste':
      return (
        <svg {...s}>
          <rect x="3" y="3.5" width="10" height="10.8" rx="1.5" stroke="currentColor" strokeWidth="1.3" />
          <rect x="5.5" y="2" width="5" height="2.6" rx="0.8" fill="currentColor" />
        </svg>
      );
    case 'rename':
      return (
        <svg {...s}>
          <rect x="1.8" y="4.5" width="12.4" height="7" rx="1.3" stroke="currentColor" strokeWidth="1.3" />
          <path d="M9.5 3V13M8 3H11M8 13H11" stroke="var(--accent)" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'share':
      return (
        <svg {...s}>
          <path d="M8 2.5V10.2M8 2.5L5.2 5.3M8 2.5L10.8 5.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M3 9.8V12.4C3 13.06 3.54 13.6 4.2 13.6H11.8C12.46 13.6 13 13.06 13 12.4V9.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'delete':
      return (
        <svg {...s}>
          <path d="M3.2 4.5H12.8M5.8 4.5V3.1C5.8 2.7 6.1 2.4 6.5 2.4H9.5C9.9 2.4 10.2 2.7 10.2 3.1V4.5M4.4 4.5L5 13.1C5.04 13.6 5.45 14 5.95 14H10.05C10.55 14 10.96 13.6 11 13.1L11.6 4.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'sort':
      return (
        <svg {...s}>
          <path d="M5 3V12.8M5 3L2.6 5.4M5 3L7.4 5.4M11 13V3.2M11 13L8.6 10.6M11 13L13.4 10.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'view':
      return (
        <svg {...s}>
          <rect x="2" y="2.5" width="5" height="4.5" rx="0.9" stroke="currentColor" strokeWidth="1.3" />
          <rect x="9" y="2.5" width="5" height="4.5" rx="0.9" stroke="currentColor" strokeWidth="1.3" />
          <rect x="2" y="9" width="5" height="4.5" rx="0.9" stroke="currentColor" strokeWidth="1.3" />
          <rect x="9" y="9" width="5" height="4.5" rx="0.9" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      );
    case 'details':
      return (
        <svg {...s}>
          <rect x="2" y="2.5" width="12" height="11" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
          <path d="M9.5 2.8V13.2" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      );
    case 'back':
      return (
        <svg {...s}>
          <path d="M12.8 8H3.4M3.4 8L7.2 4.2M3.4 8L7.2 11.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'forward':
      return (
        <svg {...s}>
          <path d="M3.2 8H12.6M12.6 8L8.8 4.2M12.6 8L8.8 11.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'up':
      return (
        <svg {...s}>
          <path d="M8 12.8V3.4M8 3.4L4.2 7.2M8 3.4L11.8 7.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'refresh':
      return (
        <svg {...s}>
          <path d="M12.8 8A4.8 4.8 0 1 1 11.3 4.5M12.8 2.8V5.6H10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'search':
      return (
        <svg {...s}>
          <circle cx="7" cy="7" r="4.3" stroke="currentColor" strokeWidth="1.4" />
          <path d="M10.3 10.3L13.5 13.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'pin':
      return (
        <svg {...s}>
          <path d="M9.8 2.5L13.5 6.2L11.2 8.5L11.6 10.8L5.2 4.4L7.5 4.8L9.8 2.5ZM8.2 7.8L3 13" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'terminal':
      return (
        <svg {...s}>
          <rect x="1.8" y="2.5" width="12.4" height="11" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
          <path d="M4.2 6L6.8 8L4.2 10M8.2 10.2H11.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'properties':
      return (
        <svg {...s}>
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.3" />
          <path d="M8 7.2V11.2M8 4.8H8.01" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'palette':
      return (
        <svg {...s}>
          <path d="M8 2C4.69 2 2 4.55 2 7.7C2 10.85 4.69 13.5 8 13.5C8.83 13.5 9.5 12.83 9.5 12C9.5 11.6 9.34 11.25 9.1 10.98C8.87 10.72 8.75 10.4 8.75 10.05C8.75 9.25 9.4 8.6 10.2 8.6H11.8C13.02 8.6 14 7.62 14 6.4C14 3.97 11.31 2 8 2Z" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="5.4" cy="6.5" r="0.9" fill="currentColor" />
          <circle cx="8" cy="5" r="0.9" fill="currentColor" />
          <circle cx="10.7" cy="6" r="0.9" fill="currentColor" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...s}>
          <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.35" />
          <path
            d="M8 1.8L9 3.2L10.7 2.8L11.2 4.4L12.9 5L12.4 6.7L13.7 7.9L12.5 9.2L13 10.9L11.3 11.4L10.8 13.1L9.1 12.7L8 14.1L6.9 12.7L5.2 13.1L4.7 11.4L3 10.9L3.5 9.2L2.3 7.9L3.6 6.7L3.1 5L4.8 4.4L5.3 2.8L7 3.2L8 1.8Z"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'more':
      return (
        <svg {...s}>
          <circle cx="3.8" cy="8" r="1.2" fill="currentColor" />
          <circle cx="8" cy="8" r="1.2" fill="currentColor" />
          <circle cx="12.2" cy="8" r="1.2" fill="currentColor" />
        </svg>
      );
    default:
      return (
        <svg {...s}>
          <rect x="3" y="3" width="10" height="10" rx="2" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      );
  }
};
