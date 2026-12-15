"use client";

import React, { useMemo, useState, useEffect } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord } from "@/lib/types";
import { Trophy, Users, CheckCircle2, PhoneForwarded } from "lucide-react";

interface AgentPerformanceProps {
  records: BeneficiaryRecord[];
  customTitle?: string;
  customSubtitle?: string;
  headerAction?: React.ReactNode;
}

import {
  isCachedStrictConnected,
  isCachedStrictAnswered,
  isCachedConfirmedBooking,
  isCachedFollowUpCall,
} from "@/lib/recordHelpers";

export function isConfirmedBookingDate(r: BeneficiaryRecord): boolean {
  return isCachedConfirmedBooking(r);
}

export function isFollowUpCall(r: BeneficiaryRecord): boolean {
  return isCachedFollowUpCall(r);
}

export const AgentPerformance: React.FC<AgentPerformanceProps> = React.memo(({ records, customTitle, customSubtitle, headerAction }) => {
  const [viewMode, setViewMode] = useState<"confirmed" | "followup">("confirmed");
  const [metricSort, setMetricSort] = useState<"primary" | "attempted" | "rate">("primary");
  const [isMobile, setIsMobile] = useState(false);

  const displayTitle = customTitle || "Agent Performance";
  const displaySubtitle = customSubtitle || "";

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 640);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const agentStats = useMemo(() => {
    const map: Record<
      string,
      {
        agent: string;
        attempted: number;
        connected: number;
        qualified: number;
        confirmed: number;
        followup: number;
        willing: number;
        totalDuration: number;
      }
    > = {};

    (Array.isArray(records) ? records : []).forEach((r) => {
      const name = r.agentName || "Unassigned";
      if (!map[name]) {
        map[name] = {
          agent: name,
          attempted: 0,
          connected: 0,
          qualified: 0,
          confirmed: 0,
          followup: 0,
          willing: 0,
          totalDuration: 0,
        };
      }
      map[name].attempted += 1;

      // Strictly count Category = "Connected" (WeakMap cached)
      if (isCachedStrictConnected(r)) {
        map[name].connected += 1;
      }

      // Strictly count Sub Category = "Answered" (Qualified Calls, WeakMap cached)
      if (isCachedStrictAnswered(r)) {
        map[name].qualified += 1;
      }

      if (r.willingness === "Yes") map[name].willing += 1;

      // Count confirmed bookings: whenever any date is entered in the booking/desk column
      if (isConfirmedBookingDate(r)) {
        map[name].confirmed += 1;
      }

      // Count follow-up calls
      if (isFollowUpCall(r)) {
        map[name].followup += 1;
      }

      map[name].totalDuration += r.callDurationSeconds || 0;
    });

    const data = Object.values(map).map((item) => {
      const conversionRate = item.attempted > 0 ? (item.confirmed / item.attempted) * 100 : 0;
      const followupRate = item.attempted > 0 ? (item.followup / item.attempted) * 100 : 0;
      const connectedRate = item.attempted > 0 ? (item.connected / item.attempted) * 100 : 0;
      const qualifiedRate = item.attempted > 0 ? (item.qualified / item.attempted) * 100 : 0;
      const avgDurationSec = item.attempted > 0 ? Math.round(item.totalDuration / item.attempted) : 0;

      return {
        ...item,
        conversionRate: Number(conversionRate.toFixed(1)),
        followupRate: Number(followupRate.toFixed(1)),
        connectedRate: Number(connectedRate.toFixed(1)),
        qualifiedRate: Number(qualifiedRate.toFixed(1)),
        avgDurationSec,
      };
    });

    let totAtt = 0;
    let totConn = 0;
    let totQual = 0;
    let totConf = 0;
    let totFollow = 0;

    data.forEach((a) => {
      totAtt += a.attempted;
      totConn += a.connected;
      totQual += a.qualified;
      totConf += a.confirmed;
      totFollow += a.followup;
    });

    if (viewMode === "confirmed") {
      if (metricSort === "primary") {
        data.sort((a, b) => b.confirmed - a.confirmed);
      } else if (metricSort === "attempted") {
        data.sort((a, b) => b.attempted - a.attempted);
      } else {
        data.sort((a, b) => b.conversionRate - a.conversionRate);
      }
    } else {
      if (metricSort === "primary") {
        data.sort((a, b) => b.followup - a.followup);
      } else if (metricSort === "attempted") {
        data.sort((a, b) => b.attempted - a.attempted);
      } else {
        data.sort((a, b) => b.followupRate - a.followupRate);
      }
    }

    return {
      agentData: data,
      totalAttempted: totAtt,
      totalConnected: totConn,
      totalQualified: totQual,
      totalConfirmed: totConf,
      totalFollowup: totFollow,
    };
  }, [records, metricSort, viewMode]);

  const {
    agentData,
    totalAttempted,
    totalConnected,
    totalQualified,
    totalConfirmed,
    totalFollowup,
  } = agentStats;

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const agent = agentData.find((a) => a.agent === label);
      return (
        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 p-3 rounded-2xl shadow-xl text-xs space-y-2 min-w-[210px]">
          <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-1.5">
            <Users className="w-3.5 h-3.5 text-[#065fd4] dark:text-indigo-400" />
            <span className="truncate">{label}</span>
          </p>
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#065fd4]" />
                Calls Attempted:
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">{agent?.attempted}</span>
            </div>
            <div className="flex justify-between items-center text-sky-600 dark:text-sky-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#0284c7]" />
                Connected:
              </span>
              <span className="font-mono font-bold">{agent?.connected} ({agent?.connectedRate}%)</span>
            </div>
            <div className="flex justify-between items-center text-purple-600 dark:text-purple-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#8b5cf6]" />
                Qualified:
              </span>
              <span className="font-mono font-bold">{agent?.qualified} ({agent?.qualifiedRate}%)</span>
            </div>
            {viewMode === "confirmed" ? (
              <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400 font-semibold">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#10b981]" />
                  Confirmed Slots:
                </span>
                <span className="font-mono font-bold">{agent?.confirmed} ({agent?.conversionRate}%)</span>
              </div>
            ) : (
              <div className="flex justify-between items-center text-orange-600 dark:text-orange-400 font-semibold">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#f97316]" />
                  Follow Up Calls:
                </span>
                <span className="font-mono font-bold">{agent?.followup} ({agent?.followupRate}%)</span>
              </div>
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <GlassCard className="p-4 sm:p-5">
      {/* Header with Title on Left, 4 Metric Badges + Filters on Right */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
        {/* Left: Title */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="p-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
            <Trophy className="w-4 h-4 text-amber-500" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
              {displayTitle}
            </h3>
            {displaySubtitle ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{displaySubtitle}</p>
            ) : null}
          </div>
        </div>

        {/* Right: 4 Metric Badges + Divider + Mode Switcher + Sort Controls */}
        <div className="flex flex-wrap items-center justify-start xl:justify-end gap-2 sm:gap-3">
          {/* 4 Indicator Pill Badges */}
          <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap font-mono text-[10px] sm:text-xs">
            <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-[#2563eb]" />
              <span>Attempted:</span>
              <strong className="font-bold text-slate-900 dark:text-white">{totalAttempted.toLocaleString()}</strong>
            </span>
            <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-[#0284c7]" />
              <span>Connected:</span>
              <strong className="font-bold text-slate-900 dark:text-white">{totalConnected.toLocaleString()}</strong>
            </span>
            <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-[#8b5cf6]" />
              <span>Qualified:</span>
              <strong className="font-bold text-slate-900 dark:text-white">{totalQualified.toLocaleString()}</strong>
            </span>
            {viewMode === "confirmed" ? (
              <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-[#10b981]" />
                <span>Bookings:</span>
                <strong className="font-bold text-slate-900 dark:text-white">{totalConfirmed.toLocaleString()}</strong>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-orange-50 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 border border-orange-200 dark:border-orange-800/60 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-[#f97316]" />
                <span>Follow Up:</span>
                <strong className="font-bold text-slate-900 dark:text-white">{totalFollowup.toLocaleString()}</strong>
              </span>
            )}
          </div>

          {/* Divider Line between 4 Call Types and Filters */}
          <div className="h-5 w-px bg-slate-200 dark:border-slate-700 dark:bg-slate-700 mx-0.5 shrink-0 hidden sm:block" />

          {/* Mode Switcher: Confirmed vs Follow Up (No Icons) */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-0.5 sm:p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs">
            <button
              type="button"
              onClick={() => {
                setViewMode("confirmed");
                setMetricSort("primary");
              }}
              className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg font-bold transition-all cursor-pointer ${
                viewMode === "confirmed"
                  ? "bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white font-semibold"
              }`}
            >
              Confirmed ({totalConfirmed})
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode("followup");
                setMetricSort("primary");
              }}
              className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg font-bold transition-all cursor-pointer ${
                viewMode === "followup"
                  ? "bg-white dark:bg-slate-800 text-orange-600 dark:text-orange-400 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white font-semibold"
              }`}
            >
              Follow Up ({totalFollowup})
            </button>
          </div>

          {/* Sort Pill Buttons */}
          <div className="flex items-center gap-0.5 sm:gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 sm:p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs">
            <button
              type="button"
              onClick={() => setMetricSort("primary")}
              className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg font-medium transition-all cursor-pointer ${
                metricSort === "primary"
                  ? viewMode === "confirmed"
                    ? "bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-2xs font-bold"
                    : "bg-white dark:bg-slate-800 text-orange-600 dark:text-orange-400 shadow-2xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              {viewMode === "confirmed" ? "Confirmed" : "Follow Up"}
            </button>
            <button
              type="button"
              onClick={() => setMetricSort("attempted")}
              className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg font-medium transition-all cursor-pointer ${
                metricSort === "attempted"
                  ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-indigo-400 shadow-2xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              Calls
            </button>
            <button
              type="button"
              onClick={() => setMetricSort("rate")}
              className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg font-medium transition-all cursor-pointer ${
                metricSort === "rate"
                  ? "bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-2xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              {viewMode === "confirmed" ? "Conv %" : "Follow %"}
            </button>
          </div>

          {headerAction}
        </div>
      </div>

      {/* Bar Chart with Smooth Transitions: Horizontally swipeable on mobile, standard full width on desktop */}
      <div className="w-full overflow-x-auto sm:overflow-x-visible custom-scrollbar select-none mb-4">
        <div
          style={{
            width: isMobile && agentData.length > 3 ? `${Math.max(100, (agentData.length / 3) * 100)}%` : "100%",
            minWidth: isMobile && agentData.length > 3 ? `${agentData.length * 105}px` : "100%",
          }}
          className="h-60 sm:h-72"
        >
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <BarChart
              data={agentData}
              margin={{
                top: 10,
                right: 10,
                left: isMobile ? -28 : -20,
                bottom: 25,
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" vertical={false} />
              <XAxis
                dataKey="agent"
                stroke="#64748b"
                fontSize={10}
                tickLine={false}
                axisLine={{ stroke: "rgba(148, 163, 184, 0.2)" }}
                angle={-20}
                textAnchor="end"
                interval={0}
              />
              <YAxis
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: "rgba(148, 163, 184, 0.2)" }}
              />
              <Tooltip content={<CustomTooltip />} cursor={false} />
              <Bar
                dataKey="attempted"
                name="Attempted"
                fill="#065fd4"
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
                animationDuration={800}
                animationEasing="ease-in-out"
              />
              <Bar
                dataKey="connected"
                name="Connected"
                fill="#0284c7"
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
                animationDuration={800}
                animationEasing="ease-in-out"
              />
              <Bar
                dataKey="qualified"
                name="Qualified"
                fill="#8b5cf6"
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
                animationDuration={800}
                animationEasing="ease-in-out"
              />
              {viewMode === "confirmed" ? (
                <Bar
                  key="confirmed-bar"
                  dataKey="confirmed"
                  name="Confirmed"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={22}
                  animationDuration={800}
                  animationEasing="ease-in-out"
                />
              ) : (
                <Bar
                  key="followup-bar"
                  dataKey="followup"
                  name="Follow Up"
                  fill="#f97316"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={22}
                  animationDuration={800}
                  animationEasing="ease-in-out"
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top 3 Leaders Podium */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
        {agentData.slice(0, 3).map((topAgent, idx) => (
          <div
            key={topAgent.agent}
            className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between transition-all"
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ${
                  viewMode === "confirmed"
                    ? "bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30"
                    : "bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-500/30"
                }`}
              >
                #{idx + 1}
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">{topAgent.agent}</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  {viewMode === "confirmed"
                    ? `${topAgent.confirmed} confirmed slots`
                    : `${topAgent.followup} follow up calls`}
                </p>
              </div>
            </div>
            <div className="text-right">
              <span
                className={`text-xs font-mono font-bold ${
                  viewMode === "confirmed"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-orange-600 dark:text-orange-400"
                }`}
              >
                {viewMode === "confirmed" ? `${topAgent.conversionRate}%` : `${topAgent.followupRate}%`}
              </span>
            </div>
          </div>
        ))}
      </div>
    </GlassCard>
  );
});
