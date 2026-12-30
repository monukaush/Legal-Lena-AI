import React, { useMemo, useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  FileText,
  MessageSquare,
  FileCheck2,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  Clock,
  ArrowRight,
  Sparkles,
  Activity,
  GitCompare,
  ScanText,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { useDocuments } from '../context/DocumentsContext';
import { useAuth } from '../context/AuthContext';
import { fetchReports } from '../services/reportsService';
import { formatDateShort } from '../utils/formatters';
import RiskBadge from '../components/ui/RiskBadge';
import Button from '../components/ui/Button';
import Card, { CardTitle } from '../components/ui/Card';

const RISK_COLORS = {
  high: '#f43f5e',   // Rose 500
  medium: '#f59e0b', // Amber 500
  low: '#10b981',    // Emerald 500
};

function isDocumentOcrRequired(doc) {
  return Boolean(doc?.requiresOcr || doc?.extractionStatus === 'ocr_required');
}

function isDocumentFailed(doc) {
  return doc?.extractionStatus === 'error' || doc?.extractionStatus === 'failed';
}

function isDocumentAnalyzed(doc) {
  return Boolean(
    doc &&
      !isDocumentOcrRequired(doc) &&
      !isDocumentFailed(doc) &&
      typeof doc.riskScore?.total === 'number'
  );
}

export default function DashboardPage() {
  const { documents } = useDocuments();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [recentReports, setRecentReports] = useState([]);

  useEffect(() => {
    let active = true;
    fetchReports()
      .then((list) => {
        if (active) setRecentReports(list || []);
      })
      .catch(() => {
        if (active) setRecentReports([]);
      });
    return () => {
      active = false;
    };
  }, []);

  // Dynamically calculate metrics from actual application state
  const metrics = useMemo(() => {
    const totalUploaded = documents.length;
    const ocrRequiredCount = documents.filter(isDocumentOcrRequired).length;
    const extractedCount = documents.filter(
      (d) => d.extractionStatus === 'extracted' || d.extractionStatus === 'completed'
    ).length;
    const demoSampleCount = documents.filter((d) => d.extractionStatus === 'demo_sample').length;

    const analyzedDocs = documents.filter(isDocumentAnalyzed);
    const totalAnalyzed = analyzedDocs.length;

    const highRisk = analyzedDocs.filter((d) => (d.riskScore?.total || 0) > 60).length;
    const mediumRisk = analyzedDocs.filter(
      (d) => (d.riskScore?.total || 0) > 30 && (d.riskScore?.total || 0) <= 60
    ).length;
    const lowRisk = analyzedDocs.filter((d) => (d.riskScore?.total || 0) <= 30).length;

    const avgScore =
      totalAnalyzed > 0
        ? Math.round(
            analyzedDocs.reduce((acc, d) => acc + (d.riskScore?.total || 0), 0) / totalAnalyzed
          )
        : 0;

    return {
      totalUploaded,
      extractedCount,
      demoSampleCount,
      ocrRequiredCount,
      totalAnalyzed,
      highRisk,
      mediumRisk,
      lowRisk,
      avgScore,
    };
  }, [documents]);

  // Risk Distribution Data for Recharts Pie (excludes OCR-required / failed documents)
  const riskDistributionData = useMemo(() => {
    return [
      { name: 'High Risk (>60)', value: metrics.highRisk, color: RISK_COLORS.high },
      { name: 'Medium Risk (31–60)', value: metrics.mediumRisk, color: RISK_COLORS.medium },
      { name: 'Low Risk (0–30)', value: metrics.lowRisk, color: RISK_COLORS.low },
    ];
  }, [metrics]);

  // Monthly Activity Trend derived directly from stored documents' uploadedAt timestamps
  const activityData = useMemo(() => {
    const buckets = [];
    const now = new Date();
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short' });
      buckets.push({ key, month: label, analyses: 0, highRisks: 0 });
    }

    const bucketMap = new Map(buckets.map((b) => [b.key, b]));

    for (const doc of documents) {
      if (!isDocumentAnalyzed(doc)) continue;
      const dt = new Date(doc.uploadedAt);
      if (isNaN(dt.getTime())) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const target = bucketMap.get(key);
      if (target) {
        target.analyses += 1;
        if ((doc.riskScore?.total || 0) > 60) {
          target.highRisks += 1;
        }
      }
    }

    return buckets;
  }, [documents]);

  // Recent Activity Log derived from actual stored documents and reports
  const activityTimeline = useMemo(() => {
    const docEvents = documents.map((doc) => {
      const ocrNeeded = isDocumentOcrRequired(doc);
      const failed = isDocumentFailed(doc);
      const hasScore = typeof doc.riskScore?.total === 'number';
      const score = hasScore ? doc.riskScore.total : null;
      let type = 'info';
      let title = 'Document Extracted';
      let desc = `${doc.documentType} • ${doc.pageCount || 0} page(s), ${doc.wordCount || 0} words stored in PostgreSQL.`;

      if (ocrNeeded) {
        type = 'medium';
        title = 'OCR Required (Scanned PDF)';
        desc = 'Stored securely; insufficient extractable text layer detected.';
      } else if (failed) {
        type = 'high';
        title = 'Extraction Failed';
        desc = doc.extractionError || 'Text could not be extracted from this file.';
      } else if (hasScore && score > 60) {
        type = 'high';
        title = 'High Risk Screening';
        desc = `${doc.riskScore?.factors?.[0]?.label || doc.documentType} (Score: ${score}/100).`;
      } else if (hasScore && score > 30) {
        type = 'medium';
        title = 'Medium Risk Screening';
        desc = `${doc.riskScore?.factors?.[0]?.label || doc.documentType} (Score: ${score}/100).`;
      } else if (hasScore) {
        type = 'low';
        title = 'Low Risk Screening';
        desc = `${doc.documentType} screened (Score: ${score}/100).`;
      }

      return {
        id: `doc-act-${doc.id}`,
        docId: doc.id,
        title,
        docName: doc.fileName,
        timestamp: doc.uploadedAt,
        time: formatDateShort(doc.uploadedAt),
        type,
        desc,
      };
    });

    const reports = recentReports.slice(0, 2).map((rep) => ({
      id: `rep-act-${rep.id}`,
      docId: rep.documentId,
      title: 'PDF Audit Report Generated',
      docName: rep.reportTitle,
      timestamp: rep.createdAt,
      time: formatDateShort(rep.createdAt),
      type: 'info',
      desc: `Source: ${rep.documentName}`,
    }));

    return [...docEvents, ...reports]
      .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
      .slice(0, 5);
  }, [documents, recentReports]);

  return (
    <div className="space-y-8 pb-10">
      {/* Top Welcome & Quick Actions Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Legal Intelligence Dashboard
            </h1>
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
              <Sparkles className="w-3 h-3 text-amber-500" />
              <span>Demo Analytics</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Welcome back, <strong className="text-slate-700 dark:text-slate-200">{user?.name || 'Advocate'}</strong>. Overview of your stored documents, text extractions, and demo risk screening.
          </p>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/upload">
            <Button variant="accent" size="sm" rightIcon={<UploadCloud className="w-4 h-4" />}>
              Upload Contract
            </Button>
          </Link>
          <Link to="/documents">
            <Button variant="secondary" size="sm" rightIcon={<FileText className="w-4 h-4" />}>
              View Documents
            </Button>
          </Link>
          <Link to="/compare">
            <Button variant="outline" size="sm" rightIcon={<GitCompare className="w-4 h-4" />}>
              Compare Contracts
            </Button>
          </Link>
          <Link to="/chat">
            <Button variant="outline" size="sm" rightIcon={<MessageSquare className="w-4 h-4" />}>
              Legal AI Chat
            </Button>
          </Link>
          <Link to="/reports">
            <Button variant="outline" size="sm" rightIcon={<FileCheck2 className="w-4 h-4" />}>
              Reports
            </Button>
          </Link>
        </div>
      </div>

      {/* Primary Stat Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <Card className="p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Uploaded</span>
            <FileText className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {metrics.totalUploaded}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {metrics.extractedCount} extracted • {metrics.demoSampleCount} sample
            </p>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Analyzed</span>
            <Activity className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">
              {metrics.totalAnalyzed}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {metrics.ocrRequiredCount > 0
                ? `${metrics.ocrRequiredCount} OCR required`
                : 'Demo screened'}
            </p>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 flex flex-col justify-between border-rose-200/60 dark:border-rose-900/40 bg-rose-50/20 dark:bg-rose-950/10">
          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
            <span className="text-xs font-medium">High Risk</span>
            <ShieldAlert className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-extrabold text-rose-600 dark:text-rose-400">
              {metrics.highRisk}
            </div>
            <p className="text-[11px] text-rose-600/80 dark:text-rose-400/80 mt-0.5">Score &gt; 60/100</p>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 flex flex-col justify-between border-amber-200/60 dark:border-amber-900/40 bg-amber-50/20 dark:bg-amber-950/10">
          <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
            <span className="text-xs font-medium">Medium Risk</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400">
              {metrics.mediumRisk}
            </div>
            <p className="text-[11px] text-amber-600/80 dark:text-amber-400/80 mt-0.5">Score 31–60/100</p>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 flex flex-col justify-between border-emerald-200/60 dark:border-emerald-900/40 bg-emerald-50/20 dark:bg-emerald-950/10 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span className="text-xs font-medium">Low Risk</span>
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {metrics.lowRisk}
            </div>
            <p className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">Score ≤ 30/100</p>
          </div>
        </Card>
      </div>

      {/* Extraction & OCR Accuracy Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            Extracted Files: <strong className="text-slate-900 dark:text-white">{metrics.extractedCount}</strong>
          </span>
          <span>•</span>
          <span>
            Demo Analyzed: <strong className="text-indigo-600 dark:text-indigo-400">{metrics.totalAnalyzed}</strong>
          </span>
          <span>•</span>
          <span className="inline-flex items-center gap-1">
            <ScanText className="w-3.5 h-3.5 text-amber-500" />
            OCR Required: <strong className="text-amber-600 dark:text-amber-400">{metrics.ocrRequiredCount}</strong>
          </span>
        </div>
        <span className="text-[11px] text-slate-400">
          OCR-required documents are excluded from risk distribution and average score.
        </span>
      </div>

      {/* Analytics Charts Section (Recharts) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Risk Distribution Donut Chart */}
        <Card className="p-5 flex flex-col justify-between">
          <div>
            <CardTitle className="text-sm">Risk Distribution Breakdown</CardTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Demo screening severity across {metrics.totalAnalyzed} analyzed document(s)
            </p>
          </div>

          <div className="h-64 w-full flex items-center justify-center my-2">
            {metrics.totalAnalyzed === 0 ? (
              <p className="text-xs text-slate-400 text-center px-4">
                No analyzed documents available yet. Upload a text-searchable PDF, DOCX, or TXT file.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={riskDistributionData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={85}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {riskDistributionData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val, name) => [`${val} Documents`, name]}
                    contentStyle={{
                      backgroundColor: 'rgba(15, 23, 42, 0.95)',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    height={36}
                    iconType="circle"
                    formatter={(value) => (
                      <span className="text-xs text-slate-700 dark:text-slate-300 font-medium">{value}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Average Portfolio Demo Score:</span>
            <strong className="text-slate-800 dark:text-slate-200 font-mono">
              {metrics.avgScore}/100
            </strong>
          </div>
        </Card>

        {/* Document Analysis Activity Trend Chart */}
        <Card className="p-5 lg:col-span-2 flex flex-col justify-between">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <CardTitle className="text-sm">Document Analysis Activity</CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Stored document counts by upload month (last 6 months)
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
                <span className="text-slate-600 dark:text-slate-400">Analyzed</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                <span className="text-slate-600 dark:text-slate-400">High Risk</span>
              </span>
            </div>
          </div>

          <div className="h-64 w-full my-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activityData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorHigh" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.5} />
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="analyses"
                  name="Analyzed Documents"
                  stroke="#4f46e5"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorTotal)"
                />
                <Area
                  type="monotone"
                  dataKey="highRisks"
                  name="High Risk Documents"
                  stroke="#f43f5e"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorHigh)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Source: Django REST API &amp; PostgreSQL</span>
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
              {metrics.extractedCount} extracted • {metrics.ocrRequiredCount} OCR pending
            </span>
          </div>
        </Card>
      </div>

      {/* Recent Document Analysis Table & Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Documents Table (2 columns on lg) */}
        <Card className="p-5 lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm">Recent Document Analyses</CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Latest uploaded and demo-screened agreements in your local repository
              </p>
            </div>
            <Link
              to="/documents"
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            {documents.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                No documents stored yet. Upload an agreement to get started.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Document</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Status / Risk</th>
                    <th className="py-2.5 px-3">Demo Score</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {documents.slice(0, 5).map((doc) => {
                    const ocrNeeded = isDocumentOcrRequired(doc);
                    const hasScore = typeof doc.riskScore?.total === 'number';
                    return (
                      <tr
                        key={doc.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                        onClick={() => navigate('/documents')}
                      >
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 truncate max-w-[160px] sm:max-w-[220px]">
                                {doc.title || doc.fileName}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {formatDateShort(doc.uploadedAt)}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                          {doc.documentType}
                        </td>

                        <td className="py-3 px-3">
                          {ocrNeeded ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300/60">
                              <ScanText className="w-3 h-3" />
                              OCR Required
                            </span>
                          ) : hasScore ? (
                            <RiskBadge level={doc.riskScore?.level || 'low'} size="sm" />
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200/70">
                              {doc.extractionStatus === 'completed' ? 'Extracted' : doc.extractionStatus}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {ocrNeeded ? (
                            <span className="text-slate-400 font-normal">Pending OCR</span>
                          ) : hasScore ? (
                            <>
                              {doc.riskScore.total}
                              <span className="text-[10px] text-slate-400 font-normal">/100</span>
                            </>
                          ) : (
                            <span className="text-slate-400 font-normal text-[11px]">Unscored</span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <Link
                            to="/documents"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700"
                          >
                            <span>View</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </Card>

        {/* Recent Activity Timeline */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm">Recent Activity Log</CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Derived from stored documents &amp; report exports
              </p>
            </div>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>

          <div className="space-y-4 pt-1">
            {activityTimeline.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No recent activity recorded.
              </p>
            ) : (
              activityTimeline.map((item, idx) => (
                <div
                  key={item.id}
                  onClick={() => item.docId && navigate(`/analysis/${item.docId}`)}
                  className="relative pl-6 pb-2 text-xs cursor-pointer group"
                >
                  <div
                    className={`absolute left-0 top-1 w-2.5 h-2.5 rounded-full ${
                      item.type === 'high'
                        ? 'bg-rose-500 ring-4 ring-rose-500/20'
                        : item.type === 'medium'
                        ? 'bg-amber-500 ring-4 ring-amber-500/20'
                        : item.type === 'low'
                        ? 'bg-emerald-500 ring-4 ring-emerald-500/20'
                        : 'bg-indigo-500 ring-4 ring-indigo-500/20'
                    }`}
                  />
                  {idx !== activityTimeline.length - 1 && (
                    <div className="absolute left-1 top-3.5 bottom-0 w-0.5 bg-slate-200 dark:bg-slate-800" />
                  )}

                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                      {item.title}
                    </span>
                    <span className="shrink-0">{item.time}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {item.docName}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-snug">
                    {item.desc}
                  </p>
                </div>
              ))
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
            <Link
              to="/history"
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              View Full Audit Timeline →
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
