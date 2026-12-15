"use client";

import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  Cell,
  LabelList,
} from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord, SurveyFolder } from "@/lib/types";
import {
  CANONICAL_REASONS,
  normalizeReasonForNotAvailing,
} from "@/lib/dataNormalizer";
export {
  categorizeWillingnessFromColumn,
  extractRawWillingnessText,
  isNotInterestedRecord,
  isUndecidedRecord,
  isCallbackOrConfirmLaterRecord,
} from "./AgentWillingnessBreakdownBar";
import {
  Briefcase,
  Layers,
  Table as TableIcon,
  BarChart2,
  Search,
  ArrowUpDown,
  ShieldAlert,
  Award,
} from "lucide-react";

interface AgentReasonBreakdownBarProps {
  records: BeneficiaryRecord[];
  selectedFolderId?: string | string[];
  folders?: SurveyFolder[];
  customTitle?: string;
  customSubtitle?: string;
}

export type ReasonFilterMode =
  | "all"
  | "leave"
  | "others"
  | "long_distance"
  | "feeling_healthy"
  | "out_of_station"
  | "transportation";

export const REASON_SPECS = {
  leave: {
    key: "leave",
    label: "Cannot get leave",
    shortLabel: "Cannot get leave",
    color: "#f59e0b", // Amber Orange
  },
  others: {
    key: "others",
    label: "Other",
    shortLabel: "Other",
    color: "#64748b", // Slate Gray
  },
  long_distance: {
    key: "long_distance",
    label: "Long Distance",
    shortLabel: "Long Distance",
    color: "#3b82f6", // Royal Blue
  },
  feeling_healthy: {
    key: "feeling_healthy",
    label: "Feeling healthy / No need",
    shortLabel: "Feeling healthy",
    color: "#10b981", // Emerald Green
  },
  out_of_station: {
    key: "out_of_station",
    label: "Out of station / Migration",
    shortLabel: "Out of station",
    color: "#8b5cf6", // Purple
  },
  transportation: {
    key: "transportation",
    label: "Lack of transportation",
    shortLabel: "Transportation",
    color: "#06b6d4", // Cyan
  },
} as const;

/**
 * Cleanly extract agent name from record or raw Excel columns
 */
export function extractAgentName(r: BeneficiaryRecord): string {
  if (
    r.agentName &&
    r.agentName.trim() &&
    r.agentName !== "-" &&
    r.agentName.toLowerCase() !== "na" &&
    r.agentName.toLowerCase() !== "null" &&
    r.agentName.toLowerCase() !== "unassigned"
  ) {
    return r.agentName.trim();
  }

  if (r.rawRow && typeof r.rawRow === "object") {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase().replace(/['"“”]/g, "");
      if (
        cleanKey === "agent name" ||
        cleanKey === "agent" ||
        cleanKey === "telecaller name" ||
        cleanKey === "telecaller" ||
        cleanKey === "caller name" ||
        cleanKey === "caller" ||
        cleanKey === "user name" ||
        cleanKey === "counselor" ||
        cleanKey === "counsellor" ||
        cleanKey.includes("agent name")
      ) {
        const s = String(val !== undefined && val !== null ? val : "").trim();
        if (
          s &&
          s !== "-" &&
          s.toLowerCase() !== "na" &&
          s.toLowerCase() !== "null"
        ) {
          return s;
        }
      }
    }
  }

  return "Unassigned";
}

/**
 * Format agent short name cleanly (avoids "undefined" from single names or spaces)
 */
export function formatAgentShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && parts[1].length > 0) {
    return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
  }
  return parts[0] || fullName;
}

/**
 * Helper to extract raw reason text strictly from the Check-up Rejection column
 */
