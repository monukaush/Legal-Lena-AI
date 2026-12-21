/**
 * Contract Comparison Service
 *
 * Compares two agreements using actual extracted text (when stored in IndexedDB)
 * with word/paragraph diffing via `diff`, and provides structured category
 * comparisons (Payment, Termination, Liability & Indemnity) plus clearly labeled
 * DEMO RISK COMPARISON indicators.
 */

import { diffWords, diffLines } from 'diff';
import { getExtraction } from './storageService';
import { API_CONFIG } from './apiConfig';

const CATEGORY_KEYWORDS = {
  payment: [
    'payment', 'pay', 'fee', 'fees', 'rent', 'salary', 'remuneration', 'ctc',
    'compensation', 'invoice', 'deposit', 'gst', 'tax', 'escalat', 'inr', '₹', 'rs.',
  ],
  termination: [
    'terminat', 'notice', 'resign', 'lock-in', 'cancel', 'expir', 'exit',
    'evict', 're-entry', 'severance', 'cure period',
  ],
  liability: [
    'liabilit', 'indemnif', 'indemnity', 'damages', 'penalty', 'liquidated',
    'clawback', 'hold harmless', 'loss', 'structural', 'repair', 'insurance',
  ],
};

function splitIntoClauses(text) {
  if (!text) return [];
  return text
    .split(/\n{2,}|\r?\n(?=(?:clause|section|article|\d+\.)\s)/i)
    .map((block) => block.replace(/\s+/g, ' ').trim())
    .filter((block) => block.length > 15);
}

async function resolveDocumentComparableText(doc) {
  if (!doc) return { text: '', source: 'none', requiresOcr: false };

  const extraction = await getExtraction(doc.id);
  if (extraction?.requiresOcr || doc.requiresOcr) {
    return {
      text: '',
      source: 'ocr_required',
      requiresOcr: true,
    };
  }

  if (extraction?.fullText && extraction.fullText.trim().length > 0) {
    return {
      text: extraction.fullText,
      source: 'extracted_text',
      requiresOcr: false,
      pageCount: extraction.pageCount,
    };
  }

  // Fallback for pre-seeded demo templates that don't have an uploaded binary
  const fallbackText = (doc.clauses || [])
    .map((c) => `${c.title}\n${c.text}`)
    .join('\n\n');

  return {
    text: fallbackText,
    source: 'demo_sample_clauses',
    requiresOcr: false,
    pageCount: doc.pageCount,
  };
}

function similarityScore(a, b) {
  const wordsA = new Set(a.toLowerCase().split(/\W+/).filter((w) => w.length > 2));
  const wordsB = new Set(b.toLowerCase().split(/\W+/).filter((w) => w.length > 2));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let intersection = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) intersection += 1;
  }
  return intersection / Math.max(wordsA.size, wordsB.size);
}

function filterClausesByCategory(clauses, keywords) {
  return clauses.filter((text) => {
    const lower = text.toLowerCase();
    return keywords.some((kw) => lower.includes(kw));
  });
}

function computeDemoRiskSignals(addedClauses, modifiedClauses) {
  const riskPatterns = [
    {
      pattern: /non-compete|restraint of trade|24.?month/i,
      title: 'Expanded Post-Termination Restraint Language',
      severity: 'high',
      note: 'Added or modified text references non-compete/restraint terms (screen against Sec 27, Indian Contract Act 1872).',
    },
    {
      pattern: /liquidated damages|penalty|forfeit|clawback/i,
      title: 'Penalty / Forfeiture Exposure Introduced',
      severity: 'high',
      note: 'Added or modified text contains penalty or deposit forfeiture language (screen against Sec 74, Indian Contract Act 1872).',
    },
    {
      pattern: /unilateral|sole discretion|without cause|sole arbitrator|lock-in/i,
      title: 'Asymmetric Rights or Unilateral Discretion',
      severity: 'medium',
      note: 'Added or modified language includes unilateral discretion or lock-in obligations.',
    },
    {
      pattern: /indemnif|unlimited liability|all claims|consequential/i,
      title: 'Broadened Indemnity or Liability Allocation',
      severity: 'medium',
      note: 'Verify liability caps and mutual indemnification symmetry.',
    },
  ];

  const signals = [];
  const candidateTexts = [
    ...addedClauses.map((c) => ({ type: 'Added', text: c.text })),
    ...modifiedClauses.map((c) => ({ type: 'Modified', text: c.updated })),
  ];

  for (const item of candidateTexts) {
    for (const rule of riskPatterns) {
      if (rule.pattern.test(item.text)) {
        signals.push({
          ...rule,
          changeType: item.type,
          excerpt: item.text.slice(0, 200) + (item.text.length > 200 ? '...' : ''),
          isDemoRiskComparison: true,
        });
      }
    }
  }

  return signals.slice(0, 8);
}

/**
 * Compare two documents and produce structured added, removed, modified,
 * category-specific, and inline word-diff views.
 */
