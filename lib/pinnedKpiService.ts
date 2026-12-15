// Persistent storage and management for KPIs & Charts pinned from Dhwani CRM and C-Zentrix
// Provides 100% isolated storage and state between Public Dashboard and Admin Dashboard
import { isFirebaseConfigured, db } from "@/lib/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";

export type DashboardScope = "public" | "admin";

export interface KpiCardTheme {
  bg: string;
  border: string;
  titleColor: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

export interface PinnedKpiItem {
  id: string;
  source: "crm" | "czentrix";
  title: string;
  value: string | number;
  badge?: string;
  theme?: KpiCardTheme;
  timestamp?: number;
}

export interface PinnedChartItem {
  id: string;
  source: "crm" | "czentrix";
  title: string;
  colSpan?: 4 | 6 | 8 | 12 | number;
  timestamp?: number;
}

// Separate Storage Keys for Public vs Admin
const PUBLIC_KPI_STORAGE_KEY = "ekms_pinned_public_kpis";
const ADMIN_KPI_STORAGE_KEY = "ekms_pinned_admin_kpis";

const PUBLIC_CHART_STORAGE_KEY = "ekms_pinned_public_charts";
const ADMIN_CHART_STORAGE_KEY = "ekms_pinned_admin_charts";

// Default pinned KPIs for Admin Dashboard: Full suite of all original 7 KPIs & averages
export const DEFAULT_ADMIN_PINNED_KPIS: PinnedKpiItem[] = [
  {
    id: "crm_kpi_unique_calls_attempted",
    source: "crm",
    title: "TOTAL IP REACHED",
    value: "6,231",
    badge: "100%",
    theme: {
      bg: "bg-blue-50/70 dark:bg-blue-950/20",
      border: "border-blue-200/80 dark:border-blue-900/40",
      titleColor: "text-blue-700 dark:text-blue-400",
      badgeBg: "bg-blue-100/90 dark:bg-blue-900/60",
      badgeText: "text-blue-800 dark:text-blue-200",
      badgeBorder: "border-blue-200 dark:border-blue-800",
    },
  },
  {
    id: "crm_kpi_unique_calls_connected",
    source: "crm",
    title: "TOTAL IP CONNECTED",
    value: "5,222",
    badge: "83.8%",
    theme: {
      bg: "bg-purple-50/70 dark:bg-purple-950/20",
      border: "border-purple-200/80 dark:border-purple-900/40",
      titleColor: "text-purple-700 dark:text-purple-400",
      badgeBg: "bg-purple-100/90 dark:bg-purple-900/60",
      badgeText: "text-purple-800 dark:text-purple-200",
      badgeBorder: "border-purple-200 dark:border-purple-800",
    },
  },
  {
    id: "crm_kpi_unique_qualified_calls",
    source: "crm",
    title: "TOTAL IP ANSWERED",
    value: "4,451",
    badge: "71.4%",
    theme: {
      bg: "bg-emerald-50/70 dark:bg-emerald-950/20",
      border: "border-emerald-200/80 dark:border-emerald-900/40",
      titleColor: "text-emerald-700 dark:text-emerald-400",
      badgeBg: "bg-emerald-100/90 dark:bg-emerald-900/60",
      badgeText: "text-emerald-800 dark:text-emerald-200",
      badgeBorder: "border-emerald-200 dark:border-emerald-800",
    },
  },
  {
    id: "crm_kpi_confirmed_bookings",
    source: "crm",
    title: "CONFIRMED BOOKINGS",
    value: "1,138",
    badge: "18.3%",
    theme: {
      bg: "bg-amber-50/70 dark:bg-amber-950/20",
      border: "border-amber-200/80 dark:border-amber-900/40",
      titleColor: "text-amber-700 dark:text-amber-400",
      badgeBg: "bg-amber-100/90 dark:bg-amber-900/60",
      badgeText: "text-amber-800 dark:text-amber-200",
      badgeBorder: "border-amber-200 dark:border-amber-800",
    },
  },
  {
    id: "crm_kpi_visited",
    source: "crm",
    title: "VISITED",
    value: "210",
    badge: "18.5%",
    theme: {
      bg: "bg-rose-50/70 dark:bg-rose-950/20",
      border: "border-rose-200/80 dark:border-rose-900/40",
      titleColor: "text-rose-700 dark:text-rose-400",
      badgeBg: "bg-rose-100/90 dark:bg-rose-900/60",
      badgeText: "text-rose-800 dark:text-rose-200",
      badgeBorder: "border-rose-200 dark:border-rose-800",
    },
  },
  {
    id: "cz_avg_inbound_calls_per_day",
    source: "czentrix",
    title: "AVG INBOUND CALLS/DAY",
    value: "18 / Day",
    badge: "Inbound / Day",
    theme: {
      bg: "bg-teal-50/70 dark:bg-teal-950/20",
      border: "border-teal-200/80 dark:border-teal-900/40",
      titleColor: "text-teal-700 dark:text-teal-400",
      badgeBg: "bg-teal-100/90 dark:bg-teal-900/60",
      badgeText: "text-teal-800 dark:text-teal-200",
      badgeBorder: "border-teal-200 dark:border-teal-800",
    },
  },
  {
    id: "cz_avg_outbound_calls_per_day",
    source: "czentrix",
    title: "AVG OUTBOUND CALLS/DAY",
    value: "321 / Day",
    badge: "Outbound / Day",
    theme: {
      bg: "bg-blue-50/70 dark:bg-blue-950/20",
      border: "border-blue-200/80 dark:border-blue-900/40",
      titleColor: "text-blue-700 dark:text-blue-400",
      badgeBg: "bg-blue-100/90 dark:bg-blue-900/60",
      badgeText: "text-blue-800 dark:text-blue-200",
      badgeBorder: "border-blue-200 dark:border-blue-800",
    },
  },
];

// Default pinned KPIs for Public Dashboard: Empty so only the 3 top cards appear by default
export const DEFAULT_PUBLIC_PINNED_KPIS: PinnedKpiItem[] = [];

// ================= KPI PINNING (ISOLATED BY SCOPE) =================
export function getPinnedKpiItems(scope: DashboardScope = "public"): PinnedKpiItem[] {
  if (typeof window === "undefined") {
    return scope === "admin" ? DEFAULT_ADMIN_PINNED_KPIS : DEFAULT_PUBLIC_PINNED_KPIS;
  }
  try {
    const key = scope === "admin" ? ADMIN_KPI_STORAGE_KEY : PUBLIC_KPI_STORAGE_KEY;
    const raw = localStorage.getItem(key);
    if (raw === null) {
      const defs = scope === "admin" ? DEFAULT_ADMIN_PINNED_KPIS : DEFAULT_PUBLIC_PINNED_KPIS;
      localStorage.setItem(key, JSON.stringify(defs));
      return defs;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      const defs = scope === "admin" ? DEFAULT_ADMIN_PINNED_KPIS : DEFAULT_PUBLIC_PINNED_KPIS;
      return defs;
    }
    return parsed;
  } catch (err) {
    console.error("Failed to read pinned KPIs:", err);
    return scope === "admin" ? DEFAULT_ADMIN_PINNED_KPIS : DEFAULT_PUBLIC_PINNED_KPIS;
  }
}

export function savePinnedKpiItems(items: PinnedKpiItem[], scope: DashboardScope = "public") {
  if (typeof window === "undefined") return;
  try {
    const key = scope === "admin" ? ADMIN_KPI_STORAGE_KEY : PUBLIC_KPI_STORAGE_KEY;
    localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent("ekms_pinned_kpis_updated", { detail: { scope } }));
    window.dispatchEvent(new Event("ekms_pinned_kpis_updated"));

    // Sync to Firestore if configured
    if (isFirebaseConfigured && db) {
      const docPath = scope === "admin" ? "pinned_admin_kpis" : "pinned_kpis";
      setDoc(doc(db, "dashboard_configs", docPath), {
        items,
        updatedAt: Date.now(),
      }).catch((e) => console.warn("Firestore save pinned KPIs error:", e));
    }
  } catch (err) {
    console.error("Failed to save pinned KPIs:", err);
  }
}

