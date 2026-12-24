import { db, isFirebaseConfigured } from "./firestoreService";
import { doc, setDoc, getDoc, onSnapshot } from "firebase/firestore";

// Deep sanitization helper to guarantee 100% compliance with Firestore (eliminates undefined errors)
function sanitizeForFirestore<T>(data: T): T {
  return JSON.parse(
    JSON.stringify(data, (_, value) => {
      return value === undefined ? null : value;
    })
  );
}

export type WidgetColSpan = 12 | 8 | 6 | 4;

export interface FilterRule {
  id: string;
  column: string;
  operator: "equals" | "contains" | "in_list" | "not_in_list" | "not_empty" | "excludes" | "has_date";
  value: string; // can be comma-separated or exact
  selectedValues?: string[];
}

export interface CustomWidgetConfig {
  type: "kpi" | "bar" | "horizontal_bar" | "line" | "pie" | "doughnut" | "two_column_bar";
  folderScope?: string; // "all" or folderId
  primaryColumn: string;
  calculation: "count" | "unique_count" | "group_by" | "sum" | "avg";
  // Advanced Two-Column Cascading Drilldown
  twoColumnEnabled?: boolean;
  secondaryColumn?: string;
  secondaryFilterValue?: string; // e.g. "No" or specific target category from primary column
  secondaryCalculation?: "group_by" | "count" | "unique_count";
  twoColumnMode?: "drilldown" | "cross_tab" | "stacked";
  // KPI Mix-in
  showKpiSummary?: boolean;
  kpiTargetValue?: string;
  // Chart Customization Options
  showDataLabels?: boolean;
  showLegend?: boolean;
  sortBy?: "desc" | "asc" | "alpha" | "original";
  maxCategories?: number;
  filterRules?: FilterRule[];
  filterColumn?: string;
  filterCondition?: "equals" | "contains" | "not_empty" | "has_date" | "excludes" | "in_list" | "not_in_list";
  filterValue?: string;
  colorScheme?: string;
  includedValues?: string[];
  excludedValues?: string[];
}

export interface WidgetFolderOverride {
  colSpan?: WidgetColSpan;
  visible?: boolean;
  customTitle?: string;
  customSubtitle?: string;
  order?: number;
  manualValue?: number;
}

export interface WidgetLayoutConfig {
  id: string;
  defaultTitle: string;
  customTitle?: string;
  defaultSubtitle?: string;
  customSubtitle?: string;
  colSpan: WidgetColSpan;
  order: number;
  visible: boolean;
  isCustom?: boolean;
  folderId?: string; // Specific folder ID or "all"
  hiddenFolderIds?: string[]; // Folder IDs where this widget is deleted/hidden
  folderOverrides?: Record<string, WidgetFolderOverride>; // Per-folder layout/title overrides
  customConfig?: CustomWidgetConfig;
}

export interface BuiltInChartPreset extends Partial<CustomWidgetConfig> {
  description?: string;
}

