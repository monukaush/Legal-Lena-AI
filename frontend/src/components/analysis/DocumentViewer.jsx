import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Search,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  FileText,
  PanelRightOpen,
  PanelRightClose,
  AlertTriangle,
  ScanText,
  Loader2,
  Info,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { useDocuments } from '../../context/DocumentsContext';
import { api } from '../../services/api';
import { API_CONFIG } from '../../services/apiConfig';
import { pdfjsLib } from '../../services/extractionService';
import RiskFindingsList from './RiskFindingsList';

/**
 * Compute bounding boxes for text items on a rendered PDF page whose text matches
 * a query string or verified clause substring.
 */
function findTextItemHighlights(textContent, viewport, searchTerm, activeClauseText) {
  if (!textContent?.items?.length || !viewport) {
    return { searchBoxes: [], clauseBoxes: [], hasVerifiedClauseMatch: false };
  }

  const items = textContent.items;
  const searchLower = (searchTerm || '').trim().toLowerCase();

  // Prepare normalized clause phrases (only match meaningful 4+ word chunks or 24+ char spans)
  const clauseClean = (activeClauseText || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const clauseWords = clauseClean.split(' ').filter((w) => w.length > 2);
  const clauseSnippets = [];
  if (clauseClean.length >= 24) {
    clauseSnippets.push(clauseClean.slice(0, 40));
  }
  for (let i = 0; i + 4 <= Math.min(clauseWords.length, 24); i += 4) {
    const phrase = clauseWords.slice(i, i + 4).join(' ');
    if (phrase.length >= 16) clauseSnippets.push(phrase);
  }

  // Build concatenated page text with item index mapping to verify exact multi-item phrase matches
  let fullPageLower = '';
  const itemSpans = [];
  for (let idx = 0; idx < items.length; idx++) {
    const raw = items[idx]?.str || '';
    const norm = raw.replace(/\s+/g, ' ').toLowerCase();
    const start = fullPageLower.length;
    fullPageLower += norm + ' ';
    itemSpans.push({ idx, start, end: fullPageLower.length });
  }

  const matchedClauseItemIndices = new Set();
  if (clauseSnippets.length > 0) {
    for (const snippet of clauseSnippets) {
      const pos = fullPageLower.indexOf(snippet);
      if (pos !== -1) {
        const endPos = pos + snippet.length;
        for (const span of itemSpans) {
          if (span.end >= pos && span.start <= endPos) {
            matchedClauseItemIndices.add(span.idx);
          }
        }
      }
    }
  }

  const searchBoxes = [];
  const clauseBoxes = [];

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    if (!item?.str || !item.str.trim() || !Array.isArray(item.transform)) continue;

    const itemLower = item.str.toLowerCase();
    const isSearchMatch = searchLower.length >= 2 && itemLower.includes(searchLower);
    const isClauseMatch = matchedClauseItemIndices.has(idx);

    if (!isSearchMatch && !isClauseMatch) continue;

    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const fontHeight = Math.hypot(tx[2], tx[3]) || item.height * viewport.scale || 12;
    const width = (item.width || 20) * viewport.scale;
    const box = {
      left: tx[4],
      top: tx[5] - fontHeight,
      width: Math.max(width, 8),
      height: fontHeight * 1.15,
    };

    if (isSearchMatch) searchBoxes.push(box);
    if (isClauseMatch) clauseBoxes.push(box);
  }

  return {
    searchBoxes,
    clauseBoxes,
    hasVerifiedClauseMatch: clauseBoxes.length > 0,
  };
}