export function pinKpiItem(item: PinnedKpiItem, scope: DashboardScope | "both" = "both"): boolean {
  const scopes: DashboardScope[] = scope === "both" ? ["public", "admin"] : [scope];
  for (const s of scopes) {
    const current = getPinnedKpiItems(s);
    const exists = current.some((k) => k.id === item.id || k.title.toLowerCase() === item.title.toLowerCase());
    if (exists) {
      const updated = current.map((k) =>
        k.id === item.id || k.title.toLowerCase() === item.title.toLowerCase() ? item : k
      );
      savePinnedKpiItems(updated, s);
    } else {
      savePinnedKpiItems([...current, { ...item, timestamp: Date.now() }], s);
    }
  }
  return true;
}

export function syncPinnedKpiLiveValues(
  updates: { idOrTitle: string; value: string | number; badge?: string }[],
  scope: DashboardScope = "public"
) {
  if (typeof window === "undefined") return;
  const current = getPinnedKpiItems(scope);
  let changed = false;
  const updated = current.map((item) => {
    const match = updates.find(
      (u) =>
        u.idOrTitle.toLowerCase() === item.id.toLowerCase() ||
        u.idOrTitle.toLowerCase() === item.title.trim().toLowerCase()
    );
    if (match && (match.value !== item.value || (match.badge && match.badge !== item.badge))) {
      changed = true;
      return {
        ...item,
        value: match.value,
        badge: match.badge || item.badge,
      };
    }
    return item;
  });
  if (changed) {
    savePinnedKpiItems(updated, scope);
  }
}

