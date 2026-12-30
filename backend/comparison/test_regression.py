"""Regression tests for Legal Lena AI Contract Comparison.

Uses the exact extracted texts of the 2-page scanned rental agreement
(Scanned_Rental_Agreement_OCR_Test.pdf) and revised rental agreement
(Revised_Rental_Agreement_Test.pdf) to verify:
1. Document A/B attribution (IDs, names, excerpts, pages).
2. Reversed comparison when document order is swapped.
3. INR 36,000 -> INR 40,000 security deposit classified as MODIFIED (not ADDED).
4. OCR testing notes, disclaimers, headers, footers, and fragments excluded.
5. Shared clauses (Parties, Term) identified as UNCHANGED.
6. Genuine additions (Utilities & Charges, Dispute Resolution) and removals detected.
7. Exact page references preserved for both documents.
8. No duplicate or fragmented findings.
"""

from django.test import SimpleTestCase

from documents.models import Document

from .services import (
    _verify_ai_differences,
    extract_clauses_with_pages,
    match_and_diff_clauses,
)

SCANNED_RENTAL_TEXT = """--- Page 1 ---
RESIDENTIAL RENTAL AGREEMENT

Sample agreement created for OCR testing only.

Fictional document. Not intended for signing or legal use.

1. PARTIES

This agreement is between the Landlord, Asha Sharma, and the Tenant, Rahul Verma.
The rented property is Flat 204, Green Park Apartments, New Delhi.

2. TERM

The tenancy begins on 1 January 2027 and continues for eleven months,

unless ended earlier in accordance with this agreement.

3. MONTHLY RENT

The Tenant shall pay monthly rent of INR 18,000 on or before the fifth day

of each calendar month.

4. SECURITY DEPOSIT

The Tenant shall pay a refundable security deposit of INR 36,000.

The deposit will be returned after the tenancy ends, subject to lawful deductions
for unpaid amounts or damage beyond ordinary wear and tear.

Sample OCR Test Document | Page 1 of 2

--- Page 2 ---
RENTAL AGREEMENT - CONTINUED

5. MAINTENANCE

The Tenant shall keep the premises reasonably clean and promptly report
any repair issue to the Landlord.

6. NOTICE AND TERMINATION

Either party may end the tenancy by giving thirty days’ written notice.

7. LANDLORD ACCESS

The Landlord may enter the premises for inspection or repairs after giving
reasonable prior notice, except in an emergency.

8. LATE PAYMENT

If rent remains unpaid for more than ten days after its due date, the parties
shall discuss a reasonable resolution in writing.

9. TESTING NOTE

OCR TEST PHRASE: The refundable security deposit is INR 36,000.

This phrase is included to verify OCR text extraction and page references.
END OF FICTIONAL SAMPLE - NOT FOR SIGNING.

Sample OCR Test Document | Page 2 of 2"""