// Built-in presets mapping for existing charts so their logic is clearly displayed when editing
export const EXISTING_CHART_PRESETS: Record<string, BuiltInChartPreset> = {
  checkup_interest: {
    type: "pie",
    primaryColumn: "Interested in visiting ESIC hospital for free preventive check-up?",
    calculation: "group_by",
    colorScheme: "emerald",
    description: "Groups beneficiaries by their willingness to attend the free check-up camp (Interested, Not Interested, Others).",
  },
  reasons_nlp: {
    type: "doughnut",
    primaryColumn: "Reason for not availing",
    calculation: "group_by",
    filterRules: [
      {
        id: "f1",
        column: "Reason for not availing",
        operator: "excludes",
        value: "NA, N/A, -, No, None, Nil",
        selectedValues: ["NA", "N/A", "-", "No", "None", "Nil"],
      },
    ],
    colorScheme: "amber",
    description: "Categorical feedback distribution of beneficiaries not willing to avail the check-up, excluding blank/NA values.",
  },
  gender_ratio: {
    type: "pie",
    primaryColumn: "gender",
    calculation: "group_by",
    colorScheme: "rose",
    description: "Ratio of surveyed beneficiaries categorized by gender (IP vs IW).",
  },
  healthcare_expenses: {
    type: "bar",
    primaryColumn: "Annual out of pocket healthcare expenses",
    calculation: "group_by",
    colorScheme: "teal",
    description: "Distribution of self-reported out-of-pocket medical expenditure brackets.",
  },
  age_demographics: {
    type: "bar",
    primaryColumn: "age",
    calculation: "group_by",
    colorScheme: "violet",
    description: "Age distribution cohorts across all surveyed beneficiaries.",
  },
  previous_checkup: {
    type: "pie",
    primaryColumn: "Have you availed this preventive check-up before in ESIC Hospital?",
    calculation: "group_by",
    colorScheme: "blue",
    description: "Proportion of beneficiaries who previously underwent check-ups in ESIC hospitals.",
  },
  past_visit_reason: {
    type: "pie",
    primaryColumn: "Reason for visiting ESIC Dispensary/Hospital",
    calculation: "group_by",
    colorScheme: "blue",
    description: "Primary clinical or administrative justifications for dispensary attendance.",
  },
  daily_calling_trend: {
    type: "line",
    primaryColumn: "callDate",
    calculation: "group_by",
    colorScheme: "blue",
    description: "Day-by-day volume trajectory of calls conducted by telecallers.",
  },
  agent_performance: {
    type: "bar",
    primaryColumn: "agentName",
    calculation: "group_by",
    colorScheme: "blue",
    description: "Outreach volume and activity count across telecallers.",
  },
  hourly_call_patterns: {
    type: "bar",
    primaryColumn: "callDate",
    calculation: "group_by",
    colorScheme: "blue",
    description: "Hourly connectivity and call success volume throughout daytime calling windows.",
  },
  call_reattempts: {
    type: "bar",
    primaryColumn: "Beneficiary",
    calculation: "group_by",
    colorScheme: "blue",
    description: "Analysis of call attempts per unique beneficiary (1, 2, 3, and 4+ calls) with connection rates.",
  },
  weekly_calling_patterns: {
    type: "bar",
    primaryColumn: "callDate",
    calculation: "group_by",
    colorScheme: "blue",
    description: "Weekly Monday to Sunday calling metrics: Total Calls Attempted, Total Calls Connected, and Total Qualified Calls.",
  },
  agent_willingness_breakdown: {
    type: "bar",
    primaryColumn: "Would you be interested in visiting ESIC Hospital, Tinsukia for this free preventive check-up?",
    calculation: "group_by",
    colorScheme: "rose",
    description: "Agent-wise breakdown of outreach dispositions (Not Interested, Undecided, and Callback / Confirm Later).",
  },
};

export function getPresetForWidget(widgetId: string): BuiltInChartPreset | null {
  return EXISTING_CHART_PRESETS[widgetId] || null;
}

export const DEFAULT_ANALYTICS_LAYOUT: WidgetLayoutConfig[] = [
  {
    id: "funnel_kpi",
    defaultTitle: "Call Outreach & Funnel Intelligence",
    defaultSubtitle: "",
    colSpan: 12,
    order: 0,
    visible: true,
  },
  {
    id: "checkup_interest",
    defaultTitle: "Check-up Avail Interest",
    defaultSubtitle: "",
    colSpan: 6,
    order: 1,
    visible: true,
  },
  {
    id: "reasons_nlp",
    defaultTitle: "Reasons for Not Availing Check-up",
    defaultSubtitle: "",
    colSpan: 6,
    order: 2,
    visible: true,
  },
  {
    id: "gender_ratio",
    defaultTitle: "Gender Ratio (IP vs IW)",
    defaultSubtitle: "",
    colSpan: 6,
    order: 3,
    visible: true,
  },
  {
    id: "healthcare_expenses",
    defaultTitle: "Annual Healthcare Expenses",
    defaultSubtitle: "",
    colSpan: 6,
    order: 4,
    visible: true,
  },
  {
    id: "age_demographics",
    defaultTitle: "Beneficiary Age Demographics",
    defaultSubtitle: "",
    colSpan: 12,
    order: 5,
    visible: true,
  },
  {
    id: "previous_checkup",
    defaultTitle: "Previous Check-up Status",
    defaultSubtitle: "",
    colSpan: 6,
    order: 6,
    visible: true,
  },
  {
    id: "past_visit_reason",
    defaultTitle: "ESIC Visit Reason Analysis",
    defaultSubtitle: "",
    colSpan: 6,
    order: 7,
    visible: true,
  },
  {
    id: "daily_calling_trend",
    defaultTitle: "Daily Calling Volume Trajectory",
    defaultSubtitle: "",
    colSpan: 12,
    order: 8,
    visible: true,
  },
  {
    id: "agent_performance",
    defaultTitle: "Agent Performance Benchmarking",
    defaultSubtitle: "",
    colSpan: 12,
    order: 9,
    visible: true,
  },
  {
    id: "hourly_call_patterns",
    defaultTitle: "Hourly Call Connectivity & Response Pattern",
    defaultSubtitle: "",
    colSpan: 12,
    order: 10,
    visible: true,
  },
  {
    id: "call_reattempts",
    defaultTitle: "Call Re-attempt Distribution",
    defaultSubtitle: "",
    colSpan: 12,
    order: 11,
    visible: true,
  },
  {
    id: "weekly_calling_patterns",
    defaultTitle: "Weekly Calling Pattern",
    defaultSubtitle: "",
    colSpan: 12,
    order: 12,
    visible: true,
  },
  {
    id: "agent_willingness_breakdown",
    defaultTitle: "Agent-wise Non-Availing & Disposition Analysis",
    defaultSubtitle: "",
    colSpan: 12,
    order: 13,
    visible: true,
  },
];

