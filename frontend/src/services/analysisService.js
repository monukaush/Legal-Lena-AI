/**
 * Legal Document Analysis Service
 *
 * Cleanly separates:
 * 1. Document extraction (extractionService.js)
 * 2. Document preprocessing (preprocessDocumentText)
 * 3. Analysis preparation (prepareAnalysisPayload)
 * 4. Demo / Mock analysis provider (demoAnalysisProvider)
 * 5. Future AI + Django backend provider (futureAiAnalysisProvider)
 *
 * IMPORTANT: In frontend demo mode, risk findings and legal summaries are
 * explicitly labeled as DEMO ANALYSIS and never presented as real AI analysis
 * of the uploaded document's extracted text.
 */

import { MOCK_ANALYSES } from '../data/mockAnalyses';
import { API_CONFIG } from './apiConfig';
import { EXTRACTION_STATUS, extractDocumentText } from './extractionService';
import {
  seedInitialDataIfEmpty,
  getAllDocuments,
  getDocumentById,
  saveDocumentRecord,
  deleteDocumentById,
  persistUploadedDocumentData,
} from './documentService';

// Re-export repository helpers for backward compatibility across existing imports
export {
  seedInitialDataIfEmpty,
  getAllDocuments as getAllAnalyses,
  getDocumentById as getAnalysisById,
  saveDocumentRecord as saveAnalysis,
  deleteDocumentById as deleteAnalysisById,
};

/**
 * Step 2: Document Preprocessing
 * Normalizes extracted pages and segments candidate clause blocks from real text.
 */
export function preprocessDocumentText(extractionResult) {
  if (!extractionResult || extractionResult.extractionStatus !== EXTRACTION_STATUS.EXTRACTED) {
    return {
      normalizedText: '',
      chunks: [],
      candidateSections: [],
      stats: {
        pageCount: extractionResult?.pageCount || 0,
        wordCount: 0,
        charCount: 0,
      },
    };
  }

  const normalizedPages = (extractionResult.pages || []).map((page) => ({
    pageNumber: page.pageNumber,
    text: (page.text || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(),
  }));

  const candidateSections = [];
  const headingPattern = /^(?:clause|section|article|\d+(?:\.\d+)*[.)]?)\s+[A-Za-z].{2,90}$/i;

  for (const page of normalizedPages) {
    const lines = page.text.split(/\n+/);
    let currentHeading = null;
    let currentBody = [];

    const flushSection = () => {
      const bodyText = currentBody.join(' ').trim();
      if (currentHeading || bodyText.length > 40) {
        candidateSections.push({
          title: currentHeading || `Page ${page.pageNumber} Excerpt`,
          page: page.pageNumber,
          text: bodyText || currentHeading || '',
        });
      }
      currentHeading = null;
      currentBody = [];
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (headingPattern.test(line) && line.length < 100) {
        flushSection();
        currentHeading = line;
      } else {
        currentBody.push(line);
      }
    }
    flushSection();
  }

  return {
    normalizedText: normalizedPages.map((p) => p.text).join('\n\n'),
    chunks: normalizedPages,
    candidateSections: candidateSections.slice(0, 60),
    stats: {
      pageCount: extractionResult.pageCount || normalizedPages.length,
      wordCount: extractionResult.wordCount || 0,
      charCount: extractionResult.charCount || 0,
    },
  };
}

/**
 * Step 3: Analysis Preparation
 * Creates a backend-ready payload from file metadata + preprocessed extraction.
 */
export function prepareAnalysisPayload(docId, file, extractionResult, preprocessed, options = {}) {
  return {
    documentId: docId,
    fileName: file?.name || 'Untitled_Document',
    fileType: file?.type || 'application/octet-stream',
    fileSize: file?.size || 0,
    documentType: options.documentType || 'Business Contract',
    analysisOptions: options.options || {},
    extractionStatus: extractionResult?.extractionStatus || EXTRACTION_STATUS.ERROR,
    requiresOcr: Boolean(extractionResult?.requiresOcr),
    pageCount: preprocessed?.stats?.pageCount || extractionResult?.pageCount || 0,
    wordCount: preprocessed?.stats?.wordCount || 0,
    charCount: preprocessed?.stats?.charCount || 0,
    pages: preprocessed?.chunks || [],
    candidateSections: preprocessed?.candidateSections || [],
    preparedAt: new Date().toISOString(),
  };
}

/**
 * Deterministic template selector for Demo Analysis Provider.
 * Never uses Math.random() so results are predictable and repeatable.
 */
