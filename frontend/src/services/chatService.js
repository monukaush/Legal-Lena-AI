/**
 * Multi-Document Chat & Future RAG Service
 *
 * Searches actual extracted text (from IndexedDB) across one or multiple selected
 * documents and combines grounded page excerpts with demo screening metadata.
 *
 * Clearly indicates Demo / Keyword Search mode — never claims a live LLM or
 * vector RAG engine is running in the frontend demo.
 */

import { API_CONFIG } from './apiConfig';
import { getExtraction } from './storageService';

export const CHAT_SUGGESTED_QUESTIONS = [
  'Summarize this agreement.',
  'Explain the termination clause.',
  'Identify potential financial risks.',
  'Find missing important clauses.',
  'Compare termination conditions.',
  'Which document contains the highest risk?',
];

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'of', 'to', 'in',
  'for', 'this', 'that', 'with', 'are', 'be', 'by', 'as', 'it', 'what', 'how',
  'can', 'do', 'does', 'any', 'all', 'about', 'from', 'into', 'my', 'our',
]);

function extractSearchTerms(query) {
  return (query || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

function expandLegalSynonyms(terms) {
  const expanded = new Set(terms);
  const synonymGroups = [
    ['termination', 'terminate', 'notice', 'resign', 'exit', 'cancel', 'evict', 'lock-in'],
    ['financial', 'payment', 'fee', 'rent', 'salary', 'deposit', 'penalty', 'damages', 'inr', 'lakh', 'compensation'],
    ['liability', 'indemnity', 'indemnify', 'damages', 'breach', 'loss'],
    ['confidential', 'nda', 'disclosure', 'secret', 'privacy', 'data'],
    ['non-compete', 'compete', 'restraint', 'solicit', 'restrictive'],
    ['arbitration', 'dispute', 'court', 'jurisdiction', 'governing', 'venue'],
  ];

  for (const group of synonymGroups) {
    if (terms.some((t) => group.includes(t))) {
      group.forEach((word) => expanded.add(word));
    }
  }
  return Array.from(expanded);
}

/**
 * Search real extracted pages stored in IndexedDB for a document.
 */
async function searchExtractedPages(doc, terms) {
  const extraction = await getExtraction(doc.id);
  if (!extraction || !Array.isArray(extraction.pages) || extraction.pages.length === 0) {
    return { hasRealText: false, requiresOcr: Boolean(extraction?.requiresOcr || doc.requiresOcr), matches: [] };
  }

  const matches = [];
  for (const page of extraction.pages) {
    const paragraphs = (page.text || '').split(/\n+/).filter((p) => p.trim().length > 15);
    for (const para of paragraphs) {
      const lower = para.toLowerCase();
      let score = 0;
      for (const term of terms) {
        if (lower.includes(term)) score += 1;
      }
      if (score > 0) {
        matches.push({
          docId: doc.id,
          docName: doc.fileName,
          page: page.pageNumber,
          score,
          snippet: para.trim().slice(0, 260) + (para.trim().length > 260 ? '...' : ''),
        });
      }
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return {
    hasRealText: true,
    requiresOcr: false,
    extraction,
    matches: matches.slice(0, 3),
  };
}

/**
 * Future RAG + LLM Backend Interface
 */
export const futureRagChatProvider = {
  isConfigured() {
    return !API_CONFIG.isDemoMode;
  },

  async query({ question, documentIds, history = [], authToken = null }) {
    if (API_CONFIG.isDemoMode) {
      throw new Error('RAG backend is not configured.');
    }

    const res = await fetch(`${API_CONFIG.baseUrl}${API_CONFIG.endpoints.chat.query}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({ question, document_ids: documentIds, history }),
    });

    if (!res.ok) {
      throw new Error(`RAG query failed with HTTP ${res.status}`);
    }
    return res.json();
  },
};

/**
 * Generate a multi-document answer grounded in extracted text + demo screening data.
 */
export async function generateMultiDocAnswer(question, selectedDocs = []) {
  if (!selectedDocs || selectedDocs.length === 0) {
    return {
      text: 'Please select at least one document so I can inspect its extracted text and demo screening findings.',
      citations: [],
      mode: 'demo',
    };
  }

  const q = (question || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!q) {
    return {
      text: 'Please enter a question about your selected document(s).',
      citations: [],
      mode: 'demo',
    };
  }
  const terms = expandLegalSynonyms(extractSearchTerms(q));
  const citations = [];
  const sections = [];

  // 1. Highest risk across selected documents
  if (q.includes('highest risk') || q.includes('riskiest') || q.includes('most risk')) {
    const scored = selectedDocs
      .filter((d) => !d.requiresOcr)
      .slice()
      .sort((a, b) => (b.riskScore?.total || 0) - (a.riskScore?.total || 0));

    if (scored.length === 0) {
      return {
        text: 'None of the selected documents have completed text-based screening (OCR may be required for scanned PDFs).',
        citations: [],
        mode: 'demo',
      };
    }

    const top = scored[0];
    const rankingLines = scored.map(
      (d, idx) =>
        `${idx + 1}. ${d.fileName} — Demo Score: ${d.riskScore?.total ?? 0}/100 (${(
          d.riskScore?.level || 'low'
        ).toUpperCase()})${d.isDemoAnalysis ? ' [DEMO ANALYSIS]' : ''}`
    );

    const topClause = (top.clauses || []).find((c) => c.riskLevel === 'high') || top.clauses?.[0];
    if (topClause) {
      citations.push({
        label: `${top.fileName} • Page ${topClause.page}`,
        docId: top.id,
        docName: top.fileName,
        clauseId: topClause.id,
        page: topClause.page,
      });
    }

    return {
      text: `Based on DEMO ANALYSIS screening across ${selectedDocs.length} selected document(s), **${top.fileName}** carries the highest demo risk score (${top.riskScore?.total}/100):\n\n${rankingLines.join('\n')}${
        topClause ? `\n\nPrimary Demo Risk Finding: ${topClause.title} (Page ${topClause.page}) — ${topClause.explanation}` : ''
      }`,
      citations,
      mode: 'demo',
    };
  }

  // 2. Compare termination conditions across selected documents
  if (q.includes('compare') && (q.includes('termination') || q.includes('notice'))) {
    const comparisons = [];
    for (const doc of selectedDocs) {
      const searchRes = await searchExtractedPages(doc, ['termination', 'notice', 'resign', 'lock-in', 'cancel']);
      const termClause = (doc.clauses || []).find(
        (c) =>
          (c.category || '').toLowerCase().includes('termination') ||
          (c.title || '').toLowerCase().includes('termination')
      );

      if (searchRes.matches.length > 0) {
        const best = searchRes.matches[0];
        comparisons.push(
          `• **${doc.fileName}** (Extracted Page ${best.page}): "${best.snippet}"`
        );
        citations.push({
          label: `${doc.fileName} • Page ${best.page}`,
          docId: doc.id,
          docName: doc.fileName,
          page: best.page,
        });
      } else if (termClause) {
        comparisons.push(
          `• **${doc.fileName}** (Demo Template • Page ${termClause.page}): "${termClause.text.slice(0, 180)}..."`
        );
        citations.push({
          label: `${doc.fileName} • Page ${termClause.page}`,
          docId: doc.id,
          docName: doc.fileName,
          clauseId: termClause.id,
          page: termClause.page,
        });
      } else {
        comparisons.push(
          `• **${doc.fileName}**: ${doc.requiresOcr ? 'OCR required before termination terms can be read.' : 'No explicit termination passage matched.'}`
        );
      }
    }

    return {
      text: `Termination & Notice Comparison across ${selectedDocs.length} document(s):\n\n${comparisons.join('\n\n')}`,
      citations,
      mode: 'demo',
    };
  }

  // 3. Summarize agreement(s)
  if (q.includes('summarize') || q.includes('summary') || q.includes('overview')) {
    for (const doc of selectedDocs) {
      const extraction = await getExtraction(doc.id);
      if (doc.requiresOcr || extraction?.requiresOcr) {
        sections.push(
          `**${doc.fileName}**: OCR Required — no extractable text layer was detected in this scanned PDF.`
        );
      } else if (extraction?.fullText) {
        const preview = extraction.fullText.slice(0, 280).replace(/\s+/g, ' ').trim();
        sections.push(
          `**${doc.fileName}** (${extraction.pageCount} pages, ${extraction.wordCount} words extracted):\nExtracted Opening Text: "${preview}..."\nDemo Screening Note: ${doc.summary}`
        );
        citations.push({
          label: `${doc.fileName} • Page 1`,
          docId: doc.id,
          docName: doc.fileName,
          page: 1,
        });
      } else {
        sections.push(`**${doc.fileName}** [DEMO SAMPLE]: ${doc.summary}`);
        citations.push({
          label: `${doc.fileName} • Page 1`,
          docId: doc.id,
          docName: doc.fileName,
          page: 1,
        });
      }
    }

    return {
      text: sections.join('\n\n'),
      citations,
      mode: 'demo',
    };
  }

  // 4. Missing clauses
  if (q.includes('missing') || q.includes('absent') || q.includes('omit')) {
    for (const doc of selectedDocs) {
      if (doc.requiresOcr) {
        sections.push(
          `**${doc.fileName}**: OCR Required — scanned PDF must have extractable text before clause screening.`
        );
      } else if (doc.missingClauses?.length) {
        const items = doc.missingClauses
          .map((m) => `  - ${m.name} (${m.importance}): ${m.whyItMatters}`)
          .join('\n');
        sections.push(`**${doc.fileName}** [DEMO ANALYSIS]:\n${items}`);
      } else {
        sections.push(`**${doc.fileName}**: No missing clause templates listed.`);
      }
    }
    return {
      text: `Potentially Missing Clauses (Demo Screening):\n\n${sections.join('\n\n')}`,
      citations,
      mode: 'demo',
    };
  }

  // 5. General multi-document search against real extracted text + demo clauses
  for (const doc of selectedDocs) {
    const searchRes = await searchExtractedPages(doc, terms);

    if (searchRes.requiresOcr) {
      sections.push(
        `**${doc.fileName}**: Scanned PDF detected (OCR required). No extracted text is available to search.`
      );
      continue;
    }

    if (searchRes.matches.length > 0) {
      const topMatch = searchRes.matches[0];
      sections.push(
        `**${doc.fileName}** (Extracted Text • Page ${topMatch.page}):\n"${topMatch.snippet}"`
      );
      citations.push({
        label: `${doc.fileName} • Page ${topMatch.page}`,
        docId: doc.id,
        docName: doc.fileName,
        page: topMatch.page,
      });
    } else {
      // Fallback to demo clause matches
      const matchingClause = (doc.clauses || []).find((c) => {
        const haystack = `${c.title} ${c.category} ${c.text} ${c.explanation}`.toLowerCase();
        return terms.some((t) => haystack.includes(t));
      });

      if (matchingClause) {
        sections.push(
          `**${doc.fileName}** [DEMO ANALYSIS • ${matchingClause.title}, Page ${matchingClause.page}]:\n${matchingClause.explanation}\nExcerpt: "${matchingClause.text.slice(0, 180)}..."`
        );
        citations.push({
          label: `${doc.fileName} • Page ${matchingClause.page}`,
          docId: doc.id,
          docName: doc.fileName,
          clauseId: matchingClause.id,
          page: matchingClause.page,
        });
      }
    }
  }

  if (sections.length === 0) {
    return {
      text: `No matching passages were found across the ${selectedDocs.length} selected document(s) for "${question}". Try asking about termination, payment/financial risks, liability, confidentiality, missing clauses, or ask "Which document contains the highest risk?".`,
      citations: [],
      mode: 'demo',
    };
  }

  return {
    text: `${sections.join('\n\n')}\n\n_(Source mode: Local keyword & demo clause lookup — live LLM/RAG not connected)_`,
    citations,
    mode: 'demo',
  };
}
