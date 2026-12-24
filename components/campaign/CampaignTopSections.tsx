"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  PhoneOutgoing,
  PhoneIncoming,
  Activity,
  Users,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Edit3,
  Eye,
  EyeOff,
  Check,
  RotateCcw,
  Sliders,
  Trash2,
} from "lucide-react";
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { extractValidAge, BeneficiaryAgeDemographics } from "@/components/charts/BeneficiaryAgeDemographics";
import { fetchBeneficiaryRecords } from "@/lib/firestoreService";
import { BeneficiaryRecord } from "@/lib/types";
import { GenderRatioPie } from "@/components/charts/GenderRatioPie";
import { CheckupInterestPie } from "@/components/charts/CheckupInterestPie";
import { ReasonsDoughnut } from "@/components/charts/ReasonsDoughnut";
import { AnnualHealthcareExpenses } from "@/components/charts/AnnualHealthcareExpenses";
import { PreviousCheckupPie } from "@/components/charts/PreviousCheckupPie";
import { PastVisitReasonPie } from "@/components/charts/PastVisitReasonPie";
import { DailyCallingTrend } from "@/components/charts/DailyCallingTrend";
import { AgentPerformance } from "@/components/charts/AgentPerformance";
import { HourlyCallPatterns } from "@/components/charts/HourlyCallPatterns";
import { CallReattemptsBar } from "@/components/charts/CallReattemptsBar";
import { WeeklyCallingPatternsBar } from "@/components/charts/WeeklyCallingPatternsBar";
import { AgentWillingnessBreakdownBar } from "@/components/charts/AgentWillingnessBreakdownBar";
import {
  getCachedRecordDate,
  getCachedCallType,
  isCachedStrictConnected,
  isCachedStrictAnswered,
  isCachedConfirmedBooking,
} from "@/lib/recordHelpers";
import { getUniqueBeneficiaryId } from "@/components/charts/CampaignOutcomesBar";
import { getLayoutEditorEnabled, setLayoutEditorEnabled } from "@/lib/dashboardLayout";
import { db, isFirebaseConfigured } from "@/lib/firebase";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { subscribeHiddenCZentrixAgents } from "@/lib/czentrixAgentVisibility";
import { HrpCampaignSection, LucknowCheckupCampaignSection } from "@/components/campaign/UpCccCampaignSections";
import {
  computeRawCallTotals,
  computeReconciledAgents,
  computeCZentrixKpiMetrics,
} from "@/lib/czentrixMetrics";

type CampaignChartSpan = 4 | 6 | 8 | 12;

interface CampaignChartConfig {
  id: string;
  defaultTitle: string;
  colSpan: CampaignChartSpan;
  visible: boolean;
  deleted?: boolean;
  customTitle?: string;
  customSubtitle?: string;
}

const CAMPAIGN_CHARTS_STORAGE_KEY = "ekms_campaign_charts_layout_v1";
const CAMPAIGN_INBOUND_CHARTS_STORAGE_KEY = "ekms_campaign_inbound_charts_layout_v1";

const DEFAULT_INBOUND_CHARTS: CampaignChartConfig[] = [
  { id: "top5_diseases", defaultTitle: "Top 5 Diseases", colSpan: 6, visible: true },
  { id: "ip_age_distribution", defaultTitle: "IP Age Distribution", colSpan: 6, visible: true },
];

const DEFAULT_CAMPAIGN_CHARTS: CampaignChartConfig[] = [
  { id: "gender_ratio", defaultTitle: "Gender Ratio (IP vs IW)", colSpan: 6, visible: true },
  { id: "checkup_interest", defaultTitle: "Check-up Avail Interest", colSpan: 6, visible: true },
  { id: "reasons_nlp", defaultTitle: "Reasons for Not Availing Check-up", colSpan: 6, visible: true },
  { id: "healthcare_expenses", defaultTitle: "Annual Healthcare Expenses", colSpan: 6, visible: true },
  { id: "age_demographics", defaultTitle: "Beneficiary Age Demographics", colSpan: 6, visible: true },
  { id: "previous_checkup", defaultTitle: "Previous Health Check-up", colSpan: 6, visible: true },
  { id: "past_visit_reason", defaultTitle: "Past Visit Reason", colSpan: 6, visible: true },
  { id: "daily_calling_trend", defaultTitle: "Daily Calling Trend", colSpan: 6, visible: true },
  { id: "agent_performance", defaultTitle: "Agent Performance", colSpan: 6, visible: true },
  { id: "hourly_call_patterns", defaultTitle: "Hourly Call Patterns", colSpan: 6, visible: true },
  { id: "call_reattempts", defaultTitle: "Call Re-attempts Distribution", colSpan: 6, visible: true },
  { id: "weekly_calling_patterns", defaultTitle: "Weekly Calling Patterns", colSpan: 6, visible: true },
  { id: "agent_willingness_breakdown", defaultTitle: "Agent Willingness Breakdown", colSpan: 12, visible: true },
];

function getCampaignSpanClass(span: CampaignChartSpan): string {
  switch (span) {
    case 4:
      return "col-span-12 lg:col-span-4";
    case 6:
      return "col-span-12 lg:col-span-6";
    case 8:
      return "col-span-12 lg:col-span-8";
    default:
      return "col-span-12";
  }
}

const DISPENSARY_DAILY_COUNTS: Record<string, { calls: number; scheduled: number; visited: number }> = {
  "2026-11-19": { calls: 1, scheduled: 1, visited: 1 },
  "2026-11-20": { calls: 29, scheduled: 29, visited: 29 },
  "2026-11-21": { calls: 5, scheduled: 5, visited: 5 },
  "2026-11-23": { calls: 5, scheduled: 5, visited: 4 },
  "2026-11-25": { calls: 21, scheduled: 21, visited: 20 },
};

export interface CampaignItem {
  id: string;
  name: string;
  type: "inbound" | "outbound";
  active: boolean;
  status?: "active" | "completed" | "inactive";
  builtInKey?: "phs" | "dispensary" | "hrp" | "lucknow_checkup";
}

interface DiseaseItem {
  key: string;
  name: string;
  count: number;
  color: string;
  pct: string;
}

interface CampaignTopSectionsProps {
  campaigns: CampaignItem[];
  startDate?: string;
  endDate?: string;
  isDashboardView?: boolean;
  onEditCampaign?: (c: CampaignItem) => void;
  onDeleteCampaign?: (id: string) => void;
}

const DASHBOARD_EXCLUDED_CHART_IDS = new Set([
  "checkup_interest",
  "reasons_nlp",
  "previous_checkup",
  "past_visit_reason",
  "healthcare_expenses",
  "weekly_calling_patterns",
  "daily_calling_trend",
  "agent_performance",
  "hourly_call_patterns",
  "agent_willingness_breakdown",
]);