const STORAGE_KEY_LAYOUT = "ekms_custom_analytics_layout_v16";
const STORAGE_KEY_EDITOR_TOGGLE = "ekms_layout_editor_mode_active";

let memoryLayoutCache: WidgetLayoutConfig[] | null = null;
let memoryEditorToggleCache: boolean | null = null;

export function getLayoutEditorEnabled(): boolean {
  if (memoryEditorToggleCache !== null) return memoryEditorToggleCache;
  if (typeof window === "undefined") return false;
  try {
    const val = localStorage.getItem(STORAGE_KEY_EDITOR_TOGGLE);
    const enabled = val === "true";
    memoryEditorToggleCache = enabled;
    return enabled;
  } catch {
    return false;
  }
}

export function setLayoutEditorEnabled(enabled: boolean): void {
  memoryEditorToggleCache = enabled;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY_EDITOR_TOGGLE, enabled ? "true" : "false");
      window.dispatchEvent(new CustomEvent("ekms_layout_editor_toggle_updated", { detail: enabled }));
    } catch {}
  }
}

const STORAGE_KEY_DASHBOARD_EDITOR_TOGGLE = "upccc_dashboard_editor_toggle_v1";
let memoryDashboardEditorCache: boolean | null = null;

export function getDashboardEditorEnabled(): boolean {
  if (memoryDashboardEditorCache !== null) return memoryDashboardEditorCache;
  if (typeof window === "undefined") return false;
  try {
    const val = localStorage.getItem(STORAGE_KEY_DASHBOARD_EDITOR_TOGGLE);
    const enabled = val === "true";
    memoryDashboardEditorCache = enabled;
    return enabled;
  } catch {
    return false;
  }
}

export function setDashboardEditorEnabled(enabled: boolean): void {
  memoryDashboardEditorCache = enabled;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY_DASHBOARD_EDITOR_TOGGLE, enabled ? "true" : "false");
      window.dispatchEvent(new CustomEvent("upccc_dashboard_editor_toggle_updated", { detail: enabled }));
    } catch {}
  }
}

export function getAnalyticsLayout(): WidgetLayoutConfig[] {
  if (memoryLayoutCache !== null && memoryLayoutCache.length > 0) {
    return memoryLayoutCache.filter((w) => w.id !== "campaign_outcomes");
  }

  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_LAYOUT);
      if (raw) {
        const parsed = (JSON.parse(raw) as WidgetLayoutConfig[]).filter((w) => w.id !== "campaign_outcomes");
        if (Array.isArray(parsed) && parsed.length > 0) {
          const existingIds = new Set(parsed.map((p) => p.id));
          const merged = [...parsed];
          DEFAULT_ANALYTICS_LAYOUT.forEach((def) => {
            if (!existingIds.has(def.id) && def.id !== "campaign_outcomes") {
              merged.push(def);
            }
          });
          merged.sort((a, b) => a.order - b.order);
          memoryLayoutCache = merged;
          return merged;
        }
      }
    } catch {}
  }

  memoryLayoutCache = [...DEFAULT_ANALYTICS_LAYOUT];
  return memoryLayoutCache;
}

async function revalidateAnalyticsLayoutOnline(): Promise<WidgetLayoutConfig[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, "app_settings", "analytics_layout"));
      if (snap.exists()) {
        const data = snap.data();
        if (data && Array.isArray(data.layout) && data.layout.length > 0) {
          const remoteLayout = (data.layout as WidgetLayoutConfig[]).filter((w) => w.id !== "campaign_outcomes");
          const existingIds = new Set(remoteLayout.map((p) => p.id));
          const merged = [...remoteLayout];
          DEFAULT_ANALYTICS_LAYOUT.forEach((def) => {
            if (!existingIds.has(def.id) && def.id !== "campaign_outcomes") {
              merged.push(def);
            }
          });
          merged.sort((a, b) => a.order - b.order);

          memoryLayoutCache = merged;
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem(STORAGE_KEY_LAYOUT, JSON.stringify(merged));
            } catch {}
          }
          return merged;
        }
      }
    } catch (err) {
      console.warn("[Layout Editor] Could not fetch remote layout from Firebase:", err);
    }
  }
  return getAnalyticsLayout();
}

export async function fetchAnalyticsLayout(forceRefresh: boolean = false): Promise<WidgetLayoutConfig[]> {
  if (!forceRefresh && memoryLayoutCache !== null && memoryLayoutCache.length > 0) {
    return memoryLayoutCache.filter((w) => w.id !== "campaign_outcomes");
  }

  // Instant local cache return (< 0.1ms)
  const local = getAnalyticsLayout();
  if (!forceRefresh && local.length > 0) {
    memoryLayoutCache = local;
    revalidateAnalyticsLayoutOnline().catch(() => {});
    return local;
  }

  return await revalidateAnalyticsLayoutOnline();
}

