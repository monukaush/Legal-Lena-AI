"""Professional multi-page PDF generator for Legal Lena AI using ReportLab."""

from __future__ import annotations

import io
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    HRFlowable,
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

# Brand palette
NAVY = colors.HexColor('#0F172A')
INDIGO = colors.HexColor('#4F46E5')
GOLD = colors.HexColor('#D97706')
SLATE_700 = colors.HexColor('#334155')
SLATE_500 = colors.HexColor('#64748B')
SLATE_200 = colors.HexColor('#E2E8F0')
SLATE_100 = colors.HexColor('#F1F5F9')
SLATE_50 = colors.HexColor('#F8FAFC')

RISK_COLORS = {
    'critical': (colors.HexColor('#991B1B'), colors.HexColor('#FEE2E2')),
    'high': (colors.HexColor('#BE123C'), colors.HexColor('#FFE4E6')),
    'medium': (colors.HexColor('#B45309'), colors.HexColor('#FEF3C7')),
    'low': (colors.HexColor('#047857'), colors.HexColor('#D1FAE5')),
    'informational': (colors.HexColor('#334155'), colors.HexColor('#F1F5F9')),
    'not_applicable': (colors.HexColor('#475569'), colors.HexColor('#F1F5F9')),
}

CHANGE_COLORS = {
    'added': (colors.HexColor('#047857'), colors.HexColor('#ECFDF5')),
    'removed': (colors.HexColor('#BE123C'), colors.HexColor('#FFF1F2')),
    'modified': (colors.HexColor('#B45309'), colors.HexColor('#FFFBEB')),
}


def _safe(value, fallback: str = 'Not available') -> str:
    if value is None:
        return escape(fallback)
    text = str(value).strip()
    if not text:
        return escape(fallback)
    # Escape XML entities for ReportLab Paragraph and preserve line breaks cleanly.
    return escape(text).replace('\n', '<br/>')


