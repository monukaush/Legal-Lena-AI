# Training Datasets Directory (Phase 9 ML)

No fabricated or unverified training data is bundled with Legal Lena AI.

Place your properly labelled, licensed CSV or JSONL datasets here and run the
training scripts from `backend/`:

```bash
python -m analysis.ml_engine.training.train_document_classifier \
  --dataset analysis/ml_engine/training/datasets/documents.csv \
  --source "Your verified dataset name / URL" \
  --license "Dataset license (e.g., CC-BY-4.0)"

python -m analysis.ml_engine.training.train_clause_classifier \
  --dataset analysis/ml_engine/training/datasets/clauses.csv \
  --source "Your verified dataset name / URL" \
  --license "Dataset license (e.g., CC-BY-4.0)"

python -m analysis.ml_engine.training.train_risk_classifier \
  --dataset analysis/ml_engine/training/datasets/risk_clauses.csv \
  --source "Your verified dataset name / URL" \
  --license "Dataset license (e.g., CC-BY-4.0)"
```

## Required Columns (CSV or JSONL keys)
- `text` — raw legal document or clause text.
- `label` — exact category label:
  - **Document classifier:** `Rental Agreement`, `Employment Agreement`, `Non-Disclosure Agreement (NDA)`, `Service Agreement`, `Sale Agreement`, `Partnership Agreement`, `Loan Agreement`, `Other Legal Documents`
  - **Clause classifier:** `Payment Terms`, `Confidentiality`, `Termination`, `Indemnity`, `Liability`, `Dispute Resolution`, `Jurisdiction`, `Intellectual Property`, `Maintenance`, `Security Deposit`
  - **Risk classifier:** `Low Risk`, `Medium Risk`, `High Risk`

Trained `.joblib` models and `*_metrics.json` evaluation reports are saved to
`analysis/ml_engine/training/artifacts/`. Until validated datasets are supplied
and trained, API endpoints honestly report `model_unavailable` / `not_validated`.