function renderHighlightedText(text, query) {
  const cleanQuery = (query || '').trim();
  if (cleanQuery.length < 2) return text;
  const escaped = cleanQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const splitRegex = new RegExp(`(${escaped})`, 'gi');
  const queryLower = cleanQuery.toLowerCase();
  const parts = text.split(splitRegex);
  return parts.map((part, i) =>
    part.toLowerCase() === queryLower ? (
      <mark key={i} className="bg-amber-300/80 dark:bg-amber-500/40 text-slate-900 dark:text-white px-0.5 rounded">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export default function DocumentViewer({
  analysis,
  activeClauseId,
  initialPage = 1,
  targetPage = null,
  onClauseSelect,
  className = '',
}) {
  const { fetchDocumentText } = useDocuments();

  const sourceDocId = analysis?.documentBackendId || analysis?.documentId || analysis?.backendId || analysis?.id;

  const [currentPage, setCurrentPage] = useState(initialPage || 1);
  const [unavailablePageNotice, setUnavailablePageNotice] = useState(null);
  const [zoom, setZoom] = useState(100);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFindingsSidebar, setShowFindingsSidebar] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Storage & Extraction state
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [extraction, setExtraction] = useState(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pdfRendering, setPdfRendering] = useState(false);
  const [highlightState, setHighlightState] = useState({
    searchBoxes: [],
    clauseBoxes: [],
    hasVerifiedClauseMatch: false,
  });

  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);
  const sampleClauseRefs = useRef({});

  const isPdfFile = useMemo(() => {
    const type = String(analysis?.fileType || '').toLowerCase();
    const name = String(analysis?.fileName || '').toLowerCase();
    return type === 'pdf' || type === 'application/pdf' || name.endsWith('.pdf');
  }, [analysis]);

  const activeClause = useMemo(() => {
    const all = [
      ...(analysis?.riskyClauses || analysis?.clauses || []),
      ...(analysis?.identifiedClauses || []),
    ];
    return all.find((c) => c.id === activeClauseId) || null;
  }, [analysis, activeClauseId]);

  // Total pages derived from real PDF or real backend extraction
  const totalPages = pdfDoc?.numPages || extraction?.pageCount || analysis?.pageCount || 1;

  // Load real extracted text & original PDF binary from authenticated Django backend
  useEffect(() => {
    let cancelled = false;
    let loadedPdf = null;

    async function loadDocumentAssets() {
      if (!sourceDocId) {
        setLoadingDoc(false);
        return;
      }
      setLoadingDoc(true);
      setLoadError(null);
      setUnavailablePageNotice(null);
      setPdfDoc(null);
      setExtraction(null);
      setCurrentPage(initialPage > 0 ? initialPage : 1);

      try {
        const textData = await fetchDocumentText(sourceDocId);
        if (cancelled) return;

        if (textData) {
          const pages = Array.isArray(textData.pages)
            ? textData.pages.map((p) => ({
                pageNumber: p.page ?? p.pageNumber ?? 1,
                text: p.text || '',
              }))
            : [];
          setExtraction({
            ...textData,
            pageCount: textData.page_count || pages.length || 1,
            pages,
          });
        }

        if (isPdfFile) {
          try {
            const { blob } = await api.downloadBlob(
              API_CONFIG.endpoints.documents.download(sourceDocId),
              { fallbackFilename: analysis?.fileName || 'document.pdf' }
            );
            if (cancelled) return;
            const buffer = await blob.arrayBuffer();
            const loadingTask = pdfjsLib.getDocument({
              data: new Uint8Array(buffer),
              useWorkerFetch: false,
              isEvalSupported: false,
            });
            loadedPdf = await loadingTask.promise;
            if (!cancelled) {
              setPdfDoc(loadedPdf);
            } else {
              loadedPdf.destroy?.();
            }
          } catch {
            // Fall back cleanly to displaying real extracted text pages from backend.
            if (!cancelled) {
              setPdfDoc(null);
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err?.message || 'Unable to load source document text from the backend.');
        }
      } finally {
        if (!cancelled) setLoadingDoc(false);
      }
    }

    loadDocumentAssets();

    return () => {
      cancelled = true;
      if (loadedPdf) {
        loadedPdf.destroy?.();
      }
    };
  }, [sourceDocId, isPdfFile, initialPage, fetchDocumentText, analysis?.fileName]);

  // Navigate to activeClause.page whenever activeClauseId changes (and report unavailable pages honestly)
  useEffect(() => {
    if (activeClause?.page) {
      if (activeClause.page > totalPages || activeClause.page < 1) {
        const clamped = Math.min(Math.max(1, activeClause.page), totalPages);
        setUnavailablePageNotice(
          `Finding "${activeClause.title}" references Page ${activeClause.page}, which is outside this ${totalPages}-page document (showing Page ${clamped}).`
        );
        setCurrentPage(clamped);
      } else {
        setUnavailablePageNotice(null);
        setCurrentPage(activeClause.page);
      }
      const sampleEl = sampleClauseRefs.current[activeClause.id];
      if (sampleEl && typeof sampleEl.scrollIntoView === 'function') {
        sampleEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    } else {
      setUnavailablePageNotice(null);
    }
  }, [activeClause, totalPages]);

  // Respond to external page jumps (e.g., from Chat citation clicks)
  useEffect(() => {
    if (targetPage && targetPage > 0) {
      if (targetPage > totalPages) {
        setUnavailablePageNotice(
          `Referenced Page ${targetPage} exceeds this ${totalPages}-page document (showing Page ${totalPages}).`
        );
        setCurrentPage(totalPages);
      } else {
        setUnavailablePageNotice(null);
        setCurrentPage(targetPage);
      }
    }
  }, [targetPage, totalPages]);

  // Render current PDF page onto <canvas> + compute verified text highlight coordinates
  useEffect(() => {
    let cancelled = false;

    async function renderPdfPage() {
      if (!pdfDoc || !canvasRef.current) return;

      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }

      setPdfRendering(true);
      try {
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const baseScale = 1.25;
        const scale = baseScale * (zoom / 100);
        const viewport = page.getViewport({ scale });

        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        const outputScale = window.devicePixelRatio || 1;

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null;
        const task = page.render({ canvasContext: context, viewport, transform });
        renderTaskRef.current = task;
        await task.promise;
        if (cancelled) return;

        // Extract text content on this page to compute real highlight boxes
        const textContent = await page.getTextContent();
        if (cancelled) return;

        const boxes = findTextItemHighlights(
          textContent,
          viewport,
          searchQuery,
          activeClause?.page === currentPage ? activeClause?.text : ''
        );
        setHighlightState(boxes);
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException' && !cancelled) {
          console.error('PDF page render error:', err);
        }
      } finally {
        if (!cancelled) setPdfRendering(false);
      }
    }

    renderPdfPage();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPage, zoom, searchQuery, activeClause]);

  // Search matches across extracted pages
  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2 || !extraction?.pages?.length) return [];
    const pagesWithMatch = [];
    for (const p of extraction.pages) {
      if ((p.text || '').toLowerCase().includes(q)) {
        pagesWithMatch.push(p.pageNumber);
      }
    }
    return pagesWithMatch;
  }, [searchQuery, extraction]);

  const jumpToNextSearchMatch = useCallback(() => {
    if (searchMatches.length === 0) return;
    const next = searchMatches.find((p) => p > currentPage) || searchMatches[0];
    setCurrentPage(next);
  }, [searchMatches, currentPage]);

  // Fullscreen toggling
  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fallback CSS fullscreen if browser blocks Fullscreen API
      setIsFullscreen((prev) => !prev);
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const currentExtractedPage = useMemo(() => {
    if (!extraction?.pages?.length) return null;
    return extraction.pages.find((p) => p.pageNumber === currentPage) || extraction.pages[0];
  }, [extraction, currentPage]);

  return (
    <div
      ref={containerRef}
      className={cn(
        'flex flex-col h-full bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden',
        isFullscreen && 'fixed inset-0 z-50 rounded-none',
        className
      )}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium min-w-0">
            <FileText className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="truncate max-w-[120px] sm:max-w-[180px]" title={analysis?.fileName}>
              {analysis?.fileName || 'Document'}
            </span>
          </div>

          {/* Search box */}
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  jumpToNextSearchMatch();
                }
              }}
              placeholder="Search text..."
              aria-label="Search in document"
              className="pl-7 pr-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border-none text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-1 focus:ring-indigo-500 w-28 sm:w-40"
            />
            {searchQuery.trim().length >= 2 && (
              <button
                type="button"
                onClick={jumpToNextSearchMatch}
                className="ml-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold"
                title="Jump to next matching page"
              >
                {searchMatches.length > 0 ? `${searchMatches.length} pg` : '0'}
              </button>
            )}
          </div>
        </div>

        {/* Right Controls: Zoom, Page Nav, Sidebar, Fullscreen */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(70, z - 10))}
              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded"
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-400 select-none">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(180, z + 10))}
              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded"
              title="Zoom In"
              aria-label="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(100)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 rounded"
              title="Reset Zoom"
              aria-label="Reset Zoom"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 rounded"
              aria-label="Previous Page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 rounded"
              aria-label="Next Page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowFindingsSidebar((s) => !s)}
            className={cn(
              'p-1.5 rounded-lg border text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors',
              showFindingsSidebar
                ? 'bg-indigo-50 border-indigo-200 text-indigo-600 dark:bg-indigo-950 dark:border-indigo-800 dark:text-indigo-300'
                : 'border-slate-200 dark:border-slate-700'
            )}
            title="Toggle Risk Findings Sidebar"
            aria-label="Toggle Risk Findings Sidebar"
          >
            {showFindingsSidebar ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Mode'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Mode'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Status Notice Bar (Honest Highlight, Unavailable Page & OCR State) */}
      {(analysis?.requiresOcr || activeClause || unavailablePageNotice) && (
        <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-[11px] flex flex-col gap-1">
          {analysis?.requiresOcr ? (
            <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-medium">
              <ScanText className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              Scanned PDF: Original pages rendered visually, but no text layer is available for search or clause highlighting (OCR required).
            </span>
          ) : unavailablePageNotice ? (
            <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-medium">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              {unavailablePageNotice}
            </span>
          ) : activeClause ? (
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
              <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              {pdfDoc ? (
                highlightState.hasVerifiedClauseMatch ? (
                  <span>
                    Verified text match highlighted on Page {currentPage} for <strong>{activeClause.title}</strong>.
                  </span>
                ) : (
                  <span>
                    Navigated to Page {currentPage} for <strong>{activeClause.title}</strong> — exact clause text position could not be matched on this PDF page.
                  </span>
                )
              ) : (
                <span>
                  Viewing Page {currentPage} • Selected finding: <strong>{activeClause.title}</strong>
                </span>
              )}
            </span>
          ) : null}
        </div>
      )}

      {/* Main Split: Document Viewport + Risk Findings Sidebar */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Document Viewport */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 flex flex-col items-center">
          {loadingDoc ? (
            <div className="flex flex-col items-center justify-center h-64 gap-2 text-xs text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
              <span>Loading document from backend...</span>
            </div>
          ) : loadError ? (
            <div className="max-w-md p-6 rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-center space-y-2 text-xs">
              <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
              <h3 className="font-bold text-slate-900 dark:text-white">Original File Unavailable</h3>
              <p className="text-slate-500 dark:text-slate-400">{loadError}</p>
            </div>
          ) : pdfDoc ? (
            /* REAL UPLOADED PDF CANVAS + VERIFIED HIGHLIGHT LAYER */
            <div className="relative inline-block shadow-xl rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 bg-white">
              {pdfRendering && (
                <div className="absolute top-2 right-2 z-20 px-2 py-1 rounded bg-slate-900/80 text-white text-[10px] flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Rendering...</span>
                </div>
              )}
              <canvas ref={canvasRef} className="block" />

              {/* Verified highlight overlay layer (only rendered when text coordinates actually match) */}
              <div className="absolute inset-0 pointer-events-none">
                {highlightState.clauseBoxes.map((box, idx) => (
                  <div
                    key={`cl-${activeClauseId || 'none'}-${idx}`}
                    style={{
                      left: `${box.left}px`,
                      top: `${box.top}px`,
                      width: `${box.width}px`,
                      height: `${box.height}px`,
                    }}
                    className="absolute bg-indigo-400/30 ring-1 ring-indigo-500/70 rounded-xs animate-clause-flash"
                  />
                ))}
                {highlightState.searchBoxes.map((box, idx) => (
                  <div
                    key={`sr-${idx}`}
                    style={{
                      left: `${box.left}px`,
                      top: `${box.top}px`,
                      width: `${box.width}px`,
                      height: `${box.height}px`,
                    }}
                    className="absolute bg-amber-400/45 ring-1 ring-amber-500/70 rounded-xs"
                  />
                ))}
              </div>
            </div>
          ) : currentExtractedPage ? (
            /* REAL EXTRACTED DOCX / TXT PAGE CONTENT */
            <div
              className="w-full bg-white dark:bg-slate-900 rounded-xl shadow-md border border-slate-200 dark:border-slate-800 p-6 sm:p-10 space-y-4 transition-all"
              style={{
                maxWidth: `${Math.round(780 * (zoom / 100))}px`,
                fontSize: `${0.875 * (zoom / 100)}rem`,
              }}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {analysis?.fileName}
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                  Extracted Document Text • Page {currentExtractedPage.pageNumber}
                </span>
              </div>

              <div className="whitespace-pre-wrap font-serif leading-relaxed text-slate-800 dark:text-slate-200 select-text">
                {renderHighlightedText(currentExtractedPage.text, searchQuery)}
              </div>
            </div>
          ) : (
            /* SEEDED DEMO SAMPLE (No uploaded binary file) */
            <div
              className="w-full bg-white dark:bg-slate-900 rounded-xl shadow-md border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5"
              style={{
                maxWidth: `${Math.round(780 * (zoom / 100))}px`,
                fontSize: `${0.85 * (zoom / 100)}rem`,
              }}
            >
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <strong>Demo Sample Excerpts (No Uploaded PDF Binary):</strong> This pre-loaded portfolio sample has no original PDF file attached. Upload a real PDF, DOCX, or TXT file to view the actual document pages here.
                </div>
              </div>

              <div className="space-y-4">
                {(analysis?.clauses || [])
                  .filter(
                    (c) =>
                      !searchQuery.trim() ||
                      c.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
                      c.title.toLowerCase().includes(searchQuery.toLowerCase())
                  )
                  .map((clause) => (
                    <div
                      key={clause.id}
                      ref={(el) => {
                        if (el) sampleClauseRefs.current[clause.id] = el;
                      }}
                      onClick={() => onClauseSelect && onClauseSelect(clause.id)}
                      className={cn(
                        'p-4 rounded-xl border cursor-pointer transition-all duration-300',
                        activeClauseId === clause.id
                          ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40 ring-2 ring-indigo-500/40 shadow-sm animate-clause-flash'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 hover:border-indigo-300 dark:hover:border-indigo-700'
                      )}
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white mb-1.5">
                        <span>{clause.title}</span>
                        <span className="text-[10px] text-slate-400">Sample Page {clause.page}</span>
                      </div>
                      <p className="text-xs font-serif italic text-slate-700 dark:text-slate-300">
                        "{renderHighlightedText(clause.text, searchQuery)}"
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* Collapsible Risk Findings Sidebar */}
        {showFindingsSidebar && (
          <aside className="hidden md:flex flex-col w-64 xl:w-72 border-l border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 overflow-y-auto p-3 space-y-3 shrink-0">
            <div className="flex items-center justify-between px-1">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                Risk Findings ({analysis?.clauses?.length || 0})
              </h4>
              <span className="text-[10px] text-slate-400">Click to jump</span>
            </div>

            <RiskFindingsList
              clauses={analysis?.clauses || []}
              activeClauseId={activeClauseId}
              isDemoAnalysis={Boolean(analysis?.isDemoAnalysis)}
              compact={true}
              onSelectClause={(clause) => {
                if (onClauseSelect) onClauseSelect(clause.id);
                if (clause?.page) {
                  setCurrentPage(Math.min(Math.max(1, clause.page), totalPages));
                }
              }}
            />
          </aside>
        )}
      </div>
    </div>
  );
}
