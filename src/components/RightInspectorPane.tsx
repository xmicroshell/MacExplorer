import React, { useEffect, useState } from 'react';
import { entryCacheKey, explorerApi, getRawFileUrl } from '../api/bridge';
import type { FileChecksums, FileEntry, FilePreview, UILanguage } from '../api/types';
import { FileEntryIcon, FolderIcon } from '../icons/FluentIcons';
import { formatBytes, formatDateTime } from '../utils/format';
import { getStrings, translateFolderName, translateKind } from '../utils/i18n';

interface RightInspectorPaneProps {
  width: number;
  language: UILanguage;
  mode: 'details' | 'preview';
  refreshVersion: number;
  selectedEntries: FileEntry[];
  currentFolderTitle: string;
  currentLocation: string;
  totalItemsInView: number;
  onOpenProperties: () => void;
  onCopyPath: () => void;
  onActivateItem: (entry: FileEntry) => void;
  onEditTextFile?: (entry: FileEntry) => void;
}

export const RightInspectorPane: React.FC<RightInspectorPaneProps> = ({
  width,
  language,
  mode,
  refreshVersion,
  selectedEntries,
  currentFolderTitle,
  currentLocation,
  totalItemsInView,
  onOpenProperties,
  onCopyPath,
  onActivateItem,
  onEditTextFile,
}) => {
  const t = getStrings(language);
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [checksums, setChecksums] = useState<FileChecksums | null>(null);
  const [computingHash, setComputingHash] = useState(false);

  const single = selectedEntries.length === 1 ? selectedEntries[0] : null;
  const singlePath = single?.path ?? null;
  const singleInode = single?.inode ?? null;
  const singleDev = single?.dev ?? null;
  const singleSize = single?.size ?? null;
  const singleModifiedMs = single?.modifiedMs ?? null;
  const singleIsDir = single?.isDir ?? null;

  useEffect(() => {
    setChecksums(null);
    if (!singlePath) {
      setPreview(null);
      setLoadingPreview(false);
      return;
    }
    let cancelled = false;
    setPreview(null);
    setLoadingPreview(true);
    explorerApi
      .previewFile(singlePath)
      .then((res) => {
        if (!cancelled) setPreview(res);
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    singlePath,
    singleInode,
    singleDev,
    singleSize,
    singleModifiedMs,
    singleIsDir,
    mode,
    refreshVersion,
  ]);

  const handleComputeHash = async () => {
    if (!single || single.isDir) return;
    setComputingHash(true);
    try {
      const res = await explorerApi.computeChecksums(single.path);
      setChecksums(res);
    } catch {
      // ignore
    } finally {
      setComputingHash(false);
    }
  };

  const localizedCurrentTitle =
    currentLocation === 'explorer://home'
      ? t.home
      : currentLocation === 'explorer://this-pc'
      ? t.thisPc
      : currentLocation === 'explorer://gallery'
      ? t.gallery
      : currentLocation === 'explorer://trash'
      ? t.recycleBin
      : translateFolderName(currentFolderTitle, language);

  if (selectedEntries.length === 0) {
    return (
      <aside className="right-pane" style={{ width }} aria-label="Inspector Pane">
        <div className="inspector-hero">
          <FolderIcon
            size={64}
            badge={currentLocation === 'explorer://this-pc' ? 'desktop' : undefined}
          />
          <strong style={{ fontSize: 14 }}>{localizedCurrentTitle}</strong>
          <span className="card-meta-sub">{t.itemsCount(totalItemsInView)}</span>
        </div>
        <div className="kv-list">
          <div className="kv-row">
            <span className="kv-key">{t.colLocation}</span>
            <span className="kv-val mono-meta">{currentLocation}</span>
          </div>
          <div style={{ marginTop: 12, color: 'var(--text-muted)', fontSize: 12 }}>
            {t.inspectorHint(mode === 'preview')}
          </div>
        </div>
      </aside>
    );
  }

  if (selectedEntries.length > 1) {
    const totalBytes = selectedEntries.reduce((acc, item) => acc + (item.isDir ? 0 : item.size), 0);
    const folderCnt = selectedEntries.filter((i) => i.isDir).length;
    const fileCnt = selectedEntries.length - folderCnt;
    return (
      <aside className="right-pane" style={{ width }}>
        <div className="inspector-hero">
          <FolderIcon size={58} />
          <strong style={{ fontSize: 14 }}>{t.itemsSelectedCount(selectedEntries.length)}</strong>
          <span className="card-meta-sub">{t.containsCounts(fileCnt, folderCnt)}</span>
        </div>
        <div className="kv-list">
          <div className="kv-row">
            <span className="kv-key">{t.totalFileSize}</span>
            <span className="kv-val mono-meta">{formatBytes(totalBytes)}</span>
          </div>
        </div>
      </aside>
    );
  }

  const item = single!;
  const mediaCacheKey = entryCacheKey(item, refreshVersion);

  if (mode === 'preview') {
    return (
      <aside className="right-pane" style={{ width }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            paddingBottom: 10,
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <FileEntryIcon entry={item} size={22} />
            <strong className="nav-label">{item.name}</strong>
          </div>
          <span className="mono-meta">{formatBytes(item.size, item.isDir)}</span>
        </div>

        {loadingPreview && (
          <div style={{ padding: 20, color: 'var(--text-muted)' }}>{t.loadingPreview}</div>
        )}

        {!loadingPreview && preview && (
          <div style={{ marginTop: 10 }}>
            {preview.previewType === 'image' && (
              <div style={{ textAlign: 'center' }}>
                <img
                  src={getRawFileUrl(item.path, mediaCacheKey)}
                  alt={item.name}
                  style={{
                    maxWidth: '100%',
                    maxHeight: 380,
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              </div>
            )}

            {preview.previewType === 'video' && (
              <video
                src={getRawFileUrl(item.path, mediaCacheKey)}
                controls
                style={{ width: '100%', borderRadius: 'var(--radius-md)' }}
              />
            )}

            {preview.previewType === 'audio' && (
              <audio
                src={getRawFileUrl(item.path, mediaCacheKey)}
                controls
                style={{ width: '100%', marginTop: 16 }}
              />
            )}

            {preview.previewType === 'text' && (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 11,
                    color: 'var(--text-muted)',
                    marginBottom: 6,
                  }}
                >
                  <span>UTF-8 ({preview.language || 'text'}) · {preview.lineCount ?? 0} lines</span>
                  {onEditTextFile && (
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ minHeight: 22, padding: '2px 8px', fontSize: 11 }}
                      onClick={() => onEditTextFile(item)}
                    >
                      {t.editTextFile}
                    </button>
                  )}
                </div>
                <pre className="preview-code-box">{preview.textContent}</pre>
              </>
            )}

            {preview.previewType === 'hex' && (
              <>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Hex (512 B)
                </div>
                <pre className="preview-code-box">{preview.hexDump}</pre>
              </>
            )}

            {preview.previewType === 'archive' && (
              <>
                <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 6 }}>
                  ZIP ({preview.childCount ?? 0})
                </div>
                <div className="preview-code-box">
                  {(preview.archiveEntries || []).map((name, i) => (
                    <div key={i}>{name}</div>
                  ))}
                </div>
              </>
            )}

            {preview.previewType === 'directory' && (
              <div style={{ padding: '20px 8px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <FolderIcon size={54} />
                <div style={{ marginTop: 8, fontWeight: 500 }}>
                  {t.containsImmediateItems(preview.childCount ?? 0)}
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ marginTop: 12 }}
                  onClick={() => onActivateItem(item)}
                >
                  {t.openFolderBtn}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    );
  }

  return (
    <aside className="right-pane" style={{ width }}>
      <div className="inspector-hero">
        {item.category === 'image' ? (
          <img
            src={getRawFileUrl(item.path, mediaCacheKey)}
            alt={item.name}
            className="inspector-thumb"
          />
        ) : (
          <FileEntryIcon entry={item} size={64} />
        )}
        <strong style={{ fontSize: 14, wordBreak: 'break-word' }}>{item.name}</strong>
        <span className="card-meta-sub">{translateKind(item.kind, language)}</span>
      </div>

      <div className="kv-list">
        {!item.isDir && (
          <div className="kv-row">
            <span className="kv-key">{t.colSize}</span>
            <span className="kv-val mono-meta">
              {formatBytes(item.size)} ({item.size.toLocaleString()} B)
            </span>
          </div>
        )}
        <div className="kv-row">
          <span className="kv-key">{t.colDateModified}</span>
          <span className="kv-val mono-meta">{formatDateTime(item.modifiedMs)}</span>
        </div>
        <div className="kv-row">
          <span className="kv-key">{t.dateCreated}</span>
          <span className="kv-val mono-meta">{formatDateTime(item.createdMs)}</span>
        </div>
        <div className="kv-row">
          <span className="kv-key">{t.colPermissions}</span>
          <span className="kv-val mono-meta">
            {item.permissions} ({item.modeOctal})
          </span>
        </div>
        <div className="kv-row">
          <span className="kv-key">{t.colLocation}</span>
          <span className="kv-val mono-meta">{item.parentPath}</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
        <button type="button" className="btn-secondary" onClick={onCopyPath}>
          {t.copyPath}
        </button>
        <button type="button" className="btn-secondary" onClick={onOpenProperties}>
          {t.properties}
        </button>
        {!item.isDir && (
          <button
            type="button"
            className="btn-secondary"
            disabled={computingHash}
            onClick={handleComputeHash}
          >
            {computingHash ? '...' : 'SHA-256'}
          </button>
        )}
      </div>

      {checksums && (
        <div className="preview-code-box" style={{ fontSize: 10.5, marginTop: 10 }}>
          <div><strong>SHA-256:</strong> {checksums.sha256}</div>
          <div style={{ marginTop: 4 }}><strong>MD5:</strong> {checksums.md5}</div>
        </div>
      )}
    </aside>
  );
};