export function subscribeToAnalyticsLayout(onUpdate: (layout: WidgetLayoutConfig[]) => void): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    const unsub = onSnapshot(doc(db, "app_settings", "analytics_layout"), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data && Array.isArray(data.layout) && data.layout.length > 0) {
          const remoteLayout = (data.layout as WidgetLayoutConfig[]).filter((w) => w.id !== "campaign_outcomes");
          const existingIds = new Set(remoteLayout.map((p) => p.id));
          const merged = [...remoteLayout];
          DEFAULT_ANALYTICS_LAYOUT.forEach((def) => {
            if (!existingIds.has(def.id) && def.id !== "campaign_outcomes") merged.push(def);
          });
          merged.sort((a, b) => a.order - b.order);
          memoryLayoutCache = merged;
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem(STORAGE_KEY_LAYOUT, JSON.stringify(merged));
            } catch {}
          }
          onUpdate(merged);
        }
      }
    });
    return unsub;
  } catch {
    return () => {};
  }
}

export async function saveAnalyticsLayout(layout: WidgetLayoutConfig[]): Promise<void> {
  const normalized = layout.map((item, index) => ({
    ...item,
    order: index,
  }));

  memoryLayoutCache = normalized;

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY_LAYOUT, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent("ekms_layout_updated", { detail: normalized }));
    } catch {}
  }

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "app_settings", "analytics_layout"), {
        layout: sanitizeForFirestore(normalized),
        updatedAt: Date.now(),
      });
    } catch (e) {
      console.warn("[Layout Editor] Firebase save fallback:", e);
    }
  }
}

export async function resetAnalyticsLayout(): Promise<WidgetLayoutConfig[]> {
  const defaults = [...DEFAULT_ANALYTICS_LAYOUT];
  memoryLayoutCache = defaults;

  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(STORAGE_KEY_LAYOUT);
      window.dispatchEvent(new CustomEvent("ekms_layout_updated", { detail: defaults }));
    } catch {}
  }

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "app_settings", "analytics_layout"), {
        layout: sanitizeForFirestore(defaults),
        updatedAt: Date.now(),
      });
    } catch (e) {}
  }

  return defaults;
}

export interface KpiCardConfig {
  id: string;
  type:
    | "total_beneficiaries"
    | "calls_attempted"
    | "unique_calls_attempted"
    | "calls_connected"
    | "unique_calls_connected"
    | "qualified_calls"
    | "unique_qualified_calls"
    | "confirmed_bookings"
    | "unreached_beneficiaries"
    | "visited"
    | "checkup_interested"
    | "checkup_not_interested"
    | "avg_expense"
    | "avg_calling_per_day"
    | "custom";
  defaultTitle: string;
  customTitle?: string;
  defaultSubtitle?: string;
  customSubtitle?: string;
  visible: boolean;
  order: number;
  color?: string;
  manualValue?: number;
  folderId?: string;
  hiddenFolderIds?: string[];
  folderOverrides?: Record<string, WidgetFolderOverride>;
  customConfig?: CustomWidgetConfig;
}

