"use client";

import React, { useState, useMemo, useEffect } from "react";
import { BeneficiaryRecord, SurveyFolder } from "@/lib/types";
import { GlassCard } from "@/components/ui/GlassCard";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
import {
  RefreshCw,
  FileSpreadsheet,
  CheckCircle2,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  ArrowUpRight,
  Calendar,
  Sparkles,
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  getCachedRecordDate,
  getCachedCallType,
  isCachedStrictConnected,
  isCachedStrictAnswered,
} from "@/lib/recordHelpers";

// Active & Enabled Campaigns from Frappe CRM (DocType: Crm Campaign)
export interface ActiveCampaignConfig {
  id: string;
  name: string;
  label: string;
  surveyForms: { id: string; label: string }[];
}

export const ACTIVE_CRM_CAMPAIGNS: ActiveCampaignConfig[] = [
  {
    id: "2512-01295",
    name: "ESIC INBOUND",
    label: "ESIC INBOUND (2512-01295)",
    surveyForms: [
      { id: "ngrhrlrm87", label: "Mobilization for Preventive Health Screenings (aged 40+ IPs)" },
      { id: "868sq11n9a", label: "INFORMATION" },
      { id: "9657o64bgr", label: "GRIEVANCES" },
      { id: "3qd2k4foco", label: "TRANSFER" },
    ],
  },
  {
    id: "2608-02742",
    name: "Preventive Health Screening for 40+ aged IPs",
    label: "Preventive Health Screening for 40+ aged IPs (2608-02742)",
    surveyForms: [
      { id: "ngrhrlrm87", label: "Mobilization for Preventive Health Screenings (aged 40+ IPs)" },
    ],
  },
  {
    id: "2609-11217",
    name: "1 -Preventive Health Screening for 40+ aged IPs",
    label: "1 -Preventive Health Screening for 40+ aged IPs (2609-11217)",
    surveyForms: [
      { id: "ngrhrlrm87", label: "Mobilization for Preventive Health Screenings (aged 40+ IPs)" },
    ],
  },
  {
    id: "2609-12356",
    name: "1 Preventive Health Screening for 40+ aged IPs",
    label: "1 Preventive Health Screening for 40+ aged IPs (2609-12356)",
    surveyForms: [
      { id: "ngrhrlrm87", label: "Mobilization for Preventive Health Screenings (aged 40+ IPs)" },
    ],
  },
  {
    id: "2609-15575",
    name: "1. Preventive Health Screening for 40+ aged IPs",
    label: "1. Preventive Health Screening for 40+ aged IPs (2609-15575)",
    surveyForms: [
      { id: "ngrhrlrm87", label: "Mobilization for Preventive Health Screenings (aged 40+ IPs)" },
    ],
  },
  {
    id: "2610-18032",
    name: "Not connected_Preventive Health Screening",
    label: "Not connected_Preventive Health Screening (2610-18032)",
    surveyForms: [
      { id: "ngrhrlrm87", label: "Mobilization for Preventive Health Screenings (aged 40+ IPs)" },
    ],
  },
  {
    id: "2611-21871",
    name: "Outbound UP Follow up",
    label: "Outbound UP Follow up (2611-21871)",
    surveyForms: [
      { id: "969982mfo1", label: "Follow up for missed referral" },
    ],
  },
  {
    id: "2611-21884",
    name: "Appointment Follow Up call",
    label: "Appointment Follow Up call (2611-21884)",
    surveyForms: [
      { id: "2827op6s7j", label: "Appointment Follow Up" },
    ],
  },
];

