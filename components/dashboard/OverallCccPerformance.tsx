"use client";

import React, { useState, useEffect } from "react";
import {
  Users,
  UserCheck,
  PhoneCall,
  CheckCircle2,
  Clock,
  AlertTriangle,
  CalendarClock,
  Compass,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  Pencil,
  X,
  Check,
} from "lucide-react";
import { db, isFirebaseConfigured } from "@/lib/firebase";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { getDashboardEditorEnabled } from "@/lib/dashboardLayout";
import { useToast } from "@/context/ToastContext";

export type CallTypeFilter = "all" | "inbound" | "outbound";

interface IndicatorData {
  inbound: number;
  outbound: number;
  title?: string;
}

const DEFAULT_CCC_DATA: Record<string, IndicatorData> = {
  registered: { inbound: 3420, outbound: 11450 },
  contacted: { inbound: 3185, outbound: 9240 },
  attempted: { inbound: 4610, outbound: 18940 },
  connected: { inbound: 4215, outbound: 11830 },
  followupsCompleted: { inbound: 2140, outbound: 6480 },
  followupsPending: { inbound: 590, outbound: 2315 },
  emergencyAttention: { inbound: 184, outbound: 268 },
  furtherFollowup: { inbound: 945, outbound: 3120 },
  esiNavigation: { inbound: 1290, outbound: 2460 },
};

interface OverallCccPerformanceProps {
  title?: string;
}

/**
 * Renders the 9 Overall CCC Performance KPIs with an All / Inbound / Outbound filter
 * and optional inline editing synced to Firestore.
 */