export const DEFAULT_KPI_CARDS: KpiCardConfig[] = [
  {
    id: "kpi_total_beneficiaries",
    type: "total_beneficiaries",
    defaultTitle: "TOTAL IP / BENEFICIARIES",
    visible: true,
    order: 0,
    color: "from-indigo-600 to-purple-600 text-white",
  },
  {
    id: "kpi_unique_calls_attempted",
    type: "unique_calls_attempted",
    defaultTitle: "TOTAL IP REACHED",
    visible: true,
    order: 1,
    color: "from-emerald-600 to-teal-700 text-white",
  },
  {
    id: "kpi_unique_calls_connected",
    type: "unique_calls_connected",
    defaultTitle: "TOTAL IP CONNECTED",
    visible: true,
    order: 2,
    color: "from-green-600 to-emerald-700 text-white",
  },
  {
    id: "kpi_unique_qualified_calls",
    type: "unique_qualified_calls",
    defaultTitle: "TOTAL IP ANSWERED",
    visible: true,
    order: 3,
    color: "from-purple-600 to-pink-600 text-white",
  },
  {
    id: "kpi_calls_attempted",
    type: "calls_attempted",
    defaultTitle: "TOTAL CALLS ATTEMPTED (Repeat)",
    visible: true,
    order: 4,
    color: "from-blue-600 to-indigo-600 text-white",
  },
  {
    id: "kpi_calls_connected",
    type: "calls_connected",
    defaultTitle: "TOTAL CALLS CONNECTED (Repeat)",
    visible: true,
    order: 5,
    color: "from-sky-500 to-blue-500 text-white",
  },
  {
    id: "kpi_qualified_calls",
    type: "qualified_calls",
    defaultTitle: "TOTAL CALLS ANSWERED (Repeat)",
    visible: true,
    order: 6,
    color: "from-violet-600 to-purple-600 text-white",
  },
  {
    id: "kpi_checkup_interested",
    type: "checkup_interested",
    defaultTitle: "INTERESTED IN PREVENTIVE CHECK-UP",
    visible: true,
    order: 7,
    color: "from-teal-600 to-emerald-600 text-white",
  },
  {
    id: "kpi_checkup_not_interested",
    type: "checkup_not_interested",
    defaultTitle: "NOT INTERESTED",
    visible: true,
    order: 8,
    color: "from-rose-500 to-red-600 text-white",
  },
  {
    id: "kpi_confirmed_bookings",
    type: "confirmed_bookings",
    defaultTitle: "CONFIRMED BOOKINGS",
    visible: true,
    order: 9,
    color: "from-green-600 to-emerald-700 text-white",
  },
  {
    id: "kpi_visited",
    type: "visited",
    defaultTitle: "VISITED",
    visible: true,
    order: 10,
    color: "from-cyan-600 to-teal-600 text-white",
  },
  {
    id: "kpi_avg_calling_per_day",
    type: "avg_calling_per_day",
    defaultTitle: "AVERAGE CALLING PER DAY",
    visible: true,
    order: 11,
    color: "from-amber-500 to-orange-600 text-white",
  },
];

const BUILTIN_KPI_ORDER_MAP: Record<string, number> = {
  kpi_total_beneficiaries: 0,
  kpi_unique_calls_attempted: 1,
  kpi_unique_calls_connected: 2,
  kpi_unique_qualified_calls: 3,
  kpi_calls_attempted: 4,
  kpi_calls_connected: 5,
  kpi_qualified_calls: 6,
  kpi_checkup_interested: 7,
  kpi_checkup_not_interested: 8,
  kpi_confirmed_bookings: 9,
  kpi_visited: 10,
  kpi_avg_calling_per_day: 11,
};

