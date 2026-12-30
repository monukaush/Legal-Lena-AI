import React from 'react';
import { Link } from 'react-router-dom';
import {
  Scale,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  FileText,
  Sparkles,
  ArrowRight,
  Lock,
  Search,
  BookOpen,
  Cpu,
  Layers,
  HelpCircle,
  FileCheck2,
  Download,
  AlertTriangle,
  Flame,
  Building2,
  Briefcase,
  ExternalLink,
} from 'lucide-react';
import Button from '../components/ui/Button';
import VerifyTag from '../components/ui/VerifyTag';
import HeroLegalStage from '../components/landing/HeroLegalStage';

const FEATURES = [
  {
    icon: Cpu,
    title: 'AI Clause Extraction',
    description: 'Deconstructs dense legal contracts into classified covenants: termination, non-compete, indemnities, and jurisdiction.',
  },
  {
    icon: Scale,
    title: 'Indian Bare Acts Mapping',
    description: 'Directly contextualized against the Indian Contract Act 1872, Arbitration Act 1996, and Specific Relief Act 1963.',
  },
  {
    icon: ShieldAlert,
    title: 'Explainable Risk Scoring',
    description: 'Transparent 0–100 risk grade. Every point is accounted for with clause-level impact rationales.',
  },
  {
    icon: Search,
    title: 'Missing Clause Detection',
    description: 'Proactively identifies absent safeguards like POSH statutory references, DPDP 2023 data terms, and force majeure.',
  },
  {
    icon: Flame,
    title: 'Dispute & Challenge Radar',
    description: 'Predicts high-probability judicial challenges before signing, with likelihood and commercial severity rankings.',
  },
  {
    icon: BookOpen,
    title: 'Statutory "Verify" Tags',
    description: 'Every bare act citation includes instant verification tooltips referencing official Indian legislative provisions.',
  },
  {
    icon: Layers,
    title: 'Dual-Pane PDF Redline Viewer',
    description: 'Side-by-side synchronized viewer. Click any risky finding to jump directly to the exact page and highlight.',
  },
  {
    icon: FileText,
    title: 'Plain-English Translation',
    description: 'Converts arcane legalese and convoluted proviso chains into clear, actionable business summaries.',
  },
  {
    icon: HelpCircle,
    title: 'Interactive "Ask Lena" Chatbot',
    description: 'Conversational assistant scoped strictly to the uploaded contract with instant page and clause citations.',
  },
  {
    icon: Download,
    title: 'Executive PDF Reports',
    description: 'Download crisp, audit-ready PDF summary sheets for founders, board members, or external legal counsel.',
  },
  {
    icon: Lock,
    title: '100% In-Browser Privacy',
    description: 'Client-side processing engine. Your confidential agreements never leave your local machine or touch external servers.',
  },
  {
    icon: FileCheck2,
    title: 'Indian Precedent Intelligence',
    description: 'Incorporates landmark Supreme Court rulings: Niranjan Golikari, Perkins Eastman, and Kailash Nath Associates.',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Upload Contract Locally',
    desc: 'Drag & drop any PDF, DOCX, or TXT agreement up to 10MB. Files are analyzed strictly inside your browser with complete confidentiality.',
    badge: 'Zero Upload Latency',
  },
  {
    step: '02',
    title: 'Staged AI Legal Audit',
    desc: 'Our engine extracts clauses, assesses bilateral parity, cross-references Indian Bare Acts, and calculates an explainable risk grade.',
    badge: '3–5 Sec Deep Parse',
  },
  {
    step: '03',
    title: 'Actionable Executive Insights',
    desc: 'Review highlighted clauses, query the interactive Lena assistant, explore recommended redlines, and export comprehensive PDF briefs.',
    badge: 'Audit-Ready Reports',
  },
];

const STATS = [
  { number: '15,000+', label: 'Indian Clauses Vetted' },
  { number: '98.4%', label: 'Bare Acts Reference Accuracy' },
  { number: '100%', label: 'Local In-Browser Privacy' },
  { number: '0s', label: 'External Server Exposure' },
];

