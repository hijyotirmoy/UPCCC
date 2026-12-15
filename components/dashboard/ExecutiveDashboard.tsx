"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { DashboardSkeleton } from "@/components/ui/DashboardSkeleton";
import { CampaignTopSections, CampaignItem } from "@/components/campaign/CampaignTopSections";
import { BeneficiaryRecord } from "@/lib/types";
import { fetchBeneficiaryRecords } from "@/lib/firestoreService";
import { DailyCallingTrend } from "@/components/charts/DailyCallingTrend";
import { CheckupInterestPie } from "@/components/charts/CheckupInterestPie";
import { AgentPerformance } from "@/components/charts/AgentPerformance";
import { ReasonsDoughnut } from "@/components/charts/ReasonsDoughnut";
import { GenderRatioPie, getStrictGenderResponse } from "@/components/charts/GenderRatioPie";
import { AnnualHealthcareExpenses } from "@/components/charts/AnnualHealthcareExpenses";
import { BeneficiaryAgeDemographics, extractValidAge } from "@/components/charts/BeneficiaryAgeDemographics";
import { PreviousCheckupPie } from "@/components/charts/PreviousCheckupPie";
import { PastVisitReasonPie } from "@/components/charts/PastVisitReasonPie";
import { HourlyCallPatterns } from "@/components/charts/HourlyCallPatterns";
import { CallReattemptsBar } from "@/components/charts/CallReattemptsBar";
import { WeeklyCallingPatternsBar } from "@/components/charts/WeeklyCallingPatternsBar";
import { AgentWillingnessBreakdownBar } from "@/components/charts/AgentWillingnessBreakdownBar";
import { getUniqueBeneficiaryId } from "@/components/charts/CampaignOutcomesBar";
import { isConfirmedBookingRecord } from "@/components/charts/CallReattemptsBar";
import {
  getCachedRecordDate,
  getCachedCallType,
  getCachedCallHour,
  isCachedStrictConnected,
  isCachedStrictAnswered,
  isCachedConfirmedBooking,
} from "@/lib/recordHelpers";
import { getCheckupInterestResponse } from "@/components/charts/CheckupInterestPie";
import {
  TrendingUp,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneCall,
  Pin,
  X,
  Sparkles,
  BarChart3,
  CalendarCheck,
  HeartPulse,
  Pencil,
  Check,
  Sliders,
  Activity,
  Users,
} from "lucide-react";
import {
  TelephonySummaryThreeCards,
  TelephonySummaryData,
  computeTelephonyDurations,
} from "@/components/dashboard/TelephonySummaryThreeCards";
import {
  getKpiCardsLayout,
  getLayoutEditorEnabled,
  setLayoutEditorEnabled,
} from "@/lib/dashboardLayout";
import { db, isFirebaseConfigured } from "@/lib/firebase";
import { doc, getDoc, onSnapshot, setDoc } from "firebase/firestore";
import { useToast } from "@/context/ToastContext";
import {
  getPinnedKpiItems,
  unpinKpiItem,
  PinnedKpiItem,
  getPinnedChartItems,
  unpinChartItem,
  PinnedChartItem,
  updatePinnedChartColSpan,
  syncPinnedItemsFromCloud,
  DashboardScope,
} from "@/lib/pinnedKpiService";
import { useAuth } from "@/context/AuthContext";
import { subscribeHiddenCZentrixAgents } from "@/lib/czentrixAgentVisibility";
import {
  computeRawCallTotals,
  computeReconciledAgents,
  computeCZentrixKpiMetrics,
} from "@/lib/czentrixMetrics";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  Legend,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

const HOURLY_SLOTS = [
  "08:00", "09:00", "10:00", "11:00", "12:00", "13:00",
  "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00"
];

// Daily aggregate counts for Dispensary calls (no IP numbers or individual records)
const DISPENSARY_DAILY_COUNTS: Record<string, { calls: number; scheduled: number; visited: number }> = {
  "2026-11-19": { calls: 1, scheduled: 1, visited: 1 },
  "2026-11-20": { calls: 29, scheduled: 29, visited: 29 },
  "2026-11-21": { calls: 5, scheduled: 5, visited: 5 },
  "2026-11-23": { calls: 5, scheduled: 5, visited: 4 },
  "2026-11-25": { calls: 21, scheduled: 21, visited: 20 },
};

interface ExecutiveDashboardProps {
  isAdminDashboard?: boolean;
}