REVISED_RENTAL_TEXT = """--- Page 1 ---
Legal Lena AI — Fictional Comparison Test Document
Page 1
REVISED RESIDENTIAL RENTAL AGREEMENT
FICTIONAL TEST DOCUMENT — CREATED ONLY FOR LEGAL LENA AI COMPARISON TESTING. NOT FOR SIGNING
OR LEGAL USE.
Revised Version B | Reference date: 1 January 2027
1. PARTIES AND PROPERTY
This fictional agreement is between the Landlord, Asha Sharma, and the Tenant, Rahul Verma. The rented
property is Flat 204, Green Park Apartments, New Delhi.
2. TERM
The tenancy begins on 1 January 2027 and continues for eleven months, unless ended earlier in accordance with
this agreement.
3. MONTHLY RENT
The Tenant shall pay monthly rent of INR 20,000 (Rupees Twenty Thousand only) on or before the fifth day of
each calendar month.
4. SECURITY DEPOSIT
The Tenant shall pay a refundable security deposit of INR 40,000. The deposit shall be returned after the tenancy
ends, subject to lawful deductions for unpaid amounts and damage beyond ordinary wear and tear. The Landlord
shall provide an itemized statement of any deductions.
5. MAINTENANCE
The Tenant shall keep the premises reasonably clean and promptly report any repair issue to the Landlord. The
Landlord shall be responsible for structural repairs not caused by the Tenant's negligence.

--- Page 2 ---
Legal Lena AI — Fictional Comparison Test Document
Page 2
REVISED RESIDENTIAL RENTAL AGREEMENT —
CONTINUED
FICTIONAL TEST DOCUMENT — NOT FOR SIGNING OR LEGAL USE.
6. NOTICE AND TERMINATION
Either party may end the tenancy by giving sixty (60) days' written notice to the other party, subject to applicable
law.
7. LANDLORD ACCESS
The Landlord may enter the premises for inspection or repairs after giving at least twenty-four (24) hours' prior
notice, except in an emergency.
8. LATE PAYMENT
If rent remains unpaid for more than ten days after its due date, the Tenant shall pay a late fee of INR 500 for that
month, in addition to the outstanding rent, subject to applicable law. The parties may discuss a reasonable written
payment arrangement where appropriate.
9. UTILITIES AND CHARGES
The Tenant shall pay electricity, water, gas, internet, and other consumption-based utility charges for the
premises. The Landlord shall remain responsible for property tax and building-level structural maintenance
charges, unless otherwise agreed in writing.
10. DISPUTE RESOLUTION
The parties shall first attempt to resolve disputes through good-faith discussion. If a dispute remains unresolved,
either party may pursue remedies before a competent court in New Delhi, subject to applicable Indian law.
TESTING NOTE: This revised version intentionally changes rent, security deposit, notice period, landlord-access notice, and
late-payment terms compared with the original fictional OCR test agreement. It also adds utility and dispute-resolution provisions.
These differences are for software testing, not legal recommendations."""


def _make_doc(pk: int, title: str, filename: str, text: str) -> Document:
    return Document(
        id=pk,
        title=title,
        original_filename=filename,
        file_type='pdf',
        extracted_text=text,
        extraction_status=Document.ExtractionStatus.COMPLETED,
        page_count=2,
    )


