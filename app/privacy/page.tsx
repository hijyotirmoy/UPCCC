"use client";

import React from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import {
  ShieldCheck,
  Server,
  Database,
  UserX,
  CheckCircle2,
  XCircle,
  Cpu,
  Scale,
  Key,
  FileCheck,
  Activity,
  FileText,
  Printer,
} from "lucide-react";

export default function PrivacyPage() {
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="w-full space-y-6 pt-1">
      {/* Header with Title & Print Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">Privacy Policy</h1>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>Effective Date: <strong className="text-slate-700 dark:text-slate-300">November 24, 2026</strong></span>
          <button
            type="button"
            onClick={handlePrint}
            className="px-3.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>
      {/* 1. KPI Metric Cards Row (Styled Identically to ekms.in/admin/bookings & ekms.in/doubts) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        {/* Card 1 */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-blue-200 dark:border-blue-900/60 shadow-xs space-y-1.5 transition-all">
          <div className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            FRONTEND PII EXPOSURE
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono text-[#065fd4] dark:text-blue-400">
            0%
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            Zero identity stored in browser
          </div>
        </div>

        {/* Card 2 */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-emerald-200 dark:border-emerald-900/60 shadow-xs space-y-1.5 transition-all">
          <div className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            BACKEND ENCRYPTION
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
            100%
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            TLS 1.3 &amp; AES-256 cloud
          </div>
        </div>

        {/* Card 3 */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-purple-200 dark:border-purple-900/60 shadow-xs space-y-1.5 transition-all">
          <div className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            DATA MODEL
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono text-purple-600 dark:text-purple-400">
            Numeric
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            Pure aggregated telemetry counts
          </div>
        </div>

        {/* Card 4 */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-amber-200 dark:border-amber-900/60 shadow-xs space-y-1.5 transition-all">
          <div className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            AUDIT TRACE
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono text-amber-600 dark:text-amber-400">
            Live Trace
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            Immutable administrative logs
          </div>
        </div>
      </div>

      {/* 3. Hero Architecture Card */}
      <GlassCard className="p-6 sm:p-8 relative overflow-hidden bg-gradient-to-br from-white via-blue-50/20 to-indigo-50/30 dark:from-[#0f172a] dark:via-[#0f172a] dark:to-indigo-950/20">
        <div className="w-full space-y-3.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-indigo-950/60 text-[#065fd4] dark:text-indigo-300 border border-blue-200 dark:border-indigo-800 text-xs font-bold">
            <ShieldCheck className="w-4 h-4 text-[#065fd4] dark:text-indigo-400" />
            <span>Official Data &amp; Privacy Governance Charter</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
            How We Protect Beneficiary Data &amp; Guarantee Privacy
          </h2>

          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-4xl">
            At <strong>EKMS Data</strong>, worker privacy is not an afterthought—it is the foundational premise of our software architecture. We process quantitative health outreach telemetry without ever storing or exposing Insured Person (IP) or Insured Woman (IW) personal identities, contact numbers, or names on client screens.
          </p>
        </div>
      </GlassCard>

      {/* 4 Pillars Grid - Responsive Across Desktop & Mobile */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Pillar 1 */}
        <GlassCard className="p-5 sm:p-6 space-y-3 border-l-4 border-l-rose-500">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40">
              <UserX className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Zero Personal Identity Storage</h3>
              <p className="text-xs text-slate-500">No worker identity exposure</p>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Our system never retains or indexes worker identity keys—including beneficiary names, personal phone numbers, IP insurance card numbers, or residential addresses. The platform operates on anonymized records solely to analyze healthcare utilization trends.
          </p>
        </GlassCard>

        {/* Pillar 2 */}
        <GlassCard className="p-5 sm:p-6 space-y-3 border-l-4 border-l-blue-500">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-indigo-950/60 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-800">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Backend-Only Secured Persistence</h3>
              <p className="text-xs text-slate-500">Zero client browser caching</p>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            All spreadsheet data and operational configurations are stored exclusively in backend Google Cloud Firestore databases with AES-256 rest encryption and TLS 1.3 transport security. Nothing sensitive is cached in browser memory or persistent cookies.
          </p>
        </GlassCard>

        {/* Pillar 3 */}
        <GlassCard className="p-5 sm:p-6 space-y-3 border-l-4 border-l-emerald-500">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Quantitative Telemetry Only</h3>
              <p className="text-xs text-slate-500">Aggregated mathematical metrics</p>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Dashboard graphs visualize exclusively numerical indicators: total calls attempted, connected percentages, qualified response counts, confirmed appointment ratios, broad age cohort brackets, and survey feedback category frequencies.
          </p>
        </GlassCard>

        {/* Pillar 4 */}
        <GlassCard className="p-5 sm:p-6 space-y-3 border-l-4 border-l-amber-500">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60">
              <FileCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Full Administrative Auditability</h3>
              <p className="text-xs text-slate-500">Complete historical traceability</p>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Every database transaction—including file uploads, dataset deletions, baseline target updates, and authorized administrative logins—is recorded in real time on our audit log with precise timestamps and operator attribution.
          </p>
        </GlassCard>
      </div>

      {/* Side-by-Side Comparison: What We NEVER Store vs What We Process */}
      <GlassCard className="p-5 sm:p-8 space-y-5">
        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Scale className="w-5 h-5 text-[#065fd4] dark:text-indigo-400" />
            Data Transparency Matrix: What Never Enters vs. What We Process
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            A granular comparison of data attributes handled by the EKMS Data architecture.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Prohibited List */}
          <div className="p-4 sm:p-5 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 space-y-3">
            <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300 font-bold text-sm">
              <XCircle className="w-4 h-4 text-rose-600" />
              <span>NEVER Stored or Exposed on Frontend</span>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <span className="text-rose-500 font-bold">✕</span>
                <span><strong>Beneficiary Full Names</strong> — Worker identities are strictly omitted from reporting streams.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-rose-500 font-bold">✕</span>
                <span><strong>Personal Phone Numbers</strong> — Contact digits are never stored in browser caches or analytics tables.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-rose-500 font-bold">✕</span>
                <span><strong>IP / IW Card Numbers</strong> — Official ESIC worker registration codes are strictly excluded.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-rose-500 font-bold">✕</span>
                <span><strong>Residential Street Addresses</strong> — Exact worker geographical coordinates are never collected.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-rose-500 font-bold">✕</span>
                <span><strong>Financial or Banking Records</strong> — No income, bank account, or salary details are processed.</span>
              </li>
            </ul>
          </div>

          {/* Permitted List */}
          <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 space-y-3">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-sm">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Processed &amp; Visualized (Aggregated Metrics)</span>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <span className="text-emerald-500 font-bold">✓</span>
                <span><strong>Call Funnel Totals</strong> — Gross counts of attempted, connected, qualified, and confirmed calls.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-500 font-bold">✓</span>
                <span><strong>Broad Age Brackets</strong> — Cohort tallies (e.g., 18–25, 26–35, 36–45 years) without personal dates.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-500 font-bold">✓</span>
                <span><strong>Categorical Survey Feedback</strong> — Aggregated reasons (e.g., distance, timing, awareness).</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-500 font-bold">✓</span>
                <span><strong>Hourly &amp; Daily Calling Patterns</strong> — Statistical volume histograms (8 AM – 8 PM calling distributions).</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-500 font-bold">✓</span>
                <span><strong>Anonymous Agent Benchmarks</strong> — Operational efficiency metrics for quality assurance.</span>
              </li>
            </ul>
          </div>
        </div>
      </GlassCard>

      {/* In-Depth Technical Blog / Architecture Explanation */}
      <GlassCard className="p-6 sm:p-10 space-y-6">
        <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#065fd4] dark:text-indigo-400 uppercase tracking-wider">
            <FileText className="w-4 h-4" />
            <span>Technical Whitepaper &amp; Architectural Deep Dive</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Architecture of a Privacy-Preserving Health Analytics Platform
          </h2>
          <p className="text-xs text-slate-400 font-mono">
            Published by EKMS Technical Engineering &amp; Data Governance Committee • September 2026
          </p>
        </div>

        {/* Article Body */}
        <div className="prose prose-slate dark:prose-invert max-w-none text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-4 leading-relaxed">
          <p>
            <strong>This platform</strong> was engineered to solve a pivotal public health challenge: evaluating industrial workers access to annual preventive health check-ups while safeguarding the fundamental privacy rights of every beneficiary.
          </p>

          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white pt-2 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#065fd4]" />
            1. The Stateless Frontend Model
          </h3>
          <p>
            Traditional web applications frequently download raw database snapshots into browser memory, creating vectors for data scraping or unauthorized extraction. <strong>EKMS Data deliberately inverts this paradigm.</strong> The frontend acts strictly as a graphical rendering engine for pre-computed numerical aggregates. When you open the dashboard on mobile or desktop, the web application requests aggregate vectors rather than raw PII records.
          </p>

          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white pt-2 flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-600" />
            2. Backend Ingestion &amp; Sanitization Pipeline
          </h3>
          <p>
            When administrators ingest operational survey files, our backend data processing pipeline normalizes categorical feedback through a closed taxonomy (such as standardizing Chest Pain, Joint Pain, Hospital Distance, or Lack of Leave). Individual worker contact numbers and names are stripped from public analytical indexes. The resulting database collections store mathematical telemetry used to optimize medical camp logistics and mobile check-up van deployment.
          </p>

          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white pt-2 flex items-center gap-2">
            <Key className="w-4 h-4 text-purple-600" />
            3. Strict Role-Based Administrative Governance
          </h3>
          <p>
            Access to underlying administrative functions—including uploading survey sheets, establishing baseline beneficiary targets, and inspecting audit trails—requires authenticated administrative credentials managed through secure session tokens. Unauthenticated public visitors can only interact with read-only macro-analytics.
          </p>

          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white pt-2 flex items-center gap-2">
            <Scale className="w-4 h-4 text-amber-600" />
            4. Alignment with the Digital Personal Data Protection (DPDP) Act
          </h3>
          <p>
            Our operational architecture strictly implements the core principles of India Digital Personal Data Protection Act 2023:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Principle of Data Minimization:</strong> Only telemetry data strictly necessary to track check-up adoption is maintained.</li>
            <li><strong>Purpose Limitation:</strong> Data is utilized solely to improve public health check-up scheduling and outreach efficacy.</li>
            <li><strong>Storage Security:</strong> Industry-standard cryptographic controls protect data both in transit and at rest.</li>
            <li><strong>Accountability:</strong> Transparent audit trails track every data alteration event across the system lifecycle.</li>
          </ul>
        </div>
      </GlassCard>
    </div>
  );
}