export function unpinKpiItem(idOrTitle: string, scope: DashboardScope = "public"): boolean {
  const current = getPinnedKpiItems(scope);
  const target = (idOrTitle || "").toLowerCase().trim();
  const filtered = current.filter((k) => {
    const kId = (k.id || "").toLowerCase().trim();
    const kTitle = (k.title || "").toLowerCase().trim();
    if (kId === target || kTitle === target) return false;
    if (target === "total ip reached" || target === "crm_kpi_unique_calls_attempted") {
      if (kId === "crm_kpi_unique_calls_attempted" || kTitle === "total ip reached") return false;
    }
    return true;
  });
  savePinnedKpiItems(filtered, scope);
  return true;
}

export function isKpiItemPinned(idOrTitle: string, scope: DashboardScope = "public"): boolean {
  const current = getPinnedKpiItems(scope);
  return current.some(
    (k) => k.id === idOrTitle || k.title.toLowerCase() === idOrTitle.toLowerCase()
  );
}

// ================= CHART PINNING (ISOLATED BY SCOPE) =================
export function getPinnedChartItems(scope: DashboardScope = "public"): PinnedChartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const key = scope === "admin" ? ADMIN_CHART_STORAGE_KEY : PUBLIC_CHART_STORAGE_KEY;
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("Failed to read pinned charts:", err);
    return [];
  }
}

export function savePinnedChartItems(items: PinnedChartItem[], scope: DashboardScope = "public") {
  if (typeof window === "undefined") return;
  try {
    const key = scope === "admin" ? ADMIN_CHART_STORAGE_KEY : PUBLIC_CHART_STORAGE_KEY;
    localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent("ekms_pinned_charts_updated", { detail: { scope } }));
    window.dispatchEvent(new Event("ekms_pinned_charts_updated"));

    if (isFirebaseConfigured && db) {
      const docPath = scope === "admin" ? "pinned_admin_charts" : "pinned_charts";
      setDoc(doc(db, "dashboard_configs", docPath), {
        items,
        updatedAt: Date.now(),
      }).catch((e) => console.warn("Firestore save pinned charts error:", e));
    }
  } catch (err) {
    console.error("Failed to save pinned charts:", err);
  }
}

