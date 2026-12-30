import { jsPDF } from 'jspdf';
import { formatDateShort } from './formatters';

export function generatePdfReport(analysis) {
  if (!analysis) return null;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  // Header Bar (Deep Navy)
  doc.setFillColor(15, 23, 42); // #0f172a
  doc.rect(0, 0, pageWidth, 28, 'F');

  // Title & Brand
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text('LEGAL LENA AI', margin, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(245, 158, 11); // Amber
  const modeTag = analysis.isDemoAnalysis ? ' [DEMO ANALYSIS]' : '';
  doc.text(`SMART LEGAL DOCUMENT AUDIT REPORT${modeTag}`, margin, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225); // Slate 300
  const generatedDate = formatDateShort(new Date().toISOString());
  doc.text(`Generated: ${generatedDate} | Document ID: ${analysis.id}`, pageWidth - margin, 18, { align: 'right' });

  y = 36;

  // Metadata Box
  doc.setFillColor(248, 250, 252); // Slate 50
  doc.setDrawColor(226, 232, 240); // Slate 200
  doc.roundedRect(margin, y, contentWidth, 24, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Document Name:', margin + 4, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(doc.splitTextToSize(analysis.fileName || 'Untitled Agreement', 80), margin + 35, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.text('Category:', margin + 4, y + 12);
  doc.setFont('helvetica', 'normal');
  doc.text(analysis.documentType || 'General Contract', margin + 35, y + 12);

  doc.setFont('helvetica', 'bold');
  doc.text('Analysis Date:', margin + 4, y + 18);
  doc.setFont('helvetica', 'normal');
  doc.text(formatDateShort(analysis.uploadedAt), margin + 35, y + 18);

  // Risk Score Badge inside metadata box
  const hasScore = typeof analysis.riskScore?.total === 'number';
  const score = hasScore ? analysis.riskScore.total : null;
  const level = (analysis.riskScore?.level || 'not_applicable').replace(/_/g, ' ').toUpperCase();
  let scoreColor = [100, 116, 139]; // Slate for N/A
  if (hasScore) {
    scoreColor = [16, 185, 129]; // Emerald
    if (score > 60) scoreColor = [225, 29, 72]; // Rose
    else if (score > 30) scoreColor = [217, 119, 6]; // Amber
  }

  doc.setFillColor(...scoreColor);
  doc.roundedRect(pageWidth - margin - 50, y + 3, 46, 18, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(hasScore ? `${score} / 100` : 'N/A', pageWidth - margin - 27, y + 11, { align: 'center' });
  doc.setFontSize(7.5);
  doc.text(hasScore ? `${level} RISK LEVEL` : level, pageWidth - margin - 27, y + 17, { align: 'center' });

  y += 30;

  // Executive Summary Section
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Executive AI Summary', margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const summaryLines = doc.splitTextToSize(analysis.summary || 'No summary available.', contentWidth);
  doc.text(summaryLines, margin, y);
  y += summaryLines.length * 4.5 + 4;

  // Key Findings
  if (analysis.keyPoints && analysis.keyPoints.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text('Critical Observations:', margin, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    analysis.keyPoints.slice(0, 4).forEach((kp) => {
      const kpLines = doc.splitTextToSize(`• ${kp}`, contentWidth - 4);
      doc.text(kpLines, margin + 2, y);
      y += kpLines.length * 4 + 1.5;
    });
  }

  y += 4;

  // High & Medium Risk Clauses
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Risk Findings & Potential Legal Concerns', margin, y);
  y += 5;

  const riskyClauses = analysis.clauses?.filter((c) => c.riskLevel !== 'low') || [];
  const displayClauses = riskyClauses.length > 0 ? riskyClauses : (analysis.clauses || []).slice(0, 3);

  displayClauses.slice(0, 3).forEach((clause) => {
    if (y > pageHeight - 35) {
      doc.addPage();
      y = 20;
    }

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentWidth, 22, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${clause.title} (Page ${clause.page || 1}) - [${(clause.riskLevel || 'medium').toUpperCase()} RISK]`, margin + 3, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    const expLines = doc.splitTextToSize(`Concern: ${clause.explanation}`, contentWidth - 6);
    doc.text(expLines.slice(0, 2), margin + 3, y + 10);

    doc.setFont('helvetica', 'italic');
    doc.setTextColor(15, 118, 110);
    const sugLines = doc.splitTextToSize(`Suggested Action: ${clause.suggestion}`, contentWidth - 6);
    doc.text(sugLines.slice(0, 2), margin + 3, y + 18);

    y += 25;
  });

  // Missing Clauses Summary
  if (analysis.missingClauses && analysis.missingClauses.length > 0) {
    if (y > pageHeight - 40) {
      doc.addPage();
      y = 20;
    }

    y += 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('3. Potentially Missing Protective Clauses', margin, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    analysis.missingClauses.slice(0, 3).forEach((mc) => {
      doc.text(`• ${mc.name} (${mc.importance}): ${mc.whyItMatters.substring(0, 95)}...`, margin + 2, y);
      y += 4.5;
    });
  }

  // Footer Disclaimer
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184); // Slate 400
  const disclaimerText =
    'DISCLAIMER: Legal Lena AI (Demo Mode) provides simulated screening indicators and reference citations, not formal legal advice or final legal judgment. Verify all findings with a qualified advocate.';
  doc.text(doc.splitTextToSize(disclaimerText, contentWidth), margin, pageHeight - 12);

  // Trigger Save
  const safeFileName = (analysis.fileName || 'Contract')
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`LegalLena_Report_${safeFileName}.pdf`);
  return doc;
}