class NumberedCanvas(canvas.Canvas):
    """Canvas that adds running headers/footers with accurate 'Page X of Y' numbering."""

    def __init__(self, *args, report_title: str = 'Legal Lena AI Report', generated_date: str = '', **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []
        self._report_title = report_title
        self._generated_date = generated_date

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_header_footer(total_pages)
            super().showPage()
        super().save()

    def _draw_header_footer(self, total_pages: int):
        page_num = self._pageNumber
        width, height = A4
        self.saveState()

        # Skip running header on the cover page (page 1)
        if page_num > 1:
            self.setStrokeColor(SLATE_200)
            self.setLineWidth(0.6)
            self.line(18 * mm, height - 15 * mm, width - 18 * mm, height - 15 * mm)
            self.setFont('Helvetica-Bold', 8)
            self.setFillColor(INDIGO)
            self.drawString(18 * mm, height - 12 * mm, 'LEGAL LENA AI')
            self.setFont('Helvetica', 8)
            self.setFillColor(SLATE_500)
            title_short = self._report_title[:70] + ('...' if len(self._report_title) > 70 else '')
            self.drawRightString(width - 18 * mm, height - 12 * mm, title_short)

        # Footer on all pages
        self.setStrokeColor(SLATE_200)
        self.setLineWidth(0.6)
        self.line(18 * mm, 14 * mm, width - 18 * mm, 14 * mm)
        self.setFont('Helvetica', 7.5)
        self.setFillColor(SLATE_500)
        self.drawString(
            18 * mm,
            9.5 * mm,
            f'Confidential • Preliminary Legal Screening (Not Legal Advice) • Generated: {self._generated_date}',
        )
        self.setFont('Helvetica-Bold', 7.5)
        self.setFillColor(SLATE_700)
        self.drawRightString(width - 18 * mm, 9.5 * mm, f'Page {page_num} of {total_pages}')
        self.restoreState()


def _build_styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    return {
        'cover_brand': ParagraphStyle(
            'CoverBrand', parent=base['Normal'], fontName='Helvetica-Bold',
            fontSize=11, textColor=GOLD, spaceAfter=6, leading=14,
        ),
        'cover_title': ParagraphStyle(
            'CoverTitle', parent=base['Title'], fontName='Helvetica-Bold',
            fontSize=24, textColor=colors.white, alignment=0, leading=30, spaceAfter=8,
        ),
        'cover_subtitle': ParagraphStyle(
            'CoverSubtitle', parent=base['Normal'], fontName='Helvetica',
            fontSize=11, textColor=colors.HexColor('#CBD5E1'), leading=16, spaceAfter=4,
        ),
        'h1': ParagraphStyle(
            'H1', parent=base['Heading1'], fontName='Helvetica-Bold',
            fontSize=14, textColor=NAVY, spaceBefore=14, spaceAfter=6, leading=18,
        ),
        'h2': ParagraphStyle(
            'H2', parent=base['Heading2'], fontName='Helvetica-Bold',
            fontSize=10.5, textColor=INDIGO, spaceBefore=10, spaceAfter=4, leading=14,
        ),
        'body': ParagraphStyle(
            'Body', parent=base['Normal'], fontName='Helvetica',
            fontSize=9, textColor=SLATE_700, leading=13, spaceAfter=4,
        ),
        'small': ParagraphStyle(
            'Small', parent=base['Normal'], fontName='Helvetica',
            fontSize=8, textColor=SLATE_500, leading=11, spaceAfter=2,
        ),
        'quote': ParagraphStyle(
            'Quote', parent=base['Normal'], fontName='Helvetica-Oblique',
            fontSize=8.2, textColor=SLATE_700, leading=11.5, leftIndent=8,
        ),
        'label': ParagraphStyle(
            'Label', parent=base['Normal'], fontName='Helvetica-Bold',
            fontSize=8, textColor=SLATE_500, leading=10,
        ),
        'value': ParagraphStyle(
            'Value', parent=base['Normal'], fontName='Helvetica-Bold',
            fontSize=9, textColor=NAVY, leading=12,
        ),
        'disclaimer': ParagraphStyle(
            'Disclaimer', parent=base['Normal'], fontName='Helvetica',
            fontSize=8, textColor=SLATE_700, leading=11.5,
        ),
    }


def _cover_banner(styles, badge: str, title: str, subtitle: str) -> Table:
    inner = [
        Paragraph(escape(badge.upper()), styles['cover_brand']),
        Paragraph(_safe(title), styles['cover_title']),
        Paragraph(_safe(subtitle), styles['cover_subtitle']),
    ]
    tbl = Table([[inner]], colWidths=[174 * mm])
    tbl.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), NAVY),
        ('LEFTPADDING', (0, 0), (-1, -1), 18),
        ('RIGHTPADDING', (0, 0), (-1, -1), 18),
        ('TOPPADDING', (0, 0), (-1, -1), 28),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 26),
        ('LINEBELOW', (0, 0), (-1, -1), 4, GOLD),
    ]))
    return tbl


def _kv_table(rows: list[tuple[str, str]], styles, col_widths=(56 * mm, 118 * mm)) -> Table:
    data = [
        [Paragraph(_safe(k), styles['label']), Paragraph(_safe(v), styles['body'])]
        for k, v in rows
    ]
    tbl = Table(data, colWidths=list(col_widths), hAlign='LEFT')
    tbl.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, -1), SLATE_50),
        ('GRID', (0, 0), (-1, -1), 0.5, SLATE_200),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 8),
        ('RIGHTPADDING', (0, 0), (-1, -1), 8),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
    ]))
    return tbl


def _section_heading(text: str, styles) -> list:
    return [
        Paragraph(_safe(text), styles['h1']),
        HRFlowable(width='100%', thickness=1, color=INDIGO, spaceAfter=6),
    ]


def _disclaimer_box(text: str, styles) -> Table:
    tbl = Table(
        [[Paragraph('<b>Important Notice &amp; Limitations</b><br/>' + _safe(text), styles['disclaimer'])]],
        colWidths=[174 * mm],
    )
    tbl.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#FFFBEB')),
        ('BOX', (0, 0), (-1, -1), 0.8, GOLD),
        ('LEFTPADDING', (0, 0), (-1, -1), 10),
        ('RIGHTPADDING', (0, 0), (-1, -1), 10),
        ('TOPPADDING', (0, 0), (-1, -1), 8),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
    ]))
    return tbl


