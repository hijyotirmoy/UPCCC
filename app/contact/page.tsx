"use client";

import React, { useState, useMemo } from "react";
import {
  LifeBuoy,
  Users,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Search,
  Building2,
  Stethoscope,
  Lock,
  BookOpen,
  PhoneCall,
  Sparkles,
  ShieldCheck,
  Server,
  Database,
  FileCheck,
  Scale,
} from "lucide-react";

export default function ContactPage() {
  React.useEffect(() => {
    document.title = "Contact Us";
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  const [openFaq, setOpenFaq] = useState<number | null>(0); // First FAQ opened by default

  const toggleFaq = (idx: number) => {
    setOpenFaq(openFaq === idx ? null : idx);
  };

  // Frequently Asked Questions from Data & Privacy
  const faqs = [
    {
      category: "Zero-PII Policy",
      icon: ShieldCheck,
      q: "Does EKMS Data store worker or beneficiary names and phone numbers?",
      a: "No. The EKMS Data platform enforces a strict Zero-PII (Personally Identifiable Information) policy. Individual beneficiary identities, full names, personal phone numbers, and IP/IW insurance registration numbers are never stored in database analytics tables or exposed in frontend dashboards. Only statistical aggregations, survey metrics, and calling tallies are processed.",
    },
    {
      category: "Client Security",
      icon: Database,
      q: "Is any sensitive beneficiary information stored on my browser or phone?",
      a: "No. The web application frontend is completely stateless with respect to sensitive identity data. No worker details, contact numbers, or demographic identifications are saved to browser localStorage, sessionStorage, or client cookies. When you view charts, your browser only receives pre-computed numerical data points and anonymous summary counts.",
    },
    {
      category: "Cloud Infrastructure",
      icon: Server,
      q: "Where is the raw spreadsheet data actually stored and who can access it?",
      a: "Uploaded spreadsheets are stored in backend Google Cloud Firestore databases located in secure Indian cloud regions. Backends are hardened with role-based administrative access control (RBAC), multi-factor authentication for administrators, and TLS 1.3 encryption-in-transit. Only authorized, authenticated institutional administrators can access backend management functions.",
    },
    {
      category: "Sanitization Pipeline",
      icon: Sparkles,
      q: "How does EKMS Data anonymize uploaded survey records?",
      a: "During the Excel/CSV ingestion pipeline, all uploaded records pass through automated data sanitizers that separate analytical attributes (such as call outcomes, willingness categories, feedback reasons, and age cohorts) from identity keys. Identifiers are stripped from frontend reporting streams so that dashboards display purely numerical insights.",
    },
    {
      category: "Legal & DPDP 2023",
      icon: Scale,
      q: "How does this platform align with Indian and international data protection laws?",
      a: "Our data handling protocols are designed in accordance with the core tenets of the Indian Digital Personal Data Protection (DPDP) Act 2023, including Data Minimization, Purpose Limitation, Storage Limitation, and Robust Information Security. We collect only what is strictly necessary to evaluate the public health check-up program.",
    },
    {
      category: "Audit & Governance",
      icon: FileCheck,
      q: "Are administrator actions and data changes tracked?",
      a: "Yes. Every administrative login, file upload, dataset deletion, and target metric modification is immutably timestamped and recorded in our live audit trail. This ensures 100% operational transparency and traceability.",
    },
  ];

  const filteredFaqs = useMemo(() => {
    if (!searchQuery.trim()) return faqs;
    const q = searchQuery.toLowerCase().trim();
    return faqs.filter(
      (f) =>
        f.q.toLowerCase().includes(q) ||
        f.a.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
    );
  }, [searchQuery, faqs]);

  return (
    <div className="w-full space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Simple Clean Header */}
      <div className="border-b border-slate-200/80 pb-3">
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Contact Us</h1>
      </div>

      {/* Two Contact Boxes Only: IT Support & Management */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Box 1: IT Support */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center border border-teal-100 shrink-0">
              <LifeBuoy className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">IT Support</h3>
              <p className="text-[11px] text-slate-400">Technical assistance & system bugs</p>
            </div>
          </div>
          <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Email:</span>
              <a
                href="mailto:jyotimoy.choudhary@piramalswasthya.org"
                className="font-semibold text-blue-600 hover:underline"
              >
                jyotimoy.choudhary@piramalswasthya.org
              </a>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Phone:</span>
              <a
                href="tel:6002283107"
                className="font-semibold text-slate-800 font-mono hover:text-blue-600"
              >
                6002283107
              </a>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Available Hours (Mon - Fri):</span>
              <span className="text-slate-700 font-medium">10:00 AM to 05:00 PM</span>
            </div>
          </div>
        </div>

        {/* Box 2: Management */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center border border-blue-100 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">Management</h3>
              <p className="text-[11px] text-slate-400">Operational escalation & administration</p>
            </div>
          </div>
          <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Email:</span>
              <a
                href="mailto:ritesh.sinha@piramalswasthya.org"
                className="font-semibold text-blue-600 hover:underline"
              >
                ritesh.sinha@piramalswasthya.org
              </a>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Phone:</span>
              <a
                href="tel:9313573026"
                className="font-semibold text-slate-800 font-mono hover:text-blue-600"
              >
                9313573026
              </a>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Available Hours (Mon - Fri):</span>
              <span className="text-slate-700 font-medium">10:00 AM to 05:00 PM</span>
            </div>
          </div>
        </div>
      </div>

      {/* Expanded Full-Width FAQ Section */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-7 shadow-2xs space-y-4">
        {/* Header & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5 text-slate-900">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold">Frequently Asked Questions</h2>
            </div>
          </div>

          {/* Search FAQs */}
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search questions..."
              className="w-full pl-9 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition"
            />
          </div>
        </div>

        {/* FAQs Accordion List */}
        <div className="space-y-3 pt-1">
          {filteredFaqs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No matching questions found for &quot;{searchQuery}&quot;. Please try a different search term.
            </div>
          ) : (
            filteredFaqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              const Icon = faq.icon;
              return (
                <div
                  key={idx}
                  className={`border rounded-xl transition-all ${
                    isOpen
                      ? "border-blue-200 bg-blue-50/20 shadow-2xs"
                      : "border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleFaq(idx)}
                    className="w-full px-4 sm:px-5 py-3.5 text-left flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-slate-800 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="p-1 rounded-md bg-slate-100 text-slate-600 shrink-0">
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="leading-snug">{faq.q}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                        {faq.category}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-blue-600" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>
                  {isOpen && (
                    <div className="px-4 sm:px-5 pb-4 pt-1 text-xs text-slate-600 leading-relaxed border-t border-slate-100/80">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