export function normalizeKpiCardsList(cards: KpiCardConfig[]): KpiCardConfig[] {
  // 1. Find any legacy visited card to inherit manualValue / folderOverrides
  let legacyVisitedManualValue: number | undefined = undefined;
  let legacyVisitedOverrides: Record<string, WidgetFolderOverride> | undefined = undefined;
  let legacyHiddenFolderIds: string[] | undefined = undefined;

  const visitedCandidates = cards.filter(
    (c) =>
      c.type === "visited" ||
      c.id === "kpi_visited" ||
      c.id === "kpi_visited_camp" ||
      c.id.startsWith("kpi_visited_") ||
      c.id === "visited" ||
      c.id === "visited_camp" ||
      c.defaultTitle?.toUpperCase().includes("VISIT") ||
      c.customTitle?.toUpperCase().includes("VISIT")
  );

  for (const vc of visitedCandidates) {
    if (typeof vc.manualValue === "number" && vc.manualValue > 0) {
      legacyVisitedManualValue = vc.manualValue;
    }
    if (vc.folderOverrides && Object.keys(vc.folderOverrides).length > 0) {
      legacyVisitedOverrides = { ...(legacyVisitedOverrides || {}), ...vc.folderOverrides };
    }
    if (vc.hiddenFolderIds && vc.hiddenFolderIds.length > 0) {
      legacyHiddenFolderIds = Array.from(new Set([...(legacyHiddenFolderIds || []), ...vc.hiddenFolderIds]));
    }
  }

  // Filter out all old/duplicate visited cards and unreached cards
  const filteredCards = cards.filter((c) => {
    const isVisited =
      c.type === "visited" ||
      c.id === "kpi_visited" ||
      c.id === "kpi_visited_camp" ||
      c.id.startsWith("kpi_visited_") ||
      c.id === "visited" ||
      c.id === "visited_camp" ||
      c.defaultTitle?.toUpperCase().includes("VISIT") ||
      c.customTitle?.toUpperCase().includes("VISIT");
    const isUnreached =
      c.type === "unreached_beneficiaries" ||
      c.id === "kpi_unreached_beneficiaries" ||
      c.defaultTitle?.toUpperCase().includes("UNREACHED") ||
      c.customTitle?.toUpperCase().includes("UNREACHED");
    const isOldExpense =
      c.type === "avg_expense" ||
      c.id === "kpi_avg_expense" ||
      c.defaultTitle?.toUpperCase().includes("EXPENSE") ||
      c.customTitle?.toUpperCase().includes("EXPENSE");
    return !isVisited && !isUnreached && !isOldExpense;
  });

  // Re-map builtin cards and preserve any custom user cards & custom user ordering
  const merged: KpiCardConfig[] = filteredCards.map((c, idx) => {
    const defCard = DEFAULT_KPI_CARDS.find((d) => d.id === c.id);
    let title = c.customTitle;
    let defTitle = defCard?.defaultTitle || c.defaultTitle;

    // Apply Repeat titles to attempted, connected, and answered cards
    if (c.id === "kpi_calls_attempted" || c.type === "calls_attempted") {
      if (!title || title === "TOTAL CALLS ATTEMPTED") title = "TOTAL CALLS ATTEMPTED (Repeat)";
      defTitle = "TOTAL CALLS ATTEMPTED (Repeat)";
    } else if (c.id === "kpi_calls_connected" || c.type === "calls_connected") {
      if (!title || title === "TOTAL CALLS CONNECTED") title = "TOTAL CALLS CONNECTED (Repeat)";
      defTitle = "TOTAL CALLS CONNECTED (Repeat)";
    } else if (c.id === "kpi_qualified_calls" || c.type === "qualified_calls") {
      if (!title || title === "TOTAL CALLS ANSWERED" || title === "TOTAL QUALIFIED CALLS") title = "TOTAL CALLS ANSWERED (Repeat)";
      defTitle = "TOTAL CALLS ANSWERED (Repeat)";
    } else if (c.id === "kpi_checkup_interested" || c.type === "checkup_interested") {
      if (!title || title === "INTERESTED IN CHECK-UP") title = "INTERESTED IN PREVENTIVE CHECK-UP";
      defTitle = "INTERESTED IN PREVENTIVE CHECK-UP";
    } else if (c.id === "kpi_confirmed_bookings" || c.type === "confirmed_bookings") {
      if (!title || title.trim() === "") title = undefined;
      defTitle = "CONFIRMED BOOKINGS";
    }

    const isBuiltin = BUILTIN_KPI_ORDER_MAP[c.id] !== undefined;
    const assignedOrder = isBuiltin ? BUILTIN_KPI_ORDER_MAP[c.id] : (typeof c.order === "number" ? c.order : idx + 20);

    return {
      ...c,
      defaultTitle: defTitle,
      customTitle: title,
      order: assignedOrder,
      color: defCard?.color || c.color,
    };
  });

  const existingIds = new Set(merged.map((c) => c.id));

  // Add all default builtins if missing
  DEFAULT_KPI_CARDS.forEach((def) => {
    if (def.id === "kpi_visited") {
      const visitedCard: KpiCardConfig = {
        ...def,
        defaultTitle: "VISITED",
        customTitle: undefined,
        visible: true,
        order: 10,
        manualValue: legacyVisitedManualValue !== undefined ? legacyVisitedManualValue : def.manualValue,
        folderOverrides: legacyVisitedOverrides || def.folderOverrides,
        hiddenFolderIds: undefined, // Ensure visible in all folders by default
      };
      if (!existingIds.has("kpi_visited")) {
        merged.push(visitedCard);
      }
    } else if (!existingIds.has(def.id)) {
      merged.push({
        ...def,
        order: BUILTIN_KPI_ORDER_MAP[def.id] ?? 99,
        visible: true,
      });
    }
  });

  merged.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return merged.map((c, idx) => ({ ...c, order: idx }));
}

const STORAGE_KEY_KPI_CARDS = "ekms_kpi_cards_layout_v26";
let memoryKpiCache: KpiCardConfig[] | null = null;

export function getKpiCardsLayout(): KpiCardConfig[] {
  if (memoryKpiCache !== null && memoryKpiCache.length > 0) {
    return memoryKpiCache;
  }

  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_KPI_CARDS);
      if (raw) {
        const parsed = JSON.parse(raw) as KpiCardConfig[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const normalized = normalizeKpiCardsList(parsed);
          memoryKpiCache = normalized;
          return normalized;
        }
      }
    } catch {}
  }

  const defaults = normalizeKpiCardsList([...DEFAULT_KPI_CARDS]);
  memoryKpiCache = defaults;
  return defaults;
}

async function revalidateKpiCardsLayoutOnline(): Promise<KpiCardConfig[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, "app_settings", "kpi_cards_layout"));
      if (snap.exists()) {
        const data = snap.data();
        if (data && Array.isArray(data.cards) && data.cards.length > 0) {
          const remoteCards = data.cards as KpiCardConfig[];
          const normalized = normalizeKpiCardsList(remoteCards);
          memoryKpiCache = normalized;
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem(STORAGE_KEY_KPI_CARDS, JSON.stringify(normalized));
            } catch {}
          }
          return normalized;
        }
      }
    } catch (err) {
      console.warn("[Layout Editor] Could not fetch remote KPI cards from Firebase:", err);
    }
  }
  return getKpiCardsLayout();
}

