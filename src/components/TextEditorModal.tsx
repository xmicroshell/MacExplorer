import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { explorerApi } from '../api/bridge';
import type { FileEntry, SkinId, TextDocumentPayload, UILanguage } from '../api/types';
import { FileEntryIcon } from '../icons/FluentIcons';
import { formatBytes } from '../utils/format';
import { isChineseLanguage } from '../utils/i18n';
import { popDialogStack, pushDialogStack, isTopDialog } from './ModalsAndMenus';

interface TextMatch {
  start: number;
  end: number;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function commentSyntaxForLanguage(lang: string, ext: string): { prefix: string; suffix?: string } {
  const lower = lang.toLowerCase();
  const e = ext.toLowerCase();
  if (lower.includes('html') || lower.includes('xml') || e === 'svg' || e === 'vue') {
    return { prefix: '<!-- ', suffix: ' -->' };
  }
  if (lower.includes('css')) {
    return { prefix: '/* ', suffix: ' */' };
  }
  if (lower.includes('sql') || lower === 'lua') {
    return { prefix: '-- ' };
  }
  if (
    lower.includes('python') ||
    lower.includes('shell') ||
    lower.includes('yaml') ||
    lower.includes('toml') ||
    lower.includes('ruby') ||
    lower.includes('powershell') ||
    lower.includes('dockerfile') ||
    lower.includes('makefile') ||
    lower.includes('cmake') ||
    lower.includes('config') ||
    e === 'sh' ||
    e === 'zsh' ||
    e === 'py' ||
    e === 'yml' ||
    e === 'yaml' ||
    e === 'toml' ||
    e === 'conf' ||
    e === 'ini' ||
    e === 'env'
  ) {
    return { prefix: '# ' };
  }
  return { prefix: '// ' };
}

export const TextEditorModal: React.FC<{
  entry: FileEntry;
  skin: SkinId;
  language: UILanguage;
  onSaved: (updatedEntry: FileEntry) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}> = ({ entry, skin, language, onSaved, onNotify, onClose }) => {
  const zh = isChineseLanguage(language);
  const dialogId = useId();

  const darkTheme = skin.includes('dark');
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');
  const [docMeta, setDocMeta] = useState<TextDocumentPayload | null>(null);

  const [content, setContent] = useState<string>('');
  const [savedContent, setSavedContent] = useState<string>('');
  const [lineEnding, setLineEnding] = useState<'LF' | 'CRLF'>('LF');
  const [savedLineEnding, setSavedLineEnding] = useState<'LF' | 'CRLF'>('LF');
  const [saving, setSaving] = useState<boolean>(false);
  const [justSavedAt, setJustSavedAt] = useState<number>(0);

  // Editor preferences
  const [wordWrap, setWordWrap] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<number>(13.5);
  const [tabSize, setTabSize] = useState<2 | 4>(4);

  // Cursor & selection telemetry
  const [cursorLine, setCursorLine] = useState<number>(1);
  const [cursorCol, setCursorCol] = useState<number>(1);
  const [selectedChars, setSelectedChars] = useState<number>(0);
  const [selectedLines, setSelectedLines] = useState<number>(0);

  // VS Code Find & Replace Widget state
  const [findOpen, setFindOpen] = useState<boolean>(false);
  const [replaceExpanded, setReplaceExpanded] = useState<boolean>(false);
  const [findQuery, setFindQuery] = useState<string>('');
  const [replaceText, setReplaceText] = useState<string>('');
  const [matchCase, setMatchCase] = useState<boolean>(false);
  const [wholeWord, setWholeWord] = useState<boolean>(false);
  const [useRegex, setUseRegex] = useState<boolean>(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState<number>(0);

  // VS Code Ctrl+G Go to Line widget
  const [goToLineOpen, setGoToLineOpen] = useState<boolean>(false);
  const [goToLineInput, setGoToLineInput] = useState<string>('');

  // Unsaved close confirmation overlay
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState<boolean>(false);

  // Wrapped line heights for pixel-aligned gutter when wordWrap === true
  const [wrappedLineHeights, setWrappedLineHeights] = useState<number[] | null>(null);
  const [scrollPos, setScrollPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [largeFileActiveBox, setLargeFileActiveBox] = useState<{
    topPx: number;
    leftPx: number;
    widthPx: number;
    heightPx: number;
  } | null>(null);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const backdropRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const lineRulerRef = useRef<HTMLDivElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const goToLineInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const pendingAutoRevealRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const isDirty =
    !loading &&
    !loadError &&
    !docMeta?.readonly &&
    (content !== savedContent || lineEnding !== savedLineEnding);

  // Load document on mount / entry change
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    explorerApi
      .readTextFile(entry.path)
      .then((doc) => {
        if (cancelled) return;
        setDocMeta(doc);
        setContent(doc.content);
        setSavedContent(doc.content);
        const le: 'LF' | 'CRLF' = doc.lineEnding === 'CRLF' ? 'CRLF' : 'LF';
        setLineEnding(le);
        setSavedLineEnding(le);
        // Default word-wrap ON for prose (.txt / .md), OFF for structured code/logs
        const ext = entry.extension.toLowerCase();
        setWordWrap(ext === 'txt' || ext === 'md' || ext === 'markdown');
        setScrollPos({ top: 0, left: 0 });
        setLoading(false);
        window.requestAnimationFrame(() => {
          textareaRef.current?.focus();
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [entry.path, entry.extension]);

  const lines = useMemo(() => content.split('\n'), [content]);
  const lineCount = lines.length;
  const lineHeightPx = Math.round(fontSize * 1.58);

  // Compute search matches & regex validity
  const { matches, regexError } = useMemo((): {
    matches: TextMatch[];
    regexError: string | null;
  } => {
    if (!findOpen || !findQuery) {
      return { matches: [], regexError: null };
    }
    try {
      let pattern = useRegex ? findQuery : escapeRegExp(findQuery);
      if (wholeWord) {
        pattern = `\\b(?:${pattern})\\b`;
      }
      const flags = matchCase ? 'g' : 'gi';
      const re = new RegExp(pattern, flags);
      const found: TextMatch[] = [];
      const maxMatches = 5000;
      let m: RegExpExecArray | null;
      while ((m = re.exec(content)) !== null) {
        if (m[0].length === 0) {
          re.lastIndex += 1;
          if (re.lastIndex > content.length) break;
          continue;
        }
        found.push({ start: m.index, end: m.index + m[0].length });
        if (found.length >= maxMatches) break;
      }
      return { matches: found, regexError: null };
    } catch (err) {
      return {
        matches: [],
        regexError: err instanceof Error ? err.message : 'Invalid regular expression',
      };
    }
  }, [content, findOpen, findQuery, matchCase, wholeWord, useRegex]);

  useEffect(() => {
    if (matches.length === 0) {
      setActiveMatchIdx(0);
    } else if (activeMatchIdx >= matches.length) {
      setActiveMatchIdx(0);
    }
  }, [matches.length, activeMatchIdx]);

  const syncScrollPositions = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const nextTop = ta.scrollTop;
    const nextLeft = ta.scrollLeft;
    if (gutterRef.current) {
      gutterRef.current.scrollTop = nextTop;
    }
    if (backdropRef.current) {
      backdropRef.current.scrollTop = nextTop;
      backdropRef.current.scrollLeft = nextLeft;
    }
    setScrollPos((prev) =>
      prev.top === nextTop && prev.left === nextLeft ? prev : { top: nextTop, left: nextLeft }
    );
  }, []);

  const updateCursorTelemetry = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? start;
    const head = ta.selectionDirection === 'backward' ? start : end;

    let ln = 1;
    let lineStart = 0;
    let nl = ta.value.indexOf('\n', 0);
    while (nl !== -1 && nl < head) {
      ln++;
      lineStart = nl + 1;
      nl = ta.value.indexOf('\n', lineStart);
    }
    const col = head - lineStart + 1;

    setCursorLine(ln);
    setCursorCol(col);

    const selLen = Math.abs(end - start);
    setSelectedChars(selLen);
    if (selLen > 0) {
      const selSlice = ta.value.slice(Math.min(start, end), Math.max(start, end));
      setSelectedLines(selSlice.split('\n').length);
    } else {
      setSelectedLines(0);
    }
  }, []);

  // Measure wrapped line heights in wordWrap mode so gutter line numbers stay aligned
  useEffect(() => {
    if (!wordWrap || lineCount > 1400) {
      setWrappedLineHeights(null);
      return;
    }
    const measure = () => {
      const mirror = mirrorRef.current;
      const ta = textareaRef.current;
      if (!mirror || !ta) return;
      mirror.style.width = `${ta.clientWidth}px`;
      const children = mirror.children;
      if (children.length !== lineCount) return;
      const heights: number[] = new Array(children.length);
      for (let i = 0; i < children.length; i++) {
        heights[i] = (children[i] as HTMLElement).offsetHeight || lineHeightPx;
      }
      setWrappedLineHeights(heights);
    };

    const raf = window.requestAnimationFrame(measure);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && textareaRef.current) {
      ro = new ResizeObserver(() => {
        window.requestAnimationFrame(measure);
      });
      ro.observe(textareaRef.current);
    }
    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [wordWrap, lines, lineCount, fontSize, lineHeightPx]);

  // Measure exact content coordinates (topPx, leftPx, widthPx, heightPx) for any character range in O(1) DOM work
  const measureTextOffsetBox = useCallback(
    (
      val: string,
      charOffset: number,
      endOffset: number
    ): {
      topPx: number;
      leftPx: number;
      widthPx: number;
      heightPx: number;
      lineStart: number;
    } => {
      const safeStart = Math.max(0, Math.min(val.length, charOffset));
      const safeEnd = Math.max(safeStart, Math.min(val.length, endOffset));

      let targetLineIdx = 0;
      let lineStart = 0;
      let nlPos = val.indexOf('\n', 0);
      while (nlPos !== -1 && nlPos < safeStart) {
        targetLineIdx++;
        lineStart = nlPos + 1;
        nlPos = val.indexOf('\n', lineStart);
      }

      const firstLineEnd = nlPos !== -1 ? Math.min(safeEnd, nlPos) : safeEnd;
      const linePrefix = val.slice(lineStart, safeStart);
      const matchedPart = val.slice(safeStart, firstLineEnd);

      let leftPx = 14 + Math.round(linePrefix.length * fontSize * 0.6);
      let widthPx = Math.max(2, Math.round((matchedPart.length || 1) * fontSize * 0.6));
      let intraLineTopPx = 0;

      const ruler = lineRulerRef.current;
      const ta = textareaRef.current;
      if (ruler) {
        if (wordWrap && ta) {
          ruler.style.width = `${ta.clientWidth}px`;
        } else {
          ruler.style.width = 'auto';
        }
        ruler.textContent = '';
        if (linePrefix) {
          ruler.appendChild(document.createTextNode(linePrefix));
        }
        const marker = document.createElement('span');
        marker.textContent = matchedPart || '\u200b';
        ruler.appendChild(marker);
        if (wordWrap) {
          const lineActualEnd = nlPos !== -1 ? nlPos : Math.min(val.length, firstLineEnd + 4096);
          if (lineActualEnd > firstLineEnd) {
            ruler.appendChild(document.createTextNode(val.slice(firstLineEnd, lineActualEnd)));
          }
        }
        leftPx = marker.offsetLeft;
        widthPx = matchedPart ? Math.max(2, marker.offsetWidth) : 2;
        intraLineTopPx = wordWrap ? marker.offsetTop : 0;
        ruler.textContent = '';
      }

      let topPx = 10 + targetLineIdx * lineHeightPx;
      if (wordWrap) {
        if (wrappedLineHeights && wrappedLineHeights.length > targetLineIdx) {
          let sumBefore = 0;
          for (let i = 0; i < targetLineIdx; i++) {
            sumBefore += wrappedLineHeights[i] || lineHeightPx;
          }
          topPx = 10 + sumBefore + intraLineTopPx;
        } else {
          topPx = 10 + targetLineIdx * lineHeightPx + intraLineTopPx;
        }
      }

      return {
        topPx,
        leftPx,
        widthPx,
        heightPx: lineHeightPx,
        lineStart,
      };
    },
    [fontSize, lineHeightPx, wordWrap, wrappedLineHeights]
  );

  const scrollTextareaToOffset = useCallback(
    (charOffset: number, selectEnd?: number, keepFocusOnInput?: HTMLInputElement | null) => {
      const ta = textareaRef.current;
      if (!ta) return;
      const end = selectEnd ?? charOffset;
      const box = measureTextOffsetBox(ta.value, charOffset, end);

      const viewH = ta.clientHeight || 360;
      const viewW = ta.clientWidth || 640;

      // Keep target clear of top floating Find/Replace widget and bottom edge
      const topSafeMargin = Math.min(
        Math.floor(viewH * 0.32),
        findOpen ? (replaceExpanded ? 88 : 56) : Math.round(lineHeightPx * 1.5)
      );
      const bottomSafeMargin = Math.min(
        Math.floor(viewH * 0.28),
        Math.round(lineHeightPx * 2.5)
      );

      let desiredTop = ta.scrollTop;
      if (
        box.topPx < ta.scrollTop + topSafeMargin ||
        box.topPx + box.heightPx > ta.scrollTop + viewH - bottomSafeMargin
      ) {
        desiredTop = Math.max(0, Math.round(box.topPx - Math.floor(viewH * 0.35)));
      }

      let desiredLeft = 0;
      if (!wordWrap) {
        desiredLeft = ta.scrollLeft;
        const leftSafeMargin = 48;
        const rightSafeMargin = 64;
        const clampedMatchW = Math.min(box.widthPx, Math.floor(viewW * 0.65));
        const matchRightPx = box.leftPx + clampedMatchW;

        if (charOffset === box.lineStart && box.leftPx + clampedMatchW <= viewW - rightSafeMargin) {
          desiredLeft = 0;
        } else if (
          box.leftPx < ta.scrollLeft + leftSafeMargin ||
          matchRightPx > ta.scrollLeft + viewW - rightSafeMargin
        ) {
          const anchorX = Math.max(56, Math.floor((viewW - clampedMatchW) * 0.35));
          desiredLeft = Math.max(0, Math.round(box.leftPx - anchorX));
          if (desiredLeft < 24 && box.leftPx + clampedMatchW <= viewW - rightSafeMargin) {
            desiredLeft = 0;
          }
        }
      }

      ta.focus({ preventScroll: true });
      ta.setSelectionRange(charOffset, end);
      ta.scrollTop = desiredTop;
      ta.scrollLeft = desiredLeft;
      syncScrollPositions();
      updateCursorTelemetry();

      if (keepFocusOnInput) {
        keepFocusOnInput.focus({ preventScroll: true });
      }

      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = null;
        const curTa = textareaRef.current;
        if (!curTa) return;
        curTa.scrollTop = desiredTop;
        curTa.scrollLeft = desiredLeft;
        syncScrollPositions();
      });
    },
    [
      findOpen,
      lineHeightPx,
      measureTextOffsetBox,
      replaceExpanded,
      syncScrollPositions,
      updateCursorTelemetry,
      wordWrap,
    ]
  );