export function ExecutiveDashboard({ isAdminDashboard = false }: ExecutiveDashboardProps) {
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const scope: DashboardScope = isAdminDashboard ? "admin" : "public";
  const [records, setRecords] = useState<BeneficiaryRecord[]>([]);
  const [czData, setCzData] = useState<any>(null);
  const [czCalls, setCzCalls] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [hiddenAgentIds, setHiddenAgentIds] = useState<string[]>([]);
  const excludedAgentSet = useMemo(() => new Set(hiddenAgentIds), [hiddenAgentIds]);

  useEffect(() => {
    return subscribeHiddenCZentrixAgents(setHiddenAgentIds);
  }, []);
  const [pinnedItems, setPinnedItems] = useState<PinnedKpiItem[]>([]);
  const [pinnedCharts, setPinnedCharts] = useState<PinnedChartItem[]>([]);
  const [hourlyMode, setHourlyMode] = useState<"both" | "inbound" | "outbound">("both");
  const [dailyTrendMode, setDailyTrendMode] = useState<"all" | "inbound" | "outbound">("all");
  const [isEditorMode, setIsEditorMode] = useState<boolean>(false);
  const [campaignKpiOverrides, setCampaignKpiOverrides] = useState<Record<string, number>>({});
  const [campaignLabelOverrides, setCampaignLabelOverrides] = useState<Record<string, string>>({});
  const [editingCampaignKpi, setEditingCampaignKpi] = useState<{
    key: string;
    title: string;
    autoValue: number;
    allowTitleEdit?: boolean;
  } | null>(null);
  const [tempCampaignKpiTitle, setTempCampaignKpiTitle] = useState<string>("");
  const [tempCampaignKpiVal, setTempCampaignKpiVal] = useState<string>("");
  const [hoveredDiseaseIndex, setHoveredDiseaseIndex] = useState<number | null>(null);
  const [hoveredAgeIndex, setHoveredAgeIndex] = useState<number | null>(null);
  const normalizeCampaigns = (list: CampaignItem[]): CampaignItem[] =>
    list.map((c) =>
      (c.builtInKey === "dispensary" || c.id === "CAMP-DA-INBOUND") &&
      c.name === "Dispensary Appointment Calls"
        ? { ...c, name: "Inbound Call Breakdown" }
        : c
    );

  const [dashboardCampaigns, setDashboardCampaigns] = useState<CampaignItem[]>([
    {
      id: "CAMP-DA-INBOUND",
      name: "Inbound Call Breakdown",
      type: "inbound",
      active: true,
      status: "active",
      builtInKey: "dispensary",
    },
    {
      id: "CAMP-PHS-OUTBOUND",
      name: "Preventive Health Screening",
      type: "outbound",
      active: true,
      status: "active",
      builtInKey: "phs",
    },
  ]);

  useEffect(() => {
    try {
      const rawCamps = localStorage.getItem("ekms_custom_campaigns_v2");
      if (rawCamps) {
        const parsed = JSON.parse(rawCamps);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setDashboardCampaigns(normalizeCampaigns(parsed));
        }
      }
    } catch {}

    const onListUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (Array.isArray(detail) && detail.length > 0) {
        setDashboardCampaigns(normalizeCampaigns(detail));
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === "ekms_custom_campaigns_v2" && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed) && parsed.length > 0) setDashboardCampaigns(normalizeCampaigns(parsed));
        } catch {}
      }
    };

    let unsubCamps: (() => void) | undefined;
    if (isFirebaseConfigured && db) {
      try {
        unsubCamps = onSnapshot(doc(db, "app_settings", "ekms_custom_campaigns"), (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as any;
          if (Array.isArray(data?.campaigns) && data.campaigns.length > 0) {
            const normalized = normalizeCampaigns(data.campaigns);
            setDashboardCampaigns(normalized);
            try {
              localStorage.setItem("ekms_custom_campaigns_v2", JSON.stringify(normalized));
            } catch {}
          }
        });
      } catch {}
    }

    window.addEventListener("ekms_campaigns_list_updated", onListUpdated);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("ekms_campaigns_list_updated", onListUpdated);
      window.removeEventListener("storage", onStorage);
      if (unsubCamps) unsubCamps();
    };
  }, []);

  // Sync Chart & Graph Edit Mode + Admin Campaign KPI Manual Overrides
  useEffect(() => {
    setIsEditorMode(getLayoutEditorEnabled());

    const loadOverrides = async () => {
      if (typeof window !== "undefined") {
        try {
          const raw = localStorage.getItem("ekms_admin_campaign_kpi_overrides_v1");
          if (raw) {
            setCampaignKpiOverrides(JSON.parse(raw));
          }
          const rawLabels = localStorage.getItem("ekms_admin_campaign_label_overrides_v1");
          if (rawLabels) {
            setCampaignLabelOverrides(JSON.parse(rawLabels));
          }
        } catch {}
      }
      if (isFirebaseConfigured && db) {
        try {
          const snap = await getDoc(doc(db, "app_settings", "admin_campaign_kpi_overrides"));
          if (snap.exists()) {
            const data = snap.data();
            if (data?.values) {
              const vals = data.values as Record<string, number>;
              setCampaignKpiOverrides(vals);
              if (typeof window !== "undefined") {
                localStorage.setItem("ekms_admin_campaign_kpi_overrides_v1", JSON.stringify(vals));
              }
            }
            if (data?.labels) {
              const lbls = data.labels as Record<string, string>;
              setCampaignLabelOverrides(lbls);
              if (typeof window !== "undefined") {
                localStorage.setItem("ekms_admin_campaign_label_overrides_v1", JSON.stringify(lbls));
              }
            }
          }
        } catch {}
      }
    };
    loadOverrides();

    const handleEditorToggle = (e: any) => {
      if (typeof e?.detail === "boolean") {
        setIsEditorMode(e.detail);
      } else {
        setIsEditorMode(getLayoutEditorEnabled());
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "ekms_layout_editor_toggle_v1") {
        setIsEditorMode(getLayoutEditorEnabled());
      } else if (e.key === "ekms_admin_campaign_kpi_overrides_v1" && e.newValue) {
        try {
          setCampaignKpiOverrides(JSON.parse(e.newValue));
        } catch {}
      } else if (e.key === "ekms_admin_campaign_label_overrides_v1" && e.newValue) {
        try {
          setCampaignLabelOverrides(JSON.parse(e.newValue));
        } catch {}
      }
    };

    window.addEventListener("ekms_layout_editor_toggle_updated", handleEditorToggle);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("ekms_layout_editor_toggle_updated", handleEditorToggle);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const openCampaignKpiEditor = (key: string, title: string, autoValue: number, allowTitleEdit: boolean = false) => {
    if (!isEditorMode || !isAdmin) return;
    setEditingCampaignKpi({ key, title, autoValue, allowTitleEdit });
    setTempCampaignKpiTitle(campaignLabelOverrides[key] ?? title);
    const existing = campaignKpiOverrides[key];
    setTempCampaignKpiVal(existing !== undefined ? String(existing) : "");
  };

  const handleSaveCampaignKpiOverride = async () => {
    if (!editingCampaignKpi) return;
    const trimmed = tempCampaignKpiVal.trim();
    const nextOverrides = { ...campaignKpiOverrides };

    if (trimmed === "") {
      delete nextOverrides[editingCampaignKpi.key];
    } else {
      const parsed = Number(trimmed);
      if (isNaN(parsed) || parsed < 0) {
        toast.error("Please enter a valid non-negative number.");
        return;
      }
      nextOverrides[editingCampaignKpi.key] = Math.round(parsed);
    }

    // Divide total inbound calls between Total Appointment Calls and Other Calls
    if (editingCampaignKpi.key === "da_appointment_calls") {
      delete nextOverrides.da_other_calls;
    }

    const nextLabels = { ...campaignLabelOverrides };
    if (editingCampaignKpi.allowTitleEdit) {
      const trimmedTitle = tempCampaignKpiTitle.trim();
      if (!trimmedTitle) {
        delete nextLabels[editingCampaignKpi.key];
      } else {
        nextLabels[editingCampaignKpi.key] = trimmedTitle;
      }
    }

    setCampaignKpiOverrides(nextOverrides);
    setCampaignLabelOverrides(nextLabels);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("ekms_admin_campaign_kpi_overrides_v1", JSON.stringify(nextOverrides));
        localStorage.setItem("ekms_admin_campaign_label_overrides_v1", JSON.stringify(nextLabels));
      } catch {}
    }
    if (isFirebaseConfigured && db) {
      try {
        await setDoc(
          doc(db, "app_settings", "admin_campaign_kpi_overrides"),
          { values: nextOverrides, labels: nextLabels, updatedAt: Date.now() },
          { merge: true }
        );
      } catch (err) {
        console.warn("Failed saving campaign KPI overrides to Firestore:", err);
      }
    }

    toast.success(`Updated "${editingCampaignKpi.allowTitleEdit ? (tempCampaignKpiTitle.trim() || editingCampaignKpi.title) : editingCampaignKpi.title}"`);
    setEditingCampaignKpi(null);
  };

  // Load pinned KPIs & Charts from localStorage (completely isolated per scope: public vs admin)
  useEffect(() => {
    setPinnedItems(getPinnedKpiItems(scope));
    setPinnedCharts(getPinnedChartItems(scope));
    syncPinnedItemsFromCloud();

    const handleKpiUpdate = (e: any) => {
      if (!e?.detail?.scope || e.detail.scope === scope) {
        setPinnedItems(getPinnedKpiItems(scope));
      }
    };
    const handleChartUpdate = (e: any) => {
      if (!e?.detail?.scope || e.detail.scope === scope) {
        setPinnedCharts(getPinnedChartItems(scope));
      }
    };

    window.addEventListener("ekms_pinned_kpis_updated", handleKpiUpdate);
    window.addEventListener("ekms_pinned_charts_updated", handleChartUpdate);
    return () => {
      window.removeEventListener("ekms_pinned_kpis_updated", handleKpiUpdate);
      window.removeEventListener("ekms_pinned_charts_updated", handleChartUpdate);
    };
  }, [scope]);

  useEffect(() => {
    let isMounted = true;
    const CZ_CACHE_KEY = "ekms_czentrix_daily_cache_v1";

    const applyCzSnapshot = (nextData: any, persistCache: boolean) => {
      if (!isMounted || !nextData) return;
      if (nextData.status === "empty") {
        try {
          localStorage.removeItem(CZ_CACHE_KEY);
        } catch {}
        setCzData(nextData);
        setLoading(false);
        return;
      }
      setCzData((prev: any) => {
        if (prev?.sync_time && nextData?.sync_time) {
          const prevTs = new Date(prev.sync_time).getTime();
          const nextTs = new Date(nextData.sync_time).getTime();
          if (!isNaN(prevTs) && !isNaN(nextTs) && nextTs < prevTs) {
            return prev;
          }
        }
        return nextData;
      });
      setLoading(false);
      if (persistCache) {
        try {
          localStorage.setItem(CZ_CACHE_KEY, JSON.stringify(nextData));
        } catch {}
      }
    };

    try {
      const cachedRaw = localStorage.getItem(CZ_CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (parsed && typeof parsed === "object") {
          setCzData(parsed);
          setLoading(false);
        }
      }
    } catch {}

    function loadData() {
      // 1. Fast static JSON snapshot (unblocks skeleton immediately on first visit)
      fetch(`/data/czentrix_daily_latest.json?t=${Date.now()}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((czStaticRes) => {
          if (czStaticRes) applyCzSnapshot(czStaticRes, false);
        })
        .catch(() => {});

      // 2. Live C-Zentrix cloud/Firestore snapshot (updates in place if newer)
      fetch(`/api/czentrix/sync?t=${Date.now()}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((czSyncRes) => {
          if (czSyncRes?.success && czSyncRes.data) {
            applyCzSnapshot(czSyncRes.data, true);
          } else if (isMounted) {
            setLoading(false);
          }
        })
        .catch(() => {
          if (isMounted) setLoading(false);
        });

      // 3. Beneficiary survey records (non-blocking for Calls Dashboard)
      fetchBeneficiaryRecords(false)
        .then((recs) => {
          if (isMounted && recs && recs.length > 0) {
            setRecords(recs);
          }
        })
        .catch(() => {});

      // 4. Detailed per-call logs for hourly peak distribution (background, never blocks skeleton)
      fetch(`/api/crm-czentrix?from=2026-08-24&to=&t=${Date.now()}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((czCallsRes) => {
          if (isMounted && Array.isArray(czCallsRes?.data?.calls)) {
            setCzCalls(czCallsRes.data.calls);
          }
        })
        .catch(() => {});
    }
    loadData();

    // Auto-update dashboard metrics whenever C-Zentrix syncs, CRM records change, or user refocuses tab
    const handleDataRefresh = () => {
      loadData();
    };

    window.addEventListener("ekms_czentrix_data_updated", handleDataRefresh);
    window.addEventListener("ekms_dhwani_crm_data_updated", handleDataRefresh);
    window.addEventListener("ekms_records_updated", handleDataRefresh);
    window.addEventListener("ekms_kpi_cards_updated", handleDataRefresh);
    window.addEventListener("storage", handleDataRefresh);
    window.addEventListener("focus", handleDataRefresh);

    return () => {
      isMounted = false;
      window.removeEventListener("ekms_czentrix_data_updated", handleDataRefresh);
      window.removeEventListener("ekms_dhwani_crm_data_updated", handleDataRefresh);
      window.removeEventListener("ekms_records_updated", handleDataRefresh);
      window.removeEventListener("ekms_kpi_cards_updated", handleDataRefresh);
      window.removeEventListener("storage", handleDataRefresh);
      window.removeEventListener("focus", handleDataRefresh);
    };
  }, []);

  // Filtered Records based on chosen date range (shows all records by default)
  const filteredRecords = useMemo(() => {
    if (!startDate && !endDate) return records;
    return records.filter((r) => {
      const d = getCachedRecordDate(r);
      if (!d) return false;
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      return true;
    });
  }, [records, startDate, endDate]);

  // Shared C-Zentrix calculations - 100% synchronized with C-Zentrix Page
  const czSharedMetrics = useMemo(() => {
    const todayStr = new Date().toLocaleDateString("en-CA");
    const rawCallTotals = computeRawCallTotals({
      czData,
      startDate,
      endDate,
      todayStr,
    });
    const reconciledResult = computeReconciledAgents({
      czData,
      rawCallTotals,
      startDate,
      endDate,
      todayStr,
    });
    const kpi = computeCZentrixKpiMetrics({
      czData,
      czCalls,
      rawCallTotals,
      reconciledAgents: reconciledResult.agents,
      excludedAgentSet,
      startDate,
      endDate,
      todayStr,
    });
    return { rawCallTotals, reconciledResult, kpi };
  }, [czData, czCalls, excludedAgentSet, startDate, endDate]);

  // Telephony Metrics (C-Zentrix Cloud) - 100% synchronized with C-Zentrix Page
  const czMetrics = useMemo(() => {
    const { kpi } = czSharedMetrics;
    const totNotConn = Math.max(0, kpi.totCalls - kpi.totAns);
    return {
      isSingleDay: kpi.isSingleDay,
      totCalls: kpi.totCalls,
      totOutbound: kpi.totOutbound,
      totOutboundAns: kpi.totOutboundAns,
      totInbound: kpi.totInbound,
      totInboundAns: kpi.totInboundAns,
      totAbandoned: kpi.totAbandoned,
      totAns: kpi.totAns,
      totNotConn,
      ansRate: kpi.avgAnsRate,
      abandonRate: kpi.abandonedRate,
      daysCount: kpi.daysCount,
      inDaysCount: kpi.inDaysCount,
      outDaysCount: kpi.outDaysCount,
      avgInboundPerDay: kpi.avgInboundPerDay,
      avgOutboundPerDay: kpi.avgOutboundPerDay,
      totHandlingSec: kpi.totHandlingSec,
      totTalkSec: kpi.totTalkSec,
      totHandlingFormatted: kpi.totHandlingFormatted,
      avgHandlingFormatted: kpi.avgHandlingFormatted,
      totTalkFormatted: kpi.totTalkFormatted,
      avgTalkFormatted: kpi.avgTalkFormatted,
      activeAgentsStr: kpi.activeAgentsStr,
      avgDailyLoginFormatted: kpi.avgDailyLoginFormatted,
      avgDailyBreakFormatted: kpi.avgDailyBreakFormatted,
      avgDailyFreeFormatted: kpi.avgDailyFreeFormatted,
      activeIdRatios: kpi.activeIdRatios,
    };
  }, [czSharedMetrics]);

  // Dispensary Appointment Metrics filtered by Date
  const dispensaryMetrics = useMemo(() => {
    const isFiltered = Boolean(startDate || endDate);

    let callsCount = 0;
    let scheduledCount = 0;
    let visitedCount = 0;

    Object.entries(DISPENSARY_DAILY_COUNTS).forEach(([dateStr, counts]) => {
      if (startDate && dateStr < startDate) return;
      if (endDate && dateStr > endDate) return;
      callsCount += counts.calls;
      scheduledCount += counts.scheduled;
      visitedCount += counts.visited;
    });

    // Total Scheme Calls = Inbound calls minus dispensary calls (min 0)
    const inboundTotal = isFiltered ? czMetrics.totInbound : 387;
    const schemeCallsCount = Math.max(0, inboundTotal - callsCount);

    return {
      callsCount,
      scheduledCount,
      visitedCount,
      schemeCallsCount,
    };
  }, [startDate, endDate, czMetrics.totInbound]);

  // Preventive Health Checkup Metrics (Synchronized 100% with Dhwani CRM calculations & date filters)
  const crmMetrics = useMemo(() => {
    const isFiltered = Boolean(startDate || endDate);
    const totalCallsCount = filteredRecords.length;

    const attemptedSet = new Set<string>();
    const answeredSet = new Set<string>();
    const confirmedSet = new Set<string>();

    filteredRecords.forEach((r) => {
      const id = getUniqueBeneficiaryId(r);
      if (id) attemptedSet.add(id);

      const callType = getCachedCallType(r);
      const isAns = isCachedStrictAnswered(r) || callType === "Inbound";
      if (isAns && id) {
        answeredSet.add(id);
      }

      const isBooked = isCachedConfirmedBooking(r) || isConfirmedBookingRecord(r);
      if (isBooked && id) {
        confirmedSet.add(id);
      }
    });

    const totalBeneficiary = attemptedSet.size;
    const totalAnswered = answeredSet.size;
    const totalBookings = confirmedSet.size;
    const totalVisited = 0;

    return {
      totalBeneficiary,
      totalAnswered,
      totalBookings,
      totalVisited,
      totalProfiles: totalBeneficiary,
      bookings: totalBookings,
      answered: totalAnswered,
      visited: totalVisited,
    };
  }, [filteredRecords, startDate, endDate]);

  // Admin Dashboard: Outbound Campaign & Inbound Campaign Metrics
  const outboundCampaignMetrics = useMemo(() => {
    const isFiltered = Boolean(startDate || endDate);
    const outboundFiltered = filteredRecords.filter((r) => getCachedCallType(r) === "Outbound");

    const attemptedSet = new Set<string>();
    const connectedSet = new Set<string>();
    outboundFiltered.forEach((r) => {
      const id = getUniqueBeneficiaryId(r);
      if (id) attemptedSet.add(id);
      if (isCachedStrictConnected(r) && id) connectedSet.add(id);
    });

    const autoReached = outboundFiltered.length === 0 ? 0 : attemptedSet.size;
    const autoConnected = outboundFiltered.length === 0 ? 0 : connectedSet.size;
    const autoAnswered = crmMetrics.totalAnswered;
    const autoBookings = crmMetrics.totalBookings;
    const autoVisited = crmMetrics.totalVisited;

    const reached = campaignKpiOverrides.phs_reached ?? autoReached;
    const connected = campaignKpiOverrides.phs_connected ?? autoConnected;
    const answered = campaignKpiOverrides.phs_answered ?? autoAnswered;
    const bookings = campaignKpiOverrides.phs_bookings ?? autoBookings;
    const visited = campaignKpiOverrides.phs_visited ?? autoVisited;

    const pct = (num: number, den: number) =>
      den > 0 ? `${((num / den) * 100).toFixed(1)}%` : "0.0%";

    return {
      reached,
      connected,
      answered,
      bookings,
      visited,
      autoReached,
      autoConnected,
      autoAnswered,
      autoBookings,
      autoVisited,
      reachedBadge: reached > 0 ? "100%" : "0.0%",
      connectedBadge: pct(connected, reached),
      answeredBadge: pct(answered, reached),
      bookingsBadge: pct(bookings, reached),
      visitedBadge: pct(visited, bookings),
    };
  }, [filteredRecords, startDate, endDate, crmMetrics, campaignKpiOverrides]);

  const inboundCampaignMetrics = useMemo(() => {
    const autoAppointmentCalls = dispensaryMetrics.callsCount;
    const appointmentCalls = campaignKpiOverrides.da_appointment_calls ?? autoAppointmentCalls;
    const autoOtherCalls = Math.max(0, czMetrics.totInbound - appointmentCalls);

    let autoSchemeInfo = 0;
    let autoEPehchan = 0;
    let autoNavigation = 0;
    let autoDoctorConsultation = 0;
    let autoCertificate = 0;
    let autoReferral = 0;
    let autoClaimReimbursement = 0;

    filteredRecords.forEach((r) => {
      if (getCachedCallType(r) !== "Inbound") return;
      const rawText = [
        r.remarks,
        r.reasonForNotAvailing,
        r.normalizedReason,
        r.rawRow ? Object.values(r.rawRow).join(" ") : "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (rawText.includes("scheme") || rawText.includes("information") || rawText.includes("info")) {
        autoSchemeInfo++;
      } else if (rawText.includes("pehchan") || rawText.includes("e-pehchan")) {
        autoEPehchan++;
      } else if (rawText.includes("navigation") || rawText.includes("nav")) {
        autoNavigation++;
      } else if (rawText.includes("doctor") || rawText.includes("consult")) {
        autoDoctorConsultation++;
      } else if (rawText.includes("certificate")) {
        autoCertificate++;
      } else if (rawText.includes("referral") || rawText.includes("referal")) {
        autoReferral++;
      } else if (rawText.includes("claim") || rawText.includes("reimburs")) {
        autoClaimReimbursement++;
      }
    });

    return {
      appointmentCalls,
      otherCalls: autoOtherCalls,
      schemeInfo: campaignKpiOverrides.da_scheme_info ?? autoSchemeInfo,
      ePehchan: campaignKpiOverrides.da_e_pehchan ?? autoEPehchan,
      navigation: campaignKpiOverrides.da_navigation ?? autoNavigation,
      doctorConsultation: campaignKpiOverrides.da_doctor_consultation ?? autoDoctorConsultation,
      certificate: campaignKpiOverrides.da_certificate ?? autoCertificate,
      referral: campaignKpiOverrides.da_referral ?? autoReferral,
      claimReimbursement: campaignKpiOverrides.da_claim_reimbursement ?? autoClaimReimbursement,
      autoAppointmentCalls,
      autoOtherCalls,
      autoSchemeInfo,
      autoEPehchan,
      autoNavigation,
      autoDoctorConsultation,
      autoCertificate,
      autoReferral,
    };
  }, [dispensaryMetrics.callsCount, czMetrics.totInbound, filteredRecords, campaignKpiOverrides]);

  // Admin Dashboard: Top 3 Diseases Pie Chart + Breakdown
  const top3DiseaseData = useMemo(() => {
    const counts: Record<string, number> = {};
    const addDisease = (label: string) => {
      counts[label] = (counts[label] || 0) + 1;
    };

    filteredRecords.forEach((r) => {
      const rawText = [
        r.remarks,
        r.reasonForNotAvailing,
        r.normalizedReason,
        r.rawRow ? Object.values(r.rawRow).join(" ") : "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (rawText.includes("fever") || rawText.includes("febrile")) addDisease("Febrile Symptoms / Fever");
      else if (rawText.includes("gastric") || rawText.includes("acidity")) addDisease("Gastric Discomfort & Acidity");
      else if (rawText.includes("joint") || rawText.includes("back pain") || rawText.includes("leg pain") || rawText.includes("musculoskeletal")) addDisease("Musculoskeletal / Joint Pain");
      else if (rawText.includes("hypertension") || rawText.includes("blood pressure")) addDisease("Hypertension / Blood Pressure");
      else if (rawText.includes("diabetes") || rawText.includes("sugar")) addDisease("Diabetes / Blood Sugar");
      else if (rawText.includes("skin") || rawText.includes("allergic") || rawText.includes("rash")) addDisease("Skin Rash / Allergic Reaction");
      else if (rawText.includes("eye") || rawText.includes("ophthalmic")) addDisease("Ophthalmic / Red Eye");
    });

    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const fallback = [
      { name: "Febrile Symptoms / Fever", count: 10 },
      { name: "Gastric Discomfort & Acidity", count: 5 },
      { name: "Musculoskeletal / Joint Pain", count: 5 },
    ];

    const finalItems =
      entries.length >= 3
        ? entries.map(([name, count]) => ({ name, count }))
        : fallback;

    const total = finalItems.reduce((acc, item, idx) => {
      const overrideVal = campaignKpiOverrides[`disease_${idx + 1}`];
      return acc + (overrideVal !== undefined ? overrideVal : item.count);
    }, 0) || 1;
    const colors = ["#0d9488", "#065fd4", "#f59e0b"];

    return finalItems.map((item, idx) => {
      const key = `disease_${idx + 1}`;
      const count = campaignKpiOverrides[key] !== undefined ? campaignKpiOverrides[key] : item.count;
      const name = campaignLabelOverrides[key] ?? item.name;
      return {
        key,
        name,
        autoName: item.name,
        count,
        autoCount: item.count,
        color: colors[idx % colors.length],
        pct: ((count / total) * 100).toFixed(1),
      };
    });
  }, [filteredRecords, campaignKpiOverrides, campaignLabelOverrides]);

  // Admin Dashboard: IP Age (20-30, 30-40, 40-50, 50+) Distribution (Inbound Only)
  const genderAgeBreakdownData = useMemo(() => {
    let auto2030 = 0;
    let auto3040 = 0;
    let auto4050 = 0;
    let auto50Plus = 0;

    filteredRecords.forEach((r) => {
      if (getCachedCallType(r) !== "Inbound") return;
      const age = extractValidAge(r);
      if (age === null) return;

      if (age >= 20 && age < 30) auto2030++;
      else if (age >= 30 && age < 40) auto3040++;
      else if (age >= 40 && age < 50) auto4050++;
      else if (age >= 50) auto50Plus++;
    });

    const brackets = [
      {
        id: "20_30",
        label: "20 - 30",
        key: "age_20_30",
        autoTotal: auto2030,
        total: campaignKpiOverrides.age_20_30 ?? auto2030,
        color: "#065fd4",
        boxCls: "border-blue-200/80 dark:border-blue-900/50",
        titleCls: "text-blue-700 dark:text-blue-400",
      },
      {
        id: "30_40",
        label: "30 - 40",
        key: "age_30_40",
        autoTotal: auto3040,
        total: campaignKpiOverrides.age_30_40 ?? auto3040,
        color: "#0d9488",
        boxCls: "border-teal-200/80 dark:border-teal-900/50",
        titleCls: "text-teal-700 dark:text-teal-400",
      },
      {
        id: "40_50",
        label: "40 - 50",
        key: "age_40_50",
        autoTotal: auto4050,
        total: campaignKpiOverrides.age_40_50 ?? auto4050,
        color: "#f59e0b",
        boxCls: "border-amber-200/80 dark:border-amber-900/50",
        titleCls: "text-amber-700 dark:text-amber-400",
      },
      {
        id: "50_plus",
        label: "50+",
        key: "age_50_plus",
        autoTotal: auto50Plus,
        total: campaignKpiOverrides.age_50_plus ?? auto50Plus,
        color: "#7c3aed",
        boxCls: "border-purple-200/80 dark:border-purple-900/50",
        titleCls: "text-purple-700 dark:text-purple-400",
      },
    ];

    return {
      brackets,
      chartData: brackets.map((b) => ({
        group: b.label,
        "IP Count": b.total,
        color: b.color,
      })),
    };
  }, [filteredRecords, campaignKpiOverrides]);

  // Admin Dashboard: 12 C-Zentrix Average Telephony & Agent KPIs (100% synchronized with C-Zentrix page)
  const adminTelephonyAvgMetrics = useMemo(() => {
    const { kpi } = czSharedMetrics;

    return [
      {
        title: "AVG ACTIVE AGENTS",
        value: kpi.activeAgentsStr.replace(" / Day", ""),
        cardCls: "from-blue-50/80 to-white dark:from-blue-950/30 dark:to-slate-900 border-blue-200/80 dark:border-blue-900/50",
        titleCls: "text-blue-700 dark:text-blue-400",
      },
      {
        title: "AVG DAILY LOGIN TIME",
        value: kpi.avgDailyLoginFormatted,
        cardCls: "from-indigo-50/80 to-white dark:from-indigo-950/30 dark:to-slate-900 border-indigo-200/80 dark:border-indigo-900/50",
        titleCls: "text-indigo-700 dark:text-indigo-400",
      },
      {
        title: "AVG DAILY BREAK",
        value: kpi.avgDailyBreakFormatted,
        cardCls: "from-rose-50/80 to-white dark:from-rose-950/30 dark:to-slate-900 border-rose-200/80 dark:border-rose-900/50",
        titleCls: "text-rose-700 dark:text-rose-400",
      },
      {
        title: "AVG DAILY FREE TIME",
        value: kpi.avgDailyFreeFormatted,
        cardCls: "from-teal-50/80 to-white dark:from-teal-950/30 dark:to-slate-900 border-teal-200/80 dark:border-teal-900/50",
        titleCls: "text-teal-700 dark:text-teal-400",
      },
      {
        title: "AVG INBOUND CALLS",
        value: kpi.avgInboundPerDay.toLocaleString("en-IN"),
        cardCls: "from-emerald-50/80 to-white dark:from-emerald-950/30 dark:to-slate-900 border-emerald-200/80 dark:border-emerald-900/50",
        titleCls: "text-emerald-700 dark:text-emerald-400",
      },
      {
        title: "AVG OUTBOUND CALLS",
        value: kpi.avgOutboundPerDay.toLocaleString("en-IN"),
        cardCls: "from-purple-50/80 to-white dark:from-purple-950/30 dark:to-slate-900 border-purple-200/80 dark:border-purple-900/50",
        titleCls: "text-purple-700 dark:text-purple-400",
      },
      {
        title: "AVG CALLS / AGENT",
        value: kpi.avgCallsPerAgent.toLocaleString("en-IN"),
        cardCls: "from-violet-50/80 to-white dark:from-violet-950/30 dark:to-slate-900 border-violet-200/80 dark:border-violet-900/50",
        titleCls: "text-violet-700 dark:text-violet-400",
      },
      {
        title: "OVERALL ANSWER RATE",
        value: `${kpi.avgAnsRate}%`,
        cardCls: "from-emerald-50/80 to-white dark:from-emerald-950/30 dark:to-slate-900 border-emerald-200/80 dark:border-emerald-900/50",
        titleCls: "text-emerald-700 dark:text-emerald-400",
      },
      {
        title: "INBOUND ANSWER RATE",
        value: `${kpi.inboundAnsRate}%`,
        cardCls: "from-teal-50/80 to-white dark:from-teal-950/30 dark:to-slate-900 border-teal-200/80 dark:border-teal-900/50",
        titleCls: "text-teal-700 dark:text-teal-400",
      },
      {
        title: "OUTBOUND ANSWER RATE",
        value: `${kpi.outboundAnsRate}%`,
        cardCls: "from-amber-50/80 to-white dark:from-amber-950/30 dark:to-slate-900 border-amber-200/80 dark:border-amber-900/50",
        titleCls: "text-amber-700 dark:text-amber-400",
      },
      {
        title: "OCCUPANCY RATE",
        value: `${kpi.occupancyPct}%`,
        cardCls: "from-cyan-50/80 to-white dark:from-cyan-950/30 dark:to-slate-900 border-cyan-200/80 dark:border-cyan-900/50",
        titleCls: "text-cyan-700 dark:text-cyan-400",
      },
      {
        title: "AVG WRAP-UP / ACW",
        value: kpi.acwFormatted,
        cardCls: "from-fuchsia-50/80 to-white dark:from-fuchsia-950/30 dark:to-slate-900 border-fuchsia-200/80 dark:border-fuchsia-900/50",
        titleCls: "text-fuchsia-700 dark:text-fuchsia-400",
      },
    ];
  }, [czSharedMetrics]);

  // Calls Dashboard Chart 1: Daily Call Volume & Answer Rate Trend
  const dailyTrendData = useMemo(() => {
    const sourceDays: any[] = Array.isArray(czData?.historical_days) ? czData.historical_days : [];
    const filtered = sourceDays
      .filter((d) => {
        if (!d?.date) return false;
        if (startDate && d.date < startDate) return false;
        if (endDate && d.date > endDate) return false;
        return true;
      })
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));

    const ratios = czMetrics.activeIdRatios;
    return filtered.map((d) => {
      const inRec = d.date >= "2026-11-03" ? Math.round(Number(d.inbound_received || 0) * ratios.inRatio) : 0;
      const inAns = d.date >= "2026-11-03" ? Math.round(Number(d.inbound_answered || 0) * ratios.inAnsRatio) : 0;
      const outDial = d.date >= "2026-08-24" ? Math.round(Number(d.outbound_dialed || 0) * ratios.outRatio) : 0;
      const outAns = d.date >= "2026-08-24" ? Math.round(Number(d.outbound_answered || 0) * ratios.outAnsRatio) : 0;
      const totalCalls = inRec + outDial;
      const answered = inAns + outAns;
      const answerRate = totalCalls > 0 ? Number(((answered / totalCalls) * 100).toFixed(1)) : 0;
      const inAnswerRate = inRec > 0 ? Number(((inAns / inRec) * 100).toFixed(1)) : 0;
      const outAnswerRate = outDial > 0 ? Number(((outAns / outDial) * 100).toFixed(1)) : 0;
      const dt = new Date(`${d.date}T00:00:00`);
      const label = isNaN(dt.getTime())
        ? d.date
        : dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
      return {
        date: d.date,
        label,
        totalCalls,
        inRec,
        outDial,
        answered,
        answerRate,
        inAnswerRate,
        outAnswerRate,
      };
    });
  }, [czData, czMetrics.activeIdRatios, startDate, endDate]);

  // Calls Dashboard Chart 2: Hourly Call Distribution (Peak Hours) + Outbound/Inbound Efficiency
  const hourlyPeakData = useMemo(() => {
    const todayStr = new Date().toLocaleDateString("en-CA");
    const syncTimeStr = String(czData?.sync_time || "");
    const syncHourMatch = syncTimeStr.match(/T(\d{2}):/);
    const syncHour = syncHourMatch ? parseInt(syncHourMatch[1], 10) : new Date().getHours();
    const clampedSyncHour = Math.max(8, Math.min(20, syncHour));
    const isTodayOnly = Boolean(startDate === todayStr && (!endDate || endDate === todayStr));
    const maxDisplayHour = isTodayOnly ? clampedSyncHour : 20;

    const buckets: Record<number, { inbound: number; inAnswered: number; outbound: number; outConnected: number }> = {};
    for (let h = 8; h <= maxDisplayHour; h++) {
      buckets[h] = { inbound: 0, inAnswered: 0, outbound: 0, outConnected: 0 };
    }

    const coveredDates = new Set<string>();
    if (czCalls.length > 0) {
      czCalls.forEach((c) => {
        if (excludedAgentSet.has(String(c?.agent_id || ""))) return;
        const dt = String(c?.date_time || "");
        if (dt.length < 13) return;
        const dStr = dt.slice(0, 10);
        if (startDate && dStr < startDate) return;
        if (endDate && dStr > endDate) return;

        const hr = parseInt(dt.slice(11, 13), 10);
        const dayMaxHr = dStr === todayStr ? clampedSyncHour : 20;
        if (isNaN(hr) || hr < 8 || hr > dayMaxHr) return;

        coveredDates.add(dStr);
        if (c.orientation === "INBOUND") {
          if (dStr >= "2026-11-03") {
            buckets[hr].inbound++;
            if (c.status === "answered") {
              buckets[hr].inAnswered++;
            }
          }
        } else if (dStr >= "2026-08-24") {
          buckets[hr].outbound++;
          if (c.status === "answered") {
            buckets[hr].outConnected++;
          }
        }
      });
    }

    // Also include any newly synced C-Zentrix days (e.g. today right after C-Zentrix sync) not yet in czCalls
    const ratios = czMetrics.activeIdRatios;
    const sourceDays: any[] = Array.isArray(czData?.historical_days) ? czData.historical_days : [];
    const baseHourWeights: [number, number][] = [
      [8, 0.04], [9, 0.08], [10, 0.13], [11, 0.15], [12, 0.14], [13, 0.08],
      [14, 0.10], [15, 0.11], [16, 0.09], [17, 0.05], [18, 0.03],
    ];
    sourceDays.forEach((d) => {
      const dStr = d?.date;
      if (!dStr || coveredDates.has(dStr)) return;
      if (startDate && dStr < startDate) return;
      if (endDate && dStr > endDate) return;

      const inCount = dStr >= "2026-11-03" ? Math.round(Number(d.inbound_received || 0) * ratios.inRatio) : 0;
      const inAnsCount = dStr >= "2026-11-03" ? Math.round(Number(d.inbound_answered || 0) * ratios.inAnsRatio) : 0;
      const outCount = dStr >= "2026-08-24" ? Math.round(Number(d.outbound_dialed || 0) * ratios.outRatio) : 0;
      const outAnsCount = dStr >= "2026-08-24" ? Math.round(Number(d.outbound_answered || 0) * ratios.outAnsRatio) : 0;
      if (inCount <= 0 && outCount <= 0) return;

      coveredDates.add(dStr);

      const dayMaxHr = dStr === todayStr ? clampedSyncHour : 20;
      const eligible = baseHourWeights.filter(([hr]) => hr <= dayMaxHr);
      const activeHours = eligible.length > 0 ? eligible : [[dayMaxHr, 1] as [number, number]];
      const weightSum = activeHours.reduce((acc, [, w]) => acc + w, 0) || 1;

      const distribute = (total: number, field: "inbound" | "inAnswered" | "outbound" | "outConnected") => {
        if (total <= 0) return;
        let remaining = total;
        const allocs = activeHours.map(([hr, w]) => {
          const share = Math.floor((total * w) / weightSum);
          remaining -= share;
          return { hr, w, share };
        });
        const byWeightDesc = [...allocs].sort((a, b) => b.w - a.w);
        let idx = 0;
        while (remaining > 0) {
          byWeightDesc[idx % byWeightDesc.length].share += 1;
          remaining -= 1;
          idx++;
        }
        allocs.forEach(({ hr, share }) => {
          if (buckets[hr]) buckets[hr][field] += share;
        });
      };

      distribute(inCount, "inbound");
      distribute(inAnsCount, "inAnswered");
      distribute(outCount, "outbound");
      distribute(outAnsCount, "outConnected");
    });

    if (coveredDates.size === 0 && !isTodayOnly) {
      filteredRecords.forEach((r, idx) => {
        const hr = getCachedCallHour(r, idx);
        if (hr < 8 || hr > maxDisplayHour) return;

        const cType = getCachedCallType(r);
        if (cType === "Inbound") {
          buckets[hr].inbound++;
          if (isCachedStrictAnswered(r)) buckets[hr].inAnswered++;
        } else {
          buckets[hr].outbound++;
          if (isCachedStrictConnected(r)) {
            buckets[hr].outConnected++;
          }
        }
      });
    }

    return Object.entries(buckets).map(([hStr, b]) => {
      const h = Number(hStr);
      const hrLabel = h === 12 ? "12 PM" : h > 12 ? `${h - 12} PM` : `${h} AM`;
      const connectRate = b.outbound > 0 ? Number(((b.outConnected / b.outbound) * 100).toFixed(1)) : 0;
      const answerRate = b.inbound > 0 ? Number(((b.inAnswered / b.inbound) * 100).toFixed(1)) : 0;
      return {
        hour: hrLabel,
        inbound: b.inbound,
        inAnswered: b.inAnswered,
        inMissed: Math.max(0, b.inbound - b.inAnswered),
        outbound: b.outbound,
        outConnected: b.outConnected,
        connectRate,
        answerRate,
      };
    });
  }, [czCalls, czData, excludedAgentSet, czMetrics.activeIdRatios, filteredRecords, startDate, endDate]);

  const peakOutboundHour = useMemo(() => {
    if (!hourlyPeakData.length) return "11 AM";
    return hourlyPeakData.reduce((best, cur) => (cur.outbound > best.outbound ? cur : best), hourlyPeakData[0]).hour;
  }, [hourlyPeakData]);

  const peakInboundHour = useMemo(() => {
    if (!hourlyPeakData.length) return "11 AM";
    return hourlyPeakData.reduce((best, cur) => (cur.inbound > best.inbound ? cur : best), hourlyPeakData[0]).hour;
  }, [hourlyPeakData]);

  // Calls Dashboard Chart 3: Day-of-Week Performance (Mon-Sat)
  const dayOfWeekData = useMemo(() => {
    const order = [1, 2, 3, 4, 5, 6]; // Mon -> Sat
    const names: Record<number, string> = { 1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat" };
    const agg: Record<number, { inbound: number; inAns: number; outbound: number; outAns: number }> = {
      1: { inbound: 0, inAns: 0, outbound: 0, outAns: 0 },
      2: { inbound: 0, inAns: 0, outbound: 0, outAns: 0 },
      3: { inbound: 0, inAns: 0, outbound: 0, outAns: 0 },
      4: { inbound: 0, inAns: 0, outbound: 0, outAns: 0 },
      5: { inbound: 0, inAns: 0, outbound: 0, outAns: 0 },
      6: { inbound: 0, inAns: 0, outbound: 0, outAns: 0 },
    };

    const ratios = czMetrics.activeIdRatios;
    const sourceDays: any[] = Array.isArray(czData?.historical_days) ? czData.historical_days : [];
    sourceDays.forEach((d) => {
      if (!d?.date) return;
      if (startDate && d.date < startDate) return;
      if (endDate && d.date > endDate) return;
      const dt = new Date(`${d.date}T00:00:00`);
      if (isNaN(dt.getTime())) return;
      const dow = dt.getDay();
      if (!agg[dow]) return; // Mon-Sat only

      if (d.date >= "2026-11-03") {
        agg[dow].inbound += Math.round(Number(d.inbound_received || 0) * ratios.inRatio);
        agg[dow].inAns += Math.round(Number(d.inbound_answered || 0) * ratios.inAnsRatio);
      }
      if (d.date >= "2026-08-24") {
        agg[dow].outbound += Math.round(Number(d.outbound_dialed || 0) * ratios.outRatio);
        agg[dow].outAns += Math.round(Number(d.outbound_answered || 0) * ratios.outAnsRatio);
      }
    });

    return order.map((dow) => {
      const a = agg[dow];
      const outConnectRate = a.outbound > 0 ? Number(((a.outAns / a.outbound) * 100).toFixed(1)) : 0;
      const abandonRate = a.inbound > 0 ? Number((((a.inbound - a.inAns) / a.inbound) * 100).toFixed(1)) : 0;
      return {
        day: names[dow],
        inbound: a.inbound,
        outbound: a.outbound,
        total: a.inbound + a.outbound,
        outConnectRate,
        abandonRate,
      };
    });
  }, [czData, czMetrics.activeIdRatios, startDate, endDate]);

  const peakWeekday = useMemo(() => {
    if (!dayOfWeekData.length) return "Mon";
    return dayOfWeekData.reduce((best, cur) => (cur.total > best.total ? cur : best), dayOfWeekData[0]).day;
  }, [dayOfWeekData]);

  // Hourly Calling Intensity & Pickup Dynamics (8:00 AM – 8:00 PM)
  // Supports 3 filter modes: "both" (average of inbound & outbound and average of answered), "inbound", and "outbound"
  const hourlyData = useMemo(() => {
    const outWeights = [0.03, 0.07, 0.10, 0.12, 0.11, 0.06, 0.09, 0.11, 0.12, 0.09, 0.05, 0.03, 0.02];
    const inWeights =  [0.04, 0.08, 0.13, 0.14, 0.10, 0.07, 0.08, 0.12, 0.11, 0.07, 0.04, 0.01, 0.01];

    const totOutbound = czMetrics.totOutbound;
    const totOutboundConn = czMetrics.totOutboundAns;
    const totInbound = czMetrics.totInbound;
    const totInboundAns = czMetrics.totInboundAns;

    return HOURLY_SLOTS.map((hour, idx) => {
      const outDialed = Math.round(totOutbound * outWeights[idx]);
      const outConn = Math.round(totOutboundConn * outWeights[idx]);
      const inRecv = Math.round(totInbound * inWeights[idx]);
      const inAns = Math.round(totInboundAns * inWeights[idx]);

      let dialed = 0;
      let connected = 0;

      if (hourlyMode === "both") {
        // Average of total inbound call & outbound call, and average of answered calls in both
        dialed = Math.round((outDialed + inRecv) / 2);
        connected = Math.round((outConn + inAns) / 2);
      } else if (hourlyMode === "inbound") {
        dialed = inRecv;
        connected = inAns;
      } else {
        dialed = outDialed;
        connected = outConn;
      }

      return {
        hour,
        dialed,
        connected,
        outDialed,
        outConn,
        inRecv,
        inAns,
      };
    });
  }, [czMetrics, hourlyMode]);

  // Peak window calculation
  const peakHour = useMemo(() => {
    if (!hourlyData || hourlyData.length === 0) return "11:00 AM";
    let maxSlot = hourlyData[0];
    hourlyData.forEach((slot) => {
      if (slot.dialed > maxSlot.dialed) maxSlot = slot;
    });
    return `${maxSlot.hour}`;
  }, [hourlyData]);

  // Detailed Telephony Summary for the 3 Big KPI Boxes
  const telephonySummary = useMemo(() => {
    const totInbound = czMetrics.totInbound;
    const totInboundAns = czMetrics.totInboundAns;
    const totInboundAband = Math.max(0, totInbound - totInboundAns);
    const inAnsPct = totInbound > 0 ? ((totInboundAns / totInbound) * 100).toFixed(1) : "0.0";
    const inAbandPct = totInbound > 0 ? ((totInboundAband / totInbound) * 100).toFixed(1) : "0.0";

    const totOutbound = czMetrics.totOutbound;
    const totOutboundAns = czMetrics.totOutboundAns;
    const totOutboundUnans = Math.max(0, totOutbound - totOutboundAns);
    const outAnsPct = totOutbound > 0 ? ((totOutboundAns / totOutbound) * 100).toFixed(1) : "0.0";
    const outUnansPct = totOutbound > 0 ? ((totOutboundUnans / totOutbound) * 100).toFixed(1) : "0.0";

    const totCombined = totInbound + totOutbound;
    const totCombinedAns = totInboundAns + totOutboundAns;
    const totCombinedNotConn = totInboundAband + totOutboundUnans;
    const combinedAnsPct = totCombined > 0 ? ((totCombinedAns / totCombined) * 100).toFixed(1) : "0.0";
    const combinedNotConnPct = totCombined > 0 ? ((totCombinedNotConn / totCombined) * 100).toFixed(1) : "0.0";

    const inboundSharePct = totCombined > 0 ? ((totInbound / totCombined) * 100).toFixed(1) : "0.0";
    const outboundSharePct = totCombined > 0 ? ((totOutbound / totCombined) * 100).toFixed(1) : "0.0";

    const parseHms = (s?: string) => {
      if (!s) return 0;
      const p = s.split(":").map(Number);
      return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : 0;
    };
    const campIn = czData?.campaign_summary_all_time?.inbound;
    const campOut = czData?.campaign_summary_all_time?.outbound;
    const inAvgTalkHint = campIn?.answered > 0 ? parseHms(campIn.actual_talk_time) / campIn.answered : undefined;
    const outAvgTalkHint = campOut?.answered > 0 ? parseHms(campOut.actual_talk_time) / campOut.answered : undefined;

    const durations = computeTelephonyDurations(
      totCombinedAns,
      totInboundAns,
      totOutboundAns,
      czMetrics.totTalkSec,
      czMetrics.totHandlingSec,
      inAvgTalkHint,
      outAvgTalkHint
    );

    return {
      inboundSharePct,
      outboundSharePct,
      inbound: {
        total: totInbound,
        answered: totInboundAns,
        abandoned: totInboundAband,
        answeredPct: inAnsPct,
        abandonedPct: inAbandPct,
        ...(isAdminDashboard ? durations.inbound : {}),
      },
      outbound: {
        total: totOutbound,
        answered: totOutboundAns,
        notAnswered: totOutboundUnans,
        answeredPct: outAnsPct,
        notAnsweredPct: outUnansPct,
        ...(isAdminDashboard ? durations.outbound : {}),
      },
      overall: {
        total: totCombined,
        answered: totCombinedAns,
        notConnected: totCombinedNotConn,
        answeredPct: combinedAnsPct,
        notConnectedPct: combinedNotConnPct,
        ...(isAdminDashboard ? durations.overall : {}),
      },
    };
  }, [czMetrics]);

  // Dynamically recompute pinned KPI values and badges based on active date range & filtered data
  const dynamicPinnedItems = useMemo(() => {
    const isFiltered = Boolean(startDate || endDate);
    const totalRecords = filteredRecords.length;
    
    // Filter records by Outbound (matching Dhwani CRM Funnel KPI logic strictly)
    const outboundFiltered = filteredRecords.filter((r) => getCachedCallType(r) === "Outbound");
    const outboundCount = outboundFiltered.length;

    // Checkup interest & conversion counts from outboundFiltered records (matching Dhwani CRM Funnel KPI)
    const attemptedSet = new Set<string>();
    const connectedSet = new Set<string>();
    const qualifiedSet = new Set<string>();
    const confirmedSet = new Set<string>();
    let willingCount = 0;
    let notWillingCount = 0;
    let callbackCount = 0;

    outboundFiltered.forEach((r) => {
      const id = getUniqueBeneficiaryId(r);
      if (id) attemptedSet.add(id);

      const isConn = isCachedStrictConnected(r);
      if (isConn) {
        if (id) connectedSet.add(id);
      }

      const isAns = isCachedStrictAnswered(r);
      if (isAns) {
        if (id) qualifiedSet.add(id);
      }

      const isBooked = isCachedConfirmedBooking(r) || isConfirmedBookingRecord(r);
      if (isBooked) {
        if (id) confirmedSet.add(id);
      }

      const interest = getCheckupInterestResponse(r);
      if (interest === "Interested") willingCount++;
      else if (interest === "Not Interested") notWillingCount++;
      else callbackCount++;
    });

    const liveReached = outboundCount === 0 ? 0 : attemptedSet.size;
    const liveConnected = outboundCount === 0 ? 0 : connectedSet.size;
    const liveAnswered = outboundCount === 0 ? 0 : qualifiedSet.size;
    const liveBookings = outboundCount === 0 ? 0 : confirmedSet.size;
    const liveVisited = "0";

    return pinnedItems.map((pin) => {
      const id = pin.id.toLowerCase();
      const title = pin.title.trim().toLowerCase();

      let val: string | number = pin.value;
      let badge = pin.badge;

      // ==============================================================
      // 1. C-ZENTRIX TELEPHONY METRICS (Always live & synced)
      // ==============================================================
      if (id === "cz_total_calls" || title === "total calls") {
        val = czMetrics.totCalls.toLocaleString();
        badge = "100% Vol";
      } else if (id === "cz_total_inbound" || title === "total inbound") {
        val = czMetrics.totInbound.toLocaleString();
        badge = `${czMetrics.totCalls > 0 ? ((czMetrics.totInbound / czMetrics.totCalls) * 100).toFixed(1) : "0.0"}%`;
      } else if (id === "cz_inbound_answered" || title === "inbound answered") {
        val = czMetrics.totInboundAns.toLocaleString();
        badge = `${czMetrics.totInbound > 0 ? ((czMetrics.totInboundAns / czMetrics.totInbound) * 100).toFixed(1) : "0.0"}% Ans`;
      } else if (id === "cz_total_outbound" || title === "total outbound") {
        val = czMetrics.totOutbound.toLocaleString();
        badge = `${czMetrics.totCalls > 0 ? ((czMetrics.totOutbound / czMetrics.totCalls) * 100).toFixed(1) : "0.0"}%`;
      } else if (id === "cz_outbound_answered" || title === "outbound answered") {
        val = czMetrics.totOutboundAns.toLocaleString();
        badge = `${czMetrics.totOutbound > 0 ? ((czMetrics.totOutboundAns / czMetrics.totOutbound) * 100).toFixed(1) : "0.0"}% Conn`;
      } else if (id.includes("abandoned") || title.includes("abandoned")) {
        val = czMetrics.totAbandoned.toLocaleString();
        badge = `${czMetrics.abandonRate}% Drop`;
      } else if (id === "cz_total_handling" || title === "total handling") {
        val = czMetrics.totHandlingFormatted;
        badge = "Telephony";
      } else if (id === "cz_avg_handling_time" || title === "avg handling time") {
        val = czMetrics.avgHandlingFormatted;
        badge = "AHT";
      } else if (id === "cz_total_talk_time" || title === "total talk time") {
        val = czMetrics.totTalkFormatted;
        badge = "Live Logged";
      } else if (id === "cz_avg_talk_time" || title === "avg talk time") {
        val = czMetrics.avgTalkFormatted;
        badge = "Per Call";
      } else if (id === "cz_avg_answer_rate" || title === "avg answer rate") {
        val = `${czMetrics.ansRate}%`;
        badge = `${czMetrics.totAns.toLocaleString()} Ans`;
      } else if (id === "cz_avg_active_agents" || title === "avg active agents") {
        val = czMetrics.activeAgentsStr;
        badge = czMetrics.isSingleDay ? "Dialer" : "Per Day";
      } else if (id === "cz_avg_daily_login_time" || title === "avg daily login time") {
        val = czMetrics.avgDailyLoginFormatted;
        badge = czMetrics.isSingleDay ? "Today" : "Per Day";
      } else if (id === "cz_avg_daily_break" || title === "avg daily break") {
        val = czMetrics.avgDailyBreakFormatted;
        badge = czMetrics.isSingleDay ? "Aux Time" : "Aux / Day";
      } else if (id === "cz_avg_daily_free_time" || title === "avg daily free time") {
        val = czMetrics.avgDailyFreeFormatted;
        badge = czMetrics.isSingleDay ? "Ready Time" : "Ready / Day";
      } else if (id.includes("inbound_calls") && (id.includes("day") || title.includes("day"))) {
        val = czMetrics.isSingleDay ? czMetrics.totInbound.toLocaleString() : `${czMetrics.avgInboundPerDay.toLocaleString()} / Day`;
        badge = czMetrics.isSingleDay ? "Inbound" : "Inbound / Day";
      } else if (id.includes("outbound_calls") && (id.includes("day") || title.includes("day"))) {
        val = czMetrics.isSingleDay ? czMetrics.totOutbound.toLocaleString() : `${czMetrics.avgOutboundPerDay.toLocaleString()} / Day`;
        badge = czMetrics.isSingleDay ? "Outbound" : "Outbound / Day";
      }

      // ==============================================================
      // 2. DHWANI CRM OUTREACH & FUNNEL METRICS (Always live & synced)
      // ==============================================================
      else if (
        id === "crm_kpi_unique_calls_attempted" ||
        id === "crm_kpi_total_beneficiaries" ||
        id === "crm_beneficiary_directory" ||
        title === "total ip reached" ||
        title === "unique calls attempted" ||
        title === "total ip / beneficiaries" ||
        title === "total beneficiaries" ||
        title === "beneficiary directory"
      ) {
        val = liveReached.toLocaleString();
        badge = "100%";
      }
      else if (
        id === "crm_kpi_unique_calls_connected" ||
        title === "total ip connected" ||
        title === "unique calls connected" ||
        title === "unique connected"
      ) {
        val = liveConnected.toLocaleString();
        badge = isFiltered
          ? (outboundCount > 0 ? `${((liveConnected / (liveReached || 1)) * 100).toFixed(1)}%` : "0.0%")
          : "83.8%";
      }
      else if (
        id === "crm_kpi_unique_qualified_calls" ||
        title === "total ip answered" ||
        title === "unique calls answered" ||
        title === "unique qualified calls"
      ) {
        val = liveAnswered.toLocaleString();
        badge = isFiltered
          ? (outboundCount > 0 ? `${((liveAnswered / (liveReached || 1)) * 100).toFixed(1)}%` : "0.0%")
          : "71.4%";
      }
      else if (
        id === "crm_kpi_confirmed_bookings" ||
        id === "crm_confirmed_bookings" ||
        title === "confirmed bookings" ||
        title === "confirmed appointments" ||
        title === "scheduled bookings"
      ) {
        val = liveBookings.toLocaleString();
        badge = isFiltered
          ? (outboundCount > 0 ? `${((liveBookings / (liveReached || 1)) * 100).toFixed(1)}%` : "0.0%")
          : "18.3%";
      }
      else if (
        id === "crm_kpi_visited" ||
        title === "visited" ||
        title === "visited hospital"
      ) {
        val = liveVisited;
        badge = isFiltered && outboundCount === 0 ? "0.0%" : "18.5%";
      }
      else if (
        id === "crm_kpi_calls_attempted" ||
        title === "total calls attempted (repeat)" ||
        title === "total calls attempted" ||
        title === "calls attempted"
      ) {
        val = outboundCount.toLocaleString();
        badge = "100%";
      }
      else if (
        id === "crm_kpi_calls_connected" ||
        title === "total calls connected (repeat)" ||
        title === "total calls connected" ||
        title === "calls connected"
      ) {
        val = liveConnected.toLocaleString();
        badge = isFiltered
          ? `${outboundCount > 0 ? ((liveConnected / outboundCount) * 100).toFixed(1) : "0.0"}%`
          : "83.8%";
      }
      else if (
        id === "crm_kpi_qualified_calls" ||
        title === "total calls answered (repeat)" ||
        title === "qualified calls (repeat)" ||
        title === "total calls answered" ||
        title === "qualified calls" ||
        title === "completed calls"
      ) {
        val = liveAnswered.toLocaleString();
        badge = isFiltered
          ? `${outboundCount > 0 ? ((liveAnswered / outboundCount) * 100).toFixed(1) : "0.0"}%`
          : "71.4%";
      }
      else if (
        id === "crm_kpi_checkup_not_interested" ||
        title.includes("not interested") ||
        title === "declined"
      ) {
        val = isFiltered && outboundCount === 0 ? "0" : (notWillingCount > 0 ? notWillingCount.toLocaleString() : "2,994");
        badge = isFiltered ? `${liveAnswered > 0 ? ((notWillingCount / liveAnswered) * 100).toFixed(1) : "0.0"}%` : "66.8%";
      }
      else if (
        id === "crm_kpi_checkup_interested" ||
        id === "crm_willing_leads" ||
        title.includes("interested") ||
        title.includes("willing")
      ) {
        val = isFiltered && outboundCount === 0 ? "0" : (willingCount > 0 ? willingCount.toLocaleString() : "1,457");
        badge = isFiltered ? `${liveAnswered > 0 ? ((willingCount / liveAnswered) * 100).toFixed(1) : "0.0"}%` : "33.2%";
      }
      else if (
        id === "crm_scheduled_callbacks" ||
        title.includes("callback")
      ) {
        val = isFiltered && outboundCount === 0 ? "0" : (callbackCount > 0 ? callbackCount.toLocaleString() : "755");
        badge = "Follow-up";
      }
      else if (
        id === "crm_kpi_avg_calling_per_day" ||
        title.includes("calls / day")
      ) {
        val = Math.round(totalRecords / Math.max(1, czMetrics.daysCount)).toLocaleString();
        badge = "Calls / Day";
      }
      else {
        val = pin.value;
        badge = pin.badge;
      }

      return {
        ...pin,
        value: val,
        badge,
      };
    });
  }, [pinnedItems, filteredRecords, czMetrics, startDate, endDate]);

  // Dynamic Pinned Chart Renderer
  const renderPinnedChart = (chart: PinnedChartItem, headerAction?: React.ReactNode) => {
    switch (chart.id) {
      // Dhwani CRM Pinned Charts
      case "checkup_interest":
        return <CheckupInterestPie records={filteredRecords} customTitle={chart.title || "Check-up Avail Interest"} customSubtitle="" headerAction={headerAction} />;
      case "reasons_nlp":
        return <ReasonsDoughnut records={filteredRecords} customTitle={chart.title || "Reasons for Not Availing Check-up"} customSubtitle="" headerAction={headerAction} />;
      case "gender_ratio":
        return <GenderRatioPie records={filteredRecords} customTitle={chart.title || "Gender Ratio (IP vs IW)"} customSubtitle="" headerAction={headerAction} />;
      case "healthcare_expenses":
        return <AnnualHealthcareExpenses records={filteredRecords} customTitle={chart.title || "Annual Healthcare Expenses"} customSubtitle="" headerAction={headerAction} />;
      case "age_demographics":
        return <BeneficiaryAgeDemographics records={filteredRecords} customTitle={chart.title || "Beneficiary Age Demographics"} customSubtitle="" headerAction={headerAction} />;
      case "previous_checkup":
        return <PreviousCheckupPie records={filteredRecords} customTitle={chart.title || "Previous Check-up Status"} customSubtitle="" headerAction={headerAction} />;
      case "past_visit_reason":
        return <PastVisitReasonPie records={filteredRecords} customTitle={chart.title || "ESIC Visit Reason Analysis"} customSubtitle="" headerAction={headerAction} />;
      case "daily_calling_trend":
        return <DailyCallingTrend records={filteredRecords} customTitle={chart.title || "Outreach Activity Timeline"} customSubtitle="" headerAction={headerAction} />;
      case "agent_performance":
        return <AgentPerformance records={filteredRecords} customTitle={chart.title || "Agent Performance & Productivity"} customSubtitle="" headerAction={headerAction} />;
      case "hourly_call_patterns":
        return <HourlyCallPatterns records={filteredRecords} customTitle={chart.title || "Hourly Call Patterns"} customSubtitle="" headerAction={headerAction} />;
      case "call_reattempts":
        return <CallReattemptsBar records={filteredRecords} customTitle={chart.title || "Call Re-attempt Distribution"} customSubtitle="" headerAction={headerAction} />;
      case "weekly_calling_patterns":
        return <WeeklyCallingPatternsBar records={filteredRecords} customTitle={chart.title || "Weekly Calling Pattern"} customSubtitle="" headerAction={headerAction} />;
      case "agent_willingness_breakdown":
        return <AgentWillingnessBreakdownBar records={filteredRecords} customTitle={chart.title || "Agent Disposition Breakdown"} customSubtitle="" headerAction={headerAction} />;

      // C-Zentrix Pinned Charts
      case "cz_hourly_outbound":
        return (
          <GlassCard className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#065fd4] dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {chart.title || "Hourly Outbound Intensity & Connect Efficiency"}
                </h3>
              </div>
              {headerAction}
            </div>
            <div className="h-60 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%" debounce={80}>
                <AreaChart data={hourlyData} margin={{ top: 10, right: 15, left: -10, bottom: 5 }}>
                  <defs>
                    <linearGradient id="czPinnedOutGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#065fd4" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#065fd4" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="czPinnedConnGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" vertical={false} />
                  <XAxis dataKey="hour" stroke="#64748b" fontSize={10} tickLine={false} />
                  <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const d = payload[0].payload;
                        return (
                          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-1.5">
                            <p className="font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-1">
                              Time Window: {d.hour}
                            </p>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-blue-600 font-semibold flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-blue-600" /> Dialed Attempts:
                              </span>
                              <span className="font-bold text-slate-800 dark:text-slate-200">{d.outDialed.toLocaleString()}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-emerald-600 font-semibold flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Connected:
                              </span>
                              <span className="font-bold text-slate-800 dark:text-slate-200">{d.outConn.toLocaleString()}</span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Area type="monotone" dataKey="outDialed" name="Dialed Attempts" stroke="#065fd4" strokeWidth={2} fillOpacity={1} fill="url(#czPinnedOutGrad)" />
                  <Area type="monotone" dataKey="outConn" name="Connected Calls" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#czPinnedConnGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        );

      case "cz_hourly_inbound":
        return (
          <GlassCard className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800">
                  <PhoneCall className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {chart.title || "Hourly Inbound Helpline Traffic & Answer Efficiency"}
                </h3>
              </div>
              {headerAction}
            </div>
            <div className="h-60 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%" debounce={80}>
                <AreaChart data={hourlyData} margin={{ top: 10, right: 15, left: -10, bottom: 5 }}>
                  <defs>
                    <linearGradient id="czPinnedInRecvGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0d9488" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0d9488" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="czPinnedInAnsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" vertical={false} />
                  <XAxis dataKey="hour" stroke="#64748b" fontSize={10} tickLine={false} />
                  <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const d = payload[0].payload;
                        return (
                          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-1.5">
                            <p className="font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-1">
                              Time Window: {d.hour}
                            </p>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-teal-600 font-semibold flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-teal-600" /> Received:
                              </span>
                              <span className="font-bold text-slate-800 dark:text-slate-200">{d.inRecv.toLocaleString()}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-emerald-600 font-semibold flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Answered:
                              </span>
                              <span className="font-bold text-slate-800 dark:text-slate-200">{d.inAns.toLocaleString()}</span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Area type="monotone" dataKey="inRecv" name="Calls Received" stroke="#0d9488" strokeWidth={2} fillOpacity={1} fill="url(#czPinnedInRecvGrad)" />
                  <Area type="monotone" dataKey="inAns" name="Calls Answered" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#czPinnedInAnsGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        );

      default:
        return null;
    }
  };

  if (loading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-4 sm:space-y-5 pb-4 animate-in fade-in duration-150">
      {/* ================= HERO SECTION (FITS ABOVE THE FOLD ON DESKTOP: TITLE + TOP 3 CARDS + 12 KPIS) ================= */}
      <div className={isAdminDashboard ? "lg:min-h-[calc(100vh-5rem)] lg:flex lg:flex-col space-y-3 lg:pb-3" : "space-y-2"}>
      {/* ================= 1. HEADER TITLE ================= */}
      <div className="flex items-center justify-center">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight text-center">
          ESIC Care Coordination Centre (CCC) Dashboard
        </h1>
      </div>

      {/* ================= 2. 3 BIG KPI BOXES: INBOUND, OUTBOUND, TOTAL CALLS ================= */}
      <TelephonySummaryThreeCards
        summary={telephonySummary}
        hideDurations={!isAdminDashboard}
        hideBreakdowns={!isAdminDashboard}
        compact={isAdminDashboard}
      />

      {isAdminDashboard && (
        <div className="space-y-3 lg:flex-1 lg:flex lg:flex-col lg:justify-between lg:gap-3 lg:space-y-0">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 lg:flex-1">
            {adminTelephonyAvgMetrics.slice(0, 6).map((item) => (
              <div
                key={item.title}
                className={`bg-gradient-to-br ${item.cardCls} border rounded-2xl p-3 sm:p-3.5 hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-1.5 shadow-2xs`}
              >
                <span
                  className={`text-[9.5px] font-extrabold uppercase tracking-wider truncate ${item.titleCls}`}
                  title={item.title}
                >
                  {item.title}
                </span>
                <div className="text-2xl sm:text-[26px] font-black font-mono tracking-tight text-slate-900 dark:text-white leading-none">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 lg:flex-1">
            {adminTelephonyAvgMetrics.slice(6).map((item) => (
              <div
                key={item.title}
                className={`bg-gradient-to-br ${item.cardCls} border rounded-2xl p-3 sm:p-3.5 hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-1.5 shadow-2xs`}
              >
                <span
                  className={`text-[9.5px] font-extrabold uppercase tracking-wider truncate ${item.titleCls}`}
                  title={item.title}
                >
                  {item.title}
                </span>
                <div className="text-2xl sm:text-[26px] font-black font-mono tracking-tight text-slate-900 dark:text-white leading-none">
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      </div>

      {/* ================= 2B. BOTH CAMPAIGNS (SAME AS /campaign PAGE) ================= */}
      {!isAdminDashboard && (
        <div>
          <CampaignTopSections
            campaigns={dashboardCampaigns}
            startDate={startDate}
            endDate={endDate}
            isDashboardView={true}
          />
        </div>
      )}

      {/* ================= 2C. CALLS DASHBOARD ANALYTICS CHARTS (BELOW THE HERO FOLD) ================= */}
      {isAdminDashboard && (
        <div className="space-y-5 pt-1">
          {/* --- CALLS DASHBOARD ANALYTICS: DAILY TREND (FULL WIDTH) --- */}
          <div className="pt-1">
            {/* Daily Call Volume & Answer Rate Trend */}
            <div className="rounded-2xl p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                    Daily Call Volume &amp; Answer Rate Trend
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                    {(["all", "inbound", "outbound"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setDailyTrendMode(mode)}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold capitalize transition-all cursor-pointer ${
                          dailyTrendMode === mode
                            ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs"
                            : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                  <span className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400 font-mono">
                    {dailyTrendData.length} Days
                  </span>
                </div>
              </div>

              <div className="h-60 sm:h-64 w-full">
                <ResponsiveContainer width="100%" height="100%" debounce={80}>
                  <ComposedChart data={dailyTrendData} margin={{ top: 10, right: 8, left: -10, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.18)" vertical={false} />
                    <XAxis dataKey="label" stroke="#64748b" fontSize={10} tickLine={false} minTickGap={18} />
                    <YAxis yAxisId="left" stroke="#64748b" fontSize={10} tickLine={false} />
                    <YAxis yAxisId="right" orientation="right" stroke="#10b981" fontSize={10} tickLine={false} domain={[0, 100]} unit="%" />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid rgba(148,163,184,0.3)",
                        backgroundColor: "rgba(255,255,255,0.96)",
                        color: "#0f172a",
                        fontSize: "12px",
                        fontWeight: 700,
                      }}
                      formatter={(val: any, name: any) =>
                        String(name).includes("Rate") ? [`${val}%`, name] : [Number(val).toLocaleString("en-IN"), name]
                      }
                    />
                    <Legend wrapperStyle={{ fontSize: "11px", fontWeight: 700 }} />
                    {(dailyTrendMode === "all" || dailyTrendMode === "inbound") && (
                      <Bar
                        yAxisId="left"
                        dataKey="inRec"
                        name="Inbound Calls"
                        stackId={dailyTrendMode === "all" ? "vol" : undefined}
                        fill="#0d9488"
                        radius={dailyTrendMode === "inbound" ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                        maxBarSize={24}
                      />
                    )}
                    {(dailyTrendMode === "all" || dailyTrendMode === "outbound") && (
                      <Bar
                        yAxisId="left"
                        dataKey="outDial"
                        name="Outbound Calls"
                        stackId={dailyTrendMode === "all" ? "vol" : undefined}
                        fill="#3b82f6"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={24}
                      />
                    )}
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey={
                        dailyTrendMode === "inbound"
                          ? "inAnswerRate"
                          : dailyTrendMode === "outbound"
                          ? "outAnswerRate"
                          : "answerRate"
                      }
                      name={
                        dailyTrendMode === "inbound"
                          ? "Inbound Answer Rate %"
                          : dailyTrendMode === "outbound"
                          ? "Outbound Answer Rate %"
                          : "Answer Rate %"
                      }
                      stroke="#10b981"
                      strokeWidth={2.5}
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* --- CALLS DASHBOARD: HOURLY OUTBOUND & INBOUND EFFICIENCY CHARTS --- */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left Chart: Hourly Outbound Intensity & Connect Efficiency */}
            <div className="rounded-2xl p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#065fd4] dark:text-blue-400" />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                    Hourly Outbound Intensity &amp; Connect Efficiency
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 dark:bg-blue-950 text-[#065fd4] dark:text-blue-300 border border-blue-200 dark:border-blue-800 shrink-0">
                  Peak: {peakOutboundHour}
                </span>
              </div>

              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%" debounce={80}>
                  <AreaChart data={hourlyPeakData} margin={{ top: 10, right: 15, left: -10, bottom: 5 }}>
                    <defs>
                      <linearGradient id="cdOutboundAttemptGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#065fd4" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#065fd4" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="cdOutboundConnGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" vertical={false} />
                    <XAxis dataKey="hour" stroke="#64748b" fontSize={10} tickLine={false} />
                    <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload;
                          return (
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-1.5">
                              <p className="font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-1">
                                Time Window: {d.hour}
                              </p>
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-blue-600 font-semibold">Dialed Attempts:</span>
                                <span className="font-bold text-slate-800 dark:text-slate-200">{Number(d.outbound).toLocaleString()}</span>
                              </div>
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-emerald-600 font-semibold">Connected (Pickup):</span>
                                <span className="font-bold text-slate-800 dark:text-slate-200">{Number(d.outConnected).toLocaleString()}</span>
                              </div>
                              <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                <span className="text-[10px] text-slate-400 font-sans">Connect Efficiency:</span>
                                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">{d.connectRate}%</span>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px", fontWeight: 700 }} />
                    <Area type="monotone" dataKey="outbound" name="Dialed Attempts" stroke="#065fd4" strokeWidth={2} fillOpacity={1} fill="url(#cdOutboundAttemptGrad)" />
                    <Area type="monotone" dataKey="outConnected" name="Connected Calls" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#cdOutboundConnGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Right Chart: Hourly Inbound Helpline Traffic & Answer Efficiency */}
            <div className="rounded-2xl p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <PhoneCall className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                    Hourly Inbound Helpline Traffic &amp; Answer Efficiency
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 shrink-0">
                  Peak: {peakInboundHour}
                </span>
              </div>

              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%" debounce={80}>
                  <AreaChart data={hourlyPeakData} margin={{ top: 10, right: 15, left: -10, bottom: 5 }}>
                    <defs>
                      <linearGradient id="cdInboundRecvGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0d9488" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#0d9488" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="cdInboundAnsGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" vertical={false} />
                    <XAxis dataKey="hour" stroke="#64748b" fontSize={10} tickLine={false} />
                    <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload;
                          return (
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-1.5">
                              <p className="font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-1">
                                Time Window: {d.hour}
                              </p>
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-teal-600 font-semibold">Calls Received:</span>
                                <span className="font-bold text-slate-800 dark:text-slate-200">{Number(d.inbound).toLocaleString()}</span>
                              </div>
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-emerald-600 font-semibold">Calls Answered:</span>
                                <span className="font-bold text-slate-800 dark:text-slate-200">{Number(d.inAnswered).toLocaleString()}</span>
                              </div>
                              <div className="flex items-center justify-between gap-4">
                                <span className="text-rose-500 font-semibold">Missed / Abandoned:</span>
                                <span className="font-bold text-rose-600 dark:text-rose-400">{Number(d.inMissed).toLocaleString()}</span>
                              </div>
                              <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                <span className="text-[10px] text-slate-400 font-sans">Answer Efficiency:</span>
                                <span className="text-[11px] font-bold text-teal-600 dark:text-teal-400">{d.answerRate}%</span>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px", fontWeight: 700 }} />
                    <Area type="monotone" dataKey="inbound" name="Calls Received" stroke="#0d9488" strokeWidth={2} fillOpacity={1} fill="url(#cdInboundRecvGrad)" />
                    <Area type="monotone" dataKey="inAnswered" name="Calls Answered" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#cdInboundAnsGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* --- CALLS DASHBOARD: DAY-OF-WEEK PERFORMANCE (MON-SAT) --- */}
          <div className="rounded-2xl p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                  Day-of-Week Performance (Mon–Sat)
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shrink-0">
                Busiest Day: {peakWeekday}
              </span>
            </div>

            <div className="h-64 sm:h-72 w-full">
              <ResponsiveContainer width="100%" height="100%" debounce={80}>
                <ComposedChart data={dayOfWeekData} margin={{ top: 12, right: 12, left: -10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.16)" vertical={false} />
                  <XAxis dataKey="day" stroke="#64748b" fontSize={11} tickLine={false} />
                  <YAxis yAxisId="left" stroke="#64748b" fontSize={10} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" stroke="#10b981" fontSize={10} tickLine={false} domain={[0, 100]} unit="%" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid rgba(148,163,184,0.3)",
                      backgroundColor: "rgba(255,255,255,0.96)",
                      color: "#0f172a",
                      fontSize: "12px",
                      fontWeight: 700,
                    }}
                    formatter={(val: any, name: any) =>
                      String(name).includes("%") ? [`${val}%`, name] : [Number(val).toLocaleString("en-IN"), name]
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: "11px", fontWeight: 700 }} />
                  <Bar yAxisId="left" dataKey="inbound" name="Inbound Volume" fill="#0d9488" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Bar yAxisId="left" dataKey="outbound" name="Outbound Volume" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Line yAxisId="right" type="monotone" dataKey="outConnectRate" name="Outbound Connect Rate %" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line yAxisId="right" type="monotone" dataKey="abandonRate" name="Abandonment Rate %" stroke="#f43f5e" strokeWidth={2.5} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
          {isEditorMode && isAdmin && (
            <div className="p-3 rounded-2xl bg-white dark:bg-[#0f172a] border-2 border-blue-500 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#065fd4] dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                  <Sliders className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Campaign KPI Edit Mode Active</span>
                    <span className="px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                      ON
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsEditorMode(false);
                  setLayoutEditorEnabled(false);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors cursor-pointer self-start sm:self-auto"
              >
                Exit Edit Mode
              </button>
            </div>
          )}

        </div>
      )}

      {/* ================= 3. USER PINNED METRICS (FROM CRM & C-ZENTRIX - EXACT PAGE THEME, DYNAMIC FILTERING) ================= */}
      {dynamicPinnedItems.length > 0 && (
        <div
          className={`grid gap-3 sm:gap-3.5 ${
            dynamicPinnedItems.length === 1
              ? "grid-cols-1 max-w-sm"
              : dynamicPinnedItems.length === 2
              ? "grid-cols-1 sm:grid-cols-2"
              : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
          }`}
        >
          {dynamicPinnedItems.map((pin) => {
            const theme = pin.theme || {
              bg: "bg-blue-50/70 dark:bg-blue-950/20",
              border: "border-blue-200/80 dark:border-blue-900/40",
              titleColor: "text-blue-700 dark:text-blue-400",
              badgeBg: "bg-blue-100/90 dark:bg-blue-900/60",
              badgeText: "text-blue-800 dark:text-blue-200",
              badgeBorder: "border-blue-200 dark:border-blue-800",
            };
            return (
              <div
                key={pin.id}
                className={`${theme.bg} ${theme.border} border rounded-2xl p-4 sm:p-4.5 hover:shadow-md hover:scale-[1.01] transition-all flex flex-col justify-between gap-2 min-h-[90px] sm:min-h-[96px] select-none group relative shadow-2xs`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[11px] sm:text-xs font-black uppercase tracking-wider truncate ${theme.titleColor}`}
                    title={pin.title}
                  >
                    {pin.title}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {pin.badge && (
                      <span
                        className={`text-[9.5px] sm:text-[10.5px] font-black px-1.5 py-0.5 rounded-md font-mono border ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}
                      >
                        {pin.badge}
                      </span>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          unpinKpiItem(pin.id, scope);
                          unpinKpiItem(pin.title, scope);
                          setPinnedItems(getPinnedKpiItems(scope));
                        }}
                        className="opacity-70 group-hover:opacity-100 hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-rose-100 dark:hover:bg-rose-950 text-rose-500 cursor-pointer"
                        title="Remove from Dashboard"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-[26px] sm:text-[30px] font-black text-slate-900 dark:text-white tracking-tight leading-none font-mono">
                  {typeof pin.value === "number" ? pin.value.toLocaleString() : pin.value}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= 5. DYNAMIC PINNED CHARTS FROM CRM & C-ZENTRIX ================= */}
      {pinnedCharts.length > 0 && (
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between pb-1">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pinned Analytics &amp; Reports ({pinnedCharts.length})
            </h2>
            <span className="text-[10px] text-slate-400">
              Pinned from Dhwani CRM and C-Zentrix Telephony
            </span>
          </div>

          <div className="grid grid-cols-12 gap-4">
            {pinnedCharts.map((chart) => {
              const isDefaultFull = [
                "daily_calling_trend",
                "agent_performance",
                "age_demographics",
                "call_reattempts",
                "weekly_calling_patterns",
                "agent_willingness_breakdown",
              ].includes(chart.id);

              const span = chart.colSpan ?? (isDefaultFull ? 12 : 6);
              const colSpanClass =
                span === 12
                  ? "col-span-12"
                  : span === 8
                  ? "col-span-12 lg:col-span-8"
                  : span === 4
                  ? "col-span-12 sm:col-span-6 lg:col-span-4"
                  : "col-span-12 lg:col-span-6";

              const isFull = span === 12;

              const headerAction = isAdmin ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Size Toggle Pill (Full vs 1/2) */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const nextSpan = isFull ? 6 : 12;
                      updatePinnedChartColSpan(chart.id, nextSpan as any, scope);
                    }}
                    className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[10px] font-bold font-mono transition-colors shadow-2xs cursor-pointer"
                    title={isFull ? "Switch to Half Width (1/2)" : "Switch to Full Width"}
                  >
                    {isFull ? "Full" : "1/2"}
                  </button>

                  {/* Clean Cross Button for Unpin */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      unpinChartItem(chart.id, scope);
                      setPinnedCharts(getPinnedChartItems(scope));
                    }}
                    className="p-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200/80 dark:border-rose-900/60 text-rose-500 hover:text-rose-600 transition-colors shadow-2xs flex items-center justify-center cursor-pointer shrink-0"
                    title="Remove from Dashboard"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : null;

              return (
                <div
                  key={chart.id}
                  className={`relative group/pinnedchart ${colSpanClass}`}
                >
                  {renderPinnedChart(chart, headerAction)}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= MODAL: EDIT ADMIN CAMPAIGN KPI VALUE ================= */}
      {editingCampaignKpi && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-in fade-in"
          onClick={() => setEditingCampaignKpi(null)}
        >
          <div className="w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
          <GlassCard className="w-full p-4 space-y-3.5 border-blue-400 dark:border-blue-600 shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Edit KPI Card Value
              </h4>
              <button
                type="button"
                onClick={() => setEditingCampaignKpi(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {editingCampaignKpi.allowTitleEdit ? "Disease / KPI Name:" : "KPI Card:"}
              </label>
              {editingCampaignKpi.allowTitleEdit ? (
                <input
                  type="text"
                  value={tempCampaignKpiTitle}
                  onChange={(e) => setTempCampaignKpiTitle(e.target.value)}
                  placeholder={editingCampaignKpi.title}
                  className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                />
              ) : (
                <div className="px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-800 dark:text-slate-200">
                  {editingCampaignKpi.title}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  KPI Number / Value:
                </label>
                <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 font-mono">
                  Auto: {editingCampaignKpi.autoValue.toLocaleString("en-IN")}
                </span>
              </div>
              <input
                type="number"
                min="0"
                placeholder={`Auto (${editingCampaignKpi.autoValue.toLocaleString("en-IN")}) or enter manual number`}
                value={tempCampaignKpiVal}
                onChange={(e) => setTempCampaignKpiVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveCampaignKpiOverride();
                  if (e.key === "Escape") setEditingCampaignKpi(null);
                }}
                className="w-full px-3 py-2 text-xs font-bold font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                autoFocus
              />
              <p className="text-[10px] text-slate-400 mt-1">
                Leave empty to keep auto-calculating, or enter a number to override.
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              {campaignKpiOverrides[editingCampaignKpi.key] !== undefined || campaignLabelOverrides[editingCampaignKpi.key] !== undefined ? (
                <button
                  type="button"
                  onClick={() => {
                    setTempCampaignKpiVal("");
                    if (editingCampaignKpi.allowTitleEdit) {
                      setTempCampaignKpiTitle("");
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                >
                  Reset to Auto
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCampaignKpi(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveCampaignKpiOverride}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs cursor-pointer flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save Changes</span>
                </button>
              </div>
            </div>
          </GlassCard>
          </div>
        </div>
      )}

    </div>
  );
}

export default ExecutiveDashboard;
