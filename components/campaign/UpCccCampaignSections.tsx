"use client";

import React, { useState, useEffect } from "react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import {
  Baby,
  HeartPulse,
  UserPlus,
  UserCheck,
  PhoneCall,
  PhoneOff,
  Users,
  Pill,
  Activity,
  CalendarClock,
  Pencil,
  X,
  Check,
} from "lucide-react";
import { db, isFirebaseConfigured } from "@/lib/firebase";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { getLayoutEditorEnabled } from "@/lib/dashboardLayout";
import { useToast } from "@/context/ToastContext";

interface DonutDatum {
  name: string;
  value: number;
  percentage: string;
  color: string;
}

interface KpiCardDef {
  id: string;
  title: string;
  value: number;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  cardCls: string;
  iconCls: string;
  badgeCls: string;
}

interface BarItem {
  name: string;
  count: number;
  color: string;
}

interface CampaignOverridesData {
  kpis?: Record<string, { title?: string; value: number }>;
  hrpCalls?: {
    connected: number;
    notConnected: number;
    reasons: Array<{ reason: string; count: number }>;
  };
  hrpRisks?: BarItem[];
  lucknowDiseases?: BarItem[];
  lucknowMedicines?: { yes: number; partially: number; no: number };
}

/**
 * Subscribes to Campaign Edit Mode and live Firestore campaign overrides (`app_settings/upccc_campaign_data_overrides`)
 * so edits made on `/campaign` automatically reflect on the main Dashboard (`/`).
 */
function useCampaignOverrides() {
  const { toast } = useToast();
  const [isEditMode, setIsEditMode] = useState(false);
  const [overrides, setOverrides] = useState<CampaignOverridesData>({});

  useEffect(() => {
    setIsEditMode(getLayoutEditorEnabled());
    const onToggle = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setIsEditMode(Boolean(detail));
    };
    window.addEventListener("ekms_layout_editor_toggle_updated", onToggle);
    return () => window.removeEventListener("ekms_layout_editor_toggle_updated", onToggle);
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    const unsub = onSnapshot(
      doc(db, "app_settings", "upccc_campaign_data_overrides"),
      (snap) => {
        if (snap.exists()) {
          setOverrides((snap.data() as CampaignOverridesData) || {});
        }
      },
      (err) => {
        console.error("[UpCccCampaignSections] Firestore listener error:", err);
      }
    );
    return () => unsub();
  }, []);

  const saveOverrides = async (patch: Partial<CampaignOverridesData>) => {
    const next: CampaignOverridesData = {
      ...overrides,
      ...patch,
    };
    setOverrides(next);
    try {
      if (isFirebaseConfigured && db) {
        await setDoc(
          doc(db, "app_settings", "upccc_campaign_data_overrides"),
          { ...patch, updatedAt: Date.now() },
          { merge: true }
        );
      }
      toast.success("Campaign data updated successfully.");
    } catch (err: any) {
      console.error("[UpCccCampaignSections] Failed to save overrides:", err);
      toast.error("Failed to save changes: " + (err?.message || "Unknown error"));
      throw err;
    }
  };

  return { isEditMode, overrides, saveOverrides };
}

