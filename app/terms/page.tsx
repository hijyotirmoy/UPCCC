"use client";

import React, { useEffect } from "react";
import {
  AlertTriangle,
  Printer,
  Database,
  PhoneCall,
  ShieldCheck,
  Server,
  Lock,
  Scale,
  FileCheck,
  Cpu,
} from "lucide-react";

export default function TermsPage() {
  useEffect(() => {
    document.title = "Terms & Conditions";
  }, []);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="w-full space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Header with Title & Print Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Terms &amp; Conditions
          </h1>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Effective Date: <strong className="text-slate-700 dark:text-slate-300">November 24, 2026</strong>
          </span>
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

      {/* Institutional Data Governance Advisory Notice */}
      <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/90 dark:border-amber-800/60 rounded-2xl p-4 sm:p-5 text-amber-950 dark:text-amber-200 space-y-2 shadow-2xs">
        <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300 text-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>Institutional Data Governance &amp; Analytics Advisory Notice</span>
        </div>
        <p className="text-xs sm:text-[13px] text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
          The <strong>EKMS Data Management System (data.ekms.in)</strong> serves as the central analytical repository, telephony correlation engine (C-Zentrix &amp; Dhwani CRM), and survey ingestion platform for ESIC health check-up initiatives and dispensary outreach operations. Access to this platform is role-restricted and governed by strict Zero-PII sanitization protocols, encrypted transport standards, and institutional operational accountability.
        </p>
      </div>

      {/* 3 Operational Highlights Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-2xs space-y-1.5">
          <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <h3 className="font-bold text-slate-900 dark:text-white text-xs">Zero-PII Analytics Protocol</h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Data sanitizers decouple analytical attributes from worker personal identity keys; frontend dashboards expose pre-computed numerical aggregates only.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-2xs space-y-1.5">
          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center">
            <PhoneCall className="w-4 h-4" />
          </div>
          <h3 className="font-bold text-slate-900 dark:text-white text-xs">Telephony &amp; CRM Sync</h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Inbound and outbound telephony logs from C-Zentrix and Dhwani CRM are aggregated via secure authenticated pipelines for transparent productivity tracking.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-2xs space-y-1.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center">
            <Lock className="w-4 h-4" />
          </div>
          <h3 className="font-bold text-slate-900 dark:text-white text-xs">RBAC &amp; Immutable Audit</h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Multi-tiered role separation restricts administrative capabilities to verified institutional officers, with complete audit logging for every dataset alteration.
          </p>
        </div>
      </div>

      {/* Main Terms Content Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xs space-y-8 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        {/* Section 1 */}
        <section className="space-y-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
            <span>1. Scope &amp; Institutional Purpose</span>
          </h2>
          <p>
            The EKMS Data Management System is the authoritative analytical and telephony monitoring platform deployed for tracking outreach performance, call intensities, preventive health check-up adoptions, and dispensary appointment correlations across ESIC regions.
          </p>
          <p>
            By accessing or operating this platform—whether as a viewing coordinator, data analyst, program manager, or system administrator—you explicitly agree to comply with and be bound by these Terms and Conditions and all applicable data privacy directives.
          </p>
        </section>

        {/* Section 2 */}
        <section className="space-y-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
            <span>2. Zero-PII Policy &amp; Data Sanitization Standards</span>
          </h2>
          <p>
            The EKMS Data platform enforces a strict <strong>Zero-PII (Personally Identifiable Information)</strong> operational standard:
          </p>
          <ul className="list-disc list-inside space-y-1.5 pl-2 text-slate-600 dark:text-slate-400">
            <li>Beneficiary personal identities, full legal names, personal phone numbers, and Insurance Person (IP/IW) numbers are never cached in browser localStorage, sessionStorage, or exposed in public dashboards.</li>
            <li>Uploaded survey datasets (XLSX, CSV) are immediately processed through data sanitization workers that strip personal keys and isolate analytical attributes (call outcomes, willingness, check-up appointments).</li>
            <li>Users must never attempt to reconstruct, de-anonymize, or cross-reference analytical indicators with external datasets to identify individual beneficiaries.</li>
          </ul>
        </section>

        {/* Section 3 */}
        <section className="space-y-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
            <span>3. Telephony &amp; CRM Data Synchronization</span>
          </h2>
          <p>
            Calling statistics, campaign logs, and disposition metrics are ingested via automated connectors from C-Zentrix telephony servers and Dhwani CRM:
          </p>
          <ul className="list-disc list-inside space-y-1.5 pl-2 text-slate-600 dark:text-slate-400">
            <li>Inbound and outbound call volumes, answer rates, talk times, and hourly calling intensities represent operational benchmarks compiled for institutional evaluation.</li>
            <li>Synchronization cycles occur according to designated date filters (e.g. Inbound baseline from 03 Nov 2026, Outbound baseline from 24 Aug 2026).</li>
            <li>Temporary upstream telecommunication server downtime or third-party telephony provider maintenance windows do not constitute a breach of service availability.</li>
          </ul>
        </section>

        {/* Section 4 */}
        <section className="space-y-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
            <span>4. Role-Based Access Control (RBAC) &amp; Security</span>
          </h2>
          <p>
            Access privileges are strictly segmented according to institutional credentials:
          </p>
          <ul className="list-disc list-inside space-y-1.5 pl-2 text-slate-600 dark:text-slate-400">
            <li><strong>Public Viewers:</strong> Granted read-only visibility into aggregated public hero indicators, high-level summaries, and transparency policies.</li>
            <li><strong>Authorized Administrators:</strong> Granted access to administrative settings, profile management, and designated analytical modules.</li>
            <li><strong>Master Administrator:</strong> Retains administrative control over sync triggers, raw file ingestion, cross-telephony correlation matrices, and system configurations.</li>
            <li>Users must maintain absolute confidentiality of their login credentials. Transferring credentials or attempting to bypass authentication barriers is strictly prohibited.</li>
          </ul>
        </section>

        {/* Section 5 */}
        <section className="space-y-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
            <span>5. Prohibition of Unauthorized Data Extraction</span>
          </h2>
          <p>
            Users are strictly prohibited from:
          </p>
          <ul className="list-disc list-inside space-y-1.5 pl-2 text-slate-600 dark:text-slate-400">
            <li>Deploying automated crawlers, scrapers, bots, or extraction scripts to harvest data or APIs from EKMS Data.</li>
            <li>Distributing, re-licensing, selling, or publicly republishing aggregated datasets or reports without explicit written institutional consent.</li>
            <li>Interfering with system security controls, reverse-engineering database schemas, or attempting unauthorized write actions to Firestore backends.</li>
          </ul>
        </section>

        {/* Section 6 */}
        <section className="space-y-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
            <span>6. Audit Trails &amp; Administrative Traceability</span>
          </h2>
          <p>
            To uphold rigorous transparency, every administrative event—including session logins, Excel ingestion uploads, KPI pins, and sync executions—is immutably recorded with UTC timestamps, user IDs, and operational metadata in our backend Google Cloud audit stream.
          </p>
        </section>

        {/* Section 7 */}
        <section className="space-y-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
            <span>7. Disclaimer &amp; Decision Support Limitations</span>
          </h2>
          <p>
            Statistical indicators, charts, predictive dynamics, and correlation matrices are provided for administrative decision support and operational workflow enhancement. Program supervisors and healthcare coordinators are expected to exercise professional institutional judgment in executing health camp scheduling and outreach deployments.
          </p>
        </section>

        {/* Section 8 */}
        <section className="space-y-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
            <span>8. Statutory Compliance &amp; Jurisdiction</span>
          </h2>
          <p>
            These Terms &amp; Conditions are governed by and construed in accordance with the laws of the Republic of India, including the <strong>Digital Personal Data Protection (DPDP) Act 2023</strong> and the <strong>Information Technology Act 2000</strong>. Any disputes arising from or relating to the operation of the EKMS Data platform shall be submitted to the exclusive jurisdiction of the competent regional courts.
          </p>
        </section>
      </div>
    </div>
  );
}