export function CampaignTopSections({
  campaigns,
  startDate = "",
  endDate = "",
  isDashboardView = false,
  onEditCampaign,
  onDeleteCampaign,
}: CampaignTopSectionsProps) {
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [labelOverrides, setLabelOverrides] = useState<Record<string, string>>({});
  const [czDays, setCzDays] = useState<any[]>([]);
  const [czData, setCzData] = useState<any>(null);
  const [czCalls, setCzCalls] = useState<any[]>([]);
  const [hiddenAgentIds, setHiddenAgentIds] = useState<string[]>([]);
  const excludedAgentSet = useMemo(() => new Set(hiddenAgentIds), [hiddenAgentIds]);
  const [surveyRecords, setSurveyRecords] = useState<BeneficiaryRecord[]>([]);
  const [isEditorMode, setIsEditorMode] = useState<boolean>(false);
  const [chartLayout, setChartLayout] = useState<CampaignChartConfig[]>(DEFAULT_CAMPAIGN_CHARTS);
  const [inboundChartLayout, setInboundChartLayout] = useState<CampaignChartConfig[]>(DEFAULT_INBOUND_CHARTS);
  const [draggedChartId, setDraggedChartId] = useState<string | null>(null);
  const [draggedInboundChartId, setDraggedInboundChartId] = useState<string | null>(null);
  const [editingChartId, setEditingChartId] = useState<string | null>(null);
  const [tempChartTitle, setTempChartTitle] = useState<string>("");
  const [tempChartSubtitle, setTempChartSubtitle] = useState<string>("");
  const [editingKpi, setEditingKpi] = useState<{
    key: string;
    defaultLabel: string;
    currentValue: number;
  } | null>(null);
  const [tempKpiLabel, setTempKpiLabel] = useState<string>("");
  const [tempKpiValue, setTempKpiValue] = useState<string>("");

  useEffect(() => {
    setIsEditorMode(getLayoutEditorEnabled());
    try {
      const savedOv = localStorage.getItem("ekms_admin_campaign_kpi_overrides_v1");
      if (savedOv) setOverrides((prev) => ({ ...JSON.parse(savedOv), ...prev }));
      const savedLbl = localStorage.getItem("ekms_admin_campaign_label_overrides_v1");
      if (savedLbl) setLabelOverrides((prev) => ({ ...JSON.parse(savedLbl), ...prev }));
    } catch {}
    try {
      const saved = localStorage.getItem(CAMPAIGN_CHARTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const existingIds = new Set(parsed.map((c: CampaignChartConfig) => c.id));
          const merged = [
            ...parsed,
            ...DEFAULT_CAMPAIGN_CHARTS.filter((d) => !existingIds.has(d.id)),
          ];
          setChartLayout(merged);
        }
      }
    } catch {}
    try {
      const savedInbound = localStorage.getItem(CAMPAIGN_INBOUND_CHARTS_STORAGE_KEY);
      if (savedInbound) {
        const parsed = JSON.parse(savedInbound);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const existingIds = new Set(parsed.map((c: CampaignChartConfig) => c.id));
          const merged = [
            ...parsed,
            ...DEFAULT_INBOUND_CHARTS.filter((d) => !existingIds.has(d.id)),
          ];
          setInboundChartLayout(merged);
        }
      }
    } catch {}

    const handleToggleEvent = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (typeof detail === "boolean") {
        setIsEditorMode(detail);
      } else {
        setIsEditorMode(getLayoutEditorEnabled());
      }
    };
    const handleResetLayout = () => {
      persistChartLayout(DEFAULT_CAMPAIGN_CHARTS);
      persistInboundChartLayout(DEFAULT_INBOUND_CHARTS);
    };
    const handleStorageSync = (e: StorageEvent) => {
      try {
        if (e.key === "ekms_admin_campaign_kpi_overrides_v1" && e.newValue) {
          setOverrides(JSON.parse(e.newValue));
        } else if (e.key === "ekms_admin_campaign_label_overrides_v1" && e.newValue) {
          setLabelOverrides(JSON.parse(e.newValue));
        } else if (e.key === CAMPAIGN_CHARTS_STORAGE_KEY && e.newValue) {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setChartLayout(parsed);
        } else if (e.key === CAMPAIGN_INBOUND_CHARTS_STORAGE_KEY && e.newValue) {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setInboundChartLayout(parsed);
        }
      } catch {}
    };

    let unsubKpiDoc: (() => void) | undefined;
    let unsubChartsDoc: (() => void) | undefined;
    if (isFirebaseConfigured && db) {
      try {
        unsubKpiDoc = onSnapshot(doc(db, "app_settings", "admin_campaign_kpi_overrides"), (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as any;
          if (data?.values && typeof data.values === "object") {
            setOverrides(data.values);
            try {
              localStorage.setItem("ekms_admin_campaign_kpi_overrides_v1", JSON.stringify(data.values));
            } catch {}
          }
          if (data?.labels && typeof data.labels === "object") {
            setLabelOverrides(data.labels);
            try {
              localStorage.setItem("ekms_admin_campaign_label_overrides_v1", JSON.stringify(data.labels));
            } catch {}
          }
        });
        unsubChartsDoc = onSnapshot(doc(db, "app_settings", "campaign_charts_layout"), (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as any;
          if (Array.isArray(data?.phsCharts) && data.phsCharts.length > 0) {
            setChartLayout(data.phsCharts);
            try {
              localStorage.setItem(CAMPAIGN_CHARTS_STORAGE_KEY, JSON.stringify(data.phsCharts));
            } catch {}
          }
          if (Array.isArray(data?.inboundCharts) && data.inboundCharts.length > 0) {
            setInboundChartLayout(data.inboundCharts);
            try {
              localStorage.setItem(CAMPAIGN_INBOUND_CHARTS_STORAGE_KEY, JSON.stringify(data.inboundCharts));
            } catch {}
          }
        });
      } catch {}
    }

    window.addEventListener("ekms_layout_editor_toggle_updated", handleToggleEvent);
    window.addEventListener("ekms_campaign_reset_layout", handleResetLayout);
    window.addEventListener("storage", handleStorageSync);
    return () => {
      window.removeEventListener("ekms_layout_editor_toggle_updated", handleToggleEvent);
      window.removeEventListener("ekms_campaign_reset_layout", handleResetLayout);
      window.removeEventListener("storage", handleStorageSync);
      if (unsubKpiDoc) unsubKpiDoc();
      if (unsubChartsDoc) unsubChartsDoc();
    };
  }, []);

  const notifyCampaignUpdated = () => {
    const now = Date.now();
    try {
      localStorage.setItem("ekms_campaign_last_manual_edit_v1", String(now));
      window.dispatchEvent(new CustomEvent("ekms_campaign_updated_ts", { detail: now }));
    } catch {}
  };

  const persistChartLayout = (next: CampaignChartConfig[]) => {
    setChartLayout(next);
    try {
      localStorage.setItem(CAMPAIGN_CHARTS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    if (isFirebaseConfigured && db) {
      setDoc(
        doc(db, "app_settings", "campaign_charts_layout"),
        { phsCharts: next, updatedAt: Date.now() },
        { merge: true }
      ).catch(() => {});
    }
    notifyCampaignUpdated();
  };

  const handleMoveChart = (id: string, dir: "up" | "down") => {
    const idx = chartLayout.findIndex((c) => c.id === id);
    if (idx === -1) return;
    const targetIdx = dir === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= chartLayout.length) return;
    const copy = [...chartLayout];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    persistChartLayout(copy);
  };

  const handleDropChart = (targetId: string) => {
    if (!draggedChartId || draggedChartId === targetId) {
      setDraggedChartId(null);
      return;
    }
    const fromIdx = chartLayout.findIndex((c) => c.id === draggedChartId);
    const toIdx = chartLayout.findIndex((c) => c.id === targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedChartId(null);
      return;
    }
    const copy = [...chartLayout];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    persistChartLayout(copy);
    setDraggedChartId(null);
  };

  const handleChartSpanChange = (id: string, span: CampaignChartSpan) => {
    persistChartLayout(chartLayout.map((c) => (c.id === id ? { ...c, colSpan: span } : c)));
  };

  const handleToggleChartVisibility = (id: string) => {
    persistChartLayout(chartLayout.map((c) => (c.id === id ? { ...c, visible: !c.visible } : c)));
  };

  const handleDeleteChart = (id: string) => {
    persistChartLayout(chartLayout.map((c) => (c.id === id ? { ...c, deleted: true } : c)));
    if (editingChartId === id) setEditingChartId(null);
  };

  const handleRestoreChart = (id: string) => {
    persistChartLayout(chartLayout.map((c) => (c.id === id ? { ...c, deleted: false, visible: true } : c)));
  };

  const handlePermanentDeleteChart = (id: string) => {
    persistChartLayout(chartLayout.filter((c) => c.id !== id));
  };

  const persistInboundChartLayout = (next: CampaignChartConfig[]) => {
    setInboundChartLayout(next);
    try {
      localStorage.setItem(CAMPAIGN_INBOUND_CHARTS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    if (isFirebaseConfigured && db) {
      setDoc(
        doc(db, "app_settings", "campaign_charts_layout"),
        { inboundCharts: next, updatedAt: Date.now() },
        { merge: true }
      ).catch(() => {});
    }
    notifyCampaignUpdated();
  };

  const handleMoveInboundChart = (id: string, dir: "up" | "down") => {
    const idx = inboundChartLayout.findIndex((c) => c.id === id);
    if (idx === -1) return;
    const targetIdx = dir === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= inboundChartLayout.length) return;
    const copy = [...inboundChartLayout];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    persistInboundChartLayout(copy);
  };

  const handleDropInboundChart = (targetId: string) => {
    if (!draggedInboundChartId || draggedInboundChartId === targetId) {
      setDraggedInboundChartId(null);
      return;
    }
    const fromIdx = inboundChartLayout.findIndex((c) => c.id === draggedInboundChartId);
    const toIdx = inboundChartLayout.findIndex((c) => c.id === targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedInboundChartId(null);
      return;
    }
    const copy = [...inboundChartLayout];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    persistInboundChartLayout(copy);
    setDraggedInboundChartId(null);
  };

  const openKpiEditor = (key: string, defaultLabel: string, currentValue: number) => {
    setEditingKpi({ key, defaultLabel, currentValue });
    setTempKpiLabel(labelOverrides[key] ?? defaultLabel);
    setTempKpiValue(String(overrides[key] ?? currentValue));
  };

  const handleSaveKpiEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKpi) return;
    const parsedNum = Number(tempKpiValue.trim());
    if (tempKpiValue.trim() === "" || isNaN(parsedNum) || parsedNum < 0) return;

    const nextOverrides = { ...overrides, [editingKpi.key]: Math.round(parsedNum) };
    const nextLabels = { ...labelOverrides };
    const trimmedLabel = tempKpiLabel.trim();
    if (!trimmedLabel || trimmedLabel === editingKpi.defaultLabel) {
      delete nextLabels[editingKpi.key];
    } else {
      nextLabels[editingKpi.key] = trimmedLabel;
    }

    setOverrides(nextOverrides);
    setLabelOverrides(nextLabels);
    setEditingKpi(null);

    try {
      localStorage.setItem("ekms_admin_campaign_kpi_overrides_v1", JSON.stringify(nextOverrides));
      localStorage.setItem("ekms_admin_campaign_label_overrides_v1", JSON.stringify(nextLabels));
    } catch {}
    notifyCampaignUpdated();

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(
          doc(db, "app_settings", "admin_campaign_kpi_overrides"),
          { values: nextOverrides, labels: nextLabels, updatedAt: Date.now() },
          { merge: true }
        );
      } catch {}
    }
  };

  const handleResetKpiSingle = async (key: string) => {
    const nextOverrides = { ...overrides };
    const nextLabels = { ...labelOverrides };
    delete nextOverrides[key];
    delete nextLabels[key];
    setOverrides(nextOverrides);
    setLabelOverrides(nextLabels);
    setEditingKpi(null);

    try {
      localStorage.setItem("ekms_admin_campaign_kpi_overrides_v1", JSON.stringify(nextOverrides));
      localStorage.setItem("ekms_admin_campaign_label_overrides_v1", JSON.stringify(nextLabels));
    } catch {}
    notifyCampaignUpdated();

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(
          doc(db, "app_settings", "admin_campaign_kpi_overrides"),
          { values: nextOverrides, labels: nextLabels, updatedAt: Date.now() },
          { merge: true }
        );
      } catch {}
    }
  };

  const handleSaveChartText = (id: string) => {
    persistChartLayout(
      chartLayout.map((c) =>
        c.id === id
          ? {
              ...c,
              customTitle: tempChartTitle.trim() || undefined,
              customSubtitle: tempChartSubtitle.trim() || undefined,
            }
          : c
      )
    );
    setEditingChartId(null);
  };

  const renderPhsChart = (cfg: CampaignChartConfig) => {
    const commonProps = {
      records: filteredRecords,
      customTitle: cfg.customTitle,
      customSubtitle: cfg.customSubtitle,
    };
    switch (cfg.id) {
      case "gender_ratio":
        return <GenderRatioPie {...commonProps} />;
      case "checkup_interest":
        return <CheckupInterestPie {...commonProps} />;
      case "reasons_nlp":
        return <ReasonsDoughnut {...commonProps} />;
      case "healthcare_expenses":
        return <AnnualHealthcareExpenses {...commonProps} />;
      case "age_demographics":
        return <BeneficiaryAgeDemographics {...commonProps} />;
      case "previous_checkup":
        return <PreviousCheckupPie {...commonProps} />;
      case "past_visit_reason":
        return <PastVisitReasonPie {...commonProps} />;
      case "daily_calling_trend":
        return <DailyCallingTrend {...commonProps} />;
      case "agent_performance":
        return <AgentPerformance {...commonProps} />;
      case "hourly_call_patterns":
        return <HourlyCallPatterns {...commonProps} />;
      case "call_reattempts":
        return <CallReattemptsBar {...commonProps} />;
      case "weekly_calling_patterns":
        return <WeeklyCallingPatternsBar {...commonProps} />;
      case "agent_willingness_breakdown":
        return <AgentWillingnessBreakdownBar {...commonProps} />;
      default:
        return null;
    }
  };

  useEffect(() => {
    return subscribeHiddenCZentrixAgents(setHiddenAgentIds);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const CZ_CACHE_KEY = "ekms_czentrix_daily_cache_v1";

    const applyCz = (resolvedCz: any) => {
      if (cancelled || !resolvedCz) return;
      if (resolvedCz.status === "empty") {
        try {
          localStorage.removeItem(CZ_CACHE_KEY);
        } catch {}
        setCzData(resolvedCz);
        setCzDays([]);
        return;
      }
      setCzData((prev: any) => {
        if (prev?.sync_time && resolvedCz?.sync_time) {
          const prevTs = new Date(prev.sync_time).getTime();
          const nextTs = new Date(resolvedCz.sync_time).getTime();
          if (!isNaN(prevTs) && !isNaN(nextTs) && nextTs < prevTs) return prev;
        }
        return resolvedCz;
      });
      if (Array.isArray(resolvedCz.historical_days)) {
        setCzDays(resolvedCz.historical_days);
      }
    };

    try {
      const cachedRaw = localStorage.getItem(CZ_CACHE_KEY);
      if (cachedRaw) {
        applyCz(JSON.parse(cachedRaw));
      }
    } catch {}

    fetch(`/data/czentrix_daily_latest.json?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((czStatic) => applyCz(czStatic))
      .catch(() => {});

    fetch(`/api/czentrix/sync?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((czJson) => {
        if (czJson?.data) applyCz(czJson.data);
      })
      .catch(() => {});

    fetch(`/api/crm-czentrix?from=2026-08-24&to=&t=${Date.now()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((czCallsRes) => {
        if (!cancelled && Array.isArray(czCallsRes?.data?.calls)) {
          setCzCalls(czCallsRes.data.calls);
        }
      })
      .catch(() => {});

    fetchBeneficiaryRecords(false)
      .then((recs) => {
        if (!cancelled && Array.isArray(recs)) {
          setSurveyRecords(recs);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const isFiltered = Boolean(startDate || endDate);

  const filteredRecords = useMemo(() => {
    if (!isFiltered) return surveyRecords;
    return surveyRecords.filter((r) => {
      const dStr = getCachedRecordDate(r);
      if (!dStr) return false;
      if (startDate && dStr < startDate) return false;
      if (endDate && dStr > endDate) return false;
      return true;
    });
  }, [surveyRecords, isFiltered, startDate, endDate]);

  const totInbound = useMemo(() => {
    if (!czData && !czDays.length) return 900;
    const todayStr = new Date().toLocaleDateString("en-CA");
    const effectiveCzData = czData || { historical_days: czDays };
    const rawCallTotals = computeRawCallTotals({
      czData: effectiveCzData,
      startDate,
      endDate,
      todayStr,
    });
    const reconciledResult = computeReconciledAgents({
      czData: effectiveCzData,
      rawCallTotals,
      startDate,
      endDate,
      todayStr,
    });
    const kpi = computeCZentrixKpiMetrics({
      czData: effectiveCzData,
      czCalls,
      rawCallTotals,
      reconciledAgents: reconciledResult.agents,
      excludedAgentSet,
      startDate,
      endDate,
      todayStr,
    });
    return kpi.totInbound;
  }, [czData, czDays, czCalls, excludedAgentSet, startDate, endDate]);

  const dispensaryCallsFiltered = useMemo(() => {
    let sum = 0;
    Object.entries(DISPENSARY_DAILY_COUNTS).forEach(([dStr, c]) => {
      if (startDate && dStr < startDate) return;
      if (endDate && dStr > endDate) return;
      sum += c.calls;
    });
    return sum;
  }, [startDate, endDate]);

  const { phsAuto, inboundCounts, diseaseRaw, ageRaw } = useMemo(() => {
    const attemptedSet = new Set<string>();
    const connectedSet = new Set<string>();
    const answeredSet = new Set<string>();
    const confirmedSet = new Set<string>();

    let schemeInfo = 0;
    let ePehchan = 0;
    let navigation = 0;
    let doctorConsultation = 0;
    let certificate = 0;
    let referral = 0;
    let claimReimbursement = 0;
    const dCounts: Record<string, number> = {};
    let aBelow20 = 0;
    let a20 = 0;
    let a30 = 0;
    let a40 = 0;
    let a50 = 0;

    for (const r of filteredRecords) {
      const id = getUniqueBeneficiaryId(r);
      const callType = getCachedCallType(r);

      if (callType === "Outbound") {
        if (id) attemptedSet.add(id);
        if (isCachedStrictConnected(r) && id) connectedSet.add(id);
      }

      if ((isCachedStrictAnswered(r) || callType === "Inbound") && id) {
        answeredSet.add(id);
      }
      if (isCachedConfirmedBooking(r) && id) {
        confirmedSet.add(id);
      }

      const rawText = [
        r?.remarks,
        r?.reasonForNotAvailing,
        r?.normalizedReason,
        r?.rawRow ? Object.values(r.rawRow).join(" ") : "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (rawText.includes("fever") || rawText.includes("febrile")) {
        dCounts["Febrile Symptoms / Fever"] = (dCounts["Febrile Symptoms / Fever"] || 0) + 1;
      } else if (rawText.includes("gastric") || rawText.includes("acidity")) {
        dCounts["Gastric Discomfort & Acidity"] = (dCounts["Gastric Discomfort & Acidity"] || 0) + 1;
      } else if (rawText.includes("joint") || rawText.includes("back pain") || rawText.includes("leg pain") || rawText.includes("musculoskeletal")) {
        dCounts["Musculoskeletal / Joint Pain"] = (dCounts["Musculoskeletal / Joint Pain"] || 0) + 1;
      } else if (rawText.includes("hypertension") || rawText.includes("blood pressure")) {
        dCounts["Hypertension / Blood Pressure"] = (dCounts["Hypertension / Blood Pressure"] || 0) + 1;
      } else if (rawText.includes("diabetes") || rawText.includes("sugar")) {
        dCounts["Diabetes / Blood Sugar"] = (dCounts["Diabetes / Blood Sugar"] || 0) + 1;
      } else if (rawText.includes("skin") || rawText.includes("allergic") || rawText.includes("rash")) {
        dCounts["Skin Rash / Allergic Reaction"] = (dCounts["Skin Rash / Allergic Reaction"] || 0) + 1;
      } else if (rawText.includes("eye") || rawText.includes("ophthalmic")) {
        dCounts["Ophthalmic / Red Eye"] = (dCounts["Ophthalmic / Red Eye"] || 0) + 1;
      }

      if (callType === "Inbound") {
        if (rawText.includes("scheme") || rawText.includes("information") || rawText.includes("info")) {
          schemeInfo++;
        } else if (rawText.includes("pehchan") || rawText.includes("e-pehchan")) {
          ePehchan++;
        } else if (rawText.includes("navigation") || rawText.includes("nav")) {
          navigation++;
        } else if (rawText.includes("doctor") || rawText.includes("consult")) {
          doctorConsultation++;
        } else if (rawText.includes("certificate")) {
          certificate++;
        } else if (rawText.includes("referral") || rawText.includes("referal")) {
          referral++;
        } else if (rawText.includes("claim") || rawText.includes("reimburs")) {
          claimReimbursement++;
        }

        const age = extractValidAge(r);
        if (age !== null) {
          if (age < 20) aBelow20++;
          else if (age >= 20 && age < 30) a20++;
          else if (age >= 30 && age < 40) a30++;
          else if (age >= 40 && age < 50) a40++;
          else if (age >= 50) a50++;
        }
      }
    }

    const totalCallsCount = filteredRecords.length;
    const autoReached = totalCallsCount === 0 ? 0 : attemptedSet.size;
    const autoConnected = totalCallsCount === 0 ? 0 : connectedSet.size;
    const autoAnswered = totalCallsCount === 0 ? 0 : answeredSet.size;
    const autoBookings = totalCallsCount === 0 ? 0 : confirmedSet.size;
    const autoVisited = 0;

    const topEntries = Object.entries(dCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const dList = topEntries.map(([name, count]) => ({ name, count }));

    return {
      phsAuto: { autoReached, autoConnected, autoAnswered, autoBookings, autoVisited },
      inboundCounts: { schemeInfo, ePehchan, navigation, doctorConsultation, certificate, referral, claimReimbursement },
      diseaseRaw: dList,
      ageRaw: { aBelow20, a20, a30, a40, a50 },
    };
  }, [filteredRecords, isFiltered]);

  const reached = isFiltered ? phsAuto.autoReached : (overrides.phs_reached ?? phsAuto.autoReached);
  const connected = isFiltered ? phsAuto.autoConnected : (overrides.phs_connected ?? phsAuto.autoConnected);
  const answered = isFiltered ? phsAuto.autoAnswered : (overrides.phs_answered ?? phsAuto.autoAnswered);
  const bookings = isFiltered ? phsAuto.autoBookings : (overrides.phs_bookings ?? phsAuto.autoBookings);
  const visited = isFiltered ? phsAuto.autoVisited : (overrides.phs_visited ?? phsAuto.autoVisited);

  const pct = (num: number, den: number) =>
    den > 0 ? `${((num / den) * 100).toFixed(1)}%` : "0.0%";

  const phsCards = [
    {
      key: "phs_reached",
      defaultTitle: "Total IP Reached",
      title: labelOverrides.phs_reached ?? "Total IP Reached",
      value: reached,
      badge: reached > 0 ? "100%" : "0.0%",
      cardCls: "from-blue-50/75 to-white dark:from-blue-950/30 dark:to-slate-900 border-blue-200/80 dark:border-blue-900/50",
      titleCls: "text-blue-700 dark:text-blue-400",
      badgeCls: "bg-blue-100/90 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-800",
      color: "#2563eb",
    },
    {
      key: "phs_connected",
      defaultTitle: "Total IP Connected",
      title: labelOverrides.phs_connected ?? "Total IP Connected",
      value: connected,
      badge: pct(connected, reached),
      cardCls: "from-indigo-50/75 to-white dark:from-indigo-950/30 dark:to-slate-900 border-indigo-200/80 dark:border-indigo-900/50",
      titleCls: "text-indigo-700 dark:text-indigo-400",
      badgeCls: "bg-indigo-100/90 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800",
      color: "#4f46e5",
    },
    {
      key: "phs_answered",
      defaultTitle: "IP Answered",
      title: labelOverrides.phs_answered ?? "IP Answered",
      value: answered,
      badge: pct(answered, reached),
      cardCls: "from-teal-50/75 to-white dark:from-teal-950/30 dark:to-slate-900 border-teal-200/80 dark:border-teal-900/50",
      titleCls: "text-teal-700 dark:text-teal-400",
      badgeCls: "bg-teal-100/90 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 border-teal-200 dark:border-teal-800",
      color: "#0d9488",
    },
    {
      key: "phs_bookings",
      defaultTitle: "Confirmed Appointments",
      title:
        labelOverrides.phs_bookings && labelOverrides.phs_bookings !== "Confirmed Bookings"
          ? labelOverrides.phs_bookings
          : "Confirmed Appointments",
      value: bookings,
      badge: pct(bookings, reached),
      cardCls: "from-amber-50/75 to-white dark:from-amber-950/30 dark:to-slate-900 border-amber-200/80 dark:border-amber-900/50",
      titleCls: "text-amber-700 dark:text-amber-400",
      badgeCls: "bg-amber-100/90 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800",
      color: "#f59e0b",
    },
    {
      key: "phs_visited",
      defaultTitle: "Visited",
      title: labelOverrides.phs_visited ?? "Visited",
      value: visited,
      badge: pct(visited, bookings),
      cardCls: "from-emerald-50/75 to-white dark:from-emerald-950/30 dark:to-slate-900 border-emerald-200/80 dark:border-emerald-900/50 col-span-2 sm:col-span-1",
      titleCls: "text-emerald-700 dark:text-emerald-400",
      badgeCls: "bg-emerald-100/90 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800",
      color: "#10b981",
    },
  ];

  const phsFunnelChartData = phsCards.map((c) => ({
    stage: c.title.replace("Total ", ""),
    count: c.value,
    color: c.color,
  }));

  const appointmentCalls = isFiltered ? dispensaryCallsFiltered : (overrides.da_appointment_calls ?? dispensaryCallsFiltered);
  const otherCalls = Math.max(0, totInbound - appointmentCalls);

  const dispensaryBoxes = [
    {
      groupTitle: "Appointment & Clinical Services",
      containerCls: "border-emerald-200/80 dark:border-emerald-900/50 bg-gradient-to-br from-emerald-50/60 via-white to-teal-50/40 dark:from-emerald-950/25 dark:via-slate-900 dark:to-teal-950/15",
      dividerCls: "border-emerald-200/70 dark:border-emerald-900/50 divide-emerald-200/60 dark:divide-emerald-900/40",
      headKey: "da_appointment_calls",
      headDefaultTitle: "Total Appointment Calls",
      headTitleCls: "text-emerald-700 dark:text-emerald-400",
      headTitle: labelOverrides.da_appointment_calls ?? "Total Appointment Calls",
      headValue: appointmentCalls,
      subs: [
        { key: "da_doctor_consultation", defaultTitle: "Doctor Consultation", title: labelOverrides.da_doctor_consultation ?? "Doctor Consultation", value: overrides.da_doctor_consultation ?? inboundCounts.doctorConsultation, cls: "text-emerald-700 dark:text-emerald-400" },
        { key: "da_certificate", defaultTitle: "Certificate", title: labelOverrides.da_certificate ?? "Certificate", value: overrides.da_certificate ?? inboundCounts.certificate, cls: "text-emerald-700 dark:text-emerald-400" },
        { key: "da_referral", defaultTitle: "Referral", title: labelOverrides.da_referral ?? "Referral", value: overrides.da_referral ?? inboundCounts.referral, cls: "text-emerald-700 dark:text-emerald-400" },
        { key: "da_claim_reimbursement", defaultTitle: "Claim/Reimbursement", title: labelOverrides.da_claim_reimbursement ?? "Claim/Reimbursement", value: overrides.da_claim_reimbursement ?? inboundCounts.claimReimbursement, cls: "text-emerald-700 dark:text-emerald-400" },
      ],
    },
    {
      groupTitle: "Information & Support Calls",
      containerCls: "border-purple-200/80 dark:border-purple-900/50 bg-gradient-to-br from-purple-50/60 via-white to-fuchsia-50/40 dark:from-purple-950/25 dark:via-slate-900 dark:to-fuchsia-950/15",
      dividerCls: "border-purple-200/70 dark:border-purple-900/50 divide-purple-200/60 dark:divide-purple-900/40",
      headKey: "da_other_calls",
      headDefaultTitle: "Other Calls",
      headTitleCls: "text-purple-700 dark:text-purple-400",
      headTitle: labelOverrides.da_other_calls ?? "Other Calls",
      headValue: otherCalls,
      subs: [
        { key: "da_scheme_info", defaultTitle: "Scheme / Information", title: labelOverrides.da_scheme_info ?? "Scheme / Information", value: overrides.da_scheme_info ?? inboundCounts.schemeInfo, cls: "text-purple-700 dark:text-purple-400" },
        { key: "da_e_pehchan", defaultTitle: "e-Pehchan Card Calls", title: labelOverrides.da_e_pehchan ?? "e-Pehchan Card Calls", value: overrides.da_e_pehchan ?? inboundCounts.ePehchan, cls: "text-purple-700 dark:text-purple-400" },
        { key: "da_navigation", defaultTitle: "Navigation Calls", title: labelOverrides.da_navigation ?? "Navigation Calls", value: overrides.da_navigation ?? inboundCounts.navigation, cls: "text-purple-700 dark:text-purple-400" },
      ],
    },
  ];

  const diseaseColors = ["#0d9488", "#065fd4", "#f59e0b", "#7c3aed", "#ec4899"];
  const diseaseTotal =
    diseaseRaw.reduce((acc, item, idx) => {
      const ov = overrides[`disease_${idx + 1}`];
      return acc + (ov !== undefined ? ov : item.count);
    }, 0) || 1;
  const top5DiseaseData: DiseaseItem[] = diseaseRaw
    .map((item, idx) => {
      const key = `disease_${idx + 1}`;
      const count = overrides[key] !== undefined ? overrides[key] : item.count;
      const name = labelOverrides[key] ?? item.name;
      return {
        key,
        name,
        count,
        color: diseaseColors[idx % diseaseColors.length],
        pct: ((count / diseaseTotal) * 100).toFixed(1),
      };
    })
    .sort((a, b) => b.count - a.count)
    .map((item, idx) => ({
      ...item,
      color: diseaseColors[idx % diseaseColors.length],
    }));

  const ageBrackets = [
    { key: "age_below_20", defaultLabel: "Below 20", label: labelOverrides.age_below_20 ?? "Below 20", total: overrides.age_below_20 ?? ageRaw.aBelow20, color: "#ec4899" },
    { key: "age_20_30", defaultLabel: "20 - 30", label: labelOverrides.age_20_30 ?? "20 - 30", total: overrides.age_20_30 ?? ageRaw.a20, color: "#065fd4" },
    { key: "age_30_40", defaultLabel: "30 - 40", label: labelOverrides.age_30_40 ?? "30 - 40", total: overrides.age_30_40 ?? ageRaw.a30, color: "#0d9488" },
    { key: "age_40_50", defaultLabel: "40 - 50", label: labelOverrides.age_40_50 ?? "40 - 50", total: overrides.age_40_50 ?? ageRaw.a40, color: "#f59e0b" },
    { key: "age_50_plus", defaultLabel: "50+", label: labelOverrides.age_50_plus ?? "50+", total: overrides.age_50_plus ?? ageRaw.a50, color: "#7c3aed" },
  ];
  const ageTotal = ageBrackets.reduce((acc, b) => acc + b.total, 0);
  const ageChartData = ageBrackets.map((b) => ({
    group: b.label,
    "IP Count": b.total,
    color: b.color,
  }));

  const renderStatusBadge = (c: CampaignItem) => {
    const st = c.status || (c.active ? "active" : "completed");
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
          st === "active"
            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
            : st === "completed"
            ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800"
            : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
        }`}
      >
        {st === "active" ? "Active" : st === "completed" ? "Completed" : "Inactive"}
      </span>
    );
  };

  const renderSurveyChartsSection = (campaignScopeKey: string) => (
    <>
      <div className="grid grid-cols-12 gap-4">
        {chartLayout
          .filter(
            (cfg) =>
              !cfg.deleted &&
              (isEditorMode || cfg.visible !== false) &&
              (!isDashboardView || !DASHBOARD_EXCLUDED_CHART_IDS.has(cfg.id))
          )
          .map((cfg, idx, arr) => {
            const isFirst = idx === 0;
            const isLast = idx === arr.length - 1;
            const scopedId = `${campaignScopeKey}_${cfg.id}`;
            const isEditingThis = editingChartId === scopedId;

            return (
              <div
                key={scopedId}
                draggable={isEditorMode}
                onDragStart={() => setDraggedChartId(cfg.id)}
                onDragOver={(e) => {
                  if (isEditorMode) e.preventDefault();
                }}
                onDrop={() => handleDropChart(cfg.id)}
                className={`${getCampaignSpanClass(cfg.colSpan)} min-w-0 flex flex-col ${
                  isEditorMode
                    ? !cfg.visible
                      ? "rounded-2xl p-1.5 border-2 border-dashed border-rose-300 dark:border-rose-800 bg-rose-50/20 dark:bg-rose-950/20 opacity-60 hover:opacity-100"
                      : "rounded-2xl p-1.5 border border-dashed border-slate-300 dark:border-slate-700"
                    : ""
                }`}
              >
                {isEditorMode && (
                  <div
                    className={`mb-1.5 px-2.5 py-1 rounded-xl bg-white/95 dark:bg-[#0f172a]/95 border shadow-2xs flex items-center justify-between gap-2 text-xs ${
                      !cfg.visible
                        ? "border-rose-300 dark:border-rose-900 bg-rose-50/40"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div
                        className="p-1 rounded text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing"
                        title="Drag to reorder"
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleMoveChart(cfg.id, "up")}
                        disabled={isFirst}
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-25 cursor-pointer"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveChart(cfg.id, "down")}
                        disabled={isLast}
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-25 cursor-pointer"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <span className="font-bold text-[11px] text-slate-800 dark:text-slate-200 truncate max-w-[140px] sm:max-w-[220px]">
                        {cfg.customTitle || cfg.defaultTitle}
                      </span>
                      {!cfg.visible && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-900 shrink-0">
                          Hidden
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-0.5 text-[9px] font-bold">
                        {(
                          [
                            { span: 4, label: "1/3" },
                            { span: 6, label: "1/2" },
                            { span: 8, label: "2/3" },
                            { span: 12, label: "Full" },
                          ] as { span: CampaignChartSpan; label: string }[]
                        ).map((s) => (
                          <button
                            key={s.span}
                            type="button"
                            onClick={() => handleChartSpanChange(cfg.id, s.span)}
                            className={`px-1.5 py-0.5 rounded cursor-pointer transition-colors ${
                              cfg.colSpan === s.span
                                ? "bg-[#065fd4] text-white shadow-2xs"
                                : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingChartId(isEditingThis ? null : scopedId);
                          setTempChartTitle(cfg.customTitle || cfg.defaultTitle);
                          setTempChartSubtitle(cfg.customSubtitle || "");
                        }}
                        className={`p-1 rounded border transition-colors cursor-pointer ${
                          isEditingThis
                            ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800"
                            : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                        title="Edit Chart Title & Subtitle"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleChartVisibility(cfg.id)}
                        className={`p-1 rounded border transition-colors cursor-pointer ${
                          cfg.visible
                            ? "border-transparent text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                            : "border-rose-200 bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:border-rose-900"
                        }`}
                        title={cfg.visible ? "Hide Chart" : "Show Chart"}
                      >
                        {cfg.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteChart(cfg.id)}
                        className="p-1 rounded border border-transparent text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                        title="Delete Chart"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}

                {isEditorMode && isEditingThis && (
                  <div className="mb-2 p-3 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-[#065fd4]/30 shadow-md space-y-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                        Chart Title:
                      </label>
                      <input
                        type="text"
                        value={tempChartTitle}
                        onChange={(e) => setTempChartTitle(e.target.value)}
                        placeholder={cfg.defaultTitle}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                        autoFocus
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingChartId(null)}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveChartText(cfg.id)}
                        className="px-3.5 py-1 rounded-lg text-xs font-bold bg-[#065fd4] text-white hover:bg-blue-700 shadow-xs cursor-pointer flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" />
                        <span>Save Text</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex-1 flex flex-col h-[480px] [&>*]:!h-full [&>*]:!min-h-0 [&>*]:!max-h-none">
                  {renderPhsChart(cfg)}
                </div>
              </div>
            );
          })}
      </div>

      {/* Deleted Charts Section (Edit Mode only) */}
      {isEditorMode && chartLayout.some((c) => c.deleted) && (
        <div className="rounded-2xl p-4 border-2 border-dashed border-rose-300 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
              <Trash2 className="w-4 h-4" />
              <span>Deleted Charts ({chartLayout.filter((c) => c.deleted).length})</span>
            </div>
            <button
              type="button"
              onClick={() =>
                persistChartLayout(chartLayout.map((c) => ({ ...c, deleted: false, visible: true })))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restore All</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {chartLayout
              .filter((c) => c.deleted)
              .map((c) => (
                <div
                  key={`deleted_${campaignScopeKey}_${c.id}`}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 text-xs shadow-2xs"
                >
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {c.customTitle || c.defaultTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRestoreChart(c.id)}
                    className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] cursor-pointer"
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePermanentDeleteChart(c.id)}
                    className="px-2 py-0.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] cursor-pointer"
                  >
                    Delete Forever
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}
    </>
  );

  return (
    <div className={isDashboardView ? "space-y-6" : "space-y-8"}>
      {campaigns.map((camp, index) => {
        const isPhs = camp.builtInKey === "phs" || camp.name.toLowerCase().includes("preventive health screening");
        const isDispensary = camp.builtInKey === "dispensary" || camp.name.toLowerCase().includes("dispensary");
        const isHrp = camp.builtInKey === "hrp" || camp.name.toLowerCase().includes("high-risk pregnancy") || camp.name.toLowerCase().includes("hrp campaign");
        const isLucknow = camp.builtInKey === "lucknow_checkup" || camp.name.toLowerCase().includes("lucknow") || camp.name.toLowerCase().includes("health check-up follow-up");
        const isInbound = camp.type === "inbound";

        return (
          <React.Fragment key={camp.id}>
            {/* Prominent Divider Line & Campaign Name Pill above every campaign (on /campaign) */}
            {!isDashboardView && (
              <div className="relative flex items-center justify-center py-2">
                <div className="w-full border-t-2 border-dashed border-slate-300 dark:border-slate-700" />
                <span
                  className={`absolute px-4 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider border shadow-xs ${
                    isInbound
                      ? "bg-teal-50 text-teal-700 border-teal-300 dark:bg-teal-950 dark:text-teal-300 dark:border-teal-800"
                      : "bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800"
                  }`}
                >
                  {camp.name}
                </span>
              </div>
            )}

            <div
              className={`rounded-3xl border-2 shadow-md bg-white/90 dark:bg-slate-900/80 ${
                isDashboardView ? "p-3 sm:p-3.5 space-y-2" : "p-5 sm:p-6 space-y-5"
              } ${
                isInbound
                  ? "border-teal-200/90 dark:border-teal-900/70 border-l-4 border-l-teal-500"
                  : "border-blue-200/90 dark:border-blue-900/70 border-l-4 border-l-blue-600"
              }`}
            >
              {/* Campaign Section Header */}
              <div className={`flex flex-wrap items-center justify-between gap-2 ${isDashboardView ? "pb-1.5" : "pb-3"} border-b-2 border-slate-200/80 dark:border-slate-800`}>
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-xl border shadow-2xs ${
                      camp.type === "inbound"
                        ? "bg-teal-100 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 border-teal-200/80 dark:border-teal-800"
                        : "bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-800"
                    }`}
                  >
                    {camp.type === "inbound" ? (
                      <PhoneIncoming className="w-4 h-4" />
                    ) : (
                      <PhoneOutgoing className="w-4 h-4" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                      {camp.name}
                    </h2>
                    {!isDashboardView && (
                      <>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            camp.type === "inbound"
                              ? "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800"
                              : "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800"
                          }`}
                        >
                          {camp.type === "inbound" ? "Inbound Campaign" : "Outbound Campaign"}
                        </span>
                        {renderStatusBadge(camp)}
                      </>
                    )}
                  </div>
                </div>
              </div>

            {/* CAMPAIGN 1: PREVENTIVE HEALTH SCREENING (OUTBOUND) */}
            {isPhs && (
              <div className="space-y-4">
                <div
                  className={`grid gap-3.5 ${
                    isDashboardView
                      ? "grid-cols-1 sm:grid-cols-3"
                      : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
                  }`}
                >
                  {phsCards
                    .filter((card) =>
                      isDashboardView ? card.key !== "phs_reached" && card.key !== "phs_connected" : true
                    )
                    .map((card) => {
                      const displayTitle =
                        isDashboardView && card.key === "phs_answered" && !labelOverrides.phs_answered
                          ? "Total IP Connected"
                          : card.title;
                      const displayBadge = isDashboardView
                        ? card.key === "phs_answered"
                          ? answered > 0
                            ? "100%"
                            : "0.0%"
                          : card.key === "phs_bookings"
                          ? pct(bookings, answered)
                          : card.key === "phs_visited"
                          ? pct(visited, answered)
                          : card.badge
                        : card.badge;
                      return (
                    <div
                      key={card.key}
                      className={`bg-gradient-to-br ${card.cardCls} border rounded-2xl ${
                        isDashboardView ? "p-4 sm:p-4.5 gap-2.5" : "p-4 sm:p-5 gap-3"
                      } hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between shadow-2xs ${
                        isEditorMode ? "ring-1 ring-dashed ring-[#065fd4]/40" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className={`text-[10.5px] font-extrabold uppercase tracking-wider truncate ${card.titleCls}`}>
                          {displayTitle}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md font-mono border ${card.badgeCls}`}>
                            {displayBadge}
                          </span>
                          {isEditorMode && (
                            <button
                              type="button"
                              onClick={() => openKpiEditor(card.key, displayTitle, card.value)}
                              className="p-1 rounded-md bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#065fd4] dark:text-indigo-400 hover:bg-blue-50 cursor-pointer"
                              title="Edit Card Name & Number"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className={`${isDashboardView ? "text-2xl sm:text-[26px]" : "text-2xl sm:text-[28px]"} font-black font-mono tracking-tight text-slate-900 dark:text-white leading-none`}>
                        {card.value.toLocaleString("en-IN")}
                      </div>
                    </div>
                      );
                    })}
                </div>

                {/* All Preventive Health Screening Survey Charts */}
                {renderSurveyChartsSection(camp.id)}
              </div>
            )}

            {/* CAMPAIGN 2: DISPENSARY APPOINTMENT CALLS (INBOUND) */}
            {isDispensary && (
              <div className={isDashboardView ? "space-y-2" : "space-y-4"}>
                <div className={`grid grid-cols-1 lg:grid-cols-2 ${isDashboardView ? "gap-2.5" : "gap-4"}`}>
                  {dispensaryBoxes.map((box) => {
                    const totalInboundDispensary = dispensaryBoxes.reduce((acc, b) => acc + b.headValue, 0);
                    const headPct = pct(box.headValue, totalInboundDispensary);
                    return (
                    <div
                      key={box.groupTitle}
                      className={`rounded-2xl border ${box.containerCls} ${
                        isDashboardView ? "p-2.5 sm:p-3 gap-1.5" : "p-5 sm:p-6 gap-4"
                      } shadow-xs hover:shadow-md transition-all flex flex-col justify-between ${
                        isEditorMode ? "ring-1 ring-dashed ring-[#065fd4]/40" : ""
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className={`text-[10px] font-black uppercase tracking-wider ${box.headTitleCls}`}>
                            {box.headTitle}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border bg-white/80 dark:bg-slate-900/70 ${box.headTitleCls} border-current/20`}>
                              {headPct}
                            </span>
                            {isEditorMode && (
                              <button
                                type="button"
                                onClick={() => openKpiEditor(box.headKey, box.headDefaultTitle, box.headValue)}
                                className="p-1 rounded-md bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#065fd4] dark:text-indigo-400 hover:bg-blue-50 cursor-pointer"
                                title="Edit Card Name & Number"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className={`${isDashboardView ? "text-xl sm:text-2xl" : "text-3xl sm:text-[38px]"} font-black font-mono tracking-tight text-slate-900 dark:text-white leading-none`}>
                          {box.headValue.toLocaleString("en-IN")}
                        </div>
                      </div>

                      <div className={`grid ${box.subs.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"} divide-x ${box.dividerCls} border-t ${isDashboardView ? "pt-1.5" : "pt-4"} gap-2`}>
                        {box.subs.map((sub, idx) => {
                          const subPct = pct(sub.value, box.headValue);
                          return (
                          <div key={sub.key} className={`flex flex-col justify-between gap-1.5 ${idx > 0 ? "pl-3 sm:pl-4" : ""}`}>
                            <div className="flex items-start justify-between gap-1">
                              <span className={`text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider leading-tight ${sub.cls}`}>
                                {sub.title}
                              </span>
                              {isEditorMode && (
                                <button
                                  type="button"
                                  onClick={() => openKpiEditor(sub.key, sub.defaultTitle, sub.value)}
                                  className="p-0.5 rounded bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#065fd4] dark:text-indigo-400 hover:bg-blue-50 shrink-0 cursor-pointer"
                                  title="Edit Name & Number"
                                >
                                  <Edit3 className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                            <div className="flex items-baseline gap-1.5 flex-wrap">
                              <span className="text-xl sm:text-2xl font-black font-mono tracking-tight text-slate-900 dark:text-white leading-none">
                                {sub.value.toLocaleString("en-IN")}
                              </span>
                              <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/80 ${sub.cls}`}>
                                {subPct}
                              </span>
                            </div>
                          </div>
                          );
                        })}
                      </div>
                    </div>
                    );
                  })}
                </div>

                {/* Dispensary Charts: Top 5 Diseases & IP Age Distribution */}
                <div className="grid grid-cols-12 gap-4">
                  {inboundChartLayout
                    .filter((cfg) => !cfg.deleted && (isEditorMode || cfg.visible !== false))
                    .map((cfg, idx, arr) => {
                      const isFirst = idx === 0;
                      const isLast = idx === arr.length - 1;
                      const isEditingThis = editingChartId === cfg.id;

                      return (
                        <div
                          key={cfg.id}
                          draggable={isEditorMode}
                          onDragStart={() => setDraggedInboundChartId(cfg.id)}
                          onDragOver={(e) => {
                            if (isEditorMode) e.preventDefault();
                          }}
                          onDrop={() => handleDropInboundChart(cfg.id)}
                          className={`${getCampaignSpanClass(cfg.colSpan)} min-w-0 flex flex-col ${
                            isEditorMode
                              ? !cfg.visible
                                ? "rounded-2xl p-1.5 border-2 border-dashed border-rose-300 dark:border-rose-800 bg-rose-50/20 dark:bg-rose-950/20 opacity-60 hover:opacity-100"
                                : "rounded-2xl p-1.5 border border-dashed border-slate-300 dark:border-slate-700"
                              : ""
                          }`}
                        >
                          {isEditorMode && (
                            <div
                              className={`mb-1.5 px-2.5 py-1 rounded-xl bg-white/95 dark:bg-[#0f172a]/95 border shadow-2xs flex items-center justify-between gap-2 text-xs ${
                                !cfg.visible
                                  ? "border-rose-300 dark:border-rose-900 bg-rose-50/40"
                                  : "border-slate-200 dark:border-slate-800"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <div className="p-1 rounded text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing" title="Drag to reorder">
                                  <GripVertical className="w-3.5 h-3.5" />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleMoveInboundChart(cfg.id, "up")}
                                  disabled={isFirst}
                                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-25 cursor-pointer"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMoveInboundChart(cfg.id, "down")}
                                  disabled={isLast}
                                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-25 cursor-pointer"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <span className="font-bold text-[11px] text-slate-800 dark:text-slate-200 truncate max-w-[140px] sm:max-w-[220px]">
                                  {cfg.customTitle || cfg.defaultTitle}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-0.5 text-[9px] font-bold">
                                  {([4, 6, 8, 12] as CampaignChartSpan[]).map((sp) => (
                                    <button
                                      key={sp}
                                      type="button"
                                      onClick={() =>
                                        persistInboundChartLayout(
                                          inboundChartLayout.map((c) => (c.id === cfg.id ? { ...c, colSpan: sp } : c))
                                        )
                                      }
                                      className={`px-1.5 py-0.5 rounded cursor-pointer ${
                                        cfg.colSpan === sp ? "bg-[#065fd4] text-white" : "text-slate-500"
                                      }`}
                                    >
                                      {sp === 4 ? "1/3" : sp === 6 ? "1/2" : sp === 8 ? "2/3" : "Full"}
                                    </button>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingChartId(isEditingThis ? null : cfg.id);
                                    setTempChartTitle(cfg.customTitle || cfg.defaultTitle);
                                    setTempChartSubtitle(cfg.customSubtitle || "");
                                  }}
                                  className="p-1 rounded border border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  title="Edit Chart Title & Subtitle"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    persistInboundChartLayout(
                                      inboundChartLayout.map((c) => (c.id === cfg.id ? { ...c, visible: !c.visible } : c))
                                    )
                                  }
                                  className={`p-1 rounded border cursor-pointer ${
                                    cfg.visible
                                      ? "border-transparent text-emerald-600 hover:bg-emerald-50"
                                      : "border-rose-200 bg-rose-50 text-rose-600"
                                  }`}
                                >
                                  {cfg.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    persistInboundChartLayout(
                                      inboundChartLayout.map((c) => (c.id === cfg.id ? { ...c, deleted: true } : c))
                                    )
                                  }
                                  className="p-1 rounded border border-transparent text-rose-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                  title="Delete Chart"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          )}

                          {isEditorMode && isEditingThis && (
                            <div className="mb-2 p-3 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-[#065fd4]/30 shadow-md space-y-2.5">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                  Chart Title:
                                </label>
                                <input
                                  type="text"
                                  value={tempChartTitle}
                                  onChange={(e) => setTempChartTitle(e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                                  autoFocus
                                />
                              </div>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingChartId(null)}
                                  className="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-500 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    persistInboundChartLayout(
                                      inboundChartLayout.map((c) =>
                                        c.id === cfg.id
                                          ? {
                                              ...c,
                                              customTitle: tempChartTitle.trim() || undefined,
                                              customSubtitle: tempChartSubtitle.trim() || undefined,
                                            }
                                          : c
                                      )
                                    );
                                    setEditingChartId(null);
                                  }}
                                  className="px-3.5 py-1 rounded-lg text-xs font-bold bg-[#065fd4] text-white cursor-pointer"
                                >
                                  Save Text
                                </button>
                              </div>
                            </div>
                          )}

                          {cfg.id === "top5_diseases" ? (
                            <div className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs h-full flex flex-col justify-between ${isDashboardView ? "p-3 space-y-1.5" : "p-5 space-y-3.5 min-h-[430px]"}`}>
                              <div className={`flex items-center justify-between gap-2 ${isDashboardView ? "pb-1" : "pb-2"} border-b border-slate-100 dark:border-slate-800`}>
                                <div className="flex items-center gap-2">
                                  <Activity className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                                    {cfg.customTitle || "Top 5 Diseases"}
                                  </h3>
                                </div>
                                <span className="text-[10px] font-bold uppercase text-teal-600 dark:text-teal-400">
                                  {cfg.customSubtitle || "Top 5 Share"}
                                </span>
                              </div>

                              <div className={`${isDashboardView ? "h-28 sm:h-[116px]" : "h-52 sm:h-56"} w-full bg-transparent`}>
                                <ResponsiveContainer width="100%" height="100%" debounce={80}>
                                  <BarChart data={top5DiseaseData} margin={{ top: 12, right: 16, left: -12, bottom: 4 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.18)" vertical={false} />
                                    <XAxis
                                      dataKey="name"
                                      stroke="#64748b"
                                      fontSize={10}
                                      tickLine={false}
                                      interval={0}
                                      tickFormatter={(v: any) => {
                                        const s = String(v ?? "");
                                        return s.length > 14 ? `${s.slice(0, 13)}…` : s;
                                      }}
                                    />
                                    <YAxis stroke="#64748b" fontSize={11} tickLine={false} />
                                    <Tooltip
                                      cursor={false}
                                      formatter={(val: any, _name: any, props: any) => [
                                        `${val} Cases (${props?.payload?.pct || 0}%)`,
                                        "Cases",
                                      ]}
                                      contentStyle={{
                                        borderRadius: "12px",
                                        border: "1px solid rgba(148,163,184,0.3)",
                                        backgroundColor: "rgba(255,255,255,0.96)",
                                        color: "#0f172a",
                                        fontSize: "12px",
                                        fontWeight: 700,
                                      }}
                                    />
                                    <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={48}>
                                      {top5DiseaseData.map((entry) => (
                                        <Cell key={entry.key} fill={entry.color} />
                                      ))}
                                    </Bar>
                                  </BarChart>
                                </ResponsiveContainer>
                              </div>

                              <div className={`flex flex-wrap items-center justify-center ${isDashboardView ? "gap-1 pt-1.5" : "gap-1.5 sm:gap-2 pt-2"} border-t border-slate-100 dark:border-slate-800`}>
                                {top5DiseaseData.map((item, dIdx) => (
                                  <div
                                    key={item.key}
                                    className={`flex items-center gap-1.5 rounded-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs ${isDashboardView ? "px-2 py-0.5 text-[10px]" : "px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs"}`}
                                  >
                                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">{item.name}</span>
                                    <span className="font-mono font-bold text-slate-900 dark:text-white px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] sm:text-[11px]">
                                      {item.count.toLocaleString("en-IN")}
                                    </span>
                                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-[10px] sm:text-[11px]">
                                      {item.pct}%
                                    </span>
                                    {isEditorMode && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openKpiEditor(item.key, diseaseRaw[dIdx]?.name || item.name, item.count)
                                        }
                                        className="p-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#065fd4] dark:text-indigo-400 hover:bg-blue-50 cursor-pointer"
                                        title="Edit Disease Name & Count"
                                      >
                                        <Edit3 className="w-2.5 h-2.5" />
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs h-full flex flex-col justify-between ${isDashboardView ? "p-3 space-y-1.5" : "p-5 space-y-3.5 min-h-[430px]"}`}>
                              <div className={`flex items-center justify-between gap-2 ${isDashboardView ? "pb-1" : "pb-2"} border-b border-slate-100 dark:border-slate-800`}>
                                <div className="flex items-center gap-2">
                                  <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                                    {cfg.customTitle || "IP Age Distribution"}
                                  </h3>
                                </div>
                                <span className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400">
                                  {cfg.customSubtitle || "Demographics"}
                                </span>
                              </div>

                              <div className={`${isDashboardView ? "h-28 sm:h-[116px]" : "h-52 sm:h-56"} w-full bg-transparent`}>
                                <ResponsiveContainer width="100%" height="100%" debounce={80}>
                                  <BarChart data={ageChartData} margin={{ top: 12, right: 16, left: -12, bottom: 4 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.18)" vertical={false} />
                                    <XAxis dataKey="group" stroke="#64748b" fontSize={11} tickLine={false} interval={0} />
                                    <YAxis stroke="#64748b" fontSize={11} tickLine={false} />
                                    <Tooltip
                                      cursor={false}
                                      formatter={(val: any) => [`${val} IPs`, "IP Count"]}
                                      contentStyle={{
                                        borderRadius: "12px",
                                        border: "1px solid rgba(148,163,184,0.3)",
                                        backgroundColor: "rgba(255,255,255,0.96)",
                                        color: "#0f172a",
                                        fontSize: "12px",
                                        fontWeight: 700,
                                      }}
                                    />
                                    <Bar dataKey="IP Count" radius={[8, 8, 0, 0]} maxBarSize={52}>
                                      {ageChartData.map((entry) => (
                                        <Cell key={entry.group} fill={entry.color} />
                                      ))}
                                    </Bar>
                                  </BarChart>
                                </ResponsiveContainer>
                              </div>

                              <div className={`flex flex-wrap items-center justify-center ${isDashboardView ? "gap-1 pt-1.5" : "gap-1.5 sm:gap-2 pt-2"} border-t border-slate-100 dark:border-slate-800`}>
                                {ageBrackets.map((b) => {
                                  const p = ageTotal > 0 ? ((b.total / ageTotal) * 100).toFixed(1) : "0.0";
                                  return (
                                    <div
                                      key={b.key}
                                      className={`flex items-center gap-1.5 rounded-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs ${isDashboardView ? "px-2 py-0.5 text-[10px]" : "px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs"}`}
                                    >
                                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: b.color }} />
                                      <span className="font-semibold text-slate-800 dark:text-slate-200">Age {b.label}</span>
                                      <span className="font-mono font-bold text-slate-900 dark:text-white px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] sm:text-[11px]">
                                        {b.total.toLocaleString("en-IN")}
                                      </span>
                                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-[10px] sm:text-[11px]">
                                        {p}%
                                      </span>
                                      {isEditorMode && (
                                        <button
                                          type="button"
                                          onClick={() => openKpiEditor(b.key, b.defaultLabel, b.total)}
                                          className="p-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#065fd4] dark:text-indigo-400 hover:bg-blue-50 cursor-pointer"
                                          title="Edit Age Label & IP Count"
                                        >
                                          <Edit3 className="w-2.5 h-2.5" />
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>

                {/* Deleted Inbound Charts (Edit Mode only) */}
                {isEditorMode && inboundChartLayout.some((c) => c.deleted) && (
                  <div className="rounded-2xl p-4 border-2 border-dashed border-rose-300 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/10 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-rose-700 dark:text-rose-300">
                      Deleted Inbound Charts ({inboundChartLayout.filter((c) => c.deleted).length})
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {inboundChartLayout
                        .filter((c) => c.deleted)
                        .map((c) => (
                          <button
                            key={`restore_in_${c.id}`}
                            type="button"
                            onClick={() =>
                              persistInboundChartLayout(
                                inboundChartLayout.map((x) => (x.id === c.id ? { ...x, deleted: false, visible: true } : x))
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                          >
                            Restore {c.customTitle || c.defaultTitle}
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* CAMPAIGN: HRP CAMPAIGN - HIGH-RISK PREGNANCY */}
            {isHrp && <HrpCampaignSection />}

            {/* CAMPAIGN: HEALTH CHECK-UP FOLLOW-UP CAMPAIGN - LUCKNOW */}
            {isLucknow && <LucknowCheckupCampaignSection />}

            {/* CUSTOM ADDED CAMPAIGN PLACEHOLDER CARD */}
            {!isPhs && !isDispensary && !isHrp && !isLucknow && (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Custom campaign configured ({camp.type === "inbound" ? "Inbound" : "Outbound"}). Metrics and charts will populate automatically once survey/telephony logs are linked to <span className="font-bold text-slate-700 dark:text-slate-200">{camp.name}</span>.
              </div>
            )}
            </div>
          </React.Fragment>
        );
      })}
      {/* Inline KPI Card Name & Number Editor Modal */}
      {editingKpi && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveKpiEdit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Edit KPI Card Name &amp; Number
              </h3>
              <button
                type="button"
                onClick={() => setEditingKpi(null)}
                className="text-xs font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Card Name
                </label>
                <input
                  type="text"
                  value={tempKpiLabel}
                  onChange={(e) => setTempKpiLabel(e.target.value)}
                  placeholder={editingKpi.defaultLabel}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Card Number
                </label>
                <input
                  type="number"
                  min={0}
                  value={tempKpiValue}
                  onChange={(e) => setTempKpiValue(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-black font-mono text-slate-900 dark:text-white"
                  autoFocus
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleResetKpiSingle(editingKpi.key)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
              >
                Reset to Auto
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingKpi(null)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
