import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';

// Configure pdf.js worker once using Vite's local bundled asset URL (no external CDN)
if (typeof window !== 'undefined' && pdfjsLib?.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export { pdfjsLib };

export const EXTRACTION_STATUS = {
  IDLE: 'idle',
  EXTRACTING: 'extracting',
  EXTRACTED: 'extracted',
  OCR_REQUIRED: 'ocr_required',
  ERROR: 'error',
};

const MIN_MEANINGFUL_TEXT_CHARS = 15;
const LOGICAL_PAGE_CHAR_LIMIT = 2800;

function countWords(text) {
  if (!text) return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function splitParagraphs(text) {
  if (!text) return [];
  return text
    .split(/\r?\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Group plain text / DOCX paragraphs into logical pages when the source format
 * (TXT / DOCX) does not define physical page boundaries.
 */
function buildLogicalPages(fullText) {
  if (!fullText || !fullText.trim()) return [];

  // Respect explicit form-feed page breaks if present
  if (fullText.includes('\f')) {
    return fullText.split('\f').map((chunk, idx) => {
      const cleaned = chunk.trim();
      return {
        pageNumber: idx + 1,
        text: cleaned,
        charCount: cleaned.length,
        wordCount: countWords(cleaned),
      };
    });
  }

  const paragraphs = splitParagraphs(fullText);
  const pages = [];
  let buffer = [];
  let bufferLen = 0;

  for (const para of paragraphs) {
    if (bufferLen > 0 && bufferLen + para.length > LOGICAL_PAGE_CHAR_LIMIT) {
      const pageText = buffer.join('\n\n');
      pages.push({
        pageNumber: pages.length + 1,
        text: pageText,
        charCount: pageText.length,
        wordCount: countWords(pageText),
      });
      buffer = [para];
      bufferLen = para.length;
    } else {
      buffer.push(para);
      bufferLen += para.length;
    }
  }

  if (buffer.length > 0) {
    const pageText = buffer.join('\n\n');
    pages.push({
      pageNumber: pages.length + 1,
      text: pageText,
      charCount: pageText.length,
      wordCount: countWords(pageText),
    });
  }

  return pages;
}

/**
 * Reconstruct readable lines from pdf.js textContent items using vertical Y coordinates
 * so clause lines and paragraphs preserve natural reading order.
 */
function reconstructPdfPageText(textContent) {
  if (!textContent || !Array.isArray(textContent.items)) return '';

  const lines = [];
  let currentLine = [];
  let lastY = null;

  for (const item of textContent.items) {
    if (!item || typeof item.str !== 'string') continue;
    const str = item.str;
    const y = Array.isArray(item.transform) ? item.transform[5] : null;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      if (currentLine.length > 0) {
        lines.push(currentLine.join(' ').replace(/\s+/g, ' ').trim());
        currentLine = [];
      }
    }

    if (str.trim().length > 0) {
      currentLine.push(str.trim());
    } else if (item.hasEOL && currentLine.length > 0) {
      lines.push(currentLine.join(' ').replace(/\s+/g, ' ').trim());
      currentLine = [];
    }

    if (y !== null) {
      lastY = y;
    }
  }

  if (currentLine.length > 0) {
    lines.push(currentLine.join(' ').replace(/\s+/g, ' ').trim());
  }

  return lines.filter(Boolean).join('\n');
}

/**
 * Extract page-by-page text from a PDF file/ArrayBuffer using pdfjs-dist.
 */
export async function extractPdfText(arrayBuffer, onPageProgress) {
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    return {
      extractionStatus: EXTRACTION_STATUS.ERROR,
      requiresOcr: false,
      pageCount: 0,
      pages: [],
      paragraphs: [],
      fullText: '',
      charCount: 0,
      wordCount: 0,
      error: 'The PDF file is empty (0 bytes) and cannot be read.',
    };
  }

  let pdfDoc = null;
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      useWorkerFetch: false,
      isEvalSupported: false,
    });
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    const msg = (err?.message || '').toLowerCase();
    const isPassword = msg.includes('password') || err?.name === 'PasswordException';
    return {
      extractionStatus: EXTRACTION_STATUS.ERROR,
      requiresOcr: false,
      pageCount: 0,
      pages: [],
      paragraphs: [],
      fullText: '',
      charCount: 0,
      wordCount: 0,
      error: isPassword
        ? 'This PDF is password-protected or encrypted. Please upload an unlocked PDF.'
        : `Unable to parse PDF structure: ${err?.message || 'Corrupted or invalid PDF file.'}`,
    };
  }

  const numPages = pdfDoc.numPages || 0;
  if (numPages === 0) {
    await pdfDoc.destroy?.();
    return {
      extractionStatus: EXTRACTION_STATUS.ERROR,
      requiresOcr: false,
      pageCount: 0,
      pages: [],
      paragraphs: [],
      fullText: '',
      charCount: 0,
      wordCount: 0,
      error: 'This PDF contains zero pages.',
    };
  }

  const pages = [];
  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    try {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = reconstructPdfPageText(textContent);

      pages.push({
        pageNumber: pageNum,
        text: pageText,
        charCount: pageText.length,
        wordCount: countWords(pageText),
      });

      if (onPageProgress) {
        onPageProgress({ currentPage: pageNum, totalPages: numPages });
      }
    } catch (pageErr) {
      pages.push({
        pageNumber: pageNum,
        text: '',
        charCount: 0,
        wordCount: 0,
        pageError: pageErr?.message || 'Failed to read page content.',
      });
    }
  }

  await pdfDoc.destroy?.();

  const fullText = pages
    .map((p) => p.text)
    .filter(Boolean)
    .join('\n\n');
  const meaningfulChars = fullText.replace(/[^a-zA-Z0-9\u0900-\u097F]/g, '').length;

  // Detect scanned / image-only PDFs — never treat as successfully extracted text
  if (meaningfulChars < MIN_MEANINGFUL_TEXT_CHARS) {
    return {
      extractionStatus: EXTRACTION_STATUS.OCR_REQUIRED,
      requiresOcr: true,
      pageCount: numPages,
      pages,
      paragraphs: [],
      fullText: fullText.trim(),
      charCount: fullText.trim().length,
      wordCount: countWords(fullText),
      error:
        'No extractable text layer was detected in this PDF. It appears to be a scanned or image-only document — OCR is required before automated text analysis can inspect its contents.',
    };
  }

  return {
    extractionStatus: EXTRACTION_STATUS.EXTRACTED,
    requiresOcr: false,
    pageCount: numPages,
    pages,
    paragraphs: splitParagraphs(fullText),
    fullText,
    charCount: fullText.length,
    wordCount: countWords(fullText),
    error: null,
  };
}

