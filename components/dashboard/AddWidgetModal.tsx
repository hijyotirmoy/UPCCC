"use client";

import React, { useState, useEffect, useMemo } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord, SurveyFolder } from "@/lib/types";
import {
  WidgetLayoutConfig,
  WidgetColSpan,
  FilterRule,
  CustomWidgetConfig,
  EXISTING_CHART_PRESETS,
  getPresetForWidget,
} from "@/lib/dashboardLayout";
import {
  getRecordColumnValue,
} from "@/components/charts/CustomDynamicWidget";
import {
  X,
  Sparkles,
  Check,
  Calculator,
  Plus,
  Trash2,
  Filter,
  Search,
  Layers,
  CheckSquare,
  Square,
  Info,
} from "lucide-react";

interface AddWidgetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddWidget: (widget: WidgetLayoutConfig) => void;
  onUpdateWidget?: (widget: WidgetLayoutConfig) => void;
  records: BeneficiaryRecord[];
  folders: SurveyFolder[];
  editingWidget?: WidgetLayoutConfig | null;
  currentFolderId?: string;
}

// Extract distinct unique values and frequency counts for any column
export function getColumnDistinctValues(
  records: BeneficiaryRecord[],
  column: string,
  limit: number = 80
): { value: string; count: number }[] {
  if (!column) return [];
  const counts: Record<string, number> = {};

  records.forEach((r) => {
    const val = getRecordColumnValue(r, column).trim();
    if (val) {
      counts[val] = (counts[val] || 0) + 1;
    }
  });

  return Object.entries(counts)
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

// Subcomponent: Interactive Multi-Select Filter Rule Row
interface FilterRuleRowProps {
  rule: FilterRule;
  index: number;
  availableColumns: string[];
  records: BeneficiaryRecord[];
  onUpdate: (id: string, updates: Partial<FilterRule>) => void;
  onRemove: (id: string) => void;
}

const FilterRuleRow: React.FC<FilterRuleRowProps> = ({
  rule,
  index,
  availableColumns,
  records,
  onUpdate,
  onRemove,
}) => {
  const [valueSearch, setValueSearch] = useState("");

  // Extract all distinct values for this specific rule's column
  const distinctValues = useMemo(() => {
    return getColumnDistinctValues(records, rule.column, 60);
  }, [records, rule.column]);

  // Selected values array
  const selectedValues = useMemo(() => {
    if (Array.isArray(rule.selectedValues) && rule.selectedValues.length > 0) {
      return rule.selectedValues;
    }
    if (rule.value && rule.value.trim().length > 0) {
      return rule.value.split(",").map((s) => s.trim()).filter(Boolean);
    }
    return [];
  }, [rule.selectedValues, rule.value]);

  const toggleValue = (val: string) => {
    let next: string[];
    if (selectedValues.includes(val)) {
      next = selectedValues.filter((v) => v !== val);
    } else {
      next = [...selectedValues, val];
    }
    onUpdate(rule.id, {
      selectedValues: next,
      value: next.join(", "),
    });
  };

  const selectAll = () => {
    const allVals = distinctValues.map((d) => d.value);
    onUpdate(rule.id, {
      selectedValues: allVals,
      value: allVals.join(", "),
    });
  };

  const clearAll = () => {
    onUpdate(rule.id, {
      selectedValues: [],
      value: "",
    });
  };

  const filteredPills = distinctValues.filter((d) =>
    d.value.toLowerCase().includes(valueSearch.toLowerCase().trim())
  );

  const needsValues =
    rule.operator !== "not_empty" && rule.operator !== "has_date";

  return (
    <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5 transition-all">
      {/* Top Header: Step/Condition Label + Delete */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-indigo-950 text-[#065fd4] dark:text-indigo-400 font-mono font-bold text-[10px] flex items-center justify-center">
            {index + 1}
          </span>
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Condition #{index + 1}
          </span>
          {selectedValues.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-50 text-[#065fd4] dark:bg-indigo-950/60 dark:text-indigo-300">
              {selectedValues.length} selected
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onRemove(rule.id)}
          className="text-rose-500 hover:text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30"
          title="Remove condition"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Remove</span>
        </button>
      </div>

      {/* Select Column & Operator */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
            Column to Check:
          </label>
          <select
            value={rule.column}
            onChange={(e) => {
              onUpdate(rule.id, {
                column: e.target.value,
                selectedValues: [],
                value: "",
              });
            }}
            className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:border-[#065fd4] focus:outline-hidden truncate"
          >
            {availableColumns.map((col) => (
              <option key={col} value={col}>
                {col === "beneficiary" ? "Beneficiary Code" : col}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
            Matching Operator:
          </label>
          <select
            value={rule.operator}
            onChange={(e) =>
              onUpdate(rule.id, { operator: e.target.value as any })
            }
            className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:border-[#065fd4] focus:outline-hidden"
          >
            <option value="in_list">Is Any Of (Matches selected values)</option>
            <option value="not_in_list">Is None Of / Exclude (Filters out values)</option>
            <option value="equals">Exact Match</option>
            <option value="contains">Contains Text</option>
            <option value="not_empty">Has Any Answer / Not Empty</option>
            <option value="has_date">Has Valid Date Format</option>
          </select>
        </div>
      </div>

      {/* Distinct Column Values Selector Pills */}
      {needsValues && (
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
              Select Values in \"${rule.column === "beneficiary" ? "Beneficiary Code" : rule.column}\":
            </span>

            <div className="flex items-center gap-1.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={selectAll}
                className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={clearAll}
                className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-rose-600 dark:text-rose-400 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Quick Filter Search if column has many values */}
          {distinctValues.length > 5 && (
            <div className="relative">
              <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Filter values (e.g. Yes, No, NA, Closed)..."
                value={valueSearch}
                onChange={(e) => setValueSearch(e.target.value)}
                className="w-full pl-7 pr-3 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:border-[#065fd4]"
              />
            </div>
          )}

          {/* Value Pills Grid */}
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
            {filteredPills.map(({ value, count }) => {
              const isSelected = selectedValues.includes(value);
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => toggleValue(value)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono transition-all flex items-center gap-1.5 cursor-pointer border ${
                    isSelected
                      ? "bg-blue-600 border-blue-600 text-white font-bold shadow-2xs"
                      : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-blue-400 text-slate-800 dark:text-slate-200"
                  }`}
                  title={`${value} (${count.toLocaleString()} rows)`}
                >
                  {isSelected ? (
                    <CheckSquare className="w-3 h-3 shrink-0" />
                  ) : (
                    <Square className="w-3 h-3 text-slate-400 shrink-0" />
                  )}
                  <span className="truncate max-w-[140px]">{value}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                      isSelected
                        ? "bg-blue-700 text-white"
                        : "bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300"
                    }`}
                  >
                    {count.toLocaleString()}
                  </span>
                </button>
              );
            })}

            {filteredPills.length === 0 && (
              <p className="text-[11px] text-slate-400 italic py-1">
                No matching values found in this column.
              </p>
            )}
          </div>

          {/* Optional manual custom value fallback */}
          <div className="pt-1">
            <input
              type="text"
              placeholder="Or type custom comma-separated values (e.g. Yes, Callback Later)..."
              value={rule.value}
              onChange={(e) =>
                onUpdate(rule.id, {
                  value: e.target.value,
                  selectedValues: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              className="w-full px-2.5 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:border-[#065fd4]"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const AddWidgetModal: React.FC<AddWidgetModalProps> = ({
  isOpen,
  onClose,
  onAddWidget,
  onUpdateWidget,
  records,
  folders,
  editingWidget = null,
  currentFolderId = "all",
}) => {
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [chartType, setChartType] = useState<
    "kpi" | "bar" | "horizontal_bar" | "line" | "pie" | "doughnut" | "two_column_bar"
  >("pie");
  const [folderScope, setFolderScope] = useState<string>("all");
  const [colSpan, setColSpan] = useState<WidgetColSpan>(6);
  const [colorScheme, setColorScheme] = useState<string>("blue");

  // Primary Column & Calculation
  const [primaryColumn, setPrimaryColumn] = useState<string>("beneficiary");
  const [calculation, setCalculation] = useState<
    "unique_count" | "count" | "group_by" | "sum" | "avg"
  >("group_by");

  // Advanced Two-Column Cascading Drilldown
  const [twoColumnEnabled, setTwoColumnEnabled] = useState<boolean>(false);
  const [secondaryColumn, setSecondaryColumn] = useState<string>("");
  const [secondaryFilterValue, setSecondaryFilterValue] = useState<string>("");

  // KPI Mix-in & Chart Customization
  const [showKpiSummary, setShowKpiSummary] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<"desc" | "asc" | "alpha" | "original">("desc");
  const [maxCategories, setMaxCategories] = useState<number>(10);

  // Multi-rule Filter State
  const [filterRules, setFilterRules] = useState<FilterRule[]>([]);

  // Dynamic Column Discovery from available survey records (Strict Privacy: No phone/name)
  const availableColumns = useMemo(() => {
    const colSet = new Set<string>();
    colSet.add("beneficiary");
    colSet.add("agentName");
    colSet.add("callStatus");
    colSet.add("willingness");
    colSet.add("gender");
    colSet.add("age");
    colSet.add("preferredSlotDate");
    colSet.add("callDate");

    records.slice(0, 200).forEach((r) => {
      if (r.rawRow) {
        Object.keys(r.rawRow).forEach((k) => {
          const cleanK = (k || "").trim();
          const lower = cleanK.toLowerCase();
          // Exclude any privacy-sensitive phone or mobile column
          if (
            cleanK &&
            !lower.includes("phone") &&
            !lower.includes("mobile") &&
            !lower.includes("contact")
          ) {
            colSet.add(cleanK);
          }
        });
      }
    });

    return Array.from(colSet);
  }, [records]);

  // Distinct values for Primary Column (to assist drilldown value picking)
  const primaryDistinctValues = useMemo(() => {
    return getColumnDistinctValues(records, primaryColumn, 20);
  }, [records, primaryColumn]);

  // Detected Built-in Preset for current editing widget
  const builtInPreset = useMemo(() => {
    if (!editingWidget) return null;
    return getPresetForWidget(editingWidget.id);
  }, [editingWidget]);

  // Pre-populate fields when editing an existing widget
  useEffect(() => {
    if (editingWidget) {
      const preset = (EXISTING_CHART_PRESETS[editingWidget.id] || {}) as any;
      const cfg = (editingWidget.customConfig || {}) as any;

      setTitle(editingWidget.customTitle !== undefined ? editingWidget.customTitle : (editingWidget.defaultTitle || ""));
      setSubtitle(editingWidget.customSubtitle !== undefined ? editingWidget.customSubtitle : (editingWidget.defaultSubtitle || ""));
      setColSpan(editingWidget.colSpan || 6);

      const resolvedType = (cfg.type || preset.type || "pie") as any;
      setChartType(resolvedType || "pie");

      const resolvedCol =
        cfg.primaryColumn ||
        preset.primaryColumn ||
        (availableColumns.length > 0 ? availableColumns[0] : "beneficiary");
      setPrimaryColumn(resolvedCol);

      setCalculation(cfg.calculation || preset.calculation || "group_by");
      setColorScheme(cfg.colorScheme || preset.colorScheme || "blue");
      setFolderScope(
        cfg.folderScope ||
        editingWidget.folderId ||
        (currentFolderId && currentFolderId !== "all" ? currentFolderId : "all")
      );

      // Two-column and KPI mix-in states
      setTwoColumnEnabled(Boolean(cfg.twoColumnEnabled || preset.twoColumnEnabled));
      setSecondaryColumn(cfg.secondaryColumn || preset.secondaryColumn || "");
      setSecondaryFilterValue(cfg.secondaryFilterValue || preset.secondaryFilterValue || "");
      setShowKpiSummary(Boolean(cfg.showKpiSummary || preset.showKpiSummary));
      setSortBy(cfg.sortBy || preset.sortBy || "desc");
      setMaxCategories(cfg.maxCategories || preset.maxCategories || 10);

      if (cfg.filterRules && cfg.filterRules.length > 0) {
        setFilterRules(cfg.filterRules);
      } else if (preset.filterRules && preset.filterRules.length > 0) {
        setFilterRules(preset.filterRules);
      } else if (cfg.filterColumn) {
        setFilterRules([
          {
            id: "f_1",
            column: cfg.filterColumn,
            operator: cfg.filterCondition || "equals",
            value: cfg.filterValue || "",
          },
        ]);
      } else {
        setFilterRules([]);
      }
    } else {
      // Defaults for brand new widget
      setTitle("");
      setSubtitle("");
      setChartType("pie");
      setFolderScope(currentFolderId && currentFolderId !== "all" ? currentFolderId : "all");
      setColSpan(6);
      setColorScheme("blue");
      setPrimaryColumn(availableColumns[0] || "beneficiary");
      setCalculation("group_by");
      setTwoColumnEnabled(false);
      setSecondaryColumn(availableColumns[1] || "");
      setSecondaryFilterValue("No");
      setShowKpiSummary(false);
      setSortBy("desc");
      setMaxCategories(10);
      setFilterRules([]);
    }
  }, [editingWidget, availableColumns, isOpen, currentFolderId]);

  // Add a new filter rule row
  const handleAddFilterRule = () => {
    const newRule: FilterRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      column: availableColumns[0] || "beneficiary",
      operator: "in_list",
      value: "",
      selectedValues: [],
    };
    setFilterRules((prev) => [...prev, newRule]);
  };

  const handleRemoveFilterRule = (id: string) => {
    setFilterRules((prev) => prev.filter((r) => r.id !== id));
  };

  const handleUpdateRule = (id: string, updates: Partial<FilterRule>) => {
    setFilterRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...updates } : r))
    );
  };

  // Live Computed Preview Calculation (Supports 1-Column and 2-Column Cascading)
  const previewComputation = useMemo(() => {
    let pool = records.filter((r) => !r.isHidden);

    if (folderScope !== "all") {
      pool = pool.filter(
        (r) =>
          r.folderId === folderScope ||
          r.folderName?.toLowerCase() === folderScope.toLowerCase()
      );
    }

    // Apply all multi-column filter rules
    if (filterRules.length > 0) {
      pool = pool.filter((r) => {
        return filterRules.every((rule) => {
          if (!rule.column) return true;
          const cellVal = getRecordColumnValue(r, rule.column).trim();
          const cellValLower = cellVal.toLowerCase();

          const targetList: string[] = [];
          if (Array.isArray(rule.selectedValues) && rule.selectedValues.length > 0) {
            targetList.push(...rule.selectedValues.map((s) => s.trim().toLowerCase()));
          } else if (rule.value && rule.value.trim().length > 0) {
            targetList.push(
              ...rule.value
                .split(",")
                .map((s) => s.trim().toLowerCase())
                .filter(Boolean)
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
            return !targetList.some(
              (t) => cellValLower === t || (t.length > 1 && cellValLower.includes(t))
            );
          }

          if (rule.operator === "contains") {
            if (targetList.length === 0) return true;
            return targetList.some((t) => cellValLower.includes(t));
          }

          return true;
        });
      });
    }

    // ================= TWO-COLUMN CASCADING PREVIEW =================
    if (twoColumnEnabled && secondaryColumn) {
      const primaryCounts: Record<string, number> = {};
      pool.forEach((r) => {
        const pVal = getRecordColumnValue(r, primaryColumn).trim();
        if (pVal && pVal !== "-" && pVal.toLowerCase() !== "na") {
          primaryCounts[pVal] = (primaryCounts[pVal] || 0) + 1;
        }
      });

      let targetVal = secondaryFilterValue.trim().toLowerCase();
      if (!targetVal) {
        const found = Object.keys(primaryCounts).find(
          (k) => k.toLowerCase() === "no" || k.toLowerCase().startsWith("no") || k.toLowerCase() === "not interested"
        );
        targetVal = found ? found.toLowerCase() : (Object.keys(primaryCounts)[0] || "").toLowerCase();
      }

      const secondaryRecords = pool.filter((r) => {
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

      const totalSecondary = Object.values(secondaryCounts).reduce((a, b) => a + b, 0);

      let entries = Object.entries(secondaryCounts);
      if (sortBy === "desc") entries.sort((a, b) => b[1] - a[1]);
      else if (sortBy === "asc") entries.sort((a, b) => a[1] - b[1]);
      else if (sortBy === "alpha") entries.sort((a, b) => a[0].localeCompare(b[0]));

      const breakdown = entries.slice(0, maxCategories).map(([name, count]) => ({ name, count }));

      return {
        total: pool.length,
        secondaryTotal: totalSecondary,
        targetCount: secondaryRecords.length,
        targetVal,
        breakdown,
        isTwoColumn: true,
      };
    }

    // ================= SINGLE-COLUMN PREVIEW =================
    if (calculation === "unique_count") {
      const set = new Set<string>();
      pool.forEach((r) => {
        const v = getRecordColumnValue(r, primaryColumn);
        if (v && v !== "-" && v.toLowerCase() !== "na") {
          const cleaned = v.replace(/[^0-9a-zA-Z]/g, "").toLowerCase();
          if (cleaned.length > 0) set.add(cleaned);
        }
      });
      return { total: set.size, breakdown: [], isTwoColumn: false };
    }

    if (calculation === "count") {
      return { total: pool.length, breakdown: [], isTwoColumn: false };
    }

    if (calculation === "sum" || calculation === "avg") {
      let sum = 0;
      let count = 0;
      pool.forEach((r) => {
        const v = parseFloat(
          getRecordColumnValue(r, primaryColumn).replace(/[^0-9.-]/g, "")
        );
        if (!isNaN(v)) {
          sum += v;
          count++;
        }
      });
      const val = calculation === "sum" ? sum : count > 0 ? (sum / count).toFixed(1) : 0;
      return { total: val, breakdown: [], isTwoColumn: false };
    }

    // Group By Breakdown
    const counts: Record<string, number> = {};
    pool.forEach((r) => {
      const v = getRecordColumnValue(r, primaryColumn).trim();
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

    if (Object.keys(counts).length === 0 && pool.length > 0) {
      pool.forEach((r) => {
        const v = getRecordColumnValue(r, primaryColumn).trim() || "No Response";
        counts[v] = (counts[v] || 0) + 1;
      });
    }

    let entries = Object.entries(counts);
    if (sortBy === "desc") entries.sort((a, b) => b[1] - a[1]);
    else if (sortBy === "asc") entries.sort((a, b) => a[1] - b[1]);
    else if (sortBy === "alpha") entries.sort((a, b) => a[0].localeCompare(b[0]));

    const breakdown = entries.slice(0, maxCategories).map(([name, count]) => ({ name, count }));

    return { total: pool.length, breakdown, isTwoColumn: false };
  }, [
    records,
    folderScope,
    primaryColumn,
    calculation,
    filterRules,
    twoColumnEnabled,
    secondaryColumn,
    secondaryFilterValue,
    sortBy,
    maxCategories,
  ]);

  // Human-readable formula summary string
  const humanReadableFormula = useMemo(() => {
    let base = "";
    if (twoColumnEnabled && secondaryColumn) {
      base = `1st Count [${primaryColumn}] ➔ Filter "${secondaryFilterValue || "Target"}" ➔ 2nd Count Breakdown of [${secondaryColumn}]`;
    } else if (calculation === "group_by") {
      base = `Group by [${primaryColumn}]`;
    } else if (calculation === "unique_count") {
      base = `Unique Count of [${primaryColumn}]`;
    } else if (calculation === "count") {
      base = `Total Count of Records`;
    } else if (calculation === "sum") {
      base = `Sum of [${primaryColumn}]`;
    } else {
      base = `Average of [${primaryColumn}]`;
    }

    if (filterRules.length === 0) return base;

    const conditions = filterRules
      .map((r) => {
        const col = r.column === "beneficiary" ? "Beneficiary Code" : r.column;
        const vals =
          r.selectedValues && r.selectedValues.length > 0
            ? r.selectedValues.slice(0, 3).join(", ") +
              (r.selectedValues.length > 3 ? "..." : "")
            : r.value || "*";

        if (r.operator === "not_empty") return `[${col}] is not empty`;
        if (r.operator === "has_date") return `[${col}] has valid date`;
        if (r.operator === "not_in_list" || r.operator === "excludes") {
          return `[${col}] NOT IN (${vals})`;
        }
        return `[${col}] IN (${vals})`;
      })
      .join(" AND ");

    return `${base} WHERE ${conditions}`;
  }, [twoColumnEnabled, secondaryColumn, secondaryFilterValue, calculation, primaryColumn, filterRules]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    const widgetTitle =
      title.trim() ||
      (twoColumnEnabled && secondaryColumn
        ? `${secondaryColumn} (${secondaryFilterValue || "Breakdown"})`
        : calculation === "unique_count"
        ? `Unique ${primaryColumn}`
        : `Total ${primaryColumn}`);

    const customConfig: CustomWidgetConfig = {
      type: chartType,
      folderScope,
      primaryColumn,
      calculation,
      twoColumnEnabled,
      secondaryColumn: twoColumnEnabled ? secondaryColumn : undefined,
      secondaryFilterValue: twoColumnEnabled ? secondaryFilterValue : undefined,
      showKpiSummary,
      sortBy,
      maxCategories,
      filterRules: filterRules.length > 0 ? filterRules : undefined,
      colorScheme,
    };

    if (editingWidget) {
      const updatedWidget: WidgetLayoutConfig = {
        ...editingWidget,
        customTitle: widgetTitle,
        customSubtitle: subtitle.trim(),
        colSpan,
        isCustom: true,
        folderId: folderScope !== "all" ? folderScope : undefined,
        customConfig,
      };

      if (onUpdateWidget) {
        onUpdateWidget(updatedWidget);
      } else {
        onAddWidget(updatedWidget);
      }
    } else {
      const newWidget: WidgetLayoutConfig = {
        id: `custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        defaultTitle: widgetTitle,
        customTitle: widgetTitle,
        defaultSubtitle: subtitle.trim(),
        customSubtitle: subtitle.trim(),
        colSpan,
        order: 999,
        visible: true,
        isCustom: true,
        folderId: folderScope !== "all" ? folderScope : undefined,
        customConfig,
      };
      onAddWidget(newWidget);
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
      <GlassCard className="w-full max-w-3xl max-h-[92vh] overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-4 shadow-2xl border-slate-300 dark:border-slate-700 my-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-blue-100 dark:bg-indigo-950 text-[#065fd4] dark:text-indigo-400 shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {editingWidget
                  ? `Edit Formula & Logic: ${editingWidget.customTitle || editingWidget.defaultTitle}`
                  : "Add New Custom Formula Chart or KPI"}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                Advanced multi-column calculations, two-column cascading drilldowns, KPI mix-ins & full layout control.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Built-in Chart Formula Inspector Banner */}
        {builtInPreset && (
          <div className="p-3 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/40 dark:to-orange-950/40 border border-amber-200 dark:border-amber-800 flex items-start justify-between gap-3 animate-in fade-in">
            <div className="flex items-start gap-2 min-w-0">
              <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <span>Built-in Factory Chart:</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900/60">
                    {editingWidget?.id}
                  </span>
                </div>
                <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                  {builtInPreset.description ||
                    `Default formula aggregates column: "${builtInPreset.primaryColumn}"`}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Main Form */}
        <form onSubmit={handleSave} className="space-y-4">
          {/* Live Formula Summary Box */}
          <div className="p-3 rounded-2xl bg-blue-50/80 dark:bg-indigo-950/40 border border-blue-200 dark:border-indigo-800 flex items-start gap-2.5">
            <Layers className="w-4 h-4 text-[#065fd4] dark:text-indigo-400 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-bold text-[#065fd4] dark:text-indigo-400 uppercase tracking-wider block">
                Active Formula Pipeline:
              </span>
              <p className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 break-words mt-0.5">
                {humanReadableFormula}
              </p>
            </div>
          </div>

          {/* 1. Scope & Chart Format */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                Folder Scope & Visibility:
              </label>
              <select
                value={folderScope}
                onChange={(e) => setFolderScope(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4] truncate"
              >
                {currentFolderId && currentFolderId !== "all" && (
                  <option value={currentFolderId}>
                    📁 Current Folder: {folders.find((f) => f.id === currentFolderId)?.name || currentFolderId} (Show in this folder only)
                  </option>
                )}
                <option value="all">🌐 All Folders / Global (Show in all folders)</option>
                {folders
                  .filter((f) => f.id !== currentFolderId)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      📁 {f.name} (Show in this folder only)
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                Visualization Format:
              </label>
              <div className="grid grid-cols-5 gap-1">
                {[
                  { type: "pie" as const, label: "Pie/Donut" },
                  { type: "bar" as const, label: "Vert Bar" },
                  { type: "horizontal_bar" as const, label: "Horiz Bar" },
                  { type: "line" as const, label: "Line" },
                  { type: "kpi" as const, label: "KPI" },
                ].map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => {
                      setChartType(item.type);
                      if (item.type === "kpi" && calculation === "group_by") {
                        setCalculation("unique_count");
                      }
                    }}
                    className={`py-1.5 px-0.5 text-[10px] font-bold rounded-xl border text-center transition-all cursor-pointer ${
                      chartType === item.type ||
                      (item.type === "pie" && chartType === "doughnut")
                        ? "bg-[#065fd4] text-white border-[#065fd4] shadow-xs"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-400"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 2. Primary Column & Calculation Logic */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#065fd4]" />
              <span>Step 1: Primary Column & Calculation</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="min-w-0">
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Primary Column (Column 1):
                </label>
                <select
                  value={primaryColumn}
                  onChange={(e) => setPrimaryColumn(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4] truncate"
                >
                  {availableColumns.map((col) => (
                    <option key={col} value={col}>
                      {col === "beneficiary" ? "Beneficiary Code" : col}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Calculation / Aggregation:
                </label>
                <select
                  value={calculation}
                  onChange={(e) => setCalculation(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                >
                  <option value="group_by">Group By Categories (Chart Distribution)</option>
                  <option value="unique_count">Count Unique (Distinct Beneficiary Codes)</option>
                  <option value="count">Count Total Matching Rows</option>
                  <option value="sum">Sum Numeric Values</option>
                  <option value="avg">Average Numeric Values</option>
                </select>
              </div>
            </div>
          </div>

          {/* 3. Advanced Two-Column Cascading Drilldown */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-slate-50 to-indigo-50/30 dark:from-slate-900/60 dark:to-indigo-950/30 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-indigo-500" />
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Two-Column Cascading Breakdown Function
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = !twoColumnEnabled;
                  setTwoColumnEnabled(next);
                  if (next && !secondaryColumn) {
                    setSecondaryColumn(availableColumns.find((c) => c.toLowerCase().includes("reason")) || availableColumns[1] || "");
                  }
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                  twoColumnEnabled
                    ? "bg-indigo-600 border-indigo-600 text-white shadow-xs"
                    : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                }`}
              >
                {twoColumnEnabled ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                <span>{twoColumnEnabled ? "Two-Column Enabled" : "Enable Two-Column"}</span>
              </button>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              First counts Column 1 (e.g. Yes/No in <em>{primaryColumn}</em>), then filters by the target response (e.g. &quot;No&quot;) and charts the detailed sub-reasons from Column 2!
            </p>

            {twoColumnEnabled && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3 animate-in fade-in">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider mb-1">
                      Target Group in Column 1 to Drilldown:
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. No, Not Interested, Callback..."
                      value={secondaryFilterValue}
                      onChange={(e) => setSecondaryFilterValue(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-indigo-300 dark:border-indigo-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-indigo-600"
                    />

                    {/* Quick values picker */}
                    {primaryDistinctValues.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        <span className="text-[9px] text-slate-400 mr-1 self-center">Quick pick:</span>
                        {primaryDistinctValues.slice(0, 4).map((d) => (
                          <button
                            key={d.value}
                            type="button"
                            onClick={() => setSecondaryFilterValue(d.value)}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                              secondaryFilterValue.toLowerCase() === d.value.toLowerCase()
                                ? "bg-indigo-600 text-white border-indigo-600 font-bold"
                                : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400"
                            }`}
                          >
                            {d.value}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider mb-1">
                      Secondary Sub-Reason Column (Column 2):
                    </label>
                    <select
                      value={secondaryColumn}
                      onChange={(e) => setSecondaryColumn(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-indigo-300 dark:border-indigo-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-indigo-600 truncate"
                    >
                      {availableColumns
                        .filter((c) => c !== primaryColumn)
                        .map((col) => (
                          <option key={col} value={col}>
                            {col}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. Multi-Column Filter Condition Builder */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-1.5">
                <Filter className="w-4 h-4 text-[#065fd4]" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  Additional Filter Conditions ({filterRules.length})
                </span>
              </div>

              <button
                type="button"
                onClick={handleAddFilterRule}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-2xs flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Column Condition</span>
              </button>
            </div>

            {filterRules.length === 0 ? (
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-1">
                <p className="text-xs text-slate-600 dark:text-slate-400 font-semibold">
                  No filter conditions applied.
                </p>
                <p className="text-[11px] text-slate-400">
                  Click <strong>+ Add Column Condition</strong> to filter data by agent, gender, call status, or date.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filterRules.map((rule, idx) => (
                  <FilterRuleRow
                    key={rule.id}
                    rule={rule}
                    index={idx}
                    availableColumns={availableColumns}
                    records={records}
                    onUpdate={handleUpdateRule}
                    onRemove={handleRemoveFilterRule}
                  />
                ))}
              </div>
            )}
          </div>

          {/* 5. Customization Controls (KPI Mix-in, Sort, Max Limit, Title, Width) */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Chart Customization & KPI Mix-in</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* KPI Mix-in Switch */}
              <div className="flex flex-col justify-between p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Mini KPI Stat Cards:
                </label>
                <button
                  type="button"
                  onClick={() => setShowKpiSummary(!showKpiSummary)}
                  className={`w-full py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                    showKpiSummary || twoColumnEnabled
                      ? "bg-emerald-600 border-emerald-600 text-white shadow-2xs"
                      : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {showKpiSummary || twoColumnEnabled ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                  <span>{showKpiSummary || twoColumnEnabled ? "KPIs Included" : "Include Mini KPIs"}</span>
                </button>
              </div>

              {/* Sort By */}
              <div>
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Sort Categories By:
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                >
                  <option value="desc">Highest First (Descending)</option>
                  <option value="asc">Lowest First (Ascending)</option>
                  <option value="alpha">Alphabetical (A to Z)</option>
                </select>
              </div>

              {/* Max Categories */}
              <div>
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Max Categories Limit:
                </label>
                <select
                  value={maxCategories}
                  onChange={(e) => setMaxCategories(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                >
                  <option value={5}>Top 5 Categories</option>
                  <option value={8}>Top 8 Categories</option>
                  <option value={10}>Top 10 Categories</option>
                  <option value={15}>Top 15 Categories</option>
                  <option value={25}>All / Up to 25</option>
                </select>
              </div>
            </div>

            {/* Title & Subtitle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div>
                <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Card Title:
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Reason for Not Availing Check-up"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Subtitle Description (Optional):
                </label>
                <input
                  type="text"
                  placeholder="Leave blank if not needed..."
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                />
              </div>
            </div>

            {/* Width and Color */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Width Dimension:
                </label>
                <div className="grid grid-cols-4 gap-1 text-[10px] font-bold">
                  {[
                    { span: 4 as const, label: "1/3" },
                    { span: 6 as const, label: "1/2" },
                    { span: 8 as const, label: "2/3" },
                    { span: 12 as const, label: "Full" },
                  ].map((s) => (
                    <button
                      key={s.span}
                      type="button"
                      onClick={() => setColSpan(s.span)}
                      className={`py-1.5 rounded-lg border transition-all cursor-pointer ${
                        colSpan === s.span
                          ? "bg-[#065fd4] text-white border-[#065fd4] shadow-xs"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Accent Color:
                </label>
                <div className="flex items-center gap-2 pt-1">
                  {[
                    { id: "blue", bg: "bg-[#065fd4]" },
                    { id: "emerald", bg: "bg-emerald-500" },
                    { id: "violet", bg: "bg-purple-600" },
                    { id: "amber", bg: "bg-amber-500" },
                    { id: "rose", bg: "bg-rose-500" },
                    { id: "teal", bg: "bg-teal-500" },
                  ].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColorScheme(c.id)}
                      className={`w-5 h-5 rounded-full ${c.bg} transition-transform cursor-pointer ${
                        colorScheme === c.id
                          ? "scale-125 ring-2 ring-offset-2 ring-[#065fd4]"
                          : ""
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 6. Live Computed Preview Box */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-blue-50/70 to-indigo-50/70 dark:from-slate-900 dark:to-indigo-950/40 border border-blue-200 dark:border-blue-900/60 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-[#065fd4] dark:text-indigo-400 uppercase tracking-wider">
                  Live Calculation Output:
                </span>
                <div className="text-lg sm:text-xl font-extrabold font-mono text-slate-900 dark:text-white">
                  {previewComputation.isTwoColumn
                    ? `${previewComputation.secondaryTotal?.toLocaleString()} Sub-Reason Responses (${previewComputation.targetCount?.toLocaleString()} ${previewComputation.targetVal} leads)`
                    : `${previewComputation.total.toLocaleString()} Matching Records`}
                </div>
              </div>

              <span className="text-[11px] text-slate-500 font-mono font-bold px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {twoColumnEnabled ? "2-STAGE CASCADE" : calculation.replace("_", " ").toUpperCase()}
              </span>
            </div>

            {previewComputation.breakdown.length > 0 && (
              <div className="pt-2 border-t border-blue-200 dark:border-blue-900/60 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {previewComputation.breakdown.map((item) => (
                  <div
                    key={item.name}
                    className="p-1.5 rounded-xl bg-white/90 dark:bg-slate-800/90 border border-blue-100 dark:border-slate-700 text-xs flex items-center justify-between truncate shadow-2xs"
                  >
                    <span
                      className="truncate text-slate-700 dark:text-slate-300 font-semibold text-[11px] max-w-[120px]"
                      title={item.name}
                    >
                      {item.name}
                    </span>
                    <span className="font-mono font-bold text-[#065fd4] dark:text-indigo-400 ml-1 text-xs shrink-0">
                      {item.count.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Modal Actions */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>
                {editingWidget ? "Save Formula & Update Chart" : "Add Chart to Dashboard"}
              </span>
            </button>
          </div>
        </form>
      </GlassCard>
    </div>
  );
};
