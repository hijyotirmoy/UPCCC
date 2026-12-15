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
  ShieldAlert,
  PhoneForwarded,
  HelpCircle as QuestionIcon,
  Table as TableIcon,
  BarChart2,
  Search,
  ArrowUpDown,
  Award,
  Layers,
  HelpCircle,
  PhoneOff,
} from "lucide-react";

interface AgentWillingnessBreakdownBarProps {
  records: BeneficiaryRecord[];
  selectedFolderId?: string | string[];
  folders?: SurveyFolder[];
  customTitle?: string;
  customSubtitle?: string;
  headerAction?: React.ReactNode;
}

export type WillingnessFilterMode =
  | "all"
  | "not_interested"
  | "undecided"
  | "callback_confirm";

const agentNameCache = new WeakMap<BeneficiaryRecord, string>();
const willingnessTextCache = new WeakMap<BeneficiaryRecord, string>();

// Helper to extract agent name from "Agent Name" column (WeakMap cached)
export function extractAgentName(r: BeneficiaryRecord): string {
  if (!r) return "Unassigned";
  const cached = agentNameCache.get(r);
  if (cached !== undefined) return cached;

  let res = "";
  if (
    r.agentName &&
    r.agentName !== "-" &&
    r.agentName.toLowerCase() !== "na" &&
    r.agentName.toLowerCase() !== "null"
  ) {
    res = r.agentName.trim();
  } else if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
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
          res = s;
          break;
        }
      }
    }
  }

  if (!res) res = "Unassigned";
  agentNameCache.set(r, res);
  return res;
}

// Helper to extract raw text from Column 1 (Interest / Willingness) (WeakMap cached)
export function extractRawWillingnessText(r: BeneficiaryRecord): string {
  if (!r) return "";
  const cached = willingnessTextCache.get(r);
  if (cached !== undefined) return cached;

  let res = "";
  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
      if (
        cleanKey.includes("reason") ||
        cleanKey.includes("if not interested") ||
        cleanKey.includes("may i know") ||
        cleanKey.includes("why") ||
        cleanKey.includes("past year") ||
        cleanKey.includes("earlier") ||
        cleanKey.includes("previous") ||
        cleanKey.includes("hospital visit")
      ) {
        continue;
      }

      if (
        cleanKey.includes("would you be interested in visiting esic hospital, tinsukia for this free preventive check-up") ||
        cleanKey.includes("would you be interested in visiting esic hospital") ||
        cleanKey.includes("interested in visiting esic") ||
        cleanKey.includes("interested in visiting") ||
        cleanKey.includes("visiting esic hospital") ||
        cleanKey.includes("would you be interested") ||
        cleanKey.includes("willing to visit") ||
        cleanKey === "willingness"
      ) {
        const str = String(val !== undefined && val !== null ? val : "").trim();
        res = str;
        break;
      }
    }
  }

  if (!res) {
    if (r.willingness && r.willingness !== "Not Sure") {
      res = r.willingness;
    }
  }

  willingnessTextCache.set(r, res);
  return res;
}

// Core Category Extractor for Column 1
export function categorizeWillingnessFromColumn(
  r: BeneficiaryRecord
): "yes" | "not_interested" | "undecided" | "callback_confirm" | null {
  const rawText = extractRawWillingnessText(r);
  if (!rawText) return null;

  const str = rawText.trim().toLowerCase();

  if (
    !str ||
    str === "-" ||
    str === "--" ||
    str === "na" ||
    str === "n/a" ||
    str === "null" ||
    str === "nil" ||
    str === "none" ||
    str === "0" ||
    str === "undefined"
  ) {
    return null;
  }

  if (
    str === "yes" ||
    str === "y" ||
    str.startsWith("yes ") ||
    str.startsWith("yes,") ||
    str.startsWith("yes.") ||
    str.includes("willing") ||
    str.includes("agreed") ||
    str.includes("interested")
  ) {
    return "yes";
  }

  if (
    str === "no" ||
    str === "n" ||
    str.startsWith("no ") ||
    str.startsWith("no,") ||
    str.startsWith("no.") ||
    str.startsWith("no-") ||
    str.startsWith("no -") ||
    str.includes("not interested") ||
    str.includes("not willing") ||
    str.includes("declined") ||
    str.includes("refused")
  ) {
    return "not_interested";
  }

  if (
    str.includes("can confirm later") ||
    str.includes("confirm later") ||
    str.includes("confirm letter") ||
    str.includes("can confirm") ||
    str.includes("call back for confirmation") ||
    str.includes("callback for confirmation") ||
    str.includes("call back") ||
    str.includes("callback") ||
    str.includes("call later") ||
    str.includes("follow up") ||
    str.includes("followup") ||
    str.includes("tentative") ||
    str.includes("pending")
  ) {
    return "callback_confirm";
  }

  if (
    str === "undecided" ||
    str.includes("undecided") ||
    str.includes("not decided") ||
    str.includes("not sure") ||
    str.includes("not ready") ||
    str.includes("thinking") ||
    str.includes("maybe") ||
    str.includes("discuss") ||
    str.includes("yet to decide") ||
    str.includes("will decide")
  ) {
    return "undecided";
  }

  return "undecided";
}

