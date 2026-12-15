"use client";

import React, { useMemo, useRef, useState, useEffect } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord } from "@/lib/types";
import { Calendar, TrendingUp } from "lucide-react";
import { isStrictConnected, isStrictAnswered } from "@/components/charts/CallFunnelKPI";

interface DailyCallingTrendProps {
  records: BeneficiaryRecord[];
  customTitle?: string;
  customSubtitle?: string;
  headerAction?: React.ReactNode;
}

import { getCachedRecordDate, isCachedConfirmedBooking } from "@/lib/recordHelpers";

// Check Confirmed Booking Slot (Matches Top Card 5, WeakMap cached)
function isStrictConfirmedSlot(r: BeneficiaryRecord): boolean {
  return isCachedConfirmedBooking(r);
}

// Helper to extract ISO format date string (YYYY-MM-DD) from record (WeakMap cached)
function extractRecordDate(r: BeneficiaryRecord): string {
  return getCachedRecordDate(r);
}

export const DailyCallingTrend: React.FC<DailyCallingTrendProps> = React.memo(({ records, customTitle, customSubtitle, headerAction }) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isMobile, setIsMobile] = useState(false);

  const displayTitle = customTitle || "Daily Calls Graph";
  const displaySubtitle = customSubtitle || "";

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 640);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const { trendData, totalAttempted, totalConnected, totalQualified, totalConfirmed } = useMemo(() => {
    const safeRecords = Array.isArray(records) ? records.filter((r) => r && !r.isHidden) : [];
    const map: Record<string, { date: string; attempted: number; connected: number; qualified: number; confirmed: number }> = {};

    safeRecords.forEach((r) => {
      let d = extractRecordDate(r);
      if (!d || d.length < 4) {
        d = "2026-08-26";
      }

      if (!map[d]) {
        map[d] = { date: d, attempted: 0, connected: 0, qualified: 0, confirmed: 0 };
      }

      map[d].attempted += 1;

      if (isStrictConnected(r)) {
        map[d].connected += 1;
      }

      if (isStrictAnswered(r)) {
        map[d].qualified += 1;
      }

      if (isStrictConfirmedSlot(r)) {
        map[d].confirmed += 1;
      }
    });

    const allDates = Object.keys(map).sort();
    let list = Object.values(map).sort((a, b) => a.date.localeCompare(b.date));

    // By default, if records span more than 30 days and parent hasn't narrowed it down, show last 30 days
    if (allDates.length > 30) {
      const maxDateStr = allDates[allDates.length - 1];
      const maxDate = new Date(maxDateStr);
      const cutoff = new Date(maxDate);
      cutoff.setDate(cutoff.getDate() - 30);
      const cutoffStr = cutoff.toISOString().split("T")[0];
      list = list.filter((item) => item.date >= cutoffStr);
    }

    let totAtt = 0;
    let totConn = 0;
    let totQual = 0;
    let totConf = 0;

    list.forEach((item) => {
      totAtt += item.attempted;
      totConn += item.connected;
      totQual += item.qualified;
      totConf += item.confirmed;
    });

    return {
      trendData: list,
      totalAttempted: totAtt,
      totalConnected: totConn,
      totalQualified: totQual,
      totalConfirmed: totConf,
    };
  }, [records]);

  useEffect(() => {
    if (scrollRef.current && isMobile && trendData.length > 7) {
      const el = scrollRef.current;
      setTimeout(() => {
        el.scrollLeft = el.scrollWidth - el.clientWidth;
      }, 60);
    }
  }, [trendData, isMobile]);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-300 dark:border-slate-700 p-3.5 rounded-2xl shadow-2xl text-xs space-y-2 min-w-[200px]">
          <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-1.5">
            <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Date: {label}</span>
          </p>
          <div className="space-y-1.5 font-mono text-xs">
            <div className="flex justify-between items-center text-blue-700 dark:text-blue-300">
              <span className="flex items-center gap-1.5 font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#2563eb]" />
                Calls Attempted:
              </span>
              <strong className="font-bold">{payload.find((p: any) => p.dataKey === "attempted")?.value || 0}</strong>
            </div>
            <div className="flex justify-between items-center text-sky-700 dark:text-sky-300">
              <span className="flex items-center gap-1.5 font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#0284c7]" />
                Calls Connected:
              </span>
              <strong className="font-bold">{payload.find((p: any) => p.dataKey === "connected")?.value || 0}</strong>
            </div>
            <div className="flex justify-between items-center text-purple-700 dark:text-purple-300">
              <span className="flex items-center gap-1.5 font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#8b5cf6]" />
                Qualified Calls:
              </span>
              <strong className="font-bold">{payload.find((p: any) => p.dataKey === "qualified")?.value || 0}</strong>
            </div>
            <div className="flex justify-between items-center text-emerald-700 dark:text-emerald-300">
              <span className="flex items-center gap-1.5 font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#10b981]" />
                Confirmed Bookings:
              </span>
              <strong className="font-bold">{payload.find((p: any) => p.dataKey === "confirmed")?.value || 0}</strong>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <GlassCard className="p-4 sm:p-6 space-y-3 sm:space-y-4">
      {/* Header with Title & Combined Badges in One Line */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2 shrink-0">
          <div className="p-1.5 rounded-xl bg-blue-50 dark:bg-indigo-950/60 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-800">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
              {displayTitle}
            </h3>
            {displaySubtitle ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {displaySubtitle}
              </p>
            ) : null}
          </div>
        </div>

        {/* Combined Legend & Metric Badges in One Line */}
        <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap font-mono text-[10px] sm:text-xs shrink-0">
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

          <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-[#10b981]" />
            <span>Bookings:</span>
            <strong className="font-bold text-slate-900 dark:text-white">{totalConfirmed.toLocaleString()}</strong>
          </span>
          {headerAction}
        </div>
      </div>

      {/* Chart Wrapper: Horizontally swipeable on mobile, standard full width on desktop */}
      <div
        ref={scrollRef}
        className="w-full overflow-x-auto sm:overflow-x-visible custom-scrollbar select-none pt-1"
      >
        <div
          style={{
            width: isMobile && trendData.length > 7 ? `${Math.max(100, (trendData.length / 7) * 100)}%` : "100%",
            minWidth: isMobile && trendData.length > 7 ? `${trendData.length * 52}px` : "100%",
          }}
          className="h-60 sm:h-72"
        >
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <AreaChart
              data={trendData}
              margin={{
                top: 10,
                right: 10,
                left: isMobile ? -26 : -15,
                bottom: 0,
              }}
            >
            <defs>
              <linearGradient id="colorDailyAttempted" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#2563eb" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="colorDailyConnected" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#0284c7" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#0284c7" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="colorDailyQualified" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="colorDailyConfirmed" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" vertical={false} />
            <XAxis
              dataKey="date"
              stroke="#64748b"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: "rgba(148, 163, 184, 0.25)" }}
            />
            <YAxis
              stroke="#64748b"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: "rgba(148, 163, 184, 0.25)" }}
            />
            <Tooltip content={<CustomTooltip />} cursor={false} />
            <Area
              type="monotone"
              dataKey="attempted"
              name="Calls Attempted"
              stroke="#2563eb"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#colorDailyAttempted)"
              isAnimationActive={true}
              animationDuration={900}
              animationEasing="ease-out"
            />
            <Area
              type="monotone"
              dataKey="connected"
              name="Calls Connected"
              stroke="#0284c7"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#colorDailyConnected)"
              isAnimationActive={true}
              animationDuration={1050}
              animationEasing="ease-out"
            />
            <Area
              type="monotone"
              dataKey="qualified"
              name="Qualified Calls"
              stroke="#8b5cf6"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#colorDailyQualified)"
              isAnimationActive={true}
              animationDuration={1200}
              animationEasing="ease-out"
            />
            <Area
              type="monotone"
              dataKey="confirmed"
              name="Confirmed Bookings"
              stroke="#10b981"
              strokeWidth={3}
              fillOpacity={1}
              fill="url(#colorDailyConfirmed)"
              isAnimationActive={true}
              animationDuration={1350}
              animationEasing="ease-out"
            />
          </AreaChart>
        </ResponsiveContainer>
        </div>
      </div>
    </GlassCard>
  );
});