export async function fetchKpiCardsLayout(forceRefresh: boolean = false): Promise<KpiCardConfig[]> {
  if (!forceRefresh && memoryKpiCache !== null && memoryKpiCache.length > 0) {
    return memoryKpiCache;
  }

  // Instant local cache return (< 0.1ms)
  const local = getKpiCardsLayout();
  if (!forceRefresh && local.length > 0) {
    memoryKpiCache = local;
    revalidateKpiCardsLayoutOnline().catch(() => {});
    return local;
  }

  return await revalidateKpiCardsLayoutOnline();
}

export function subscribeToKpiCardsLayout(onUpdate: (cards: KpiCardConfig[]) => void): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    const unsub = onSnapshot(doc(db, "app_settings", "kpi_cards_layout"), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data && Array.isArray(data.cards) && data.cards.length > 0) {
          const remoteCards = data.cards as KpiCardConfig[];
          const normalized = normalizeKpiCardsList(remoteCards);
          memoryKpiCache = normalized;
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem(STORAGE_KEY_KPI_CARDS, JSON.stringify(normalized));
            } catch {}
          }
          onUpdate(normalized);
        }
      }
    });
    return unsub;
  } catch {
    return () => {};
  }
}

export async function saveKpiCardsLayout(cards: KpiCardConfig[]): Promise<void> {
  const normalized = cards.map((c, idx) => ({ ...c, order: idx }));
  memoryKpiCache = normalized;

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY_KPI_CARDS, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent("ekms_kpi_cards_updated", { detail: normalized }));
    } catch {}
  }

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "app_settings", "kpi_cards_layout"), {
        cards: sanitizeForFirestore(normalized),
        updatedAt: Date.now(),
      });
    } catch (e) {
      console.warn("[Layout Editor] Firebase KPI save fallback:", e);
    }
  }
}

export async function resetKpiCardsLayout(): Promise<KpiCardConfig[]> {
  const defaults = [...DEFAULT_KPI_CARDS];
  memoryKpiCache = defaults;

  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(STORAGE_KEY_KPI_CARDS);
      window.dispatchEvent(new CustomEvent("ekms_kpi_cards_updated", { detail: defaults }));
    } catch {}
  }

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "app_settings", "kpi_cards_layout"), {
        cards: sanitizeForFirestore(defaults),
        updatedAt: Date.now(),
      });
    } catch (e) {}
  }

  return defaults;
}

export function getWidgetFormulaSummary(widget: WidgetLayoutConfig): string {
  if (widget.customConfig) {
    const cfg = widget.customConfig;
    let base = "";
    if (cfg.calculation === "group_by") base = `Group by [${cfg.primaryColumn}]`;
    else if (cfg.calculation === "unique_count") base = `Count Unique [${cfg.primaryColumn}]`;
    else if (cfg.calculation === "count") base = `Count Total Records`;
    else if (cfg.calculation === "sum") base = `Sum of [${cfg.primaryColumn}]`;
    else if (cfg.calculation === "avg") base = `Average of [${cfg.primaryColumn}]`;
    else base = `Aggregate [${cfg.primaryColumn}]`;

    if (cfg.filterRules && cfg.filterRules.length > 0) {
      const conds = cfg.filterRules
        .map((r) => {
          const col = r.column === "beneficiary" ? "Beneficiary Code" : r.column;
          const vals =
            r.selectedValues && r.selectedValues.length > 0
              ? r.selectedValues.slice(0, 2).join(", ") + (r.selectedValues.length > 2 ? "..." : "")
              : r.value || "*";
          if (r.operator === "not_empty") return `[${col}] != empty`;
          if (r.operator === "has_date") return `[${col}] has date`;
          if (r.operator === "not_in_list" || r.operator === "excludes") return `[${col}] NOT IN (${vals})`;
          return `[${col}] IN (${vals})`;
        })
        .join(" & ");
      return `${base} WHERE ${conds}`;
    }
    return base;
  }

  const preset = EXISTING_CHART_PRESETS[widget.id];
  if (preset?.description) return preset.description;
  if (preset?.primaryColumn) return `Group by [${preset.primaryColumn}]`;
  if (widget.id === "kpi_cards_grid") return "Calculates: Dialed, Connected, Interested, Slots, Completed & Costs";
  return "Standard Survey Metric";
}

/**
 * Helper to check if a widget belongs to the active folder selection (Active Charts).
 * - Default builtin charts (no specific folder scope) are available across folders unless hidden.
 * - Custom charts created inside a specific folder belong strictly to that folder.
 * - Deleting a chart in a folder hides it only for that specific folder.
 */