  // Auto-scroll to nearest match when Find query or search options change
  useEffect(() => {
    if (!pendingAutoRevealRef.current || !findOpen) return;
    pendingAutoRevealRef.current = false;
    if (matches.length === 0) return;

    const ta = textareaRef.current;
    const anchor = ta ? Math.min(ta.selectionStart ?? 0, ta.selectionEnd ?? 0) : 0;
    let nextIdx = matches.findIndex((m) => m.start >= anchor);
    if (nextIdx === -1) nextIdx = 0;
    setActiveMatchIdx(nextIdx);
    const target = matches[nextIdx];
    const preserveInput =
      document.activeElement === findInputRef.current ? findInputRef.current : null;
    scrollTextareaToOffset(target.start, target.end, preserveInput);
  }, [findOpen, matches, scrollTextareaToOffset]);

  // Measure active search match box for large files (> 450 KB) where full-document backdrop is skipped
  useEffect(() => {
    if (!findOpen || matches.length === 0 || content.length <= 450_000) {
      setLargeFileActiveBox(null);
      return;
    }
    const idx = Math.min(activeMatchIdx, matches.length - 1);
    const target = matches[idx];
    if (!target) {
      setLargeFileActiveBox(null);
      return;
    }
    const box = measureTextOffsetBox(content, target.start, target.end);
    setLargeFileActiveBox({
      topPx: box.topPx,
      leftPx: box.leftPx,
      widthPx: box.widthPx,
      heightPx: box.heightPx,
    });
  }, [
    activeMatchIdx,
    content,
    findOpen,
    fontSize,
    lineHeightPx,
    matches,
    measureTextOffsetBox,
    tabSize,
    wordWrap,
    wrappedLineHeights,
  ]);

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!docMeta || docMeta.readonly || saving) return false;
    setSaving(true);
    try {
      const updated = await explorerApi.saveTextFile(docMeta.path, content, lineEnding);
      setSavedContent(content);
      setSavedLineEnding(lineEnding);
      setDocMeta((prev) =>
        prev
          ? {
              ...prev,
              size: updated.size,
              modifiedMs: updated.modifiedMs,
            }
          : prev
      );
      setJustSavedAt(Date.now());
      onSaved(updated);
      return true;
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      setSaving(false);
    }
  }, [content, docMeta, lineEnding, onNotify, onSaved, saving]);

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

  const openFindWidget = useCallback(
    (withReplace: boolean) => {
      const ta = textareaRef.current;
      let seededSelection = false;
      if (ta) {
        const s = ta.selectionStart ?? 0;
        const e = ta.selectionEnd ?? s;
        if (e > s && e - s <= 200) {
          const sel = ta.value.slice(s, e);
          if (!sel.includes('\n')) {
            setFindQuery(sel);
            seededSelection = true;
          }
        }
      }
      if (seededSelection || findQuery) {
        pendingAutoRevealRef.current = true;
      }
      setFindOpen(true);
      if (withReplace) {
        setReplaceExpanded(true);
      }
      setGoToLineOpen(false);
      window.requestAnimationFrame(() => {
        if (withReplace && findOpen && findQuery) {
          replaceInputRef.current?.focus();
          replaceInputRef.current?.select();
        } else {
          findInputRef.current?.focus();
          findInputRef.current?.select();
        }
      });
    },
    [findOpen, findQuery]
  );

  const stepMatch = useCallback(
    (delta: 1 | -1, preserveInputFocus?: HTMLInputElement | null) => {
      if (matches.length === 0) return;
      const nextIdx = (activeMatchIdx + delta + matches.length) % matches.length;
      setActiveMatchIdx(nextIdx);
      const m = matches[nextIdx];
      scrollTextareaToOffset(m.start, m.end, preserveInputFocus);
    },
    [activeMatchIdx, matches, scrollTextareaToOffset]
  );

  const replaceCurrentMatch = useCallback(() => {
    if (!docMeta || docMeta.readonly || matches.length === 0) return;
    const idx = Math.min(activeMatchIdx, matches.length - 1);
    const target = matches[idx];
    const matchedSlice = content.slice(target.start, target.end);

    let replacement = replaceText;
    if (useRegex && findQuery) {
      try {
        let pattern = findQuery;
        if (wholeWord) pattern = `\\b(?:${pattern})\\b`;
        const re = new RegExp(pattern, matchCase ? '' : 'i');
        replacement = matchedSlice.replace(re, replaceText);
      } catch {
        // fallback to literal
      }
    }

    const nextContent = content.slice(0, target.start) + replacement + content.slice(target.end);
    setContent(nextContent);

    window.requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (ta) {
        const nextCursor = target.start + replacement.length;
        ta.setSelectionRange(nextCursor, nextCursor);
        updateCursorTelemetry();
      }
    });
  }, [
    activeMatchIdx,
    content,
    docMeta,
    findQuery,
    matchCase,
    matches,
    replaceText,
    updateCursorTelemetry,
    useRegex,
    wholeWord,
  ]);

  const replaceAllMatches = useCallback(() => {
    if (!docMeta || docMeta.readonly || matches.length === 0 || !findQuery) return;
    try {
      let pattern = useRegex ? findQuery : escapeRegExp(findQuery);
      if (wholeWord) pattern = `\\b(?:${pattern})\\b`;
      const re = new RegExp(pattern, matchCase ? 'g' : 'gi');
      const count = matches.length;
      const replacementSpec = useRegex ? replaceText : replaceText.replace(/\$/g, '$$$$');
      const nextContent = content.replace(re, replacementSpec);
      setContent(nextContent);
      onNotify(zh ? `已全部替换 ${count} 处匹配项` : `Replaced ${count} occurrence(s)`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err));
    }
  }, [content, docMeta, findQuery, matchCase, matches.length, onNotify, replaceText, useRegex, wholeWord, zh]);

  const executeGoToLine = useCallback(() => {
    const raw = goToLineInput.trim().replace(/^:/, '');
    if (!raw) {
      setGoToLineOpen(false);
      textareaRef.current?.focus();
      return;
    }
    const parts = raw.split(':');
    const targetLn = Math.max(1, Math.min(lineCount, parseInt(parts[0], 10) || 1));
    const targetCol = Math.max(1, parseInt(parts[1] || '1', 10) || 1);

    let offsetChars = 0;
    for (let i = 0; i < targetLn - 1; i++) {
      offsetChars += lines[i].length + 1;
    }
    offsetChars += Math.min(lines[targetLn - 1].length, targetCol - 1);

    setGoToLineOpen(false);
    scrollTextareaToOffset(offsetChars, offsetChars, null);
  }, [goToLineInput, lineCount, lines, scrollTextareaToOffset]);

  // Modal stack registration & global VS Code shortcut interceptor
  const stateRefs = useRef({
    confirmDiscardOpen,
    goToLineOpen,
    findOpen,
    requestClose,
    handleSave,
    openFindWidget,
    stepMatch,
    replaceAllMatches,
  });
  stateRefs.current = {
    confirmDiscardOpen,
    goToLineOpen,
    findOpen,
    requestClose,
    handleSave,
    openFindWidget,
    stepMatch,
    replaceAllMatches,
  };

  useEffect(() => {
    const prevFocused = document.activeElement as HTMLElement | null;
    pushDialogStack(dialogId);

    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (!isTopDialog(dialogId)) return;
      if (e.isComposing) return;

      const cur = stateRefs.current;
      const mod = e.metaKey || e.ctrlKey;
      const keyLower = e.key.toLowerCase();

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (cur.confirmDiscardOpen) {
          setConfirmDiscardOpen(false);
          textareaRef.current?.focus();
          return;
        }
        if (cur.goToLineOpen) {
          setGoToLineOpen(false);
          textareaRef.current?.focus();
          return;
        }
        if (cur.findOpen) {
          setFindOpen(false);
          textareaRef.current?.focus();
          return;
        }
        cur.requestClose();
        return;
      }

      if (cur.confirmDiscardOpen) return;

      // Save: Cmd+S / Ctrl+S
      if (mod && !e.altKey && !e.shiftKey && keyLower === 's') {
        e.preventDefault();
        e.stopPropagation();
        void cur.handleSave();
        return;
      }

      // Find & Replace: Cmd+Option+F (macOS VS Code) or Ctrl+H (Windows/Linux VS Code)
      if ((mod && e.altKey && keyLower === 'f') || (e.ctrlKey && !e.metaKey && keyLower === 'h')) {
        e.preventDefault();
        e.stopPropagation();
        cur.openFindWidget(true);
        return;
      }

      // Find: Cmd+F / Ctrl+F
      if (mod && !e.altKey && !e.shiftKey && keyLower === 'f') {
        e.preventDefault();
        e.stopPropagation();
        cur.openFindWidget(false);
        return;
      }

      // Find Next / Previous: F3 / Shift+F3 or Cmd+G / Cmd+Shift+G
      if (e.key === 'F3' || (e.metaKey && !e.ctrlKey && keyLower === 'g')) {
        e.preventDefault();
        e.stopPropagation();
        if (!cur.findOpen) {
          cur.openFindWidget(false);
        } else {
          cur.stepMatch(e.shiftKey ? -1 : 1, null);
        }
        return;
      }

      // Go to Line: Ctrl+G
      if (e.ctrlKey && !e.metaKey && !e.altKey && keyLower === 'g') {
        e.preventDefault();
        e.stopPropagation();
        setGoToLineInput('');
        setGoToLineOpen((prev) => !prev);
        window.requestAnimationFrame(() => {
          goToLineInputRef.current?.focus();
        });
        return;
      }

      // Word Wrap: Alt+Z / Option+Z
      if (e.altKey && !e.ctrlKey && !e.metaKey && (keyLower === 'z' || e.code === 'KeyZ')) {
        e.preventDefault();
        e.stopPropagation();
        setWordWrap((w) => !w);
        return;
      }

      // Replace All inside Find/Replace: Cmd+Alt+Enter / Ctrl+Alt+Enter
      if (cur.findOpen && mod && e.altKey && e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        cur.replaceAllMatches();
      }
    };

    window.addEventListener('keydown', onWindowKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onWindowKeyDown, true);
      popDialogStack(dialogId);
      window.requestAnimationFrame(() => {
        if (prevFocused && prevFocused.isConnected && typeof prevFocused.focus === 'function') {
          prevFocused.focus();
        }
      });
    };
  }, [dialogId]);

  // Apply text edit into textarea while preserving focus & undo friendliness
  const applyTextareaEdit = (nextVal: string, selStart: number, selEnd: number) => {
    setContent(nextVal);
    window.requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (ta) {
        ta.focus();
        ta.setSelectionRange(selStart, selEnd);
        syncScrollPositions();
        updateCursorTelemetry();
      }
    });
  };

  // VS Code Editing Shortcuts inside Textarea (Tab, Shift+Tab, Cmd+/, Alt+Up/Down, Shift+Alt+Down, Cmd+Shift+K, Cmd+D, auto-indent Enter)
  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    const ta = e.currentTarget;
    const val = ta.value;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? start;
    const mod = e.metaKey || e.ctrlKey;
    const keyLower = e.key.toLowerCase();

    if (docMeta?.readonly) return;

    const indentUnit = ' '.repeat(tabSize);

    // 1. Tab / Shift+Tab: indent or outdent block/line
    if (e.key === 'Tab' && !mod && !e.altKey) {
      e.preventDefault();
      if (!e.shiftKey && start === end) {
        const nextVal = val.slice(0, start) + indentUnit + val.slice(end);
        applyTextareaEdit(nextVal, start + indentUnit.length, start + indentUnit.length);
        return;
      }

      const lineStart = val.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const effectiveEnd = end > start && val[end - 1] === '\n' ? end - 1 : end;
      const nextNewline = val.indexOf('\n', effectiveEnd);
      const lineEnd = nextNewline === -1 ? val.length : nextNewline;

      const block = val.slice(lineStart, lineEnd);
      const blockLines = block.split('\n');

      if (!e.shiftKey) {
        const indented = blockLines.map((ln) => indentUnit + ln).join('\n');
        const nextVal = val.slice(0, lineStart) + indented + val.slice(lineEnd);
        const newStart = start + indentUnit.length;
        const newEnd = end + indentUnit.length * blockLines.length;
        applyTextareaEdit(nextVal, newStart, newEnd);
      } else {
        let removedFirst = 0;
        let removedTotal = 0;
        const outdented = blockLines
          .map((ln, idx) => {
            let rm = 0;
            if (ln.startsWith('\t')) {
              rm = 1;
            } else {
              while (rm < tabSize && rm < ln.length && ln[rm] === ' ') {
                rm++;
              }
            }
            if (idx === 0) removedFirst = rm;
            removedTotal += rm;
            return ln.slice(rm);
          })
          .join('\n');
        const nextVal = val.slice(0, lineStart) + outdented + val.slice(lineEnd);
        const newStart = Math.max(lineStart, start - removedFirst);
        const newEnd = Math.max(newStart, end - removedTotal);
        applyTextareaEdit(nextVal, newStart, newEnd);
      }
      return;
    }

    // 2. Cmd+/ or Ctrl+/: Toggle line comment
    if (mod && !e.shiftKey && !e.altKey && (e.key === '/' || e.code === 'Slash')) {
      e.preventDefault();
      const { prefix, suffix } = commentSyntaxForLanguage(
        docMeta?.language || 'Plain Text',
        entry.extension
      );
      const lineStart = val.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const effectiveEnd = end > start && val[end - 1] === '\n' ? end - 1 : end;
      const nextNewline = val.indexOf('\n', effectiveEnd);
      const lineEnd = nextNewline === -1 ? val.length : nextNewline;

      const blockLines = val.slice(lineStart, lineEnd).split('\n');
      const nonEmpty = blockLines.filter((l) => l.trim().length > 0);
      const allCommented =
        nonEmpty.length > 0 &&
        nonEmpty.every((l) => {
          const trimmed = l.trim();
          return (
            trimmed.startsWith(prefix.trim()) &&
            (!suffix || trimmed.endsWith(suffix.trim()))
          );
        });

      const transformed = blockLines
        .map((l) => {
          if (!l.trim()) return l;
          if (allCommented) {
            const leadMatch = l.match(/^\s*/)?.[0] || '';
            let rest = l.slice(leadMatch.length);
            if (rest.startsWith(prefix)) {
              rest = rest.slice(prefix.length);
            } else if (rest.startsWith(prefix.trim())) {
              rest = rest.slice(prefix.trim().length);
            }
            if (suffix) {
              if (rest.endsWith(suffix)) {
                rest = rest.slice(0, -suffix.length);
              } else if (rest.endsWith(suffix.trim())) {
                rest = rest.slice(0, -suffix.trim().length);
              }
            }
            return leadMatch + rest;
          }
          const leadMatch = l.match(/^\s*/)?.[0] || '';
          const body = l.slice(leadMatch.length);
          return `${leadMatch}${prefix}${body}${suffix || ''}`;
        })
        .join('\n');

      const nextVal = val.slice(0, lineStart) + transformed + val.slice(lineEnd);
      applyTextareaEdit(nextVal, lineStart, lineStart + transformed.length);
      return;
    }

    // 3. Alt+ArrowUp / Alt+ArrowDown (Move Line) & Shift+Alt+ArrowUp / Shift+Alt+ArrowDown (Duplicate Line)
    if (e.altKey && !mod && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const lineStart = val.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const effectiveEnd = end > start && val[end - 1] === '\n' ? end - 1 : end;
      const nextNewline = val.indexOf('\n', effectiveEnd);
      const lineEnd = nextNewline === -1 ? val.length : nextNewline;
      const block = val.slice(lineStart, lineEnd);

      if (e.shiftKey) {
        // Duplicate block up or down
        const nextVal = val.slice(0, lineEnd) + '\n' + block + val.slice(lineEnd);
        if (e.key === 'ArrowDown') {
          const shift = block.length + 1;
          applyTextareaEdit(nextVal, start + shift, end + shift);
        } else {
          applyTextareaEdit(nextVal, start, end);
        }
        return;
      }

      if (e.key === 'ArrowUp' && lineStart > 0) {
        const prevLineEnd = lineStart - 1;
        const prevLineStart = val.lastIndexOf('\n', Math.max(0, prevLineEnd - 1)) + 1;
        const prevLine = val.slice(prevLineStart, prevLineEnd);
        const nextVal =
          val.slice(0, prevLineStart) + block + '\n' + prevLine + val.slice(lineEnd);
        const delta = prevLine.length + 1;
        applyTextareaEdit(nextVal, start - delta, end - delta);
      } else if (e.key === 'ArrowDown' && lineEnd < val.length) {
        const nextLineStart = lineEnd + 1;
        const afterNext = val.indexOf('\n', nextLineStart);
        const nextLineEnd = afterNext === -1 ? val.length : afterNext;
        const nextLine = val.slice(nextLineStart, nextLineEnd);
        const nextVal =
          val.slice(0, lineStart) + nextLine + '\n' + block + val.slice(nextLineEnd);
        const delta = nextLine.length + 1;
        applyTextareaEdit(nextVal, start + delta, end + delta);
      }
      return;
    }

    // 4. Cmd+Shift+K / Ctrl+Shift+K: Delete line
    if (mod && e.shiftKey && !e.altKey && keyLower === 'k') {
      e.preventDefault();
      const lineStart = val.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const nextNewline = val.indexOf('\n', end);
      const cutStart = nextNewline === -1 && lineStart > 0 ? lineStart - 1 : lineStart;
      const cutEnd = nextNewline === -1 ? val.length : nextNewline + 1;
      const nextVal = val.slice(0, cutStart) + val.slice(cutEnd);
      const cursor = Math.min(nextVal.length, lineStart);
      applyTextareaEdit(nextVal, cursor, cursor);
      return;
    }

    // 5. Cmd+D / Ctrl+D: Select word under cursor, or jump to next occurrence of current selection
    if (mod && !e.shiftKey && !e.altKey && keyLower === 'd') {
      e.preventDefault();
      if (start === end) {
        const wordRe = /[\p{L}\p{N}_$]/u;
        let wStart = start;
        let wEnd = start;
        while (wStart > 0 && wordRe.test(val[wStart - 1])) wStart--;
        while (wEnd < val.length && wordRe.test(val[wEnd])) wEnd++;
        if (wEnd > wStart) {
          ta.setSelectionRange(wStart, wEnd);
          updateCursorTelemetry();
        }
      } else {
        const needle = val.slice(start, end);
        let nextPos = val.indexOf(needle, end);
        if (nextPos === -1) {
          nextPos = val.indexOf(needle, 0);
        }
        if (nextPos !== -1) {
          scrollTextareaToOffset(nextPos, nextPos + needle.length, null);
        }
      }
      return;
    }

    // 6. Auto-indent on Enter
    if (e.key === 'Enter' && !mod && !e.altKey && !e.shiftKey) {
      const lineStart = val.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const currentLinePrefix = val.slice(lineStart, start);
      const indentMatch = currentLinePrefix.match(/^[ \t]+/);
      if (indentMatch) {
        e.preventDefault();
        const ins = '\n' + indentMatch[0];
        const nextVal = val.slice(0, start) + ins + val.slice(end);
        const pos = start + ins.length;
        applyTextareaEdit(nextVal, pos, pos);
      }
    }
  };

  // Drag titlebar
  const startDrag = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, input')) return;
    e.preventDefault();
    const startX = e.clientX - offset.x;
    const startY = e.clientY - offset.y;
    const onMove = (ev: MouseEvent) => {
      setOffset({ x: ev.clientX - startX, y: ev.clientY - startY });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Render search match highlights in backdrop (fast path when findOpen && matches.length > 0 && content.length <= 450_000)
  const renderedHighlights = useMemo(() => {
    if (!findOpen || matches.length === 0 || content.length > 450_000) {
      return null;
    }
    const maxRender = Math.min(matches.length, 1500);
    const parts: React.ReactNode[] = [];
    let cursor = 0;
    for (let i = 0; i < maxRender; i++) {
      const m = matches[i];
      if (m.start > cursor) {
        parts.push(content.slice(cursor, m.start));
      }
      const isCurrent = i === activeMatchIdx;
      parts.push(
        <mark
          key={i}
          className={isCurrent ? 'vsc-match-mark active' : 'vsc-match-mark'}
        >
          {content.slice(m.start, m.end)}
        </mark>
      );
      cursor = m.end;
    }
    if (cursor < content.length) {
      parts.push(content.slice(cursor));
    }
    // Trailing space preserves height when document ends with '\n'
    parts.push(' ');
    return parts;
  }, [activeMatchIdx, content, findOpen, matches]);

  const breadcrumbPath = entry.path.replace(/^\/+/, '').split('/').join(' › ');
  const showJustSaved = justSavedAt > 0 && !isDirty;

  return (
    <div className="modal-backdrop" onClick={requestClose}>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={entry.name}
        tabIndex={-1}
        className={`vsc-editor-modal ${darkTheme ? 'vsc-dark' : 'vsc-light'}`}
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px)`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Clean Dialog Titlebar (follows app skin, no standalone badge/theme/maximize buttons) */}
        <div className="vsc-titlebar" onMouseDown={startDrag}>
          <div className="vsc-titlebar-left">
            <FileEntryIcon entry={entry} size={16} />
            <span className="vsc-title-filename">{entry.name}</span>
            {docMeta?.readonly && (
              <span className="vsc-readonly-pill">{zh ? '只读' : 'Read-Only'}</span>
            )}
            {isDirty && (
              <span
                className="vsc-dirty-dot"
                title={zh ? '未保存更改' : 'Unsaved changes'}
              />
            )}
          </div>
          <div className="vsc-titlebar-actions">
            <button
              type="button"
              className="vsc-win-btn close"
              title={zh ? '关闭 (Esc)' : 'Close (Esc)'}
              onClick={requestClose}
            >
              ×
            </button>
          </div>
        </div>

        {/* 2. Breadcrumb & Action Command Strip (no redundant single-file tab) */}
        <div className="vsc-tabbar">
          <div className="vsc-breadcrumbs" title={entry.path}>
            <span>{breadcrumbPath}</span>
          </div>

          <div className="vsc-toolbar">
            <button
              type="button"
              className={`vsc-tool-btn ${isDirty ? 'primary' : ''}`}
              disabled={!isDirty || Boolean(docMeta?.readonly) || saving}
              title={zh ? '保存 (⌘S / Ctrl+S)' : 'Save (⌘S / Ctrl+S)'}
              onClick={() => void handleSave()}
            >
              {saving ? (zh ? '保存中…' : 'Saving…') : zh ? '保存' : 'Save'}
            </button>
            <button
              type="button"
              className={`vsc-tool-btn ${findOpen && !replaceExpanded ? 'active' : ''}`}
              title={zh ? '查找 (⌘F / Ctrl+F)' : 'Find (⌘F / Ctrl+F)'}
              onClick={() => openFindWidget(false)}
            >
              {zh ? '查找' : 'Find'}
            </button>
            <button
              type="button"
              className={`vsc-tool-btn ${findOpen && replaceExpanded ? 'active' : ''}`}
              title={zh ? '替换 (⌘⌥F / Ctrl+H)' : 'Replace (⌘⌥F / Ctrl+H)'}
              onClick={() => openFindWidget(true)}
            >
              {zh ? '替换' : 'Replace'}
            </button>
            <button
              type="button"
              className={`vsc-tool-btn ${goToLineOpen ? 'active' : ''}`}
              title={zh ? '跳转到行 (Ctrl+G)' : 'Go to Line (Ctrl+G)'}
              onClick={() => {
                setGoToLineInput('');
                setGoToLineOpen((v) => !v);
                window.requestAnimationFrame(() => goToLineInputRef.current?.focus());
              }}
            >
              {zh ? '跳转行' : 'Go to Line'}
            </button>
            <button
              type="button"
              className={`vsc-tool-btn ${wordWrap ? 'active' : ''}`}
              title={zh ? '切换自动换行 (Alt+Z)' : 'Toggle Word Wrap (Alt+Z)'}
              onClick={() => setWordWrap((w) => !w)}
            >
              {zh ? '自动换行' : 'Wrap'}
            </button>
            <div className="vsc-font-stepper" title={zh ? '编辑器字号' : 'Editor font size'}>
              <button
                type="button"
                className="vsc-tool-btn compact"
                onClick={() => setFontSize((s) => Math.max(11, s - 1))}
              >
                A-
              </button>
              <button
                type="button"
                className="vsc-tool-btn compact"
                onClick={() => setFontSize((s) => Math.min(22, s + 1))}
              >
                A+
              </button>
            </div>
          </div>
        </div>

        {docMeta?.isBinary && (
          <div className="vsc-warning-banner">
            {zh
              ? '检测到此文件包含二进制字节，为防止文件损坏已自动进入只读查看模式。'
              : 'Binary bytes detected — opened in read-only mode to prevent file corruption.'}
          </div>
        )}

        {/* 4. Main Editor Body */}
        <div className="vsc-body">
          {/* VS Code Ctrl+G Go to Line Palette */}
          {goToLineOpen && (
            <div className="vsc-goto-overlay">
              <input
                ref={goToLineInputRef}
                type="text"
                className="vsc-input"
                placeholder={
                  zh
                    ? `输入行号[:列号] 并按 Enter（共 1 ~ ${lineCount} 行）`
                    : `Type line[:column] and press Enter (1 ~ ${lineCount})`
                }
                value={goToLineInput}
                onChange={(e) => setGoToLineInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    executeGoToLine();
                  }
                }}
              />
            </div>
          )}

          {/* VS Code Floating Find & Replace Widget */}
          {findOpen && (
            <div className="vsc-find-widget">
              <button
                type="button"
                className="vsc-find-expander"
                title={zh ? '切换替换栏' : 'Toggle Replace'}
                onClick={() => setReplaceExpanded((r) => !r)}
              >
                {replaceExpanded ? '▾' : '▸'}
              </button>

              <div className="vsc-find-rows">
                <div className="vsc-find-row">
                  <div className={`vsc-find-input-wrap ${regexError ? 'invalid' : ''}`}>
                    <input
                      ref={findInputRef}
                      type="text"
                      className="vsc-find-input"
                      placeholder={zh ? '查找' : 'Find'}
                      value={findQuery}
                      onChange={(e) => {
                        pendingAutoRevealRef.current = true;
                        setFindQuery(e.target.value);
                        setActiveMatchIdx(0);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          stepMatch(e.shiftKey ? -1 : 1, findInputRef.current);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className={`vsc-opt-toggle ${matchCase ? 'on' : ''}`}
                      title={zh ? '区分大小写' : 'Match Case'}
                      onClick={() => {
                        pendingAutoRevealRef.current = true;
                        setMatchCase((v) => !v);
                      }}
                    >
                      Aa
                    </button>
                    <button
                      type="button"
                      className={`vsc-opt-toggle ${wholeWord ? 'on' : ''}`}
                      title={zh ? '全字匹配' : 'Match Whole Word'}
                      onClick={() => {
                        pendingAutoRevealRef.current = true;
                        setWholeWord((v) => !v);
                      }}
                    >
                      ab
                    </button>
                    <button
                      type="button"
                      className={`vsc-opt-toggle ${useRegex ? 'on' : ''}`}
                      title={regexError || (zh ? '使用正则表达式' : 'Use Regular Expression')}
                      onClick={() => {
                        pendingAutoRevealRef.current = true;
                        setUseRegex((v) => !v);
                      }}
                    >
                      .*
                    </button>
                  </div>

                  <span
                    className={`vsc-match-count ${
                      findQuery && matches.length === 0 ? 'empty' : ''
                    }`}
                  >
                    {!findQuery
                      ? zh
                        ? '无输入'
                        : 'No query'
                      : matches.length === 0
                      ? zh
                        ? '无结果'
                        : 'No results'
                      : `${Math.min(activeMatchIdx + 1, matches.length)} / ${matches.length}`}
                  </span>

                  <button
                    type="button"
                    className="vsc-icon-btn"
                    disabled={matches.length === 0}
                    title={zh ? '上一个匹配项 (Shift+Enter / Shift+F3)' : 'Previous Match (Shift+Enter)'}
                    onClick={() => stepMatch(-1, findInputRef.current)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="vsc-icon-btn"
                    disabled={matches.length === 0}
                    title={zh ? '下一个匹配项 (Enter / F3)' : 'Next Match (Enter)'}
                    onClick={() => stepMatch(1, findInputRef.current)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="vsc-icon-btn"
                    title={zh ? '关闭查找栏 (Esc)' : 'Close Find (Esc)'}
                    onClick={() => {
                      setFindOpen(false);
                      textareaRef.current?.focus();
                    }}
                  >
                    ×
                  </button>
                </div>

                {replaceExpanded && (
                  <div className="vsc-find-row">
                    <div className="vsc-find-input-wrap">
                      <input
                        ref={replaceInputRef}
                        type="text"
                        className="vsc-find-input"
                        placeholder={zh ? '替换为' : 'Replace'}
                        disabled={Boolean(docMeta?.readonly)}
                        value={replaceText}
                        onChange={(e) => setReplaceText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            if (e.metaKey || e.ctrlKey) {
                              replaceAllMatches();
                            } else {
                              replaceCurrentMatch();
                            }
                          }
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      className="vsc-replace-btn"
                      disabled={Boolean(docMeta?.readonly) || matches.length === 0}
                      title={zh ? '替换当前匹配项 (Enter)' : 'Replace Current (Enter)'}
                      onClick={replaceCurrentMatch}
                    >
                      {zh ? '替换' : 'Replace'}
                    </button>
                    <button
                      type="button"
                      className="vsc-replace-btn"
                      disabled={Boolean(docMeta?.readonly) || matches.length === 0}
                      title={
                        zh
                          ? '全部替换 (⌘⌥Enter / Ctrl+Alt+Enter)'
                          : 'Replace All (⌘⌥Enter / Ctrl+Alt+Enter)'
                      }
                      onClick={replaceAllMatches}
                    >
                      {zh ? '全部替换' : 'Replace All'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {loading ? (
            <div className="vsc-center-placeholder">
              {zh ? '正在加载文本内容…' : 'Loading document…'}
            </div>
          ) : loadError ? (
            <div className="vsc-center-placeholder error">{loadError}</div>
          ) : (
            <div
              className="vsc-editor-surface"
              style={{
                fontSize: `${fontSize}px`,
                lineHeight: `${lineHeightPx}px`,
              }}
            >
              {/* Left Line-Number Gutter */}
              <div
                ref={gutterRef}
                className="vsc-gutter"
                aria-hidden="true"
                style={{
                  minWidth: `${Math.max(3, String(lineCount).length) * 9 + 26}px`,
                }}
              >
                {lines.map((_, idx) => {
                  const ln = idx + 1;
                  const h =
                    wordWrap && wrappedLineHeights && wrappedLineHeights[idx]
                      ? wrappedLineHeights[idx]
                      : lineHeightPx;
                  return (
                    <div
                      key={ln}
                      className={`vsc-gutter-line ${ln === cursorLine ? 'active' : ''}`}
                      style={{ height: `${h}px`, lineHeight: `${lineHeightPx}px` }}
                    >
                      {ln}
                    </div>
                  );
                })}
                <div style={{ height: 48 }} />
              </div>

              {/* Editor Text Canvas + Synchronized Search-Highlight Backdrop */}
              <div className="vsc-canvas">
                <div
                  ref={lineRulerRef}
                  aria-hidden="true"
                  className={`vsc-line-ruler ${wordWrap ? 'wrap' : 'nowrap'}`}
                  style={{
                    fontSize: `${fontSize}px`,
                    lineHeight: `${lineHeightPx}px`,
                    tabSize,
                  }}
                />

                {renderedHighlights && (
                  <pre
                    ref={backdropRef}
                    aria-hidden="true"
                    className={`vsc-highlight-backdrop ${wordWrap ? 'wrap' : 'nowrap'}`}
                    style={{
                      fontSize: `${fontSize}px`,
                      lineHeight: `${lineHeightPx}px`,
                      tabSize,
                    }}
                  >
                    {renderedHighlights}
                  </pre>
                )}

                {findOpen && !renderedHighlights && largeFileActiveBox && (
                  <div className="vsc-single-highlight-layer" aria-hidden="true">
                    <div
                      className="vsc-active-match-box"
                      style={{
                        transform: `translate(${Math.round(
                          largeFileActiveBox.leftPx - scrollPos.left
                        )}px, ${Math.round(largeFileActiveBox.topPx - scrollPos.top)}px)`,
                        width: `${largeFileActiveBox.widthPx}px`,
                        height: `${largeFileActiveBox.heightPx}px`,
                      }}
                    />
                  </div>
                )}

                {wordWrap && lineCount <= 1400 && (
                  <div
                    ref={mirrorRef}
                    aria-hidden="true"
                    className="vsc-wrap-mirror"
                    style={{
                      fontSize: `${fontSize}px`,
                      lineHeight: `${lineHeightPx}px`,
                      tabSize,
                    }}
                  >
                    {lines.map((lnText, idx) => (
                      <div key={idx} className="vsc-wrap-mirror-line">
                        {lnText || '\u200b'}
                      </div>
                    ))}
                  </div>
                )}

                <textarea
                  ref={textareaRef}
                  className={`vsc-textarea ${wordWrap ? 'wrap' : 'nowrap'}`}
                  data-scroll-left={Math.round(scrollPos.left)}
                  data-scroll-top={Math.round(scrollPos.top)}
                  style={{
                    fontSize: `${fontSize}px`,
                    lineHeight: `${lineHeightPx}px`,
                    tabSize,
                  }}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  readOnly={Boolean(docMeta?.readonly)}
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value);
                    updateCursorTelemetry();
                  }}
                  onKeyDown={handleTextareaKeyDown}
                  onKeyUp={updateCursorTelemetry}
                  onClick={updateCursorTelemetry}
                  onSelect={updateCursorTelemetry}
                  onScroll={syncScrollPositions}
                />
              </div>
            </div>
          )}

          {/* Unsaved Changes Prompt Overlay */}
          {confirmDiscardOpen && (
            <div className="vsc-confirm-overlay">
              <div className="vsc-confirm-card">
                <div className="vsc-confirm-title">
                  {zh
                    ? `是否要保存对“${entry.name}”的更改？`
                    : `Do you want to save the changes you made to "${entry.name}"?`}
                </div>
                <div className="vsc-confirm-desc">
                  {zh
                    ? '如果不保存，你的修改将会丢失。'
                    : "Your changes will be lost if you don't save them."}
                </div>
                <div className="vsc-confirm-actions">
                  <button
                    type="button"
                    className="vsc-tool-btn primary"
                    onClick={async () => {
                      const ok = await handleSave();
                      if (ok) {
                        setConfirmDiscardOpen(false);
                        onClose();
                      }
                    }}
                  >
                    {zh ? '保存' : 'Save'}
                  </button>
                  <button
                    type="button"
                    className="vsc-tool-btn danger"
                    onClick={() => {
                      setConfirmDiscardOpen(false);
                      onClose();
                    }}
                  >
                    {zh ? '不保存' : "Don't Save"}
                  </button>
                  <button
                    type="button"
                    className="vsc-tool-btn"
                    onClick={() => {
                      setConfirmDiscardOpen(false);
                      textareaRef.current?.focus();
                    }}
                  >
                    {zh ? '取消' : 'Cancel'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 5. VS Code Bottom Status Bar */}
        <div className="vsc-statusbar">
          <div className="vsc-statusbar-left">
            {isDirty ? (
              <span className="vsc-status-item">
                ● {zh ? '未保存更改' : 'Unsaved'}
              </span>
            ) : showJustSaved ? (
              <span className="vsc-status-item">
                ✓ {zh ? '已保存' : 'Saved'}
              </span>
            ) : (
              <span className="vsc-status-item">
                {docMeta ? formatBytes(docMeta.size) : formatBytes(entry.size)}
              </span>
            )}
            <span className="vsc-status-item dim">
              {zh
                ? '快捷键: ⌘S 保存 · ⌘F 查找 · ⌘⌥F 替换 · Ctrl+G 跳行 · ⌘/ 注释'
                : '⌘S Save · ⌘F Find · ⌘⌥F Replace · Ctrl+G Line · ⌘/ Comment'}
            </span>
          </div>

          <div className="vsc-statusbar-right">
            <button
              type="button"
              className="vsc-status-btn"
              title={zh ? '点击跳转到指定行 (Ctrl+G)' : 'Go to Line (Ctrl+G)'}
              onClick={() => {
                setGoToLineInput('');
                setGoToLineOpen((v) => !v);
                window.requestAnimationFrame(() => goToLineInputRef.current?.focus());
              }}
            >
              {zh ? `行 ${cursorLine}, 列 ${cursorCol}` : `Ln ${cursorLine}, Col ${cursorCol}`}
              {selectedChars > 0
                ? zh
                  ? ` (已选 ${selectedChars}${selectedLines > 1 ? ` · ${selectedLines} 行` : ''})`
                  : ` (${selectedChars} selected)`
                : ''}
            </button>

            <button
              type="button"
              className="vsc-status-btn"
              title={zh ? '点击切换 Tab 缩进空格数' : 'Toggle Tab indentation size'}
              onClick={() => setTabSize((s) => (s === 4 ? 2 : 4))}
            >
              {zh ? `空格: ${tabSize}` : `Spaces: ${tabSize}`}
            </button>

            <span className="vsc-status-item">{docMeta?.encoding || 'UTF-8'}</span>

            <button
              type="button"
              className="vsc-status-btn"
              disabled={Boolean(docMeta?.readonly)}
              title={zh ? '点击切换换行符序列 (LF / CRLF)' : 'Toggle End of Line Sequence (LF / CRLF)'}
              onClick={() => setLineEnding((le) => (le === 'LF' ? 'CRLF' : 'LF'))}
            >
              {lineEnding}
            </button>

            <span className="vsc-status-item">{docMeta?.language || 'Plain Text'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
