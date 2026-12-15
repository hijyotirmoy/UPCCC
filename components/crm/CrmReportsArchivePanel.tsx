"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileText,
  FolderKanban,
  Layers,
  RefreshCw,
  Search,
} from "lucide-react";

export interface ArchivedReportFormRow {
  key: string;
  date: string;
  submission_date: string;
  followup_date: string;
  campaign_id: string;
  campaign_name: string;
  survey_form: string;
  agent_name: string;
  call_type: string;
  category: string;
  sub_category: string;
  state: string;
  district: string;
  center: string;
  employer: string;
  beneficiary_type: string;
  beneficiary_ref: string;
  details?: Record<string, string>;
}

export interface ArchivedCampaignItem {
  id: string;
  name: string;
  status: string;
  is_active: boolean;
  beneficiary_count: number;
  forms_count: number;
  survey_forms: { id: string; label: string }[];
}

export interface DayWiseFormSummary {
  date: string;
  total_forms: number;
  inbound_forms: number;
  outbound_forms: number;
  campaigns: Record<string, number>;
  survey_forms: Record<string, number>;
  agents: Record<string, number>;
}

export interface DhwaniReportsArchiveData {
  sync_time: string | null;
  active_campaigns: ArchivedCampaignItem[];
  all_campaigns: ArchivedCampaignItem[];
  forms: ArchivedReportFormRow[];
  day_wise: DayWiseFormSummary[];
}

export type AuditTrailSectionTab =
  | "audit_trail"
  | "report_forms"
  | "active_campaigns"
  | "all_campaigns"
  | "day_wise";

interface CrmReportsArchivePanelProps {
  archive: DhwaniReportsArchiveData | null;
  activeTab: AuditTrailSectionTab;
  onSelectTab: (tab: AuditTrailSectionTab) => void;
  syncingArchive: boolean;
  onSyncArchive: () => void;
}