export const OverallCccPerformance: React.FC<OverallCccPerformanceProps> = ({ title }) => {
  const { toast } = useToast();
  const [callType, setCallType] = useState<CallTypeFilter>("all");
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [overrides, setOverrides] = useState<Record<string, Partial<IndicatorData>>>({});

  // Edit modal state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editInbound, setEditInbound] = useState("");
  const [editOutbound, setEditOutbound] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setIsEditMode(getDashboardEditorEnabled());
    const onToggle = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setIsEditMode(Boolean(detail));
    };
    window.addEventListener("upccc_dashboard_editor_toggle_updated", onToggle);
    return () => window.removeEventListener("upccc_dashboard_editor_toggle_updated", onToggle);
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    const unsub = onSnapshot(
      doc(db, "app_settings", "upccc_dashboard_kpi_overrides"),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as any;
          if (data?.items && typeof data.items === "object") {
            setOverrides(data.items);
          }
        }
      },
      (err) => {
        console.error("[OverallCccPerformance] Firestore listener error:", err);
      }
    );
    return () => unsub();
  }, []);

  const getValue = (key: keyof typeof DEFAULT_CCC_DATA, filter: CallTypeFilter): number => {
    const base = DEFAULT_CCC_DATA[key];
    const ov = overrides[key];
    const inbound = typeof ov?.inbound === "number" ? ov.inbound : base.inbound;
    const outbound = typeof ov?.outbound === "number" ? ov.outbound : base.outbound;
    if (filter === "inbound") return inbound;
    if (filter === "outbound") return outbound;
    return inbound + outbound;
  };

  const getCardTitle = (key: string, defaultTitle: string): string => {
    return overrides[key]?.title?.trim() || defaultTitle;
  };

  const openEditModal = (id: string, defaultTitle: string) => {
    const base = DEFAULT_CCC_DATA[id];
    const ov = overrides[id];
    setEditingId(id);
    setEditTitle(ov?.title || defaultTitle);
    setEditInbound(String(typeof ov?.inbound === "number" ? ov.inbound : base.inbound));
    setEditOutbound(String(typeof ov?.outbound === "number" ? ov.outbound : base.outbound));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    const inVal = Math.max(0, parseInt(editInbound.replace(/,/g, ""), 10) || 0);
    const outVal = Math.max(0, parseInt(editOutbound.replace(/,/g, ""), 10) || 0);
    const nextOverrides = {
      ...overrides,
      [editingId]: {
        title: editTitle.trim() || undefined,
        inbound: inVal,
        outbound: outVal,
      },
    };
    setOverrides(nextOverrides);
    setIsSaving(true);
    try {
      if (isFirebaseConfigured && db) {
        await setDoc(
          doc(db, "app_settings", "upccc_dashboard_kpi_overrides"),
          { items: nextOverrides, updatedAt: Date.now() },
          { merge: true }
        );
      }
      toast.success("Dashboard KPI updated successfully.");
      setEditingId(null);
    } catch (err: any) {
      console.error("[OverallCccPerformance] Failed to save KPI:", err);
      toast.error("Failed to save Dashboard KPI: " + (err?.message || "Unknown error"));
    } finally {
      setIsSaving(false);
    }
  };

  const registered = getValue("registered", callType);
  const contacted = getValue("contacted", callType);
  const attempted = getValue("attempted", callType);
  const connected = getValue("connected", callType);
  const followupsCompleted = getValue("followupsCompleted", callType);
  const followupsPending = getValue("followupsPending", callType);
  const emergencyAttention = getValue("emergencyAttention", callType);
  const furtherFollowup = getValue("furtherFollowup", callType);
  const esiNavigation = getValue("esiNavigation", callType);

  const contactedPct = registered > 0 ? ((contacted / registered) * 100).toFixed(1) : "0.0";
  const connectedPct = attempted > 0 ? ((connected / attempted) * 100).toFixed(1) : "0.0";
  const totalFollowups = followupsCompleted + followupsPending;
  const completionPct = totalFollowups > 0 ? ((followupsCompleted / totalFollowups) * 100).toFixed(1) : "0.0";
  const pendingPct = totalFollowups > 0 ? ((followupsPending / totalFollowups) * 100).toFixed(1) : "0.0";

  const cards = [
    {
      id: "registered",
      defaultTitle: "Total Beneficiaries Registered",
      value: registered,
      badge: "Registry Base",
      icon: Users,
      cardCls:
        "from-indigo-50/90 via-white to-blue-50/60 dark:from-indigo-950/35 dark:via-slate-900 dark:to-slate-900 border-indigo-200/80 dark:border-indigo-800/50",
      iconBoxCls:
        "bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-700/60",
      badgeCls:
        "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800",
      barCls: "bg-indigo-500",
      progress: 100,
    },
    {
      id: "contacted",
      defaultTitle: "Total Beneficiaries Contacted",
      value: contacted,
      badge: `${contactedPct}% Reach`,
      icon: UserCheck,
      cardCls:
        "from-emerald-50/90 via-white to-teal-50/60 dark:from-emerald-950/35 dark:via-slate-900 dark:to-slate-900 border-emerald-200/80 dark:border-emerald-800/50",
      iconBoxCls:
        "bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-700/60",
      badgeCls:
        "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
      barCls: "bg-emerald-500",
      progress: Number(contactedPct),
    },
    {
      id: "attempted",
      defaultTitle: "Total Calls Attempted",
      value: attempted,
      badge: callType === "all" ? "All Calls" : callType === "inbound" ? "Inbound" : "Outbound",
      icon: PhoneCall,
      cardCls:
        "from-sky-50/90 via-white to-blue-50/60 dark:from-sky-950/35 dark:via-slate-900 dark:to-slate-900 border-sky-200/80 dark:border-sky-800/50",
      iconBoxCls:
        "bg-sky-100 dark:bg-sky-900/60 text-sky-600 dark:text-sky-400 border-sky-200 dark:border-sky-700/60",
      badgeCls:
        "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800",
      barCls: "bg-sky-500",
      progress: 100,
    },
    {
      id: "connected",
      defaultTitle: "Total Successful Calls Connected",
      value: connected,
      badge: `${connectedPct}% Connected`,
      icon: Phone,
      cardCls:
        "from-green-50/90 via-white to-emerald-50/60 dark:from-green-950/35 dark:via-slate-900 dark:to-slate-900 border-green-200/80 dark:border-green-800/50",
      iconBoxCls:
        "bg-green-100 dark:bg-green-900/60 text-green-600 dark:text-green-400 border-green-200 dark:border-green-700/60",
      badgeCls:
        "bg-green-50 dark:bg-green-950/60 text-green-700 dark:text-green-300 border-green-200 dark:border-green-800",
      barCls: "bg-green-500",
      progress: Number(connectedPct),
    },
    {
      id: "followupsCompleted",
      defaultTitle: "Total Follow-ups Completed",
      value: followupsCompleted,
      badge: `${completionPct}% Done`,
      icon: CheckCircle2,
      cardCls:
        "from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/35 dark:via-slate-900 dark:to-slate-900 border-teal-200/80 dark:border-teal-800/50",
      iconBoxCls:
        "bg-teal-100 dark:bg-teal-900/60 text-teal-600 dark:text-teal-400 border-teal-200 dark:border-teal-700/60",
      badgeCls:
        "bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800",
      barCls: "bg-teal-500",
      progress: Number(completionPct),
    },
    {
      id: "followupsPending",
      defaultTitle: "Total Follow-ups Pending",
      value: followupsPending,
      badge: `${pendingPct}% Pending`,
      icon: Clock,
      cardCls:
        "from-amber-50/90 via-white to-orange-50/60 dark:from-amber-950/35 dark:via-slate-900 dark:to-slate-900 border-amber-200/80 dark:border-amber-800/50",
      iconBoxCls:
        "bg-amber-100 dark:bg-amber-900/60 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-700/60",
      badgeCls:
        "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
      barCls: "bg-amber-500",
      progress: Number(pendingPct),
    },
    {
      id: "emergencyAttention",
      defaultTitle: "Total Cases Requiring Emergency Medical Attention",
      value: emergencyAttention,
      badge: "Urgent Priority",
      icon: AlertTriangle,
      cardCls:
        "from-rose-50/90 via-white to-red-50/60 dark:from-rose-950/35 dark:via-slate-900 dark:to-slate-900 border-rose-200/80 dark:border-rose-800/50",
      iconBoxCls:
        "bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-700/60",
      badgeCls:
        "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
      barCls: "bg-rose-500",
      progress: connected > 0 ? Math.min(100, Math.max(6, (emergencyAttention / connected) * 100)) : 0,
    },
    {
      id: "furtherFollowup",
      defaultTitle: "Total Cases Requiring Further Follow-up",
      value: furtherFollowup,
      badge: "Active Care",
      icon: CalendarClock,
      cardCls:
        "from-violet-50/90 via-white to-purple-50/60 dark:from-violet-950/35 dark:via-slate-900 dark:to-slate-900 border-violet-200/80 dark:border-violet-800/50",
      iconBoxCls:
        "bg-violet-100 dark:bg-violet-900/60 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-700/60",
      badgeCls:
        "bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800",
      barCls: "bg-violet-500",
      progress: connected > 0 ? Math.min(100, (furtherFollowup / connected) * 100) : 0,
    },
    {
      id: "esiNavigation",
      defaultTitle: "Total Patients - ESI Health Connect Navigation Support",
      value: esiNavigation,
      badge: "Health Connect",
      icon: Compass,
      cardCls:
        "from-cyan-50/90 via-white to-blue-50/60 dark:from-cyan-950/35 dark:via-slate-900 dark:to-slate-900 border-cyan-200/80 dark:border-cyan-800/50",
      iconBoxCls:
        "bg-cyan-100 dark:bg-cyan-900/60 text-cyan-600 dark:text-cyan-400 border-cyan-200 dark:border-cyan-700/60",
      badgeCls:
        "bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800",
      barCls: "bg-cyan-500",
      progress: connected > 0 ? Math.min(100, (esiNavigation / connected) * 100) : 0,
    },
  ];

  return (
    <div className="space-y-4 lg:min-h-[calc(100vh-5.25rem)] lg:flex lg:flex-col lg:justify-between lg:gap-4 lg:space-y-0 lg:pb-2">
      {/* Title centered & Filter buttons aligned on the same row */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-3 shrink-0">
        <div className="hidden lg:block" />
        {title ? (
          <h1 className="text-2xl sm:text-3xl lg:text-[38px] xl:text-[42px] font-black text-slate-900 dark:text-white tracking-tight text-center leading-tight">
            {title}
          </h1>
        ) : (
          <div />
        )}
        <div className="flex justify-center lg:justify-end">
          <div className="inline-flex items-center rounded-xl bg-slate-100/90 dark:bg-slate-800/90 p-1 border border-slate-200/80 dark:border-slate-700/80 shrink-0">
            {(
              [
                { id: "all", label: "All", icon: Phone },
                { id: "inbound", label: "Inbound", icon: PhoneIncoming },
                { id: "outbound", label: "Outbound", icon: PhoneOutgoing },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = callType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCallType(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? "bg-white dark:bg-slate-900 text-[#065fd4] dark:text-blue-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Indicators #2 - #10: 3x3 Responsive KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 lg:grid-rows-3 gap-4 sm:gap-5 lg:flex-1">
        {cards.map((card) => {
          const Icon = card.icon;
          const displayTitle = getCardTitle(card.id, card.defaultTitle);
          return (
            <div
              key={card.id}
              className={`group relative overflow-hidden bg-gradient-to-br ${card.cardCls} border rounded-2xl p-5 sm:p-6 shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4 ${
                isEditMode ? "ring-1 ring-dashed ring-[#065fd4]/40" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-2.5 sm:p-3 rounded-xl border shrink-0 ${card.iconBoxCls}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 leading-snug">
                    {displayTitle}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${card.badgeCls}`}
                  >
                    {card.badge}
                  </span>
                  {isEditMode && (
                    <button
                      type="button"
                      onClick={() => openEditModal(card.id, card.defaultTitle)}
                      className="p-1.5 rounded-lg bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#065fd4] hover:bg-blue-50 dark:hover:bg-slate-700 shadow-2xs cursor-pointer"
                      title={`Edit ${displayTitle}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="text-3xl sm:text-4xl lg:text-[40px] font-black font-mono tracking-tight text-slate-900 dark:text-white leading-none">
                  {card.value.toLocaleString()}
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${card.barCls} transition-all duration-500`}
                    style={{ width: `${Math.max(4, Math.min(100, card.progress))}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Dashboard KPI Edit Modal */}
      {editingId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Edit Dashboard KPI
              </h3>
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  KPI Title
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Inbound Value
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editInbound}
                    onChange={(e) => setEditInbound(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Outbound Value
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editOutbound}
                    onChange={(e) => setEditOutbound(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                All = {(parseInt(editInbound || "0", 10) + parseInt(editOutbound || "0", 10)).toLocaleString()} (auto-calculated from Inbound + Outbound)
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isSaving ? "Saving..." : "Save"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