/**
 * Extract paragraphs and text from a DOCX file using mammoth.
 */
export async function extractDocxText(arrayBuffer) {
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    return {
      extractionStatus: EXTRACTION_STATUS.ERROR,
      requiresOcr: false,
      pageCount: 0,
      pages: [],
      paragraphs: [],
      fullText: '',
      charCount: 0,
      wordCount: 0,
      error: 'The DOCX file is empty (0 bytes).',
    };
  }

  try {
    const result = await mammoth.extractRawText({ arrayBuffer });
    const rawText = (result?.value || '').trim();
    const paragraphs = splitParagraphs(rawText);

    if (rawText.replace(/\s+/g, '').length < MIN_MEANINGFUL_TEXT_CHARS) {
      return {
        extractionStatus: EXTRACTION_STATUS.ERROR,
        requiresOcr: false,
        pageCount: 0,
        pages: [],
        paragraphs: [],
        fullText: rawText,
        charCount: rawText.length,
        wordCount: countWords(rawText),
        error: 'The DOCX document contains no readable text content.',
      };
    }

    const pages = buildLogicalPages(rawText);
    return {
      extractionStatus: EXTRACTION_STATUS.EXTRACTED,
      requiresOcr: false,
      pageCount: pages.length || 1,
      pages,
      paragraphs,
      fullText: rawText,
      charCount: rawText.length,
      wordCount: countWords(rawText),
      warnings: (result?.messages || []).map((m) => m.message),
      error: null,
    };
  } catch (err) {
    return {
      extractionStatus: EXTRACTION_STATUS.ERROR,
      requiresOcr: false,
      pageCount: 0,
      pages: [],
      paragraphs: [],
      fullText: '',
      charCount: 0,
      wordCount: 0,
      error: `Unable to extract DOCX text: ${err?.message || 'Invalid or corrupted .docx archive.'}`,
    };
  }
}

