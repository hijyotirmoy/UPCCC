"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { CampaignTopSections, CampaignItem } from "@/components/campaign/CampaignTopSections";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
import { GlassCard } from "@/components/ui/GlassCard";
import { getLayoutEditorEnabled, setLayoutEditorEnabled } from "@/lib/dashboardLayout";
import { db, isFirebaseConfigured } from "@/lib/firebase";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import {
  Megaphone,
  CheckCircle2,
  CheckCheck,
  PhoneIncoming,
  PhoneOutgoing,
  Plus,
  X,
  Pencil,
  Trash2,
  GripVertical,
  Sliders,
  RotateCcw,
  Check,
  Clock,
} from "lucide-react";

const STORAGE_KEY = "ekms_custom_campaigns_v2";

const DEFAULT_CAMPAIGNS: CampaignItem[] = [
  {
    id: "CAMP-PHS-OUTBOUND",
    name: "Preventive Health Screening",
    type: "outbound",
    active: true,
    status: "active",
    builtInKey: "phs",
  },
  {
    id: "CAMP-DA-INBOUND",
    name: "Inbound Call Breakdown",
    type: "inbound",
    active: true,
    status: "active",
    builtInKey: "dispensary",
  },
];

export default function CampaignPage() {
  const [campaigns, setCampaigns] = useState<CampaignItem[]>(DEFAULT_CAMPAIGNS);
  const [selectedCampaignIds, setSelectedCampaignIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<"inbound" | "outbound">("outbound");
  const [newStatus, setNewStatus] = useState<"active" | "completed" | "inactive">("active");
  const [isEditorMode, setIsEditorMode] = useState(false);
  const [topOverrides, setTopOverrides] = useState<Record<string, number>>({});
  const [topLabelOverrides, setTopLabelOverrides] = useState<Record<string, string>>({});
  const [editingTopKpi, setEditingTopKpi] = useState<{
    key: string;
    defaultLabel: string;
    currentValue: number;
  } | null>(null);
  const [tempTopLabel, setTempTopLabel] = useState("");
  const [tempTopValue, setTempTopValue] = useState("");
  const [lastUpdatedTs, setLastUpdatedTs] = useState<number | null>(null);

  const recordManualEdit = () => {
    const now = Date.now();
    try {
      localStorage.setItem("ekms_campaign_last_manual_edit_v1", String(now));
    } catch {}
    setLastUpdatedTs((prev) => (prev ? Math.max(prev, now) : now));
  };

  useEffect(() => {
    setIsEditorMode(getLayoutEditorEnabled());
    let manualTs = 0;
    try {
      const ov = localStorage.getItem("ekms_admin_campaign_kpi_overrides_v1");
      if (ov) setTopOverrides(JSON.parse(ov));
      const lbl = localStorage.getItem("ekms_admin_campaign_label_overrides_v1");
      if (lbl) setTopLabelOverrides(JSON.parse(lbl));
      const rawTs = localStorage.getItem("ekms_campaign_last_manual_edit_v1");
      if (rawTs) {
        const parsedTs = parseInt(rawTs, 10);
        if (!isNaN(parsedTs)) manualTs = parsedTs;
      }
    } catch {}
    if (manualTs > 0) setLastUpdatedTs(manualTs);

    fetch("/api/czentrix/sync")
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        const syncTimeStr = res?.data?.sync_time;
        if (syncTimeStr) {
          const syncTs = new Date(syncTimeStr).getTime();
          if (!isNaN(syncTs)) {
            setLastUpdatedTs((prev) => (prev ? Math.max(prev, syncTs) : syncTs));
          }
        }
      })
      .catch(() => {});

    const onToggle = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setIsEditorMode(typeof detail === "boolean" ? detail : getLayoutEditorEnabled());
    };
    const onUpdatedTs = (e: Event) => {
      const ts = Number((e as CustomEvent).detail || Date.now());
      if (!isNaN(ts)) setLastUpdatedTs((prev) => (prev ? Math.max(prev, ts) : ts));
    };
    window.addEventListener("ekms_layout_editor_toggle_updated", onToggle);
    window.addEventListener("ekms_campaign_updated_ts", onUpdatedTs);
    return () => {
      window.removeEventListener("ekms_layout_editor_toggle_updated", onToggle);
      window.removeEventListener("ekms_campaign_updated_ts", onUpdatedTs);
    };
  }, []);

  const handleSaveTopKpi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTopKpi) return;
    const num = Number(tempTopValue.trim());
    if (tempTopValue.trim() === "" || isNaN(num) || num < 0) return;

    const nextOv = { ...topOverrides, [editingTopKpi.key]: Math.round(num) };
    const nextLbl = { ...topLabelOverrides };
    const trimmed = tempTopLabel.trim();
    if (!trimmed || trimmed === editingTopKpi.defaultLabel) {
      delete nextLbl[editingTopKpi.key];
    } else {
      nextLbl[editingTopKpi.key] = trimmed;
    }
    setTopOverrides(nextOv);
    setTopLabelOverrides(nextLbl);
    setEditingTopKpi(null);
    try {
      localStorage.setItem("ekms_admin_campaign_kpi_overrides_v1", JSON.stringify(nextOv));
      localStorage.setItem("ekms_admin_campaign_label_overrides_v1", JSON.stringify(nextLbl));
    } catch {}
    recordManualEdit();
  };

  const handleResetTopKpi = (key: string) => {
    const nextOv = { ...topOverrides };
    const nextLbl = { ...topLabelOverrides };
    delete nextOv[key];
    delete nextLbl[key];
    setTopOverrides(nextOv);
    setTopLabelOverrides(nextLbl);
    setEditingTopKpi(null);
    try {
      localStorage.setItem("ekms_admin_campaign_kpi_overrides_v1", JSON.stringify(nextOv));
      localStorage.setItem("ekms_admin_campaign_label_overrides_v1", JSON.stringify(nextLbl));
    } catch {}
    recordManualEdit();
  };

  useEffect(() => {
    const normalizeCampaigns = (list: CampaignItem[]): CampaignItem[] =>
      list.map((c) =>
        (c.builtInKey === "dispensary" || c.id === "CAMP-DA-INBOUND") &&
        c.name === "Dispensary Appointment Calls"
          ? { ...c, name: "Inbound Call Breakdown" }
          : c
      );

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCampaigns(normalizeCampaigns(parsed));
        }
      }
    } catch {}
    if (isFirebaseConfigured && db) {
      try {
        const unsub = onSnapshot(doc(db, "app_settings", "ekms_custom_campaigns"), (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as any;
          if (Array.isArray(data?.campaigns) && data.campaigns.length > 0) {
            const normalized = normalizeCampaigns(data.campaigns);
            setCampaigns(normalized);
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
            } catch {}
          }
        });
        return () => unsub();
      } catch {}
    }
  }, []);

  const saveCampaigns = (next: CampaignItem[]) => {
    setCampaigns(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent("ekms_campaigns_list_updated", { detail: next }));
    } catch {}
    if (isFirebaseConfigured && db) {
      setDoc(
        doc(db, "app_settings", "ekms_custom_campaigns"),
        { campaigns: next, updatedAt: Date.now() },
        { merge: true }
      ).catch(() => {});
    }
    recordManualEdit();
  };

  const openAddModal = () => {
    setEditingId(null);
    setNewName("");
    setNewType("outbound");
    setNewStatus("active");
    setIsModalOpen(true);
  };

  const openEditModal = (c: CampaignItem) => {
    setEditingId(c.id);
    setNewName(c.name);
    setNewType(c.type);
    setNewStatus(c.status || (c.active ? "active" : "completed"));
    setIsModalOpen(true);
  };

  const handleSaveCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;

    if (editingId) {
      const next = campaigns.map((c) =>
        c.id === editingId
          ? { ...c, name: trimmed, type: newType, active: newStatus === "active", status: newStatus }
          : c
      );
      saveCampaigns(next);
    } else {
      const next: CampaignItem[] = [
        ...campaigns,
        {
          id: `CAMP-${Date.now()}`,
          name: trimmed,
          type: newType,
          active: newStatus === "active",
          status: newStatus,
        },
      ];
      saveCampaigns(next);
    }

    setEditingId(null);
    setNewName("");
    setNewType("outbound");
    setNewStatus("active");
    setIsModalOpen(false);
  };

  const handleDeleteCampaign = (id: string) => {
    saveCampaigns(campaigns.filter((c) => c.id !== id));
    setSelectedCampaignIds((prev) => prev.filter((sid) => sid !== id));
  };

  const handleDropReorder = (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const fromIdx = campaigns.findIndex((c) => c.id === draggedId);
    const toIdx = campaigns.findIndex((c) => c.id === targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const next = [...campaigns];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    saveCampaigns(next);
    setDraggedId(null);
    setDragOverId(null);
  };

  const campaignOptions = useMemo(() => {
    return campaigns.map((c) => ({
      value: c.id,
      label: c.name,
      subLabel: `${c.type === "inbound" ? "Inbound" : "Outbound"} • ${
        (c.status || (c.active ? "active" : "completed")) === "active"
          ? "Active"
          : (c.status || (c.active ? "active" : "completed")) === "completed"
          ? "Completed"
          : "Inactive"
      }`,
    }));
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    if (selectedCampaignIds.length === 0) return campaigns;
    return campaigns.filter((c) => selectedCampaignIds.includes(c.id));
  }, [campaigns, selectedCampaignIds]);

  const campaignCounts = useMemo(() => {
    const totalCampaigns = filteredCampaigns.length;
    const activeCampaigns = filteredCampaigns.filter((c) => (c.status ? c.status === "active" : c.active)).length;
    const completeCampaigns = filteredCampaigns.filter((c) => c.status === "completed" || (!c.status && !c.active)).length;
    const inboundCampaigns = filteredCampaigns.filter((c) => c.type === "inbound").length;
    const outboundCampaigns = filteredCampaigns.filter((c) => c.type === "outbound").length;
    return {
      totalCampaigns,
      activeCampaigns,
      completeCampaigns,
      inboundCampaigns,
      outboundCampaigns,
    };
  }, [filteredCampaigns]);

  const topKpiBoxes = [
    {
      key: "top_total_campaigns",
      defaultTitle: "TOTAL CAMPAIGNS",
      title: topLabelOverrides.top_total_campaigns ?? "TOTAL CAMPAIGNS",
      value: topOverrides.top_total_campaigns ?? campaignCounts.totalCampaigns,
      icon: Megaphone,
      cardCls: "from-slate-50/80 to-white dark:from-slate-900 dark:to-slate-900 border-slate-200/80 dark:border-slate-800",
      titleCls: "text-slate-700 dark:text-slate-300",
      iconCls: "text-slate-500 dark:text-slate-400",
    },
    {
      key: "top_active_campaigns",
      defaultTitle: "ACTIVE CAMPAIGNS",
      title: topLabelOverrides.top_active_campaigns ?? "ACTIVE CAMPAIGNS",
      value: topOverrides.top_active_campaigns ?? campaignCounts.activeCampaigns,
      icon: CheckCircle2,
      cardCls: "from-emerald-50/80 to-white dark:from-emerald-950/30 dark:to-slate-900 border-emerald-200/80 dark:border-emerald-900/50",
      titleCls: "text-emerald-700 dark:text-emerald-400",
      iconCls: "text-emerald-600 dark:text-emerald-400",
    },
    {
      key: "top_complete_campaigns",
      defaultTitle: "COMPLETE CAMPAIGN",
      title: topLabelOverrides.top_complete_campaigns ?? "COMPLETE CAMPAIGN",
      value: topOverrides.top_complete_campaigns ?? campaignCounts.completeCampaigns,
      icon: CheckCheck,
      cardCls: "from-indigo-50/80 to-white dark:from-indigo-950/30 dark:to-slate-900 border-indigo-200/80 dark:border-indigo-900/50",
      titleCls: "text-indigo-700 dark:text-indigo-400",
      iconCls: "text-indigo-600 dark:text-indigo-400",
    },
    {
      key: "top_inbound_campaigns",
      defaultTitle: "INBOUND CAMPAIGNS",
      title: topLabelOverrides.top_inbound_campaigns ?? "INBOUND CAMPAIGNS",
      value: topOverrides.top_inbound_campaigns ?? campaignCounts.inboundCampaigns,
      icon: PhoneIncoming,
      cardCls: "from-teal-50/80 to-white dark:from-teal-950/30 dark:to-slate-900 border-teal-200/80 dark:border-teal-900/50",
      titleCls: "text-teal-700 dark:text-teal-400",
      iconCls: "text-teal-600 dark:text-teal-400",
    },
    {
      key: "top_outbound_campaigns",
      defaultTitle: "OUTBOUND CAMPAIGNS",
      title: topLabelOverrides.top_outbound_campaigns ?? "OUTBOUND CAMPAIGNS",
      value: topOverrides.top_outbound_campaigns ?? campaignCounts.outboundCampaigns,
      icon: PhoneOutgoing,
      cardCls: "from-blue-50/80 to-white dark:from-blue-950/30 dark:to-slate-900 border-blue-200/80 dark:border-blue-900/50 col-span-2 sm:col-span-1",
      titleCls: "text-blue-700 dark:text-blue-400",
      iconCls: "text-blue-600 dark:text-blue-400",
    },
  ];

  const isFilterActive = Boolean(selectedCampaignIds.length > 0 || startDate || endDate);

  return (
    <AuthGuard pageTitle="Campaign">
      <div className="space-y-5 pb-12 animate-in fade-in duration-200">
        {/* ================= TOP BAR: DATE FILTER ON LEFT, CAMPAIGN FILTER & ADD BUTTON ON RIGHT ================= */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          {/* Top Left: Date Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">From</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">To</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              />
            </div>

            {isFilterActive && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCampaignIds([]);
                  setStartDate("");
                  setEndDate("");
                }}
                className="px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 border border-rose-200/60 dark:border-rose-900/60 rounded-xl transition-colors cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          {/* Top Right: Last Updated Badge + Multi-Select Campaign Filter + Add a Campaign Button */}
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {lastUpdatedTs && (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shadow-2xs"
                title="Latest update from C-Zentrix sync or manual edit"
              >
                <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>
                  Last updated:{" "}
                  <strong className="font-bold text-slate-800 dark:text-slate-100">
                    {new Date(lastUpdatedTs).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                    ,{" "}
                    {new Date(lastUpdatedTs).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true,
                    })}
                  </strong>
                </span>
              </span>
            )}

            <CustomDropdown
              isMulti={true}
              value={selectedCampaignIds}
              onChange={(val: string[]) => setSelectedCampaignIds(val)}
              options={campaignOptions}
              placeholder="All Campaigns"
              searchable={true}
              searchPlaceholder="Search campaigns..."
              align="right"
              icon={<Megaphone className="w-3.5 h-3.5" />}
            />

            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#065fd4] hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add a Campaign</span>
            </button>
          </div>
        </div>

        {/* ================= TOP 5 CAMPAIGN OVERVIEW KPI BOXES ================= */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {topKpiBoxes.map((box) => {
            const Icon = box.icon;
            return (
              <div
                key={box.key}
                className={`bg-gradient-to-br ${box.cardCls} border rounded-2xl p-4 sm:p-5 hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3 shadow-2xs ${
                  isEditorMode ? "ring-1 ring-dashed ring-[#065fd4]/40" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[10.5px] font-extrabold uppercase tracking-wider truncate ${box.titleCls}`}>
                    {box.title}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <Icon className={`w-4 h-4 ${box.iconCls}`} />
                    {isEditorMode && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTopKpi({
                            key: box.key,
                            defaultLabel: box.defaultTitle,
                            currentValue: box.value,
                          });
                          setTempTopLabel(box.title);
                          setTempTopValue(String(box.value));
                        }}
                        className="p-1 rounded-md bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#065fd4] dark:text-indigo-400 hover:bg-blue-50 cursor-pointer"
                        title="Edit Card Name & Number"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white leading-none">
                  {box.value.toLocaleString("en-IN")}
                </div>
              </div>
            );
          })}
        </div>

        {/* Edit Mode Banner just below the 5 KPI boxes */}
        {isEditorMode && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70">
            <div className="flex items-center gap-2 text-xs font-bold text-indigo-800 dark:text-indigo-200">
              <Sliders className="w-4 h-4 text-[#065fd4] dark:text-indigo-400" />
              <span>Chart &amp; Graph Edit Mode Active — drag, resize, rename, or hide charts below</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setLayoutEditorEnabled(false);
                  setIsEditorMode(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Done Editing</span>
              </button>
            </div>
          </div>
        )}

        {/* ================= SEPARATED PER-CAMPAIGN SECTIONS & CHARTS ================= */}
        <CampaignTopSections
          campaigns={filteredCampaigns}
          startDate={startDate}
          endDate={endDate}
          onEditCampaign={openEditModal}
          onDeleteCampaign={handleDeleteCampaign}
        />

        {/* ================= BOTTOM: CAMPAIGNS LIST (EDIT & DELETE) ================= */}
        <GlassCard className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                Campaigns List
              </h2>
            </div>
            <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
              {filteredCampaigns.length} {filteredCampaigns.length === 1 ? "Campaign" : "Campaigns"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3">Campaign Name</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                {filteredCampaigns.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      No campaigns selected or added. Click &ldquo;Add a Campaign&rdquo; to create one.
                    </td>
                  </tr>
                ) : (
                  filteredCampaigns.map((c) => {
                    const st = c.status || (c.active ? "active" : "completed");
                    const isDragging = draggedId === c.id;
                    const isDragOver = dragOverId === c.id && draggedId !== c.id;
                    return (
                      <tr
                        key={c.id}
                        draggable={true}
                        onDragStart={() => setDraggedId(c.id)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverId !== c.id) setDragOverId(c.id);
                        }}
                        onDragLeave={() => {
                          if (dragOverId === c.id) setDragOverId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropReorder(c.id);
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverId(null);
                        }}
                        className={`transition-colors cursor-grab active:cursor-grabbing ${
                          isDragging
                            ? "opacity-50 bg-blue-50/70 dark:bg-blue-950/40"
                            : isDragOver
                            ? "bg-blue-50/80 dark:bg-blue-950/50 ring-2 ring-inset ring-blue-400/70"
                            : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <td className="py-3 px-3 font-bold text-slate-900 dark:text-white">
                          <div className="flex items-center gap-2">
                            <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
                            <span>{c.name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                              c.type === "inbound"
                                ? "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800"
                                : "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800"
                            }`}
                          >
                            {c.type === "inbound" ? "Inbound" : "Outbound"}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                              st === "active"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                                : st === "completed"
                                ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800"
                                : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
                            }`}
                          >
                            {st === "active" ? "Active" : st === "completed" ? "Completed" : "Inactive"}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCampaign(c.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </GlassCard>

        {/* ================= ADD / EDIT CAMPAIGN MODAL ================= */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {editingId ? "Edit Campaign" : "Add a Campaign"}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveCampaign} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Campaign Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Preventive Health Screening"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Campaign Type
                  </label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as "inbound" | "outbound")}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="outbound">Outbound Campaign</option>
                    <option value="inbound">Inbound Campaign</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as "active" | "completed" | "inactive")}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs cursor-pointer"
                  >
                    {editingId ? "Update Campaign" : "Save Campaign"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {editingTopKpi && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveTopKpi}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Edit KPI Card Name &amp; Number
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingTopKpi(null)}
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
                    value={tempTopLabel}
                    onChange={(e) => setTempTopLabel(e.target.value)}
                    placeholder={editingTopKpi.defaultLabel}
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
                    value={tempTopValue}
                    onChange={(e) => setTempTopValue(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-black font-mono text-slate-900 dark:text-white"
                    autoFocus
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleResetTopKpi(editingTopKpi.key)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  Reset to Auto
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTopKpi(null)}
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
    </AuthGuard>
  );
}