export async function compareContracts(originalDoc, updatedDoc) {
  if (!originalDoc || !updatedDoc) {
    throw new Error('Both an original agreement and an updated agreement are required.');
  }
  if (originalDoc.id === updatedDoc.id) {
    throw new Error('Please select two different documents to compare.');
  }

  const [origResolved, updResolved] = await Promise.all([
    resolveDocumentComparableText(originalDoc),
    resolveDocumentComparableText(updatedDoc),
  ]);

  if (origResolved.requiresOcr || updResolved.requiresOcr) {
    return {
      error: null,
      ocrBlocked: true,
      ocrMessage:
        'One or both selected documents are scanned PDFs requiring OCR. Text comparison cannot run until extractable text is available.',
      originalMeta: { doc: originalDoc, source: origResolved.source },
      updatedMeta: { doc: updatedDoc, source: updResolved.source },
      addedClauses: [],
      removedClauses: [],
      modifiedClauses: [],
      unchangedCount: 0,
      lineDiff: [],
      categoryComparisons: { payment: {}, termination: {}, liability: {} },
      demoNewlyIntroducedRisks: [],
    };
  }

  const origClauses = splitIntoClauses(origResolved.text);
  const updClauses = splitIntoClauses(updResolved.text);

  const matchedUpdIndices = new Set();
  const matchedOrigIndices = new Set();
  const modifiedClauses = [];
  let unchangedCount = 0;

  // Match clauses across original and updated text
  origClauses.forEach((origText, oIdx) => {
    // 1. Exact match
    const exactIdx = updClauses.findIndex(
      (uText, uIdx) => !matchedUpdIndices.has(uIdx) && uText === origText
    );
    if (exactIdx !== -1) {
      matchedOrigIndices.add(oIdx);
      matchedUpdIndices.add(exactIdx);
      unchangedCount += 1;
      return;
    }

    // 2. Fuzzy similarity match -> Modified clause
    let bestIdx = -1;
    let bestScore = 0;
    updClauses.forEach((uText, uIdx) => {
      if (matchedUpdIndices.has(uIdx)) return;
      const score = similarityScore(origText, uText);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = uIdx;
      }
    });

    if (bestIdx !== -1 && bestScore >= 0.35) {
      matchedOrigIndices.add(oIdx);
      matchedUpdIndices.add(bestIdx);
      modifiedClauses.push({
        id: `mod-${oIdx}-${bestIdx}`,
        original: origText,
        updated: updClauses[bestIdx],
        similarity: Math.round(bestScore * 100),
        wordDiff: diffWords(origText, updClauses[bestIdx]),
      });
    }
  });

  const removedClauses = origClauses
    .map((text, idx) => ({ id: `rem-${idx}`, text }))
    .filter((_, idx) => !matchedOrigIndices.has(idx));

  const addedClauses = updClauses
    .map((text, idx) => ({ id: `add-${idx}`, text }))
    .filter((_, idx) => !matchedUpdIndices.has(idx));

  const lineDiff = diffLines(origResolved.text, updResolved.text);

  const categoryComparisons = {
    payment: {
      label: 'Payment Terms',
      original: filterClausesByCategory(origClauses, CATEGORY_KEYWORDS.payment),
      updated: filterClausesByCategory(updClauses, CATEGORY_KEYWORDS.payment),
    },
    termination: {
      label: 'Termination Conditions',
      original: filterClausesByCategory(origClauses, CATEGORY_KEYWORDS.termination),
      updated: filterClausesByCategory(updClauses, CATEGORY_KEYWORDS.termination),
    },
    liability: {
      label: 'Liability & Indemnity Provisions',
      original: filterClausesByCategory(origClauses, CATEGORY_KEYWORDS.liability),
      updated: filterClausesByCategory(updClauses, CATEGORY_KEYWORDS.liability),
    },
  };

  const demoNewlyIntroducedRisks = computeDemoRiskSignals(addedClauses, modifiedClauses);

  return {
    ocrBlocked: false,
    originalMeta: {
      doc: originalDoc,
      source: origResolved.source,
      clauseCount: origClauses.length,
    },
    updatedMeta: {
      doc: updatedDoc,
      source: updResolved.source,
      clauseCount: updClauses.length,
    },
    addedClauses,
    removedClauses,
    modifiedClauses,
    unchangedCount,
    lineDiff,
    categoryComparisons,
    demoNewlyIntroducedRisks,
  };
}

/**
 * Future Django REST Framework comparison API adapter stub.
 */
export const futureBackendComparisonProvider = {
  isConfigured() {
    return !API_CONFIG.isDemoMode;
  },
  async compare(originalId, updatedId, authToken = null) {
    if (API_CONFIG.isDemoMode) {
      throw new Error('Backend comparison API not configured.');
    }
    const res = await fetch(`${API_CONFIG.baseUrl}${API_CONFIG.endpoints.comparison.compare}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({ original_id: originalId, updated_id: updatedId }),
    });
    if (!res.ok) throw new Error(`Comparison API failed (${res.status})`);
    return res.json();
  },
};