export function isWidgetMatchingFolder(
  widget: {
    folderId?: string;
    hiddenFolderIds?: string[];
    customConfig?: { folderScope?: string };
    folderOverrides?: Record<string, WidgetFolderOverride>;
    visible?: boolean;
  },
  activeFolderIds: string[],
  folders: { id: string; name: string }[] = []
): boolean {
  // If viewing a specific folder
  if (activeFolderIds.length > 0 && !activeFolderIds.includes("all")) {
    const activeIdSet = new Set(activeFolderIds);
    const activeNameSet = new Set(
      activeFolderIds
        .map((id) => folders.find((f) => f.id === id)?.name?.trim().toLowerCase())
        .filter(Boolean)
    );

    // If this widget was created specifically for a folder (folderId or folderScope), check if it matches the current active folder
    const scope = widget.folderId || widget.customConfig?.folderScope;
    if (scope && scope !== "all") {
      const matchesScope = activeIdSet.has(scope) || activeNameSet.has(scope.trim().toLowerCase());
      if (!matchesScope) {
        return false;
      }
    }

    // Check if this widget was explicitly hidden / deleted in the active folder
    if (widget.hiddenFolderIds && widget.hiddenFolderIds.length > 0) {
      const isHiddenInActive = widget.hiddenFolderIds.some(
        (hId) => activeIdSet.has(hId) || activeNameSet.has(hId.trim().toLowerCase())
      );
      if (isHiddenInActive) {
        return false;
      }
    }

    // Check per-folder visibility override
    if (widget.folderOverrides) {
      for (const folderId of activeFolderIds) {
        if (widget.folderOverrides[folderId]?.visible === false) {
          return false;
        }
      }
    }

    if (widget.visible === false && (!widget.folderOverrides || !activeFolderIds.some((fId) => widget.folderOverrides?.[fId]?.visible === true))) {
      return false;
    }

    return true;
  }

  // If viewing "all" folders:
  if (widget.hiddenFolderIds?.includes("all") || widget.visible === false) {
    return false;
  }

  // A chart added strictly for a specific folder should only show in that folder
  const scope = widget.folderId || widget.customConfig?.folderScope;
  if (scope && scope !== "all") {
    return false;
  }

  return true;
}

/**
 * Checks if a widget has been deleted/archived for a specific folder.
 */
export function isWidgetDeletedInFolder(
  widget: {
    folderId?: string;
    customConfig?: { folderScope?: string };
    hiddenFolderIds?: string[];
    folderOverrides?: Record<string, WidgetFolderOverride>;
    visible?: boolean;
  },
  activeFolderId: string,
  folders: { id: string; name: string }[] = []
): boolean {
  if (activeFolderId && activeFolderId !== "all") {
    const activeFolderObj = folders.find((f) => f.id === activeFolderId);
    const activeFolderName = activeFolderObj?.name?.trim().toLowerCase();

    // If the widget was created specifically for a different folder, it is not part of this folder
    const scope = widget.folderId || widget.customConfig?.folderScope;
    if (scope && scope !== "all") {
      const matchesScope = scope === activeFolderId || (activeFolderName && scope.trim().toLowerCase() === activeFolderName);
      if (!matchesScope) {
        return false;
      }
    }

    // Check if in hiddenFolderIds
    if (widget.hiddenFolderIds && widget.hiddenFolderIds.length > 0) {
      if (widget.hiddenFolderIds.includes(activeFolderId)) return true;
      if (activeFolderName && widget.hiddenFolderIds.some((h) => h.trim().toLowerCase() === activeFolderName)) {
        return true;
      }
    }

    // Check per-folder override
    if (widget.folderOverrides?.[activeFolderId]?.visible === false) {
      return true;
    }

    // Check if globally hidden and not explicitly enabled in this folder
    if (widget.visible === false && widget.folderOverrides?.[activeFolderId]?.visible !== true) {
      return true;
    }

    return false;
  }

  // "all" folders view:
  const scope = widget.folderId || widget.customConfig?.folderScope;
  if (scope && scope !== "all") {
    return false;
  }

  if (widget.visible === false || widget.hiddenFolderIds?.includes("all")) {
    return true;
  }

  return false;
}

/**
 * Resolves a widget's effective title, subtitle, colSpan, and visibility
 * for the currently active folder by applying any folder-specific overrides.
 */
export function getEffectiveWidgetForFolder(
  widget: WidgetLayoutConfig,
  activeFolderId?: string
): WidgetLayoutConfig {
  if (!activeFolderId || activeFolderId === "all" || !widget.folderOverrides) {
    return widget;
  }

  const override = widget.folderOverrides[activeFolderId];
  if (!override) return widget;

  return {
    ...widget,
    customTitle: override.customTitle !== undefined ? override.customTitle : widget.customTitle,
    customSubtitle: override.customSubtitle !== undefined ? override.customSubtitle : widget.customSubtitle,
    colSpan: override.colSpan !== undefined ? override.colSpan : widget.colSpan,
    visible: override.visible !== undefined ? override.visible : widget.visible,
    order: override.order !== undefined ? override.order : widget.order,
  };
}