class ScannedVsRevisedComparisonRegressionTests(SimpleTestCase):
    """End-to-end deterministic diff regression tests on real rental fixtures."""

    def setUp(self):
        self.doc_a = _make_doc(
            13,
            'Scanned Rental Agreement OCR Test',
            'Scanned_Rental_Agreement_OCR_Test.pdf',
            SCANNED_RENTAL_TEXT,
        )
        self.doc_b = _make_doc(
            14,
            'Revised Rental Agreement Test',
            'Revised_Rental_Agreement_Test.pdf',
            REVISED_RENTAL_TEXT,
        )

    def test_clause_extraction_excludes_ocr_notes_disclaimers_and_fragments(self):
        clauses_a = extract_clauses_with_pages(self.doc_a)
        clauses_b = extract_clauses_with_pages(self.doc_b)

        # Exactly 8 contractual clauses in Doc A (Sections 1-8; Section 9 testing note excluded)
        self.assertEqual(len(clauses_a), 8)
        # Exactly 10 contractual clauses in Doc B (Sections 1-10)
        self.assertEqual(len(clauses_b), 10)

        for clause in clauses_a + clauses_b:
            lower = clause['text'].lower()
            self.assertNotIn('ocr test phrase', lower)
            self.assertNotIn('testing note', lower)
            self.assertNotIn('not intended for signing', lower)
            self.assertNotIn('end of fictional sample', lower)
            self.assertNotIn('software testing, not legal recommendations', lower)
            self.assertNotIn('page 1 of 2', lower)
            self.assertNotIn('page 2 of 2', lower)

    def test_security_deposit_36000_to_40000_is_modified_not_added(self):
        clauses_a = extract_clauses_with_pages(self.doc_a)
        clauses_b = extract_clauses_with_pages(self.doc_b)
        diff = match_and_diff_clauses(clauses_a, clauses_b)

        deposit_mods = [
            m for m in diff['modified']
            if '36,000' in m['doc_a']['text'] and '40,000' in m['doc_b']['text']
        ]
        self.assertEqual(len(deposit_mods), 1)
        self.assertEqual(deposit_mods[0]['doc_a']['page_number'], 1)
        self.assertEqual(deposit_mods[0]['doc_b']['page_number'], 1)

        # Must NOT appear in added or removed
        self.assertFalse(any('40,000' in a['doc_b']['text'] for a in diff['added']))
        self.assertFalse(any('36,000' in r['doc_a']['text'] for r in diff['removed']))

    def test_expected_unchanged_modified_added_removed_counts_and_pages(self):
        clauses_a = extract_clauses_with_pages(self.doc_a)
        clauses_b = extract_clauses_with_pages(self.doc_b)
        diff = match_and_diff_clauses(clauses_a, clauses_b)

        # Parties (1) and Term (2) -> UNCHANGED
        self.assertEqual(len(diff['unchanged']), 2)
        unchanged_text_a = ' '.join(u['doc_a']['excerpt'] for u in diff['unchanged'])
        self.assertIn('Asha Sharma', unchanged_text_a)
        self.assertIn('eleven months', unchanged_text_a)

        # Rent, Deposit, Maintenance, Notice, Access, Late Payment -> 6 MODIFIED
        self.assertEqual(len(diff['modified']), 6)

        # Maintenance moved from Page 2 (Doc A) to Page 1 (Doc B)
        maint_mod = next(m for m in diff['modified'] if 'MAINTENANCE' in m['doc_a']['text'])
        self.assertEqual(maint_mod['doc_a']['page_number'], 2)
        self.assertEqual(maint_mod['doc_b']['page_number'], 1)

        # Genuine additions: Utilities & Charges (p.2) and Dispute Resolution (p.2)
        self.assertEqual(len(diff['added']), 2)
        added_text = ' '.join(a['doc_b']['text'] for a in diff['added'])
        self.assertIn('UTILITIES AND CHARGES', added_text)
        self.assertIn('DISPUTE RESOLUTION', added_text)
        for item in diff['added']:
            self.assertEqual(item['doc_b']['page_number'], 2)

        # Zero false removed clauses
        self.assertEqual(len(diff['removed']), 0)

    def test_swapped_document_order_reverses_comparison_direction(self):
        clauses_b = extract_clauses_with_pages(self.doc_b)
        clauses_a = extract_clauses_with_pages(self.doc_a)
        diff_swapped = match_and_diff_clauses(clauses_b, clauses_a)

        self.assertEqual(len(diff_swapped['unchanged']), 2)
        self.assertEqual(len(diff_swapped['modified']), 6)
        self.assertEqual(len(diff_swapped['added']), 0)
        self.assertEqual(len(diff_swapped['removed']), 2)

        removed_text = ' '.join(r['doc_a']['text'] for r in diff_swapped['removed'])
        self.assertIn('UTILITIES AND CHARGES', removed_text)
        self.assertIn('DISPUTE RESOLUTION', removed_text)

        deposit_mod = next(
            m for m in diff_swapped['modified']
            if '40,000' in m['doc_a']['text'] and '36,000' in m['doc_b']['text']
        )
        self.assertEqual(deposit_mod['doc_a']['page_number'], 1)
        self.assertEqual(deposit_mod['doc_b']['page_number'], 1)

    def test_document_ab_attribution_in_verified_differences(self):
        clauses_a = extract_clauses_with_pages(self.doc_a)
        clauses_b = extract_clauses_with_pages(self.doc_b)
        diff = match_and_diff_clauses(clauses_a, clauses_b)
        lookup = {item['diff_id']: item for item in diff['modified'] + diff['added'] + diff['removed']}

        verified = _verify_ai_differences(self.doc_a, self.doc_b, lookup, [])
        self.assertEqual(len(verified), 8)  # 6 modified + 2 added

        for item in verified:
            if item['document_a'] is not None:
                self.assertEqual(item['document_a']['document_id'], self.doc_a.pk)
                self.assertEqual(item['document_a']['document_name'], self.doc_a.original_filename)
            if item['document_b'] is not None:
                self.assertEqual(item['document_b']['document_id'], self.doc_b.pk)
                self.assertEqual(item['document_b']['document_name'], self.doc_b.original_filename)