/**
 * Extract text from a plain text (.txt) file using browser File APIs.
 */
export async function extractTxtText(fileOrBuffer) {
  try {
    let rawText = '';
    if (fileOrBuffer instanceof ArrayBuffer) {
      rawText = new TextDecoder('utf-8', { fatal: false }).decode(fileOrBuffer);
    } else if (typeof fileOrBuffer?.text === 'function') {
      rawText = await fileOrBuffer.text();
    } else {
      throw new Error('Unsupported text input source.');
    }

    const trimmed = rawText.trim();
    if (trimmed.replace(/\s+/g, '').length === 0) {
      return {
        extractionStatus: EXTRACTION_STATUS.ERROR,
        requiresOcr: false,
        pageCount: 0,
        pages: [],
        paragraphs: [],
        fullText: '',
        charCount: 0,
        wordCount: 0,
        error: 'The text file is empty.',
      };
    }

    const pages = buildLogicalPages(trimmed);
    return {
      extractionStatus: EXTRACTION_STATUS.EXTRACTED,
      requiresOcr: false,
      pageCount: pages.length || 1,
      pages,
      paragraphs: splitParagraphs(trimmed),
      fullText: trimmed,
      charCount: trimmed.length,
      wordCount: countWords(trimmed),
      error: null,
    };
  } catch (err) {
    return {
      extractionStatus: EXTRACTION_STATUS.ERROR,
      requiresOcr: false,
      pageCount: 0,
      pages: [],
      paragraphs: [],
      fullText: '',
      charCount: 0,
      wordCount: 0,
      error: `Failed to read text file: ${err?.message || 'Unreadable file.'}`,
    };
  }
}

/**
 * Unified browser-side document text extraction entry point.
 * Associates extracted text metadata with the provided documentId.
 */
export async function extractDocumentText(file, documentId = null, onProgress) {
  if (!file) {
    return {
      documentId,
      fileName: 'Unknown',
      format: 'unknown',
      extractionStatus: EXTRACTION_STATUS.ERROR,
      requiresOcr: false,
      pageCount: 0,
      pages: [],
      paragraphs: [],
      fullText: '',
      charCount: 0,
      wordCount: 0,
      error: 'No file provided for text extraction.',
      extractedAt: new Date().toISOString(),
    };
  }

  const lowerName = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();

  let format = 'unknown';
  if (lowerName.endsWith('.pdf') || mime === 'application/pdf') {
    format = 'pdf';
  } else if (
    lowerName.endsWith('.docx') ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    format = 'docx';
  } else if (lowerName.endsWith('.txt') || mime.startsWith('text/')) {
    format = 'txt';
  }

  let result;
  try {
    if (format === 'pdf') {
      const buffer = await file.arrayBuffer();
      result = await extractPdfText(buffer, onProgress);
    } else if (format === 'docx') {
      const buffer = await file.arrayBuffer();
      result = await extractDocxText(buffer);
    } else if (format === 'txt') {
      result = await extractTxtText(file);
    } else {
      result = {
        extractionStatus: EXTRACTION_STATUS.ERROR,
        requiresOcr: false,
        pageCount: 0,
        pages: [],
        paragraphs: [],
        fullText: '',
        charCount: 0,
        wordCount: 0,
        error: 'Unsupported document format for browser extraction. Supported formats: PDF, DOCX, TXT.',
      };
    }
  } catch (err) {
    result = {
      extractionStatus: EXTRACTION_STATUS.ERROR,
      requiresOcr: false,
      pageCount: 0,
      pages: [],
      paragraphs: [],
      fullText: '',
      charCount: 0,
      wordCount: 0,
      error: `Unable to read document bytes: ${err?.message || 'Corrupted or unreadable file.'}`,
    };
  }

  return {
    documentId,
    fileName: file.name,
    format,
    ...result,
    extractedAt: new Date().toISOString(),
  };
}