function selectDeterministicDemoTemplate(fileName = '', documentType = '') {
  const signature = `${fileName} ${documentType}`.toLowerCase();
  if (
    signature.includes('nda') ||
    signature.includes('disclosure') ||
    signature.includes('confidential')
  ) {
    return MOCK_ANALYSES[1];
  }
  if (
    signature.includes('lease') ||
    signature.includes('rent') ||
    signature.includes('tenant') ||
    signature.includes('property')
  ) {
    return MOCK_ANALYSES[2];
  }
  return MOCK_ANALYSES[0];
}

/**
 * Step 4: Demo Analysis Provider (Frontend-Only Mock Screening)
 * Clearly labels outputs as DEMO ANALYSIS and preserves source document references.
 */
export async function runDemoAnalysisProvider(preparedPayload) {
  const {
    documentId,
    fileName,
    fileType,
    fileSize,
    documentType,
    extractionStatus,
    requiresOcr,
    pageCount,
    wordCount,
    charCount,
    candidateSections,
    pages,
  } = preparedPayload;

  // Handle scanned / image-only PDFs honestly: do not fabricate analyzed clauses
  if (requiresOcr || extractionStatus === EXTRACTION_STATUS.OCR_REQUIRED) {
    return {
      id: documentId,
      fileName,
      fileType,
      fileSize,
      uploadedAt: new Date().toISOString(),
      pageCount: pageCount || 1,
      wordCount: 0,
      charCount: 0,
      documentType,
      extractionStatus: EXTRACTION_STATUS.OCR_REQUIRED,
      requiresOcr: true,
      hasStoredBinary: true,
      isDemoAnalysis: true,
      analysisMode: 'ocr_required',
      analysisSourceLabel: 'OCR REQUIRED',
      summary:
        'OCR Required: No extractable text layer was detected in this uploaded PDF. Because this file appears to be a scanned or image-based document, automated text analysis cannot inspect its clauses until OCR is performed.',
      keyPoints: [
        'Original PDF has been preserved in local IndexedDB storage for visual viewing.',
        'Text extraction yielded insufficient machine-readable characters across pages.',
        'Connect an OCR-enabled backend pipeline or upload a searchable PDF/DOCX to enable clause screening.',
      ],
      riskScore: {
        total: 0,
        level: 'low',
        isPendingOcr: true,
        factors: [],
      },
      clauses: [],
      missingClauses: [],
      legalChallenges: [],
      indianLaw: [],
      extractedPreview: '',
      detectedSectionCount: 0,
    };
  }

  const template = selectDeterministicDemoTemplate(fileName, documentType);
  const cloned = JSON.parse(JSON.stringify(template));

  // Build grounded clause references if real pages/sections exist, while clearly tagging demo findings
  const realPageCount = pageCount || cloned.pageCount || 1;
  const normalizedPages = (pages || []).map((p) => ({
    pageNumber: p.pageNumber,
    lower: (p.text || '').toLowerCase(),
  }));

  // Map template clauses to actual page numbers only if key terms appear in extracted text;
  // otherwise keep reference clearly marked as demo template finding (no fabricated page match)
  const annotatedClauses = (cloned.clauses || []).map((clause) => {
    const keywords = (clause.category || '')
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 3);

    const matchedPage = normalizedPages.find((p) =>
      keywords.some((kw) => p.lower.includes(kw))
    );

    return {
      ...clause,
      page: matchedPage ? matchedPage.pageNumber : Math.min(clause.page || 1, realPageCount),
      isDemoFinding: true,
      hasVerifiedTextMatch: Boolean(matchedPage),
    };
  });

  return {
    ...cloned,
    id: documentId,
    fileName,
    fileType: fileType || 'application/pdf',
    fileSize,
    uploadedAt: new Date().toISOString(),
    pageCount: realPageCount,
    wordCount: wordCount || 0,
    charCount: charCount || 0,
    documentType: documentType && documentType !== 'Other' ? documentType : cloned.documentType,
    extractionStatus: extractionStatus || EXTRACTION_STATUS.EXTRACTED,
    requiresOcr: false,
    hasStoredBinary: true,
    isDemoAnalysis: true,
    analysisMode: 'demo',
    analysisSourceLabel: 'DEMO ANALYSIS',
    summary: `[DEMO ANALYSIS — Template Screening] ${cloned.summary}`,
    clauses: annotatedClauses,
    detectedSectionCount: (candidateSections || []).length,
    extractedSectionsPreview: (candidateSections || []).slice(0, 6).map((s) => ({
      title: s.title,
      page: s.page,
      text: (s.text || '').slice(0, 140),
    })),
    extractedPreview: (pages?.[0]?.text || '').slice(0, 600),
  };
}