/** Outward-floating tooltip for centered donut charts so the center readout remains unobstructed. */
const DonutCustomTooltip = ({ active, payload, coordinate, viewBox, unitLabel = "Count" }: any) => {
  if (active && payload && payload.length) {
    const item = payload[0].payload as DonutDatum;
    const cx = (viewBox?.width || 300) / 2;
    const cy = (viewBox?.height || 240) / 2;
    const x = coordinate?.x ?? cx;
    const y = coordinate?.y ?? cy;
    const dx = x - cx;
    const dy = y - cy;

    const transformX = dx < -20 ? "calc(-100% - 12px)" : dx > 20 ? "12px" : "-50%";
    const transformY = dy < -20 ? "calc(-100% - 10px)" : dy > 40 ? "-30%" : "-50%";

    return (
      <div
        style={{ transform: `translate(${transformX}, ${transformY})` }}
        className="bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 p-2.5 sm:p-3 rounded-xl shadow-2xl text-xs z-50 pointer-events-none transition-transform duration-75 whitespace-nowrap min-w-[150px]"
      >
        <p className="font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5 text-xs">
          <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs" style={{ backgroundColor: item.color }} />
          <span className="truncate max-w-[140px]">{item.name}</span>
        </p>
        <div className="space-y-0.5 font-mono text-[11px]">
          <div className="flex justify-between gap-3 text-slate-600 dark:text-slate-300">
            <span>{unitLabel}:</span>
            <strong className="text-slate-900 dark:text-white font-bold">{item.value.toLocaleString()}</strong>
          </div>
          <div className="flex justify-between gap-3 text-slate-600 dark:text-slate-300">
            <span>Share:</span>
            <strong className="text-emerald-600 dark:text-emerald-400 font-bold">{item.percentage}%</strong>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

/** Shared 5-card KPI grid for campaign sections with optional inline edit trigger. */
const CampaignKpiGrid: React.FC<{
  defs: KpiCardDef[];
  kpiOverrides: Record<string, { title?: string; value: number }>;
  isEditMode: boolean;
  onEdit: (kpi: { id: string; title: string; value: number }) => void;
}> = ({ defs, kpiOverrides, isEditMode, onEdit }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
    {defs.map((kpi) => {
      const Icon = kpi.icon;
      const ov = kpiOverrides[kpi.id];
      const displayTitle = ov?.title || kpi.title;
      const displayValue = typeof ov?.value === "number" ? ov.value : kpi.value;
      return (
        <div
          key={kpi.id}
          className={`bg-gradient-to-br ${kpi.cardCls} border rounded-2xl p-4 shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-2.5 ${
            isEditMode ? "ring-1 ring-dashed ring-[#065fd4]/40" : ""
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className={`p-2 rounded-xl border shrink-0 ${kpi.iconCls}`}>
              <Icon className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-1">
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${kpi.badgeCls}`}>
                {kpi.badge}
              </span>
              {isEditMode && (
                <button
                  type="button"
                  onClick={() => onEdit({ id: kpi.id, title: displayTitle, value: displayValue })}
                  className="p-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#065fd4] cursor-pointer"
                  title={`Edit ${displayTitle}`}
                >
                  <Pencil className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 leading-snug">
              {displayTitle}
            </div>
            <div className="text-2xl font-black font-mono tracking-tight text-slate-900 dark:text-white leading-none">
              {displayValue.toLocaleString()}
            </div>
          </div>
        </div>
      );
    })}
  </div>
);

/** Shared horizontal bar chart panel for category distributions. */
const CampaignHorizontalBarPanel: React.FC<{
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  iconCls: string;
  badgeCls: string;
  data: BarItem[];
  unitLabel: string;
  yAxisWidth?: number;
  isEditMode: boolean;
  onEdit: () => void;
}> = ({ title, icon: Icon, iconCls, badgeCls, data, unitLabel, yAxisWidth = 105, isEditMode, onEdit }) => {
  const total = data.reduce((a, b) => a + b.count, 0);
  return (
    <div
      className={`rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-2xs ${
        isEditMode ? "ring-1 ring-dashed ring-[#065fd4]/40" : ""
      }`}
    >
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Icon className={`w-4 h-4 ${iconCls}`} />
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{title}</h3>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeCls}`}>
            {total.toLocaleString()} Cases
          </span>
          {isEditMode && (
            <button
              type="button"
              onClick={onEdit}
              className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#065fd4] cursor-pointer"
              title={`Edit ${title}`}
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, left: 12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" horizontal={false} />
            <XAxis type="number" stroke="#64748b" fontSize={10} tickLine={false} />
            <YAxis type="category" dataKey="name" stroke="#64748b" fontSize={11} width={yAxisWidth} tickLine={false} />
            <Tooltip
              cursor={false}
              formatter={(val: any) => [`${Number(val).toLocaleString()} ${unitLabel}`, "Count"]}
              contentStyle={{ borderRadius: "12px", fontSize: "12px" }}
            />
            <Bar dataKey="count" radius={[0, 8, 8, 0]} barSize={22}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

/** Shared modal for editing a single campaign KPI card. */
const CampaignKpiEditModal: React.FC<{
  editingKpi: { id: string; title: string; value: number } | null;
  titleInput: string;
  valueInput: string;
  isSaving: boolean;
  onTitleChange: (val: string) => void;
  onValueChange: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}> = ({ editingKpi, titleInput, valueInput, isSaving, onTitleChange, onValueChange, onClose, onSubmit }) => {
  if (!editingKpi) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Edit Campaign KPI</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">KPI Name</label>
            <input
              type="text"
              value={titleInput}
              onChange={(e) => onTitleChange(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Value</label>
            <input
              type="number"
              min={0}
              value={valueInput}
              onChange={(e) => onValueChange(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 cursor-pointer">
            Cancel
          </button>
          <button type="submit" disabled={isSaving} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold bg-[#065fd4] text-white cursor-pointer disabled:opacity-50">
            <Check className="w-3.5 h-3.5" />
            <span>{isSaving ? "Saving..." : "Save"}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

/** Shared modal for editing a bar distribution list. */
const BarDistributionEditModal: React.FC<{
  open: boolean;
  title: string;
  items: Array<{ name: string; count: string; color: string }>;
  isSaving: boolean;
  onChangeItem: (index: number, count: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}> = ({ open, title, items, isSaving, onChangeItem, onClose, onSubmit }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{title}</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2.5">
          {items.map((item, idx) => (
            <div key={item.name} className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{item.name}</span>
              <input
                type="number"
                min={0}
                value={item.count}
                onChange={(e) => onChangeItem(idx, e.target.value)}
                className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
              />
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 cursor-pointer">
            Cancel
          </button>
          <button type="submit" disabled={isSaving} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold bg-[#065fd4] text-white cursor-pointer disabled:opacity-50">
            <Check className="w-3.5 h-3.5" />
            <span>{isSaving ? "Saving..." : "Save"}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

/* ============================================================================
   CAMPAIGN 1: HRP Campaign - High-Risk Pregnancy
   ============================================================================ */
const DEFAULT_HRP_KPIS: KpiCardDef[] = [
  {
    id: "hrp_pregnant_identified",
    title: "Total Pregnant Women Identified",
    value: 2480,
    badge: "100%",
    icon: Users,
    cardCls:
      "from-pink-50/90 via-white to-rose-50/60 dark:from-pink-950/30 dark:via-slate-900 dark:to-slate-900 border-pink-200/80 dark:border-pink-800/50",
    iconCls: "bg-pink-100 dark:bg-pink-900/50 text-pink-600 dark:text-pink-400 border-pink-200 dark:border-pink-700/60",
    badgeCls: "bg-pink-50 dark:bg-pink-950/60 text-pink-700 dark:text-pink-300 border-pink-200 dark:border-pink-800",
  },
  {
    id: "hrp_cases_identified",
    title: "Total HRP Cases Identified",
    value: 612,
    badge: "24.7%",
    icon: HeartPulse,
    cardCls:
      "from-rose-50/90 via-white to-red-50/60 dark:from-rose-950/30 dark:via-slate-900 dark:to-slate-900 border-rose-200/80 dark:border-rose-800/50",
    iconCls: "bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-700/60",
    badgeCls: "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
  },
  {
    id: "hrp_new_registrations",
    title: "New HRP Registrations",
    value: 184,
    badge: "30.1%",
    icon: UserPlus,
    cardCls:
      "from-indigo-50/90 via-white to-blue-50/60 dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900 border-indigo-200/80 dark:border-indigo-800/50",
    iconCls: "bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-700/60",
    badgeCls: "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800",
  },
  {
    id: "hrp_followed_up",
    title: "Total Beneficiaries Followed Up",
    value: 548,
    badge: "89.5%",
    icon: UserCheck,
    cardCls:
      "from-emerald-50/90 via-white to-teal-50/60 dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900 border-emerald-200/80 dark:border-emerald-800/50",
    iconCls: "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-700/60",
    badgeCls: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  },
  {
    id: "hrp_successful_deliveries",
    title: "Successful Deliveries",
    value: 142,
    badge: "Delivered",
    icon: Baby,
    cardCls:
      "from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-slate-900 dark:to-slate-900 border-teal-200/80 dark:border-teal-800/50",
    iconCls: "bg-teal-100 dark:bg-teal-900/50 text-teal-600 dark:text-teal-400 border-teal-200 dark:border-teal-700/60",
    badgeCls: "bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800",
  },
];

const DEFAULT_HRP_NOT_CONNECTED_REASONS = [
  { reason: "Switched Off", count: 86 },
  { reason: "Not Reachable", count: 64 },
  { reason: "Ring No Response", count: 48 },
  { reason: "Wrong / Invalid Number", count: 26 },
];

const DEFAULT_HRP_RISK_DISTRIBUTION: BarItem[] = [
  { name: "Anaemia", count: 248, color: "#f43f5e" },
  { name: "BP", count: 164, color: "#f59e0b" },
  { name: "Rh Negative", count: 92, color: "#8b5cf6" },
  { name: "Gestational Diabetes", count: 64, color: "#06b6d4" },
  { name: "Others", count: 44, color: "#64748b" },
];

/** Renders the HRP Campaign - High-Risk Pregnancy KPIs and charts. */
export const HrpCampaignSection: React.FC = () => {
  const { isEditMode, overrides, saveOverrides } = useCampaignOverrides();
  const [hoveredHrpCallIdx, setHoveredHrpCallIdx] = useState<number | null>(null);

  const [editingKpi, setEditingKpi] = useState<{ id: string; title: string; value: number } | null>(null);
  const [kpiTitleInput, setKpiTitleInput] = useState("");
  const [kpiValueInput, setKpiValueInput] = useState("");

  const [editingCalls, setEditingCalls] = useState(false);
  const [connectedInput, setConnectedInput] = useState("");
  const [notConnectedInput, setNotConnectedInput] = useState("");
  const [reasonsInput, setReasonsInput] = useState<Array<{ reason: string; count: string }>>([]);

  const [editingRisks, setEditingRisks] = useState(false);
  const [risksInput, setRisksInput] = useState<Array<{ name: string; count: string; color: string }>>([]);
  const [isSaving, setIsSaving] = useState(false);

  const kpiOverrides = overrides.kpis || {};
  const connectedCount = overrides.hrpCalls?.connected ?? 896;
  const notConnectedCount = overrides.hrpCalls?.notConnected ?? 224;
  const totalFollowUpCalls = connectedCount + notConnectedCount;
  const reasonsList = overrides.hrpCalls?.reasons || DEFAULT_HRP_NOT_CONNECTED_REASONS;
  const riskList = overrides.hrpRisks || DEFAULT_HRP_RISK_DISTRIBUTION;

  const hrpCallStatus: DonutDatum[] = [
    {
      name: "Connected",
      value: connectedCount,
      percentage: totalFollowUpCalls > 0 ? ((connectedCount / totalFollowUpCalls) * 100).toFixed(1) : "0.0",
      color: "#10b981",
    },
    {
      name: "Not Connected",
      value: notConnectedCount,
      percentage: totalFollowUpCalls > 0 ? ((notConnectedCount / totalFollowUpCalls) * 100).toFixed(1) : "0.0",
      color: "#f43f5e",
    },
  ];
  const activeCallItem = hoveredHrpCallIdx !== null ? hrpCallStatus[hoveredHrpCallIdx] : null;

  const handleSaveKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKpi) return;
    setIsSaving(true);
    try {
      const val = Math.max(0, parseInt(kpiValueInput, 10) || 0);
      await saveOverrides({
        kpis: {
          ...kpiOverrides,
          [editingKpi.id]: { title: kpiTitleInput.trim() || editingKpi.title, value: val },
        },
      });
      setEditingKpi(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveCalls = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await saveOverrides({
        hrpCalls: {
          connected: Math.max(0, parseInt(connectedInput, 10) || 0),
          notConnected: Math.max(0, parseInt(notConnectedInput, 10) || 0),
          reasons: reasonsInput.map((r) => ({
            reason: r.reason,
            count: Math.max(0, parseInt(r.count, 10) || 0),
          })),
        },
      });
      setEditingCalls(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveRisks = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await saveOverrides({
        hrpRisks: risksInput.map((r) => ({
          name: r.name,
          count: Math.max(0, parseInt(r.count, 10) || 0),
          color: r.color,
        })),
      });
      setEditingRisks(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <CampaignKpiGrid
        defs={DEFAULT_HRP_KPIS}
        kpiOverrides={kpiOverrides}
        isEditMode={isEditMode}
        onEdit={(kpi) => {
          setEditingKpi(kpi);
          setKpiTitleInput(kpi.title);
          setKpiValueInput(String(kpi.value));
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Panel 1: Total Follow-up Calls */}
        <div
          className={`rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-2xs ${
            isEditMode ? "ring-1 ring-dashed ring-[#065fd4]/40" : ""
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Total Follow-up Calls
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                {totalFollowUpCalls.toLocaleString()} Calls
              </span>
              {isEditMode && (
                <button
                  type="button"
                  onClick={() => {
                    setConnectedInput(String(connectedCount));
                    setNotConnectedInput(String(notConnectedCount));
                    setReasonsInput(reasonsList.map((r) => ({ reason: r.reason, count: String(r.count) })));
                    setEditingCalls(true);
                  }}
                  className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#065fd4] cursor-pointer"
                  title="Edit Follow-up Calls"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="h-56 w-full relative flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={hrpCallStatus}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius="55%"
                  outerRadius="85%"
                  paddingAngle={4}
                  stroke="#fff"
                  strokeWidth={2}
                  onMouseEnter={(_, idx) => setHoveredHrpCallIdx(idx)}
                  onMouseLeave={() => setHoveredHrpCallIdx(null)}
                >
                  {hrpCallStatus.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={entry.color}
                      opacity={hoveredHrpCallIdx === null || hoveredHrpCallIdx === idx ? 1 : 0.45}
                    />
                  ))}
                </Pie>
                <Tooltip
                  content={<DonutCustomTooltip unitLabel="Calls" />}
                  wrapperStyle={{ zIndex: 50, pointerEvents: "none" }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none z-0">
              {activeCallItem ? (
                <>
                  <span className="text-2xl font-black font-mono leading-none" style={{ color: activeCallItem.color }}>
                    {activeCallItem.value.toLocaleString()}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-1">
                    {activeCallItem.percentage}%
                  </span>
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 mt-0.5">
                    {activeCallItem.name}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-2xl font-black font-mono text-slate-900 dark:text-white leading-none">
                    {totalFollowUpCalls.toLocaleString()}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
                    Total Calls
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hrpCallStatus.map((item, idx) => (
                <div
                  key={item.name}
                  onMouseEnter={() => setHoveredHrpCallIdx(idx)}
                  onMouseLeave={() => setHoveredHrpCallIdx(null)}
                  className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-xs cursor-pointer transition-all hover:shadow-xs"
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                  <span className="font-semibold text-slate-700 dark:text-slate-200">{item.name}</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{item.value.toLocaleString()}</span>
                  <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
                    {item.percentage}%
                  </span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
              <span className="font-bold uppercase tracking-wider text-[10px] text-slate-400">
                Not Connected Reasons:
              </span>
              {reasonsList.map((r) => (
                <span key={r.reason}>
                  {r.reason}: <strong className="font-mono text-slate-700 dark:text-slate-200">{r.count}</strong>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Panel 2: HRP Risk-wise Distribution */}
        <CampaignHorizontalBarPanel
          title="HRP Risk-wise Distribution"
          icon={Activity}
          iconCls="text-rose-600 dark:text-rose-400"
          badgeCls="bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
          data={riskList}
          unitLabel="Cases"
          yAxisWidth={115}
          isEditMode={isEditMode}
          onEdit={() => {
            setRisksInput(riskList.map((r) => ({ name: r.name, count: String(r.count), color: r.color })));
            setEditingRisks(true);
          }}
        />
      </div>

      <CampaignKpiEditModal
        editingKpi={editingKpi}
        titleInput={kpiTitleInput}
        valueInput={kpiValueInput}
        isSaving={isSaving}
        onTitleChange={setKpiTitleInput}
        onValueChange={setKpiValueInput}
        onClose={() => setEditingKpi(null)}
        onSubmit={handleSaveKpi}
      />

      {editingCalls && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCalls}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Edit Total Follow-up Calls</h3>
              <button type="button" onClick={() => setEditingCalls(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Connected</label>
                <input
                  type="number"
                  min={0}
                  value={connectedInput}
                  onChange={(e) => setConnectedInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Not Connected</label>
                <input
                  type="number"
                  min={0}
                  value={notConnectedInput}
                  onChange={(e) => setNotConnectedInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Not Connected Reasons</div>
              {reasonsInput.map((r, idx) => (
                <div key={r.reason} className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-700 dark:text-slate-300">{r.reason}</span>
                  <input
                    type="number"
                    min={0}
                    value={r.count}
                    onChange={(e) => {
                      const next = [...reasonsInput];
                      next[idx] = { ...next[idx], count: e.target.value };
                      setReasonsInput(next);
                    }}
                    className="w-24 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => setEditingCalls(false)} className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={isSaving} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold bg-[#065fd4] text-white cursor-pointer disabled:opacity-50">
                <Check className="w-3.5 h-3.5" />
                <span>{isSaving ? "Saving..." : "Save"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <BarDistributionEditModal
        open={editingRisks}
        title="Edit HRP Risk-wise Distribution"
        items={risksInput}
        isSaving={isSaving}
        onChangeItem={(idx, count) => {
          const next = [...risksInput];
          next[idx] = { ...next[idx], count };
          setRisksInput(next);
        }}
        onClose={() => setEditingRisks(false)}
        onSubmit={handleSaveRisks}
      />
    </div>
  );
};

/* ============================================================================
   CAMPAIGN 2: Health Check-up Follow-up Campaign - Lucknow
   ============================================================================ */
const DEFAULT_LUCKNOW_KPIS: KpiCardDef[] = [
  {
    id: "lko_identified",
    title: "Total Beneficiaries Identified",
    value: 3850,
    badge: "100%",
    icon: Users,
    cardCls:
      "from-indigo-50/90 via-white to-blue-50/60 dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900 border-indigo-200/80 dark:border-indigo-800/50",
    iconCls: "bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-700/60",
    badgeCls: "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800",
  },
  {
    id: "lko_contacted",
    title: "Total Beneficiaries Contacted",
    value: 3410,
    badge: "88.6%",
    icon: UserCheck,
    cardCls:
      "from-sky-50/90 via-white to-blue-50/60 dark:from-sky-950/30 dark:via-slate-900 dark:to-slate-900 border-sky-200/80 dark:border-sky-800/50",
    iconCls: "bg-sky-100 dark:bg-sky-900/50 text-sky-600 dark:text-sky-400 border-sky-200 dark:border-sky-700/60",
    badgeCls: "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800",
  },
  {
    id: "lko_connected",
    title: "Total Calls Connected",
    value: 2795,
    badge: "82.0%",
    icon: PhoneCall,
    cardCls:
      "from-emerald-50/90 via-white to-teal-50/60 dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900 border-emerald-200/80 dark:border-emerald-800/50",
    iconCls: "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-700/60",
    badgeCls: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  },
  {
    id: "lko_not_connected",
    title: "Total Calls Not Connected",
    value: 615,
    badge: "18.0%",
    icon: PhoneOff,
    cardCls:
      "from-rose-50/90 via-white to-red-50/60 dark:from-rose-950/30 dark:via-slate-900 dark:to-slate-900 border-rose-200/80 dark:border-rose-800/50",
    iconCls: "bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-700/60",
    badgeCls: "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
  },
  {
    id: "lko_followup_cases",
    title: "Total Follow-up Cases",
    value: 1640,
    badge: "58.7%",
    icon: CalendarClock,
    cardCls:
      "from-violet-50/90 via-white to-purple-50/60 dark:from-violet-950/30 dark:via-slate-900 dark:to-slate-900 border-violet-200/80 dark:border-violet-800/50",
    iconCls: "bg-violet-100 dark:bg-violet-900/50 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-700/60",
    badgeCls: "bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800",
  },
];

const DEFAULT_LUCKNOW_DISEASE_DISTRIBUTION: BarItem[] = [
  { name: "Diabetes", count: 780, color: "#065fd4" },
  { name: "Hypertension", count: 695, color: "#f59e0b" },
  { name: "Anaemia", count: 620, color: "#f43f5e" },
  { name: "Thyroid", count: 410, color: "#8b5cf6" },
  { name: "Others", count: 290, color: "#14b8a6" },
];

/** Renders the Health Check-up Follow-up Campaign - Lucknow KPIs and charts. */
export const LucknowCheckupCampaignSection: React.FC = () => {
  const { isEditMode, overrides, saveOverrides } = useCampaignOverrides();
  const [hoveredMedIdx, setHoveredMedIdx] = useState<number | null>(null);

  const [editingKpi, setEditingKpi] = useState<{ id: string; title: string; value: number } | null>(null);
  const [kpiTitleInput, setKpiTitleInput] = useState("");
  const [kpiValueInput, setKpiValueInput] = useState("");

  const [editingDiseases, setEditingDiseases] = useState(false);
  const [diseasesInput, setDiseasesInput] = useState<Array<{ name: string; count: string; color: string }>>([]);

  const [editingMeds, setEditingMeds] = useState(false);
  const [medYesInput, setMedYesInput] = useState("");
  const [medPartiallyInput, setMedPartiallyInput] = useState("");
  const [medNoInput, setMedNoInput] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const kpiOverrides = overrides.kpis || {};
  const diseaseList = overrides.lucknowDiseases || DEFAULT_LUCKNOW_DISEASE_DISTRIBUTION;

  const medYes = overrides.lucknowMedicines?.yes ?? 1920;
  const medPartially = overrides.lucknowMedicines?.partially ?? 515;
  const medNo = overrides.lucknowMedicines?.no ?? 360;
  const totalMedResponses = medYes + medPartially + medNo;

  const medicinesList: DonutDatum[] = [
    {
      name: "Yes",
      value: medYes,
      percentage: totalMedResponses > 0 ? ((medYes / totalMedResponses) * 100).toFixed(1) : "0.0",
      color: "#10b981",
    },
    {
      name: "Partially",
      value: medPartially,
      percentage: totalMedResponses > 0 ? ((medPartially / totalMedResponses) * 100).toFixed(1) : "0.0",
      color: "#f59e0b",
    },
    {
      name: "No",
      value: medNo,
      percentage: totalMedResponses > 0 ? ((medNo / totalMedResponses) * 100).toFixed(1) : "0.0",
      color: "#f43f5e",
    },
  ];
  const activeMedItem = hoveredMedIdx !== null ? medicinesList[hoveredMedIdx] : null;

  const handleSaveKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKpi) return;
    setIsSaving(true);
    try {
      const val = Math.max(0, parseInt(kpiValueInput, 10) || 0);
      await saveOverrides({
        kpis: {
          ...kpiOverrides,
          [editingKpi.id]: { title: kpiTitleInput.trim() || editingKpi.title, value: val },
        },
      });
      setEditingKpi(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDiseases = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await saveOverrides({
        lucknowDiseases: diseasesInput.map((d) => ({
          name: d.name,
          count: Math.max(0, parseInt(d.count, 10) || 0),
          color: d.color,
        })),
      });
      setEditingDiseases(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveMeds = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await saveOverrides({
        lucknowMedicines: {
          yes: Math.max(0, parseInt(medYesInput, 10) || 0),
          partially: Math.max(0, parseInt(medPartiallyInput, 10) || 0),
          no: Math.max(0, parseInt(medNoInput, 10) || 0),
        },
      });
      setEditingMeds(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <CampaignKpiGrid
        defs={DEFAULT_LUCKNOW_KPIS}
        kpiOverrides={kpiOverrides}
        isEditMode={isEditMode}
        onEdit={(kpi) => {
          setEditingKpi(kpi);
          setKpiTitleInput(kpi.title);
          setKpiValueInput(String(kpi.value));
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CampaignHorizontalBarPanel
          title="Disease-wise Distribution"
          icon={HeartPulse}
          iconCls="text-blue-600 dark:text-blue-400"
          badgeCls="bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
          data={diseaseList}
          unitLabel="Patients"
          yAxisWidth={95}
          isEditMode={isEditMode}
          onEdit={() => {
            setDiseasesInput(diseaseList.map((d) => ({ name: d.name, count: String(d.count), color: d.color })));
            setEditingDiseases(true);
          }}
        />

        {/* Panel 2: Prescribed Medicines Received */}
        <div
          className={`rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-2xs ${
            isEditMode ? "ring-1 ring-dashed ring-[#065fd4]/40" : ""
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <Pill className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Prescribed Medicines Received
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                {totalMedResponses.toLocaleString()} Responses
              </span>
              {isEditMode && (
                <button
                  type="button"
                  onClick={() => {
                    setMedYesInput(String(medYes));
                    setMedPartiallyInput(String(medPartially));
                    setMedNoInput(String(medNo));
                    setEditingMeds(true);
                  }}
                  className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#065fd4] cursor-pointer"
                  title="Edit Prescribed Medicines Received"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="h-56 w-full relative flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={medicinesList}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius="55%"
                  outerRadius="85%"
                  paddingAngle={4}
                  stroke="#fff"
                  strokeWidth={2}
                  onMouseEnter={(_, idx) => setHoveredMedIdx(idx)}
                  onMouseLeave={() => setHoveredMedIdx(null)}
                >
                  {medicinesList.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={entry.color}
                      opacity={hoveredMedIdx === null || hoveredMedIdx === idx ? 1 : 0.45}
                    />
                  ))}
                </Pie>
                <Tooltip
                  content={<DonutCustomTooltip unitLabel="Patients" />}
                  wrapperStyle={{ zIndex: 50, pointerEvents: "none" }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none z-0">
              {activeMedItem ? (
                <>
                  <span className="text-2xl font-black font-mono leading-none" style={{ color: activeMedItem.color }}>
                    {activeMedItem.value.toLocaleString()}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-1">
                    {activeMedItem.percentage}%
                  </span>
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 mt-0.5">
                    {activeMedItem.name}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-2xl font-black font-mono text-slate-900 dark:text-white leading-none">
                    {totalMedResponses.toLocaleString()}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
                    Responses
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {medicinesList.map((item, idx) => (
              <div
                key={item.name}
                onMouseEnter={() => setHoveredMedIdx(idx)}
                onMouseLeave={() => setHoveredMedIdx(null)}
                className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-xs cursor-pointer transition-all hover:shadow-xs"
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                <span className="font-semibold text-slate-700 dark:text-slate-200">{item.name}</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{item.value.toLocaleString()}</span>
                <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
                  {item.percentage}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <CampaignKpiEditModal
        editingKpi={editingKpi}
        titleInput={kpiTitleInput}
        valueInput={kpiValueInput}
        isSaving={isSaving}
        onTitleChange={setKpiTitleInput}
        onValueChange={setKpiValueInput}
        onClose={() => setEditingKpi(null)}
        onSubmit={handleSaveKpi}
      />

      <BarDistributionEditModal
        open={editingDiseases}
        title="Edit Disease-wise Distribution"
        items={diseasesInput}
        isSaving={isSaving}
        onChangeItem={(idx, count) => {
          const next = [...diseasesInput];
          next[idx] = { ...next[idx], count };
          setDiseasesInput(next);
        }}
        onClose={() => setEditingDiseases(false)}
        onSubmit={handleSaveDiseases}
      />

      {editingMeds && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveMeds}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Edit Prescribed Medicines Received</h3>
              <button type="button" onClick={() => setEditingMeds(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Yes</span>
                <input
                  type="number"
                  min={0}
                  value={medYesInput}
                  onChange={(e) => setMedYesInput(e.target.value)}
                  className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">Partially</span>
                <input
                  type="number"
                  min={0}
                  value={medPartiallyInput}
                  onChange={(e) => setMedPartiallyInput(e.target.value)}
                  className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">No</span>
                <input
                  type="number"
                  min={0}
                  value={medNoInput}
                  onChange={(e) => setMedNoInput(e.target.value)}
                  className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => setEditingMeds(false)} className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={isSaving} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold bg-[#065fd4] text-white cursor-pointer disabled:opacity-50">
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
