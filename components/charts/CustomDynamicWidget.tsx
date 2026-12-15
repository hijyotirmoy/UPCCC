"use client";

import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LabelList,
} from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord, SurveyFolder } from "@/lib/types";
import { WidgetLayoutConfig, FilterRule } from "@/lib/dashboardLayout";
import { Sparkles, PieChart as PieIcon, Activity, HelpCircle } from "lucide-react";

// Custom tooltip matching ReasonsDoughnut.tsx that positions outside the doughnut ring
const CustomTooltip = ({ active, payload, coordinate, viewBox }: any) => {
  if (active && payload && payload.length) {
    const item = payload[0].payload;
    const cx = (viewBox?.width || 300) / 2;
    const cy = (viewBox?.height || 260) / 2;
    const x = coordinate?.x ?? cx;
    const y = coordinate?.y ?? cy;
    const dx = x - cx;
    const dy = y - cy;

    const transformX = dx < -20 ? "calc(-100% - 12px)" : dx > 20 ? "12px" : "-50%";
    const transformY = dy < -20 ? "calc(-100% - 10px)" : dy > 40 ? "-30%" : "-50%";

    return (
      <div
        style={{
          transform: `translate(${transformX}, ${transformY})`,
        }}
        className="bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 p-2.5 sm:p-3 rounded-xl shadow-2xl text-xs z-50 pointer-events-none transition-transform duration-75 whitespace-nowrap min-w-[140px]"
      >
        <p className="font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5 text-xs">
          <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs" style={{ backgroundColor: item.color }} />
          <span className="truncate max-w-[140px]">{item.name}</span>
        </p>
        <div className="space-y-0.5 font-mono text-[11px]">
          <div className="flex justify-between gap-3 text-slate-600 dark:text-slate-300">
            <span>Count:</span>
            <strong className="text-slate-900 dark:text-white font-bold">{item.value.toLocaleString("en-IN")}</strong>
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

interface CustomDynamicWidgetProps {
  widget: WidgetLayoutConfig;
  records: BeneficiaryRecord[];
  folders?: SurveyFolder[];
  headerAction?: React.ReactNode;
}

// Canonical multi-color palette identical to existing pie charts
const MULTI_PIE_COLORS = [
  "#10b981", // Emerald Green
  "#3b82f6", // Sky Blue
  "#f59e0b", // Amber Orange
  "#ef4444", // Crimson Red
  "#8b5cf6", // Violet Purple
  "#06b6d4", // Teal / Cyan
  "#ec4899", // Pink
  "#f97316", // Bright Orange
  "#6366f1", // Indigo
  "#14b8a6", // Sea Green
  "#a855f7", // Light Purple
  "#64748b", // Slate Grey
];

// Helper to extract cell value from record
export function getRecordColumnValue(r: BeneficiaryRecord, col: string): string {
  if (!col) return "";
  const cleanCol = col.trim().toLowerCase();

  // 1. Beneficiary Code extraction
  if (
    cleanCol === "beneficiary" ||
    cleanCol === "beneficiary code" ||
    cleanCol === "beneficiarycode" ||
    cleanCol === "id"
  ) {
    if (r.rawRow) {
      for (const [k, v] of Object.entries(r.rawRow)) {
        if (k.trim().toLowerCase() === "beneficiary" || k.trim().toLowerCase() === "beneficiary code") {
          const s = String(v || "").trim();
          if (s) return s;
        }
      }
      const entries = Object.entries(r.rawRow);
      if (entries.length > 0) {
        const firstVal = String(entries[0][1] || "").trim();
        if (firstVal && firstVal !== "-" && firstVal.toLowerCase() !== "na") return firstVal;
      }
    }
    return r.beneficiaryName || r.id || "";
  }

  // 2. Direct core fields
  if (cleanCol === "agentname" || cleanCol === "agent") return r.agentName || "";
  if (cleanCol === "callstatus") return r.callStatus || "";
  if (cleanCol === "calldate" || cleanCol === "date") return r.callDate || "";
  if (cleanCol === "gender") return r.gender || "";
  if (cleanCol === "age") return r.age ? String(r.age) : "";
  if (cleanCol === "willingness") return r.willingness || "";
  if (cleanCol === "preferredslotdate" || cleanCol === "booking date") return r.preferredSlotDate || "";

  // 3. Raw sheet row check (case-insensitive and trimmed)
  if (r.rawRow) {
    // Exact normalized match first
    for (const [k, v] of Object.entries(r.rawRow)) {
      if (k.trim().toLowerCase() === cleanCol) {
        return String(v ?? "").trim();
      }
    }
    // Partial substring match if column has punctuation differences (e.g. trailing question mark)
    for (const [k, v] of Object.entries(r.rawRow)) {
      const normK = k.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
      const normCol = cleanCol.replace(/[^a-z0-9]/g, "");
      if (normK === normCol || normK.includes(normCol) || normCol.includes(normK)) {
        return String(v ?? "").trim();
      }
    }
  }

  return "";
}

// Helper to evaluate a single filter rule against a record
function matchesFilterRule(r: BeneficiaryRecord, rule: FilterRule): boolean {
  if (!rule.column) return true;

  const cellVal = getRecordColumnValue(r, rule.column).trim();
  const cellValLower = cellVal.toLowerCase();

  // Combine selectedValues array with comma-separated rule.value
  const targetList: string[] = [];
  if (Array.isArray(rule.selectedValues) && rule.selectedValues.length > 0) {
    targetList.push(...rule.selectedValues.map((s) => s.trim().toLowerCase()));
  } else if (rule.value && rule.value.trim().length > 0) {
    targetList.push(
      ...rule.value
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length > 0)
    );
  }

  if (rule.operator === "not_empty") {
    return (
      cellValLower.length > 0 &&
      cellValLower !== "-" &&
      cellValLower !== "na" &&
      cellValLower !== "n/a" &&
      cellValLower !== "null" &&
      cellValLower !== "nil"
    );
  }

  if (rule.operator === "has_date") {
    return (
      cellValLower.length >= 4 &&
      cellValLower !== "-" &&
      cellValLower !== "na" &&
      cellValLower !== "no" &&
      (cellValLower.includes("-") ||
        cellValLower.includes("/") ||
        cellValLower.includes("202") ||
        cellValLower.includes("am") ||
        cellValLower.includes("pm"))
    );
  }

  if (rule.operator === "equals" || rule.operator === "in_list") {
    if (targetList.length === 0) return true;
    return targetList.some((t) => cellValLower === t || cellValLower.includes(t));
  }

  if (rule.operator === "not_in_list" || rule.operator === "excludes") {
    if (targetList.length === 0) return true;
    return !targetList.some((t) => cellValLower === t || (t.length > 1 && cellValLower.includes(t)));
  }

  if (rule.operator === "contains") {
    if (targetList.length === 0) return true;
    return targetList.some((t) => cellValLower.includes(t));
  }

  return true;
}

export const CustomDynamicWidget: React.FC<CustomDynamicWidgetProps> = React.memo(({ widget, records, headerAction }) => {
  const customConfig = widget.customConfig;
  const title = widget.customTitle !== undefined ? widget.customTitle : widget.defaultTitle;
  const subtitle = widget.customSubtitle !== undefined ? widget.customSubtitle : widget.defaultSubtitle;

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const activeRecords = useMemo(() => {
    let list = Array.isArray(records) ? records.filter((r) => r && !r.isHidden) : [];
    if (customConfig?.folderScope && customConfig.folderScope !== "all") {
      list = list.filter(
        (r) =>
          r.folderId === customConfig.folderScope ||
          r.folderName?.toLowerCase() === customConfig.folderScope?.toLowerCase()
      );
    }
    return list;
  }, [records, customConfig]);

  // Execute formula & data aggregation with multi-rule filter and two-column cascading support
  const calculatedData = useMemo(() => {
    if (!customConfig) return null;

    const {
      primaryColumn,
      calculation,
      filterRules,
      filterColumn,
      filterCondition,
      filterValue,
      twoColumnEnabled,
      secondaryColumn,
      secondaryFilterValue,
      sortBy = "desc",
      maxCategories = 10,
    } = customConfig;

    const rules: FilterRule[] = [];
    if (Array.isArray(filterRules) && filterRules.length > 0) {
      rules.push(...filterRules);
    } else if (filterColumn && filterCondition) {
      rules.push({
        id: "legacy_f1",
        column: filterColumn,
        operator: filterCondition as any,
        value: filterValue || "",
      });
    }

    let filtered = activeRecords;
    if (rules.length > 0) {
      filtered = activeRecords.filter((r) => rules.every((rule) => matchesFilterRule(r, rule)));
    }

    // ================= TWO-COLUMN CASCADING AGGREGATION =================
    // Example: Col 1 = "Check-up Avail Interest" (Counts Yes/No), Col 2 = "Reason for Not Availing" (Breaks down reasons for "No")
    if (twoColumnEnabled && secondaryColumn) {
      // Step 1: Count Primary Column Distribution
      const primaryCounts: Record<string, number> = {};
      filtered.forEach((r) => {
        const pVal = getRecordColumnValue(r, primaryColumn).trim();
        if (pVal && pVal !== "-" && pVal.toLowerCase() !== "na") {
          primaryCounts[pVal] = (primaryCounts[pVal] || 0) + 1;
        }
      });

      // Target filter value for secondary drilldown (e.g. "No" or most frequent category if not specified)
      let targetVal = secondaryFilterValue?.trim().toLowerCase() || "";
      if (!targetVal) {
        // Find top negative or top category
        const found = Object.keys(primaryCounts).find(
          (k) => k.toLowerCase() === "no" || k.toLowerCase().startsWith("no") || k.toLowerCase() === "not interested"
        );
        targetVal = found ? found.toLowerCase() : (Object.keys(primaryCounts)[0] || "").toLowerCase();
      }

      // Step 2: Filter records that match target primary value and aggregate secondary column
      const secondaryRecords = filtered.filter((r) => {
        const pVal = getRecordColumnValue(r, primaryColumn).trim().toLowerCase();
        if (!targetVal) return true;
        return pVal === targetVal || pVal.includes(targetVal) || targetVal.includes(pVal);
      });

      const secondaryCounts: Record<string, number> = {};
      secondaryRecords.forEach((r) => {
        const sVal = getRecordColumnValue(r, secondaryColumn).trim();
        const lower = sVal.toLowerCase();
        if (
          !sVal ||
          sVal === "-" ||
          lower === "na" ||
          lower === "n/a" ||
          lower === "null" ||
          lower === "nil" ||
          lower === "none" ||
          lower === "undefined" ||
          lower === "no"
        ) {
          return;
        }
        secondaryCounts[sVal] = (secondaryCounts[sVal] || 0) + 1;
      });

      const totalPrimary = filtered.length;
      const totalSecondary = Object.values(secondaryCounts).reduce((a, b) => a + b, 0);
      const targetGroupCount = secondaryRecords.length;

      let entries = Object.entries(secondaryCounts);
      if (sortBy === "desc") entries.sort((a, b) => b[1] - a[1]);
      else if (sortBy === "asc") entries.sort((a, b) => a[1] - b[1]);
      else if (sortBy === "alpha") entries.sort((a, b) => a[0].localeCompare(b[0]));

      const topLimit = maxCategories > 0 ? maxCategories : 10;
      const chartList = entries.slice(0, topLimit).map(([name, value], idx) => {
        const lower = name.trim().toLowerCase();
        let color = MULTI_PIE_COLORS[idx % MULTI_PIE_COLORS.length];
        if (lower.includes("distance") || lower.includes("far") || lower.includes("transport")) color = "#ef4444";
        else if (lower.includes("wage") || lower.includes("money") || lower.includes("cost") || lower.includes("financial")) color = "#f97316";
        else if (lower.includes("leave") || lower.includes("time") || lower.includes("busy") || lower.includes("work")) color = "#f59e0b";
        else if (lower.includes("private") || lower.includes("hospital") || lower.includes("clinic")) color = "#8b5cf6";
        else if (lower.includes("afraid") || lower.includes("fear") || lower.includes("family")) color = "#ec4899";

        return {
          name,
          value,
          percentage: totalSecondary > 0 ? ((value / totalSecondary) * 100).toFixed(1) : "0.0",
          color,
        };
      });

      const topCategory = chartList[0];

      return {
        chartList,
        totalRows: totalSecondary,
        kpiValue: undefined,
        twoColumnMeta: {
          primaryColumn,
          secondaryColumn,
          targetFilterValue: targetVal,
          totalLeads: totalPrimary,
          targetGroupCount,
          targetGroupShare: totalPrimary > 0 ? ((targetGroupCount / totalPrimary) * 100).toFixed(1) : "0.0",
          topSubReason: topCategory?.name || "N/A",
          topSubReasonShare: topCategory?.percentage || "0.0",
        },
      };
    }

    // ================= STANDARD SINGLE COLUMN CALCULATION =================
    if (calculation === "unique_count") {
      const set = new Set<string>();
      filtered.forEach((r) => {
        const v = getRecordColumnValue(r, primaryColumn);
        if (v && v !== "-" && v.toLowerCase() !== "na") {
          const cleaned = v.replace(/[^0-9a-zA-Z]/g, "").toLowerCase();
          if (cleaned.length > 0) set.add(cleaned);
        }
      });
      return { kpiValue: set.size, totalRows: filtered.length, chartList: [] };
    }

    if (calculation === "count") {
      return { kpiValue: filtered.length, totalRows: activeRecords.length, chartList: [] };
    }

    if (calculation === "sum" || calculation === "avg") {
      let sum = 0;
      let count = 0;
      filtered.forEach((r) => {
        const v = parseFloat(getRecordColumnValue(r, primaryColumn).replace(/[^0-9.-]/g, ""));
        if (!isNaN(v)) {
          sum += v;
          count++;
        }
      });
      const val = calculation === "sum" ? sum : count > 0 ? Math.round((sum / count) * 10) / 10 : 0;
      return { kpiValue: val, totalRows: filtered.length, chartList: [] };
    }

    // Group By logic
    const counts: Record<string, number> = {};
    filtered.forEach((r) => {
      let v = getRecordColumnValue(r, primaryColumn).trim();
      const lower = v.toLowerCase();
      if (
        !v ||
        v === "-" ||
        lower === "na" ||
        lower === "n/a" ||
        lower === "null" ||
        lower === "nil" ||
        lower === "none" ||
        lower === "undefined"
      ) {
        return;
      }
      counts[v] = (counts[v] || 0) + 1;
    });

    if (Object.keys(counts).length === 0 && filtered.length > 0) {
      filtered.forEach((r) => {
        let v = getRecordColumnValue(r, primaryColumn).trim() || "No Response";
        counts[v] = (counts[v] || 0) + 1;
      });
    }

    const totalValid = Object.values(counts).reduce((acc, c) => acc + c, 0);

    let entries = Object.entries(counts);
    if (sortBy === "desc") entries.sort((a, b) => b[1] - a[1]);
    else if (sortBy === "asc") entries.sort((a, b) => a[1] - b[1]);
    else if (sortBy === "alpha") entries.sort((a, b) => a[0].localeCompare(b[0]));

    const topLimit = maxCategories > 0 ? maxCategories : 10;
    const sorted = entries.slice(0, topLimit).map(([name, value], idx) => {
      const lower = name.trim().toLowerCase();
      let color = MULTI_PIE_COLORS[idx % MULTI_PIE_COLORS.length];

      if (
        lower === "no" ||
        lower.startsWith("no ") ||
        lower === "not availed" ||
        lower === "never" ||
        lower.startsWith("not ")
      ) {
        color = "#ef4444";
      } else if (lower.includes("yes") || lower.includes("within") || lower === "interested") {
        color = "#10b981";
      } else if (lower.includes("more than") || lower.includes("year") || lower === "callback later") {
        color = "#f59e0b";
      }

      return {
        name,
        value,
        percentage: totalValid > 0 ? ((value / totalValid) * 100).toFixed(1) : "0.0",
        color,
      };
    });

    const topCategory = sorted[0];

    return {
      chartList: sorted,
      totalRows: totalValid,
      kpiValue: undefined,
      twoColumnMeta: {
        primaryColumn,
        totalLeads: filtered.length,
        targetGroupCount: totalValid,
        targetGroupShare: filtered.length > 0 ? ((totalValid / filtered.length) * 100).toFixed(1) : "100.0",
        topSubReason: topCategory?.name || "N/A",
        topSubReasonShare: topCategory?.percentage || "0.0",
      },
    };
  }, [activeRecords, customConfig]);

  const isPieOrDoughnut = customConfig?.type === "pie" || customConfig?.type === "doughnut";
  const isHorizontalBar = customConfig?.type === "horizontal_bar";
  const showKpiSummary = customConfig?.showKpiSummary || customConfig?.twoColumnEnabled;
  const chartList = calculatedData?.chartList || [];
  const totalResponses = calculatedData?.totalRows ?? chartList.reduce((acc, c) => acc + c.value, 0);
  const meta = calculatedData?.twoColumnMeta;

  // Active hovered slice item
  const activeHoveredItem = hoveredIndex !== null && chartList[hoveredIndex] ? chartList[hoveredIndex] : null;

  // Render pure KPI Card
  if (customConfig?.type === "kpi" || (!customConfig && calculatedData?.kpiValue !== undefined)) {
    const val = calculatedData?.kpiValue ?? 0;
    const total = calculatedData?.totalRows ?? 1;
    const pct = total > 0 ? `${((val / total) * 100).toFixed(1)}%` : "—";

    return (
      <GlassCard className="p-4 sm:p-5 h-full flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="p-2.5 rounded-xl shadow-xs text-white bg-[#065fd4]">
              <Sparkles className="w-4 h-4" />
            </div>

            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-blue-50 text-[#065fd4] dark:bg-blue-950/60 dark:text-blue-300">
              {pct}
            </span>
          </div>

          <h3 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-tight line-clamp-2">
            {title}
          </h3>

          {subtitle && <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{subtitle}</p>}

          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight font-mono mt-2">
            {typeof val === "number" ? val.toLocaleString("en-IN") : val}
          </div>
        </div>
      </GlassCard>
    );
  }

  // Mini KPI summary strip to mix-in with charts
  const renderKpiSummaryStrip = () => {
    if (!showKpiSummary || !meta) return null;

    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 pb-2">
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
            Total Leads
          </span>
          <span className="text-sm font-extrabold font-mono text-slate-900 dark:text-white">
            {meta.totalLeads?.toLocaleString("en-IN") || totalResponses.toLocaleString("en-IN")}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
            {meta.targetFilterValue ? `Target: "${meta.targetFilterValue}"` : "Target Group"}
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-extrabold font-mono text-rose-600 dark:text-rose-400">
              {meta.targetGroupCount?.toLocaleString("en-IN")}
            </span>
            <span className="text-[10px] font-mono font-bold text-slate-500">
              ({meta.targetGroupShare}%)
            </span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 col-span-2 sm:col-span-2">
          <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
            Top Sub-Category / Reason
          </span>
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate max-w-[150px]" title={meta.topSubReason}>
              {meta.topSubReason}
            </span>
            <span className="text-xs font-mono font-bold text-[#065fd4] dark:text-blue-400 shrink-0">
              {meta.topSubReasonShare}%
            </span>
          </div>
        </div>
      </div>
    );
  };

  // ================= RENDER PIE / DOUGHNUT =================
  if (isPieOrDoughnut) {
    return (
      <GlassCard className="p-4 sm:p-5 h-full flex flex-col justify-between space-y-3 min-h-[480px]">
        {/* Header with Icon and Top Right Response Badge */}
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <PieIcon className="w-4 h-4 text-[#065fd4] dark:text-indigo-400" />
            <span>{title}</span>
          </h3>

          <div className="flex items-center gap-2 text-xs font-mono font-bold shrink-0">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 shrink-0">
              {totalResponses.toLocaleString("en-IN")} Responses
            </span>
            {headerAction}
          </div>
        </div>

        {subtitle && <p className="text-xs text-slate-500 -mt-1 line-clamp-1">{subtitle}</p>}

        {/* Optional Mixed KPI Summary Cards */}
        {renderKpiSummaryStrip()}

        {/* Big Centered Doughnut Chart with Number and Label inside */}
        <div className="h-60 sm:h-64 w-full relative flex items-center justify-center my-1">
          {chartList.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height="100%" debounce={80}>
                <PieChart style={{ outline: "none" }}>
                  <Tooltip
                    content={<CustomTooltip />}
                    offset={0}
                    allowEscapeViewBox={{ x: true, y: true }}
                    wrapperStyle={{ zIndex: 50, pointerEvents: "none" }}
                  />
                  <Pie
                    data={chartList}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={95}
                    paddingAngle={3}
                    dataKey="value"
                    style={{ outline: "none" }}
                    onMouseEnter={(_, index) => setHoveredIndex(index)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  >
                    {chartList.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.color}
                        stroke="#ffffff"
                        strokeWidth={2}
                        style={{ outline: "none" }}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>

              {/* Inside Center Hole: Total Responses or Hovered Slice Value */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none">
                {activeHoveredItem ? (
                  <div className="flex flex-col items-center justify-center text-center px-2 animate-in fade-in duration-100">
                    <span
                      className="text-2xl sm:text-3xl font-black font-mono leading-tight tracking-tight"
                      style={{ color: activeHoveredItem.color }}
                    >
                      {activeHoveredItem.value.toLocaleString("en-IN")}
                    </span>
                    <span className="text-xs font-extrabold font-mono mt-0.5" style={{ color: activeHoveredItem.color }}>
                      {activeHoveredItem.percentage}%
                    </span>
                    <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider truncate max-w-[110px] mt-0.5">
                      {activeHoveredItem.name}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center px-2 animate-in fade-in duration-100">
                    <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight font-mono leading-tight">
                      {totalResponses.toLocaleString("en-IN")}
                    </span>
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-0.5">
                      TOTAL RESPONSES
                    </span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="text-center py-10 text-slate-400 space-y-1">
              <HelpCircle className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-xs font-mono">No matching records found for this formula.</p>
            </div>
          )}
        </div>

        {/* Bottom Categories Legend: Pill-Sized Horizontal Badges */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          {chartList.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 transition-all text-[11px] sm:text-xs shadow-2xs"
            >
              <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs" style={{ backgroundColor: item.color }} />
              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[150px]">
                {item.name}
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-white px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] sm:text-[11px]">
                {item.value.toLocaleString("en-IN")}
              </span>
              <span className="font-mono font-bold text-[10px] sm:text-[11px]" style={{ color: item.color }}>
                {item.percentage}%
              </span>
            </div>
          ))}

          {chartList.length === 0 && (
            <div className="text-center py-2 text-slate-400 text-xs font-mono">No categories available.</div>
          )}
        </div>
      </GlassCard>
    );
  }

  // ================= RENDER HORIZONTAL BAR CHART =================
  if (isHorizontalBar) {
    return (
      <GlassCard className="p-4 sm:p-6 h-full flex flex-col justify-between space-y-3 min-h-[480px]">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#065fd4]" />
              <span>{title}</span>
            </h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 font-bold shrink-0">
              {totalResponses.toLocaleString("en-IN")} Responses
            </span>
            {headerAction}
          </div>
        </div>

        {/* Optional Mixed KPI Summary Cards */}
        {renderKpiSummaryStrip()}

        <div className="h-64 sm:h-72 w-full pt-2">
          {chartList.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400 font-mono">
              No matching data records found for this formula.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%" debounce={80}>
              <BarChart
                layout="vertical"
                data={chartList}
                margin={{ top: 10, right: 30, left: 10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#94a3b8" opacity={0.15} />
                <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#94a3b8" }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#475569", fontWeight: 600 }}
                  width={110}
                />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: "transparent" }} />
                <Bar dataKey="value" radius={[0, 6, 6, 0]} maxBarSize={28} isAnimationActive={true} animationDuration={1000}>
                  {chartList.map((entry, idx) => (
                    <Cell key={`cell-${idx}`} fill={entry.color || MULTI_PIE_COLORS[idx % MULTI_PIE_COLORS.length]} />
                  ))}
                  <LabelList dataKey="value" position="right" style={{ fill: "#64748b", fontSize: 10, fontWeight: 700 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </GlassCard>
    );
  }

  // ================= RENDER VERTICAL BAR OR LINE CHART =================
  return (
    <GlassCard className="p-4 sm:p-6 h-full flex flex-col justify-between space-y-3 min-h-[480px]">
      <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#065fd4]" />
            <span>{title}</span>
          </h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 font-bold shrink-0">
            {totalResponses.toLocaleString("en-IN")} Responses
          </span>
          {headerAction}
        </div>
      </div>

      {/* Optional Mixed KPI Summary Cards */}
      {renderKpiSummaryStrip()}

      <div className="h-64 sm:h-72 w-full pt-2">
        {chartList.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-400 font-mono">
            No matching data records found for this formula.
          </div>
        ) : customConfig?.type === "line" ? (
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <LineChart data={chartList} margin={{ top: 15, right: 15, left: -10, bottom: 25 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.15} />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#64748b" }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#94a3b8" }} />
              <Tooltip content={<CustomTooltip />} cursor={false} />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#065fd4"
                strokeWidth={3}
                dot={{ r: 4 }}
                isAnimationActive={true}
                animationDuration={1000}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <BarChart data={chartList} margin={{ top: 20, right: 20, left: -10, bottom: 25 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.15} />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#64748b" }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#94a3b8" }} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "transparent" }} />
              <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={50} isAnimationActive={true} animationDuration={1000}>
                {chartList.map((entry, idx) => (
                  <Cell key={`cell-${idx}`} fill={entry.color || MULTI_PIE_COLORS[idx % MULTI_PIE_COLORS.length]} />
                ))}
                <LabelList dataKey="value" position="top" style={{ fill: "#64748b", fontSize: 10, fontWeight: 700 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </GlassCard>
  );
});

CustomDynamicWidget.displayName = "CustomDynamicWidget";