export default function LandingPage() {
  return (
    <div className="space-y-24 py-2 sm:py-3">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#020d18] via-[#041f2d] to-[#061428] text-white p-5 sm:p-7 lg:py-6 lg:px-7 xl:py-7 xl:px-9 lg:w-[calc(100vw-4rem)] lg:max-w-[1600px] lg:left-1/2 lg:-translate-x-1/2 border border-cyan-400/25 shadow-[0_32px_100px_-28px_rgba(6,182,212,0.35)]">
        {/* Deep teal-blue, cyan & gold ambient lighting */}
        <div className="absolute -top-20 right-1/4 w-[28rem] h-[28rem] bg-cyan-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-1/3 -left-16 w-80 h-80 bg-teal-500/14 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-10 left-10 w-72 h-72 bg-amber-400/8 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-12 right-12 w-96 h-96 bg-[#0ea5e9]/12 rounded-full blur-3xl pointer-events-none" />
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.06] pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 75% 42%, rgba(34,211,238,0.6) 0%, transparent 45%), linear-gradient(to right, rgba(34,211,238,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.25) 1px, transparent 1px)',
            backgroundSize: '100% 100%, 48px 48px, 48px 48px',
          }}
        />

        <div className="relative z-10 w-full mx-auto space-y-6 lg:space-y-7">
          {/* Two-column Hero: Copy & CTAs (left) + 3D Scene Iframe (right) */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,7fr)] gap-6 lg:gap-7 xl:gap-8 items-center">
            <div className="text-center lg:text-left space-y-4 lg:space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#061629]/85 border border-cyan-400/30 shadow-[0_0_20px_-8px_rgba(34,211,238,0.5)] text-xs font-semibold tracking-wide text-amber-300 backdrop-blur-sm">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                <span>Tailored for Indian Corporate & Civil Law Jurisprudence</span>
              </div>

              <h1 className="text-4xl sm:text-5xl xl:text-[3.45rem] font-extrabold tracking-[-0.025em] leading-[1.08] text-slate-50">
                Spot Hidden Legal Traps{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500">
                  Before You Sign.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-200/85 max-w-xl mx-auto lg:mx-0 leading-[1.7] font-normal">
                Legal Lena AI is your smart legal co-pilot. Deconstruct contracts, calculate explainable risk scores, and cross-reference clauses against the Indian Contract Act 1872 — with 100% in-browser privacy.
              </p>

              <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center lg:items-start xl:items-center justify-center lg:justify-start gap-3 pt-0.5">
                <Link to="/upload" className="w-full sm:w-auto">
                  <Button
                    variant="accent"
                    size="lg"
                    className="w-full sm:w-auto shadow-lg shadow-amber-500/20"
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                  >
                    Analyze Your Contract Now
                  </Button>
                </Link>

                <Link to="/analysis/doc-employment-01" className="w-full sm:w-auto">
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full sm:w-auto border-slate-700 text-slate-200 hover:bg-slate-800/80 hover:text-white"
                  >
                    Explore Sample Analysis
                  </Button>
                </Link>
              </div>

              {/* Privacy Guarantee chip */}
              <div className="inline-flex items-center justify-center lg:justify-start gap-2.5 px-3.5 py-2 rounded-xl bg-[#061629]/70 border border-cyan-500/20 text-xs text-slate-300/90 backdrop-blur-sm">
                <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-left">No files uploaded to remote servers. All parsing executes locally in your browser.</span>
              </div>
            </div>

            <div className="w-full min-w-0">
              <div className="relative rounded-2xl sm:rounded-3xl p-[1px] bg-gradient-to-br from-cyan-400/50 via-teal-500/25 to-amber-400/30 shadow-[0_0_50px_-14px_rgba(34,211,238,0.45),0_28px_80px_-24px_rgba(2,13,24,0.85)]">
                <div className="relative w-full h-[320px] sm:h-[380px] lg:h-[460px] xl:h-[490px] 2xl:h-[540px] rounded-[calc(1rem-1px)] sm:rounded-[calc(1.5rem-1px)] overflow-hidden bg-[#041422]">
                  <iframe
                    src="/legal-lena-space-room.html"
                    title="Legal Lena AI 3D scene"
                    className="block w-full h-full border-0 overflow-hidden"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    loading="eager"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Existing Interactive Analysis Dashboard Animation (Preserved) */}
          <HeroLegalStage />
        </div>
      </section>

      {/* Stats Counter Bar */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-6xl mx-auto px-4">
        {STATS.map((stat, idx) => (
          <div
            key={idx}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center shadow-xs"
          >
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {stat.number}
            </div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
              {stat.label}
            </div>
          </div>
        ))}
      </section>

      {/* How It Works Section */}
      <section className="max-w-6xl mx-auto px-4 space-y-10">
        <div className="text-center space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Frictionless Legal Intelligence
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            How Legal Lena AI Works in 3 Steps
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
            From raw agreement to an airtight negotiation brief in seconds.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {HOW_IT_WORKS.map((item, idx) => (
            <div
              key={idx}
              className="relative p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-3xl font-extrabold text-slate-300 dark:text-slate-700 font-mono">
                    {item.step}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                    {item.badge}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>

              <div className="pt-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                <span>Explore Phase</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 12 Features Grid */}
      <section className="max-w-6xl mx-auto px-4 space-y-10">
        <div className="text-center space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Complete Analysis Suite
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            12 Specialized Features for Modern Legal Analysis
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
            Built from the ground up to address the unique complexities of Indian commercial and employment contracts.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((f, i) => {
            const Icon = f.icon;
            return (
              <div
                key={i}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md transition-all duration-200 group flex flex-col justify-between"
              >
                <div>
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300 group-hover:bg-indigo-600 group-hover:text-white transition-colors mb-3.5">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1.5">
                    {f.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {f.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Indian Legal Context Section */}
      <section className="max-w-6xl mx-auto px-4">
        <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-8 sm:p-12 border border-slate-800 shadow-xl space-y-8">
          <div className="max-w-2xl space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Jurisprudential Accuracy
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Grounded in the Official Bare Acts of India
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Generic global legal tools fail on Indian agreements because they do not understand Section 27 non-compete prohibitions or compulsory lease registration rules. Legal Lena AI is built specifically for Indian statutory realities.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-300 text-sm">Indian Contract Act, 1872</span>
                <VerifyTag />
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Sections 10, 23, 27 (restraint of trade), 73 & 74 (liquidated damages vs unlawful penalty).
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-300 text-sm">Arb & Conciliation Act, 1996</span>
                <VerifyTag />
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Section 12(5) Perkins Eastman doctrine preventing unilateral arbitrator nomination.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-300 text-sm">Specific Relief Act, 1963</span>
                <VerifyTag />
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Sections 10, 14 & 38 regarding perpetual injunctions and enforceability of negative covenants.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Call to Action Banner */}
      <section className="max-w-4xl mx-auto px-4 text-center space-y-6">
        <div className="p-8 sm:p-12 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Ready to audit your legal contract?
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
            Upload your agreement or test with our pre-loaded Indian legal mock templates. No credit card required.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link to="/upload">
              <Button variant="primary" size="lg" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Upload Document Now
              </Button>
            </Link>
            <Link to="/dashboard">
              <Button variant="secondary" size="lg">
                View Demo Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