export function extractRawReasonText(r: BeneficiaryRecord): string {
  if (r.rawRow && typeof r.rawRow === "object") {
    let matchedColumnFound = false;

    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase().replace(/['"“”]/g, "");

      // Strictly skip any visit / hospital / dispensary / past / sub-category / agent columns
      if (
        cleanKey.includes("visit") ||
        cleanKey.includes("dispensary") ||
        cleanKey.includes("hospital") ||
        cleanKey.includes("past") ||
        cleanKey.includes("earlier") ||
        cleanKey.includes("previous") ||
        cleanKey.includes("sub") ||
        cleanKey.includes("agent")
      ) {
        continue;
      }

      if (
        cleanKey.includes("reason for not taking advantage") ||
        cleanKey.includes("if not interested, may i know the reason") ||
        cleanKey.includes("may i know the reason for not taking advantage") ||
        cleanKey.includes("reason for not availing") ||
        cleanKey.includes("not interested in availing") ||
        cleanKey.includes("why not interested") ||
        cleanKey.includes("rejection reason") ||
        cleanKey.includes("refusal reason") ||
        cleanKey.includes("drop reason") ||
        (cleanKey.includes("reason") &&
          (cleanKey.includes("check-up") ||
            cleanKey.includes("checkup") ||
            cleanKey.includes("advantage") ||
            cleanKey.includes("free") ||
            cleanKey.includes("not interested")))
      ) {
        matchedColumnFound = true;
        const str = String(val !== undefined && val !== null ? val : "").trim();
        if (str) return str;
      }
    }

    // If the check-up rejection column exists in rawRow and is empty, do not fall back to contaminated fields
    if (matchedColumnFound) {
      return "";
    }
  }

  // Fallback for manual records or records without rawRow
  return r.reasonForNotAvailing ? String(r.reasonForNotAvailing).trim() : "";
}

/**
 * Map raw text to one of the 6 canonical reason keys, or null if NA / invalid
 */
export function getCanonicalReasonCategory(
  r: BeneficiaryRecord
): keyof typeof REASON_SPECS | null {
  const rawText = extractRawReasonText(r);
  if (!rawText) return null;

  const norm = normalizeReasonForNotAvailing(rawText);
  if (!norm || norm === CANONICAL_REASONS.NONE) return null;

  if (norm === CANONICAL_REASONS.LEAVE_WORK) return "leave";
  if (norm === CANONICAL_REASONS.OTHER) return "others";
  if (norm === CANONICAL_REASONS.DISTANCE) return "long_distance";
  if (norm === CANONICAL_REASONS.HEALTH_IMPROVED) return "feeling_healthy";
  if (norm === CANONICAL_REASONS.OUT_OF_STATION) return "out_of_station";
  if (norm === CANONICAL_REASONS.TRANSPORTATION) return "transportation";

  return "others";
}

interface AgentReasonData {
  agentName: string;
  agentShortName: string;
  leave: number;
  others: number;
  long_distance: number;
  feeling_healthy: number;
  out_of_station: number;
  transportation: number;
  totalReasons: number;
}

// Custom Tooltip for Stacked and Single Bar charts
const CustomReasonTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data: AgentReasonData = payload[0]?.payload;
    if (!data) return null;

    return (
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 p-3.5 rounded-2xl shadow-xl text-xs z-50 min-w-[260px] space-y-2 animate-in fade-in zoom-in-95 duration-150 pointer-events-none">
        <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-800">
          <span className="font-bold text-slate-900 dark:text-white text-sm truncate">
            {data.agentName}
          </span>
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
            {data.totalReasons} Stated Reasons
          </span>
        </div>

        {/* Breakdown of 6 Canonical Stated Reasons */}
        <div className="space-y-1 font-mono text-[11px]">
          <div className="flex justify-between items-center text-amber-600 dark:text-amber-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-[#f59e0b]" />
              Cannot get leave:
            </span>
            <strong className="font-bold">
              {data.leave}{" "}
              <span className="text-[10px] opacity-75">
                (
                {data.totalReasons > 0
                  ? ((data.leave / data.totalReasons) * 100).toFixed(0)
                  : 0}
                %)
              </span>
            </strong>
          </div>

          <div className="flex justify-between items-center text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-[#64748b]" />
              Other:
            </span>
            <strong className="font-bold">
              {data.others}{" "}
              <span className="text-[10px] opacity-75">
                (
                {data.totalReasons > 0
                  ? ((data.others / data.totalReasons) * 100).toFixed(0)
                  : 0}
                %)
              </span>
            </strong>
          </div>

          <div className="flex justify-between items-center text-blue-600 dark:text-blue-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-[#3b82f6]" />
              Long Distance:
            </span>
            <strong className="font-bold">
              {data.long_distance}{" "}
              <span className="text-[10px] opacity-75">
                (
                {data.totalReasons > 0
                  ? ((data.long_distance / data.totalReasons) * 100).toFixed(0)
                  : 0}
                %)
              </span>
            </strong>
          </div>

          <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-[#10b981]" />
              Feeling healthy / No need:
            </span>
            <strong className="font-bold">
              {data.feeling_healthy}{" "}
              <span className="text-[10px] opacity-75">
                (
                {data.totalReasons > 0
                  ? ((data.feeling_healthy / data.totalReasons) * 100).toFixed(0)
                  : 0}
                %)
              </span>
            </strong>
          </div>

          <div className="flex justify-between items-center text-purple-600 dark:text-purple-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-[#8b5cf6]" />
              Out of station / Migration:
            </span>
            <strong className="font-bold">
              {data.out_of_station}{" "}
              <span className="text-[10px] opacity-75">
                (
                {data.totalReasons > 0
                  ? ((data.out_of_station / data.totalReasons) * 100).toFixed(0)
                  : 0}
                %)
              </span>
            </strong>
          </div>

          <div className="flex justify-between items-center text-cyan-600 dark:text-cyan-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-[#06b6d4]" />
              Lack of transportation:
            </span>
            <strong className="font-bold">
              {data.transportation}{" "}
              <span className="text-[10px] opacity-75">
                (
                {data.totalReasons > 0
                  ? ((data.transportation / data.totalReasons) * 100).toFixed(0)
                  : 0}
                %)
              </span>
            </strong>
          </div>

          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-slate-600 dark:text-slate-300 font-semibold text-[10px]">
            <span>Total Stated Reasons:</span>
            <strong className="font-bold text-slate-900 dark:text-white">
              {data.totalReasons}
            </strong>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

export const AgentReasonBreakdownBar: React.FC<AgentReasonBreakdownBarProps> =
  React.memo(({ records, customTitle, customSubtitle }) => {
    const [filterMode, setFilterMode] = useState<ReasonFilterMode>("all");
    const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
    const [viewMode, setViewMode] = useState<"chart" | "table">("chart");
    const [tableSearch, setTableSearch] = useState("");
    const [tableSortColumn, setTableSortColumn] = useState<string>("totalReasons");
    const [tableSortAsc, setTableSortAsc] = useState(false);
    const [isMobile, setIsMobile] = useState(false);

    React.useEffect(() => {
      const checkMobile = () => setIsMobile(window.innerWidth < 640);
      checkMobile();
      window.addEventListener("resize", checkMobile);
      return () => window.removeEventListener("resize", checkMobile);
    }, []);

    // Aggregate clean reason counts agent-wise
    const {
      agentDataList,
      totalStatedReasons,
      leaveTotal,
      othersTotal,
      distanceTotal,
      healthyTotal,
      outOfStationTotal,
      transportTotal,
      topAgent,
    } = useMemo(() => {
      const safeRecords = Array.isArray(records)
        ? records.filter((r) => r && !r.isHidden)
        : [];

      const agentMap = new Map<
        string,
        {
          leave: number;
          others: number;
          long_distance: number;
          feeling_healthy: number;
          out_of_station: number;
          transportation: number;
        }
      >();

      let reasonsSum = 0;
      let totalLeave = 0;
      let totalOthers = 0;
      let totalDistance = 0;
      let totalHealthy = 0;
      let totalOutOfStation = 0;
      let totalTransportation = 0;

      safeRecords.forEach((r) => {
        const reasonCat = getCanonicalReasonCategory(r);
        // Strictly only process records with a valid stated non-availing reason (eliminating NA/empty/dispositions)
        if (!reasonCat) return;

        const agent = extractAgentName(r);

        let entry = agentMap.get(agent);
        if (!entry) {
          entry = {
            leave: 0,
            others: 0,
            long_distance: 0,
            feeling_healthy: 0,
            out_of_station: 0,
            transportation: 0,
          };
          agentMap.set(agent, entry);
        }

        entry[reasonCat] += 1;
        reasonsSum += 1;
        if (reasonCat === "leave") totalLeave += 1;
        else if (reasonCat === "others") totalOthers += 1;
        else if (reasonCat === "long_distance") totalDistance += 1;
        else if (reasonCat === "feeling_healthy") totalHealthy += 1;
        else if (reasonCat === "out_of_station") totalOutOfStation += 1;
        else if (reasonCat === "transportation") totalTransportation += 1;
      });

      const list: AgentReasonData[] = Array.from(agentMap.entries())
        .map(([agentName, stats]) => {
          const shortName = formatAgentShortName(agentName);
          const totalReasons =
            stats.leave +
            stats.others +
            stats.long_distance +
            stats.feeling_healthy +
            stats.out_of_station +
            stats.transportation;

          return {
            agentName,
            agentShortName: shortName,
            leave: stats.leave,
            others: stats.others,
            long_distance: stats.long_distance,
            feeling_healthy: stats.feeling_healthy,
            out_of_station: stats.out_of_station,
            transportation: stats.transportation,
            totalReasons,
          };
        })
        .filter((item) => item.totalReasons > 0);

      const top = [...list].sort((a, b) => b.totalReasons - a.totalReasons)[0];

      return {
        agentDataList: list,
        totalStatedReasons: reasonsSum,
        leaveTotal: totalLeave,
        othersTotal: totalOthers,
        distanceTotal: totalDistance,
        healthyTotal: totalHealthy,
        outOfStationTotal: totalOutOfStation,
        transportTotal: totalTransportation,
        topAgent: top,
      };
    }, [records]);

    // Filter and Sort Data for Chart display
    const sortedChartData = useMemo(() => {
      const data = [...agentDataList];

      if (filterMode === "leave") {
        return data
          .filter((item) => item.leave > 0)
          .sort((a, b) => b.leave - a.leave);
      }
      if (filterMode === "others") {
        return data
          .filter((item) => item.others > 0)
          .sort((a, b) => b.others - a.others);
      }
      if (filterMode === "long_distance") {
        return data
          .filter((item) => item.long_distance > 0)
          .sort((a, b) => b.long_distance - a.long_distance);
      }
      if (filterMode === "feeling_healthy") {
        return data
          .filter((item) => item.feeling_healthy > 0)
          .sort((a, b) => b.feeling_healthy - a.feeling_healthy);
      }
      if (filterMode === "out_of_station") {
        return data
          .filter((item) => item.out_of_station > 0)
          .sort((a, b) => b.out_of_station - a.out_of_station);
      }
      if (filterMode === "transportation") {
        return data
          .filter((item) => item.transportation > 0)
          .sort((a, b) => b.transportation - a.transportation);
      }

      // Default: sort by Total Stated Reasons descending
      return data.sort((a, b) => b.totalReasons - a.totalReasons);
    }, [agentDataList, filterMode]);

    // Data for Agent Matrix Table View
    const sortedTableData = useMemo(() => {
      let data = [...agentDataList];
      if (tableSearch.trim()) {
        const q = tableSearch.trim().toLowerCase();
        data = data.filter((item) => item.agentName.toLowerCase().includes(q));
      }

      data.sort((a, b) => {
        let valA: any = (a as any)[tableSortColumn] ?? 0;
        let valB: any = (b as any)[tableSortColumn] ?? 0;
        if (typeof valA === "string") {
          return tableSortAsc
            ? valA.localeCompare(valB)
            : valB.localeCompare(valA);
        }
        return tableSortAsc ? valA - valB : valB - valA;
      });

      return data;
    }, [agentDataList, tableSearch, tableSortColumn, tableSortAsc]);

    const title = customTitle || "Agent-wise Rejection Reason Analysis";
    const subtitle = customSubtitle || "";

    const activeFilterColor =
      filterMode === "leave"
        ? REASON_SPECS.leave.color
        : filterMode === "others"
        ? REASON_SPECS.others.color
        : filterMode === "long_distance"
        ? REASON_SPECS.long_distance.color
        : filterMode === "feeling_healthy"
        ? REASON_SPECS.feeling_healthy.color
        : filterMode === "out_of_station"
        ? REASON_SPECS.out_of_station.color
        : filterMode === "transportation"
        ? REASON_SPECS.transportation.color
        : "#065fd4";

    return (
      <GlassCard className="p-4 sm:p-5 h-full flex flex-col justify-between space-y-4 min-h-[500px]">
        {/* Header & Filter Pills */}
        <div className="flex flex-col space-y-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
                  <Briefcase className="w-4 h-4" />
                </span>
                <span>{title}</span>
              </h3>
              {subtitle ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {subtitle}
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              {/* View Mode Toggle */}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                <button
                  onClick={() => setViewMode("chart")}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
                    viewMode === "chart"
                      ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                  title="Chart View"
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  <span>Chart</span>
                </button>
                <button
                  onClick={() => setViewMode("table")}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
                    viewMode === "table"
                      ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                  title="Agent Reasons Matrix Table"
                >
                  <TableIcon className="w-3.5 h-3.5" />
                  <span>Agent Matrix</span>
                </button>
              </div>

              <span className="px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900/60 shadow-2xs font-mono font-bold text-xs">
                {totalStatedReasons} Total Reasons
              </span>
            </div>
          </div>

          {/* Interactive Reason Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-[11px] font-semibold">
            <button
              onClick={() => {
                setFilterMode("all");
                setViewMode("chart");
              }}
              className={`px-2.5 py-1 rounded-lg transition-all shrink-0 flex items-center gap-1.5 ${
                filterMode === "all" && viewMode === "chart"
                  ? "bg-[#065fd4] text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <Layers className="w-3 h-3" />
              All Reasons (Stacked)
            </button>

            <button
              onClick={() => {
                setFilterMode("leave");
                setViewMode("chart");
              }}
              className={`px-2.5 py-1 rounded-lg transition-all shrink-0 flex items-center gap-1.5 ${
                filterMode === "leave" && viewMode === "chart"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#f59e0b]" />
              Cannot get leave ({leaveTotal})
            </button>

            <button
              onClick={() => {
                setFilterMode("others");
                setViewMode("chart");
              }}
              className={`px-2.5 py-1 rounded-lg transition-all shrink-0 flex items-center gap-1.5 ${
                filterMode === "others" && viewMode === "chart"
                  ? "bg-slate-700 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#64748b]" />
              Other ({othersTotal})
            </button>

            <button
              onClick={() => {
                setFilterMode("long_distance");
                setViewMode("chart");
              }}
              className={`px-2.5 py-1 rounded-lg transition-all shrink-0 flex items-center gap-1.5 ${
                filterMode === "long_distance" && viewMode === "chart"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#3b82f6]" />
              Long Distance ({distanceTotal})
            </button>

            <button
              onClick={() => {
                setFilterMode("feeling_healthy");
                setViewMode("chart");
              }}
              className={`px-2.5 py-1 rounded-lg transition-all shrink-0 flex items-center gap-1.5 ${
                filterMode === "feeling_healthy" && viewMode === "chart"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#10b981]" />
              Feeling healthy / No need ({healthyTotal})
            </button>

            <button
              onClick={() => {
                setFilterMode("out_of_station");
                setViewMode("chart");
              }}
              className={`px-2.5 py-1 rounded-lg transition-all shrink-0 flex items-center gap-1.5 ${
                filterMode === "out_of_station" && viewMode === "chart"
                  ? "bg-purple-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#8b5cf6]" />
              Out of station / Migration ({outOfStationTotal})
            </button>

            <button
              onClick={() => {
                setFilterMode("transportation");
                setViewMode("chart");
              }}
              className={`px-2.5 py-1 rounded-lg transition-all shrink-0 flex items-center gap-1.5 ${
                filterMode === "transportation" && viewMode === "chart"
                  ? "bg-cyan-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#06b6d4]" />
              Lack of transportation ({transportTotal})
            </button>
          </div>
        </div>

        {/* 6 KPI Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 sm:gap-2.5">
          <div className="p-2.5 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60 flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Briefcase className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider truncate">
                Cannot get leave
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-amber-600 dark:text-amber-400 font-mono">
                {leaveTotal}{" "}
                <span className="text-[10px] font-normal text-slate-400">
                  ({totalStatedReasons > 0 ? ((leaveTotal / totalStatedReasons) * 100).toFixed(1) : 0}%)
                </span>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider truncate">
                Other
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-slate-700 dark:text-slate-300 font-mono">
                {othersTotal}{" "}
                <span className="text-[10px] font-normal text-slate-400">
                  ({totalStatedReasons > 0 ? ((othersTotal / totalStatedReasons) * 100).toFixed(1) : 0}%)
                </span>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/60 flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <span className="w-3.5 h-3.5 rounded-full bg-blue-500 shrink-0" />
            </div>
            <div className="min-w-0">
              <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider truncate">
                Long Distance
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-blue-600 dark:text-blue-400 font-mono">
                {distanceTotal}{" "}
                <span className="text-[10px] font-normal text-slate-400">
                  ({totalStatedReasons > 0 ? ((distanceTotal / totalStatedReasons) * 100).toFixed(1) : 0}%)
                </span>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 shrink-0" />
            </div>
            <div className="min-w-0">
              <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider truncate">
                Feeling healthy
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                {healthyTotal}{" "}
                <span className="text-[10px] font-normal text-slate-400">
                  ({totalStatedReasons > 0 ? ((healthyTotal / totalStatedReasons) * 100).toFixed(1) : 0}%)
                </span>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-900/60 flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <span className="w-3.5 h-3.5 rounded-full bg-purple-500 shrink-0" />
            </div>
            <div className="min-w-0">
              <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider truncate">
                Out of station
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-purple-600 dark:text-purple-400 font-mono">
                {outOfStationTotal}{" "}
                <span className="text-[10px] font-normal text-slate-400">
                  ({totalStatedReasons > 0 ? ((outOfStationTotal / totalStatedReasons) * 100).toFixed(1) : 0}%)
                </span>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-cyan-50/50 dark:bg-cyan-950/20 border border-cyan-200 dark:border-cyan-900/60 flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-cyan-100 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
              <span className="w-3.5 h-3.5 rounded-full bg-cyan-500 shrink-0" />
            </div>
            <div className="min-w-0">
              <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider truncate">
                Transportation
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-cyan-600 dark:text-cyan-400 font-mono">
                {transportTotal}{" "}
                <span className="text-[10px] font-normal text-slate-400">
                  ({totalStatedReasons > 0 ? ((transportTotal / totalStatedReasons) * 100).toFixed(1) : 0}%)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* View Mode 1: Chart View: Horizontally scrollable on mobile (4-5 agents visible at a time), full width on desktop */}
        {viewMode === "chart" ? (
          <div className="w-full overflow-x-auto sm:overflow-x-visible custom-scrollbar select-none pt-1">
            {sortedChartData.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 text-xs">
                <ShieldAlert className="w-8 h-8 mb-2 opacity-40 text-amber-500" />
                <span>No non-availing reasons recorded for this filter.</span>
              </div>
            ) : (
              <div
                style={{
                  width: isMobile && sortedChartData.length > 4 ? `${Math.max(100, (sortedChartData.length / 4.5) * 100)}%` : "100%",
                  minWidth: isMobile && sortedChartData.length > 4 ? `${sortedChartData.length * 80}px` : "100%",
                }}
                className="h-[280px] sm:h-[340px]"
              >
                <ResponsiveContainer width="100%" height="100%" debounce={80}>
                  <BarChart
                    data={sortedChartData}
                    margin={{
                      top: 18,
                      right: 10,
                      left: isMobile ? -25 : -20,
                      bottom: 25,
                    }}
                    barCategoryGap="18%"
                    onMouseMove={(state: any) => {
                      if (state && state.activeTooltipIndex !== undefined) {
                        setHoveredIdx(state.activeTooltipIndex);
                      }
                    }}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      className="stroke-slate-200/70 dark:stroke-slate-800/70"
                    />
                    <XAxis
                      dataKey="agentShortName"
                      tickLine={false}
                      axisLine={false}
                      interval={0}
                      tick={{
                        fill: "#64748b",
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                      angle={-20}
                      textAnchor="end"
                      height={40}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{
                        fill: "#94a3b8",
                        fontSize: 10,
                        fontFamily: "monospace",
                      }}
                      allowDecimals={false}
                    />
                    <Tooltip
                      content={<CustomReasonTooltip />}
                      cursor={{
                        fill: "rgba(100, 116, 139, 0.08)",
                        radius: 8,
                      }}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      iconType="circle"
                      iconSize={8}
                      wrapperStyle={{
                        paddingBottom: "12px",
                        fontSize: "11px",
                        fontWeight: 600,
                      }}
                    />

                    {/* Render Stacked or Single Bars */}
                    {filterMode === "all" ? (
                      <>
                        <Bar
                          dataKey="leave"
                          name="Cannot get leave"
                          stackId="reasons"
                          fill={REASON_SPECS.leave.color}
                          radius={[0, 0, 0, 0]}
                        />
                        <Bar
                          dataKey="others"
                          name="Other"
                          stackId="reasons"
                          fill={REASON_SPECS.others.color}
                          radius={[0, 0, 0, 0]}
                        />
                        <Bar
                          dataKey="long_distance"
                          name="Long Distance"
                          stackId="reasons"
                          fill={REASON_SPECS.long_distance.color}
                          radius={[0, 0, 0, 0]}
                        />
                        <Bar
                          dataKey="feeling_healthy"
                          name="Feeling healthy / No need"
                          stackId="reasons"
                          fill={REASON_SPECS.feeling_healthy.color}
                          radius={[0, 0, 0, 0]}
                        />
                        <Bar
                          dataKey="out_of_station"
                          name="Out of station / Migration"
                          stackId="reasons"
                          fill={REASON_SPECS.out_of_station.color}
                          radius={[0, 0, 0, 0]}
                        />
                        <Bar
                          dataKey="transportation"
                          name="Lack of transportation"
                          stackId="reasons"
                          fill={REASON_SPECS.transportation.color}
                          radius={[4, 4, 0, 0]}
                        >
                          <LabelList
                            dataKey="totalReasons"
                            position="top"
                            offset={5}
                            style={{
                              fontSize: "10px",
                              fontFamily: "monospace",
                              fontWeight: "bold",
                              fill: "#64748b",
                            }}
                          />
                        </Bar>
                      </>
                    ) : (
                      <Bar
                        dataKey={filterMode}
                        name={REASON_SPECS[filterMode].label}
                        fill={activeFilterColor}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={45}
                      >
                        <LabelList
                          dataKey={filterMode}
                          position="top"
                          offset={5}
                          style={{
                            fontSize: "11px",
                            fontFamily: "monospace",
                            fontWeight: "bold",
                            fill: activeFilterColor,
                          }}
                        />
                        {sortedChartData.map((_, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={activeFilterColor}
                            opacity={
                              hoveredIdx === null || hoveredIdx === index
                                ? 1
                                : 0.4
                            }
                          />
                        ))}
                      </Bar>
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        ) : (
          /* View Mode 2: Agent Matrix Table */
          <div className="space-y-3 animate-in fade-in duration-200">
            {/* Search Input */}
            <div className="flex items-center justify-between gap-3">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search agent name..."
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                />
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                Showing {sortedTableData.length} of {agentDataList.length} agents
              </span>
            </div>

            {/* Matrix Table */}
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50/80 dark:bg-slate-900/80 text-[11px] font-bold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 select-none">
                  <tr>
                    <th
                      className="py-2.5 px-3 cursor-pointer hover:text-blue-600"
                      onClick={() => {
                        if (tableSortColumn === "agentName") {
                          setTableSortAsc(!tableSortAsc);
                        } else {
                          setTableSortColumn("agentName");
                          setTableSortAsc(true);
                        }
                      }}
                    >
                      <div className="flex items-center gap-1">
                        <span>Agent Name</span>
                        <ArrowUpDown className="w-3 h-3 opacity-50" />
                      </div>
                    </th>
                    <th
                      className="py-2.5 px-2.5 text-center cursor-pointer hover:text-amber-600 text-amber-600 dark:text-amber-400"
                      onClick={() => {
                        if (tableSortColumn === "leave") {
                          setTableSortAsc(!tableSortAsc);
                        } else {
                          setTableSortColumn("leave");
                          setTableSortAsc(false);
                        }
                      }}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Cannot get leave</span>
                        <ArrowUpDown className="w-3 h-3 opacity-50" />
                      </div>
                    </th>
                    <th
                      className="py-2.5 px-2.5 text-center cursor-pointer hover:text-slate-700 text-slate-600 dark:text-slate-300"
                      onClick={() => {
                        if (tableSortColumn === "others") {
                          setTableSortAsc(!tableSortAsc);
                        } else {
                          setTableSortColumn("others");
                          setTableSortAsc(false);
                        }
                      }}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Other</span>
                        <ArrowUpDown className="w-3 h-3 opacity-50" />
                      </div>
                    </th>
                    <th
                      className="py-2.5 px-2.5 text-center cursor-pointer hover:text-blue-600 text-blue-600 dark:text-blue-400"
                      onClick={() => {
                        if (tableSortColumn === "long_distance") {
                          setTableSortAsc(!tableSortAsc);
                        } else {
                          setTableSortColumn("long_distance");
                          setTableSortAsc(false);
                        }
                      }}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Long Distance</span>
                        <ArrowUpDown className="w-3 h-3 opacity-50" />
                      </div>
                    </th>
                    <th
                      className="py-2.5 px-2.5 text-center cursor-pointer hover:text-emerald-600 text-emerald-600 dark:text-emerald-400"
                      onClick={() => {
                        if (tableSortColumn === "feeling_healthy") {
                          setTableSortAsc(!tableSortAsc);
                        } else {
                          setTableSortColumn("feeling_healthy");
                          setTableSortAsc(false);
                        }
                      }}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Feeling healthy</span>
                        <ArrowUpDown className="w-3 h-3 opacity-50" />
                      </div>
                    </th>
                    <th
                      className="py-2.5 px-2.5 text-center cursor-pointer hover:text-purple-600 text-purple-600 dark:text-purple-400"
                      onClick={() => {
                        if (tableSortColumn === "out_of_station") {
                          setTableSortAsc(!tableSortAsc);
                        } else {
                          setTableSortColumn("out_of_station");
                          setTableSortAsc(false);
                        }
                      }}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Out of station</span>
                        <ArrowUpDown className="w-3 h-3 opacity-50" />
                      </div>
                    </th>
                    <th
                      className="py-2.5 px-2.5 text-center cursor-pointer hover:text-cyan-600 text-cyan-600 dark:text-cyan-400"
                      onClick={() => {
                        if (tableSortColumn === "transportation") {
                          setTableSortAsc(!tableSortAsc);
                        } else {
                          setTableSortColumn("transportation");
                          setTableSortAsc(false);
                        }
                      }}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Transportation</span>
                        <ArrowUpDown className="w-3 h-3 opacity-50" />
                      </div>
                    </th>
                    <th
                      className="py-2.5 px-3 text-right cursor-pointer hover:text-slate-900 font-extrabold"
                      onClick={() => {
                        if (tableSortColumn === "totalReasons") {
                          setTableSortAsc(!tableSortAsc);
                        } else {
                          setTableSortColumn("totalReasons");
                          setTableSortAsc(false);
                        }
                      }}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Total Stated Reasons</span>
                        <ArrowUpDown className="w-3 h-3 opacity-50" />
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono text-[11px]">
                  {sortedTableData.map((agent, i) => (
                    <tr
                      key={agent.agentName}
                      className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors ${
                        i % 2 === 0 ? "bg-white dark:bg-slate-900/40" : ""
                      }`}
                    >
                      <td className="py-2 px-3 font-sans font-semibold text-slate-800 dark:text-slate-200">
                        {agent.agentName}
                      </td>
                      <td className="py-2 px-2.5 text-center text-amber-600 dark:text-amber-400">
                        {agent.leave || "-"}
                      </td>
                      <td className="py-2 px-2.5 text-center text-slate-600 dark:text-slate-400">
                        {agent.others || "-"}
                      </td>
                      <td className="py-2 px-2.5 text-center text-blue-600 dark:text-blue-400">
                        {agent.long_distance || "-"}
                      </td>
                      <td className="py-2 px-2.5 text-center text-emerald-600 dark:text-emerald-400">
                        {agent.feeling_healthy || "-"}
                      </td>
                      <td className="py-2 px-2.5 text-center text-purple-600 dark:text-purple-400">
                        {agent.out_of_station || "-"}
                      </td>
                      <td className="py-2 px-2.5 text-center text-cyan-600 dark:text-cyan-400">
                        {agent.transportation || "-"}
                      </td>
                      <td className="py-2 px-3 text-right font-extrabold text-slate-900 dark:text-white">
                        {agent.totalReasons}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-100/80 dark:bg-slate-800/80 font-mono text-[11px] font-bold border-t-2 border-slate-200 dark:border-slate-700">
                  <tr>
                    <td className="py-2.5 px-3 font-sans">
                      All Agents Combined ({sortedTableData.length})
                    </td>
                    <td className="py-2.5 px-2.5 text-center text-amber-600 dark:text-amber-400">
                      {leaveTotal}
                    </td>
                    <td className="py-2.5 px-2.5 text-center text-slate-600 dark:text-slate-400">
                      {othersTotal}
                    </td>
                    <td className="py-2.5 px-2.5 text-center text-blue-600 dark:text-blue-400">
                      {distanceTotal}
                    </td>
                    <td className="py-2.5 px-2.5 text-center text-emerald-600 dark:text-emerald-400">
                      {healthyTotal}
                    </td>
                    <td className="py-2.5 px-2.5 text-center text-purple-600 dark:text-purple-400">
                      {outOfStationTotal}
                    </td>
                    <td className="py-2.5 px-2.5 text-center text-cyan-600 dark:text-cyan-400">
                      {transportTotal}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-900 dark:text-white font-extrabold text-xs">
                      {totalStatedReasons}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* Footer Insight Banner */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>
              {topAgent ? (
                <>
                  <strong className="text-slate-800 dark:text-slate-200 font-bold">
                    {topAgent.agentName}
                  </strong>{" "}
                  recorded the highest non-availing reasons with{" "}
                  <strong className="text-amber-600 dark:text-amber-400 font-bold">
                    {topAgent.totalReasons} leads
                  </strong>{" "}
                  (Top Reason: Cannot get leave — {topAgent.leave} leads).
                </>
              ) : (
                "No barrier reasons recorded."
              )}
            </span>
          </div>

          <span className="text-[10px] font-mono text-slate-400">
            {totalStatedReasons} Total Reasons
          </span>
        </div>
      </GlassCard>
    );
  });

AgentReasonBreakdownBar.displayName = "AgentReasonBreakdownBar";