def _build_document_audit_story(data: dict, styles) -> list:
    story = []
    doc = data.get('document') or {}
    risk = data.get('risk_overview') or {}
    meta = data.get('report_meta') or {}

    # Cover Page
    story.append(Spacer(1, 18 * mm))
    story.append(_cover_banner(
        styles,
        'Legal Lena AI • Document Audit Report',
        meta.get('report_title') or 'Legal Document Audit Report',
        f"Source Document: {doc.get('name', 'Unknown Document')}",
    ))
    story.append(Spacer(1, 12 * mm))

    score_display = f"{risk.get('risk_score')}/100" if risk.get('risk_score') is not None else 'Not Applicable'
    level_display = str(risk.get('risk_level') or 'not_applicable').replace('_', ' ').title()
    story.append(_kv_table([
        ('Report Type', 'Document Audit Report'),
        ('Document Name', doc.get('name', 'N/A')),
        ('Document Type', doc.get('document_type', 'N/A')),
        ('Document ID', str(doc.get('id', 'N/A'))),
        ('Analysis ID', str(meta.get('analysis_id', 'N/A'))),
        ('Analysis Date', meta.get('analysis_date', 'N/A')),
        ('Report Generated', meta.get('generated_at', 'N/A')),
        ('Preliminary Risk Score', score_display),
        ('Risk Classification', level_display),
        ('AI Model Used', meta.get('ai_model') or 'Not recorded'),
    ], styles))
    story.append(Spacer(1, 14 * mm))
    story.append(_disclaimer_box(data.get('disclaimer', ''), styles))
    story.append(PageBreak())

    # Executive Summary
    story.extend(_section_heading('1. Executive Summary', styles))
    story.append(Paragraph(_safe(data.get('summary'), 'No summary available.'), styles['body']))
    story.append(Spacer(1, 4 * mm))

    if not data.get('is_legal_contract', True) and data.get('non_legal_reason'):
        story.append(Paragraph('<b>Non-Legal Document Note:</b> ' + _safe(data['non_legal_reason']), styles['body']))
        story.append(Spacer(1, 4 * mm))

    # Risk Overview
    story.extend(_section_heading('2. Risk Overview & Methodology', styles))
    story.append(_kv_table([
        ('Preliminary Exposure Index', score_display),
        ('Classification', level_display),
        ('Identified Clauses', str(len(data.get('identified_clauses') or []))),
        ('Potentially Risky Clauses', str(len(data.get('risky_clauses') or []))),
        ('Potentially Missing Clauses', str(len(data.get('missing_clauses') or []))),
        ('Suggested Improvements', str(len(data.get('suggestions') or []))),
    ], styles))
    breakdown = risk.get('risk_breakdown') or {}
    if breakdown.get('score_interpretation'):
        story.append(Spacer(1, 3 * mm))
        story.append(Paragraph(_safe(breakdown['score_interpretation']), styles['small']))

    # Risky Clauses
    story.extend(_section_heading('3. Potentially Risky Clauses & Observations', styles))
    risky = data.get('risky_clauses') or []
    if not risky:
        story.append(Paragraph('No potentially risky clauses were recorded in this analysis.', styles['body']))
    else:
        for idx, item in enumerate(risky, start=1):
            sev = str(item.get('severity') or 'informational').lower()
            fg, bg = RISK_COLORS.get(sev, RISK_COLORS['informational'])
            page_ref = f"Page {item['page_reference']}" if item.get('page_reference') is not None else 'Page not specified'
            block = [
                Paragraph(
                    f"<b>{idx}. {_safe(item.get('title'))}</b> "
                    f"&nbsp;&nbsp;<font color='{fg.hexval()}'>[{sev.upper()}]</font> "
                    f"&nbsp;<font color='#64748B'>({ _safe(item.get('category', 'General')) } • {page_ref})</font>",
                    styles['body'],
                ),
                Paragraph(_safe(item.get('explanation')), styles['body']),
            ]
            if item.get('evidence'):
                block.append(Paragraph(f'<b>Evidence Excerpt:</b> &ldquo;{_safe(item["evidence"])}&rdquo;', styles['quote']))
            if item.get('potential_impact'):
                block.append(Paragraph('<b>Potential Impact:</b> ' + _safe(item['potential_impact']), styles['small']))
            if item.get('suggested_action'):
                block.append(Paragraph('<b>Suggested Action:</b> ' + _safe(item['suggested_action']), styles['small']))

            card = Table([[block]], colWidths=[174 * mm])
            card.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, -1), bg),
                ('LINEBEFORE', (0, 0), (0, -1), 3, fg),
                ('BOX', (0, 0), (-1, -1), 0.4, SLATE_200),
                ('LEFTPADDING', (0, 0), (-1, -1), 9),
                ('RIGHTPADDING', (0, 0), (-1, -1), 9),
                ('TOPPADDING', (0, 0), (-1, -1), 6),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
            ]))
            story.append(KeepTogether([card, Spacer(1, 3 * mm)]))

    # Identified Clauses
    story.extend(_section_heading('4. Identified Key Clauses', styles))
    identified = data.get('identified_clauses') or []
    if not identified:
        story.append(Paragraph('No key clauses were recorded in this analysis.', styles['body']))
    else:
        table_data = [[
            Paragraph('<b>Clause</b>', styles['small']),
            Paragraph('<b>Category</b>', styles['small']),
            Paragraph('<b>Page</b>', styles['small']),
            Paragraph('<b>Summary &amp; Evidence</b>', styles['small']),
        ]]
        for item in identified:
            page_str = str(item['page_reference']) if item.get('page_reference') is not None else '—'
            summary_html = _safe(item.get('summary'))
            if item.get('evidence'):
                summary_html += f'<br/><i>&ldquo;{_safe(item["evidence"])}&rdquo;</i>'
            table_data.append([
                Paragraph('<b>' + _safe(item.get('title')) + '</b>', styles['small']),
                Paragraph(_safe(item.get('category', 'General')), styles['small']),
                Paragraph(page_str, styles['small']),
                Paragraph(summary_html, styles['small']),
            ])
        tbl = Table(table_data, colWidths=[40 * mm, 26 * mm, 14 * mm, 94 * mm], repeatRows=1)
        tbl.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), SLATE_100),
            ('GRID', (0, 0), (-1, -1), 0.4, SLATE_200),
            ('VALIGN', (0, 0), (-1, -1), 'TOP'),
            ('LEFTPADDING', (0, 0), (-1, -1), 5),
            ('RIGHTPADDING', (0, 0), (-1, -1), 5),
            ('TOPPADDING', (0, 0), (-1, -1), 4),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ]))
        story.append(tbl)

    # Missing Clauses
    story.extend(_section_heading('5. Potentially Missing Clauses', styles))
    missing = data.get('missing_clauses') or []
    if not missing:
        story.append(Paragraph('No missing clauses were flagged.', styles['body']))
    else:
        m_data = [[
            Paragraph('<b>Clause Name</b>', styles['small']),
            Paragraph('<b>Importance</b>', styles['small']),
            Paragraph('<b>Reason &amp; Recommendation</b>', styles['small']),
        ]]
        for item in missing:
            detail_html = _safe(item.get('reason'))
            if item.get('recommendation'):
                detail_html += '<br/><b>Recommendation:</b> ' + _safe(item['recommendation'])
            m_data.append([
                Paragraph('<b>' + _safe(item.get('clause_name')) + '</b>', styles['small']),
                Paragraph(_safe(str(item.get('importance', 'medium')).upper()), styles['small']),
                Paragraph(detail_html, styles['small']),
            ])
        m_tbl = Table(m_data, colWidths=[46 * mm, 24 * mm, 104 * mm], repeatRows=1)
        m_tbl.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), SLATE_100),
            ('GRID', (0, 0), (-1, -1), 0.4, SLATE_200),
            ('VALIGN', (0, 0), (-1, -1), 'TOP'),
            ('LEFTPADDING', (0, 0), (-1, -1), 5),
            ('RIGHTPADDING', (0, 0), (-1, -1), 5),
            ('TOPPADDING', (0, 0), (-1, -1), 4),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ]))
        story.append(m_tbl)

    # Suggestions
    story.extend(_section_heading('6. Suggested Improvements & Review Actions', styles))
    suggestions = data.get('suggestions') or []
    if not suggestions:
        story.append(Paragraph('No improvement suggestions were recorded.', styles['body']))
    else:
        for idx, item in enumerate(suggestions, start=1):
            story.append(KeepTogether([
                Paragraph(
                    f"<b>{idx}. {_safe(item.get('title'))}</b> "
                    f"<font color='#64748B'>[{_safe(str(item.get('priority', 'medium')).upper())} • {_safe(item.get('category', 'Review'))}]</font>",
                    styles['body'],
                ),
                Paragraph(_safe(item.get('recommendation')), styles['small']),
                Spacer(1, 2.5 * mm),
            ]))

    story.append(Spacer(1, 6 * mm))
    story.append(_disclaimer_box(data.get('disclaimer', ''), styles))
    return story