export function CrmReportsArchivePanel({
  archive,
  activeTab,
  onSelectTab,
  syncingArchive,
  onSyncArchive,
}: CrmReportsArchivePanelProps) {
  const [formSearch, setFormSearch] = useState("");
  const [selectedDate, setSelectedDate] = useState<string>("all");
  const [selectedCampaign, setSelectedCampaign] = useState<string>("all");
  const [selectedSurveyForm, setSelectedSurveyForm] = useState<string>("all");
  const [selectedCallType, setSelectedCallType] = useState<string>("all");
  const [expandedFormKey, setExpandedFormKey] = useState<string | null>(null);
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [campaignSearch, setCampaignSearch] = useState<string>("");

  const forms = archive?.forms || [];
  const activeCampaigns = archive?.active_campaigns || [];
  const allCampaigns = archive?.all_campaigns || [];
  const dayWise = archive?.day_wise || [];

  const distinctDates = useMemo(() => dayWise.map((d) => d.date).filter(Boolean), [dayWise]);
  const distinctCampaigns = useMemo(() => {
    const s = new Set<string>();
    forms.forEach((f) => {
      if (f.campaign_name || f.campaign_id) s.add(f.campaign_name || f.campaign_id);
    });
    return Array.from(s).sort();
  }, [forms]);

  const distinctSurveyForms = useMemo(() => {
    const s = new Set<string>();
    forms.forEach((f) => {
      if (f.survey_form) s.add(f.survey_form);
    });
    return Array.from(s).sort();
  }, [forms]);

  const filteredForms = useMemo(() => {
    const q = formSearch.trim().toLowerCase();
    return forms.filter((f) => {
      if (selectedDate !== "all" && f.date !== selectedDate) return false;
      if (
        selectedCampaign !== "all" &&
        f.campaign_name !== selectedCampaign &&
        f.campaign_id !== selectedCampaign
      ) {
        return false;
      }
      if (selectedSurveyForm !== "all" && f.survey_form !== selectedSurveyForm) return false;
      if (selectedCallType !== "all") {
        const ct = (f.call_type || "").toLowerCase();
        if (selectedCallType === "inbound" && !(ct.includes("in") && !ct.includes("out"))) return false;
        if (selectedCallType === "outbound" && !(ct.includes("out") && !ct.includes("in"))) return false;
      }
      if (q) {
        const hay = [
          f.agent_name,
          f.survey_form,
          f.campaign_name,
          f.campaign_id,
          f.category,
          f.sub_category,
          f.district,
          f.center,
          f.employer,
          f.beneficiary_ref,
          f.beneficiary_type,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [forms, selectedDate, selectedCampaign, selectedSurveyForm, selectedCallType, formSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredForms.length / pageSize));
  const paginatedForms = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredForms.slice(start, start + pageSize);
  }, [filteredForms, page, pageSize]);

  const displayedCampaigns = useMemo(() => {
    const base = activeTab === "active_campaigns" ? activeCampaigns : allCampaigns;
    const q = campaignSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.survey_forms.some((sf) => sf.label.toLowerCase().includes(q))
    );
  }, [activeTab, activeCampaigns, allCampaigns, campaignSearch]);

  const jumpToCampaignForms = (campNameOrId: string) => {
    setSelectedCampaign(campNameOrId);
    setSelectedDate("all");
    setPage(1);
    onSelectTab("report_forms");
  };

  const jumpToDayForms = (dateStr: string) => {
    setSelectedDate(dateStr);
    setSelectedCampaign("all");
    setPage(1);
    onSelectTab("report_forms");
  };

  if (activeTab === "audit_trail") return null;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 rounded-xl px-3 py-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            Permanent CRM Archive:
          </span>
          <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-bold">
            {forms.length.toLocaleString("en-IN")} Forms
          </span>
          <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-bold">
            {activeCampaigns.length} Active / {allCampaigns.length} All Campaigns
          </span>
          <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-bold">
            {dayWise.length} Days Stored
          </span>
          {archive?.sync_time && (
            <span className="text-[11px] text-slate-400">
              Synced: {new Date(archive.sync_time).toLocaleString("en-IN")}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onSyncArchive}
          disabled={syncingArchive}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncingArchive ? "animate-spin" : ""}`} />
          {syncingArchive ? "Syncing Reports..." : "Sync Reports & Forms"}
        </button>
      </div>

      {/* TAB: ALL REPORT FORMS */}
      {activeTab === "report_forms" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setPage(1);
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="all">All Dates ({distinctDates.length})</option>
              {distinctDates.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              value={selectedCampaign}
              onChange={(e) => {
                setSelectedCampaign(e.target.value);
                setPage(1);
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="all">All Campaigns ({distinctCampaigns.length})</option>
              {distinctCampaigns.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={selectedSurveyForm}
              onChange={(e) => {
                setSelectedSurveyForm(e.target.value);
                setPage(1);
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="all">All Survey Forms ({distinctSurveyForms.length})</option>
              {distinctSurveyForms.map((sf) => (
                <option key={sf} value={sf}>
                  {sf}
                </option>
              ))}
            </select>

            <select
              value={selectedCallType}
              onChange={(e) => {
                setSelectedCallType(e.target.value);
                setPage(1);
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="all">All Call Types</option>
              <option value="inbound">Inbound</option>
              <option value="outbound">Outbound</option>
            </select>

            <div className="relative ml-auto">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={formSearch}
                onChange={(e) => {
                  setFormSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search agent, form, employer, district..."
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-8 pr-3 py-1 text-xs text-slate-800 dark:text-slate-200 w-56 sm:w-64 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-bold">
                  <th className="py-2.5 px-3">Submission Date</th>
                  <th className="py-2.5 px-3">Campaign</th>
                  <th className="py-2.5 px-3">Survey Form</th>
                  <th className="py-2.5 px-3">Agent Name</th>
                  <th className="py-2.5 px-3">Call Type</th>
                  <th className="py-2.5 px-3">Category / Sub Category</th>
                  <th className="py-2.5 px-3">Location / Employer</th>
                  <th className="py-2.5 px-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {paginatedForms.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      No archived report forms match the selected filters. Click &quot;Sync Reports &amp; Forms&quot; to pull latest CRM reports.
                    </td>
                  </tr>
                ) : (
                  paginatedForms.map((f) => {
                    const isExpanded = expandedFormKey === f.key;
                    const detailEntries = Object.entries(f.details || {});
                    return (
                      <React.Fragment key={f.key}>
                        <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {f.submission_date.slice(0, 19)}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200">
                            {f.campaign_name || f.campaign_id}
                          </td>
                          <td className="py-2 px-3">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold text-[11px] border border-indigo-200/80 dark:border-indigo-900">
                              <FileText className="w-3 h-3" />
                              {f.survey_form || "—"}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                            {f.agent_name || "—"}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                f.call_type.toLowerCase().includes("in")
                                  ? "bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-900"
                                  : "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900"
                              }`}
                            >
                              {f.call_type || "—"}
                            </span>
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">{f.category || "—"}</div>
                            {f.sub_category && (
                              <div className="text-[10px] text-slate-500">{f.sub_category}</div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-[11px] text-slate-600 dark:text-slate-300">
                            <div>{[f.district, f.center].filter(Boolean).join(" • ") || "—"}</div>
                            {f.employer && (
                              <div className="text-[10px] text-slate-400">Employer: {f.employer}</div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {detailEntries.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExpandedFormKey(isExpanded ? null : f.key)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                {detailEntries.length} fields
                              </button>
                            )}
                          </td>
                        </tr>
                        {isExpanded && detailEntries.length > 0 && (
                          <tr className="bg-slate-50/70 dark:bg-slate-900/60">
                            <td colSpan={8} className="px-4 py-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                                {detailEntries.map(([k, v]) => (
                                  <div
                                    key={k}
                                    className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-lg px-2.5 py-1.5"
                                  >
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                      {k}
                                    </div>
                                    <div className="font-semibold text-slate-800 dark:text-slate-100 break-words mt-0.5">
                                      {v}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <span>
                Showing {filteredForms.length === 0 ? 0 : (page - 1) * pageSize + 1} to{" "}
                {Math.min(page * pageSize, filteredForms.length)} of {filteredForms.length} forms
              </span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-0.5 text-xs cursor-pointer"
              >
                <option value={10}>10 per page</option>
                <option value={25}>25 per page</option>
                <option value={50}>50 per page</option>
                <option value={100}>100 per page</option>
              </select>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-3 py-1 font-semibold">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB: ACTIVE CAMPAIGNS & ALL CAMPAIGNS */}
      {(activeTab === "active_campaigns" || activeTab === "all_campaigns") && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <FolderKanban className="w-4 h-4 text-indigo-600" />
              {activeTab === "active_campaigns"
                ? `Active CRM Campaigns (${displayedCampaigns.length})`
                : `All CRM Campaigns — Active & Historical (${displayedCampaigns.length})`}
            </span>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={campaignSearch}
                onChange={(e) => setCampaignSearch(e.target.value)}
                placeholder="Search campaign or survey form..."
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-8 pr-3 py-1 text-xs w-56 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-bold">
                  <th className="py-2.5 px-3">Campaign ID / Name</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Beneficiaries</th>
                  <th className="py-2.5 px-3 text-right">Total Forms</th>
                  <th className="py-2.5 px-3">Linked Survey Forms</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {displayedCampaigns.map((c) => {
                  const archivedCount = forms.filter(
                    (f) => f.campaign_id === c.id || f.campaign_name === c.name
                  ).length;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900 dark:text-white">{c.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{c.id}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            c.is_active
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                              : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-700 dark:text-slate-300">
                        {c.beneficiary_count.toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {(c.forms_count || archivedCount).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap gap-1">
                          {c.survey_forms.length > 0 ? (
                            c.survey_forms.map((sf) => (
                              <span
                                key={sf.id}
                                className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold border border-indigo-200/70 dark:border-indigo-900"
                              >
                                {sf.label}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400 text-[11px]">—</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => jumpToCampaignForms(c.name)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-600 hover:text-white dark:bg-slate-800 dark:hover:bg-indigo-600 text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          View Forms
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: DAY-WISE FORMS */}
      {activeTab === "day_wise" && (
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-bold">
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3 text-right">Total Forms</th>
                <th className="py-2.5 px-3 text-right">Inbound</th>
                <th className="py-2.5 px-3 text-right">Outbound</th>
                <th className="py-2.5 px-3">Forms Breakdown</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {dayWise.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No day-wise form history archived yet. Click &quot;Sync Reports &amp; Forms&quot; above.
                  </td>
                </tr>
              ) : (
                dayWise.map((day) => {
                  const isExp = expandedDay === day.date;
                  const dayForms = isExp ? forms.filter((f) => f.date === day.date) : [];
                  return (
                    <React.Fragment key={day.date}>
                      <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                          {day.date}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900 dark:text-white">
                          {day.total_forms}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-teal-600 dark:text-teal-400">
                          {day.inbound_forms}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                          {day.outbound_forms}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1">
                            {Object.entries(day.survey_forms).map(([sfName, cnt]) => (
                              <span
                                key={sfName}
                                className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                              >
                                {sfName}: <strong>{cnt}</strong>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setExpandedDay(isExp ? null : day.date)}
                            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {isExp ? "Hide" : "Quick View"}
                          </button>
                          <button
                            type="button"
                            onClick={() => jumpToDayForms(day.date)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-600 text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            Open All
                          </button>
                        </td>
                      </tr>
                      {isExp && (
                        <tr className="bg-slate-50/60 dark:bg-slate-900/50">
                          <td colSpan={6} className="px-4 py-3">
                            <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5 text-indigo-500" />
                              Agents &amp; Forms on {day.date} ({dayForms.length} records)
                            </div>
                            <div className="flex flex-wrap gap-1.5 mb-2">
                              {Object.entries(day.agents).map(([ag, cnt]) => (
                                <span
                                  key={ag}
                                  className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold"
                                >
                                  {ag}: <strong>{cnt}</strong>
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