/**
 * Step 5: Future AI Analysis Provider Interface
 * Ready for Django REST Framework + Gemini/OpenAI + RAG integration.
 */
export const futureAiAnalysisProvider = {
  isConfigured() {
    return !API_CONFIG.isDemoMode;
  },

  async analyze(preparedPayload, authToken = null) {
    if (API_CONFIG.isDemoMode) {
      throw new Error(
        'Live AI backend is not configured. Using frontend DEMO ANALYSIS provider.'
      );
    }

    const endpoint = `${API_CONFIG.baseUrl}${API_CONFIG.endpoints.analysis.run(
      preparedPayload.documentId
    )}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify(preparedPayload),
    });

    if (!response.ok) {
      throw new Error(`Backend analysis failed with HTTP ${response.status}`);
    }

    return response.json();
  },
};

/**
 * Full Staged Document Pipeline:
 * 1. Extract real browser-side text (PDF/DOCX/TXT)
 * 2. Persist original binary + extracted text in IndexedDB
 * 3. Preprocess extracted text
 * 4. Prepare analysis payload
 * 5. Execute Demo Analysis Provider (or Future AI Provider when configured)
 */
export async function analyzeDocument(file, options = {}, onProgress) {
  const docId =
    options.documentId ||
    'doc-' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6);

  const reportProgress = (stage, progress, message, meta = null) => {
    if (onProgress) {
      onProgress({ stage, progress, message, ...(meta ? { meta } : {}) });
    }
  };

  reportProgress('Extracting text', 20, 'Reading document pages and text layer in browser...');
  const extractionResult = await extractDocumentText(file, docId, (p) => {
    if (p?.totalPages) {
      const pct = 20 + Math.round((p.currentPage / p.totalPages) * 25);
      reportProgress(
        'Extracting text',
        pct,
        `Extracting page ${p.currentPage} of ${p.totalPages}...`,
        { currentPage: p.currentPage, totalPages: p.totalPages }
      );
    }
  });

  if (extractionResult.extractionStatus === EXTRACTION_STATUS.ERROR) {
    throw new Error(extractionResult.error || 'Document text extraction failed.');
  }

  const baseMeta = {
    pageCount: extractionResult.pageCount || 0,
    wordCount: extractionResult.wordCount || 0,
    charCount: extractionResult.charCount || 0,
    requiresOcr: Boolean(extractionResult.requiresOcr),
    previewSnippet: (extractionResult.pages?.[0]?.text || extractionResult.fullText || '').slice(0, 220),
    candidateSections: [],
  };

  reportProgress(
    'Storing locally',
    50,
    'Saving original document and extracted text to IndexedDB...',
    baseMeta
  );
  await persistUploadedDocumentData(docId, file, extractionResult);

  reportProgress(
    'Preprocessing text',
    70,
    'Normalizing extracted paragraphs and section structure...',
    baseMeta
  );
  const preprocessed = preprocessDocumentText(extractionResult);

  const enrichedMeta = {
    ...baseMeta,
    sectionCount: (preprocessed.candidateSections || []).length,
    candidateSections: (preprocessed.candidateSections || []).slice(0, 4).map((s) => ({
      title: s.title,
      page: s.page,
      text: (s.text || '').slice(0, 140),
    })),
  };

  reportProgress(
    'Preparing analysis',
    85,
    'Preparing structured payload for screening provider...',
    enrichedMeta
  );
  const preparedPayload = prepareAnalysisPayload(
    docId,
    file,
    extractionResult,
    preprocessed,
    options
  );

  reportProgress(
    extractionResult.requiresOcr ? 'OCR Required' : 'Running Demo Analysis',
    extractionResult.requiresOcr ? 50 : 95,
    extractionResult.requiresOcr
      ? 'Scanned PDF detected — flagging document for OCR...'
      : 'Applying DEMO ANALYSIS screening templates (no live LLM)...',
    enrichedMeta
  );

  const analysisResult = futureAiAnalysisProvider.isConfigured()
    ? await futureAiAnalysisProvider.analyze(preparedPayload, options.authToken)
    : await runDemoAnalysisProvider(preparedPayload);

  saveDocumentRecord(analysisResult);

  reportProgress(
    extractionResult.requiresOcr ? 'OCR Required' : 'Complete',
    extractionResult.requiresOcr ? 50 : 100,
    extractionResult.requiresOcr
      ? 'Stored locally. OCR required before text analysis.'
      : 'Extraction and demo screening complete.',
    enrichedMeta
  );

  return {
    analysis: analysisResult,
    extraction: extractionResult,
  };
}