export function pinChartItem(item: PinnedChartItem, scope: DashboardScope | "both" = "both"): boolean {
  const scopes: DashboardScope[] = scope === "both" ? ["public", "admin"] : [scope];
  for (const s of scopes) {
    const current = getPinnedChartItems(s);
    const exists = current.some((c) => c.id === item.id);
    if (exists) {
      const updated = current.map((c) => (c.id === item.id ? { ...c, ...item } : c));
      savePinnedChartItems(updated, s);
    } else {
      savePinnedChartItems([...current, { ...item, timestamp: Date.now() }], s);
    }
  }
  return true;
}

export function updatePinnedChartColSpan(
  id: string,
  colSpan: 4 | 6 | 8 | 12,
  scope: DashboardScope = "public"
): boolean {
  const current = getPinnedChartItems(scope);
  const updated = current.map((c) => (c.id === id ? { ...c, colSpan } : c));
  savePinnedChartItems(updated, scope);
  return true;
}

export function unpinChartItem(id: string, scope: DashboardScope = "public"): boolean {
  const current = getPinnedChartItems(scope);
  const filtered = current.filter((c) => c.id !== id);
  savePinnedChartItems(filtered, scope);
  return true;
}

export function isChartItemPinned(id: string, scope: DashboardScope = "public"): boolean {
  const current = getPinnedChartItems(scope);
  return current.some((c) => c.id === id);
}

export function togglePinChartItem(item: PinnedChartItem, scope: DashboardScope | "both" = "both"): boolean {
  if (isChartItemPinned(item.id, "admin") || isChartItemPinned(item.id, "public")) {
    unpinChartItem(item.id, "admin");
    unpinChartItem(item.id, "public");
    return false;
  } else {
    pinChartItem(item, scope);
    return true;
  }
}

// Global Cloud Sync: Hydrates pinned items for all users
export async function syncPinnedItemsFromCloud() {
  if (typeof window === "undefined") return;
  if (isFirebaseConfigured && db) {
    try {
      const [kpiSnap, chartSnap, adminKpiSnap, adminChartSnap] = await Promise.all([
        getDoc(doc(db, "dashboard_configs", "pinned_kpis")),
        getDoc(doc(db, "dashboard_configs", "pinned_charts")),
        getDoc(doc(db, "dashboard_configs", "pinned_admin_kpis")),
        getDoc(doc(db, "dashboard_configs", "pinned_admin_charts")),
      ]);
      if (kpiSnap.exists() && Array.isArray(kpiSnap.data()?.items)) {
        localStorage.setItem(PUBLIC_KPI_STORAGE_KEY, JSON.stringify(kpiSnap.data()?.items));
      }
      if (chartSnap.exists() && Array.isArray(chartSnap.data()?.items)) {
        localStorage.setItem(PUBLIC_CHART_STORAGE_KEY, JSON.stringify(chartSnap.data()?.items));
      }
      if (adminKpiSnap.exists() && Array.isArray(adminKpiSnap.data()?.items)) {
        localStorage.setItem(ADMIN_KPI_STORAGE_KEY, JSON.stringify(adminKpiSnap.data()?.items));
      }
      if (adminChartSnap.exists() && Array.isArray(adminChartSnap.data()?.items)) {
        localStorage.setItem(ADMIN_CHART_STORAGE_KEY, JSON.stringify(adminChartSnap.data()?.items));
      }
      window.dispatchEvent(new Event("ekms_pinned_kpis_updated"));
      window.dispatchEvent(new Event("ekms_pinned_charts_updated"));
    } catch (e) {
      console.warn("Cloud sync error for pinned items:", e);
    }
  }
}