export interface ReportSummaryMetrics {
  total_calls: number;
  total_inbound: number;
  inbound_answered: number;
  inbound_abandoned: number;
  inbound_ans_pct: string;
  inbound_aband_pct: string;
  inbound_share_pct: string;
  total_outbound: number;
  outbound_connected: number;
  outbound_answered: number;
  outbound_not_connected: number;
  outbound_not_answered: number;
  outbound_conn_pct: string;
  outbound_ans_pct: string;
  outbound_not_conn_pct: string;
  outbound_not_ans_pct: string;
  outbound_share_pct: string;
  total_connected: number;
  total_answered: number;
  total_calls_attempted: number;
  overall_ans_pct: string;
  overall_not_conn_pct: string;
  campaigns_queried?: string[];
  target_dates?: string[];
  generated_at?: string;
}

interface BeneficiarySurveyPivotReportProps {
  records?: BeneficiaryRecord[];
  folders?: SurveyFolder[];
  cloudReportData?: any;
  onRefreshCloud?: () => void;
  isSyncingCloud?: boolean;
  onApplySummaryToDashboard?: (summary: ReportSummaryMetrics, syncedRecords?: BeneficiaryRecord[]) => void;
}

export const BeneficiarySurveyPivotReport: React.FC<BeneficiarySurveyPivotReportProps> = ({
  records = [],
  folders = [],
  cloudReportData,
  onRefreshCloud,
  isSyncingCloud = false,
  onApplySummaryToDashboard,
}) => {
  const safeRecords = Array.isArray(records) ? records : [];

  // Filter States: Persist in localStorage, default to all active campaigns on first load
  const [activeCampaigns, setActiveCampaigns] = useState<ActiveCampaignConfig[]>(ACTIVE_CRM_CAMPAIGNS);
  const [selectedCampaigns, setSelectedCampaigns] = useState<string[]>(() =>
    ACTIVE_CRM_CAMPAIGNS.map((c) => c.id)
  );
  const [selectedSurveyForm, setSelectedSurveyForm] = useState<string>("all");
  const [selectedState, setSelectedState] = useState<string>("all");
  const [selectedDistrict, setSelectedDistrict] = useState<string>("all");
  const [selectedCenter, setSelectedCenter] = useState<string>("all");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [filtersHydrated, setFiltersHydrated] = useState<boolean>(false);

  // Hydrate saved filters + cached report summary on mount and auto-fetch latest form report
  useEffect(() => {
    let cancelled = false;
    let initCampaigns = ACTIVE_CRM_CAMPAIGNS.map((c) => c.id);
    let initForm = "all";
    let initState = "all";
    let initDistrict = "all";
    let initCenter = "all";
    let initFrom = "";
    let initTo = "";

    try {
      const savedFilters = localStorage.getItem("ekms_dhwani_report_filters_v1");
      if (savedFilters) {
        const p = JSON.parse(savedFilters);
        if (Array.isArray(p.selectedCampaigns) && p.selectedCampaigns.length > 0) {
          initCampaigns = p.selectedCampaigns;
          setSelectedCampaigns(p.selectedCampaigns);
        }
        if (typeof p.selectedSurveyForm === "string") {
          initForm = p.selectedSurveyForm;
          setSelectedSurveyForm(p.selectedSurveyForm);
        }
        if (typeof p.selectedState === "string") {
          initState = p.selectedState;
          setSelectedState(p.selectedState);
        }
        if (typeof p.selectedDistrict === "string") {
          initDistrict = p.selectedDistrict;
          setSelectedDistrict(p.selectedDistrict);
        }
        if (typeof p.selectedCenter === "string") {
          initCenter = p.selectedCenter;
          setSelectedCenter(p.selectedCenter);
        }
        if (typeof p.fromDate === "string") {
          initFrom = p.fromDate;
          setFromDate(p.fromDate);
        }
        if (typeof p.toDate === "string") {
          initTo = p.toDate;
          setToDate(p.toDate);
        }
      }
      const savedSummary = localStorage.getItem("ekms_dhwani_report_summary_v1");
      if (savedSummary) {
        const s = JSON.parse(savedSummary);
        if (s && typeof s.total_calls === "number") {
          setSummaryMetrics(s);
          setHasGeneratedOnce(true);
          if (onApplySummaryToDashboard) {
            onApplySummaryToDashboard(s);
          }
        }
      }
    } catch {}

    setFiltersHydrated(true);

    // Load live active & enabled campaigns and immediately fetch latest form report
    fetch("/api/dhwani-crm/report")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.success && Array.isArray(json.campaigns) && json.campaigns.length > 0) {
          setActiveCampaigns(json.campaigns);
        }
      })
      .catch(() => {});

    // Auto-run report fetch on mount so refresh always shows live form numbers
    setIsGenerating(true);
    fetch("/api/dhwani-crm/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        campaigns: initCampaigns,
        survey_form: initForm,
        state: initState,
        district: initDistrict,
        center: initCenter,
        from_date: initFrom,
        to_date: initTo,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.success && data?.summary) {
          setSummaryMetrics(data.summary);
          setSyncedRecords(Array.isArray(data.records) ? data.records : []);
          setHasGeneratedOnce(true);
          const now = new Date();
          setGeneratedAtFormatted(
            `${now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} at ${now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true })}`
          );
          try {
            localStorage.setItem("ekms_dhwani_report_summary_v1", JSON.stringify(data.summary));
          } catch {}
          if (onApplySummaryToDashboard) {
            onApplySummaryToDashboard(
              data.summary,
              Array.isArray(data.records) && data.records.length > 0 ? data.records : undefined
            );
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsGenerating(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist filter changes to localStorage
  useEffect(() => {
    if (!filtersHydrated) return;
    try {
      localStorage.setItem(
        "ekms_dhwani_report_filters_v1",
        JSON.stringify({
          selectedCampaigns,
          selectedSurveyForm,
          selectedState,
          selectedDistrict,
          selectedCenter,
          fromDate,
          toDate,
        })
      );
    } catch {}
  }, [
    filtersHydrated,
    selectedCampaigns,
    selectedSurveyForm,
    selectedState,
    selectedDistrict,
    selectedCenter,
    fromDate,
    toDate,
  ]);

  // Report Execution & KPI Numbers State
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [hasGeneratedOnce, setHasGeneratedOnce] = useState<boolean>(false);
  const [generatedAtFormatted, setGeneratedAtFormatted] = useState<string>("");
  const [summaryMetrics, setSummaryMetrics] = useState<ReportSummaryMetrics | null>(null);
  const [syncedRecords, setSyncedRecords] = useState<BeneficiaryRecord[]>([]);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState<string | null>(null);

  // 1. Campaign Options: ONLY Active and Enabled Campaigns (with Frappe exact name & ID)
  const campaignOptions = useMemo(() => {
    return activeCampaigns.map((c) => ({
      label: `📁 ${c.label}`,
      value: c.id,
      subLabel: c.name,
    }));
  }, [activeCampaigns]);

  // 2. Dynamic Survey Form Options: CONNECTED to selected campaign(s)
  const surveyFormOptions = useMemo(() => {
    if (selectedCampaigns.length === 0) {
      return [{ label: "(Select a Campaign First)", value: "all" }];
    }

    const availableFormsMap = new Map<string, string>();
    selectedCampaigns.forEach((campId) => {
      const campConfig = activeCampaigns.find((c) => c.id === campId);
      if (campConfig) {
        campConfig.surveyForms.forEach((sf) => {
          availableFormsMap.set(sf.label, sf.label);
        });
      }
    });

    const options = [{ label: "All Related Survey Forms", value: "all" }];
    availableFormsMap.forEach((label) => {
      options.push({ label, value: label });
    });

    return options;
  }, [selectedCampaigns, activeCampaigns]);

  // When selected campaign changes, auto-reset survey form if no longer valid
  useEffect(() => {
    if (selectedCampaigns.length === 0) {
      setSelectedSurveyForm("all");
    } else {
      const validValues = surveyFormOptions.map((o) => o.value);
      if (selectedSurveyForm !== "all" && !validValues.includes(selectedSurveyForm)) {
        setSelectedSurveyForm("all");
      }
    }
  }, [selectedCampaigns, surveyFormOptions, selectedSurveyForm]);

  // State Options
  const stateOptions = useMemo(() => [
    { label: "All States", value: "all" },
    { label: "Assam", value: "Assam" },
  ], []);

  // District Options
  const districtOptions = useMemo(() => [
    { label: "All Districts", value: "all" },
    { label: "Tinsukia", value: "Tinsukia" },
    { label: "Kamrup", value: "Kamrup" },
    { label: "Dibrugarh", value: "Dibrugarh" },
  ], []);

  // Center Options
  const centerOptions = useMemo(() => [
    { label: "All Centers", value: "all" },
    { label: "Asam Center 1", value: "Asam Center 1" },
    { label: "Asam Center 2", value: "Asam Center 2" },
    { label: "ESIC Hospital, Tinsukia", value: "ESIC Hospital, Tinsukia" },
  ], []);

  // Reset All Filters
  const handleClearAllFilters = () => {
    setSelectedCampaigns([]);
    setSelectedSurveyForm("all");
    setSelectedState("all");
    setSelectedDistrict("all");
    setSelectedCenter("all");
    setFromDate("");
    setToDate("");
  };

  // Handle Generate / Rebuild Numbers (Queries Server-Side, Raw Data Hidden)
  const handleGenerateReport = async () => {
    if (selectedCampaigns.length === 0) {
      alert("Please select at least one active campaign from the dropdown first.");
      return;
    }

    setIsGenerating(true);
    setSyncSuccessMsg(null);
    try {
      const resp = await fetch("/api/dhwani-crm/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaigns: selectedCampaigns,
          survey_form: selectedSurveyForm,
          state: selectedState,
          district: selectedDistrict,
          center: selectedCenter,
          from_date: fromDate,
          to_date: toDate,
        }),
      });

      if (resp.ok) {
        const data = await resp.json();
        if (data.success && data.summary) {
          setSummaryMetrics(data.summary);
          setSyncedRecords(Array.isArray(data.records) ? data.records : []);
          setHasGeneratedOnce(true);
          const now = new Date();
          setGeneratedAtFormatted(
            `${now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} at ${now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true })}`
          );
          try {
            localStorage.setItem("ekms_dhwani_report_summary_v1", JSON.stringify(data.summary));
          } catch {}
          if (onApplySummaryToDashboard) {
            onApplySummaryToDashboard(
              data.summary,
              Array.isArray(data.records) && data.records.length > 0 ? data.records : undefined
            );
          }
          setIsGenerating(false);
          return;
        }
      }
    } catch (err) {
      console.warn("Live CRM report fetch error, falling back to local calculation:", err);
    }

    // Compute strictly from CRM Report Forms (safeRecords)
    let totIn = 0;
    let totOut = 0;
    let outConn = 0;
    let outAns = 0;

    const folderMap = new Map((folders || []).map((f) => [f.id, f.name]));
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const allCampaignsSelected = selectedCampaigns.length >= ACTIVE_CRM_CAMPAIGNS.length;

    safeRecords.forEach((r) => {
      if (r.isHidden) return;

      // Optional Date Filter
      if (fromDate || toDate) {
        const d = getCachedRecordDate(r);
        if (!d) return;
        if (fromDate && d < fromDate) return;
        if (toDate && d > toDate) return;
      }

      if (!allCampaignsSelected && selectedCampaigns.length > 0) {
        const rCampRaw = String(
          r.folderName ||
            (r.folderId ? folderMap.get(r.folderId) : "") ||
            r.rawRow?.["Campaign"] ||
            r.rawRow?.["Campaign Name"] ||
            r.rawRow?.["campaign"] ||
            ""
        ).trim();
        if (rCampRaw) {
          const rCampNorm = norm(rCampRaw);
          const matchesCamp = selectedCampaigns.some((c) => {
            const cfg = ACTIVE_CRM_CAMPAIGNS.find((ac) => ac.id === c);
            if (!cfg) return rCampNorm.includes(norm(c));
            const cfgNorm = norm(cfg.name);
            if (rCampNorm.includes(norm(c)) || rCampNorm.includes(cfgNorm) || cfgNorm.includes(rCampNorm)) {
              return true;
            }
            if (c === "2512-01295" && rCampNorm.includes("inbound")) return true;
            if (c === "2610-18032" && rCampNorm.includes("notconnect")) return true;
            if (c !== "2512-01295" && rCampNorm.includes("preventive")) return true;
            return false;
          });
          if (!matchesCamp) return;
        }
      }

      if (selectedSurveyForm && selectedSurveyForm !== "all") {
        const sForm = String(r.rawRow?.["Survey Form"] || r.rawRow?.["survey_form"] || "").toLowerCase();
        if (sForm && !sForm.includes(selectedSurveyForm.toLowerCase())) return;
      }

      if (selectedState && selectedState !== "all") {
        const st = String(r.rawRow?.["State"] || r.rawRow?.["state"] || "").toLowerCase();
        if (st && !st.includes(selectedState.toLowerCase())) return;
      }

      if (selectedDistrict && selectedDistrict !== "all") {
        const dist = String(r.district || r.rawRow?.["District"] || r.rawRow?.["district"] || "").toLowerCase();
        if (dist && !dist.includes(selectedDistrict.toLowerCase())) return;
      }

      if (selectedCenter && selectedCenter !== "all") {
        const ctr = String(r.rawRow?.["Center"] || r.rawRow?.["center"] || "").toLowerCase();
        if (ctr && !ctr.includes(selectedCenter.toLowerCase())) return;
      }

      const cachedType = getCachedCallType(r);
      const isInbound = cachedType === "Inbound";

      if (isInbound) {
        totIn++;
      } else {
        totOut++;
        if (isCachedStrictConnected(r)) {
          outConn++;
        }
        if (isCachedStrictAnswered(r)) {
          outAns++;
        }
      }
    });

    const outNotConn = Math.max(0, totOut - outConn);
    const outNotAns = Math.max(0, totOut - outAns);
    const totCalls = totIn + totOut;
    const totConn = outConn + totIn;
    const totAns = outAns + totIn;

    const fallbackSummary: ReportSummaryMetrics = {
      total_calls: totCalls,
      total_inbound: totIn,
      inbound_answered: totIn,
      inbound_abandoned: 0,
      inbound_ans_pct: totIn > 0 ? "100%" : "0.0%",
      inbound_aband_pct: "0.0%",
      inbound_share_pct: totCalls > 0 ? ((totIn / totCalls) * 100).toFixed(1) + "%" : "0.0%",

      total_outbound: totOut,
      outbound_connected: outConn,
      outbound_answered: outAns,
      outbound_not_connected: outNotConn,
      outbound_not_answered: outNotAns,
      outbound_conn_pct: totOut > 0 ? ((outConn / totOut) * 100).toFixed(1) + "%" : "0.0%",
      outbound_ans_pct: totOut > 0 ? ((outAns / totOut) * 100).toFixed(1) + "%" : "0.0%",
      outbound_not_conn_pct: totOut > 0 ? ((outNotConn / totOut) * 100).toFixed(1) + "%" : "0.0%",
      outbound_not_ans_pct: totOut > 0 ? ((outNotAns / totOut) * 100).toFixed(1) + "%" : "0.0%",
      outbound_share_pct: totCalls > 0 ? ((totOut / totCalls) * 100).toFixed(1) + "%" : "0.0%",

      total_connected: totConn,
      total_answered: totAns,
      total_calls_attempted: totOut,
      overall_ans_pct: totCalls > 0 ? ((totAns / totCalls) * 100).toFixed(1) + "%" : "0.0%",
      overall_not_conn_pct: totCalls > 0 ? (((totCalls - totConn) / totCalls) * 100).toFixed(1) + "%" : "0.0%",

      campaigns_queried: selectedCampaigns,
      target_dates: [fromDate, toDate].filter(Boolean),
      generated_at: new Date().toISOString(),
    };

    setSummaryMetrics(fallbackSummary);
    setHasGeneratedOnce(true);
    const now = new Date();
    setGeneratedAtFormatted(
      `${now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} at ${now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true })}`
    );
    setIsGenerating(false);
  };

  // Export Summary Numbers to Excel (.xlsx)
  const handleExportSummaryExcel = () => {
    if (!summaryMetrics) {
      alert("Please select a campaign and click 'Generate Numbers' first.");
      return;
    }

    const summaryTableData = [
      { Metric: "Campaign(s) Queried", Value: selectedCampaigns.join(", ") },
      { Metric: "Date Range Filter", Value: `${fromDate || "All"} to ${toDate || "All"}` },
      { Metric: "Generated Timestamp", Value: generatedAtFormatted || new Date().toLocaleString() },
      { Metric: "---", Value: "---" },
      { Metric: "Total Calls (All Channels)", Value: summaryMetrics.total_calls },
      { Metric: "Total Inbound Calls", Value: summaryMetrics.total_inbound },
      { Metric: "Inbound Answered Calls", Value: summaryMetrics.inbound_answered },
      { Metric: "Inbound Abandoned Calls", Value: summaryMetrics.inbound_abandoned },
      { Metric: "---", Value: "---" },
      { Metric: "Total Outbound Calls", Value: summaryMetrics.total_outbound },
      { Metric: "Total Calls Attempted (Outbound)", Value: summaryMetrics.total_calls_attempted },
      { Metric: "Total Outbound Connected Calls", Value: summaryMetrics.outbound_connected },
      { Metric: "Total Outbound Answered Calls", Value: summaryMetrics.outbound_answered },
      { Metric: "Total Outbound Not Answered", Value: summaryMetrics.outbound_not_answered },
      { Metric: "---", Value: "---" },
      { Metric: "Total Calls Connected (Overall)", Value: summaryMetrics.total_connected },
      { Metric: "Total Calls Answered (Overall)", Value: summaryMetrics.total_answered },
      { Metric: "Connect Rate %", Value: summaryMetrics.outbound_conn_pct },
      { Metric: "Answer Rate %", Value: summaryMetrics.outbound_ans_pct },
    ];

    const worksheet = XLSX.utils.json_to_sheet(summaryTableData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "KPI Summary");

    const fileName = `Dhwani_CRM_KPI_Summary_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  };

  // Push Summary & Synced Form Records to Dashboard
  const handleApplyToDashboard = () => {
    if (!summaryMetrics) return;

    if (onApplySummaryToDashboard) {
      onApplySummaryToDashboard(summaryMetrics, syncedRecords.length > 0 ? syncedRecords : undefined);
    }

    // Also dispatch global event so all page components can react
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("ekms_crm_summary_updated", {
          detail: summaryMetrics,
        })
      );
    }

    setSyncSuccessMsg("✓ Live form numbers & charts successfully updated across the Dhwani CRM page!");
    setTimeout(() => setSyncSuccessMsg(null), 5000);
  };

  return (
    <GlassCard className="p-4 sm:p-6 space-y-4 border border-slate-200 dark:border-slate-800 shadow-sm">
      {/* ================= 1. CLEAN REPORT HEADER ================= */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
          Campaign Metrics &amp; Number Generator
        </h2>
      </div>

      {/* ================= 2. ENHANCED FILTERS ROW ================= */}
      <div className="space-y-3.5 p-4 rounded-2xl bg-slate-50/80 dark:bg-[#1e293b]/50 border border-slate-200/80 dark:border-slate-800/80">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Active Campaigns Multi-Selector (Default: Nothing selected) */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Campaign <span className="text-rose-500">*</span>
            </label>
            <CustomDropdown
              value={selectedCampaigns}
              onChange={(val) => {
                const arr = Array.isArray(val) ? val : val ? [val] : [];
                setSelectedCampaigns(arr);
              }}
              options={campaignOptions}
              placeholder="Select Campaign(s)"
              isMulti={true}
              className="w-full text-xs font-bold border-blue-300 dark:border-blue-700"
            />
          </div>

          {/* Dynamic Survey Form: ONLY forms connected to the selected campaign */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Survey Form
            </label>
            <CustomDropdown
              value={selectedSurveyForm}
              onChange={(val) => setSelectedSurveyForm(String(val))}
              options={surveyFormOptions}
              disabled={selectedCampaigns.length === 0}
              placeholder={selectedCampaigns.length === 0 ? "(Select Campaign First)" : "Select Survey Form"}
              className={`w-full text-xs font-bold ${
                selectedCampaigns.length === 0 ? "opacity-50 cursor-not-allowed" : ""
              }`}
            />
          </div>

          {/* State */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              State
            </label>
            <CustomDropdown
              value={selectedState}
              onChange={(val) => setSelectedState(String(val))}
              options={stateOptions}
              placeholder="Select State"
              className="w-full text-xs font-bold"
            />
          </div>

          {/* District */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              District
            </label>
            <CustomDropdown
              value={selectedDistrict}
              onChange={(val) => setSelectedDistrict(String(val))}
              options={districtOptions}
              placeholder="Select District"
              className="w-full text-xs font-bold"
            />
          </div>

          {/* Center */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Center
            </label>
            <CustomDropdown
              value={selectedCenter}
              onChange={(val) => setSelectedCenter(String(val))}
              options={centerOptions}
              placeholder="Select Center"
              className="w-full text-xs font-bold"
            />
          </div>
        </div>

        {/* Date Filters + Bottom Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200/70 dark:border-slate-800/70">
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* From Date */}
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">From</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              />
            </div>

            {/* To Date */}
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">To</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              />
            </div>

            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                }}
                className="px-3 py-1.5 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-900/50 rounded-xl transition-colors cursor-pointer"
              >
                Clear Dates
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap sm:justify-end">
            {/* Clear All Filters Button */}
            {(selectedCampaigns.length > 0 || selectedSurveyForm !== "all" || selectedState !== "all" || selectedDistrict !== "all" || selectedCenter !== "all" || fromDate || toDate) && (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="px-3.5 py-2 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl transition-all cursor-pointer shadow-2xs"
                title="Clear all campaign, form, and date filters"
              >
                Clear All
              </button>
            )}

            {/* Solid Color Generate Button */}
            <button
              type="button"
              onClick={handleGenerateReport}
              disabled={isGenerating || selectedCampaigns.length === 0}
              className={`inline-flex items-center gap-2 px-5 py-2 text-xs font-bold rounded-xl text-white shadow-2xs transition-colors cursor-pointer ${
                selectedCampaigns.length === 0
                  ? "bg-slate-400 dark:bg-slate-700 cursor-not-allowed opacity-60 shadow-none"
                  : isGenerating
                  ? "bg-blue-600 cursor-wait opacity-80"
                  : "bg-[#065fd4] hover:bg-blue-700 active:bg-blue-800"
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? "animate-spin" : ""}`} />
              <span>{isGenerating ? "Computing..." : "Generate Numbers"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sync Success Notification */}
      {syncSuccessMsg && (
        <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{syncSuccessMsg}</span>
        </div>
      )}

      {/* ================= 3. EMPTY STATE / INSTRUCTION (WHEN NO CAMPAIGN IS SELECTED) ================= */}
      {selectedCampaigns.length === 0 ? (
        <div className="p-8 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 space-y-1.5">
          <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Select Campaign(s) to Generate Official Numbers
          </h4>
          <p className="text-[11px] text-slate-400 max-w-md mx-auto">
            Choose active campaigns and click <strong>Generate Numbers</strong> to compute exact telephony stats.
          </p>
        </div>
      ) : summaryMetrics ? (
        /* ================= 4. THE 3 BIG CARDS ONLY (NO SMALL CARDS BELOW) ================= */
        <div className="space-y-3.5 animate-in fade-in duration-300">
          {/* Status Header & Sync Action */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-100/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span>
                Report generated <strong>{generatedAtFormatted}</strong> for campaigns:{" "}
                <span className="font-mono font-bold text-[#065fd4] dark:text-blue-400">
                  {selectedCampaigns.join(", ")}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={handleApplyToDashboard}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs shadow-2xs cursor-pointer self-start sm:self-auto transition-transform active:scale-95"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Sync to CRM Dashboard Cards</span>
            </button>
          </div>

          {/* 3 Main KPI Boxes: Inbound, Outbound, Total Calls */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
            {/* 1. INBOUND CALLS */}
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-teal-500/10 via-emerald-500/5 to-transparent border border-teal-200/80 dark:border-teal-800/80 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300">
                    <PhoneIncoming className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Inbound Calls
                  </h3>
                </div>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                  {summaryMetrics.inbound_share_pct}
                </span>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Total Inbound Calls
                </span>
                <span className="text-3xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
                  {summaryMetrics.total_inbound.toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-teal-200/60 dark:border-teal-800/60 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Answered</span>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-base font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                      {summaryMetrics.inbound_answered.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-emerald-600 font-semibold font-mono">
                      (100%)
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Abandoned</span>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-base font-bold text-slate-500 font-mono">
                      {summaryMetrics.inbound_abandoned}
                    </span>
                    <span className="text-[10px] text-slate-400 font-semibold font-mono">
                      (0.0%)
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. OUTBOUND CALLS */}
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-blue-500/10 via-indigo-500/5 to-transparent border border-blue-200/80 dark:border-blue-800/80 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                    <PhoneOutgoing className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Outbound Calls
                  </h3>
                </div>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                  {summaryMetrics.outbound_share_pct}
                </span>
              </div>

              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Total Outbound Calls
                  </span>
                  <span className="text-3xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
                    {summaryMetrics.total_outbound.toLocaleString()}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-slate-500 font-bold">
                  Connected: {summaryMetrics.outbound_connected} ({summaryMetrics.outbound_conn_pct})
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-blue-200/60 dark:border-blue-800/60 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Answered</span>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-base font-bold text-blue-600 dark:text-blue-400 font-mono">
                      {summaryMetrics.outbound_answered.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-blue-600 font-semibold font-mono">
                      ({summaryMetrics.outbound_ans_pct})
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Not Connected</span>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-base font-bold text-rose-600 dark:text-rose-400 font-mono">
                      {summaryMetrics.outbound_not_connected.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-rose-500 font-semibold font-mono">
                      ({summaryMetrics.outbound_not_conn_pct})
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. TOTAL CALLS (ALL CHANNELS) */}
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-purple-500/10 via-fuchsia-500/5 to-transparent border border-purple-200/80 dark:border-purple-800/80 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300">
                    <PhoneCall className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Total Calls
                  </h3>
                </div>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">
                  100%
                </span>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Total Calls (All Channels)
                </span>
                <span className="text-3xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
                  {summaryMetrics.total_calls.toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-purple-200/60 dark:border-purple-800/60 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Total Answered</span>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-base font-bold text-purple-600 dark:text-purple-400 font-mono">
                      {summaryMetrics.total_answered.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-purple-600 font-semibold font-mono">
                      ({summaryMetrics.overall_ans_pct})
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Not Connected</span>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-base font-bold text-slate-600 dark:text-slate-400 font-mono">
                      {summaryMetrics.outbound_not_connected.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-slate-400 font-semibold font-mono">
                      ({summaryMetrics.overall_not_conn_pct})
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </GlassCard>
  );
};
