"use client";

import React, { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord, SurveyFolder } from "@/lib/types";
import {
  Calendar,
  PhoneCall,
  CheckCircle2,
  Sparkles,
  HelpCircle,
  Award,
  Zap,
} from "lucide-react";
import { isStrictConnected, isStrictAnswered } from "./CallFunnelKPI";

interface WeeklyCallingPatternsBarProps {
  records: BeneficiaryRecord[];
  selectedFolderId?: string | string[];
  folders?: SurveyFolder[];
  customTitle?: string;
  customSubtitle?: string;
  headerAction?: React.ReactNode;
}

interface DayMetric {
  dayIndex: number;
  dayShort: string;
  dayName: string;
  attempted: number;
  connected: number;
  qualified: number;
  connectedRate: number;
  qualifiedRate: number;
  conversionRate: number;
}

const WEEKDAY_NAMES = [
  { index: 1, short: "Mon", full: "Monday" },
  { index: 2, short: "Tue", full: "Tuesday" },
  { index: 3, short: "Wed", full: "Wednesday" },
  { index: 4, short: "Thu", full: "Thursday" },
  { index: 5, short: "Fri", full: "Friday" },
  { index: 6, short: "Sat", full: "Saturday" },
  { index: 0, short: "Sun", full: "Sunday" },
];

import { getCachedDayOfWeek } from "@/lib/recordHelpers";

function getRecordDayOfWeek(r: BeneficiaryRecord, index: number): number {
  return getCachedDayOfWeek(r, index);
}

const CustomWeeklyTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data: DayMetric = payload[0]?.payload;
    if (!data) return null;

    return (
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 p-3.5 rounded-2xl shadow-xl text-xs z-50 min-w-[230px] space-y-2 animate-in fade-in zoom-in-95 duration-150 pointer-events-none">
        <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#065fd4]" />
            <span className="font-bold text-slate-900 dark:text-white text-sm">
              {data.dayName}
            </span>
          </div>
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-blue-50 text-[#065fd4] dark:bg-blue-950/60 dark:text-blue-300">
            {data.dayShort}
          </span>
        </div>

        <div className="space-y-1.5 font-mono text-[11px]">
          <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-[#3b82f6]" />
              Total Attempted:
            </span>
            <strong className="text-slate-900 dark:text-white font-bold">
              {data.attempted.toLocaleString("en-IN")}
            </strong>
          </div>

          <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-[#10b981]" />
              Total Connected:
            </span>
            <strong className="font-bold">
              {data.connected.toLocaleString("en-IN")} ({data.connectedRate}%)
            </strong>
          </div>

          <div className="flex justify-between items-center text-purple-600 dark:text-purple-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-[#8b5cf6]" />
              Total Qualified:
            </span>
            <strong className="font-bold">
              {data.qualified.toLocaleString("en-IN")} ({data.qualifiedRate}%)
            </strong>
          </div>

          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-slate-500 dark:text-slate-400 text-[10px]">
            <span>Qualification Efficiency:</span>
            <span className="font-bold text-[#065fd4] dark:text-indigo-400">
              {data.conversionRate}% of connected
            </span>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

export const WeeklyCallingPatternsBar: React.FC<WeeklyCallingPatternsBarProps> = React.memo(
  ({ records, customTitle, customSubtitle, headerAction }) => {
    const {
      weekDaysData,
      totalAttempted,
      totalConnected,
      totalQualified,
      overallConnectRate,
      overallQualifyRate,
      bestDay,
    } = useMemo(() => {
      const safeRecords = Array.isArray(records) ? records.filter((r) => r && !r.isHidden) : [];

      const dayMap = new Map<number, { attempted: number; connected: number; qualified: number }>();
      WEEKDAY_NAMES.forEach((w) => {
        dayMap.set(w.index, { attempted: 0, connected: 0, qualified: 0 });
      });

      safeRecords.forEach((r, idx) => {
        const dayIdx = getRecordDayOfWeek(r, idx);
        const bucket = dayMap.get(dayIdx);
        if (bucket) {
          bucket.attempted += 1;
          if (isStrictConnected(r)) bucket.connected += 1;
          if (isStrictAnswered(r)) bucket.qualified += 1;
        }
      });

      let grandAttempted = 0;
      let grandConnected = 0;
      let grandQualified = 0;

      const list: DayMetric[] = WEEKDAY_NAMES.map((w) => {
        const stats = dayMap.get(w.index) || { attempted: 0, connected: 0, qualified: 0 };
        grandAttempted += stats.attempted;
        grandConnected += stats.connected;
        grandQualified += stats.qualified;

        const connectedRate =
          stats.attempted > 0
            ? parseFloat(((stats.connected / stats.attempted) * 100).toFixed(1))
            : 0;
        const qualifiedRate =
          stats.attempted > 0
            ? parseFloat(((stats.qualified / stats.attempted) * 100).toFixed(1))
            : 0;
        const conversionRate =
          stats.connected > 0
            ? parseFloat(((stats.qualified / stats.connected) * 100).toFixed(1))
            : 0;

        return {
          dayIndex: w.index,
          dayShort: w.short,
          dayName: w.full,
          attempted: stats.attempted,
          connected: stats.connected,
          qualified: stats.qualified,
          connectedRate,
          qualifiedRate,
          conversionRate,
        };
      });

      const overallConn =
        grandAttempted > 0 ? ((grandConnected / grandAttempted) * 100).toFixed(1) : "0.0";
      const overallQual =
        grandAttempted > 0 ? ((grandQualified / grandAttempted) * 100).toFixed(1) : "0.0";

      // Identify the day with the highest qualification efficiency (Qualified / Connected)
      const sortedByEfficiency = [...list]
        .filter((d) => d.connected >= 3)
        .sort((a, b) => {
          if (b.conversionRate !== a.conversionRate) return b.conversionRate - a.conversionRate;
          if (b.qualifiedRate !== a.qualifiedRate) return b.qualifiedRate - a.qualifiedRate;
          return b.connectedRate - a.connectedRate;
        });
      const topDay = sortedByEfficiency[0] || list.find((d) => d.attempted > 0) || null;

      return {
        weekDaysData: list,
        totalAttempted: grandAttempted,
        totalConnected: grandConnected,
        totalQualified: grandQualified,
        overallConnectRate: overallConn,
        overallQualifyRate: overallQual,
        bestDay: topDay,
      };
    }, [records]);

    const title = customTitle || "Weekly Calling Pattern";
    const subtitle = customSubtitle || "";

    return (
      <GlassCard className="p-4 sm:p-5 h-full flex flex-col justify-between space-y-4 min-h-[480px]">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-[#065fd4] dark:text-indigo-400">
                <Calendar className="w-4 h-4" />
              </span>
              <span>{title}</span>
            </h3>
            {subtitle ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {subtitle}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-2 text-xs font-mono font-bold self-start sm:self-auto">
            <span className="px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-800 shadow-2xs">
              {totalAttempted.toLocaleString("en-IN")} Total Calls
            </span>
            {headerAction}
          </div>
        </div>

        {/* Top 3 Metric Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-[#3b82f6] flex items-center justify-center shrink-0">
              <PhoneCall className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">
                Total Attempts
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white font-mono">
                {totalAttempted.toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-[#10b981] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">
                Total Connected
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs sm:text-sm font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                  {totalConnected.toLocaleString("en-IN")}
                </span>
                <span className="text-[10px] font-mono font-bold text-slate-500">
                  ({overallConnectRate}%)
                </span>
              </div>
            </div>
          </div>

          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-[#8b5cf6] flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">
                Total Qualified
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs sm:text-sm font-extrabold text-purple-600 dark:text-purple-400 font-mono">
                  {totalQualified.toLocaleString("en-IN")}
                </span>
                <span className="text-[10px] font-mono font-bold text-slate-500">
                  ({overallQualifyRate}%)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Grouped Bar Chart (Mon - Sun) */}
        <div className="h-64 sm:h-72 w-full pt-1">
          {totalAttempted > 0 ? (
            <ResponsiveContainer width="100%" height="100%" debounce={80}>
              <BarChart
                data={weekDaysData}
                margin={{ top: 15, right: 15, left: -10, bottom: 15 }}
                style={{ outline: "none" }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.15} />
                <XAxis
                  dataKey="dayShort"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#64748b", fontWeight: 700 }}
                  dy={4}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: "#94a3b8" }}
                  tickFormatter={(val) => val.toLocaleString("en-IN")}
                />
                <Tooltip content={<CustomWeeklyTooltip />} cursor={{ fill: "transparent" }} />
                <Legend
                  verticalAlign="top"
                  align="right"
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ paddingBottom: "8px", fontSize: "11px", fontWeight: "600" }}
                />

                {/* 1. Total Attempted Bar */}
                <Bar
                  name="Total Attempted"
                  dataKey="attempted"
                  fill="#3b82f6"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={22}
                  isAnimationActive={true}
                  animationDuration={1000}
                />

                {/* 2. Total Connected Bar */}
                <Bar
                  name="Total Connected"
                  dataKey="connected"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={22}
                  isAnimationActive={true}
                  animationDuration={1000}
                />

                {/* 3. Total Qualified Bar */}
                <Bar
                  name="Total Qualified"
                  dataKey="qualified"
                  fill="#8b5cf6"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={22}
                  isAnimationActive={true}
                  animationDuration={1000}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-1">
              <HelpCircle className="w-8 h-8 text-slate-300" />
              <p className="text-xs font-mono">No call records available for weekly analysis</p>
            </div>
          )}
        </div>

        {/* Bottom: Highest Qualification Efficiency Callout Banner */}
        {bestDay && bestDay.attempted > 0 ? (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/40 border border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200 text-xs shadow-2xs">
              <div className="flex items-center gap-2 min-w-0 truncate">
                <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate">
                  <strong className="font-extrabold text-emerald-800 dark:text-emerald-300">{bestDay.dayName}</strong> achieves the highest <strong className="font-mono">{bestDay.conversionRate}%</strong> Efficiency from Connected.
                </span>
              </div>
              <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hidden sm:inline-block shrink-0 ml-2">
                {bestDay.qualified.toLocaleString("en-IN")}/{bestDay.connected.toLocaleString("en-IN")} Qualified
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

WeeklyCallingPatternsBar.displayName = "WeeklyCallingPatternsBar";
