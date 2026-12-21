import React, { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  GitCompare,
  ArrowLeftRight,
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  MinusCircle,
  Edit3,
  FileText,
  ScanText,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import { useDocuments } from '../context/DocumentsContext';
import { compareContracts } from '../services/comparisonService';
import DocumentSelector from '../components/documents/DocumentSelector';
import {
  ClauseChangesPanel,
  CategoryComparisonPanel,
  DemoRiskComparisonPanel,
} from '../components/comparison/ComparisonPanels';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';

export default function ComparePage() {
  const { documents } = useDocuments();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialOrig = searchParams.get('orig') || documents[0]?.id || '';
  const initialUpd =
    searchParams.get('upd') || (documents[1]?.id || documents[0]?.id || '');

  const [originalId, setOriginalId] = useState(initialOrig);
  const [updatedId, setUpdatedId] = useState(initialUpd);
  const [activeTab, setActiveTab] = useState('changes'); // changes | categories | risks
  const [result, setResult] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState(null);

  const originalDoc = documents.find((d) => d.id === originalId) || null;
  const updatedDoc = documents.find((d) => d.id === updatedId) || null;

  // Keep selections valid if repository documents change (e.g., after deletion)
  useEffect(() => {
    if (originalId && !documents.some((d) => d.id === originalId)) {
      setOriginalId(documents[0]?.id || '');
    }
    if (updatedId && !documents.some((d) => d.id === updatedId)) {
      setUpdatedId(documents[1]?.id || documents[0]?.id || '');
    }
  }, [documents, originalId, updatedId]);

  const runComparison = async () => {
    if (!originalDoc || !updatedDoc) return;
    if (originalDoc.id === updatedDoc.id) {
      setError('Please select two different documents to compare.');
      setResult(null);
      return;
    }

    try {
      setComparing(true);
      setError(null);
      const res = await compareContracts(originalDoc, updatedDoc);
      setResult(res);
    } catch (err) {
      setError(err?.message || 'Unable to compare the selected documents.');
      setResult(null);
    } finally {
      setComparing(false);
    }
  };

  // Auto-run comparison when both valid different docs are selected
  useEffect(() => {
    if (originalDoc && updatedDoc && originalDoc.id !== updatedDoc.id) {
      runComparison();
    } else {
      setResult(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originalId, updatedId]);

  const handleSwap = () => {
    setOriginalId(updatedId);
    setUpdatedId(originalId);
  };

  return (
    <div className="space-y-6 pb-12 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <GitCompare className="w-7 h-7 text-indigo-500 shrink-0" />
            <span>Contract Comparison</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Compare extracted text across two agreements to inspect added, removed, and modified clauses, payment terms, termination conditions, and liability changes.
          </p>
        </div>

        <Link to="/upload">
          <Button variant="accent" size="sm" leftIcon={<UploadCloud className="w-4 h-4" />}>
            Upload Agreements
          </Button>
        </Link>
      </div>

      {documents.length < 2 ? (
        <EmptyState
          icon={FileText}
          title="At least two documents required"
          description="Upload two versions of a contract (or add documents to your repository) to compare clauses side by side."
          actionLabel="Upload Documents"
          onAction={() => navigate('/upload')}
        />
      ) : (
        <>
          {/* Selection Bar */}
          <Card className="p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
              <div className="md:col-span-5">
                <DocumentSelector
                  documents={documents}
                  selectedIds={originalId ? [originalId] : []}
                  onChange={(ids) => setOriginalId(ids[0] || '')}
                  multiple={false}
                  label="Original Agreement (Baseline)"
                  placeholder="Select original agreement..."
                />
              </div>

              <div className="md:col-span-1 flex justify-center pb-0.5">
                <button
                  type="button"
                  onClick={handleSwap}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  title="Swap Original and Updated"
                  aria-label="Swap Original and Updated documents"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <div className="md:col-span-5">
                <DocumentSelector
                  documents={documents}
                  selectedIds={updatedId ? [updatedId] : []}
                  onChange={(ids) => setUpdatedId(ids[0] || '')}
                  multiple={false}
                  label="Updated Agreement (Revised)"
                  placeholder="Select updated agreement..."
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
                <span>{error}</span>
              </div>
            )}

            {result && !result.ocrBlocked && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-3">
                  <span>
                    Baseline Source:{' '}
                    <strong className="text-slate-700 dark:text-slate-300">
                      {result.originalMeta.source === 'extracted_text'
                        ? 'Real Extracted Text'
                        : 'Demo Sample Clauses'}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Updated Source:{' '}
                    <strong className="text-slate-700 dark:text-slate-300">
                      {result.updatedMeta.source === 'extracted_text'
                        ? 'Real Extracted Text'
                        : 'Demo Sample Clauses'}
                    </strong>
                  </span>
                </div>

                <Button variant="secondary" size="sm" onClick={runComparison} isLoading={comparing}>
                  Re-run Diff
                </Button>
              </div>
            )}
          </Card>

          {comparing && (
            <Card className="p-8 flex items-center justify-center gap-3 text-xs text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
              <span>Comparing extracted clauses and highlighting differences...</span>
            </Card>
          )}

          {result?.ocrBlocked && (
            <Card className="p-6 border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                <ScanText className="w-5 h-5 text-amber-500" />
                <span>OCR Required Before Comparison</span>
              </div>
              <p className="text-slate-700 dark:text-slate-300">{result.ocrMessage}</p>
            </Card>
          )}

          {result && !result.ocrBlocked && !comparing && (
            <>
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <Card className="p-4 border-emerald-200/70 dark:border-emerald-900/50">
                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                    <span>Added Clauses</span>
                    <PlusCircle className="w-4 h-4" />
                  </div>
                  <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                    {result.addedClauses.length}
                  </div>
                </Card>

                <Card className="p-4 border-rose-200/70 dark:border-rose-900/50">
                  <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 text-xs font-semibold">
                    <span>Removed Clauses</span>
                    <MinusCircle className="w-4 h-4" />
                  </div>
                  <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
                    {result.removedClauses.length}
                  </div>
                </Card>

                <Card className="p-4 border-amber-200/70 dark:border-amber-900/50">
                  <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 text-xs font-semibold">
                    <span>Modified Clauses</span>
                    <Edit3 className="w-4 h-4" />
                  </div>
                  <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
                    {result.modifiedClauses.length}
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
                    <span>Unchanged Blocks</span>
                    <CheckCircle2 className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                    {result.unchangedCount}
                  </div>
                </Card>
              </div>

              {/* Navigation Tabs */}
              <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto text-xs font-semibold w-fit">
                <button
                  type="button"
                  onClick={() => setActiveTab('changes')}
                  className={`px-3.5 py-2 rounded-lg whitespace-nowrap transition-colors ${
                    activeTab === 'changes'
                      ? 'bg-slate-900 text-white dark:bg-indigo-600'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Added, Removed &amp; Modified
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('categories')}
                  className={`px-3.5 py-2 rounded-lg whitespace-nowrap transition-colors ${
                    activeTab === 'categories'
                      ? 'bg-slate-900 text-white dark:bg-indigo-600'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Payment, Termination &amp; Liability
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('risks')}
                  className={`px-3.5 py-2 rounded-lg whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                    activeTab === 'risks'
                      ? 'bg-slate-900 text-white dark:bg-indigo-600'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>Newly Introduced Risks</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500 text-slate-950 font-bold">
                    DEMO
                  </span>
                </button>
              </div>

              {activeTab === 'changes' && (
                <ClauseChangesPanel
                  addedClauses={result.addedClauses}
                  removedClauses={result.removedClauses}
                  modifiedClauses={result.modifiedClauses}
                />
              )}

              {activeTab === 'categories' && (
                <CategoryComparisonPanel categoryComparisons={result.categoryComparisons} />
              )}

              {activeTab === 'risks' && (
                <DemoRiskComparisonPanel risks={result.demoNewlyIntroducedRisks} />
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