export function isNotInterestedRecord(r: BeneficiaryRecord): boolean {
  return categorizeWillingnessFromColumn(r) === "not_interested";
}

export function isUndecidedRecord(r: BeneficiaryRecord): boolean {
  return categorizeWillingnessFromColumn(r) === "undecided";
}

export function isCallbackOrConfirmLaterRecord(r: BeneficiaryRecord): boolean {
  return categorizeWillingnessFromColumn(r) === "callback_confirm";
}

interface AgentWillingnessData {
  agentName: string;
  agentShortName: string;
  notInterestedCount: number;
  undecidedCount: number;
  callbackConfirmCount: number;
  totalDispositions: number;
}

// Custom Tooltip
const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data: AgentWillingnessData = payload[0]?.payload;
    if (!data) return null;

    return (
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 p-3.5 rounded-2xl shadow-xl text-xs z-50 min-w-[240px] space-y-2 animate-in fade-in zoom-in-95 duration-150 pointer-events-none">
        <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-800">
          <span className="font-bold text-slate-900 dark:text-white text-sm truncate">
            {data.agentName}
          </span>
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {data.totalDispositions} Total
          </span>
        </div>

        <div className="space-y-1.5 font-mono text-[11px]">
          <div className="flex justify-between items-center text-rose-600 dark:text-rose-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#f43f5e]" />
              Not Interested:
            </span>
            <strong className="font-bold">
              {data.notInterestedCount}{" "}
              <span className="text-[10px] opacity-75">
                (
                {data.totalDispositions > 0
                  ? ((data.notInterestedCount / data.totalDispositions) * 100).toFixed(0)
                  : 0}
                %)
              </span>
            </strong>
          </div>

          <div className="flex justify-between items-center text-yellow-600 dark:text-yellow-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#eab308]" />
              Undecided:
            </span>
            <strong className="font-bold">
              {data.undecidedCount}{" "}
              <span className="text-[10px] opacity-75">
                (
                {data.totalDispositions > 0
                  ? ((data.undecidedCount / data.totalDispositions) * 100).toFixed(0)
                  : 0}
                %)
              </span>
            </strong>
          </div>

          <div className="flex justify-between items-center text-sky-600 dark:text-sky-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0284c7]" />
              Callback / Confirm Later:
            </span>
            <strong className="font-bold">
              {data.callbackConfirmCount}{" "}
              <span className="text-[10px] opacity-75">
                (
                {data.totalDispositions > 0
                  ? ((data.callbackConfirmCount / data.totalDispositions) * 100).toFixed(0)
                  : 0}
                %)
              </span>
            </strong>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

export const AgentWillingnessBreakdownBar: React.FC<AgentWillingnessBreakdownBarProps> =
  React.memo(({ records, customTitle, customSubtitle, headerAction }) => {
    const [filterMode, setFilterMode] = useState<WillingnessFilterMode>("all");
    const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
    const [viewMode, setViewMode] = useState<"chart" | "table">("chart");
    const [tableSearch, setTableSearch] = useState("");
    const [tableSortColumn, setTableSortColumn] = useState<string>("totalDispositions");
    const [tableSortAsc, setTableSortAsc] = useState(false);
    const [isMobile, setIsMobile] = useState(false);

    React.useEffect(() => {
      const checkMobile = () => setIsMobile(window.innerWidth < 640);
      checkMobile();
      window.addEventListener("resize", checkMobile);
      return () => window.removeEventListener("resize", checkMobile);
    }, []);

    const {
      agentDataList,
      totalNotInterested,
      totalUndecided,
      totalCallbackConfirm,
      totalDispositionsSum,
      topNotInterestedAgent,
      topUndecidedAgent,
      topCallbackAgent,
    } = useMemo(() => {
      const safeRecords = Array.isArray(records)
        ? records.filter((r) => r && !r.isHidden)
        : [];

      const agentMap = new Map<
        string,
        {
          notInterested: number;
          undecided: number;
          callbackConfirm: number;
        }
      >();

      let notInterestedSum = 0;
      let undecidedSum = 0;
      let callbackConfirmSum = 0;

      safeRecords.forEach((r) => {
        const agent = extractAgentName(r);

        let entry = agentMap.get(agent);
        if (!entry) {
          entry = {
            notInterested: 0,
            undecided: 0,
            callbackConfirm: 0,
          };
          agentMap.set(agent, entry);
        }

        const isNotInt = isNotInterestedRecord(r);
        const isUndec = isUndecidedRecord(r);
        const isCallback = isCallbackOrConfirmLaterRecord(r);

        if (isNotInt) {
          entry.notInterested += 1;
          notInterestedSum += 1;
        }

        if (isUndec) {
          entry.undecided += 1;
          undecidedSum += 1;
        }

        if (isCallback) {
          entry.callbackConfirm += 1;
          callbackConfirmSum += 1;
        }
      });

      const list: AgentWillingnessData[] = Array.from(agentMap.entries()).map(
        ([agentName, stats]) => {
          const parts = agentName.split(" ");
          const shortName =
            parts.length >= 2 ? `${parts[0]} ${parts[1][0]}.` : agentName;

          return {
            agentName,
            agentShortName: shortName,
            notInterestedCount: stats.notInterested,
            undecidedCount: stats.undecided,
            callbackConfirmCount: stats.callbackConfirm,
            totalDispositions:
              stats.notInterested + stats.undecided + stats.callbackConfirm,
          };
        }
      );

      const byNotInt = [...list].sort(
        (a, b) => b.notInterestedCount - a.notInterestedCount
      )[0];
      const byUndec = [...list].sort(
        (a, b) => b.undecidedCount - a.undecidedCount
      )[0];
      const byCallback = [...list].sort(
        (a, b) => b.callbackConfirmCount - a.callbackConfirmCount
      )[0];

      return {
        agentDataList: list,
        totalNotInterested: notInterestedSum,
        totalUndecided: undecidedSum,
        totalCallbackConfirm: callbackConfirmSum,
        totalDispositionsSum:
          notInterestedSum + undecidedSum + callbackConfirmSum,
        topNotInterestedAgent: byNotInt,
        topUndecidedAgent: byUndec,
        topCallbackAgent: byCallback,
      };
    }, [records]);

    const sortedChartData = useMemo(() => {
      const data = [...agentDataList];

      if (filterMode === "not_interested") {
        return data.sort((a, b) => b.notInterestedCount - a.notInterestedCount);
      }
      if (filterMode === "undecided") {
        return data.sort((a, b) => b.undecidedCount - a.undecidedCount);
      }
      if (filterMode === "callback_confirm") {
        return data.sort(
          (a, b) => b.callbackConfirmCount - a.callbackConfirmCount
        );
      }

      return data.sort(
        (a, b) =>
          b.totalDispositions - a.totalDispositions ||
          b.notInterestedCount - a.notInterestedCount
      );
    }, [agentDataList, filterMode]);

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

    const title =
      customTitle || "Agent-wise Non-Availing & Disposition Analysis";
    const subtitle = customSubtitle || "";

    const activeFilterColor =
      filterMode === "not_interested"
        ? "#f43f5e"
        : filterMode === "undecided"
        ? "#eab308"
        : filterMode === "callback_confirm"
        ? "#0284c7"
        : "#065fd4";

    return (
      <GlassCard className="p-4 sm:p-5 h-full flex flex-col justify-between space-y-4 min-h-[500px]">
        {/* Header & Filter Controls */}
        <div className="flex flex-col space-y-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
                  <PhoneOff className="w-4 h-4" />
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
              {/* View Mode Switcher */}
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
                  title="Agent Matrix Table"
                >
                  <TableIcon className="w-3.5 h-3.5" />
                  <span>Agent Matrix</span>
                </button>
              </div>

              <span className="px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 shadow-2xs font-mono font-bold text-xs">
                {totalDispositionsSum.toLocaleString("en-IN")} Total Non-Availing
              </span>

              {headerAction}
            </div>
          </div>

          {/* Interactive Filter Pills */}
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
              All Dispositions (Stacked)
            </button>

            <button
              onClick={() => {
                setFilterMode("not_interested");
                setViewMode("chart");
              }}
              className={`px-2.5 py-1 rounded-lg transition-all shrink-0 flex items-center gap-1.5 ${
                filterMode === "not_interested" && viewMode === "chart"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              Not Interested ({totalNotInterested})
            </button>

            <button
              onClick={() => {
                setFilterMode("undecided");
                setViewMode("chart");
              }}
              className={`px-2.5 py-1 rounded-lg transition-all shrink-0 flex items-center gap-1.5 ${
                filterMode === "undecided" && viewMode === "chart"
                  ? "bg-yellow-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <QuestionIcon className="w-3 h-3 text-yellow-500" />
              Undecided ({totalUndecided})
            </button>

            <button
              onClick={() => {
                setFilterMode("callback_confirm");
                setViewMode("chart");
              }}
              className={`px-2.5 py-1 rounded-lg transition-all shrink-0 flex items-center gap-1.5 ${
                filterMode === "callback_confirm" && viewMode === "chart"
                  ? "bg-sky-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <PhoneForwarded className="w-3 h-3 text-sky-500" />
              Callback / Confirm Later ({totalCallbackConfirm})
            </button>
          </div>
        </div>

        {/* 3 KPI Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
          <div className="p-3 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/60 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Not Interested (No)
              </div>
              <div className="text-base sm:text-lg font-extrabold text-rose-600 dark:text-rose-400 font-mono">
                {totalNotInterested}{" "}
                <span className="text-xs font-normal text-slate-400">
                  (
                  {totalDispositionsSum > 0
                    ? ((totalNotInterested / totalDispositionsSum) * 100).toFixed(1)
                    : 0}
                  %)
                </span>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-yellow-50/50 dark:bg-yellow-950/20 border border-yellow-200 dark:border-yellow-900/60 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-yellow-100 dark:bg-yellow-950/80 text-yellow-600 dark:text-yellow-400 flex items-center justify-center shrink-0">
              <QuestionIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Undecided
              </div>
              <div className="text-base sm:text-lg font-extrabold text-yellow-600 dark:text-yellow-400 font-mono">
                {totalUndecided}{" "}
                <span className="text-xs font-normal text-slate-400">
                  (
                  {totalDispositionsSum > 0
                    ? ((totalUndecided / totalDispositionsSum) * 100).toFixed(1)
                    : 0}
                  %)
                </span>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-sky-50/50 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-900/60 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-950/80 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <PhoneForwarded className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Callback / Confirm Later
              </div>
              <div className="text-base sm:text-lg font-extrabold text-sky-600 dark:text-sky-400 font-mono">
                {totalCallbackConfirm}{" "}
                <span className="text-xs font-normal text-slate-400">
                  (
                  {totalDispositionsSum > 0
                    ? ((totalCallbackConfirm / totalDispositionsSum) * 100).toFixed(1)
                    : 0}
                  %)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Content Body: Table or Chart */}
        {viewMode === "table" ? (
          <div className="w-full flex flex-col space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search agent name..."
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 font-semibold">
                Showing {sortedTableData.length} of {agentDataList.length} agents
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-[350px] scrollbar-thin">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-md text-[10px] uppercase font-bold text-slate-600 dark:text-slate-300 z-10 select-none border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th
                      onClick={() => {
                        if (tableSortColumn === "agentName")
                          setTableSortAsc(!tableSortAsc);
                        else {
                          setTableSortColumn("agentName");
                          setTableSortAsc(true);
                        }
                      }}
                      className="py-2.5 px-3 cursor-pointer hover:text-blue-600 transition-colors whitespace-nowrap"
                    >
                      <div className="flex items-center gap-1">
                        <span>Agent Name</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </div>
                    </th>
                    <th
                      onClick={() => {
                        if (tableSortColumn === "notInterestedCount")
                          setTableSortAsc(!tableSortAsc);
                        else {
                          setTableSortColumn("notInterestedCount");
                          setTableSortAsc(false);
                        }
                      }}
                      className="py-2.5 px-3 text-center cursor-pointer hover:text-rose-600 text-rose-700 dark:text-rose-400 whitespace-nowrap"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Not Interested ({totalNotInterested})</span>
                        <ArrowUpDown className="w-2.5 h-2.5 opacity-60" />
                      </div>
                    </th>
                    <th
                      onClick={() => {
                        if (tableSortColumn === "undecidedCount")
                          setTableSortAsc(!tableSortAsc);
                        else {
                          setTableSortColumn("undecidedCount");
                          setTableSortAsc(false);
                        }
                      }}
                      className="py-2.5 px-3 text-center cursor-pointer hover:text-yellow-600 text-yellow-700 dark:text-yellow-400 whitespace-nowrap"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Undecided ({totalUndecided})</span>
                        <ArrowUpDown className="w-2.5 h-2.5 opacity-60" />
                      </div>
                    </th>
                    <th
                      onClick={() => {
                        if (tableSortColumn === "callbackConfirmCount")
                          setTableSortAsc(!tableSortAsc);
                        else {
                          setTableSortColumn("callbackConfirmCount");
                          setTableSortAsc(false);
                        }
                      }}
                      className="py-2.5 px-3 text-center cursor-pointer hover:text-sky-600 text-sky-700 dark:text-sky-400 whitespace-nowrap"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Callback / Confirm Later ({totalCallbackConfirm})</span>
                        <ArrowUpDown className="w-2.5 h-2.5 opacity-60" />
                      </div>
                    </th>
                    <th
                      onClick={() => {
                        if (tableSortColumn === "totalDispositions")
                          setTableSortAsc(!tableSortAsc);
                        else {
                          setTableSortColumn("totalDispositions");
                          setTableSortAsc(false);
                        }
                      }}
                      className="py-2.5 px-3 text-center cursor-pointer hover:text-slate-900 dark:hover:text-white font-extrabold whitespace-nowrap bg-slate-200/50 dark:bg-slate-700/50"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Total Non-Availing ({totalDispositionsSum})</span>
                        <ArrowUpDown className="w-2.5 h-2.5 opacity-60" />
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono text-[11px]">
                  {sortedTableData.length > 0 ? (
                    sortedTableData.map((item, idx) => (
                      <tr
                        key={item.agentName}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="py-2.5 px-3 font-sans font-semibold text-slate-900 dark:text-white whitespace-nowrap flex items-center gap-2">
                          <span className="w-5 h-5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 text-[10px] font-bold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span
                            className="truncate max-w-[150px]"
                            title={item.agentName}
                          >
                            {item.agentName}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center text-rose-700 dark:text-rose-400 font-bold">
                          {item.notInterestedCount > 0 ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900/60">
                              {item.notInterestedCount}
                            </span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600 font-normal">
                              0
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center text-yellow-700 dark:text-yellow-400 font-bold">
                          {item.undecidedCount > 0 ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-yellow-50 dark:bg-yellow-950/60 border border-yellow-200 dark:border-yellow-900/60">
                              {item.undecidedCount}
                            </span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600 font-normal">
                              0
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center text-sky-700 dark:text-sky-400 font-bold">
                          {item.callbackConfirmCount > 0 ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-900/60">
                              {item.callbackConfirmCount}
                            </span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600 font-normal">
                              0
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-900 dark:text-white font-extrabold bg-slate-50/50 dark:bg-slate-800/30">
                          <span className="px-3 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 border border-slate-300 dark:border-slate-600">
                            {item.totalDispositions}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-slate-400"
                      >
                        No matching agent found
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="sticky bottom-0 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-md font-bold text-[11px] border-t-2 border-slate-300 dark:border-slate-700">
                  <tr>
                    <td className="py-2.5 px-3 font-sans text-slate-900 dark:text-white uppercase tracking-wider text-[10px]">
                      Total Across All Agents
                    </td>
                    <td className="py-2.5 px-3 text-center text-rose-700 dark:text-rose-400 font-mono">
                      {totalNotInterested}
                    </td>
                    <td className="py-2.5 px-3 text-center text-yellow-700 dark:text-yellow-400 font-mono">
                      {totalUndecided}
                    </td>
                    <td className="py-2.5 px-3 text-center text-sky-700 dark:text-sky-400 font-mono">
                      {totalCallbackConfirm}
                    </td>
                    <td className="py-2.5 px-3 text-center text-slate-900 dark:text-white font-mono font-extrabold bg-slate-200 dark:bg-slate-700">
                      {totalDispositionsSum}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        ) : (
          /* Bar Chart Visualization: Horizontally scrollable on mobile (4-5 agents visible at a time), full width on desktop */
          <div className="w-full overflow-x-auto sm:overflow-x-visible custom-scrollbar select-none pt-1">
            {sortedChartData.length > 0 ? (
              <div
                style={{
                  width: isMobile && sortedChartData.length > 4 ? `${Math.max(100, (sortedChartData.length / 4.5) * 100)}%` : "100%",
                  minWidth: isMobile && sortedChartData.length > 4 ? `${sortedChartData.length * 80}px` : "100%",
                }}
                className="h-64 sm:h-72"
              >
                <ResponsiveContainer width="100%" height="100%" debounce={80}>
                  <BarChart
                    data={sortedChartData}
                    margin={{
                      top: 20,
                      right: 15,
                      left: isMobile ? -25 : -10,
                      bottom: 25,
                    }}
                    style={{ outline: "none" }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#94a3b8"
                      opacity={0.15}
                    />
                    <XAxis
                      dataKey="agentShortName"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 10, fill: "#64748b", fontWeight: 700 }}
                      interval={0}
                      angle={-20}
                      textAnchor="end"
                      height={35}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 10, fill: "#94a3b8" }}
                      tickFormatter={(val) => val.toLocaleString("en-IN")}
                    />
                    <Tooltip
                      content={<CustomTooltip />}
                      cursor={{ fill: "transparent" }}
                    />

                    {filterMode === "all" ? (
                      <>
                        <Legend
                          verticalAlign="top"
                          align="right"
                          iconType="circle"
                          iconSize={8}
                          wrapperStyle={{
                            paddingBottom: "8px",
                            fontSize: "11px",
                            fontWeight: "600",
                          }}
                        />
                        <Bar
                          name="Not Interested"
                          dataKey="notInterestedCount"
                          stackId="a"
                          fill="#f43f5e"
                          radius={[0, 0, 0, 0]}
                          maxBarSize={32}
                        />
                        <Bar
                          name="Undecided"
                          dataKey="undecidedCount"
                          stackId="a"
                          fill="#eab308"
                          radius={[0, 0, 0, 0]}
                          maxBarSize={32}
                        />
                        <Bar
                          name="Callback / Confirm Later"
                          dataKey="callbackConfirmCount"
                          stackId="a"
                          fill="#0284c7"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={32}
                        />
                      </>
                    ) : filterMode === "not_interested" ? (
                      <Bar
                        name="Not Interested"
                        dataKey="notInterestedCount"
                        fill="#f43f5e"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={32}
                      >
                        {sortedChartData.map((_, idx) => (
                          <Cell
                            key={`cell-${idx}`}
                            fill="#f43f5e"
                            opacity={
                              hoveredIdx === null || hoveredIdx === idx ? 1 : 0.6
                            }
                          />
                        ))}
                        <LabelList
                          dataKey="notInterestedCount"
                          position="top"
                          formatter={(v: any) => (v > 0 ? v : "")}
                          style={{
                            fill: "#475569",
                            fontSize: 10,
                            fontWeight: 700,
                            fontFamily: "monospace",
                          }}
                        />
                      </Bar>
                    ) : filterMode === "undecided" ? (
                      <Bar
                        name="Undecided"
                        dataKey="undecidedCount"
                        fill="#eab308"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={32}
                      >
                        {sortedChartData.map((_, idx) => (
                          <Cell
                            key={`cell-${idx}`}
                            fill="#eab308"
                            opacity={
                              hoveredIdx === null || hoveredIdx === idx ? 1 : 0.6
                            }
                          />
                        ))}
                        <LabelList
                          dataKey="undecidedCount"
                          position="top"
                          formatter={(v: any) => (v > 0 ? v : "")}
                          style={{
                            fill: "#475569",
                            fontSize: 10,
                            fontWeight: 700,
                            fontFamily: "monospace",
                          }}
                        />
                      </Bar>
                    ) : (
                      <Bar
                        name="Callback / Confirm Later"
                        dataKey="callbackConfirmCount"
                        fill="#0284c7"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={32}
                      >
                        {sortedChartData.map((_, idx) => (
                          <Cell
                            key={`cell-${idx}`}
                            fill="#0284c7"
                            opacity={
                              hoveredIdx === null || hoveredIdx === idx ? 1 : 0.6
                            }
                          />
                        ))}
                        <LabelList
                          dataKey="callbackConfirmCount"
                          position="top"
                          formatter={(v: any) => (v > 0 ? v : "")}
                          style={{
                            fill: "#475569",
                            fontSize: 10,
                            fontWeight: 700,
                            fontFamily: "monospace",
                          }}
                        />
                      </Bar>
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center text-slate-400 space-y-1">
                <HelpCircle className="w-8 h-8 text-slate-300" />
                <p className="text-xs font-mono">
                  No outreach disposition records available
                </p>
              </div>
            )}
          </div>
        )}

        {/* Bottom Callout Banner */}
        {topNotInterestedAgent &&
        (topNotInterestedAgent.notInterestedCount > 0 ||
          totalUndecided > 0 ||
          totalCallbackConfirm > 0) ? (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-gradient-to-r from-rose-50 to-amber-50 dark:from-rose-950/40 dark:to-amber-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-900 dark:text-rose-200 text-xs shadow-2xs">
              <div className="flex items-center gap-2 min-w-0 truncate">
                <Award className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span className="truncate">
                  {filterMode === "undecided" && topUndecidedAgent ? (
                    <>
                      <strong className="font-extrabold text-yellow-800 dark:text-yellow-300">
                        {topUndecidedAgent.agentName}
                      </strong>{" "}
                      recorded the highest &quot;Undecided&quot; responses with{" "}
                      <strong className="font-mono">
                        {topUndecidedAgent.undecidedCount}
                      </strong>{" "}
                      leads.
                    </>
                  ) : filterMode === "callback_confirm" && topCallbackAgent ? (
                    <>
                      <strong className="font-extrabold text-sky-800 dark:text-sky-300">
                        {topCallbackAgent.agentName}
                      </strong>{" "}
                      recorded the highest &quot;Callback / Confirm Later&quot;
                      responses with{" "}
                      <strong className="font-mono">
                        {topCallbackAgent.callbackConfirmCount}
                      </strong>{" "}
                      leads.
                    </>
                  ) : (
                    <>
                      <strong className="font-extrabold text-rose-800 dark:text-rose-300">
                        {topNotInterestedAgent.agentName}
                      </strong>{" "}
                      received the highest &quot;Not Interested&quot; responses
                      with{" "}
                      <strong className="font-mono">
                        {topNotInterestedAgent.notInterestedCount}
                      </strong>{" "}
                      leads.
                    </>
                  )}
                </span>
              </div>
              <span className="font-mono text-[11px] font-bold text-rose-700 dark:text-rose-400 hidden sm:inline-block shrink-0 ml-2">
                {totalDispositionsSum} Total Dispositions
              </span>
            </div>
          </div>
        ) : (
          <div className="pt-2" />
        )}
      </GlassCard>
    );
  }
);

AgentWillingnessBreakdownBar.displayName = "AgentWillingnessBreakdownBar";
