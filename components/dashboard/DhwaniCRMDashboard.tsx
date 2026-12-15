"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BeneficiaryRecord, SurveyFolder } from "@/lib/types";
import {
  fetchBeneficiaryRecords,
  fetchFolders,
  getLocalFolders,
  getGlobalDefaultScope,
  setGlobalDefaultScope,
  recordAuditLog,
} from "@/lib/firestoreService";
import {
  getAnalyticsLayout,
  fetchAnalyticsLayout,
  saveAnalyticsLayout,
  subscribeToAnalyticsLayout,
  getKpiCardsLayout,
  fetchKpiCardsLayout,
  saveKpiCardsLayout,
  subscribeToKpiCardsLayout,
  getLayoutEditorEnabled,
  setLayoutEditorEnabled,
  WidgetLayoutConfig,
  KpiCardConfig,
  WidgetColSpan,
  DEFAULT_ANALYTICS_LAYOUT,
  DEFAULT_KPI_CARDS,
  getWidgetFormulaSummary,
  isWidgetMatchingFolder,
  isWidgetDeletedInFolder,
  getEffectiveWidgetForFolder,
} from "@/lib/dashboardLayout";
import { useAuth } from "@/context/AuthContext";
import { saveSnapshotToFirestore } from "@/lib/snapshotSync";
import { useToast } from "@/context/ToastContext";
import { CallFunnelKPI } from "@/components/charts/CallFunnelKPI";
import { AgentPerformance } from "@/components/charts/AgentPerformance";
import { ReasonsDoughnut } from "@/components/charts/ReasonsDoughnut";
import { DailyCallingTrend } from "@/components/charts/DailyCallingTrend";
import { PreviousCheckupPie } from "@/components/charts/PreviousCheckupPie";
import { PastVisitReasonPie } from "@/components/charts/PastVisitReasonPie";
import { GenderRatioPie } from "@/components/charts/GenderRatioPie";
import { CheckupInterestPie } from "@/components/charts/CheckupInterestPie";
import { AnnualHealthcareExpenses } from "@/components/charts/AnnualHealthcareExpenses";
import { BeneficiaryAgeDemographics } from "@/components/charts/BeneficiaryAgeDemographics";
import { HourlyCallPatterns } from "@/components/charts/HourlyCallPatterns";
import { CallReattemptsBar } from "@/components/charts/CallReattemptsBar";
import { WeeklyCallingPatternsBar } from "@/components/charts/WeeklyCallingPatternsBar";
import { AgentWillingnessBreakdownBar } from "@/components/charts/AgentWillingnessBreakdownBar";
import { CustomDynamicWidget } from "@/components/charts/CustomDynamicWidget";
import { BeneficiarySurveyPivotReport } from "@/components/reports/BeneficiarySurveyPivotReport";
import { syncPinnedKpiLiveValues } from "@/lib/pinnedKpiService";
import { AddWidgetModal } from "@/components/dashboard/AddWidgetModal";
import { GlassCard } from "@/components/ui/GlassCard";
import { DashboardSkeleton } from "@/components/ui/DashboardSkeleton";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import {
  Calendar as CalendarIcon,
  RotateCcw,
  Bookmark,
  Check,
  Palette,
  Save,
  ArrowUp,
  ArrowDown,
  Edit2,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  Trash2,
  X,
  ArrowUpRight,
  Calculator,
  Activity,
  Pin,
  RefreshCw,
  Globe,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { getPinnedChartItems, togglePinChartItem, updatePinnedChartColSpan } from "@/lib/pinnedKpiService";

import {
  getCachedRecordDate,
  getCachedCallType,
  isCachedStrictConnected,
  isCachedStrictAnswered,
} from "@/lib/recordHelpers";
import {
  TelephonySummaryThreeCards,
  TelephonySummaryData,
} from "@/components/dashboard/TelephonySummaryThreeCards";

function getColSpanClass(colSpan?: WidgetColSpan): string {
  switch (colSpan) {
    case 12:
      return "col-span-12";
    case 8:
      return "col-span-12 md:col-span-8";
    case 6:
      return "col-span-12 md:col-span-6";
    case 4:
      return "col-span-12 sm:col-span-6 md:col-span-4";
    default:
      return "col-span-12";
  }
}

function DashboardContent() {
  const searchParams = useSearchParams();
  const editParam = searchParams.get("edit");
  const { user, isLoggedIn, isAdmin, isMasterAdmin } = useAuth();
  const currentAdminEmail = user?.email || (typeof window !== "undefined" ? localStorage.getItem("ekms_admin_email") : null) || "admin@piramal.com";
  const currentAdminName = user?.name || (user as any)?.displayName || (typeof window !== "undefined" ? localStorage.getItem("ekms_admin_name") : null) || "Administrator";

  const { toast } = useToast();

  const [allRecords, setAllRecords] = useState<BeneficiaryRecord[]>([]);
  const [folders, setFolders] = useState<SurveyFolder[]>([]);
  const [selectedFolderIds, setSelectedFolderIds] = useState<string[]>(["all"]);
  const [loading, setLoading] = useState<boolean>(true);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [isSavingDefault, setIsSavingDefault] = useState(false);
  const [saveDefaultSuccess, setSaveDefaultSuccess] = useState(false);

  // Layout Customization State
  const [isEditorMode, setIsEditorMode] = useState<boolean>(false);
  const [mounted, setMounted] = useState(false);
  const [pinnedChartIds, setPinnedChartIds] = useState<string[]>([]);

  useEffect(() => {
    const updatePinned = () => {
      setPinnedChartIds(getPinnedChartItems().map((c) => c.id));
    };
    updatePinned();
    window.addEventListener("ekms_pinned_charts_updated", updatePinned);
    return () => window.removeEventListener("ekms_pinned_charts_updated", updatePinned);
  }, []);
  const [widgets, setWidgets] = useState<WidgetLayoutConfig[]>(DEFAULT_ANALYTICS_LAYOUT);
  const [kpiCards, setKpiCards] = useState<KpiCardConfig[]>(DEFAULT_KPI_CARDS);
  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null);
  const [tempTitle, setTempTitle] = useState<string>("");
  const [tempSubtitle, setTempSubtitle] = useState<string>("");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [draggedWidgetId, setDraggedWidgetId] = useState<string | null>(null);

  // KPI Card Modal & Edit State
  const [showAddKpiModal, setShowAddKpiModal] = useState<boolean>(false);
  const [editingKpiCardId, setEditingKpiCardId] = useState<string | null>(null);
  const [tempKpiTitle, setTempKpiTitle] = useState<string>("");
  const [tempKpiValue, setTempKpiValue] = useState<string>("");

  // Add Widget Modal State (for full charts)
  const [showAddWidgetModal, setShowAddWidgetModal] = useState<boolean>(false);
  const [editingWidgetForModal, setEditingWidgetForModal] = useState<WidgetLayoutConfig | null>(null);

  // Modern Confirmation Modal State
  const [confirmModalState, setConfirmModalState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: "",
    message: "",
    confirmText: "Delete Permanently",
    onConfirm: () => {},
  });

  const deferredFolderIds = React.useDeferredValue(selectedFolderIds);
  const deferredStartDate = React.useDeferredValue(startDate);
  const deferredEndDate = React.useDeferredValue(endDate);

  // Dhwani CRM Cloud Sync State
  const [isSyncingDhwani, setIsSyncingDhwani] = useState(false);
  const [lastSyncedDhwaniFormatted, setLastSyncedDhwaniFormatted] = useState("Never");
  const [syncDhwaniStatusMsg, setSyncDhwaniStatusMsg] = useState<string | null>(null);
  const [cloudCrmData, setCloudCrmData] = useState<any>(null);
  const [liveCloudKpiOverride, setLiveCloudKpiOverride] = useState<TelephonySummaryData | null>(null);

  // Load latest Dhwani CRM Cloud extraction snapshot & synced summary on mount
  useEffect(() => {
    try {
      const savedSummary = localStorage.getItem("ekms_dhwani_synced_summary_v1");
      if (savedSummary) {
        const parsed = JSON.parse(savedSummary);
        if (parsed && parsed.inbound && parsed.outbound && parsed.overall) {
          setLiveCloudKpiOverride(parsed);
        }
      }
    } catch {}

    fetch("/api/dhwani-crm/sync")
      .then((r) => r.json())
      .then((res) => {
        if (res?.data) {
          setCloudCrmData(res.data);
          if (res.data.sync_time) {
            const d = new Date(res.data.sync_time);
            setLastSyncedDhwaniFormatted(
              `last synced: ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })}`
            );
          }
        }
      })
      .catch(() => {});
  }, []);

  const handleSyncDhwaniCRM = async () => {
    setIsSyncingDhwani(true);
    setSyncDhwaniStatusMsg("Connecting to Dhwani CRM portal (xurakhya.piramalswasthya.org) & extracting reports...");
    try {
      const res = await fetch("/api/dhwani-crm/sync", { method: "POST" });
      const result = await res.json();
      const nowIso = new Date().toISOString();
      try {
        if (typeof window !== "undefined") {
          localStorage.setItem("dhwani_crm_last_synced_time", nowIso);
        }
      } catch {}
      if (result?.success) {
        setCloudCrmData(result.data);
        if (result.data) {
          await saveSnapshotToFirestore("ekms_dhwani_crm_latest", result.data);
        }
        const d = new Date(result.sync_time || nowIso);
        setLastSyncedDhwaniFormatted(
          `last synced: ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })}`
        );
        setSyncDhwaniStatusMsg("✓ Dhwani CRM cloud reports & dashboard successfully extracted from xurakhya.piramalswasthya.org.");
        toast.success("Dhwani CRM synchronized successfully!");
        window.dispatchEvent(new CustomEvent("ekms_dhwani_crm_data_updated", { detail: result.data }));
      } else {
        const errMsg = result.error || "Failed to extract Dhwani CRM data. Check credentials in Settings.";
        setSyncDhwaniStatusMsg(errMsg);
        toast.error(errMsg);
      }
    } catch (err: any) {
      const errMsg = "Sync error: " + (err.message || "Network issue");
      setSyncDhwaniStatusMsg(errMsg);
      toast.error(errMsg);
    } finally {
      setIsSyncingDhwani(false);
    }
  };

  const loadData = async (forceRefresh: boolean = false, isBackground: boolean = false) => {
    if (!isBackground && allRecords.length === 0 && folders.length === 0) setLoading(true);
    try {
      const [records, folderList, defaultScope, remoteWidgets, remoteKpiCards] = await Promise.all([
        fetchBeneficiaryRecords(forceRefresh),
        fetchFolders(forceRefresh),
        getGlobalDefaultScope(),
        fetchAnalyticsLayout(forceRefresh),
        fetchKpiCardsLayout(forceRefresh),
      ]);

      setAllRecords(records);
      setFolders(folderList);
      if (remoteWidgets && remoteWidgets.length > 0) {
        setWidgets(remoteWidgets);
      }
      if (remoteKpiCards && remoteKpiCards.length > 0) {
        setKpiCards(remoteKpiCards);
      }

      if (defaultScope) {
        if (Array.isArray(defaultScope.folderIds) && defaultScope.folderIds.length > 0) {
          setSelectedFolderIds(defaultScope.folderIds);
        }
      }
    } catch (err) {
      console.error("Failed to load dashboard records:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setMounted(true);

    // Hydrate local cached folders safely after mount
    const cachedFolders = getLocalFolders();
    if (cachedFolders && cachedFolders.length > 0) {
      setFolders(cachedFolders);
    }

    // Hydrate default folder scope
    try {
      const raw = localStorage.getItem("ekms_global_default_scope_v2");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.folderIds) && parsed.folderIds.length > 0) {
          setSelectedFolderIds(parsed.folderIds);
        }
      }
    } catch {}

    setIsEditorMode(false);

    const initialWidgets = getAnalyticsLayout();
    if (initialWidgets && initialWidgets.length > 0) {
      setWidgets(initialWidgets);
    }

    const initialKpis = getKpiCardsLayout();
    if (initialKpis && initialKpis.length > 0) {
      setKpiCards(initialKpis);
    }

    // Fast path: immediately read cached records from IndexedDB / memory in < 15ms so charts appear immediately
    fetchBeneficiaryRecords(false).then((cached) => {
      if (cached && cached.length > 0) {
        setAllRecords(cached);
        setLoading(false);
      }
    });

    loadData();

    // Subscribe to multi-device real-time Firebase updates
    const unsubLayout = subscribeToAnalyticsLayout((newLayout) => {
      setWidgets(newLayout);
    });

    const unsubKpis = subscribeToKpiCardsLayout((newKpis) => {
      setKpiCards(newKpis);
    });

    const handleUpdate = (e: any) => {
      // If event provides the updated records array directly, update state immediately without reloading from DB
      if (e?.detail && Array.isArray(e.detail)) {
        setAllRecords(e.detail);
      } else {
        loadData(false, true);
      }
    };

    const handleLayoutUpdate = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) {
        setWidgets(e.detail);
      }
    };

    const handleKpiUpdate = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) {
        setKpiCards(e.detail);
      }
    };

    window.addEventListener("ekms_records_updated", handleUpdate);
    window.addEventListener("ekms_layout_updated", handleLayoutUpdate);
    window.addEventListener("ekms_kpi_cards_updated", handleKpiUpdate);

    return () => {
      unsubLayout();
      unsubKpis();
      window.removeEventListener("ekms_records_updated", handleUpdate);
      window.removeEventListener("ekms_layout_updated", handleLayoutUpdate);
      window.removeEventListener("ekms_kpi_cards_updated", handleKpiUpdate);
    };
  }, [editParam]);

  // ================= KPI CARD ACTIONS =================
  const handleMoveKpiCard = (id: string, direction: "left" | "right") => {
    const curIndex = kpiCards.findIndex((c) => c.id === id);
    if (curIndex === -1) return;

    const targetIndex = direction === "left" ? curIndex - 1 : curIndex + 1;
    if (targetIndex < 0 || targetIndex >= kpiCards.length) return;

    const updated = [...kpiCards];
    const [moved] = updated.splice(curIndex, 1);
    updated.splice(targetIndex, 0, moved);

    const reindexed = updated.map((c, i) => ({ ...c, order: i }));
    setKpiCards(reindexed);
    setHasUnsavedChanges(true);
  };

  const handleReorderKpiCard = (fromId: string, toId: string) => {
    const fromIndex = kpiCards.findIndex((c) => c.id === fromId);
    const toIndex = kpiCards.findIndex((c) => c.id === toId);
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return;

    const updated = [...kpiCards];
    const [dragged] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, dragged);

    const reindexed = updated.map((c, i) => ({ ...c, order: i }));
    setKpiCards(reindexed);
    setHasUnsavedChanges(true);
  };

  const handleToggleKpiCardVisibility = (id: string) => {
    const targetCard = kpiCards.find((c) => c.id === id);
    if (!targetCard) return;

    if (activeFolderId !== "all" && targetCard.folderId !== activeFolderId) {
      const currentOverrides = targetCard.folderOverrides || {};
      const curVisible = currentOverrides[activeFolderId]?.visible !== undefined
        ? currentOverrides[activeFolderId].visible
        : targetCard.visible;
      const newVisible = !curVisible;
      setKpiCards((prev) =>
        prev.map((c) => {
          if (c.id !== id) return c;
          return {
            ...c,
            folderOverrides: {
              ...currentOverrides,
              [activeFolderId]: {
                ...(currentOverrides[activeFolderId] || {}),
                visible: newVisible,
              },
            },
          };
        })
      );
    } else {
      setKpiCards((prev) =>
        prev.map((c) => (c.id === id ? { ...c, visible: !c.visible } : c))
      );
    }
    setHasUnsavedChanges(true);
  };

  const handleDeleteKpiCard = (id: string) => {
    const targetCard = kpiCards.find((c) => c.id === id);
    if (!targetCard) return;

    const currentActiveFolder = activeFolderId;
    const activeFolderObj = folders.find((f) => f.id === currentActiveFolder);
    const activeFolderName = activeFolderObj?.name?.trim().toLowerCase();

    let updatedCards: KpiCardConfig[];

    if (currentActiveFolder && currentActiveFolder !== "all") {
      updatedCards = kpiCards.map((c) => {
        if (c.id !== id) return c;
        const currentHidden = Array.isArray(c.hiddenFolderIds) ? c.hiddenFolderIds : [];
        const newHidden = Array.from(
          new Set([
            ...currentHidden,
            currentActiveFolder,
            ...(activeFolderName ? [activeFolderName] : []),
          ])
        );
        const currentOverrides = c.folderOverrides || {};
        return {
          ...c,
          hiddenFolderIds: newHidden,
          folderOverrides: {
            ...currentOverrides,
            [currentActiveFolder]: {
              ...(currentOverrides[currentActiveFolder] || {}),
              visible: false,
            },
          },
        };
      });
    } else {
      updatedCards = kpiCards.map((c) => {
        if (c.id !== id) return c;
        const currentHidden = Array.isArray(c.hiddenFolderIds) ? c.hiddenFolderIds : [];
        return {
          ...c,
          visible: false,
          hiddenFolderIds: Array.from(new Set([...currentHidden, "all"])),
        };
      });
    }

    setKpiCards(updatedCards);
    setHasUnsavedChanges(true);
    saveKpiCardsLayout(updatedCards).catch(() => {});

    const folderLabel = currentActiveFolder !== "all" ? `folder "${activeFolderObj?.name || currentActiveFolder}"` : "all folders";
    recordAuditLog({
      action: "DELETE_KPI",
      performedBy: currentAdminEmail,
      adminEmail: currentAdminEmail,
      adminName: currentAdminName,
      target: targetCard?.customTitle || targetCard?.defaultTitle || id,
      details: `Deleted KPI card "${targetCard?.customTitle || targetCard?.defaultTitle || id}" from ${folderLabel}`,
    }).catch(() => {});
    toast.success(`KPI card moved to Deleted section for this folder.`);
  };

  const handleRestoreKpiCard = (id: string) => {
    const targetCard = kpiCards.find((c) => c.id === id);
    if (!targetCard) return;

    const currentActiveFolder = activeFolderId;
    const activeFolderObj = folders.find((f) => f.id === currentActiveFolder);
    const activeFolderName = activeFolderObj?.name?.trim().toLowerCase();

    let updatedCards: KpiCardConfig[];

    if (currentActiveFolder && currentActiveFolder !== "all") {
      updatedCards = kpiCards.map((c) => {
        if (c.id !== id) return c;
        const currentHidden = (c.hiddenFolderIds || []).filter(
          (h) => h !== currentActiveFolder && (!activeFolderName || h.trim().toLowerCase() !== activeFolderName)
        );
        const currentOverrides = { ...(c.folderOverrides || {}) };
        if (currentOverrides[currentActiveFolder]) {
          currentOverrides[currentActiveFolder] = {
            ...currentOverrides[currentActiveFolder],
            visible: true,
          };
        }
        return {
          ...c,
          visible: true,
          hiddenFolderIds: currentHidden,
          folderOverrides: currentOverrides,
        };
      });
    } else {
      updatedCards = kpiCards.map((c) => {
        if (c.id !== id) return c;
        const currentHidden = (c.hiddenFolderIds || []).filter((h) => h !== "all");
        return {
          ...c,
          visible: true,
          hiddenFolderIds: currentHidden,
        };
      });
    }

    setKpiCards(updatedCards);
    setHasUnsavedChanges(true);
    saveKpiCardsLayout(updatedCards).catch(() => {});

    const folderLabel = currentActiveFolder !== "all" ? `folder "${activeFolderObj?.name || currentActiveFolder}"` : "all folders";
    recordAuditLog({
      action: "RESTORE_KPI",
      performedBy: currentAdminEmail,
      adminEmail: currentAdminEmail,
      adminName: currentAdminName,
      target: targetCard?.customTitle || targetCard?.defaultTitle || id,
      details: `Restored KPI card "${targetCard?.customTitle || targetCard?.defaultTitle || id}" in ${folderLabel}`,
    }).catch(() => {});
    toast.success(`Restored "${targetCard.customTitle || targetCard.defaultTitle}" KPI card to active dashboard!`);
  };

  const handlePermanentDeleteKpiCard = (id: string) => {
    const targetCard = kpiCards.find((c) => c.id === id);
    const cardTitle = targetCard?.customTitle || targetCard?.defaultTitle || "KPI Card";

    setConfirmModalState({
      isOpen: true,
      title: "Permanently Delete KPI Card",
      message: `Are you sure you want to PERMANENTLY delete "${cardTitle}"? This cannot be undone.`,
      confirmText: "Delete Forever",
      onConfirm: () => {
        const updated = kpiCards.filter((c) => c.id !== id);
        setKpiCards(updated);
        setHasUnsavedChanges(true);
        saveKpiCardsLayout(updated).catch(() => {});

        recordAuditLog({
          action: "PERMANENT_DELETE_KPI",
          performedBy: currentAdminEmail,
          adminEmail: currentAdminEmail,
          adminName: currentAdminName,
          target: cardTitle,
          details: `Permanently deleted KPI card "${cardTitle}" (ID: ${id})`,
        }).catch(() => {});

        toast.success(`KPI Card "${cardTitle}" permanently deleted.`);
        setConfirmModalState((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleSaveKpiTitle = (id: string) => {
    const parsedVal = tempKpiValue.trim() !== "" && !isNaN(Number(tempKpiValue)) ? Number(tempKpiValue) : undefined;
    const targetCard = kpiCards.find((c) => c.id === id);
    if (!targetCard) return;

    const trimmedTitle = tempKpiTitle.trim();

    if (activeFolderId !== "all" && targetCard.folderId !== activeFolderId) {
      setKpiCards((prev) =>
        prev.map((c) => {
          if (c.id !== id) return c;
          const currentOverrides = c.folderOverrides || {};
          return {
            ...c,
            folderOverrides: {
              ...currentOverrides,
              [activeFolderId]: {
                ...(currentOverrides[activeFolderId] || {}),
                customTitle: trimmedTitle || undefined,
                manualValue: parsedVal,
              },
            },
          };
        })
      );
    } else {
      setKpiCards((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...c,
                customTitle: trimmedTitle || undefined,
                manualValue: parsedVal,
              }
            : c
        )
      );
    }
    setEditingKpiCardId(null);
    setHasUnsavedChanges(true);
    recordAuditLog({
      action: "EDIT_KPI",
      performedBy: currentAdminEmail,
      adminEmail: currentAdminEmail,
      adminName: currentAdminName,
      target: trimmedTitle || targetCard?.defaultTitle || id,
      details: `Edited KPI card "${trimmedTitle || targetCard?.defaultTitle || id}"${parsedVal !== undefined ? ` (Manual value set to ${parsedVal})` : ""}`,
    }).catch(() => {});
    toast.success("KPI card updated successfully.");
  };

  const handleAddPresetKpiCard = (type: KpiCardConfig["type"], defaultTitle: string) => {
    const newCard: KpiCardConfig = {
      id: `kpi_${type}_${Date.now()}`,
      type,
      defaultTitle,
      visible: true,
      order: kpiCards.length,
      folderId: activeFolderId !== "all" ? activeFolderId : undefined,
    };
    setKpiCards((prev) => [...prev, newCard]);
    setHasUnsavedChanges(true);
    setShowAddKpiModal(false);
    recordAuditLog({
      action: "CREATE_KPI",
      performedBy: currentAdminEmail,
      adminEmail: currentAdminEmail,
      adminName: currentAdminName,
      target: defaultTitle,
      details: `Added new KPI card "${defaultTitle}"`,
    }).catch(() => {});
    toast.success(`Added "${defaultTitle}" card!`);
  };

  // ================= CHART SECTION CONTROLS =================
  const handleMoveWidget = (id: string, direction: "up" | "down") => {
    const currentIndex = widgets.findIndex((w) => w.id === id);
    if (currentIndex === -1) return;

    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= widgets.length) return;

    const updated = [...widgets];
    const [moved] = updated.splice(currentIndex, 1);
    updated.splice(targetIndex, 0, moved);

    const reindexed = updated.map((w, i) => ({ ...w, order: i }));
    setWidgets(reindexed);
    setHasUnsavedChanges(true);
  };

  const activeFolderId = selectedFolderIds.length > 0 && !selectedFolderIds.includes("all") ? selectedFolderIds[0] : "all";

  const handleChangeColSpan = (id: string, colSpan: WidgetColSpan) => {
    const targetW = widgets.find((w) => w.id === id);
    if (!targetW) return;

    if (activeFolderId !== "all" && targetW.folderId !== activeFolderId && targetW.customConfig?.folderScope !== activeFolderId) {
      setWidgets((prev) =>
        prev.map((w) => {
          if (w.id !== id) return w;
          const currentOverrides = w.folderOverrides || {};
          return {
            ...w,
            folderOverrides: {
              ...currentOverrides,
              [activeFolderId]: {
                ...(currentOverrides[activeFolderId] || {}),
                colSpan,
              },
            },
          };
        })
      );
    } else {
      setWidgets((prev) =>
        prev.map((w) => (w.id === id ? { ...w, colSpan } : w))
      );
    }
    updatePinnedChartColSpan(id, colSpan);
    setHasUnsavedChanges(true);
    recordAuditLog({
      action: "RESIZE_CHART",
      performedBy: currentAdminEmail,
      adminEmail: currentAdminEmail,
      adminName: currentAdminName,
      target: targetW?.customTitle || targetW?.defaultTitle || id,
      details: `Changed chart width to ${colSpan} for "${targetW?.customTitle || targetW?.defaultTitle || id}"`,
    }).catch(() => {});
  };

  const handleToggleVisibility = (id: string) => {
    const targetW = widgets.find((w) => w.id === id);
    if (!targetW) return;

    if (activeFolderId !== "all" && targetW.folderId !== activeFolderId && targetW.customConfig?.folderScope !== activeFolderId) {
      const effectiveW = getEffectiveWidgetForFolder(targetW, activeFolderId);
      const newVisible = !effectiveW.visible;
      setWidgets((prev) =>
        prev.map((w) => {
          if (w.id !== id) return w;
          const currentOverrides = w.folderOverrides || {};
          return {
            ...w,
            folderOverrides: {
              ...currentOverrides,
              [activeFolderId]: {
                ...(currentOverrides[activeFolderId] || {}),
                visible: newVisible,
              },
            },
          };
        })
      );
    } else {
      setWidgets((prev) =>
        prev.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w))
      );
    }
    setHasUnsavedChanges(true);
  };

  const handleDeleteWidget = (id: string) => {
    const targetW = widgets.find((w) => w.id === id);
    if (!targetW) return;

    const currentActiveFolder = activeFolderId;
    const activeFolderObj = folders.find((f) => f.id === currentActiveFolder);
    const activeFolderName = activeFolderObj?.name?.trim();

    let updatedWidgets: WidgetLayoutConfig[];

    if (currentActiveFolder && currentActiveFolder !== "all") {
      updatedWidgets = widgets.map((w) => {
        if (w.id !== id) return w;
        const currentHidden = Array.isArray(w.hiddenFolderIds) ? w.hiddenFolderIds : [];
        const newHidden = Array.from(new Set([...currentHidden, currentActiveFolder, ...(activeFolderName ? [activeFolderName] : [])]));
        const currentOverrides = w.folderOverrides || {};
        return {
          ...w,
          hiddenFolderIds: newHidden,
          folderOverrides: {
            ...currentOverrides,
            [currentActiveFolder]: {
              ...(currentOverrides[currentActiveFolder] || {}),
              visible: false,
            },
          },
        };
      });
    } else {
      updatedWidgets = widgets.map((w) => {
        if (w.id !== id) return w;
        const currentHidden = Array.isArray(w.hiddenFolderIds) ? w.hiddenFolderIds : [];
        return {
          ...w,
          visible: false,
          hiddenFolderIds: Array.from(new Set([...currentHidden, "all"])),
        };
      });
    }

    setWidgets(updatedWidgets);
    setHasUnsavedChanges(true);
    saveAnalyticsLayout(updatedWidgets).catch(() => {});

    const folderLabel = currentActiveFolder !== "all" ? `folder "${activeFolderName || currentActiveFolder}"` : "all folders";
    recordAuditLog({
      action: "DELETE_CHART",
      performedBy: currentAdminEmail,
      adminEmail: currentAdminEmail,
      adminName: currentAdminName,
      target: targetW?.customTitle || targetW?.defaultTitle || id,
      details: `Deleted chart "${targetW?.customTitle || targetW?.defaultTitle || id}" from ${folderLabel}`,
    }).catch(() => {});
    toast.success(`Chart moved to Deleted Charts for this folder.`);
  };

  const handleRestoreWidget = (id: string) => {
    const targetW = widgets.find((w) => w.id === id);
    if (!targetW) return;

    const currentActiveFolder = activeFolderId;
    const activeFolderObj = folders.find((f) => f.id === currentActiveFolder);
    const activeFolderName = activeFolderObj?.name?.trim().toLowerCase();

    let updatedWidgets: WidgetLayoutConfig[];

    if (currentActiveFolder && currentActiveFolder !== "all") {
      updatedWidgets = widgets.map((w) => {
        if (w.id !== id) return w;
        const currentHidden = (w.hiddenFolderIds || []).filter(
          (h) => h !== currentActiveFolder && (!activeFolderName || h.trim().toLowerCase() !== activeFolderName)
        );
        const currentOverrides = { ...(w.folderOverrides || {}) };
        if (currentOverrides[currentActiveFolder]) {
          currentOverrides[currentActiveFolder] = {
            ...currentOverrides[currentActiveFolder],
            visible: true,
          };
        }
        return {
          ...w,
          visible: true,
          hiddenFolderIds: currentHidden,
          folderOverrides: currentOverrides,
        };
      });
    } else {
      updatedWidgets = widgets.map((w) => {
        if (w.id !== id) return w;
        const currentHidden = (w.hiddenFolderIds || []).filter((h) => h !== "all");
        return {
          ...w,
          visible: true,
          hiddenFolderIds: currentHidden,
        };
      });
    }

    setWidgets(updatedWidgets);
    setHasUnsavedChanges(true);
    saveAnalyticsLayout(updatedWidgets).catch(() => {});

    const folderLabel = currentActiveFolder !== "all" ? `folder "${activeFolderObj?.name || currentActiveFolder}"` : "all folders";
    recordAuditLog({
      action: "RESTORE_CHART",
      performedBy: currentAdminEmail,
      adminEmail: currentAdminEmail,
      adminName: currentAdminName,
      target: targetW?.customTitle || targetW?.defaultTitle || id,
      details: `Restored chart "${targetW?.customTitle || targetW?.defaultTitle || id}" in ${folderLabel}`,
    }).catch(() => {});
    toast.success(`Restored "${targetW.customTitle || targetW.defaultTitle}" to active dashboard!`);
  };

  const handlePermanentDeleteWidget = (id: string) => {
    const targetW = widgets.find((w) => w.id === id);
    const chartTitle = targetW?.customTitle || targetW?.defaultTitle || "Chart";

    setConfirmModalState({
      isOpen: true,
      title: "Permanently Delete Chart",
      message: `Are you sure you want to PERMANENTLY delete "${chartTitle}"? This cannot be undone.`,
      confirmText: "Delete Forever",
      onConfirm: () => {
        const updated = widgets.filter((w) => w.id !== id);
        setWidgets(updated);
        setHasUnsavedChanges(true);
        saveAnalyticsLayout(updated).catch(() => {});

        recordAuditLog({
          action: "PERMANENT_DELETE_CHART",
          performedBy: currentAdminEmail,
          adminEmail: currentAdminEmail,
          adminName: currentAdminName,
          target: chartTitle,
          details: `Permanently deleted chart "${chartTitle}" (ID: ${id})`,
        }).catch(() => {});

        toast.success(`Chart "${chartTitle}" permanently deleted.`);
        setConfirmModalState((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleClearAllDeletedElements = () => {
    const totalDeleted = deletedWidgets.length + deletedKpiCards.length;
    if (totalDeleted === 0) return;

    setConfirmModalState({
      isOpen: true,
      title: "Purge All Deleted Elements",
      message: `Are you sure you want to PERMANENTLY purge all ${totalDeleted} deleted elements? This action cannot be undone.`,
      confirmText: "Purge All Permanently",
      onConfirm: () => {
        const deletedWidgetIds = new Set(deletedWidgets.map((w) => w.id));
        const deletedKpiIds = new Set(deletedKpiCards.map((c) => c.id));

        const updatedWidgets = widgets.filter((w) => !deletedWidgetIds.has(w.id));
        const updatedKpis = kpiCards.filter((c) => !deletedKpiIds.has(c.id));

        setWidgets(updatedWidgets);
        setKpiCards(updatedKpis);
        setHasUnsavedChanges(true);
        saveAnalyticsLayout(updatedWidgets).catch(() => {});
        saveKpiCardsLayout(updatedKpis).catch(() => {});

        recordAuditLog({
          action: "CLEAR_DELETED_ELEMENTS",
          performedBy: currentAdminEmail,
          adminEmail: currentAdminEmail,
          adminName: currentAdminName,
          target: "Deleted Dashboard Elements",
          details: `Permanently deleted ${deletedWidgets.length} charts and ${deletedKpiCards.length} KPI cards`,
        }).catch(() => {});

        toast.success(`Permanently deleted ${totalDeleted} element(s).`);
        setConfirmModalState((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleStartEditTitle = (widget: WidgetLayoutConfig) => {
    const effectiveW = getEffectiveWidgetForFolder(widget, activeFolderId);
    setEditingWidgetId(widget.id);
    setTempTitle(effectiveW.customTitle !== undefined ? effectiveW.customTitle : effectiveW.defaultTitle);
    setTempSubtitle(effectiveW.customSubtitle !== undefined ? effectiveW.customSubtitle : (effectiveW.defaultSubtitle || ""));
  };

  const handleSaveTitle = (id: string) => {
    const targetW = widgets.find((w) => w.id === id);
    if (!targetW) return;

    const trimmedTitle = tempTitle.trim() || targetW.defaultTitle;
    const trimmedSubtitle = tempSubtitle.trim(); // "" if cleared

    if (activeFolderId !== "all" && targetW.folderId !== activeFolderId && targetW.customConfig?.folderScope !== activeFolderId) {
      setWidgets((prev) =>
        prev.map((w) => {
          if (w.id !== id) return w;
          const currentOverrides = w.folderOverrides || {};
          return {
            ...w,
            folderOverrides: {
              ...currentOverrides,
              [activeFolderId]: {
                ...(currentOverrides[activeFolderId] || {}),
                customTitle: trimmedTitle,
                customSubtitle: trimmedSubtitle,
              },
            },
          };
        })
      );
    } else {
      setWidgets((prev) =>
        prev.map((w) =>
          w.id === id
            ? {
                ...w,
                customTitle: trimmedTitle,
                customSubtitle: trimmedSubtitle,
              }
            : w
        )
      );
    }
    setEditingWidgetId(null);
    setHasUnsavedChanges(true);
    recordAuditLog({
      action: "EDIT_CHART_TITLE",
      performedBy: currentAdminEmail,
      adminEmail: currentAdminEmail,
      adminName: currentAdminName,
      target: trimmedTitle,
      details: `Edited chart title to "${trimmedTitle}"`,
    }).catch(() => {});
  };

  const handleSaveLayout = async () => {
    try {
      await Promise.all([
        saveAnalyticsLayout(widgets),
        saveKpiCardsLayout(kpiCards),
      ]);
      setHasUnsavedChanges(false);
      await recordAuditLog({
        action: "UPDATE_LAYOUT",
        performedBy: currentAdminEmail,
        adminEmail: currentAdminEmail,
        adminName: currentAdminName,
        target: "Analytics Dashboard",
        details: `Saved updated dashboard layout & designs (${widgets.length} charts, ${kpiCards.length} KPI cards)`,
      });
      toast.success("Custom layout saved successfully!");
    } catch {
      toast.error("Failed to save layout.");
    }
  };

  const handleExitEditMode = () => {
    setIsEditorMode(false);
    setLayoutEditorEnabled(false);
  };

  const handleUpdateExistingWidget = (updatedWidget: WidgetLayoutConfig) => {
    if (activeFolderId !== "all" && updatedWidget.folderId !== activeFolderId && updatedWidget.customConfig?.folderScope !== activeFolderId) {
      // Save per-folder override for built-in/global charts so changes are isolated to this folder
      setWidgets((prev) =>
        prev.map((w) => {
          if (w.id !== updatedWidget.id) return w;
          const currentOverrides = w.folderOverrides || {};
          return {
            ...w,
            folderOverrides: {
              ...currentOverrides,
              [activeFolderId]: {
                ...(currentOverrides[activeFolderId] || {}),
                customTitle: updatedWidget.customTitle,
                customSubtitle: updatedWidget.customSubtitle,
                colSpan: updatedWidget.colSpan,
              },
            },
          };
        })
      );
    } else {
      setWidgets((prev) =>
        prev.map((w) => (w.id === updatedWidget.id ? updatedWidget : w))
      );
    }
    setHasUnsavedChanges(true);
    toast.success(`Updated "${updatedWidget.customTitle || updatedWidget.defaultTitle}" chart logic!`);
  };

  const handleAddNewWidget = (newWidget: WidgetLayoutConfig) => {
    const targetFolderId = activeFolderId !== "all" ? activeFolderId : undefined;
    const scopedWidget: WidgetLayoutConfig = {
      ...newWidget,
      folderId: targetFolderId,
      customConfig: newWidget.customConfig
        ? { ...newWidget.customConfig, folderScope: targetFolderId || "all" }
        : undefined,
    };

    if (scopedWidget.customConfig?.type === "kpi") {
      const newCard: KpiCardConfig = {
        id: scopedWidget.id,
        type: "custom",
        defaultTitle: scopedWidget.defaultTitle,
        customTitle: scopedWidget.customTitle,
        defaultSubtitle: scopedWidget.defaultSubtitle,
        customSubtitle: scopedWidget.customSubtitle,
        visible: true,
        order: kpiCards.length,
        folderId: targetFolderId,
        customConfig: scopedWidget.customConfig,
      };
      setKpiCards((prev) => [...prev, newCard]);
      setHasUnsavedChanges(true);
      toast.success(`Added "${scopedWidget.defaultTitle}" to KPI Cards!`);
    } else {
      setWidgets((prev) => [...prev, scopedWidget]);
      setHasUnsavedChanges(true);
      const folderObj = folders.find((f) => f.id === activeFolderId);
      const folderName = folderObj?.name || activeFolderId;
      toast.success(
        targetFolderId
          ? `Added "${scopedWidget.defaultTitle}" to folder "${folderName}"!`
          : `Added "${scopedWidget.defaultTitle}" to dashboard!`
      );
    }
  };

  // Drag and Drop (HTML5 Native for charts)
  const handleDragStart = (id: string) => {
    setDraggedWidgetId(id);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (targetId: string) => {
    if (!draggedWidgetId || draggedWidgetId === targetId) return;

    const fromIndex = widgets.findIndex((w) => w.id === draggedWidgetId);
    const toIndex = widgets.findIndex((w) => w.id === targetId);

    if (fromIndex === -1 || toIndex === -1) return;

    const updated = [...widgets];
    const [dragged] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, dragged);

    const reindexed = updated.map((w, i) => ({ ...w, order: i }));
    setWidgets(reindexed);
    setHasUnsavedChanges(true);
    setDraggedWidgetId(null);
  };

  const handleSetDefaultScope = async () => {
    if (!isLoggedIn) return;
    setIsSavingDefault(true);
    try {
      await setGlobalDefaultScope({
        folderIds: selectedFolderIds,
        datasetIds: ["all"],
      });
      setSaveDefaultSuccess(true);
      toast.success(`Current folder filter saved as the default view for all pages.`, "Global Default Saved");
      setTimeout(() => setSaveDefaultSuccess(false), 2500);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to set default view.", "Error");
    } finally {
      setIsSavingDefault(false);
    }
  };

  const presentDateFormatted = useMemo(() => {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(new Date());
  }, []);

  const filteredRecords = useMemo(() => {
    let list = allRecords.filter((r) => !r.isHidden);

    if (deferredFolderIds.length > 0 && !deferredFolderIds.includes("all")) {
      const folderIdSet = new Set(deferredFolderIds);
      const folderNamesSet = new Set(
        deferredFolderIds
          .map((fId) => folders.find((folder) => folder.id === fId)?.name?.toLowerCase())
          .filter(Boolean) as string[]
      );

      list = list.filter((r) => {
        if (r.folderId === "__live_crm_report__") return true;
        if (folderIdSet.has(r.folderId || "folder_default")) return true;
        if (r.folderName && folderNamesSet.has(r.folderName.toLowerCase())) return true;
        return false;
      });
    }

    if (deferredStartDate || deferredEndDate) {
      list = list.filter((r) => {
        const recDate = getCachedRecordDate(r);
        if (!recDate) return false;

        if (deferredStartDate && recDate < deferredStartDate) return false;
        if (deferredEndDate && recDate > deferredEndDate) return false;

        return true;
      });
    }

    return list;
  }, [allRecords, deferredFolderIds, folders, deferredStartDate, deferredEndDate]);

  // Telephony Summary computed from CRM uploaded sheet records & form submissions
  const crmTelephonySummary: TelephonySummaryData = useMemo(() => {
    if (liveCloudKpiOverride) {
      return liveCloudKpiOverride;
    }

    let inTotal = 0;
    let outTotal = 0;
    let outConn = 0;
    let outAns = 0;

    for (let i = 0; i < filteredRecords.length; i++) {
      const r = filteredRecords[i];
      const type = getCachedCallType(r);
      const isConn = isCachedStrictConnected(r);
      const isAns = isCachedStrictAnswered(r);

      if (type === "Inbound") {
        inTotal++;
      } else {
        outTotal++;
        if (isConn) outConn++;
        if (isAns) outAns++;
      }
    }

    // Inbound: In Dhwani CRM, all inbound records saved from form submission are answered calls.
    // There are NO abandoned calls in inbound (abandoned = 0).
    const inAns = inTotal;
    const inAband = 0;
    const inAnsPct = inTotal > 0 ? "100%" : "0.0%";
    const inAbandPct = "0.0%";

    // Outbound:
    // Connected = Category column is "Connected"
    // Answered = Sub Category column is "Answered"
    // Not Answered / Not Connected = Category is "Not Connected" (or outTotal - outConn)
    const outNotConn = Math.max(0, outTotal - outConn);
    const outAnsPct = outTotal > 0 ? ((outAns / outTotal) * 100).toFixed(1) : "0.0";
    const outNotConnPct = outTotal > 0 ? ((outNotConn / outTotal) * 100).toFixed(1) : "0.0";
    const outConnPct = outTotal > 0 ? ((outConn / outTotal) * 100).toFixed(1) : "0.0";

    // Overall / All Channels:
    const totAll = inTotal + outTotal;
    const totAns = inAns + outAns; // all inbound (answered) + outbound answered
    const totNotConn = inAband + outNotConn;
    const totAnsPct = totAll > 0 ? ((totAns / totAll) * 100).toFixed(1) : "0.0";
    const totNotConnPct = totAll > 0 ? ((totNotConn / totAll) * 100).toFixed(1) : "0.0";

    return {
      inboundSharePct: totAll > 0 ? ((inTotal / totAll) * 100).toFixed(1) : "0.0",
      outboundSharePct: totAll > 0 ? ((outTotal / totAll) * 100).toFixed(1) : "0.0",
      inbound: {
        total: inTotal,
        answered: inAns,
        abandoned: inAband,
        answeredPct: inAnsPct,
        abandonedPct: inAbandPct,
      },
      outbound: {
        total: outTotal,
        answered: outAns,
        notAnswered: outNotConn,
        answeredPct: outAnsPct,
        notAnsweredPct: outNotConnPct,
        connected: outConn,
        connectedPct: outConnPct,
      },
      overall: {
        total: totAll,
        answered: totAns,
        notConnected: totNotConn,
        answeredPct: totAnsPct,
        notConnectedPct: totNotConnPct,
      },
    };
  }, [filteredRecords]);

  // Synchronize CRM live telephony KPIs to Pinned Dashboard items in real time
  useEffect(() => {
    if (crmTelephonySummary && crmTelephonySummary.overall.total > 0) {
      syncPinnedKpiLiveValues([
        { idOrTitle: "crm_inbound_calls", value: crmTelephonySummary.inbound.total.toLocaleString(), badge: `${crmTelephonySummary.inboundSharePct}%` },
        { idOrTitle: "crm_outbound_calls", value: crmTelephonySummary.outbound.total.toLocaleString(), badge: `${crmTelephonySummary.outboundSharePct}%` },
        { idOrTitle: "crm_total_calls", value: crmTelephonySummary.overall.total.toLocaleString(), badge: "100%" },
      ]);
    }
  }, [crmTelephonySummary]);

  const isFilterActive = Boolean(startDate || endDate);

  // Render individual chart or widget by ID
  const renderChart = (widget: WidgetLayoutConfig) => {
    // 1. Separate Unified Funnel KPI Section
    if (widget.id === "funnel_kpi") {
      return (
        <CallFunnelKPI
          records={filteredRecords}
          selectedFolderId={selectedFolderIds}
          folders={folders}
          kpiCards={kpiCards}
          isEditorMode={isEditorMode}
          isFilterActive={isFilterActive}
          onMoveCard={handleMoveKpiCard}
          onReorderCard={handleReorderKpiCard}
          onEditCardTitle={(card) => {
            setEditingKpiCardId(card.id);
            const ovr = activeFolderId !== "all" && card.folderOverrides ? card.folderOverrides[activeFolderId] : undefined;
            setTempKpiTitle(ovr?.customTitle || card.customTitle || card.defaultTitle);
            const val = ovr?.manualValue !== undefined ? ovr.manualValue : card.manualValue;
            setTempKpiValue(val !== undefined ? String(val) : "");
          }}
          onToggleCardVisibility={handleToggleKpiCardVisibility}
          onDeleteCard={handleDeleteKpiCard}
          onAddCardClick={() => setShowAddKpiModal(true)}
        />
      );
    }

    const pinAction = isAdmin && widget.id !== "funnel_kpi" ? (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          const title = widget.customTitle || widget.defaultTitle;
          const currentSpan = (activeFolderId !== "all" && widget.folderOverrides?.[activeFolderId]?.colSpan) || widget.colSpan || 6;
          const pinned = togglePinChartItem({
            id: widget.id,
            source: "crm",
            title,
            colSpan: currentSpan,
          });
          toast.success(
            pinned ? `Pinned "${title}" to Dashboard` : `Unpinned "${title}" from Dashboard`
          );
        }}
        className={`p-1.5 rounded-lg border transition-all flex items-center justify-center shrink-0 cursor-pointer ${
          pinnedChartIds.includes(widget.id)
            ? "bg-blue-600 text-white border-blue-600 shadow-xs"
            : "bg-white/80 dark:bg-slate-900/80 border-slate-200 dark:border-slate-800 text-slate-400 hover:text-blue-600 hover:border-blue-300"
        }`}
        title={pinnedChartIds.includes(widget.id) ? "Unpin from Master Dashboard" : "Pin to Master Dashboard"}
      >
        <Pin className={`w-3.5 h-3.5 ${pinnedChartIds.includes(widget.id) ? "fill-current" : ""}`} />
      </button>
    ) : null;

    // 2. Dedicated Call Re-attempt Distribution & Decay Bar
    if (widget.id === "call_reattempts") {
      return (
        <CallReattemptsBar
          records={filteredRecords}
          selectedFolderId={selectedFolderIds}
          folders={folders}
          customTitle={widget.customTitle}
          customSubtitle={widget.customSubtitle}
          headerAction={pinAction}
        />
      );
    }

    // 4. User-created Custom Formula or AI Widgets, or built-in charts with custom formula override
    if (widget.isCustom || widget.id.startsWith("custom_") || widget.customConfig) {
      return (
        <CustomDynamicWidget
          widget={widget}
          records={filteredRecords}
          folders={folders}
          headerAction={pinAction}
        />
      );
    }

    // 5. Standard Survey Analytics Charts
    switch (widget.id) {
      case "checkup_interest":
        return (
          <CheckupInterestPie
            records={filteredRecords}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      case "reasons_nlp":
        return (
          <ReasonsDoughnut
            records={filteredRecords}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      case "gender_ratio":
        return (
          <GenderRatioPie
            records={filteredRecords}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      case "healthcare_expenses":
        return (
          <AnnualHealthcareExpenses
            records={filteredRecords}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      case "age_demographics":
        return (
          <BeneficiaryAgeDemographics
            records={filteredRecords}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      case "previous_checkup":
        return (
          <PreviousCheckupPie
            records={filteredRecords}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      case "past_visit_reason":
        return (
          <PastVisitReasonPie
            records={filteredRecords}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      case "daily_calling_trend":
        return (
          <DailyCallingTrend
            records={filteredRecords}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      case "agent_performance":
        return (
          <AgentPerformance
            records={filteredRecords}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      case "hourly_call_patterns":
        return (
          <HourlyCallPatterns
            records={filteredRecords}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      case "call_reattempts":
        return (
          <CallReattemptsBar
            records={filteredRecords}
            selectedFolderId={selectedFolderIds}
            folders={folders}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      case "weekly_calling_patterns":
        return (
          <WeeklyCallingPatternsBar
            records={filteredRecords}
            selectedFolderId={selectedFolderIds}
            folders={folders}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      case "agent_willingness_breakdown":
        return (
          <AgentWillingnessBreakdownBar
            records={filteredRecords}
            selectedFolderId={selectedFolderIds}
            folders={folders}
            customTitle={widget.customTitle}
            customSubtitle={widget.customSubtitle}
            headerAction={pinAction}
          />
        );
      default:
        return null;
    }
  };

  const displayedWidgets = useMemo(() => {
    return widgets
      .filter((w) => isWidgetMatchingFolder(w, deferredFolderIds, folders))
      .map((w) => getEffectiveWidgetForFolder(w, activeFolderId))
      .filter((w) => isEditorMode || w.visible !== false);
  }, [widgets, deferredFolderIds, folders, activeFolderId, isEditorMode]);

  const deletedWidgets = useMemo(() => {
    return widgets
      .filter((w) => isWidgetDeletedInFolder(w, activeFolderId, folders))
      .map((w) => getEffectiveWidgetForFolder(w, activeFolderId));
  }, [widgets, activeFolderId, folders]);

  const deletedKpiCards = useMemo(() => {
    return kpiCards
      .filter((c) => isWidgetDeletedInFolder(c, activeFolderId, folders))
      .map((c) => {
        if (activeFolderId !== "all" && c.folderOverrides && c.folderOverrides[activeFolderId]) {
          const ovr = c.folderOverrides[activeFolderId];
          return {
            ...c,
            customTitle: ovr.customTitle !== undefined ? ovr.customTitle : c.customTitle,
            customSubtitle: ovr.customSubtitle !== undefined ? ovr.customSubtitle : c.customSubtitle,
            visible: ovr.visible !== undefined ? ovr.visible : c.visible,
          };
        }
        return c;
      });
  }, [kpiCards, activeFolderId, folders]);

  return (
    <div className="space-y-3 sm:space-y-4">
      {loading ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-3 sm:space-y-4 animate-in fade-in-50 slide-in-from-bottom-2 duration-500 ease-out fill-mode-forwards">
          
          {/* ================= EDIT MODE TOP BANNER TOOLBAR (Directly below header without overlap) ================= */}
          {isEditorMode && (
            <div className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border-2 border-blue-500 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3 animate-in fade-in duration-150">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#065fd4] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Palette className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      Layout Customization Active
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      EDITING MODE
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-100 text-[#065fd4] dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                      {deferredFolderIds.length === 0 || deferredFolderIds.includes("all")
                        ? "🌐 All Folders View"
                        : `📁 Folder: ${folders.find((f) => f.id === deferredFolderIds[0])?.name || deferredFolderIds[0]}`}
                    </span>
                    {hasUnsavedChanges && (
                      <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 animate-pulse">
                        ● Unsaved Changes
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 hidden sm:block">
                    Reorder sections, adjust widths (1/3, 1/2, 2/3, Full), customize titles, or add new charts.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Add New Widget Button */}
                <button
                  type="button"
                  onClick={() => {
                    setEditingWidgetForModal(null);
                    setShowAddWidgetModal(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New KPI / Chart</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveLayout}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Layout</span>
                </button>

                <button
                  type="button"
                  onClick={handleExitEditMode}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Exit
                </button>
              </div>
            </div>
          )}

          {/* ================= TOP HEADER & FILTER BAR ================= */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-2 mb-1">
            {/* Left Side: Clean Date Range Selector (From - To) + Reset (Same as Dashboard & C-Zentrix) */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Date Filter: From */}
              <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">From</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
                />
              </div>

              {/* Date Filter: To */}
              <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">To</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
                />
              </div>

              {/* Single Unified Reset Button */}
              {isFilterActive && (
                <button
                  type="button"
                  onClick={() => {
                    setStartDate("");
                    setEndDate("");
                  }}
                  className="px-2.5 py-1 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 border border-rose-200/60 dark:border-rose-900/60 rounded-xl transition-colors cursor-pointer"
                  title="Reset date filters"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Sync Status Banner */}
          {syncDhwaniStatusMsg && (
            <div className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 flex items-center justify-between">
              <span>{syncDhwaniStatusMsg}</span>
              <button
                onClick={() => setSyncDhwaniStatusMsg(null)}
                className="text-slate-400 hover:text-slate-600 text-xs ml-2 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* ================= 3 BIG KPI BOXES: INBOUND, OUTBOUND, TOTAL CALLS (FROM CRM DATA) ================= */}
          <TelephonySummaryThreeCards
            summary={crmTelephonySummary}
          />

          {/* ================= EDIT MODE: DELETED / ARCHIVED ELEMENTS SECTION ================= */}
          {isEditorMode && (
            <div className="space-y-4 pt-4 pb-8 no-print animate-in fade-in duration-200">
              {/* Dot / Dashed Separator Line */}
              <div className="relative flex items-center justify-center my-6">
                <div className="w-full border-t-2 border-dashed border-rose-300 dark:border-rose-900/60" />
                <div className="absolute px-4 py-1.5 rounded-full bg-rose-50 dark:bg-rose-950 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-3 shadow-xs">
                  <div className="flex items-center gap-2">
                    <Trash2 className="w-4 h-4 text-rose-500" />
                    <span>
                      Deleted Dashboard Elements for{" "}
                      {activeFolderId !== "all"
                        ? `📁 ${folders.find((f) => f.id === activeFolderId)?.name || activeFolderId}`
                        : "🌐 All Folders"}
                      {" "}({deletedWidgets.length + deletedKpiCards.length})
                    </span>
                  </div>

                  {deletedWidgets.length + deletedKpiCards.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAllDeletedElements}
                      className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-2xs cursor-pointer transition-colors"
                      title="Permanently delete all elements in this section"
                    >
                      Delete All Permanently
                    </button>
                  )}
                </div>
              </div>

              {deletedWidgets.length === 0 && deletedKpiCards.length === 0 ? (
                <div className="p-8 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 text-center space-y-1">
                  <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 mx-auto flex items-center justify-center mb-2">
                    <Check className="w-5 h-5 text-emerald-500" />
                  </div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    No Deleted Charts or KPI Cards for This Folder
                  </p>
                  <p className="text-[11px] text-slate-400 max-w-md mx-auto">
                    When you delete any chart or KPI metric card in Edit Mode, it will appear here in this section so you can easily restore it back to the active dashboard anytime.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Deleted KPI Cards Sub-section */}
                  {deletedKpiCards.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2 px-1">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Deleted KPI Metric Cards ({deletedKpiCards.length})
                        </span>
                        <span className="text-[11px] text-slate-400">
                          — Click <strong>Restore KPI</strong> to return card to top metric row.
                        </span>
                      </div>
                      <CallFunnelKPI
                        records={filteredRecords}
                        selectedFolderId={selectedFolderIds}
                        folders={folders}
                        kpiCards={deletedKpiCards}
                        isDeletedView={true}
                        onRestoreCard={handleRestoreKpiCard}
                        onPermanentDeleteCard={handlePermanentDeleteKpiCard}
                      />
                    </div>
                  )}

                  {/* Deleted Charts Sub-section */}
                  {deletedWidgets.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2 px-1">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Deleted Analytics Charts ({deletedWidgets.length})
                        </span>
                        <span className="text-[11px] text-slate-400">
                          — Click <strong>Restore Chart</strong> to return any chart to active dashboard in full working mode.
                        </span>
                      </div>

                      <div className="grid grid-cols-12 gap-3 sm:gap-4">
                        {deletedWidgets.map((widget) => {
                          const currentSpan = widget.id === "funnel_kpi" ? 12 : (widget.colSpan || 12);
                          return (
                            <div
                              key={`deleted_${widget.id}`}
                              className={`${getColSpanClass(currentSpan)} min-w-0 rounded-2xl border-2 border-dashed border-rose-300 dark:border-rose-900/70 bg-rose-50/10 dark:bg-rose-950/10 p-2.5 flex flex-col transition-all relative overflow-hidden group`}
                            >
                              {/* Top Restore Header Bar */}
                              <div className="mb-2 px-3 py-2 rounded-xl bg-white/95 dark:bg-[#0f172a]/95 border border-rose-200 dark:border-rose-900/50 shadow-xs flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-900 shrink-0">
                                    DELETED
                                  </span>
                                  <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                    {widget.customTitle || widget.defaultTitle}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleRestoreWidget(widget.id)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all cursor-pointer hover:scale-[1.02]"
                                    title="Restore this chart back to active layout"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Restore Chart</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handlePermanentDeleteWidget(widget.id)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-all cursor-pointer hover:scale-[1.02]"
                                    title="Permanently delete this chart"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete Forever</span>
                                  </button>
                                </div>
                              </div>

                              {/* Render the working chart in preview container */}
                              <div className="flex-1 min-h-[280px] opacity-90 group-hover:opacity-100 transition-opacity">
                                {renderChart(widget)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================= 5. BENEFICIARY SURVEY PIVOT REPORT (CAMPAIGN METRICS & NUMBER GENERATOR - STRICTLY MASTER ADMIN ONLY) ================= */}
          {isMasterAdmin && (
            <div className="pt-2">
              <BeneficiarySurveyPivotReport
                records={allRecords}
                folders={folders}
                cloudReportData={cloudCrmData}
                onRefreshCloud={handleSyncDhwaniCRM}
                isSyncingCloud={isSyncingDhwani}
                onApplySummaryToDashboard={(summary) => {
                  const nextSummary: TelephonySummaryData = {
                    inboundSharePct: summary.inbound_share_pct.replace("%", ""),
                    outboundSharePct: summary.outbound_share_pct.replace("%", ""),
                    inbound: {
                      total: summary.total_inbound,
                      answered: summary.inbound_answered,
                      abandoned: summary.inbound_abandoned,
                      answeredPct: summary.inbound_ans_pct,
                      abandonedPct: summary.inbound_aband_pct,
                    },
                    outbound: {
                      total: summary.total_outbound,
                      answered: summary.outbound_answered,
                      notAnswered: summary.outbound_not_connected,
                      connected: summary.outbound_connected,
                      answeredPct: summary.outbound_ans_pct,
                      notAnsweredPct: summary.outbound_not_conn_pct,
                      connectedPct: summary.outbound_conn_pct,
                    },
                    overall: {
                      total: summary.total_calls,
                      answered: summary.total_answered,
                      notConnected: Math.max(0, summary.total_calls - summary.total_connected),
                      answeredPct: summary.overall_ans_pct,
                      notConnectedPct: summary.overall_not_conn_pct,
                    },
                  };
                  setLiveCloudKpiOverride(nextSummary);
                  try {
                    localStorage.setItem("ekms_dhwani_synced_summary_v1", JSON.stringify(nextSummary));
                  } catch {}
                }}
              />
            </div>
          )}

          {/* ================= MODAL: EDIT INDIVIDUAL KPI CARD (TITLE & MANUAL VALUE) ================= */}
          {editingKpiCardId && (() => {
            const currentEditingCard = kpiCards.find((c) => c.id === editingKpiCardId);
            const isVisitedCard = currentEditingCard?.type === "visited";

            return (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-in fade-in">
                <GlassCard className="w-full max-w-sm p-4 space-y-3.5 border-blue-400 dark:border-blue-600 shadow-xl">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Edit KPI Card Details
                    </h4>
                    <button
                      type="button"
                      onClick={() => setEditingKpiCardId(null)}
                      className="p-1 rounded text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Card Title:
                    </label>
                    <input
                      type="text"
                      value={tempKpiTitle}
                      onChange={(e) => setTempKpiTitle(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                      autoFocus
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        KPI Number / Value:
                      </label>
                      {isVisitedCard && (
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                          Manual Input
                        </span>
                      )}
                    </div>
                    <input
                      type="number"
                      min="0"
                      placeholder={isVisitedCard ? "e.g. 50" : "Auto-computed (or enter manual number)"}
                      value={tempKpiValue}
                      onChange={(e) => setTempKpiValue(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-bold font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      {isVisitedCard
                        ? "Enter the physical number of beneficiaries who visited/attended the camp."
                        : "Leave empty to keep auto-calculating, or enter a number to override."}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        const idToDelete = editingKpiCardId;
                        setEditingKpiCardId(null);
                        handlePermanentDeleteKpiCard(idToDelete);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 cursor-pointer transition-colors"
                      title="Permanently delete this KPI card from dashboard"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Forever</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingKpiCardId(null)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveKpiTitle(editingKpiCardId)}
                        className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs cursor-pointer flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Changes</span>
                      </button>
                    </div>
                  </div>
                </GlassCard>
              </div>
            );
          })()}

          {/* ================= MODAL: ADD KPI CARD ================= */}
          {showAddKpiModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-in fade-in">
              <GlassCard className="w-full max-w-md p-5 space-y-4 border-slate-300 dark:border-slate-700 shadow-2xl">
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-blue-100 dark:bg-indigo-950 text-[#065fd4] dark:text-indigo-400">
                      <Plus className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        Add KPI Metric Card
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        4 cards per row, additional cards wrap below.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddKpiModal(false)}
                    className="p-1 rounded text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Select Standard Metric Card:
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { type: "total_beneficiaries" as const, label: "Total Beneficiaries" },
                      { type: "calls_attempted" as const, label: "Total Calls Attempted" },
                      { type: "unique_calls_attempted" as const, label: "Total Unique Calls Attempted" },
                      { type: "calls_connected" as const, label: "Total Calls Connected" },
                      { type: "unique_calls_connected" as const, label: "Total Unique Calls Connected" },
                      { type: "qualified_calls" as const, label: "Total Qualified Calls" },
                      { type: "unique_qualified_calls" as const, label: "Total Unique Qualified Calls" },
                      { type: "checkup_interested" as const, label: "Interested in Preventive Check-up" },
                      { type: "checkup_not_interested" as const, label: "Not Interested" },
                      { type: "confirmed_bookings" as const, label: "Confirmed Bookings" },
                      { type: "visited" as const, label: "Visited" },
                      { type: "avg_calling_per_day" as const, label: "Average Calling Per Day" },
                    ].map((item) => (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => handleAddPresetKpiCard(item.type, item.label.toUpperCase())}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 hover:bg-blue-50 dark:bg-slate-900 dark:hover:bg-indigo-950/40 text-left text-xs font-bold text-slate-800 dark:text-slate-200 transition-all flex items-center justify-between cursor-pointer"
                      >
                        <span>{item.label}</span>
                        <Plus className="w-3.5 h-3.5 text-[#065fd4]" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddKpiModal(false);
                      setShowAddWidgetModal(true);
                    }}
                    className="w-full p-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Custom Formula / AI Metric Card</span>
                  </button>
                </div>
              </GlassCard>
            </div>
          )}

          {/* Add / Edit Custom Widget Modal (Formula / AI) */}
          <AddWidgetModal
            isOpen={showAddWidgetModal}
            onClose={() => {
              setShowAddWidgetModal(false);
              setEditingWidgetForModal(null);
            }}
            onAddWidget={handleAddNewWidget}
            onUpdateWidget={handleUpdateExistingWidget}
            editingWidget={editingWidgetForModal}
            currentFolderId={
              selectedFolderIds.length > 0 && !selectedFolderIds.includes("all")
                ? selectedFolderIds[0]
                : "all"
            }
            records={allRecords}
            folders={folders}
          />

          {/* Modern Styled Confirm Modal */}
          <ConfirmModal
            isOpen={confirmModalState.isOpen}
            title={confirmModalState.title}
            message={confirmModalState.message}
            confirmText={confirmModalState.confirmText || "Delete Permanently"}
            cancelText="Cancel"
            type="danger"
            onConfirm={confirmModalState.onConfirm}
            onCancel={() => setConfirmModalState((prev) => ({ ...prev, isOpen: false }))}
          />
        </div>
      )}
    </div>
  );
}

export default function DashboardOverviewPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