def _build_comparison_story(data: dict, styles) -> list:
    story = []
    meta = data.get('report_meta') or {}
    doc_a = data.get('document_a') or {}
    doc_b = data.get('document_b') or {}
    counts = data.get('counts') or {}
    risk_summary = data.get('risk_summary') or {}

    # Cover Page
    story.append(Spacer(1, 18 * mm))
    story.append(_cover_banner(
        styles,
        'Legal Lena AI • Contract Comparison Report',
        meta.get('report_title') or 'Contract Comparison Report',
        f"{doc_a.get('name', 'Document A')}  vs  {doc_b.get('name', 'Document B')}",
    ))
    story.append(Spacer(1, 12 * mm))
    story.append(_kv_table([
        ('Report Type', 'Contract Comparison Report'),
        ('Document A (Baseline)', f"{doc_a.get('name', 'N/A')} (ID: {doc_a.get('id', 'N/A')})"),
        ('Document B (Revised)', f"{doc_b.get('name', 'N/A')} (ID: {doc_b.get('id', 'N/A')})"),
        ('Comparison ID', str(meta.get('comparison_id', 'N/A'))),
        ('Comparison Date', meta.get('comparison_date', 'N/A')),
        ('Report Generated', meta.get('generated_at', 'N/A')),
        ('Total Changes Detected', str(counts.get('total_changes', 0))),
        ('Added / Removed / Modified', f"{counts.get('added', 0)} / {counts.get('removed', 0)} / {counts.get('modified', 0)}"),
        ('Unchanged Clauses', str(counts.get('unchanged', 0))),
        ('Financial Changes', str(counts.get('financial_changes', 0))),
    ], styles))
    story.append(Spacer(1, 14 * mm))
    story.append(_disclaimer_box(data.get('disclaimer', ''), styles))
    story.append(PageBreak())

    # Executive Summary
    story.extend(_section_heading('1. Executive Summary', styles))
    story.append(Paragraph(_safe(data.get('summary'), 'No comparison summary available.'), styles['body']))

    # Risk Distribution Overview
    story.extend(_section_heading('2. Change & Risk Overview', styles))
    story.append(_kv_table([
        ('Added Clauses', str(counts.get('added', 0))),
        ('Removed Clauses', str(counts.get('removed', 0))),
        ('Modified Clauses', str(counts.get('modified', 0))),
        ('Unchanged Clause Blocks', str(counts.get('unchanged', 0))),
        ('Critical / High Risk Changes', f"{risk_summary.get('critical', 0)} / {risk_summary.get('high', 0)}"),
        ('Medium / Low / Informational', f"{risk_summary.get('medium', 0)} / {risk_summary.get('low', 0)} / {risk_summary.get('informational', 0)}"),
    ], styles))

    # Detailed Differences
    story.extend(_section_heading('3. Detailed Clause Differences & Evidence', styles))
    differences = data.get('differences') or []
    if not differences:
        story.append(Paragraph('No differences were detected between the two documents.', styles['body']))
    else:
        for idx, diff in enumerate(differences, start=1):
            ctype = str(diff.get('change_type') or 'modified').lower()
            fg, bg = CHANGE_COLORS.get(ctype, CHANGE_COLORS['modified'])
            rlevel = str(diff.get('risk_level') or 'informational').upper()
            block = [
                Paragraph(
                    f"<b>{idx}. {_safe(diff.get('title'))}</b> "
                    f"&nbsp;<font color='{fg.hexval()}'>[{ctype.upper()}]</font> "
                    f"&nbsp;<font color='#334155'>[Risk: {rlevel}]</font> "
                    f"&nbsp;<font color='#64748B'>({_safe(diff.get('category', 'General'))})</font>",
                    styles['body'],
                ),
                Paragraph(_safe(diff.get('explanation')), styles['body']),
            ]
            da = diff.get('document_a')
            db = diff.get('document_b')
            if da:
                pg_a = f"Page {da['page_number']}" if da.get('page_number') is not None else 'Page N/A'
                block.append(Paragraph(f'<b>Doc A ({pg_a}):</b> &ldquo;{_safe(da.get("excerpt"))}&rdquo;', styles['quote']))
            if db:
                pg_b = f"Page {db['page_number']}" if db.get('page_number') is not None else 'Page N/A'
                block.append(Paragraph(f'<b>Doc B ({pg_b}):</b> &ldquo;{_safe(db.get("excerpt"))}&rdquo;', styles['quote']))
            block.append(Paragraph(
                f"<b>Affected Party:</b> {_safe(diff.get('affected_party'))} &nbsp;|&nbsp; "
                f"<b>Impact:</b> {_safe(diff.get('potential_impact'))}",
                styles['small'],
            ))
            if diff.get('suggestion'):
                block.append(Paragraph('<b>Suggested Action:</b> ' + _safe(diff['suggestion']), styles['small']))

            card = Table([[block]], colWidths=[174 * mm])
            card.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, -1), bg),
                ('LINEBEFORE', (0, 0), (0, -1), 3, fg),
                ('BOX', (0, 0), (-1, -1), 0.4, SLATE_200),
                ('LEFTPADDING', (0, 0), (-1, -1), 9),
                ('RIGHTPADDING', (0, 0), (-1, -1), 9),
                ('TOPPADDING', (0, 0), (-1, -1), 6),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
            ]))
            story.append(KeepTogether([card, Spacer(1, 3 * mm)]))

    # Financial Differences
    fin = data.get('financial_differences') or []
    story.extend(_section_heading('4. Financial Differences Summary', styles))
    if not fin:
        story.append(Paragraph('No financial-term differences were flagged in this comparison.', styles['body']))
    else:
        for item in fin:
            story.append(Paragraph(
                f"&bull; <b>{_safe(item.get('title'))}:</b> {_safe(item.get('explanation'))}",
                styles['small'],
            ))

    # Unchanged summary
    unchanged = data.get('unchanged_clauses') or []
    story.extend(_section_heading('5. Unchanged Clauses Overview', styles))
    story.append(Paragraph(
        f'{counts.get("unchanged", len(unchanged))} clause block(s) matched identically between Document A and Document B.',
        styles['body'],
    ))

    story.append(Spacer(1, 6 * mm))
    story.append(_disclaimer_box(data.get('disclaimer', ''), styles))
    return story


def render_report_pdf(report_type: str, report_data: dict) -> bytes:
    """Render a LegalReport JSON snapshot into a multi-page ReportLab PDF byte string."""
    buffer = io.BytesIO()
    meta = report_data.get('report_meta') or {}
    report_title = meta.get('report_title') or 'Legal Lena AI Audit Report'
    generated_date = meta.get('generated_at') or ''

    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
        title=report_title,
        author='Legal Lena AI',
    )

    styles = _build_styles()
    if report_type == 'document_audit':
        story = _build_document_audit_story(report_data, styles)
    elif report_type == 'contract_comparison':
        story = _build_comparison_story(report_data, styles)
    else:
        raise ValueError(f'Unsupported report type: {report_type}')

    def _make_canvas(*args, **kwargs):
        return NumberedCanvas(*args, report_title=report_title, generated_date=generated_date, **kwargs)

    doc.build(story, canvasmaker=_make_canvas)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
